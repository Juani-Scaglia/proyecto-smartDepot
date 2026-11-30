// Adaptador MySQL (pool de conexiones). Para producción o para varios usuarios a la vez.
import { mysql as migraciones } from './migraciones.js';

export async function crearMysql(cfg) {
  const mysql = await import('mysql2/promise');
  const base = {
    host: cfg.host, port: cfg.port, user: cfg.usuario, password: cfg.clave, charset: 'utf8mb4',
    ssl: cfg.ssl ? { minVersion: 'TLSv1.2', rejectUnauthorized: true, ...(cfg.sslCa && { ca: cfg.sslCa }) } : undefined,
  };

  // Crea la base si no existe (necesita permiso; si no lo hay, se asume que ya está creada).
  try {
    const c = await mysql.createConnection(base);
    await c.query(`CREATE DATABASE IF NOT EXISTS \`${cfg.base.replace(/`/g, '')}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`);
    await c.end();
  } catch (e) {
    if (e.code === 'ECONNREFUSED') throw new Error(`No se pudo conectar a MySQL en ${cfg.host}:${cfg.port}. ¿Está encendido?`);
    if (e.code === 'ER_ACCESS_DENIED_ERROR') throw new Error(`MySQL rechazó el usuario "${cfg.usuario}". Revisá MYSQL_USUARIO y MYSQL_CLAVE en el archivo .env.`);
    if (e.code === 'ENOTFOUND') throw new Error(`No existe el servidor MySQL "${cfg.host}". Revisá MYSQL_HOST o MYSQL_URL.`);
    if (/insecure transport|secure transport|SSL/i.test(e.message)) throw new Error(`El servidor exige conexión cifrada. Agregá MYSQL_SSL=true. (${e.message})`);
    // Sin permiso para crear bases: seguimos e intentamos usar la existente.
  }

  const pool = mysql.createPool({
    ...base, database: cfg.base, connectionLimit: cfg.conexiones,
    waitForConnections: true, dateStrings: true, decimalNumbers: true, supportBigNumbers: true, bigNumberStrings: false,
  });

  // Migraciones, con un candado para que dos servidores no las apliquen a la vez.
  const c = await pool.getConnection();
  try {
    // Algunos servicios compatibles con MySQL no tienen GET_LOCK: en ese caso se sigue sin candado.
    await c.query(`SELECT GET_LOCK('reposicion_migraciones', 30)`).catch(() => {});
    await c.query(`CREATE TABLE IF NOT EXISTS esquema_version (version INT NOT NULL PRIMARY KEY, aplicada VARCHAR(30) NOT NULL) ENGINE=InnoDB`);
    const [[{ v }]] = await c.query('SELECT COALESCE(MAX(version), 0) AS v FROM esquema_version');
    for (let i = v; i < migraciones.length; i++) {
      try {
        // En MySQL los CREATE/ALTER confirman solos: cada migración se registra al terminar.
        for (const sql of migraciones[i]) await c.query(sql);
        await c.query('INSERT INTO esquema_version (version, aplicada) VALUES (?, ?)', [i + 1, new Date().toISOString()]);
      } catch (e) {
        throw new Error(`Falló la migración MySQL ${i + 1}: ${e.message}`);
      }
    }
  } finally {
    await c.query(`SELECT RELEASE_LOCK('reposicion_migraciones')`).catch(() => {});
    c.release();
  }

  const sobre = (ejecutor) => ({
    dialecto: 'mysql',
    async todos(sql, p = []) { const [filas] = await ejecutor.execute(sql, p); return filas; },
    async uno(sql, p = []) { const [filas] = await ejecutor.execute(sql, p); return filas[0]; },
    async ejecutar(sql, p = []) {
      const [r] = await ejecutor.execute(sql, p);
      return { id: Number(r.insertId), cambios: Number(r.affectedRows) };
    },
  });

  return {
    ...sobre(pool),
    async transaccion(fn) {
      const cx = await pool.getConnection();
      try {
        await cx.beginTransaction();
        const r = await fn(sobre(cx));
        await cx.commit();
        return r;
      } catch (e) {
        await cx.rollback().catch(() => {});
        throw e;
      } finally {
        cx.release();
      }
    },
    esDuplicado: (e) => e?.code === 'ER_DUP_ENTRY',
    async cerrar() { await pool.end(); },
  };
}
