import { Routes, Route, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import CadreEspace from "../commun/CadreEspace";
import Notifications from "../commun/Notifications";
import { useNonLues } from "../commun/useNonLues";
import { Accueil as IcAccueil, Fiole, Calendrier, Document, Cloche } from "../medecin/icones";
import Accueil from "./Accueil";
import Resultats from "./Resultats";
import ResultatPatiente from "./ResultatPatiente";
import RendezVousPatiente from "./RendezVousPatiente";
import MonDossier from "./MonDossier";
import Introuvable from "../../pages/Introuvable";

export default function EspacePatiente() {
  const location = useLocation();
  const [nonLues, rafraichir] = useNonLues(location.pathname);
  const liens = [
    ["/patiente", "Accueil", IcAccueil],
    ["/patiente/resultats", "Mes résultats", Fiole],
    ["/patiente/rendez-vous", "Rendez-vous", Calendrier],
    ["/patiente/dossier", "Mon dossier", Document],
    ["/patiente/notifications", "Notifications", Cloche, false, nonLues],
  ];

  return (
    <CadreEspace titreEspace="Espace patiente" liens={liens}>
      <AnimatePresence mode="wait">
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.35, ease: [0.22, 0.8, 0.24, 1] }}
        >
          <Routes location={location}>
            <Route index element={<Accueil />} />
            <Route path="resultats" element={<Resultats />} />
            <Route path="resultats/:id" element={<ResultatPatiente />} />
            <Route path="rendez-vous" element={<RendezVousPatiente />} />
            <Route path="dossier" element={<MonDossier />} />
            <Route path="notifications" element={<Notifications onChange={rafraichir} />} />
            <Route path="*" element={<Introuvable />} />
          </Routes>
        </motion.div>
      </AnimatePresence>
    </CadreEspace>
  );
}
