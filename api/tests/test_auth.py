import re

import pytest

from conftest import MDP, connecter


def test_connexion_renvoie_jeton_et_espace(client):
    r = client.post("/api/auth/connexion", json={"email": "MEDECIN@test.tn", "mot_de_passe": MDP})
    assert r.status_code == 200
    d = r.get_json()
    assert d["jeton"] and d["utilisateur"]["role"] == "medecin" and d["espace"] == "/medecin"


def test_connexion_refuse_mauvais_mot_de_passe(client):
    r = client.post("/api/auth/connexion", json={"email": "medecin@test.tn", "mot_de_passe": "faux"})
    assert r.status_code == 401
    assert r.get_json()["erreur"] == "identifiants_incorrects"


def test_connexion_bloquee_apres_5_echecs(client):
    for _ in range(5):
        client.post("/api/auth/connexion", json={"email": "medecin@test.tn", "mot_de_passe": "faux"})
    r = client.post("/api/auth/connexion", json={"email": "medecin@test.tn", "mot_de_passe": MDP})
    assert r.status_code == 429


@pytest.mark.parametrize("email,espace", [
    ("patiente@test.tn", "patiente"),
    ("medecin@test.tn", "medecin"),
    ("hopital@test.tn", "admin-hopital"),
    ("ml@test.tn", "admin-ml"),
])
def test_chaque_role_n_accede_qu_a_son_espace(client, email, espace):
    entetes = connecter(client, email)
    for autre in ["patiente", "medecin", "admin-hopital", "admin-ml"]:
        r = client.get(f"/api/espaces/{autre}", headers=entetes)
        assert r.status_code == (200 if autre == espace else 403), (email, autre)


def test_sans_jeton_acces_refuse(client):
    r = client.get("/api/espaces/medecin")
    assert r.status_code == 401
    assert r.get_json()["erreur"] == "non_connecte"


def test_compte_desactive_perd_l_acces_immediatement(client, app):
    from extensions import db
    from modeles_bd import Utilisateur

    entetes = connecter(client, "medecin@test.tn")
    with app.app_context():
        Utilisateur.query.filter_by(email="medecin@test.tn").first().actif = False
        db.session.commit()
    assert client.get("/api/espaces/medecin", headers=entetes).status_code == 401


def test_deconnexion_ferme_le_jeton(client):
    entetes = connecter(client, "patiente@test.tn")
    assert client.post("/api/auth/deconnexion", headers=entetes).status_code == 200
    r = client.get("/api/auth/moi", headers=entetes)
    assert r.status_code == 401 and r.get_json()["erreur"] == "session_fermee"


def test_inscription_patiente(client):
    r = client.post("/api/auth/inscription", json={
        "nom": "Leïla Mansour", "email": "leila@exemple.tn", "mot_de_passe": "Bonjour2026",
        "role": "patiente", "conditions_acceptees": True,
    })
    assert r.status_code == 201
    assert r.get_json()["espace"] == "/patiente"


def test_inscription_verifie_les_champs(client):
    r = client.post("/api/auth/inscription", json={
        "nom": "D", "email": "pas-un-email", "mot_de_passe": "court", "role": "medecin", "rpps": "123",
    })
    assert r.status_code == 422
    champs = r.get_json()["champs"]
    assert set(champs) >= {"nom", "email", "mot_de_passe", "rpps", "conditions_acceptees"}


def test_inscription_interdite_pour_les_roles_admin(client):
    r = client.post("/api/auth/inscription", json={
        "nom": "Pirate", "email": "pirate@exemple.tn", "mot_de_passe": "Bonjour2026",
        "role": "admin_ml", "conditions_acceptees": True,
    })
    assert r.status_code == 422 and "role" in r.get_json()["champs"]


def test_inscription_email_deja_pris(client):
    r = client.post("/api/auth/inscription", json={
        "nom": "Doublon", "email": "patiente@test.tn", "mot_de_passe": "Bonjour2026",
        "role": "patiente", "conditions_acceptees": True,
    })
    assert r.status_code == 409


def test_mot_de_passe_oublie_puis_reinitialisation(client):
    r = client.post("/api/auth/mot-de-passe-oublie", json={"email": "patiente@test.tn"})
    assert r.status_code == 200
    jeton = re.search(r"jeton=([\w-]+)", r.get_json()["lien_dev"]).group(1)

    assert client.post("/api/auth/reinitialiser", json={"jeton": jeton, "mot_de_passe": "court"}).status_code == 422
    assert client.post("/api/auth/reinitialiser", json={"jeton": jeton, "mot_de_passe": "Nouveau2026x"}).status_code == 200
    # Le lien ne sert qu'une fois
    assert client.post("/api/auth/reinitialiser", json={"jeton": jeton, "mot_de_passe": "Encore2026xx"}).status_code == 400
    connecter(client, "patiente@test.tn", "Nouveau2026x")


def test_mot_de_passe_oublie_ne_revele_pas_les_comptes(client):
    inconnu = client.post("/api/auth/mot-de-passe-oublie", json={"email": "inconnu@test.tn"}).get_json()
    connu = client.post("/api/auth/mot-de-passe-oublie", json={"email": "patiente@test.tn"}).get_json()
    assert inconnu["message"] == connu["message"]
    assert "lien_dev" not in inconnu
