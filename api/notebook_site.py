"""Le notebook du projet, affiché dans l'espace admin ML.

Le site n'exécute rien : il lit le notebook déjà exécuté (dans Colab, ou ici sans les
bibliothèques lourdes) et ses exports, déposés dans api/modeles/notebook/ :
  - un fichier .ipynb exécuté (sections, code et sorties) ;
  - resultats_notebook.json et modeles/ (export complet, cellule 7.6).
Le HTML des sorties (tableaux pandas) est filtré : seules les balises de tableau passent.
"""
import base64
import binascii
import html
import json
import os
import re
from html.parser import HTMLParser

from flask import Blueprint, jsonify

import prediction
from securite import erreur, role_requis

notebook_site = Blueprint("notebook_site", __name__, url_prefix="/api/admin-ml/notebook")

DOSSIER = os.path.join(prediction.DOSSIER_MODELES, "notebook")
TAILLE_MAX_IMAGE = 3 * 1024 * 1024
_cache = {}

# « ## 4. Modèles à base d'arbres — Membre 3 » -> « ## 4. Modèles à base d'arbres »
_MEMBRE = re.compile(r"\s*[—–-]\s*(Membre\s*\d+|Tous|Toute l['’]équipe)\s*$", re.I)


def _titre_sans_membre(ligne):
    return _MEMBRE.sub("", ligne)


class _FiltreTableau(HTMLParser):
    """Garde uniquement la structure d'un tableau (aucun attribut, aucun script)."""
    PERMISES = {"table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.morceaux = []
        self.ignore = 0

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self.ignore += 1
        elif tag in self.PERMISES and not self.ignore:
            self.morceaux.append(f"<{tag}>")

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self.ignore = max(0, self.ignore - 1)
        elif tag in self.PERMISES and not self.ignore:
            self.morceaux.append(f"</{tag}>")

    def handle_data(self, data):
        if not self.ignore:
            self.morceaux.append(html.escape(data))


def _tableau_propre(brut):
    f = _FiltreTableau()
    f.feed(brut)
    f.close()
    return "".join(f.morceaux)


def _texte(v):
    return "".join(v) if isinstance(v, list) else (v or "")


_ANSI = re.compile(r"\x1b\[[0-9;]*m")


def _sorties(cellule):
    sorties = []
    for s in cellule.get("outputs", []):
        t = s.get("output_type")
        if t == "stream":
            texte = _ANSI.sub("", _texte(s.get("text")))
            if sorties and sorties[-1]["type"] == "texte":
                sorties[-1]["texte"] += texte
            elif texte.strip():
                sorties.append({"type": "texte", "texte": texte})
        elif t in ("execute_result", "display_data"):
            data = s.get("data", {})
            if "image/png" in data:
                image = _texte(data["image/png"]).replace("\n", "")
                try:
                    if len(image) <= TAILLE_MAX_IMAGE and base64.b64decode(image, validate=True)[:8] == b"\x89PNG\r\n\x1a\n":
                        sorties.append({"type": "image", "png": image})
                except (binascii.Error, ValueError):
                    pass
            elif "text/html" in data and "<table" in _texte(data["text/html"]):
                sorties.append({"type": "tableau", "html": _tableau_propre(_texte(data["text/html"]))})
            elif "text/plain" in data:
                texte = _texte(data["text/plain"])
                if not re.fullmatch(r"<(Figure|Axes|matplotlib)[^>]*>", texte.strip()):
                    sorties.append({"type": "texte", "texte": texte})
        elif t == "error":
            sorties.append({"type": "erreur", "nom": s.get("ename", ""), "message": _ANSI.sub("", s.get("evalue", ""))[:300]})
    return sorties


def _fichier_notebook():
    if not os.path.isdir(DOSSIER):
        return None
    noms = [f for f in os.listdir(DOSSIER) if f.endswith(".ipynb")]
    if not noms:
        return None
    return max((os.path.join(DOSSIER, f) for f in noms), key=os.path.getmtime)


def lire_notebook():
    chemin = _fichier_notebook()
    if not chemin:
        return None
    cle = (chemin, os.path.getmtime(chemin))
    if cle in _cache:
        return _cache[cle]
    with open(chemin, encoding="utf-8") as f:
        nb = json.load(f)
    cellules, numero_section = [], 0
    for c in nb.get("cells", []):
        src = _texte(c.get("source"))
        if c.get("cell_type") == "markdown":
            lignes = [_titre_sans_membre(l) if l.lstrip().startswith("#") else l for l in src.splitlines()]
            titre = next((l for l in lignes if l.startswith("#")), None)
            if titre and re.match(r"^#{1,3}\s", titre):
                numero_section += 1
            cellules.append({"type": "markdown", "texte": "\n".join(lignes), "section": numero_section})
        elif c.get("cell_type") == "code":
            cellules.append({"type": "code", "source": src, "numero": c.get("execution_count"),
                             "sorties": _sorties(c), "section": numero_section})
    meta = nb.get("metadata", {}).get("amal_execution") or {}
    resultat = {
        "fichier": os.path.basename(chemin),
        "modifie_le": os.path.getmtime(chemin),
        "execution": {"ou": meta.get("ou", "Google Colab"), "absent": meta.get("absent", []), "le": meta.get("le")},
        "cellules": cellules,
    }
    _cache.clear()
    _cache[cle] = resultat
    return resultat


@notebook_site.get("")
@role_requis("admin_ml")
def notebook():
    donnees = lire_notebook()
    if not donnees:
        return erreur(404, "notebook_absent", "Aucun notebook exécuté dans api/modeles/notebook/.")
    return jsonify(donnees)


# ---------------------------------------------------------------------------
# Laboratoire : tester chaque modèle du notebook sur un cas du test ou des valeurs saisies
# ---------------------------------------------------------------------------
import math
import threading

import numpy as np
import pandas as pd
import shap
from flask import request

import explication

_verrou_lab = threading.Lock()
_explicateurs_lab = {}
_resultats_cache = {}


def _resultats():
    chemin = os.path.join(DOSSIER, "resultats_notebook.json")
    if not os.path.exists(chemin):
        return None
    cle = os.path.getmtime(chemin)
    if _resultats_cache.get("cle") != cle:
        with open(chemin, encoding="utf-8") as f:
            _resultats_cache.update(cle=cle, donnees=json.load(f))
    return _resultats_cache["donnees"]


def _charger_modele(fiche):
    """Le paquet du modèle, ou (None, raison) s'il ne peut pas tourner sur ce serveur."""
    fichier = os.path.basename(fiche.get("fichier") or "")
    if not fichier:
        return None, "Modèle non exporté par le notebook."
    if not fichier.endswith(".joblib"):
        return None, "Réseau Keras : TensorFlow n’est pas installé sur le serveur."
    chemin = os.path.join(DOSSIER, "modeles", fichier)
    if not os.path.exists(chemin):
        return None, "Fichier du modèle absent."
    try:
        return prediction.charger(chemin), None
    except ModuleNotFoundError as e:
        return None, f"Bibliothèque « {e.name} » absente du serveur."
    except Exception as e:  # fichier illisible ou d'une autre version
        return None, f"Modèle illisible ({type(e).__name__})."


def _mesures_valides(corps, colonnes):
    mesures = (corps or {}).get("mesures")
    if not isinstance(mesures, dict):
        return None, "Les 30 mesures sont attendues."
    propres = {}
    for c in colonnes:
        try:
            v = float(mesures.get(c))
        except (TypeError, ValueError):
            return None, f"Valeur manquante ou invalide : {c}."
        if not math.isfinite(v) or v < 0 or v > 100000:
            return None, f"Valeur hors limites : {c}."
        propres[c] = v
    return propres, None


@notebook_site.get("/laboratoire")
@role_requis("admin_ml")
def laboratoire():
    r = _resultats()
    if not r:
        return erreur(404, "export_absent", "Aucun export complet du notebook (resultats_notebook.json).")
    modeles = []
    for fiche in r["modeles"]:
        p, raison = _charger_modele(fiche)
        modeles.append({"nom": fiche["nom"], "fichier": fiche.get("fichier"), "bibliotheque": fiche.get("bibliotheque"),
                        "disponible": p is not None, "raison": raison, "metriques": fiche.get("metriques", {}),
                        "reglages": fiche.get("reglages", {}), "retenu": fiche["nom"] == r.get("modele_retenu")})
    X, y = r["test"]["X"], r["test"]["y"]
    cas = []
    for i, (valeurs, reel) in enumerate(zip(X, y)):
        cas.append({"i": i, "index": r["test"]["index"][i], "reel": "malin" if reel == 1 else "benin",
                    "mesures": dict(zip(r["colonnes"], valeurs)),
                    "probas": {f["nom"]: (f["probas_test"][i] if f.get("probas_test") else None) for f in r["modeles"]}})
    return jsonify({"colonnes": r["colonnes"], "modele_retenu": r.get("modele_retenu"), "seuil_retenu": r.get("seuil_retenu"),
                    "genere_le": r.get("genere_le"), "modeles": modeles, "cas": cas, "plages": explication.plages()})


@notebook_site.post("/laboratoire/predire")
@role_requis("admin_ml")
def laboratoire_predire():
    r = _resultats()
    if not r:
        return erreur(404, "export_absent", "Aucun export complet du notebook.")
    mesures, probleme = _mesures_valides(request.get_json(silent=True), r["colonnes"])
    if probleme:
        return erreur(400, "mesures_invalides", probleme)
    sorties = []
    for fiche in r["modeles"]:
        p, raison = _charger_modele(fiche)
        if p is None:
            sorties.append({"nom": fiche["nom"], "probabilite": None, "raison": raison})
            continue
        proba = float(p["modele"].predict_proba(prediction.tableau(mesures, p))[0, 1])
        sorties.append({"nom": fiche["nom"], "probabilite": proba, "raison": None})
    return jsonify({"resultats": sorties})


def _explicateur(p):
    cle = (p["fichier"], id(p))
    with _verrou_lab:
        if cle not in _explicateurs_lab:
            colonnes = p["colonnes"]

            def proba_malin(donnees):
                return p["modele"].predict_proba(pd.DataFrame(donnees, columns=colonnes))[:, 1]

            masque = shap.maskers.Independent(explication.fond()[colonnes], max_samples=100)
            if len(_explicateurs_lab) > 20:
                _explicateurs_lab.clear()
            _explicateurs_lab[cle] = shap.PermutationExplainer(proba_malin, masque)
        return _explicateurs_lab[cle]


@notebook_site.post("/laboratoire/expliquer")
@role_requis("admin_ml")
def laboratoire_expliquer():
    r = _resultats()
    if not r:
        return erreur(404, "export_absent", "Aucun export complet du notebook.")
    corps = request.get_json(silent=True) or {}
    fiche = next((f for f in r["modeles"] if f["nom"] == corps.get("modele")), None)
    if not fiche:
        return erreur(404, "modele_inconnu", "Ce modèle n’est pas dans l’export du notebook.")
    p, raison = _charger_modele(fiche)
    if p is None:
        return erreur(409, "modele_indisponible", raison)
    mesures, probleme = _mesures_valides(corps, r["colonnes"])
    if probleme:
        return erreur(400, "mesures_invalides", probleme)
    X = prediction.tableau(mesures, p)
    resultat = _explicateur(p)(X, max_evals=2 * X.shape[1] + 1, silent=True)
    lignes = [{"colonne": c, "valeur": float(X.iloc[0][c]), "contribution": float(v)}
              for c, v in zip(X.columns, np.asarray(resultat.values[0], dtype=float))]
    lignes.sort(key=lambda l: abs(l["contribution"]), reverse=True)
    return jsonify({"modele": fiche["nom"], "base": float(np.asarray(resultat.base_values).ravel()[0]),
                    "probabilite": float(p["modele"].predict_proba(X)[0, 1]), "contributions": lignes})
