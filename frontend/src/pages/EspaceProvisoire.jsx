import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Page, Cascade, elementCascade } from "../components/Animations";
import { Bouclier, Sortie } from "../components/Icones";
import { ESPACES, useAuth } from "../auth/AuthContext";
import { appel } from "../api";

const A_VENIR = {
  patiente: ["Mon résultat, expliqué simplement", "Mon dossier et les décisions de mon médecin", "Mes rapports et mes rendez-vous"],
  medecin: ["Mes patientes et leur dossier", "Nouvelle analyse : 30 mesures, PDF, photo ou CSV", "Résultat, explication SHAP et décision"],
  admin_hopital: ["Comptes des médecins et des patientes", "Services et permissions", "Statistiques de l’établissement"],
  admin_ml: ["Les 11 modèles et le modèle retenu", "Métriques, courbes ROC, matrices de confusion", "Seuil, SHAP global et journal des prédictions"],
};

/** Espace de chaque rôle (partie 2) : bienvenue, et démonstration de la vérification des rôles par le serveur. */
export default function EspaceProvisoire({ role }) {
  const { utilisateur, deconnexion } = useAuth();
  const [serveur, setServeur] = useState(null);
  const [essais, setEssais] = useState({});

  useEffect(() => {
    appel(`/espaces/${ESPACES[role].api}`).then(setServeur).catch((e) => setServeur({ erreur: e.message }));
  }, [role]);

  const essayer = async (autre) => {
    setEssais((e) => ({ ...e, [autre]: "…" }));
    try {
      await appel(`/espaces/${ESPACES[autre].api}`);
      setEssais((e) => ({ ...e, [autre]: 200 }));
    } catch (err) {
      setEssais((e) => ({ ...e, [autre]: err.statut }));
    }
  };

  return (
    <Page>
      <section className="tete-page">
        <div className="conteneur">
          <motion.span className="surtitre" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>{ESPACES[role].nom}</motion.span>
          <motion.h1 initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}>
            Bonjour, <em>{utilisateur?.nom}</em>
          </motion.h1>
          <motion.p className="lead" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.16 }}>
            Votre espace se construit : voici ce qui arrive ici dans les prochaines étapes.
          </motion.p>
        </div>
      </section>

      <section className="bande-serree" style={{ paddingTop: 0 }}>
        <Cascade className="conteneur grille g2">
          <motion.article variants={elementCascade} className="carte">
            <span className="icone-ronde"><Bouclier /></span>
            <h3>Accès vérifié par le serveur</h3>
            {serveur === null && <p>Vérification…</p>}
            {serveur?.bienvenue && <p><span className="pastille p-benin">Autorisé</span> L’API a reconnu votre jeton et votre rôle.</p>}
            {serveur?.erreur && <p><span className="pastille p-malin">Refusé</span> {serveur.erreur}</p>}

            <div className="essais">
              <span className="note-exemple">Essayer d’ouvrir les autres espaces depuis ce compte :</span>
              {Object.keys(ESPACES).map((r) => (
                <div key={r} className="essai">
                  <span>{ESPACES[r].nom}</span>
                  {essais[r] === undefined ? (
                    <button className="btn btn-contour btn-petit" onClick={() => essayer(r)}>Tester</button>
                  ) : essais[r] === "…" ? (
                    <span className="note-exemple">…</span>
                  ) : (
                    <motion.span initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className={`pastille ${essais[r] === 200 ? "p-benin" : "p-malin"}`}>
                      {essais[r] === 200 ? <>200 autorisé</> : <>{essais[r]} refusé</>}
                    </motion.span>
                  )}
                </div>
              ))}
            </div>
          </motion.article>

          <motion.article variants={elementCascade} className="carte">
            <h3>Bientôt dans votre espace</h3>
            <ul className="liste-coche">
              {A_VENIR[role].map((t) => <li key={t}>{t}</li>)}
            </ul>
            <div style={{ marginTop: 10 }}>
              <button className="btn btn-contour" onClick={deconnexion}><Sortie /> Se déconnecter</button>
            </div>
          </motion.article>
        </Cascade>
      </section>
    </Page>
  );
}
