import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { appel } from "../../api";
import { useDonnees } from "../commun/useDonnees";
import { Chargement, Erreur, TetePage, Vide } from "../commun/Etats";
import { Plus } from "../medecin/icones";
import { STATUT_RDV, heure, jourLong } from "./textes";

// Créneaux de consultation : du lundi au vendredi, de 8 h à 17 h 30
const CRENEAUX = Array.from({ length: 20 }, (_, i) => `${String(8 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
const jourIso = (d) => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

function Demande({ medecins, motifs, motifInitial, onEnvoyee, onAnnuler }) {
  const [v, setV] = useState({ dossier_id: medecins[0]?.dossier_id ?? "", jour: "", creneau: "", motif: motifInitial || "", precision: "" });
  const [erreurs, setErreurs] = useState({});
  const [envoi, setEnvoi] = useState(false);
  const demain = useMemo(() => jourIso(new Date(Date.now() + 864e5)), []);
  const weekend = v.jour && [0, 6].includes(new Date(`${v.jour}T12:00`).getDay());

  const envoyer = async (e) => {
    e.preventDefault();
    const locales = {};
    if (!v.jour) locales.jour = "Choisissez un jour.";
    else if (weekend) locales.jour = "Les consultations ont lieu du lundi au vendredi.";
    if (!v.creneau) locales.creneau = "Choisissez une heure.";
    if (!v.motif) locales.motif = "Choisissez un motif.";
    setErreurs(locales);
    if (Object.keys(locales).length) return;
    setEnvoi(true);
    try {
      const motif = v.precision.trim() ? `${v.motif} : ${v.precision.trim()}` : v.motif;
      await appel("/patiente/rendez-vous", { methode: "POST", corps: { dossier_id: Number(v.dossier_id), date_heure: `${v.jour}T${v.creneau}`, motif } });
      onEnvoyee();
    } catch (err) {
      const c = err.champs || {};
      setErreurs({ jour: c.date_heure, motif: c.motif, dossier_id: c.dossier_id, general: Object.keys(c).length ? null : err.message });
      setEnvoi(false);
    }
  };
  const champ = (cle) => ({ value: v[cle], onChange: (e) => setV({ ...v, [cle]: e.target.value }), "aria-invalid": !!erreurs[cle] });

  return (
    <form onSubmit={envoyer} noValidate>
      <div className="grille-champs">
        {medecins.length > 1 && (
          <div className="champ">
            <label htmlFor="pr-medecin">Médecin</label>
            <select id="pr-medecin" {...champ("dossier_id")}>
              {medecins.map((m) => <option key={m.dossier_id} value={m.dossier_id}>{m.medecin}</option>)}
            </select>
            {erreurs.dossier_id && <p className="erreur">{erreurs.dossier_id}</p>}
          </div>
        )}
        <div className="champ">
          <label htmlFor="pr-jour">Jour souhaité</label>
          <input id="pr-jour" type="date" min={demain} {...champ("jour")} />
          {(erreurs.jour || weekend) && <p className="erreur">{erreurs.jour || "Les consultations ont lieu du lundi au vendredi."}</p>}
        </div>
        <div className="champ">
          <label htmlFor="pr-heure">Heure</label>
          <select id="pr-heure" {...champ("creneau")}>
            <option value="">Choisir…</option>
            {CRENEAUX.map((c) => <option key={c} value={c}>{c.replace(":", " h ")}</option>)}
          </select>
          {erreurs.creneau && <p className="erreur">{erreurs.creneau}</p>}
        </div>
        <div className="champ">
          <label htmlFor="pr-motif">Motif</label>
          <select id="pr-motif" {...champ("motif")}>
            <option value="">Choisir…</option>
            {motifs.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
          {erreurs.motif && <p className="erreur">{erreurs.motif}</p>}
        </div>
      </div>
      <div className="champ" style={{ marginTop: 16 }}>
        <label htmlFor="pr-precision">Précision (facultatif)</label>
        <input id="pr-precision" maxLength={150} placeholder="Ce que vous souhaitez aborder" {...champ("precision")} />
      </div>
      {erreurs.general && <p className="bandeau bandeau-erreur" role="alert">{erreurs.general}</p>}
      <div className="rangee-boutons fin">
        <button type="button" className="lien-bouton" onClick={onAnnuler}>Annuler</button>
        <button className="btn btn-plein" disabled={envoi}>{envoi ? "Envoi…" : "Envoyer la demande"}</button>
      </div>
    </form>
  );
}

function Rdv({ r, onAnnule }) {
  const [confirmer, setConfirmer] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [texte, classe] = STATUT_RDV[r.statut];
  const annuler = async () => {
    setEnvoi(true);
    try {
      await appel(`/patiente/rendez-vous/${r.id}/annuler`, { methode: "POST" });
      onAnnule();
    } catch {
      setEnvoi(false);
    }
  };
  const d = new Date(r.date_heure);
  return (
    <motion.li layout className="rdv" exit={{ opacity: 0 }}>
      <span className="rdv-date"><strong>{d.getDate()}</strong><small>{d.toLocaleDateString("fr-FR", { month: "short" })}</small></span>
      <div className="rdv-texte">
        <strong>{jourLong(r.date_heure)} à {heure(r.date_heure)}</strong>
        <span>{r.medecin} · {r.motif}</span>
        {r.message && <small>« {r.message} »</small>}
      </div>
      <span className={`pastille ${classe}`}>{texte}</span>
      {r.annulable && (
        confirmer ? (
          <span className="rangee-boutons">
            <button className="lien-bouton" onClick={() => setConfirmer(false)} disabled={envoi}>Garder</button>
            <button className="btn btn-contour btn-petit" onClick={annuler} disabled={envoi}>Confirmer l’annulation</button>
          </span>
        ) : (
          <button className="lien-bouton" onClick={() => setConfirmer(true)}>Annuler</button>
        )
      )}
    </motion.li>
  );
}

export default function RendezVousPatiente() {
  const [params] = useSearchParams();
  const motifInitial = params.get("motif");
  const { donnees: d, erreur, chargement, recharger } = useDonnees("/patiente/rendez-vous");
  const [ajout, setAjout] = useState(Boolean(motifInitial));
  const [info, setInfo] = useState(null);
  useEffect(() => { if (info) { const t = setTimeout(() => setInfo(null), 4500); return () => clearTimeout(t); } }, [info]);
  const apres = (texte) => { setInfo(texte); setAjout(false); recharger(); };
  const relie = d && d.medecins.length > 0;

  return (
    <>
      <TetePage
        surtitre="Agenda"
        titre={<>Mes rendez-<em>vous</em></>}
        texte="Votre médecin confirme chaque demande. Vous êtes prévenue par une notification."
        actions={relie && <button className="btn btn-plein" onClick={() => setAjout((a) => !a)}><Plus /> Demander un rendez-vous</button>}
      />
      <AnimatePresence>{info && <motion.p className="bandeau bandeau-succes" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{info}</motion.p>}</AnimatePresence>
      <AnimatePresence initial={false}>
        {ajout && relie && (
          <motion.section className="carte" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} style={{ overflow: "hidden" }}>
            <h2>Nouvelle demande</h2>
            <Demande medecins={d.medecins} motifs={d.motifs} motifInitial={motifInitial} onEnvoyee={() => apres("Demande envoyée. Votre médecin va vous répondre.")} onAnnuler={() => setAjout(false)} />
          </motion.section>
        )}
      </AnimatePresence>

      {chargement && !d && <Chargement />}
      {erreur && <Erreur erreur={erreur} recharger={recharger} />}
      {d && !relie && <section className="carte"><Vide titre="Pas encore de médecin" texte="Votre médecin doit d’abord relier votre dossier à votre compte." /></section>}
      {relie && (
        <>
          <section className="carte">
            <div className="carte-tete"><h2>À venir</h2></div>
            {d.a_venir.length === 0 ? <Vide titre="Aucun rendez-vous prévu" /> : (
              <ul className="liste-rdv"><AnimatePresence>{d.a_venir.map((r) => <Rdv key={r.id} r={r} onAnnule={() => apres("Rendez-vous annulé. Votre médecin est prévenu.")} />)}</AnimatePresence></ul>
            )}
          </section>
          {d.historique.length > 0 && (
            <section className="carte">
              <div className="carte-tete"><h2>Historique</h2></div>
              <ul className="liste-rdv">{d.historique.map((r) => <Rdv key={r.id} r={r} />)}</ul>
            </section>
          )}
        </>
      )}
    </>
  );
}
