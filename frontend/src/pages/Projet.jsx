import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Ruban } from "../components/Logo";
import { Page, Apparition, Cascade, elementCascade } from "../components/Animations";
import { Fleche, Loupe, Coeur, Bouclier } from "../components/Icones";

const MESURES = ["Rayon", "Texture", "Périmètre", "Surface", "Régularité", "Compacité", "Concavité", "Points concaves", "Symétrie", "Dimension fractale"];

/* Les étapes suivent les parties du notebook du projet. */
const DEMARCHE = [
  ["Données et exploration", "Membre 1", "Chargement du jeu WDBC, exploration des 30 mesures et de l’équilibre entre cas bénins et malins."],
  ["Reproduction de l’article", "Membre 1", "Réseau de neurones à 15 neurones choisi par la méthode Taguchi, 30 essais et validation croisée à 10 plis."],
  ["Protocole commun", "Toute l’équipe", "Même découpage stratifié, même validation croisée et mêmes métriques pour comparer les modèles équitablement."],
  ["Modèles linéaires et distances", "Membre 2", "Régression logistique, SVM et plus proches voisins (KNN)."],
  ["Modèles à base d’arbres", "Membre 3", "Arbre de décision, Random Forest et Extra Trees."],
  ["Boosting", "Membre 4", "XGBoost, LightGBM et CatBoost."],
  ["Réseaux de neurones", "Membre 5", "Réseau de neurones optimisé et autoencodeur qui repère les tumeurs malignes comme des anomalies."],
  ["Comparaison finale", "Toute l’équipe", "Choix du modèle sur la validation croisée, seuil réglé pour repérer au moins 98 % des cancers, intervalle de confiance et export pour l’application."],
];

const EQUIPE = [
  ["1", "Membre 1", "Données, exploration et reproduction de l’article"],
  ["2", "Membre 2", "Modèles linéaires et à distance"],
  ["3", "Membre 3", "Modèles à base d’arbres"],
  ["4", "Membre 4", "Modèles de boosting"],
  ["5", "Membre 5", "Réseaux de neurones et autoencodeur"],
];

export default function Projet() {
  return (
    <Page>
      <section className="tete-page">
        <div className="conteneur">
          <motion.span className="surtitre" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>Le projet</motion.span>
          <motion.h1 initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}>
            Mettre l’apprentissage automatique <em>au service du soin</em>
          </motion.h1>
          <motion.p className="lead" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.16 }}>
            Amal est né d’un projet d’équipe : reproduire un article scientifique sur la classification du cancer du sein,
            comparer onze modèles, puis offrir le meilleur aux médecins dans une plateforme claire et sûre.
          </motion.p>
          <div className="tete-page-ruban"><Ruban taille={130} anime /></div>
        </div>
      </section>

      {/* Problème, objectifs, limites */}
      <section className="bande-serree">
        <Cascade className="conteneur grille g3 trio">
          <motion.article variants={elementCascade} className="carte">
            <span className="icone-ronde"><Coeur /></span>
            <h3>Le problème</h3>
            <p>
              Le cancer du sein est le cancer le plus fréquent chez la femme. L’analyse d’une cytoponction demande du temps et
              une forte expertise, et deux lecteurs peuvent conclure différemment.
            </p>
          </motion.article>
          <motion.article variants={elementCascade} className="carte">
            <span className="icone-ronde"><Loupe /></span>
            <h3>Les objectifs</h3>
            <ul>
              <li>Estimer en quelques secondes si une lésion est bénigne ou maligne.</li>
              <li>Manquer le moins de cancers possible.</li>
              <li>Expliquer chaque résultat.</li>
              <li>Garder la trace de chaque analyse.</li>
            </ul>
          </motion.article>
          <motion.article variants={elementCascade} className="carte">
            <span className="icone-ronde"><Bouclier /></span>
            <h3>Les limites</h3>
            <ul>
              <li>Le résultat est une probabilité, jamais une certitude.</li>
              <li>Le modèle a appris sur 569 cas passés et peut se tromper.</li>
              <li>Il ne voit ni l’examen clinique ni l’histoire de la patiente.</li>
              <li>Seul un médecin pose le diagnostic.</li>
            </ul>
          </motion.article>
        </Cascade>
      </section>

      {/* Données */}
      <section className="bande">
        <div className="conteneur donnees">
          <Apparition className="tete-section" y={20}>
            <span className="surtitre">Les données</span>
            <h2>Le jeu <em>Wisconsin</em> (WDBC)</h2>
            <p className="lead">
              569 cytoponctions confirmées, chacune décrite par 30 mesures calculées sur les noyaux des cellules à partir d’une image numérisée du prélèvement.
            </p>
            <div className="repartition">
              <div className="repartition-barre" role="img" aria-label="357 cas bénins et 212 cas malins">
                <motion.i style={{ background: "var(--nuit-2)" }} initial={{ width: 0 }} whileInView={{ width: `${(357 / 569) * 100}%` }} viewport={{ once: true }} transition={{ duration: 1, ease: [0.22, 0.8, 0.24, 1] }} />
                <motion.i style={{ background: "var(--prune)" }} initial={{ width: 0 }} whileInView={{ width: `${(212 / 569) * 100}%` }} viewport={{ once: true }} transition={{ duration: 1, delay: 0.3, ease: [0.22, 0.8, 0.24, 1] }} />
              </div>
              <div className="repartition-legende">
                <span><strong>357</strong> bénins (62,7 %)</span>
                <span><strong>212</strong> malins (37,3 %)</span>
              </div>
            </div>
          </Apparition>

          <Apparition className="carte" delai={0.1}>
            <h3>10 mesures des noyaux</h3>
            <Cascade className="mesures" pas={0.04}>
              {MESURES.map((m) => (
                <motion.span key={m} variants={elementCascade} className="mesure">{m}</motion.span>
              ))}
            </Cascade>
            <h3 style={{ marginTop: 10 }}>… chacune sous 3 formes</h3>
            <div className="formes">
              <div className="forme"><strong>Moyenne</strong><span>sur tous les noyaux</span></div>
              <div className="forme"><strong>Erreur type</strong><span>sa variabilité</span></div>
              <div className="forme"><strong>Pire valeur</strong><span>moyenne des 3 plus grandes</span></div>
            </div>
            <p className="note-exemple">10 mesures × 3 formes = 30 caractéristiques par analyse.</p>
          </Apparition>
        </div>
      </section>

      {/* Démarche */}
      <section className="bande bande-creme-2">
        <div className="conteneur">
          <Apparition className="tete-section">
            <span className="surtitre">La démarche</span>
            <h2>De l’article <em>à l’application</em></h2>
            <p className="lead">Le travail suit les parties du notebook de l’équipe, de l’exploration des données jusqu’au modèle exporté pour Amal.</p>
          </Apparition>
          <div className="frise">
            {DEMARCHE.map(([titre, qui, texte], i) => (
              <Apparition key={titre} className="frise-etape" delai={i * 0.04} y={16}>
                <span className="frise-tag">{qui}</span>
                <h3>{titre}</h3>
                <p>{texte}</p>
              </Apparition>
            ))}
          </div>
        </div>
      </section>

      {/* Article */}
      <section className="bande">
        <div className="conteneur grille g2">
          <Apparition className="tete-section" y={20}>
            <span className="surtitre">L’article de référence</span>
            <h2>Reproduire, <em>puis dépasser</em></h2>
            <p className="lead">
              L’équipe a d’abord reproduit le réseau de neurones de l’article, avec la méthode Taguchi pour choisir le nombre de neurones,
              avant de le comparer à dix autres modèles selon un protocole commun.
            </p>
          </Apparition>
          <Apparition className="citation" delai={0.1}>
            <blockquote>Artificial neural network with Taguchi method for robust classification model to improve classification accuracy of breast cancer</blockquote>
            <cite>Rahman et al. (2021), PeerJ Computer Science 7:e344. L’article rapporte 98,8 % d’accuracy sur son jeu de test.</cite>
          </Apparition>
        </div>
      </section>

      {/* Équipe */}
      <section className="bande-serree">
        <div className="conteneur">
          <Apparition className="tete-section">
            <span className="surtitre">L’équipe</span>
            <h2>Cinq membres, <em>un même protocole</em></h2>
          </Apparition>
          <Cascade className="grille g3 equipe">
            {EQUIPE.map(([n, nom, role]) => (
              <motion.article key={n} variants={elementCascade} className="carte carte-vivante">
                <span className="membre-avatar">{n}</span>
                <h3>{nom}</h3>
                <p>{role}</p>
              </motion.article>
            ))}
          </Cascade>
        </div>
      </section>

      <section className="bande">
        <Apparition className="conteneur appel">
          <h2>Des questions sur <em>le projet</em> ?</h2>
          <div className="hero-actions centre-actions">
            <Link to="/faq" className="btn btn-plein">Questions fréquentes <Fleche /></Link>
            <Link to="/contact" className="btn btn-contour">Nous écrire</Link>
          </div>
        </Apparition>
      </section>
    </Page>
  );
}
