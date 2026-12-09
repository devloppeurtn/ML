import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { appel } from "../../api";
import { Chargement, Erreur, TetePage, Vide } from "../commun/Etats";
import { BarreProba, PastilleClasse, PastilleStatut } from "../commun/Visuels";
import { dateHeure } from "../commun/format";
import { Comparer, Recherche } from "./icones";

const VIDE = { q: "", classe: "", statut: "", du: "", au: "" };

export default function Historique() {
  const naviguer = useNavigate();
  const [params] = useSearchParams();
  const patiente = params.get("patiente") || "";
  const [filtres, setFiltres] = useState(VIDE);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [etat, setEtat] = useState({ d: null, erreur: null });
  const [choix, setChoix] = useState([]); // analyses cochées pour la comparaison

  // Recherche par nom : attendre la fin de la frappe
  useEffect(() => {
    const t = setTimeout(() => setFiltres((f) => (f.q === q ? f : { ...f, q })), 300);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => setPage(1), [filtres, patiente]);

  const requete = useMemo(() => {
    const p = new URLSearchParams({ page: String(page) });
    Object.entries(filtres).forEach(([k, v]) => v && p.set(k, v));
    if (patiente) p.set("patiente", patiente);
    return `/medecin/analyses?${p}`;
  }, [filtres, page, patiente]);

  useEffect(() => {
    let actif = true;
    setEtat((e) => ({ ...e, erreur: null }));
    appel(requete).then((d) => actif && setEtat({ d, erreur: null })).catch((erreur) => actif && setEtat({ d: null, erreur }));
    return () => { actif = false; };
  }, [requete]);

  const d = etat.d;
  const changer = (cle) => (e) => setFiltres((f) => ({ ...f, [cle]: e.target.value }));
  const filtresActifs = Object.values(filtres).some(Boolean);

  const cocher = (a) => setChoix((c) => {
    if (c.some((x) => x.id === a.id)) return c.filter((x) => x.id !== a.id);
    const meme = c.filter((x) => x.patiente.id === a.patiente.id); // on ne compare qu'une même patiente
    return [...meme, a].slice(-2);
  });
  const nomChoix = choix[0]?.patiente.nom;

  return (
    <>
      <TetePage
        surtitre="Suivi"
        titre={<>Historique des <em>analyses</em></>}
        texte={patiente && d?.analyses[0] ? `Analyses de ${d.analyses[0].patiente.nom}.` : "Toutes les classifications de vos patientes, avec leur décision."}
        actions={patiente && <button className="btn btn-contour" onClick={() => naviguer("/medecin/historique")}>Toutes les patientes</button>}
      />

      <section className="carte">
        <div className="filtres">
          {!patiente && (
            <label className="recherche">
              <Recherche />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom de la patiente" aria-label="Rechercher par nom" />
            </label>
          )}
          <label className="filtre"><span>Résultat</span>
            <select value={filtres.classe} onChange={changer("classe")}>
              <option value="">Tous</option><option value="benin">Bénin</option><option value="malin">Malin</option>
            </select>
          </label>
          <label className="filtre"><span>Statut</span>
            <select value={filtres.statut} onChange={changer("statut")}>
              <option value="">Tous</option><option value="en_attente">À interpréter</option><option value="validee">Validée</option><option value="contestee">Contestée</option>
            </select>
          </label>
          <label className="filtre"><span>Du</span><input type="date" value={filtres.du} max={filtres.au || undefined} onChange={changer("du")} /></label>
          <label className="filtre"><span>Au</span><input type="date" value={filtres.au} min={filtres.du || undefined} onChange={changer("au")} /></label>
          {filtresActifs && <button className="lien-bouton" onClick={() => { setFiltres(VIDE); setQ(""); }}>Effacer les filtres</button>}
        </div>

        {d && (
          <p className="resume-filtres">
            <strong>{d.total}</strong> analyse{d.total > 1 ? "s" : ""}
            {d.total > 0 && <> · dont <strong className="texte-malin">{d.malignes}</strong> maligne{d.malignes > 1 ? "s" : ""}</>}
            <span className="texte-doux"> · Cochez deux analyses d’une même patiente pour les comparer.</span>
          </p>
        )}

        {etat.erreur && <Erreur erreur={etat.erreur} />}
        {!d && !etat.erreur && <Chargement />}
        {d && d.total === 0 && <Vide titre="Aucune analyse" texte={filtresActifs ? "Aucune analyse ne correspond à ces filtres." : "Lancez votre première classification."} />}
        {d && d.total > 0 && (
          <div className="tableau-defile">
            <table className="tableau">
              <thead><tr><th><span className="visuellement-cache">Comparer</span></th><th>Date</th><th>Patiente</th><th>Résultat</th><th>Probabilité</th><th>Statut</th></tr></thead>
              <tbody>
                {d.analyses.map((a, i) => {
                  const coche = choix.some((x) => x.id === a.id);
                  return (
                    <motion.tr key={a.id} className={`ligne-cliquable ${coche ? "ligne-cochee" : ""}`} tabIndex={0}
                      initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.025 }}
                      onClick={() => naviguer(`/medecin/analyses/${a.id}`)} onKeyDown={(e) => e.key === "Enter" && naviguer(`/medecin/analyses/${a.id}`)}>
                      <td onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox" className="case" checked={coche} onChange={() => cocher(a)} aria-label={`Comparer l’analyse du ${dateHeure(a.cree_le)}`} />
                      </td>
                      <td>{dateHeure(a.cree_le)}</td>
                      <td>{a.patiente.nom}</td>
                      <td><PastilleClasse classe={a.classe} /></td>
                      <td><BarreProba p={a.probabilite} seuil={a.seuil} /></td>
                      <td><PastilleStatut statut={a.statut} /></td>
                    </motion.tr>
                  );
                })}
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

      <AnimatePresence>
        {choix.length > 0 && (
          <motion.div className="barre-comparaison" initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }} transition={{ type: "spring", stiffness: 380, damping: 32 }}>
            <span>{choix.length === 1 ? `1 analyse de ${nomChoix} choisie. Cochez-en une deuxième.` : `2 analyses de ${nomChoix} choisies.`}</span>
            <button className="lien-bouton clair" onClick={() => setChoix([])}>Annuler</button>
            <button className="btn btn-clair btn-petit" disabled={choix.length < 2} onClick={() => naviguer(`/medecin/comparaison?a=${choix[0].id}&b=${choix[1].id}`)}>
              <Comparer /> Comparer
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
