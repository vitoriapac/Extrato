import assert from 'node:assert/strict';
import test from 'node:test';
import { consumeAnyFreeToolHandoffFromLocation } from '../../src/bootstrap/free-tool-handoff.js';
import {
  buildMentorShareUrl,
  buildSanitizedMentorSnapshot,
  formatMentorDuration,
} from '../../src/domain/mentor/mentor-snapshot.js';
import {
  EXAM_WEIGHT_HANDOFF_STORAGE_KEY,
  QUESTION_GOAL_HANDOFF_STORAGE_KEY,
  SM2_HANDOFF_STORAGE_KEY,
  parseExamWeightHandoff,
  parseQuestionGoalHandoff,
  parseSm2Handoff,
  serializeExamWeightHandoff,
  serializeQuestionGoalHandoff,
  serializeSm2Handoff,
} from '../../src/domain/tools/tool-handoffs.js';

test('buildSanitizedMentorSnapshot inclui apenas agregados permitidos e nunca vaza dados privados', () => {
  const state = {
    email: 'secreto@aluno.com',
    notes: 'Anotação pessoal confidencial',
    errorFlashcards: [
      {
        id: 'f1',
        statementSummary: 'Texto privado do flashcard',
        correctConcept: 'Resposta privada',
      },
    ],
    examFocusId: 'ex1',
    examProfiles: [{ id: 'ex1', name: 'TJSP Escrevente' }],
    examDate: '2027-02-14',
    subjects: [
      {
        id: 's1',
        name: 'Língua Portuguesa',
        archived: false,
        topics: [
          { id: 't1', name: 'Crase', status: 'Concluído' },
          { id: 't2', name: 'Pontuação', status: 'Em andamento' },
        ],
      },
      {
        id: 's2',
        name: 'Arquivada',
        archived: true,
        topics: [{ id: 't3', status: 'Concluído' }],
      },
    ],
    studySessions: [
      { date: '2026-12-06', subjectId: 's1', durationMinutes: 90 },
      { date: '2026-12-05', subjectId: 's1', durationMinutes: 60 },
      { date: '2026-11-15', subjectId: 's1', durationMinutes: 120 },
      { date: '2026-10-01', subjectId: 's1', durationMinutes: 500 },
    ],
    questoes: [
      {
        date: '2026-12-06',
        subjectId: 's1',
        resolved: 40,
        correct: 32,
        notes: 'comentário privado',
      },
      { date: '2026-09-01', subjectId: 's1', resolved: 100, correct: 10 },
    ],
  };

  const snapshot = buildSanitizedMentorSnapshot(state, {
    displayName: 'Carlos',
    todayIso: '2026-12-06',
    generatedAtIso: '2026-12-06T12:00:00Z',
  });

  const serialized = JSON.stringify(snapshot);
  assert.doesNotMatch(serialized, /secreto@aluno\.com/);
  assert.doesNotMatch(serialized, /Anotação pessoal confidencial/);
  assert.doesNotMatch(serialized, /Texto privado do flashcard/);
  assert.doesNotMatch(serialized, /comentário privado/);

  assert.equal(snapshot.examTitle, 'TJSP Escrevente');
  assert.equal(snapshot.examDateIso, '2027-02-14');
  assert.equal(snapshot.last7dMinutes, 150);
  assert.equal(snapshot.last30dMinutes, 270);
  assert.equal(snapshot.activeDays7d, 2);
  assert.equal(snapshot.streakDays, 2);
  assert.equal(snapshot.questions30d, 40);
  assert.equal(snapshot.accuracyPercent30d, 80);
  assert.equal(snapshot.subjects.length, 1);
  assert.equal(snapshot.subjects[0].topicsCompleted, 1);
  assert.equal(snapshot.subjects[0].topicsTotal, 2);
  assert.equal(formatMentorDuration(snapshot.last7dMinutes), '2h 30m');
  assert.equal(
    buildMentorShareUrl('abc_123', 'https://extratoestudos.com.br/'),
    'https://extratoestudos.com.br/mentor?token=abc_123'
  );
});

test('handoffs de meta de questões, pesos e SM-2 validam TTL, limpam URL e não mutam em Demo', () => {
  const now = Date.parse('2026-12-06T12:00:00Z');
  const qRaw = serializeQuestionGoalHandoff(
    {
      questionsPerWeek: 180,
      questionsPerStudyDay: 30,
      totalQuestions: 1800,
      daysRemaining: 60,
      studyDaysPerWeek: 6,
      paceStatus: 'sustentavel',
    },
    now
  );
  assert.equal(parseQuestionGoalHandoff(qRaw, now + 1000)?.questionsPerWeek, 180);
  assert.equal(parseQuestionGoalHandoff(qRaw, now + 25 * 3600_000), null);

  const wRaw = serializeExamWeightHandoff(
    {
      presetId: 'bb-escriturario',
      examTitle: 'Banco do Brasil',
      rows: [{ name: 'Português', questions: 10, questionWeight: 1.5 }],
    },
    now
  );
  assert.equal(parseExamWeightHandoff(wRaw, now)?.rows[0].questionWeight, 1.5);

  const sRaw = serializeSm2Handoff(
    {
      newTopicsPerWeek: 6,
      minutesPerReview: 12,
      weeks: 12,
      difficulty: 'medio',
      peakSm2Reviews: 22,
      savedReviewsPercent: 28,
    },
    now
  );
  assert.equal(parseSm2Handoff(sRaw, now)?.peakSm2Reviews, 22);

  const store = new Map([[QUESTION_GOAL_HANDOFF_STORAGE_KEY, qRaw]]);
  let loadedQ = null;
  let toast = '';
  let replaced = '';
  const ok = consumeAnyFreeToolHandoffFromLocation({
    location: { search: '?questoes_calc=1', pathname: '/app', hash: '' },
    history: {
      state: null,
      replaceState: (_s, _u, url) => {
        replaced = url;
      },
    },
    localStorage: {
      getItem: k => store.get(k) ?? null,
      removeItem: k => {
        store.delete(k);
      },
    },
    document: { dispatchEvent: () => true },
    isDemoMode: false,
    showToast: msg => {
      toast = msg;
    },
    nowMs: now,
    onLoadHoursDraft: () => {},
    onLoadQuestionGoalDraft: draft => {
      loadedQ = draft;
    },
  });
  assert.equal(ok, true);
  assert.equal(replaced, '/app');
  assert.equal(store.has(QUESTION_GOAL_HANDOFF_STORAGE_KEY), false);
  assert.equal(loadedQ?.questionsPerWeek, 180);

  // Modo Demo não permite aplicar handoff de pesos nem SM-2
  const demoStore = new Map([
    [EXAM_WEIGHT_HANDOFF_STORAGE_KEY, wRaw],
    [SM2_HANDOFF_STORAGE_KEY, sRaw],
  ]);
  let loadedWeights = null;
  const blockedDemo = consumeAnyFreeToolHandoffFromLocation({
    location: { search: '?pesos_calc=1', pathname: '/app', hash: '' },
    history: { state: null, replaceState: () => {} },
    localStorage: {
      getItem: k => demoStore.get(k) ?? null,
      removeItem: k => {
        demoStore.delete(k);
      },
    },
    document: { dispatchEvent: () => true },
    isDemoMode: true,
    showToast: msg => {
      toast = msg;
    },
    nowMs: now,
    onLoadHoursDraft: () => {},
    onLoadExamWeightsDraft: draft => {
      loadedWeights = draft;
    },
  });
  assert.equal(blockedDemo, false);
  assert.equal(loadedWeights, null);
  assert.match(toast, /demonstração/);
});

test('buildSanitizedMentorSnapshot usa só horas e questões do concurso em foco; a sequência conta tudo', () => {
  const state = {
    examBlueprint: { activeExamTags: ['trf'] },
    subjects: [{ id: 's1', name: 'Português', topics: [] }],
    studySessions: [
      { date: '2026-12-09', subjectId: 's1', minutes: 60, examScope: ['trf'] },
      { date: '2026-12-08', subjectId: 's1', minutes: 90, examScope: ['outro'] },
    ],
    questoes: [
      { date: '2026-12-09', subjectId: 's1', resolved: 10, correct: 5, examScope: ['trf'] },
      { date: '2026-12-09', subjectId: 's1', resolved: 10, correct: 10, examScope: ['outro'] },
    ],
  };
  const snap = buildSanitizedMentorSnapshot(state, {
    todayIso: '2026-12-09',
    generatedAtIso: '2026-12-09T12:00:00.000Z',
  });
  assert.equal(snap.last7dMinutes, 60);
  assert.equal(snap.questions30d, 10);
  assert.equal(snap.accuracyPercent30d, 50);
  assert.equal(snap.streakDays, 2);
});
