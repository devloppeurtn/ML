const I = ({ children, ...p }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    {children}
  </svg>
);

export const Accueil = (p) => <I {...p}><path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z" /></I>;
export const Patientes = (p) => <I {...p}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.8.7 3 2.5 3.5 5.2" /></I>;
export const Plus = (p) => <I {...p}><path d="M12 5v14M5 12h14" /></I>;
export const Horloge = (p) => <I {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></I>;
export const Calendrier = (p) => <I {...p}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></I>;
export const Document = (p) => <I {...p}><path d="M6 2h9l5 5v15H6z" /><path d="M14 2v6h6M9 13h6M9 17h6" /></I>;
export const Cloche = (p) => <I {...p}><path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z" /><path d="M10 21h4" /></I>;
export const Recherche = (p) => <I {...p}><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4-4" /></I>;
export const Crayon = (p) => <I {...p}><path d="M4 20h4L20 8l-4-4L4 16z" /></I>;
export const Televerser = (p) => <I {...p}><path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 16v4h16v-4" /></I>;
export const Fiole = (p) => <I {...p}><path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3" /><path d="M7 15h10" /></I>;
export const Telecharger = (p) => <I {...p}><path d="M12 4v12M7 11l5 5 5-5" /><path d="M4 20h16" /></I>;
export const Comparer = (p) => <I {...p}><path d="M8 4v16M16 4v16" /><path d="m4 8 4-4 4 4M12 16l4 4 4-4" /></I>;
export const Coche = (p) => <I {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></I>;
export const Croix = (p) => <I {...p}><path d="M6 6l12 12M18 6 6 18" /></I>;
export const Bouclier = (p) => <I {...p}><path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6z" /><path d="m8.8 12 2.2 2.2 4.3-4.4" /></I>;
export const Dossiers = (p) => <I {...p}><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z" /></I>;
export const Liste = (p) => <I {...p}><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="18" r="1" /></I>;
export const Copier = (p) => <I {...p}><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8" /></I>;
