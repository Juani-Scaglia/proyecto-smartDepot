// Cálculos puros (sin base de datos), fáciles de testear.
// Las fechas se manejan como strings 'YYYY-MM-DD'.

const DIA_MS = 86_400_000;

const aMs = (fecha) => {
  const [a, m, d] = fecha.split('-').map(Number);
  return Date.UTC(a, m - 1, d);
};
const aFecha = (ms) => new Date(ms).toISOString().slice(0, 10);

export const diffDias = (desde, hasta) => Math.round((aMs(hasta) - aMs(desde)) / DIA_MS);
export const sumarDias = (fecha, dias) => aFecha(aMs(fecha) + Math.round(dias) * DIA_MS);

/** Fecha de hoy en hora local, como 'YYYY-MM-DD'. */
export const hoyISO = () => new Date().toLocaleDateString('sv-SE');

export const esFecha = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(aMs(s));

/**
 * Dado el historial de fechas de compra de UN cliente para UN producto,
 * calcula cada cuánto compra y cuándo hay que avisarle.
 *
 * - Varias compras el mismo día cuentan como una sola.
 * - Se promedian solo los últimos `ventana` intervalos, así el sistema
 *   se adapta si el cliente cambia su ritmo de consumo.
 * - El aviso sale al `umbral` del ciclo (0.75 → compra cada 14 días, aviso al día ~10-11).
 */
export function calcularCiclo(fechas, { umbral = 0.75, ventana = 6 } = {}) {
  const dias = [...new Set(fechas)].sort();
  const ultimaCompra = dias.at(-1) ?? null;
  const base = { compras: dias.length, ultimaCompra, promedioDias: null, fechaAviso: null, proximaEstimada: null };
  if (dias.length < 2) return base; // con una sola compra todavía no hay "ritmo"

  const intervalos = [];
  for (let i = 1; i < dias.length; i++) intervalos.push(diffDias(dias[i - 1], dias[i]));
  const recientes = intervalos.slice(-ventana);
  const promedioDias = recientes.reduce((a, b) => a + b, 0) / recientes.length;

  return {
    ...base,
    intervalos: recientes,
    promedioDias,
    fechaAviso: sumarDias(ultimaCompra, Math.max(1, Math.floor(promedioDias * umbral))),
    proximaEstimada: sumarDias(ultimaCompra, promedioDias),
  };
}
