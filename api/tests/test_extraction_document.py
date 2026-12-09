"""Partie 7 : lecture d'un compte rendu en PDF ou en photo."""
import io
import os

import pytest
from PIL import Image, ImageDraw, ImageFont
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

import courriel  # noqa: F401  (même environnement que l'application)
import lecture_document
from conftest import connecter
from test_medecin import CAS_MALIN

NOMS = [("radius", "Rayon"), ("texture", "Texture"), ("perimeter", "Périmètre"), ("area", "Surface"), ("smoothness", "Régularité"),
        ("compactness", "Compacité"), ("concavity", "Concavité"), ("concave_points", "Points concaves"), ("symmetry", "Symétrie"),
        ("fractal_dimension", "Dimension fractale")]


def fr(v):
    return f"{v:g}".replace(".", ",")


def lignes_compte_rendu(mesures):
    return ["Laboratoire d'anatomie pathologique", "Compte rendu de cytoponction mammaire", "",
            "Mesure    Moyenne    Erreur type    Pire valeur"] + \
           [f"{nom}    {fr(mesures[m + '_mean'])}    {fr(mesures[m + '_se'])}    {fr(mesures[m + '_worst'])}" for m, nom in NOMS]


def pdf(lignes):
    tampon = io.BytesIO()
    c = canvas.Canvas(tampon, pagesize=A4)
    y = 780
    for l in lignes:
        c.drawString(50, y, l)
        y -= 18
    c.save()
    return tampon.getvalue()


def envoyer(client, entetes, contenu, nom):
    return client.post("/api/extraction/document", headers=entetes, data={"fichier": (io.BytesIO(contenu), nom)}, content_type="multipart/form-data")


def test_pdf_numerique(client):
    em = connecter(client, "medecin@test.tn")
    r = envoyer(client, em, pdf(lignes_compte_rendu(CAS_MALIN)), "compte-rendu.pdf")
    d = r.get_json()
    assert r.status_code == 200 and d["methode"] == "texte" and d["source"] == "pdf"
    assert d["colonnes_manquantes"] == [] and d["a_verifier"] == []
    for c, v in CAS_MALIN.items():
        assert d["mesures"][c] == pytest.approx(float(f"{v:g}")), c
    assert d["sources"]["radius_worst"].startswith("Rayon")


def test_controles(client):
    em = connecter(client, "medecin@test.tn")
    assert envoyer(client, connecter(client, "patiente@test.tn"), pdf(["x"]), "a.pdf").status_code == 403
    assert envoyer(client, em, b"pas un pdf du tout", "faux.pdf").status_code == 415  # contenu vérifié, pas l'extension
    assert envoyer(client, em, b"%PDF-1.4", "a.docx").status_code == 415
    r = envoyer(client, em, pdf(["Un document sans aucune mesure dedans, seulement du texte ordinaire."]), "vide.pdf")
    assert r.status_code == 422 and r.get_json()["erreur"] == "aucune_mesure"
    assert envoyer(client, em, b"%PDF-1.4 abime", "abime.pdf").status_code == 422
    # Valeur absurde (erreur d'unité) : signalée à vérifier
    mesures = dict(CAS_MALIN, area_mean=250000.0)
    d = envoyer(client, em, pdf(lignes_compte_rendu(mesures)), "unite.pdf").get_json()
    assert d["a_verifier"] == ["area_mean"]


def test_libelles_varies():
    r = lecture_document.analyser_texte("radius_mean: 13.54\nRayon (erreur type) : 0,2699\nPire valeur du rayon 15.11\n"
                                        "La surface moyenne est de 566,3\nTEXTURE WORST 19.26\nSurface 1 001,0 153,4 2 019,0")
    assert r["mesures"] == {"radius_mean": 13.54, "radius_se": 0.2699, "radius_worst": 15.11, "area_mean": 566.3,
                            "texture_worst": 19.26, "area_se": 153.4, "area_worst": 2019.0}
    ordre = lecture_document.analyser_texte("Mesure | Pire valeur | Moyenne | Erreur type\nRayon | 25,38 | 17,99 | 1,095")
    assert ordre["mesures"] == {"radius_worst": 25.38, "radius_mean": 17.99, "radius_se": 1.095}


@pytest.mark.skipif(not lecture_document.tesseract_disponible(), reason="Tesseract n'est pas installé")
def test_photo_ocr(client):
    police_chemin = next((p for p in (r"C:\Windows\Fonts\arial.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf") if os.path.exists(p)), None)
    police = ImageFont.truetype(police_chemin, 30) if police_chemin else ImageFont.load_default()
    image = Image.new("RGB", (1500, 620), "white")
    dessin = ImageDraw.Draw(image)
    for i, l in enumerate(lignes_compte_rendu(CAS_MALIN)):
        dessin.text((40, 30 + i * 42), l, fill="black", font=police)
    tampon = io.BytesIO()
    image.save(tampon, "PNG")
    d = envoyer(client, connecter(client, "medecin@test.tn"), tampon.getvalue(), "photo.png").get_json()
    assert d["methode"] == "ocr" and d["source"] == "image"
    justes = sum(d["mesures"].get(c) == pytest.approx(float(f"{v:g}")) for c, v in CAS_MALIN.items())
    assert justes >= 27, d  # l'OCR peut se tromper : le médecin vérifie, mais la grande majorité doit être juste
