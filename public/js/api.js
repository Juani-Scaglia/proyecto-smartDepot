// Cliente HTTP del panel: un único lugar para hablar con el servidor.

export class ErrorApi extends Error {
  constructor(mensaje, campo, status) {
    super(mensaje);
    this.campo = campo;
    this.status = status;
  }
}

export async function api(ruta, { method = 'GET', body } = {}) {
  let r;
  try {
    r = await fetch(ruta, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ErrorApi('No hay conexión con el servidor. Revisá que esté encendido y probá de nuevo.');
  }
  let datos = null;
  try { datos = await r.json(); } catch { /* respuesta sin cuerpo */ }
  if (!r.ok) throw new ErrorApi(datos?.error || `El servidor respondió con un error (${r.status}).`, datos?.campo, r.status);
  return datos;
}
