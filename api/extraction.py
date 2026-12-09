"""Module Extraction : retrouver les 30 mesures dans un fichier.

Partie 3 : fichiers CSV. Partie 7 : PDF (pdfplumber) et photos (OCR Tesseract).
"""
import csv
import io

from flask import Blueprint, current_app, jsonify, request

import lecture_document as lecture
from explication import plages
from prediction import COLONNES
from securite import erreur, role_requis

extraction = Blueprint("extraction", __name__, url_prefix="/api/extraction")

TAILLE_MAX = 2 * 1024 * 1024
TAILLE_MAX_DOCUMENT = 10 * 1024 * 1024
EXTENSIONS_DOCUMENT = (".pdf", ".png", ".jpg", ".jpeg", ".tif", ".tiff")


def _nettoyer(entete):
    return entete.strip().strip('"').lower().replace(" ", "_")


def lire_csv(texte):
    """Renvoie (lignes, colonnes_manquantes). Accepte , ou ; et la virgule décimale."""
    echantillon = texte[:2048]
    separateur = ";" if echantillon.count(";") > echantillon.count(",") else ","
    lecteur = csv.reader(io.StringIO(texte), delimiter=separateur)
    lignes = [l for l in lecteur if any(c.strip() for c in l)]
    if len(lignes) < 2:
        return [], COLONNES
    entetes = [_nettoyer(e) for e in lignes[0]]
    positions = {c: entetes.index(c) for c in COLONNES if c in entetes}
    manquantes = [c for c in COLONNES if c not in positions]
    resultat = []
    for ligne in lignes[1:]:
        mesures = {}
        for c, i in positions.items():
            brut = ligne[i].strip().replace(",", ".") if i < len(ligne) else ""
            try:
                mesures[c] = float(brut)
            except ValueError:
                mesures[c] = None
        resultat.append(mesures)
    return resultat, manquantes


@extraction.post("/csv")
@role_requis("medecin")
def depuis_csv():
    fichier = request.files.get("fichier")
    if fichier is None or not fichier.filename:
        return erreur(400, "fichier_absent", "Choisissez un fichier CSV.")
    if not fichier.filename.lower().endswith(".csv"):
        return erreur(415, "format_refuse", "Seuls les fichiers .csv sont acceptés ici.")
    contenu = fichier.read(TAILLE_MAX + 1)
    if len(contenu) > TAILLE_MAX:
        return erreur(413, "fichier_trop_lourd", "Le fichier dépasse 2 Mo.")
    try:
        texte = contenu.decode("utf-8-sig")
    except UnicodeDecodeError:
        texte = contenu.decode("latin-1")

    lignes, manquantes = lire_csv(texte)
    if not lignes:
        return erreur(422, "fichier_vide", "Le fichier doit contenir une ligne d’en-tête et au moins une ligne de mesures.")
    if len(manquantes) == len(COLONNES):
        return erreur(422, "colonnes_absentes", "Aucune des 30 colonnes attendues (radius_mean, texture_mean…) n’a été trouvée.")
    return jsonify(mesures=lignes[0], colonnes_manquantes=manquantes, nombre_lignes=len(lignes))


def a_verifier(mesures):
    """Valeurs très éloignées de ce qu'on observe dans WDBC : erreur de lecture ou d'unité probable."""
    reference = plages()
    return sorted(c for c, v in mesures.items() if not reference[c]["min"] * 0.5 <= v <= reference[c]["max"] * 1.5)


@extraction.post("/document")
@role_requis("medecin")
def depuis_document():
    """Compte rendu en PDF ou photo : renvoie les mesures trouvées et la ligne d'où vient chacune."""
    fichier = request.files.get("fichier")
    if fichier is None or not fichier.filename:
        return erreur(400, "fichier_absent", "Choisissez un fichier PDF ou une photo.")
    if not fichier.filename.lower().endswith(EXTENSIONS_DOCUMENT):
        return erreur(415, "format_refuse", "Formats acceptés : PDF, PNG, JPEG ou TIFF.")
    contenu = fichier.read(TAILLE_MAX_DOCUMENT + 1)
    if len(contenu) > TAILLE_MAX_DOCUMENT:
        return erreur(413, "fichier_trop_lourd", "Le fichier dépasse 10 Mo.")
    genre = lecture.type_fichier(contenu)
    if genre is None:
        return erreur(415, "format_refuse", "Le contenu du fichier n’est ni un PDF ni une image.")
    try:
        texte, methode = lecture.texte_pdf(contenu) if genre == "pdf" else lecture.texte_image(contenu)
    except lecture.LectureImpossible as e:
        return erreur(422, "lecture_impossible", str(e))
    except Exception:
        current_app.logger.exception("Lecture du document impossible")
        return erreur(422, "lecture_impossible", "Le document n’a pas pu être lu. Saisissez les mesures à la main.")

    r = lecture.analyser_texte(texte, ocr=methode == "ocr")
    if not r["mesures"]:
        return erreur(422, "aucune_mesure", "Aucune des 30 mesures n’a été reconnue dans ce document. Saisissez-les à la main."
                      + (" La photo est peut-être floue ou trop sombre." if methode == "ocr" else ""))
    return jsonify(mesures=r["mesures"], sources=r["sources"], colonnes_manquantes=r["colonnes_manquantes"],
                   a_verifier=a_verifier(r["mesures"]), methode=methode, source="pdf" if genre == "pdf" else "image")
