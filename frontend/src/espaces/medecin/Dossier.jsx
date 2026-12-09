import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { appel } from "../../api";
import { useDonnees } from "../commun/useDonnees";
import { Chargement, Erreur, TetePage, Vide } from "../commun/Etats";
import { ANTECEDENTS, BRCA, DENSITES, date, dateHeure } from "../commun/format";
import FormulairePatiente from "./FormulairePatiente";
import { TableAnalyses } from "./TableauDeBord";
import { Crayon, Plus } from "./icones";

/** Relie le dossier au compte Amal de la patiente : elle verra alors ses résultats interprétés. */
function CompteRelie({ p, onChange }) {
  const [ouvert, setOuvert] = useState(false);
  const [email, setEmail] = useState(p.email || "");
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);

  const agir = async (chemin, corps, texte) => {
    setEnvoi(true);
    setErreur("");
    try {
      await appel(`/medecin/patientes/${p.id}/${chemin}`, { methode: "POST", corps });
      setOuvert(false);
      onChange(texte);
    } catch (e) {
      setErreur(e.champs?.email || e.message);
    } finally {
      setEnvoi(false);
    }
  };

  if (p.a_un_compte) {
    return (
      <span className="compte-relie">
        <span>Relié à <strong>{p.compte_email}</strong> · elle voit ses résultats interprétés</span>
        <button className="lien-bouton" disabled={envoi} onClick={() => agir("delier-compte", undefined, "Le dossier n’est plus relié à ce compte.")}>Délier</button>
      </span>
    );
  }
  if (!ouvert) {
    return (
      <span className="compte-relie">
        <span>Pas encore relié</span>
        <button className="lien-bouton" onClick={() => setOuvert(true)}>Relier à son compte</button>
      </span>
    );
  }
  return (
    <form className="compte-form" onSubmit={(e) => { e.preventDefault(); agir("lier-compte", { email }, "Dossier relié : la patiente est prévenue."); }}>
      <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="E-mail de son compte Amal" aria-label="E-mail du compte de la patiente" autoFocus />
      <button className="btn btn-plein btn-petit" disabled={envoi}>Relier</button>
      <button type="button" className="lien-bouton" onClick={() => setOuvert(false)}>Annuler</button>
      {erreur && <small className="erreur" role="alert">{erreur}</small>}
    </form>
  );
}

export default function Dossier() {
  const { id } = useParams();
  const { donnees: d, erreur, chargement, recharger } = useDonnees(`/medecin/patientes/${id}`);
  const [edition, setEdition] = useState(false);
  const [erreursEdition, setErreursEdition] = useState({});
  const [envoi, setEnvoi] = useState(false);
  const [note, setNote] = useState("");
  const [partagee, setPartagee] = useState(true);
  const [erreurNote, setErreurNote] = useState("");
  const [message, setMessage] = useState("");

  if (chargement && !d) return <Chargement />;
  if (erreur) return <Erreur erreur={erreur} recharger={recharger} />;
  const p = d.patiente;

  const enregistrer = async (f) => {
    setEnvoi(true);
    setErreursEdition({});
    try {
      const r = await appel(`/medecin/patientes/${id}`, { methode: "PATCH", corps: f });
      setEdition(false);
      setMessage(r.modifications ? `${r.modifications} modification${r.modifications > 1 ? "s" : ""} enregistrée${r.modifications > 1 ? "s" : ""} et tracée${r.modifications > 1 ? "s" : ""}.` : "Aucun changement.");
      recharger();
    } catch (e) {
      setErreursEdition(e.champs || {});
    } finally {
      setEnvoi(false);
    }
  };

  const ajouterNote = async (e) => {
    e.preventDefault();
    setErreurNote("");
    try {
      await appel(`/medecin/patientes/${id}/observations`, { methode: "POST", corps: { texte: note, partagee } });
      setNote("");
      recharger();
    } catch (err) {
      setErreurNote(err.champs?.texte || err.message);
    }
  };

  return (
    <>
      <TetePage
        surtitre={<Link to="/medecin/patientes" className="lien-retour">← Mes patientes</Link>}
        titre={p.nom}
        texte={`Dossier n° ${String(p.id).padStart(4, "0")}${p.age != null ? ` · ${p.age} ans` : ""} · ${p.nombre_analyses} analyse${p.nombre_analyses > 1 ? "s" : ""}`}
        actions={<Link to={`/medecin/analyse?patiente=${p.id}`} className="btn btn-plein"><Plus /> Nouvelle analyse</Link>}
      />

      <AnimatePresence>
        {message && (
          <motion.div className="bandeau bandeau-succes" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} onAnimationComplete={() => setTimeout(() => setMessage(""), 3500)}>
            {message}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grille-espace">
        <section className="carte">
          <div className="carte-tete">
            <h2>Informations</h2>
            {!edition && <button className="btn btn-contour btn-petit" onClick={() => setEdition(true)}><Crayon /> Modifier</button>}
          </div>
          {edition ? (
            <FormulairePatiente
              initial={{ nom: p.nom, date_naissance: p.date_naissance || "", email: p.email || "", telephone: p.telephone || "", antecedents: p.antecedents, brca: p.brca, densite: p.densite || "" }}
              erreurs={erreursEdition} envoi={envoi} onEnvoyer={enregistrer} onAnnuler={() => setEdition(false)} texteBouton="Enregistrer"
            />
          ) : (
            <dl className="fiche">
              <dt>Date de naissance</dt><dd>{p.date_naissance ? date(p.date_naissance) : "—"}</dd>
              <dt>E-mail</dt><dd>{p.email || "—"}</dd>
              <dt>Téléphone</dt><dd>{p.telephone || "—"}</dd>
              <dt>Antécédents familiaux</dt><dd>{ANTECEDENTS[p.antecedents]}</dd>
              <dt>Mutation BRCA</dt><dd>{BRCA[p.brca]}</dd>
              <dt>Densité mammaire</dt><dd>{p.densite ? DENSITES[p.densite] : "—"}</dd>
              <dt>Compte patiente</dt><dd><CompteRelie p={p} onChange={(texte) => { setMessage(texte); recharger(); }} /></dd>
            </dl>
          )}
        </section>

        <section className="carte">
          <div className="carte-tete"><h2>Observations</h2></div>
          <form className="formulaire" onSubmit={ajouterNote} noValidate>
            <div className={`champ ${erreurNote ? "invalide" : ""}`}>
              <label htmlFor="obs-texte">Nouvelle observation</label>
              <textarea id="obs-texte" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Examen clinique, imagerie, conduite à tenir…" />
              {erreurNote && <span className="erreur">{erreurNote}</span>}
            </div>
            <div className="ligne-entre">
              <label className="case"><input type="checkbox" checked={partagee} onChange={(e) => setPartagee(e.target.checked)} /><span>Visible par la patiente</span></label>
              <button className="btn btn-plein btn-petit" type="submit">Enregistrer</button>
            </div>
          </form>
          <ul className="fil">
            <AnimatePresence initial={false}>
              {d.observations.map((o) => (
                <motion.li key={o.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}>
                  <p>{o.texte}</p>
                  <small>{o.auteur} · {dateHeure(o.cree_le)} · {o.partagee ? "visible par la patiente" : "non partagée"}</small>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </section>
      </div>

      <section className="carte">
        <div className="carte-tete">
          <h2>Analyses</h2>
          {d.analyses.length >= 2 && (
            <div className="rangee-boutons">
              <Link to={`/medecin/historique?patiente=${p.id}`} className="lien-prune">Historique</Link>
              <Link to={`/medecin/comparaison?a=${d.analyses[1].id}&b=${d.analyses[0].id}`} className="btn btn-contour btn-petit">Comparer les deux dernières</Link>
            </div>
          )}
        </div>
        {d.analyses.length ? <TableAnalyses analyses={d.analyses} avecPatiente={false} /> : (
          <Vide titre="Aucune analyse" texte="Lancez la première classification pour cette patiente." action={<Link to={`/medecin/analyse?patiente=${p.id}`} className="btn btn-plein btn-petit">Nouvelle analyse</Link>} />
        )}
      </section>

      {d.modifications.length > 0 && (
        <section className="carte">
          <div className="carte-tete"><h2>Modifications tracées</h2></div>
          <div className="tableau-defile">
            <table className="tableau">
              <thead><tr><th>Date</th><th>Auteur</th><th>Champ</th><th>Avant</th><th>Après</th></tr></thead>
              <tbody>
                {d.modifications.map((m, i) => (
                  <tr key={i}><td>{dateHeure(m.le)}</td><td>{m.auteur}</td><td>{m.champ}</td><td className="texte-doux">{m.avant ?? "—"}</td><td>{m.apres ?? "—"}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
