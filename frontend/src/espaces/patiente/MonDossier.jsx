import { motion } from "framer-motion";
import { useDonnees } from "../commun/useDonnees";
import { Chargement, Erreur, TetePage, Vide } from "../commun/Etats";
import { ANTECEDENTS, BRCA, DENSITES, date, dateHeure } from "../commun/format";

export default function MonDossier() {
  const { donnees: d, erreur, chargement, recharger } = useDonnees("/patiente/dossier");
  return (
    <>
      <TetePage surtitre="Informations" titre={<>Mon <em>dossier</em></>}
        texte="Ces informations sont tenues à jour par votre médecin. Signalez-lui toute erreur." />
      {chargement && <Chargement />}
      {erreur && <Erreur erreur={erreur} recharger={recharger} />}
      {d && d.dossiers.length === 0 && <section className="carte"><Vide titre="Dossier pas encore relié" texte="Votre médecin doit relier votre dossier à ce compte." /></section>}
      {d && d.dossiers.length > 0 && (
        <div className="grille-espace">
          <div className="pile">
            {d.dossiers.map((p) => (
              <motion.section key={p.id} className="carte" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
                <h2>{p.nom}</h2>
                <dl className="fiche">
                  <dt>Médecin</dt><dd>{p.medecin}</dd>
                  <dt>Date de naissance</dt><dd>{p.date_naissance ? date(p.date_naissance) : "—"}</dd>
                  <dt>E-mail</dt><dd>{p.email || "—"}</dd>
                  <dt>Téléphone</dt><dd>{p.telephone || "—"}</dd>
                  <dt>Antécédents familiaux</dt><dd>{ANTECEDENTS[p.antecedents]}</dd>
                  <dt>Test génétique BRCA</dt><dd>{BRCA[p.brca]}</dd>
                  <dt>Densité mammaire</dt><dd>{p.densite ? DENSITES[p.densite] : "Non renseignée"}</dd>
                </dl>
              </motion.section>
            ))}
          </div>
          <motion.section className="carte" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
            <h2>Notes de votre médecin</h2>
            {d.observations.length === 0 ? <Vide titre="Aucune note partagée" /> : (
              <ul className="fil">
                {d.observations.map((o) => (
                  <li key={o.id}><p>{o.texte}</p><small>{o.auteur} · {dateHeure(o.cree_le)}</small></li>
                ))}
              </ul>
            )}
          </motion.section>
        </div>
      )}
    </>
  );
}
