"""Partie 3b : historique, comparaison, rapports PDF, rendez-vous, notifications."""
from datetime import datetime, timedelta

from conftest import connecter
from extensions import db
from modeles_bd import Patiente, RendezVous, Utilisateur
from test_medecin import CAS_BENIN, CAS_MALIN, creer_patiente


def analyser(client, e, pid, mesures):
    return client.post("/api/medecin/analyses", headers=e, json={"patiente_id": pid, "mesures": mesures}).get_json()["analyse"]["id"]


def test_historique_filtre(client):
    e = connecter(client, "medecin@test.tn")
    p1 = creer_patiente(client, e, "Amira Ben Salem")
    p2 = creer_patiente(client, e, "Leïla Mansour")
    analyser(client, e, p1, CAS_BENIN)
    analyser(client, e, p2, CAS_MALIN)
    tout = client.get("/api/medecin/analyses", headers=e).get_json()
    assert tout["total"] == 2 and tout["malignes"] == 1
    assert client.get("/api/medecin/analyses?classe=malin", headers=e).get_json()["analyses"][0]["patiente"]["nom"] == "Leïla Mansour"
    assert client.get("/api/medecin/analyses?q=amira", headers=e).get_json()["total"] == 1
    demain = (datetime.now() + timedelta(days=1)).date().isoformat()
    assert client.get(f"/api/medecin/analyses?du={demain}", headers=e).get_json()["total"] == 0
    # Un autre médecin ne voit rien
    assert client.get("/api/medecin/analyses", headers=connecter(client, "medecin2@test.tn")).get_json()["total"] == 0


def test_comparaison_meme_patiente_seulement(client):
    e = connecter(client, "medecin@test.tn")
    p1 = creer_patiente(client, e)
    p2 = creer_patiente(client, e, "Autre Patiente")
    a = analyser(client, e, p1, CAS_BENIN)
    b = analyser(client, e, p1, CAS_MALIN)
    c = analyser(client, e, p2, CAS_MALIN)
    d = client.get(f"/api/medecin/comparaison?a={b}&b={a}", headers=e).get_json()
    assert d["avant"]["id"] == a and d["apres"]["id"] == b  # remises dans l'ordre chronologique
    assert client.get(f"/api/medecin/comparaison?a={a}&b={c}", headers=e).status_code == 422
    assert client.get(f"/api/medecin/comparaison?a={a}&b={a}", headers=e).status_code == 400


def test_rapport_pdf_archive(client):
    e = connecter(client, "medecin@test.tn")
    aid = analyser(client, e, creer_patiente(client, e), CAS_MALIN)
    r = client.get(f"/api/medecin/analyses/{aid}/rapport.pdf", headers=e)
    assert r.status_code == 200 and r.mimetype == "application/pdf" and r.data[:4] == b"%PDF"
    archives = client.get("/api/medecin/rapports", headers=e).get_json()["rapports"]
    assert len(archives) == 1 and archives[0]["analyse_id"] == aid and archives[0]["auteur"] == "Dr Test"
    assert client.get(f"/api/medecin/rapports/{archives[0]['id']}.pdf", headers=e).data[:4] == b"%PDF"
    # Un autre médecin ne peut ni générer ni télécharger
    autre = connecter(client, "medecin2@test.tn")
    assert client.get(f"/api/medecin/analyses/{aid}/rapport.pdf", headers=autre).status_code == 403
    assert client.get(f"/api/medecin/rapports/{archives[0]['id']}.pdf", headers=autre).status_code == 404


def test_rendez_vous_cree_et_reponse(client, app):
    e = connecter(client, "medecin@test.tn")
    pid = creer_patiente(client, e)
    futur = datetime.now() + timedelta(days=5)
    while futur.weekday() > 4:
        futur += timedelta(days=1)
    futur = futur.replace(hour=10, minute=0, second=0, microsecond=0).isoformat()
    assert client.post("/api/medecin/rendez-vous", headers=e, json={"patiente_id": pid, "date_heure": "2001-01-01T10:00", "motif": "Contrôle"}).status_code == 422
    r = client.post("/api/medecin/rendez-vous", headers=e, json={"patiente_id": pid, "date_heure": futur, "motif": "Contrôle à 6 mois"})
    assert r.status_code == 201 and r.get_json()["rendez_vous"]["statut"] == "confirme"

    # Demande faite par la patiente (partie 4), traitée ici par le médecin
    with app.app_context():
        medecin = Utilisateur.query.filter_by(email="medecin@test.tn").first()
        compte = Utilisateur.query.filter_by(email="patiente@test.tn").first()
        p = db.session.get(Patiente, pid)
        p.utilisateur_id = compte.id
        demande = RendezVous(patiente_id=pid, medecin_id=medecin.id, date_heure=datetime.now() + timedelta(days=2), motif="Résultat")
        db.session.add(demande)
        db.session.commit()
        demande_id = demande.id

    liste = client.get("/api/medecin/rendez-vous", headers=e).get_json()
    assert [d["id"] for d in liste["demandes"]] == [demande_id] and len(liste["a_venir"]) == 1
    assert client.post(f"/api/medecin/rendez-vous/{demande_id}/reponse", headers=e, json={"decision": "refuser"}).status_code == 422
    assert client.post(f"/api/medecin/rendez-vous/{demande_id}/reponse", headers=e, json={"decision": "refuser", "message": "Créneau complet, proposez le jeudi."}).status_code == 200
    assert client.post(f"/api/medecin/rendez-vous/{demande_id}/reponse", headers=e, json={"decision": "confirmer"}).status_code == 409

    # La patiente est informée
    notes = client.get("/api/notifications", headers=connecter(client, "patiente@test.tn")).get_json()
    assert notes["non_lues"] == 1 and "n'a pas pu être acceptée" in notes["notifications"][0]["texte"]


def test_decision_notifie_la_patiente_et_notifications_lues(client, app):
    e = connecter(client, "medecin@test.tn")
    pid = creer_patiente(client, e)
    with app.app_context():
        db.session.get(Patiente, pid).utilisateur_id = Utilisateur.query.filter_by(email="patiente@test.tn").first().id
        db.session.commit()
    aid = analyser(client, e, pid, CAS_BENIN)
    client.post(f"/api/medecin/analyses/{aid}/decision", headers=e, json={"statut": "validee", "diagnostic_retenu": "benin", "interpretation": "Concordant, contrôle à 6 mois."})

    ep = connecter(client, "patiente@test.tn")
    d = client.get("/api/notifications", headers=ep).get_json()
    assert d["non_lues"] == 1 and d["notifications"][0]["lien"] == f"/patiente/resultats/{aid}"
    nid = d["notifications"][0]["id"]
    # Un autre utilisateur ne peut pas la marquer comme lue
    assert client.post(f"/api/notifications/{nid}/lue", headers=e).status_code == 404
    assert client.post(f"/api/notifications/{nid}/lue", headers=ep).get_json()["notification"]["lue"] is True
    assert client.get("/api/notifications/compte", headers=ep).get_json()["non_lues"] == 0
