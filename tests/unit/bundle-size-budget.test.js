import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const src = resolve(root, 'src');
const gzipOf = path => gzipSync(readFileSync(path)).length;

// Orçamento em bytes gzip, ~10% acima do tamanho medido. Ao estourar: reduza o bundle ou suba o limite de propósito.
const BUDGET_GZIP = {
  // demo, landing e report levam os rótulos e a lista da nuvem dos editais (~300 presets em 05/12/2026: demo 71.995, report 25.793).
  'demo.bundle.js': 79_000,
  'help.bundle.js': 46_000,
  'landing.bundle.js': 25_500,
  'report.bundle.js': 28_500,
  // Índice leve de metadados (~10 KB gzip); o conteúdo completo de cada edital é baixado sob demanda em /catalog/<id>.json.
  'exam-catalog.bundle.js': 25_000,
  'tools.bundle.js': 32_000,
};

for (const [name, limit] of Object.entries(BUDGET_GZIP)) {
  test(`${name} cabe no orçamento de ${limit.toLocaleString('pt-BR')} bytes gzip`, () => {
    const gzip = gzipOf(resolve(src, name));
    assert.ok(
      gzip <= limit,
      `${name} está com ${gzip} bytes gzip (limite ${limit}). Rode npm run report:bundle.`
    );
  });
}

// O app é ESM com divisão de código. A abertura baixa o bundle principal e os pedaços que ele
// pré-carrega (modulepreload no index.html); o resto só desce quando a tela abre.
// Em 2026-11-27: antes da divisão 678.196; depois 636.748 (principal 587.844). Limite ~5% acima.
// Em 2026-12-06: 670.360 com a prévia do ciclo vindo do gerador público; limite subiu 2.000.
// Em 2026-12-11: 657.558 com os perfis de prova fora da abertura; limite desceu 8.000.
// Em 2026-12-15: 479.802 -> 424.689 com Disciplinas e Revisões sob demanda; limite ~5% acima.
// Em 2026-12-16: 424.689 -> 368.121 com Desempenho sob demanda; limite ~5% acima.
const STARTUP_BUDGET_GZIP = 386_000;

test(`abertura do app (principal + pré-carregados) cabe em ${STARTUP_BUDGET_GZIP.toLocaleString('pt-BR')} bytes gzip`, () => {
  const index = readFileSync(resolve(root, 'index.html'), 'utf8');
  const preloaded = [...index.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map(
    match => match[1]
  );
  assert.ok(preloaded.length > 0, 'index.html sem modulepreload: rode npm run build.');
  const total =
    gzipOf(resolve(src, 'app.bundle.js')) +
    preloaded.reduce((sum, path) => sum + gzipOf(resolve(root, path)), 0);
  assert.ok(
    total <= STARTUP_BUDGET_GZIP,
    `abertura está com ${total} bytes gzip (limite ${STARTUP_BUDGET_GZIP}).`
  );
});

test('service-worker.js não pré-carrega o catálogo pesado de editais no install do PWA', () => {
  const sw = readFileSync(resolve(root, 'service-worker.js'), 'utf8');
  const shell = sw.match(/const APP_SHELL = \[([\s\S]*?)\];/)?.[1] || '';
  assert.ok(
    shell.includes('src/demo.bundle.js'),
    'APP_SHELL deve preservar demo.bundle.js para offline F11.'
  );
  assert.equal(
    /exam-catalog\.bundle\.js/.test(shell),
    false,
    'exam-catalog.bundle.js não pode entrar no pré-cache síncrono.'
  );
  assert.equal(
    /chunks\/exam-presets-/.test(shell),
    false,
    'chunks/exam-presets-* não pode entrar no pré-cache síncrono.'
  );
});

test('src/chunks/ não contém monolitos exam-presets-*.js nem chunks acima de 300 KB gzip', () => {
  const chunkDir = resolve(src, 'chunks');
  const chunkFiles = readdirSync(chunkDir);
  assert.equal(
    chunkFiles.some(name => /^exam-presets-.*\.js$/.test(name)),
    false,
    'src/chunks/ não deve empacotar exam-presets-*.js no bundle do app.'
  );
  for (const name of chunkFiles) {
    if (!name.endsWith('.js')) continue;
    const gzip = gzipOf(resolve(chunkDir, name));
    assert.ok(gzip <= 300_000, `src/chunks/${name} excedeu 300.000 bytes gzip (${gzip}).`);
  }
});
