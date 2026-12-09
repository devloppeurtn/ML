# ============================================================================
# 7.6 Export complet pour le site Amal (espace admin ML)
# ----------------------------------------------------------------------------
# À exécuter après la 7.5. Produit export_site_amal.zip, qui contient :
#   - resultats_notebook.json : pour chaque modèle, ses métriques, ses
#     probabilités sur le jeu de test et ses réglages ; le jeu de test lui-même ;
#     les probabilités hors pli (courbe du seuil) et les tirages bootstrap ;
#   - modeles/<nom>.joblib : chaque modèle, pour le tester en direct sur le site
#     (les modèles Keras sont enregistrés en .keras).
# Enregistrer aussi le notebook exécuté (Fichier > Télécharger > .ipynb) :
# le site affiche chaque section avec ses sorties.
# Déposer le zip (décompressé) et le .ipynb dans api/modeles/notebook/.
# ============================================================================
import json
import math
import os
import re
import shutil
import unicodedata
from datetime import datetime

import joblib
import numpy as np
import pandas as pd


def _json(valeur):
    """Rend une valeur sérialisable en JSON (numpy, NaN, DataFrame...)."""
    if isinstance(valeur, dict):
        return {str(k): _json(v) for k, v in valeur.items()}
    if isinstance(valeur, (list, tuple)):
        return [_json(v) for v in valeur]
    if isinstance(valeur, np.ndarray):
        return _json(valeur.tolist())
    if isinstance(valeur, (np.integer,)):
        return int(valeur)
    if isinstance(valeur, (np.floating, float)):
        return None if math.isnan(valeur) or math.isinf(valeur) else round(float(valeur), 6)
    if isinstance(valeur, (np.bool_,)):
        return bool(valeur)
    if isinstance(valeur, (str, int, bool)) or valeur is None:
        return valeur
    return str(valeur)


def _slug(nom):
    texte = unicodedata.normalize("NFKD", nom).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "_", texte.lower()).strip("_") or "modele"


def _reglages(modele):
    """Réglages lisibles du modèle (dernière étape d'un Pipeline)."""
    etape = modele.steps[-1][1] if hasattr(modele, "steps") else modele
    try:
        params = etape.get_params(deep=False)
    except Exception:
        return {"type": type(etape).__name__}
    garde = {k: v for k, v in params.items() if isinstance(v, (int, float, str, bool)) or v is None}
    return {"type": type(etape).__name__, **{k: _json(v) for k, v in list(garde.items())[:25]}}


def _probas(modele, X):
    """Probabilité de malignité sur X, quel que soit le type de modèle."""
    if hasattr(modele, "predict_proba"):
        p = modele.predict_proba(X)
        return np.asarray(p)[:, 1] if np.ndim(p) == 2 else np.asarray(p).ravel()
    sortie = np.asarray(modele.predict(np.asarray(X, dtype="float32"), verbose=0))
    return sortie[:, 1] if sortie.ndim == 2 and sortie.shape[1] == 2 else sortie.ravel()


dossier_export = "export_site_amal"
shutil.rmtree(dossier_export, ignore_errors=True)
os.makedirs(os.path.join(dossier_export, "modeles"))

modeles_exportes = []
for nom, modele in modeles_finaux.items():
    ligne = next((r for r in resultats.values() if r.get("modele") == nom), {})
    fiche = {"nom": nom, "metriques": _json({k: v for k, v in ligne.items() if k not in ("membre", "modele")}),
             "reglages": _reglages(modele), "fichier": None, "bibliotheque": type(modele).__module__.split(".")[0]}
    if hasattr(modele, "steps"):
        fiche["bibliotheque"] = type(modele.steps[-1][1]).__module__.split(".")[0]
    try:
        fiche["probas_test"] = _json(np.round(_probas(modele, X_test), 6))
    except Exception as erreur:
        fiche["probas_test"] = None
        print("Probabilités indisponibles pour", nom, ":", erreur)
    try:
        if fiche["bibliotheque"] in ("keras", "tensorflow", "tf_keras"):
            fichier = _slug(nom) + ".keras"
            modele.save(os.path.join(dossier_export, "modeles", fichier))
        else:
            fichier = _slug(nom) + ".joblib"
            joblib.dump({"nom": nom, "modele": modele, "seuil": 0.5, "colonnes": colonnes_mesures},
                        os.path.join(dossier_export, "modeles", fichier))
        fiche["fichier"] = fichier
    except Exception as erreur:
        print("Modèle non enregistré :", nom, ":", erreur)
    modeles_exportes.append(fiche)
    print("Exporté :", nom, "(" + fiche["bibliotheque"] + ")")

export = {
    "version": 1,
    "genere_le": datetime.now().isoformat(timespec="seconds"),
    "graine": SEED,
    "colonnes": colonnes_mesures,
    "modele_retenu": meilleur_nom,
    "seuil_retenu": seuil_final,
    "test": {"X": _json(np.round(X_test.values, 6)), "y": _json(y_test.values), "index": _json(X_test.index.values)},
    "modeles": modeles_exportes,
    "seuil_hors_pli": {"y": _json(y_train.values), "proba": _json(np.round(proba_malin_hors_pli, 6))},
    "bootstrap": {"rappel": _json(np.round(rappels_bootstrap, 4)), "auc": _json(np.round(aucs_bootstrap, 4))},
}
with open(os.path.join(dossier_export, "resultats_notebook.json"), "w", encoding="utf-8") as f:
    json.dump(export, f, ensure_ascii=False)

shutil.make_archive("export_site_amal", "zip", dossier_export)
print("Export complet :", len(modeles_exportes), "modèles -> export_site_amal.zip")
try:
    files.download("export_site_amal.zip")
except Exception:
    pass
