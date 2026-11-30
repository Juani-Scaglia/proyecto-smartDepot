import { Router } from './router.js';
import * as s from '../servicio.js';
import { esFecha } from '../logica.js';

// ?hoy=YYYY-MM-DD permite simular otra fecha desde el panel (para probar).
const hoy = (url) => {
  const h = url.searchParams.get('hoy');
  return esFecha(h) ? h : undefined;
};
const id = (params) => Number(params.id);

export const api = new Router()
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
  .post('/api/revisar',                  ({ url }) => s.revisar(hoy(url)));
