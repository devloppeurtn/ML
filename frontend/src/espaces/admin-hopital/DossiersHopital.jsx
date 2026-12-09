import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { appel } from "../../api";
import { useDonnees } from "../commun/useDonnees";
import { Chargement, Erreur, TetePage, Vide } from "../commun/Etats";
import { date } from "../commun/format";
import { Recherche } from "../medecin/icones";

function Reattribuer({ p, medecins, onFait }) {
  const [choix, setChoix] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState(null);
  const valider = async () => {
    setEnvoi(true);
    setErreur(null);
    try {
      const r = await appel(`/admin-hopital/patientes/${p.id}/reattribuer`, { methode: "POST", corps: { medecin_id: Number(choix) } });
      setChoix("");
      setEnvoi(false);
      onFait(`Le dossier n° ${String(p.id).padStart(4, "0")} est confié à ${r.patiente.medecin.nom}. Les médecins concernés sont prévenus.`);
    } catch (e) {
      setErreur(e.message);
      setEnvoi(false);
    }
  };
  return (
    <span className="reattribuer">
      <select value={choix} onChange={(e) => setChoix(e.target.value)} aria-label={`Nouveau médecin pour le dossier ${p.id}`}>
        <option value="">Confier à…</option>
        {medecins.filter((m) => m.id !== p.medecin.id).map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
      </select>
      <button className="btn btn-contour btn-petit" disabled={!choix || envoi} onClick={valider}>OK</button>
      {erreur && <small className="erreur">{erreur}</small>}
    </span>
  );
}

export default function DossiersHopital() {
  const { donnees: m } = useDonnees("/admin-hopital/medecins");
  const [q, setQ] = useState("");
  const [recherche, setRecherche] = useState("");
  const [medecin, setMedecin] = useState("");
  const [orphelins, setOrphelins] = useState(false);
  const [version, setVersion] = useState(0);
  const [etat, setEtat] = useState({ d: null, erreur: null });
  const [info, setInfo] = useState(null);

  useEffect(() => { const t = setTimeout(() => setRecherche(q), 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => {
    let actif = true;
    const p = new URLSearchParams();
    if (recherche) p.set("q", recherche);
    if (medecin) p.set("medecin", medecin);
    if (orphelins) p.set("orphelins", "1");
    appel(`/admin-hopital/patientes?${p}`).then((d) => actif && setEtat({ d, erreur: null })).catch((erreur) => actif && setEtat({ d: null, erreur }));
    return () => { actif = false; };
  }, [recherche, medecin, orphelins, version]);
  useEffect(() => { if (info) { const t = setTimeout(() => setInfo(null), 5000); return () => clearTimeout(t); } }, [info]);

  const d = etat.d;
  return (
    <>
      <TetePage surtitre="Organisation" titre={<>Attribution des <em>dossiers</em></>}
        texte="Confiez un dossier à un autre médecin, par exemple quand un praticien quitte l’établissement. Le changement est tracé dans le dossier." />
      <AnimatePresence>{info && <motion.p className="bandeau bandeau-succes" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{info}</motion.p>}</AnimatePresence>
      <section className="carte">
        <div className="filtres">
          <label className="recherche"><Recherche /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom ou numéro de dossier" aria-label="Rechercher un dossier" /></label>
          <label className="filtre"><span>Médecin</span>
            <select value={medecin} onChange={(e) => setMedecin(e.target.value)}>
              <option value="">Tous</option>{m?.medecins.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}
            </select>
          </label>
          <label className="case-texte"><input type="checkbox" className="case" checked={orphelins} onChange={(e) => setOrphelins(e.target.checked)} /> Médecin désactivé</label>
        </div>
        {etat.erreur && <Erreur erreur={etat.erreur} />}
        {!d && !etat.erreur && <Chargement />}
        {d && d.patientes.length === 0 && <Vide titre="Aucun dossier" texte={orphelins ? "Tous les dossiers sont suivis par un médecin actif." : "Aucun dossier ne correspond."} />}
        {d && d.patientes.length > 0 && (
          <div className="tableau-defile">
            <table className="tableau">
              <thead><tr><th>Dossier</th><th>Patiente</th><th>Médecin référent</th><th className="droite">Analyses</th><th>Compte</th><th>Créé le</th><th><span className="visuellement-cache">Réattribuer</span></th></tr></thead>
              <tbody>
                {d.patientes.map((p, i) => (
                  <motion.tr key={p.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.025 }}>
                    <td className="code-dossier">n° {String(p.id).padStart(4, "0")}</td>
                    <td>{p.nom}</td>
                    <td>{p.medecin.nom}{!p.medecin.actif && <> <span className="pastille pastille-inactif">désactivé</span></>}</td>
                    <td className="droite num">{p.analyses}</td>
                    <td>{p.compte_relie ? "Relié" : "—"}</td>
                    <td>{date(p.cree_le)}</td>
                    <td>{m && <Reattribuer p={p} medecins={m.medecins} onFait={(t) => { setInfo(t); setVersion((x) => x + 1); }} />}</td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
