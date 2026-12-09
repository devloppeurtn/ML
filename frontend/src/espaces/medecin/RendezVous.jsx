import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { appel } from "../../api";
import { useDonnees } from "../commun/useDonnees";
import { Chargement, Erreur, TetePage, Vide } from "../commun/Etats";
import { Coche, Croix, Plus } from "./icones";

const STATUT_RDV = { demande: ["Demande", "p-attente"], confirme: ["Confirmé", "p-benin"], refuse: ["Refusé", "p-malin"], annule: ["Annulé", "p-neutre"] };

function Quand({ iso }) {
  const d = new Date(iso);
  return (
    <span className="rdv-date">
      <strong>{d.toLocaleDateString("fr-FR", { day: "numeric" })}</strong>
      <small>{d.toLocaleDateString("fr-FR", { month: "short" })}</small>
    </span>
  );
}

const heure = (iso) => new Date(iso).toLocaleString("fr-FR", { weekday: "long", hour: "2-digit", minute: "2-digit" });

function Demande({ r, onTraite }) {
  const [refus, setRefus] = useState(false);
  const [message, setMessage] = useState("");
  const [erreur, setErreur] = useState(null);
  const [envoi, setEnvoi] = useState(false);

  const repondre = async (decision) => {
    setEnvoi(true);
    setErreur(null);
    try {
      await appel(`/medecin/rendez-vous/${r.id}/reponse`, { methode: "POST", corps: { decision, message } });
      onTraite();
    } catch (e) {
      setErreur(e.champs.message || e.message);
      setEnvoi(false);
    }
  };

  return (
    <motion.li layout className="rdv rdv-demande" exit={{ opacity: 0, x: 30 }}>
      <Quand iso={r.date_heure} />
      <div className="rdv-texte">
        <strong>{r.patiente.nom}</strong>
        <span>{heure(r.date_heure)} · {r.motif}</span>
        <AnimatePresence>
          {refus && (
            <motion.div className="champ" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
              <label htmlFor={`refus-${r.id}`}>Message pour la patiente</label>
              <textarea id={`refus-${r.id}`} rows={2} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Par exemple : créneau complet, je vous propose jeudi à 10 h." />
            </motion.div>
          )}
        </AnimatePresence>
        {erreur && <p className="erreur" role="alert">{erreur}</p>}
      </div>
      <div className="rangee-boutons">
        {refus ? (
          <>
            <button className="lien-bouton" onClick={() => setRefus(false)} disabled={envoi}>Annuler</button>
            <button className="btn btn-contour btn-petit" onClick={() => repondre("refuser")} disabled={envoi}>Envoyer le refus</button>
          </>
        ) : (
          <>
            <button className="btn btn-contour btn-petit" onClick={() => setRefus(true)} disabled={envoi}><Croix /> Refuser</button>
            <button className="btn btn-plein btn-petit" onClick={() => repondre("confirmer")} disabled={envoi}><Coche /> Confirmer</button>
          </>
        )}
      </div>
    </motion.li>
  );
}

function Nouveau({ onCree, onAnnuler }) {
  const { donnees } = useDonnees("/medecin/patientes");
  const [v, setV] = useState({ patiente_id: "", date_heure: "", motif: "" });
  const [erreurs, setErreurs] = useState({});
  const [envoi, setEnvoi] = useState(false);
  const min = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);

  const envoyer = async (e) => {
    e.preventDefault();
    setEnvoi(true);
    setErreurs({});
    try {
      const r = await appel("/medecin/rendez-vous", { methode: "POST", corps: { ...v, patiente_id: v.patiente_id ? Number(v.patiente_id) : null } });
      onCree(r.patiente_prevenue);
    } catch (err) {
      setErreurs({ ...err.champs, general: Object.keys(err.champs).length ? null : err.message });
      setEnvoi(false);
    }
  };
  const champ = (cle) => ({ value: v[cle], onChange: (e) => setV({ ...v, [cle]: e.target.value }), "aria-invalid": !!erreurs[cle] });

  return (
    <form onSubmit={envoyer} noValidate>
      <div className="grille-champs">
        <div className="champ">
          <label htmlFor="rdv-patiente">Patiente</label>
          <select id="rdv-patiente" {...champ("patiente_id")}>
            <option value="">Choisir…</option>
            {donnees?.patientes.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
          </select>
          {erreurs.patiente_id && <p className="erreur">{erreurs.patiente_id}</p>}
        </div>
        <div className="champ">
          <label htmlFor="rdv-date">Date et heure</label>
          <input id="rdv-date" type="datetime-local" min={min} step={900} {...champ("date_heure")} />
          {erreurs.date_heure && <p className="erreur">{erreurs.date_heure}</p>}
        </div>
        <div className="champ">
          <label htmlFor="rdv-motif">Motif</label>
          <input id="rdv-motif" maxLength={200} placeholder="Contrôle, annonce du résultat…" {...champ("motif")} />
          {erreurs.motif && <p className="erreur">{erreurs.motif}</p>}
        </div>
      </div>
      {erreurs.general && <p className="bandeau bandeau-erreur" role="alert">{erreurs.general}</p>}
      <div className="rangee-boutons fin">
        <button type="button" className="lien-bouton" onClick={onAnnuler}>Annuler</button>
        <button className="btn btn-plein" disabled={envoi}>{envoi ? "Enregistrement…" : "Fixer le rendez-vous"}</button>
      </div>
    </form>
  );
}

function Ligne({ r }) {
  const [texte, classe] = STATUT_RDV[r.statut];
  return (
    <li className="rdv">
      <Quand iso={r.date_heure} />
      <div className="rdv-texte">
        <strong>{r.patiente.nom}</strong>
        <span>{heure(r.date_heure)} · {r.motif}</span>
        {r.message && <small>« {r.message} »</small>}
      </div>
      <span className={`pastille ${classe}`}>{texte}</span>
    </li>
  );
}

export default function RendezVous() {
  const { donnees: d, erreur, chargement, recharger } = useDonnees("/medecin/rendez-vous");
  const [ajout, setAjout] = useState(false);
  const [info, setInfo] = useState(null);
  useEffect(() => { if (info) { const t = setTimeout(() => setInfo(null), 4000); return () => clearTimeout(t); } }, [info]);

  const apres = (texte) => { setInfo(texte); setAjout(false); recharger(); };

  return (
    <>
      <TetePage
        surtitre="Agenda"
        titre={<>Rendez-<em>vous</em></>}
        texte={d ? (d.demandes.length ? `${d.demandes.length} demande${d.demandes.length > 1 ? "s attendent" : " attend"} votre réponse.` : "Aucune demande en attente.") : null}
        actions={<button className="btn btn-plein" onClick={() => setAjout((a) => !a)}><Plus /> Fixer un rendez-vous</button>}
      />
      <AnimatePresence>{info && <motion.p className="bandeau bandeau-succes" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{info}</motion.p>}</AnimatePresence>
      <AnimatePresence initial={false}>
        {ajout && (
          <motion.section className="carte" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} style={{ overflow: "hidden" }}>
            <h2>Nouveau rendez-vous</h2>
            <p className="texte-doux">La patiente qui a un compte Amal est prévenue par une notification.</p>
            <Nouveau onCree={(prevenue) => apres(prevenue ? "Rendez-vous fixé. La patiente est prévenue." : "Rendez-vous fixé. Cette patiente n’a pas de compte Amal : prévenez-la directement.")} onAnnuler={() => setAjout(false)} />
          </motion.section>
        )}
      </AnimatePresence>

      {chargement && !d && <Chargement />}
      {erreur && <Erreur erreur={erreur} recharger={recharger} />}
      {d && (
        <>
          <section className="carte">
            <div className="carte-tete"><h2>Demandes des patientes</h2></div>
            {d.demandes.length === 0 ? <Vide titre="Aucune demande" texte="Les demandes envoyées par vos patientes apparaîtront ici." /> : (
              <ul className="liste-rdv">
                <AnimatePresence>{d.demandes.map((r) => <Demande key={r.id} r={r} onTraite={() => apres("Réponse envoyée à la patiente.")} />)}</AnimatePresence>
              </ul>
            )}
          </section>
          <div className="grille-espace egale">
            <section className="carte">
              <div className="carte-tete"><h2>À venir</h2></div>
              {d.a_venir.length === 0 ? <Vide titre="Agenda libre" /> : <ul className="liste-rdv">{d.a_venir.map((r) => <Ligne key={r.id} r={r} />)}</ul>}
            </section>
            <section className="carte">
              <div className="carte-tete"><h2>Passés et refusés</h2></div>
              {d.passes.length === 0 ? <Vide titre="Rien pour l’instant" /> : <ul className="liste-rdv">{d.passes.map((r) => <Ligne key={r.id} r={r} />)}</ul>}
            </section>
          </div>
        </>
      )}
    </>
  );
}
