import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { useAuth } from "../../auth/AuthContext";
import { useDonnees } from "../commun/useDonnees";
import { Chargement, Erreur, TetePage } from "../commun/Etats";
import { Cascade, elementCascade } from "../../components/Animations";
import { Ruban } from "../../components/Logo";
import { date } from "../commun/format";
import { CONCLUSION, heure, jourLong } from "./textes";

function NonRelie() {
  return (
    <motion.section className="carte accueil-attente" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <Ruban anime taille={56} />
      <h2>Votre espace est prêt</h2>
      <p>
        Votre médecin doit maintenant relier votre dossier à ce compte. Donnez-lui l’adresse e-mail
        avec laquelle vous vous êtes inscrite : vos résultats apparaîtront ici dès qu’il les aura interprétés.
      </p>
    </motion.section>
  );
}

export default function Accueil() {
  const { utilisateur } = useAuth();
  const { donnees: d, erreur, chargement, recharger } = useDonnees("/patiente/accueil");
  const prenom = utilisateur?.nom.split(" ")[0];

  return (
    <>
      <TetePage
        surtitre="Votre espace"
        titre={<>Bonjour, <em>{prenom}</em></>}
        texte={d?.dossier_relie ? `Suivie par ${d.medecins.join(" et ")}.` : null}
      />
      {chargement && <Chargement />}
      {erreur && <Erreur erreur={erreur} recharger={recharger} />}
      {d && !d.dossier_relie && <NonRelie />}
      {d && d.dossier_relie && (
        <Cascade className="grille-accueil">
          <motion.div variants={elementCascade} className="carte tuile tuile-large">
            <span className="tuile-titre">Mon dernier résultat</span>
            {d.dernier_resultat ? (
              <>
                <strong className={`tuile-conclusion ton-${CONCLUSION[d.dernier_resultat.conclusion].ton}`}>
                  {CONCLUSION[d.dernier_resultat.conclusion].titre}
                </strong>
                <p>Examen du {date(d.dernier_resultat.date)}, interprété par {d.dernier_resultat.medecin}.</p>
                <Link to={`/patiente/resultats/${d.dernier_resultat.id}`} className="btn btn-plein btn-petit">Lire le compte rendu</Link>
              </>
            ) : (
              <p>Aucun résultat interprété pour l’instant.</p>
            )}
            {d.en_cours > 0 && (
              <p className="tuile-note">
                <span className="point-pulse" aria-hidden="true" />
                {d.en_cours === 1 ? "Une analyse est" : `${d.en_cours} analyses sont`} en cours d’interprétation par votre médecin.
              </p>
            )}
          </motion.div>

          <motion.div variants={elementCascade} className="carte tuile">
            <span className="tuile-titre">Prochain rendez-vous</span>
            {d.prochain_rdv ? (
              <>
                <strong className="tuile-date">{jourLong(d.prochain_rdv.date_heure)}</strong>
                <p>à {heure(d.prochain_rdv.date_heure)} avec {d.prochain_rdv.medecin}<br />{d.prochain_rdv.motif}</p>
              </>
            ) : (
              <p>Aucun rendez-vous prévu{d.demandes_rdv ? ` · ${d.demandes_rdv} demande${d.demandes_rdv > 1 ? "s" : ""} en attente` : ""}.</p>
            )}
            <Link to="/patiente/rendez-vous" className="lien-prune">{d.prochain_rdv ? "Mes rendez-vous" : "Demander un rendez-vous"}</Link>
          </motion.div>

          <motion.div variants={elementCascade} className="carte tuile">
            <span className="tuile-titre">Messages</span>
            <strong className="tuile-chiffre">{d.non_lues}</strong>
            <p>{d.non_lues ? `notification${d.non_lues > 1 ? "s" : ""} non lue${d.non_lues > 1 ? "s" : ""}` : "Vous êtes à jour."}</p>
            <Link to="/patiente/notifications" className="lien-prune">Voir mes notifications</Link>
          </motion.div>
        </Cascade>
      )}
      <p className="disclaimer-espace">
        Amal aide votre médecin à analyser les prélèvements. C’est toujours lui qui conclut, et il reste votre interlocuteur pour toute question.
      </p>
    </>
  );
}
