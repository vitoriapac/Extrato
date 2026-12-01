import test from 'node:test';
import assert from 'node:assert/strict';
import { planScopeTags, statePlanScopeTags } from '../../src/domain/exams/exam-scope.js';
import { createStudyCandidateService } from '../../src/application/recommendations/study-candidate-service.js';

/** @returns {any} */
const profile = (id, status = 'ativa', extra = {}) => ({
  id,
  name: id.toUpperCase(),
  status,
  interest: 'alto',
  subjects: [],
  ...extra,
});

test('o plano usa a união das provas ativas, ordenada e sem repetição', () => {
  assert.deepEqual(planScopeTags([profile('b'), profile('a'), profile('a')], ['a']), ['a', 'b']);
  assert.deepEqual(planScopeTags([profile('a'), profile('b', 'realizada')], ['a']), ['a']);
  assert.deepEqual(
    planScopeTags([profile('a'), profile('b', 'ativa', { allContent: true })], ['a']),
    []
  );
});

test('sem prova ativa o plano segue o recorte da prova em foco', () => {
  assert.deepEqual(planScopeTags([], ['a']), ['a']);
  assert.deepEqual(planScopeTags([profile('a', 'realizada'), profile('b', 'arquivada')], ['a']), [
    'a',
  ]);
});

test('com uma única prova ativa a união é igual ao recorte de foco', () => {
  const state = { examProfiles: [profile('a')], examBlueprint: { activeExamTags: ['a'] } };
  assert.deepEqual(statePlanScopeTags(state), state.examBlueprint.activeExamTags);
  const all = {
    examProfiles: [profile('a', 'ativa', { allContent: true })],
    examBlueprint: { activeExamTags: [] },
  };
  assert.deepEqual(statePlanScopeTags(all), all.examBlueprint.activeExamTags);
  assert.deepEqual(statePlanScopeTags({ examBlueprint: { activeExamTags: ['a'] } }), ['a']);
});

const topics = [
  {
    id: 'ta',
    name: 'Tópico A',
    subjectId: 's',
    subjectName: 'S',
    examTags: ['a'],
    status: 'Não iniciado',
    estimatedStudyMinutes: 60,
  },
  {
    id: 'tb',
    name: 'Tópico B',
    subjectId: 's',
    subjectName: 'S',
    examTags: ['b'],
    status: 'Não iniciado',
    estimatedStudyMinutes: 60,
  },
  {
    id: 'tc',
    name: 'Tópico C',
    subjectId: 's',
    subjectName: 'S',
    examTags: ['c'],
    status: 'Não iniciado',
    estimatedStudyMinutes: 60,
  },
];

function service(overrides = {}) {
  const state = {
    examProfiles: [profile('a'), profile('b'), profile('c', 'arquivada')],
    examBlueprint: { activeExamTags: ['a'], subjects: [] },
    examDate: '2026-12-30',
    reviewAgenda: [
      { id: 'r1', subjectId: 's', topicId: 'tb', date: '2026-11-29', status: 'Pendente' },
    ],
    studySessions: [],
    exams: [],
    examQuestions: [],
    subjects: [{ id: 's', name: 'S', topics }],
    metas: { horasPorDia: { seg: 2, ter: 2 }, semanal: 0 },
  };
  const find = id => {
    const topic = topics.find(t => t.id === id);
    return topic ? { subject: { id: 's' }, topic } : null;
  };
  return createStudyCandidateService({
    getState: () => /** @type {any} */ (state),
    todayISO: () => '2026-11-30',
    addDays: iso => iso,
    startOfWeek: iso => iso,
    diasParaRevisao: iso =>
      iso ? Math.round((Date.parse(iso) - Date.parse('2026-11-30')) / 864e5) : null,
    getTopicById: find,
    getTopicName: id => find(id)?.topic.name || id,
    entitySubjectId: item => item.subjectId,
    entitySubjectName: () => 'S',
    allTopics: () => topics,
    activeTopics: () => topics,
    activeSubjects: () => [{ id: 's', name: 'S' }],
    isActiveStudyReference: () => true,
    examScopedTopics: () => topics.filter(t => t.examTags.includes('a')),
    examEvidenceContext: () => ({ questions: { included: [] }, sessions: { included: [] } }),
    diagnoseTopic: () => null,
    getTopicDifficulty: () => 'Médio',
    taxaErroDisciplina: () => null,
    diasSemEstudarDisciplina: () => 0,
    subjectAccuracyTarget: () => 80,
    topicRetentionScore: () => null,
    topicMasteryIndex: () => null,
    topicReviewHealthScore: () => null,
    getSubjectWeeklyTrend: () => [],
    metaHoursToday: () => 2,
    uniqueTopicsCompletedBetween: () => 0,
    getRevisoesUnificadas: () => state.reviewAgenda,
    isRendering: () => false,
    ...overrides,
  });
}

test('candidatos e revisões do dia incluem tópicos da prova ativa fora de foco', () => {
  const candidates = service().collectStudyCandidates();
  const ids = candidates.map(item => item.topicId);
  assert.ok(ids.includes('ta'));
  assert.ok(ids.includes('tb'));
  assert.ok(!ids.includes('tc'), 'prova arquivada não entra no plano');
  assert.equal(candidates.find(item => item.topicId === 'tb').tipo, 'revisão');
});

test('a triagem do edital considera o conteúdo de todas as provas ativas', () => {
  const triage = service().syllabusTriage();
  const ids = [...triage.keep, ...triage.cut].map(item => item.topicId);
  assert.ok(ids.includes('tb'));
  assert.ok(!ids.includes('tc'));
});

test('o alerta de revisões atrasadas conta as revisões de todas as provas ativas', () => {
  const alert = service()
    .computeAlertasInteligentes()
    .find(item => item.id === 'reviews-overdue');
  assert.ok(alert, 'revisão atrasada da prova B gera alerta');
});

const ritmoTopics = done =>
  ['x1', 'x2', 'x3', 'x4'].map((id, i) => ({
    id,
    subjectId: 's',
    examTags: [],
    status: i < done ? 'Concluído' : 'Não iniciado',
  }));

test('ritmo conta só os tópicos da prova em foco', () => {
  const all = ritmoTopics(2);
  const ritmo = service({
    activeTopics: () => all,
    examScopedTopics: () => [all[0], all[3]],
  }).computeRitmo();
  assert.equal(ritmo.totalTopics, 2);
  assert.equal(ritmo.completedTopics, 1);
});

test('uniqueTopicsCompletedBetween recebe o conjunto do escopo', () => {
  const all = ritmoTopics(2);
  const sets = [];
  service({
    activeTopics: () => all,
    examScopedTopics: () => [all[0], all[3]],
    uniqueTopicsCompletedBetween: (_a, _b, ids) => {
      sets.push(ids);
      return 0;
    },
  }).computeRitmo();
  assert.ok(sets.length >= 2);
  sets.forEach(ids => assert.deepEqual([...ids].sort(), ['x1', 'x4']));
});

test('prova em foco sem tópicos no escopo não lança e devolve total 0', () => {
  const ritmo = service({ examScopedTopics: () => [] }).computeRitmo();
  assert.equal(ritmo.totalTopics, 0);
});
