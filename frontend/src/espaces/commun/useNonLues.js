import { useCallback, useEffect, useState } from "react";
import { appel } from "../../api";

/** Nombre de notifications non lues, rafraîchi chaque minute et à chaque changement de page. */
export function useNonLues(chemin) {
  const [n, setN] = useState(0);
  const charger = useCallback(() => { appel("/notifications/compte").then((d) => setN(d.non_lues)).catch(() => {}); }, []);
  useEffect(() => { charger(); }, [charger, chemin]);
  useEffect(() => { const t = setInterval(charger, 60000); return () => clearInterval(t); }, [charger]);
  return [n, charger];
}
