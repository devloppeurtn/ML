import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { appel, jeton } from "../api";

export const ESPACES = {
  patiente: { chemin: "/patiente", nom: "Espace patiente", api: "patiente" },
  medecin: { chemin: "/medecin", nom: "Espace médecin", api: "medecin" },
  admin_hopital: { chemin: "/admin-hopital", nom: "Administration de l’hôpital", api: "admin-hopital" },
  admin_ml: { chemin: "/admin-ml", nom: "Administration ML", api: "admin-ml" },
};

const Contexte = createContext(null);

export function AuthProvider({ children }) {
  const naviguer = useNavigate();
  const [utilisateur, setUtilisateur] = useState(null);
  const [chargement, setChargement] = useState(true);

  // Au démarrage : si un jeton existe, on demande au serveur qui l'on est.
  useEffect(() => {
    let actif = true;
    if (!jeton.get()) {
      setChargement(false);
      return undefined;
    }
    appel("/auth/moi")
      .then((d) => { if (actif) setUtilisateur(d.utilisateur); })
      .catch(() => { jeton.effacer(); })
      .finally(() => { if (actif) setChargement(false); });
    return () => { actif = false; };
  }, []);

  // Jeton expiré ou fermé pendant la navigation : retour à la connexion avec un message.
  useEffect(() => {
    const surFin = (ev) => {
      setUtilisateur(null);
      naviguer("/connexion", { replace: true, state: { raison: ev.detail } });
    };
    window.addEventListener("amal:session-terminee", surFin);
    return () => window.removeEventListener("amal:session-terminee", surFin);
  }, [naviguer]);

  const connexion = useCallback(async (email, motDePasse, resterConnecte) => {
    const d = await appel("/auth/connexion", { methode: "POST", corps: { email, mot_de_passe: motDePasse, rester_connecte: resterConnecte } });
    jeton.set(d.jeton, resterConnecte);
    setUtilisateur(d.utilisateur);
    return d;
  }, []);

  const inscription = useCallback(async (donnees) => {
    const d = await appel("/auth/inscription", { methode: "POST", corps: donnees });
    if (d.jeton) { // un médecin attend d'abord la vérification de l'établissement : pas encore de session
      jeton.set(d.jeton, false);
      setUtilisateur(d.utilisateur);
    }
    return d;
  }, []);

  const deconnexion = useCallback(async () => {
    try { await appel("/auth/deconnexion", { methode: "POST" }); } catch { /* le jeton est effacé de toute façon */ }
    jeton.effacer();
    setUtilisateur(null);
    naviguer("/", { replace: true });
  }, [naviguer]);

  const valeur = useMemo(
    () => ({ utilisateur, chargement, connexion, inscription, deconnexion, espace: utilisateur ? ESPACES[utilisateur.role] : null }),
    [utilisateur, chargement, connexion, inscription, deconnexion]
  );
  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

export function useAuth() {
  return useContext(Contexte);
}
