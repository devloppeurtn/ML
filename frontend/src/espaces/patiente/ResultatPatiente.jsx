import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { telecharger } from "../../api";
import { useDonnees } from "../commun/useDonnees";
import { Chargement, Erreur, TetePage } from "../commun/Etats";
import { date } from "../commun/format";
import { Calendrier, Telecharger } from "../medecin/icones";
import { CONCLUSION } from "./textes";

export default function ResultatPatiente() {
  const { id } = useParams();
  const { donnees, erreur, chargement } = useDonnees(`/patiente/resultats/${id}`);
  const [pdf, setPdf] = useState(null);

  if (chargement) return <Chargement texte="Chargement du compte rendu…" />;
  if (erreur) return <Erreur erreur={erreur} />;
  const r = donnees.resultat;
  const c = CONCLUSION[r.conclusion];

  const telechargerPdf = async () => {
    setPdf("en_cours");
    try {
      await telecharger(`/patiente/resultats/${r.id}/compte-rendu.pdf`, `amal-compte-rendu-${r.date.slice(0, 10)}.pdf`);
      setPdf(null);
    } catch (e) {
      setPdf(e.message);
    }
  };

  return (
    <>
      <TetePage
        surtitre={<Link to="/patiente/resultats" className="lien-retour">← Mes résultats</Link>}
        titre={<>Compte rendu du <em>{date(r.date)}</em></>}
        actions={
          <span className="bouton-rapport">
            <button className="btn btn-contour" onClick={telechargerPdf} disabled={pdf === "en_cours"}>
              <Telecharger /> {pdf === "en_cours" ? "Préparation…" : "Télécharger en PDF"}
            </button>
            {pdf && pdf !== "en_cours" && <small className="erreur" role="alert">{pdf}</small>}
          </span>
        }
      />
      <motion.section className={`carte conclusion ton-${c.ton}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <span className="tuile-titre">Conclusion de votre médecin</span>
        <h2>{c.titre}</h2>
        <p>{c.texte}</p>
      </motion.section>

      <motion.section className="carte" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }}>
        <span className="tuile-titre">Le mot de votre médecin</span>
        <blockquote className="interpretation">{r.interpretation}</blockquote>
        <p className="texte-doux">{r.medecin}, le {date(r.decide_le)}</p>
      </motion.section>

      <motion.section className="carte carte-question" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.24 }}>
        <div>
          <h2>Une question sur ce résultat ?</h2>
          <p className="texte-doux">Votre médecin est la meilleure personne pour vous l’expliquer.</p>
        </div>
        <Link to="/patiente/rendez-vous?motif=Discuter%20de%20mon%20r%C3%A9sultat" className="btn btn-plein"><Calendrier /> Demander un rendez-vous</Link>
      </motion.section>
    </>
  );
}
