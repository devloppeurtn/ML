"""Routes de l'espace médecin. Chacune exige le rôle « medecin »,
et un médecin ne voit que les patientes qu'il suit."""
import io
import math
import re
from datetime import date, datetime, timedelta

from flask import Blueprint, g, jsonify, request, send_file

import explication
import prediction
import rapport_pdf
from extensions import db
from modeles_bd import Analyse, Modification, Observation, Patiente, Rapport, RendezVous, Utilisateur, maintenant
from notifications import notifier
from securite import EMAIL, erreur, role_requis

medecin = Blueprint("medecin", __name__, url_prefix="/api/medecin")

ANTECEDENTS = ("aucun", "1er_degre", "2e_degre")
BRCA = ("non_teste", "negatif", "brca1", "brca2")
DENSITES = ("A", "B", "C", "D")
CHAMPS_SUIVIS = {
    "nom": "Nom", "date_naissance": "Date de naissance", "email": "E-mail", "telephone": "Téléphone",
    "antecedents": "Antécédents familiaux", "brca": "Mutation BRCA", "densite": "Densité mammaire",
}
_plages = None


def plages():
    global _plages
    if _plages is None:
        _plages = explication.plages()
    return _plages


# ---------- mise en forme ----------
def age(d):
    if not d:
        return None
    aujourdhui = date.today()
    return aujourdhui.year - d.year - ((aujourdhui.month, aujourdhui.day) < (d.month, d.day))


def json_analyse(a, details=False):
    d = {
        "id": a.id, "patiente": {"id": a.patiente.id, "nom": a.patiente.nom},
        "classe": a.classe, "probabilite": a.probabilite, "seuil": a.seuil, "modele": a.modele,
        "source": a.source, "statut": a.statut, "diagnostic_retenu": a.diagnostic_retenu,
        "cree_le": a.cree_le.isoformat() + "Z",
    }
    if details:
        d.update(
            mesures=a.mesures, explication=a.explication, interpretation=a.interpretation,
            decide_le=a.decide_le.isoformat() + "Z" if a.decide_le else None,
            medecin=a.medecin.nom,
        )
    return d


def json_patiente(p, complet=False):
    derniere = p.analyses.first()
    d = {
        "id": p.id, "nom": p.nom, "age": age(p.date_naissance), "antecedents": p.antecedents, "brca": p.brca,
        "densite": p.densite, "derniere_analyse": json_analyse(derniere) if derniere else None,
        "nombre_analyses": p.analyses.count(),
    }
    if complet:
        d.update(
            date_naissance=p.date_naissance.isoformat() if p.date_naissance else None,
            email=p.email, telephone=p.telephone, a_un_compte=p.utilisateur_id is not None,
            compte_email=db.session.get(Utilisateur, p.utilisateur_id).email if p.utilisateur_id else None,
            cree_le=p.cree_le.isoformat() + "Z",
        )
    return d


def patiente_suivie(patiente_id):
    """La patiente, si elle est suivie par le médecin connecté ; sinon une réponse d'erreur."""
    p = db.session.get(Patiente, patiente_id)
    if p is None:
        return None, erreur(404, "introuvable", "Dossier introuvable.")
    if p.medecin_id != g.utilisateur.id:
        return None, erreur(403, "acces_refuse", "Cette patiente n’est pas suivie par vous.")
    return p, None


def lire_patiente(d, partiel=False):
    """Valide les champs d'un dossier. Renvoie (valeurs, erreurs)."""
    valeurs, champs = {}, {}
    if not partiel or "nom" in d:
        nom = (d.get("nom") or "").strip()
        if not 2 <= len(nom) <= 120:
            champs["nom"] = "Indiquez le nom complet."
        valeurs["nom"] = nom
    if "date_naissance" in d:
        brut = d.get("date_naissance")
        if brut:
            try:
                dn = date.fromisoformat(brut)
                if not date(1900, 1, 1) <= dn <= date.today():
                    raise ValueError
                valeurs["date_naissance"] = dn
            except ValueError:
                champs["date_naissance"] = "Date de naissance invalide."
        else:
            valeurs["date_naissance"] = None
    if "email" in d:
        email = (d.get("email") or "").strip().lower()
        if email and not EMAIL.match(email):
            champs["email"] = "Adresse e-mail invalide."
        valeurs["email"] = email or None
    if "telephone" in d:
        tel = (d.get("telephone") or "").strip()
        if tel and not re.fullmatch(r"[+\d][\d\s.-]{5,19}", tel):
            champs["telephone"] = "Numéro de téléphone invalide."
        valeurs["telephone"] = tel or None
    for cle, permises in (("antecedents", ANTECEDENTS), ("brca", BRCA)):
        if cle in d:
            if d[cle] not in permises:
                champs[cle] = "Valeur non reconnue."
            valeurs[cle] = d[cle]
    if "densite" in d:
        if d["densite"] not in (*DENSITES, None, ""):
            champs["densite"] = "Valeur non reconnue."
        valeurs["densite"] = d["densite"] or None
    return valeurs, champs


def lire_mesures(brutes):
    """Vérifie les 30 mesures : présentes, numériques, positives, dans une plage plausible."""
    mesures, champs = {}, {}
    if not isinstance(brutes, dict):
        return None, {"mesures": "Les 30 mesures sont obligatoires."}
    for c in prediction.COLONNES:
        v = brutes.get(c)
        if v in (None, ""):
            champs[c] = "Valeur manquante."
            continue
        try:
            v = float(str(v).replace(",", "."))
        except ValueError:
            champs[c] = "Ce n’est pas un nombre."
            continue
        if not math.isfinite(v) or v < 0:
            champs[c] = "La valeur doit être un nombre positif."
        elif v > plages()[c]["max"] * 3:
            champs[c] = "Valeur bien au-delà de ce qui est observé (vérifiez l’unité)."
        else:
            mesures[c] = v
    return mesures, champs


# ---------- tableau de bord ----------
@medecin.get("/tableau-de-bord")
@role_requis("medecin")
def tableau_de_bord():
    moi = g.utilisateur.id
    depuis_30j = maintenant() - timedelta(days=30)
    analyses = Analyse.query.filter_by(medecin_id=moi)
    recentes = analyses.filter(Analyse.cree_le >= depuis_30j)

    semaines = []
    debut_semaine = maintenant() - timedelta(days=maintenant().weekday())
    debut_semaine = debut_semaine.replace(hour=0, minute=0, second=0, microsecond=0)
    for i in range(5, -1, -1):
        debut = debut_semaine - timedelta(weeks=i)
        fin = debut + timedelta(weeks=1)
        tranche = analyses.filter(Analyse.cree_le >= debut, Analyse.cree_le < fin)
        semaines.append({
            "debut": debut.date().isoformat(),
            "benin": tranche.filter_by(classe="benin").count(),
            "malin": tranche.filter_by(classe="malin").count(),
        })

    return jsonify(
        patientes=Patiente.query.filter_by(medecin_id=moi).count(),
        analyses_30j=recentes.count(),
        malignes_30j=recentes.filter_by(classe="malin").count(),
        a_interpreter=analyses.filter_by(statut="en_attente").count(),
        semaines=semaines,
        dernieres=[json_analyse(a) for a in analyses.order_by(Analyse.cree_le.desc(), Analyse.id.desc()).limit(6)],
        en_attente=[json_analyse(a) for a in analyses.filter_by(statut="en_attente").order_by(Analyse.cree_le.desc(), Analyse.id.desc()).limit(5)],
    )


# ---------- patientes ----------
@medecin.get("/patientes")
@role_requis("medecin")
def liste_patientes():
    q = (request.args.get("q") or "").strip()
    requete = Patiente.query.filter_by(medecin_id=g.utilisateur.id)
    if q:
        requete = requete.filter(Patiente.nom.ilike(f"%{q}%") | (Patiente.id == (int(q) if q.isdigit() else -1)))
    return jsonify(patientes=[json_patiente(p) for p in requete.order_by(Patiente.nom).all()])


@medecin.post("/patientes")
@role_requis("medecin")
def ajouter_patiente():
    d = request.get_json(silent=True) or {}
    valeurs, champs = lire_patiente(d)
    if champs:
        return jsonify(erreur="champs_invalides", message="Certains champs sont à corriger.", champs=champs), 422
    p = Patiente(medecin_id=g.utilisateur.id, **valeurs)
    db.session.add(p)
    db.session.commit()
    return jsonify(patiente=json_patiente(p, complet=True)), 201


@medecin.get("/patientes/<int:patiente_id>")
@role_requis("medecin")
def dossier(patiente_id):
    p, refus = patiente_suivie(patiente_id)
    if refus:
        return refus
    observations = Observation.query.filter_by(patiente_id=p.id).order_by(Observation.cree_le.desc(), Observation.id.desc()).all()
    modifications = Modification.query.filter_by(patiente_id=p.id).order_by(Modification.le.desc()).all()
    return jsonify(
        patiente=json_patiente(p, complet=True),
        analyses=[json_analyse(a) for a in p.analyses.all()],
        observations=[{"id": o.id, "texte": o.texte, "partagee": o.partagee, "auteur": o.auteur.nom,
                       "cree_le": o.cree_le.isoformat() + "Z"} for o in observations],
        modifications=[{"champ": CHAMPS_SUIVIS.get(m.champ, m.champ), "avant": m.avant, "apres": m.apres,
                        "auteur": m.auteur.nom, "le": m.le.isoformat() + "Z"} for m in modifications],
    )


@medecin.patch("/patientes/<int:patiente_id>")
@role_requis("medecin")
def modifier_patiente(patiente_id):
    p, refus = patiente_suivie(patiente_id)
    if refus:
        return refus
    valeurs, champs = lire_patiente(request.get_json(silent=True) or {}, partiel=True)
    if champs:
        return jsonify(erreur="champs_invalides", message="Certains champs sont à corriger.", champs=champs), 422
    changes = 0
    for cle, nouvelle in valeurs.items():
        ancienne = getattr(p, cle)
        if ancienne != nouvelle:
            db.session.add(Modification(patiente_id=p.id, auteur_id=g.utilisateur.id, champ=cle,
                                        avant=None if ancienne is None else str(ancienne),
                                        apres=None if nouvelle is None else str(nouvelle)))
            setattr(p, cle, nouvelle)
            changes += 1
    db.session.commit()
    return jsonify(patiente=json_patiente(p, complet=True), modifications=changes)


@medecin.post("/patientes/<int:patiente_id>/observations")
@role_requis("medecin")
def ajouter_observation(patiente_id):
    p, refus = patiente_suivie(patiente_id)
    if refus:
        return refus
    d = request.get_json(silent=True) or {}
    texte = (d.get("texte") or "").strip()
    if len(texte) < 3:
        return jsonify(erreur="champs_invalides", message="Rédigez l’observation.", champs={"texte": "Rédigez l’observation."}), 422
    o = Observation(patiente_id=p.id, auteur_id=g.utilisateur.id, texte=texte[:5000], partagee=bool(d.get("partagee", True)))
    db.session.add(o)
    db.session.commit()
    return jsonify(observation={"id": o.id, "texte": o.texte, "partagee": o.partagee, "auteur": g.utilisateur.nom,
                                "cree_le": o.cree_le.isoformat() + "Z"}), 201


# ---------- analyses ----------
@medecin.get("/modele")
@role_requis("medecin")
def modele():
    try:
        return jsonify(modele=prediction.infos(), plages=plages())
    except prediction.ModeleIndisponible as e:
        return erreur(503, "modele_indisponible", str(e))


@medecin.post("/analyses")
@role_requis("medecin")
def nouvelle_analyse():
    d = request.get_json(silent=True) or {}
    patiente_id = d.get("patiente_id")
    if not isinstance(patiente_id, int):
        return jsonify(erreur="champs_invalides", message="Choisissez la patiente.", champs={"patiente_id": "Choisissez la patiente."}), 422
    p, refus = patiente_suivie(patiente_id)
    if refus:
        return refus
    mesures, champs = lire_mesures(d.get("mesures"))
    if champs:
        return jsonify(erreur="champs_invalides", message="Certaines mesures sont manquantes ou invalides.", champs=champs), 422
    source = d.get("source") if d.get("source") in ("saisie", "csv", "pdf", "image") else "saisie"

    try:
        resultat = prediction.predire(mesures)
        expl = explication.expliquer(mesures)
    except prediction.ModeleIndisponible as e:
        return erreur(503, "modele_indisponible", str(e))
    except Exception:  # pas de résultat fictif : on refuse proprement
        return erreur(500, "erreur_prediction", "Le calcul n’a pas abouti. Aucun résultat n’a été enregistré.")

    a = Analyse(patiente_id=p.id, medecin_id=g.utilisateur.id, mesures=mesures, source=source,
                classe=resultat["classe"], probabilite=resultat["probabilite"], seuil=resultat["seuil"],
                modele=resultat["modele"], explication=expl)
    db.session.add(a)
    db.session.commit()
    return jsonify(analyse=json_analyse(a, details=True)), 201


@medecin.get("/analyses/<int:analyse_id>")
@role_requis("medecin")
def detail_analyse(analyse_id):
    a = db.session.get(Analyse, analyse_id)
    if a is None:
        return erreur(404, "introuvable", "Analyse introuvable.")
    if a.patiente.medecin_id != g.utilisateur.id:
        return erreur(403, "acces_refuse", "Cette analyse concerne une patiente que vous ne suivez pas.")
    return jsonify(analyse=json_analyse(a, details=True))


@medecin.post("/analyses/<int:analyse_id>/decision")
@role_requis("medecin")
def decider(analyse_id):
    a = db.session.get(Analyse, analyse_id)
    if a is None:
        return erreur(404, "introuvable", "Analyse introuvable.")
    if a.patiente.medecin_id != g.utilisateur.id:
        return erreur(403, "acces_refuse", "Cette analyse concerne une patiente que vous ne suivez pas.")
    d = request.get_json(silent=True) or {}
    champs = {}
    if d.get("statut") not in ("validee", "contestee"):
        champs["statut"] = "Choisissez de valider ou de contester le résultat."
    if d.get("diagnostic_retenu") not in ("benin", "malin", "indetermine"):
        champs["diagnostic_retenu"] = "Choisissez le diagnostic retenu."
    interpretation = (d.get("interpretation") or "").strip()
    if len(interpretation) < 5:
        champs["interpretation"] = "Rédigez votre interprétation."
    if champs:
        return jsonify(erreur="champs_invalides", message="Certains champs sont à corriger.", champs=champs), 422
    a.statut = d["statut"]
    a.diagnostic_retenu = d["diagnostic_retenu"]
    a.interpretation = interpretation[:5000]
    a.decide_le = maintenant()
    # La patiente qui a un compte est prévenue que son résultat est interprété
    notifier(a.patiente.utilisateur_id, f"Votre médecin a interprété votre analyse du {a.cree_le:%d/%m/%Y}.", f"/patiente/resultats/{a.id}")
    db.session.commit()
    return jsonify(analyse=json_analyse(a, details=True))


# ---------- compte de la patiente ----------
@medecin.post("/patientes/<int:patiente_id>/lier-compte")
@role_requis("medecin")
def lier_compte(patiente_id):
    """Relie le dossier au compte Amal de la patiente : c'est le médecin qui décide, pas un simple e-mail identique."""
    p, refus = patiente_suivie(patiente_id)
    if refus:
        return refus
    email = ((request.get_json(silent=True) or {}).get("email") or "").strip().lower()
    if not EMAIL.match(email):
        return jsonify(erreur="champs_invalides", message="Adresse e-mail invalide.", champs={"email": "Adresse e-mail invalide."}), 422
    compte = Utilisateur.query.filter_by(email=email, role="patiente", actif=True).first()
    if compte is None:
        return erreur(404, "compte_introuvable", "Aucun compte patiente n’utilise cette adresse. Demandez-lui de s’inscrire sur Amal.")
    ancien = p.utilisateur_id
    p.utilisateur_id = compte.id
    db.session.add(Modification(patiente_id=p.id, auteur_id=g.utilisateur.id, champ="Compte patiente",
                                avant="relié" if ancien else "aucun", apres=compte.email))
    notifier(compte.id, f"{g.utilisateur.nom} a relié votre dossier à votre compte. Vos résultats interprétés apparaîtront ici.", "/patiente")
    db.session.commit()
    return jsonify(patiente=json_patiente(p, complet=True))


@medecin.post("/patientes/<int:patiente_id>/delier-compte")
@role_requis("medecin")
def delier_compte(patiente_id):
    p, refus = patiente_suivie(patiente_id)
    if refus:
        return refus
    if p.utilisateur_id:
        db.session.add(Modification(patiente_id=p.id, auteur_id=g.utilisateur.id, champ="Compte patiente", avant="relié", apres="aucun"))
        p.utilisateur_id = None
        db.session.commit()
    return jsonify(patiente=json_patiente(p, complet=True))


# ---------- historique et comparaison ----------
def _date_filtre(brut, fin=False):
    if not brut:
        return None
    try:
        d = datetime.fromisoformat(brut)
    except ValueError:
        return None
    return d + timedelta(days=1) if fin else d


@medecin.get("/analyses")
@role_requis("medecin")
def historique():
    requete = Analyse.query.join(Patiente).filter(Patiente.medecin_id == g.utilisateur.id)
    du, au = _date_filtre(request.args.get("du")), _date_filtre(request.args.get("au"), fin=True)
    if du:
        requete = requete.filter(Analyse.cree_le >= du)
    if au:
        requete = requete.filter(Analyse.cree_le < au)
    if request.args.get("classe") in ("benin", "malin"):
        requete = requete.filter(Analyse.classe == request.args["classe"])
    if request.args.get("statut") in ("en_attente", "validee", "contestee"):
        requete = requete.filter(Analyse.statut == request.args["statut"])
    if request.args.get("patiente", "").isdigit():
        requete = requete.filter(Analyse.patiente_id == int(request.args["patiente"]))
    q = (request.args.get("q") or "").strip()
    if q:
        requete = requete.filter(Patiente.nom.ilike(f"%{q}%"))

    page = max(int(request.args.get("page", 1) or 1), 1)
    par_page = 20
    total = requete.count()
    lignes = requete.order_by(Analyse.cree_le.desc(), Analyse.id.desc()).offset((page - 1) * par_page).limit(par_page).all()
    return jsonify(
        analyses=[json_analyse(a) for a in lignes], total=total, page=page, pages=max(math.ceil(total / par_page), 1),
        malignes=requete.filter(Analyse.classe == "malin").count(),
    )


@medecin.get("/comparaison")
@role_requis("medecin")
def comparaison():
    ids = [request.args.get("a", ""), request.args.get("b", "")]
    if not all(i.isdigit() for i in ids) or ids[0] == ids[1]:
        return erreur(400, "parametres_invalides", "Choisissez deux analyses différentes.")
    analyses = [db.session.get(Analyse, int(i)) for i in ids]
    if any(a is None for a in analyses):
        return erreur(404, "introuvable", "Analyse introuvable.")
    if any(a.patiente.medecin_id != g.utilisateur.id for a in analyses):
        return erreur(403, "acces_refuse", "Ces analyses concernent une patiente que vous ne suivez pas.")
    if analyses[0].patiente_id != analyses[1].patiente_id:
        return erreur(422, "patientes_differentes", "On ne compare que deux analyses de la même patiente.")
    analyses.sort(key=lambda a: (a.cree_le, a.id))
    return jsonify(avant=json_analyse(analyses[0], details=True), apres=json_analyse(analyses[1], details=True))


# ---------- rapports PDF ----------
def _envoyer_pdf(contenu, nom):
    return send_file(io.BytesIO(contenu), mimetype="application/pdf", as_attachment=True, download_name=nom)


@medecin.get("/analyses/<int:analyse_id>/rapport.pdf")
@role_requis("medecin")
def rapport(analyse_id):
    a = db.session.get(Analyse, analyse_id)
    if a is None:
        return erreur(404, "introuvable", "Analyse introuvable.")
    if a.patiente.medecin_id != g.utilisateur.id:
        return erreur(403, "acces_refuse", "Cette analyse concerne une patiente que vous ne suivez pas.")
    contenu = rapport_pdf.generer(a, g.utilisateur.nom, datetime.now())
    db.session.add(Rapport(analyse_id=a.id, auteur_id=g.utilisateur.id, contenu=contenu))
    db.session.commit()
    return _envoyer_pdf(contenu, f"amal-analyse-{a.id}.pdf")


@medecin.get("/rapports")
@role_requis("medecin")
def rapports():
    lignes = (Rapport.query.join(Analyse).join(Patiente).filter(Patiente.medecin_id == g.utilisateur.id)
              .order_by(Rapport.cree_le.desc(), Rapport.id.desc()).limit(200).all())
    return jsonify(rapports=[{
        "id": r.id, "analyse_id": r.analyse_id, "patiente": r.analyse.patiente.nom, "classe": r.analyse.classe,
        "auteur": r.auteur.nom, "cree_le": r.cree_le.isoformat() + "Z", "taille": len(r.contenu),
    } for r in lignes])


@medecin.get("/rapports/<int:rapport_id>.pdf")
@role_requis("medecin")
def telecharger_rapport(rapport_id):
    r = db.session.get(Rapport, rapport_id)
    if r is None or r.analyse.patiente.medecin_id != g.utilisateur.id:
        return erreur(404, "introuvable", "Rapport introuvable.")
    return _envoyer_pdf(r.contenu, f"amal-analyse-{r.analyse_id}-rapport-{r.id}.pdf")


# ---------- rendez-vous ----------
def json_rdv(r):
    return {"id": r.id, "patiente": {"id": r.patiente.id, "nom": r.patiente.nom}, "date_heure": r.date_heure.isoformat(),
            "motif": r.motif, "statut": r.statut, "demande_par": r.demande_par, "message": r.message,
            "cree_le": r.cree_le.isoformat() + "Z"}


@medecin.get("/rendez-vous")
@role_requis("medecin")
def liste_rdv():
    tous = RendezVous.query.filter_by(medecin_id=g.utilisateur.id)
    instant = datetime.now()
    return jsonify(
        demandes=[json_rdv(r) for r in tous.filter_by(statut="demande").order_by(RendezVous.date_heure)],
        a_venir=[json_rdv(r) for r in tous.filter(RendezVous.statut == "confirme", RendezVous.date_heure >= instant).order_by(RendezVous.date_heure)],
        passes=[json_rdv(r) for r in tous.filter((RendezVous.date_heure < instant) | RendezVous.statut.in_(["refuse", "annule"]))
                .filter(RendezVous.statut != "demande").order_by(RendezVous.date_heure.desc()).limit(50)],
    )


@medecin.post("/rendez-vous")
@role_requis("medecin")
def creer_rdv():
    d = request.get_json(silent=True) or {}
    champs = {}
    p = None
    if not isinstance(d.get("patiente_id"), int):
        champs["patiente_id"] = "Choisissez la patiente."
    else:
        p, refus = patiente_suivie(d["patiente_id"])
        if refus:
            return refus
    try:
        quand = datetime.fromisoformat(d.get("date_heure") or "")
        if quand < datetime.now():
            champs["date_heure"] = "Choisissez une date à venir."
        elif quand.weekday() > 4 or not 8 <= quand.hour < 18:
            champs["date_heure"] = "Les consultations ont lieu du lundi au vendredi, de 8 h à 18 h."
    except ValueError:
        champs["date_heure"] = "Date et heure invalides."
    motif = (d.get("motif") or "").strip()
    if len(motif) < 3:
        champs["motif"] = "Indiquez le motif."
    if champs:
        return jsonify(erreur="champs_invalides", message="Certains champs sont à corriger.", champs=champs), 422
    r = RendezVous(patiente_id=p.id, medecin_id=g.utilisateur.id, date_heure=quand, motif=motif[:200],
                   statut="confirme", demande_par="medecin")
    db.session.add(r)
    notifier(p.utilisateur_id, f"Rendez-vous fixé le {quand:%d/%m/%Y à %H:%M} : {motif[:80]}.", "/patiente/rendez-vous")
    db.session.commit()
    return jsonify(rendez_vous=json_rdv(r), patiente_prevenue=bool(p.utilisateur_id)), 201


@medecin.post("/rendez-vous/<int:rdv_id>/reponse")
@role_requis("medecin")
def repondre_rdv(rdv_id):
    r = db.session.get(RendezVous, rdv_id)
    if r is None or r.medecin_id != g.utilisateur.id:
        return erreur(404, "introuvable", "Rendez-vous introuvable.")
    if r.statut != "demande":
        return erreur(409, "deja_traite", "Cette demande a déjà été traitée.")
    d = request.get_json(silent=True) or {}
    message = (d.get("message") or "").strip()[:500]
    if d.get("decision") == "confirmer":
        r.statut = "confirme"
        texte = f"Votre rendez-vous du {r.date_heure:%d/%m/%Y à %H:%M} est confirmé."
    elif d.get("decision") == "refuser":
        if len(message) < 3:
            return jsonify(erreur="champs_invalides", message="Expliquez le refus à la patiente.", champs={"message": "Expliquez le refus à la patiente."}), 422
        r.statut = "refuse"
        texte = f"Votre demande de rendez-vous du {r.date_heure:%d/%m/%Y} n'a pas pu être acceptée : {message[:120]}"
    else:
        return erreur(422, "decision_invalide", "Choisissez de confirmer ou de refuser.")
    r.message = message or None
    notifier(r.patiente.utilisateur_id, texte, "/patiente/rendez-vous")  # la patiente est informée
    db.session.commit()
    return jsonify(rendez_vous=json_rdv(r))


@medecin.get("/exemples")
@role_requis("medecin")
def exemples():
    """Deux cas réels du jeu WDBC (un bénin, un malin) pour essayer le formulaire."""
    from sklearn.datasets import load_breast_cancer

    donnees = load_breast_cancer()
    malin = next(i for i, t in enumerate(donnees.target) if t == 0)
    benin = next(i for i, t in enumerate(donnees.target) if t == 1)
    ligne = lambda i: {c: float(v) for c, v in zip(prediction.COLONNES, donnees.data[i])}
    return jsonify(benin=ligne(benin), malin=ligne(malin))
