import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Router } from '../src/http/router.js';

test('router: parámetros, método inválido y rutas inexistentes', () => {
  const r = new Router().get('/api/x/:id', () => 'ok').post('/api/x/:id/y', () => 'y');
  assert.deepEqual(r.buscar('GET', '/api/x/42').params, { id: '42' });
  assert.equal(r.buscar('DELETE', '/api/x/42').metodoInvalido, true);
  assert.equal(r.buscar('GET', '/api/z'), null);
  assert.ok(r.buscar('POST', '/api/x/1/y'));
});
