"""Partie 6 : espace admin ML (registre des modèles, métriques, surveillance, journal des prédictions)."""
import json
import os
import shutil

import joblib
import pytest

import prediction
from conftest import connecter
from test_medecin import CAS_BENIN, CAS_MALIN, creer_patiente

DEV = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "modeles")


@pytest.fixture()
def dossier(tmp_path, monkeypatch):
    """Un dossier de modèles temporaire : le modèle de dev, une variante au seuil trop haut et un fichier cassé."""
    shutil.copy(os.path.join(DEV, "modele_amal_dev.joblib"), tmp_path / "modele_amal_dev.joblib")
    shutil.copy(os.path.join(DEV, "metriques_amal_dev.json"), tmp_path / "metriques_amal_dev.json")
    p = joblib.load(os.path.join(DEV, "modele_amal_dev.joblib"))
    p.update(nom="Variante seuil 0,9", seuil=0.9, dev=False)
    joblib.dump(p, tmp_path / "modele_variante.joblib")
    (tmp_path / "modele_casse.joblib").write_bytes(b"pas un modele")
    monkeypatch.setattr(prediction, "DOSSIER_MODELES", str(tmp_path))
    monkeypatch.delenv("MODELE_PATH", raising=False)
    return tmp_path


def test_reserve_a_l_admin_ml(client):
    for email in ("medecin@test.tn", "hopital@test.tn", "patiente@test.tn"):
        assert client.get("/api/admin-ml/vue-ensemble", headers=connecter(client, email)).status_code == 403


def test_registre_verifie_chaque_fichier(client, dossier):
    d = client.get("/api/admin-ml/modeles", headers=connecter(client, "ml@test.tn")).get_json()
    fichiers = {f["fichier"]: f for f in d["fichiers"]}
    assert d["actif"] == "modele_amal_dev.joblib" and fichiers["modele_amal_dev.joblib"]["actif"]
    assert fichiers["modele_amal_dev.joblib"]["verification"]["auc"] > 0.95
    assert fichiers["modele_casse.joblib"]["erreurs"]  # illisible
    variante = fichiers["modele_variante.joblib"]
    assert not variante["erreurs"] and any("98" in a for a in variante["avertissements"])  # rappel trop bas au seuil 0,9
    assert any("cellule 7.5" in a for a in variante["avertissements"])  # pas de métriques exportées


def test_activation_change_le_modele_des_predictions(client, dossier):
    eml = connecter(client, "ml@test.tn")
    assert client.post("/api/admin-ml/modeles/activer", headers=eml, json={"fichier": "modele_variante.joblib", "motif": ""}).status_code == 422
    assert client.post("/api/admin-ml/modeles/activer", headers=eml, json={"fichier": "modele_casse.joblib", "motif": "Essai"}).status_code == 422
    assert client.post("/api/admin-ml/modeles/activer", headers=eml, json={"fichier": "../app.py", "motif": "Essai"}).status_code == 404
    r = client.post("/api/admin-ml/modeles/activer", headers=eml, json={"fichier": "modele_variante.joblib", "motif": "Essai du seuil 0,9"})
    assert r.status_code == 200 and r.get_json()["modele"]["seuil"] == 0.9

    # Les nouvelles analyses utilisent ce modèle, et les médecins sont prévenus
    em = connecter(client, "medecin@test.tn")
    a = client.post("/api/medecin/analyses", headers=em, json={"patiente_id": creer_patiente(client, em), "mesures": CAS_MALIN}).get_json()["analyse"]
    assert a["modele"] == "Variante seuil 0,9" and a["seuil"] == 0.9
    assert any("mis à jour" in n["texte"] for n in client.get("/api/notifications", headers=em).get_json()["notifications"])

    # Retour en arrière, tracé dans l'historique
    client.post("/api/admin-ml/modeles/activer", headers=eml, json={"fichier": "modele_amal_dev.joblib", "motif": "Retour au modèle validé"})
    d = client.get("/api/admin-ml/modeles", headers=eml).get_json()
    assert d["actif"] == "modele_amal_dev.joblib" and [h["motif"] for h in d["historique"]] == ["Retour au modèle validé", "Essai du seuil 0,9"]
    assert len(d["historique"][0]["empreinte"]) == 64


def test_metriques_du_notebook(client, dossier):
    eml = connecter(client, "ml@test.tn")
    m = client.get("/api/admin-ml/metriques", headers=eml).get_json()["metriques"]
    assert m["seuil"] == round(joblib.load(dossier / "modele_amal_dev.joblib")["seuil"], 2) and len(m["seuils"]) == 99 and m["comparaison"]
    assert client.get("/api/admin-ml/metriques?fichier=modele_variante.joblib", headers=eml).status_code == 404


def test_surveillance_et_journal(client, dossier):
    eml = connecter(client, "ml@test.tn")
    em = connecter(client, "medecin@test.tn")
    pid = creer_patiente(client, em)
    benin = client.post("/api/medecin/analyses", headers=em, json={"patiente_id": pid, "mesures": CAS_BENIN}).get_json()["analyse"]["id"]
    client.post("/api/medecin/analyses", headers=em, json={"patiente_id": pid, "mesures": CAS_MALIN})
    # Le médecin conclut « malin » alors que l'outil disait « bénin » : faux négatif possible
    client.post(f"/api/medecin/analyses/{benin}/decision", headers=em, json={"statut": "contestee", "diagnostic_retenu": "malin", "interpretation": "Biopsie positive."})

    s = client.get("/api/admin-ml/surveillance", headers=eml).get_json()
    assert s["total"] == 2 and sum(s["histogramme"]) == 2 and len(s["derive"]) == 30 and s["importance"]
    assert s["desaccords"][0]["id"] == benin and s["desaccords"][0]["type"] == "faux_negatif"
    v = client.get("/api/admin-ml/vue-ensemble", headers=eml).get_json()
    assert v["production"]["faux_negatifs_possibles"] == 1 and v["metriques"]["test"]["rappel"] > 0.9

    j = client.get("/api/admin-ml/predictions?desaccord=1", headers=eml).get_json()
    assert j["total"] == 1 and len(j["lignes"][0]["principales"]) == 3 and "patiente" not in j["lignes"][0]
    csv = client.get("/api/admin-ml/predictions.csv", headers=eml).get_data(as_text=True)
    assert csv.count("\n") == 3 and "radius_mean" in csv.splitlines()[0]
