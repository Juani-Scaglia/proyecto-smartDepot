// Adaptador SQLite (incluido en Node, sin instalar nada). Ideal para desarrollo y tests.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { sqlite as migraciones } from './migraciones.js';

export async function crearSqlite(archivo) {
  if (archivo !== ':memory:') mkdirSync(path.dirname(archivo), { recursive: true });
  const db = new DatabaseSync(archivo);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');

  const version = db.prepare('PRAGMA user_version').get().user_version;
  for (let v = version; v < migraciones.length; v++) {
    db.exec('BEGIN');
    try {
      for (const sql of migraciones[v]) db.exec(sql);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw new Error(`Falló la migración SQLite ${v + 1}: ${e.message}`);
    }
  }

  const cache = new Map();
  const preparar = (sql) => {
    let st = cache.get(sql);
    if (!st) { st = db.prepare(sql); cache.set(sql, st); }
    return st;
  };
  const plano = (fila) => (fila ? { ...fila } : undefined); // node:sqlite devuelve objetos sin prototipo

  // Las transacciones se encolan: SQLite usa una sola conexión.
  let cola = Promise.resolve();

  const conexion = {
    dialecto: 'sqlite',
    async todos(sql, p = []) { return preparar(sql).all(...p).map(plano); },
    async uno(sql, p = []) { return plano(preparar(sql).get(...p)); },
    async ejecutar(sql, p = []) {
      const r = preparar(sql).run(...p);
      return { id: Number(r.lastInsertRowid), cambios: Number(r.changes) };
    },
    transaccion(fn) {
      const corrida = cola.then(async () => {
        db.exec('BEGIN');
        try { const r = await fn(conexion); db.exec('COMMIT'); return r; }
        catch (e) { db.exec('ROLLBACK'); throw e; }
      });
      cola = corrida.catch(() => {});
      return corrida;
    },
    esDuplicado: (e) => /UNIQUE/i.test(String(e?.message)),
    async cerrar() { db.close(); },
  };
  return conexion;
}
