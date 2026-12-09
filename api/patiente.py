"""Espace patiente : elle consulte ce que son médecin a interprété, ses rendez-vous et son dossier.

Règles :
- une patiente ne voit que les dossiers reliés à son compte (par son médecin) ;
- un résultat n'est visible qu'après l'interprétation du médecin, et sans détail technique
  (ni probabilité, ni seuil, ni SHAP) : seulement la conclusion et les mots du médecin.
"""
import io
from datetime import datetime, timedelta

from flask import Blueprint, g, jsonify, request, send_file

import rapport_pdf
from extensions import db
from modeles_bd import Analyse, Notification, Observation, Patiente, RendezVous, Utilisateur
from notifications import notifier
from securite import erreur, role_requis

patiente = Blueprint("patiente", __name__, url_prefix="/api/patiente")

MOTIFS = ("Discuter de mon résultat", "Contrôle", "Nouveau symptôme", "Autre")


def mes_dossiers():
    return Patiente.query.filter_by(utilisateur_id=g.utilisateur.id).order_by(Patiente.cree_le).all()


def _ids(dossiers):
    return [p.id for p in dossiers]


def json_resultat(a, details=False):
    d = {
        "id": a.id, "date": a.cree_le.isoformat() + "Z", "medecin": a.medecin.nom,
        "conclusion": a.diagnostic_retenu, "decide_le": a.decide_le.isoformat() + "Z" if a.decide_le else None,
    }
    if details:
        d["interpretation"] = a.interpretation
    return d


def json_rdv(r):
    return {"id": r.id, "date_heure": r.date_heure.isoformat(), "motif": r.motif, "statut": r.statut,
            "demande_par": r.demande_par, "message": r.message, "medecin": db.session.get(Utilisateur, r.medecin_id).nom,
            "annulable": r.statut in ("demande", "confirme") and r.date_heure > datetime.now()}


def resultats_visibles(dossiers):
    return (Analyse.query.filter(Analyse.patiente_id.in_(_ids(dossiers)), Analyse.statut != "en_attente")
            .order_by(Analyse.cree_le.desc(), Analyse.id.desc()))


@patiente.get("/accueil")
@role_requis("patiente")
def accueil():
    dossiers = mes_dossiers()
    ids = _ids(dossiers)
    dernier = resultats_visibles(dossiers).first()
    prochain = (RendezVous.query.filter(RendezVous.patiente_id.in_(ids), RendezVous.statut == "confirme",
                                        RendezVous.date_heure >= datetime.now()).order_by(RendezVous.date_heure).first())
    return jsonify(
        dossier_relie=bool(dossiers),
        medecins=sorted({p.medecin.nom for p in dossiers}) if dossiers else [],
        dernier_resultat=json_resultat(dernier) if dernier else None,
        en_cours=Analyse.query.filter(Analyse.patiente_id.in_(ids), Analyse.statut == "en_attente").count(),
        prochain_rdv=json_rdv(prochain) if prochain else None,
        demandes_rdv=RendezVous.query.filter(RendezVous.patiente_id.in_(ids), RendezVous.statut == "demande").count(),
        non_lues=Notification.query.filter_by(utilisateur_id=g.utilisateur.id, lue=False).count(),
    )


@patiente.get("/resultats")
@role_requis("patiente")
def resultats():
    dossiers = mes_dossiers()
    return jsonify(
        resultats=[json_resultat(a) for a in resultats_visibles(dossiers)],
        en_cours=Analyse.query.filter(Analyse.patiente_id.in_(_ids(dossiers)), Analyse.statut == "en_attente").count(),
    )


def _mon_resultat(analyse_id):
    a = db.session.get(Analyse, analyse_id)
    # Même réponse pour « inexistant », « pas à elle » et « pas encore interprété » : rien ne fuit.
    if a is None or a.patiente.utilisateur_id != g.utilisateur.id or a.statut == "en_attente":
        return None
    return a


@patiente.get("/resultats/<int:analyse_id>")
@role_requis("patiente")
def resultat(analyse_id):
    a = _mon_resultat(analyse_id)
    if a is None:
        return erreur(404, "introuvable", "Résultat introuvable.")
    return jsonify(resultat=json_resultat(a, details=True))


@patiente.get("/resultats/<int:analyse_id>/compte-rendu.pdf")
@role_requis("patiente")
def compte_rendu(analyse_id):
    a = _mon_resultat(analyse_id)
    if a is None:
        return erreur(404, "introuvable", "Résultat introuvable.")
    contenu = rapport_pdf.generer_patiente(a, datetime.now())
    return send_file(io.BytesIO(contenu), mimetype="application/pdf", as_attachment=True,
                     download_name=f"amal-compte-rendu-{a.cree_le:%Y-%m-%d}.pdf")


@patiente.get("/dossier")
@role_requis("patiente")
def dossier():
    dossiers = mes_dossiers()
    observations = (Observation.query.filter(Observation.patiente_id.in_(_ids(dossiers)), Observation.partagee.is_(True))
                    .order_by(Observation.cree_le.desc(), Observation.id.desc()).all())
    return jsonify(
        dossiers=[{
            "id": p.id, "nom": p.nom, "medecin": p.medecin.nom,
            "date_naissance": p.date_naissance.isoformat() if p.date_naissance else None,
            "email": p.email, "telephone": p.telephone, "antecedents": p.antecedents, "brca": p.brca, "densite": p.densite,
        } for p in dossiers],
        observations=[{"id": o.id, "texte": o.texte, "auteur": o.auteur.nom, "cree_le": o.cree_le.isoformat() + "Z"} for o in observations],
    )


@patiente.get("/rendez-vous")
@role_requis("patiente")
def liste_rdv():
    dossiers = mes_dossiers()
    tous = RendezVous.query.filter(RendezVous.patiente_id.in_(_ids(dossiers)))
    instant = datetime.now()
    return jsonify(
        a_venir=[json_rdv(r) for r in tous.filter(RendezVous.date_heure >= instant, RendezVous.statut.in_(["demande", "confirme"])).order_by(RendezVous.date_heure)],
        historique=[json_rdv(r) for r in tous.filter((RendezVous.date_heure < instant) | RendezVous.statut.in_(["refuse", "annule"])).order_by(RendezVous.date_heure.desc()).limit(30)],
        medecins=[{"dossier_id": p.id, "medecin": p.medecin.nom} for p in dossiers],
        motifs=list(MOTIFS),
    )


@patiente.post("/rendez-vous")
@role_requis("patiente")
def demander_rdv():
    dossiers = mes_dossiers()
    if not dossiers:
        return erreur(409, "dossier_non_relie", "Votre dossier n’est pas encore relié à votre compte par votre médecin.")
    d = request.get_json(silent=True) or {}
    champs = {}
    dossier_choisi = next((p for p in dossiers if p.id == d.get("dossier_id")), dossiers[0] if len(dossiers) == 1 else None)
    if dossier_choisi is None:
        champs["dossier_id"] = "Choisissez votre médecin."
    try:
        quand = datetime.fromisoformat(d.get("date_heure") or "")
        if quand < datetime.now() + timedelta(hours=2):
            champs["date_heure"] = "Choisissez un créneau à venir (au moins 2 heures à l’avance)."
        elif quand > datetime.now() + timedelta(days=180):
            champs["date_heure"] = "Choisissez une date dans les 6 prochains mois."
        elif quand.weekday() > 4 or not 8 <= quand.hour < 18:
            champs["date_heure"] = "Les consultations ont lieu du lundi au vendredi, de 8 h à 18 h."
    except ValueError:
        champs["date_heure"] = "Choisissez une date et une heure."
    motif = (d.get("motif") or "").strip()
    if len(motif) < 3:
        champs["motif"] = "Indiquez le motif."
    if champs:
        return jsonify(erreur="champs_invalides", message="Certains champs sont à corriger.", champs=champs), 422
    deja = RendezVous.query.filter(RendezVous.patiente_id == dossier_choisi.id, RendezVous.statut == "demande").count()
    if deja >= 3:
        return erreur(429, "trop_de_demandes", "Vous avez déjà 3 demandes en attente. Attendez la réponse de votre médecin.")
    r = RendezVous(patiente_id=dossier_choisi.id, medecin_id=dossier_choisi.medecin_id, date_heure=quand,
                   motif=motif[:200], statut="demande", demande_par="patiente")
    db.session.add(r)
    notifier(dossier_choisi.medecin_id, f"Nouvelle demande de rendez-vous de {dossier_choisi.nom} le {quand:%d/%m/%Y à %H:%M}.", "/medecin/rendez-vous")
    db.session.commit()
    return jsonify(rendez_vous=json_rdv(r)), 201


@patiente.post("/rendez-vous/<int:rdv_id>/annuler")
@role_requis("patiente")
def annuler_rdv(rdv_id):
    r = db.session.get(RendezVous, rdv_id)
    if r is None or r.patiente.utilisateur_id != g.utilisateur.id:
        return erreur(404, "introuvable", "Rendez-vous introuvable.")
    if r.statut not in ("demande", "confirme") or r.date_heure <= datetime.now():
        return erreur(409, "non_annulable", "Ce rendez-vous ne peut plus être annulé.")
    r.statut = "annule"
    notifier(r.medecin_id, f"{r.patiente.nom} a annulé le rendez-vous du {r.date_heure:%d/%m/%Y à %H:%M}.", "/medecin/rendez-vous")
    db.session.commit()
    return jsonify(rendez_vous=json_rdv(r))
