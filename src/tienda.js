// Tienda: cuentas de clientes, ofertas (packs) y pedidos.
// Regla de oro: todo lo que es "del cliente" recibe su clienteId desde la sesión, nunca desde lo que manda el navegador.
import db from './db/index.js';
import { config } from './config.js';
import { cifrarClave, verificarClave, iguales } from './auth.js';
import { ErrorUsuario, crearProducto, registrarCompra, borrarCompra, estado, responderDesdePanel } from './servicio.js';
import { hoyISO } from './logica.js';

const ahora = () => new Date().toISOString();
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const idValido = (v) => Number.isInteger(Number(v)) && Number(v) > 0;

// ---------- Cuentas ----------

export async function registrar({ nombre, email, telefono, clave } = {}) {
  nombre = nombre?.trim();
  email = email?.trim().toLowerCase();
  telefono = telefono?.replace(/[\s()+-]/g, '') || null;
  if (!nombre) throw new ErrorUsuario('Escribí tu nombre o el de tu negocio.', 'nombre');
  if (nombre.length > 150) throw new ErrorUsuario('El nombre es demasiado largo.', 'nombre');
  if (!email || email.length > 190 || !EMAIL.test(email)) throw new ErrorUsuario('Escribí un email válido, por ejemplo nombre@gmail.com.', 'email');
  if (telefono && !/^\d{8,15}$/.test(telefono)) {
    throw new ErrorUsuario('El WhatsApp va con código de país y área, solo números. Ej: 5491122334455', 'telefono');
  }
  if (!clave || String(clave).length < 8) throw new ErrorUsuario('La contraseña tiene que tener al menos 8 caracteres.', 'clave');
  if (String(clave).length > 200) throw new ErrorUsuario('La contraseña es demasiado larga.', 'clave');
  if (config.admin.usuario && email === config.admin.usuario.toLowerCase()) throw new ErrorUsuario('Ese email no está disponible.', 'email');

  if (await db.uno('SELECT id FROM cuentas WHERE email = ?', [email])) {
    throw new ErrorUsuario('Ya hay una cuenta con ese email. Probá iniciar sesión.', 'email');
  }
  const hash = await cifrarClave(clave);

  // Si vos ya habías cargado a ese cliente con el mismo email, la cuenta se vincula a su historial.
  const existente = await db.uno('SELECT c.id, c.email, (SELECT COUNT(*) FROM cuentas cu WHERE cu.cliente_id = c.id) AS cuentas FROM clientes c WHERE c.nombre = ?', [nombre]);
  if (existente && (existente.cuentas || existente.email?.toLowerCase() !== email)) {
    throw new ErrorUsuario(`Ya hay un cliente llamado "${nombre}". Agregá algo que te distinga (ej. "${nombre} – Centro") o escribinos.`, 'nombre');
  }

  return db.transaccion(async (tx) => {
    let clienteId = existente?.id;
    if (!clienteId) {
      ({ id: clienteId } = await tx.ejecutar('INSERT INTO clientes (nombre, telefono, email) VALUES (?, ?, ?)', [nombre, telefono, email]));
    } else if (telefono) {
      await tx.ejecutar('UPDATE clientes SET telefono = ? WHERE id = ?', [telefono, clienteId]);
    }
    const { id: cuentaId } = await tx.ejecutar('INSERT INTO cuentas (cliente_id, email, clave_hash, creada) VALUES (?, ?, ?, ?)',
      [clienteId, email, hash, ahora()]);
    return { rol: 'cliente', cuentaId, clienteId, nombre };
  });
}

/** Admin con usuario de la configuración; clientes con su email. Mismo mensaje de error para no revelar qué falló. */
export async function ingresar({ usuario, clave } = {}) {
  usuario = String(usuario ?? '').trim();
  clave = String(clave ?? '');
  const error = new ErrorUsuario('Usuario o contraseña incorrectos.');
  if (!usuario || !clave) throw new ErrorUsuario('Completá usuario y contraseña.', usuario ? 'clave' : 'usuario');

  const { admin } = config;
  if (admin.usuario && admin.clave && usuario.toLowerCase() === admin.usuario.toLowerCase()) {
    if (iguales(clave, admin.clave)) return { rol: 'admin', nombre: admin.usuario };
    throw error;
  }
  const c = await db.uno(`SELECT cu.id, cu.cliente_id, cu.clave_hash, cl.nombre FROM cuentas cu
                          JOIN clientes cl ON cl.id = cu.cliente_id WHERE cu.email = ?`, [usuario.toLowerCase()]);
  if (!c || !await verificarClave(clave, c.clave_hash)) throw error;
  return { rol: 'cliente', cuentaId: c.id, clienteId: c.cliente_id, nombre: c.nombre };
}

/** Datos de la cuenta de un cliente (o null si la cuenta ya no existe). */
export const cuentaDe = (cuentaId) => db.uno(`
  SELECT cu.id AS cuentaId, cu.email, cl.id AS clienteId, cl.nombre, cl.telefono
  FROM cuentas cu JOIN clientes cl ON cl.id = cu.cliente_id WHERE cu.id = ?`, [cuentaId]);

// ---------- Ofertas ----------

const leerOferta = (o) => ({ ...o, items: (() => { try { return JSON.parse(o.items); } catch { return []; } })(),
  destacado: Boolean(o.destacado), activa: Boolean(o.activa) });

export async function listarOfertas({ todas = false } = {}) {
  const filas = await db.todos(`SELECT * FROM ofertas ${todas ? '' : 'WHERE activa = 1'} ORDER BY orden, id`);
  return filas.map(leerOferta);
}

function validarOferta({ nombre, descuento, para, items, destacado, activa } = {}) {
  nombre = nombre?.trim();
  para = para?.trim() || null;
  descuento = Number(descuento);
  items = (Array.isArray(items) ? items : String(items ?? '').split('\n')).map((x) => String(x).trim()).filter(Boolean);
  if (!nombre) throw new ErrorUsuario('Poné un nombre al pack.', 'nombre');
  if (nombre.length > 100) throw new ErrorUsuario('El nombre es demasiado largo (máximo 100).', 'nombre');
  if (!Number.isInteger(descuento) || descuento < 0 || descuento > 90) throw new ErrorUsuario('El descuento tiene que ser un número entero entre 0 y 90.', 'descuento');
  if (para && para.length > 150) throw new ErrorUsuario('El texto "para quién" es demasiado largo.', 'para');
  if (!items.length) throw new ErrorUsuario('Agregá al menos un producto al pack (uno por línea).', 'items');
  if (items.length > 20) throw new ErrorUsuario('Máximo 20 productos por pack.', 'items');
  return { nombre, descuento, para, items: JSON.stringify(items), destacado: destacado ? 1 : 0, activa: activa === false ? 0 : 1 };
}

export async function crearOferta(datos) {
  const o = validarOferta(datos);
  const { m } = await db.uno('SELECT COALESCE(MAX(orden), 0) AS m FROM ofertas');
  const { id } = await db.ejecutar('INSERT INTO ofertas (nombre, descuento, para, items, destacado, activa, orden) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [o.nombre, o.descuento, o.para, o.items, o.destacado, o.activa, Number(m) + 1]);
  return { id };
}

export async function editarOferta(id, datos) {
  const previa = await db.uno('SELECT * FROM ofertas WHERE id = ?', [id]);
  if (!previa) throw new ErrorUsuario('Esa oferta ya no existe.');
  const o = validarOferta(datos);
  await db.ejecutar('UPDATE ofertas SET nombre = ?, descuento = ?, para = ?, items = ?, destacado = ?, activa = ? WHERE id = ?',
    [o.nombre, o.descuento, o.para, o.items, o.destacado, o.activa, id]);
  return { ok: true, previa: leerOferta(previa) };
}

export async function borrarOferta(id) {
  const previa = await db.uno('SELECT * FROM ofertas WHERE id = ?', [id]);
  if (!previa) throw new ErrorUsuario('Esa oferta ya no existe.');
  await db.ejecutar('DELETE FROM ofertas WHERE id = ?', [id]);
  return { ok: true, previa: leerOferta(previa) };
}

// ---------- Pedidos ----------

export async function crearPedido(clienteId, { ofertaId, cantidad = 1, nota } = {}, { hoy = hoyISO() } = {}) {
  if (!idValido(ofertaId)) throw new ErrorUsuario('Elegí un pack.');
  const o = await db.uno('SELECT id, nombre FROM ofertas WHERE id = ? AND activa = 1', [Number(ofertaId)]);
  if (!o) throw new ErrorUsuario('Esa oferta ya no está disponible.');
  cantidad = Number(cantidad);
  if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 50) throw new ErrorUsuario('La cantidad tiene que ser un número entre 1 y 50.', 'cantidad');
  nota = nota?.trim() || null;
  if (nota && nota.length > 500) throw new ErrorUsuario('La nota es demasiado larga (máximo 500 caracteres).', 'nota');
  const { id } = await db.ejecutar(`INSERT INTO pedidos (cliente_id, oferta_id, oferta_nombre, cantidad, nota, estado, creado, actualizado)
                                    VALUES (?, ?, ?, ?, ?, 'pendiente', ?, ?)`, [clienteId, o.id, o.nombre, cantidad, nota, hoy, ahora()]);
  return { id };
}

export const listarPedidos = ({ clienteId } = {}) => db.todos(`
  SELECT pe.id, pe.cliente_id, pe.oferta_id, pe.oferta_nombre, pe.cantidad, pe.nota, pe.estado, pe.creado, pe.actualizado,
         c.nombre AS cliente, c.telefono, c.email
  FROM pedidos pe JOIN clientes c ON c.id = pe.cliente_id
  ${clienteId ? 'WHERE pe.cliente_id = ?' : ''}
  ORDER BY pe.creado DESC, pe.id DESC LIMIT 500`, clienteId ? [clienteId] : []);

async function pedidoDe(id, clienteId) {
  const p = await db.uno('SELECT * FROM pedidos WHERE id = ?', [id]);
  // Si el pedido es de otro cliente, se responde igual que si no existiera.
  if (!p || (clienteId && p.cliente_id !== clienteId)) throw new ErrorUsuario('Ese pedido no existe.');
  return p;
}

export async function cancelarPedido(id, { clienteId } = {}) {
  const p = await pedidoDe(id, clienteId);
  if (p.estado !== 'pendiente') throw new ErrorUsuario(p.estado === 'entregado' ? 'Ese pedido ya fue entregado.' : 'Ese pedido ya está cancelado.');
  await db.ejecutar(`UPDATE pedidos SET estado = 'cancelado', actualizado = ? WHERE id = ?`, [ahora(), id]);
  return { ok: true };
}

export async function reabrirPedido(id, { clienteId } = {}) {
  const p = await pedidoDe(id, clienteId);
  if (p.estado !== 'cancelado') throw new ErrorUsuario('Solo se puede reactivar un pedido cancelado.');
  await db.ejecutar(`UPDATE pedidos SET estado = 'pendiente', actualizado = ? WHERE id = ?`, [ahora(), id]);
  return { ok: true };
}

/** Admin: se entregó → se registra como compra del producto "Pack X", así el sistema aprende cada cuánto lo pide. */
export async function entregarPedido(id, { hoy = hoyISO() } = {}) {
  const p = await pedidoDe(id);
  if (p.estado !== 'pendiente') throw new ErrorUsuario('Solo se pueden entregar pedidos pendientes.');
  const nombreProducto = `Pack ${p.oferta_nombre}`;
  let producto = await db.uno('SELECT id FROM productos WHERE nombre = ?', [nombreProducto]);
  if (!producto) producto = await crearProducto({ nombre: nombreProducto });
  const { id: compraId } = await registrarCompra({ clienteId: p.cliente_id, productoId: producto.id, cantidad: p.cantidad, fecha: hoy }, { hoy });
  await db.ejecutar(`UPDATE pedidos SET estado = 'entregado', compra_id = ?, actualizado = ? WHERE id = ?`, [compraId, ahora(), id]);
  return { ok: true, compraId };
}

/** Admin: deshacer la entrega (borra la compra registrada y vuelve a pendiente). */
export async function deshacerEntrega(id) {
  const p = await pedidoDe(id);
  if (p.estado !== 'entregado') throw new ErrorUsuario('Ese pedido no figura como entregado.');
  if (p.compra_id) await borrarCompra(p.compra_id).catch(() => {});
  await db.ejecutar(`UPDATE pedidos SET estado = 'pendiente', compra_id = NULL, actualizado = ? WHERE id = ?`, [ahora(), id]);
  return { ok: true };
}

// ---------- "Mi cuenta" del cliente ----------

export async function miResumen(clienteId, { hoy = hoyISO() } = {}) {
  const [cuenta, pedidos, todos, avisos] = await Promise.all([
    db.uno('SELECT c.nombre, c.telefono, cu.email FROM clientes c JOIN cuentas cu ON cu.cliente_id = c.id WHERE c.id = ?', [clienteId]),
    listarPedidos({ clienteId }),
    estado(hoy),
    db.todos(`SELECT a.id, a.producto_id, a.estado, a.enviado, a.reintentar_en, p.nombre AS producto
              FROM avisos a JOIN productos p ON p.id = a.producto_id
              WHERE a.cliente_id = ? AND a.estado <> 'cerrado' ORDER BY a.enviado DESC`, [clienteId]),
  ]);
  // Del estado general se queda solo con lo de este cliente, y sin datos internos.
  const ritmo = todos.filter((e) => e.clienteId === clienteId).map((e) => ({
    producto: e.producto, compras: e.compras, ultimaCompra: e.ultimaCompra, promedioDias: e.promedioDias,
    proximaEstimada: e.proximaEstimada, diasDesdeUltima: e.diasDesdeUltima, progreso: e.progreso, situacion: e.situacion,
  }));
  return {
    cuenta,
    pedidos: pedidos.map(({ telefono, email, cliente, cliente_id, ...p }) => p),
    ritmo,
    avisos,
  };
}

export async function miRespuesta(clienteId, avisoId, respuesta, { hoy = hoyISO() } = {}) {
  if (!['si', 'no'].includes(respuesta)) throw new ErrorUsuario('Respuesta inválida.');
  const a = await db.uno('SELECT cliente_id FROM avisos WHERE id = ?', [avisoId]);
  if (!a || a.cliente_id !== clienteId) throw new ErrorUsuario('Ese aviso no existe.');
  return responderDesdePanel(avisoId, respuesta, hoy);
}
