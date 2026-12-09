/* Appels à l'API Flask. Le jeton JWT est ajouté automatiquement. */
const CLE = "amal_jeton";

function lire(stockage) {
  try { return window[stockage].getItem(CLE); } catch { return null; }
}

export const jeton = {
  get() { return lire("sessionStorage") || lire("localStorage"); },
  // « Rester connecté » : le jeton survit à la fermeture du navigateur.
  set(valeur, resterConnecte) {
    this.effacer();
    try { (resterConnecte ? localStorage : sessionStorage).setItem(CLE, valeur); } catch { /* stockage indisponible */ }
  },
  effacer() {
    try { sessionStorage.removeItem(CLE); localStorage.removeItem(CLE); } catch { /* rien à faire */ }
  },
};

export class ErreurApi extends Error {
  constructor(statut, corps) {
    super(corps?.message || "Une erreur est survenue. Réessayez.");
    this.statut = statut;
    this.code = corps?.erreur;
    this.champs = corps?.champs || {};
  }
}

const SESSION_TERMINEE = ["session_expiree", "session_fermee", "jeton_invalide", "compte_indisponible"];

export async function appel(chemin, { methode = "GET", corps } = {}) {
  const entetes = { Accept: "application/json" };
  if (corps !== undefined) entetes["Content-Type"] = "application/json";
  const j = jeton.get();
  if (j) entetes.Authorization = `Bearer ${j}`;

  let reponse;
  try {
    reponse = await fetch(`/api${chemin}`, { method: methode, headers: entetes, body: corps !== undefined ? JSON.stringify(corps) : undefined });
  } catch {
    throw new ErreurApi(0, { erreur: "reseau", message: "Le serveur ne répond pas. Vérifiez votre connexion." });
  }

  const donnees = await reponse.json().catch(() => ({}));
  if (!reponse.ok) {
    const err = new ErreurApi(reponse.status, donnees);
    // Session terminée : on prévient l'application pour revenir à la connexion.
    if (reponse.status === 401 && j && SESSION_TERMINEE.includes(err.code)) {
      jeton.effacer();
      window.dispatchEvent(new CustomEvent("amal:session-terminee", { detail: err.code }));
    }
    throw err;
  }
  return donnees;
}

/** Télécharge un fichier protégé (PDF) : le jeton doit accompagner la requête, un simple lien ne suffit pas. */
export async function telecharger(chemin, nomFichier) {
  const j = jeton.get();
  let reponse;
  try {
    reponse = await fetch(`/api${chemin}`, { headers: j ? { Authorization: `Bearer ${j}` } : {} });
  } catch {
    throw new ErreurApi(0, { erreur: "reseau", message: "Le serveur ne répond pas. Vérifiez votre connexion." });
  }
  if (!reponse.ok) throw new ErreurApi(reponse.status, await reponse.json().catch(() => ({})));
  const url = URL.createObjectURL(await reponse.blob());
  const lien = Object.assign(document.createElement("a"), { href: url, download: nomFichier });
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
