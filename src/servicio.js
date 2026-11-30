// Reglas de negocio. Usa solo la interfaz de src/db (funciona igual con SQLite y MySQL).
import { randomBytes } from 'node:crypto';
import db from './db/index.js';
import { config, configPublica } from './config.js';
import { calcularCiclo, diffDias, sumarDias, hoyISO, esFecha } from './logica.js';
import { enviar, linkWhatsApp } from './notificador.js';

export { config };

/** Error causado por datos del usuario: se muestra tal cual en la interfaz. */
export class ErrorUsuario extends Error {
  constructor(mensaje, campo) {
    super(mensaje);
    this.campo = campo; // para marcar el campo del formulario que hay que corregir
  }
}

const fechaLegible = (f) => f.split('-').reverse().join('/');
const diaMes = (f) => f.slice(5).split('-').reverse().join('/');   // '2026-11-23' → '23/11' (en los mensajes, sin año)
const idValido = (v) => Number.isInteger(Number(v)) && Number(v) > 0;
const ahora = () => new Date().toISOString();

let ultimaRevision = null;

export const sistema = async () => ({ config: configPublica(), ultimaRevision, hoy: hoyISO() });

// ---------- Clientes ----------

export const listarClientes = () => db.todos(`
  SELECT c.id, c.nombre, c.telefono, c.email,
         (SELECT COUNT(*) FROM compras co WHERE co.cliente_id = c.id AND co.borrada IS NULL) AS compras,
         (SELECT COUNT(*) FROM cuentas cu WHERE cu.cliente_id = c.id) AS cuenta,
         (SELECT COUNT(*) FROM pedidos pe WHERE pe.cliente_id = c.id) AS pedidos
  FROM clientes c ORDER BY LOWER(c.nombre)`);

export async function crearCliente({ nombre, telefono, email } = {}) {
  nombre = nombre?.trim();
  telefono = telefono?.replace(/[\s()+-]/g, '') || null;
  email = email?.trim() || null;
  if (!nombre) throw new ErrorUsuario('Escribí el nombre del cliente.', 'nombre');
  if (nombre.length > 150) throw new ErrorUsuario('El nombre es demasiado largo (máximo 150 letras).', 'nombre');
  if (telefono && !/^\d{8,15}$/.test(telefono)) {
    throw new ErrorUsuario('El WhatsApp va con código de país y área, solo números. Ej: 5491122334455', 'telefono');
  }
  if (email && (email.length > 190 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    throw new ErrorUsuario('Ese email no parece válido. Revisá que tenga @ y dominio.', 'email');
  }
  try {
    const { id } = await db.ejecutar('INSERT INTO clientes (nombre, telefono, email) VALUES (?, ?, ?)', [nombre, telefono, email]);
    return { id };
  } catch (e) {
    if (db.esDuplicado(e)) throw new ErrorUsuario(`Ya tenés un cliente llamado "${nombre}".`, 'nombre');
    throw e;
  }
}

export async function borrarCliente(id) {
  const c = await db.uno('SELECT nombre FROM clientes WHERE id = ?', [id]);
  if (!c) throw new ErrorUsuario('Ese cliente ya no existe.');
  const { n } = await db.uno('SELECT COUNT(*) AS n FROM compras WHERE cliente_id = ? AND borrada IS NULL', [id]);
  if (n) throw new ErrorUsuario(`${c.nombre} tiene ${n} compra(s) registradas; borralas primero para no perder su historial.`);
  if (await db.uno('SELECT id FROM cuentas WHERE cliente_id = ?', [id])) throw new ErrorUsuario(`${c.nombre} tiene una cuenta en la tienda; no se puede quitar desde acá.`);
  if (await db.uno('SELECT id FROM pedidos WHERE cliente_id = ?', [id])) throw new ErrorUsuario(`${c.nombre} tiene pedidos de la tienda; no se puede quitar.`);
  await db.ejecutar('DELETE FROM clientes WHERE id = ?', [id]);
  return { ok: true };
}

// ---------- Productos ----------

export const listarProductos = () => db.todos(`
  SELECT p.id, p.nombre,
         (SELECT COUNT(*) FROM compras co WHERE co.producto_id = p.id AND co.borrada IS NULL) AS compras
  FROM productos p ORDER BY LOWER(p.nombre)`);

export async function crearProducto({ nombre } = {}) {
  nombre = nombre?.trim();
  if (!nombre) throw new ErrorUsuario('Escribí el nombre del producto.', 'nombre');
  if (nombre.length > 150) throw new ErrorUsuario('El nombre es demasiado largo (máximo 150 letras).', 'nombre');
  try {
    const { id } = await db.ejecutar('INSERT INTO productos (nombre) VALUES (?)', [nombre]);
    return { id };
  } catch (e) {
    if (db.esDuplicado(e)) throw new ErrorUsuario(`Ya existe el producto "${nombre}".`, 'nombre');
    throw e;
  }
}

export async function borrarProducto(id) {
  const p = await db.uno('SELECT nombre FROM productos WHERE id = ?', [id]);
  if (!p) throw new ErrorUsuario('Ese producto ya no existe.');
  const { n } = await db.uno('SELECT COUNT(*) AS n FROM compras WHERE producto_id = ? AND borrada IS NULL', [id]);
  if (n) throw new ErrorUsuario(`"${p.nombre}" tiene ${n} compra(s) registradas; borralas primero.`);
  await db.ejecutar('DELETE FROM productos WHERE id = ?', [id]);
  return { ok: true };
}

// ---------- Compras ----------

export const listarCompras = () => db.todos(`
  SELECT co.id, co.cliente_id, co.producto_id, co.cantidad, co.fecha, c.nombre AS cliente, p.nombre AS producto
  FROM compras co JOIN clientes c ON c.id = co.cliente_id JOIN productos p ON p.id = co.producto_id
  WHERE co.borrada IS NULL
  ORDER BY co.fecha DESC, co.id DESC LIMIT 500`);

/** Volvió a comprar: los avisos abiertos de ciclos anteriores quedan resueltos (recordando su estado para poder deshacer). */
const cerrarAvisos = (tx, compraId, clienteId, productoId, fecha) => tx.ejecutar(
  `UPDATE avisos SET estado_previo = estado, estado = 'cerrado', cerrado_por = ?
   WHERE cliente_id = ? AND producto_id = ? AND estado <> 'cerrado' AND ciclo <= ?`,
  [compraId, clienteId, productoId, fecha]);

/**
 * Registra una compra. La fecha tiene que ser hoy o futura (compra programada): nunca pasada.
 * `hoy` es la fecha de referencia (la real, o la simulada desde el panel).
 * Las compras con fecha futura cuentan para el cálculo recién a partir de ese día.
 */
export async function registrarCompra({ clienteId, productoId, cantidad = 1, fecha } = {}, { hoy = hoyISO() } = {}) {
  fecha ||= hoy;
  if (!idValido(clienteId) || !await db.uno('SELECT id FROM clientes WHERE id = ?', [Number(clienteId)])) {
    throw new ErrorUsuario('Elegí un cliente de la lista.', 'clienteId');
  }
  if (!idValido(productoId) || !await db.uno('SELECT id FROM productos WHERE id = ?', [Number(productoId)])) {
    throw new ErrorUsuario('Elegí un producto de la lista.', 'productoId');
  }
  cantidad = cantidad === '' || cantidad == null ? 1 : Number(cantidad);
  if (!(cantidad > 0)) throw new ErrorUsuario('La cantidad tiene que ser mayor a 0.', 'cantidad');
  if (!esFecha(fecha)) throw new ErrorUsuario('Elegí una fecha válida.', 'fecha');
  if (fecha < hoy) throw new ErrorUsuario(`La fecha no puede ser anterior a hoy (${fechaLegible(hoy)}).`, 'fecha');
  clienteId = Number(clienteId);
  productoId = Number(productoId);

  return db.transaccion(async (tx) => {
    const { id } = await tx.ejecutar('INSERT INTO compras (cliente_id, producto_id, cantidad, fecha) VALUES (?, ?, ?, ?)',
      [clienteId, productoId, cantidad, fecha]);
    await cerrarAvisos(tx, id, clienteId, productoId, fecha);
    return { id };
  });
}

/** Borrado lógico: se puede deshacer con restaurarCompra. */
export async function borrarCompra(id) {
  const c = await db.uno('SELECT id FROM compras WHERE id = ? AND borrada IS NULL', [id]);
  if (!c) throw new ErrorUsuario('Esa compra ya fue borrada.');
  return db.transaccion(async (tx) => {
    await tx.ejecutar('UPDATE compras SET borrada = ? WHERE id = ?', [ahora(), id]);
    await tx.ejecutar(`UPDATE avisos SET estado = estado_previo, estado_previo = NULL, cerrado_por = NULL
                       WHERE cerrado_por = ?`, [id]);
    return { ok: true };
  });
}

export async function restaurarCompra(id) {
  const c = await db.uno('SELECT * FROM compras WHERE id = ? AND borrada IS NOT NULL', [id]);
  if (!c) throw new ErrorUsuario('No hay nada para restaurar.');
  return db.transaccion(async (tx) => {
    await tx.ejecutar('UPDATE compras SET borrada = NULL WHERE id = ?', [id]);
    await cerrarAvisos(tx, id, c.cliente_id, c.producto_id, c.fecha);
    return { ok: true };
  });
}

// ---------- Estado de cada cliente/producto ----------

export async function estado(hoy = hoyISO()) {
  // Una consulta para todas las compras y otra para los avisos del ciclo actual (sin consultas por cliente).
  const filas = await db.todos(`
    SELECT co.cliente_id, co.producto_id, co.fecha,
           c.nombre AS cliente, c.telefono, c.email, p.nombre AS producto
    FROM compras co
    JOIN clientes c  ON c.id = co.cliente_id
    JOIN productos p ON p.id = co.producto_id
    WHERE co.fecha <= ? AND co.borrada IS NULL
    ORDER BY LOWER(c.nombre), LOWER(p.nombre), co.fecha`, [hoy]);

  const avisos = await db.todos(`
    SELECT a.* FROM avisos a
    JOIN (SELECT cliente_id, producto_id, MAX(fecha) AS ultima
          FROM compras WHERE fecha <= ? AND borrada IS NULL
          GROUP BY cliente_id, producto_id) u
      ON u.cliente_id = a.cliente_id AND u.producto_id = a.producto_id AND u.ultima = a.ciclo`, [hoy]);
  const avisoDe = new Map(avisos.map((a) => [`${a.cliente_id}:${a.producto_id}`, a]));

  const pares = new Map();
  for (const f of filas) {
    const clave = `${f.cliente_id}:${f.producto_id}`;
    if (!pares.has(clave)) {
      pares.set(clave, {
        clienteId: f.cliente_id, cliente: f.cliente, telefono: f.telefono, email: f.email,
        productoId: f.producto_id, producto: f.producto, fechas: [],
      });
    }
    pares.get(clave).fechas.push(f.fecha);
  }

  return [...pares.entries()].map(([clave, { fechas, ...par }]) => {
    const ciclo = calcularCiclo(fechas, config);
    const aviso = avisoDe.get(clave) ?? null;
    const diasDesdeUltima = diffDias(ciclo.ultimaCompra, hoy);

    let situacion;
    if (!ciclo.promedioDias) situacion = 'aprendiendo';
    else if (aviso?.estado === 'pide') situacion = 'pide';
    else if (aviso?.estado === 'pospuesto') situacion = 'pospuesto';
    else if (aviso?.estado === 'enviado') situacion = 'avisado';
    else if (hoy > ciclo.proximaEstimada) situacion = 'atrasado';
    else if (hoy >= ciclo.fechaAviso) situacion = 'por_avisar';
    else situacion = 'ok';

    return {
      ...par, ...ciclo, diasDesdeUltima, situacion,
      progreso: ciclo.promedioDias ? diasDesdeUltima / ciclo.promedioDias : null,
      aviso,
    };
  });
}

// ---------- Avisos ----------

function armarMensaje(e, token) {
  const link = `${config.baseUrl}/r/${token}`;
  // Escrito como lo mandaría alguien del negocio, no un sistema. "¿Cómo venís de X?" funciona con cualquier producto.
  return [
    `¡Hola ${e.cliente}! 👋 ¿Cómo venís de ${e.producto}?`,
    `La última vez llevaste el ${diaMes(e.ultimaCompra)} y, por cómo lo venís usando, ya te debe estar quedando poco.`,
    '',
    `¿Te mandamos? Confirmalo con un toque acá 👉 ${link}`,
    'O respondeme este mensaje y lo coordinamos.',
    '',
    'Smart Depot',
  ].join('\n');
}

/** Manda el aviso (mail automático; WhatsApp queda listo en el panel) y guarda cómo salió el mail. */
async function notificar(avisoId, datos) {
  const { email } = await enviar(datos);
  await db.ejecutar('UPDATE avisos SET email_estado = ?, email_enviado = ?, email_error = ? WHERE id = ?',
    [email.estado, email.estado === 'enviado' ? ahora() : null, email.detalle ?? null, avisoId]);
  return email.estado;
}

/**
 * Revisa todos los clientes y manda los avisos que correspondan.
 * Corre sola cada `revisarCadaMin`; también se puede disparar desde el panel.
 */
export async function revisar(hoy = hoyISO()) {
  const enviados = [];
  for (const e of await estado(hoy)) {
    if (!e.promedioDias) continue;
    const a = e.aviso;

    if (!a && hoy >= e.fechaAviso) {
      const token = randomBytes(12).toString('base64url');
      const mensaje = armarMensaje(e, token);
      let avisoId;
      try {
        ({ id: avisoId } = await db.ejecutar(`INSERT INTO avisos (cliente_id, producto_id, ciclo, token, mensaje, enviado)
                           VALUES (?, ?, ?, ?, ?, ?)`, [e.clienteId, e.productoId, e.ultimaCompra, token, mensaje, hoy]));
      } catch (err) {
        if (db.esDuplicado(err)) continue; // otra revisión simultánea ya lo creó: no se manda dos veces
        throw err;
      }
      const email = await notificar(avisoId, { ...e, token, mensaje });
      enviados.push({ cliente: e.cliente, producto: e.producto, tipo: 'nuevo', email });
    } else if (a?.estado === 'pospuesto' && a.reintentar_en <= hoy && a.intentos < config.maxIntentos) {
      const { cambios } = await db.ejecutar(
        `UPDATE avisos SET estado = 'enviado', intentos = intentos + 1, enviado = ?, reintentar_en = NULL
         WHERE id = ? AND estado = 'pospuesto'`, [hoy, a.id]);
      if (!cambios) continue;
      const email = await notificar(a.id, { ...e, token: a.token, mensaje: a.mensaje, recordatorio: true });
      enviados.push({ cliente: e.cliente, producto: e.producto, tipo: 'recordatorio', email });
    }
  }
  ultimaRevision = { en: ahora(), hoy, enviados: enviados.length };
  return { hoy, enviados };
}

/** Desde el panel: vuelve a mandar el mail de un aviso abierto (si falló o si se cargó el email después). */
export async function reenviarEmail(id) {
  const a = await db.uno('SELECT * FROM avisos WHERE id = ?', [id]);
  if (!a) throw new ErrorUsuario('Ese aviso ya no existe.');
  if (a.estado === 'cerrado') throw new ErrorUsuario('Ese aviso ya está resuelto: no hace falta mandar el mail.');
  const c = await db.uno('SELECT nombre, email, telefono FROM clientes WHERE id = ?', [a.cliente_id]);
  if (!c?.email) throw new ErrorUsuario(`${c?.nombre ?? 'El cliente'} no tiene email cargado.`);
  const p = await db.uno('SELECT nombre FROM productos WHERE id = ?', [a.producto_id]);
  const fechas = await db.todos('SELECT fecha FROM compras WHERE cliente_id = ? AND producto_id = ? AND borrada IS NULL AND fecha <= ?',
    [a.cliente_id, a.producto_id, a.ciclo]);
  const ciclo = calcularCiclo(fechas.map((f) => f.fecha), config);
  const estado = await notificar(a.id, {
    cliente: c.nombre, email: c.email, telefono: c.telefono, producto: p.nombre,
    promedioDias: ciclo.promedioDias ?? 0, ultimaCompra: a.ciclo, token: a.token, mensaje: a.mensaje,
  });
  if (estado === 'error') {
    const { email_error } = await db.uno('SELECT email_error FROM avisos WHERE id = ?', [id]);
    throw new ErrorUsuario(`No se pudo mandar el mail. ${email_error ?? ''}`.trim());
  }
  return { ok: true, estado };
}

export async function listarAvisos() {
  const filas = await db.todos(`
    SELECT a.id, a.cliente_id, a.producto_id, a.ciclo, a.token, a.mensaje, a.enviado, a.intentos,
           a.estado, a.reintentar_en, a.respondido, a.email_estado, a.email_enviado, a.email_error,
           c.nombre AS cliente, c.telefono, c.email, p.nombre AS producto
    FROM avisos a JOIN clientes c ON c.id = a.cliente_id JOIN productos p ON p.id = a.producto_id
    ORDER BY a.enviado DESC, a.id DESC
    LIMIT 500`);
  return filas.map((a) => ({ ...a, whatsapp: linkWhatsApp(a.telefono, a.mensaje) }));
}

export const avisoPorToken = (token) => db.uno(`
  SELECT a.*, c.nombre AS cliente, p.nombre AS producto
  FROM avisos a JOIN clientes c ON c.id = a.cliente_id JOIN productos p ON p.id = a.producto_id
  WHERE a.token = ?`, [String(token)]);

async function aplicarRespuesta(a, respuesta, hoy) {
  if (respuesta === 'si') {
    await db.ejecutar(`UPDATE avisos SET estado = 'pide', respondido = ?, reintentar_en = NULL WHERE id = ?`, [hoy, a.id]);
  } else if (respuesta === 'no') {
    await db.ejecutar(`UPDATE avisos SET estado = 'pospuesto', respondido = ?, reintentar_en = ? WHERE id = ?`,
      [hoy, sumarDias(hoy, config.posponerDias), a.id]);
  } else if (respuesta === 'sin_respuesta') {
    await db.ejecutar(`UPDATE avisos SET estado = 'enviado', respondido = NULL, reintentar_en = NULL WHERE id = ?`, [a.id]);
  } else {
    throw new ErrorUsuario('Respuesta inválida.');
  }
}

/** El cliente contestó desde su link: 'si' (mandame) o 'no' (todavía tengo). */
export async function responder(token, respuesta, hoy = hoyISO()) {
  const a = await avisoPorToken(token);
  if (!a) throw new ErrorUsuario('Este link no es válido o ya venció.');
  if (a.estado === 'cerrado') return a;
  if (!['si', 'no'].includes(respuesta)) throw new ErrorUsuario('Respuesta inválida.');
  await aplicarRespuesta(a, respuesta, hoy);
  return avisoPorToken(token);
}

/** Desde el panel: el cliente respondió por otro medio (teléfono, mostrador) o se deshace una respuesta. */
export async function responderDesdePanel(id, respuesta, hoy = hoyISO()) {
  const a = await db.uno('SELECT * FROM avisos WHERE id = ?', [id]);
  if (!a) throw new ErrorUsuario('Ese aviso ya no existe.');
  if (a.estado === 'cerrado') throw new ErrorUsuario('Este aviso ya está resuelto: el cliente volvió a comprar.');
  await aplicarRespuesta(a, respuesta, hoy);
  return { ok: true, estadoAnterior: a.estado };
}

/** Desde el panel: se entregó el pedido → se registra como compra y cierra el ciclo. */
export async function entregar(avisoId, { cantidad = 1, fecha } = {}, { hoy = hoyISO() } = {}) {
  const a = await db.uno('SELECT * FROM avisos WHERE id = ?', [avisoId]);
  if (!a) throw new ErrorUsuario('Ese aviso ya no existe.');
  if (a.estado === 'cerrado') throw new ErrorUsuario('Este pedido ya figura como entregado.');
  return registrarCompra({ clienteId: a.cliente_id, productoId: a.producto_id, cantidad, fecha }, { hoy });
}
