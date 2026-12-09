import { useEffect } from "react";
import { Routes, Route, useLocation } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import Entete from "./components/Entete";
import PiedDePage from "./components/PiedDePage";
import Protege from "./auth/Protege";
import Accueil from "./pages/Accueil";
import Projet from "./pages/Projet";
import Faq from "./pages/Faq";
import Contact from "./pages/Contact";
import Fonctionnement from "./pages/Fonctionnement";
import Introuvable from "./pages/Introuvable";
import EspaceAdminML from "./espaces/admin-ml/EspaceAdminML";
import BoiteDeTest from "./pages/BoiteDeTest";
import EspacePatiente from "./espaces/patiente/EspacePatiente";
import EspaceAdminHopital from "./espaces/admin-hopital/EspaceAdminHopital";
import EspaceMedecin from "./espaces/medecin/EspaceMedecin";
import Connexion from "./pages/auth/Connexion";
import Inscription from "./pages/auth/Inscription";
import MotDePasseOublie from "./pages/auth/MotDePasseOublie";
import Reinitialiser from "./pages/auth/Reinitialiser";
import AccesRefuse from "./pages/auth/AccesRefuse";

// Les écrans de connexion et les espaces ont leur propre cadre, sans l'en-tête ni le pied de page du site.
const PLEIN_ECRAN = ["/connexion", "/inscription", "/mot-de-passe-oublie", "/reinitialiser"];
const ESPACES_AVEC_CADRE = /^\/(medecin|patiente|admin-hopital|admin-ml)(\/|$)/;

export default function App() {
  const location = useLocation();
  const pleinEcran = PLEIN_ECRAN.includes(location.pathname) || ESPACES_AVEC_CADRE.test(location.pathname);
  // Dans un espace, seule la zone de contenu change : la clé suit le premier segment de l'adresse
  const cle = "/" + location.pathname.split("/")[1];

  // Chaque nouvelle page commence en haut
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  return (
    <div className="app">
      {!pleinEcran && <Entete />}
      <AnimatePresence mode="wait">
        <Routes location={location} key={cle}>
          <Route path="/" element={<Accueil />} />
          <Route path="/projet" element={<Projet />} />
          <Route path="/faq" element={<Faq />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/fonctionnement" element={<Fonctionnement />} />

          <Route path="/connexion" element={<Connexion />} />
          <Route path="/inscription" element={<Inscription />} />
          <Route path="/mot-de-passe-oublie" element={<MotDePasseOublie />} />
          <Route path="/reinitialiser" element={<Reinitialiser />} />
          <Route path="/acces-refuse" element={<AccesRefuse />} />
          {import.meta.env.DEV && <Route path="/boite-de-test" element={<BoiteDeTest />} />}

          {/* Un espace par rôle : la garde vérifie le rôle, l'API le revérifie à chaque appel */}
          <Route path="/patiente/*" element={<Protege roles={["patiente"]}><EspacePatiente /></Protege>} />
          <Route path="/medecin/*" element={<Protege roles={["medecin"]}><EspaceMedecin /></Protege>} />
          <Route path="/admin-hopital/*" element={<Protege roles={["admin_hopital"]}><EspaceAdminHopital /></Protege>} />
          <Route path="/admin-ml/*" element={<Protege roles={["admin_ml"]}><EspaceAdminML /></Protege>} />

          <Route path="*" element={<Introuvable />} />
        </Routes>
      </AnimatePresence>
      {!pleinEcran && <PiedDePage />}
    </div>
  );
}
