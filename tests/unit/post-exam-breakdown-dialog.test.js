import test from 'node:test';
import assert from 'node:assert/strict';
import { h } from 'preact';
import { render } from 'preact-render-to-string';
import { PostExamBreakdownDialog } from '../../src/ui/components/PostExamBreakdownDialog.js';
import { PostExamCard } from '../../src/ui/components/PostExamCard.js';
import { buildPostExamModel, normalizePostExam } from '../../src/domain/planning/post-exam.js';

const examDate = '2026-11-15';
const rows = [
  { subjectId: 'pt', name: 'Português', expectedQuestions: 10 },
  { subjectId: 'dc', name: 'Direito', expectedQuestions: 20 },
];
const noop = () => {};
const bp = (subjectId, extra = {}) => ({
  subjectId,
  expectedQuestions: 10,
  priority: /** @type {'normal'} */ ('normal'),
  masteryTarget: null,
  questionWeight: 1,
  ...extra,
});

test('diálogo: questões vêm do edital e erros só aparecem em prova líquida', () => {
  const props = { open: true, rows, blueprintSubjects: [], onSave: noop, onClose: noop };
  const plain = render(h(PostExamBreakdownDialog, { ...props, net: false }));
  assert.match(plain, /value="10"/);
  assert.match(plain, /value="20"/);
  assert.doesNotMatch(plain, /Erros/);
  assert.match(render(h(PostExamBreakdownDialog, { ...props, net: true })), /Erros/);
});

test('diálogo: reabre com o detalhamento salvo e mostra a nota ponderada', () => {
  const html = render(
    h(PostExamBreakdownDialog, {
      open: true,
      rows,
      net: false,
      blueprintSubjects: [bp('pt'), bp('dc', { questionWeight: 2 })],
      initial: [
        { subjectId: 'pt', total: 10, correct: 10, wrong: null },
        { subjectId: 'dc', total: 20, correct: 10, wrong: null },
      ],
      onSave: noop,
      onClose: noop,
    })
  );
  // (10*1 + 10*2) / (10*1 + 20*2) = 60%
  assert.match(html, /Nota estimada: <strong>60%<\/strong>/);
});

const cardProps = (record, extra = {}) => {
  const model = buildPostExamModel({ examDate, today: '2026-11-18', record, ...extra.model });
  return {
    model,
    appealScheduled: false,
    onSaveAnswers: noop,
    onSaveAppeal: noop,
    onScheduleAppeal: noop,
    ...extra.props,
  };
};

test('cartão: nota parcial, mínimos e rodapé conforme os pesos', () => {
  const record = normalizePostExam({
    examDate,
    breakdown: [{ subjectId: 'pt', total: 10, correct: 4, wrong: null }],
  });
  const subjects = [bp('pt', { questionWeight: 2, minScore: 50, blockId: 'b' }), bp('dc'), bp('x')];
  const html = render(
    h(
      PostExamCard,
      cardProps(record, {
        model: {
          blueprintSubjects: subjects,
          blocks: [{ id: 'b', name: 'Específicos', minScore: 50 }],
        },
        props: { subjectNames: { pt: 'Português' }, breakdownRows: rows, onSaveBreakdown: noop },
      })
    )
  );
  assert.match(html, /nota parcial · 1 de 3 disciplinas/);
  assert.match(html, /Abaixo do mínimo em Português \(40% de 50%\)/);
  assert.match(html, /Abaixo do mínimo no bloco Específicos \(40% de 50%\)/);
  assert.match(html, /com os pesos do edital: o resultado oficial pode mudar/);
  assert.match(html, /Editar por disciplina/);
  assert.doesNotMatch(html, /Calcular nota/);
  const unweighted = render(
    h(
      PostExamCard,
      cardProps(record, {
        model: { blueprintSubjects: [bp('pt')] },
        props: { breakdownRows: rows, onSaveBreakdown: noop },
      })
    )
  );
  assert.match(unweighted, /Pelo gabarito preliminar: o resultado oficial pode mudar/);
});

test('cartão: sem disciplinas do edital não há botão de detalhar', () => {
  const record = normalizePostExam({ examDate, total: 10, correct: 5 });
  const withRows = render(
    h(PostExamCard, cardProps(record, { props: { breakdownRows: rows, onSaveBreakdown: noop } }))
  );
  assert.match(withRows, /Detalhar por disciplina/);
  assert.match(withRows, /sem pesos por disciplina/);
  const without = render(h(PostExamCard, cardProps(record, { props: { breakdownRows: [] } })));
  assert.doesNotMatch(without, /Detalhar por disciplina/);
});
