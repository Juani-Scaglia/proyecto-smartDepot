import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { config } from './config.js';
import * as rutas from './http/rutas.js';
import * as paginas from './http/pagina-cliente.js';
import { ErrorUsuario, avisoPorToken, responder, revisar } from './servicio.js';
import { cuentaDe } from './tienda.js';
import { leerSesion, cookieDeSesion, cookieDeSalida, iguales, limitador } from './auth.js';

const PUBLIC = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'public');
const TIPOS = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.json': 'application/json',
};
const SEGURIDAD = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'same-origin',
};

// Páginas: quién puede verlas
const PAGINAS = {
  '/':          { archivo: 'tienda.html' },
  '/ingresar':  { archivo: 'ingresar.html' },
  '/mi-cuenta': { archivo: 'mi-cuenta.html', rol: 'cliente' },
  '/panel':     { archivo: 'panel.html', rol: 'admin' },
};
const inicioDe = (rol) => (rol === 'admin' ? '/panel' : rol === 'cliente' ? '/mi-cuenta' : '/');

// Máximo 8 intentos de inicio de sesión fallidos cada 15 minutos (por IP y por usuario); 10 registros por hora por IP.
const intentosLogin = limitador({ max: 8, ventanaMs: 15 * 60_000 });
const intentosRegistro = limitador({ max: 10, ventanaMs: 60 * 60_000 });

const leerCuerpo = (req) => new Promise((ok, mal) => {
  let datos = '';
  req.on('data', (c) => { datos += c; if (datos.length > 1e6) { mal(new ErrorUsuario('Pedido demasiado grande')); req.destroy(); } });
  req.on('end', () => ok(datos));
  req.on('error', mal);
});

const enviarJson = (res, codigo, obj, extra = {}) => {
  res.writeHead(codigo, { ...SEGURIDAD, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra });
  res.end(JSON.stringify(obj));
};
const enviarHtml = (res, codigo, cuerpo) => {
  res.writeHead(codigo, { ...SEGURIDAD, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(cuerpo);
};
const redirigir = (res, destino) => {
  res.writeHead(302, { ...SEGURIDAD, Location: destino, 'Cache-Control': 'no-store' });
  res.end();
};

async function enviarArchivo(res, relativo, cache = 'no-cache') {
  const archivo = path.resolve(PUBLIC, relativo);
  const tipo = TIPOS[path.extname(archivo)];
  if (!archivo.startsWith(PUBLIC + path.sep) || !tipo) return false;
  try {
    const contenido = await readFile(archivo);
    res.writeHead(200, { ...SEGURIDAD, 'Content-Type': `${tipo}; charset=utf-8`, 'Cache-Control': cache });
    res.end(contenido);
    return true;
  } catch { return false; }
}

const ipDe = (req) => String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim() || req.socket.remoteAddress || '?';
const esSegura = (req) => req.headers['x-forwarded-proto'] === 'https' || Boolean(req.socket.encrypted);

/** Sesión validada: para clientes, confirma que la cuenta siga existiendo y toma el clienteId de la base. */
async function sesionDe(req) {
  const s = leerSesion(req);
  if (!s) return null;
  if (s.rol === 'admin') return { rol: 'admin', nombre: config.admin.usuario };
  if (s.rol === 'cliente') {
    const c = await cuentaDe(s.cuentaId);
    return c ? { rol: 'cliente', cuentaId: c.cuentaId, clienteId: c.clienteId, nombre: c.nombre } : null;
  }
  return null;
}

/** Solo rutas internas ("/algo"), para que nadie use el login para redirigir a otro sitio. */
const destinoSeguro = (v) => (typeof v === 'string' && /^\/(?![/\\])/.test(v) ? v : null);

async function atenderApi(req, res, url, sesion) {
  // Protección CSRF: los cambios solo se aceptan desde nuestras páginas (otro sitio no puede mandar este encabezado).
  if (req.method !== 'GET' && req.headers['x-smartdepot'] !== '1') {
    return enviarJson(res, 403, { error: 'Pedido no permitido.' });
  }

  const encontrada = [['publico', rutas.publico], ['cliente', rutas.cliente], ['admin', rutas.admin]]
    .map(([nivel, router]) => ({ nivel, ruta: router.buscar(req.method, url.pathname) }))
    .find((x) => x.ruta);
  if (!encontrada) return enviarJson(res, 404, { error: 'Esa dirección no existe.' });
  const { nivel, ruta } = encontrada;
  if (ruta.metodoInvalido) return enviarJson(res, 405, { error: 'Método no permitido.' });

  if (nivel === 'cliente' && sesion?.rol !== 'cliente') {
    return enviarJson(res, 401, { error: sesion ? 'Esta sección es para clientes.' : 'Iniciá sesión para continuar.' });
  }
  if (nivel === 'admin' && sesion?.rol !== 'admin') {
    return enviarJson(res, sesion ? 403 : 401, { error: sesion ? 'No tenés permiso para hacer esto.' : 'Iniciá sesión para continuar.' });
  }

  const crudo = req.method === 'POST' ? await leerCuerpo(req) : '';
  const body = crudo ? JSON.parse(crudo) : {};
  const segura = esSegura(req);

  // Inicio de sesión y registro: con límite de intentos y cookie de sesión
  if (url.pathname === '/api/cuenta/ingresar') {
    const ip = ipDe(req);
    const usuario = String(body.usuario ?? '').trim().toLowerCase();
    if (!intentosLogin.permitido(ip) || !intentosLogin.permitido(`u:${usuario}`)) {
      return enviarJson(res, 429, { error: 'Demasiados intentos. Esperá 15 minutos y probá de nuevo.' });
    }
    try {
      const s = await ruta.manejador({ body });
      intentosLogin.exito(`u:${usuario}`);
      return enviarJson(res, 200, { rol: s.rol, nombre: s.nombre, destino: inicioDe(s.rol) },
        { 'Set-Cookie': cookieDeSesion(s, { segura }) });
    } catch (e) {
      intentosLogin.fallo(ip); intentosLogin.fallo(`u:${usuario}`);
      throw e;
    }
  }
  if (url.pathname === '/api/cuenta/registro') {
    const ip = ipDe(req);
    if (!intentosRegistro.permitido(ip)) return enviarJson(res, 429, { error: 'Demasiados registros desde esta conexión. Probá más tarde.' });
    intentosRegistro.fallo(ip);
    const s = await ruta.manejador({ body });
    return enviarJson(res, 200, { rol: s.rol, nombre: s.nombre, destino: inicioDe(s.rol) },
      { 'Set-Cookie': cookieDeSesion(s, { segura }) });
  }
  if (url.pathname === '/api/cuenta/salir') {
    return enviarJson(res, 200, { ok: true }, { 'Set-Cookie': cookieDeSalida({ segura }) });
  }

  return enviarJson(res, 200, await ruta.manejador({ url, params: ruta.params, body, req, sesion }));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local');
  try {
    // Página pública de respuesta a un aviso (link de WhatsApp)
    const mr = url.pathname.match(/^\/r\/([\w-]+)$/);
    if (mr) {
      if (req.method === 'POST') {
        const r = new URLSearchParams(await leerCuerpo(req)).get('r');
        return enviarHtml(res, 200, paginas.paginaRespondida(await responder(mr[1], r)));
      }
      const a = await avisoPorToken(mr[1]);
      return a ? enviarHtml(res, 200, paginas.paginaPregunta(a)) : enviarHtml(res, 404, paginas.paginaInvalida());
    }

    if (url.pathname === '/salud') return enviarJson(res, 200, { ok: true });

    // Revisión disparada desde afuera (cron-job.org): despierta la app y manda los avisos pendientes.
    if (url.pathname === '/cron/revisar') {
      const clave = url.searchParams.get('clave') ?? req.headers['x-cron-clave'] ?? '';
      if (!config.cronClave || !iguales(String(clave), config.cronClave)) return enviarJson(res, 403, { error: 'Clave incorrecta.' });
      const r = await revisar();
      console.log(`Revisión por cron: ${r.enviados.length} aviso(s) enviado(s)`);
      return enviarJson(res, 200, { ok: true, enviados: r.enviados.length });
    }

    const sesion = await sesionDe(req);

    if (url.pathname.startsWith('/api/')) return await atenderApi(req, res, url, sesion);

    // Páginas, con control de acceso
    const pagina = PAGINAS[url.pathname.replace(/\/$/, '') || '/'];
    if (pagina && req.method === 'GET') {
      if (url.pathname === '/ingresar' && sesion) {
        return redirigir(res, destinoSeguro(url.searchParams.get('volver')) ?? inicioDe(sesion.rol));
      }
      if (pagina.rol && sesion?.rol !== pagina.rol) {
        if (sesion) return redirigir(res, inicioDe(sesion.rol));
        return redirigir(res, `/ingresar?volver=${encodeURIComponent(url.pathname)}`);
      }
      return await enviarArchivo(res, pagina.archivo);
    }

    // Recursos estáticos (estilos, scripts, imágenes). Las páginas .html solo se sirven por las rutas de arriba.
    if (req.method === 'GET' && /^\/(css|js|img)\//.test(url.pathname)) {
      if (await enviarArchivo(res, decodeURIComponent(url.pathname).replace(/^\/+/, ''))) return;
    }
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
  console.log(`Tienda: http://localhost:${config.port}   Panel: http://localhost:${config.port}/panel`);
  if (!config.admin.usuario || !config.admin.clave) {
    console.log('(Sin usuario de admin: definí PANEL_USUARIO y PANEL_CLAVE para poder entrar al panel.)');
  }
  const tick = () => revisar().then(({ enviados }) => {
    if (enviados.length) console.log(`Revisión automática: ${enviados.length} aviso(s) enviado(s)`);
  }).catch(console.error);
  tick();
  setInterval(tick, config.revisarCadaMin * 60_000);
});
