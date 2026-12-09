import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { useDonnees } from "../commun/useDonnees";
import { Chargement, Erreur, TetePage } from "../commun/Etats";
import { Jauge, PastilleClasse, PastilleStatut } from "../commun/Visuels";
import { COLONNES, dateHeure, libelle, nombre, pct } from "../commun/format";

function Colonne({ a, titre, delai }) {
  return (
    <motion.section className="carte comparaison-colonne" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: delai }}>
      <span className="surtitre">{titre}</span>
      <h2>{dateHeure(a.cree_le)}</h2>
      <Jauge p={a.probabilite} seuil={a.seuil} />
      <div className="rangee-boutons"><PastilleClasse classe={a.classe} /><PastilleStatut statut={a.statut} /></div>
      <p className="texte-doux">Modèle : {a.modele}</p>
      <Link to={`/medecin/analyses/${a.id}`} className="lien-prune">Voir l’analyse n° {a.id}</Link>
    </motion.section>
  );
}

export default function Comparaison() {
  const [params] = useSearchParams();
  const { donnees: d, erreur, chargement } = useDonnees(`/medecin/comparaison?a=${params.get("a")}&b=${params.get("b")}`);
  const [tout, setTout] = useState(false);

  if (chargement) return <Chargement texte="Préparation de la comparaison…" />;
  if (erreur) return <Erreur erreur={erreur} />;
  const { avant, apres } = d;
  const ecart = apres.probabilite - avant.probabilite;

  // Variation de chaque mesure, triée de la plus forte à la plus faible
  const variations = COLONNES.map((c) => {
    const x = avant.mesures[c], y = apres.mesures[c];
    const relative = x === 0 ? (y === 0 ? 0 : 1) : (y - x) / Math.abs(x);
    return { c, x, y, relative };
  }).sort((u, v) => Math.abs(v.relative) - Math.abs(u.relative));
  const maxRel = Math.max(...variations.map((v) => Math.abs(v.relative)), 0.0001);
  const affichees = tout ? variations : variations.slice(0, 10);

  const tendance = Math.abs(ecart) < 0.02 ? "stable" : ecart > 0 ? "hausse" : "baisse";
  const phrase = {
    stable: "La probabilité de malignité est restée stable entre les deux analyses.",
    hausse: `La probabilité de malignité a augmenté de ${Math.abs(ecart * 100).toFixed(1).replace(".", ",")} points.`,
    baisse: `La probabilité de malignité a diminué de ${Math.abs(ecart * 100).toFixed(1).replace(".", ",")} points.`,
  }[tendance];

  return (
    <>
      <TetePage
        surtitre={<Link to={`/medecin/patientes/${avant.patiente.id}`} className="lien-retour">← Dossier de {avant.patiente.nom}</Link>}
        titre={<>Comparer deux <em>analyses</em></>}
        texte={`${avant.patiente.nom} · de la plus ancienne à la plus récente.`}
      />

      <div className="comparaison">
        <Colonne a={avant} titre="Avant" delai={0.05} />
        <motion.div className={`comparaison-fleche tendance-${tendance}`} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.35, type: "spring" }}>
          <strong>{ecart >= 0 ? "+" : "−"}{Math.abs(ecart * 100).toFixed(1).replace(".", ",")}</strong>
          <span>points</span>
        </motion.div>
        <Colonne a={apres} titre="Après" delai={0.15} />
      </div>

      <section className={`carte bilan-comparaison tendance-${tendance}`}>
        <p><strong>{phrase}</strong> {avant.classe !== apres.classe
          ? <>Le résultat est passé de <b>{avant.classe === "malin" ? "malin" : "bénin"}</b> à <b>{apres.classe === "malin" ? "malin" : "bénin"}</b>.</>
          : <>Le résultat reste <b>{apres.classe === "malin" ? "malin" : "bénin"}</b> ({pct(avant.probabilite)} puis {pct(apres.probabilite)}).</>}
        </p>
      </section>

      <section className="carte">
        <div className="carte-tete">
          <div>
            <h2>Mesures qui ont le plus changé</h2>
            <p className="texte-doux">Écart relatif entre les deux cytoponctions.</p>
          </div>
        </div>
        <div className="tableau-defile">
          <table className="tableau">
            <thead><tr><th>Mesure</th><th className="droite">Avant</th><th className="droite">Après</th><th>Variation</th></tr></thead>
            <tbody>
              {affichees.map((v, i) => (
                <tr key={v.c}>
                  <td>{libelle(v.c)}</td>
                  <td className="droite num">{nombre(v.x)}</td>
                  <td className="droite num">{nombre(v.y)}</td>
                  <td>
                    <span className="variation">
                      <span className="variation-piste">
                        <motion.i className={v.relative >= 0 ? "variation-hausse" : "variation-baisse"}
                          initial={{ width: 0 }} animate={{ width: `${(Math.abs(v.relative) / maxRel) * 50}%` }} transition={{ delay: 0.1 + i * 0.03, duration: 0.6 }} />
                      </span>
                      <span className="num">{v.relative >= 0 ? "+" : "−"}{Math.abs(v.relative * 100).toFixed(0)} %</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button className="lien-bouton" onClick={() => setTout(!tout)}>{tout ? "Afficher les 10 premières" : "Afficher les 30 mesures"}</button>
      </section>
    </>
  );
}
