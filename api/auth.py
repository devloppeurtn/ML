"""Module Auth : comptes et jetons JWT."""
import hashlib
import re
import secrets
from datetime import datetime, timezone

from flask import Blueprint, current_app, g, jsonify, request
from flask_jwt_extended import create_access_token, get_jwt

import courriel
from extensions import db
from modeles_bd import JetonRevoque, LienReinitialisation, Utilisateur, maintenant
from notifications import notifier
from securite import EMAIL, erreur, limite_connexion, role_requis, verifier_mot_de_passe_fort

auth = Blueprint("auth", __name__, url_prefix="/api/auth")

# Seuls ces rôles peuvent créer leur compte eux-mêmes.
# Les administrateurs sont créés par l'établissement ou par l'équipe ML.
ROLES_INSCRIPTION = ("patiente", "medecin")

ESPACE_PAR_ROLE = {
    "patiente": "/patiente",
    "medecin": "/medecin",
    "admin_hopital": "/admin-hopital",
    "admin_ml": "/admin-ml",
}


def _donnees():
    return request.get_json(silent=True) or {}


def _jeton_pour(utilisateur, rester_connecte=False):
    duree = current_app.config["DUREE_RESTER_CONNECTE"] if rester_connecte else current_app.config["JWT_ACCESS_TOKEN_EXPIRES"]
    return create_access_token(
        identity=str(utilisateur.id),
        additional_claims={"role": utilisateur.role, "nom": utilisateur.nom},
        expires_delta=duree,
    )


def _reponse_connexion(utilisateur, rester_connecte=False, code=200):
    return jsonify(
        jeton=_jeton_pour(utilisateur, rester_connecte),
        utilisateur=utilisateur.en_json(),
        espace=ESPACE_PAR_ROLE[utilisateur.role],
    ), code


def creer_lien_mot_de_passe(utilisateur, duree):
    """Lien à usage unique pour choisir un mot de passe. Seule l'empreinte du jeton est stockée."""
    jeton = secrets.token_urlsafe(32)
    db.session.add(LienReinitialisation(
        utilisateur_id=utilisateur.id,
        empreinte=hashlib.sha256(jeton.encode()).hexdigest(),
        expire_le=maintenant() + duree,
    ))
    return f"{current_app.config['ADRESSE_SITE']}/reinitialiser?jeton={jeton}"


@auth.post("/inscription")
def inscription():
    d = _donnees()
    nom = (d.get("nom") or "").strip()
    email = (d.get("email") or "").strip().lower()
    mdp = d.get("mot_de_passe") or ""
    role = d.get("role") or "patiente"
    rpps = re.sub(r"\s", "", d.get("rpps") or "")

    champs = {}
    if not 2 <= len(nom) <= 120:
        champs["nom"] = "Indiquez votre nom complet."
    if not EMAIL.match(email):
        champs["email"] = "Adresse e-mail invalide."
    probleme = verifier_mot_de_passe_fort(mdp)
    if probleme:
        champs["mot_de_passe"] = probleme
    if role not in ROLES_INSCRIPTION:
        champs["role"] = "Ce type de compte est créé par un administrateur."
    if role == "medecin" and not re.fullmatch(r"\d{11}", rpps):
        champs["rpps"] = "Le numéro RPPS doit contenir 11 chiffres."
    if not d.get("conditions_acceptees"):
        champs["conditions_acceptees"] = "Acceptez les conditions pour créer un compte."
    if champs:
        return jsonify(erreur="champs_invalides", message="Certains champs sont à corriger.", champs=champs), 422

    if Utilisateur.query.filter_by(email=email).first():
        return jsonify(erreur="email_existe", message="Un compte existe déjà avec cette adresse.",
                       champs={"email": "Un compte existe déjà avec cette adresse."}), 409

    medecin = role == "medecin"
    utilisateur = Utilisateur(nom=nom, email=email, role=role, rpps=rpps if medecin else None, valide=not medecin)
    utilisateur.definir_mot_de_passe(mdp)
    db.session.add(utilisateur)
    if medecin:
        # Un médecin accède aux dossiers de patientes : l'établissement vérifie d'abord son numéro RPPS.
        db.session.flush()
        for admin in Utilisateur.query.filter_by(role="admin_hopital", actif=True):
            notifier(admin.id, f"Nouveau compte médecin à vérifier : {nom} (RPPS {rpps}).", "/admin-hopital/comptes?statut=en_attente")
        db.session.commit()
        return jsonify(en_attente=True, message="Compte créé. L’établissement vérifie votre numéro RPPS : vous recevrez l’accès dès sa validation."), 201
    utilisateur.derniere_connexion = maintenant()
    db.session.commit()
    return _reponse_connexion(utilisateur, code=201)


@auth.post("/connexion")
def connexion():
    d = _donnees()
    email = (d.get("email") or "").strip().lower()
    mdp = d.get("mot_de_passe") or ""

    if limite_connexion.bloque(email):
        return erreur(429, "trop_de_tentatives", "Trop de tentatives. Réessayez dans quelques minutes.")

    utilisateur = Utilisateur.query.filter_by(email=email).first()
    if utilisateur is None or not utilisateur.verifier_mot_de_passe(mdp):
        limite_connexion.noter_echec(email)
        return erreur(401, "identifiants_incorrects", "Adresse e-mail ou mot de passe incorrect.")
    if not utilisateur.actif:
        return erreur(403, "compte_desactive", "Ce compte a été désactivé. Contactez votre établissement.")
    if not utilisateur.valide:
        return erreur(403, "compte_en_attente", "Votre compte médecin est en cours de vérification par l’établissement.")

    limite_connexion.effacer(email)
    utilisateur.derniere_connexion = maintenant()
    db.session.commit()
    return _reponse_connexion(utilisateur, rester_connecte=bool(d.get("rester_connecte")))


@auth.get("/moi")
@role_requis()
def moi():
    return jsonify(utilisateur=g.utilisateur.en_json(), espace=ESPACE_PAR_ROLE[g.utilisateur.role])


@auth.post("/deconnexion")
@role_requis()
def deconnexion():
    infos = get_jwt()
    expire = datetime.fromtimestamp(infos["exp"], tz=timezone.utc).replace(tzinfo=None)
    db.session.add(JetonRevoque(jti=infos["jti"], expire_le=expire))
    db.session.commit()
    return jsonify(message="Session fermée.")


@auth.post("/mot-de-passe-oublie")
def mot_de_passe_oublie():
    email = (_donnees().get("email") or "").strip().lower()
    reponse = {"message": "Si un compte existe pour cette adresse, un lien de réinitialisation vient d’être envoyé."}
    if not EMAIL.match(email):
        return jsonify(erreur="champs_invalides", message="Adresse e-mail invalide.", champs={"email": "Adresse e-mail invalide."}), 422

    utilisateur = Utilisateur.query.filter_by(email=email, actif=True).first()
    if utilisateur:
        duree = current_app.config["DUREE_LIEN_REINITIALISATION"]
        lien = creer_lien_mot_de_passe(utilisateur, duree)
        db.session.commit()
        courriel.reinitialisation(utilisateur, lien, int(duree.total_seconds() // 60))
        if current_app.config["MODE_DEV"]:
            reponse["lien_dev"] = lien
    # Même réponse que le compte existe ou non : on ne révèle pas quelles adresses sont inscrites.
    return jsonify(reponse)


@auth.post("/reinitialiser")
def reinitialiser():
    d = _donnees()
    jeton = d.get("jeton") or ""
    mdp = d.get("mot_de_passe") or ""
    lien = LienReinitialisation.query.filter_by(empreinte=hashlib.sha256(jeton.encode()).hexdigest()).first()
    if lien is None or lien.utilise or lien.expire_le < maintenant():
        return erreur(400, "lien_invalide", "Ce lien n’est plus valable. Demandez-en un nouveau.")
    probleme = verifier_mot_de_passe_fort(mdp)
    if probleme:
        return jsonify(erreur="champs_invalides", message=probleme, champs={"mot_de_passe": probleme}), 422

    utilisateur = db.session.get(Utilisateur, lien.utilisateur_id)
    utilisateur.definir_mot_de_passe(mdp)
    lien.utilise = True
    db.session.commit()
    return jsonify(message="Mot de passe modifié. Vous pouvez vous connecter.")
