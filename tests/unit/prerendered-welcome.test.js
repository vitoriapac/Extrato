import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { h } from 'preact';
import { render } from 'preact-render-to-string';
import { NextActionCard } from '../../src/ui/tabs/dashboard/NextActionCard.js';

const indexHtml = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const bootstrapJs = readFileSync(new URL('../../src/theme-bootstrap.js', import.meta.url), 'utf8');

test('cartão de boas-vindas no index.html é igual ao que o NextActionCard renderiza', () => {
  const block = indexHtml.match(
    /<div id="overviewNextAction"><!--[^>]*-->(.*?)<\/div>\s*<div id="dailyExecutionDashboard">/s
  );
  assert.ok(block, 'cópia do cartão não encontrada dentro de #overviewNextAction');
  const expected = render(h(NextActionCard, { model: null, emptyState: { isFirstRun: true } }));
  assert.equal(
    block[1].replace(' data-prerendered-welcome', ''),
    expected,
    'O cartão mudou: atualize a cópia em index.html (#overviewNextAction).'
  );
  assert.match(indexHtml, /html\[data-returning\] \[data-prerendered-welcome\]\{display:none\}/);
  // Enquanto a cópia está na tela, o cabeçalho fica no estado de primeiro acesso (header-renderer), sem pulo.
  assert.match(
    indexHtml,
    /body:has\(\[data-prerendered-welcome\]\) :is\(\.statement-body,#examCountdownBlock\)\{display:none\}/
  );
  // O fade de entrada do painel começa em opacidade 0, e texto invisível não conta para o LCP.
  assert.match(
    indexHtml,
    /body:has\(\[data-prerendered-welcome\]\) #panel-dashboard\{animation:none\}/
  );
});

function returningFlag({ keys = [], hash = '', search = '' } = {}) {
  const attrs = {};
  const storage = {
    get length() {
      return keys.length;
    },
    key: i => keys[i] ?? null,
    getItem: () => null,
  };
  runInNewContext(bootstrapJs, {
    localStorage: storage,
    location: { hash, search },
    window: { matchMedia: () => ({ matches: false }) },
    document: { documentElement: { setAttribute: (name, value) => (attrs[name] = value) } },
  });
  return 'data-returning' in attrs;
}

test('theme-bootstrap só mostra o cartão pronto na primeira visita à Visão geral', () => {
  assert.equal(returningFlag(), false);
  assert.equal(returningFlag({ hash: '#dashboard', keys: ['bb-premium-theme'] }), false);
  assert.equal(returningFlag({ keys: ['bb-premium-study-data'] }), true);
  assert.equal(returningFlag({ keys: ['bb-premium-mode'] }), true);
  assert.equal(returningFlag({ hash: '#hoje' }), true);
  assert.equal(returningFlag({ search: '?demo=1' }), true);
});
