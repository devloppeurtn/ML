import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useDonnees } from "../commun/useDonnees";
import { Chargement, Erreur, TetePage, Vide } from "../commun/Etats";

/* ---------- Markdown du notebook : titres, paragraphes, listes, tableaux, gras, code ---------- */
function EnLigne({ texte }) {
  const morceaux = texte.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
  return morceaux.map((m, i) =>
    m.startsWith("**") ? <strong key={i}>{m.slice(2, -2)}</strong>
      : m.startsWith("`") ? <code key={i}>{m.slice(1, -1)}</code>
        : <span key={i}>{m}</span>);
}

const cellulesLigne = (l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

function Markdown({ texte, ancre }) {
  const blocs = [];
  const lignes = texte.split("\n");
  for (let i = 0; i < lignes.length;) {
    const l = lignes[i];
    if (!l.trim()) { i++; continue; }
    const titre = l.match(/^(#{1,4})\s+(.*)/);
    if (titre) {
      const N = `h${Math.min(titre[1].length + 1, 5)}`;
      blocs.push(<N key={i} id={ancre}><EnLigne texte={titre[2]} /></N>);
      i++; continue;
    }
    if (l.trim().startsWith("|")) {
      const rangees = [];
      while (i < lignes.length && lignes[i].trim().startsWith("|")) { rangees.push(lignes[i]); i++; }
      const corps = rangees.filter((r) => !/^\s*\|[\s:|-]+\|\s*$/.test(r)).map(cellulesLigne);
      const [tete, ...reste] = corps;
      blocs.push(
        <div className="nb-tableau" key={i}><table>
          <thead><tr>{tete.map((c, k) => <th key={k}><EnLigne texte={c} /></th>)}</tr></thead>
          <tbody>{reste.map((r, j) => <tr key={j}>{r.map((c, k) => <td key={k}><EnLigne texte={c} /></td>)}</tr>)}</tbody>
        </table></div>);
      continue;
    }
    if (/^\s*[-*]\s+/.test(l)) {
      const items = [];
      while (i < lignes.length && /^\s*[-*]\s+/.test(lignes[i])) { items.push(lignes[i].replace(/^\s*[-*]\s+/, "")); i++; }
      blocs.push(<ul key={i}>{items.map((t, k) => <li key={k}><EnLigne texte={t} /></li>)}</ul>);
      continue;
    }
    const para = [];
    while (i < lignes.length && lignes[i].trim() && !/^(#{1,4}\s|\s*\||\s*[-*]\s+)/.test(lignes[i])) { para.push(lignes[i]); i++; }
    blocs.push(<p key={i}><EnLigne texte={para.join(" ")} /></p>);
  }
  return <div className="nb-markdown">{blocs}</div>;
}

/* ---------- Sorties d'une cellule ---------- */
const LIBS = { keras: "TensorFlow", tf: "TensorFlow", optuna: "Optuna", LimeTabularExplainer: "LIME", XGBClassifier: "XGBoost",
  LGBMClassifier: "LightGBM", CatBoostClassifier: "CatBoost", kagglehub: "kagglehub" };

function messageErreur(s) {
  const nom = (s.message.match(/name '([^']+)'/) || [])[1];
  if (nom && LIBS[nom]) return `Non exécutée sur ce poste : ${LIBS[nom]} n’est pas installé (à exécuter dans Colab).`;
  if (s.nom === "NameError") return "Non exécutée sur ce poste : elle dépend d’une cellule précédente qui n’a pas pu tourner.";
  return `${s.nom} : ${s.message}`;
}

function Sorties({ sorties }) {
  return sorties.map((s, i) => {
    if (s.type === "texte") return <pre key={i} className="nb-sortie-texte">{s.texte}</pre>;
    // HTML déjà filtré par l'API : uniquement des balises de tableau, sans attribut
    if (s.type === "tableau") return <div key={i} className="nb-tableau nb-tableau-sortie" dangerouslySetInnerHTML={{ __html: s.html }} />;
    if (s.type === "image") return <img key={i} className="nb-image" alt="Graphique produit par le notebook" src={`data:image/png;base64,${s.png}`} />;
    if (s.type === "erreur") return <p key={i} className="nb-sortie-erreur">{messageErreur(s)}</p>;
    return null;
  });
}

function CelluleCode({ c, codeVisible }) {
  const [ouvert, setOuvert] = useState(false);
  const voir = codeVisible || ouvert;
  const lignes = c.source.split("\n").length;
  return (
    <div className="nb-code">
      <button type="button" className="nb-code-bouton" onClick={() => setOuvert(!ouvert)} aria-expanded={voir}>
        <span className="nb-numero">[{c.numero ?? " "}]</span>
        {voir ? "Masquer le code" : `Voir le code (${lignes} ligne${lignes > 1 ? "s" : ""})`}
      </button>
      {voir && <pre className="nb-source">{c.source}</pre>}
      {c.sorties.length > 0 && <div className="nb-sorties"><Sorties sorties={c.sorties} /></div>}
    </div>
  );
}

/* ---------- Page ---------- */
export default function Notebook() {
  const { donnees, erreur, chargement, recharger } = useDonnees("/admin-ml/notebook");
  const [codeVisible, setCodeVisible] = useState(false);
  const [filtre, setFiltre] = useState(null);

  const sommaire = useMemo(() => (donnees?.cellules || [])
    .filter((c) => c.type === "markdown" && /^#{2,3}\s/.test(c.texte.trimStart()))
    .map((c) => {
      const t = c.texte.trimStart().split("\n")[0];
      return { section: c.section, niveau: t.startsWith("###") ? 3 : 2, titre: t.replace(/^#+\s*/, "") };
    }), [donnees]);

  if (chargement) return <Chargement texte="Lecture du notebook…" />;
  if (erreur?.code === "notebook_absent") {
    return (<><TetePage surtitre="Travail du projet" titre="Le notebook" />
      <Vide titre="Aucun notebook exécuté" texte="Déposer le notebook exécuté (.ipynb) dans api/modeles/notebook/." /></>);
  }
  if (erreur) return <Erreur erreur={erreur} recharger={recharger} />;

  // Une partie (##) regroupe ses sous-sections (###)
  const parties = sommaire.filter((s) => s.niveau === 2);
  const sectionsVisibles = (() => {
    if (filtre == null) return null;
    const i = sommaire.findIndex((s) => s.section === filtre);
    const fin = sommaire.slice(i + 1).find((s) => s.niveau <= sommaire[i].niveau);
    return [filtre, fin ? fin.section : Infinity];
  })();
  const cellules = donnees.cellules.filter((c) => !sectionsVisibles || (c.section >= sectionsVisibles[0] && c.section < sectionsVisibles[1]));
  const ex = donnees.execution;
  const nbCode = donnees.cellules.filter((c) => c.type === "code").length;
  const nbNonExec = donnees.cellules.filter((c) => c.type === "code" && c.sorties.some((s) => s.type === "erreur")).length;

  return (
    <>
      <TetePage surtitre="Travail du projet" titre={<>Le <em>notebook</em></>}
        texte="Chaque section du notebook, avec son explication, son code et ses résultats, dans l’ordre." />

      <motion.div className="nb-bandeau" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        <span>Exécuté : <strong>{ex.ou}</strong>{ex.le ? ` · ${new Date(ex.le).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" })}` : ""}</span>
        <span>{nbCode - nbNonExec} cellules de code exécutées sur {nbCode}</span>
        {ex.absent?.length > 0 && <span className="nb-bandeau-note">Sans {ex.absent.filter((l) => !["keras", "kagglehub"].includes(l)).join(", ")} : ces cellules tournent dans Colab.</span>}
      </motion.div>

      <div className="nb-grille">
        <nav className="nb-sommaire carte" aria-label="Sections du notebook">
          <button type="button" className={filtre == null ? "actif" : ""} onClick={() => setFiltre(null)}>Tout le notebook</button>
          {sommaire.map((s) => (
            <button type="button" key={s.section} className={`niv-${s.niveau} ${filtre === s.section ? "actif" : ""}`}
              onClick={() => { setFiltre(s.section); window.scrollTo({ top: 0, behavior: "smooth" }); }}>{s.titre}</button>
          ))}
          <label className="nb-option">
            <input type="checkbox" checked={codeVisible} onChange={(e) => setCodeVisible(e.target.checked)} /> Afficher tout le code
          </label>
        </nav>

        <div className="nb-contenu">
          {parties.length === 0 && <p>Le notebook ne contient aucune section.</p>}
          {cellules.map((c, i) => (
            <motion.section key={`${filtre}-${i}`} className={`nb-cellule nb-${c.type}`}
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: Math.min(i, 12) * 0.02 }}>
              {c.type === "markdown" ? <Markdown texte={c.texte} /> : <CelluleCode c={c} codeVisible={codeVisible} />}
            </motion.section>
          ))}
        </div>
      </div>
    </>
  );
}
