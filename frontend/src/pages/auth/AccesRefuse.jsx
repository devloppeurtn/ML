import { Link, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { Page } from "../../components/Animations";
import { Cadenas } from "../../components/Icones";
import { useAuth } from "../../auth/AuthContext";

export default function AccesRefuse() {
  const { espace } = useAuth();
  const { state } = useLocation();
  return (
    <Page>
      <section className="vide">
        <div className="conteneur">
          <motion.span className="refuse-icone" initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 260, damping: 14 }}>
            <Cadenas />
          </motion.span>
          <span className="code-erreur">403</span>
          <h1>Accès <em>refusé</em></h1>
          <p className="lead">
            {state?.demande ? <>La page <code>{state.demande}</code> appartient à un autre espace. </> : null}
            Chaque rôle n’accède qu’à son propre espace, et le serveur le vérifie à chaque demande.
          </p>
          <div className="hero-actions centre-actions">
            {espace && <Link to={espace.chemin} className="btn btn-plein">Aller à mon espace</Link>}
            <Link to="/" className="btn btn-contour">Accueil</Link>
          </div>
        </div>
      </section>
    </Page>
  );
}
