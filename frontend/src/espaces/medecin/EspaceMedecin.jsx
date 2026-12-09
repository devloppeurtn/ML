import { Routes, Route, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useNonLues } from "../commun/useNonLues";
import CadreEspace from "../commun/CadreEspace";
import Notifications from "../commun/Notifications";
import { Accueil, Patientes as IcPatientes, Plus, Horloge, Calendrier, Document, Cloche } from "./icones";
import TableauDeBord from "./TableauDeBord";
import Patientes from "./Patientes";
import Dossier from "./Dossier";
import NouvelleAnalyse from "./NouvelleAnalyse";
import Resultat from "./Resultat";
import Historique from "./Historique";
import Comparaison from "./Comparaison";
import Rapports from "./Rapports";
import RendezVous from "./RendezVous";
import Introuvable from "../../pages/Introuvable";

export default function EspaceMedecin() {
  const location = useLocation();
  const [nonLues, rafraichir] = useNonLues(location.pathname);

  const liens = [
    ["/medecin", "Tableau de bord", Accueil],
    ["/medecin/patientes", "Mes patientes", IcPatientes],
    ["/medecin/analyse", "Nouvelle analyse", Plus],
    ["/medecin/historique", "Historique", Horloge],
    ["/medecin/rendez-vous", "Rendez-vous", Calendrier],
    ["/medecin/rapports", "Rapports", Document],
    ["/medecin/notifications", "Notifications", Cloche, false, nonLues],
  ];

  return (
    <CadreEspace titreEspace="Espace médecin" liens={liens}>
      <AnimatePresence mode="wait">
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.35, ease: [0.22, 0.8, 0.24, 1] }}
        >
          <Routes location={location}>
            <Route index element={<TableauDeBord />} />
            <Route path="patientes" element={<Patientes />} />
            <Route path="patientes/:id" element={<Dossier />} />
            <Route path="analyse" element={<NouvelleAnalyse />} />
            <Route path="analyses/:id" element={<Resultat />} />
            <Route path="historique" element={<Historique />} />
            <Route path="comparaison" element={<Comparaison />} />
            <Route path="rapports" element={<Rapports />} />
            <Route path="rendez-vous" element={<RendezVous />} />
            <Route path="notifications" element={<Notifications onChange={rafraichir} />} />
            <Route path="*" element={<Introuvable />} />
          </Routes>
        </motion.div>
      </AnimatePresence>
    </CadreEspace>
  );
}
