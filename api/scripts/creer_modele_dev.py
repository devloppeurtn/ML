"""Crée un modèle de DÉVELOPPEMENT au même format que celui exporté par le notebook.

Il permet de faire tourner Amal avant d'avoir le vrai fichier modele_amal.joblib.
Données : le jeu WDBC fourni avec scikit-learn (le même que wdbc.data).

    .venv\\Scripts\\python scripts\\creer_modele_dev.py
"""
import os

import joblib
import numpy as np
import pandas as pd
from sklearn.datasets import load_breast_cancer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import recall_score, roc_auc_score
from sklearn.model_selection import StratifiedKFold, cross_val_predict, train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

SEED = 42
MESURES = ["radius", "texture", "perimeter", "area", "smoothness", "compactness",
           "concavity", "concave_points", "symmetry", "fractal_dimension"]
COLONNES = [f"{m}_{s}" for s in ["mean", "se", "worst"] for m in MESURES]


def charger_wdbc():
    donnees = load_breast_cancer()
    X = pd.DataFrame(donnees.data, columns=COLONNES)   # même ordre que le notebook
    y = pd.Series(1 - donnees.target, name="cible")     # scikit-learn : 0 = malin ; ici 1 = malin
    return X, y


def main():
    X, y = charger_wdbc()
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.3, stratify=y, random_state=SEED)  # protocole du notebook (70 / 30)

    modele = make_pipeline(StandardScaler(), LogisticRegression(C=0.5, max_iter=5000, random_state=SEED))
    validation = StratifiedKFold(n_splits=10, shuffle=True, random_state=SEED)

    # Même règle que le notebook : le seuil le plus élevé qui garde un rappel d'au moins 98 %
    proba_hors_pli = cross_val_predict(modele, X_train, y_train, cv=validation, method="predict_proba")[:, 1]
    seuil = 0.5
    for s in np.arange(0.05, 0.96, 0.01):
        if recall_score(y_train, (proba_hors_pli >= s).astype(int)) >= 0.98:
            seuil = s
    seuil = round(float(seuil), 2)

    modele.fit(X_train, y_train)
    proba_test = modele.predict_proba(X_test)[:, 1]
    print("Seuil retenu :", seuil)
    print("Rappel test :", round(recall_score(y_test, (proba_test >= seuil).astype(int)), 3))
    print("AUC test :", round(roc_auc_score(y_test, proba_test), 3))

    paquet = {
        "nom": "Régression logistique (modèle de développement)",
        "modele": modele,
        "seuil": seuil,
        "colonnes": COLONNES,
        "dev": True,
    }
    dossier = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "modeles")
    chemin = os.path.join(dossier, "modele_amal_dev.joblib")
    joblib.dump(paquet, chemin)
    print("Enregistré :", chemin)

    # Métriques au format de la cellule 7.5 du notebook, pour l'espace admin ML
    tableau = comparer_modeles(X_train, y_train, X_test, y_test, validation, modele)
    generateur = np.random.RandomState(SEED)
    y_np = y_test.values
    pred = (proba_test >= seuil).astype(int)
    rappels, aucs = [], []
    for _ in range(1000):
        i = generateur.randint(0, len(y_np), len(y_np))
        rappels.append(recall_score(y_np[i], pred[i]))
        aucs.append(roc_auc_score(y_np[i], proba_test[i]))
    cellule = charger_cellule_notebook()
    cellule.exporter_metriques(
        os.path.join(dossier, "metriques_amal_dev.json"), paquet["nom"], seuil, y_test, proba_test, tableau,
        intervalles={"rappel": [round(float(np.percentile(rappels, 2.5)), 4), round(float(np.percentile(rappels, 97.5)), 4)],
                     "auc": [round(float(np.percentile(aucs, 2.5)), 4), round(float(np.percentile(aucs, 97.5)), 4)]},
        n_train=len(y_train),
        note="Modèle de développement : métriques calculées par scripts/creer_modele_dev.py, pas par le notebook.",
    )
    print("Métriques enregistrées : metriques_amal_dev.json")


def charger_cellule_notebook():
    """La même fonction d'export que la cellule 7.5 du notebook (un seul code pour les deux)."""
    import importlib.util

    chemin = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "notebook", "cellule_7_5_export_metriques.py")
    spec = importlib.util.spec_from_file_location("cellule_7_5", os.path.abspath(chemin))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def comparer_modeles(X_train, y_train, X_test, y_test, validation, modele_retenu):
    """Petit tableau comparatif au format du notebook (section 7), pour le développement."""
    from sklearn.base import clone
    from sklearn.ensemble import RandomForestClassifier
    from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, fbeta_score, make_scorer, precision_score
    from sklearn.model_selection import cross_validate
    from sklearn.neighbors import KNeighborsClassifier
    from sklearn.svm import SVC
    from sklearn.tree import DecisionTreeClassifier

    candidats = [
        ("Membre 2", "Régression logistique (modèle de développement)", modele_retenu),
        ("Membre 2", "SVM", make_pipeline(StandardScaler(), SVC(probability=True, random_state=SEED))),
        ("Membre 2", "KNN", make_pipeline(StandardScaler(), KNeighborsClassifier(n_neighbors=7))),
        ("Membre 3", "Arbre de décision", DecisionTreeClassifier(max_depth=4, random_state=SEED)),
        ("Membre 3", "Random Forest", RandomForestClassifier(n_estimators=300, random_state=SEED)),
    ]
    lignes = []
    for membre, nom, m in candidats:
        m = clone(m)
        cv = cross_validate(m, X_train, y_train, cv=validation,
                            scoring={"rappel": "recall", "auc": "roc_auc", "f2": make_scorer(fbeta_score, beta=2)})
        m.fit(X_train, y_train)
        proba = m.predict_proba(X_test)[:, 1]
        pred = (proba >= 0.5).astype(int)
        tn, fp, fn, tp = confusion_matrix(y_test, pred).ravel()
        lignes.append({
            "membre": membre, "modele": nom, "rappel": recall_score(y_test, pred), "specificite": tn / (tn + fp),
            "precision": precision_score(y_test, pred), "f1": f1_score(y_test, pred), "f2": fbeta_score(y_test, pred, beta=2),
            "accuracy": accuracy_score(y_test, pred), "auc": roc_auc_score(y_test, proba), "faux_negatifs": fn, "faux_positifs": fp,
            "rappel_cv": cv["test_rappel"].mean(), "auc_cv": cv["test_auc"].mean(), "f2_cv": cv["test_f2"].mean(),
        })
    return pd.DataFrame(lignes).sort_values(by=["rappel", "auc"], ascending=False)


if __name__ == "__main__":
    main()
