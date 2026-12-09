"""Espace admin ML : modèle actif, métriques du notebook, registre des modèles, surveillance et journal des prédictions.

Les patientes n'apparaissent que par leur numéro de dossier. Aucun modèle ne s'envoie par le site :
les fichiers sont déposés dans api/modeles/ sur le serveur, l'admin ML choisit lequel est actif.
"""
import csv
import hashlib
import io
import json
import math
import os
import threading
from collections import Counter, defaultdict
from datetime import datetime, timedelta

import pandas as pd
from flask import Blueprint, Response, g, jsonify, request
from sklearn.datasets import load_breast_cancer
from sklearn.metrics import confusion_matrix, roc_auc_score
from sklearn.model_selection import train_test_split

import prediction
from extensions import db
from modeles_bd import ActivationModele, Analyse, Utilisateur, maintenant
from notifications import notifier
from securite import erreur, role_requis

admin_ml = Blueprint("admin_ml", __name__, url_prefix="/api/admin-ml")

RAPPEL_MINIMUM = 0.98  # objectif du projet : repérer au moins 98 % des cancers
_verrou = threading.Lock()
_analyses_fichiers = {}  # (nom, date, taille) -> résultat de la vérification


def _pct(x):
    return f"{x * 100:.1f} %".replace(".", ",")


# ---------- données de référence ----------
def _wdbc():
    d = load_breast_cancer()
    X = pd.DataFrame(d.data, columns=prediction.COLONNES)
    y = pd.Series(1 - d.target)  # 1 = malin, comme dans le notebook
    return X, y


def _test_du_protocole():
    """Même découpage que le notebook : 30 % de test, stratifié, graine 42."""
    X, y = _wdbc()
    _, X_test, _, y_test = train_test_split(X, y, test_size=0.3, stratify=y, random_state=42)
    return X_test, y_test


def _empreinte(chemin):
    h = hashlib.sha256()
    with open(chemin, "rb") as f:
        for bloc in iter(lambda: f.read(1 << 20), b""):
            h.update(bloc)
    return h.hexdigest()


def _fichier_metriques(nom_modele):
    base = os.path.splitext(nom_modele)[0]
    base = base.replace("modele_", "metriques_", 1) if base.startswith("modele_") else f"metriques_{base}"
    return f"{base}.json"


def lire_metriques(nom_modele):
    chemin = os.path.join(prediction.DOSSIER_MODELES, _fichier_metriques(nom_modele))
    if not os.path.exists(chemin):
        return None
    with open(chemin, encoding="utf-8") as f:
        return json.load(f)


# ---------- registre ----------
def analyser(nom):
    """Charge un fichier du dossier des modèles et le vérifie sur le jeu de test du protocole."""
    chemin = os.path.join(prediction.DOSSIER_MODELES, nom)
    etat = os.stat(chemin)
    cle = (nom, etat.st_mtime, etat.st_size)
    with _verrou:
        if cle in _analyses_fichiers:
            return _analyses_fichiers[cle]
    r = {"fichier": nom, "taille": etat.st_size, "modifie_le": datetime.fromtimestamp(etat.st_mtime).isoformat(timespec="seconds"),
         "empreinte": _empreinte(chemin), "erreurs": [], "avertissements": [], "nom": None, "seuil": None,
         "developpement": False, "verification": None, "metriques_notebook": os.path.exists(os.path.join(prediction.DOSSIER_MODELES, _fichier_metriques(nom)))}
    try:
        p = prediction.charger(chemin)
        r.update(nom=p["nom"], seuil=float(p["seuil"]), developpement=bool(p.get("dev")))
        colonnes = list(p["colonnes"])
        if sorted(colonnes) != sorted(prediction.COLONNES):
            r["erreurs"].append("Les colonnes ne correspondent pas aux 30 mesures attendues.")
        if not 0 < r["seuil"] < 1:
            r["erreurs"].append("Le seuil doit être compris entre 0 et 1.")
        if not hasattr(p["modele"], "predict_proba"):
            r["erreurs"].append("Le modèle ne fournit pas de probabilités (predict_proba).")
        if not r["erreurs"]:
            X_test, y_test = _test_du_protocole()
            proba = p["modele"].predict_proba(X_test[colonnes])[:, 1]
            pred = (proba >= r["seuil"]).astype(int)
            tn, fp, fn, tp = confusion_matrix(y_test, pred, labels=[0, 1]).ravel()
            r["verification"] = {
                "rappel": round(tp / (tp + fn), 4), "specificite": round(tn / (tn + fp), 4),
                "auc": round(float(roc_auc_score(y_test, proba)), 4), "faux_negatifs": int(fn), "faux_positifs": int(fp),
                "n_test": int(len(y_test)),
            }
            if r["verification"]["rappel"] < RAPPEL_MINIMUM:
                r["avertissements"].append(f"Rappel de {_pct(r['verification']['rappel'])} au seuil retenu : sous l’objectif de 98 %.")
        if r["developpement"]:
            r["avertissements"].append("Modèle de développement : à remplacer par le modèle du notebook.")
        if not r["metriques_notebook"]:
            r["avertissements"].append(f"Pas de fichier {_fichier_metriques(nom)} : exportez-le avec la cellule 7.5 du notebook.")
    except Exception as e:  # fichier illisible, version de bibliothèque absente…
        r["erreurs"].append(f"Chargement impossible : {type(e).__name__}: {str(e)[:200]}")
    with _verrou:
        _analyses_fichiers[cle] = r
    return r


def _activation_courante():
    return ActivationModele.query.order_by(ActivationModele.le.desc(), ActivationModele.id.desc()).first()


@admin_ml.get("/modeles")
@role_requis("admin_ml")
def modeles():
    os.makedirs(prediction.DOSSIER_MODELES, exist_ok=True)
    noms = sorted(f for f in os.listdir(prediction.DOSSIER_MODELES) if f.endswith(".joblib"))
    chemin_actif = prediction.chemin_modele()
    actif = os.path.basename(chemin_actif) if chemin_actif and os.path.dirname(os.path.abspath(chemin_actif)) == os.path.abspath(prediction.DOSSIER_MODELES) else None
    fichiers = [{**analyser(n), "actif": n == actif} for n in noms]
    historique = ActivationModele.query.order_by(ActivationModele.le.desc(), ActivationModele.id.desc()).limit(30).all()
    return jsonify(
        fichiers=fichiers,
        actif=actif,
        hors_dossier=None if actif or not chemin_actif else chemin_actif,  # MODELE_PATH pointe ailleurs
        historique=[{"id": h.id, "fichier": h.fichier, "nom": h.nom, "empreinte": h.empreinte, "auteur": h.auteur.nom,
                     "motif": h.motif, "le": h.le.isoformat() + "Z"} for h in historique],
        dossier="api/modeles/",
    )


@admin_ml.post("/modeles/activer")
@role_requis("admin_ml")
def activer():
    d = request.get_json(silent=True) or {}
    nom = os.path.basename(d.get("fichier") or "")
    motif = (d.get("motif") or "").strip()
    if not nom.endswith(".joblib") or not os.path.exists(os.path.join(prediction.DOSSIER_MODELES, nom)):
        return erreur(404, "introuvable", "Ce fichier n’est pas dans le dossier des modèles.")
    if len(motif) < 5:
        return jsonify(erreur="champs_invalides", message="Indiquez pourquoi vous changez de modèle.", champs={"motif": "Indiquez pourquoi vous changez de modèle."}), 422
    r = analyser(nom)
    if r["erreurs"]:
        return erreur(422, "modele_invalide", "Ce modèle ne peut pas être mis en service : " + " ".join(r["erreurs"]))
    actuel = prediction.chemin_modele()
    if actuel and os.path.basename(actuel) == nom:
        return erreur(409, "deja_actif", "Ce modèle est déjà en service.")
    db.session.add(ActivationModele(fichier=nom, empreinte=r["empreinte"], nom=r["nom"], auteur_id=g.utilisateur.id, motif=motif[:500]))
    for m in Utilisateur.query.filter_by(role="medecin", actif=True, valide=True):
        notifier(m.id, f"L’outil d’aide à la classification a été mis à jour : {r['nom']} (seuil {r['seuil']:.2f}).".replace(f"{r['seuil']:.2f}", f"{r['seuil']:.2f}".replace(".", ",")), None)
    db.session.commit()
    return jsonify(actif=nom, modele=prediction.infos())


# ---------- modèle actif et métriques ----------
@admin_ml.get("/vue-ensemble")
@role_requis("admin_ml")
def vue_ensemble():
    try:
        info = prediction.infos()
    except prediction.ModeleIndisponible as e:
        return erreur(503, "modele_indisponible", str(e))
    verif = analyser(info["fichier"]) if os.path.exists(os.path.join(prediction.DOSSIER_MODELES, info["fichier"])) else None
    metriques = lire_metriques(info["fichier"])
    activation = _activation_courante()
    instant = maintenant()
    mois = Analyse.query.filter(Analyse.cree_le >= instant - timedelta(days=30)).all()
    decidees = [a for a in Analyse.query.filter(Analyse.diagnostic_retenu.in_(["benin", "malin"]))]
    faux_neg = [a for a in decidees if a.classe == "benin" and a.diagnostic_retenu == "malin"]
    return jsonify(
        modele={**info, "empreinte": verif["empreinte"] if verif else None, "verification": verif["verification"] if verif else None,
                "avertissements": verif["avertissements"] if verif else []},
        activation={"auteur": activation.auteur.nom, "le": activation.le.isoformat() + "Z", "motif": activation.motif} if activation and activation.fichier == info["fichier"] else None,
        metriques={"test": metriques["test"]["seuil_retenu"], "intervalles": metriques.get("intervalles"), "genere_le": metriques.get("genere_le"),
                   "note": metriques.get("note")} if metriques else None,
        production={
            "predictions_30j": len(mois),
            "malignes_30j": sum(a.classe == "malin" for a in mois),
            "zone_grise_30j": sum(abs(a.probabilite - a.seuil) < 0.1 for a in mois),
            "decisions": len(decidees),
            "desaccords": sum(a.classe != a.diagnostic_retenu for a in decidees),
            "faux_negatifs_possibles": len(faux_neg),
        },
    )


@admin_ml.get("/metriques")
@role_requis("admin_ml")
def metriques():
    nom = os.path.basename(request.args.get("fichier") or "")
    if not nom:
        try:
            nom = prediction.infos()["fichier"]
        except prediction.ModeleIndisponible as e:
            return erreur(503, "modele_indisponible", str(e))
    m = lire_metriques(nom)
    if m is None:
        return erreur(404, "metriques_absentes", f"Pas de métriques pour {nom}. Exécutez la cellule 7.5 du notebook et déposez {_fichier_metriques(nom)} dans api/modeles/.")
    return jsonify(fichier=nom, metriques=m)


# ---------- surveillance ----------
@admin_ml.get("/surveillance")
@role_requis("admin_ml")
def surveillance():
    jours = min(max(int(request.args.get("jours", 90) or 90), 7), 365)
    instant = maintenant()
    analyses = Analyse.query.filter(Analyse.cree_le >= instant - timedelta(days=jours)).order_by(Analyse.cree_le, Analyse.id).all()
    try:
        seuil = prediction.infos()["seuil"]
    except prediction.ModeleIndisponible:
        seuil = None

    # Volume des 30 derniers jours
    debut = (instant - timedelta(days=29)).replace(hour=0, minute=0, second=0, microsecond=0)
    par_jour = Counter(a.cree_le.date().isoformat() for a in analyses if a.cree_le >= debut)
    volume = [{"jour": (debut + timedelta(days=i)).date().isoformat(), "n": par_jour.get((debut + timedelta(days=i)).date().isoformat(), 0)} for i in range(30)]

    # Distribution des probabilités
    histogramme = [0] * 10
    for a in analyses:
        histogramme[min(int(a.probabilite * 10), 9)] += 1

    # Dérive : moyenne des mesures reçues comparée au jeu d'entraînement (WDBC)
    X, _ = _wdbc()
    derive = []
    if analyses:
        recues = pd.DataFrame([a.mesures for a in analyses])
        for c in prediction.COLONNES:
            ref_moy, ref_ecart = float(X[c].mean()), float(X[c].std())
            moy = float(recues[c].mean())
            hors = float(((recues[c] < X[c].min()) | (recues[c] > X[c].max())).mean())
            derive.append({"colonne": c, "moyenne_reference": ref_moy, "moyenne_recue": moy,
                           "ecart_z": (moy - ref_moy) / ref_ecart if ref_ecart else 0.0, "hors_plage": hors})
        derive.sort(key=lambda l: abs(l["ecart_z"]), reverse=True)

    # Importance observée : moyenne des |SHAP| sur les analyses reçues
    somme = defaultdict(float)
    for a in analyses:
        for c in a.explication.get("contributions", []):
            somme[c["colonne"]] += abs(c["contribution"])
    importance = sorted(({"colonne": c, "moyenne": v / len(analyses)} for c, v in somme.items()), key=lambda l: l["moyenne"], reverse=True)

    # Désaccords avec le médecin
    desaccords = [a for a in analyses if a.diagnostic_retenu in ("benin", "malin") and a.diagnostic_retenu != a.classe]
    par_modele = defaultdict(lambda: {"n": 0, "decisions": 0, "accords": 0})
    for a in analyses:
        s = par_modele[a.modele]
        s["n"] += 1
        if a.diagnostic_retenu in ("benin", "malin"):
            s["decisions"] += 1
            s["accords"] += a.diagnostic_retenu == a.classe

    return jsonify(
        jours=jours, total=len(analyses), seuil=seuil, prevalence_entrainement=round(float(_wdbc()[1].mean()), 4),
        part_maligne=round(sum(a.classe == "malin" for a in analyses) / len(analyses), 4) if analyses else None,
        zone_grise=sum(seuil is not None and abs(a.probabilite - seuil) < 0.1 for a in analyses),
        volume=volume, histogramme=histogramme, derive=derive, importance=importance[:10],
        desaccords=[{"id": a.id, "date": a.cree_le.isoformat() + "Z", "dossier": a.patiente_id, "probabilite": a.probabilite,
                     "seuil": a.seuil, "classe": a.classe, "diagnostic_retenu": a.diagnostic_retenu, "modele": a.modele,
                     "type": "faux_negatif" if a.classe == "benin" else "faux_positif"} for a in reversed(desaccords)],
        par_modele=[{"modele": k, **v} for k, v in par_modele.items()],
    )


# ---------- journal des prédictions ----------
def _predictions():
    requete = Analyse.query
    try:
        if request.args.get("du"):
            requete = requete.filter(Analyse.cree_le >= datetime.fromisoformat(request.args["du"]))
        if request.args.get("au"):
            requete = requete.filter(Analyse.cree_le < datetime.fromisoformat(request.args["au"]) + timedelta(days=1))
    except ValueError:
        pass
    if request.args.get("modele"):
        requete = requete.filter(Analyse.modele == request.args["modele"])
    if request.args.get("classe") in ("benin", "malin"):
        requete = requete.filter(Analyse.classe == request.args["classe"])
    if request.args.get("desaccord") == "1":
        requete = requete.filter(Analyse.diagnostic_retenu.in_(["benin", "malin"]), Analyse.diagnostic_retenu != Analyse.classe)
    return requete.order_by(Analyse.cree_le.desc(), Analyse.id.desc())


def _ligne(a):
    return {"id": a.id, "date": a.cree_le.isoformat() + "Z", "dossier": a.patiente_id, "modele": a.modele, "source": a.source,
            "probabilite": a.probabilite, "seuil": a.seuil, "classe": a.classe, "statut": a.statut,
            "diagnostic_retenu": a.diagnostic_retenu,
            "principales": [{"colonne": c["colonne"], "contribution": c["contribution"]} for c in a.explication.get("contributions", [])[:3]]}


@admin_ml.get("/predictions")
@role_requis("admin_ml")
def predictions():
    requete = _predictions()
    page = max(int(request.args.get("page", 1) or 1), 1)
    total = requete.count()
    modeles_vus = [m for (m,) in db.session.query(Analyse.modele).distinct()]
    return jsonify(lignes=[_ligne(a) for a in requete.offset((page - 1) * 25).limit(25)], total=total, page=page,
                   pages=max(math.ceil(total / 25), 1), modeles=modeles_vus)


@admin_ml.get("/predictions.csv")
@role_requis("admin_ml")
def predictions_csv():
    tampon = io.StringIO()
    tampon.write("﻿")
    ecrivain = csv.writer(tampon, delimiter=";")
    ecrivain.writerow(["id", "date", "dossier", "modele", "source", "probabilite_malin", "seuil", "classe", "statut", "diagnostic_retenu"]
                      + [f"shap_{i}" for i in (1, 2, 3)] + prediction.COLONNES)
    for a in _predictions().limit(20000):
        top = [f"{c['colonne']}={c['contribution']:+.4f}" for c in a.explication.get("contributions", [])[:3]]
        ecrivain.writerow([a.id, a.cree_le.isoformat(timespec="seconds"), a.patiente_id, a.modele, a.source, f"{a.probabilite:.6f}",
                           a.seuil, a.classe, a.statut, a.diagnostic_retenu or ""] + top + [a.mesures[c] for c in prediction.COLONNES])
    return Response(tampon.getvalue(), mimetype="text/csv",
                    headers={"Content-Disposition": f"attachment; filename=amal-predictions-{datetime.now():%Y-%m-%d}.csv"})
