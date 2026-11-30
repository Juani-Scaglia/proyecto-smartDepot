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

// ---------------------------------------------------------------------------
// 3 · tienda: cuentas de clientes, ofertas (packs) y pedidos
// ---------------------------------------------------------------------------
const PACKS = [
  { nombre: 'Home Office', descuento: 25, para: 'Quien trabaja desde casa', destacado: 1,
    items: ['2 resmas A4 75 g', '1 cartucho de tinta negro + 1 color', 'Set de 5 lapiceras', '4 resaltadores', 'Block de notas adhesivas', 'Organizador de escritorio'] },
  { nombre: 'Estudiante', descuento: 20, para: 'Secundaria y universidad', destacado: 0,
    items: ['1 resma A4 75 g', 'Carpeta N° 3 con 100 hojas', 'Set de 10 lapiceras', '4 resaltadores', 'Cuaderno universitario', 'Cartuchera'] },
  { nombre: 'Oficina Chica', descuento: 30, para: 'Equipos de hasta 10 personas', destacado: 0,
    items: ['5 resmas A4 75 g', '1 toner compatible', '10 biblioratos', 'Broches N° 10 ×5000', 'Abrochadora', 'Set de 20 lapiceras'] },
  { nombre: 'Impresión Total', descuento: 28, para: 'Quien imprime mucho', destacado: 0,
    items: ['10 resmas A4 75 g', '2 toner compatibles', '1 cartucho de tinta color', '1 resma A4 90 g'] },
  { nombre: 'Creativo', descuento: 22, para: 'Diseño, arte y manualidades', destacado: 0,
    items: ['Block de hojas canson', 'Set de 24 fibras', 'Set de 12 marcadores', 'Tijera y cutter', 'Cinta de papel', 'Pegamento en barra'] },
];
const txt = (s) => `'${String(s).replace(/'/g, "''")}'`;
const sembrarPacks = PACKS.map((p, i) =>
  `INSERT INTO ofertas (nombre, descuento, para, items, destacado, activa, orden)
   VALUES (${txt(p.nombre)}, ${p.descuento}, ${txt(p.para)}, ${txt(JSON.stringify(p.items))}, ${p.destacado}, 1, ${i + 1})`);

sqlite.push([
  `CREATE TABLE IF NOT EXISTS cuentas (
    id          INTEGER PRIMARY KEY,
    cliente_id  INTEGER NOT NULL UNIQUE REFERENCES clientes(id) ON DELETE CASCADE,
    email       TEXT NOT NULL UNIQUE,
    clave_hash  TEXT NOT NULL,
    creada      TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS ofertas (
    id        INTEGER PRIMARY KEY,
    nombre    TEXT NOT NULL,
    descuento INTEGER NOT NULL DEFAULT 0,
    para      TEXT,
    items     TEXT NOT NULL,
    destacado INTEGER NOT NULL DEFAULT 0,
    activa    INTEGER NOT NULL DEFAULT 1,
    orden     INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS pedidos (
    id            INTEGER PRIMARY KEY,
    cliente_id    INTEGER NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
    oferta_id     INTEGER,
    oferta_nombre TEXT NOT NULL,
    cantidad      INTEGER NOT NULL DEFAULT 1,
    nota          TEXT,
    estado        TEXT NOT NULL DEFAULT 'pendiente',
    creado        TEXT NOT NULL,
    actualizado   TEXT,
    compra_id     INTEGER
  )`,
  `CREATE INDEX IF NOT EXISTS pedidos_cliente ON pedidos(cliente_id)`,
  ...sembrarPacks,
]);

mysql.push([
  `CREATE TABLE IF NOT EXISTS cuentas (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    cliente_id  INT NOT NULL,
    email       VARCHAR(190) NOT NULL,
    clave_hash  VARCHAR(200) NOT NULL,
    creada      VARCHAR(30) NOT NULL,
    UNIQUE KEY cuentas_cliente (cliente_id),
    UNIQUE KEY cuentas_email (email),
    CONSTRAINT cuentas_cliente_fk FOREIGN KEY (cliente_id) REFERENCES clientes(id) ON DELETE CASCADE
  ) ${TABLA}`,
  `CREATE TABLE IF NOT EXISTS ofertas (
    id        INT AUTO_INCREMENT PRIMARY KEY,
    nombre    VARCHAR(100) NOT NULL,
    descuento INT NOT NULL DEFAULT 0,
    para      VARCHAR(150) NULL,
    items     TEXT NOT NULL,
    destacado INT NOT NULL DEFAULT 0,
    activa    INT NOT NULL DEFAULT 1,
    orden     INT NOT NULL DEFAULT 0
  ) ${TABLA}`,
  `CREATE TABLE IF NOT EXISTS pedidos (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    cliente_id    INT NOT NULL,
    oferta_id     INT NULL,
    oferta_nombre VARCHAR(100) NOT NULL,
    cantidad      INT NOT NULL DEFAULT 1,
    nota          VARCHAR(500) NULL,
    estado        VARCHAR(12) NOT NULL DEFAULT 'pendiente',
    creado        CHAR(10) NOT NULL,
    actualizado   VARCHAR(30) NULL,
    compra_id     INT NULL,
    KEY pedidos_cliente (cliente_id),
    CONSTRAINT pedidos_cliente_fk FOREIGN KEY (cliente_id) REFERENCES clientes(id) ON DELETE CASCADE
  ) ${TABLA}`,
  ...sembrarPacks,
]);

// ---------------------------------------------------------------------------
// 4 · estado del mail automático de cada aviso
// ---------------------------------------------------------------------------
sqlite.push([
  `ALTER TABLE avisos ADD COLUMN email_estado TEXT`,      // enviado | sin_email | desactivado | error
  `ALTER TABLE avisos ADD COLUMN email_enviado TEXT`,
  `ALTER TABLE avisos ADD COLUMN email_error TEXT`,
]);
mysql.push([
  `ALTER TABLE avisos ADD COLUMN email_estado VARCHAR(20) NULL`,
  `ALTER TABLE avisos ADD COLUMN email_enviado VARCHAR(30) NULL`,
  `ALTER TABLE avisos ADD COLUMN email_error VARCHAR(300) NULL`,
]);
