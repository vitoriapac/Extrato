import test from 'node:test';
import assert from 'node:assert/strict';
import {
  collectQuestionLogBancas,
  filterQuestionLog,
} from '../../src/domain/questions/question-log-filter.ts';

const rows = [
  { id: 'q1', date: '2026-12-07', subjectId: 'port', banca: 'FGV' },
  { id: 'q2', date: '2026-11-08', subjectId: 'port', banca: 'Cebraspe' },
  { id: 'q3', date: '2026-09-10', subjectId: 'mat', banca: 'FGV' },
  { id: 'q4', date: '2026-06-15', subjectId: 'mat', banca: 'FCC' },
  { id: 'q5', date: '2026-12-06', subjectId: 'dir', banca: null },
];

test('filterQuestionLog filtra corretamente por janela civil, disciplina e banca', () => {
  const all = filterQuestionLog(rows, { period: 'all', subjectId: '', banca: '' }, '2026-12-07');
  assert.equal(all.length, 5);

  const last30 = filterQuestionLog(rows, { period: '30d', subjectId: '', banca: '' }, '2026-12-07');
  assert.deepEqual(
    last30.map(r => r.id),
    ['q1', 'q2', 'q5']
  );

  const last90Fgv = filterQuestionLog(
    rows,
    { period: '90d', subjectId: '', banca: 'FGV' },
    '2026-12-07'
  );
  assert.deepEqual(
    last90Fgv.map(r => r.id),
    ['q1', 'q3']
  );

  const bySubject = filterQuestionLog(
    rows,
    { period: 'all', subjectId: 'mat', banca: '' },
    '2026-12-07'
  );
  assert.deepEqual(
    bySubject.map(r => r.id),
    ['q3', 'q4']
  );
});

test('collectQuestionLogBancas retorna lista única ordenada sem vazios', () => {
  assert.deepEqual(collectQuestionLogBancas(rows), ['Cebraspe', 'FCC', 'FGV']);
});
