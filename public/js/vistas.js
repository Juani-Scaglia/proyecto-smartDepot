// Vistas: funciones puras que reciben el estado y devuelven HTML. No tocan la red.
import { esc, icono, fechaCorta, fechaLarga, dias, plural } from './ui.js';

export const SITUACION = {
  pide:        { texto: 'Quiere reponer', orden: 0, ciclo: 'pide' },
  atrasado:    { texto: 'Atrasado', orden: 1, ciclo: 'peligro' },
  por_avisar:  { texto: 'Toca avisar', orden: 2, ciclo: 'alerta' },
  avisado:     { texto: 'Avisado', orden: 3, ciclo: 'info' },
  pospuesto:   { texto: 'Todavía tiene', orden: 4, ciclo: 'info' },
  ok:          { texto: 'Con stock', orden: 5, ciclo: '' },
  aprendiendo: { texto: 'Aprendiendo', orden: 6, ciclo: '' },
};

export const PESTANAS = [
  { id: 'pide', texto: 'Para preparar', vacio: ['Nada para preparar.', 'Cuando un cliente responda “Sí, envíenme”, su pedido aparece acá.'] },
  { id: 'enviado', texto: 'Esperando respuesta', vacio: ['Nadie pendiente de responder.', 'Los avisos enviados que todavía no tienen respuesta aparecen acá.'] },
  { id: 'pospuesto', texto: 'Todavía tienen', vacio: ['Nadie pospuso.', 'Si un cliente responde “Todavía tengo”, le volvemos a preguntar en unos días.'] },
  { id: 'cerrado', texto: 'Resueltos', vacio: ['Sin historial todavía.', 'Los avisos quedan resueltos cuando el cliente vuelve a comprar.'] },
];

export const FILTROS = [
  { id: 'todos', texto: 'Todos', incluye: null },
  { id: 'atencion', texto: 'Necesitan atención', incluye: ['pide', 'atrasado', 'por_avisar'] },
  { id: 'avisados', texto: 'Avisados', incluye: ['avisado', 'pospuesto'] },
  { id: 'ok', texto: 'Con stock', incluye: ['ok'] },
  { id: 'aprendiendo', texto: 'Aprendiendo', incluye: ['aprendiendo'] },
];

export const contar = (estado, ...sits) => estado.filter((e) => sits.includes(e.situacion)).length;

// ---------- Resumen ----------

export function hero(S) {
  const { estado, clientes, productos } = S;
  const pide = contar(estado, 'pide');
  const porAvisar = contar(estado, 'por_avisar', 'atrasado');
  const esperando = contar(estado, 'avisado');

  const pedidosTienda = (S.pedidos ?? []).filter((p) => p.estado === 'pendiente').length;

  let titulo, texto, accion;
  if (pedidosTienda) {
    titulo = `Tenés ${plural(pedidosTienda, 'pedido', 'pedidos')} de la tienda para entregar<span class="punto">.</span>`;
    texto = 'Tus clientes pidieron packs desde la tienda. Contactalos para coordinar y, cuando lo entregues, marcalo: el sistema aprende cada cuánto lo vuelven a pedir.';
    accion = `<button class="btn btn--lima" type="button" data-accion="ir-pedidos">Ver pedidos ${icono('flecha')}</button>`;
  } else if (!clientes.length || !productos.length) {
    titulo = 'Empecemos a conocer a tus clientes<span class="punto">.</span>';
    texto = 'Cargá a quién le vendés y qué productos. Después registrá sus compras: con dos compras del mismo producto ya sabemos cada cuánto compra.';
    accion = `<a class="btn btn--lima" href="#catalogo">Cargar clientes y productos ${icono('flecha')}</a>`;
  } else if (!estado.length) {
    titulo = 'Registrá la primera compra<span class="punto">.</span>';
    texto = 'Cada compra que cargues enseña al sistema el ritmo de ese cliente. A partir de la segunda, le avisamos solo.';
    accion = `<button class="btn btn--lima" type="button" data-accion="nueva-compra">Registrar compra ${icono('flecha')}</button>`;
  } else if (pide) {
    titulo = `Tenés ${plural(pide, 'pedido', 'pedidos')} para preparar<span class="punto">.</span>`;
    texto = `${pide === 1 ? 'Un cliente respondió' : 'Algunos clientes respondieron'} “Sí, envíenme”. Cuando lo entregues, marcalo y arranca su próximo ciclo.`;
    accion = `<button class="btn btn--lima" type="button" data-accion="ir-pestana" data-pestana="pide">Ver pedidos ${icono('flecha')}</button>`;
  } else if (porAvisar) {
    titulo = `${plural(porAvisar, 'cliente está', 'clientes están')} por quedarse sin<span class="punto">.</span>`;
    texto = `El aviso sale solo en la próxima revisión automática (cada ${S.sistema?.config.revisarCadaMin ?? 60} min). Si querés, mandalo ahora.`;
    accion = `<button class="btn btn--lima" type="button" data-accion="revisar">Enviar avisos ahora ${icono('flecha')}</button>`;
  } else if (esperando) {
    titulo = `Esperando ${plural(esperando, 'respuesta', 'respuestas')}<span class="punto">.</span>`;
    texto = 'Ya les preguntamos. Si te contestan por teléfono o en el local, marcalo a mano en el aviso.';
    accion = `<button class="btn btn--lima" type="button" data-accion="ir-pestana" data-pestana="enviado">Ver avisos ${icono('flecha')}</button>`;
  } else {
    titulo = 'Tus clientes tienen stock<span class="punto">.</span>';
    texto = 'Nadie está por quedarse sin. Seguí registrando compras y nosotros avisamos cuando haga falta.';
    accion = `<button class="btn btn--lima" type="button" data-accion="nueva-compra">Registrar compra ${icono('flecha')}</button>`;
  }

  const acciones = `${accion}
    <label class="btn btn--contorno-claro simular" title="Ver el panel como si hoy fuera otra fecha">
      ${icono('calendario')} <span>${S.hoy ? `Simulando ${fechaCorta(S.hoy)}` : 'Simular fecha'}</span>
      <input type="date" id="hoy-simulado" value="${S.hoy ?? ''}" aria-label="Simular que hoy es otra fecha">
    </label>`;

  return { titulo, texto, acciones };
}

export function stats(S) {
  const e = S.estado;
  const tarjeta = (clase, eyebrow, num, texto, nota, datos) => `
    <button type="button" class="tarjeta ${clase} stat" ${datos}>
      <span class="eyebrow">${eyebrow}</span>
      <span class="stat__num">${num}</span>
      <span class="stat__texto">${texto}</span>
      <span class="stat__pie"><span class="stat__nota">${nota}</span><span class="flecha">${icono('flecha')}</span></span>
    </button>`;
  const porAvisar = contar(e, 'por_avisar', 'atrasado');
  const atrasados = contar(e, 'atrasado');
  return [
    tarjeta('tarjeta--lima', 'Para preparar', contar(e, 'pide'), 'pedidos confirmados por el cliente', 'Respondieron “Sí, envíenme”', 'data-accion="ir-pestana" data-pestana="pide"'),
    tarjeta('', 'Esperando', contar(e, 'avisado'), 'avisos sin respuesta', 'Podés marcarlos a mano', 'data-accion="ir-pestana" data-pestana="enviado"'),
    tarjeta('', 'Por avisar', porAvisar, 'clientes por quedarse sin', atrasados ? `${plural(atrasados, 'atrasado', 'atrasados')}` : 'Salen en la próxima revisión', 'data-accion="ir-filtro" data-filtro="atencion"'),
    tarjeta('tarjeta--lila', 'Tranquilos', contar(e, 'ok'), 'con stock según su ritmo', `${plural(contar(e, 'aprendiendo'), 'aprendiendo', 'aprendiendo')}`, 'data-accion="ir-filtro" data-filtro="ok"'),
  ].join('');
}

// ---------- Avisos ----------

export function pestanas(S) {
  return PESTANAS.map((p) => {
    const n = S.avisos.filter((a) => a.estado === p.id).length;
    const sel = S.pestana === p.id;
    return `<button type="button" role="tab" class="pestana" id="tab-${p.id}" aria-controls="panel-avisos"
      aria-selected="${sel}" tabindex="${sel ? 0 : -1}" data-accion="pestana" data-pestana="${p.id}">
      ${p.texto} <small>${n}</small></button>`;
  }).join('');
}

const ESTADO_AVISO = { pide: 'Quiere reponer', enviado: 'Esperando respuesta', pospuesto: 'Todavía tiene', cerrado: 'Resuelto' };

/** Cómo salió el mail automático de este aviso (y opción de reintentar). */
function estadoEmail(a) {
  if (!a.email_estado) return '';
  const abierto = a.estado !== 'cerrado';
  const reintentar = abierto && a.email
    ? `<button class="btn btn--fantasma btn--chico" type="button" data-accion="reenviar-email" data-id="${a.id}">Reintentar mail</button>` : '';
  const filas = {
    enviado: `<span class="email-estado email-estado--ok">${icono('check')} Mail enviado${a.email_enviado ? ` el ${fechaCorta(a.email_enviado.slice(0, 10))}` : ''} a ${esc(a.email)}</span>`,
    error: `<span class="email-estado email-estado--error" title="${esc(a.email_error)}">${icono('x')} El mail no salió</span>${reintentar}`,
    sin_email: `<span class="email-estado">Sin email cargado: no se mandó mail</span>${reintentar}`,
    desactivado: `<span class="email-estado">Mails automáticos desactivados</span>`,
  };
  return `<div class="email-fila">${filas[a.email_estado] ?? ''}</div>`;
}

function tarjetaAviso(a, S) {
  const datos = `data-id="${a.id}"`;
  const intentos = a.intentos > 1 ? ` · ${a.intentos}° aviso` : '';
  let meta = `Avisado el ${fechaCorta(a.enviado)}${intentos}`;
  let acciones = '';

  if (a.estado === 'enviado') {
    acciones = `
      ${a.whatsapp
        ? `<a class="btn btn--wa btn--chico" href="${esc(a.whatsapp)}" target="_blank" rel="noopener">${icono('whatsapp')} Mandar por WhatsApp</a>`
        : ''}
      <button class="btn btn--lima btn--chico" type="button" data-accion="responder" data-respuesta="si" ${datos}>Respondió que sí</button>
      <button class="btn btn--contorno-claro btn--chico" type="button" data-accion="responder" data-respuesta="no" ${datos}>Todavía tiene</button>
      <button class="btn btn--fantasma btn--chico" type="button" data-accion="copiar-link" data-token="${esc(a.token)}">${icono('link')} Copiar link</button>`;
    if (!a.whatsapp) meta += ' · sin WhatsApp cargado';
  } else if (a.estado === 'pide') {
    meta = `Respondió el ${fechaCorta(a.respondido)} · avisado el ${fechaCorta(a.enviado)}`;
    acciones = `
      <button class="btn btn--violeta btn--chico" type="button" data-accion="entregar" ${datos}>${icono('check')} Marcar entregado</button>
      <button class="btn btn--fantasma btn--chico" type="button" data-accion="responder" data-respuesta="sin_respuesta" ${datos}>Quitar respuesta</button>`;
  } else if (a.estado === 'pospuesto') {
    const tope = a.intentos >= (S.sistema?.config.maxIntentos ?? 3);
    meta = tope
      ? `Respondió el ${fechaCorta(a.respondido)} · ya no le volvemos a preguntar en este ciclo`
      : `Le volvemos a preguntar el ${fechaCorta(a.reintentar_en)}`;
    acciones = `
      <button class="btn btn--lima btn--chico" type="button" data-accion="responder" data-respuesta="si" ${datos}>Ahora quiere reponer</button>
      <button class="btn btn--fantasma btn--chico" type="button" data-accion="responder" data-respuesta="sin_respuesta" ${datos}>Quitar respuesta</button>`;
  } else {
    meta = `Avisado el ${fechaCorta(a.enviado)} · volvió a comprar`;
  }

  return `
    <article class="aviso aviso--${a.estado}" aria-label="${esc(a.cliente)}, ${esc(a.producto)}">
      <div class="aviso__cab">
        <span class="chip chip--${a.estado}">${ESTADO_AVISO[a.estado]}</span>
        <span class="aviso__meta">${meta}</span>
      </div>
      <div>
        <h3>${esc(a.cliente)}</h3>
        <p class="aviso__prod">${esc(a.producto)}</p>
      </div>
      ${estadoEmail(a)}
      <details><summary>Ver el mensaje que le mandamos</summary><p>${esc(a.mensaje)}</p></details>
      ${acciones ? `<div class="aviso__acc">${acciones}</div>` : ''}
    </article>`;
}

export function panelAvisos(S) {
  const lista = S.avisos.filter((a) => a.estado === S.pestana);
  if (!lista.length) {
    const [t, p] = PESTANAS.find((x) => x.id === S.pestana).vacio;
    return `<div class="vacio"><h3>${t}</h3><p>${p}</p></div>`;
  }
  return `<div class="lista-avisos">${lista.map((a) => tarjetaAviso(a, S)).join('')}</div>`;
}

// ---------- Ritmo por cliente ----------

export function filtros(S) {
  return FILTROS.map((f) => {
    const n = f.incluye ? contar(S.estado, ...f.incluye) : S.estado.length;
    return `<button type="button" class="filtro" aria-pressed="${S.filtro === f.id}" data-accion="filtro" data-filtro="${f.id}">
      ${f.texto}<small>${n}</small></button>`;
  }).join('');
}

function tarjetaRitmo(e, umbral) {
  const sit = SITUACION[e.situacion];
  const datosCompra = `data-cliente="${e.clienteId}" data-producto="${e.productoId}"`;

  let frecuencia, ciclo = '';
  if (e.promedioDias) {
    const prom = Math.round(e.promedioDias * 10) / 10;
    frecuencia = `<b>${prom}</b><span>días entre<br>compras</span>`;
    const pct = Math.min(e.progreso, 1) * 100;
    const atraso = e.diasDesdeUltima - Math.round(e.promedioDias);
    const leyendaDer = atraso > 0 ? `${dias(atraso)} de atraso` : `faltan ~${dias(Math.max(0, -atraso))}`;
    ciclo = `
      <div class="ciclo ${sit.ciclo ? `ciclo--${sit.ciclo}` : ''}">
        <div class="ciclo__barra" role="progressbar" aria-label="Avance del ciclo de compra"
          aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}"
          aria-valuetext="Día ${e.diasDesdeUltima} de aproximadamente ${Math.round(e.promedioDias)}">
          <span class="ciclo__relleno" style="width:${pct}%"></span>
          <span class="ciclo__marca" style="left:${umbral * 100}%" title="Momento del aviso"></span>
        </div>
        <div class="ciclo__leyenda"><span>Día ${e.diasDesdeUltima} de ~${Math.round(e.promedioDias)}</span><span>${leyendaDer}</span></div>
      </div>`;
  } else {
    frecuencia = `<b>1</b><span>compra registrada.<br>Con una más calculamos su ritmo.</span>`;
  }

  return `
    <article class="tarjeta ritmo ritmo--${e.situacion}">
      <div class="ritmo__cab">
        <div><h3>${esc(e.cliente)}</h3><p class="ritmo__prod">${esc(e.producto)}</p></div>
        <span class="chip chip--${e.situacion}">${sit.texto}</span>
      </div>
      <div class="ritmo__frecuencia">${frecuencia}</div>
      ${ciclo}
      <dl>
        <div><dt>Última</dt><dd title="${fechaLarga(e.ultimaCompra)}">${fechaCorta(e.ultimaCompra)}</dd></div>
        <div><dt>Aviso</dt><dd title="${fechaLarga(e.fechaAviso)}">${fechaCorta(e.fechaAviso)}</dd></div>
        <div><dt>Se acaba</dt><dd title="${fechaLarga(e.proximaEstimada)}">${e.proximaEstimada ? `~${fechaCorta(e.proximaEstimada)}` : '—'}</dd></div>
      </dl>
      <button class="btn btn--contorno btn--chico" type="button" data-accion="nueva-compra" ${datosCompra}>
        ${icono('mas')} Registrar compra
      </button>
    </article>`;
}

export function grillaRitmo(S) {
  if (!S.estado.length) {
    return `<div class="tarjeta vacio" style="grid-column:1/-1">
      <h3>Todavía no hay compras.</h3>
      <p>Registrá la primera compra de un cliente. Con la segunda del mismo producto, el sistema aprende cada cuánto compra.</p>
      <button class="btn btn--lima" type="button" data-accion="nueva-compra">${icono('mas')} Registrar compra</button>
    </div>`;
  }
  const filtro = FILTROS.find((f) => f.id === S.filtro);
  const q = S.busqueda.trim().toLocaleLowerCase('es');
  const lista = S.estado
    .filter((e) => !filtro.incluye || filtro.incluye.includes(e.situacion))
    .filter((e) => !q || `${e.cliente} ${e.producto}`.toLocaleLowerCase('es').includes(q))
    .sort((a, b) => SITUACION[a.situacion].orden - SITUACION[b.situacion].orden || (b.progreso ?? 0) - (a.progreso ?? 0));

  if (!lista.length) {
    return `<div class="tarjeta vacio" style="grid-column:1/-1">
      <h3>No encontramos resultados.</h3>
      <p>${q ? `Nada coincide con “${esc(S.busqueda)}”` : 'No hay clientes en esta categoría'}${filtro.incluye ? ` con el filtro “${filtro.texto}”` : ''}.</p>
      <button class="btn btn--contorno" type="button" data-accion="limpiar-filtros">Ver todos</button>
    </div>`;
  }
  const umbral = S.sistema?.config.umbral ?? 0.75;
  return lista.map((e) => tarjetaRitmo(e, umbral)).join('');
}

// ---------- Compras ----------

export function tablaCompras(S) {
  if (!S.compras.length) {
    return `<div class="tarjeta vacio"><h3>Sin compras registradas.</h3>
      <p>Usá el botón “Nueva compra” o la tecla <kbd>N</kbd>.</p></div>`;
  }
  const visibles = S.compras.slice(0, S.comprasVisibles);
  const resto = S.compras.length - visibles.length;
  return `<div class="tabla-wrap"><table>
    <caption class="solo-lectores">Últimas compras registradas, de la más reciente a la más vieja</caption>
    <thead><tr><th scope="col">Fecha</th><th scope="col">Cliente</th><th scope="col">Producto</th><th scope="col">Cantidad</th><th scope="col"><span class="solo-lectores">Acciones</span></th></tr></thead>
    <tbody>${visibles.map((c) => `
      <tr>
        <td title="${fechaLarga(c.fecha)}">${fechaCorta(c.fecha)}</td>
        <td>${esc(c.cliente)}</td>
        <td>${esc(c.producto)}</td>
        <td class="num">${c.cantidad}</td>
        <td class="acc"><button class="btn btn--peligro btn--chico" type="button" data-accion="borrar-compra" data-id="${c.id}"
          aria-label="Borrar compra de ${esc(c.cliente)}, ${esc(c.producto)}, del ${fechaLarga(c.fecha)}">Borrar</button></td>
      </tr>`).join('')}
    </tbody></table>
    ${resto > 0 ? `<div class="tabla-pie"><button class="btn btn--contorno btn--chico" type="button" data-accion="mas-compras">Mostrar ${Math.min(resto, 25)} más (quedan ${resto})</button></div>` : ''}
  </div>`;
}

// ---------- Catálogo ----------

export function listaClientes(S) {
  if (!S.clientes.length) return '<li><span class="ayuda-campo">Todavía no cargaste clientes.</span></li>';
  return S.clientes.map((c) => `
    <li>
      <span><b>${esc(c.nombre)}</b>
        <small>${c.cuenta ? '<span class="etiqueta-cuenta" style="margin:0 6px 0 0">Cuenta en la tienda</span>' : ''}${c.telefono ? `WhatsApp ${esc(c.telefono)}` : 'Sin WhatsApp'}${c.email ? ` · ${esc(c.email)}` : ''} · ${plural(c.compras, 'compra', 'compras')}</small></span>
      ${c.compras || c.cuenta || c.pedidos ? '' : `<button class="btn btn--fantasma btn--chico" type="button" data-accion="borrar-cliente" data-id="${c.id}" aria-label="Quitar a ${esc(c.nombre)}">Quitar</button>`}
    </li>`).join('');
}

export function listaProductos(S) {
  if (!S.productos.length) return '<li><span class="ayuda-campo">Todavía no cargaste productos.</span></li>';
  return S.productos.map((p) => `
    <li>
      <span><b>${esc(p.nombre)}</b><small>${plural(p.compras, 'compra', 'compras')}</small></span>
      ${p.compras ? '' : `<button class="btn btn--fantasma btn--chico" type="button" data-accion="borrar-producto" data-id="${p.id}" aria-label="Quitar ${esc(p.nombre)}">Quitar</button>`}
    </li>`).join('');
}

export const opciones = (lista, placeholder) =>
  `<option value="">${placeholder}</option>` + lista.map((x) => `<option value="${x.id}">${esc(x.nombre)}</option>`).join('');

// ---------- Pedidos de la tienda ----------

export const PESTANAS_PEDIDOS = [
  { id: 'pendiente', texto: 'Para entregar', vacio: ['No hay pedidos para entregar.', 'Cuando un cliente pida un pack desde la tienda, aparece acá.'] },
  { id: 'entregado', texto: 'Entregados', vacio: ['Todavía no entregaste pedidos.', 'Al marcar un pedido como entregado, se registra como compra.'] },
  { id: 'cancelado', texto: 'Cancelados', vacio: ['No hay pedidos cancelados.', 'Los pedidos que cancelen vos o el cliente quedan acá.'] },
];
const ESTADO_PEDIDO = { pendiente: ['pide', 'Para entregar'], entregado: ['ok', 'Entregado'], cancelado: ['cerrado', 'Cancelado'] };

export function pestanasPedidos(S) {
  return PESTANAS_PEDIDOS.map((p) => {
    const n = S.pedidos.filter((x) => x.estado === p.id).length;
    const sel = S.pestanaPedidos === p.id;
    return `<button type="button" role="tab" class="pestana" id="tabp-${p.id}" aria-controls="panel-pedidos"
      aria-selected="${sel}" tabindex="${sel ? 0 : -1}" data-accion="pestana-pedido" data-pestana="${p.id}">
      ${p.texto} <small>${n}</small></button>`;
  }).join('');
}

/** WhatsApp del pedido con el mensaje ya escrito, según en qué estado está. */
function linkPedido(p) {
  const numero = String(p.telefono ?? '').replace(/\D/g, '');
  if (!numero) return null;
  const pack = `el Pack ${p.oferta_nombre}${p.cantidad > 1 ? ` (x${p.cantidad})` : ''}`;
  const mensaje = {
    pendiente: `¡Hola ${p.cliente}! Te escribimos de Smart Depot. Recibimos tu pedido de ${pack}. ¿Coordinamos la entrega? ¿Qué día y horario te queda cómodo?`,
    entregado: `¡Hola ${p.cliente}! Te escribimos de Smart Depot. ¿Te llegó bien ${pack}? Cualquier cosa que necesites, avisanos. ¡Gracias por tu compra!`,
    cancelado: `¡Hola ${p.cliente}! Te escribimos de Smart Depot por tu pedido de ${pack}, que quedó cancelado. ¿Lo querés retomar o necesitás otra cosa?`,
  }[p.estado] ?? `¡Hola ${p.cliente}! Te escribimos de Smart Depot por tu pedido de ${pack}.`;
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;
}

function tarjetaPedido(p) {
  const [chip, texto] = ESTADO_PEDIDO[p.estado];
  const wa = linkPedido(p);
  let acciones = '';
  if (p.estado === 'pendiente') {
    acciones = `
      <button class="btn btn--violeta btn--chico" type="button" data-accion="entregar-pedido" data-id="${p.id}">${icono('check')} Marcar entregado</button>
      <button class="btn btn--fantasma btn--chico" type="button" data-accion="cancelar-pedido" data-id="${p.id}">Cancelar</button>`;
  } else if (p.estado === 'cancelado') {
    acciones = `<button class="btn btn--contorno-claro btn--chico" type="button" data-accion="reabrir-pedido" data-id="${p.id}">Reactivar</button>`;
  }
  return `
    <article class="aviso ${p.estado === 'pendiente' ? 'aviso--pide' : ''}" aria-label="Pedido de ${esc(p.cliente)}">
      <div class="aviso__cab">
        <span class="chip chip--${chip}">${texto}</span>
        <span class="aviso__meta">Pedido el ${fechaCorta(p.creado)}</span>
      </div>
      <div>
        <h3>${esc(p.cliente)}</h3>
        <p class="aviso__prod">Pack ${esc(p.oferta_nombre)}${p.cantidad > 1 ? ` × ${p.cantidad}` : ''}</p>
      </div>
      ${p.nota ? `<p class="pedido__nota"><b>Nota:</b> ${esc(p.nota)}</p>` : ''}
      <div class="pedido__contacto">
        ${p.telefono ? `<span>WhatsApp ${esc(p.telefono)}</span>` : '<span>Sin WhatsApp cargado</span>'}
        ${p.email ? `<span>${esc(p.email)}</span>` : ''}
      </div>
      ${acciones || wa ? `<div class="aviso__acc">${acciones}${wa
        ? `<a class="btn btn--wa btn--chico" href="${esc(wa)}" target="_blank" rel="noopener">${icono('whatsapp')} Mandar por WhatsApp</a>` : ''}</div>` : ''}
    </article>`;
}

export function panelPedidos(S) {
  const lista = S.pedidos.filter((p) => p.estado === S.pestanaPedidos);
  if (!lista.length) {
    const [t, p] = PESTANAS_PEDIDOS.find((x) => x.id === S.pestanaPedidos).vacio;
    return `<div class="vacio"><h3>${t}</h3><p>${p}</p></div>`;
  }
  return `<div class="lista-avisos">${lista.map(tarjetaPedido).join('')}</div>`;
}

// ---------- Ofertas (admin) ----------

export function grillaOfertas(S) {
  if (!S.ofertas.length) {
    return `<div class="tarjeta vacio" style="grid-column:1/-1"><h3>No hay ofertas.</h3>
      <p>Creá el primer pack: aparece en la tienda para que tus clientes lo pidan.</p>
      <button class="btn btn--lima" type="button" data-accion="nueva-oferta">${icono('mas')} Nueva oferta</button></div>`;
  }
  return S.ofertas.map((o) => {
    const visibles = o.items.slice(0, 4);
    const resto = o.items.length - visibles.length;
    return `
    <article class="tarjeta oferta-adm ${o.activa ? '' : 'oferta-adm--oculta'}">
      <div class="oferta-adm__cab">
        <div class="oferta-adm__chips">
          ${o.activa ? '<span class="chip chip--ok">Visible</span>' : '<span class="chip chip--cerrado">Oculta</span>'}
          ${o.destacado ? '<span class="chip chip--pide">Más vendido</span>' : ''}
        </div>
        <span class="oferta-adm__desc">−${o.descuento}%</span>
      </div>
      <div>
        <h3>Pack ${esc(o.nombre)}</h3>
        ${o.para ? `<p class="oferta-adm__para">Para: ${esc(o.para)}</p>` : ''}
      </div>
      <ul>${visibles.map((i) => `<li>${esc(i)}</li>`).join('')}${resto > 0 ? `<li>y ${resto} más</li>` : ''}</ul>
      <div class="oferta-adm__acc">
        <button class="btn btn--contorno btn--chico" type="button" data-accion="editar-oferta" data-id="${o.id}">${icono('editar')} Editar</button>
        <button class="btn btn--fantasma btn--chico" type="button" data-accion="alternar-oferta" data-id="${o.id}">${o.activa ? `${icono('ojo-no')} Ocultar` : `${icono('ojo')} Mostrar`}</button>
        <button class="btn btn--peligro btn--chico" type="button" data-accion="borrar-oferta" data-id="${o.id}" aria-label="Borrar el pack ${esc(o.nombre)}">Borrar</button>
      </div>
    </article>`;
  }).join('');
}
