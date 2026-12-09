import { motion } from "framer-motion";

/**
 * Ruban d'Amal redessiné en SVG d'après le logo.
 * anime=true : le tracé du ruban se dessine, puis la ligne pointillée descend et les perles apparaissent.
 */
const TRACE = "M30 146 L70 74 C86 46 82 18 60 18 C38 18 34 46 50 74 L90 146";
const PERLES = [
  [60, 18],
  [41, 60],
  [79, 60],
  [33, 141],
  [87, 141],
];

export function Ruban({ anime = false, taille = 120, clair = false, className = "" }) {
  const nuit = clair ? "#F6F1E6" : "#1C2B4A";
  const perle = clair ? "#1C2B4A" : "#FFFCF6";
  const depart = anime ? { pathLength: 0 } : { pathLength: 1 };
  return (
    <svg viewBox="0 0 120 160" width={taille} height={(taille * 160) / 120} className={className} role="img" aria-label="Ruban Amal">
      <motion.path
        d={TRACE}
        fill="none"
        stroke={nuit}
        strokeWidth="15"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={depart}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1.6, ease: [0.65, 0, 0.35, 1] }}
      />
      <motion.path
        d="M62 92 L90 146"
        fill="none"
        stroke="#7B4A6E"
        strokeWidth="15"
        strokeLinecap="round"
        initial={depart}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.6, delay: anime ? 1.3 : 0, ease: "easeOut" }}
      />
      <motion.line
        x1="60" y1="26" x2="60" y2="96"
        stroke="#7B4A6E"
        strokeWidth="1.6"
        strokeDasharray="3 4"
        initial={anime ? { pathLength: 0, opacity: 0 } : false}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.9, delay: anime ? 1.5 : 0 }}
      />
      {PERLES.map(([x, y], i) => (
        <motion.circle
          key={i}
          cx={x}
          cy={y}
          r="3.6"
          fill={perle}
          initial={anime ? { scale: 0 } : false}
          animate={{ scale: 1 }}
          transition={{ delay: anime ? 1.7 + i * 0.08 : 0, type: "spring", stiffness: 380, damping: 16 }}
        />
      ))}
    </svg>
  );
}

/** Nom « Amal » avec le « al » en italique prune, comme sur le logo. */
export function Marque({ clair = false, grand = false }) {
  return (
    <span className={`marque ${grand ? "marque-grand" : ""}`} style={{ color: clair ? "#F6F1E6" : "#1C2B4A" }}>
      Am<em>al</em>
    </span>
  );
}

export default function Logo({ clair = false }) {
  return (
    <span className="logo">
      <Ruban taille={26} clair={clair} />
      <Marque clair={clair} />
    </span>
  );
}
