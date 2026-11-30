// Toda la configuración en un solo lugar.
// Se lee de variables de entorno; si existe un archivo .env en la carpeta del proyecto, se carga primero
// (las variables ya definidas en el sistema tienen prioridad sobre el archivo).
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
try { process.loadEnvFile(path.join(raiz, '.env')); } catch { /* sin .env: se usan los valores por defecto */ }

const env = process.env;
const num = (v, porDefecto) => (v === undefined || v === '' ? porDefecto : Number(v));
const si = (v) => ['1', 'true', 'si', 'sí', 'yes'].includes(String(v ?? '').toLowerCase());
const port = num(env.PORT, 3000);

// MYSQL_URL (ej. mysql://usuario:clave@host:4000/base?ssl=true) tiene prioridad sobre las variables sueltas.
function leerMysqlUrl(texto) {
  if (!texto) return {};
  const u = new URL(texto);
  if (!/^mysql2?:$/.test(u.protocol)) throw new Error('MYSQL_URL tiene que empezar con mysql://');
  const ssl = u.searchParams.get('ssl') ?? u.searchParams.get('ssl-mode') ?? u.searchParams.get('sslaccept');
  return {
    host: u.hostname,
    port: u.port ? Number(u.port) : undefined,
    usuario: decodeURIComponent(u.username),
    clave: decodeURIComponent(u.password),
    base: u.pathname.replace(/^\//, '') || undefined,
    ssl: ssl ? !/^(false|0|disabled?)$/i.test(ssl) : undefined,
  };
}
const url = leerMysqlUrl(env.MYSQL_URL);

export const config = {
  port,
  // En Render, RENDER_EXTERNAL_URL tiene la URL pública del servicio.
  baseUrl: (env.BASE_URL || env.RENDER_EXTERNAL_URL || `http://localhost:${port}`).replace(/\/$/, ''),
  // Clave para que un servicio externo (cron-job.org) dispare la revisión: GET /cron/revisar?clave=…
  cronClave: env.CRON_CLAVE ?? '',
  umbral: num(env.UMBRAL, 0.75),            // a qué % del ciclo se avisa
  ventana: num(env.VENTANA, 6),             // cuántos intervalos recientes se promedian
  posponerDias: num(env.POSPONER_DIAS, 3),  // si dice "todavía tengo", reintentar en N días
  maxIntentos: num(env.MAX_INTENTOS, 3),    // avisos máximos por ciclo
  revisarCadaMin: num(env.REVISAR_CADA_MIN, 60),
  // Cuenta de administrador (dueño del negocio). Sin estas variables nadie puede entrar al panel.
  admin: {
    usuario: (env.ADMIN_USUARIO || env.PANEL_USUARIO || '').trim(),
    clave: env.ADMIN_CLAVE || env.PANEL_CLAVE || '',
  },
  // Firma las cookies de sesión. Tiene que ser larga, aleatoria y secreta.
  sesionSecreto: env.SESION_SECRETO ?? '',

  // Mails automáticos desde tu Gmail, a través de un Apps Script (docs/gmail-apps-script.gs).
  // Render gratis bloquea SMTP, así que el mail sale por HTTPS. Sin configurar, los mails solo se muestran en consola.
  email: {
    scriptUrl: (env.GMAIL_SCRIPT_URL ?? '').trim(),           // URL de la app web del script (termina en /exec)
    scriptClave: (env.GMAIL_CLAVE ?? '').trim(),              // la misma clave que pegaste en el script
    remitenteNombre: env.EMAIL_REMITENTE_NOMBRE || 'Smart Depot',
    responderA: (env.EMAIL_RESPONDER_A ?? '').trim(),        // opcional: a dónde llegan las respuestas
  },

  db: {
    cliente: (env.DB_CLIENTE || 'sqlite').toLowerCase(),   // 'sqlite' | 'mysql'
    archivo: env.DB_PATH || path.join(raiz, 'data', 'reposicion.db'),
    mysql: {
      host: url.host || env.MYSQL_HOST || '127.0.0.1',
      port: url.port ?? num(env.MYSQL_PORT, 3306),
      usuario: url.usuario || env.MYSQL_USUARIO || 'root',
      clave: url.clave || (env.MYSQL_CLAVE ?? ''),
      base: env.MYSQL_BASE || url.base || 'reposicion',
      conexiones: num(env.MYSQL_CONEXIONES, 10),
      // Conexión cifrada: obligatoria en bases en la nube (TiDB Cloud, Aiven, etc.)
      ssl: url.ssl ?? si(env.MYSQL_SSL),
      // Certificado de la autoridad (PEM) si el proveedor usa uno propio; si no, se usan los del sistema.
      sslCa: env.MYSQL_SSL_CA ? env.MYSQL_SSL_CA.replace(/\\n/g, '\n') : undefined,
    },
  },
};

if (!['sqlite', 'mysql'].includes(config.db.cliente)) {
  throw new Error(`DB_CLIENTE="${config.db.cliente}" no es válido. Usá "sqlite" o "mysql".`);
}

/** Lo que el panel puede ver (sin credenciales). */
export const configPublica = () => ({
  umbral: config.umbral,
  ventana: config.ventana,
  posponerDias: config.posponerDias,
  maxIntentos: config.maxIntentos,
  revisarCadaMin: config.revisarCadaMin,
  baseDeDatos: config.db.cliente,
  emailAutomatico: Boolean(config.email.scriptUrl && config.email.scriptClave),
});
