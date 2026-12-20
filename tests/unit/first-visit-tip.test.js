import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIRST_VISIT_TIPS,
  FIRST_VISIT_TIPS_KEY,
  dismissFirstVisitTip,
  syncFirstVisitTip,
} from '../../src/ui/components/first-visit-tip.js';

// Documento mínimo: um painel por aba e o único seletor que o módulo consulta.
function fakeDocument(tabs) {
  let tip = null;
  const panels = Object.fromEntries(
    tabs.map(tab => [
      `panel-${tab}`,
      {
        html: '',
        insertAdjacentHTML(_where, html) {
          this.html = html + this.html;
          tip = { tab, remove: () => ((this.html = ''), (tip = null)) };
        },
      },
    ])
  );
  return /** @type {any} */ ({
    panels,
    getElementById: id => panels[id] || null,
    querySelector: () => tip,
  });
}

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return { getItem: key => data[key] ?? null, setItem: (key, value) => (data[key] = value), data };
}

test('dica de primeira visita aparece só para iniciante e some depois de dispensada', () => {
  const doc = fakeDocument(['agenda', 'questoes', 'dashboard']);
  const storage = memoryStorage();

  syncFirstVisitTip(doc, 'agenda', { isBeginner: true, storage });
  assert.match(doc.panels['panel-agenda'].html, /data-first-visit-tip="agenda"/);
  assert.match(doc.panels['panel-agenda'].html, new RegExp(FIRST_VISIT_TIPS.agenda.title));

  // Trocar de aba leva a dica junto: só uma na tela.
  syncFirstVisitTip(doc, 'questoes', { isBeginner: true, storage });
  assert.equal(doc.panels['panel-agenda'].html, '');
  assert.match(doc.panels['panel-questoes'].html, /data-first-visit-tip="questoes"/);

  dismissFirstVisitTip('questoes', storage);
  assert.deepEqual(JSON.parse(storage.data[FIRST_VISIT_TIPS_KEY]), ['questoes']);
  syncFirstVisitTip(doc, 'questoes', { isBeginner: true, storage });
  assert.equal(doc.panels['panel-questoes'].html, '');

  // Quem já registrou estudo não vê dicas; a Visão geral não tem dica.
  syncFirstVisitTip(doc, 'agenda', { isBeginner: false, storage });
  assert.equal(doc.panels['panel-agenda'].html, '');
  syncFirstVisitTip(doc, 'dashboard', { isBeginner: true, storage });
  assert.equal(doc.panels['panel-dashboard'].html, '');
});

test('dica de primeira visita tolera storage ilegível ou que lança erro', () => {
  const doc = fakeDocument(['agenda']);
  const broken = {
    getItem: () => {
      throw new Error('bloqueado');
    },
    setItem: () => {
      throw new Error('bloqueado');
    },
  };
  assert.doesNotThrow(() => dismissFirstVisitTip('agenda', broken));
  syncFirstVisitTip(doc, 'agenda', { isBeginner: true, storage: broken });
  assert.match(doc.panels['panel-agenda'].html, /data-first-visit-tip/);

  const garbage = memoryStorage({ [FIRST_VISIT_TIPS_KEY]: '{not json' });
  syncFirstVisitTip(doc, 'agenda', { isBeginner: true, storage: garbage });
  assert.match(doc.panels['panel-agenda'].html, /data-first-visit-tip/);
});
