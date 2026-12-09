import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Ruban } from "../components/Logo";
import { Page, Apparition, Cascade, elementCascade, Compteur } from "../components/Animations";
import { Fleche, Microscope, Loupe, Balance, Patiente, Stetho, Batiment, Courbe } from "../components/Icones";

const entree = {
  cache: {},
  visible: { transition: { staggerChildren: 0.12, delayChildren: 0.1 } },
};
const ligne = {
  cache: { opacity: 0, y: 22 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.8, ease: [0.22, 0.8, 0.24, 1] } },
};

const ETAPES = [
  [Microscope, "Mesurer", "Le médecin saisit les 30 caractéristiques des cellules prélevées, ou importe le compte-rendu en PDF, en photo ou en CSV."],
  [Balance, "Classer", "Le modèle retenu calcule la probabilité que la lésion soit maligne, avec un seuil réglé pour manquer le moins de cancers possible."],
  [Loupe, "Expliquer et décider", "Amal montre les mesures qui ont le plus pesé. Le médecin interprète, décide et la patiente est informée."],
];

const ESPACES = [
  [Patiente, "Patiente", "Consulte son résultat, expliqué simplement, et les décisions de son médecin."],
  [Stetho, "Médecin", "Fait l’analyse, lit l’explication du modèle et prend la décision."],
  [Batiment, "Administration de l’hôpital", "Gère les comptes et suit les statistiques de l’établissement."],
  [Courbe, "Administration ML", "Suit les modèles, leurs métriques et leurs courbes."],
];

const FACTEURS = [
  ["Points concaves · pire valeur", 0.92],
  ["Rayon · pire valeur", 0.74],
  ["Texture · moyenne", 0.41],
  ["Régularité · moyenne", -0.28],
  ["Symétrie · erreur type", -0.16],
];

export default function Accueil() {
  return (
    <Page>
      {/* ===== Ouverture ===== */}
      <section className="hero">
        <div className="conteneur hero-grille">
          <motion.div className="hero-texte" variants={entree} initial="cache" animate="visible">
            <motion.span variants={ligne} className="surtitre">Aide au diagnostic du cancer du sein</motion.span>
            <motion.h1 variants={ligne}>
              Prendre soin, <em>dès le premier signe.</em>
            </motion.h1>
            <motion.p variants={ligne} className="lead">
              À partir des 30 caractéristiques d’une cytoponction, Amal estime si une lésion est bénigne ou maligne,
              explique ce qui a compté, et accompagne la patiente et son médecin jusqu’à la décision.
            </motion.p>
            <motion.div variants={ligne} className="hero-actions">
              <Link to="/inscription" className="btn btn-plein">Créer un compte <Fleche /></Link>
              <Link to="/projet" className="btn btn-contour">Découvrir le projet</Link>
            </motion.div>
            <motion.p variants={ligne} className="hero-confiance">
              Fondé sur 569 cas confirmés · comparé à l’article de Rahman et al. (2021)
            </motion.p>
          </motion.div>

          <div className="hero-visuel" aria-hidden="true">
            <motion.div className="hero-halo" initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 1.2, ease: [0.22, 0.8, 0.24, 1] }} />
            <div className="hero-ruban">
              <Ruban anime taille={230} />
            </div>

            <motion.div className="flottant flottant-resultat" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 2.1, duration: 0.7 }}>
              <div className="flotte">
                <span className="note-exemple">Exemple de résultat</span>
                <div className="flottant-ligne">
                  <span className="pastille p-benin">Bénin</span>
                  <strong>9 %</strong>
                </div>
                <div className="barre-proba"><motion.i initial={{ width: 0 }} animate={{ width: "9%" }} transition={{ delay: 2.6, duration: 0.9 }} /></div>
                <span className="flottant-legende">probabilité de malignité</span>
              </div>
            </motion.div>

            <motion.div className="flottant flottant-puce" initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 2.4, duration: 0.7 }}>
              <div className="flotte flotte-lente">
                <span className="puce-chiffre">30</span> caractéristiques analysées
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ===== Chiffres ===== */}
      <section className="bande-nuit">
        <div className="conteneur chiffres">
          <Apparition className="chiffre"><strong><Compteur valeur={569} /></strong><span>cas étudiés dans le jeu WDBC</span></Apparition>
          <Apparition className="chiffre" delai={0.08}><strong><Compteur valeur={30} /></strong><span>mesures pour chaque analyse</span></Apparition>
          <Apparition className="chiffre" delai={0.16}><strong><Compteur valeur={11} /></strong><span>modèles comparés par l’équipe</span></Apparition>
          <Apparition className="chiffre" delai={0.24}><strong><Compteur valeur={98} prefixe="≥ " suffixe=" %" /></strong><span>de cancers repérés, objectif du seuil</span></Apparition>
        </div>
      </section>

      {/* ===== Parcours ===== */}
      <section className="bande">
        <div className="conteneur">
          <Apparition className="tete-section">
            <span className="surtitre">Le parcours</span>
            <h2>Trois étapes, <em>un seul fil</em></h2>
            <p className="lead">De la mesure à la décision, chaque étape reste lisible et sous le contrôle du médecin.</p>
          </Apparition>
          <Cascade className="grille g3">
            {ETAPES.map(([Icone, titre, texte], i) => (
              <motion.article key={titre} variants={elementCascade} className="carte carte-vivante etape">
                <span className="etape-numero">{i + 1}</span>
                <span className="icone-ronde"><Icone /></span>
                <h3>{titre}</h3>
                <p>{texte}</p>
              </motion.article>
            ))}
          </Cascade>
        </div>
      </section>

      {/* ===== Explication ===== */}
      <section className="bande bande-creme-2">
        <div className="conteneur explication">
          <Apparition className="tete-section" y={20}>
            <span className="surtitre">Comprendre chaque résultat</span>
            <h2>Un résultat qui <em>s’explique</em></h2>
            <p className="lead">
              Pour chaque analyse, Amal montre les mesures qui ont rapproché le résultat de « malin » et celles qui l’en ont éloigné.
              Le médecin voit le pourquoi, pas seulement le verdict.
            </p>
            <ul className="liste-coche">
              <li>Explication calculée avec SHAP, la méthode utilisée dans le projet</li>
              <li>Une version simple et sans jargon pour la patiente</li>
              <li>Une probabilité, jamais présentée comme une certitude</li>
            </ul>
          </Apparition>

          <Apparition className="carte carte-shap" delai={0.1}>
            <div className="shap-tete">
              <h3>Ce qui a pesé</h3>
              <span className="note-exemple">Exemple</span>
            </div>
            <div className="shap-barres">
              {FACTEURS.map(([nom, v], i) => (
                <div className="shap-ligne" key={nom}>
                  <span className="shap-nom">{nom}</span>
                  <span className="shap-piste">
                    <motion.i
                      className={v >= 0 ? "vers-malin" : "vers-benin"}
                      style={v >= 0 ? { left: "50%" } : { right: "50%" }}
                      initial={{ width: 0 }}
                      whileInView={{ width: `${Math.abs(v) * 50}%` }}
                      viewport={{ once: true }}
                      transition={{ delay: 0.2 + i * 0.1, duration: 0.8, ease: [0.22, 0.8, 0.24, 1] }}
                    />
                  </span>
                </div>
              ))}
            </div>
            <div className="shap-legende">
              <span><i className="vers-malin" /> rapproche de « malin »</span>
              <span><i className="vers-benin" /> rapproche de « bénin »</span>
            </div>
          </Apparition>
        </div>
      </section>

      {/* ===== Quatre espaces ===== */}
      <section className="bande">
        <div className="conteneur">
          <Apparition className="tete-section">
            <span className="surtitre">Pour qui</span>
            <h2>Quatre espaces, <em>chacun le sien</em></h2>
            <p className="lead">Chaque rôle n’accède qu’à son espace : c’est vérifié à chaque demande faite au serveur.</p>
          </Apparition>
          <Cascade className="grille g4">
            {ESPACES.map(([Icone, titre, texte]) => (
              <motion.article key={titre} variants={elementCascade} className="carte carte-vivante">
                <span className="icone-ronde"><Icone /></span>
                <h3>{titre}</h3>
                <p>{texte}</p>
              </motion.article>
            ))}
          </Cascade>
        </div>
      </section>

      {/* ===== Avertissement ===== */}
      <section className="bande-serree">
        <div className="conteneur">
          <Apparition className="avertissement">
            <Ruban taille={64} clair />
            <div>
              <h2>Un outil d’aide, <em>pas un diagnostic.</em></h2>
              <p>
                Les résultats d’Amal sont des estimations statistiques. Ils sont toujours relus et interprétés par un médecin,
                seul habilité à poser un diagnostic.
              </p>
            </div>
            <Link to="/projet" className="btn btn-clair">Lire les limites <Fleche /></Link>
          </Apparition>
        </div>
      </section>

      {/* ===== Appel final ===== */}
      <section className="bande">
        <Apparition className="conteneur appel">
          <h2>Commencez avec <em>Amal</em></h2>
          <p className="lead">Médecins, établissements et patientes suivies : créez votre accès en quelques minutes.</p>
          <div className="hero-actions centre-actions">
            <Link to="/inscription" className="btn btn-prune">Créer un compte <Fleche /></Link>
            <Link to="/contact" className="btn btn-contour">Nous écrire</Link>
          </div>
        </Apparition>
      </section>
    </Page>
  );
}
