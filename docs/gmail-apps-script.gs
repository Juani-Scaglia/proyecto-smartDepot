// Smart Depot · Envío de mails desde tu Gmail.
// Pegá este código en https://script.google.com (Proyecto nuevo), cambiá CLAVE y seguí docs/DESPLIEGUE.md (paso 5).
// La web le pasa el mail a este script por HTTPS y el script lo manda desde tu cuenta de Gmail.

const CLAVE = 'PEGÁ_ACÁ_TU_GMAIL_CLAVE';   // la misma que pongas en GMAIL_CLAVE (Render y .env)

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (CLAVE.indexOf('PEGÁ') === 0 || d.clave !== CLAVE) return responder({ ok: false, error: 'Clave incorrecta' });
    if (!d.para) return responder({ ok: false, error: 'Falta el destinatario' });

    const opciones = { to: d.para, subject: d.asunto, body: d.texto, htmlBody: d.html, name: d.remitenteNombre || 'Smart Depot' };
    if (d.responderA) opciones.replyTo = d.responderA;
    MailApp.sendEmail(opciones);

    return responder({ ok: true, quedanHoy: MailApp.getRemainingDailyQuota() });
  } catch (err) {
    return responder({ ok: false, error: String((err && err.message) || err) });
  }
}

// Abrir la URL del script en el navegador muestra si está andando y cuántos mails quedan hoy.
function doGet() {
  return responder({ ok: true, servicio: 'Smart Depot · mails', quedanHoy: MailApp.getRemainingDailyQuota() });
}

// Ejecutá esta función una vez desde el editor (botón ▶ Ejecutar) para darle permiso de mandar mails.
// Te llega un mail de prueba a vos.
function probar() {
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Smart Depot · prueba', 'Si te llegó este mail, el script ya puede mandar avisos.');
}

function responder(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
