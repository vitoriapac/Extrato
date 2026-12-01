import test from 'node:test';
import assert from 'node:assert/strict';
import { h } from 'preact';
import { render } from 'preact-render-to-string';
import { PostExamAppealsDialog } from '../../src/ui/components/PostExamAppealsDialog.js';
import { PostExamCard } from '../../src/ui/components/PostExamCard.js';
import { buildPostExamModel, normalizePostExam } from '../../src/domain/planning/post-exam.js';

const examDate = '2026-11-15';
const noop = () => {};
const rows = [{ subjectId: 'pt', name: 'Português', expectedQuestions: 10 }];
const appeal = (id, extra = {}) => ({
  id,
  question: id,
  subjectId: null,
  reason: '',
  status: 'preparando',
  ...extra,
});

const dialogProps = (extra = {}) => ({
  open: true,
  appeals: [],
  subjectOptions: rows,
  appealDeadline: null,
  appealDaysLeft: null,
  appealScheduled: false,
  onSave: noop,
  onSaveAppeal: noop,
  onScheduleAppeal: noop,
  onClose: noop,
  ...extra,
});

const card = (record, today = '2026-11-18') =>
  render(
    h(PostExamCard, {
      model: buildPostExamModel({ examDate, today, record }),
      appealScheduled: false,
      onSaveAnswers: noop,
      onSaveAppeal: noop,
      onScheduleAppeal: noop,
    })
  );

test('diálogo: lista os recursos com disciplina, situação e adicionar desabilitado', () => {
  const html = render(
    h(
      PostExamAppealsDialog,
      dialogProps({
        appeals: [
          appeal('42', { subjectId: 'pt', reason: 'Duas corretas', status: 'enviado' }),
          appeal('7', { subjectId: 'saiu' }),
        ],
      })
    )
  );
  assert.match(html, /Recurso da questão 42/);
  assert.match(html, /Duas corretas/);
  assert.match(html, /<option selected value="enviado">Enviado/);
  for (const label of ['Preparando', 'Deferido', 'Indeferido'])
    assert.match(html, new RegExp(label));
  assert.match(html, /<option selected value="saiu">saiu<\/option>/);
  assert.match(html, /<button[^>]*disabled[^>]*>Adicionar/);
});

test('diálogo: prazo e agendamento da véspera ficam dentro', () => {
  const html = render(
    h(PostExamAppealsDialog, dialogProps({ appealDeadline: '2026-11-20', appealDaysLeft: 2 }))
  );
  assert.match(html, /Prazo final/);
  assert.match(html, /Faltam 2 dias\./);
  assert.match(html, /Pôr na Agenda/);
  const scheduled = render(
    h(
      PostExamAppealsDialog,
      dialogProps({ appealDeadline: '2026-11-20', appealDaysLeft: 2, appealScheduled: true })
    )
  );
  assert.match(scheduled, /Na Agenda/);
});

test('cartão: resumo dos recursos só aparece quando há recursos; prazo só no resumo', () => {
  const record = normalizePostExam({
    examDate,
    appealDeadline: '2026-11-20',
    appeals: [appeal('1', { status: 'enviado' }), appeal('2'), appeal('3')],
  });
  const html = card(record);
  assert.match(html, /3 recursos · 1 enviado · prazo em 2 dias/);
  assert.match(html, /Faltam 2 dias\./);
  assert.match(html, /Recursos<\/button>/);
  const none = card(normalizePostExam({ examDate, appealDeadline: '2026-11-18' }));
  assert.doesNotMatch(none, /recursos? ·|\d recursos?/);
  assert.match(none, /O prazo termina hoje\./);
});

const detailedCard = (extra = {}, scoring = null) =>
  render(
    h(PostExamCard, {
      model: buildPostExamModel({
        examDate,
        today: '2026-11-18',
        scoring,
        record: normalizePostExam({
          examDate,
          breakdown: [{ subjectId: 'pt', total: 10, correct: 6, wrong: null }],
        }),
      }),
      appealScheduled: false,
      onSaveAnswers: noop,
      onSaveAppeal: noop,
      onScheduleAppeal: noop,
      ...extra,
    })
  );

test('cartão: detalhamento salvo sem disciplinas do edital volta a ter totais editáveis', () => {
  const html = detailedCard();
  assert.doesNotMatch(html, /readonly/i);
  assert.match(html, /Calcular nota/);
  const withRows = detailedCard({ breakdownRows: rows, onSaveBreakdown: noop });
  assert.match(withRows, /readonly/i);
  assert.match(withRows, /Editar por disciplina/);
});

test('cartão: certo/errado com linha sem erros avisa para informar os erros', () => {
  const opts = { breakdownRows: rows, onSaveBreakdown: noop };
  assert.match(detailedCard(opts, 'certo-errado'), /Informe os erros por disciplina/);
  assert.doesNotMatch(detailedCard(opts), /Informe os erros por disciplina/);
});
