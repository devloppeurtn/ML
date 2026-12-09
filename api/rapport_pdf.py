"""Rapport d'analyse en PDF (reportlab), aux couleurs d'Amal."""
import io
from datetime import date

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

NUIT = colors.HexColor("#1C2B4A")
PRUNE = colors.HexColor("#7B4A6E")
CREME = colors.HexColor("#F6F1E6")
SABLE = colors.HexColor("#E3D7BF")
GRIS = colors.HexColor("#5D6478")
VERT = colors.HexColor("#2F7D62")
ROUGE = colors.HexColor("#B23A52")

MESURES = {"radius": "Rayon", "texture": "Texture", "perimeter": "Périmètre", "area": "Surface",
           "smoothness": "Régularité", "compactness": "Compacité", "concavity": "Concavité",
           "concave_points": "Points concaves", "symmetry": "Symétrie", "fractal_dimension": "Dimension fractale"}
STATS = {"mean": "moyenne", "se": "erreur type", "worst": "pire valeur"}
CLASSE = {"benin": "Bénin", "malin": "Malin", "indetermine": "Indéterminé"}
STATUT = {"en_attente": "En attente d'interprétation", "validee": "Validé par le médecin", "contestee": "Contesté par le médecin"}

titre = ParagraphStyle("titre", fontName="Times-Bold", fontSize=20, textColor=NUIT, leading=24)
sous_titre = ParagraphStyle("sous", fontName="Helvetica-Bold", fontSize=11, textColor=PRUNE, leading=14, spaceBefore=10, spaceAfter=4)
texte = ParagraphStyle("texte", fontName="Helvetica", fontSize=9.5, textColor=NUIT, leading=13.5, alignment=TA_LEFT)
petit = ParagraphStyle("petit", fontName="Helvetica", fontSize=8, textColor=GRIS, leading=11)


def libelle(colonne):
    mesure, stat = colonne.rsplit("_", 1)
    return f"{MESURES.get(mesure, mesure)} · {STATS.get(stat, stat)}"


def pct(x):
    if x >= 0.9995:
        return "plus de 99,9 %"
    if x < 0.0005:
        return "moins de 0,1 %"
    return f"{x * 100:.1f} %".replace(".", ",")


def _age(d):
    if not d:
        return "non renseigné"
    a = date.today()
    return f"{a.year - d.year - ((a.month, a.day) < (d.month, d.day))} ans"


def _tableau(lignes, largeurs, entete=True):
    t = Table(lignes, colWidths=largeurs, hAlign="LEFT")
    style = [
        ("FONT", (0, 0), (-1, -1), "Helvetica", 9),
        ("TEXTCOLOR", (0, 0), (-1, -1), NUIT),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("LINEBELOW", (0, 0), (-1, -1), 0.4, SABLE),
    ]
    if entete:
        style += [("FONT", (0, 0), (-1, 0), "Helvetica-Bold", 8.5), ("TEXTCOLOR", (0, 0), (-1, 0), GRIS)]
    t.setStyle(TableStyle(style))
    return t


def _decor(toile, document):
    """Bandeau bleu nuit avec le ruban et le nom, et pied de page sur chaque page."""
    largeur, hauteur = A4
    toile.saveState()
    toile.setFillColor(NUIT)
    toile.rect(0, hauteur - 26 * mm, largeur, 26 * mm, stroke=0, fill=1)
    # Ruban : même tracé que le logo du site (repère 120 x 160, axe y inversé)
    x, y = 20 * mm, hauteur - 21 * mm
    echelle = 18 * mm / 160

    def point(px, py):
        return x + px * echelle, y + (160 - py) * echelle - 1.5 * mm

    toile.setStrokeColor(CREME)
    toile.setLineWidth(3)
    toile.setLineCap(1)
    toile.setLineJoin(1)
    chemin = toile.beginPath()
    chemin.moveTo(*point(30, 146))
    chemin.lineTo(*point(70, 74))
    chemin.curveTo(*point(86, 46), *point(82, 18), *point(60, 18))
    chemin.curveTo(*point(38, 18), *point(34, 46), *point(50, 74))
    chemin.lineTo(*point(90, 146))
    toile.drawPath(chemin, stroke=1, fill=0)
    toile.setStrokeColor(colors.HexColor("#C99BBB"))
    toile.line(*point(62, 92), *point(90, 146))
    toile.setFillColor(CREME)
    toile.setFont("Times-Bold", 22)
    toile.drawString(x + 15 * mm, y + 4 * mm, "Amal")
    toile.setFont("Helvetica-Oblique", 9)
    toile.drawString(x + 15 * mm, y - 1 * mm, "Prendre soin, dès le premier signe.")
    toile.setFont("Helvetica", 9)
    toile.drawRightString(largeur - 20 * mm, y + 4 * mm, getattr(document, "intitule", "Rapport d'analyse"))
    toile.drawRightString(largeur - 20 * mm, y - 1 * mm, document.reference)
    # Pied de page
    toile.setFillColor(GRIS)
    toile.setFont("Helvetica", 7.5)
    toile.drawString(20 * mm, 12 * mm, "Outil d'aide à la décision : ce rapport présente une estimation statistique et ne constitue pas un diagnostic.")
    toile.drawRightString(largeur - 20 * mm, 12 * mm, f"Page {document.page}")
    toile.restoreState()


def generer(analyse, auteur_nom, genere_le):
    """Renvoie les octets du PDF pour une analyse."""
    tampon = io.BytesIO()
    document = SimpleDocTemplate(tampon, pagesize=A4, leftMargin=20 * mm, rightMargin=20 * mm,
                                 topMargin=34 * mm, bottomMargin=22 * mm,
                                 title=f"Rapport d'analyse n° {analyse.id}", author=auteur_nom)
    document.reference = f"Analyse n° {analyse.id}"
    p = analyse.patiente
    malin = analyse.classe == "malin"
    elements = [
        Paragraph("Résultat de la classification", titre),
        Paragraph(f"Généré le {genere_le:%d/%m/%Y à %H:%M} par {auteur_nom}", petit),
        Spacer(1, 6),
        Paragraph("Patiente", sous_titre),
        _tableau([
            ["Nom", p.nom],
            ["Dossier", f"n° {p.id:04d}"],
            ["Âge", _age(p.date_naissance)],
            ["Médecin", analyse.medecin.nom],
        ], [45 * mm, 125 * mm], entete=False),
        Paragraph("Analyse", sous_titre),
        _tableau([
            ["Date", f"{analyse.cree_le:%d/%m/%Y à %H:%M}"],
            ["Données", "30 caractéristiques de la cytoponction" + (" (fichier CSV)" if analyse.source == "csv" else "")],
            ["Modèle", analyse.modele],
        ], [45 * mm, 125 * mm], entete=False),
        Paragraph("Résultat", sous_titre),
    ]
    resultat = _tableau([
        ["Classe prédite", CLASSE[analyse.classe]],
        ["Probabilités", f"bénin {pct(1 - analyse.probabilite)}  ·  malin {pct(analyse.probabilite)}"],
        ["Seuil de décision", f"{analyse.seuil * 100:.0f} %, réglé pour repérer au moins 98 % des cancers".replace(".", ",")],
    ], [45 * mm, 125 * mm], entete=False)
    resultat.setStyle(TableStyle([("TEXTCOLOR", (1, 0), (1, 0), ROUGE if malin else VERT), ("FONT", (1, 0), (1, 0), "Helvetica-Bold", 10)]))
    elements += [resultat, Spacer(1, 4),
                 Paragraph("Ces probabilités sont une estimation statistique, pas une certitude médicale.", petit)]

    elements.append(Paragraph("Caractéristiques qui ont le plus pesé (SHAP)", sous_titre))
    lignes = [["Caractéristique", "Valeur", "Effet", "Points"]]
    for c in analyse.explication["contributions"][:8]:
        effet = "vers malin" if c["contribution"] >= 0 else "vers bénin"
        lignes.append([libelle(c["colonne"]), f"{c['valeur']:.4g}".replace(".", ","), effet,
                       f"{c['contribution'] * 100:+.1f}".replace(".", ",")])
    elements.append(_tableau(lignes, [78 * mm, 28 * mm, 34 * mm, 30 * mm]))

    elements.append(Paragraph("Interprétation médicale", sous_titre))
    if analyse.interpretation:
        elements += [
            Paragraph(f"<b>{STATUT[analyse.statut]}</b> · diagnostic retenu : <b>{CLASSE[analyse.diagnostic_retenu]}</b>", texte),
            Spacer(1, 3),
            Paragraph(analyse.interpretation.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"), texte),
            Paragraph(f"{analyse.medecin.nom}, le {analyse.decide_le:%d/%m/%Y}", petit),
        ]
    else:
        elements.append(Paragraph("En attente de l'interprétation du médecin.", texte))

    document.build(elements, onFirstPage=_decor, onLaterPages=_decor)
    return tampon.getvalue()


CONCLUSION_PATIENTE = {
    "benin": "Votre médecin a conclu à une anomalie bénigne (non cancéreuse).",
    "malin": "Votre médecin a conclu à une anomalie qui demande des examens complémentaires.",
    "indetermine": "Votre médecin n'a pas encore pu conclure : d'autres examens sont nécessaires.",
}


def generer_patiente(analyse, genere_le):
    """Compte rendu pour la patiente : la conclusion et les mots du médecin, sans détail technique."""
    tampon = io.BytesIO()
    document = SimpleDocTemplate(tampon, pagesize=A4, leftMargin=20 * mm, rightMargin=20 * mm,
                                 topMargin=34 * mm, bottomMargin=22 * mm,
                                 title="Compte rendu de votre analyse", author=analyse.medecin.nom)
    document.reference = f"Examen du {analyse.cree_le:%d/%m/%Y}"
    document.intitule = "Compte rendu"
    p = analyse.patiente
    elements = [
        Paragraph("Compte rendu de votre analyse", titre),
        Paragraph(f"Document remis le {genere_le:%d/%m/%Y}", petit),
        Spacer(1, 6),
        _tableau([
            ["Patiente", p.nom],
            ["Examen", f"Cytoponction du {analyse.cree_le:%d/%m/%Y}"],
            ["Médecin", analyse.medecin.nom],
        ], [45 * mm, 125 * mm], entete=False),
        Paragraph("Conclusion de votre médecin", sous_titre),
        Paragraph(CONCLUSION_PATIENTE[analyse.diagnostic_retenu or "indetermine"], texte),
        Spacer(1, 4),
        Paragraph(analyse.interpretation.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"), texte),
        Paragraph(f"{analyse.medecin.nom}, le {analyse.decide_le:%d/%m/%Y}", petit),
        Paragraph("Bon à savoir", sous_titre),
        Paragraph("Ce compte rendu reprend la conclusion de votre médecin. L'outil Amal l'aide à analyser les "
                  "prélèvements, mais c'est toujours votre médecin qui décide. Pour toute question, prenez "
                  "rendez-vous avec lui depuis votre espace Amal.", texte),
    ]
    document.build(elements, onFirstPage=_decor, onLaterPages=_decor)
    return tampon.getvalue()
