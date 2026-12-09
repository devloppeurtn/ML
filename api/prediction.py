"""Module Prédiction : charge le modèle actif et classe une analyse.

Quel modèle ? Dans cet ordre :
1. le dernier modèle activé par l'admin ML (table activations_modele), s'il est toujours dans api/modeles/ ;
2. la variable d'environnement MODELE_PATH ;
3. api/modeles/modele_amal.joblib (exporté par la partie 7.4 du notebook) ;
4. api/modeles/modele_amal_dev.joblib (modèle de développement).

Sécurité : un fichier joblib peut exécuter du code au chargement. Amal ne charge donc que les
fichiers déposés dans api/modeles/ sur le serveur ; aucun modèle ne s'envoie par le site.
"""
import os
import threading

import joblib
import pandas as pd

DOSSIER_MODELES = os.path.join(os.path.dirname(os.path.abspath(__file__)), "modeles")
MESURES = ["radius", "texture", "perimeter", "area", "smoothness", "compactness",
           "concavity", "concave_points", "symmetry", "fractal_dimension"]
COLONNES = [f"{m}_{s}" for s in ["mean", "se", "worst"] for m in MESURES]

_verrou = threading.Lock()
_cache = {}  # chemin -> (date de modification, paquet)


class ModeleIndisponible(Exception):
    pass


def chemin_par_defaut():
    candidats = [os.environ.get("MODELE_PATH"), os.path.join(DOSSIER_MODELES, "modele_amal.joblib"),
                 os.path.join(DOSSIER_MODELES, "modele_amal_dev.joblib")]
    for chemin in candidats:
        if chemin and os.path.exists(chemin):
            return chemin
    return None


def fichier_active():
    """Nom du fichier activé par l'admin ML, ou None (aucune activation, ou hors contexte d'application)."""
    try:
        from modeles_bd import ActivationModele

        derniere = ActivationModele.query.order_by(ActivationModele.le.desc(), ActivationModele.id.desc()).first()
    except Exception:  # pas de base disponible (script, test isolé)
        return None
    return derniere.fichier if derniere else None


def chemin_modele():
    nom = fichier_active()
    if nom:
        chemin = os.path.join(DOSSIER_MODELES, os.path.basename(nom))
        if os.path.exists(chemin):
            return chemin
    return chemin_par_defaut()


def charger(chemin):
    """Charge et vérifie un paquet {nom, modele, seuil, colonnes}. Mis en cache tant que le fichier ne change pas."""
    date = os.path.getmtime(chemin)
    with _verrou:
        en_cache = _cache.get(chemin)
        if en_cache and en_cache[0] == date:
            return en_cache[1]
        p = joblib.load(chemin)
        if not isinstance(p, dict):
            raise ModeleIndisponible("Le fichier ne contient pas un paquet Amal (dictionnaire attendu).")
        manquant = {"modele", "seuil", "colonnes"} - set(p)
        if manquant:
            raise ModeleIndisponible(f"Le fichier du modèle est incomplet : {', '.join(sorted(manquant))}.")
        p.setdefault("nom", "Modèle Amal")
        p["fichier"] = os.path.basename(chemin)
        _cache[chemin] = (date, p)
        return p


def paquet():
    """Le modèle actif."""
    chemin = chemin_modele()
    if chemin is None:
        raise ModeleIndisponible("Aucun modèle n’est installé sur le serveur.")
    return charger(chemin)


def infos():
    p = paquet()
    return {"nom": p["nom"], "seuil": float(p["seuil"]), "colonnes": list(p["colonnes"]),
            "developpement": bool(p.get("dev")), "fichier": p["fichier"]}


def tableau(mesures, p=None):
    """Une ligne, dans l'ordre exact des colonnes attendues par le modèle."""
    colonnes = (p or paquet())["colonnes"]
    return pd.DataFrame([[float(mesures[c]) for c in colonnes]], columns=colonnes)


def predire(mesures):
    p = paquet()
    probabilite = float(p["modele"].predict_proba(tableau(mesures, p))[0, 1])
    seuil = float(p["seuil"])
    return {
        "probabilite": probabilite,
        "classe": "malin" if probabilite >= seuil else "benin",
        "seuil": seuil,
        "modele": p["nom"],
    }
