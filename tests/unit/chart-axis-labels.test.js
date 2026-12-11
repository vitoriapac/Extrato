import test from 'node:test';
import assert from 'node:assert/strict';
import { showAxisLabel } from '../../src/ui/primitives/charts/chart-size.js';

const shown = (count, width) =>
  Array.from({ length: count }, (_, i) => i).filter(i => showAxisLabel(i, count, width));

test('datas do eixo: todas quando cabem; no celular pulam e a mais recente fica', () => {
  assert.deepEqual(shown(8, 444), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(shown(8, 270), [1, 3, 5, 7]);
  assert.deepEqual(shown(1, 270), [0]);
});
