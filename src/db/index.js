// Punto único de acceso a datos. El resto del sistema usa esta interfaz y no sabe qué motor hay debajo:
//   todos(sql, params)    → filas
//   uno(sql, params)      → fila | undefined
//   ejecutar(sql, params) → { id, cambios }
//   transaccion(async (tx) => …)
//   esDuplicado(error)    → true si violó un UNIQUE
//   cerrar()
//
// Las consultas usan SQL común a SQLite y MySQL (placeholders "?", sin funciones propias de un motor).
import { config } from '../config.js';

let db;
try {
  db = config.db.cliente === 'mysql'
    ? await (await import('./mysql.js')).crearMysql(config.db.mysql)
    : await (await import('./sqlite.js')).crearSqlite(config.db.archivo);
} catch (e) {
  console.error(`\n✖ No se pudo abrir la base de datos (${config.db.cliente}).\n  ${e.message}\n`);
  process.exit(1);
}

export default db;
