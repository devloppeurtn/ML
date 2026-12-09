import { useState } from "react";
import { motion } from "framer-motion";
import { CLASSE, STATUT, libelle, pct } from "./format";

export function PastilleClasse({ classe }) {
  return <span className={`pastille ${classe === "malin" ? "p-malin" : classe === "benin" ? "p-benin" : "p-prune"}`}>{CLASSE[classe] || classe}</span>;
}

export function PastilleStatut({ statut }) {
  const ton = { en_attente: "p-attente", validee: "p-benin", contestee: "p-prune" }[statut];
  return <span className={`pastille ${ton}`}>{STATUT[statut]}</span>;
}

/** Petite barre de probabilité de malignité, avec le seuil marqué. */
export function BarreProba({ p, seuil }) {
  return (
    <span className="mini-proba" title={`Probabilité de malignité ${pct(p)}`}>
      <span className="mini-piste">
        <motion.i className={p >= seuil ? "fond-malin" : "fond-benin"} initial={{ width: 0 }} animate={{ width: `${p * 100}%` }} transition={{ duration: 0.8, ease: [0.22, 0.8, 0.24, 1] }} />
        {seuil != null && <b style={{ left: `${seuil * 100}%` }} />}
      </span>
      <span className="mini-valeur">{pct(p, 0)}</span>
    </span>
  );
}

/** Jauge en demi-cercle : probabilité de malignité, avec le seuil de décision. */
export function Jauge({ p, seuil }) {
  const L = Math.PI * 80;
  const malin = p >= seuil;
  const angle = Math.PI * (1 - seuil);
  const sx = 100 + 80 * Math.cos(angle);
  const sy = 104 - 80 * Math.sin(angle);
  return (
    <svg viewBox="0 0 200 128" className="jauge-svg" role="img" aria-label={`Probabilité de malignité ${pct(p)}`}>
      <path d="M20 104 A80 80 0 0 1 180 104" fill="none" stroke="var(--creme-2)" strokeWidth="16" strokeLinecap="round" />
      <motion.path
        d="M20 104 A80 80 0 0 1 180 104" fill="none" stroke={malin ? "var(--rouge)" : "var(--vert)"} strokeWidth="16" strokeLinecap="round"
        strokeDasharray={L} initial={{ strokeDashoffset: L }} animate={{ strokeDashoffset: L * (1 - p) }} transition={{ duration: 1.4, ease: [0.22, 0.8, 0.24, 1] }}
      />
      <line x1={sx} y1={sy} x2={100 + 62 * Math.cos(angle)} y2={104 - 62 * Math.sin(angle)} stroke="var(--nuit)" strokeWidth="2" />
      <text x={100 + 98 * Math.cos(angle)} y={104 - 98 * Math.sin(angle)} textAnchor="middle" fontSize="8" fill="var(--gris)">seuil {pct(seuil, 0)}</text>
      <text x="100" y="94" textAnchor="middle" fontSize="30" fill="var(--nuit)" style={{ fontFamily: "var(--titre)" }}>{pct(p, 0)}</text>
      <text x="100" y="112" textAnchor="middle" fontSize="9" fill="var(--gris)">probabilité de malignité</text>
    </svg>
  );
}

/** Contributions SHAP : barres vers la droite (malin) ou vers la gauche (bénin). */
export function BarresShap({ contributions, nombre = 10 }) {
  const [tout, setTout] = useState(false);
  const visibles = tout ? contributions : contributions.slice(0, nombre);
  const max = Math.max(...contributions.map((c) => Math.abs(c.contribution)), 1e-9);
  return (
    <div className="shap">
      <div className="shap-barres">
        {visibles.map((c, i) => {
          const largeur = (Math.abs(c.contribution) / max) * 50;
          const versMalin = c.contribution >= 0;
          return (
            <div className="shap-ligne" key={c.colonne}>
              <span className="shap-nom">{libelle(c.colonne)}</span>
              <span className="shap-piste">
                <motion.i
                  className={versMalin ? "vers-malin" : "vers-benin"}
                  style={versMalin ? { left: "50%" } : { right: "50%" }}
                  initial={{ width: 0 }}
                  animate={{ width: `${largeur}%` }}
                  transition={{ delay: Math.min(i, 12) * 0.04, duration: 0.7, ease: [0.22, 0.8, 0.24, 1] }}
                />
              </span>
              <span className="shap-val">{versMalin ? "+" : "−"}{Math.abs(c.contribution * 100).toFixed(1).replace(".", ",")}</span>
            </div>
          );
        })}
      </div>
      <div className="shap-legende">
        <span><i className="vers-malin" /> rapproche de « malin »</span>
        <span><i className="vers-benin" /> rapproche de « bénin »</span>
        <span>Valeurs en points de probabilité</span>
      </div>
      {contributions.length > nombre && (
        <button className="lien-bouton" onClick={() => setTout((t) => !t)}>
          {tout ? "Afficher les 10 principales" : `Afficher les ${contributions.length} caractéristiques`}
        </button>
      )}
    </div>
  );
}
