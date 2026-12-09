/* Icônes au trait, dessinées pour Amal (24 × 24). */
const I = ({ children, ...p }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    {children}
  </svg>
);

export const Fleche = (p) => <I {...p}><path d="M5 12h14M13 6l6 6-6 6" /></I>;
export const Microscope = (p) => <I {...p}><path d="M9 3h4l-1 7H10z" /><path d="M11 10v3" /><path d="M6 21h12M8 21a6 6 0 0 1 9-8.5" /><circle cx="11" cy="15" r="2" /></I>;
export const Balance = (p) => <I {...p}><path d="M12 4v16M7 20h10M5 8h14" /><path d="M5 8l-3 6a3 3 0 0 0 6 0zM19 8l-3 6a3 3 0 0 0 6 0z" /></I>;
export const Loupe = (p) => <I {...p}><circle cx="11" cy="11" r="6" /><path d="m20 20-4.5-4.5M8.5 11h5M11 8.5v5" /></I>;
export const Coeur = (p) => <I {...p}><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></I>;
export const Patiente = (p) => <I {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></I>;
export const Stetho = (p) => <I {...p}><path d="M6 3v6a4 4 0 0 0 8 0V3" /><path d="M10 13v3a5 5 0 0 0 10 0v-2" /><circle cx="20" cy="12" r="2" /></I>;
export const Batiment = (p) => <I {...p}><path d="M4 21V5l8-3v19M12 8h8v13M8 8h.01M8 12h.01M8 16h.01M16 12h.01M16 16h.01M2 21h20" /></I>;
export const Courbe = (p) => <I {...p}><path d="M3 20h18M4 16l5-6 4 3 6-8" /><circle cx="19" cy="5" r="1.2" /></I>;
export const Bouclier = (p) => <I {...p}><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="m9 12 2 2 4-4" /></I>;
export const Document = (p) => <I {...p}><path d="M6 2h9l5 5v15H6z" /><path d="M14 2v6h6M9 13h6M9 17h6" /></I>;
export const Plus = (p) => <I {...p}><path d="M12 5v14M5 12h14" /></I>;
export const Menu = (p) => <I {...p}><path d="M4 7h16M4 12h16M4 17h16" /></I>;
export const Croix = (p) => <I {...p}><path d="M6 6l12 12M18 6 6 18" /></I>;
export const Check = (p) => <I {...p}><path d="m5 12 5 5 9-10" /></I>;
export const Mail = (p) => <I {...p}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></I>;
export const Oeil = (p) => <I {...p}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></I>;
export const OeilBarre = (p) => <I {...p}><path d="M3 3l18 18M10.6 5.1A10.8 10.8 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6C3.9 8.4 2 12 2 12s3.5 7 10 7c1.8 0 3.4-.5 4.8-1.3" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></I>;
export const Cadenas = (p) => <I {...p}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></I>;
export const Retour = (p) => <I {...p}><path d="M19 12H5M11 6l-6 6 6 6" /></I>;
export const Sortie = (p) => <I {...p}><path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" /></I>;
