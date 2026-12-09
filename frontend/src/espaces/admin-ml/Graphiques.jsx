import { motion } from "framer-motion";

const L = 320, H = 260, M = { g: 44, d: 14, h: 14, b: 40 };
const lx = (x) => M.g + x * (L - M.g - M.d);
const ly = (y) => H - M.b - y * (H - M.h - M.b);
const graduations = [0, 0.25, 0.5, 0.75, 1];
const fmt = (v) => String(v).replace(".", ",");

/** Courbe sur [0,1]×[0,1] (ROC, précision-rappel), avec un point mis en évidence. */
export function Courbe({ x, y, titreX, titreY, diagonale = false, point, etiquette, aire = false, couleur = "var(--prune)" }) {
  const d = x.map((v, i) => `${i ? "L" : "M"}${lx(v).toFixed(1)},${ly(y[i]).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${L} ${H}`} className="graphique" role="img" aria-label={`${titreY} selon ${titreX}`}>
      {graduations.map((g) => (
        <g key={g}>
          <line x1={lx(0)} x2={lx(1)} y1={ly(g)} y2={ly(g)} className="grille-ligne" />
          <text x={M.g - 8} y={ly(g) + 4} textAnchor="end" className="graduation">{fmt(g)}</text>
          <text x={lx(g)} y={H - M.b + 16} textAnchor="middle" className="graduation">{fmt(g)}</text>
        </g>
      ))}
      <text x={(lx(0) + lx(1)) / 2} y={H - 6} textAnchor="middle" className="titre-axe">{titreX}</text>
      <text transform={`translate(12 ${(ly(0) + ly(1)) / 2}) rotate(-90)`} textAnchor="middle" className="titre-axe">{titreY}</text>
      {diagonale && <line x1={lx(0)} y1={ly(0)} x2={lx(1)} y2={ly(1)} className="diagonale" />}
      {aire && <motion.path d={`${d} L${lx(x[x.length - 1])},${ly(0)} L${lx(x[0])},${ly(0)} Z`} fill={couleur} opacity="0.08" initial={{ opacity: 0 }} animate={{ opacity: 0.08 }} transition={{ delay: 0.6 }} />}
      <motion.path d={d} fill="none" stroke={couleur} strokeWidth="2.6" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.1, ease: "easeOut" }} />
      {point && (
        <g>
          <motion.circle cx={lx(point[0])} cy={ly(point[1])} r="6" fill="var(--blanc)" stroke="var(--nuit)" strokeWidth="2.5" initial={false} animate={{ cx: lx(point[0]), cy: ly(point[1]) }} transition={{ type: "spring", stiffness: 300, damping: 30 }} />
          {etiquette && <text x={lx(point[0]) + (point[0] > 0.6 ? -10 : 10)} y={ly(point[1]) + 18} textAnchor={point[0] > 0.6 ? "end" : "start"} className="etiquette-point">{etiquette}</text>}
        </g>
      )}
    </svg>
  );
}

/** Plusieurs séries en fonction du seuil, avec une ligne verticale pour le seuil choisi et le seuil retenu. */
export function CourbesSeuil({ seuils, series, choisi, retenu }) {
  const x = seuils.map((s) => s.seuil);
  return (
    <svg viewBox={`0 0 ${L} ${H}`} className="graphique" role="img" aria-label="Métriques selon le seuil">
      {graduations.map((g) => (
        <g key={g}>
          <line x1={lx(0)} x2={lx(1)} y1={ly(g)} y2={ly(g)} className="grille-ligne" />
          <text x={M.g - 8} y={ly(g) + 4} textAnchor="end" className="graduation">{fmt(g)}</text>
          <text x={lx(g)} y={H - M.b + 16} textAnchor="middle" className="graduation">{fmt(g)}</text>
        </g>
      ))}
      <text x={(lx(0) + lx(1)) / 2} y={H - 6} textAnchor="middle" className="titre-axe">Seuil de décision</text>
      <line x1={lx(0)} x2={lx(1)} y1={ly(0.98)} y2={ly(0.98)} className="objectif" />
      <text x={lx(1) - 2} y={ly(0.98) - 5} textAnchor="end" className="etiquette-objectif">objectif 98 %</text>
      {series.map(({ cle, couleur }) => (
        <path key={cle} d={x.map((v, i) => `${i ? "L" : "M"}${lx(v).toFixed(1)},${ly(seuils[i][cle]).toFixed(1)}`).join(" ")} fill="none" stroke={couleur} strokeWidth="2.4" strokeLinejoin="round" />
      ))}
      <line x1={lx(retenu)} x2={lx(retenu)} y1={ly(0)} y2={ly(1)} className="seuil-retenu" />
      <motion.line y1={ly(0)} y2={ly(1)} className="seuil-choisi" initial={false} animate={{ x1: lx(choisi), x2: lx(choisi) }} transition={{ type: "spring", stiffness: 300, damping: 30 }} />
    </svg>
  );
}

/** Histogramme vertical simple (barres animées). */
export function Histogramme({ valeurs, etiquettes, marque, couleur = "var(--nuit-2)", hauteur = 180 }) {
  const max = Math.max(...valeurs, 1);
  return (
    <div className="histogramme" style={{ height: hauteur, gridTemplateColumns: `repeat(${valeurs.length}, minmax(0, 1fr))` }}>
      {valeurs.map((v, i) => (
        <div key={i} className={`histo-col ${marque === i ? "histo-marque" : ""}`} title={`${etiquettes[i]} : ${v}`}>
          <span className="histo-valeur">{v || ""}</span>
          <div className="histo-piste">
            <motion.i style={{ background: typeof couleur === "function" ? couleur(i) : couleur }} initial={{ height: 0 }} animate={{ height: `${(v / max) * 100}%` }} transition={{ delay: 0.1 + i * 0.03, duration: 0.6 }} />
          </div>
          <span className="histo-etiquette">{etiquettes[i]}</span>
        </div>
      ))}
    </div>
  );
}
