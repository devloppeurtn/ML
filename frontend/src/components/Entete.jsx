import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import Logo from "./Logo";
import { Menu, Croix, Sortie } from "./Icones";
import { useAuth } from "../auth/AuthContext";

const initiales = (nom) => nom.replace(/^Dr\.?\s+/i, "").split(/\s+/).map((m) => m[0]).slice(0, 2).join("").toUpperCase();

const LIENS = [
  ["/", "Accueil"],
  ["/projet", "Le projet"],
  ["/faq", "FAQ"],
  ["/contact", "Contact"],
];

export default function Entete() {
  const [defile, setDefile] = useState(false);
  const [ouvert, setOuvert] = useState(false);
  const { pathname } = useLocation();
  const { utilisateur, espace, deconnexion } = useAuth();

  useEffect(() => {
    const surDefilement = () => setDefile(window.scrollY > 12);
    surDefilement();
    window.addEventListener("scroll", surDefilement, { passive: true });
    return () => window.removeEventListener("scroll", surDefilement);
  }, []);

  useEffect(() => {
    setOuvert(false);
  }, [pathname]);

  return (
    <header className={`entete ${defile ? "entete-defile" : ""}`}>
      <div className="conteneur entete-rangee">
        <Link to="/" className="entete-logo" aria-label="Amal, accueil">
          <Logo />
        </Link>

        <nav className="entete-nav" aria-label="Navigation principale">
          {LIENS.map(([to, texte]) => (
            <NavLink key={to} to={to} end={to === "/"} className="entete-lien">
              {({ isActive }) => (
                <>
                  {texte}
                  {isActive && <motion.span layoutId="soulignement" className="entete-souligne" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="entete-actions">
          {utilisateur ? (
            <>
              <Link to={espace.chemin} className="btn btn-plein btn-petit">
                <span className="avatar avatar-petit" aria-hidden="true">{initiales(utilisateur.nom)}</span>
                Mon espace
              </Link>
              <button className="btn btn-contour btn-petit" onClick={deconnexion}><Sortie /> Déconnexion</button>
            </>
          ) : (
            <>
              <Link to="/connexion" className="btn btn-contour btn-petit">Se connecter</Link>
              <Link to="/inscription" className="btn btn-plein btn-petit">Créer un compte</Link>
            </>
          )}
        </div>

        <button className="entete-burger" onClick={() => setOuvert((o) => !o)} aria-expanded={ouvert} aria-label={ouvert ? "Fermer le menu" : "Ouvrir le menu"}>
          {ouvert ? <Croix /> : <Menu />}
        </button>
      </div>

      <AnimatePresence>
        {ouvert && (
          <motion.div
            className="menu-mobile"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 0.8, 0.24, 1] }}
          >
            <div className="conteneur menu-mobile-contenu">
              {LIENS.map(([to, texte], i) => (
                <motion.div key={to} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.05 + i * 0.05 }}>
                  <NavLink to={to} end={to === "/"} className="menu-mobile-lien">{texte}</NavLink>
                </motion.div>
              ))}
              <div className="menu-mobile-actions">
                {utilisateur ? (
                  <>
                    <Link to={espace.chemin} className="btn btn-plein">Mon espace</Link>
                    <button className="btn btn-contour" onClick={deconnexion}>Déconnexion</button>
                  </>
                ) : (
                  <>
                    <Link to="/connexion" className="btn btn-contour">Se connecter</Link>
                    <Link to="/inscription" className="btn btn-plein">Créer un compte</Link>
                  </>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
