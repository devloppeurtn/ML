import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { useDonnees } from "../commun/useDonnees";
import { Chargement, Erreur, TetePage } from "../commun/Etats";
import { Cascade, Compteur, elementCascade } from "../../components/Animations";
import { dateHeure } from "../commun/format";

export const p100 = (x, d = 1) => (x == null ? "—" : `${(x * 100).toFixed(d).replace(".", ",")} %`);
export const intervalle = (iv) => (iv ? `IC 95 % : ${p100(iv[0])} – ${p100(iv[1])}` : null);

export default function VueEnsemble() {
  const { donnees: d, erreur, chargement, recharger } = useDonnees("/admin-ml/vue-ensemble");
  if (chargement) return <Chargement />;
  if (erreur) return <Erreur erreur={erreur} recharger={recharger} />;
  const { modele: m, metriques: mt, production: pr } = d;
  const alertes = [
    ...m.avertissements,
    ...(pr.faux_negatifs_possibles ? [`${pr.faux_negatifs_possibles} cas où l’outil disait « bénin » et le médecin a retenu « malin ». À examiner en priorité.`] : []),
  ];

  return (
    <>
      <TetePage surtitre="Modèle en service" titre={<>{m.nom.split(" (")[0]} <em>{m.developpement ? "· développement" : ""}</em></>}
        texte={`Fichier ${m.fichier}${m.empreinte ? ` · empreinte ${m.empreinte.slice(0, 12)}…` : ""}${d.activation ? ` · activé par ${d.activation.auteur} le ${dateHeure(d.activation.le)}` : " · modèle par défaut"}`}
        actions={<Link to="/admin-ml/modeles" className="btn btn-contour">Gérer les modèles</Link>} />

      {alertes.length > 0 && (
        <motion.ul className="alertes" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}>
          {alertes.map((a) => <li key={a}>{a}</li>)}
        </motion.ul>
      )}

      <Cascade className="grille g4 indicateurs">
        {[
          ["Rappel (test)", mt?.test.rappel, intervalle(mt?.intervalles?.rappel), "indicateur-prune"],
          ["Spécificité (test)", mt?.test.specificite, mt ? `${mt.test.faux_positifs} faux positif${mt.test.faux_positifs > 1 ? "s" : ""}` : null, ""],
          ["AUC (test)", mt?.test.auc, intervalle(mt?.intervalles?.auc), ""],
          ["Seuil de décision", m.seuil, "réglé pour un rappel ≥ 98 %", ""],
        ].map(([titre, v, note, classe]) => (
          <motion.div key={titre} variants={elementCascade} className={`indicateur ${classe}`}>
            <span>{titre}</span>
            <strong>{titre.startsWith("Seuil") ? String(v.toFixed(2)).replace(".", ",") : p100(v)}</strong>
            {note && <small>{note}</small>}
          </motion.div>
        ))}
      </Cascade>
      {!mt && <p className="bandeau bandeau-info">Pas encore de métriques du notebook pour ce modèle : exécutez la cellule 7.5 et déposez le fichier JSON dans <code>api/modeles/</code>.</p>}
      {mt?.note && <p className="note-exemple">{mt.note}</p>}

      <div className="grille-espace egale">
        <section className="carte">
          <div className="carte-tete"><h2>En production</h2><Link to="/admin-ml/surveillance" className="lien-prune">Surveillance</Link></div>
          <dl className="fiche">
            <dt>Prédictions (30 jours)</dt><dd><Compteur valeur={pr.predictions_30j} duree={0.8} /></dd>
            <dt>Dont malignes</dt><dd>{pr.malignes_30j}</dd>
            <dt>Zone grise (± 10 points du seuil)</dt><dd>{pr.zone_grise_30j}</dd>
            <dt>Décisions des médecins</dt><dd>{pr.decisions}</dd>
            <dt>Désaccords avec l’outil</dt><dd className={pr.desaccords ? "texte-alerte" : ""}>{pr.desaccords}{pr.decisions ? ` (${p100(pr.desaccords / pr.decisions, 0)})` : ""}</dd>
          </dl>
        </section>
        <section className="carte">
          <div className="carte-tete"><h2>Vérification au chargement</h2></div>
          {m.verification ? (
            <>
              <p className="texte-doux">Le serveur a rejoué le modèle sur les {m.verification.n_test} cas de test du protocole (30 %, graine 42).</p>
              <dl className="fiche">
                <dt>Rappel</dt><dd>{p100(m.verification.rappel)}</dd>
                <dt>Spécificité</dt><dd>{p100(m.verification.specificite)}</dd>
                <dt>AUC</dt><dd>{p100(m.verification.auc)}</dd>
                <dt>Faux négatifs / positifs</dt><dd>{m.verification.faux_negatifs} / {m.verification.faux_positifs}</dd>
              </dl>
            </>
          ) : <p className="texte-doux">Le modèle actif est chargé depuis MODELE_PATH, hors du dossier des modèles.</p>}
        </section>
      </div>
    </>
  );
}
