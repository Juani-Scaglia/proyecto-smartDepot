// Carga datos de ejemplo con fechas relativas a hoy: `npm run demo`
// Usa la base configurada (SQLite por defecto, o MySQL si DB_CLIENTE=mysql en el .env).
import db from './db/index.js';
import { config } from './config.js';
import { crearCliente, crearProducto, registrarCompra } from './servicio.js';
import { hoyISO, sumarDias } from './logica.js';

const { n } = await db.uno('SELECT COUNT(*) AS n FROM clientes');
if (n > 0) {
  console.log('La base ya tiene datos; no cargo la demo.');
  await db.cerrar();
  process.exit(0);
}

const hoy = hoyISO();
const hace = (d) => sumarDias(hoy, -d);

const hojas = (await crearProducto({ nombre: 'Media hoja' })).id;
const fibrones = (await crearProducto({ nombre: 'Fibrones' })).id;

const escuela = (await crearCliente({ nombre: 'Escuela N° 12', telefono: '5491100000001' })).id;
const libreria = (await crearCliente({ nombre: 'Librería Centro', telefono: '5491100000002' })).id;
const oficina = (await crearCliente({ nombre: 'Estudio Pérez', email: 'compras@ejemplo.com' })).id;

const compras = [
  // Compra hojas cada 14 días; la última hace 11 → ya toca avisar (75% de 14 = día 10)
  [escuela, hojas, [39, 25, 11]],
  // Fibrones cada ~30 días; la última hace 5 → tranquilo
  [escuela, fibrones, [65, 35, 5]],
  // Hojas cada 7 días; la última hace 9 → atrasado
  [libreria, hojas, [23, 16, 9]],
  // Una sola compra → todavía aprendiendo
  [oficina, fibrones, [3]],
];
for (const [c, p, dias] of compras) {
  for (const d of dias) await registrarCompra({ clienteId: c, productoId: p, fecha: hace(d) }, { hoy: hace(d) });
}

await db.cerrar();
console.log(`Demo cargada en ${config.db.cliente === 'mysql' ? `MySQL (${config.db.mysql.base})` : 'SQLite'}. Corré \`npm start\` y abrí http://localhost:${config.port}`);
