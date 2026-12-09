import { useState } from "react";
import { motion } from "framer-motion";
import { useDonnees } from "../commun/useDonnees";
import { Chargement, Erreur, TetePage } from "../commun/Etats";
import { p100 } from "./VueEnsemble";

const COLONNES = [
  ["rappel", "Rappel"], ["specificite", "Spécificité"], ["precision", "Précision"], ["f2", "F2"], ["auc", "AUC"],
  ["faux_negatifs", "FN"], ["faux_positifs", "FP"], ["f2_cv", "F2 (val. croisée)"],
];
const ENTIERS = new Set(["faux_negatifs", "faux_positifs"]);

export default function ComparaisonModeles() {
  const { donnees, erreur, chargement, recharger } = useDonnees("/admin-ml/metriques");
  const [tri, setTri] = useState("f2_cv");
  if (chargement) return <Chargement />;
  if (erreur) return <Erreur erreur={erreur} recharger={recharger} />;
  const m = donnees.metriques;
  const lignes = [...m.comparaison].sort((a, b) => {
    const croissant = ENTIERS.has(tri);
    const va = a[tri] ?? (croissant ? Infinity : -Infinity), vb = b[tri] ?? (croissant ? Infinity : -Infinity);
    return croissant ? va - vb : vb - va;
  });
  const meilleurs = Object.fromEntries(COLONNES.map(([c]) => {
    const vals = m.comparaison.map((l) => l[c]).filter((v) => v != null);
    return [c, ENTIERS.has(c) ? Math.min(...vals) : Math.max(...vals)];
  }));
  const bas = Math.min(0.8, ...m.comparaison.map((l) => l.rappel ?? 1));

  return (
    <>
      <TetePage surtitre="Section 7 du notebook" titre={<>Comparaison des <em>modèles</em></>}
        texte="Tous les modèles évalués sur le même protocole (70 / 30 stratifié, validation croisée à 10 plis). Le modèle retenu est choisi sur le F2 en validation croisée, pas sur le test, puis son seuil est abaissé pour atteindre un rappel de 98 %." />

      <section className="carte">
        <div className="carte-tete"><h2>Rappel et AUC sur le test (seuil 0,5)</h2></div>
        <div className="barres-modeles">
          {lignes.map((l, i) => (
            <div key={l.modele} className={`barre-modele ${l.modele === m.modele ? "retenu" : ""}`}>
              <span className="nom">{l.modele}{l.modele === m.modele && <em> · retenu</em>}<small>{l.membre}</small></span>
              {[["rappel", "var(--prune)"], ["auc", "var(--nuit-2)"]].map(([c, couleur]) => (
                <span key={c} className="piste" title={`${c === "auc" ? "AUC" : "Rappel"} : ${p100(l[c])}`}>
                  <motion.i style={{ background: couleur }} initial={{ width: 0 }} animate={{ width: `${Math.max(((l[c] ?? 0) - bas) / (1 - bas), 0) * 100}%` }} transition={{ delay: 0.1 + i * 0.05, duration: 0.7 }} />
                  <b>{p100(l[c])}</b>
                </span>
              ))}
            </div>
          ))}
        </div>
        <ul className="legende"><li><i style={{ background: "var(--prune)" }} />Rappel</li><li><i style={{ background: "var(--nuit-2)" }} />AUC</li><li className="texte-doux">axe à partir de {p100(bas, 0)}</li></ul>
      </section>

      <section className="carte">
        <div className="carte-tete"><h2>Tableau complet</h2><span className="texte-doux">Cliquez un en-tête pour trier</span></div>
        <div className="tableau-defile">
          <table className="tableau tableau-comparaison">
            <thead>
              <tr>
                <th>Modèle</th>
                {COLONNES.map(([c, nom]) => (
                  <th key={c} aria-sort={tri === c ? "descending" : "none"}>
                    <button className={`tri ${tri === c ? "actif" : ""}`} onClick={() => setTri(c)}>{nom}</button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lignes.map((l) => (
                <tr key={l.modele} className={l.modele === m.modele ? "ligne-retenue" : ""}>
                  <td><strong>{l.modele}</strong><br /><small className="texte-doux">{l.membre}</small></td>
                  {COLONNES.map(([c]) => (
                    <td key={c} className={`num ${l[c] != null && l[c] === meilleurs[c] ? "meilleur" : ""}`}>
                      {l[c] == null ? "—" : ENTIERS.has(c) ? l[c] : p100(l[c])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="texte-doux">FN : cancers non repérés · FP : fausses alertes. En gras : la meilleure valeur de chaque colonne.</p>
      </section>
    </>
  );
}
