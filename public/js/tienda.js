// Tienda pública: cualquiera ve las ofertas; para pedir hay que tener cuenta.
import { api, salir } from './api.js';
import { $, esc, icono, toast, ocupado, limpiarErrores, errorEnCampo } from './ui.js';
import { iniciarTema, iniciarBarra, seguirSecciones } from './comun.js';

const S = { ofertas: [], elegida: null, sesion: { rol: null } };

// ---------- Sesión: botones de la barra ----------
function pintarSesion() {
  const cont = $('#sesion-acciones');
  const { rol, nombre } = S.sesion;
  if (rol === 'cliente') {
    cont.innerHTML = `
      <button class="btn-icono" type="button" data-accion="salir" aria-label="Cerrar sesión" title="Cerrar sesión">${icono('salir')}</button>
      <a class="btn btn--lima" href="/mi-cuenta">${icono('usuario')} Mi cuenta</a>`;
    $('#hero-acciones').innerHTML = `
      <a class="btn btn--lima" href="#ofertas">Ver ofertas ${icono('flecha')}</a>
      <a class="btn btn--contorno-claro" href="/mi-cuenta">Hola, ${esc(nombre)} · Mis pedidos</a>`;
  } else if (rol === 'admin') {
    cont.innerHTML = `
      <button class="btn-icono" type="button" data-accion="salir" aria-label="Cerrar sesión" title="Cerrar sesión">${icono('salir')}</button>
      <a class="btn btn--lima" href="/panel">Ir al panel</a>`;
  }
}

// ---------- Ofertas ----------
function pintarPestanas() {
  $('#pestanas-ofertas').innerHTML = S.ofertas.map((o) => {
    const sel = o.id === S.elegida;
    return `<button type="button" role="tab" class="pestana" id="tab-of-${o.id}" aria-controls="panel-oferta"
      aria-selected="${sel}" tabindex="${sel ? 0 : -1}" data-accion="elegir" data-id="${o.id}">
      ${esc(o.nombre)} <small>−${o.descuento}%</small></button>`;
  }).join('');
}

function pintarOferta() {
  const o = S.ofertas.find((x) => x.id === S.elegida);
  const panel = $('#panel-oferta');
  if (!o) {
    panel.innerHTML = '<div class="vacio"><h3>Pronto vas a ver ofertas acá.</h3><p>Estamos armando los packs. Volvé en unos días.</p></div>';
    return;
  }
  panel.setAttribute('aria-labelledby', `tab-of-${o.id}`);
  panel.innerHTML = `
    <div class="oferta">
      <div>
        <div class="oferta__chips">
          ${o.destacado ? '<span class="chip chip--pide">Más vendido</span>' : ''}
          ${o.para ? `<span class="chip chip--neutro">Para: ${esc(o.para)}</span>` : ''}
        </div>
        <h3 class="oferta__titulo">Pack ${esc(o.nombre)}</h3>
        <ul class="checklist" aria-label="Qué incluye">
          ${o.items.map((i) => `<li>${icono('check')}<span>${esc(i)}</span></li>`).join('')}
        </ul>
        <div class="oferta__ahorro">
          <span class="oferta__pct">${o.descuento}%</span>
          <span>de ahorro vs. comprar por separado</span>
        </div>
        <div class="oferta__cta">
          <button class="btn btn--lima" type="button" data-accion="pedir" data-id="${o.id}">Lo quiero ${icono('flecha')}</button>
          <small>Precio a definir. Hoy te mostramos solo el ahorro.</small>
        </div>
      </div>
      <div class="oferta__visual" aria-hidden="true">
        <div class="oferta__visual-cab">${icono('caja')}<div><b>Pack ${esc(o.nombre)}</b><span>${o.items.length} productos</span></div></div>
        <span class="numeral">−${o.descuento}%</span>
      </div>
    </div>`;
}

function elegir(id) {
  S.elegida = id;
  pintarPestanas();
  pintarOferta();
}

// ---------- Pedir ----------
const dlg = $('#dlg-pedir');

function abrirPedido(id) {
  const o = S.ofertas.find((x) => x.id === id);
  if (!o) return;
  const cuerpo = $('#dlg-pedir-cuerpo');
  $('#dlg-pedir-titulo').textContent = `Pack ${o.nombre}`;
  const volver = encodeURIComponent(`/?pedir=${o.id}`);

  if (!S.sesion.rol) {
    $('#dlg-pedir-eyebrow').textContent = 'Para pedir necesitás una cuenta';
    cuerpo.innerHTML = `
      <p class="bajada" style="max-width:none">Creá tu cuenta gratis en un minuto. Así podés seguir tus pedidos y te avisamos antes de que te quedes sin insumos.</p>
      <div class="dialogo__pie">
        <a class="btn btn--contorno" href="/ingresar?volver=${volver}">Ya tengo cuenta</a>
        <a class="btn btn--lima" href="/ingresar?modo=registro&volver=${volver}">Crear cuenta ${icono('flecha')}</a>
      </div>`;
  } else if (S.sesion.rol === 'admin') {
    $('#dlg-pedir-eyebrow').textContent = 'Estás como administrador';
    cuerpo.innerHTML = `
      <p class="bajada" style="max-width:none">Los pedidos los hacen los clientes desde su cuenta. Desde el panel podés ver y entregar los pedidos que lleguen.</p>
      <div class="dialogo__pie">
        <button class="btn btn--contorno" type="button" data-cerrar>Cerrar</button>
        <a class="btn btn--lima" href="/panel#pedidos">Ir a pedidos ${icono('flecha')}</a>
      </div>`;
  } else {
    $('#dlg-pedir-eyebrow').textContent = 'Confirmá tu pedido';
    cuerpo.innerHTML = `
      <form id="f-pedir" novalidate>
        <div class="alerta-form" role="alert" hidden></div>
        <div class="resumen-pack"><b>Pack ${esc(o.nombre)}</b><span>−${o.descuento}%</span></div>
        <div class="campo">
          <label for="pe-cantidad">Cantidad de packs</label>
          <input class="input" id="pe-cantidad" name="cantidad" type="number" min="1" max="50" step="1" value="1" inputmode="numeric" required>
        </div>
        <div class="campo">
          <label for="pe-nota">Nota <span class="opcional">(opcional)</span></label>
          <textarea class="input textarea" id="pe-nota" name="nota" rows="3" maxlength="500" placeholder="Ej: entregar por la tarde, preguntar por Ana"></textarea>
        </div>
        <p class="ayuda-campo" style="margin-top:12px">No se cobra nada ahora: te contactamos para confirmar precio y entrega.</p>
        <div class="dialogo__pie">
          <button class="btn btn--contorno" type="button" data-cerrar>Cancelar</button>
          <button class="btn btn--lima" type="submit">Confirmar pedido ${icono('flecha')}</button>
        </div>
      </form>`;
    $('#f-pedir').addEventListener('submit', (ev) => enviarPedido(ev, o));
  }
  dlg.showModal();
  dlg.querySelector('input, a.btn--lima, .btn--lima')?.focus();
}

async function enviarPedido(ev, o) {
  ev.preventDefault();
  const f = ev.target;
  limpiarErrores(f);
  const cantidad = Number(f.cantidad.value);
  if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 50) return errorEnCampo(f, 'cantidad', 'Elegí entre 1 y 50 packs.');
  try {
    await ocupado(f.querySelector('[type=submit]'), () =>
      api('/api/mi/pedidos', { method: 'POST', body: { ofertaId: o.id, cantidad, nota: f.nota.value } }));
    $('#dlg-pedir-eyebrow').textContent = 'Pedido enviado';
    $('#dlg-pedir-cuerpo').innerHTML = `
      <div class="pedido-exito" role="status">
        <div class="icono-grande">${icono('check')}</div>
        <h3 style="font-size:1.4rem;font-weight:800;letter-spacing:-.03em">¡Listo! Recibimos tu pedido.</h3>
        <p class="bajada" style="margin:8px auto 0">Te contactamos para coordinar precio y entrega. Podés seguirlo desde tu cuenta.</p>
      </div>
      <div class="dialogo__pie" style="justify-content:center">
        <button class="btn btn--contorno" type="button" data-cerrar>Seguir mirando</button>
        <a class="btn btn--lima" href="/mi-cuenta">Ver mis pedidos ${icono('flecha')}</a>
      </div>`;
  } catch (e) {
    errorEnCampo(f, e.campo, e.message);
  }
}

// ---------- Eventos ----------
document.addEventListener('click', (ev) => {
  if (ev.target.closest('[data-cerrar]')) { ev.target.closest('dialog')?.close(); return; }
  if (ev.target instanceof HTMLDialogElement) { ev.target.close(); return; }
  const el = ev.target.closest('[data-accion]');
  if (!el) return;
  const { accion, id } = el.dataset;
  if (accion === 'elegir') elegir(Number(id));
  if (accion === 'pedir') abrirPedido(Number(id));
  if (accion === 'salir') salir();
});

$('#pestanas-ofertas').addEventListener('keydown', (ev) => {
  const ids = S.ofertas.map((o) => o.id);
  const i = ids.indexOf(S.elegida);
  const mapa = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: ids.length - 1 };
  if (!(ev.key in mapa)) return;
  ev.preventDefault();
  elegir(ids[(mapa[ev.key] + ids.length) % ids.length]);
  $(`#tab-of-${S.elegida}`).focus();
});

// ---------- Inicio ----------
iniciarTema($('#btn-tema'));
iniciarBarra();
seguirSecciones(['inicio', 'ofertas', 'como-funciona']);

(async () => {
  try {
    const [sesion, ofertas] = await Promise.all([api('/api/cuenta/yo'), api('/api/ofertas')]);
    Object.assign(S, { sesion, ofertas });
    pintarSesion();
    if (ofertas.length) {
      $('#max-descuento').textContent = `Hasta ${Math.max(...ofertas.map((o) => o.descuento))}%`;
    }
    const params = new URLSearchParams(location.search);
    const pedir = Number(params.get('pedir'));
    elegir(ofertas.some((o) => o.id === pedir) ? pedir : (ofertas.find((o) => o.destacado) ?? ofertas[0])?.id);
    // Volvió de iniciar sesión para pedir un pack: abrir directamente la confirmación.
    if (pedir && ofertas.some((o) => o.id === pedir)) {
      history.replaceState(null, '', location.pathname + '#ofertas');
      $('#ofertas').scrollIntoView();
      abrirPedido(pedir);
    }
  } catch (e) {
    toast(`No pudimos cargar las ofertas. ${e.message}`, { tipo: 'error' });
  }
})();
