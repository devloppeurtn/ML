import { Routes, Route, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import CadreEspace from "../commun/CadreEspace";
import Notifications from "../commun/Notifications";
import { useNonLues } from "../commun/useNonLues";
import { Accueil, Comparer, Document, Fiole, Horloge, Liste, Cloche } from "../medecin/icones";
import VueEnsemble from "./VueEnsemble";
import Performances from "./Performances";
import ComparaisonModeles from "./ComparaisonModeles";
import Registre from "./Registre";
import Surveillance from "./Surveillance";
import JournalPredictions from "./JournalPredictions";
import Introuvable from "../../pages/Introuvable";

export default function EspaceAdminML() {
  const location = useLocation();
  const [nonLues, rafraichir] = useNonLues(location.pathname);
  const liens = [
    ["/admin-ml", "Vue d’ensemble", Accueil],
    ["/admin-ml/performances", "Performances", Fiole],
    ["/admin-ml/comparaison", "Comparaison", Comparer],
    ["/admin-ml/modeles", "Modèles", Document],
    ["/admin-ml/surveillance", "Surveillance", Horloge],
    ["/admin-ml/predictions", "Journal des prédictions", Liste],
    ["/admin-ml/notifications", "Notifications", Cloche, false, nonLues],
  ];
  return (
    <CadreEspace titreEspace="Espace ML" liens={liens}>
      <AnimatePresence mode="wait">
        <motion.div key={location.pathname} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.35, ease: [0.22, 0.8, 0.24, 1] }}>
          <Routes location={location}>
            <Route index element={<VueEnsemble />} />
            <Route path="performances" element={<Performances />} />
            <Route path="comparaison" element={<ComparaisonModeles />} />
            <Route path="modeles" element={<Registre />} />
            <Route path="surveillance" element={<Surveillance />} />
            <Route path="predictions" element={<JournalPredictions />} />
            <Route path="notifications" element={<Notifications onChange={rafraichir} />} />
            <Route path="*" element={<Introuvable />} />
          </Routes>
        </motion.div>
      </AnimatePresence>
    </CadreEspace>
  );
}
