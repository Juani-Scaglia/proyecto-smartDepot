// Controlador del panel: estado, carga de datos, eventos y atajos.
import { api, salir } from './api.js';
import { $, $$, toast, ocupado, limpiarErrores, errorEnCampo, hoyReal, fechaCorta, fechaLarga, haceCuanto, plural, icono } from './ui.js';
import * as V from './vistas.js';

// ---------- Estado ----------
const S = {
  estado: [], avisos: [], compras: [], clientes: [], productos: [], sistema: null, pedidos: [], ofertas: [],
  hoy: null,            // fecha simulada ('YYYY-MM-DD') o null
  pestana: 'pide',
  pestanaPedidos: 'pendiente',
  filtro: 'todos',
  busqueda: '',
  comprasVisibles: 25,
  cargado: false,
};
const hoy = () => S.hoy ?? hoyReal();
const conHoy = (ruta) => (S.hoy ? `${ruta}${ruta.includes('?') ? '&' : '?'}hoy=${S.hoy}` : ruta);

const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } };
const leer = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };

// ---------- Carga ----------
let cargando = 0;
async function cargar({ silencioso = false } = {}) {
  if (!silencioso) document.body.classList.add('cargando');
  cargando++;
  try {
    const [estado, avisos, compras, clientes, productos, sistema, pedidos, ofertas] = await Promise.all([
      api(conHoy('/api/estado')), api('/api/avisos'), api('/api/compras'),
      api('/api/clientes'), api('/api/productos'), api('/api/sistema'),
      api('/api/admin/pedidos'), api('/api/admin/ofertas'),
    ]);
    Object.assign(S, { estado, avisos, compras, clientes, productos, sistema, pedidos, ofertas, cargado: true });
    // Si la pestaña elegida está vacía y hay pedidos esperando en otra, mostrar la más urgente.
    if (!silencioso && !S.pestanaElegida) {
      S.pestana = V.PESTANAS.find((p) => avisos.some((a) => a.estado === p.id))?.id ?? 'pide';
    }
    render();
  } catch (e) {
    if (!silencioso) toast(`No pudimos cargar los datos. ${e.message}`, { tipo: 'error', accion: { texto: 'Reintentar', fn: () => cargar() } });
  } finally {
    if (--cargando === 0) document.body.classList.remove('cargando');
  }
}

// ---------- Render ----------
function render() {
  const h = V.hero(S);
  $('#hero-titulo').innerHTML = h.titulo;
  $('#hero-texto').textContent = h.texto;
  $('#hero-acciones').innerHTML = h.acciones;
  $('#hero-eyebrow').textContent = `Panel de reposición · ${S.hoy ? 'simulando ' : ''}${fechaLarga(hoy())}`;

  const sim = $('#simulando');
  sim.hidden = !S.hoy;
  if (S.hoy) {
    sim.innerHTML = `<span>Estás viendo el panel como si hoy fuera el <b>${fechaLarga(S.hoy)}</b>. Las compras y avisos nuevos usan esa fecha.</span>
      <button type="button" data-accion="volver-hoy">Volver a hoy</button>`;
  }

  $('#stats').innerHTML = V.stats(S);
  renderPedidos();
  renderAvisos();
  renderRitmo();
  $('#grilla-ofertas').innerHTML = V.grillaOfertas(S);
  $('#tabla-compras').innerHTML = V.tablaCompras(S);
  $('#lista-clientes').innerHTML = V.listaClientes(S);
  $('#lista-productos').innerHTML = V.listaProductos(S);

  const pendientes = S.pedidos.filter((p) => p.estado === 'pendiente').length;
  const navPed = $('#nav-pedidos');
  navPed.hidden = !pendientes;
  navPed.textContent = pendientes;
  navPed.setAttribute('aria-label', `${plural(pendientes, 'pedido', 'pedidos')} para entregar`);

  const pide = V.contar(S.estado, 'pide');
  const navCont = $('#nav-contador');
  navCont.hidden = !pide;
  navCont.textContent = pide;
  navCont.setAttribute('aria-label', `${plural(pide, 'pedido', 'pedidos')} para preparar`);

  const cfg = S.sistema.config;
  $('#umbral-txt').textContent = `${Math.round(cfg.umbral * 100)}%`;
  $('#ayuda-paso3').textContent = `Al ${Math.round(cfg.umbral * 100)}% del ciclo le llega un link: “Sí, envíenme” o “Todavía tengo”.`;
  $('#pie-config').innerHTML = `
    <li>Aviso al ${Math.round(cfg.umbral * 100)}% del ciclo</li>
    <li>Si dice “todavía tengo”, repregunta a los ${plural(cfg.posponerDias, 'día', 'días')}</li>
    <li>Máximo ${plural(cfg.maxIntentos, 'aviso', 'avisos')} por ciclo</li>
    <li>Revisión automática cada ${cfg.revisarCadaMin} min</li>
    <li>Mail automático: ${cfg.emailAutomatico ? 'activado' : 'desactivado (falta configurar Brevo)'} · WhatsApp: con un toque</li>`;
  const r = S.sistema.ultimaRevision;
  $('#pie-revision').textContent = r
    ? `Última revisión ${haceCuanto(r.en)}: ${r.enviados ? plural(r.enviados, 'aviso enviado', 'avisos enviados') : 'sin avisos nuevos'}.`
    : 'Todavía no se hizo ninguna revisión desde que arrancó el servidor.';

  actualizarContextoCompra();
}

function renderPedidos() {
  $('#pestanas-pedidos').innerHTML = V.pestanasPedidos(S);
  const panel = $('#panel-pedidos');
  panel.setAttribute('aria-labelledby', `tabp-${S.pestanaPedidos}`);
  panel.innerHTML = V.panelPedidos(S);
}

function renderAvisos() {
  $('#pestanas').innerHTML = V.pestanas(S);
  const panel = $('#panel-avisos');
  panel.setAttribute('aria-labelledby', `tab-${S.pestana}`);
  panel.innerHTML = V.panelAvisos(S);
}

function renderRitmo() {
  $('#filtros').innerHTML = V.filtros(S);
  $('#grilla-ritmo').innerHTML = V.grillaRitmo(S);
}

// ---------- Acciones con "deshacer" ----------
async function hacer(fn, mensaje, deshacer) {
  await fn();
  await cargar({ silencioso: true });
  toast(mensaje, deshacer && {
    accion: {
      texto: 'Deshacer',
      fn: async () => {
        try { await deshacer(); await cargar({ silencioso: true }); toast('Listo, lo deshicimos.'); }
        catch (e) { toast(e.message, { tipo: 'error' }); }
      },
    },
  });
}

const RESPUESTA_PREVIA = { enviado: 'sin_respuesta', pide: 'si', pospuesto: 'no' };

const acciones = {
  async revisar(_, boton) {
    boton = boton ?? $('#btn-revisar');
    await ocupado(boton, async () => {
      const r = await api(conHoy('/api/revisar'), { method: 'POST' });
      await cargar({ silencioso: true });
      if (r.enviados.length) {
        const nombres = r.enviados.map((x) => `${x.cliente} (${x.producto})`).join(', ');
        toast(`Enviamos ${plural(r.enviados.length, 'aviso', 'avisos')}: ${nombres}.`);
        S.pestana = 'enviado'; S.pestanaElegida = true; renderAvisos();
      } else {
        toast('No hay avisos para enviar ahora. Nadie llegó todavía al momento de avisar.');
      }
    });
  },

  'nueva-compra'(d) { abrirCompra({ clienteId: d.cliente, productoId: d.producto }); },

  entregar(d) {
    const a = S.avisos.find((x) => x.id === Number(d.id));
    abrirCompra({ clienteId: a.cliente_id, productoId: a.producto_id, avisoId: a.id });
  },

  async responder(d, boton) {
    const a = S.avisos.find((x) => x.id === Number(d.id));
    const textos = {
      si: `${a.cliente} quiere que le envíes ${a.producto}.`,
      no: `${a.cliente} todavía tiene ${a.producto}. Le volvemos a preguntar en ${plural(S.sistema.config.posponerDias, 'día', 'días')}.`,
      sin_respuesta: `Quitamos la respuesta de ${a.cliente}. Vuelve a “Esperando respuesta”.`,
    };
    await ocupado(boton, () => hacer(
      async () => {
        const r = await api(conHoy(`/api/avisos/${a.id}/respuesta`), { method: 'POST', body: { respuesta: d.respuesta } });
        d.previa = RESPUESTA_PREVIA[r.estadoAnterior];
      },
      textos[d.respuesta],
      () => api(conHoy(`/api/avisos/${a.id}/respuesta`), { method: 'POST', body: { respuesta: d.previa } }),
    ));
  },

  async 'copiar-link'(d) {
    const link = `${location.origin}/r/${d.token}`;
    try { await navigator.clipboard.writeText(link); toast('Link copiado. Pegalo en el chat o mail del cliente.'); }
    catch { toast(`No pudimos copiarlo automáticamente. El link es: ${link}`, { duracion: 15000 }); }
  },

  async 'borrar-compra'(d, boton) {
    const c = S.compras.find((x) => x.id === Number(d.id));
    await ocupado(boton, () => hacer(
      () => api(`/api/compras/${c.id}`, { method: 'DELETE' }),
      `Borramos la compra de ${c.cliente} (${c.producto}, ${fechaCorta(c.fecha)}).`,
      () => api(`/api/compras/${c.id}/restaurar`, { method: 'POST' }),
    ));
  },

  async 'borrar-cliente'(d, boton) {
    const c = S.clientes.find((x) => x.id === Number(d.id));
    await ocupado(boton, () => hacer(
      () => api(`/api/clientes/${c.id}`, { method: 'DELETE' }),
      `Quitamos a ${c.nombre}.`,
      () => api('/api/clientes', { method: 'POST', body: { nombre: c.nombre, telefono: c.telefono, email: c.email } }),
    ));
  },

  async 'borrar-producto'(d, boton) {
    const p = S.productos.find((x) => x.id === Number(d.id));
    await ocupado(boton, () => hacer(
      () => api(`/api/productos/${p.id}`, { method: 'DELETE' }),
      `Quitamos “${p.nombre}”.`,
      () => api('/api/productos', { method: 'POST', body: { nombre: p.nombre } }),
    ));
  },

  pestana(d) { elegirPestana(d.pestana); },

  'ir-pestana'(d) {
    elegirPestana(d.pestana);
    $('#avisos').scrollIntoView();
    $(`#tab-${d.pestana}`).focus({ preventScroll: true });
  },

  filtro(d) { S.filtro = d.filtro; renderRitmo(); },

  'ir-filtro'(d) {
    S.filtro = d.filtro; renderRitmo();
    $('#clientes').scrollIntoView();
  },

  'limpiar-filtros'() {
    S.filtro = 'todos'; S.busqueda = ''; $('#buscar').value = ''; renderRitmo();
  },

  'mas-compras'() { S.comprasVisibles += 25; $('#tabla-compras').innerHTML = V.tablaCompras(S); },

  'volver-hoy'() { simular(null); },

  // ----- Pedidos de la tienda -----
  'pestana-pedido'(d) { S.pestanaPedidos = d.pestana; renderPedidos(); },

  'ir-pedidos'() {
    S.pestanaPedidos = 'pendiente'; renderPedidos();
    $('#pedidos').scrollIntoView();
    $('#tabp-pendiente').focus({ preventScroll: true });
  },

  async 'entregar-pedido'(d, boton) {
    const p = S.pedidos.find((x) => x.id === Number(d.id));
    await ocupado(boton, () => hacer(
      () => api(conHoy(`/api/admin/pedidos/${p.id}/entregar`), { method: 'POST' }),
      `Entregado: Pack ${p.oferta_nombre} a ${p.cliente}. Quedó registrado como compra.`,
      () => api(`/api/admin/pedidos/${p.id}/deshacer-entrega`, { method: 'POST' }),
    ));
  },

  async 'cancelar-pedido'(d, boton) {
    const p = S.pedidos.find((x) => x.id === Number(d.id));
    await ocupado(boton, () => hacer(
      () => api(`/api/admin/pedidos/${p.id}/cancelar`, { method: 'POST' }),
      `Cancelaste el pedido de ${p.cliente} (Pack ${p.oferta_nombre}).`,
      () => api(`/api/admin/pedidos/${p.id}/reabrir`, { method: 'POST' }),
    ));
  },

  async 'reabrir-pedido'(d, boton) {
    const p = S.pedidos.find((x) => x.id === Number(d.id));
    await ocupado(boton, () => hacer(
      () => api(`/api/admin/pedidos/${p.id}/reabrir`, { method: 'POST' }),
      `El pedido de ${p.cliente} volvió a “Para entregar”.`,
      () => api(`/api/admin/pedidos/${p.id}/cancelar`, { method: 'POST' }),
    ));
  },

  // ----- Ofertas -----
  'nueva-oferta'() { abrirOferta(); },
  'editar-oferta'(d) { abrirOferta(S.ofertas.find((o) => o.id === Number(d.id))); },

  async 'alternar-oferta'(d, boton) {
    const o = S.ofertas.find((x) => x.id === Number(d.id));
    const cambiar = (activa) => api(`/api/admin/ofertas/${o.id}`, { method: 'POST', body: { ...o, activa } });
    await ocupado(boton, () => hacer(
      () => cambiar(!o.activa),
      o.activa ? `Ocultaste el Pack ${o.nombre}: ya no se ve en la tienda.` : `El Pack ${o.nombre} ya se ve en la tienda.`,
      () => cambiar(o.activa),
    ));
  },

  async 'borrar-oferta'(d, boton) {
    const o = S.ofertas.find((x) => x.id === Number(d.id));
    await ocupado(boton, () => hacer(
      () => api(`/api/admin/ofertas/${o.id}`, { method: 'DELETE' }),
      `Borraste el Pack ${o.nombre}.`,
      () => api('/api/admin/ofertas', { method: 'POST', body: o }),
    ));
  },

  salir() { salir(); },

  async 'reenviar-email'(d, boton) {
    const a = S.avisos.find((x) => x.id === Number(d.id));
    await ocupado(boton, async () => {
      const r = await api(`/api/avisos/${a.id}/reenviar-email`, { method: 'POST' });
      await cargar({ silencioso: true });
      toast(r.estado === 'enviado' ? `Le mandamos el mail a ${a.cliente}.` : 'Los mails automáticos están desactivados: configurá Brevo para que salgan.');
    });
  },

  ayuda() { $('#dlg-ayuda').showModal(); },

  tema() { cambiarTema(); },
};

function elegirPestana(id) {
  S.pestana = id;
  S.pestanaElegida = true;
  renderAvisos();
}

function simular(fecha) {
  S.hoy = fecha && fecha !== hoyReal() ? fecha : null;
  cargar();
  toast(S.hoy ? `Simulando que hoy es ${fechaLarga(S.hoy)}.` : 'Volviste a la fecha real.');
}

// ---------- Diálogo de compra ----------
const dlgCompra = $('#dlg-compra');
const fCompra = $('#f-compra');
let modoEntrega = null;

function abrirCompra({ clienteId, productoId, avisoId } = {}) {
  if (!S.cargado) return;
  limpiarErrores(fCompra);
  modoEntrega = avisoId ?? null;
  const ultima = leer('ultimaCompra') ?? {};
  const sinDatos = $('#compra-sin-datos');
  const faltan = [!S.clientes.length && 'clientes', !S.productos.length && 'productos'].filter(Boolean);

  fCompra.clienteId.innerHTML = V.opciones(S.clientes, S.clientes.length ? 'Elegí un cliente' : 'No hay clientes cargados');
  fCompra.productoId.innerHTML = V.opciones(S.productos, S.productos.length ? 'Elegí un producto' : 'No hay productos cargados');
  fCompra.clienteId.value = clienteId ?? ultima.clienteId ?? '';
  fCompra.productoId.value = productoId ?? ultima.productoId ?? '';
  fCompra.cantidad.value = 1;
  fCompra.fecha.value = hoy();
  fCompra.fecha.min = hoy();
  fCompra.clienteId.disabled = fCompra.productoId.disabled = Boolean(avisoId);

  sinDatos.hidden = !faltan.length;
  sinDatos.innerHTML = faltan.length
    ? `Primero cargá ${faltan.join(' y ')}. <a href="#catalogo" data-cerrar style="color:inherit">Ir a “Tu cartera”</a>.`
    : '';
  fCompra.querySelector('[type=submit]').disabled = Boolean(faltan.length);

  $('#dlg-compra-titulo').textContent = avisoId ? 'Registrar la entrega' : '¿Qué compró y quién?';
  dlgCompra.querySelector('.eyebrow').textContent = avisoId ? 'Pedido entregado' : 'Registrar compra';
  fCompra.querySelector('[type=submit]').firstChild.textContent = avisoId ? 'Confirmar entrega ' : 'Registrar compra ';
  actualizarContextoCompra();
  dlgCompra.showModal();
  const primero = [fCompra.clienteId, fCompra.productoId].find((i) => !i.disabled && !i.value) ?? fCompra.cantidad;
  primero.focus();
}

/** Muestra lo que ya se sabe de ese cliente y producto (para no tener que recordarlo). */
function actualizarContextoCompra() {
  const ctx = $('#co-contexto');
  const c = Number(fCompra.clienteId.value), p = Number(fCompra.productoId.value);
  if (!c || !p) { ctx.textContent = ''; return; }
  const e = S.estado.find((x) => x.clienteId === c && x.productoId === p);
  if (!e) ctx.textContent = 'Es la primera compra de este producto para este cliente. Con la próxima calculamos su ritmo.';
  else if (!e.promedioDias) ctx.textContent = `Ya compró una vez (${fechaCorta(e.ultimaCompra)}). Con esta compra calculamos su ritmo.`;
  else ctx.textContent = `Compra cada ~${Math.round(e.promedioDias)} días. La última fue el ${fechaCorta(e.ultimaCompra)} (hace ${plural(e.diasDesdeUltima, 'día', 'días')}).`;
}

fCompra.addEventListener('change', (ev) => {
  if (['clienteId', 'productoId'].includes(ev.target.name)) actualizarContextoCompra();
});

fCompra.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  limpiarErrores(fCompra);
  const datos = Object.fromEntries(new FormData(fCompra));
  // Los selects deshabilitados (modo entrega) no viajan en FormData
  datos.clienteId = Number(fCompra.clienteId.value);
  datos.productoId = Number(fCompra.productoId.value);

  if (!datos.clienteId) return errorEnCampo(fCompra, 'clienteId', 'Elegí a quién le vendiste.');
  if (!datos.productoId) return errorEnCampo(fCompra, 'productoId', 'Elegí qué producto compró.');
  if (!(Number(datos.cantidad) > 0)) return errorEnCampo(fCompra, 'cantidad', 'Poné una cantidad mayor a 0.');
  if (!datos.fecha) return errorEnCampo(fCompra, 'fecha', 'Elegí la fecha de la compra.');
  if (datos.fecha < hoy()) return errorEnCampo(fCompra, 'fecha', `La fecha no puede ser anterior a hoy (${fechaLarga(hoy())}).`);

  const cliente = S.clientes.find((c) => c.id === datos.clienteId)?.nombre;
  const producto = S.productos.find((p) => p.id === datos.productoId)?.nombre;
  const boton = fCompra.querySelector('[type=submit]');
  try {
    await ocupado(boton, () => hacer(
      async () => {
        const ruta = modoEntrega ? `/api/avisos/${modoEntrega}/entregar` : '/api/compras';
        const r = await api(conHoy(ruta), { method: 'POST', body: datos });
        datos.id = r.id;
      },
      modoEntrega
        ? `Entrega registrada: ${cliente}, ${producto}. Arranca un nuevo ciclo.`
        : datos.fecha > hoy()
          ? `Compra programada: ${cliente}, ${producto} para el ${fechaCorta(datos.fecha)}. Cuenta desde ese día.`
          : `Compra registrada: ${cliente}, ${producto} (${fechaCorta(datos.fecha)}).`,
      () => api(`/api/compras/${datos.id}`, { method: 'DELETE' }),
    ));
    if (!modoEntrega) guardar('ultimaCompra', { clienteId: datos.clienteId, productoId: datos.productoId });
    dlgCompra.close();
  } catch (e) {
    errorEnCampo(fCompra, e.campo, e.message);
  }
});

// ---------- Diálogo de oferta ----------
const dlgOferta = $('#dlg-oferta');
const fOferta = $('#f-oferta');
let ofertaEditando = null;

function abrirOferta(o = null) {
  limpiarErrores(fOferta);
  ofertaEditando = o;
  fOferta.nombre.value = o?.nombre ?? '';
  fOferta.descuento.value = o?.descuento ?? 20;
  fOferta.para.value = o?.para ?? '';
  fOferta.items.value = (o?.items ?? []).join('\n');
  fOferta.destacado.checked = Boolean(o?.destacado);
  fOferta.activa.checked = o ? Boolean(o.activa) : true;
  $('#dlg-oferta-eyebrow').textContent = o ? 'Editar oferta' : 'Nueva oferta';
  $('#dlg-oferta-titulo').textContent = o ? `Pack ${o.nombre}` : 'Armá el pack.';
  dlgOferta.showModal();
  fOferta.nombre.focus();
}

fOferta.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  limpiarErrores(fOferta);
  const datos = {
    nombre: fOferta.nombre.value.trim(),
    descuento: Number(fOferta.descuento.value),
    para: fOferta.para.value.trim(),
    items: fOferta.items.value.split('\n').map((x) => x.trim()).filter(Boolean),
    destacado: fOferta.destacado.checked,
    activa: fOferta.activa.checked,
  };
  if (!datos.nombre) return errorEnCampo(fOferta, 'nombre', 'Poné un nombre al pack.');
  if (!Number.isInteger(datos.descuento) || datos.descuento < 0 || datos.descuento > 90) {
    return errorEnCampo(fOferta, 'descuento', 'Un número entero entre 0 y 90.');
  }
  if (!datos.items.length) return errorEnCampo(fOferta, 'items', 'Agregá al menos un producto, uno por línea.');

  const previa = ofertaEditando;
  try {
    await ocupado(fOferta.querySelector('[type=submit]'), async () => {
      if (previa) {
        await hacer(
          () => api(`/api/admin/ofertas/${previa.id}`, { method: 'POST', body: datos }),
          `Guardaste los cambios del Pack ${datos.nombre}.`,
          () => api(`/api/admin/ofertas/${previa.id}`, { method: 'POST', body: previa }),
        );
      } else {
        let nueva;
        await hacer(
          async () => { nueva = await api('/api/admin/ofertas', { method: 'POST', body: datos }); },
          `Creaste el Pack ${datos.nombre}${datos.activa ? ': ya está en la tienda' : ' (oculto)'}.`,
          () => api(`/api/admin/ofertas/${nueva.id}`, { method: 'DELETE' }),
        );
      }
    });
    dlgOferta.close();
  } catch (e) {
    errorEnCampo(fOferta, e.campo, e.message);
  }
});

// Pestañas de pedidos accesibles con flechas
$('#pestanas-pedidos').addEventListener('keydown', (ev) => {
  const ids = V.PESTANAS_PEDIDOS.map((p) => p.id);
  const i = ids.indexOf(S.pestanaPedidos);
  const mapa = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: ids.length - 1 };
  if (!(ev.key in mapa)) return;
  ev.preventDefault();
  S.pestanaPedidos = ids[(mapa[ev.key] + ids.length) % ids.length];
  renderPedidos();
  $(`#tabp-${S.pestanaPedidos}`).focus();
});

// ---------- Formularios de catálogo ----------
function formCatalogo(form, ruta, mensaje) {
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    limpiarErrores(form);
    const datos = Object.fromEntries(new FormData(form));
    if (!datos.nombre.trim()) return errorEnCampo(form, 'nombre', 'Escribí un nombre.');
    try {
      await ocupado(form.querySelector('button'), async () => {
        const r = await api(ruta, { method: 'POST', body: datos });
        await hacer(async () => {}, mensaje(datos.nombre.trim()), () => api(`${ruta}/${r.id}`, { method: 'DELETE' }));
      });
      form.reset();
      form.elements.nombre.focus();
    } catch (e) {
      errorEnCampo(form, e.campo, e.message);
    }
  });
}
formCatalogo($('#f-cliente'), '/api/clientes', (n) => `Agregamos a ${n}. Ya podés registrarle compras.`);
formCatalogo($('#f-producto'), '/api/productos', (n) => `Agregamos “${n}”.`);

// ---------- Eventos globales ----------
document.addEventListener('click', async (ev) => {
  if (ev.target.closest('[data-cerrar]')) {
    ev.target.closest('dialog')?.close();
    return;
  }
  // Clic en el fondo oscuro cierra el diálogo
  if (ev.target instanceof HTMLDialogElement) { ev.target.close(); return; }

  const el = ev.target.closest('[data-accion]');
  if (!el || !acciones[el.dataset.accion]) return;
  if (el.tagName === 'A') ev.preventDefault();
  try { await acciones[el.dataset.accion]({ ...el.dataset }, el); }
  catch (e) { toast(e.message, { tipo: 'error' }); await cargar({ silencioso: true }); }
});

document.addEventListener('change', (ev) => {
  if (ev.target.id === 'hoy-simulado') simular(ev.target.value || null);
});

$('#buscar').addEventListener('input', (ev) => { S.busqueda = ev.target.value; $('#grilla-ritmo').innerHTML = V.grillaRitmo(S); });

// Pestañas accesibles con flechas
$('#pestanas').addEventListener('keydown', (ev) => {
  const ids = V.PESTANAS.map((p) => p.id);
  const i = ids.indexOf(S.pestana);
  const mapa = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: ids.length - 1 };
  if (!(ev.key in mapa)) return;
  ev.preventDefault();
  const nuevo = ids[(mapa[ev.key] + ids.length) % ids.length];
  elegirPestana(nuevo);
  $(`#tab-${nuevo}`).focus();
});

// Atajos de teclado (no se activan mientras se escribe)
document.addEventListener('keydown', (ev) => {
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const t = ev.target;
  if (t.matches('input, select, textarea, [contenteditable]') || document.querySelector('dialog[open]')) return;
  const atajos = {
    n: () => abrirCompra(),
    r: () => acciones.revisar(),
    '/': () => { $('#buscar').focus(); $('#clientes').scrollIntoView(); },
    t: () => cambiarTema(),
    a: () => acciones['ir-pestana']({ pestana: S.pestana }),
    '?': () => acciones.ayuda(),
  };
  const fn = atajos[ev.key.toLowerCase()];
  if (fn) { ev.preventDefault(); fn(); }
});

// ---------- Tema ----------
function temaActual() {
  return document.documentElement.dataset.theme ?? 'dark';
}
function pintarBotonTema() {
  const oscuro = temaActual() === 'dark';
  const b = $('#btn-tema');
  b.setAttribute('aria-label', oscuro ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro');
  b.innerHTML = icono(oscuro ? 'sol' : 'luna');
}
function cambiarTema() {
  const nuevo = temaActual() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = nuevo;
  try { localStorage.setItem('tema', nuevo); } catch { /* sin almacenamiento */ }
  pintarBotonTema();
}

// ---------- Navegación: sección activa y borde de la barra ----------
const enlaces = $$('.nav-pildora a');
const observador = new IntersectionObserver((entradas) => {
  for (const e of entradas) {
    if (!e.isIntersecting) continue;
    enlaces.forEach((a) => a.setAttribute('aria-current', String(a.getAttribute('href') === `#${e.target.id}`)));
  }
}, { rootMargin: '-40% 0px -55% 0px' });
['resumen', 'pedidos', 'avisos', 'clientes', 'ofertas'].forEach((id) => observador.observe(document.getElementById(id)));
addEventListener('scroll', () => $('#topbar').classList.toggle('con-borde', scrollY > 8), { passive: true });

// ---------- Inicio ----------
pintarBotonTema();
$('#stats').innerHTML = '<div class="esqueleto stat"></div><div class="esqueleto stat"></div><div class="esqueleto stat"></div><div class="esqueleto stat"></div>';
$('#grilla-ritmo').innerHTML = '<div class="esqueleto"></div><div class="esqueleto"></div><div class="esqueleto"></div>';
cargar();

// Refresca cada minuto para ver las respuestas de los clientes sin recargar la página.
setInterval(() => { if (!document.hidden && !document.querySelector('dialog[open]')) cargar({ silencioso: true }); }, 60_000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.cargado) cargar({ silencioso: true }); });
