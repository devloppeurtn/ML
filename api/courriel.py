"""Envoi des e-mails d'Amal.

- SMTP_HOTE configuré : envoi réel (STARTTLS, SSL ou sans chiffrement selon SMTP_SECURITE).
- Sinon, en mode développement : chaque e-mail est enregistré dans api/courriels_dev/ (fichier .eml)
  et visible sur la page /boite-de-test du site.
- Sinon (production sans SMTP) : rien n'est envoyé, l'appelant le sait et l'admin transmet le lien.
Un e-mail ne contient jamais de donnée médicale.
"""
import json
import os
import smtplib
import ssl
from datetime import datetime
from email.message import EmailMessage
from email.utils import formatdate, make_msgid
from html import escape

from flask import current_app

envoyes = []  # en test : les e-mails « envoyés »

NUIT, PRUNE, CREME = "#1C2B4A", "#7B4A6E", "#F6F1E6"


def _gabarit(titre, paragraphes, bouton=None, note=None):
    corps = "".join(f'<p style="margin:0 0 14px;line-height:1.6">{escape(p)}</p>' for p in paragraphes)
    if bouton:
        texte, lien = bouton
        corps += (f'<p style="margin:24px 0"><a href="{escape(lien)}" style="background:{PRUNE};color:#fff;text-decoration:none;'
                  f'padding:13px 26px;border-radius:999px;font-weight:700;display:inline-block">{escape(texte)}</a></p>'
                  f'<p style="margin:0 0 14px;font-size:13px;color:#5D6478">Si le bouton ne marche pas, copiez cette adresse : '
                  f'<br><span style="word-break:break-all">{escape(lien)}</span></p>')
    if note:
        corps += f'<p style="margin:18px 0 0;font-size:13px;color:#5D6478">{escape(note)}</p>'
    return f"""<!doctype html><html lang="fr"><body style="margin:0;background:{CREME};font-family:Segoe UI,Arial,sans-serif;color:{NUIT}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFCF6;border-radius:18px;overflow:hidden;border:1px solid #E3D7BF">
<tr><td style="background:{NUIT};padding:22px 30px;color:#F6F1E6;font-family:Georgia,serif;font-size:24px">Am<i style="color:#E3B5CF">al</i></td></tr>
<tr><td style="padding:30px"><h1 style="font-family:Georgia,serif;font-weight:normal;font-size:24px;margin:0 0 18px">{escape(titre)}</h1>{corps}</td></tr>
<tr><td style="padding:16px 30px;background:#EFE6D3;font-size:12px;color:#5D6478">Amal · aide à l’interprétation des cytoponctions mammaires. Cet e-mail est automatique, merci de ne pas y répondre.</td></tr>
</table></td></tr></table></body></html>"""


def _texte(titre, paragraphes, bouton=None, note=None):
    lignes = [titre, "", *paragraphes]
    if bouton:
        lignes += ["", f"{bouton[0]} : {bouton[1]}"]
    if note:
        lignes += ["", note]
    return "\n".join(lignes) + "\n\n-- \nAmal (e-mail automatique)\n"


def envoyer(destinataire, sujet, titre, paragraphes, bouton=None, note=None):
    """Envoie l'e-mail. Renvoie "envoye", "boite_de_test" ou "non_envoye"."""
    cfg = current_app.config
    msg = EmailMessage()
    msg["From"] = cfg["EXPEDITEUR"]
    msg["To"] = destinataire
    msg["Subject"] = sujet
    msg["Date"] = formatdate(localtime=True)
    msg["Message-ID"] = make_msgid(domain="amal.local")
    msg.set_content(_texte(titre, paragraphes, bouton, note))
    msg.add_alternative(_gabarit(titre, paragraphes, bouton, note), subtype="html")

    if cfg.get("SMTP_HOTE"):
        try:
            _smtp(cfg, msg)
            return "envoye"
        except (OSError, smtplib.SMTPException):
            current_app.logger.exception("Envoi de l'e-mail impossible (%s)", sujet)
            return "non_envoye"
    if cfg.get("TESTING"):
        envoyes.append(msg)
        return "boite_de_test"
    if cfg.get("MODE_DEV") and cfg.get("DOSSIER_COURRIELS_DEV"):
        _enregistrer(cfg["DOSSIER_COURRIELS_DEV"], msg)
        return "boite_de_test"
    current_app.logger.warning("Aucun serveur SMTP configuré : e-mail « %s » non envoyé.", sujet)
    return "non_envoye"


def _smtp(cfg, msg):
    contexte = ssl.create_default_context()
    if cfg["SMTP_SECURITE"] == "ssl":
        serveur = smtplib.SMTP_SSL(cfg["SMTP_HOTE"], cfg["SMTP_PORT"], timeout=15, context=contexte)
    else:
        serveur = smtplib.SMTP(cfg["SMTP_HOTE"], cfg["SMTP_PORT"], timeout=15)
    with serveur:
        if cfg["SMTP_SECURITE"] == "starttls":
            serveur.starttls(context=contexte)
        if cfg.get("SMTP_UTILISATEUR"):
            serveur.login(cfg["SMTP_UTILISATEUR"], cfg["SMTP_MOT_DE_PASSE"] or "")
        serveur.send_message(msg)


def _enregistrer(dossier, msg):
    os.makedirs(dossier, exist_ok=True)
    nom = datetime.now().strftime("%Y%m%d-%H%M%S-%f")
    with open(os.path.join(dossier, f"{nom}.eml"), "wb") as f:
        f.write(bytes(msg))
    with open(os.path.join(dossier, f"{nom}.json"), "w", encoding="utf-8") as f:
        json.dump({"a": msg["To"], "sujet": msg["Subject"], "le": datetime.now().isoformat(timespec="seconds"),
                   "html": msg.get_body(("html",)).get_content()}, f, ensure_ascii=False)


# ---------- les e-mails d'Amal ----------
ROLE = {"patiente": "patiente", "medecin": "médecin", "admin_hopital": "administrateur de l’établissement", "admin_ml": "équipe ML"}


def activation(utilisateur, lien, jours):
    return envoyer(
        utilisateur.email, "Votre compte Amal est prêt", f"Bienvenue, {utilisateur.nom}",
        [f"L’établissement vous a ouvert un compte Amal ({ROLE.get(utilisateur.role, utilisateur.role)}).",
         "Pour l’activer, choisissez votre mot de passe. Personne d’autre ne le connaîtra, pas même l’administrateur."],
        ("Choisir mon mot de passe", lien),
        f"Ce lien ne sert qu’une fois et expire dans {jours} jours. Si vous ne vous attendiez pas à cet e-mail, ignorez-le.",
    )


def reinitialisation(utilisateur, lien, minutes):
    return envoyer(
        utilisateur.email, "Réinitialiser votre mot de passe Amal", "Mot de passe oublié ?",
        [f"Bonjour {utilisateur.nom},", "Une demande de nouveau mot de passe a été faite pour votre compte Amal."],
        ("Choisir un nouveau mot de passe", lien),
        f"Ce lien ne sert qu’une fois et expire dans {minutes} minutes. Si vous n’avez rien demandé, ignorez cet e-mail : votre mot de passe actuel reste valable.",
    )


def compte_valide(utilisateur, adresse_site):
    return envoyer(
        utilisateur.email, "Votre compte médecin Amal est validé", "Votre compte est activé",
        [f"Bonjour {utilisateur.nom},", "L’établissement a vérifié votre numéro RPPS. Vous pouvez maintenant vous connecter à Amal avec le mot de passe choisi à l’inscription."],
        ("Se connecter", f"{adresse_site}/connexion"),
    )
