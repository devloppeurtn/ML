# ============================================================================
# 7.5 Export des métriques pour l'espace admin ML d'Amal
# ----------------------------------------------------------------------------
# À coller dans le notebook juste après la cellule 7.4, puis exécuter.
# Elle produit metriques_amal.json, à déposer dans api/modeles/ à côté de
# modele_amal.joblib. Elle n'utilise que des variables déjà calculées :
# tableau_resultats (7), meilleur_nom (7.1), seuil_final (7.2),
# proba_malin_test et y_test (7.2), rappel_bas/haut et auc_bas/haut (7.3).
# ============================================================================
import json
import math
from datetime import datetime

import numpy as np
from sklearn.metrics import confusion_matrix, precision_recall_curve, roc_curve


def _propre(valeur):
    """Convertit les types numpy et remplace NaN par null pour le JSON."""
    if isinstance(valeur, (np.integer,)):
        return int(valeur)
    if isinstance(valeur, (np.floating, float)):
        return None if math.isnan(valeur) else round(float(valeur), 4)
    return valeur


def _metriques_au_seuil(y_vrai, proba, seuil):
    y_pred = (proba >= seuil).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_vrai, y_pred, labels=[0, 1]).ravel()
    return {
        "seuil": round(float(seuil), 2),
        "rappel": _propre(tp / (tp + fn) if tp + fn else 0.0),
        "specificite": _propre(tn / (tn + fp) if tn + fp else 0.0),
        "precision": _propre(tp / (tp + fp) if tp + fp else 1.0),
        "accuracy": _propre((tp + tn) / len(y_vrai)),
        "faux_negatifs": int(fn),
        "faux_positifs": int(fp),
    }


def _alleger(xs, ys, nombre=60):
    """Garde au plus `nombre` points d'une courbe (assez pour la dessiner)."""
    indices = np.unique(np.linspace(0, len(xs) - 1, min(nombre, len(xs))).astype(int))
    return [_propre(xs[i]) for i in indices], [_propre(ys[i]) for i in indices]


def exporter_metriques(chemin, nom_modele, seuil, y_test, proba_test, tableau, intervalles=None, n_train=None, note=None):
    y_vrai = np.asarray(y_test).astype(int)
    proba = np.asarray(proba_test, dtype=float)
    fpr, tpr, _ = roc_curve(y_vrai, proba, drop_intermediate=False)
    precision, rappel, _ = precision_recall_curve(y_vrai, proba)
    roc_x, roc_y = _alleger(fpr, tpr)
    pr_x, pr_y = _alleger(rappel[::-1], precision[::-1])
    retenu = _metriques_au_seuil(y_vrai, proba, seuil)
    defaut = _metriques_au_seuil(y_vrai, proba, 0.5)
    from sklearn.metrics import roc_auc_score

    auc = _propre(roc_auc_score(y_vrai, proba))
    retenu["auc"] = defaut["auc"] = auc
    tn, fp, fn, tp = confusion_matrix(y_vrai, (proba >= seuil).astype(int), labels=[0, 1]).ravel()
    contenu = {
        "version": 1,
        "genere_le": datetime.now().isoformat(timespec="seconds"),
        "modele": nom_modele,
        "seuil": round(float(seuil), 2),
        "note": note,
        "donnees": {"source": "WDBC (569 cas)", "n_train": n_train, "n_test": int(len(y_vrai)), "malins_test": int(y_vrai.sum())},
        "test": {"seuil_defaut": defaut, "seuil_retenu": retenu},
        "intervalles": intervalles,
        "matrice": {"vrais_negatifs": int(tn), "faux_positifs": int(fp), "faux_negatifs": int(fn), "vrais_positifs": int(tp)},
        "seuils": [_metriques_au_seuil(y_vrai, proba, s) for s in np.arange(0.01, 1.0, 0.01)],
        "roc": {"fpr": roc_x, "tpr": roc_y},
        "pr": {"rappel": pr_x, "precision": pr_y},
        "comparaison": [{k: _propre(v) for k, v in ligne.items()} for ligne in tableau.to_dict(orient="records")],
    }
    with open(chemin, "w", encoding="utf-8") as f:
        json.dump(contenu, f, ensure_ascii=False, indent=1)
    return contenu


if "tableau_resultats" in globals():  # exécutée dans le notebook (rien ne se passe si le fichier est importé)
    exporter_metriques(
        "metriques_amal.json",
        meilleur_nom,
        seuil_final,
        y_test,
        proba_malin_test,
        tableau_resultats,
        intervalles={"rappel": [_propre(rappel_bas), _propre(rappel_haut)], "auc": [_propre(auc_bas), _propre(auc_haut)]},
        n_train=int(len(y_train)),
    )
    print("Métriques enregistrées : metriques_amal.json")
    files.download("metriques_amal.json")
