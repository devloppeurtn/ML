import { useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import CadreAuth from "../../components/CadreAuth";
import { Fleche, Mail } from "../../components/Icones";
import { appel } from "../../api";

export default function MotDePasseOublie() {
  const [email, setEmail] = useState("");
  const [erreur, setErreur] = useState("");
  const [reponse, setReponse] = useState(null);
  const [envoi, setEnvoi] = useState(false);

  const envoyer = async (ev) => {
    ev.preventDefault();
    setErreur("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setErreur("Adresse e-mail invalide.");
      return;
    }
    setEnvoi(true);
    try {
      setReponse(await appel("/auth/mot-de-passe-oublie", { methode: "POST", corps: { email: email.trim() } }));
    } catch (err) {
      setErreur(err.message);
    } finally {
      setEnvoi(false);
    }
  };

  // Le lien de test ne doit renvoyer que vers une page de ce site
  const lienDev = reponse?.lien_dev ? new URL(reponse.lien_dev).pathname + new URL(reponse.lien_dev).search : null;

  return (
    <CadreAuth titre="Mot de passe oublié" sousTitre="Nous envoyons un lien personnel, valable 30 minutes et utilisable une seule fois.">
      <AnimatePresence mode="wait">
        {reponse ? (
          <motion.div key="ok" className="succes" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}>
            <motion.span className="succes-rond" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 300, damping: 15 }}>
              <Mail />
            </motion.span>
            <p>{reponse.message}</p>
            <p className="note-exemple">Pensez à vérifier vos courriers indésirables.</p>
            {lienDev && (
              <div className="demo">
                <span className="demo-titre">Développement : l’e-mail est dans la boîte de test</span>
                <Link to="/boite-de-test" className="lien-prune">Ouvrir la boîte de test</Link>
                <Link to={lienDev} className="lien-prune">Ouvrir directement le lien</Link>
              </div>
            )}
            <Link to="/connexion" className="btn btn-contour">Retour à la connexion</Link>
          </motion.div>
        ) : (
          <motion.form key="form" className="formulaire" onSubmit={envoyer} noValidate exit={{ opacity: 0 }}>
            <div className={`champ ${erreur ? "invalide" : ""}`}>
              <label htmlFor="mo-email">Adresse e-mail du compte</label>
              <input id="mo-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              {erreur && <span className="erreur">{erreur}</span>}
            </div>
            <button className="btn btn-plein btn-large" type="submit" disabled={envoi}>
              {envoi ? <><span className="rond-attente" aria-hidden="true" /> Envoi…</> : <>Envoyer le lien <Fleche /></>}
            </button>
            <p className="auth-bas"><Link to="/connexion" className="lien-prune">Retour à la connexion</Link></p>
          </motion.form>
        )}
      </AnimatePresence>
    </CadreAuth>
  );
}
