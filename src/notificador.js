// Envío de avisos.
//   · Email: AUTOMÁTICO, por la API de Brevo (gratis hasta 300 mails/día). Sin configurar, se muestra en consola.
//   · WhatsApp: MANUAL. El panel arma el link wa.me con el mensaje listo y se manda con un toque (gratis).
import { config } from './config.js';

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fechaLegible = (f) => (f ? f.split('-').reverse().join('/') : '');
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
  const asunto = recordatorio ? `¿Ya te enviamos ${producto}? Te volvemos a preguntar` : `¿Te enviamos ${producto}?`;
  const dias = Math.round(promedioDias);
  const texto = [
    `Hola ${cliente}!`,
    '',
    `Vimos que nos comprás ${producto} más o menos cada ${dias} días y tu última compra fue el ${fechaLegible(ultimaCompra)}.`,
    '¿Te estás por quedar sin? ¿Querés que te enviemos?',
    '',
    `Respondé acá (un toque): ${link}`,
    '',
    'Smart Depot · Tu oficina nunca se queda sin insumos.',
    'Si no querés recibir estos avisos, respondé este mail y te sacamos de la lista.',
  ].join('\n');

  // HTML con tablas y estilos en línea: es lo que mejor se ve en Gmail, Outlook y celulares.
  const boton = (href, txt, fondo, color, borde = fondo) =>
    `<a href="${href}" style="display:inline-block;padding:14px 26px;margin:6px 8px 6px 0;border-radius:999px;background:${fondo};color:${color};border:2px solid ${borde};font-weight:700;font-size:16px;text-decoration:none;font-family:Arial,Helvetica,sans-serif">${txt}</a>`;
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(asunto)}</title></head>
<body style="margin:0;padding:0;background:#03082A">
<span style="display:none;max-height:0;overflow:hidden">Por cómo venís comprando, se te debe estar por terminar ${esc(producto)}.</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#03082A;padding:28px 12px"><tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
    <tr><td style="padding:0 6px 16px;font-family:Arial,Helvetica,sans-serif;font-size:18px;font-weight:700;color:#FFFFFF">$ Smart Depot</td></tr>
    <tr><td style="background:#6527F9;border-radius:24px;padding:32px 28px;font-family:Arial,Helvetica,sans-serif;color:#FFFFFF">
      <p style="margin:0 0 14px;font-size:12px;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:#DAFF00">Reposición · ${esc(producto)}</p>
      <h1 style="margin:0 0 16px;font-size:30px;line-height:1.1;font-weight:800;color:#FFFFFF">Hola ${esc(cliente)}, ¿te enviamos ${esc(producto)}?</h1>
      <p style="margin:0 0 8px;font-size:16px;line-height:1.55;color:#E6E3FF">Nos comprás ${esc(producto)} más o menos cada <b>${dias} días</b> y tu última compra fue el <b>${fechaLegible(ultimaCompra)}</b>. Por eso creemos que se te está por terminar.</p>
      <p style="margin:22px 0 4px">
        ${boton(link, 'Sí, envíenme', '#DAFF00', '#06092B')}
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

/** Manda el mail por Brevo. Devuelve { estado, detalle }; nunca tira error (un mail fallido no frena los avisos). */
export async function enviarEmail({ para, nombre, asunto, texto, html }) {
  const { brevoClave, remitente, remitenteNombre, responderA } = config.email;
  if (!para || !EMAIL.test(para)) return { estado: 'sin_email' };
  if (!brevoClave || !remitente) {
    console.log(`\n✉️  (mail automático desactivado) Para: ${para}\nAsunto: ${asunto}\n${texto}\n`);
    return { estado: 'desactivado' };
  }
  try {
    const r = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': brevoClave, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { email: remitente, name: remitenteNombre },
        to: [{ email: para, name: nombre }],
        ...(responderA && { replyTo: { email: responderA } }),
        subject: asunto,
        htmlContent: html,
        textContent: texto,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (r.ok) return { estado: 'enviado' };
    const cuerpo = await r.text().catch(() => '');
    let motivo = cuerpo;
    try { motivo = JSON.parse(cuerpo).message ?? cuerpo; } catch { /* texto plano */ }
    return { estado: 'error', detalle: `Brevo ${r.status}: ${motivo}`.slice(0, 290) };
  } catch (e) {
    return { estado: 'error', detalle: `No se pudo conectar con Brevo: ${e.message}`.slice(0, 290) };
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
