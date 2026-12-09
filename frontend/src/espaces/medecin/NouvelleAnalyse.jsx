import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { appel, jeton } from "../../api";
import { useDonnees } from "../commun/useDonnees";
import { Chargement, Erreur, TetePage, Vide } from "../commun/Etats";
import { COLONNES, MESURES, STATS, libelle, nombre } from "../commun/format";
import { Ruban } from "../../components/Logo";
import { Fiole, Televerser } from "./icones";

const ETAPES = ["Vérification des 30 mesures", "Prétraitement identique à l’entraînement", "Prédiction", "Explication SHAP"];
const vides = () => Object.fromEntries(COLONNES.map((c) => [c, ""]));

export default function NouvelleAnalyse() {
  const naviguer = useNavigate();
  const [params] = useSearchParams();
  const patientes = useDonnees("/medecin/patientes");
  const modele = useDonnees("/medecin/modele");
  const [patienteId, setPatienteId] = useState(params.get("patiente") || "");
  const [valeurs, setValeurs] = useState(vides);
  const [source, setSource] = useState("saisie");
  const [erreurs, setErreurs] = useState({});
  const [message, setMessage] = useState(null);
  const [etape, setEtape] = useState(-1);
  const [extrait, setExtrait] = useState(null); // { sources, aVerifier, methode, nom } après lecture d'un document
  const [verifie, setVerifie] = useState(false);
  const [lecture, setLecture] = useState(false);
  const champFichier = useRef(null);

  const remplies = useMemo(() => COLONNES.filter((c) => String(valeurs[c]).trim() !== "").length, [valeurs]);
  const plages = modele.donnees?.plages;

  useEffect(() => {
    if (!patienteId && patientes.donnees?.patientes?.length === 1) setPatienteId(String(patientes.donnees.patientes[0].id));
  }, [patientes.donnees, patienteId]);

  const changer = (c, v) => {
    setValeurs((s) => ({ ...s, [c]: v }));
    if (erreurs[c]) setErreurs(({ [c]: _, ...reste }) => reste);
    if (extrait?.aVerifier.includes(c)) setExtrait((x) => ({ ...x, aVerifier: x.aVerifier.filter((y) => y !== c) }));
  };

  const remplir = (mesures, origine, infos = null) => {
    setValeurs(Object.fromEntries(COLONNES.map((c) => [c, mesures[c] == null ? "" : String(mesures[c]).replace(".", ",")])));
    setErreurs({});
    setSource(origine);
    setExtrait(infos);
    setVerifie(false);
  };

  const exemple = async (type) => {
    const d = await appel("/medecin/exemples");
    remplir(d[type], "saisie");
    setMessage({ ton: "info", texte: `Cas ${type === "malin" ? "malin" : "bénin"} réel du jeu WDBC chargé.` });
  };

  const importer = async (fichier) => {
    if (!fichier) return;
    const csv = fichier.name.toLowerCase().endsWith(".csv");
    const donnees = new FormData();
    donnees.append("fichier", fichier);
    setMessage({ ton: "info", texte: csv ? "Lecture du fichier…" : "Lecture du document… Une photo peut prendre quelques secondes." });
    setLecture(true);
    try {
      const reponse = await fetch(`/api/extraction/${csv ? "csv" : "document"}`, { method: "POST", headers: { Authorization: `Bearer ${jeton.get()}` }, body: donnees });
      const d = await reponse.json().catch(() => ({}));
      if (!reponse.ok) throw new Error(d.message || "Le fichier n’a pas pu être lu.");
      if (csv) {
        remplir(d.mesures, "csv");
        setMessage(d.colonnes_manquantes.length
          ? { ton: "erreur", texte: `${d.colonnes_manquantes.length} colonne(s) absente(s) du fichier : complétez les champs vides.` }
          : { ton: "succes", texte: `${fichier.name} lu : les 30 mesures sont remplies${d.nombre_lignes > 1 ? ` (1re ligne sur ${d.nombre_lignes})` : ""}.` });
      } else {
        remplir(d.mesures, d.source, { sources: d.sources, aVerifier: d.a_verifier, methode: d.methode, nom: fichier.name });
        const trouvees = 30 - d.colonnes_manquantes.length;
        const suite = [d.colonnes_manquantes.length && `complétez les ${d.colonnes_manquantes.length} case(s) vide(s)`, d.a_verifier.length && `contrôlez les ${d.a_verifier.length} valeur(s) en orange`].filter(Boolean).join(" et ");
        setMessage({
          ton: d.colonnes_manquantes.length || d.a_verifier.length ? "erreur" : "succes",
          texte: `${fichier.name} lu${d.methode === "ocr" ? " par reconnaissance de texte (OCR)" : ""} : ${trouvees} mesure${trouvees > 1 ? "s" : ""} sur 30 trouvée${trouvees > 1 ? "s" : ""}. ${suite ? `${suite[0].toUpperCase()}${suite.slice(1)}, puis comparez` : "Comparez"} chaque valeur avec le document avant de lancer.`,
        });
      }
    } catch (err) {
      setMessage({ ton: "erreur", texte: err.message || "Le fichier n’a pas pu être lu." });
    } finally {
      setLecture(false);
      champFichier.current.value = "";
    }
  };

  const lancer = async (e) => {
    e.preventDefault();
    setMessage(null);
    // Vérification côté navigateur ; le serveur revérifie tout
    const locales = {};
    if (!patienteId) locales.patiente_id = "Choisissez la patiente.";
    if (extrait && !verifie) {
      setMessage({ ton: "erreur", texte: "Cochez « J’ai comparé les valeurs avec le document » avant de lancer." });
      return;
    }
    COLONNES.forEach((c) => {
      const brut = String(valeurs[c]).trim().replace(",", ".");
      if (brut === "") locales[c] = "Valeur manquante.";
      else if (!Number.isFinite(Number(brut)) || Number(brut) < 0) locales[c] = "Nombre positif attendu.";
    });
    setErreurs(locales);
    if (Object.keys(locales).length) {
      setMessage({ ton: "erreur", texte: locales.patiente_id ? "Choisissez la patiente." : `${Object.keys(locales).length} mesure(s) à corriger avant de lancer.` });
      return;
    }

    setEtape(0);
    const animation = setInterval(() => setEtape((x) => Math.min(x + 1, ETAPES.length - 1)), 450);
    try {
      const corps = { patiente_id: Number(patienteId), source, mesures: Object.fromEntries(COLONNES.map((c) => [c, String(valeurs[c]).replace(",", ".")])) };
      const [d] = await Promise.all([appel("/medecin/analyses", { methode: "POST", corps }), new Promise((r) => setTimeout(r, 1900))]);
      clearInterval(animation);
      setEtape(ETAPES.length);
      setTimeout(() => naviguer(`/medecin/analyses/${d.analyse.id}`), 350);
    } catch (err) {
      clearInterval(animation);
      setEtape(-1);
      setErreurs(err.champs || {});
      setMessage({ ton: "erreur", texte: err.message });
    }
  };

  if (patientes.chargement) return <Chargement />;
  if (patientes.erreur) return <Erreur erreur={patientes.erreur} recharger={patientes.recharger} />;
  if (!patientes.donnees.patientes.length) {
    return <Vide titre="Aucune patiente suivie" texte="Créez d’abord le dossier de la patiente." action={<Link to="/medecin/patientes" className="btn btn-plein btn-petit">Ajouter une patiente</Link>} />;
  }

  return (
    <>
      <TetePage
        surtitre="Classification"
        titre={<>Nouvelle <em>analyse</em></>}
        texte="Saisissez les 30 caractéristiques de la cytoponction ou importez un fichier. Les valeurs sont vérifiées avant l’envoi."
      />

      <form onSubmit={lancer} noValidate className="analyse">
        <div className="analyse-principal">
          <section className="carte">
            <div className={`champ ${erreurs.patiente_id ? "invalide" : ""}`}>
              <label htmlFor="na-patiente">Patiente</label>
              <select id="na-patiente" value={patienteId} onChange={(e) => setPatienteId(e.target.value)}>
                <option value="">Choisir…</option>
                {patientes.donnees.patientes.map((p) => <option key={p.id} value={p.id}>{p.nom}{p.age != null ? ` · ${p.age} ans` : ""}</option>)}
              </select>
              {erreurs.patiente_id && <span className="erreur">{erreurs.patiente_id}</span>}
            </div>
          </section>

          <section className="carte">
            <div className="carte-tete">
              <div>
                <h2>Les 30 caractéristiques</h2>
                <p className="texte-doux">10 mesures des noyaux cellulaires, chacune en moyenne, erreur type et pire valeur. Import : CSV, compte rendu PDF ou photo.</p>
              </div>
              <div className="rangee-boutons">
                <button type="button" className="btn btn-contour btn-petit" disabled={lecture} onClick={() => champFichier.current.click()}>
                  {lecture ? <span className="rond-attente" aria-hidden="true" /> : <Televerser />} {lecture ? "Lecture…" : "Importer un fichier"}
                </button>
                <input ref={champFichier} type="file" accept=".csv,text/csv,.pdf,application/pdf,.png,.jpg,.jpeg,.tif,.tiff,image/*" hidden onChange={(e) => importer(e.target.files[0])} />
                <button type="button" className="btn btn-contour btn-petit" onClick={() => { remplir(vides(), "saisie"); setMessage(null); }}>Vider</button>
              </div>
            </div>

            <div className="exemples">
              <Fiole />
              <span>Essayer avec un cas réel du jeu WDBC :</span>
              <button type="button" className="lien-bouton" onClick={() => exemple("benin")}>bénin</button>
              <button type="button" className="lien-bouton" onClick={() => exemple("malin")}>malin</button>
            </div>

            <AnimatePresence>
              {message && (
                <motion.div className={`bandeau bandeau-${message.ton}`} role={message.ton === "erreur" ? "alert" : "status"} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
                  {message.texte}
                </motion.div>
              )}
            </AnimatePresence>

            <div className="tableau-defile">
              <table className="tableau tableau-mesures">
                <thead><tr><th>Mesure</th>{STATS.map(([s, t]) => <th key={s}>{t}</th>)}</tr></thead>
                <tbody>
                  {MESURES.map(([m, nom]) => (
                    <tr key={m}>
                      <th scope="row">{nom}</th>
                      {STATS.map(([s]) => {
                        const c = `${m}_${s}`;
                        const plage = plages?.[c];
                        const ligneSource = extrait?.sources[c];
                        const classe = erreurs[c] ? "invalide" : extrait?.aVerifier.includes(c) ? "a-verifier" : ligneSource ? "extrait" : "";
                        return (
                          <td key={c}>
                            <input
                              className={classe}
                              inputMode="decimal" value={valeurs[c]} aria-label={libelle(c)} aria-invalid={!!erreurs[c]}
                              placeholder={plage ? `${nombre(plage.min)} – ${nombre(plage.max)}` : ""}
                              title={erreurs[c] || [ligneSource && `Lu dans le document : « ${ligneSource} »`, extrait?.aVerifier.includes(c) && "Valeur inhabituelle : erreur de lecture ou d’unité ?", plage && `Observé dans WDBC : ${nombre(plage.min)} à ${nombre(plage.max)}`].filter(Boolean).join("\n")}
                              onChange={(e) => changer(c, e.target.value)}
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {extrait ? (
              <div className="controle-extraction">
                <ul className="legende">
                  <li><i className="pastille-extrait" />Lu dans {extrait.nom}</li>
                  {extrait.aVerifier.length > 0 && <li><i className="pastille-a-verifier" />Valeur inhabituelle</li>}
                  <li className="texte-doux">Survolez une case pour voir la ligne lue.</li>
                </ul>
                <label className="case-texte">
                  <input type="checkbox" checked={verifie} onChange={(e) => setVerifie(e.target.checked)} />
                  J’ai comparé les valeurs avec le document{extrait.methode === "ocr" ? " (lecture d’une image : des chiffres peuvent être mal lus)" : ""}.
                </label>
              </div>
            ) : <p className="note-exemple">Dans chaque case grisée, la plage observée dans le jeu WDBC aide à repérer une erreur d’unité.</p>}
          </section>
        </div>

        <aside className="analyse-cote">
          <section className="carte carte-collante">
            <h2>Lancer la classification</h2>
            <div className="progression" aria-label={`${remplies} mesures sur 30`}>
              <div className="progression-piste"><motion.i animate={{ width: `${(remplies / 30) * 100}%` }} transition={{ duration: 0.4 }} /></div>
              <span><strong>{remplies}</strong> / 30 mesures</span>
            </div>
            {modele.donnees && (
              <dl className="fiche fiche-compacte">
                <dt>Modèle</dt><dd>{modele.donnees.modele.nom}</dd>
                <dt>Seuil</dt><dd>{String(modele.donnees.modele.seuil).replace(".", ",")}, réglé pour repérer au moins 98 % des cancers</dd>
              </dl>
            )}
            {modele.donnees?.modele.developpement && <p className="note-exemple">Modèle de développement : il sera remplacé par celui exporté du notebook.</p>}
            {modele.erreur && <div className="bandeau bandeau-erreur">{modele.erreur.message}</div>}
            <button className="btn btn-plein btn-large" type="submit" disabled={etape >= 0 || !!modele.erreur}>Lancer la classification</button>
            <p className="note-exemple">Le résultat est une estimation statistique. Seul un médecin pose le diagnostic.</p>
          </section>
        </aside>
      </form>

      <AnimatePresence>
        {etape >= 0 && (
          <motion.div className="voile" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="voile-carte" initial={{ scale: 0.94, y: 10 }} animate={{ scale: 1, y: 0 }}>
              <Ruban anime taille={70} />
              <ul className="etapes-calcul">
                {ETAPES.map((t, i) => (
                  <li key={t} className={i < etape ? "faite" : i === etape ? "en-cours" : ""}><span className="etape-rond" />{t}</li>
                ))}
              </ul>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
