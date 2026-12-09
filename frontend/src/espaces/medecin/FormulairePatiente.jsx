import { useState } from "react";
import { ANTECEDENTS, BRCA, DENSITES } from "../commun/format";

const VIDE = { nom: "", date_naissance: "", email: "", telephone: "", antecedents: "aucun", brca: "non_teste", densite: "" };

/** Formulaire d'un dossier patiente (ajout ou modification). Les erreurs viennent du serveur. */
export default function FormulairePatiente({ initial, erreurs = {}, envoi, onEnvoyer, onAnnuler, texteBouton }) {
  const [f, setF] = useState({ ...VIDE, ...initial });
  const champ = (cle) => ({ id: `fp-${cle}`, value: f[cle] ?? "", onChange: (e) => setF({ ...f, [cle]: e.target.value }) });
  const Champ = ({ cle, label, enfant }) => (
    <div className={`champ ${erreurs[cle] ? "invalide" : ""}`}>
      <label htmlFor={`fp-${cle}`}>{label}</label>
      {enfant}
      {erreurs[cle] && <span className="erreur">{erreurs[cle]}</span>}
    </div>
  );

  return (
    <form className="formulaire" noValidate onSubmit={(e) => { e.preventDefault(); onEnvoyer(f); }}>
      <div className="grille-champs">
        {Champ({ cle: "nom", label: "Nom complet", enfant: <input {...champ("nom")} autoComplete="off" /> })}
        {Champ({ cle: "date_naissance", label: "Date de naissance", enfant: <input type="date" {...champ("date_naissance")} /> })}
        {Champ({ cle: "email", label: "E-mail (facultatif)", enfant: <input type="email" {...champ("email")} /> })}
        {Champ({ cle: "telephone", label: "Téléphone (facultatif)", enfant: <input type="tel" {...champ("telephone")} /> })}
        {Champ({ cle: "antecedents", label: "Antécédents familiaux", enfant: (
          <select {...champ("antecedents")}>{Object.entries(ANTECEDENTS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
        ) })}
        {Champ({ cle: "brca", label: "Mutation BRCA", enfant: (
          <select {...champ("brca")}>{Object.entries(BRCA).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
        ) })}
        {Champ({ cle: "densite", label: "Densité mammaire (ACR)", enfant: (
          <select {...champ("densite")}><option value="">Non renseignée</option>{Object.entries(DENSITES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
        ) })}
      </div>
      <div className="rangee-boutons">
        <button className="btn btn-plein" type="submit" disabled={envoi}>{envoi ? "Enregistrement…" : texteBouton}</button>
        {onAnnuler && <button className="btn btn-contour" type="button" onClick={onAnnuler}>Annuler</button>}
      </div>
    </form>
  );
}
