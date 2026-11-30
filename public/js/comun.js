// Comportamientos compartidos por la tienda, el inicio de sesión y "Mi cuenta".
import { $, icono } from './ui.js';

// ---------- Tema claro / oscuro ----------
const temaActual = () => document.documentElement.dataset.theme ?? 'dark';

export function iniciarTema(boton) {
  if (!boton) return;
  const pintar = () => {
    const oscuro = temaActual() === 'dark';
    boton.setAttribute('aria-label', oscuro ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro');
    boton.innerHTML = icono(oscuro ? 'sol' : 'luna');
  };
  boton.addEventListener('click', () => {
    const nuevo = temaActual() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = nuevo;
    try { localStorage.setItem('tema', nuevo); } catch { /* sin almacenamiento */ }
    pintar();
  });
  pintar();
}

// ---------- Barra superior ----------
export function iniciarBarra() {
  const barra = $('#topbar');
  if (barra) addEventListener('scroll', () => barra.classList.toggle('con-borde', scrollY > 8), { passive: true });
}

/** Resalta en el menú la sección visible. */
export function seguirSecciones(ids) {
  const enlaces = [...document.querySelectorAll('.nav-pildora a[href^="#"]')];
  if (!enlaces.length) return;
  const obs = new IntersectionObserver((entradas) => {
    for (const e of entradas) {
      if (!e.isIntersecting) continue;
      enlaces.forEach((a) => a.setAttribute('aria-current', String(a.getAttribute('href') === `#${e.target.id}`)));
    }
  }, { rootMargin: '-40% 0px -55% 0px' });
  ids.forEach((id) => { const el = document.getElementById(id); if (el) obs.observe(el); });
}
