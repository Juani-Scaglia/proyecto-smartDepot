// Página que abre el cliente desde el link del aviso. Usa los mismos tokens visuales que el panel.

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fecha = (f) => f.split('-').reverse().join('/');

const LOGO = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M16 5.2A5 5 0 0 0 12.2 3.5C9.6 3.5 8 5.1 8 7c0 4.6 9 3.4 9 9.2 0 2.5-2 4.3-4.9 4.3a5.6 5.6 0 0 1-4.6-2.3M12 1.5v3m0 15v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;

function plantilla(titulo, cuerpo) {
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(titulo)} · Smart Depot</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/css/tokens.css">
<style>
  body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px 16px;background:var(--bg);color:var(--texto);font-family:var(--fuente)}
  main{width:100%;max-width:440px}
  .marca{display:flex;align-items:center;gap:8px;font-weight:700;font-size:1.05rem;margin:0 0 20px 4px;color:var(--texto)}
  .tarjeta{position:relative;overflow:hidden;background:var(--violeta);color:#fff;border-radius:var(--radio-xl);padding:32px 28px 36px}
  .eyebrow{margin:0 0 14px;font-size:.72rem;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:var(--lima)}
  h1{margin:0 0 14px;font-size:clamp(2rem,8vw,2.6rem);line-height:1;letter-spacing:-.045em;font-weight:800}
  p{margin:0 0 8px;line-height:1.55;color:#E6E3FF}
  .acciones{display:grid;gap:10px;margin-top:24px}
  button{font:inherit;font-weight:700;font-size:1rem;border-radius:999px;padding:16px 20px;cursor:pointer;border:2px solid transparent;min-height:52px}
  .si{background:var(--lima);color:var(--tinta-lima)}
  .no{background:transparent;color:#fff;border-color:rgba(255,255,255,.55)}
  button:focus-visible{outline:3px solid #fff;outline-offset:3px}
  .nota{font-size:.85rem;color:#D6D1FF;margin-top:18px}
  .cambiar{background:none;border:0;color:#fff;text-decoration:underline;padding:8px 0;min-height:auto;font-weight:600;font-size:.9rem}
  .num{position:absolute;right:-6px;bottom:-34px;font-size:9rem;font-weight:300;line-height:1;color:var(--lima);opacity:.9;pointer-events:none;letter-spacing:-.06em}
  .pie{color:var(--texto-3);font-size:.8rem;text-align:center;margin-top:18px}
</style>
</head>
<body><main>
  <div class="marca">${LOGO} Smart Depot</div>
  ${cuerpo}
  <p class="pie">Este link es personal. Si no esperabas este mensaje, podés ignorarlo.</p>
</main></body></html>`;
}

export function paginaPregunta(a) {
  if (a.estado === 'cerrado') return paginaCerrado();
  const yaPidio = a.estado === 'pide';
  return plantilla('¿Te mandamos?', `
  <section class="tarjeta" aria-labelledby="t">
    <p class="eyebrow">Reposición · ${esc(a.producto)}</p>
    <h1 id="t">¿Te mandamos ${esc(a.producto)}?</h1>
    <p>¡Hola ${esc(a.cliente)}! La última vez llevaste el ${fecha(a.ciclo)} y, por cómo lo venís usando, ya te debe estar quedando poco.</p>
    ${yaPidio ? '<p class="nota"><b>Ya nos pediste el envío.</b> Si cambiaste de idea, elegí otra opción.</p>' : ''}
    <form method="post" class="acciones">
      <button class="si" name="r" value="si">Sí, mandame</button>
      <button class="no" name="r" value="no">Todavía tengo</button>
    </form>
  </section>`);
}

export function paginaRespondida(a) {
  if (a.estado === 'cerrado') return paginaCerrado();
  const si = a.estado === 'pide';
  return plantilla('¡Listo!', `
  <section class="tarjeta" aria-labelledby="t" role="status">
    <p class="eyebrow">Respuesta recibida</p>
    <h1 id="t">${si ? '¡Listo! Ya te lo preparamos.' : '¡Dale, gracias por avisar!'}</h1>
    <p>${si
      ? `Te mandamos <b>${esc(a.producto)}</b>. Te escribimos en un rato para coordinar la entrega.`
      : 'Te vuelvo a preguntar en unos días. No tenés que hacer nada más.'}</p>
    <form method="get"><button class="cambiar">Me equivoqué, cambiar respuesta</button></form>
    <span class="num" aria-hidden="true">${si ? '✓' : '··'}</span>
  </section>`);
}

export function paginaCerrado() {
  return plantilla('Pedido resuelto', `
  <section class="tarjeta" aria-labelledby="t">
    <p class="eyebrow">Todo en orden</p>
    <h1 id="t">Este pedido ya está resuelto.</h1>
    <p>Ya registramos tu compra. Cuando se acerque la próxima, te volvemos a escribir.</p>
  </section>`);
}

export function paginaInvalida() {
  return plantilla('Link inválido', `
  <section class="tarjeta" aria-labelledby="t">
    <p class="eyebrow">Ups</p>
    <h1 id="t">Este link no funciona.</h1>
    <p>Puede que esté incompleto o haya vencido. Escribinos y lo resolvemos.</p>
  </section>`);
}
