import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { appel } from "../../api";
import { Chargement, Erreur, TetePage, Vide } from "../commun/Etats";
import { dateHeure } from "../commun/format";
import { Coche, Copier, Plus, Recherche } from "../medecin/icones";

const ROLES = { patiente: "Patiente", medecin: "Médecin", admin_hopital: "Admin hôpital" };
const ONGLETS = [["", "Tous"], ["en_attente", "À vérifier"], ["actif", "Actifs"], ["desactive", "Désactivés"]];

function Statut({ c }) {
  if (!c.actif) return <span className="pastille pastille-inactif">Désactivé</span>;
  if (!c.valide) return <span className="pastille p-attente">À vérifier</span>;
  return <span className="pastille p-benin">Actif</span>;
}

/** Résultat de l'envoi du lien pour choisir le mot de passe. Le lien n'est affiché que s'il n'est pas parti par e-mail. */
function LienGenere({ lien, jours, courriel, email, onFermer }) {
  const [copie, setCopie] = useState(false);
  const copier = async () => {
    try { await navigator.clipboard.writeText(lien); setCopie(true); setTimeout(() => setCopie(false), 2000); } catch { /* sélection manuelle */ }
  };
  return (
    <motion.div className="lien-genere" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      {courriel === "envoye" && <span className="etat-envoi"><Coche /> Lien envoyé par e-mail à {email}</span>}
      {courriel === "boite_de_test" && <span className="etat-envoi"><Coche /> E-mail déposé dans la <a href="/boite-de-test" target="_blank" rel="noreferrer" className="lien-prune">boîte de test</a> ({email})</span>}
      {courriel === "non_envoye" && <span className="etat-envoi attention">L’e-mail n’a pas pu partir : transmettez vous-même le lien ci-dessous.</span>}
      <span className="texte-doux">Le lien est valable {jours} jours et ne sert qu’une fois. Personne d’autre ne connaîtra le mot de passe.</span>
      {lien && <code>{lien}</code>}
      <div className="rangee-boutons">
        {lien && <button className="btn btn-plein btn-petit" onClick={copier}><Copier /> {copie ? "Copié" : "Copier le lien"}</button>}
        <button className="lien-bouton" onClick={onFermer}>Fermer</button>
      </div>
    </motion.div>
  );
}

function NouveauCompte({ onCree, onAnnuler }) {
  const [v, setV] = useState({ nom: "", email: "", role: "medecin", rpps: "" });
  const [erreurs, setErreurs] = useState({});
  const [envoi, setEnvoi] = useState(false);
  const envoyer = async (e) => {
    e.preventDefault();
    setEnvoi(true);
    setErreurs({});
    try {
      onCree(await appel("/admin-hopital/comptes", { methode: "POST", corps: v }));
    } catch (err) {
      setErreurs({ ...err.champs, general: Object.keys(err.champs).length ? null : err.message });
    } finally {
      setEnvoi(false);
    }
  };
  const champ = (cle) => ({ id: `nc-${cle}`, value: v[cle], onChange: (e) => setV({ ...v, [cle]: e.target.value }), "aria-invalid": !!erreurs[cle] });
  return (
    <form onSubmit={envoyer} noValidate>
      <div className="grille-champs">
        <div className="champ"><label htmlFor="nc-role">Type de compte</label>
          <select {...champ("role")}>{Object.entries(ROLES).map(([r, t]) => <option key={r} value={r}>{t}</option>)}</select>
        </div>
        <div className="champ"><label htmlFor="nc-nom">Nom complet</label><input {...champ("nom")} autoComplete="off" />{erreurs.nom && <p className="erreur">{erreurs.nom}</p>}</div>
        <div className="champ"><label htmlFor="nc-email">E-mail</label><input type="email" {...champ("email")} autoComplete="off" />{erreurs.email && <p className="erreur">{erreurs.email}</p>}</div>
        {v.role === "medecin" && (
          <div className="champ"><label htmlFor="nc-rpps">Numéro RPPS</label><input inputMode="numeric" maxLength={14} {...champ("rpps")} />{erreurs.rpps && <p className="erreur">{erreurs.rpps}</p>}</div>
        )}
      </div>
      {erreurs.general && <p className="bandeau bandeau-erreur" role="alert">{erreurs.general}</p>}
      <div className="rangee-boutons fin">
        <button type="button" className="lien-bouton" onClick={onAnnuler}>Annuler</button>
        <button className="btn btn-plein" disabled={envoi}>{envoi ? "Création…" : "Créer le compte"}</button>
      </div>
    </form>
  );
}

export default function Comptes() {
  const [params, setParams] = useSearchParams();
  const statut = params.get("statut") || "";
  const [role, setRole] = useState("");
  const [q, setQ] = useState("");
  const [recherche, setRecherche] = useState("");
  const [etat, setEtat] = useState({ d: null, erreur: null });
  const [version, setVersion] = useState(0);
  const [ajout, setAjout] = useState(false);
  const [lien, setLien] = useState(null);
  const [info, setInfo] = useState(null);
  const [occupe, setOccupe] = useState(null);

  useEffect(() => { const t = setTimeout(() => setRecherche(q), 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => {
    let actif = true;
    const p = new URLSearchParams();
    if (statut) p.set("statut", statut);
    if (role) p.set("role", role);
    if (recherche) p.set("q", recherche);
    appel(`/admin-hopital/comptes?${p}`).then((d) => actif && setEtat({ d, erreur: null })).catch((erreur) => actif && setEtat({ d: null, erreur }));
    return () => { actif = false; };
  }, [statut, role, recherche, version]);
  useEffect(() => { if (info) { const t = setTimeout(() => setInfo(null), 5000); return () => clearTimeout(t); } }, [info]);

  const agir = async (c, action) => {
    setOccupe(c.id);
    try {
      const r = await appel(`/admin-hopital/comptes/${c.id}/${action}`, { methode: "POST" });
      if (action === "lien") setLien({ lien: r.lien_activation, jours: r.expire_dans_jours, courriel: r.courriel, email: r.email });
      else if (action === "valider") setInfo(`${c.nom} peut maintenant se connecter.`);
      else if (action === "desactiver") setInfo(r.dossiers_a_reattribuer ? `${c.nom} est désactivé. ${r.dossiers_a_reattribuer} dossier${r.dossiers_a_reattribuer > 1 ? "s" : ""} à confier à un autre médecin (page Dossiers).` : `${c.nom} est désactivé.`);
      else setInfo(`${c.nom} est réactivé.`);
      setVersion((x) => x + 1);
    } catch (e) {
      setInfo(e.message);
    } finally {
      setOccupe(null);
    }
  };

  const d = etat.d;
  return (
    <>
      <TetePage surtitre="Accès" titre={<>Gestion des <em>comptes</em></>}
        texte="Vérifiez les médecins inscrits, créez les comptes du personnel et coupez un accès en un clic."
        actions={<button className="btn btn-plein" onClick={() => { setAjout((a) => !a); setLien(null); }}><Plus /> Créer un compte</button>} />

      <AnimatePresence>{info && <motion.p className="bandeau bandeau-succes" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{info}</motion.p>}</AnimatePresence>
      <AnimatePresence initial={false}>
        {(ajout || lien) && (
          <motion.section className="carte" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} style={{ overflow: "hidden" }}>
            {ajout && !lien && (
              <>
                <h2>Nouveau compte</h2>
                <p className="texte-doux">Vous ne choisissez pas le mot de passe : un lien personnel est créé pour que la personne le choisisse elle-même.</p>
                <NouveauCompte onCree={(r) => { setLien({ lien: r.lien_activation, jours: r.expire_dans_jours, courriel: r.courriel, email: r.email }); setInfo(`Compte créé pour ${r.compte.nom}.`); setVersion((x) => x + 1); }} onAnnuler={() => setAjout(false)} />
              </>
            )}
            {lien && <LienGenere {...lien} onFermer={() => { setLien(null); setAjout(false); }} />}
          </motion.section>
        )}
      </AnimatePresence>

      <section className="carte">
        <div className="segments onglets" role="tablist" aria-label="Statut des comptes">
          {ONGLETS.map(([v, t]) => (
            <button key={v} role="tab" aria-selected={statut === v} aria-checked={statut === v} className="segment" onClick={() => setParams(v ? { statut: v } : {})}>
              {statut === v && <motion.span layoutId="onglet-comptes" className="segment-fond" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
              {t}{v === "en_attente" && d?.en_attente > 0 && <span className="onglet-compteur">{d.en_attente}</span>}
            </button>
          ))}
        </div>
        <div className="filtres">
          <label className="recherche"><Recherche /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom ou e-mail" aria-label="Rechercher un compte" /></label>
          <label className="filtre"><span>Type</span>
            <select value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="">Tous</option>{Object.entries(ROLES).map(([r, t]) => <option key={r} value={r}>{t}</option>)}
            </select>
          </label>
        </div>

        {etat.erreur && <Erreur erreur={etat.erreur} />}
        {!d && !etat.erreur && <Chargement />}
        {d && d.comptes.length === 0 && <Vide titre="Aucun compte" texte={statut === "en_attente" ? "Aucun médecin n’attend de vérification." : "Aucun compte ne correspond."} />}
        {d && d.comptes.length > 0 && (
          <div className="tableau-defile">
            <table className="tableau">
              <thead><tr><th>Nom</th><th>Type</th><th>RPPS</th><th>Statut</th><th>Dernière connexion</th><th><span className="visuellement-cache">Actions</span></th></tr></thead>
              <tbody>
                {d.comptes.map((c, i) => (
                  <motion.tr key={c.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.025 }}>
                    <td><strong>{c.nom}</strong>{c.moi && " (vous)"}<br /><small className="texte-doux">{c.email}</small></td>
                    <td>{ROLES[c.role]}{c.dossiers != null && <><br /><small className="texte-doux">{c.dossiers} dossier{c.dossiers > 1 ? "s" : ""}</small></>}</td>
                    <td className="num">{c.rpps || "—"}</td>
                    <td><Statut c={c} /></td>
                    <td>{c.derniere_connexion ? dateHeure(c.derniere_connexion) : "Jamais"}</td>
                    <td>
                      {!c.moi && (
                        <div className="actions-ligne">
                          {c.actif && !c.valide && <button className="btn btn-plein btn-petit" disabled={occupe === c.id} onClick={() => agir(c, "valider")}>Valider</button>}
                          {c.actif && c.valide && <button className="lien-bouton" disabled={occupe === c.id} onClick={() => agir(c, "lien")}>Nouveau lien</button>}
                          {c.actif
                            ? <button className="btn btn-contour btn-petit" disabled={occupe === c.id} onClick={() => agir(c, "desactiver")}>{c.valide ? "Désactiver" : "Refuser"}</button>
                            : <button className="btn btn-contour btn-petit" disabled={occupe === c.id} onClick={() => agir(c, "reactiver")}>Réactiver</button>}
                        </div>
                      )}
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
