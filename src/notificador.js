// Punto único de envío de avisos.
//
// Hoy imprime el mensaje en consola y el panel ofrece un botón de WhatsApp
// con el texto ya armado (wa.me). Para que salga solo, conectá acá tu canal:
// WhatsApp Business API, Twilio, email (nodemailer), etc.

export async function enviar({ cliente, telefono, email, mensaje }) {
  const destino = [telefono, email].filter(Boolean).join(' / ') || 'sin contacto cargado';
  console.log(`\n📨 Aviso para ${cliente} (${destino}):\n${mensaje}\n`);
  return { canal: 'manual' };
}

/** Link de WhatsApp con el mensaje precargado (para mandarlo con un clic). */
export function linkWhatsApp(telefono, mensaje) {
  if (!telefono) return null;
  const numero = telefono.replace(/\D/g, '');
  return numero ? `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}` : null;
}
