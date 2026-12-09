import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { appel, telecharger } from "../../api";
import { useDonnees } from "../commun/useDonnees";
import { Chargement, Erreur, TetePage } from "../commun/Etats";
import { BarresShap, Jauge, PastilleClasse, PastilleStatut } from "../commun/Visuels";
import { CLASSE, MESURES, STATS, dateHeure, nombre, pct } from "../commun/format";
import { Plus, Telecharger } from "./icones";

const DIAGNOSTICS = [["benin", "Bénin"], ["malin", "Malin"], ["indetermine", "Indéterminé"]];

function Decision({ analyse, onFaite }) {
  const [diagnostic, setDiagnostic] = useState(analyse.classe);
  const [texte, setTexte] = useState("");
  const [erreurs, setErreurs] = useState({});
  const [envoi, setEnvoi] = useState(false);

  const decider = async (statut) => {
    setEnvoi(true);
    setErreurs({});
    try {
      const d = await appel(`/medecin/analyses/${analyse.id}/decision`, { methode: "POST", corps: { statut, diagnostic_retenu: diagnostic, interpretation: texte } });
      onFaite(d.analyse);
    } catch (err) {
      setErreurs(err.champs || { interpretation: err.message });
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <div className="formulaire">
      <div className="champ">
        <span className="libelle">Diagnostic retenu</span>
        <div className="segments" role="radiogroup" aria-label="Diagnostic retenu">
          {DIAGNOSTICS.map(([v, t]) => (
            <button key={v} type="button" role="radio" aria-checked={diagnostic === v} className="segment" onClick={() => setDiagnostic(v)}>
              {diagnostic === v && <motion.span layoutId="segment-fond" className="segment-fond" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
              <span>{t}</span>
            </button>
          ))}
        </div>
      </div>
      <div className={`champ ${erreurs.interpretation ? "invalide" : ""}`}>
        <label htmlFor="de-texte">Votre interprétation</label>
        <textarea id="de-texte" rows={4} value={texte} onChange={(e) => setTexte(e.target.value)} placeholder="Examens complémentaires, BI-RADS retenu, conduite à tenir…" />
        {erreurs.interpretation && <span className="erreur">{erreurs.interpretation}</span>}
      </div>
      <div className="rangee-boutons">
        <button className="btn btn-plein" disabled={envoi} onClick={() => decider("validee")}>Valider le résultat</button>
        <button className="btn btn-contour" disabled={envoi} onClick={() => decider("contestee")}>Contester</button>
      </div>
    </div>
  );
}

function BoutonRapport({ analyse }) {
  const [etat, setEtat] = useState(null); // null | "en_cours" | message d'erreur
  const generer = async () => {
    setEtat("en_cours");
    try {
      await telecharger(`/medecin/analyses/${analyse.id}/rapport.pdf`, `amal-analyse-${analyse.id}.pdf`);
      setEtat(null);
    } catch (e) {
      setEtat(e.message);
    }
  };
  return (
    <span className="bouton-rapport">
      <button className="btn btn-plein" onClick={generer} disabled={etat === "en_cours"}>
        <Telecharger /> {etat === "en_cours" ? "Génération…" : "Rapport PDF"}
      </button>
      {etat && etat !== "en_cours" && <small className="erreur" role="alert">{etat}</small>}
    </span>
  );
}

export default function Resultat() {
  const { id } = useParams();
  const { donnees, erreur, chargement, recharger } = useDonnees(`/medecin/analyses/${id}`);
  const [maj, setMaj] = useState(null);

  if (chargement && !donnees) return <Chargement texte="Chargement du résultat…" />;
  if (erreur) return <Erreur erreur={erreur} recharger={recharger} />;
  const a = maj || donnees.analyse;
  const malin = a.classe === "malin";

  return (
    <>
      <TetePage
        surtitre={<Link to={`/medecin/patientes/${a.patiente.id}`} className="lien-retour">← Dossier de {a.patiente.nom}</Link>}
        titre={<>Résultat de la <em>classification</em></>}
        texte={`Analyse n° ${a.id} · ${dateHeure(a.cree_le)} · ${{ csv: "mesures importées d’un CSV", pdf: "mesures lues dans un compte rendu PDF", image: "mesures lues sur une photo (OCR)" }[a.source] || "mesures saisies"}`}
        actions={<><BoutonRapport analyse={a} /><Link to={`/medecin/analyse?patiente=${a.patiente.id}`} className="btn btn-contour"><Plus /> Nouvelle analyse</Link></>}
      />

      <section className="carte resultat-hero">
        <Jauge p={a.probabilite} seuil={a.seuil} />
        <div className="resultat-texte">
          <div className="rangee-boutons"><PastilleClasse classe={a.classe} /><PastilleStatut statut={a.statut} /></div>
          <motion.h2 className={`verdict ${malin ? "verdict-malin" : "verdict-benin"}`} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.4 }}>
            {malin ? "Suspicion de malignité" : "Probablement bénin"}
          </motion.h2>
          <div className="repartition">
            <div className="repartition-barre" role="img" aria-label={`Bénin ${pct(1 - a.probabilite)}, malin ${pct(a.probabilite)}`}>
              <motion.i style={{ background: "var(--vert)" }} initial={{ width: 0 }} animate={{ width: `${(1 - a.probabilite) * 100}%` }} transition={{ duration: 1 }} />
              <motion.i style={{ background: "var(--rouge)" }} initial={{ width: 0 }} animate={{ width: `${a.probabilite * 100}%` }} transition={{ duration: 1, delay: 0.2 }} />
            </div>
            <div className="repartition-legende"><span>Bénin <strong>{pct(1 - a.probabilite)}</strong></span><span>Malin <strong>{pct(a.probabilite)}</strong></span></div>
          </div>
          <p className="texte-doux">
            Le seuil de décision est {pct(a.seuil, 0)} : il a été réglé pour repérer au moins 98 % des cancers.
            Ces probabilités sont une estimation statistique, pas une certitude médicale.
          </p>
          <p className="note-exemple">Modèle : {a.modele}</p>
        </div>
      </section>

      <div className="grille-espace">
        <section className="carte">
          <div className="carte-tete">
            <div>
              <h2>Explication de la prédiction (SHAP)</h2>
              <p className="texte-doux">Les caractéristiques qui ont le plus rapproché ce résultat de « malin » ou de « bénin ».</p>
            </div>
          </div>
          <BarresShap contributions={a.explication.contributions} />
        </section>

        <section className="carte">
          <div className="carte-tete"><h2>Votre décision</h2></div>
          <AnimatePresence mode="wait">
            {a.statut === "en_attente" ? (
              <motion.div key="form" exit={{ opacity: 0 }}>
                <Decision analyse={a} onFaite={setMaj} />
              </motion.div>
            ) : (
              <motion.div key="fait" className="decision-faite" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
                <dl className="fiche">
                  <dt>Statut</dt><dd><PastilleStatut statut={a.statut} /></dd>
                  <dt>Diagnostic retenu</dt><dd>{CLASSE[a.diagnostic_retenu]}</dd>
                  <dt>Par</dt><dd>{a.medecin}, le {dateHeure(a.decide_le)}</dd>
                </dl>
                <blockquote className="interpretation">{a.interpretation}</blockquote>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      </div>

      <section className="carte">
        <details className="details-mesures">
          <summary>Les 30 mesures utilisées</summary>
          <div className="tableau-defile">
            <table className="tableau tableau-mesures lecture">
              <thead><tr><th>Mesure</th>{STATS.map(([s, t]) => <th key={s}>{t}</th>)}</tr></thead>
              <tbody>
                {MESURES.map(([m, nom]) => (
                  <tr key={m}><th scope="row">{nom}</th>{STATS.map(([s]) => <td key={s} className="num">{nombre(a.mesures[`${m}_${s}`])}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <p className="disclaimer-espace">Amal est un outil d’aide à la décision. Ce résultat ne constitue pas un diagnostic.</p>
    </>
  );
}
