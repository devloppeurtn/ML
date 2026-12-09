import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { useDonnees } from "../commun/useDonnees";
import { Chargement, Erreur, TetePage } from "../commun/Etats";
import { Cascade, Compteur, elementCascade } from "../../components/Animations";
import { Semaines } from "../medecin/TableauDeBord";
import { dateHeure } from "../commun/format";

const delai = (h) => (h == null ? "—" : h < 48 ? `${String(h).replace(".", ",")} h` : `${(h / 24).toFixed(1).replace(".", ",")} j`);
const pourcent = (x) => (x == null ? "—" : `${Math.round(x * 100)} %`);

/** Anneau : part des décisions où le médecin retient la même conclusion que l'outil. */
function Anneau({ valeur, decisions, contestees }) {
  const r = 70, c = 2 * Math.PI * r;
  return (
    <div className="anneau">
      <svg viewBox="0 0 170 170" role="img" aria-label={`Concordance ${pourcent(valeur)}`}>
        <circle cx="85" cy="85" r={r} fill="none" stroke="var(--creme-2)" strokeWidth="14" />
        {valeur != null && (
          <motion.circle cx="85" cy="85" r={r} fill="none" stroke="var(--prune)" strokeWidth="14" strokeLinecap="round"
            transform="rotate(-90 85 85)" strokeDasharray={c}
            initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - valeur) }} transition={{ duration: 1.2, ease: "easeOut" }} />
        )}
        <text x="85" y="94" textAnchor="middle" className="anneau-valeur">{pourcent(valeur)}</text>
      </svg>
      <p>
        {valeur == null ? "Pas encore de décision sur 90 jours." :
          <>Sur {decisions} décision{decisions > 1 ? "s" : ""} des 90 derniers jours, les médecins ont retenu la même conclusion que l’outil. {contestees} résultat{contestees > 1 ? "s ont" : " a"} été contesté{contestees > 1 ? "s" : ""}.</>}
      </p>
    </div>
  );
}

export default function TableauDeBordHopital() {
  const { donnees: d, erreur, chargement, recharger } = useDonnees("/admin-hopital/tableau-de-bord");
  return (
    <>
      <TetePage surtitre="Établissement" titre={<>Vue d’ensemble de l’<em>activité</em></>}
        texte="Comptes, analyses et délais de prise en charge. Aucune donnée médicale détaillée n’apparaît ici." />
      {chargement && <Chargement />}
      {erreur && <Erreur erreur={erreur} recharger={recharger} />}
      {d && (
        <>
          {d.medecins_a_verifier > 0 && (
            <motion.div className="bandeau bandeau-info bandeau-action" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}>
              <span><strong>{d.medecins_a_verifier}</strong> compte{d.medecins_a_verifier > 1 ? "s" : ""} médecin attend{d.medecins_a_verifier > 1 ? "ent" : ""} la vérification du numéro RPPS.</span>
              <Link to="/admin-hopital/comptes?statut=en_attente" className="btn btn-plein btn-petit">Vérifier</Link>
            </motion.div>
          )}
          <Cascade className="grille g3 indicateurs">
            {[
              ["Médecins actifs", d.comptes.medecin, `${d.comptes.patiente} compte${d.comptes.patiente > 1 ? "s" : ""} patiente · ${d.dossiers} dossiers`, ""],
              ["Analyses (30 jours)", d.analyses_30j, `dont ${d.malignes_30j} suspicion${d.malignes_30j > 1 ? "s" : ""} de malignité`, ""],
              ["À interpréter", d.en_attente, d.en_retard ? `dont ${d.en_retard} depuis plus de 48 h` : "aucune en retard", d.en_retard ? "indicateur-alerte" : ""],
              ["Délai d’interprétation", null, "moyenne sur 90 jours", "", delai(d.delai_heures)],
              ["Rendez-vous à venir", d.rdv_a_venir, `${d.rdv_demandes} demande${d.rdv_demandes > 1 ? "s" : ""} en attente de réponse`, ""],
              ["Concordance", null, "médecins et outil d’aide", "indicateur-prune", pourcent(d.concordance)],
            ].map(([titre, valeur, note, classe, texte]) => (
              <motion.div key={titre} variants={elementCascade} className={`indicateur ${classe}`}>
                <span>{titre}</span>
                <strong>{texte ?? <Compteur valeur={valeur} duree={1} />}</strong>
                <small>{note}</small>
              </motion.div>
            ))}
          </Cascade>

          <div className="grille-espace">
            <section className="carte">
              <div className="carte-tete">
                <h2>Analyses par semaine</h2>
                <span className="legende-mini"><i className="fond-benin" /> Bénin <i className="fond-malin" /> Malin</span>
              </div>
              <Semaines semaines={d.semaines} />
            </section>
            <section className="carte">
              <div className="carte-tete"><h2>Concordance</h2></div>
              <Anneau valeur={d.concordance} decisions={d.decisions_90j} contestees={d.contestees_90j} />
            </section>
          </div>

          <section className="carte">
            <div className="carte-tete">
              <h2>Activité par médecin</h2>
              <Link to="/admin-hopital/journal" className="lien-prune">Journal des analyses</Link>
            </div>
            <div className="tableau-defile">
              <table className="tableau">
                <thead><tr><th>Médecin</th><th className="droite">Dossiers</th><th className="droite">Analyses (30 j)</th><th className="droite">À interpréter</th><th className="droite">Délai moyen</th><th className="droite">Concordance</th><th>Dernière connexion</th></tr></thead>
                <tbody>
                  {d.par_medecin.map((m, i) => (
                    <motion.tr key={m.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.04 }}>
                      <td><strong>{m.nom}</strong></td>
                      <td className="droite num">{m.patientes}</td>
                      <td className="droite num">{m.analyses_30j}</td>
                      <td className={`droite num ${m.en_attente ? "texte-alerte" : ""}`}>{m.en_attente}</td>
                      <td className="droite num">{delai(m.delai_heures)}</td>
                      <td className="droite num">{pourcent(m.concordance)}</td>
                      <td>{m.derniere_connexion ? dateHeure(m.derniere_connexion) : "Jamais"}</td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  );
}
