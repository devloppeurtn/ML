"""Configuration de l'API, lue dans les variables d'environnement (.env)."""
import os
from datetime import timedelta

DOSSIER = os.path.dirname(os.path.abspath(__file__))


def charger_env(chemin=os.path.join(DOSSIER, ".env")):
    """Lit api/.env (CLE=valeur) pour le développement local. Les variables déjà définies l'emportent."""
    if not os.path.exists(chemin):
        return
    with open(chemin, encoding="utf-8") as f:
        for ligne in f:
            ligne = ligne.strip()
            if ligne and not ligne.startswith("#") and "=" in ligne:
                cle, valeur = ligne.split("=", 1)
                os.environ.setdefault(cle.strip(), valeur.strip().strip('"').strip("'"))


charger_env()


class Config:
    # Docker Compose fournit l'adresse MySQL. Sans elle (développement local sans Docker),
    # l'API utilise un petit fichier SQLite pour pouvoir tourner tout de suite.
    SQLALCHEMY_DATABASE_URI = os.environ.get("DATABASE_URL") or "sqlite:///" + os.path.join(DOSSIER, "amal_dev.db")
    SQLALCHEMY_ENGINE_OPTIONS = {"pool_pre_ping": True}
    SQLALCHEMY_TRACK_MODIFICATIONS = False

    JWT_SECRET_KEY = os.environ.get("JWT_SECRET_KEY") or "dev-uniquement-a-changer-en-production"
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(hours=2)
    DUREE_RESTER_CONNECTE = timedelta(days=7)
    DUREE_LIEN_REINITIALISATION = timedelta(minutes=30)

    # Mode développement : les e-mails sont enregistrés dans api/courriels_dev/ au lieu d'être envoyés
    # (sauf si un serveur SMTP est configuré). Jamais en production.
    MODE_DEV = os.environ.get("AMAL_MODE_DEV", "1") == "1"
    ADRESSE_SITE = os.environ.get("ADRESSE_SITE", "http://localhost:5173")

    # Envoi des e-mails (liens d'activation, mot de passe oublié, compte validé)
    SMTP_HOTE = os.environ.get("SMTP_HOTE")
    SMTP_PORT = int(os.environ.get("SMTP_PORT", "587"))
    SMTP_UTILISATEUR = os.environ.get("SMTP_UTILISATEUR")
    SMTP_MOT_DE_PASSE = os.environ.get("SMTP_MOT_DE_PASSE")
    SMTP_SECURITE = os.environ.get("SMTP_SECURITE", "starttls")  # starttls, ssl ou aucune
    EXPEDITEUR = os.environ.get("EXPEDITEUR", "Amal <ne-pas-repondre@amal.local>")
    DOSSIER_COURRIELS_DEV = os.path.join(DOSSIER, "courriels_dev")


class ConfigTest(Config):
    TESTING = True
    # AMAL_TEST_DATABASE_URL permet de passer les mêmes tests sur une base MySQL de test (vidée à chaque test)
    SQLALCHEMY_DATABASE_URI = os.environ.get("AMAL_TEST_DATABASE_URL") or "sqlite:///:memory:"
    JWT_SECRET_KEY = "cle-de-test-suffisamment-longue-pour-hs256"
    MODE_DEV = True
    SMTP_HOTE = None
    DOSSIER_COURRIELS_DEV = None  # en test, les e-mails restent en mémoire (courriel.envoyes)
