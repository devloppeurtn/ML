import { Link } from "react-router-dom";
import { Ruban } from "../components/Logo";
import { Page } from "../components/Animations";

export default function Bientot({ titre }) {
  return (
    <Page>
      <section className="vide">
        <div className="conteneur">
          <Ruban anime taille={90} />
          <h1>{titre}</h1>
          <p className="lead">Cet espace ouvre très bientôt.</p>
          <Link to="/" className="btn btn-contour">Retour à l’accueil</Link>
        </div>
      </section>
    </Page>
  );
}
