import { Link, useLocation, useNavigate } from "react-router-dom";
import { Ruban, Marque } from "./Logo";
import { useAuth } from "../auth/AuthContext";

export default function PiedDePage() {
  const { pathname } = useLocation();
  const { espace } = useAuth();
  const naviguer = useNavigate();
  const surAccueil = pathname === "/";

  return (
    <footer className="pied">
      <div className="conteneur pied-grille">
        <div className="pied-marque">
          <div className="pied-logo">
            <Ruban taille={34} clair />
            <Marque clair />
          </div>
          <p>Prendre soin, dès le premier signe.</p>
        </div>

        <div>
          <h3 className="pied-titre">La plateforme</h3>
          <ul className="pied-liste">
            <li><Link to="/">Accueil</Link></li>
            <li><Link to="/projet">Le projet</Link></li>
            <li><Link to="/faq">Questions fréquentes</Link></li>
            <li><Link to="/contact">Contact</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="pied-titre">Accès</h3>
          <ul className="pied-liste">
            {espace ? (
              <li><Link to={espace.chemin}>Mon espace</Link></li>
            ) : (
              <>
                <li><Link to="/connexion">Se connecter</Link></li>
                <li><Link to="/inscription">Créer un compte</Link></li>
              </>
            )}
          </ul>
        </div>

        <div>
          <h3 className="pied-titre">Référence</h3>
          <p className="pied-ref">
            Rahman et al. (2021), <em>Artificial neural network with Taguchi method for robust classification model to improve
            classification accuracy of breast cancer</em>, PeerJ Computer Science 7:e344.
          </p>
        </div>
      </div>

      <div className="conteneur pied-bas">
        <span>
          {/* Sur l'accueil, le mot « Amal » ouvre discrètement la page Fonctionnement. */}
          {surAccueil ? (
            <span className="lien-discret" onClick={() => naviguer("/fonctionnement")}>Amal</span>
          ) : (
            "Amal"
          )}{" "}
          · aide au diagnostic du cancer du sein par cytoponction
        </span>
        <span>Outil d’aide à la décision : il ne remplace pas l’avis d’un médecin.</span>
      </div>
    </footer>
  );
}
