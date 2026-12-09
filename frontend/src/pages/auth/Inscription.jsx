import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import CadreAuth from "../../components/CadreAuth";
import ChampMotDePasse from "../../components/ChampMotDePasse";
import { Fleche, Patiente, Stetho } from "../../components/Icones";
import { ESPACES, useAuth } from "../../auth/AuthContext";

const PROFILS = [
  ["patiente", "Patiente", "Consulter mes résultats", Patiente],
  ["medecin", "Médecin", "N° RPPS demandé", Stetho],
];
const emailValide = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

function verifier(f) {
  const e = {};
  if (f.nom.trim().length < 2) e.nom = "Indiquez votre nom complet.";
  if (!emailValide(f.email.trim())) e.email = "Adresse e-mail invalide.";
  if (f.role === "medecin" && !/^\d{11}$/.test(f.rpps.replace(/\s/g, ""))) e.rpps = "Le numéro RPPS doit contenir 11 chiffres.";
  if (f.mdp.length < 10 || !/\d/.test(f.mdp) || !/[A-Za-zÀ-ÿ]/.test(f.mdp)) e.mot_de_passe = "10 caractères minimum, avec au moins une lettre et un chiffre.";
  if (f.mdp2 !== f.mdp) e.mdp2 = "Les deux mots de passe ne correspondent pas.";
  if (!f.conditions) e.conditions_acceptees = "Acceptez les conditions pour créer un compte.";
  return e;
}

export default function Inscription() {
  const { utilisateur, inscription } = useAuth();
  const naviguer = useNavigate();
  const [f, setF] = useState({ role: "patiente", nom: "", email: "", rpps: "", mdp: "", mdp2: "", conditions: false });
  const [erreurs, setErreurs] = useState({});
  const [erreurGenerale, setErreurGenerale] = useState("");
  const [attente, setAttente] = useState(null); // message affiché à un médecin dont le compte doit être vérifié
  const [envoi, setEnvoi] = useState(false);

  if (utilisateur && !envoi) return <Navigate to={ESPACES[utilisateur.role].chemin} replace />;

  // Le message d'erreur d'un champ disparaît dès qu'on le corrige
  const CHAMP_ERREUR = { mdp: "mot_de_passe", conditions: "conditions_acceptees" };
  const changer = (cle) => (ev) => {
    setF({ ...f, [cle]: ev.target.type === "checkbox" ? ev.target.checked : ev.target.value });
    const nomErreur = CHAMP_ERREUR[cle] || cle;
    if (erreurs[nomErreur]) setErreurs(({ [nomErreur]: _, ...reste }) => reste);
  };

  const envoyer = async (ev) => {
    ev.preventDefault();
    setErreurGenerale("");
    const e = verifier(f);
    setErreurs(e);
    if (Object.keys(e).length) return;
    setEnvoi(true);
    try {
      const d = await inscription({
        nom: f.nom.trim(), email: f.email.trim(), role: f.role, rpps: f.rpps,
        mot_de_passe: f.mdp, conditions_acceptees: f.conditions,
      });
      if (d.en_attente) setAttente(d.message);
      else naviguer(d.espace, { replace: true });
    } catch (err) {
      setErreurs(err.champs || {});
      setErreurGenerale(err.message);
      setEnvoi(false);
    }
  };

  if (attente) {
    return (
      <CadreAuth titre="Compte créé" sousTitre="Encore une étape avant d’accéder aux dossiers.">
        <motion.div className="succes" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}>
          <motion.span className="succes-rond" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 300, damping: 15 }}>
            <Stetho />
          </motion.span>
          <p>{attente}</p>
          <p className="note-exemple">Cette vérification protège les dossiers des patientes. Elle prend en général moins d’un jour ouvré.</p>
          <Link to="/" className="btn btn-contour">Retour à l’accueil</Link>
        </motion.div>
      </CadreAuth>
    );
  }

  return (
    <CadreAuth titre="Créer votre compte" sousTitre="Les comptes d’administration sont créés par l’établissement.">
      <form className="formulaire" onSubmit={envoyer} noValidate>
        <AnimatePresence>
          {erreurGenerale && (
            <motion.div className="bandeau bandeau-erreur" role="alert" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
              {erreurGenerale}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="profils" role="radiogroup" aria-label="Je suis">
          {PROFILS.map(([valeur, titre, detail, Icone]) => (
            <button key={valeur} type="button" role="radio" aria-checked={f.role === valeur} className="profil" onClick={() => setF({ ...f, role: valeur })}>
              {f.role === valeur && <motion.span layoutId="profil-fond" className="profil-fond" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
              <span className="profil-icone"><Icone /></span>
              <span><b>{titre}</b><small>{detail}</small></span>
            </button>
          ))}
        </div>

        <div className={`champ ${erreurs.nom ? "invalide" : ""}`}>
          <label htmlFor="in-nom">Nom complet</label>
          <input id="in-nom" autoComplete="name" value={f.nom} onChange={changer("nom")} />
          {erreurs.nom && <span className="erreur">{erreurs.nom}</span>}
        </div>
        <div className={`champ ${erreurs.email ? "invalide" : ""}`}>
          <label htmlFor="in-email">Adresse e-mail</label>
          <input id="in-email" type="email" autoComplete="email" value={f.email} onChange={changer("email")} />
          {erreurs.email && <span className="erreur">{erreurs.email}</span>}
        </div>

        <AnimatePresence initial={false}>
          {f.role === "medecin" && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.3 }}>
              <div className={`champ ${erreurs.rpps ? "invalide" : ""}`}>
                <label htmlFor="in-rpps">Numéro RPPS</label>
                <input id="in-rpps" inputMode="numeric" placeholder="11 chiffres" value={f.rpps} onChange={changer("rpps")} />
                {erreurs.rpps && <span className="erreur">{erreurs.rpps}</span>}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <ChampMotDePasse id="in-mdp" label="Mot de passe" value={f.mdp} onChange={changer("mdp")} erreur={erreurs.mot_de_passe} jauge autoComplete="new-password" />
        <ChampMotDePasse id="in-mdp2" label="Confirmer le mot de passe" value={f.mdp2} onChange={changer("mdp2")} erreur={erreurs.mdp2} autoComplete="new-password" />

        <div className={`champ ${erreurs.conditions_acceptees ? "invalide" : ""}`}>
          <label className="case">
            <input type="checkbox" checked={f.conditions} onChange={changer("conditions")} />
            <span>J’accepte les conditions d’utilisation et le traitement de mes données de santé.</span>
          </label>
          {erreurs.conditions_acceptees && <span className="erreur">{erreurs.conditions_acceptees}</span>}
        </div>

        <button className="btn btn-plein btn-large" type="submit" disabled={envoi}>
          {envoi ? <><span className="rond-attente" aria-hidden="true" /> Création…</> : <>Créer mon compte <Fleche /></>}
        </button>
      </form>
      <p className="auth-bas">Déjà inscrit ? <Link to="/connexion" className="lien-prune">Se connecter</Link></p>
    </CadreAuth>
  );
}
