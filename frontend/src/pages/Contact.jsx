import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Page, Apparition } from "../components/Animations";
import { Check, Mail, Fleche } from "../components/Icones";

const VIDE = { nom: "", email: "", sujet: "Question sur la plateforme", message: "" };
const emailValide = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

function verifier(f) {
  const e = {};
  if (f.nom.trim().length < 2) e.nom = "Indiquez votre nom.";
  if (!emailValide(f.email.trim())) e.email = "Adresse e-mail invalide.";
  if (f.message.trim().length < 20) e.message = "Votre message doit faire au moins 20 caractères.";
  return e;
}

export default function Contact() {
  const [form, setForm] = useState(VIDE);
  const [erreurs, setErreurs] = useState({});
  const [envoye, setEnvoye] = useState(false);

  const changer = (champ) => (ev) => setForm({ ...form, [champ]: ev.target.value });

  const envoyer = (ev) => {
    ev.preventDefault();
    const e = verifier(form);
    setErreurs(e);
    if (Object.keys(e).length) return;
    // Partie 7 : envoi réel vers l'API Flask (POST /api/contact)
    setEnvoye(true);
  };

  return (
    <Page>
      <section className="tete-page">
        <div className="conteneur">
          <motion.span className="surtitre" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>Contact</motion.span>
          <motion.h1 initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}>
            Écrire à <em>l’équipe Amal</em>
          </motion.h1>
          <motion.p className="lead" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.16 }}>
            Une question sur la plateforme, un établissement à inscrire ? Nous répondons sous 48 heures ouvrées.
          </motion.p>
        </div>
      </section>

      <section className="bande-serree" style={{ paddingTop: 0 }}>
        <div className="conteneur contact">
          <Apparition className="carte">
            <AnimatePresence mode="wait">
              {envoye ? (
                <motion.div key="ok" className="succes" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}>
                  <motion.span className="succes-rond" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 300, damping: 15, delay: 0.1 }}>
                    <Check />
                  </motion.span>
                  <h3>Merci, {form.nom.split(" ")[0]} !</h3>
                  <p>Votre message a bien été pris en compte. Nous vous répondrons à {form.email}.</p>
                  <button className="btn btn-contour btn-petit" onClick={() => { setForm(VIDE); setEnvoye(false); }}>Écrire un autre message</button>
                </motion.div>
              ) : (
                <motion.form key="form" className="formulaire" onSubmit={envoyer} noValidate exit={{ opacity: 0 }}>
                  <div className="duo">
                    <div className={`champ ${erreurs.nom ? "invalide" : ""}`}>
                      <label htmlFor="c-nom">Nom</label>
                      <input id="c-nom" autoComplete="name" value={form.nom} onChange={changer("nom")} />
                      {erreurs.nom && <span className="erreur">{erreurs.nom}</span>}
                    </div>
                    <div className={`champ ${erreurs.email ? "invalide" : ""}`}>
                      <label htmlFor="c-email">E-mail</label>
                      <input id="c-email" type="email" autoComplete="email" value={form.email} onChange={changer("email")} />
                      {erreurs.email && <span className="erreur">{erreurs.email}</span>}
                    </div>
                  </div>
                  <div className="champ">
                    <label htmlFor="c-sujet">Sujet</label>
                    <select id="c-sujet" value={form.sujet} onChange={changer("sujet")}>
                      <option>Question sur la plateforme</option>
                      <option>Inscrire un établissement</option>
                      <option>Problème de compte</option>
                      <option>Autre</option>
                    </select>
                  </div>
                  <div className={`champ ${erreurs.message ? "invalide" : ""}`}>
                    <label htmlFor="c-message">Message</label>
                    <textarea id="c-message" rows={6} value={form.message} onChange={changer("message")} />
                    {erreurs.message && <span className="erreur">{erreurs.message}</span>}
                  </div>
                  <div><button className="btn btn-plein" type="submit">Envoyer <Fleche /></button></div>
                </motion.form>
              )}
            </AnimatePresence>
          </Apparition>

          <Apparition className="carte coordonnees" delai={0.1}>
            <span className="icone-ronde"><Mail /></span>
            <div className="coordonnee"><span>E-mail</span><strong>contact@amal-sante.tn</strong></div>
            <div className="coordonnee"><span>Téléphone</span><strong>+216 71 000 000</strong></div>
            <div className="coordonnee"><span>Adresse</span><strong>Technopôle El Ghazala, Ariana</strong></div>
            <p className="note-exemple">Ne transmettez pas de données médicales par ce formulaire.</p>
          </Apparition>
        </div>
      </section>
    </Page>
  );
}
