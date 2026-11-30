// Migraciones versionadas por motor.
// Para cambiar el esquema se AGREGA una entrada al final de AMBAS listas (nunca se edita una existente).
// Cada entrada es un array de sentencias SQL que se aplican juntas.

export const sqlite = [
  // 1 · esquema inicial
  [
    `CREATE TABLE IF NOT EXISTS clientes (
      id       INTEGER PRIMARY KEY,
      nombre   TEXT NOT NULL UNIQUE,
      telefono TEXT,
      email    TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS productos (
      id     INTEGER PRIMARY KEY,
      nombre TEXT NOT NULL UNIQUE
    )`,
    `CREATE TABLE IF NOT EXISTS compras (
      id          INTEGER PRIMARY KEY,
      cliente_id  INTEGER NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
      producto_id INTEGER NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
      cantidad    REAL NOT NULL DEFAULT 1,
      fecha       TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS compras_par ON compras(cliente_id, producto_id, fecha)`,
    `CREATE TABLE IF NOT EXISTS avisos (
      id            INTEGER PRIMARY KEY,
      cliente_id    INTEGER NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
      producto_id   INTEGER NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
      ciclo         TEXT NOT NULL,
      token         TEXT NOT NULL UNIQUE,
      mensaje       TEXT NOT NULL,
      enviado       TEXT NOT NULL,
      intentos      INTEGER NOT NULL DEFAULT 1,
      estado        TEXT NOT NULL DEFAULT 'enviado',
      reintentar_en TEXT,
      respondido    TEXT,
      UNIQUE (cliente_id, producto_id, ciclo)
    )`,
  ],
  // 2 · deshacer: borrado lógico de compras y vuelta atrás de avisos cerrados
  [
    `ALTER TABLE compras ADD COLUMN borrada TEXT`,
    `ALTER TABLE avisos  ADD COLUMN estado_previo TEXT`,
    `ALTER TABLE avisos  ADD COLUMN cerrado_por INTEGER`,
    `CREATE INDEX IF NOT EXISTS avisos_cerrado_por ON avisos(cerrado_por)`,
  ],
];

const TABLA = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci';

export const mysql = [
  // 1 · esquema inicial
  [
    `CREATE TABLE IF NOT EXISTS clientes (
      id       INT AUTO_INCREMENT PRIMARY KEY,
      nombre   VARCHAR(150) NOT NULL,
      telefono VARCHAR(20) NULL,
      email    VARCHAR(190) NULL,
      UNIQUE KEY clientes_nombre (nombre)
    ) ${TABLA}`,
    `CREATE TABLE IF NOT EXISTS productos (
      id     INT AUTO_INCREMENT PRIMARY KEY,
      nombre VARCHAR(150) NOT NULL,
      UNIQUE KEY productos_nombre (nombre)
    ) ${TABLA}`,
    `CREATE TABLE IF NOT EXISTS compras (
      id          INT AUTO_INCREMENT PRIMARY KEY,
      cliente_id  INT NOT NULL,
      producto_id INT NOT NULL,
      cantidad    DOUBLE NOT NULL DEFAULT 1,
      fecha       CHAR(10) NOT NULL,
      KEY compras_par (cliente_id, producto_id, fecha),
      CONSTRAINT compras_cliente  FOREIGN KEY (cliente_id)  REFERENCES clientes(id)  ON DELETE CASCADE,
      CONSTRAINT compras_producto FOREIGN KEY (producto_id) REFERENCES productos(id) ON DELETE CASCADE
    ) ${TABLA}`,
    `CREATE TABLE IF NOT EXISTS avisos (
      id            INT AUTO_INCREMENT PRIMARY KEY,
      cliente_id    INT NOT NULL,
      producto_id   INT NOT NULL,
      ciclo         CHAR(10) NOT NULL,
      token         VARCHAR(40) NOT NULL,
      mensaje       TEXT NOT NULL,
      enviado       CHAR(10) NOT NULL,
      intentos      INT NOT NULL DEFAULT 1,
      estado        VARCHAR(12) NOT NULL DEFAULT 'enviado',
      reintentar_en CHAR(10) NULL,
      respondido    CHAR(10) NULL,
      UNIQUE KEY avisos_token (token),
      UNIQUE KEY avisos_ciclo (cliente_id, producto_id, ciclo),
      CONSTRAINT avisos_cliente  FOREIGN KEY (cliente_id)  REFERENCES clientes(id)  ON DELETE CASCADE,
      CONSTRAINT avisos_producto FOREIGN KEY (producto_id) REFERENCES productos(id) ON DELETE CASCADE
    ) ${TABLA}`,
  ],
  // 2 · deshacer: borrado lógico de compras y vuelta atrás de avisos cerrados
  [
    `ALTER TABLE compras ADD COLUMN borrada VARCHAR(30) NULL`,
    // En pasos separados: TiDB no permite indexar una columna agregada en la misma sentencia.
    `ALTER TABLE avisos ADD COLUMN estado_previo VARCHAR(12) NULL`,
    `ALTER TABLE avisos ADD COLUMN cerrado_por INT NULL`,
    `CREATE INDEX avisos_cerrado_por ON avisos (cerrado_por)`,
  ],
];
