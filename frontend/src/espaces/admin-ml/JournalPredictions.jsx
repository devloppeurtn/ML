import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { appel, telecharger } from "../../api";
import { Chargement, Erreur, TetePage, Vide } from "../commun/Etats";
import { PastilleClasse } from "../commun/Visuels";
import { CLASSE, dateHeure, libelle, pct } from "../commun/format";
import { Telecharger } from "../medecin/icones";

const VIDE = { modele: "", classe: "", desaccord: "", du: "", au: "" };
const SOURCE = { saisie: "Saisie", csv: "CSV", pdf: "PDF", image: "Image" };

export default function JournalPredictions() {
  const [recherche] = useSearchParams();
  const [filtres, setFiltres] = useState({ ...VIDE, desaccord: recherche.get("desaccord") === "1" ? "1" : "" });
  const [page, setPage] = useState(1);
  const [etat, setEtat] = useState({ d: null, erreur: null });
  const [export_, setExport] = useState(null);

  const params = useMemo(() => {
    const p = new URLSearchParams();
    Object.entries(filtres).forEach(([k, v]) => v && p.set(k, v));
    return p;
  }, [filtres]);
  useEffect(() => setPage(1), [filtres]);
  useEffect(() => {
    let actif = true;
    appel(`/admin-ml/predictions?${params}&page=${page}`).then((d) => actif && setEtat({ d, erreur: null })).catch((erreur) => actif && setEtat({ d: null, erreur }));
    return () => { actif = false; };
  }, [params, page]);

  const exporter = async () => {
    setExport("en_cours");
    try {
      await telecharger(`/admin-ml/predictions.csv?${params}`, `amal-predictions-${new Date().toISOString().slice(0, 10)}.csv`);
      setExport(null);
    } catch (e) {
      setExport(e.message);
    }
  };
  const changer = (cle) => (e) => setFiltres((f) => ({ ...f, [cle]: e.target.type === "checkbox" ? (e.target.checked ? "1" : "") : e.target.value }));
  const d = etat.d;

  return (
    <>
      <TetePage surtitre="Traçabilité" titre={<>Journal des <em>prédictions</em></>}
        texte="Chaque prédiction avec sa probabilité, le seuil et le modèle utilisés, et les trois mesures qui ont le plus pesé. L’export CSV contient aussi les 30 mesures, pour ré-analyser les cas dans le notebook."
        actions={
          <span className="bouton-rapport">
            <button className="btn btn-contour" onClick={exporter} disabled={export_ === "en_cours"}><Telecharger /> {export_ === "en_cours" ? "Export…" : "Exporter en CSV"}</button>
            {export_ && export_ !== "en_cours" && <small className="erreur">{export_}</small>}
          </span>
        } />
      <section className="carte">
        <div className="filtres">
          <label className="filtre filtre-modele"><span>Modèle</span>
            <select value={filtres.modele} onChange={changer("modele")}><option value="">Tous</option>{d?.modeles.map((m) => <option key={m} value={m}>{m}</option>)}</select>
          </label>
          <label className="filtre"><span>Résultat</span>
            <select value={filtres.classe} onChange={changer("classe")}><option value="">Tous</option><option value="benin">Bénin</option><option value="malin">Malin</option></select>
          </label>
          <label className="filtre"><span>Du</span><input type="date" value={filtres.du} max={filtres.au || undefined} onChange={changer("du")} /></label>
          <label className="filtre"><span>Au</span><input type="date" value={filtres.au} min={filtres.du || undefined} onChange={changer("au")} /></label>
          <label className="case-filtre"><input type="checkbox" checked={filtres.desaccord === "1"} onChange={changer("desaccord")} /> Désaccords seulement</label>
          {Object.values(filtres).some(Boolean) && <button className="lien-bouton" onClick={() => setFiltres(VIDE)}>Effacer les filtres</button>}
        </div>
        {d && <p className="resume-filtres"><strong>{d.total}</strong> prédiction{d.total > 1 ? "s" : ""}</p>}
        {etat.erreur && <Erreur erreur={etat.erreur} />}
        {!d && !etat.erreur && <Chargement />}
        {d && d.total === 0 && <Vide titre="Aucune prédiction" texte="Aucune prédiction ne correspond à ces filtres." />}
        {d && d.total > 0 && (
          <div className="tableau-defile">
            <table className="tableau">
              <thead><tr><th>N°</th><th>Date</th><th>Dossier</th><th>Données</th><th>Probabilité</th><th>Classe</th><th>Médecin</th><th>Mesures décisives</th><th>Modèle</th></tr></thead>
              <tbody>
                {d.lignes.map((l, i) => (
                  <motion.tr key={l.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.02 }}>
                    <td className="num">{l.id}</td>
                    <td className="date-ligne">{dateHeure(l.date)}</td>
                    <td className="code-dossier">n° {String(l.dossier).padStart(4, "0")}</td>
                    <td>{SOURCE[l.source]}</td>
                    <td className="num">
                      <span className="proba-mini"><i style={{ width: `${l.probabilite * 100}%` }} className={l.classe} /><b style={{ left: `${l.seuil * 100}%` }} /></span>
                      {pct(l.probabilite)}
                    </td>
                    <td><PastilleClasse classe={l.classe} /></td>
                    <td>{l.diagnostic_retenu ? CLASSE[l.diagnostic_retenu] : <span className="texte-doux">{l.statut === "en_attente" ? "à interpréter" : "—"}</span>}
                      {l.diagnostic_retenu && l.diagnostic_retenu !== "indetermine" && l.diagnostic_retenu !== l.classe && <> <small className="texte-alerte">≠ outil</small></>}</td>
                    <td className="mesures-decisives">{l.principales.map((p) => <span key={p.colonne} className={p.contribution > 0 ? "decisif-malin" : "decisif-benin"}>{p.contribution > 0 ? "▲" : "▼"} {libelle(p.colonne)}</span>)}</td>
                    <td className="modele-court" title={l.modele}><small>{l.modele.split(" (")[0]}</small></td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {d && d.pages > 1 && (
          <nav className="pagination" aria-label="Pages">
            <button className="btn btn-contour btn-petit" disabled={page === 1} onClick={() => setPage(page - 1)}>Précédente</button>
            <span>Page {d.page} sur {d.pages}</span>
            <button className="btn btn-contour btn-petit" disabled={page === d.pages} onClick={() => setPage(page + 1)}>Suivante</button>
          </nav>
        )}
      </section>
    </>
  );
}
