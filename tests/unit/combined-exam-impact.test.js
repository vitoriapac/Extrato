import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStudyCandidates } from '../../src/application/build-study-candidates.js';
import { calculatePriorityScore } from '../../src/domain/analytics/priority-score.js';

const today = '2026-11-30';
const subjects = q => [{ subjectId: 's1', expectedQuestions: q, questionWeight: 1 }];
const profile = (id, extra = {}) => ({
  id,
  name: id.toUpperCase(),
  weight: 1,
  subjects: subjects(20),
  examDate: '2026-12-21',
  ...extra,
});
const run = (topicTags, examProfiles, blueprint = subjects(20)) =>
  buildStudyCandidates({
    today,
    blueprint,
    topics: [
      {
        id: 't1',
        name: 't1',
        subjectId: 's1',
        status: 'Em andamento',
        examTags: topicTags,
        prerequisites: [],
      },
    ],
    priorities: [
      { topicId: 't1', subjectId: 's1', topicName: 't1', subjectName: 'S', tipo: 'continuar' },
    ],
    examProfiles,
  })[0];

test('um perfil mantém o impacto do caminho atual', () => {
  const base = run([], undefined);
  assert.equal(run([], [profile('a')]).examImpact, base.examImpact);
});

test('tópico marcado nas duas provas pesa mais que o marcado em uma', () => {
  const two = [profile('a'), profile('b')];
  assert.ok(run(['a', 'b'], two).examImpact > run(['a'], two).examImpact);
});

test('tópico pessoal usa o impacto da prova que configura a disciplina', () => {
  const only = run([], [profile('a'), profile('b', { subjects: [] })]);
  assert.equal(only.examImpact, 80);
  assert.deepEqual(
    only.examImpactSources.map(s => s.examId),
    ['a']
  );
});

test('versão 6 e razão cita as provas', () => {
  const c = run(
    [],
    [profile('a', { name: 'TRT-2' }), profile('b', { name: 'TRF-3', examDate: '2027-04-30' })]
  );
  const score = calculatePriorityScore(c);
  assert.equal(score.algorithmVersion, 6);
  assert.ok(
    score.reasons.some(
      r => String(r).includes('TRT-2 (em 3 semanas)') && String(r).includes('TRF-3 (em 5 meses)')
    ),
    score.reasons.join('|')
  );
});

test('razão diz "hoje" quando a prova é hoje', () => {
  const c = run(
    [],
    [profile('a', { name: 'TRT-2', examDate: today }), profile('b', { name: 'TRF-3' })]
  );
  const score = calculatePriorityScore(c);
  assert.ok(
    score.reasons.some(r => String(r).includes('TRT-2 (hoje)')),
    score.reasons.join('|')
  );
});
