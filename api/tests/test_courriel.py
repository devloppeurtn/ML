"""Partie 7 : envoi des e-mails (activation, mot de passe oublié, compte validé)."""
import re

import pytest

import courriel
from conftest import connecter


@pytest.fixture(autouse=True)
def boite_vide():
    courriel.envoyes.clear()
    yield
    courriel.envoyes.clear()


def dernier():
    msg = courriel.envoyes[-1]
    return msg["To"], msg["Subject"], msg.get_body(("plain",)).get_content(), msg.get_body(("html",)).get_content()


def test_compte_cree_recoit_son_lien(client):
    eh = connecter(client, "hopital@test.tn")
    r = client.post("/api/admin-hopital/comptes", headers=eh, json={"nom": "Dr Hela Mejri", "email": "hela@test.tn", "role": "medecin", "rpps": "10101010101"}).get_json()
    a, sujet, texte, html = dernier()
    assert a == "hela@test.tn" and "prêt" in sujet and r["courriel"] == "boite_de_test"
    assert r["lien_activation"] in texte and "7 jours" in texte and "Choisir mon mot de passe" in html
    # Nouveau lien : un nouvel e-mail
    client.post(f"/api/admin-hopital/comptes/{r['compte']['id']}/lien", headers=eh)
    assert len(courriel.envoyes) == 2


def test_lien_masque_quand_l_email_part_vraiment(client, app, monkeypatch):
    app.config["SMTP_HOTE"] = "smtp.exemple.test"
    monkeypatch.setattr(courriel, "_smtp", lambda cfg, msg: courriel.envoyes.append(msg))
    r = client.post("/api/admin-hopital/comptes", headers=connecter(client, "hopital@test.tn"),
                    json={"nom": "Sara Test", "email": "sara@test.tn", "role": "patiente"}).get_json()
    assert r["courriel"] == "envoye" and "lien_activation" not in r and r["email"] == "sara@test.tn"


def test_echec_smtp_rend_le_lien_a_l_admin(client, app, monkeypatch):
    app.config["SMTP_HOTE"] = "smtp.exemple.test"

    def panne(cfg, msg):
        raise OSError("connexion refusée")

    monkeypatch.setattr(courriel, "_smtp", panne)
    r = client.post("/api/admin-hopital/comptes", headers=connecter(client, "hopital@test.tn"),
                    json={"nom": "Sara Test", "email": "sara@test.tn", "role": "patiente"}).get_json()
    assert r["courriel"] == "non_envoye" and r["lien_activation"].startswith("http")


def test_mot_de_passe_oublie(client):
    client.post("/api/auth/mot-de-passe-oublie", json={"email": "inconnue@test.tn"})
    assert courriel.envoyes == []  # aucune adresse inconnue ne reçoit d'e-mail
    client.post("/api/auth/mot-de-passe-oublie", json={"email": "patiente@test.tn"})
    a, _, texte, _ = dernier()
    assert a == "patiente@test.tn" and "30 minutes" in texte and re.search(r"reinitialiser\?jeton=[\w-]+", texte)


def test_medecin_valide_prevenu(client):
    client.post("/api/auth/inscription", json={"nom": "Dr Nouveau", "email": "nouveau@test.tn", "mot_de_passe": "MotDePasse2026", "role": "medecin", "rpps": "12345678901", "conditions_acceptees": True})
    eh = connecter(client, "hopital@test.tn")
    compte = next(c for c in client.get("/api/admin-hopital/comptes", headers=eh).get_json()["comptes"] if c["email"] == "nouveau@test.tn")
    client.post(f"/api/admin-hopital/comptes/{compte['id']}/valider", headers=eh)
    a, sujet, _, _ = dernier()
    assert a == "nouveau@test.tn" and "validé" in sujet


def test_boite_de_test_absente_en_production(client, app):
    assert client.get("/api/dev/courriels").status_code == 200
    app.config["MODE_DEV"] = False
    assert client.get("/api/dev/courriels").status_code == 404
