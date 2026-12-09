"""Boîte de test (développement uniquement) : les e-mails enregistrés dans api/courriels_dev/.

N'existe pas en production (AMAL_MODE_DEV=0) et ne répond qu'aux requêtes venant de la machine elle-même.
"""
import json
import os

from flask import Blueprint, current_app, jsonify, request

from securite import erreur

boite_de_test = Blueprint("boite_de_test", __name__, url_prefix="/api/dev")
LOCALES = {"127.0.0.1", "::1"}


def _autorise():
    return current_app.config.get("MODE_DEV") and not current_app.config.get("SMTP_HOTE") and request.remote_addr in LOCALES


@boite_de_test.get("/courriels")
def lister():
    if not _autorise():
        return erreur(404, "introuvable", "Adresse inconnue.")
    dossier = current_app.config.get("DOSSIER_COURRIELS_DEV")
    noms = sorted((f for f in os.listdir(dossier) if f.endswith(".json")), reverse=True)[:50] if dossier and os.path.isdir(dossier) else []
    courriels = []
    for nom in noms:
        with open(os.path.join(dossier, nom), encoding="utf-8") as f:
            courriels.append({"id": nom[:-5], **json.load(f)})
    return jsonify(courriels=courriels, dossier="api/courriels_dev/")


@boite_de_test.delete("/courriels")
def vider():
    if not _autorise():
        return erreur(404, "introuvable", "Adresse inconnue.")
    dossier = current_app.config.get("DOSSIER_COURRIELS_DEV")
    if dossier and os.path.isdir(dossier):
        for nom in os.listdir(dossier):
            if nom.endswith((".json", ".eml")):
                os.remove(os.path.join(dossier, nom))
    return jsonify(message="Boîte vidée.")
