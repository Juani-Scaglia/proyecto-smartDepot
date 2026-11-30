// Utilidades de interfaz: formato, íconos, avisos emergentes y estados de carga.

export const $ = (sel, raiz = document) => raiz.querySelector(sel);
export const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

export const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const icono = (nombre) => `<svg aria-hidden="true"><use href="/img/iconos.svg#i-${nombre}"/></svg>`;

// ---------- Fechas ----------
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const hoyReal = () => new Date().toLocaleDateString('sv-SE');
/** '2026-11-19' → '19 nov' (agrega el año si no es el actual). */
export function fechaCorta(f) {
  if (!f) return '—';
  const [a, m, d] = f.split('-');
  const anio = a === hoyReal().slice(0, 4) ? '' : ` ${a.slice(2)}`;
  return `${Number(d)} ${MESES[Number(m) - 1]}${anio}`;
}
export const fechaLarga = (f) => (f ? f.split('-').reverse().join('/') : '—');
export const dias = (n) => `${n} ${Math.abs(n) === 1 ? 'día' : 'días'}`;
export function haceCuanto(iso) {
  if (!iso) return null;
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return 'recién';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  return h < 24 ? `hace ${h} h` : `hace ${Math.round(h / 24)} días`;
}
export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// ---------- Avisos emergentes ----------
const MAX_TOASTS = 3;

/**
 * Muestra un mensaje breve. Con `accion` agrega un botón (ej. Deshacer).
 * Se pausa mientras el mouse o el foco están encima, para dar tiempo a leer y actuar.
 */
export function toast(texto, { tipo = 'ok', accion, duracion = accion ? 8000 : 5000 } = {}) {
  const cont = $('#toasts');
  while (cont.children.length >= MAX_TOASTS) cont.firstElementChild.remove();

  const el = document.createElement('div');
  el.className = `toast toast--${tipo}`;
  el.setAttribute('role', tipo === 'error' ? 'alert' : 'status');
  el.innerHTML = `
    <span class="toast__icono">${icono(tipo === 'error' ? 'x' : 'check')}</span>
    <span class="toast__texto">${esc(texto)}</span>
    ${accion ? `<button class="toast__accion" type="button">${esc(accion.texto)}</button>` : ''}
    <button class="toast__cerrar" type="button" aria-label="Cerrar mensaje">${icono('x')}</button>`;
  cont.append(el);

  let restante = duracion, inicio, timer;
  const cerrar = () => { clearTimeout(timer); el.remove(); };
  const correr = () => { inicio = Date.now(); timer = setTimeout(cerrar, restante); };
  const pausar = () => { clearTimeout(timer); restante -= Date.now() - inicio; };
  el.addEventListener('mouseenter', pausar);
  el.addEventListener('mouseleave', correr);
  el.addEventListener('focusin', pausar);
  el.addEventListener('focusout', correr);
  el.querySelector('.toast__cerrar').onclick = cerrar;
  if (accion) {
    el.querySelector('.toast__accion').onclick = async () => { cerrar(); await accion.fn(); };
  }
  correr();
  return cerrar;
}

/** Marca un botón como ocupado mientras corre la promesa (evita doble clic). */
export async function ocupado(boton, fn) {
  if (!boton) return fn();
  if (boton.getAttribute('aria-busy') === 'true') return;
  boton.setAttribute('aria-busy', 'true');
  boton.disabled = true;
  try { return await fn(); } finally {
    boton.removeAttribute('aria-busy');
    boton.disabled = false;
  }
}

// ---------- Formularios ----------
export function limpiarErrores(form) {
  $$('[aria-invalid]', form).forEach((i) => i.removeAttribute('aria-invalid'));
  $$('.error-campo', form).forEach((e) => e.remove());
  $$('[aria-describedby]', form).forEach((i) => {
    const ids = i.getAttribute('aria-describedby').split(' ').filter((x) => !x.endsWith('-error')).join(' ');
    if (ids) i.setAttribute('aria-describedby', ids); else i.removeAttribute('aria-describedby');
  });
  const alerta = $('.alerta-form[role="alert"]', form);
  if (alerta) alerta.hidden = true;
}

/** Marca el campo con error, explica qué pasó y lleva el foco ahí. */
export function errorEnCampo(form, nombre, mensaje) {
  const input = nombre && form.elements[nombre];
  if (!input) {
    const alerta = $('.alerta-form[role="alert"]', form) ?? form.parentElement.querySelector('.alerta-form');
    if (alerta) { alerta.textContent = mensaje; alerta.hidden = false; }
    else toast(mensaje, { tipo: 'error' });
    return;
  }
  input.setAttribute('aria-invalid', 'true');
  const id = `${input.id}-error`;
  const msj = document.createElement('span');
  msj.className = 'error-campo';
  msj.id = id;
  msj.textContent = mensaje;
  input.closest('.campo').append(msj);
  input.setAttribute('aria-describedby', [input.getAttribute('aria-describedby'), id].filter(Boolean).join(' '));
  input.focus();
}
