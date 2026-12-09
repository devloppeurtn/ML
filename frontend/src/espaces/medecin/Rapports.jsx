import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { telecharger } from "../../api";
import { useDonnees } from "../commun/useDonnees";
import { Chargement, Erreur, TetePage, Vide } from "../commun/Etats";
import { PastilleClasse } from "../commun/Visuels";
import { dateHeure } from "../commun/format";
import { Document, Telecharger } from "./icones";

export default function Rapports() {
  const { donnees: d, erreur, chargement, recharger } = useDonnees("/medecin/rapports");
  const [enCours, setEnCours] = useState(null);
  const [echec, setEchec] = useState(null);

  const ouvrir = async (r) => {
    setEnCours(r.id);
    setEchec(null);
    try {
      await telecharger(`/medecin/rapports/${r.id}.pdf`, `amal-analyse-${r.analyse_id}-rapport-${r.id}.pdf`);
    } catch (e) {
      setEchec(e.message);
    } finally {
      setEnCours(null);
    }
  };

  return (
    <>
      <TetePage
        surtitre="Archives"
        titre={<>Rapports <em>PDF</em></>}
        texte="Chaque rapport remis est archivé tel quel, avec sa date et son auteur. Générez-en un depuis la page d’un résultat."
      />
      <section className="carte">
        {chargement && <Chargement />}
        {erreur && <Erreur erreur={erreur} recharger={recharger} />}
        {echec && <p className="bandeau bandeau-erreur" role="alert">{echec}</p>}
        {d && d.rapports.length === 0 && (
          <Vide titre="Aucun rapport archivé" texte="Ouvrez un résultat puis cliquez sur « Rapport PDF »." action={<Link to="/medecin/historique" className="btn btn-plein btn-petit">Voir l’historique</Link>} />
        )}
        {d && d.rapports.length > 0 && (
          <ul className="liste-rapports">
            {d.rapports.map((r, i) => (
              <motion.li key={r.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.03 }}>
                <span className="rapport-icone"><Document /></span>
                <span className="rapport-texte">
                  <strong>{r.patiente}</strong>
                  <small>Analyse n° {r.analyse_id} · généré le {dateHeure(r.cree_le)} par {r.auteur} · {Math.max(1, Math.round(r.taille / 1024))} Ko</small>
                </span>
                <PastilleClasse classe={r.classe} />
                <Link to={`/medecin/analyses/${r.analyse_id}`} className="lien-prune">Résultat</Link>
                <button className="btn btn-contour btn-petit" onClick={() => ouvrir(r)} disabled={enCours === r.id}>
                  <Telecharger /> {enCours === r.id ? "…" : "PDF"}
                </button>
              </motion.li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
