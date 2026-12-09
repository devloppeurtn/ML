import { Link } from "react-router-dom";
import { Ruban } from "../components/Logo";
import { Page } from "../components/Animations";

export default function Introuvable() {
  return (
    <Page>
      <section className="vide">
        <div className="conteneur">
          <Ruban taille={80} />
          <h1>Page <em>introuvable</em></h1>
          <p className="lead">L’adresse demandée n’existe pas ou a changé.</p>
          <Link to="/" className="btn btn-plein">Retour à l’accueil</Link>
        </div>
      </section>
    </Page>
  );
}
