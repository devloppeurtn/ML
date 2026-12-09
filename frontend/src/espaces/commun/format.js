/* Mise en forme commune aux espaces. */
export const MESURES = [
  ["radius", "Rayon"], ["texture", "Texture"], ["perimeter", "Périmètre"], ["area", "Surface"],
  ["smoothness", "Régularité"], ["compactness", "Compacité"], ["concavity", "Concavité"],
  ["concave_points", "Points concaves"], ["symmetry", "Symétrie"], ["fractal_dimension", "Dimension fractale"],
];
export const STATS = [["mean", "Moyenne"], ["se", "Erreur type"], ["worst", "Pire valeur"]];
export const COLONNES = STATS.flatMap(([s]) => MESURES.map(([m]) => `${m}_${s}`));

const NOM_MESURE = Object.fromEntries(MESURES);
const NOM_STAT = { mean: "moyenne", se: "erreur type", worst: "pire valeur" };

/** « concave_points_worst » → « Points concaves · pire valeur » */
export function libelle(colonne) {
  const i = colonne.lastIndexOf("_");
  return `${NOM_MESURE[colonne.slice(0, i)] || colonne.slice(0, i)} · ${NOM_STAT[colonne.slice(i + 1)] || colonne.slice(i + 1)}`;
}

/** Pourcentage, sans jamais afficher 0 % ou 100 % : une probabilité n'est pas une certitude. */
export const pct = (x, d = 1) => {
  const pas = 10 ** -d;
  if (x * 100 >= 100 - pas / 2) return `> ${(100 - pas).toFixed(d).replace(".", ",")} %`;
  if (x * 100 < pas / 2 && x > 0) return `< ${pas.toFixed(d).replace(".", ",")} %`;
  return `${(x * 100).toFixed(d).replace(".", ",")} %`;
};
export const nombre = (x) => (Math.abs(x) >= 100 ? x.toFixed(1) : Math.abs(x) >= 1 ? x.toFixed(3) : x.toFixed(4)).replace(".", ",");

export const date = (iso) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
export const dateHeure = (iso) => new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export const CLASSE = { benin: "Bénin", malin: "Malin", indetermine: "Indéterminé" };
export const STATUT = { en_attente: "À interpréter", validee: "Validée", contestee: "Contestée" };
export const ANTECEDENTS = { aucun: "Aucun", "1er_degre": "1er degré", "2e_degre": "2e degré" };
export const BRCA = { non_teste: "Non testée", negatif: "Négative", brca1: "BRCA1", brca2: "BRCA2" };
export const DENSITES = { A: "A · graisseuse", B: "B · fibroglandulaire éparse", C: "C · hétérogène dense", D: "D · extrêmement dense" };

export const initiales = (nom) => nom.replace(/^Dr\.?\s+/i, "").split(/\s+/).map((m) => m[0]).slice(0, 2).join("").toUpperCase();
