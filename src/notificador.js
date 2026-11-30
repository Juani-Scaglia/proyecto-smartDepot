// Envío de avisos.
//   · Email: AUTOMÁTICO, sale desde tu Gmail a través de un Apps Script (gratis, ~100 mails/día).
//     Render gratis bloquea SMTP, por eso el mail viaja por HTTPS al script. Sin configurar, se muestra en consola.
//   · WhatsApp: MANUAL. El panel arma el link wa.me con el mensaje listo y se manda con un toque (gratis).
import { config } from './config.js';

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const diaMes = (f) => (f ? f.slice(5).split('-').reverse().join('/') : '');   // '2026-11-23' → '23/11'
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Link de WhatsApp con el mensaje precargado (para mandarlo con un toque). */
export function linkWhatsApp(telefono, mensaje) {
  if (!telefono) return null;
  const numero = telefono.replace(/\D/g, '');
  return numero ? `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}` : null;
}

// ---------- Contenido del mail ----------

export function armarEmail({ cliente, producto, promedioDias, ultimaCompra, token, recordatorio = false }) {
  const link = `${config.baseUrl}/r/${token}`;
  const asunto = recordatorio ? `Te vuelvo a preguntar: ¿te mandamos ${producto}?` : `¿Cómo venís de ${producto}?`;
  const ultima = diaMes(ultimaCompra);
  const bajada = recordatorio
    ? `Hace unos días me dijiste que todavía tenías. La última vez llevaste el ${ultima}, así que ya te debe estar quedando poco.`
    : `La última vez llevaste el ${ultima} y, por cómo lo venís usando, ya te debe estar quedando poco.`;
  const texto = [
    `¡Hola ${cliente}!`,
    '',
    bajada,
    '¿Te mandamos? Confirmalo con un toque, así te lo preparamos y te olvidás:',
    link,
    '',
    'O respondé este mail y lo coordinamos.',
    '',
    'Smart Depot',
    'Si no querés recibir estos avisos, respondé este mail y te sacamos de la lista.',
  ].join('\n');

  // HTML con tablas y estilos en línea: es lo que mejor se ve en Gmail, Outlook y celulares.
  const boton = (href, txt, fondo, color, borde = fondo) =>
    `<a href="${href}" style="display:inline-block;padding:14px 26px;margin:6px 8px 6px 0;border-radius:999px;background:${fondo};color:${color};border:2px solid ${borde};font-weight:700;font-size:16px;text-decoration:none;font-family:Arial,Helvetica,sans-serif">${txt}</a>`;
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(asunto)}</title></head>
<body style="margin:0;padding:0;background:#03082A">
<span style="display:none;max-height:0;overflow:hidden">Por cómo lo venís usando, ya te debe estar quedando poco.</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#03082A;padding:28px 12px"><tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
    <tr><td style="padding:0 6px 16px;font-family:Arial,Helvetica,sans-serif;font-size:18px;font-weight:700;color:#FFFFFF">$ Smart Depot</td></tr>
    <tr><td style="background:#6527F9;border-radius:24px;padding:32px 28px;font-family:Arial,Helvetica,sans-serif;color:#FFFFFF">
      <p style="margin:0 0 14px;font-size:12px;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:#DAFF00">Reposición · ${esc(producto)}</p>
      <p style="margin:0 0 6px;font-size:16px;color:#E6E3FF">¡Hola ${esc(cliente)}!</p>
      <h1 style="margin:0 0 16px;font-size:30px;line-height:1.1;font-weight:800;color:#FFFFFF">${recordatorio ? `¿Te mandamos ${esc(producto)}?` : `¿Cómo venís de ${esc(producto)}?`}</h1>
      <p style="margin:0 0 8px;font-size:16px;line-height:1.55;color:#E6E3FF">${esc(bajada).replace(ultima, `<b>${ultima}</b>`)} ¿Te lo mandamos? Confirmalo con un toque y te olvidás.</p>
      <p style="margin:22px 0 4px">
        ${boton(link, 'Sí, mandame', '#DAFF00', '#06092B')}
        ${boton(link, 'Todavía tengo', 'transparent', '#FFFFFF', 'rgba(255,255,255,.6)')}
      </p>
      <p style="margin:14px 0 0;font-size:13px;color:#D6D1FF">Si los botones no funcionan, copiá este link: <a href="${link}" style="color:#DAFF00">${link}</a></p>
    </td></tr>
    <tr><td style="padding:18px 8px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;color:#959BCB;text-align:center">
      Smart Depot · Tu oficina nunca se queda sin insumos.<br>
      Si no querés recibir estos avisos, respondé este mail y te sacamos de la lista.
    </td></tr>
  </table>
</td></tr></table></body></html>`;
  return { asunto, texto, html };
}

// ---------- Envío ----------

/** Manda el mail desde Gmail (vía Apps Script). Devuelve { estado, detalle }; nunca tira error (un mail fallido no frena los avisos). */
export async function enviarEmail({ para, nombre, asunto, texto, html }) {
  const { scriptUrl, scriptClave, remitenteNombre, responderA } = config.email;
  if (!para || !EMAIL.test(para)) return { estado: 'sin_email' };
  if (!scriptUrl || !scriptClave) {
    console.log(`\n✉️  (mail automático desactivado) Para: ${para}\nAsunto: ${asunto}\n${texto}\n`);
    return { estado: 'desactivado' };
  }
  try {
    // Google responde con una redirección: fetch la sigue sola y trae la respuesta del script.
    const r = await fetch(scriptUrl, {
      method: 'POST',
      headers: { 'content-type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ clave: scriptClave, para, nombre, asunto, texto, html, remitenteNombre, responderA }),
      signal: AbortSignal.timeout(30_000),
    });
    const cuerpo = await r.text().catch(() => '');
    let res = null;
    try { res = JSON.parse(cuerpo); } catch { /* no es JSON: Google mostró una página de error o de permisos */ }
    if (r.ok && res?.ok) return { estado: 'enviado' };
    const motivo = res?.error
      ?? (r.ok ? 'el script no respondió bien (¿lo implementaste con acceso "Cualquier persona"?)' : `HTTP ${r.status}`);
    return { estado: 'error', detalle: `Gmail: ${motivo}`.slice(0, 290) };
  } catch (e) {
    return { estado: 'error', detalle: `No se pudo conectar con el script de Gmail: ${e.message}`.slice(0, 290) };
  }
}

/**
 * Avisa a un cliente que se le está por terminar un producto.
 * Email automático si tiene email; el WhatsApp queda listo en el panel para mandarlo a mano.
 */
export async function enviar({ cliente, email, telefono, producto, promedioDias, ultimaCompra, token, mensaje, recordatorio }) {
  const contenido = armarEmail({ cliente, producto, promedioDias, ultimaCompra, token, recordatorio });
  const resultado = await enviarEmail({ para: email, nombre: cliente, ...contenido });
  if (resultado.estado === 'error') console.error(`✉️  Falló el mail a ${cliente} (${email}): ${resultado.detalle}`);
  if (resultado.estado === 'enviado') console.log(`✉️  Mail enviado a ${cliente} (${email}): ${contenido.asunto}`);
  if (telefono) console.log(`📲 WhatsApp listo para mandar a ${cliente} desde el panel.`);
  return { email: resultado, mensaje };
}
