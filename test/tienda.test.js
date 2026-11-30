// Tienda: cuentas, ofertas, pedidos y, sobre todo, que cada cliente vea SOLO lo suyo.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';

const motor = process.env.TEST_DB === 'mysql' ? 'mysql' : 'sqlite';
process.env.DB_CLIENTE = motor;
process.env.DB_PATH = ':memory:';
process.env.MYSQL_BASE = 'reposicion_test_tienda';
process.env.PANEL_USUARIO = 'AdminPrueba';
process.env.PANEL_CLAVE = 'clave-admin-123';
process.env.SESION_SECRETO = 'secreto-de-prueba';

const { config } = await import('../src/config.js');
if (motor === 'mysql') {
  const mysql = await import('mysql2/promise');
  const m = config.db.mysql;
  const c = await mysql.createConnection({ host: m.host, port: m.port, user: m.usuario, password: m.clave, ssl: m.ssl ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined });
  await c.query('DROP DATABASE IF EXISTS reposicion_test_tienda');
  await c.end();
}

const t = await import('../src/tienda.js');
const s = await import('../src/servicio.js');
const auth = await import('../src/auth.js');
const { default: db } = await import('../src/db/index.js');
after(async () => {
  if (motor === 'mysql') await db.ejecutar('DROP DATABASE IF EXISTS reposicion_test_tienda');
  await db.cerrar();
});

const err = async (p) => { try { await p; } catch (e) { return e; } };

test(`[${motor}] vienen cargados los 5 packs del diseño`, async () => {
  const ofertas = await t.listarOfertas();
  assert.deepEqual(ofertas.map((o) => o.nombre), ['Home Office', 'Estudiante', 'Oficina Chica', 'Impresión Total', 'Creativo']);
  assert.equal(ofertas[0].destacado, true);
  assert.ok(ofertas[0].items.includes('2 resmas A4 75 g'));
});

test(`[${motor}] registro: valida, cifra la contraseña y no permite duplicados`, async () => {
  const ana = await t.registrar({ nombre: 'Librería Ana', email: 'Ana@Mail.com', telefono: '5491100000011', clave: 'segura123' });
  assert.equal(ana.rol, 'cliente');
  const fila = await db.uno('SELECT email, clave_hash FROM cuentas WHERE id = ?', [ana.cuentaId]);
  assert.equal(fila.email, 'ana@mail.com');                 // se guarda en minúsculas
  assert.ok(fila.clave_hash.startsWith('scrypt$'));          // nunca en texto plano
  assert.ok(!fila.clave_hash.includes('segura123'));

  assert.equal((await err(t.registrar({ nombre: 'Otra', email: 'ana@mail.com', clave: 'segura123' }))).campo, 'email');
  assert.equal((await err(t.registrar({ nombre: 'X', email: 'x@mail.com', clave: 'corta' }))).campo, 'clave');
  assert.equal((await err(t.registrar({ nombre: 'Librería Ana', email: 'y@mail.com', clave: 'segura123' }))).campo, 'nombre');
});

test(`[${motor}] ingresar: cliente con email, admin con usuario; error genérico si falla`, async () => {
  const c = await t.ingresar({ usuario: 'ANA@mail.com', clave: 'segura123' });
  assert.equal(c.rol, 'cliente');
  assert.equal((await t.ingresar({ usuario: 'adminprueba', clave: 'clave-admin-123' })).rol, 'admin');

  const e1 = await err(t.ingresar({ usuario: 'ana@mail.com', clave: 'mala' }));
  const e2 = await err(t.ingresar({ usuario: 'nadie@mail.com', clave: 'mala' }));
  const e3 = await err(t.ingresar({ usuario: 'AdminPrueba', clave: 'mala' }));
  assert.equal(e1.message, e2.message);   // no revela si el usuario existe
  assert.equal(e1.message, e3.message);
});

test(`[${motor}] sesiones: la cookie firmada no se puede falsificar`, () => {
  const cookie = auth.cookieDeSesion({ rol: 'cliente', cuentaId: 1, clienteId: 1 }, { segura: false }).split(';')[0];
  const leer = (c) => auth.leerSesion({ headers: { cookie: c } });
  assert.equal(leer(cookie).rol, 'cliente');
  // Cambiar el contenido para hacerse admin invalida la firma
  const [nombre, valor] = cookie.split('=');
  const [, firma] = valor.split('.');
  const falso = Buffer.from(JSON.stringify({ rol: 'admin', exp: Date.now() + 1e9 })).toString('base64url');
  assert.equal(leer(`${nombre}=${falso}.${firma}`), null);
  assert.equal(leer('sd_sesion=basura'), null);
});

test(`[${motor}] pedidos: cada cliente ve y toca solo los suyos`, async () => {
  const ana = await t.ingresar({ usuario: 'ana@mail.com', clave: 'segura123' });
  const beto = await t.registrar({ nombre: 'Kiosco Beto', email: 'beto@mail.com', clave: 'segura456' });
  const [homeOffice] = await t.listarOfertas();

  const { id: pedidoAna } = await t.crearPedido(ana.clienteId, { ofertaId: homeOffice.id, cantidad: 2, nota: 'Por la tarde' }, { hoy: '2026-07-01' });
  await t.crearPedido(beto.clienteId, { ofertaId: homeOffice.id }, { hoy: '2026-07-01' });

  const resAna = await t.miResumen(ana.clienteId, { hoy: '2026-07-02' });
  assert.equal(resAna.pedidos.length, 1);
  assert.equal(resAna.pedidos[0].nota, 'Por la tarde');
  assert.ok(!JSON.stringify(resAna).includes('Kiosco Beto'));   // nada de otros clientes

  // Beto no puede cancelar el pedido de Ana (responde como si no existiera)
  const e = await err(t.cancelarPedido(pedidoAna, { clienteId: beto.clienteId }));
  assert.match(e.message, /no existe/);
  await t.cancelarPedido(pedidoAna, { clienteId: ana.clienteId });
  await t.reabrirPedido(pedidoAna, { clienteId: ana.clienteId });

  // Validaciones
  assert.equal((await err(t.crearPedido(ana.clienteId, { ofertaId: homeOffice.id, cantidad: 0 }))).campo, 'cantidad');
  assert.ok((await err(t.crearPedido(ana.clienteId, { ofertaId: 99999 }))) instanceof s.ErrorUsuario);
});

test(`[${motor}] entregar un pedido lo registra como compra y se puede deshacer`, async () => {
  const ana = await t.ingresar({ usuario: 'ana@mail.com', clave: 'segura123' });
  const [pedido] = (await t.listarPedidos({ clienteId: ana.clienteId })).filter((p) => p.estado === 'pendiente');
  await t.entregarPedido(pedido.id, { hoy: '2026-07-03' });

  const ritmo = (await t.miResumen(ana.clienteId, { hoy: '2026-07-04' })).ritmo;
  assert.equal(ritmo[0].producto, 'Pack Home Office');
  assert.equal(ritmo[0].compras, 1);

  await t.deshacerEntrega(pedido.id);
  assert.equal((await t.miResumen(ana.clienteId, { hoy: '2026-07-04' })).ritmo.length, 0);
  assert.equal((await t.listarPedidos({ clienteId: ana.clienteId })).find((p) => p.id === pedido.id).estado, 'pendiente');
});

test(`[${motor}] ofertas: crear, editar, ocultar y borrar`, async () => {
  const { id } = await t.crearOferta({ nombre: 'Vuelta al cole', descuento: 15, items: 'Cuaderno\nLápices\n\n' });
  let o = (await t.listarOfertas({ todas: true })).find((x) => x.id === id);
  assert.deepEqual(o.items, ['Cuaderno', 'Lápices']);
  await t.editarOferta(id, { ...o, activa: false });
  assert.ok(!(await t.listarOfertas()).some((x) => x.id === id));        // oculta: no se ve en la tienda
  assert.ok((await t.listarOfertas({ todas: true })).some((x) => x.id === id));
  const ana = await t.ingresar({ usuario: 'ana@mail.com', clave: 'segura123' });
  assert.ok((await err(t.crearPedido(ana.clienteId, { ofertaId: id }))) instanceof s.ErrorUsuario);  // no se puede pedir
  assert.equal((await err(t.crearOferta({ nombre: 'X', descuento: 95, items: 'a' }))).campo, 'descuento');
  await t.borrarOferta(id);
  assert.ok(!(await t.listarOfertas({ todas: true })).some((x) => x.id === id));
});

test(`[${motor}] responder avisos: solo los propios`, async () => {
  const ana = await t.ingresar({ usuario: 'ana@mail.com', clave: 'segura123' });
  const beto = await t.ingresar({ usuario: 'beto@mail.com', clave: 'segura456' });
  const { id: hojas } = await s.crearProducto({ nombre: 'Hojas tienda' });
  await s.registrarCompra({ clienteId: ana.clienteId, productoId: hojas, fecha: '2026-08-01' }, { hoy: '2026-08-01' });
  await s.registrarCompra({ clienteId: ana.clienteId, productoId: hojas, fecha: '2026-08-11' }, { hoy: '2026-08-11' });
  await s.revisar('2026-08-19');
  const [aviso] = (await t.miResumen(ana.clienteId, { hoy: '2026-08-19' })).avisos;
  assert.ok(aviso);
  assert.match((await err(t.miRespuesta(beto.clienteId, aviso.id, 'si'))).message, /no existe/);
  await t.miRespuesta(ana.clienteId, aviso.id, 'si');
  assert.equal((await t.miResumen(ana.clienteId)).avisos[0].estado, 'pide');
});

test(`[${motor}] el límite de intentos bloquea después del máximo`, () => {
  const l = auth.limitador({ max: 3, ventanaMs: 60_000 });
  for (let i = 0; i < 3; i++) { assert.ok(l.permitido('ip')); l.fallo('ip'); }
  assert.equal(l.permitido('ip'), false);
  l.exito('ip');
  assert.ok(l.permitido('ip'));
});
