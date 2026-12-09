-- Schéma initial d'Amal (exécuté une seule fois, à la création du volume MySQL).
-- Il correspond aux modèles de l'API (api/modeles_bd.py).

CREATE TABLE IF NOT EXISTS utilisateurs (
  id                  INT AUTO_INCREMENT PRIMARY KEY,
  nom                 VARCHAR(120) NOT NULL,
  email               VARCHAR(190) NOT NULL UNIQUE,
  mot_de_passe        VARCHAR(255) NOT NULL,          -- hachage, jamais en clair
  role                ENUM('patiente','medecin','admin_hopital','admin_ml') NOT NULL,
  rpps                CHAR(11) NULL,                  -- numéro professionnel des médecins
  actif               BOOLEAN NOT NULL DEFAULT TRUE,
  valide              BOOLEAN NOT NULL DEFAULT TRUE,   -- FALSE : médecin inscrit seul, RPPS à vérifier par l'établissement
  cree_le             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  derniere_connexion  DATETIME NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS liens_reinitialisation (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  utilisateur_id  INT NOT NULL,
  empreinte       CHAR(64) NOT NULL UNIQUE,          -- SHA-256 du jeton, le jeton n'est jamais stocké
  expire_le       DATETIME NOT NULL,
  utilise         BOOLEAN NOT NULL DEFAULT FALSE,
  FOREIGN KEY (utilisateur_id) REFERENCES utilisateurs(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS jetons_revoques (
  jti        CHAR(36) PRIMARY KEY,                   -- identifiant d'un JWT fermé par une déconnexion
  expire_le  DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Dossier d'une patiente, suivi par un médecin (la patiente peut ne pas avoir de compte)
CREATE TABLE IF NOT EXISTS patientes (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  nom             VARCHAR(120) NOT NULL,
  date_naissance  DATE NULL,
  email           VARCHAR(190) NULL,
  telephone       VARCHAR(40) NULL,
  antecedents     ENUM('aucun','1er_degre','2e_degre') NOT NULL DEFAULT 'aucun',
  brca            ENUM('non_teste','negatif','brca1','brca2') NOT NULL DEFAULT 'non_teste',
  densite         ENUM('A','B','C','D') NULL,
  medecin_id      INT NOT NULL,
  utilisateur_id  INT NULL,
  cree_le         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (medecin_id),
  FOREIGN KEY (medecin_id) REFERENCES utilisateurs(id),
  FOREIGN KEY (utilisateur_id) REFERENCES utilisateurs(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS analyses (
  id                 INT AUTO_INCREMENT PRIMARY KEY,
  patiente_id        INT NOT NULL,
  medecin_id         INT NOT NULL,
  mesures            JSON NOT NULL,                  -- les 30 caractéristiques
  source             ENUM('saisie','pdf','image','csv') NOT NULL DEFAULT 'saisie',
  classe             ENUM('benin','malin') NOT NULL,
  probabilite        DOUBLE NOT NULL,                -- probabilité d'être malin
  seuil              DOUBLE NOT NULL,
  modele             VARCHAR(120) NOT NULL,          -- nom du modèle utilisé, gardé pour l'historique
  explication        JSON NOT NULL,                  -- contributions SHAP
  statut             ENUM('en_attente','validee','contestee') NOT NULL DEFAULT 'en_attente',
  diagnostic_retenu  ENUM('benin','malin','indetermine') NULL,
  interpretation     TEXT NULL,                      -- décision du médecin
  decide_le          DATETIME NULL,
  cree_le            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (patiente_id), INDEX (medecin_id), INDEX (cree_le),
  FOREIGN KEY (patiente_id) REFERENCES patientes(id),
  FOREIGN KEY (medecin_id)  REFERENCES utilisateurs(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS observations (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  patiente_id  INT NOT NULL,
  auteur_id    INT NOT NULL,
  texte        TEXT NOT NULL,
  partagee     BOOLEAN NOT NULL DEFAULT TRUE,        -- visible par la patiente
  cree_le      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (patiente_id),
  FOREIGN KEY (patiente_id) REFERENCES patientes(id),
  FOREIGN KEY (auteur_id) REFERENCES utilisateurs(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Trace de chaque modification d'un dossier patiente
CREATE TABLE IF NOT EXISTS modifications_dossier (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  patiente_id  INT NOT NULL,
  auteur_id    INT NOT NULL,
  champ        VARCHAR(60) NOT NULL,
  avant        VARCHAR(255) NULL,
  apres        VARCHAR(255) NULL,
  le           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (patiente_id),
  FOREIGN KEY (patiente_id) REFERENCES patientes(id),
  FOREIGN KEY (auteur_id) REFERENCES utilisateurs(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS rendez_vous (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  patiente_id  INT NOT NULL,
  medecin_id   INT NOT NULL,
  date_heure   DATETIME NOT NULL,
  motif        VARCHAR(200) NOT NULL,
  statut       ENUM('demande','confirme','refuse','annule') NOT NULL DEFAULT 'demande',
  demande_par  ENUM('patiente','medecin') NOT NULL DEFAULT 'patiente',
  message      VARCHAR(500) NULL,                    -- réponse du médecin (motif d'un refus)
  cree_le      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (patiente_id), INDEX (medecin_id), INDEX (date_heure),
  FOREIGN KEY (patiente_id) REFERENCES patientes(id),
  FOREIGN KEY (medecin_id) REFERENCES utilisateurs(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS notifications (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  utilisateur_id  INT NOT NULL,
  texte           VARCHAR(300) NOT NULL,
  lien            VARCHAR(200) NULL,
  lue             BOOLEAN NOT NULL DEFAULT FALSE,
  cree_le         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (utilisateur_id), INDEX (cree_le),
  FOREIGN KEY (utilisateur_id) REFERENCES utilisateurs(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Rapports PDF remis, archivés tels quels
CREATE TABLE IF NOT EXISTS rapports (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  analyse_id  INT NOT NULL,
  auteur_id   INT NOT NULL,
  contenu     MEDIUMBLOB NOT NULL,
  cree_le     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (analyse_id),
  FOREIGN KEY (analyse_id) REFERENCES analyses(id),
  FOREIGN KEY (auteur_id) REFERENCES utilisateurs(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Modèles mis en service par l'admin ML (la ligne la plus récente désigne le modèle actif)
CREATE TABLE IF NOT EXISTS activations_modele (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  fichier    VARCHAR(200) NOT NULL,
  empreinte  CHAR(64) NOT NULL,
  nom        VARCHAR(200) NOT NULL,
  auteur_id  INT NOT NULL,
  motif      VARCHAR(500) NOT NULL,
  le         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (le),
  FOREIGN KEY (auteur_id) REFERENCES utilisateurs(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
