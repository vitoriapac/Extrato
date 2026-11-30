import test from 'node:test';
import assert from 'node:assert/strict';
import { createUnlockNotifier, decorateAdvancedReveals } from '../../src/ui/essential-mode.js';
import { ADVANCED_UNLOCK_RULES } from '../../src/domain/analytics/advanced-unlocks.js';

// DOM mínimo: irmãos numa lista, o bastante para before/remove/previousElementSibling.
function makeDoc() {
  const list = [];
  const doc = {
    createElement() {
      const el = {
        ownerDocument: doc,
        dataset: {},
        hidden: false,
        children: [],
        listeners: {},
        classList: {
          contains: c => el.className.split(' ').includes(c),
          add: c => (el.className = `${el.className} ${c}`.trim()),
        },
        className: '',
        textContent: '',
        matches: () => false,
        focus() {},
        addEventListener: (t, fn) => (el.listeners[t] = fn),
        append: c => el.children.push(c),
        before: n => list.splice(list.indexOf(el), 0, n),
        remove: () => list.splice(list.indexOf(el), 1),
        get previousElementSibling() {
          return list[list.indexOf(el) - 1] ?? null;
        },
      };
      return el;
    },
  };
  return { doc, list };
}

function setup(key) {
  const { doc, list } = makeDoc();
  const block = doc.createElement();
  block.dataset.advanced = ADVANCED_UNLOCK_RULES[key].label;
  block.dataset.advancedKey = key;
  list.push(block);
  const root = /** @type {any} */ ({
    querySelectorAll: sel =>
      sel === '.advanced-locked' ? list.filter(el => el.className === 'advanced-locked') : [block],
  });
  return { block, list, root };
}

/** @returns {any} */
const unlocks = (key, unlocked, have = 4) => ({
  [key]: {
    unlocked,
    have,
    need: ADVANCED_UNLOCK_RULES[key].need,
    unitLabel: 'revisões concluídas',
  },
});

test('bloco bloqueado no Essencial some atrás da linha de bloqueio e "Ver mesmo assim" o abre para sempre', () => {
  const { block, list, root } = setup('retencao');
  const ctx = { essentialOn: true, unlocks: unlocks('retencao', false) };
  decorateAdvancedReveals(root, ctx);
  assert.equal(block.hidden, true);
  const line = list[0];
  assert.equal(line.className, 'advanced-locked');
  assert.match(
    line.textContent,
    /^Retenção por tópico · libera com 10 revisões concluídas \(você tem 4\)$/
  );
  const button = line.children[0];
  assert.equal(button.textContent, 'Ver mesmo assim');
  button.listeners.click();
  assert.equal(block.hidden, false);
  assert.equal(list.length, 1);
  decorateAdvancedReveals(root, ctx);
  assert.equal(block.hidden, false);
  assert.equal(list.length, 1);
});

test('chave liberada ou essencial desligado: nada escondido e nenhuma linha de bloqueio', () => {
  const open = setup('mapa-lacunas');
  decorateAdvancedReveals(open.root, {
    essentialOn: true,
    unlocks: unlocks('mapa-lacunas', true, 100),
  });
  assert.equal(open.block.hidden, false);
  assert.equal(open.list.length, 1);
  const off = setup('e-se');
  decorateAdvancedReveals(off.root, { essentialOn: true, unlocks: unlocks('e-se', false, 0) });
  assert.equal(off.block.hidden, true);
  decorateAdvancedReveals(off.root, { essentialOn: false, unlocks: unlocks('e-se', false, 0) });
  assert.equal(off.block.hidden, false);
  assert.equal(off.list.length, 1);
});

test('bloco sem chave conhecida fica sempre liberado', () => {
  const { block, list, root } = setup('retencao');
  delete block.dataset.advancedKey;
  decorateAdvancedReveals(root, { essentialOn: true, unlocks: unlocks('retencao', false) });
  assert.equal(block.hidden, false);
  assert.equal(list.length, 1);
});

const fakeStorage = () => {
  const data = {};
  return { getItem: k => data[k] ?? null, setItem: (k, v) => (data[k] = v) };
};
/** @returns {any} */
const make = (...open) =>
  Object.fromEntries(
    Object.keys(ADVANCED_UNLOCK_RULES).map(k => [
      k,
      { unlocked: open.includes(k), have: 0, need: 1, unitLabel: '' },
    ])
  );

test('aviso: primeira chamada é silenciosa; depois anuncia uma ou várias análises novas', () => {
  const notifier = createUnlockNotifier({ storage: fakeStorage() });
  assert.equal(notifier.notify(make('mapa-lacunas', 'banca-ritmo', 'e-se'), true), null);
  assert.equal(notifier.notify(make('mapa-lacunas', 'banca-ritmo', 'e-se'), true), null);
  assert.equal(
    notifier.notify(make('mapa-lacunas', 'banca-ritmo', 'e-se', 'retencao'), true),
    'Nova análise liberada: Retenção por tópico'
  );
  assert.equal(
    notifier.notify(
      make('mapa-lacunas', 'banca-ritmo', 'e-se', 'retencao', 'retratos', 'adaptacoes'),
      true
    ),
    '2 análises liberadas'
  );
});

test('aviso: com o essencial desligado atualiza em silêncio e não anuncia ao religar', () => {
  const notifier = createUnlockNotifier({ storage: fakeStorage() });
  notifier.notify(make(), true);
  assert.equal(notifier.notify(make('retencao'), false), null);
  assert.equal(notifier.notify(make('retencao'), true), null);
});

test('aviso: armazenamento indisponível não quebra nem anuncia', () => {
  const broken = {
    getItem() {
      throw new Error('negado');
    },
    setItem() {
      throw new Error('negado');
    },
  };
  assert.equal(createUnlockNotifier({ storage: broken }).notify(make('retencao'), true), null);
});
