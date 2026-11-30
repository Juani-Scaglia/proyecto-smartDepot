import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularCiclo, diffDias, sumarDias } from '../src/logica.js';

test('con una sola compra todavía no hay promedio', () => {
  const c = calcularCiclo(['2026-01-01']);
  assert.equal(c.promedioDias, null);
  assert.equal(c.fechaAviso, null);
});

test('compra cada 2 semanas → avisa a la semana y media', () => {
  const c = calcularCiclo(['2026-01-01', '2026-01-15']);
  assert.equal(c.promedioDias, 14);
  assert.equal(c.fechaAviso, '2026-01-25');      // 10 días (75% de 14 = 10.5 → 10)
  assert.equal(c.proximaEstimada, '2026-01-29');
});

test('promedia los intervalos y desordena/duplica fechas sin problema', () => {
  const c = calcularCiclo(['2026-01-21', '2026-01-01', '2026-01-11', '2026-01-11']);
  assert.equal(c.compras, 3);
  assert.equal(c.promedioDias, 10);
});

test('solo usa los últimos N intervalos', () => {
  // intervalos: 30, 30, 10, 10
  const c = calcularCiclo(['2026-01-01', '2026-01-31', '2026-03-02', '2026-03-12', '2026-03-22'], { ventana: 2 });
  assert.equal(c.promedioDias, 10);
});

test('fechas a través de cambio de mes/año', () => {
  assert.equal(diffDias('2025-12-25', '2026-01-08'), 14);
  assert.equal(sumarDias('2026-02-20', 10), '2026-03-02');
});
