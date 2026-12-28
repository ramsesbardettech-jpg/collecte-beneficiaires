-- Base D1 du projet de collecte Rams Cod
CREATE TABLE IF NOT EXISTS fiches (
  id TEXT PRIMARY KEY,
  date_fiche TEXT,
  programme TEXT,
  type_fiche TEXT,
  enqueteur TEXT,
  localite TEXT,
  nom TEXT,
  sexe TEXT,
  age TEXT,
  notes TEXT,
  consentement INTEGER NOT NULL DEFAULT 0,
  latitude REAL,
  longitude REAL,
  cree TEXT,
  recu TEXT
);

CREATE INDEX IF NOT EXISTS idx_fiches_programme ON fiches (programme);
CREATE INDEX IF NOT EXISTS idx_fiches_localite ON fiches (localite);
CREATE INDEX IF NOT EXISTS idx_fiches_recu ON fiches (recu);

CREATE TABLE IF NOT EXISTS medias (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fiche_id TEXT NOT NULL,
  type_media TEXT,
  contenu TEXT,
  FOREIGN KEY (fiche_id) REFERENCES fiches (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_medias_fiche ON medias (fiche_id);
