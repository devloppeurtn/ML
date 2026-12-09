import { useState } from "react";
import { motion } from "framer-motion";
import { Oeil, OeilBarre, Check } from "./Icones";

const REGLES = [
  ["10 caractères minimum", (v) => v.length >= 10],
  ["Une lettre", (v) => /[A-Za-zÀ-ÿ]/.test(v)],
  ["Un chiffre", (v) => /\d/.test(v)],
];
const NIVEAUX = [
  ["Trop faible", "var(--rouge)"],
  ["Faible", "var(--rouge)"],
  ["Correct", "#C08A2E"],
  ["Bon", "var(--vert)"],
  ["Excellent", "var(--vert)"],
];

function force(v) {
  let s = REGLES.filter(([, test]) => test(v)).length;
  if (v.length >= 14 || /[^A-Za-z0-9]/.test(v)) s += 1;
  return Math.min(s, 4);
}

/** Champ mot de passe avec bouton afficher / masquer, et jauge de solidité si `jauge`. */
export default function ChampMotDePasse({ id, label, value, onChange, erreur, jauge = false, autoComplete = "current-password" }) {
  const [visible, setVisible] = useState(false);
  const niveau = force(value);
  return (
    <div className={`champ ${erreur ? "invalide" : ""}`}>
      <label htmlFor={id}>{label}</label>
      <div className="champ-mdp">
        <input id={id} type={visible ? "text" : "password"} value={value} onChange={onChange} autoComplete={autoComplete} aria-invalid={!!erreur} />
        <button type="button" className="champ-oeil" onClick={() => setVisible((v) => !v)} aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}>
          {visible ? <OeilBarre /> : <Oeil />}
        </button>
      </div>
      {jauge && value && (
        <div className="jauge" aria-live="polite">
          <div className="jauge-piste">
            <motion.i animate={{ width: `${(niveau / 4) * 100}%`, backgroundColor: NIVEAUX[niveau][1] }} transition={{ duration: 0.35 }} />
          </div>
          <span className="jauge-texte">{NIVEAUX[niveau][0]}</span>
        </div>
      )}
      {jauge && (
        <ul className="regles">
          {REGLES.map(([texte, test]) => (
            <li key={texte} className={test(value) ? "ok" : ""}>
              <span className="regle-rond">{test(value) && <Check />}</span>
              {texte}
            </li>
          ))}
        </ul>
      )}
      {erreur && <span className="erreur">{erreur}</span>}
    </div>
  );
}
