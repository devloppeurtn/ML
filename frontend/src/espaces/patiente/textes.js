/* Textes simples pour la patiente : pas de probabilité, pas de jargon. */
export const CONCLUSION = {
  benin: {
    titre: "Anomalie bénigne",
    texte: "Votre médecin a conclu à une anomalie bénigne, c’est-à-dire non cancéreuse.",
    ton: "doux",
  },
  malin: {
    titre: "Examens complémentaires",
    texte: "Votre médecin souhaite des examens complémentaires pour mieux comprendre ce résultat.",
    ton: "attention",
  },
  indetermine: {
    titre: "Conclusion à venir",
    texte: "Votre médecin n’a pas encore pu conclure : d’autres examens sont nécessaires.",
    ton: "neutre",
  },
};

export const STATUT_RDV = {
  demande: ["En attente de réponse", "p-attente"],
  confirme: ["Confirmé", "p-benin"],
  refuse: ["Non accepté", "p-malin"],
  annule: ["Annulé", "p-neutre"],
};

export const jourLong = (iso) => new Date(iso).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
export const heure = (iso) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
