"""Module SHAP : quelles mesures ont rapproché le résultat de « malin » ou de « bénin ».

Même méthode que le notebook : PermutationExplainer sur la probabilité d'être malin,
avec un fond de 100 cas du jeu WDBC.
"""
import threading

import numpy as np
import pandas as pd
import shap
from sklearn.datasets import load_breast_cancer

import prediction

_verrou = threading.Lock()
_explicateurs = {}
_fond = None


def fond():
    """100 cas du jeu WDBC (le même que celui du notebook) servent de référence."""
    global _fond
    if _fond is None:
        donnees = load_breast_cancer()
        X = pd.DataFrame(donnees.data, columns=prediction.COLONNES)
        _fond = X.sample(100, random_state=42)
    return _fond


def plages():
    """Valeurs minimales et maximales observées dans WDBC, pour aider à vérifier une saisie."""
    X = pd.DataFrame(load_breast_cancer().data, columns=prediction.COLONNES)
    return {c: {"min": float(X[c].min()), "max": float(X[c].max())} for c in prediction.COLONNES}


def _explicateur_partage():
    """Un explicateur par modèle : activer un autre modèle en crée un nouveau."""
    p = prediction.paquet()
    with _verrou:
        if _explicateurs.get("modele") is not p:
            colonnes = p["colonnes"]

            def proba_malin(donnees):
                return p["modele"].predict_proba(pd.DataFrame(donnees, columns=colonnes))[:, 1]

            masque = shap.maskers.Independent(fond()[colonnes], max_samples=100)
            _explicateurs.update(modele=p, explicateur=shap.PermutationExplainer(proba_malin, masque), paquet=p)
        return _explicateurs["explicateur"], _explicateurs["paquet"]


def expliquer(mesures):
    """Liste des 30 contributions, de la plus forte à la plus faible (en valeur absolue)."""
    explicateur, p = _explicateur_partage()
    X = prediction.tableau(mesures, p)
    resultat = explicateur(X, max_evals=2 * X.shape[1] + 1, silent=True)
    contributions = np.asarray(resultat.values[0], dtype=float)
    lignes = [
        {"colonne": c, "valeur": float(X.iloc[0][c]), "contribution": float(v)}
        for c, v in zip(X.columns, contributions)
    ]
    lignes.sort(key=lambda l: abs(l["contribution"]), reverse=True)
    return {"base": float(np.asarray(resultat.base_values).ravel()[0]), "contributions": lignes}
