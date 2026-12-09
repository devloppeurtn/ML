import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { appel } from "../../api";
import { Chargement, Erreur, TetePage, Vide } from "../commun/Etats";
import { BarreProba, PastilleClasse } from "../commun/Visuels";
import { ANTECEDENTS, date } from "../commun/format";
import FormulairePatiente from "./FormulairePatiente";
import { Plus, Recherche } from "./icones";

export default function Patientes() {
  const naviguer = useNavigate();
  const [q, setQ] = useState("");
  const [liste, setListe] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [ajout, setAjout] = useState(false);
  const [erreursAjout, setErreursAjout] = useState({});
  const [envoi, setEnvoi] = useState(false);

  // Recherche côté serveur, déclenchée un court instant après la frappe
  useEffect(() => {
    let actif = true;
    const minuteur = setTimeout(() => {
      appel(`/medecin/patientes?q=${encodeURIComponent(q.trim())}`)
        .then((d) => actif && (setListe(d.patientes), setErreur(null)))
        .catch((e) => actif && setErreur(e));
    }, q ? 250 : 0);
    return () => { actif = false; clearTimeout(minuteur); };
  }, [q]);

  const ajouter = async (f) => {
    setEnvoi(true);
    setErreursAjout({});
    try {
      const d = await appel("/medecin/patientes", { methode: "POST", corps: f });
      naviguer(`/medecin/patientes/${d.patiente.id}`);
    } catch (e) {
      setErreursAjout(e.champs || {});
      setEnvoi(false);
    }
  };

  return (
    <>
      <TetePage
        surtitre="Dossiers"
        titre={<>Mes <em>patientes</em></>}
        texte="Seules les patientes que vous suivez apparaissent ici."
        actions={<button className="btn btn-plein" onClick={() => setAjout((a) => !a)}><Plus /> Ajouter une patiente</button>}
      />

      <AnimatePresence initial={false}>
        {ajout && (
          <motion.section className="carte" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.35 }} style={{ overflow: "hidden" }}>
            <h2>Nouvelle patiente</h2>
            <FormulairePatiente erreurs={erreursAjout} envoi={envoi} onEnvoyer={ajouter} onAnnuler={() => setAjout(false)} texteBouton="Créer le dossier" />
          </motion.section>
        )}
      </AnimatePresence>

      <section className="carte">
        <label className="recherche">
          <Recherche />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher par nom ou numéro de dossier" aria-label="Rechercher une patiente" />
        </label>
        {erreur && <Erreur erreur={erreur} />}
        {!liste && !erreur && <Chargement />}
        {liste && liste.length === 0 && (
          <Vide titre={q ? "Aucune patiente trouvée" : "Aucune patiente suivie"} texte={q ? "Vérifiez l’orthographe du nom." : "Ajoutez votre première patiente pour lancer une analyse."} />
        )}
        {liste && liste.length > 0 && (
          <div className="tableau-defile">
            <table className="tableau">
              <thead><tr><th>N°</th><th>Patiente</th><th>Âge</th><th>Antécédents</th><th>Dernier résultat</th><th></th></tr></thead>
              <tbody>
                {liste.map((p, i) => (
                  <motion.tr
                    key={p.id} className="ligne-cliquable" tabIndex={0}
                    initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}
                    onClick={() => naviguer(`/medecin/patientes/${p.id}`)}
                    onKeyDown={(e) => e.key === "Enter" && naviguer(`/medecin/patientes/${p.id}`)}
                  >
                    <td className="num">{String(p.id).padStart(4, "0")}</td>
                    <td><strong>{p.nom}</strong></td>
                    <td>{p.age != null ? `${p.age} ans` : "—"}</td>
                    <td>{ANTECEDENTS[p.antecedents]}{p.brca.startsWith("brca") && <span className="pastille p-prune" style={{ marginLeft: 6 }}>{p.brca.toUpperCase()}</span>}</td>
                    <td>
                      {p.derniere_analyse ? (
                        <span className="cellule-resultat">
                          <PastilleClasse classe={p.derniere_analyse.classe} />
                          <BarreProba p={p.derniere_analyse.probabilite} seuil={p.derniere_analyse.seuil} />
                          <small>{date(p.derniere_analyse.cree_le)}</small>
                        </span>
                      ) : <span className="texte-doux">Aucune analyse</span>}
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <Link to={`/medecin/analyse?patiente=${p.id}`} className="btn btn-contour btn-petit">Analyser</Link>
                    </td>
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
