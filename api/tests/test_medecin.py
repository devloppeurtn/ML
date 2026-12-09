import io

from sklearn.datasets import load_breast_cancer

from conftest import connecter
from prediction import COLONNES

DONNEES = load_breast_cancer()
CAS_MALIN = {c: float(v) for c, v in zip(COLONNES, DONNEES.data[next(i for i, t in enumerate(DONNEES.target) if t == 0)])}
CAS_BENIN = {c: float(v) for c, v in zip(COLONNES, DONNEES.data[next(i for i, t in enumerate(DONNEES.target) if t == 1)])}


def creer_patiente(client, entetes, nom="Amira Ben Salem"):
    r = client.post("/api/medecin/patientes", headers=entetes, json={
        "nom": nom, "date_naissance": "1979-03-14", "antecedents": "aucun", "brca": "non_teste", "densite": "B",
    })
    assert r.status_code == 201, r.get_json()
    return r.get_json()["patiente"]["id"]


def test_espace_reserve_au_medecin(client):
    entetes = connecter(client, "patiente@test.tn")
    assert client.get("/api/medecin/patientes", headers=entetes).status_code == 403


def test_ajout_et_recherche_de_patiente(client):
    e = connecter(client, "medecin@test.tn")
    creer_patiente(client, e)
    creer_patiente(client, e, "Leïla Mansour")
    noms = [p["nom"] for p in client.get("/api/medecin/patientes?q=leïla", headers=e).get_json()["patientes"]]
    assert noms == ["Leïla Mansour"]


def test_ajout_verifie_les_champs(client):
    e = connecter(client, "medecin@test.tn")
    r = client.post("/api/medecin/patientes", headers=e, json={"nom": "A", "email": "faux", "date_naissance": "2999-01-01"})
    assert r.status_code == 422
    assert set(r.get_json()["champs"]) >= {"nom", "email", "date_naissance"}


def test_un_medecin_ne_voit_pas_les_patientes_d_un_autre(client):
    pid = creer_patiente(client, connecter(client, "medecin@test.tn"))
    autre = connecter(client, "medecin2@test.tn")
    assert client.get(f"/api/medecin/patientes/{pid}", headers=autre).status_code == 403
    assert client.get("/api/medecin/patientes", headers=autre).get_json()["patientes"] == []
    r = client.post("/api/medecin/analyses", headers=autre, json={"patiente_id": pid, "mesures": CAS_MALIN})
    assert r.status_code == 403


def test_analyse_cas_malin_et_cas_benin(client):
    e = connecter(client, "medecin@test.tn")
    pid = creer_patiente(client, e)
    malin = client.post("/api/medecin/analyses", headers=e, json={"patiente_id": pid, "mesures": CAS_MALIN}).get_json()["analyse"]
    benin = client.post("/api/medecin/analyses", headers=e, json={"patiente_id": pid, "mesures": CAS_BENIN}).get_json()["analyse"]
    assert malin["classe"] == "malin" and malin["probabilite"] >= malin["seuil"]
    assert benin["classe"] == "benin" and benin["probabilite"] < benin["seuil"]
    contributions = malin["explication"]["contributions"]
    assert len(contributions) == 30
    assert abs(contributions[0]["contribution"]) >= abs(contributions[-1]["contribution"])
    assert malin["statut"] == "en_attente"


def test_analyse_refuse_mesures_manquantes_ou_invalides(client):
    e = connecter(client, "medecin@test.tn")
    pid = creer_patiente(client, e)
    mesures = dict(CAS_BENIN)
    del mesures["radius_mean"]
    mesures["area_mean"] = -3
    mesures["texture_mean"] = "abc"
    r = client.post("/api/medecin/analyses", headers=e, json={"patiente_id": pid, "mesures": mesures})
    assert r.status_code == 422
    assert set(r.get_json()["champs"]) == {"radius_mean", "area_mean", "texture_mean"}
    # aucune analyse n'a été enregistrée
    assert client.get(f"/api/medecin/patientes/{pid}", headers=e).get_json()["analyses"] == []


def test_decision_du_medecin(client):
    e = connecter(client, "medecin@test.tn")
    pid = creer_patiente(client, e)
    aid = client.post("/api/medecin/analyses", headers=e, json={"patiente_id": pid, "mesures": CAS_MALIN}).get_json()["analyse"]["id"]
    assert client.post(f"/api/medecin/analyses/{aid}/decision", headers=e, json={"statut": "validee"}).status_code == 422
    r = client.post(f"/api/medecin/analyses/{aid}/decision", headers=e, json={
        "statut": "validee", "diagnostic_retenu": "malin", "interpretation": "Concordant avec l’imagerie, biopsie demandée.",
    })
    a = r.get_json()["analyse"]
    assert a["statut"] == "validee" and a["diagnostic_retenu"] == "malin" and a["decide_le"]


def test_modification_du_dossier_tracee(client):
    e = connecter(client, "medecin@test.tn")
    pid = creer_patiente(client, e)
    r = client.patch(f"/api/medecin/patientes/{pid}", headers=e, json={"densite": "C", "telephone": "+216 22 418 903"})
    assert r.get_json()["modifications"] == 2
    modifs = client.get(f"/api/medecin/patientes/{pid}", headers=e).get_json()["modifications"]
    assert {m["champ"] for m in modifs} == {"Densité mammaire", "Téléphone"}


def test_observation(client):
    e = connecter(client, "medecin@test.tn")
    pid = creer_patiente(client, e)
    assert client.post(f"/api/medecin/patientes/{pid}/observations", headers=e, json={"texte": "Nodule de 14 mm.", "partagee": False}).status_code == 201
    obs = client.get(f"/api/medecin/patientes/{pid}", headers=e).get_json()["observations"]
    assert obs[0]["texte"] == "Nodule de 14 mm." and obs[0]["partagee"] is False


def test_tableau_de_bord(client):
    e = connecter(client, "medecin@test.tn")
    pid = creer_patiente(client, e)
    client.post("/api/medecin/analyses", headers=e, json={"patiente_id": pid, "mesures": CAS_MALIN})
    d = client.get("/api/medecin/tableau-de-bord", headers=e).get_json()
    assert d["patientes"] == 1 and d["analyses_30j"] == 1 and d["malignes_30j"] == 1 and d["a_interpreter"] == 1
    assert len(d["semaines"]) == 6


def test_extraction_csv(client):
    e = connecter(client, "medecin@test.tn")
    entete = ";".join(COLONNES[:28])  # 2 colonnes manquantes
    ligne = ";".join(str(CAS_BENIN[c]).replace(".", ",") for c in COLONNES[:28])
    fichier = (io.BytesIO(f"id;{entete}\n842302;{ligne}\n".encode()), "mesures.csv")
    r = client.post("/api/extraction/csv", headers=e, data={"fichier": fichier}, content_type="multipart/form-data")
    d = r.get_json()
    assert r.status_code == 200
    assert d["colonnes_manquantes"] == COLONNES[28:]
    assert abs(d["mesures"]["radius_mean"] - CAS_BENIN["radius_mean"]) < 1e-9


def test_extraction_refuse_un_autre_format(client):
    e = connecter(client, "medecin@test.tn")
    r = client.post("/api/extraction/csv", headers=e, data={"fichier": (io.BytesIO(b"x"), "photo.png")}, content_type="multipart/form-data")
    assert r.status_code == 415
