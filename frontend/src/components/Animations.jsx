import { useEffect, useRef, useState } from "react";
import { motion, useInView, animate } from "framer-motion";

/** Fait apparaître son contenu en douceur quand il entre à l'écran. */
export function Apparition({ children, delai = 0, y = 26, as = "div", className = "", ...reste }) {
  const Comp = motion[as] || motion.div;
  return (
    <Comp
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -60px 0px" }}
      transition={{ duration: 0.7, delay: delai, ease: [0.22, 0.8, 0.24, 1] }}
      {...reste}
    >
      {children}
    </Comp>
  );
}

/** Grille dont les enfants apparaissent les uns après les autres. */
export function Cascade({ children, className = "", pas = 0.09 }) {
  return (
    <motion.div
      className={className}
      initial="cache"
      whileInView="visible"
      viewport={{ once: true, margin: "0px 0px -60px 0px" }}
      variants={{ visible: { transition: { staggerChildren: pas } } }}
    >
      {children}
    </motion.div>
  );
}

export const elementCascade = {
  cache: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.22, 0.8, 0.24, 1] } },
};

/** Nombre qui compte jusqu'à sa valeur quand il devient visible. */
export function Compteur({ valeur, prefixe = "", suffixe = "", duree = 1.6 }) {
  const ref = useRef(null);
  const visible = useInView(ref, { once: true });
  const [affiche, setAffiche] = useState(0);
  useEffect(() => {
    if (!visible) return;
    const controle = animate(0, valeur, { duration: duree, ease: [0.22, 0.8, 0.24, 1], onUpdate: (v) => setAffiche(Math.round(v)) });
    return () => controle.stop();
  }, [visible, valeur, duree]);
  return (
    <span ref={ref} className="compteur">
      {prefixe}
      {affiche.toLocaleString("fr-FR")}
      {suffixe}
    </span>
  );
}

/** Transition entre les pages. */
export function Page({ children }) {
  return (
    <motion.main
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.45, ease: [0.22, 0.8, 0.24, 1] }}
    >
      {children}
    </motion.main>
  );
}
