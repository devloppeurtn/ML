"""Vérification du rôle dans chaque route, et règles de validation communes."""
import re
import time
from collections import defaultdict, deque
from functools import wraps

from flask import g, jsonify
from flask_jwt_extended import get_jwt_identity, verify_jwt_in_request

from extensions import db
from modeles_bd import Utilisateur

EMAIL = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")


def erreur(code_http, code, message):
    return jsonify(erreur=code, message=message), code_http


def role_requis(*roles):
    """Décorateur : la route n'est accessible qu'aux rôles donnés.

    Le rôle est relu dans la base à chaque appel : un compte désactivé ou dont le rôle
    a changé perd l'accès tout de suite, même avec un jeton encore valide.
    """

    def decorateur(vue):
        @wraps(vue)
        def enveloppe(*args, **kwargs):
            verify_jwt_in_request()
            utilisateur = db.session.get(Utilisateur, int(get_jwt_identity()))
            if utilisateur is None or not utilisateur.actif or not utilisateur.valide:
                return erreur(401, "compte_indisponible", "Ce compte n’est plus actif.")
            if roles and utilisateur.role not in roles:
                return erreur(403, "acces_refuse", "Cet espace n’est pas accessible avec votre rôle.")
            g.utilisateur = utilisateur
            return vue(*args, **kwargs)

        return enveloppe

    return decorateur


def verifier_mot_de_passe_fort(mdp):
    if len(mdp) < 10:
        return "Le mot de passe doit faire au moins 10 caractères."
    if not re.search(r"\d", mdp) or not re.search(r"[A-Za-zÀ-ÿ]", mdp):
        return "Le mot de passe doit contenir au moins une lettre et un chiffre."
    return None


class LimiteTentatives:
    """Bloque une adresse après 5 échecs de connexion en 10 minutes (par processus)."""

    def __init__(self, maximum=5, fenetre=600):
        self.maximum = maximum
        self.fenetre = fenetre
        self.echecs = defaultdict(deque)

    def _nettoyer(self, cle):
        file = self.echecs[cle]
        limite = time.monotonic() - self.fenetre
        while file and file[0] < limite:
            file.popleft()
        return file

    def bloque(self, cle):
        return len(self._nettoyer(cle)) >= self.maximum

    def noter_echec(self, cle):
        self._nettoyer(cle).append(time.monotonic())

    def effacer(self, cle):
        self.echecs.pop(cle, None)


limite_connexion = LimiteTentatives()
