"""Lecture des 30 mesures dans un compte rendu de cytoponction (PDF ou photo).

1. Texte : pdfplumber pour un PDF numérique ; Tesseract (OCR) pour une photo ou un PDF scanné.
2. Analyse : chaque ligne qui nomme une mesure (français ou anglais) donne une ou trois valeurs.
   « Rayon moyen : 17,99 », « radius_worst 25.38 », ou une ligne de tableau
   « Rayon 17,99 1,095 25,38 » (colonnes moyenne / erreur type / pire valeur, ou l'ordre de l'en-tête).

Rien n'est inventé : une mesure introuvable reste vide, et le médecin vérifie tout avant de lancer.
Aucun fichier n'est conservé sur le serveur.
"""
import io
import os
import re
import shutil
import unicodedata

from prediction import COLONNES

PAGES_MAX = 5

# Ordre important : « points concaves » avant « concavité », « dimension fractale » avant le reste.
MESURES = [
    ("concave_points", r"points?\s+concaves?|concave\s+points?|nb\s+points\s+concaves"),
    ("fractal_dimension", r"dimension\s+fractale|fractal\s+dimension|dim\.?\s+fractale"),
    ("radius", r"rayon|radius"),
    ("texture", r"texture"),
    ("perimeter", r"perimetre|perimeter"),
    ("area", r"surface|aire|area"),
    ("smoothness", r"regularite|lissage|lisse|smoothness"),
    ("compactness", r"compacite|compactness"),
    ("concavity", r"concavite|concavity"),
    ("symmetry", r"symetrie|symmetry"),
]
STATS = [
    ("se", r"erreur[\s-]+(?:type|standard)|ecart[\s-]+type|standard\s+error|std\.?\s*err(?:or)?|\bse\b|\be\.?t\.?\b"),
    ("worst", r"pire|worst|maximum|maximale?|\bmax\b|plus\s+grande?s?|extreme"),
    ("mean", r"moyenne?s?|\bmoy\b\.?|\bmean\b|average"),
]
NOMBRE = re.compile(r"(?<![\w.,])-?(?:\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)(?:[.,]\d+)?(?![\w])")


def sans_accents(texte):
    texte = unicodedata.normalize("NFKD", texte)
    return "".join(c for c in texte if not unicodedata.combining(c)).lower()


def _nombre(brut):
    return float(re.sub(r"[ \u00a0\u202f]", "", brut).replace(",", "."))


def _corriger_ocr(ligne):
    """Erreurs fréquentes de l'OCR dans les nombres : O pour 0, l ou I pour 1."""
    ligne = re.sub(r"(?<=\d)[oO]|[oO](?=[.,]\d)", "0", ligne)
    ligne = re.sub(r"(?<=[\d,.])[lI]|[lI](?=[.,]\d)", "1", ligne)
    return ligne


def _stats_de(texte):
    """Statistiques nommées dans un bout de texte, dans l'ordre où elles apparaissent."""
    trouvees = []
    for cle, motif in STATS:
        for m in re.finditer(motif, texte):
            trouvees.append((m.start(), cle))
    trouvees.sort()
    ordre = []
    for _, cle in trouvees:
        if cle not in ordre:
            ordre.append(cle)
    return ordre


def analyser_texte(texte, ocr=False):
    """Renvoie {mesures, sources, colonnes_manquantes}. sources[colonne] = ligne d'origine."""
    mesures, sources = {}, {}
    ordre_tableau = ["mean", "se", "worst"]
    for ligne_brute in texte.splitlines():
        ligne_brute = ligne_brute.strip()
        if not ligne_brute:
            continue
        ligne = _corriger_ocr(ligne_brute) if ocr else ligne_brute
        norm = sans_accents(ligne).replace("_", " ").replace("|", " ")

        trouvee = None
        for cle, motif in MESURES:
            m = re.search(motif, norm)
            if m:
                trouvee = (cle, m)
                break
        if trouvee is None:
            # En-tête de tableau : « Mesure | Moyenne | Erreur type | Pire valeur »
            ordre = _stats_de(norm)
            if len(ordre) >= 2 and not NOMBRE.search(norm):
                ordre_tableau = ordre + [s for s in ("mean", "se", "worst") if s not in ordre]
            continue

        cle, m = trouvee
        apres = norm[m.end():]
        nombres = [_nombre(n.group()) for n in NOMBRE.finditer(apres)]
        if not nombres:
            continue
        stats = _stats_de(norm)
        if len(nombres) >= 3 and len(stats) != 1:
            paires = zip(ordre_tableau, nombres[:3])  # ligne de tableau
        else:
            paires = [(stats[0] if stats else "mean", nombres[0])]
        for stat, valeur in paires:
            colonne = f"{cle}_{stat}"
            if colonne not in mesures:  # la première occurrence l'emporte
                mesures[colonne] = valeur
                sources[colonne] = ligne_brute[:160]
    return {"mesures": mesures, "sources": sources, "colonnes_manquantes": [c for c in COLONNES if c not in mesures]}


# ---------- obtenir le texte ----------
class LectureImpossible(Exception):
    pass


def tesseract_disponible():
    import pytesseract

    chemin = os.environ.get("TESSERACT_CMD") or shutil.which("tesseract")
    if not chemin:
        defaut = r"C:\Program Files\Tesseract-OCR\tesseract.exe"
        chemin = defaut if os.path.exists(defaut) else None
    if chemin:
        pytesseract.pytesseract.tesseract_cmd = chemin
    return chemin is not None


def _ocr(image):
    import pytesseract
    from PIL import ImageOps

    if not tesseract_disponible():
        raise LectureImpossible("La lecture des photos (OCR) n’est pas installée sur le serveur.")
    image = ImageOps.exif_transpose(image).convert("L")
    if image.width < 1800:  # Tesseract lit mieux les petits caractères agrandis
        facteur = 1800 / image.width
        image = image.resize((int(image.width * facteur), int(image.height * facteur)))
    image = ImageOps.autocontrast(image)
    langues = pytesseract.get_languages(config="")
    langue = "+".join(l for l in ("fra", "eng") if l in langues) or None
    return pytesseract.image_to_string(image, lang=langue, config="--psm 6")


def texte_pdf(contenu):
    """(texte, methode) : texte natif du PDF, ou OCR des pages s'il est scanné."""
    import pdfplumber

    try:
        with pdfplumber.open(io.BytesIO(contenu)) as pdf:
            pages = pdf.pages[:PAGES_MAX]
            texte = "\n".join(p.extract_text() or "" for p in pages)
            if len(re.sub(r"\s", "", texte)) >= 40:
                return texte, "texte"
            images = [p.to_image(resolution=300).original for p in pages]
    except LectureImpossible:
        raise
    except Exception as e:
        raise LectureImpossible("Ce PDF n’a pas pu être ouvert (fichier abîmé ou protégé par un mot de passe).") from e
    return "\n".join(_ocr(i) for i in images), "ocr"


def texte_image(contenu):
    from PIL import Image, UnidentifiedImageError

    Image.MAX_IMAGE_PIXELS = 40_000_000  # refuse les images démesurées
    try:
        image = Image.open(io.BytesIO(contenu))
        image.load()
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError) as e:
        raise LectureImpossible("Cette image n’a pas pu être ouverte.") from e
    return _ocr(image), "ocr"


def type_fichier(contenu):
    """Type d'après les premiers octets (pas d'après l'extension)."""
    if contenu.startswith(b"%PDF"):
        return "pdf"
    if contenu.startswith(b"\x89PNG") or contenu.startswith(b"\xff\xd8\xff") or contenu[:4] in (b"II*\x00", b"MM\x00*"):
        return "image"
    return None
