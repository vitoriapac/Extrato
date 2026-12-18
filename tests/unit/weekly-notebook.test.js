import assert from 'node:assert/strict';
import test from 'node:test';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import {
  buildWeeklyNotebook,
  formatWeeklyNotebook,
} from '../../src/application/questions/build-weekly-notebook.js';
import { WeeklyNotebookCard } from '../../src/ui/tabs/questions/WeeklyNotebookCard.js';

const names = {
  subjectName: id => ({ s1: 'Direito Constitucional', s2: 'Português' })[id] || null,
  topicName: id => ({ t1: 'Direitos fundamentais', t2: 'Crase', t3: 'Pontuação' })[id] || null,
};

test('caderno da semana: maior lacuna × impacto primeiro, baixa gravidade e sem evidência ficam fora', () => {
  const notebook = buildWeeklyNotebook(
    [
      { subjectId: 's2', topicId: 't2', mastery: 60, examImpact: 50 },
      { subjectId: 's1', topicId: 't1', mastery: 20, examImpact: 90 },
      { subjectId: 's2', topicId: 't3', mastery: 95, examImpact: 10, retention: 95, coverage: 100 },
      { subjectId: 's2', topicId: 't4' },
    ],
    { banca: ' CEBRASPE ', ...names }
  );
  assert.equal(notebook.banca, 'CEBRASPE');
  assert.deepEqual(
    notebook.items.map(item => [item.topicName, item.severity]),
    [
      ['Direitos fundamentais', 'critical'],
      ['Crase', 'medium'],
    ]
  );
  assert.equal(
    formatWeeklyNotebook(notebook),
    'Caderno da semana · banca CEBRASPE\n1. Direito Constitucional — Direitos fundamentais\n2. Português — Crase'
  );
});

test('cartão do caderno: lista com botão de copiar; vazio explica o que falta', () => {
  const filled = renderToString(
    h(WeeklyNotebookCard, {
      notebook: buildWeeklyNotebook(
        [{ subjectId: 's1', topicId: 't1', mastery: 10, examImpact: 80 }],
        {
          banca: 'FGV',
          ...names,
        }
      ),
      onCopy: () => {},
    })
  );
  assert.match(filled, /Caderno da semana/);
  assert.match(filled, /questões da FGV/);
  assert.match(filled, /Copiar lista/);
  const empty = renderToString(
    h(WeeklyNotebookCard, { notebook: { banca: null, items: [] }, onCopy: () => {} })
  );
  assert.match(empty, /registrar questões com tópico/);
  assert.doesNotMatch(empty, /Copiar lista/);
});
