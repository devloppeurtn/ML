import { motion } from "framer-motion";
import { Ruban } from "../../components/Logo";

export function Chargement({ texte = "Chargement…" }) {
  return (
    <div className="etat" role="status">
      <Ruban anime taille={46} />
      <span>{texte}</span>
    </div>
  );
}

export function Erreur({ erreur, recharger }) {
  return (
    <div className="etat etat-erreur" role="alert">
      <p>{erreur?.message || "Une erreur est survenue."}</p>
      {recharger && <button className="btn btn-contour btn-petit" onClick={recharger}>Réessayer</button>}
    </div>
  );
}

export function Vide({ titre, texte, action }) {
  return (
    <motion.div className="etat etat-vide" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Ruban taille={40} />
      <strong>{titre}</strong>
      {texte && <p>{texte}</p>}
      {action}
    </motion.div>
  );
}

/** En-tête d'une page d'espace. */
export function TetePage({ surtitre, titre, texte, actions }) {
  return (
    <motion.header className="espace-tete" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
      <div>
        {surtitre && <span className="surtitre">{surtitre}</span>}
        <h1>{titre}</h1>
        {texte && <p className="lead">{texte}</p>}
      </div>
      {actions && <div className="espace-tete-actions">{actions}</div>}
    </motion.header>
  );
}
