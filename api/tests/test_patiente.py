"""Partie 4 : espace patiente."""
from datetime import datetime, timedelta

from conftest import connecter
from test_medecin import CAS_BENIN, CAS_MALIN, creer_patiente


def creneau(jours=3, heure=10):
    """Un créneau de semaine, dans les horaires de consultation."""
    d = datetime.now() + timedelta(days=jours)
    while d.weekday() > 4:
        d += timedelta(days=1)
    return d.replace(hour=heure, minute=0, second=0, microsecond=0).isoformat()


def preparer(client):
    """Un dossier relié au compte patiente@test.tn, avec une analyse interprétée et une en attente."""
    em = connecter(client, "medecin@test.tn")
    pid = creer_patiente(client, em)
    assert client.post(f"/api/medecin/patientes/{pid}/lier-compte", headers=em, json={"email": "patiente@test.tn"}).status_code == 200
    a1 = client.post("/api/medecin/analyses", headers=em, json={"patiente_id": pid, "mesures": CAS_BENIN}).get_json()["analyse"]["id"]
    client.post(f"/api/medecin/analyses/{a1}/decision", headers=em, json={"statut": "validee", "diagnostic_retenu": "benin", "interpretation": "Résultat rassurant, contrôle dans 6 mois."})
    a2 = client.post("/api/medecin/analyses", headers=em, json={"patiente_id": pid, "mesures": CAS_MALIN}).get_json()["analyse"]["id"]
    return em, connecter(client, "patiente@test.tn"), pid, a1, a2


def test_reserve_a_la_patiente(client):
    assert client.get("/api/patiente/accueil", headers=connecter(client, "medecin@test.tn")).status_code == 403
    d = client.get("/api/patiente/accueil", headers=connecter(client, "patiente@test.tn")).get_json()
    assert d["dossier_relie"] is False and d["dernier_resultat"] is None


def test_liaison_du_compte(client):
    em = connecter(client, "medecin@test.tn")
    pid = creer_patiente(client, em)
    assert client.post(f"/api/medecin/patientes/{pid}/lier-compte", headers=em, json={"email": "inconnue@test.tn"}).status_code == 404
    # Un compte qui n'est pas une patiente ne peut pas être relié
    assert client.post(f"/api/medecin/patientes/{pid}/lier-compte", headers=em, json={"email": "medecin2@test.tn"}).status_code == 404
    # Un autre médecin ne peut pas relier un dossier qu'il ne suit pas
    autre = connecter(client, "medecin2@test.tn")
    assert client.post(f"/api/medecin/patientes/{pid}/lier-compte", headers=autre, json={"email": "patiente@test.tn"}).status_code == 403
    r = client.post(f"/api/medecin/patientes/{pid}/lier-compte", headers=em, json={"email": "Patiente@Test.tn"})
    assert r.get_json()["patiente"]["compte_email"] == "patiente@test.tn"
    ep = connecter(client, "patiente@test.tn")
    assert client.get("/api/patiente/accueil", headers=ep).get_json()["dossier_relie"] is True
    client.post(f"/api/medecin/patientes/{pid}/delier-compte", headers=em)
    assert client.get("/api/patiente/accueil", headers=ep).get_json()["dossier_relie"] is False


def test_seuls_les_resultats_interpretes_sans_detail_technique(client):
    _, ep, _, a1, a2 = preparer(client)
    d = client.get("/api/patiente/resultats", headers=ep).get_json()
    assert [r["id"] for r in d["resultats"]] == [a1] and d["en_cours"] == 1
    detail = client.get(f"/api/patiente/resultats/{a1}", headers=ep).get_json()["resultat"]
    assert detail["conclusion"] == "benin" and "contrôle" in detail["interpretation"]
    for technique in ("probabilite", "seuil", "explication", "mesures", "modele", "classe"):
        assert technique not in detail
    # L'analyse en attente reste invisible
    assert client.get(f"/api/patiente/resultats/{a2}", headers=ep).status_code == 404
    pdf = client.get(f"/api/patiente/resultats/{a1}/compte-rendu.pdf", headers=ep)
    assert pdf.status_code == 200 and pdf.data[:4] == b"%PDF"


def test_une_patiente_ne_voit_pas_les_resultats_d_une_autre(client, app):
    em, _, _, a1, _ = preparer(client)
    with app.app_context():
        from extensions import db
        from modeles_bd import Utilisateur
        u = Utilisateur(nom="Autre Patiente", email="autre@test.tn", role="patiente")
        u.definir_mot_de_passe("MotDePasse2026")
        db.session.add(u)
        db.session.commit()
    autre = connecter(client, "autre@test.tn")
    assert client.get(f"/api/patiente/resultats/{a1}", headers=autre).status_code == 404
    assert client.get(f"/api/patiente/resultats/{a1}/compte-rendu.pdf", headers=autre).status_code == 404
    assert client.get("/api/patiente/resultats", headers=autre).get_json()["resultats"] == []


def test_demande_et_annulation_de_rendez_vous(client):
    em, ep, _, _, _ = preparer(client)
    samedi = datetime.now() + timedelta(days=7)
    while samedi.weekday() != 5:
        samedi += timedelta(days=1)
    assert client.post("/api/patiente/rendez-vous", headers=ep, json={"date_heure": samedi.replace(hour=10).isoformat(), "motif": "Contrôle"}).status_code == 422
    assert client.post("/api/patiente/rendez-vous", headers=ep, json={"date_heure": creneau(heure=20), "motif": "Contrôle"}).status_code == 422
    r = client.post("/api/patiente/rendez-vous", headers=ep, json={"date_heure": creneau(), "motif": "Discuter de mon résultat"})
    assert r.status_code == 201 and r.get_json()["rendez_vous"]["statut"] == "demande"
    rid = r.get_json()["rendez_vous"]["id"]

    # Le médecin est prévenu et voit la demande
    assert any("Nouvelle demande" in n["texte"] for n in client.get("/api/notifications", headers=em).get_json()["notifications"])
    assert [d["id"] for d in client.get("/api/medecin/rendez-vous", headers=em).get_json()["demandes"]] == [rid]

    assert client.post(f"/api/patiente/rendez-vous/{rid}/annuler", headers=ep).get_json()["rendez_vous"]["statut"] == "annule"
    assert client.post(f"/api/patiente/rendez-vous/{rid}/annuler", headers=ep).status_code == 409
    # Un autre compte ne peut pas annuler
    assert client.post(f"/api/patiente/rendez-vous/{rid}/annuler", headers=em).status_code == 403


def test_dossier_montre_seulement_les_observations_partagees(client):
    em, ep, pid, _, _ = preparer(client)
    client.post(f"/api/medecin/patientes/{pid}/observations", headers=em, json={"texte": "Examen clinique normal.", "partagee": True})
    client.post(f"/api/medecin/patientes/{pid}/observations", headers=em, json={"texte": "Note interne au médecin.", "partagee": False})
    d = client.get("/api/patiente/dossier", headers=ep).get_json()
    assert [o["texte"] for o in d["observations"]] == ["Examen clinique normal."]
    assert d["dossiers"][0]["medecin"] == "Dr Test"
