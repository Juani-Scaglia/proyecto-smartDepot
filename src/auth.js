// Seguridad: contraseñas, sesiones y límite de intentos.
import { scrypt, randomBytes, timingSafeEqual, createHmac } from 'node:crypto';
import { promisify } from 'node:util';
import { config } from './config.js';

const scryptAsync = promisify(scrypt);

// ---------- Contraseñas (nunca se guardan en texto plano) ----------

export async function cifrarClave(clave) {
  const sal = randomBytes(16);
  const hash = await scryptAsync(String(clave), sal, 64);
  return `scrypt$${sal.toString('base64')}$${hash.toString('base64')}`;
}

export async function verificarClave(clave, guardada) {
  const [alg, sal, hash] = String(guardada ?? '').split('$');
  if (alg !== 'scrypt' || !sal || !hash) return false;
  const esperado = Buffer.from(hash, 'base64');
  const real = await scryptAsync(String(clave), Buffer.from(sal, 'base64'), esperado.length);
  return timingSafeEqual(real, esperado);
}

/** Compara textos sin filtrar información por el tiempo de respuesta. */
export function iguales(a, b) {
  const [x, y] = [Buffer.from(String(a)), Buffer.from(String(b))];
  return x.length === y.length && timingSafeEqual(x, y);
}

// ---------- Sesiones: cookie firmada (no se puede falsificar sin el secreto) ----------

const COOKIE = 'sd_sesion';
const DURACION_MS = 30 * 24 * 60 * 60 * 1000; // 30 días

let secreto = config.sesionSecreto;
if (!secreto) {
  secreto = randomBytes(32).toString('hex');
  console.warn('(SESION_SECRETO no está definido: las sesiones se cierran cada vez que se reinicia el servidor.)');
}

const firmar = (texto) => createHmac('sha256', secreto).update(texto).digest('base64url');

// Si cambia la clave del admin, las sesiones de admin viejas dejan de valer.
const huellaAdmin = () => firmar(`admin:${config.admin.usuario}:${config.admin.clave}`).slice(0, 12);

/** Devuelve el encabezado Set-Cookie para iniciar sesión. */
export function cookieDeSesion(datos, { segura }) {
  const contenido = { ...datos, exp: Date.now() + DURACION_MS };
  if (datos.rol === 'admin') contenido.h = huellaAdmin();
  const cuerpo = Buffer.from(JSON.stringify(contenido)).toString('base64url');
  return `${COOKIE}=${cuerpo}.${firmar(cuerpo)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DURACION_MS / 1000}${segura ? '; Secure' : ''}`;
}

export const cookieDeSalida = ({ segura }) =>
  `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${segura ? '; Secure' : ''}`;

/** Lee y valida la sesión del pedido. Devuelve { rol, ... } o null. */
export function leerSesion(req) {
  const cookies = Object.fromEntries((req.headers.cookie ?? '').split(';').map((c) => {
    const i = c.indexOf('=');
    return [c.slice(0, i).trim(), c.slice(i + 1).trim()];
  }));
  const valor = cookies[COOKIE];
  if (!valor) return null;
  const [cuerpo, firma] = valor.split('.');
  if (!cuerpo || !firma || !iguales(firma, firmar(cuerpo))) return null;
  try {
    const datos = JSON.parse(Buffer.from(cuerpo, 'base64url').toString());
    if (!(datos.exp > Date.now())) return null;
    if (datos.rol === 'admin' && datos.h !== huellaAdmin()) return null;
    return datos;
  } catch {
    return null;
  }
}

// ---------- Límite de intentos (contra adivinar contraseñas) ----------

export function limitador({ max, ventanaMs }) {
  const intentos = new Map();
  return {
    /** true si todavía puede intentar. */
    permitido(clave) {
      const ahora = Date.now();
      const r = intentos.get(clave);
      if (!r || ahora - r.desde > ventanaMs) return true;
      return r.n < max;
    },
    fallo(clave) {
      const ahora = Date.now();
      const r = intentos.get(clave);
      if (!r || ahora - r.desde > ventanaMs) intentos.set(clave, { n: 1, desde: ahora });
      else r.n++;
      if (intentos.size > 10_000) intentos.clear(); // evita crecer sin límite
    },
    exito(clave) { intentos.delete(clave); },
  };
}
