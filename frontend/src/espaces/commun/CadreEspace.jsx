import { NavLink, Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Ruban, Marque } from "../../components/Logo";
import { Sortie } from "../../components/Icones";
import { useAuth } from "../../auth/AuthContext";
import { initiales } from "./format";

/**
 * Cadre commun aux 4 espaces : menu latéral (une barre en haut sur téléphone) et zone de contenu.
 * liens : [[chemin, texte, Icône, bientôt?], ...]
 */
export default function CadreEspace({ titreEspace, liens, children }) {
  const { utilisateur, deconnexion } = useAuth();
  return (
    <div className="espace">
      <aside className="espace-menu">
        <Link to="/" className="espace-marque" aria-label="Accueil d’Amal">
          <Ruban taille={28} clair />
          <Marque clair />
        </Link>
        <span className="espace-titre">{titreEspace}</span>
        <nav className="espace-nav" aria-label={titreEspace}>
          {liens.map(([to, texte, Icone, bientot, badge]) =>
            bientot ? (
              <span key={to} className="espace-lien inactif" title="Arrive dans la prochaine étape">
                <Icone /> {texte} <small>bientôt</small>
              </span>
            ) : (
              <NavLink key={to} to={to} end className="espace-lien">
                {({ isActive }) => (
                  <>
                    {isActive && <motion.span layoutId="espace-actif" className="espace-actif" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                    <Icone /> <span>{texte}</span>
                    <AnimatePresence>
                      {badge > 0 && (
                        <motion.b key="badge" className="espace-badge" aria-label={`${badge} non lue${badge > 1 ? "s" : ""}`}
                          initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: "spring", stiffness: 500, damping: 24 }}>
                          {badge > 99 ? "99+" : badge}
                        </motion.b>
                      )}
                    </AnimatePresence>
                  </>
                )}
              </NavLink>
            )
          )}
        </nav>
        <div className="espace-compte">
          <span className="avatar">{utilisateur ? initiales(utilisateur.nom) : ""}</span>
          <span className="espace-compte-nom">{utilisateur?.nom}</span>
          <button className="espace-sortie" onClick={deconnexion} aria-label="Se déconnecter" title="Se déconnecter"><Sortie /></button>
        </div>
      </aside>
      <div className="espace-contenu">{children}</div>
    </div>
  );
}
