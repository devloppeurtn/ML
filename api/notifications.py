"""Notifications : chaque utilisateur ne voit que les siennes."""
from flask import Blueprint, g, jsonify

from extensions import db
from modeles_bd import Notification
from securite import erreur, role_requis

notifications = Blueprint("notifications", __name__, url_prefix="/api/notifications")


def notifier(utilisateur_id, texte, lien=None):
    """Ajoute une notification (enregistrée avec la transaction en cours)."""
    if utilisateur_id:
        db.session.add(Notification(utilisateur_id=utilisateur_id, texte=texte[:300], lien=lien))


def json_notification(n):
    return {"id": n.id, "texte": n.texte, "lien": n.lien, "lue": n.lue, "cree_le": n.cree_le.isoformat() + "Z"}


@notifications.get("")
@role_requis()
def liste():
    requete = Notification.query.filter_by(utilisateur_id=g.utilisateur.id).order_by(Notification.cree_le.desc())
    return jsonify(notifications=[json_notification(n) for n in requete.limit(100)],
                   non_lues=requete.filter_by(lue=False).count())


@notifications.get("/compte")
@role_requis()
def compte():
    return jsonify(non_lues=Notification.query.filter_by(utilisateur_id=g.utilisateur.id, lue=False).count())


@notifications.post("/<int:notification_id>/lue")
@role_requis()
def marquer_lue(notification_id):
    n = db.session.get(Notification, notification_id)
    if n is None or n.utilisateur_id != g.utilisateur.id:
        return erreur(404, "introuvable", "Notification introuvable.")
    n.lue = True
    db.session.commit()
    return jsonify(notification=json_notification(n))


@notifications.post("/tout-lu")
@role_requis()
def tout_lu():
    Notification.query.filter_by(utilisateur_id=g.utilisateur.id, lue=False).update({"lue": True})
    db.session.commit()
    return jsonify(non_lues=0)
