import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { useDonnees } from "../commun/useDonnees";
import { Chargement, Erreur, TetePage, Vide } from "../commun/Etats";
import { CLASSE, dateHeure, libelle } from "../commun/format";
import { Histogramme } from "./Graphiques";
import { p100 } from "./VueEnsemble";

const PERIODES = [[30, "30 jours"], [90, "90 jours"], [365, "12 mois"]];
const niveau = (z) => (Math.abs(z) >= 1 ? "fort" : Math.abs(z) >= 0.5 ? "moyen" : "faible");

export default function Surveillance() {
  const [jours, setJours] = useState(90);
  const { donnees: s, erreur, chargement, recharger } = useDonnees(`/admin-ml/surveillance?jours=${jours}`);
  if (chargement && !s) return <Chargement />;
  if (erreur) return <Erreur erreur={erreur} recharger={recharger} />;

  const caseSeuil = s.seuil != null ? Math.min(Math.floor(s.seuil * 10), 9) : null;
  const etiquettesJours = s.volume.map((v, i) => (i % 5 === 0 || i === 29 ? v.jour.slice(8, 10) + "/" + v.jour.slice(5, 7) : ""));
  const maxImportance = Math.max(...s.importance.map((l) => l.moyenne), 1e-9);
  const decalage = s.part_maligne != null ? s.part_maligne - s.prevalence_entrainement : null;

  return (
    <>
      <TetePage surtitre="En production" titre={<>Surveillance du <em>modèle</em></>}
        texte="Ce que le modèle reçoit et répond dans la vraie vie, comparé aux données sur lesquelles il a été entraîné."
        actions={
          <div className="segments" role="tablist" aria-label="Période">
            {PERIODES.map(([j, nom]) => (
              <button key={j} role="tab" aria-selected={jours === j} className="segment" onClick={() => setJours(j)}>
                {jours === j && <motion.span layoutId="periode-surveillance" className="segment-fond" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                {nom}
              </button>
            ))}
          </div>
        } />

      {s.total === 0 ? <Vide titre="Aucune prédiction" texte="Aucune analyse sur cette période." /> : (
        <>
          <div className="grille g4 indicateurs">
            <div className="indicateur"><span>Prédictions</span><strong>{s.total}</strong><small>sur {jours} jours</small></div>
            <div className="indicateur"><span>Part classée maligne</span><strong>{p100(s.part_maligne, 0)}</strong>
              <small className={Math.abs(decalage) > 0.15 ? "texte-alerte" : ""}>{p100(s.prevalence_entrainement, 0)} à l’entraînement</small></div>
            <div className="indicateur"><span>Zone grise</span><strong>{s.zone_grise}</strong><small>probabilité à ± 10 points du seuil</small></div>
            <div className={`indicateur ${s.desaccords.length ? "indicateur-alerte" : ""}`}><span>Désaccords médecin</span><strong>{s.desaccords.length}</strong>
              <small>{s.desaccords.filter((d) => d.type === "faux_negatif").length} faux négatif(s) possible(s)</small></div>
          </div>

          <div className="grille-espace egale">
            <section className="carte">
              <div className="carte-tete"><h2>Prédictions par jour</h2><span className="texte-doux">30 derniers jours</span></div>
              <Histogramme valeurs={s.volume.map((v) => v.n)} etiquettes={etiquettesJours} hauteur={160} />
            </section>
            <section className="carte">
              <div className="carte-tete"><h2>Probabilités de malignité</h2>{s.seuil != null && <span className="pastille-info">seuil {s.seuil.toFixed(2).replace(".", ",")}</span>}</div>
              <Histogramme valeurs={s.histogramme} etiquettes={s.histogramme.map((_, i) => `${i * 10}`)} marque={caseSeuil} hauteur={160}
                couleur={(i) => (caseSeuil != null && i > caseSeuil ? "var(--prune)" : i === caseSeuil ? "var(--prune-2)" : "var(--nuit-2)")} />
              <p className="texte-doux">Tranches de 10 points (0 à 100 %). En prune : au-dessus du seuil, classé malin ; la tranche en gras contient le seuil. Beaucoup de cas près du seuil signalent un modèle hésitant.</p>
            </section>
          </div>

          <div className="grille-espace egale">
            <section className="carte">
              <div className="carte-tete"><h2>Dérive des mesures</h2></div>
              <p className="texte-doux">Écart entre la moyenne reçue et celle du jeu d’entraînement, en écarts-types. Au-delà de 1, les données ne ressemblent plus à celles du notebook.</p>
              <ul className="liste-derive">
                {s.derive.slice(0, 8).map((l, i) => (
                  <li key={l.colonne}>
                    <span className="nom">{libelle(l.colonne)}{l.hors_plage > 0 && <small className="texte-alerte"> · {p100(l.hors_plage, 0)} hors plage</small>}</span>
                    <span className="piste-derive">
                      <i className="axe" />
                      <motion.i className={`barre ${niveau(l.ecart_z)}`} initial={{ width: 0 }}
                        animate={{ width: `${Math.min(Math.abs(l.ecart_z), 2) * 25}%`, [l.ecart_z < 0 ? "right" : "left"]: "50%" }} transition={{ delay: i * 0.04, duration: 0.6 }} />
                    </span>
                    <b className="num">{l.ecart_z > 0 ? "+" : ""}{l.ecart_z.toFixed(2).replace(".", ",")}</b>
                  </li>
                ))}
              </ul>
            </section>
            <section className="carte">
              <div className="carte-tete"><h2>Mesures les plus influentes</h2></div>
              <p className="texte-doux">Moyenne des contributions SHAP (en valeur absolue) sur les analyses reçues.</p>
              <ul className="liste-importance">
                {s.importance.map((l, i) => (
                  <li key={l.colonne}>
                    <span className="nom">{libelle(l.colonne)}</span>
                    <span className="piste"><motion.i initial={{ width: 0 }} animate={{ width: `${(l.moyenne / maxImportance) * 100}%` }} transition={{ delay: i * 0.04, duration: 0.6 }} /></span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <section className="carte">
            <div className="carte-tete"><h2>Désaccords avec les médecins</h2><Link to="/admin-ml/predictions?desaccord=1" className="lien-prune">Voir dans le journal</Link></div>
            {s.desaccords.length === 0 ? <p className="texte-doux">Aucun désaccord sur la période : les médecins ont retenu la même conclusion que l’outil.</p> : (
              <div className="tableau-defile">
                <table className="tableau">
                  <thead><tr><th>N°</th><th>Date</th><th>Dossier</th><th>Probabilité</th><th>Outil</th><th>Médecin</th><th>Type</th></tr></thead>
                  <tbody>
                    {s.desaccords.map((d) => (
                      <tr key={d.id}>
                        <td className="num">{d.id}</td><td>{dateHeure(d.date)}</td>
                        <td className="code-dossier">n° {String(d.dossier).padStart(4, "0")}</td>
                        <td className="num">{p100(d.probabilite)} <small className="texte-doux">/ {d.seuil.toFixed(2).replace(".", ",")}</small></td>
                        <td>{CLASSE[d.classe]}</td><td>{CLASSE[d.diagnostic_retenu]}</td>
                        <td>{d.type === "faux_negatif" ? <span className="pastille pastille-erreur">Faux négatif possible</span> : <span className="pastille">Fausse alerte</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {s.par_modele.length > 1 && (
            <section className="carte">
              <div className="carte-tete"><h2>Par modèle</h2></div>
              <table className="tableau">
                <thead><tr><th>Modèle</th><th>Prédictions</th><th>Décisions</th><th>Accord médecin</th></tr></thead>
                <tbody>{s.par_modele.map((l) => <tr key={l.modele}><td>{l.modele}</td><td className="num">{l.n}</td><td className="num">{l.decisions}</td><td className="num">{l.decisions ? p100(l.accords / l.decisions, 0) : "—"}</td></tr>)}</tbody>
              </table>
            </section>
          )}
        </>
      )}
    </>
  );
}
