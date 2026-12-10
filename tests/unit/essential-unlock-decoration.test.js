import test from 'node:test';
import assert from 'node:assert/strict';
import { createUnlockNotifier, decorateAdvancedReveals } from '../../src/ui/essential-mode.js';
import { ADVANCED_UNLOCK_RULES } from '../../src/domain/analytics/advanced-unlocks.js';

// DOM mínimo: irmãos numa lista, o bastante para before/remove e as consultas usadas.
function makeDoc() {
  const list = [];
  const blocks = () => list.filter(el => el.dataset.advanced !== undefined);
  const doc = {
    querySelectorAll(sel) {
      if (sel === '[data-advanced]') return blocks();
      if (sel === '.advanced-locked') return list.filter(el => el.className === 'advanced-locked');
      const key = /"([^"]+)"/.exec(sel)?.[1];
      if (sel.startsWith('[data-advanced-key'))
        return blocks().filter(el => el.dataset.advancedKey === key);
      return list.filter(
        el => el.className === 'advanced-locked' && el.dataset.advancedFor === key
      );
    },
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
        attrs: {},
        setAttribute: (k, v) => (el.attrs[k] = v),
        closest: () => el.panel ?? null,
        before: n => {
          n.panel = el.panel;
          list.splice(list.indexOf(el), 0, n);
        },
        remove: () => list.splice(list.indexOf(el), 1),
      };
      return el;
    },
  };
  return { doc, list };
}

function setup(key, count = 1) {
  const { doc, list } = makeDoc();
  const blocks = Array.from({ length: count }, () => {
    const block = doc.createElement();
    block.dataset.advanced = ADVANCED_UNLOCK_RULES[key].label;
    block.dataset.advancedKey = key;
    list.push(block);
    return block;
  });
  return { block: blocks[0], blocks, list, root: /** @type {any} */ (doc) };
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
  const line = list.find(el => el.className === 'advanced-locked');
  assert.equal(line.className, 'advanced-locked');
  assert.match(
    line.textContent,
    /^Retenção por tópico · fica confiável com 10 revisões concluídas \(você tem 4\)$/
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

test('mesma chave em dois painéis: uma linha por painel; parcial e completa convergem; "Ver mesmo assim" abre os dois', () => {
  const { doc, list } = makeDoc();
  const panels = ['desempenho', 'planejamento'].map(id => {
    const block = doc.createElement();
    block.dataset.advanced = ADVANCED_UNLOCK_RULES['e-se'].label;
    block.dataset.advancedKey = 'e-se';
    block.panel = { id };
    list.push(block);
    return block;
  });
  const ctx = { essentialOn: true, unlocks: unlocks('e-se', false, 0) };
  const lines = () => list.filter(el => el.className === 'advanced-locked');
  decorateAdvancedReveals(/** @type {any} */ (doc), ctx);
  assert.deepEqual(
    lines().map(l => l.panel.id),
    ['desempenho', 'planejamento']
  );
  // Render parcial só do painel do plano: refaz a linha dele sem duplicar.
  const partial = {
    querySelectorAll: sel =>
      doc.querySelectorAll(sel).filter(el => el.panel?.id === 'planejamento'),
  };
  decorateAdvancedReveals(/** @type {any} */ (partial), ctx);
  assert.equal(lines().length, 2);
  decorateAdvancedReveals(/** @type {any} */ (doc), ctx);
  assert.equal(lines().length, 2);
  lines()[0].children[0].listeners.click();
  assert.equal(panels[0].hidden, false);
  assert.equal(panels[1].hidden, false);
  assert.equal(lines().length, 0);
});

test('"Ver mesmo assim" leva o rótulo da análise no nome acessível', () => {
  const { block, list, root } = setup('cronobiologia');
  decorateAdvancedReveals(root, { essentialOn: true, unlocks: unlocks('cronobiologia', false) });
  const button = list.find(el => el.className === 'advanced-locked').children[0];
  assert.equal(button.attrs['aria-label'], 'Ver mesmo assim: Horários do dia');
  assert.equal(block.hidden, true);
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

test('duas ocorrências da mesma chave: uma só linha, e "Ver mesmo assim" abre as duas', () => {
  const { blocks, list, root } = setup('metas-avancadas', 2);
  decorateAdvancedReveals(root, {
    essentialOn: true,
    unlocks: unlocks('metas-avancadas', false, 1),
  });
  assert.equal(list.filter(el => el.className === 'advanced-locked').length, 1);
  assert.ok(blocks.every(b => b.hidden));
  list[0].children[0].listeners.click();
  assert.ok(blocks.every(b => !b.hidden));
  assert.equal(list.filter(el => el.className === 'advanced-locked').length, 0);
});

test('uma vez liberado, o bloco não volta a bloquear quando a evidência cai, nem depois de recarregar', () => {
  const storage = fakeStorage();
  const notifier = createUnlockNotifier({ storage });
  notifier.notify(make(), true);
  notifier.notify(make('retencao'), true);
  const first = setup('retencao');
  decorateAdvancedReveals(first.root, {
    essentialOn: true,
    unlocks: unlocks('retencao', false, 0),
    released: notifier.released(),
  });
  assert.equal(first.block.hidden, false);
  assert.equal(first.list.length, 1);
  // "Recarregar": notificador novo sobre o mesmo armazenamento, bloco novo.
  const reloaded = setup('retencao');
  decorateAdvancedReveals(reloaded.root, {
    essentialOn: true,
    unlocks: unlocks('retencao', false, 0),
    released: createUnlockNotifier({ storage }).released(),
  });
  assert.equal(reloaded.block.hidden, false);
  assert.equal(reloaded.list.length, 1);
});

test('sem armazenamento (demonstração e modo de teste) nada é gravado, anunciado ou lembrado', () => {
  const writes = [];
  const spy = { getItem: () => null, setItem: (...a) => writes.push(a) };
  const isolated = createUnlockNotifier({ storage: null });
  assert.equal(isolated.notify(make('retencao'), true), null);
  assert.equal(isolated.notify(make('retencao', 'retratos'), true), null);
  assert.deepEqual(isolated.released(), []);
  assert.equal(writes.length, 0);
  // O armazenamento real continua vazio: um perfil real depois da demonstração começa do zero.
  const real = createUnlockNotifier({ storage: spy });
  assert.equal(real.notify(make(), true), null);
  assert.equal(real.released().length, 0);
});

test('análise liberada pelo plano Pro abre na hora, com aviso de poucos dados no lugar do bloqueio', () => {
  const { block, list, root } = setup('banca-ritmo');
  decorateAdvancedReveals(root, {
    essentialOn: true,
    unlocks: unlocks('banca-ritmo', false, 30),
    planReleased: ['banca-ritmo'],
  });
  assert.equal(block.hidden, false);
  const note = list.find(el => el.className === 'advanced-locked advanced-lowdata');
  assert.match(
    note.textContent,
    /^Poucos dados ainda: Banca, ritmo e refeitas fica confiável com 100 .* \(você tem 30\)\.$/
  );
  assert.equal(note.children.length, 0, 'sem "Ver mesmo assim": já está aberta');
});
