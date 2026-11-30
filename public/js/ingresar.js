// Inicio de sesión y registro.
import { api } from './api.js';
import { $, $$, icono, ocupado, limpiarErrores, errorEnCampo } from './ui.js';
import { iniciarTema } from './comun.js';

const params = new URLSearchParams(location.search);
// Solo se permite volver a páginas de este mismo sitio.
const volver = /^\/(?![/\\])/.test(params.get('volver') ?? '') ? params.get('volver') : null;

// ---------- Cambiar entre "Ingresar" y "Crear cuenta" ----------
function modo(m, { foco = true } = {}) {
  const registro = m === 'registro';
  $('#f-ingresar').hidden = registro;
  $('#f-registro').hidden = !registro;
  for (const b of $$('.segmentado button')) {
    const activo = b.dataset.modo === m;
    b.setAttribute('aria-selected', String(activo));
    b.tabIndex = activo ? 0 : -1;
  }
  document.title = `${registro ? 'Crear cuenta' : 'Ingresar'} · Smart Depot`;
  const url = new URL(location.href);
  url.searchParams.set('modo', m);
  history.replaceState(null, '', url);
  if (foco) (registro ? $('#re-nombre') : $('#in-usuario')).focus();
}

document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-modo]');
  if (b) modo(b.dataset.modo);

  // Mostrar / ocultar contraseña
  const ver = ev.target.closest('[data-ver]');
  if (ver) {
    const input = document.getElementById(ver.dataset.ver);
    const mostrar = input.type === 'password';
    input.type = mostrar ? 'text' : 'password';
    ver.setAttribute('aria-pressed', String(mostrar));
    ver.setAttribute('aria-label', mostrar ? 'Ocultar contraseña' : 'Mostrar contraseña');
    ver.innerHTML = icono(mostrar ? 'ojo-no' : 'ojo');
    input.focus();
  }
});

$('.segmentado').addEventListener('keydown', (ev) => {
  if (!['ArrowLeft', 'ArrowRight'].includes(ev.key)) return;
  ev.preventDefault();
  const siguiente = $('#f-ingresar').hidden ? 'ingresar' : 'registro';
  modo(siguiente, { foco: false });
  $(`#tab-${siguiente}`).focus();
});

// ---------- Medidor de contraseña ----------
$('#re-clave').addEventListener('input', (ev) => {
  const c = ev.target.value;
  const puntos = [c.length >= 8, /[a-zA-Z]/.test(c) && /\d/.test(c), c.length >= 12, /[^a-zA-Z0-9]/.test(c) || /[A-Z]/.test(c) && /[a-z]/.test(c)]
    .filter(Boolean).length;
  $('#medidor').dataset.nivel = c ? Math.max(1, puntos) : 0;
});

// ---------- Enviar ----------
const ir = (destino) => { location.href = volver ?? destino; };

$('#f-ingresar').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = ev.target;
  limpiarErrores(f);
  const usuario = f.usuario.value.trim();
  if (!usuario) return errorEnCampo(f, 'usuario', 'Escribí tu email.');
  if (!f.clave.value) return errorEnCampo(f, 'clave', 'Escribí tu contraseña.');
  try {
    const r = await ocupado(f.querySelector('[type=submit]'), () =>
      api('/api/cuenta/ingresar', { method: 'POST', body: { usuario, clave: f.clave.value }, irAlLoginSi401: false }));
    ir(r.destino);
  } catch (e) {
    // Por seguridad no se dice si falló el usuario o la contraseña.
    errorEnCampo(f, e.campo, e.message);
    if (!e.campo) { f.clave.value = ''; f.clave.focus(); }
  }
});

$('#f-registro').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = ev.target;
  limpiarErrores(f);
  const datos = Object.fromEntries(new FormData(f));
  if (!datos.nombre.trim()) return errorEnCampo(f, 'nombre', 'Escribí tu nombre o el de tu negocio.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(datos.email.trim())) return errorEnCampo(f, 'email', 'Escribí un email válido, por ejemplo nombre@gmail.com.');
  if (datos.telefono && !/^\d{8,15}$/.test(datos.telefono.replace(/[\s()+-]/g, ''))) {
    return errorEnCampo(f, 'telefono', 'Solo números, con código de país y área. Ej: 5491122334455');
  }
  if (datos.clave.length < 8) return errorEnCampo(f, 'clave', 'La contraseña tiene que tener al menos 8 caracteres.');
  try {
    const r = await ocupado(f.querySelector('[type=submit]'), () =>
      api('/api/cuenta/registro', { method: 'POST', body: datos, irAlLoginSi401: false }));
    ir(r.destino);
  } catch (e) {
    errorEnCampo(f, e.campo, e.message);
  }
});

// ---------- Inicio ----------
iniciarTema($('#btn-tema'));
if (volver?.includes('pedir=')) {
  $('#contexto').hidden = false;
  $('#contexto').textContent = 'Para hacer tu pedido, ingresá o creá tu cuenta. Después volvés directo a confirmarlo.';
} else if (volver?.startsWith('/panel')) {
  $('#contexto').hidden = false;
  $('#contexto').textContent = 'El panel es solo para administradores. Ingresá con tu usuario de admin.';
  $('label[for="in-usuario"]').textContent = 'Usuario o email';
}
modo(params.get('modo') === 'registro' ? 'registro' : 'ingresar', { foco: !matchMedia('(pointer: coarse)').matches });
