import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import CadreAuth from "../../components/CadreAuth";
import ChampMotDePasse from "../../components/ChampMotDePasse";
import { Check, Fleche } from "../../components/Icones";
import { appel } from "../../api";

export default function Reinitialiser() {
  const [params] = useSearchParams();
  const jetonLien = params.get("jeton") || "";
  const [mdp, setMdp] = useState("");
  const [mdp2, setMdp2] = useState("");
  const [erreurs, setErreurs] = useState({});
  const [erreurGenerale, setErreurGenerale] = useState(jetonLien ? "" : "Ce lien est incomplet. Demandez un nouveau lien.");
  const [fait, setFait] = useState(false);
  const [envoi, setEnvoi] = useState(false);

  const envoyer = async (ev) => {
    ev.preventDefault();
    const e = {};
    if (mdp.length < 10 || !/\d/.test(mdp) || !/[A-Za-zÀ-ÿ]/.test(mdp)) e.mot_de_passe = "10 caractères minimum, avec au moins une lettre et un chiffre.";
    if (mdp2 !== mdp) e.mdp2 = "Les deux mots de passe ne correspondent pas.";
    setErreurs(e);
    if (Object.keys(e).length) return;
    setEnvoi(true);
    try {
      await appel("/auth/reinitialiser", { methode: "POST", corps: { jeton: jetonLien, mot_de_passe: mdp } });
      setFait(true);
    } catch (err) {
      setErreurs(err.champs || {});
      setErreurGenerale(err.message);
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <CadreAuth titre="Nouveau mot de passe" sousTitre="Choisissez un mot de passe que vous n’utilisez nulle part ailleurs.">
      <AnimatePresence mode="wait">
        {fait ? (
          <motion.div key="ok" className="succes" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}>
            <motion.span className="succes-rond" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 300, damping: 15 }}><Check /></motion.span>
            <h3>Mot de passe modifié</h3>
            <p>Vous pouvez maintenant vous connecter avec votre nouveau mot de passe.</p>
            <Link to="/connexion" className="btn btn-plein">Se connecter <Fleche /></Link>
          </motion.div>
        ) : (
          <motion.form key="form" className="formulaire" onSubmit={envoyer} noValidate exit={{ opacity: 0 }}>
            {erreurGenerale && (
              <div className="bandeau bandeau-erreur" role="alert">
                {erreurGenerale} <Link to="/mot-de-passe-oublie" className="lien-prune">Demander un nouveau lien</Link>
              </div>
            )}
            <ChampMotDePasse id="re-mdp" label="Nouveau mot de passe" value={mdp} onChange={(e) => setMdp(e.target.value)} erreur={erreurs.mot_de_passe} jauge autoComplete="new-password" />
            <ChampMotDePasse id="re-mdp2" label="Confirmer" value={mdp2} onChange={(e) => setMdp2(e.target.value)} erreur={erreurs.mdp2} autoComplete="new-password" />
            <button className="btn btn-plein btn-large" type="submit" disabled={envoi || !jetonLien}>
              {envoi ? <><span className="rond-attente" aria-hidden="true" /> Enregistrement…</> : <>Enregistrer <Fleche /></>}
            </button>
          </motion.form>
        )}
      </AnimatePresence>
    </CadreAuth>
  );
}
