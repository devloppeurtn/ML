import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Ruban } from "../components/Logo";

const dateHeure = (iso) => new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Développement uniquement : les e-mails qu'Amal aurait envoyés (api/courriels_dev/). */
export default function BoiteDeTest() {
  const [etat, setEtat] = useState({ courriels: null, erreur: null });
  const [choisi, setChoisi] = useState(null);

  const charger = () =>
    fetch("/api/dev/courriels")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => { setEtat({ courriels: d.courriels, erreur: null }); setChoisi((c) => c ?? d.courriels[0]?.id ?? null); })
      .catch(() => setEtat({ courriels: null, erreur: "La boîte de test n’existe qu’en développement, sans serveur SMTP configuré." }));
  useEffect(() => {
    charger();
    const minuterie = setInterval(charger, 5000);
    return () => clearInterval(minuterie);
  }, []);

  const vider = async () => {
    await fetch("/api/dev/courriels", { method: "DELETE" });
    setChoisi(null);
    charger();
  };
  const courriel = etat.courriels?.find((c) => c.id === choisi);

  return (
    <main className="bande-serree" style={{ paddingTop: 110 }}>
      <div className="conteneur">
        <motion.header className="espace-tete" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <div>
            <span className="surtitre">Développement</span>
            <h1>Boîte de <em>test</em></h1>
            <p className="lead">Les e-mails qu’Amal envoie (activation, mot de passe oublié, compte validé) arrivent ici au lieu de partir. En production, ils passent par le serveur SMTP réglé dans le fichier .env.</p>
          </div>
          <div className="espace-tete-actions">
            <Link to="/connexion" className="btn btn-contour">Connexion</Link>
            {etat.courriels?.length > 0 && <button className="btn btn-contour" onClick={vider}>Vider la boîte</button>}
          </div>
        </motion.header>
        {etat.erreur && <p className="bandeau bandeau-erreur">{etat.erreur}</p>}
        {etat.courriels?.length === 0 && (
          <div className="etat etat-vide"><Ruban taille={40} /><strong>Aucun e-mail</strong><p>Créez un compte depuis l’espace admin hôpital ou utilisez « Mot de passe oublié ».</p></div>
        )}
        {etat.courriels?.length > 0 && (
          <div className="boite">
            <ul className="boite-liste">
              <AnimatePresence initial={false}>
                {etat.courriels.map((c) => (
                  <motion.li key={c.id} layout initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}>
                    <button className={choisi === c.id ? "actif" : ""} onClick={() => setChoisi(c.id)}>
                      <strong>{c.sujet}</strong>
                      <span>À : {c.a}</span>
                      <span>{dateHeure(c.le)}</span>
                    </button>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
            {courriel && <iframe key={courriel.id} title={courriel.sujet} className="boite-apercu" sandbox="allow-popups allow-popups-to-escape-sandbox" srcDoc={courriel.html.replace("<head>", "<head><base target=\"_blank\">").replace("<html lang=\"fr\">", "<html lang=\"fr\"><head><base target=\"_blank\"></head>")} />}
          </div>
        )}
      </div>
    </main>
  );
}
