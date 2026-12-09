import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import CadreAuth from "../../components/CadreAuth";
import ChampMotDePasse from "../../components/ChampMotDePasse";
import { Fleche } from "../../components/Icones";
import { ESPACES, useAuth } from "../../auth/AuthContext";

const RAISONS = {
  session_expiree: "Votre session a expiré. Reconnectez-vous pour continuer.",
  session_fermee: "Cette session a été fermée. Reconnectez-vous.",
  jeton_invalide: "Votre session n’est plus valable. Reconnectez-vous.",
  compte_indisponible: "Ce compte n’est plus actif. Contactez votre établissement.",
};

// Comptes créés par « flask --app app creer-comptes-demo » (mot de passe dans le README).
const DEMO = [
  ["Patiente", "patiente@amal.test"],
  ["Médecin", "medecin@amal.test"],
  ["Admin hôpital", "hopital@amal.test"],
  ["Admin ML", "ml@amal.test"],
];

export default function Connexion() {
  const { utilisateur, connexion } = useAuth();
  const naviguer = useNavigate();
  const { state } = useLocation();
  const [email, setEmail] = useState("");
  const [mdp, setMdp] = useState("");
  const [rester, setRester] = useState(false);
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [secousse, setSecousse] = useState(0);

  if (utilisateur && !envoi) return <Navigate to={ESPACES[utilisateur.role].chemin} replace />;

  const envoyer = async (ev) => {
    ev.preventDefault();
    setErreur("");
    if (!email.trim() || !mdp) {
      setErreur("Saisissez votre adresse e-mail et votre mot de passe.");
      setSecousse((s) => s + 1);
      return;
    }
    setEnvoi(true);
    try {
      const d = await connexion(email.trim(), mdp, rester);
      // Retour à la page demandée si elle appartient à l'espace de ce rôle
      const depuis = state?.depuis;
      naviguer(depuis && depuis.startsWith(d.espace) ? depuis : d.espace, { replace: true });
    } catch (err) {
      setErreur(err.message);
      setSecousse((s) => s + 1);
      setEnvoi(false);
    }
  };

  return (
    <CadreAuth titre="Se connecter" sousTitre="Chaque profil arrive directement dans son espace.">
      <AnimatePresence>
        {state?.raison && RAISONS[state.raison] && (
          <motion.div className="bandeau bandeau-info" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
            {RAISONS[state.raison]}
          </motion.div>
        )}
      </AnimatePresence>

      <motion.form className="formulaire" onSubmit={envoyer} noValidate animate={secousse ? { x: [0, -10, 9, -6, 4, 0] } : {}} transition={{ duration: 0.45 }} key={secousse}>
        <AnimatePresence>
          {erreur && (
            <motion.div className="bandeau bandeau-erreur" role="alert" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
              {erreur}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="champ">
          <label htmlFor="cx-email">Adresse e-mail</label>
          <input id="cx-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <ChampMotDePasse id="cx-mdp" label="Mot de passe" value={mdp} onChange={(e) => setMdp(e.target.value)} />

        <div className="ligne-entre">
          <label className="case">
            <input type="checkbox" checked={rester} onChange={(e) => setRester(e.target.checked)} />
            <span>Rester connecté 7 jours</span>
          </label>
          <Link to="/mot-de-passe-oublie" className="lien-prune">Mot de passe oublié ?</Link>
        </div>

        <button className="btn btn-plein btn-large" type="submit" disabled={envoi}>
          {envoi ? <span className="rond-attente" aria-hidden="true" /> : null}
          {envoi ? "Connexion…" : <>Se connecter <Fleche /></>}
        </button>
      </motion.form>

      <p className="auth-bas">Pas encore de compte ? <Link to="/inscription" className="lien-prune">Créer un compte</Link></p>

      {import.meta.env.DEV && (
        <div className="demo">
          <span className="demo-titre">Comptes de démonstration (développement)</span>
          <div className="demo-boutons">
            {DEMO.map(([role, adresse]) => (
              <button key={adresse} type="button" className="demo-bouton" onClick={() => setEmail(adresse)}>{role}</button>
            ))}
          </div>
        </div>
      )}
    </CadreAuth>
  );
}
