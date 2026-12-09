import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "./AuthContext";
import { Ruban } from "../components/Logo";

/** Garde de route : connecté, et avec l'un des rôles autorisés. Le serveur revérifie à chaque appel. */
export default function Protege({ roles, children }) {
  const { utilisateur, chargement } = useAuth();
  const location = useLocation();

  if (chargement) {
    return (
      <div className="chargement" role="status" aria-label="Chargement">
        <Ruban anime taille={64} />
      </div>
    );
  }
  if (!utilisateur) return <Navigate to="/connexion" replace state={{ depuis: location.pathname }} />;
  if (roles && !roles.includes(utilisateur.role)) {
    return <Navigate to="/acces-refuse" replace state={{ demande: location.pathname }} />;
  }
  return children;
}
