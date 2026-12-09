"""Partie 5 : espace admin hôpital et validation des comptes médecins."""
from urllib.parse import parse_qs, urlparse

from conftest import connecter
from test_medecin import CAS_BENIN, CAS_MALIN, creer_patiente

INSCRIPTION_MEDECIN = {
    "nom": "Dr Nouveau", "email": "nouveau@test.tn", "mot_de_passe": "MotDePasse2026", "role": "medecin",
    "rpps": "12345678901", "conditions_acceptees": True,
}


def test_reserve_a_l_admin_hopital(client):
    for email in ("medecin@test.tn", "patiente@test.tn", "ml@test.tn"):
        assert client.get("/api/admin-hopital/tableau-de-bord", headers=connecter(client, email)).status_code == 403


def test_medecin_inscrit_attend_la_validation(client):
    r = client.post("/api/auth/inscription", json=INSCRIPTION_MEDECIN)
    assert r.status_code == 201 and r.get_json()["en_attente"] is True and "jeton" not in r.get_json()
    r = client.post("/api/auth/connexion", json={"email": "nouveau@test.tn", "mot_de_passe": "MotDePasse2026"})
    assert r.status_code == 403 and r.get_json()["erreur"] == "compte_en_attente"

    ea = connecter(client, "hopital@test.tn")
    assert any("à vérifier" in n["texte"] for n in client.get("/api/notifications", headers=ea).get_json()["notifications"])
    d = client.get("/api/admin-hopital/comptes?statut=en_attente", headers=ea).get_json()
    assert d["en_attente"] == 1 and d["comptes"][0]["rpps"] == "12345678901"
    assert client.post(f"/api/admin-hopital/comptes/{d['comptes'][0]['id']}/valider", headers=ea).status_code == 200
    assert client.post("/api/auth/connexion", json={"email": "nouveau@test.tn", "mot_de_passe": "MotDePasse2026"}).status_code == 200


def test_creation_de_compte_avec_lien_d_activation(client):
    ea = connecter(client, "hopital@test.tn")
    assert client.post("/api/admin-hopital/comptes", headers=ea, json={"nom": "Dr X", "email": "x@test.tn", "role": "medecin", "rpps": "12"}).status_code == 422
    assert client.post("/api/admin-hopital/comptes", headers=ea, json={"nom": "ML", "email": "y@test.tn", "role": "admin_ml"}).status_code == 422
    assert client.post("/api/admin-hopital/comptes", headers=ea, json={"nom": "Dr Test", "email": "medecin@test.tn", "role": "medecin", "rpps": "12345678901"}).status_code == 422
    r = client.post("/api/admin-hopital/comptes", headers=ea, json={"nom": "Dr Recrue", "email": "recrue@test.tn", "role": "medecin", "rpps": "123 456 789 01"})
    assert r.status_code == 201
    jeton = parse_qs(urlparse(r.get_json()["lien_activation"]).query)["jeton"][0]
    # La personne choisit son mot de passe avec le lien, puis se connecte
    assert client.post("/api/auth/reinitialiser", json={"jeton": jeton, "mot_de_passe": "Choisi-par-elle-2026"}).status_code == 200
    assert client.post("/api/auth/connexion", json={"email": "recrue@test.tn", "mot_de_passe": "Choisi-par-elle-2026"}).status_code == 200


def test_desactivation_coupe_l_acces(client):
    ea = connecter(client, "hopital@test.tn")
    em = connecter(client, "medecin@test.tn")
    creer_patiente(client, em)
    comptes = client.get("/api/admin-hopital/comptes?role=medecin", headers=ea).get_json()["comptes"]
    mid = next(c["id"] for c in comptes if c["email"] == "medecin@test.tn")
    r = client.post(f"/api/admin-hopital/comptes/{mid}/desactiver", headers=ea)
    assert r.get_json()["dossiers_a_reattribuer"] == 1
    assert client.get("/api/medecin/tableau-de-bord", headers=em).status_code == 401  # le jeton déjà émis ne sert plus
    assert client.post("/api/auth/connexion", json={"email": "medecin@test.tn", "mot_de_passe": "MotDePasse2026"}).status_code == 403
    client.post(f"/api/admin-hopital/comptes/{mid}/reactiver", headers=ea)
    assert client.post("/api/auth/connexion", json={"email": "medecin@test.tn", "mot_de_passe": "MotDePasse2026"}).status_code == 200


def test_limites_de_la_gestion_des_comptes(client):
    ea = connecter(client, "hopital@test.tn")
    comptes = client.get("/api/admin-hopital/comptes", headers=ea).get_json()["comptes"]
    assert all(c["role"] != "admin_ml" for c in comptes)  # gérés par l'équipe ML
    moi = next(c for c in comptes if c["moi"])
    assert client.post(f"/api/admin-hopital/comptes/{moi['id']}/desactiver", headers=ea).status_code == 409


def test_reattribution_d_un_dossier(client):
    ea = connecter(client, "hopital@test.tn")
    em = connecter(client, "medecin@test.tn")
    pid = creer_patiente(client, em)
    autre = next(m["id"] for m in client.get("/api/admin-hopital/medecins", headers=ea).get_json()["medecins"] if m["nom"] == "Dr Autre")
    assert client.post(f"/api/admin-hopital/patientes/{pid}/reattribuer", headers=ea, json={"medecin_id": 999}).status_code == 422
    assert client.post(f"/api/admin-hopital/patientes/{pid}/reattribuer", headers=ea, json={"medecin_id": autre}).status_code == 200
    # L'ancien médecin n'y a plus accès, le nouveau oui, et c'est tracé
    assert client.get(f"/api/medecin/patientes/{pid}", headers=em).status_code == 403
    d = client.get(f"/api/medecin/patientes/{pid}", headers=connecter(client, "medecin2@test.tn")).get_json()
    assert d["modifications"][0]["champ"] == "Médecin référent"


def test_statistiques_et_journal(client):
    ea = connecter(client, "hopital@test.tn")
    em = connecter(client, "medecin@test.tn")
    pid = creer_patiente(client, em)
    a1 = client.post("/api/medecin/analyses", headers=em, json={"patiente_id": pid, "mesures": CAS_BENIN}).get_json()["analyse"]["id"]
    client.post("/api/medecin/analyses", headers=em, json={"patiente_id": pid, "mesures": CAS_MALIN})
    client.post(f"/api/medecin/analyses/{a1}/decision", headers=em, json={"statut": "validee", "diagnostic_retenu": "benin", "interpretation": "Concordant."})

    d = client.get("/api/admin-hopital/tableau-de-bord", headers=ea).get_json()
    assert d["analyses_30j"] == 2 and d["malignes_30j"] == 1 and d["en_attente"] == 1
    assert d["concordance"] == 1.0 and len(d["semaines"]) == 12
    assert next(m for m in d["par_medecin"] if m["nom"] == "Dr Test")["analyses_30j"] == 2

    j = client.get("/api/admin-hopital/journal?classe=malin", headers=ea).get_json()
    assert j["total"] == 1
    ligne = j["lignes"][0]
    # Le journal n'expose ni le nom de la patiente ni le détail médical
    for absent in ("patiente", "mesures", "explication", "interpretation", "probabilite"):
        assert absent not in ligne
    csv = client.get("/api/admin-hopital/journal.csv", headers=ea)
    assert csv.mimetype == "text/csv" and "Amira" not in csv.get_data(as_text=True) and csv.get_data(as_text=True).count("\n") == 3
