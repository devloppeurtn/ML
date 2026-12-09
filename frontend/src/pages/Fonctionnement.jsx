import { motion } from "framer-motion";
import { Page, Apparition, Cascade, elementCascade } from "../components/Animations";

const ETAPES = [
  ["Données", "Le médecin saisit les 30 caractéristiques de la cytoponction ou importe le compte-rendu (PDF, photo, CSV). Les valeurs sont vérifiées avant l’envoi."],
  ["Classification", "L’API applique le même prétraitement qu’à l’entraînement et calcule la probabilité de malignité avec le modèle retenu."],
  ["Résultats", "La classe, la probabilité et les mesures qui ont le plus pesé (SHAP) sont affichées puis enregistrées."],
  ["Interprétation médicale", "Le médecin confirme ou corrige, ajoute sa décision. La patiente consulte son résultat expliqué simplement."],
];

const NIVEAUX = [
  ["Entrée", [["Nginx", "HTTPS et proxy inverse", true]]],
  ["Frontend", [["React (SPA)", "4 espaces : patiente, médecin, admin hôpital, admin ML"]]],
  ["API", [
    ["Flask + Gunicorn", "logique métier", true],
    ["Auth", "comptes, jetons JWT, rôle vérifié à chaque route"],
    ["Extraction", "pdfplumber, OCR Tesseract, CSV"],
    ["Prédiction", "modèle exporté du notebook"],
    ["SHAP", "explication de chaque résultat"],
  ]],
  ["Données", [["MySQL", "comptes et historique des analyses", true]]],
];

export default function Fonctionnement() {
  return (
    <Page>
      <section className="tete-page">
        <div className="conteneur">
          <motion.span className="surtitre" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>Fonctionnement</motion.span>
          <motion.h1 initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}>
            Des données à <em>l’interprétation médicale</em>
          </motion.h1>
        </div>
      </section>

      <section className="bande-serree" style={{ paddingTop: 0 }}>
        <Cascade className="conteneur grille g4">
          {ETAPES.map(([titre, texte], i) => (
            <motion.article key={titre} variants={elementCascade} className="carte etape">
              <span className="etape-numero">{i + 1}</span>
              <h3>{titre}</h3>
              <p>{texte}</p>
            </motion.article>
          ))}
        </Cascade>
      </section>

      <section className="bande bande-creme-2">
        <div className="conteneur">
          <Apparition className="tete-section">
            <span className="surtitre">Architecture technique</span>
            <h2>Lancée en entier avec <em>Docker Compose</em></h2>
          </Apparition>
          <Apparition className="archi-cadre">
            <span className="archi-cadre-titre">docker compose up</span>
            <div className="archi">
              {NIVEAUX.map(([nom, boites], i) => (
                <div key={nom}>
                  {i > 0 && <div className="archi-fleche">↓</div>}
                  <div className="archi-niveau">
                    <span className="archi-nom">{nom}</span>
                    <div className="archi-boites">
                      {boites.map(([titre, detail, forte]) => (
                        <div key={titre} className={`archi-boite ${forte ? "forte" : ""}`}>
                          <strong>{titre}</strong>
                          <span>{detail}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Apparition>
        </div>
      </section>
    </Page>
  );
}
