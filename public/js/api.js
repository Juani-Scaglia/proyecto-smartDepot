// Cliente HTTP compartido por todas las páginas: un único lugar para hablar con el servidor.

export class ErrorApi extends Error {
  constructor(mensaje, campo, status) {
    super(mensaje);
    this.campo = campo;
    this.status = status;
  }
}

export async function api(ruta, { method = 'GET', body, irAlLoginSi401 = true } = {}) {
  let r;
  try {
    r = await fetch(ruta, {
      method,
      credentials: 'same-origin',
      // X-SmartDepot: protección CSRF (otro sitio no puede mandar este encabezado)
      headers: { 'X-SmartDepot': '1', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ErrorApi('No hay conexión con el servidor. Revisá tu internet y probá de nuevo.');
  }
  let datos = null;
  try { datos = await r.json(); } catch { /* respuesta sin cuerpo */ }

  // La sesión venció o se cerró: volver al inicio de sesión y regresar a esta página después.
  if (r.status === 401 && irAlLoginSi401) {
    location.href = `/ingresar?volver=${encodeURIComponent(location.pathname + location.search)}`;
    throw new ErrorApi('Tu sesión terminó. Iniciá sesión de nuevo.', null, 401);
  }
  if (!r.ok) throw new ErrorApi(datos?.error || `El servidor respondió con un error (${r.status}).`, datos?.campo, r.status);
  return datos;
}

export async function salir() {
  try { await api('/api/cuenta/salir', { method: 'POST', irAlLoginSi401: false }); } finally { location.href = '/'; }
}
