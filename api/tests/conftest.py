import os
import sys

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import create_app  # noqa: E402
from config import ConfigTest  # noqa: E402
from extensions import db  # noqa: E402
from modeles_bd import Utilisateur  # noqa: E402
from securite import limite_connexion  # noqa: E402

MDP = "MotDePasse2026"


@pytest.fixture()
def app():
    application = create_app(ConfigTest)
    limite_connexion.echecs.clear()
    with application.app_context():
        for nom, email, role in [
            ("Patiente Test", "patiente@test.tn", "patiente"),
            ("Dr Test", "medecin@test.tn", "medecin"),
            ("Dr Autre", "medecin2@test.tn", "medecin"),
            ("Admin Hôpital", "hopital@test.tn", "admin_hopital"),
            ("Admin ML", "ml@test.tn", "admin_ml"),
        ]:
            u = Utilisateur(nom=nom, email=email, role=role)
            u.definir_mot_de_passe(MDP)
            db.session.add(u)
        db.session.commit()
        yield application
        db.session.remove()
        db.drop_all()


@pytest.fixture()
def client(app):
    return app.test_client()


def connecter(client, email, mdp=MDP):
    r = client.post("/api/auth/connexion", json={"email": email, "mot_de_passe": mdp})
    assert r.status_code == 200, r.get_json()
    return {"Authorization": f"Bearer {r.get_json()['jeton']}"}
