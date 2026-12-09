import { useCallback, useEffect, useState } from "react";
import { appel } from "../../api";

/** Charge une adresse de l'API : { donnees, erreur, chargement, recharger }. */
export function useDonnees(chemin) {
  const [etat, setEtat] = useState({ donnees: null, erreur: null, chargement: true });

  const charger = useCallback(() => {
    let actif = true;
    setEtat((e) => ({ ...e, chargement: true, erreur: null }));
    appel(chemin)
      .then((donnees) => actif && setEtat({ donnees, erreur: null, chargement: false }))
      .catch((erreur) => actif && setEtat({ donnees: null, erreur, chargement: false }));
    return () => { actif = false; };
  }, [chemin]);

  useEffect(() => charger(), [charger]);

  return { ...etat, recharger: charger };
}
