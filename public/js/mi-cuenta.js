// "Mi cuenta": el cliente ve solo lo suyo (pedidos, consumo, avisos) y puede responder o cancelar.
import { api, salir } from './api.js';
import { $, esc, icono, toast, ocupado, fechaCorta, fechaLarga, plural } from './ui.js';
import { iniciarTema, iniciarBarra, seguirSecciones } from './comun.js';

let R = null; // resumen

const ESTADO_PEDIDO = {
  pendiente: ['pide', 'Pendiente', 'Te vamos a contactar para coordinar la entrega.'],
  entregado: ['ok', 'Entregado', 'Ya lo recibiste.'],
  cancelado: ['cerrado', 'Cancelado', 'Este pedido se canceló.'],
};
const SITUACION = {
  pide: ['pide', 'Te lo estamos preparando'], atrasado: ['atrasado', 'Ya deberías reponer'], por_avisar: ['por_avisar', 'Se te está por terminar'],
  avisado: ['avisado', 'Te preguntamos si querés reponer'], pospuesto: ['pospuesto', 'Nos dijiste que todavía tenés'],
  ok: ['ok', 'Tenés stock'], aprendiendo: ['aprendiendo', 'Aprendiendo tu ritmo'],
};

function pintar() {
  const { cuenta, pedidos, ritmo, avisos } = R;
  const pendientes = pedidos.filter((p) => p.estado === 'pendiente');
  const preguntas = avisos.filter((a) => a.estado === 'enviado');

  $('#hola').innerHTML = `Hola, ${esc(cuenta.nombre)}<span class="punto">.</span>`;
  $('#hola-texto').textContent = preguntas.length
    ? 'Por cómo venís comprando, creemos que se te está por terminar algo. ¿Te lo enviamos?'
    : pendientes.length
      ? `Tenés ${plural(pendientes.length, 'pedido', 'pedidos')} en curso. Te contactamos para coordinar la entrega.`
      : 'Desde acá seguís tus pedidos y ves cada cuánto comprás cada cosa.';

  $('#preguntas').innerHTML = preguntas.map((a) => `
    <div class="pregunta-aviso">
      <p>¿Te enviamos ${esc(a.producto)}?</p>
      <div>
        <button class="btn btn--lima btn--chico" type="button" data-accion="responder" data-id="${a.id}" data-respuesta="si">Sí, envíenme</button>
        <button class="btn btn--contorno-claro btn--chico" type="button" data-accion="responder" data-id="${a.id}" data-respuesta="no">Todavía tengo</button>
      </div>
    </div>`).join('');

  const seguidos = ritmo.filter((r) => r.promedioDias).length;
  $('#mis-stats').innerHTML = `
    <a class="tarjeta tarjeta--lima stat" href="#mis-pedidos">
      <span class="eyebrow">Pedidos en curso</span>
      <span class="stat__num">${pendientes.length}</span>
      <span class="stat__texto">${pendientes.length === 1 ? 'pedido pendiente de entrega' : 'pedidos pendientes de entrega'}</span>
      <span class="stat__pie"><span class="stat__nota">${plural(pedidos.length, 'pedido en total', 'pedidos en total')}</span><span class="flecha">${icono('flecha')}</span></span>
    </a>
    <a class="tarjeta stat" href="#mi-ritmo">
      <span class="eyebrow">Te cuidamos el stock</span>
      <span class="stat__num">${seguidos}</span>
      <span class="stat__texto">${seguidos === 1 ? 'producto con ritmo calculado' : 'productos con ritmo calculado'}</span>
      <span class="stat__pie"><span class="stat__nota">Te avisamos antes de que falte</span><span class="flecha">${icono('flecha')}</span></span>
    </a>`;

  $('#lista-pedidos').innerHTML = pedidos.length ? pedidos.map((p) => {
    const [chip, texto, detalle] = ESTADO_PEDIDO[p.estado];
    return `
      <article class="tarjeta mi-pedido">
        <span class="chip chip--${chip}" style="align-self:flex-start">${texto}</span>
        <h3>Pack ${esc(p.oferta_nombre)}${p.cantidad > 1 ? ` × ${p.cantidad}` : ''}</h3>
        <p>Pedido el ${fechaLarga(p.creado)}. ${detalle}</p>
        ${p.nota ? `<p><b>Tu nota:</b> ${esc(p.nota)}</p>` : ''}
        ${p.estado === 'pendiente' ? `<button class="btn btn--peligro btn--chico" type="button" data-accion="cancelar" data-id="${p.id}">Cancelar pedido</button>` : ''}
        ${p.estado === 'cancelado' ? `<button class="btn btn--contorno btn--chico" type="button" data-accion="reabrir" data-id="${p.id}">Volver a pedirlo</button>` : ''}
      </article>`;
  }).join('') : `
    <div class="tarjeta vacio" style="grid-column:1/-1">
      <h3>Todavía no hiciste pedidos.</h3>
      <p>Elegí un pack con descuento y te lo llevamos.</p>
      <a class="btn btn--lima" href="/#ofertas">Ver ofertas ${icono('flecha')}</a>
    </div>`;

  $('#lista-ritmo').innerHTML = ritmo.length ? ritmo.map((r) => {
    const [chip, texto] = SITUACION[r.situacion] ?? SITUACION.ok;
    const pct = r.progreso != null ? Math.min(r.progreso, 1) * 100 : 0;
    return `
      <article class="tarjeta ritmo ritmo--${r.situacion}">
        <div class="ritmo__cab">
          <div><h3>${esc(r.producto)}</h3></div>
          <span class="chip chip--${chip}">${texto}</span>
        </div>
        <div class="ritmo__frecuencia">${r.promedioDias
          ? `<b>${Math.round(r.promedioDias)}</b><span>días entre<br>compras</span>`
          : '<b>1</b><span>compra registrada.<br>Con una más aprendemos tu ritmo.</span>'}</div>
        ${r.promedioDias ? `
          <div class="ciclo">
            <div class="ciclo__barra" role="progressbar" aria-label="Cuánto te queda" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}"
              aria-valuetext="Día ${r.diasDesdeUltima} de aproximadamente ${Math.round(r.promedioDias)}"><span class="ciclo__relleno" style="width:${pct}%"></span></div>
            <div class="ciclo__leyenda"><span>Día ${r.diasDesdeUltima} de ~${Math.round(r.promedioDias)}</span></div>
          </div>` : ''}
        <dl>
          <div><dt>Última</dt><dd>${fechaCorta(r.ultimaCompra)}</dd></div>
          <div><dt>Compras</dt><dd>${r.compras}</dd></div>
          <div><dt>Se acaba</dt><dd>${r.proximaEstimada ? `~${fechaCorta(r.proximaEstimada)}` : '—'}</dd></div>
        </dl>
      </article>`;
  }).join('') : `
    <div class="tarjeta vacio" style="grid-column:1/-1">
      <h3>Todavía no tenemos datos de tu consumo.</h3>
      <p>Cuando recibas tus pedidos, acá vas a ver cada cuánto comprás cada cosa.</p>
    </div>`;

  $('#datos').innerHTML = `
    <div><dt>Nombre</dt><dd>${esc(cuenta.nombre)}</dd></div>
    <div><dt>Email</dt><dd>${esc(cuenta.email)}</dd></div>
    <div><dt>WhatsApp</dt><dd>${cuenta.telefono ? esc(cuenta.telefono) : 'Sin cargar'}</dd></div>`;
}

async function cargar() {
  document.body.classList.add('cargando');
  try {
    R = await api('/api/mi/resumen');
    pintar();
  } catch (e) {
    toast(`No pudimos cargar tu cuenta. ${e.message}`, { tipo: 'error', accion: { texto: 'Reintentar', fn: cargar } });
  } finally {
    document.body.classList.remove('cargando');
  }
}

document.addEventListener('click', async (ev) => {
  const el = ev.target.closest('[data-accion]');
  if (!el) return;
  const { accion, id, respuesta } = el.dataset;
  try {
    if (accion === 'salir') return salir();
    if (accion === 'responder') {
      const a = R.avisos.find((x) => x.id === Number(id));
      await ocupado(el, () => api(`/api/mi/avisos/${id}/respuesta`, { method: 'POST', body: { respuesta } }));
      toast(respuesta === 'si' ? `¡Listo! Te preparamos ${a.producto}. Te contactamos para coordinar.` : 'Gracias por avisar. Te volvemos a consultar en unos días.');
      await cargar();
    }
    if (accion === 'cancelar' || accion === 'reabrir') {
      const p = R.pedidos.find((x) => x.id === Number(id));
      const contrario = accion === 'cancelar' ? 'reabrir' : 'cancelar';
      await ocupado(el, () => api(`/api/mi/pedidos/${id}/${accion}`, { method: 'POST' }));
      await cargar();
      toast(accion === 'cancelar' ? `Cancelaste el pedido del Pack ${p.oferta_nombre}.` : `Volviste a pedir el Pack ${p.oferta_nombre}.`, {
        accion: { texto: 'Deshacer', fn: async () => {
          try { await api(`/api/mi/pedidos/${id}/${contrario}`, { method: 'POST' }); await cargar(); toast('Listo, lo deshicimos.'); }
          catch (e) { toast(e.message, { tipo: 'error' }); }
        } },
      });
    }
  } catch (e) {
    toast(e.message, { tipo: 'error' });
    cargar();
  }
});

iniciarTema($('#btn-tema'));
iniciarBarra();
seguirSecciones(['resumen', 'mis-pedidos', 'mi-ritmo']);
cargar();
