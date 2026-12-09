import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { appel, telecharger } from "../../api";
import { useDonnees } from "../commun/useDonnees";
import { Chargement, Erreur, TetePage, Vide } from "../commun/Etats";
import { PastilleClasse, PastilleStatut } from "../commun/Visuels";
import { CLASSE, dateHeure } from "../commun/format";
import { Telecharger } from "../medecin/icones";

const VIDE = { medecin: "", classe: "", statut: "", du: "", au: "" };
const SOURCE = { saisie: "Saisie", csv: "CSV", pdf: "PDF", image: "Image" };

export default function Journal() {
  const { donnees: m } = useDonnees("/admin-hopital/medecins");
  const [filtres, setFiltres] = useState(VIDE);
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
    appel(`/admin-hopital/journal?${params}&page=${page}`).then((d) => actif && setEtat({ d, erreur: null })).catch((erreur) => actif && setEtat({ d: null, erreur }));
    return () => { actif = false; };
  }, [params, page]);

  const exporter = async () => {
    setExport("en_cours");
    try {
      await telecharger(`/admin-hopital/journal.csv?${params}`, `amal-journal-${new Date().toISOString().slice(0, 10)}.csv`);
      setExport(null);
    } catch (e) {
      setExport(e.message);
    }
  };
  const changer = (cle) => (e) => setFiltres((f) => ({ ...f, [cle]: e.target.value }));
  const d = etat.d;

  return (
    <>
      <TetePage surtitre="Traçabilité" titre={<>Journal des <em>analyses</em></>}
        texte="Chaque classification, avec le médecin, le modèle utilisé et la décision. Les patientes y sont identifiées par leur numéro de dossier."
        actions={
          <span className="bouton-rapport">
            <button className="btn btn-contour" onClick={exporter} disabled={export_ === "en_cours"}><Telecharger /> {export_ === "en_cours" ? "Export…" : "Exporter en CSV"}</button>
            {export_ && export_ !== "en_cours" && <small className="erreur">{export_}</small>}
          </span>
        } />
      <section className="carte">
        <div className="filtres">
          <label className="filtre"><span>Médecin</span>
            <select value={filtres.medecin} onChange={changer("medecin")}><option value="">Tous</option>{m?.medecins.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}</select>
          </label>
          <label className="filtre"><span>Résultat</span>
            <select value={filtres.classe} onChange={changer("classe")}><option value="">Tous</option><option value="benin">Bénin</option><option value="malin">Malin</option></select>
          </label>
          <label className="filtre"><span>Statut</span>
            <select value={filtres.statut} onChange={changer("statut")}><option value="">Tous</option><option value="en_attente">À interpréter</option><option value="validee">Validée</option><option value="contestee">Contestée</option></select>
          </label>
          <label className="filtre"><span>Du</span><input type="date" value={filtres.du} max={filtres.au || undefined} onChange={changer("du")} /></label>
          <label className="filtre"><span>Au</span><input type="date" value={filtres.au} min={filtres.du || undefined} onChange={changer("au")} /></label>
          {Object.values(filtres).some(Boolean) && <button className="lien-bouton" onClick={() => setFiltres(VIDE)}>Effacer les filtres</button>}
        </div>
        {d && <p className="resume-filtres"><strong>{d.total}</strong> analyse{d.total > 1 ? "s" : ""}</p>}
        {etat.erreur && <Erreur erreur={etat.erreur} />}
        {!d && !etat.erreur && <Chargement />}
        {d && d.total === 0 && <Vide titre="Aucune analyse" texte="Aucune analyse ne correspond à ces filtres." />}
        {d && d.total > 0 && (
          <div className="tableau-defile">
            <table className="tableau">
              <thead><tr><th>N°</th><th>Date</th><th>Dossier</th><th>Médecin</th><th>Données</th><th>Résultat de l’outil</th><th>Statut</th><th>Diagnostic retenu</th></tr></thead>
              <tbody>
                {d.lignes.map((l, i) => (
                  <motion.tr key={l.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.02 }}>
                    <td className="num">{l.id}</td>
                    <td>{dateHeure(l.date)}</td>
                    <td className="code-dossier">n° {String(l.dossier).padStart(4, "0")}</td>
                    <td>{l.medecin}</td>
                    <td>{SOURCE[l.source]}</td>
                    <td><PastilleClasse classe={l.classe} /></td>
                    <td><PastilleStatut statut={l.statut} /></td>
                    <td>{l.diagnostic_retenu ? CLASSE[l.diagnostic_retenu] : "—"}{l.diagnostic_retenu && l.diagnostic_retenu !== "indetermine" && l.diagnostic_retenu !== l.classe && <> <small className="texte-alerte">≠ outil</small></>}</td>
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
