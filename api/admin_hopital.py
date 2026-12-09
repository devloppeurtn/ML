"""Espace admin hôpital : comptes, attribution des dossiers, statistiques et journal des analyses.

L'admin hôpital ne lance pas d'analyse et ne voit pas le détail médical (mesures, SHAP, interprétation).
Le journal identifie les patientes par leur numéro de dossier, pas par leur nom.
"""
import csv
import io
import math
import secrets
from datetime import datetime, timedelta

from flask import Blueprint, Response, current_app, g, jsonify, request
from sqlalchemy import false, func

import courriel
from auth import creer_lien_mot_de_passe
from extensions import db
from modeles_bd import Analyse, Modification, Patiente, RendezVous, Utilisateur, maintenant
from notifications import notifier
from securite import EMAIL, erreur, role_requis

admin_hopital = Blueprint("admin_hopital", __name__, url_prefix="/api/admin-hopital")

ROLES_GERES = ("patiente", "medecin", "admin_hopital")  # les comptes admin ML sont gérés par l'équipe ML
DUREE_LIEN_ACTIVATION = timedelta(days=7)
SOURCES = {"saisie": "Saisie", "csv": "Fichier CSV", "pdf": "PDF", "image": "Image"}
CLASSES = {"benin": "Bénin", "malin": "Malin", "indetermine": "Indéterminé"}
STATUTS = {"en_attente": "À interpréter", "validee": "Validée", "contestee": "Contestée"}


# ---------- statistiques ----------
def _delai_heures(analyses):
    delais = [(a.decide_le - a.cree_le).total_seconds() / 3600 for a in analyses if a.decide_le]
    return round(sum(delais) / len(delais), 1) if delais else None


def _concordance(analyses):
    """Part des décisions où le médecin retient la même classe que le modèle (hors « indéterminé »)."""
    tranchees = [a for a in analyses if a.diagnostic_retenu in ("benin", "malin")]
    if not tranchees:
        return None
    return round(sum(a.diagnostic_retenu == a.classe for a in tranchees) / len(tranchees), 3)


@admin_hopital.get("/tableau-de-bord")
@role_requis("admin_hopital")
def tableau_de_bord():
    instant = maintenant()
    il_y_a_30j, il_y_a_90j = instant - timedelta(days=30), instant - timedelta(days=90)
    recentes = Analyse.query.filter(Analyse.cree_le >= il_y_a_90j).all()
    mois = [a for a in recentes if a.cree_le >= il_y_a_30j]
    decidees = [a for a in recentes if a.statut != "en_attente"]

    par_role = dict(db.session.query(Utilisateur.role, func.count()).filter(Utilisateur.actif.is_(True), Utilisateur.valide.is_(True)).group_by(Utilisateur.role).all())

    # 12 dernières semaines, de lundi à dimanche
    lundi = (instant - timedelta(days=instant.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)
    debut = lundi - timedelta(weeks=11)
    semaines = [{"debut": (debut + timedelta(weeks=i)).isoformat(), "benin": 0, "malin": 0} for i in range(12)]
    for a in Analyse.query.filter(Analyse.cree_le >= debut):
        semaines[min((a.cree_le - debut).days // 7, 11)][a.classe] += 1

    medecins = Utilisateur.query.filter_by(role="medecin", actif=True, valide=True).order_by(Utilisateur.nom).all()
    par_medecin = []
    for m in medecins:
        siennes = [a for a in recentes if a.medecin_id == m.id]
        par_medecin.append({
            "id": m.id, "nom": m.nom,
            "patientes": Patiente.query.filter_by(medecin_id=m.id).count(),
            "analyses_30j": sum(a.cree_le >= il_y_a_30j for a in siennes),
            "en_attente": Analyse.query.filter_by(medecin_id=m.id, statut="en_attente").count(),
            "delai_heures": _delai_heures([a for a in siennes if a.statut != "en_attente"]),
            "concordance": _concordance(siennes),
            "derniere_connexion": m.derniere_connexion.isoformat() + "Z" if m.derniere_connexion else None,
        })

    en_attente = Analyse.query.filter_by(statut="en_attente")
    return jsonify(
        comptes={r: par_role.get(r, 0) for r in ("patiente", "medecin", "admin_hopital", "admin_ml")},
        medecins_a_verifier=Utilisateur.query.filter_by(role="medecin", valide=False, actif=True).count(),
        dossiers=Patiente.query.count(),
        analyses_30j=len(mois),
        malignes_30j=sum(a.classe == "malin" for a in mois),
        en_attente=en_attente.count(),
        en_retard=en_attente.filter(Analyse.cree_le < instant - timedelta(hours=48)).count(),
        delai_heures=_delai_heures(decidees),
        concordance=_concordance(decidees),
        contestees_90j=sum(a.statut == "contestee" for a in recentes),
        decisions_90j=len(decidees),
        rdv_demandes=RendezVous.query.filter_by(statut="demande").count(),
        rdv_a_venir=RendezVous.query.filter(RendezVous.statut == "confirme", RendezVous.date_heure >= datetime.now()).count(),
        semaines=semaines,
        par_medecin=par_medecin,
    )


# ---------- comptes ----------
def _compte_gere(compte_id):
    u = db.session.get(Utilisateur, compte_id)
    if u is None or u.role not in ROLES_GERES:
        return None, erreur(404, "introuvable", "Compte introuvable.")
    if u.id == g.utilisateur.id:
        return None, erreur(409, "soi_meme", "Vous ne pouvez pas modifier votre propre compte ici.")
    return u, None


@admin_hopital.get("/comptes")
@role_requis("admin_hopital")
def comptes():
    requete = Utilisateur.query.filter(Utilisateur.role.in_(ROLES_GERES))
    if request.args.get("role") in ROLES_GERES:
        requete = requete.filter(Utilisateur.role == request.args["role"])
    statut = request.args.get("statut")
    if statut == "en_attente":
        requete = requete.filter(Utilisateur.valide.is_(False), Utilisateur.actif.is_(True))
    elif statut == "actif":
        requete = requete.filter(Utilisateur.valide.is_(True), Utilisateur.actif.is_(True))
    elif statut == "desactive":
        requete = requete.filter(Utilisateur.actif.is_(False))
    q = (request.args.get("q") or "").strip()
    if q:
        requete = requete.filter(Utilisateur.nom.ilike(f"%{q}%") | Utilisateur.email.ilike(f"%{q}%"))
    lignes = requete.order_by(Utilisateur.valide, Utilisateur.cree_le.desc(), Utilisateur.id.desc()).limit(300).all()
    dossiers = dict(db.session.query(Patiente.medecin_id, func.count()).group_by(Patiente.medecin_id).all())
    return jsonify(
        comptes=[{**u.en_json_admin(), "dossiers": dossiers.get(u.id, 0) if u.role == "medecin" else None, "moi": u.id == g.utilisateur.id} for u in lignes],
        en_attente=Utilisateur.query.filter_by(role="medecin", valide=False, actif=True).count(),
    )


@admin_hopital.post("/comptes")
@role_requis("admin_hopital")
def creer_compte():
    d = request.get_json(silent=True) or {}
    nom = (d.get("nom") or "").strip()
    email = (d.get("email") or "").strip().lower()
    role = d.get("role")
    rpps = "".join((d.get("rpps") or "").split())
    champs = {}
    if not 2 <= len(nom) <= 120:
        champs["nom"] = "Indiquez le nom complet."
    if not EMAIL.match(email):
        champs["email"] = "Adresse e-mail invalide."
    elif Utilisateur.query.filter_by(email=email).first():
        champs["email"] = "Un compte existe déjà avec cette adresse."
    if role not in ROLES_GERES:
        champs["role"] = "Choisissez le type de compte."
    if role == "medecin" and not (len(rpps) == 11 and rpps.isdigit()):
        champs["rpps"] = "Le numéro RPPS doit contenir 11 chiffres."
    if champs:
        return jsonify(erreur="champs_invalides", message="Certains champs sont à corriger.", champs=champs), 422

    u = Utilisateur(nom=nom, email=email, role=role, rpps=rpps if role == "medecin" else None, valide=True)
    u.definir_mot_de_passe(secrets.token_urlsafe(24))  # inconnu de tous : la personne choisit le sien
    db.session.add(u)
    db.session.flush()
    lien = creer_lien_mot_de_passe(u, DUREE_LIEN_ACTIVATION)
    db.session.commit()
    return jsonify(compte=u.en_json_admin(), **_envoyer_lien(u, lien)), 201


def _envoyer_lien(u, lien):
    """Envoie le lien par e-mail. L'admin ne voit le lien que s'il n'est pas parti pour de vrai."""
    etat = courriel.activation(u, lien, DUREE_LIEN_ACTIVATION.days)
    reponse = {"courriel": etat, "email": u.email, "expire_dans_jours": DUREE_LIEN_ACTIVATION.days}
    if etat != "envoye":
        reponse["lien_activation"] = lien
    return reponse


@admin_hopital.post("/comptes/<int:compte_id>/valider")
@role_requis("admin_hopital")
def valider(compte_id):
    u, refus = _compte_gere(compte_id)
    if refus:
        return refus
    if u.valide:
        return erreur(409, "deja_valide", "Ce compte est déjà validé.")
    u.valide = True
    u.actif = True
    notifier(u.id, "Bienvenue sur Amal : l’établissement a vérifié votre numéro RPPS et activé votre compte.", "/medecin")
    db.session.commit()
    courriel.compte_valide(u, current_app.config["ADRESSE_SITE"])
    return jsonify(compte=u.en_json_admin())


@admin_hopital.post("/comptes/<int:compte_id>/desactiver")
@role_requis("admin_hopital")
def desactiver(compte_id):
    u, refus = _compte_gere(compte_id)
    if refus:
        return refus
    u.actif = False
    db.session.commit()
    restants = Patiente.query.filter_by(medecin_id=u.id).count() if u.role == "medecin" else 0
    return jsonify(compte=u.en_json_admin(), dossiers_a_reattribuer=restants)


@admin_hopital.post("/comptes/<int:compte_id>/reactiver")
@role_requis("admin_hopital")
def reactiver(compte_id):
    u, refus = _compte_gere(compte_id)
    if refus:
        return refus
    u.actif = True
    db.session.commit()
    return jsonify(compte=u.en_json_admin())


@admin_hopital.post("/comptes/<int:compte_id>/lien")
@role_requis("admin_hopital")
def nouveau_lien(compte_id):
    """Nouveau lien pour choisir un mot de passe (compte bloqué, lien d'activation expiré…)."""
    u, refus = _compte_gere(compte_id)
    if refus:
        return refus
    if not u.actif:
        return erreur(409, "compte_desactive", "Réactivez d’abord ce compte.")
    lien = creer_lien_mot_de_passe(u, DUREE_LIEN_ACTIVATION)
    db.session.commit()
    return jsonify(**_envoyer_lien(u, lien))


# ---------- dossiers ----------
@admin_hopital.get("/medecins")
@role_requis("admin_hopital")
def medecins():
    lignes = Utilisateur.query.filter_by(role="medecin", actif=True, valide=True).order_by(Utilisateur.nom)
    return jsonify(medecins=[{"id": m.id, "nom": m.nom} for m in lignes])


@admin_hopital.get("/patientes")
@role_requis("admin_hopital")
def patientes():
    requete = Patiente.query
    q = (request.args.get("q") or "").strip()
    if q:
        requete = requete.filter(Patiente.nom.ilike(f"%{q}%") | (Patiente.id == int(q) if q.isdigit() else false()))
    if request.args.get("medecin", "").isdigit():
        requete = requete.filter(Patiente.medecin_id == int(request.args["medecin"]))
    if request.args.get("orphelins") == "1":  # suivis par un médecin désactivé
        requete = requete.join(Utilisateur, Patiente.medecin_id == Utilisateur.id).filter(Utilisateur.actif.is_(False))
    lignes = requete.order_by(Patiente.nom).limit(300).all()
    return jsonify(patientes=[{
        "id": p.id, "nom": p.nom, "medecin": {"id": p.medecin.id, "nom": p.medecin.nom, "actif": p.medecin.actif},
        "analyses": p.analyses.count(), "compte_relie": p.utilisateur_id is not None,
        "cree_le": p.cree_le.isoformat() + "Z",
    } for p in lignes])


@admin_hopital.post("/patientes/<int:patiente_id>/reattribuer")
@role_requis("admin_hopital")
def reattribuer(patiente_id):
    p = db.session.get(Patiente, patiente_id)
    if p is None:
        return erreur(404, "introuvable", "Dossier introuvable.")
    nouveau = db.session.get(Utilisateur, (request.get_json(silent=True) or {}).get("medecin_id") or 0)
    if nouveau is None or nouveau.role != "medecin" or not nouveau.actif or not nouveau.valide:
        return jsonify(erreur="champs_invalides", message="Choisissez un médecin actif.", champs={"medecin_id": "Choisissez un médecin actif."}), 422
    if nouveau.id == p.medecin_id:
        return erreur(409, "meme_medecin", "Ce dossier est déjà suivi par ce médecin.")
    ancien = p.medecin
    p.medecin_id = nouveau.id
    db.session.add(Modification(patiente_id=p.id, auteur_id=g.utilisateur.id, champ="Médecin référent", avant=ancien.nom, apres=nouveau.nom))
    notifier(nouveau.id, f"Un dossier vous a été attribué : {p.nom}.", f"/medecin/patientes/{p.id}")
    if ancien.actif:
        notifier(ancien.id, f"Le dossier de {p.nom} a été confié à {nouveau.nom}.", None)
    notifier(p.utilisateur_id, f"Votre suivi est désormais assuré par {nouveau.nom}.", "/patiente/dossier")
    db.session.commit()
    db.session.refresh(p)
    return jsonify(patiente={"id": p.id, "medecin": {"id": nouveau.id, "nom": nouveau.nom, "actif": True}})


# ---------- journal des analyses ----------
def _journal():
    requete = Analyse.query
    du, au = request.args.get("du"), request.args.get("au")
    try:
        if du:
            requete = requete.filter(Analyse.cree_le >= datetime.fromisoformat(du))
        if au:
            requete = requete.filter(Analyse.cree_le < datetime.fromisoformat(au) + timedelta(days=1))
    except ValueError:
        pass
    if request.args.get("medecin", "").isdigit():
        requete = requete.filter(Analyse.medecin_id == int(request.args["medecin"]))
    if request.args.get("classe") in ("benin", "malin"):
        requete = requete.filter(Analyse.classe == request.args["classe"])
    if request.args.get("statut") in ("en_attente", "validee", "contestee"):
        requete = requete.filter(Analyse.statut == request.args["statut"])
    return requete.order_by(Analyse.cree_le.desc(), Analyse.id.desc())


def _ligne_journal(a):
    return {
        "id": a.id, "date": a.cree_le.isoformat() + "Z", "dossier": a.patiente_id, "medecin": a.medecin.nom,
        "source": a.source, "modele": a.modele, "classe": a.classe, "statut": a.statut,
        "diagnostic_retenu": a.diagnostic_retenu, "decide_le": a.decide_le.isoformat() + "Z" if a.decide_le else None,
    }


@admin_hopital.get("/journal")
@role_requis("admin_hopital")
def journal():
    requete = _journal()
    page = max(int(request.args.get("page", 1) or 1), 1)
    total = requete.count()
    lignes = requete.offset((page - 1) * 25).limit(25).all()
    return jsonify(lignes=[_ligne_journal(a) for a in lignes], total=total, page=page, pages=max(math.ceil(total / 25), 1))


@admin_hopital.get("/journal.csv")
@role_requis("admin_hopital")
def journal_csv():
    tampon = io.StringIO()
    tampon.write("﻿")  # pour qu'Excel lise les accents
    ecrivain = csv.writer(tampon, delimiter=";")
    ecrivain.writerow(["Analyse", "Date", "Dossier", "Médecin", "Données", "Modèle", "Résultat du modèle", "Statut", "Diagnostic retenu", "Décidé le"])
    for a in _journal().limit(10000):
        ecrivain.writerow([a.id, f"{a.cree_le:%d/%m/%Y %H:%M}", f"{a.patiente_id:04d}", a.medecin.nom, SOURCES[a.source], a.modele,
                           CLASSES[a.classe], STATUTS[a.statut], CLASSES.get(a.diagnostic_retenu, ""), f"{a.decide_le:%d/%m/%Y %H:%M}" if a.decide_le else ""])
    return Response(tampon.getvalue(), mimetype="text/csv",
                    headers={"Content-Disposition": f"attachment; filename=amal-journal-{datetime.now():%Y-%m-%d}.csv"})
