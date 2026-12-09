"""Tables de la base (MySQL en production, SQLite en développement local)."""
from datetime import datetime, timezone

from werkzeug.security import check_password_hash, generate_password_hash

from extensions import db

ROLES = ("patiente", "medecin", "admin_hopital", "admin_ml")


def maintenant():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Utilisateur(db.Model):
    __tablename__ = "utilisateurs"

    id = db.Column(db.Integer, primary_key=True)
    nom = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(190), nullable=False, unique=True, index=True)
    mot_de_passe = db.Column(db.String(255), nullable=False)  # hachage, jamais en clair
    role = db.Column(db.Enum(*ROLES, name="role_utilisateur"), nullable=False)
    rpps = db.Column(db.String(11), nullable=True)  # numéro professionnel des médecins
    actif = db.Column(db.Boolean, nullable=False, default=True)
    # Un médecin inscrit seul attend la vérification de son numéro RPPS par l'établissement.
    valide = db.Column(db.Boolean, nullable=False, default=True, server_default=db.text("1"))
    cree_le = db.Column(db.DateTime, nullable=False, default=maintenant)
    derniere_connexion = db.Column(db.DateTime, nullable=True)

    def definir_mot_de_passe(self, clair):
        self.mot_de_passe = generate_password_hash(clair)

    def verifier_mot_de_passe(self, clair):
        return check_password_hash(self.mot_de_passe, clair)

    def en_json(self):
        return {"id": self.id, "nom": self.nom, "email": self.email, "role": self.role}

    def en_json_admin(self):
        return {**self.en_json(), "rpps": self.rpps, "actif": self.actif, "valide": self.valide,
                "cree_le": self.cree_le.isoformat() + "Z",
                "derniere_connexion": self.derniere_connexion.isoformat() + "Z" if self.derniere_connexion else None}


class Patiente(db.Model):
    """Dossier d'une patiente, suivi par un médecin (elle peut ne pas avoir de compte)."""

    __tablename__ = "patientes"

    id = db.Column(db.Integer, primary_key=True)
    nom = db.Column(db.String(120), nullable=False)
    date_naissance = db.Column(db.Date, nullable=True)
    email = db.Column(db.String(190), nullable=True)
    telephone = db.Column(db.String(40), nullable=True)
    antecedents = db.Column(db.Enum("aucun", "1er_degre", "2e_degre", name="antecedents"), nullable=False, default="aucun")
    brca = db.Column(db.Enum("non_teste", "negatif", "brca1", "brca2", name="brca"), nullable=False, default="non_teste")
    densite = db.Column(db.Enum("A", "B", "C", "D", name="densite"), nullable=True)
    medecin_id = db.Column(db.Integer, db.ForeignKey("utilisateurs.id"), nullable=False, index=True)
    utilisateur_id = db.Column(db.Integer, db.ForeignKey("utilisateurs.id"), nullable=True)  # compte patiente, s'il existe
    cree_le = db.Column(db.DateTime, nullable=False, default=maintenant)

    analyses = db.relationship("Analyse", backref="patiente", lazy="dynamic", order_by="Analyse.cree_le.desc()")
    medecin = db.relationship("Utilisateur", foreign_keys=[medecin_id])


class Analyse(db.Model):
    __tablename__ = "analyses"

    id = db.Column(db.Integer, primary_key=True)
    patiente_id = db.Column(db.Integer, db.ForeignKey("patientes.id"), nullable=False, index=True)
    medecin_id = db.Column(db.Integer, db.ForeignKey("utilisateurs.id"), nullable=False, index=True)
    mesures = db.Column(db.JSON, nullable=False)          # les 30 caractéristiques
    source = db.Column(db.Enum("saisie", "pdf", "image", "csv", name="source_analyse"), nullable=False, default="saisie")
    classe = db.Column(db.Enum("benin", "malin", name="classe"), nullable=False)
    probabilite = db.Column(db.Float, nullable=False)     # probabilité d'être malin
    seuil = db.Column(db.Float, nullable=False)
    modele = db.Column(db.String(120), nullable=False)    # nom du modèle utilisé, gardé pour l'historique
    explication = db.Column(db.JSON, nullable=False)      # contributions SHAP
    statut = db.Column(db.Enum("en_attente", "validee", "contestee", name="statut_analyse"), nullable=False, default="en_attente")
    diagnostic_retenu = db.Column(db.Enum("benin", "malin", "indetermine", name="diagnostic"), nullable=True)
    interpretation = db.Column(db.Text, nullable=True)
    decide_le = db.Column(db.DateTime, nullable=True)
    cree_le = db.Column(db.DateTime, nullable=False, default=maintenant, index=True)

    medecin = db.relationship("Utilisateur", foreign_keys=[medecin_id])


class Observation(db.Model):
    __tablename__ = "observations"

    id = db.Column(db.Integer, primary_key=True)
    patiente_id = db.Column(db.Integer, db.ForeignKey("patientes.id"), nullable=False, index=True)
    auteur_id = db.Column(db.Integer, db.ForeignKey("utilisateurs.id"), nullable=False)
    texte = db.Column(db.Text, nullable=False)
    partagee = db.Column(db.Boolean, nullable=False, default=True)  # visible par la patiente
    cree_le = db.Column(db.DateTime, nullable=False, default=maintenant)

    auteur = db.relationship("Utilisateur")


class Modification(db.Model):
    """Trace de chaque changement d'un dossier patiente."""

    __tablename__ = "modifications_dossier"

    id = db.Column(db.Integer, primary_key=True)
    patiente_id = db.Column(db.Integer, db.ForeignKey("patientes.id"), nullable=False, index=True)
    auteur_id = db.Column(db.Integer, db.ForeignKey("utilisateurs.id"), nullable=False)
    champ = db.Column(db.String(60), nullable=False)
    avant = db.Column(db.String(255), nullable=True)
    apres = db.Column(db.String(255), nullable=True)
    le = db.Column(db.DateTime, nullable=False, default=maintenant)

    auteur = db.relationship("Utilisateur")


class RendezVous(db.Model):
    __tablename__ = "rendez_vous"

    id = db.Column(db.Integer, primary_key=True)
    patiente_id = db.Column(db.Integer, db.ForeignKey("patientes.id"), nullable=False, index=True)
    medecin_id = db.Column(db.Integer, db.ForeignKey("utilisateurs.id"), nullable=False, index=True)
    date_heure = db.Column(db.DateTime, nullable=False, index=True)
    motif = db.Column(db.String(200), nullable=False)
    statut = db.Column(db.Enum("demande", "confirme", "refuse", "annule", name="statut_rdv"), nullable=False, default="demande")
    demande_par = db.Column(db.Enum("patiente", "medecin", name="demandeur_rdv"), nullable=False, default="patiente")
    message = db.Column(db.String(500), nullable=True)  # réponse du médecin, par exemple le motif d'un refus
    cree_le = db.Column(db.DateTime, nullable=False, default=maintenant)

    patiente = db.relationship("Patiente")


class Notification(db.Model):
    __tablename__ = "notifications"

    id = db.Column(db.Integer, primary_key=True)
    utilisateur_id = db.Column(db.Integer, db.ForeignKey("utilisateurs.id"), nullable=False, index=True)
    texte = db.Column(db.String(300), nullable=False)
    lien = db.Column(db.String(200), nullable=True)   # page de l'application à ouvrir
    lue = db.Column(db.Boolean, nullable=False, default=False)
    cree_le = db.Column(db.DateTime, nullable=False, default=maintenant, index=True)


class Rapport(db.Model):
    """Rapport PDF généré, archivé avec son analyse et son auteur."""

    __tablename__ = "rapports"

    id = db.Column(db.Integer, primary_key=True)
    analyse_id = db.Column(db.Integer, db.ForeignKey("analyses.id"), nullable=False, index=True)
    auteur_id = db.Column(db.Integer, db.ForeignKey("utilisateurs.id"), nullable=False)
    contenu = db.Column(db.LargeBinary(length=2**24), nullable=False)  # le PDF tel qu'il a été remis
    cree_le = db.Column(db.DateTime, nullable=False, default=maintenant)

    analyse = db.relationship("Analyse")
    auteur = db.relationship("Utilisateur")


class ActivationModele(db.Model):
    """Historique des modèles mis en service par l'admin ML (le plus récent est le modèle actif)."""

    __tablename__ = "activations_modele"

    id = db.Column(db.Integer, primary_key=True)
    fichier = db.Column(db.String(200), nullable=False)
    empreinte = db.Column(db.String(64), nullable=False)  # SHA-256 du fichier activé
    nom = db.Column(db.String(200), nullable=False)
    auteur_id = db.Column(db.Integer, db.ForeignKey("utilisateurs.id"), nullable=False)
    motif = db.Column(db.String(500), nullable=False)
    le = db.Column(db.DateTime, nullable=False, default=maintenant)

    auteur = db.relationship("Utilisateur")


class LienReinitialisation(db.Model):
    """Lien « mot de passe oublié » : seule l'empreinte du jeton est gardée."""

    __tablename__ = "liens_reinitialisation"

    id = db.Column(db.Integer, primary_key=True)
    utilisateur_id = db.Column(db.Integer, db.ForeignKey("utilisateurs.id"), nullable=False)
    empreinte = db.Column(db.String(64), nullable=False, unique=True)
    expire_le = db.Column(db.DateTime, nullable=False)
    utilise = db.Column(db.Boolean, nullable=False, default=False)


class JetonRevoque(db.Model):
    """Jetons JWT fermés par une déconnexion : ils ne sont plus acceptés."""

    __tablename__ = "jetons_revoques"

    jti = db.Column(db.String(36), primary_key=True)
    expire_le = db.Column(db.DateTime, nullable=False)
