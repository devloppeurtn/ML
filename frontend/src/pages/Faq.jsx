import { useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Page, Apparition } from "../components/Animations";
import { Plus, Fleche } from "../components/Icones";

const FAQ = [
  ["Général", [
    ["Amal pose-t-il un diagnostic ?", "Non. Amal donne une estimation statistique qui aide le médecin. Le diagnostic reste toujours médical."],
    ["Qui peut utiliser la plateforme ?", "Les patientes suivies par un médecin inscrit, les médecins, les administrateurs d’établissement et l’équipe qui suit les modèles."],
    ["Sur quelles données Amal a-t-il appris ?", "Sur le jeu public Wisconsin (WDBC) : 569 cytoponctions confirmées, décrites par 30 mesures chacune."],
  ]],
  ["Résultats", [
    ["Que veut dire « probabilité de malignité » ?", "C’est une estimation fondée sur des cas semblables vus pendant l’apprentissage. 20 % ne veut pas dire « 20 % de cancer » : le cas ressemble surtout à des cas bénins."],
    ["Pourquoi le seuil n’est-il pas 50 % ?", "Le seuil a été réglé pour repérer au moins 98 % des cancers. Il vaut mieux vérifier un cas bénin de trop que manquer un cas malin."],
    ["Comment le résultat est-il expliqué ?", "Avec SHAP : pour chaque analyse, Amal montre les mesures qui ont rapproché le résultat de « malin » et celles qui l’en ont éloigné."],
  ]],
  ["Données et confidentialité", [
    ["Qui voit mes résultats ?", "Vous et votre médecin. L’administration de l’hôpital ne voit que des statistiques, sans votre nom."],
    ["Mes données sont-elles protégées ?", "Les échanges passent par HTTPS, les mots de passe sont stockés sous forme chiffrée et chaque rôle n’accède qu’à son espace."],
  ]],
  ["Compte", [
    ["J’ai oublié mon mot de passe", "Utilisez « Mot de passe oublié » sur la page de connexion : un lien valable 30 minutes vous est envoyé."],
    ["Comment créer un compte médecin ?", "Inscrivez-vous avec votre numéro professionnel, ou demandez à l’administrateur de votre établissement de vous ajouter."],
  ]],
];

function Question({ question, reponse }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <div className="faq-item">
      <button className="faq-question" onClick={() => setOuvert((o) => !o)} aria-expanded={ouvert}>
        {question}
        <motion.span className="faq-signe" animate={{ rotate: ouvert ? 45 : 0 }} transition={{ type: "spring", stiffness: 300, damping: 20 }}>
          <Plus />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {ouvert && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 0.8, 0.24, 1] }}
          >
            <p className="faq-reponse">{reponse}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function Faq() {
  const [categorie, setCategorie] = useState(FAQ[0][0]);
  const questions = FAQ.find(([c]) => c === categorie)[1];

  return (
    <Page>
      <section className="tete-page">
        <div className="conteneur">
          <motion.span className="surtitre" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>Aide</motion.span>
          <motion.h1 initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}>
            Questions <em>fréquentes</em>
          </motion.h1>
        </div>
      </section>

      <section className="bande-serree" style={{ paddingTop: 0 }}>
        <div className="conteneur">
          <div className="faq-categories" role="tablist" aria-label="Catégories">
            {FAQ.map(([c]) => (
              <button key={c} role="tab" className="faq-cat" aria-pressed={categorie === c} aria-selected={categorie === c} onClick={() => setCategorie(c)}>
                {categorie === c && <motion.span layoutId="faq-fond" className="faq-cat-fond" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                <span>{c}</span>
              </button>
            ))}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={categorie}
              className="faq-liste"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.3 }}
            >
              {questions.map(([q, r]) => <Question key={q} question={q} reponse={r} />)}
            </motion.div>
          </AnimatePresence>

          <Apparition className="faq-fin" y={14}>
            <p className="lead" style={{ marginTop: 36 }}>
              Vous ne trouvez pas votre réponse ? <Link to="/contact" className="lien-prune">Écrivez à l’équipe <Fleche style={{ width: 16, display: "inline", verticalAlign: "-3px" }} /></Link>
            </p>
          </Apparition>
        </div>
      </section>
    </Page>
  );
}
