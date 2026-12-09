import { Routes, Route, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import CadreEspace from "../commun/CadreEspace";
import Notifications from "../commun/Notifications";
import { useNonLues } from "../commun/useNonLues";
import { Accueil, Bouclier, Dossiers as IcDossiers, Liste, Cloche } from "../medecin/icones";
import TableauDeBordHopital from "./TableauDeBordHopital";
import Comptes from "./Comptes";
import DossiersHopital from "./DossiersHopital";
import Journal from "./Journal";
import Introuvable from "../../pages/Introuvable";

export default function EspaceAdminHopital() {
  const location = useLocation();
  const [nonLues, rafraichir] = useNonLues(location.pathname);
  const liens = [
    ["/admin-hopital", "Tableau de bord", Accueil],
    ["/admin-hopital/comptes", "Comptes", Bouclier],
    ["/admin-hopital/dossiers", "Dossiers", IcDossiers],
    ["/admin-hopital/journal", "Journal des analyses", Liste],
    ["/admin-hopital/notifications", "Notifications", Cloche, false, nonLues],
  ];
  return (
    <CadreEspace titreEspace="Administration de l’hôpital" liens={liens}>
      <AnimatePresence mode="wait">
        <motion.div key={location.pathname} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.35, ease: [0.22, 0.8, 0.24, 1] }}>
          <Routes location={location}>
            <Route index element={<TableauDeBordHopital />} />
            <Route path="comptes" element={<Comptes />} />
            <Route path="dossiers" element={<DossiersHopital />} />
            <Route path="journal" element={<Journal />} />
            <Route path="notifications" element={<Notifications onChange={rafraichir} />} />
            <Route path="*" element={<Introuvable />} />
          </Routes>
        </motion.div>
      </AnimatePresence>
    </CadreEspace>
  );
}
