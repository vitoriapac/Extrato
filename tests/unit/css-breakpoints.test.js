import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// Cortes: celular pequeno, celular, tablet, desktop; 1279 só para a barra de abas e a faixa da demo.
// min-width é sempre o corte + 1.
const MAX = new Set([480, 640, 760, 1023, 1279]);
const MIN = new Set([641, 761, 1024]);

test('os @media de largura usam só os quatro cortes da escala', () => {
  const stray = ['styles/app.css', 'styles/tailwind.input.css', 'styles/public-pages.css'].flatMap(
    file =>
      [...readFileSync(file, 'utf8').matchAll(/\((max|min)-width:\s*(\d+)px\)/g)]
        .filter(([, kind, width]) => !(kind === 'max' ? MAX : MIN).has(Number(width)))
        .map(([media]) => `${file} ${media}`)
  );
  assert.deepEqual(stray, [], 'Use 480 / 640 / 760 / 1023 / 1279 (max) ou 641 / 761 / 1024 (min).');
});
