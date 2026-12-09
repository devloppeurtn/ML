import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { appel } from "../../api";
import { useDonnees } from "../commun/useDonnees";
import { Chargement, Erreur, TetePage, Vide } from "../commun/Etats";
import { dateHeure } from "../commun/format";
import { p100 } from "./VueEnsemble";

const taille = (o) => (o > 1e6 ? `${(o / 1e6).toFixed(1).replace(".", ",")} Mo` : `${Math.ceil(o / 1e3)} ko`);

export default function Registre() {
  const { donnees: d, erreur, chargement, recharger } = useDonnees("/admin-ml/modeles");
  const [ouvert, setOuvert] = useState(null);
  const [motif, setMotif] = useState("");
  const [envoi, setEnvoi] = useState({ etat: null, message: null });

  if (chargement) return <Chargement />;
  if (erreur) return <Erreur erreur={erreur} recharger={recharger} />;

  const activer = async (e) => {
    e.preventDefault();
    setEnvoi({ etat: "en_cours" });
    try {
      await appel("/admin-ml/modeles/activer", { methode: "POST", corps: { fichier: ouvert, motif } });
      setEnvoi({ etat: "ok", message: `${ouvert} est maintenant en service. Les médecins ont été prévenus.` });
      setOuvert(null);
      setMotif("");
      recharger();
    } catch (err) {
      setEnvoi({ etat: "erreur", message: err.champs?.motif || err.message });
    }
  };

  return (
    <>
      <TetePage surtitre="Registre" titre={<>Modèles <em>disponibles</em></>}
        texte={`Les fichiers .joblib exportés par le notebook (cellule 7.4) sont déposés dans ${d.dossier} sur le serveur. Chacun est vérifié sur le jeu de test avant de pouvoir être mis en service.`} />
      {d.hors_dossier && <p className="bandeau bandeau-info">Le modèle en service vient de MODELE_PATH ({d.hors_dossier}). Activer un modèle ci-dessous le remplace.</p>}
      <AnimatePresence>{envoi.etat === "ok" && <motion.p className="bandeau bandeau-succes" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{envoi.message}</motion.p>}</AnimatePresence>

      {d.fichiers.length === 0 && <Vide titre="Aucun modèle" texte="Déposez modele_amal.joblib dans le dossier des modèles du serveur." />}
      <div className="liste-modeles">
        {d.fichiers.map((f, i) => (
          <motion.article key={f.fichier} className={`carte carte-modele ${f.actif ? "actif" : ""} ${f.erreurs.length ? "invalide" : ""}`}
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}>
            <header>
              <div>
                <h2>{f.nom || f.fichier}</h2>
                <p className="texte-doux"><code>{f.fichier}</code> · {taille(f.taille)} · déposé le {dateHeure(f.modifie_le)} · empreinte <code title={f.empreinte}>{f.empreinte.slice(0, 12)}…</code></p>
              </div>
              {f.actif ? <span className="pastille pastille-actif">En service</span>
                : f.erreurs.length ? <span className="pastille pastille-erreur">Invalide</span>
                : <button className="btn btn-contour btn-petit" onClick={() => { setOuvert(f.fichier); setEnvoi({}); }}>Mettre en service</button>}
            </header>
            {f.verification && (
              <dl className="mini-metriques">
                <div><dt>Seuil</dt><dd>{f.seuil.toFixed(2).replace(".", ",")}</dd></div>
                <div><dt>Rappel</dt><dd className={f.verification.rappel < 0.98 ? "texte-alerte" : ""}>{p100(f.verification.rappel)}</dd></div>
                <div><dt>Spécificité</dt><dd>{p100(f.verification.specificite)}</dd></div>
                <div><dt>AUC</dt><dd>{p100(f.verification.auc)}</dd></div>
                <div><dt>FN / FP</dt><dd>{f.verification.faux_negatifs} / {f.verification.faux_positifs}</dd></div>
              </dl>
            )}
            {[...f.erreurs.map((t) => ["erreur", t]), ...f.avertissements.map((t) => ["avert", t])].length > 0 && (
              <ul className="messages-modele">
                {f.erreurs.map((t) => <li key={t} className="erreur">{t}</li>)}
                {f.avertissements.map((t) => <li key={t}>{t}</li>)}
              </ul>
            )}
            <AnimatePresence>
              {ouvert === f.fichier && (
                <motion.form className="form-activation" onSubmit={activer} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
                  <label className="champ">
                    <span>Pourquoi changer de modèle ?</span>
                    <textarea rows={2} value={motif} onChange={(e) => setMotif(e.target.value)} placeholder="Ex. : nouveau modèle du notebook, meilleur F2 en validation croisée" autoFocus />
                  </label>
                  {f.verification?.rappel < 0.98 && <p className="bandeau bandeau-alerte">Ce modèle repère moins de 98 % des cancers sur le jeu de test.</p>}
                  {envoi.etat === "erreur" && <p className="erreur">{envoi.message}</p>}
                  <div className="actions-form">
                    <button type="button" className="lien-bouton" onClick={() => setOuvert(null)}>Annuler</button>
                    <button className="btn btn-prune btn-petit" disabled={envoi.etat === "en_cours" || motif.trim().length < 5}>{envoi.etat === "en_cours" ? "Activation…" : "Confirmer la mise en service"}</button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>
          </motion.article>
        ))}
      </div>

      <section className="carte">
        <div className="carte-tete"><h2>Historique des mises en service</h2></div>
        {d.historique.length === 0 ? <p className="texte-doux">Aucun changement : le serveur utilise le modèle par défaut.</p> : (
          <ol className="frise-activations">
            {d.historique.map((h, i) => (
              <li key={h.id} className={i === 0 ? "courant" : ""}>
                <strong>{h.nom}</strong> <code>{h.fichier}</code>
                <span className="texte-doux">{dateHeure(h.le)} · {h.auteur}</span>
                <p>« {h.motif} »</p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}
