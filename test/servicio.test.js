// Corre contra SQLite en memoria por defecto.
// Con TEST_DB=mysql (npm run test:mysql) usa MySQL con la base "reposicion_test", que se borra y recrea en cada corrida.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';

const motor = process.env.TEST_DB === 'mysql' ? 'mysql' : 'sqlite';
process.env.DB_CLIENTE = motor;
process.env.DB_PATH = ':memory:';
process.env.MYSQL_BASE = 'reposicion_test';

const { config } = await import('../src/config.js');
if (motor === 'mysql') {
  const mysql = await import('mysql2/promise');
  const m = config.db.mysql;
  const c = await mysql.createConnection({ host: m.host, port: m.port, user: m.usuario, password: m.clave, ssl: m.ssl ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined });
  await c.query('DROP DATABASE IF EXISTS reposicion_test');
  await c.end();
}

const s = await import('../src/servicio.js');
const { default: db } = await import('../src/db/index.js');
after(() => db.cerrar());

const cli = (await s.crearCliente({ nombre: 'Escuela', telefono: '5491100000000' })).id;
const hojas = (await s.crearProducto({ nombre: 'Hojas' })).id;
const situacion = async (hoy) => (await s.estado(hoy)).find((e) => e.clienteId === cli).situacion;

test(`[${motor}] ciclo completo: aprende, avisa, el cliente responde, se entrega`, async () => {
  await s.registrarCompra({ clienteId: cli, productoId: hojas, fecha: '2026-01-01' }, { hoy: '2026-01-01' });
  assert.equal(await situacion('2026-01-10'), 'aprendiendo');

  await s.registrarCompra({ clienteId: cli, productoId: hojas, fecha: '2026-01-15' }, { hoy: '2026-01-15' }); // cada 14 días
  assert.equal(await situacion('2026-01-20'), 'ok');

  // Antes del 75% no avisa
  assert.equal((await s.revisar('2026-01-24')).enviados.length, 0);
  // Al 75% (día 10) sale el aviso, y una sola vez
  assert.equal((await s.revisar('2026-01-25')).enviados.length, 1);
  assert.equal((await s.revisar('2026-01-26')).enviados.length, 0);
  assert.equal(await situacion('2026-01-26'), 'avisado');

  const [aviso] = await s.listarAvisos();
  assert.match(aviso.whatsapp, /^https:\/\/wa\.me\/5491100000000\?text=/);

  // Dice "todavía tengo" → se pospone y vuelve a preguntar a los 3 días
  await s.responder(aviso.token, 'no', '2026-01-26');
  assert.equal(await situacion('2026-01-27'), 'pospuesto');
  assert.equal((await s.revisar('2026-01-28')).enviados.length, 0);
  const r = await s.revisar('2026-01-29');
  assert.equal(r.enviados[0].tipo, 'recordatorio');

  // Dice que sí → queda como pedido a preparar
  await s.responder(aviso.token, 'si', '2026-01-29');
  assert.equal(await situacion('2026-01-29'), 'pide');

  // Se entrega → cuenta como compra y arranca un ciclo nuevo
  await s.entregar(aviso.id, { fecha: '2026-01-30' }, { hoy: '2026-01-30' });
  assert.equal((await s.listarAvisos())[0].estado, 'cerrado');
  const e = (await s.estado('2026-01-30')).find((x) => x.clienteId === cli);
  assert.equal(e.situacion, 'ok');
  assert.equal(e.promedioDias, 14.5); // (14 + 15) / 2
});

test(`[${motor}] token inválido da error de usuario`, async () => {
  await assert.rejects(s.responder('nope', 'si'), s.ErrorUsuario);
});

test(`[${motor}] deshacer: borrar una compra reabre el aviso que había cerrado, y restaurarla lo vuelve a cerrar`, async () => {
  const c = (await s.crearCliente({ nombre: 'Librería' })).id;
  await s.registrarCompra({ clienteId: c, productoId: hojas, fecha: '2026-03-01' }, { hoy: '2026-03-01' });
  await s.registrarCompra({ clienteId: c, productoId: hojas, fecha: '2026-03-11' }, { hoy: '2026-03-11' }); // cada 10 días
  await s.revisar('2026-03-18');
  const aviso = (await s.listarAvisos()).find((a) => a.cliente_id === c);
  await s.responderDesdePanel(aviso.id, 'si', '2026-03-18');

  const { id } = await s.entregar(aviso.id, { fecha: '2026-03-19' }, { hoy: '2026-03-19' });
  const estadoDe = async () => (await s.listarAvisos()).find((a) => a.id === aviso.id).estado;
  assert.equal(await estadoDe(), 'cerrado');

  await s.borrarCompra(id);
  assert.equal(await estadoDe(), 'pide');
  assert.ok(!(await s.listarCompras()).some((x) => x.id === id));
  await assert.rejects(s.borrarCompra(id), s.ErrorUsuario);

  await s.restaurarCompra(id);
  assert.equal(await estadoDe(), 'cerrado');
  assert.ok((await s.listarCompras()).some((x) => x.id === id));
});

test(`[${motor}] responder desde el panel devuelve el estado anterior (para deshacer)`, async () => {
  const c = (await s.crearCliente({ nombre: 'Kiosco' })).id;
  await s.registrarCompra({ clienteId: c, productoId: hojas, fecha: '2026-04-01' }, { hoy: '2026-04-01' });
  await s.registrarCompra({ clienteId: c, productoId: hojas, fecha: '2026-04-09' }, { hoy: '2026-04-09' });
  await s.revisar('2026-04-15');
  const aviso = (await s.listarAvisos()).find((a) => a.cliente_id === c);
  assert.equal((await s.responderDesdePanel(aviso.id, 'no', '2026-04-15')).estadoAnterior, 'enviado');
  assert.equal((await s.responderDesdePanel(aviso.id, 'sin_respuesta')).estadoAnterior, 'pospuesto');
  assert.equal((await s.listarAvisos()).find((a) => a.id === aviso.id).estado, 'enviado');
});

test(`[${motor}] no deja borrar un cliente o producto con compras`, async () => {
  await assert.rejects(s.borrarCliente(cli), /compra/);
  await assert.rejects(s.borrarProducto(hojas), /compra/);
  const libre = (await s.crearCliente({ nombre: 'Sin compras' })).id;
  assert.deepEqual(await s.borrarCliente(libre), { ok: true });
});

test(`[${motor}] validaciones con mensajes y campo a corregir`, async () => {
  const err = async (p) => { try { await p; } catch (e) { return e; } };
  assert.equal((await err(s.crearCliente({ nombre: 'X', telefono: '123' }))).campo, 'telefono');
  assert.equal((await err(s.crearCliente({ nombre: 'Escuela' }))).campo, 'nombre'); // duplicado
  assert.equal((await err(s.registrarCompra({ clienteId: cli, productoId: hojas, cantidad: 0 }))).campo, 'cantidad');
  assert.equal((await err(s.registrarCompra({ clienteId: 999, productoId: hojas }))).campo, 'clienteId');
});

test(`[${motor}] textos con acentos y emoji se guardan bien`, async () => {
  const { id } = await s.crearCliente({ nombre: 'Librería Ñandú' });
  const c = (await s.listarClientes()).find((x) => x.id === id);
  assert.equal(c.nombre, 'Librería Ñandú');
  const [a] = await s.listarAvisos();
  assert.match(a.mensaje, /👋/);
});

test(`[${motor}] dos revisiones simultáneas no duplican avisos`, async () => {
  const c = (await s.crearCliente({ nombre: 'Concurrente' })).id;
  await s.registrarCompra({ clienteId: c, productoId: hojas, fecha: '2026-05-01' }, { hoy: '2026-05-01' });
  await s.registrarCompra({ clienteId: c, productoId: hojas, fecha: '2026-05-11' }, { hoy: '2026-05-11' });
  const [r1, r2] = await Promise.all([s.revisar('2026-05-19'), s.revisar('2026-05-19')]);
  const total = [...r1.enviados, ...r2.enviados].filter((x) => x.cliente === 'Concurrente').length;
  assert.equal(total, 1);
});

test(`[${motor}] fechas: no se puede cargar una compra pasada; una futura cuenta desde ese día`, async () => {
  const c = (await s.crearCliente({ nombre: 'Programado' })).id;
  const err = await s.registrarCompra({ clienteId: c, productoId: hojas, fecha: '2026-06-09' }, { hoy: '2026-06-10' }).catch((e) => e);
  assert.ok(err instanceof s.ErrorUsuario);
  assert.equal(err.campo, 'fecha');

  await s.registrarCompra({ clienteId: c, productoId: hojas, fecha: '2026-06-10' }, { hoy: '2026-06-10' });           // hoy: ok
  await s.registrarCompra({ clienteId: c, productoId: hojas, fecha: '2026-06-20' }, { hoy: '2026-06-10' });           // futura: ok
  const antes = (await s.estado('2026-06-15')).find((e) => e.clienteId === c);
  assert.equal(antes.compras, 1);                       // la futura todavía no cuenta
  const despues = (await s.estado('2026-06-20')).find((e) => e.clienteId === c);
  assert.equal(despues.promedioDias, 10);               // desde ese día sí
  await assert.rejects(s.entregar(999999, {}, { hoy: '2026-06-10' }), s.ErrorUsuario);
});
