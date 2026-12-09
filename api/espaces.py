"""Une route par espace : chacune n'accepte que son rôle.

Les vraies données de chaque espace arrivent dans les parties 3 à 6.
"""
from flask import Blueprint, g, jsonify

from securite import role_requis

espaces = Blueprint("espaces", __name__, url_prefix="/api/espaces")


def _accueil(nom_espace):
    return jsonify(espace=nom_espace, bienvenue=f"Bonjour {g.utilisateur.nom}", utilisateur=g.utilisateur.en_json())


@espaces.get("/patiente")
@role_requis("patiente")
def patiente():
    return _accueil("patiente")


@espaces.get("/medecin")
@role_requis("medecin")
def medecin():
    return _accueil("medecin")


@espaces.get("/admin-hopital")
@role_requis("admin_hopital")
def admin_hopital():
    return _accueil("admin_hopital")


@espaces.get("/admin-ml")
@role_requis("admin_ml")
def admin_ml():
    return _accueil("admin_ml")
