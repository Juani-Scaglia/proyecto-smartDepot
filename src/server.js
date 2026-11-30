import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { config } from './config.js';
import { api } from './http/rutas.js';
import * as paginas from './http/pagina-cliente.js';
import { ErrorUsuario, avisoPorToken, responder, revisar } from './servicio.js';

const PUBLIC = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'public');
const TIPOS = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.json': 'application/json',
};

const leerCuerpo = (req) => new Promise((ok, mal) => {
  let datos = '';
  req.on('data', (c) => { datos += c; if (datos.length > 1e6) { mal(new ErrorUsuario('Pedido demasiado grande')); req.destroy(); } });
  req.on('end', () => ok(datos));
  req.on('error', mal);
});

const enviarJson = (res, codigo, obj) => {
  res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
};
const enviarHtml = (res, codigo, cuerpo) => {
  res.writeHead(codigo, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(cuerpo);
};

// Usuario/clave opcional para el panel (PANEL_USUARIO / PANEL_CLAVE). La página del cliente queda pública.
const igual = (a, b) => {
  const [x, y] = [Buffer.from(String(a)), Buffer.from(String(b))];
  return x.length === y.length && timingSafeEqual(x, y);
};
function autorizado(req) {
  if (!config.panelUsuario || !config.panelClave) return true;
  const [tipo, valor] = (req.headers.authorization ?? '').split(' ');
  if (tipo !== 'Basic' || !valor) return false;
  const [u, ...resto] = Buffer.from(valor, 'base64').toString().split(':');
  return igual(u, config.panelUsuario) && igual(resto.join(':'), config.panelClave);
}

async function servirEstatico(res, ruta) {
  const relativo = ruta === '/' ? 'index.html' : decodeURIComponent(ruta).replace(/^\/+/, '');
  const archivo = path.resolve(PUBLIC, relativo);
  const tipo = TIPOS[path.extname(archivo)];
  if (!archivo.startsWith(PUBLIC + path.sep) || !tipo) return false;
  try {
    const contenido = await readFile(archivo);
    res.writeHead(200, { 'Content-Type': `${tipo}; charset=utf-8`, 'Cache-Control': 'no-cache' });
    res.end(contenido);
    return true;
  } catch { return false; }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local');
  const esApi = url.pathname.startsWith('/api/');
  try {
    // Página pública del cliente
    const mr = url.pathname.match(/^\/r\/([\w-]+)$/);
    if (mr) {
      if (req.method === 'POST') {
        const r = new URLSearchParams(await leerCuerpo(req)).get('r');
        return enviarHtml(res, 200, paginas.paginaRespondida(await responder(mr[1], r)));
      }
      const a = await avisoPorToken(mr[1]);
      return a ? enviarHtml(res, 200, paginas.paginaPregunta(a)) : enviarHtml(res, 404, paginas.paginaInvalida());
    }

    // Chequeo de salud (lo usa el hosting para saber si la app está viva)
    if (url.pathname === '/salud') return enviarJson(res, 200, { ok: true });

    // Revisión disparada desde afuera (cron-job.org). En hostings gratis la app se duerme,
    // así que este llamado la despierta y manda los avisos pendientes.
    if (url.pathname === '/cron/revisar') {
      const clave = url.searchParams.get('clave') ?? req.headers['x-cron-clave'] ?? '';
      if (!config.cronClave || !igual(String(clave), config.cronClave)) return enviarJson(res, 403, { error: 'Clave incorrecta.' });
      const r = await revisar();
      console.log(`Revisión por cron: ${r.enviados.length} aviso(s) enviado(s)`);
      return enviarJson(res, 200, { ok: true, enviados: r.enviados.length });
    }

    // Los estilos base los usa también la página del cliente
    const publico = url.pathname === '/css/tokens.css';
    if (!publico && !autorizado(req)) {
      res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Smart Depot", charset="UTF-8"' });
      return res.end('Necesitás usuario y clave');
    }

    if (esApi) {
      const ruta = api.buscar(req.method, url.pathname);
      if (!ruta) return enviarJson(res, 404, { error: 'Esa dirección no existe.' });
      if (ruta.metodoInvalido) return enviarJson(res, 405, { error: 'Método no permitido.' });
      const crudo = req.method === 'POST' ? await leerCuerpo(req) : '';
      const body = crudo ? JSON.parse(crudo) : {};
      return enviarJson(res, 200, await ruta.manejador({ url, params: ruta.params, body, req }));
    }

    if (req.method === 'GET' && await servirEstatico(res, url.pathname)) return;
    enviarHtml(res, 404, paginas.paginaInvalida());
  } catch (e) {
    if (e instanceof ErrorUsuario) return enviarJson(res, 400, { error: e.message, campo: e.campo });
    if (e instanceof SyntaxError) return enviarJson(res, 400, { error: 'Los datos enviados no tienen un formato válido.' });
    console.error(e);
    enviarJson(res, 500, { error: 'Algo falló de nuestro lado. Probá de nuevo en un momento.' });
  }
});

server.listen(config.port, () => {
  console.log(`Base de datos: ${config.db.cliente === 'mysql'
    ? `MySQL ${config.db.mysql.usuario}@${config.db.mysql.host}:${config.db.mysql.port}/${config.db.mysql.base}`
    : `SQLite ${config.db.archivo}`}`);
  console.log(`Panel: http://localhost:${config.port}`);
  if (!config.panelUsuario) console.log('(Panel sin contraseña. Definí PANEL_USUARIO y PANEL_CLAVE antes de publicarlo.)');
  const tick = () => revisar().then(({ enviados }) => {
    if (enviados.length) console.log(`Revisión automática: ${enviados.length} aviso(s) enviado(s)`);
  }).catch(console.error);
  tick();
  setInterval(tick, config.revisarCadaMin * 60_000);
});
