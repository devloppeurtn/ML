import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { useAuth } from "../../auth/AuthContext";
import { useDonnees } from "../commun/useDonnees";
import { Chargement, Erreur, TetePage, Vide } from "../commun/Etats";
import { BarreProba, PastilleClasse, PastilleStatut } from "../commun/Visuels";
import { Compteur, Cascade, elementCascade } from "../../components/Animations";
import { dateHeure } from "../commun/format";
import { Plus } from "./icones";

export function Semaines({ semaines }) {
  const max = Math.max(...semaines.map((s) => s.benin + s.malin), 1);
  return (
    <div className={`semaines ${semaines.length > 8 ? "semaines-denses" : ""}`} style={{ gridTemplateColumns: `repeat(${semaines.length}, minmax(0, 1fr))` }}>
      {semaines.map((s, i) => {
        const total = s.benin + s.malin;
        const dense = semaines.length > 8;
        const debut = new Date(s.debut).toLocaleDateString("fr-FR", dense ? { day: "2-digit", month: "2-digit" } : { day: "numeric", month: "short" });
        return (
          <div className="semaine" key={s.debut}>
            <div className="semaine-colonne" title={`${s.benin} bénin(s), ${s.malin} malin(s)`}>
              <span className="semaine-total">{total || ""}</span>
              <motion.i className="fond-malin" initial={{ height: 0 }} animate={{ height: `${(s.malin / max) * 100}%` }} transition={{ delay: 0.2 + i * 0.07, duration: 0.7 }} />
              <motion.i className="fond-benin" initial={{ height: 0 }} animate={{ height: `${(s.benin / max) * 100}%` }} transition={{ delay: 0.3 + i * 0.07, duration: 0.7 }} />
            </div>
            <span className="semaine-date">{i === semaines.length - 1 ? (dense ? "Cette sem." : "Cette semaine") : debut}</span>
          </div>
        );
      })}
    </div>
  );
}

export function TableAnalyses({ analyses, avecPatiente = true }) {
  const naviguer = useNavigate();
  return (
    <div className="tableau-defile">
      <table className="tableau">
        <thead>
          <tr><th>Date</th>{avecPatiente && <th>Patiente</th>}<th>Résultat</th><th>Probabilité</th><th>Statut</th></tr>
        </thead>
        <tbody>
          {analyses.map((a) => (
            <tr key={a.id} className="ligne-cliquable" tabIndex={0} onClick={() => naviguer(`/medecin/analyses/${a.id}`)} onKeyDown={(e) => e.key === "Enter" && naviguer(`/medecin/analyses/${a.id}`)}>
              <td>{dateHeure(a.cree_le)}</td>
              {avecPatiente && <td>{a.patiente.nom}</td>}
              <td><PastilleClasse classe={a.classe} /></td>
              <td><BarreProba p={a.probabilite} seuil={a.seuil} /></td>
              <td><PastilleStatut statut={a.statut} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function TableauDeBord() {
  const { utilisateur } = useAuth();
  const { donnees: d, erreur, chargement, recharger } = useDonnees("/medecin/tableau-de-bord");
  const aujourdhui = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });

  return (
    <>
      <TetePage
        surtitre={aujourdhui}
        titre={<>Bonjour, <em>{utilisateur?.nom}</em></>}
        texte={d ? (d.a_interpreter ? `${d.a_interpreter} résultat${d.a_interpreter > 1 ? "s attendent" : " attend"} votre interprétation.` : "Tous vos résultats sont interprétés.") : null}
        actions={<Link to="/medecin/analyse" className="btn btn-plein"><Plus /> Nouvelle analyse</Link>}
      />
      {chargement && <Chargement />}
      {erreur && <Erreur erreur={erreur} recharger={recharger} />}
      {d && (
        <>
          <Cascade className="grille g4 indicateurs">
            {[
              ["Patientes suivies", d.patientes, ""],
              ["Analyses (30 jours)", d.analyses_30j, ""],
              ["Malignes (30 jours)", d.malignes_30j, "indicateur-alerte"],
              ["À interpréter", d.a_interpreter, "indicateur-prune"],
            ].map(([titre, valeur, classe]) => (
              <motion.div key={titre} variants={elementCascade} className={`indicateur ${classe}`}>
                <span>{titre}</span>
                <strong><Compteur valeur={valeur} duree={1} /></strong>
              </motion.div>
            ))}
          </Cascade>

          <div className="grille-espace">
            <section className="carte">
              <div className="carte-tete">
                <h2>Six dernières semaines</h2>
                <span className="legende-mini"><i className="fond-benin" /> Bénin <i className="fond-malin" /> Malin</span>
              </div>
              <Semaines semaines={d.semaines} />
            </section>
            <section className="carte">
              <div className="carte-tete"><h2>À interpréter</h2></div>
              {d.en_attente.length === 0 ? (
                <Vide titre="Rien en attente" texte="Chaque résultat a reçu votre décision." />
              ) : (
                <ul className="liste-attente">
                  {d.en_attente.map((a) => (
                    <li key={a.id}>
                      <Link to={`/medecin/analyses/${a.id}`}>
                        <span><strong>{a.patiente.nom}</strong><small>{dateHeure(a.cree_le)}</small></span>
                        <PastilleClasse classe={a.classe} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="carte">
            <div className="carte-tete">
              <h2>Dernières analyses</h2>
              <Link to="/medecin/patientes" className="lien-prune">Toutes mes patientes</Link>
            </div>
            {d.dernieres.length ? <TableAnalyses analyses={d.dernieres} /> : (
              <Vide titre="Aucune analyse pour l’instant" texte="Lancez votre première classification." action={<Link to="/medecin/analyse" className="btn btn-plein btn-petit">Nouvelle analyse</Link>} />
            )}
          </section>
        </>
      )}
    </>
  );
}
