import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { useDonnees } from "../commun/useDonnees";
import { Chargement, Erreur, TetePage, Vide } from "../commun/Etats";
import { date } from "../commun/format";
import { CONCLUSION } from "./textes";

export default function Resultats() {
  const { donnees: d, erreur, chargement, recharger } = useDonnees("/patiente/resultats");
  return (
    <>
      <TetePage surtitre="Suivi" titre={<>Mes <em>résultats</em></>}
        texte="Chaque résultat apparaît ici une fois que votre médecin l’a interprété." />
      {chargement && <Chargement />}
      {erreur && <Erreur erreur={erreur} recharger={recharger} />}
      {d && (
        <section className="carte">
          {d.en_cours > 0 && (
            <p className="bandeau bandeau-info">
              <span className="point-pulse" aria-hidden="true" />
              {d.en_cours === 1 ? "Une analyse est" : `${d.en_cours} analyses sont`} en cours d’interprétation. Vous recevrez une notification dès qu’elle sera disponible.
            </p>
          )}
          {d.resultats.length === 0 ? (
            <Vide titre="Aucun résultat pour l’instant" texte="Vos résultats apparaîtront ici après l’interprétation de votre médecin." />
          ) : (
            <ol className="frise">
              {d.resultats.map((r, i) => {
                const c = CONCLUSION[r.conclusion];
                return (
                  <motion.li key={r.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06 }}>
                    <span className={`frise-point ton-${c.ton}`} aria-hidden="true" />
                    <Link to={`/patiente/resultats/${r.id}`} className="frise-carte">
                      <span>
                        <small>Examen du {date(r.date)}</small>
                        <strong>{c.titre}</strong>
                        <small>Interprété par {r.medecin}</small>
                      </span>
                      <span className="notif-fleche" aria-hidden="true">→</span>
                    </Link>
                  </motion.li>
                );
              })}
            </ol>
          )}
        </section>
      )}
    </>
  );
}
