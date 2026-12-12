import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { h } from 'preact';
import { render } from 'preact-render-to-string';
import { InputField, TextareaField } from '../../src/ui/primitives/input-field.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

// Catracas de padronização visual em src/ui/ (fora de primitives/). Ao migrar, reduza os limites.
const RAW_SELECT_BASELINE = 0;
const RAW_TEXTAREA_BASELINE = 0;
const RAW_INPUT_BASELINE = 3;
// +1: notas da Leitura da preparação; o cartão sai como HTML fixo e o Collapsible precisa do Preact ativo.
const RAW_DETAILS_BASELINE = 14;
const INNER_HTML_BASELINE = 1;
const SIDE_TAB_CSS_BASELINE = 0;

function listUiFiles(dir) {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return listUiFiles(path);
    return /\.(ts|tsx)$/.test(name) && !name.includes('.test.') ? [path] : [];
  });
}

test('InputField e TextareaField renderizam label, hint, aria-invalid e role="alert" no erro', () => {
  const inputHtml = render(
    h(InputField, {
      id: 'campoTeste',
      label: 'Nome da etapa',
      hint: 'Informe até 80 caracteres.',
      error: 'Campo obrigatório.',
    })
  );
  assert.match(inputHtml, /for="campoTeste"/);
  assert.match(inputHtml, /aria-invalid="true"/);
  assert.match(inputHtml, /aria-describedby="campoTeste-hint campoTeste-error"/);
  assert.match(inputHtml, /role="alert"/);
  assert.match(inputHtml, /Campo obrigatório\./);

  const textareaHtml = render(
    h(TextareaField, {
      id: 'areaTeste',
      label: 'Enunciado',
      hideLabel: true,
    })
  );
  assert.match(textareaHtml, /class="sr-only"/);
  assert.match(textareaHtml, /id="areaTeste"/);
});

test('catraca visual: <select>, <details> crus e innerHTML não aumentam em src/ui/', () => {
  const sep = join('a', 'b').slice(1, 2);
  const nonPrimitives = listUiFiles(join(root, 'src', 'ui')).filter(
    file => !file.includes(`${sep}primitives${sep}`)
  );
  const tsxFiles = nonPrimitives.filter(f => f.endsWith('.tsx'));
  const tsFiles = nonPrimitives.filter(f => f.endsWith('.ts'));

  const count = (files, pattern) =>
    files.reduce((sum, file) => sum + (readFileSync(file, 'utf8').match(pattern) || []).length, 0);

  const rawSelect = count(tsxFiles, /<select\b/g);
  const rawTextarea = count(tsxFiles, /<textarea\b/g);
  const rawInput = count(tsxFiles, /<input\b(?![^>]*type=["'](?:checkbox|radio|file|range)["'])/g);
  const rawDetails = count(tsxFiles, /<details\b/g);
  const innerHTML = count(tsFiles, /\.innerHTML\s*[+=]?=/g);

  assert.ok(
    rawSelect <= RAW_SELECT_BASELINE,
    `<select> cru subiu para ${rawSelect} (limite ${RAW_SELECT_BASELINE}). Use SelectField.`
  );
  assert.ok(
    rawTextarea <= RAW_TEXTAREA_BASELINE,
    `<textarea> cru subiu para ${rawTextarea} (limite ${RAW_TEXTAREA_BASELINE}). Use TextareaField.`
  );
  assert.ok(
    rawInput <= RAW_INPUT_BASELINE,
    `<input> de texto/número/data cru subiu para ${rawInput} (limite ${RAW_INPUT_BASELINE}). Use InputField.`
  );
  assert.ok(
    rawDetails <= RAW_DETAILS_BASELINE,
    `<details> cru subiu para ${rawDetails} (limite ${RAW_DETAILS_BASELINE}). Use Collapsible.`
  );
  assert.ok(
    innerHTML <= INNER_HTML_BASELINE,
    `innerHTML subiu para ${innerHTML} (limite ${INNER_HTML_BASELINE}). Use Preact .tsx.`
  );

  const sideTabCount = [
    join(root, 'styles', 'app.css'),
    join(root, 'styles', 'tailwind.input.css'),
  ].reduce(
    (sum, file) => sum + (readFileSync(file, 'utf8').match(/border-left:\s*3px\b/g) || []).length,
    0
  );

  assert.ok(
    sideTabCount <= SIDE_TAB_CSS_BASELINE,
    `border-left: 3px (side-tab) subiu para ${sideTabCount} (limite ${SIDE_TAB_CSS_BASELINE}). Use borda sutil 1px ou fundo semântico.`
  );
});
