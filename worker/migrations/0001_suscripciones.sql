-- Solo lo justo para mandar el aviso: nada de ropa ni de quien es cada uno
CREATE TABLE suscripciones (
  endpoint TEXT PRIMARY KEY,
  hora INTEGER NOT NULL,
  zona TEXT NOT NULL,
  proximo INTEGER NOT NULL
);
CREATE INDEX suscripciones_proximo ON suscripciones (proximo);
