"""API Flask d'Amal.

Partie 2 : module Auth (comptes, jetons JWT, rôle vérifié dans chaque route).
Les modules Extraction, Prédiction et SHAP arrivent en partie 7.
"""
import os

import click
from flask import Flask, jsonify

from auth import auth
from config import Config
from espaces import espaces
from extensions import db, jwt
from extraction import extraction
from medecin import medecin
from modeles_bd import JetonRevoque, Utilisateur
from notifications import notifications
from patiente import patiente
from admin_hopital import admin_hopital
from admin_ml import admin_ml
from notebook_site import notebook_site
from boite_de_test import boite_de_test


def create_app(config=Config):
    app = Flask(__name__)
    app.config.from_object(config)
    if not app.config.get("TESTING") and not app.config["MODE_DEV"] and app.config["JWT_SECRET_KEY"].startswith("dev-uniquement"):
        raise RuntimeError("JWT_SECRET_KEY doit être défini en production (fichier .env).")
    if os.environ.get("AMAL_DERRIERE_PROXY") == "1":
        # Derrière Nginx : adresse réelle du client et HTTPS lus dans les en-têtes posés par le proxy
        from werkzeug.middleware.proxy_fix import ProxyFix

        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)
    db.init_app(app)
    jwt.init_app(app)

    app.register_blueprint(auth)
    app.register_blueprint(espaces)
    app.register_blueprint(medecin)
    app.register_blueprint(extraction)
    app.register_blueprint(notifications)
    app.register_blueprint(patiente)
    app.register_blueprint(admin_hopital)
    app.register_blueprint(admin_ml)
    app.register_blueprint(notebook_site)
    app.register_blueprint(boite_de_test)
    app.config["MAX_CONTENT_LENGTH"] = 20 * 1024 * 1024

    @app.get("/api/health")
    def health():
        return jsonify(status="ok", service="amal-api")

    # ----- Réponses JWT en français, toutes au même format -----
    @jwt.token_in_blocklist_loader
    def jeton_revoque(_entete, infos):
        return db.session.get(JetonRevoque, infos["jti"]) is not None

    @jwt.expired_token_loader
    def jeton_expire(_entete, _infos):
        return jsonify(erreur="session_expiree", message="Votre session a expiré. Reconnectez-vous."), 401

    @jwt.revoked_token_loader
    def jeton_ferme(_entete, _infos):
        return jsonify(erreur="session_fermee", message="Cette session a été fermée. Reconnectez-vous."), 401

    @jwt.invalid_token_loader
    def jeton_invalide(_raison):
        return jsonify(erreur="jeton_invalide", message="Jeton de connexion invalide."), 401

    @jwt.unauthorized_loader
    def jeton_absent(_raison):
        return jsonify(erreur="non_connecte", message="Connectez-vous pour accéder à cet espace."), 401

    @app.errorhandler(404)
    def introuvable(_e):
        return jsonify(erreur="introuvable", message="Adresse inconnue."), 404

    @app.errorhandler(405)
    def methode(_e):
        return jsonify(erreur="methode_interdite", message="Méthode non autorisée."), 405

    with app.app_context():
        db.create_all()

    @app.cli.command("creer-comptes-demo")
    def creer_comptes_demo():
        """Crée un compte de démonstration par rôle (mot de passe : DEMO_MOT_DE_PASSE)."""
        mdp = os.environ.get("DEMO_MOT_DE_PASSE", "Amal-demo-2026")
        comptes = [
            ("Amira Ben Salem", "patiente@amal.test", "patiente", None),
            ("Dr. Karim Trabelsi", "medecin@amal.test", "medecin", "10003456789"),
            ("Nour Belhadj", "hopital@amal.test", "admin_hopital", None),
            ("Équipe ML Amal", "ml@amal.test", "admin_ml", None),
            ("Dr. Inès Chaabane", "medecin2@amal.test", "medecin", "10004567891"),
            ("Dr. Sami Ayari", "medecin-attente@amal.test", "medecin", "10005678912"),  # inscrit, en attente de vérification
        ]
        for nom, email, role, rpps in comptes:
            if Utilisateur.query.filter_by(email=email).first():
                click.echo(f"déjà présent : {email}")
                continue
            u = Utilisateur(nom=nom, email=email, role=role, rpps=rpps, valide=email != "medecin-attente@amal.test")
            u.definir_mot_de_passe(mdp)
            db.session.add(u)
            click.echo(f"créé : {email} ({role})")
        db.session.commit()

    @app.cli.command("creer-donnees-demo")
    def creer_donnees_demo():
        """Crée des dossiers et des analyses (vraies prédictions sur des cas WDBC) pour le médecin de démonstration."""
        from datetime import date, timedelta

        from sklearn.datasets import load_breast_cancer

        import explication
        import prediction
        from modeles_bd import Analyse, Observation, Patiente, maintenant

        medecin_demo = Utilisateur.query.filter_by(email="medecin@amal.test").first()
        if medecin_demo is None:
            click.echo("Lancez d’abord : flask --app app creer-comptes-demo")
            return
        if Patiente.query.filter_by(medecin_id=medecin_demo.id).count():
            click.echo("Les dossiers de démonstration existent déjà.")
            return

        donnees = load_breast_cancer()
        malins = [i for i, t in enumerate(donnees.target) if t == 0]
        benins = [i for i, t in enumerate(donnees.target) if t == 1]
        compte_patiente = Utilisateur.query.filter_by(email="patiente@amal.test").first()
        dossiers = [
            ("Amira Ben Salem", date(1979, 3, 14), "aucun", "non_teste", "B", [benins[3], benins[40]], True),
            ("Leïla Mansour", date(1968, 9, 2), "1er_degre", "negatif", "C", [malins[5]], False),
            ("Sonia Gharbi", date(1987, 1, 22), "aucun", "non_teste", "B", [benins[12]], False),
            ("Nadia Haddad", date(1964, 6, 30), "2e_degre", "non_teste", "D", [malins[20], malins[21]], False),
            ("Claire Dubois", date(1982, 11, 5), "2e_degre", "non_teste", "A", [benins[60]], False),
            ("Myriam Lefèvre", date(1960, 4, 18), "aucun", "non_teste", "C", [benins[90]], False),
        ]
        jour = 0
        for nom, naissance, ant, brca, dens, lignes, lier in dossiers:
            p = Patiente(nom=nom, date_naissance=naissance, antecedents=ant, brca=brca, densite=dens,
                         medecin_id=medecin_demo.id, email=f"{nom.split()[0].lower()}@exemple.tn",
                         utilisateur_id=compte_patiente.id if (lier and compte_patiente) else None)
            db.session.add(p)
            db.session.flush()
            for k, i in enumerate(lignes):
                mesures = {c: float(v) for c, v in zip(prediction.COLONNES, donnees.data[i])}
                r = prediction.predire(mesures)
                a = Analyse(patiente_id=p.id, medecin_id=medecin_demo.id, mesures=mesures, source="saisie",
                            classe=r["classe"], probabilite=r["probabilite"], seuil=r["seuil"], modele=r["modele"],
                            explication=explication.expliquer(mesures),
                            cree_le=maintenant() - timedelta(days=jour + 20 * (len(lignes) - 1 - k)))
                jour += 4
                if k < len(lignes) - 1 or jour > 12:
                    a.statut = "validee"
                    a.diagnostic_retenu = r["classe"]
                    a.interpretation = ("Résultat concordant avec l’échographie, biopsie demandée."
                                        if r["classe"] == "malin" else "Concordant avec l’échographie, contrôle à 6 mois.")
                    a.decide_le = a.cree_le + timedelta(days=1)
                db.session.add(a)
            db.session.add(Observation(patiente_id=p.id, auteur_id=medecin_demo.id, partagee=True,
                                       texte="Cytoponction réalisée au quadrant supéro-externe."))
        db.session.commit()
        click.echo(f"{len(dossiers)} dossiers de démonstration créés.")

    @app.cli.command("creer-rdv-demo")
    def creer_rdv_demo():
        """Ajoute des demandes de rendez-vous et des notifications pour le médecin de démonstration."""
        from datetime import datetime, timedelta

        from modeles_bd import Notification, Patiente, RendezVous

        medecin_demo = Utilisateur.query.filter_by(email="medecin@amal.test").first()
        patientes = {p.nom: p for p in Patiente.query.filter_by(medecin_id=medecin_demo.id)} if medecin_demo else {}
        if not patientes:
            click.echo("Lancez d’abord : flask --app app creer-donnees-demo")
            return
        if RendezVous.query.filter_by(medecin_id=medecin_demo.id).count():
            click.echo("Les rendez-vous de démonstration existent déjà.")
            return
        jour = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
        exemples = [  # horaires de consultation réalistes
            ("Leïla Mansour", jour + timedelta(days=3, hours=10), "Résultat de biopsie", "demande", "patiente"),
            ("Nadia Haddad", jour + timedelta(days=6, hours=14, minutes=30), "Discuter du résultat", "demande", "patiente"),
            ("Amira Ben Salem", jour + timedelta(days=18, hours=9, minutes=15), "Contrôle échographique à 6 mois", "confirme", "medecin"),
            ("Sonia Gharbi", jour - timedelta(days=9) + timedelta(hours=11), "Cytoponction", "confirme", "medecin"),
        ]
        for nom, quand, motif, statut, par in exemples:
            while quand.weekday() > 4:  # pas de consultation le week-end
                quand += timedelta(days=1)
            if nom in patientes:
                db.session.add(RendezVous(patiente_id=patientes[nom].id, medecin_id=medecin_demo.id, date_heure=quand,
                                          motif=motif, statut=statut, demande_par=par))
        for texte, lien in [
            ("Nouvelle demande de rendez-vous de Leïla Mansour.", "/medecin/rendez-vous"),
            ("Nouvelle demande de rendez-vous de Nadia Haddad.", "/medecin/rendez-vous"),
            ("Une nouvelle patiente vous a été attribuée : Myriam Lefèvre.", "/medecin/patientes"),
        ]:
            db.session.add(Notification(utilisateur_id=medecin_demo.id, texte=texte, lien=lien))
        db.session.commit()
        click.echo("Rendez-vous et notifications de démonstration créés.")

    return app


app = create_app()
