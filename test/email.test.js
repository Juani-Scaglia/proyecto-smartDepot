// Mails automáticos: se simula el script de Gmail (no se manda ningún mail de verdad).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.DB_CLIENTE = 'sqlite';
process.env.DB_PATH = ':memory:';
process.env.GMAIL_SCRIPT_URL = 'https://script.google.com/macros/s/falso/exec';
process.env.GMAIL_CLAVE = 'clave-falsa';
process.env.BASE_URL = 'https://smartdepot.test';

// Script de Gmail simulado: guarda lo que se le pidió y responde lo que diga `respuesta`.
const pedidos = [];
let respuesta = { status: 200, cuerpo: '{"ok":true,"quedanHoy":99}' };
globalThis.fetch = async (url, op) => {
  pedidos.push({ url, op, body: JSON.parse(op.body) });
  return new Response(respuesta.cuerpo, { status: respuesta.status });
};

const s = await import('../src/servicio.js');
const { armarEmail } = await import('../src/notificador.js');
const { default: db } = await import('../src/db/index.js');
after(() => db.cerrar());

const conEmail = (await s.crearCliente({ nombre: 'Escuela Mail', email: 'escuela@mail.com', telefono: '5491100000099' })).id;
const sinEmail = (await s.crearCliente({ nombre: 'Kiosco Sin Mail' })).id;
const hojas = (await s.crearProducto({ nombre: 'Hojas' })).id;
for (const c of [conEmail, sinEmail]) {
  await s.registrarCompra({ clienteId: c, productoId: hojas, fecha: '2026-09-01' }, { hoy: '2026-09-01' });
  await s.registrarCompra({ clienteId: c, productoId: hojas, fecha: '2026-09-11' }, { hoy: '2026-09-11' });
}
const avisoDe = async (clienteId) => (await s.listarAvisos()).find((a) => a.cliente_id === clienteId);

test('al generarse un aviso sale el mail automático por Gmail, con el link de respuesta', async () => {
  const r = await s.revisar('2026-09-19');
  assert.equal(r.enviados.length, 2);
  assert.equal(pedidos.length, 1);                                   // solo el que tiene email
  const { url, op, body } = pedidos[0];
  assert.equal(url, 'https://script.google.com/macros/s/falso/exec');
  assert.equal(body.clave, 'clave-falsa');
  assert.equal(body.para, 'escuela@mail.com');
  assert.equal(body.remitenteNombre, 'Smart Depot');
  assert.match(body.asunto, /¿Cómo venís de Hojas\?/);
  const a = await avisoDe(conEmail);
  assert.ok(body.html.includes(`https://smartdepot.test/r/${a.token}`));
  assert.ok(body.texto.includes(`https://smartdepot.test/r/${a.token}`));

  assert.equal(a.email_estado, 'enviado');
  assert.ok(a.email_enviado);
  assert.ok(a.whatsapp.startsWith('https://wa.me/5491100000099'));  // WhatsApp sigue listo para mandar a mano
  assert.equal((await avisoDe(sinEmail)).email_estado, 'sin_email');
});

test('si Gmail falla, el aviso igual se crea y queda registrado el error; se puede reintentar', async () => {
  await s.registrarCompra({ clienteId: conEmail, productoId: hojas, fecha: '2026-09-25' }, { hoy: '2026-09-25' });
  respuesta = { status: 200, cuerpo: '{"ok":false,"error":"Clave incorrecta"}' };
  await s.revisar('2026-10-05');
  const a = (await s.listarAvisos()).find((x) => x.cliente_id === conEmail && x.estado !== 'cerrado');
  assert.equal(a.email_estado, 'error');
  assert.match(a.email_error, /Clave incorrecta/);

  await assert.rejects(s.reenviarEmail(a.id), /No se pudo mandar el mail/);
  respuesta = { status: 200, cuerpo: '{"ok":true}' };
  assert.equal((await s.reenviarEmail(a.id)).estado, 'enviado');
  assert.equal((await s.listarAvisos()).find((x) => x.id === a.id).email_estado, 'enviado');
});

test('reintentar sin email cargado da un mensaje claro', async () => {
  const a = await avisoDe(sinEmail);
  await assert.rejects(s.reenviarEmail(a.id), /no tiene email cargado/);
});

test('el contenido del mail escapa los datos (no se puede inyectar HTML)', () => {
  const { html, asunto } = armarEmail({ cliente: '<script>x</script>', producto: 'Hojas & "más"', promedioDias: 14.4, ultimaCompra: '2026-09-11', token: 'abc' });
  assert.ok(!html.includes('<script>x</script>'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes("¿Cómo venís de Hojas &amp; &quot;más&quot;?"));
  assert.ok(html.includes('11/09'));
  assert.equal(asunto, '¿Cómo venís de Hojas & "más"?');
});

test('si Google devuelve una página en vez del script (permisos mal puestos), queda un error que se entiende', async () => {
  const { enviarEmail } = await import('../src/notificador.js');
  respuesta = { status: 200, cuerpo: '<html>Iniciar sesión - Cuentas de Google</html>' };
  const r = await enviarEmail({ para: 'a@b.com', nombre: 'A', asunto: 'x', texto: 'x', html: 'x' });
  assert.equal(r.estado, 'error');
  assert.match(r.detalle, /Cualquier persona/);
  respuesta = { status: 200, cuerpo: '{"ok":true}' };
});
