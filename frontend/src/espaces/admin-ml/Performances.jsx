import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useDonnees } from "../commun/useDonnees";
import { Chargement, Erreur, TetePage } from "../commun/Etats";
import { Courbe, CourbesSeuil } from "./Graphiques";
import { p100 } from "./VueEnsemble";
import { dateHeure } from "../commun/format";

const SERIES = [
  { cle: "rappel", nom: "Rappel", couleur: "var(--prune)" },
  { cle: "specificite", nom: "Spécificité", couleur: "var(--nuit-2)" },
  { cle: "precision", nom: "Précision", couleur: "var(--or, #C29A4B)" },
];
const virgule = (s) => s.toFixed(2).replace(".", ",");

export default function Performances() {
  const { donnees, erreur, chargement, recharger } = useDonnees("/admin-ml/metriques");
  const m = donnees?.metriques;
  const [choisi, setChoisi] = useState(null);
  const seuil = choisi ?? m?.seuil ?? 0.5;
  const ligne = useMemo(() => m && m.seuils.reduce((a, b) => (Math.abs(b.seuil - seuil) < Math.abs(a.seuil - seuil) ? b : a)), [m, seuil]);

  if (chargement) return <Chargement />;
  if (erreur) return <Erreur erreur={erreur} recharger={recharger} />;

  const n = m.donnees.n_test, malins = m.donnees.malins_test;
  const matrice = { vp: malins - ligne.faux_negatifs, fn: ligne.faux_negatifs, fp: ligne.faux_positifs, vn: n - malins - ligne.faux_positifs };
  const sousObjectif = ligne.rappel < 0.98;
  // point de la courbe ROC correspondant au seuil choisi
  const pointRoc = [1 - ligne.specificite, ligne.rappel];

  return (
    <>
      <TetePage surtitre="Résultats du notebook" titre={<>Performances du <em>modèle</em></>}
        texte={`${m.modele} · jeu de test de ${n} cas (${malins} malins) · exporté le ${dateHeure(m.genere_le)}`} />
      {m.note && <p className="note-exemple">{m.note}</p>}

      <section className="carte explorateur-seuil">
        <div className="carte-tete">
          <h2>Explorer le seuil de décision</h2>
          {choisi != null && Math.abs(choisi - m.seuil) > 0.001 && <button className="lien-bouton" onClick={() => setChoisi(null)}>Revenir au seuil retenu ({virgule(m.seuil)})</button>}
        </div>
        <p className="texte-doux">Simulation sur le jeu de test : déplacer le curseur ne change pas le modèle en service.</p>
        <div className="curseur-seuil">
          <input type="range" min="0.01" max="0.99" step="0.01" value={seuil} onChange={(e) => setChoisi(Number(e.target.value))} aria-label="Seuil de décision" />
          <output className={sousObjectif ? "texte-alerte" : ""}>{virgule(ligne.seuil)}</output>
        </div>
        <div className="grille-seuil">
          <div>
            <CourbesSeuil seuils={m.seuils} series={SERIES} choisi={ligne.seuil} retenu={m.seuil} />
            <ul className="legende">
              {SERIES.map((s) => <li key={s.cle}><i style={{ background: s.couleur }} />{s.nom}</li>)}
              <li><i className="legende-pointille" />Seuil retenu</li>
            </ul>
          </div>
          <div className="resultat-seuil">
            <div className="matrice" role="table" aria-label="Matrice de confusion">
              <span />
              <span className="matrice-tete">Prédit bénin</span>
              <span className="matrice-tete">Prédit malin</span>
              <span className="matrice-tete lateral">Bénin réel</span>
              <Case v={matrice.vn} type="bon" titre="vrais négatifs" />
              <Case v={matrice.fp} type="moyen" titre="faux positifs" />
              <span className="matrice-tete lateral">Malin réel</span>
              <Case v={matrice.fn} type="grave" titre="faux négatifs" />
              <Case v={matrice.vp} type="bon" titre="vrais positifs" />
            </div>
            <dl className="fiche">
              <dt>Rappel</dt><dd className={sousObjectif ? "texte-alerte" : ""}>{p100(ligne.rappel)}</dd>
              <dt>Spécificité</dt><dd>{p100(ligne.specificite)}</dd>
              <dt>Précision</dt><dd>{p100(ligne.precision)}</dd>
              <dt>Exactitude</dt><dd>{p100(ligne.accuracy)}</dd>
            </dl>
            {sousObjectif && <p className="bandeau bandeau-alerte">À ce seuil, {ligne.faux_negatifs} cancer{ligne.faux_negatifs > 1 ? "s" : ""} sur {malins} ne serai{ligne.faux_negatifs > 1 ? "ent" : "t"} pas repéré{ligne.faux_negatifs > 1 ? "s" : ""} : sous l’objectif de 98 %.</p>}
          </div>
        </div>
      </section>

      <div className="grille-espace egale">
        <section className="carte">
          <div className="carte-tete"><h2>Courbe ROC</h2><span className="pastille-info">AUC {p100(m.test.seuil_retenu.auc)}</span></div>
          <Courbe x={m.roc.fpr} y={m.roc.tpr} titreX="1 − spécificité" titreY="Rappel" diagonale aire point={pointRoc} etiquette={`seuil ${virgule(ligne.seuil)}`} />
        </section>
        <section className="carte">
          <div className="carte-tete"><h2>Précision – rappel</h2></div>
          <Courbe x={m.pr.rappel} y={m.pr.precision} titreX="Rappel" titreY="Précision" couleur="var(--nuit-2)" point={[ligne.rappel, ligne.precision]} etiquette={`seuil ${virgule(ligne.seuil)}`} />
        </section>
      </div>

      <section className="carte">
        <div className="carte-tete"><h2>Seuil 0,5 contre seuil retenu</h2></div>
        <div className="tableau-defile">
          <table className="tableau">
            <thead><tr><th>Seuil</th><th>Rappel</th><th>Spécificité</th><th>Précision</th><th>Exactitude</th><th>Faux négatifs</th><th>Faux positifs</th></tr></thead>
            <tbody>
              {[["0,5 (par défaut)", m.test.seuil_defaut], [`${virgule(m.seuil)} (retenu)`, m.test.seuil_retenu]].map(([nom, l]) => (
                <tr key={nom}>
                  <td><strong>{nom}</strong></td>
                  <td className="num">{p100(l.rappel)}</td><td className="num">{p100(l.specificite)}</td><td className="num">{p100(l.precision)}</td>
                  <td className="num">{p100(l.accuracy)}</td><td className="num">{l.faux_negatifs}</td><td className="num">{l.faux_positifs}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {m.intervalles && <p className="texte-doux">Intervalles de confiance à 95 % (bootstrap, 1000 tirages) : rappel {p100(m.intervalles.rappel[0])} – {p100(m.intervalles.rappel[1])}, AUC {p100(m.intervalles.auc[0])} – {p100(m.intervalles.auc[1])}.</p>}
      </section>
    </>
  );
}

function Case({ v, type, titre }) {
  return (
    <motion.span className={`matrice-case ${type}`} key={`${titre}-${v}`} initial={{ scale: 0.9, opacity: 0.6 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 400, damping: 22 }}>
      <strong>{v}</strong><small>{titre}</small>
    </motion.span>
  );
}
