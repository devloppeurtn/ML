import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Ruban, Marque } from "./Logo";
import { Retour } from "./Icones";

/** Mise en page des écrans de connexion : panneau bleu nuit avec le ruban, formulaire à droite. */
export default function CadreAuth({ titre, sousTitre, children, accroche }) {
  return (
    <div className="auth">
      <aside className="auth-panneau">
        <Link to="/" className="auth-marque" aria-label="Retour à l’accueil d’Amal">
          <Ruban taille={30} clair />
          <Marque clair />
        </Link>

        <div className="auth-centre">
          <div className="auth-ruban">
            <motion.div className="auth-halo" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 1.2 }} />
            <Ruban anime taille={150} clair />
          </div>
          <motion.p className="auth-accroche" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.6, duration: 0.8 }}>
            {accroche || <>Prendre soin, <em>dès le premier signe.</em></>}
          </motion.p>
        </div>

        <Link to="/" className="auth-retour"><Retour /> Retour au site</Link>
      </aside>

      <main className="auth-cote">
        <motion.div
          className="auth-carte"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 0.8, 0.24, 1] }}
        >
          <div className="auth-entete">
            <h1>{titre}</h1>
            {sousTitre && <p className="lead">{sousTitre}</p>}
          </div>
          {children}
        </motion.div>
      </main>
    </div>
  );
}
