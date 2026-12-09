# Amal

Aide au diagnostic du cancer du sein à partir d'une cytoponction (jeu WDBC, 30 caractéristiques).
*Prendre soin, dès le premier signe.*

## Architecture

Toute la plateforme se lance avec Docker Compose :

| Service | Rôle |
|---|---|
| `nginx` | Entrée : HTTPS et proxy inverse vers le frontend et l'API |
| `frontend` | React (application d'une seule page) avec 4 espaces : patiente, médecin, admin hôpital, admin ML |
| `api` | Flask servi par Gunicorn : modules Auth (JWT), Extraction (pdfplumber, OCR Tesseract, CSV), Prédiction, SHAP |
| `mysql` | Comptes et historique des analyses |

## Avancement

| Partie | Contenu | État |
|---|---|---|
| 0 | Fondations : React, charte graphique, logo SVG, squelette Docker Compose | fait |
| 1 | Site public : accueil, projet, FAQ, contact, page Fonctionnement cachée | fait |
| 2 | Authentification : comptes, jetons JWT, rôle vérifié à chaque route, mot de passe oublié | fait |
| 3a | Espace médecin : tableau de bord, patientes, dossier, nouvelle analyse (30 mesures, CSV), résultat avec prédiction et SHAP, décision | fait |
| 3b | Espace médecin : historique filtré, comparaison, rapport PDF archivé, rendez-vous, notifications | fait |
| 4 | Espace patiente : accueil, résultats interprétés (sans détail technique), compte rendu PDF, rendez-vous, dossier, notifications | fait |
| 5 | Admin hôpital : statistiques, vérification des médecins, comptes, attribution des dossiers, journal des analyses (CSV) | fait |
| 6 | Admin ML : modèle en service, performances et seuil, comparaison des modèles, registre et mise en service, surveillance (dérive, désaccords), journal des prédictions (CSV) | fait |
| 7 | Extraction PDF et photo (pdfplumber, OCR Tesseract), e-mails (SMTP ou boîte de test), MySQL de WAMP | fait |
| 8 | Mise en service complète : Docker Compose, Nginx HTTPS, Gunicorn, MySQL | fait |

## Lancer en développement (sans Docker)

**API Flask** (port 5001). Elle lit `api/.env` s'il existe (voir plus bas pour MySQL).
Sans `DATABASE_URL`, elle utilise un fichier SQLite local `api/amal_dev.db`.

L'OCR des photos demande le logiciel **Tesseract** : `winget install UB-Mannheim.TesseractOCR`
(ou `TESSERACT_CMD=C:\chemin\tesseract.exe` dans `api/.env`). Sans lui, le PDF et le CSV marchent quand même.

```bash
cd api
py -3.12 -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
.venv\Scripts\python scripts\creer_modele_dev.py
.venv\Scripts\python -m flask --app app creer-comptes-demo
.venv\Scripts\python -m flask --app app creer-donnees-demo
.venv\Scripts\python -m flask --app app creer-rdv-demo
.venv\Scripts\python -m flask --app app run --port 5001
```

### Le modèle

L'API charge, dans cet ordre : le dernier modèle **mis en service par l'admin ML** (page « Modèles »),
puis la variable `MODELE_PATH`, puis `api/modeles/modele_amal.joblib` (exporté par la partie 7.4 du
notebook), puis `api/modeles/modele_amal_dev.joblib`.

**Métriques pour l'espace admin ML** : coller `notebook/cellule_7_5_export_metriques.py` dans le
notebook juste après la cellule 7.4 et l'exécuter. Elle télécharge `metriques_amal.json`, à déposer
dans `api/modeles/` à côté de `modele_amal.joblib` (même nom, `modele_` → `metriques_`, `.json`).
Elle contient les métriques du test aux deux seuils, les intervalles de confiance, la courbe ROC,
la courbe précision-rappel, les métriques à chaque seuil de 0,01 à 0,99 et le tableau comparatif
de la section 7.

Pour des raisons de sécurité (un fichier `.joblib` peut exécuter du code), aucun modèle ne s'envoie
par le site : on dépose les fichiers dans `api/modeles/` sur le serveur, puis l'admin ML choisit
lequel est en service. Chaque fichier est rejoué sur le jeu de test avant d'être activable.

Le modèle de **développement** est créé par `scripts/creer_modele_dev.py` : régression logistique sur le
même jeu WDBC, même format (`nom`, `modele`, `seuil`, `colonnes`) et même règle de seuil (rappel ≥ 98 %).
Il sert seulement à faire tourner Amal avant d'avoir le vrai fichier. Dès que `modele_amal.joblib`
est déposé, l'API l'utilise (sauf si l'admin ML a activé un autre modèle). Si le modèle retenu est XGBoost, LightGBM ou CatBoost,
installer aussi la bibliothèque correspondante.

**Frontend React** (port 5173, `/api` est envoyé vers le port 5001) :

```bash
cd frontend
npm install
npm run dev
```

Puis ouvrir http://localhost:5173.

### Comptes de démonstration

Créés par `creer-comptes-demo`, avec le mot de passe `DEMO_MOT_DE_PASSE` (par défaut `Amal-demo-2026`) :

| Rôle | E-mail |
|---|---|
| Patiente | patiente@amal.test |
| Médecin | medecin@amal.test |
| Admin hôpital | hopital@amal.test |
| Admin ML | ml@amal.test |
| Second médecin (pour la réattribution des dossiers) | medecin2@amal.test |
| Médecin inscrit, en attente de vérification par l’admin hôpital | medecin-attente@amal.test |

### Tests de l'API

```bash
cd api
.venv\Scripts\python -m pytest -q tests
```

Les mêmes tests passent sur MySQL : définir `AMAL_TEST_DATABASE_URL` vers une base vide dédiée
(par exemple `mysql+pymysql://amal:…@127.0.0.1:3306/amal_test?charset=utf8mb4`).

### MySQL de WAMP (développement)

Créer la base et un utilisateur (phpMyAdmin ou `mysql -u root`) :

```sql
CREATE DATABASE amal CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'amal'@'localhost' IDENTIFIED BY 'un-mot-de-passe';
CREATE USER 'amal'@'127.0.0.1' IDENTIFIED BY 'un-mot-de-passe';
GRANT ALL PRIVILEGES ON amal.* TO 'amal'@'localhost';
GRANT ALL PRIVILEGES ON amal.* TO 'amal'@'127.0.0.1';
```

Puis importer `mysql/init/01-schema.sql` dans la base `amal` et écrire dans `api/.env` :

```
DATABASE_URL=mysql+pymysql://amal:un-mot-de-passe@127.0.0.1:3306/amal?charset=utf8mb4
JWT_SECRET_KEY=une-longue-chaine-aleatoire
```

Relancer ensuite les commandes `creer-comptes-demo`, `creer-donnees-demo` et `creer-rdv-demo`.

### E-mails

Sans serveur SMTP (`SMTP_HOTE` vide) et en mode développement, les e-mails (activation d'un compte
créé par l'admin, mot de passe oublié, médecin validé) sont enregistrés dans `api/courriels_dev/` et
visibles sur **http://localhost:5173/boite-de-test**. Avec un SMTP configuré (voir `.env.example`),
ils partent pour de vrai, et l'admin hôpital ne voit plus le lien d'activation. Si l'envoi échoue,
le lien lui est affiché pour qu'il le transmette lui-même.

### Import d'un compte rendu

Dans « Nouvelle analyse », le médecin importe un CSV, un PDF ou une photo (PNG, JPEG, TIFF, 10 Mo,
5 pages au plus). Les mesures sont reconnues en français ou en anglais (« Rayon · moyenne »,
`radius_mean`, tableau moyenne / erreur type / pire valeur). Chaque case indique la ligne du document
d'où vient la valeur ; les valeurs inhabituelles sont en orange, et le médecin coche « J'ai comparé
les valeurs avec le document » avant de lancer. Le fichier n'est pas conservé sur le serveur.
Des fichiers d'essai sont dans `exemples/`.

## Lancer toute la plateforme (Docker, HTTPS)

Architecture : **Nginx** (HTTPS, en-têtes de sécurité, limite de tentatives de connexion) →
**frontend** React construit et servi par Nginx, et **API** Flask sous Gunicorn (avec Tesseract) →
**MySQL 8.4** (volume `mysql_data`, schéma `mysql/init/01-schema.sql` appliqué au premier démarrage).

1. Copier `.env.example` en `.env` et mettre des mots de passe longs et aléatoires
   (le même mot de passe dans `MYSQL_PASSWORD` et `DATABASE_URL`).
2. Créer le certificat HTTPS de développement (voir `nginx/certs/README.md`).
3. Construire et démarrer :

   ```bash
   docker compose up --build -d
   docker compose ps
   ```

4. Au premier lancement, créer les comptes et les données de démonstration :

   ```bash
   docker compose exec api flask --app app creer-comptes-demo
   docker compose exec api flask --app app creer-donnees-demo
   docker compose exec api flask --app app creer-rdv-demo
   ```

5. Ouvrir **https://localhost**. Le certificat étant auto-signé, le navigateur affiche un avertissement
   la première fois (« Paramètres avancés » → continuer vers localhost). En production : vrai certificat
   (Let's Encrypt) et ligne `Strict-Transport-Security` à décommenter dans `nginx/nginx.conf`.

Ports : HTTPS sur **443** ; HTTP sur **8080** (le port 80 de Windows est pris par Apache/WAMP),
redirigé vers HTTPS. MySQL n'est pas ouvert sur Windows (voir le commentaire dans `docker-compose.yml`).

Modèles : `api/modeles/` est monté en lecture seule dans l'API ; y déposer `modele_amal.joblib` et
`metriques_amal.json`, puis choisir le modèle en service dans l'espace admin ML.

Arrêter : `docker compose down` (les données MySQL restent dans le volume ;
`docker compose down -v` les efface définitivement).

Sous Windows, si Docker Desktop refuse de démarrer avec « The file cannot be accessed by the system »
sur un fichier `.sock` : le dossier `%LOCALAPPDATA%` est compressé (NTFS) et les sockets de Docker ne le
supportent pas. Fermer Docker, renommer `%LOCALAPPDATA%\Docker\run` et `%LOCALAPPDATA%\docker-secrets-engine`,
recréer ces deux dossiers vides, puis `compact /u /s:"%LOCALAPPDATA%\Docker" /i /q`.
