// Endpoints de la API, separados por quién puede usarlos.
//   publico → cualquiera (ver ofertas, registrarse, iniciar sesión)
//   cliente → un cliente con sesión: SOLO sus datos (el clienteId sale de la sesión, nunca del pedido)
//   admin   → el dueño del negocio: todo el panel
import { Router } from './router.js';
import * as s from '../servicio.js';
import * as t from '../tienda.js';
import { esFecha } from '../logica.js';

// ?hoy=YYYY-MM-DD permite simular otra fecha desde el panel (solo admin).
const hoy = (url) => {
  const h = url.searchParams.get('hoy');
  return esFecha(h) ? h : undefined;
};
const id = (params) => Number(params.id);

// ---------- Público ----------
export const publico = new Router()
  .get('/api/ofertas',              () => t.listarOfertas())
  .get('/api/cuenta/yo',            ({ sesion }) => sesion ? { rol: sesion.rol, nombre: sesion.nombre } : { rol: null })
  .post('/api/cuenta/registro',     ({ body }) => t.registrar(body))      // el servidor inicia la sesión
  .post('/api/cuenta/ingresar',     ({ body }) => t.ingresar(body))       // el servidor inicia la sesión
  .post('/api/cuenta/salir',        () => ({ ok: true }));                // el servidor borra la cookie

// ---------- Cliente (solo lo propio) ----------
export const cliente = new Router()
  .get('/api/mi/resumen',                 ({ sesion }) => t.miResumen(sesion.clienteId))
  .post('/api/mi/pedidos',                ({ sesion, body }) => t.crearPedido(sesion.clienteId, body))
  .post('/api/mi/pedidos/:id/cancelar',   ({ sesion, params }) => t.cancelarPedido(id(params), { clienteId: sesion.clienteId }))
  .post('/api/mi/pedidos/:id/reabrir',    ({ sesion, params }) => t.reabrirPedido(id(params), { clienteId: sesion.clienteId }))
  .post('/api/mi/avisos/:id/respuesta',   ({ sesion, params, body }) => t.miRespuesta(sesion.clienteId, id(params), body.respuesta));

// ---------- Admin ----------
export const admin = new Router()
  .get('/api/sistema',                   () => s.sistema())
  .get('/api/estado',                    ({ url }) => s.estado(hoy(url)))

  .get('/api/clientes',                  () => s.listarClientes())
  .post('/api/clientes',                 ({ body }) => s.crearCliente(body))
  .delete('/api/clientes/:id',           ({ params }) => s.borrarCliente(id(params)))

  .get('/api/productos',                 () => s.listarProductos())
  .post('/api/productos',                ({ body }) => s.crearProducto(body))
  .delete('/api/productos/:id',          ({ params }) => s.borrarProducto(id(params)))

  .get('/api/compras',                   () => s.listarCompras())
  .post('/api/compras',                  ({ body, url }) => s.registrarCompra(body, { hoy: hoy(url) }))
  .delete('/api/compras/:id',            ({ params }) => s.borrarCompra(id(params)))
  .post('/api/compras/:id/restaurar',    ({ params }) => s.restaurarCompra(id(params)))

  .get('/api/avisos',                    () => s.listarAvisos())
  .post('/api/avisos/:id/entregar',      ({ params, body, url }) => s.entregar(id(params), body, { hoy: hoy(url) }))
  .post('/api/avisos/:id/respuesta',     ({ params, body, url }) => s.responderDesdePanel(id(params), body.respuesta, hoy(url)))
  .post('/api/avisos/:id/reenviar-email', ({ params }) => s.reenviarEmail(id(params)))
  .post('/api/revisar',                  ({ url }) => s.revisar(hoy(url)))

  .get('/api/admin/ofertas',             () => t.listarOfertas({ todas: true }))
  .post('/api/admin/ofertas',            ({ body }) => t.crearOferta(body))
  .post('/api/admin/ofertas/:id',        ({ params, body }) => t.editarOferta(id(params), body))
  .delete('/api/admin/ofertas/:id',      ({ params }) => t.borrarOferta(id(params)))

  .get('/api/admin/pedidos',             () => t.listarPedidos())
  .post('/api/admin/pedidos/:id/entregar',        ({ params, url }) => t.entregarPedido(id(params), { hoy: hoy(url) }))
  .post('/api/admin/pedidos/:id/deshacer-entrega', ({ params }) => t.deshacerEntrega(id(params)))
  .post('/api/admin/pedidos/:id/cancelar',        ({ params }) => t.cancelarPedido(id(params)))
  .post('/api/admin/pedidos/:id/reabrir',         ({ params }) => t.reabrirPedido(id(params)));
