import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { appel } from "../../api";
import { useDonnees } from "../commun/useDonnees";
import { Chargement, Erreur, TetePage, Vide } from "../commun/Etats";
import { BarreProba, BarresShap, PastilleClasse } from "../commun/Visuels";
import { MESURES, STATS, nombre, pct } from "../commun/format";

const classeDe = (p, seuil) => (p >= seuil ? "malin" : "benin");
const FILTRES = [["tous", "Tous"], ["malin", "Malins"], ["benin", "Bénins"], ["desaccord", "Désaccords entre modèles"], ["erreur", "Erreurs du modèle retenu"]];

function FicheModele({ modele, mesures }) {
  const [etat, setEtat] = useState({ chargement: true });
  useEffect(() => {
    let actif = true;
    setEtat({ chargement: true });
    appel("/admin-ml/notebook/laboratoire/expliquer", { methode: "POST", corps: { modele: modele.nom, mesures } })
      .then((d) => actif && setEtat({ donnees: d }))
      .catch((e) => actif && setEtat({ erreur: e }));
    return () => { actif = false; };
  }, [modele.nom, mesures]);
  const m = modele.metriques || {};
  const reglages = Object.entries(modele.reglages || {}).filter(([k]) => k !== "type");
  return (
    <motion.div className="labo-fiche" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
      <div className="labo-fiche-grille">
        <div>
          <h4>Pourquoi ce résultat ?</h4>
          {etat.chargement && <p className="texte-doux">Calcul des contributions SHAP…</p>}
          {etat.erreur && <p className="texte-doux">{etat.erreur.message}</p>}
          {etat.donnees && <BarresShap contributions={etat.donnees.contributions} nombre={8} />}
        </div>
        <div>
          <h4>Le modèle dans le notebook</h4>
          <dl className="labo-metriques">
            <div><dt>Rappel (test)</dt><dd>{m.rappel != null ? pct(m.rappel) : "—"}</dd></div>
            <div><dt>Spécificité</dt><dd>{m.specificite != null ? pct(m.specificite) : "—"}</dd></div>
            <div><dt>AUC</dt><dd>{m.auc != null ? pct(m.auc) : "—"}</dd></div>
            <div><dt>F2 (val. croisée)</dt><dd>{m.f2_cv != null ? pct(m.f2_cv) : "—"}</dd></div>
          </dl>
          <p className="labo-type">{modele.reglages?.type} · {modele.bibliotheque}</p>
          {reglages.length > 0 && (
            <ul className="labo-reglages">
              {reglages.slice(0, 10).map(([k, v]) => <li key={k}><code>{k}</code> {String(v)}</li>)}
            </ul>
          )}
        </div>
      </div>
    </motion.div>
  );
}

export default function Laboratoire() {
  const { donnees, erreur, chargement, recharger } = useDonnees("/admin-ml/notebook/laboratoire");
  const [filtre, setFiltre] = useState("tous");
  const [indice, setIndice] = useState(0);
  const [saisie, setSaisie] = useState(null);       // valeurs modifiées à la main (sinon celles du cas)
  const [libre, setLibre] = useState(false);
  const [direct, setDirect] = useState(null);       // résultats calculés par le serveur pour une saisie
  const [calcul, setCalcul] = useState(false);
  const [ouvert, setOuvert] = useState(null);

  const d = donnees;
  const retenu = d?.modele_retenu;
  const seuilRetenu = d?.seuil_retenu ?? 0.5;

  const cas = useMemo(() => {
    if (!d) return [];
    return d.cas.map((c) => {
      // Même règle que le tableau : seuil du notebook pour le modèle retenu, 50 % pour les autres
      const avis = Object.entries(c.probas).filter(([, p]) => p != null)
        .map(([nom, p]) => classeDe(p, nom === retenu ? seuilRetenu : 0.5));
      const desaccord = new Set(avis).size > 1;
      const pr = c.probas[retenu];
      return { ...c, desaccord, erreurRetenu: pr != null && classeDe(pr, seuilRetenu) !== c.reel,
               justes: avis.filter((a) => a === c.reel).length, total: avis.length };
    });
  }, [d, retenu, seuilRetenu]);

  const filtres = useMemo(() => ({
    tous: cas, malin: cas.filter((c) => c.reel === "malin"), benin: cas.filter((c) => c.reel === "benin"),
    desaccord: cas.filter((c) => c.desaccord), erreur: cas.filter((c) => c.erreurRetenu),
  }), [cas]);

  const liste = filtres[filtre] || [];
  const courant = cas[indice];
  const mesures = saisie || courant?.mesures;
  const modifie = saisie != null;

  if (chargement) return <Chargement texte="Chargement des modèles du notebook…" />;
  if (erreur?.code === "export_absent") {
    return (<><TetePage surtitre="Notebook" titre="Laboratoire des modèles" />
      <Vide titre="Pas encore d’export complet" texte="Exécuter la cellule 7.6 du notebook et déposer son export dans api/modeles/notebook/." /></>);
  }
  if (erreur) return <Erreur erreur={erreur} recharger={recharger} />;

  const choisirCas = (i) => { setIndice(i); setSaisie(null); setDirect(null); setOuvert(null); };
  const auHasard = () => { if (liste.length) choisirCas(liste[Math.floor(Math.random() * liste.length)].i); };
  const changerFiltre = (f) => { setFiltre(f); const premier = filtres[f]?.[0]; if (premier) choisirCas(premier.i); };

  const calculer = async () => {
    setCalcul(true);
    try {
      const r = await appel("/admin-ml/notebook/laboratoire/predire", { methode: "POST", corps: { mesures } });
      setDirect(Object.fromEntries(r.resultats.map((x) => [x.nom, x])));
    } catch (e) {
      setDirect({ __erreur: e.message });
    } finally { setCalcul(false); }
  };

  // Probabilité de chaque modèle : celle du notebook pour un cas du test non modifié, sinon le calcul en direct
  const lignes = d.modeles.map((m) => {
    const enDirect = modifie ? direct?.[m.nom] : null;
    const p = modifie ? enDirect?.probabilite ?? null : courant.probas[m.nom];
    const seuil = m.nom === retenu ? seuilRetenu : 0.5;
    return { m, p, seuil, raison: modifie && enDirect && enDirect.probabilite == null ? enDirect.raison : (!m.disponible && modifie ? m.raison : null) };
  });
  const avecP = lignes.filter((l) => l.p != null);
  const nbMalin = avecP.filter((l) => classeDe(l.p, l.seuil) === "malin").length;

  return (
    <>
      <TetePage surtitre="Notebook" titre={<>Laboratoire <em>des modèles</em></>}
        texte="Choisir un cas du jeu de test (ou saisir des valeurs) et comparer la réponse de chaque modèle du notebook, avec son explication." />

      <motion.section className="carte labo-choix" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <div className="labo-filtres" role="tablist">
          {FILTRES.map(([f, nom]) => (
            <button key={f} type="button" role="tab" aria-selected={filtre === f} className={filtre === f ? "actif" : ""} onClick={() => changerFiltre(f)}>
              {nom} <span>{filtres[f]?.length ?? 0}</span>
            </button>
          ))}
        </div>
        <div className="labo-cas">
          <label className="champ">
            <span>Cas du jeu de test ({liste.length})</span>
            <select value={indice} onChange={(e) => choisirCas(Number(e.target.value))}>
              {!liste.some((c) => c.i === indice) && courant && <option value={indice}>Cas {courant.i + 1}</option>}
              {liste.map((c) => (
                <option key={c.i} value={c.i}>
                  Cas {c.i + 1} · {c.reel === "malin" ? "malin" : "bénin"} réel · {c.justes}/{c.total} modèles justes
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="btn btn-contour btn-petit" onClick={auHasard}>Un cas au hasard</button>
          <label className="nb-option labo-libre">
            <input type="checkbox" checked={libre} onChange={(e) => setLibre(e.target.checked)} /> Modifier les valeurs
          </label>
        </div>

        <AnimatePresence>
          {libre && (
            <motion.div className="labo-saisie" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
              {STATS.map(([s, nomStat]) => (
                <fieldset key={s}>
                  <legend>{nomStat}</legend>
                  {MESURES.map(([m, nomMesure]) => {
                    const col = `${m}_${s}`;
                    const plage = d.plages[col];
                    return (
                      <label key={col} className="labo-mesure" title={plage ? `Dans WDBC : ${nombre(plage.min)} à ${nombre(plage.max)}` : undefined}>
                        <span>{nomMesure}</span>
                        <input type="number" step="any" min="0" value={mesures[col]}
                          onChange={(e) => { setSaisie({ ...mesures, [col]: e.target.value }); setDirect(null); setOuvert(null); }} />
                      </label>
                    );
                  })}
                </fieldset>
              ))}
              <div className="labo-actions">
                <button type="button" className="btn btn-prune btn-petit" onClick={calculer} disabled={calcul}>{calcul ? "Calcul…" : "Lancer les modèles"}</button>
                {modifie && <button type="button" className="btn btn-contour btn-petit" onClick={() => { setSaisie(null); setDirect(null); }}>Revenir aux valeurs du cas</button>}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.section>

      <motion.section className="carte labo-resultats" key={`${indice}-${modifie}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <header className="labo-resume">
          <div>
            <h2>{modifie ? "Valeurs modifiées" : `Cas ${courant.i + 1}`}</h2>
            <p className="texte-doux">
              {modifie ? (direct ? "Résultats calculés en direct par le serveur." : "Lancer les modèles pour voir leurs réponses.")
                : "Probabilités calculées par le notebook sur ce cas du test."}
            </p>
          </div>
          <div className="labo-verdict">
            {!modifie && <span>Diagnostic réel <PastilleClasse classe={courant.reel} /></span>}
            {avecP.length > 0 && <span><strong>{nbMalin}</strong> modèle{nbMalin > 1 ? "s" : ""} sur {avecP.length} répond{nbMalin > 1 ? "ent" : ""} « malin »</span>}
          </div>
        </header>
        {direct?.__erreur && <p className="bandeau bandeau-erreur">{direct.__erreur}</p>}

        <div className="labo-table" role="table">
          <div className="labo-ligne labo-tete" role="row">
            <span>Modèle</span><span>Probabilité de malignité</span><span>Réponse</span><span>{modifie ? "" : "Juste ?"}</span><span />
          </div>
          {lignes.map(({ m, p, seuil, raison }) => {
            const classe = p != null ? classeDe(p, seuil) : null;
            const juste = !modifie && classe ? classe === courant.reel : null;
            const peutExpliquer = m.disponible && mesures;
            return (
              <div key={m.nom} className={`labo-bloc ${m.retenu ? "labo-retenu" : ""}`}>
                <div className="labo-ligne" role="row">
                  <span className="labo-nom"><strong>{m.nom}</strong>{m.retenu && <em>retenu · seuil {String(seuil).replace(".", ",")}</em>}</span>
                  <span>{p != null ? <BarreProba p={p} seuil={seuil} /> : <span className="texte-doux">{raison || (modifie ? "—" : "Non exporté")}</span>}</span>
                  <span>{classe && <PastilleClasse classe={classe} />}</span>
                  <span className={juste == null ? "" : juste ? "labo-juste" : "labo-faux"}>{juste == null ? "" : juste ? "Oui" : "Non"}</span>
                  <span>
                    {peutExpliquer && (
                      <button type="button" className="btn btn-contour btn-petit" aria-expanded={ouvert === m.nom}
                        onClick={() => setOuvert(ouvert === m.nom ? null : m.nom)}>{ouvert === m.nom ? "Fermer" : "Expliquer"}</button>
                    )}
                  </span>
                </div>
                <AnimatePresence>{ouvert === m.nom && <FicheModele modele={m} mesures={mesures} />}</AnimatePresence>
              </div>
            );
          })}
        </div>
        <p className="texte-doux labo-note">
          Chaque modèle répond « malin » au-dessus de 50 %, sauf le modèle retenu, qui utilise le seuil choisi dans le notebook
          ({pct(seuilRetenu, 0)}) pour repérer au moins 98 % des cancers.
        </p>
      </motion.section>
    </>
  );
}
