import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { appel } from "../../api";
import { useDonnees } from "./useDonnees";
import { Chargement, Erreur, TetePage, Vide } from "./Etats";
import { dateHeure } from "./format";

/** Page des notifications, commune aux 4 espaces. */
export default function Notifications({ onChange }) {
  const naviguer = useNavigate();
  const { donnees: d, erreur, chargement, recharger } = useDonnees("/notifications");

  const ouvrir = async (n) => {
    if (!n.lue) {
      await appel(`/notifications/${n.id}/lue`, { methode: "POST" }).catch(() => {});
      onChange?.();
    }
    if (n.lien) naviguer(n.lien);
    else recharger();
  };
  const toutLire = async () => {
    await appel("/notifications/tout-lu", { methode: "POST" }).catch(() => {});
    onChange?.();
    recharger();
  };

  return (
    <>
      <TetePage
        surtitre="Messages"
        titre={<>Vos <em>notifications</em></>}
        texte={d ? (d.non_lues ? `${d.non_lues} non lue${d.non_lues > 1 ? "s" : ""}.` : "Vous êtes à jour.") : null}
        actions={d?.non_lues > 0 && <button className="btn btn-contour" onClick={toutLire}>Tout marquer comme lu</button>}
      />
      <section className="carte">
        {chargement && !d && <Chargement />}
        {erreur && <Erreur erreur={erreur} recharger={recharger} />}
        {d && d.notifications.length === 0 && <Vide titre="Aucune notification" texte="Les nouveautés apparaîtront ici." />}
        {d && d.notifications.length > 0 && (
          <ul className="liste-notifs">
            <AnimatePresence initial={false}>
              {d.notifications.map((n, i) => (
                <motion.li key={n.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
                  <button className={`notif ${n.lue ? "" : "notif-non-lue"}`} onClick={() => ouvrir(n)}>
                    <span className="notif-point" aria-hidden="true" />
                    <span className="notif-texte">
                      {n.texte}
                      <small>{dateHeure(n.cree_le)}{n.lue ? "" : " · non lue"}</small>
                    </span>
                    {n.lien && <span className="notif-fleche" aria-hidden="true">→</span>}
                  </button>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </section>
    </>
  );
}
