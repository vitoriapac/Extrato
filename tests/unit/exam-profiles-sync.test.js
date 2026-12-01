import test from 'node:test';
import assert from 'node:assert/strict';
import {
  syncExamProfiles,
  upsertExamProfile,
  removeExamProfile,
  focusExamProfile,
  setExamFocusOverride,
} from '../../src/application/exams/exam-profiles-sync.js';
import { createAppStateStore } from '../../src/state/app-state-store.js';
import { ensureStateDefaultsWithDeps } from '../../src/state/ensure-state-defaults.js';
import { addLocalDays, daysBetweenCalendarDates } from '../../src/core/date-utils.js';
import { isFinalStretchActive } from '../../src/domain/planning/final-stretch-policy.js';

const TODAY = '2026-11-30';
const inDays = n => addLocalDays(TODAY, n);

/** @returns {any} */
function profile(id, overrides = {}) {
  return {
    id,
    name: id.toUpperCase(),
    interest: 'principal',
    status: 'ativa',
    examDate: inDays(60),
    targetScore: 70,
    subjects: [],
    ...overrides,
  };
}

function blueprintOf(p) {
  const { id, name, interest, status, allContent, ...fields } = structuredClone(p);
  return { ...fields, activeExamTags: allContent ? [] : [id] };
}

/** @returns {any} */
function stateWith(profiles, focusId = profiles[0]?.id ?? null) {
  const focus = profiles.find(p => p.id === focusId);
  const blueprint = focus
    ? blueprintOf(focus)
    : { examDate: null, subjects: [], activeExamTags: [] };
  return {
    examProfiles: structuredClone(profiles),
    examFocusId: focusId,
    examBlueprint: blueprint,
    examDate: blueprint.examDate ?? '',
    diagnosis: { stale: true },
    readiness: { stale: true },
    subjects: [{ id: 's1', topics: [{ id: 't1' }] }],
    studySessions: [{ id: 'ss1' }],
    simulacoes: [{ id: 'sim1' }],
  };
}

test('edição em examBlueprint.cutoff chega ao perfil em foco depois do sync', () => {
  const state = stateWith([profile('a'), profile('b', { interest: 'normal' })]);
  state.examBlueprint.cutoff = { score: 62 };
  const result = syncExamProfiles(state, TODAY);
  assert.deepEqual(result, { focusId: 'a', focusChanged: false });
  assert.deepEqual(state.examProfiles[0].cutoff, { score: 62 });
  assert.equal('activeExamTags' in state.examProfiles[0], false);
  assert.equal(state.examProfiles[0].name, 'A');
  // Sem troca de foco, os derivados não são descartados.
  assert.deepEqual(state.diagnosis, { stale: true });
});

test('prova em foco passa da data: vira realizada e o foco muda para a outra', () => {
  const state = stateWith([
    profile('a', { examDate: inDays(-1) }),
    profile('b', { interest: 'normal', examDate: inDays(40) }),
  ]);
  const result = syncExamProfiles(state, TODAY);
  assert.deepEqual(result, { focusId: 'b', focusChanged: true });
  assert.equal(state.examProfiles[0].status, 'realizada');
  assert.equal(state.examFocusId, 'b');
  assert.equal(state.examBlueprint.examDate, inDays(40));
  assert.equal(state.examDate, inDays(40));
  assert.deepEqual(state.examBlueprint.activeExamTags, ['b']);
  assert.equal(state.diagnosis, null);
  assert.equal(state.readiness, null);
});

test('prova de hoje continua ativa', () => {
  const state = stateWith([profile('a', { examDate: TODAY })]);
  syncExamProfiles(state, TODAY);
  assert.equal(state.examProfiles[0].status, 'ativa');
  assert.equal(state.examFocusId, 'a');
});

test('import de snapshot com outro foco: examBlueprint é a cópia do foco do snapshot', () => {
  const state = stateWith([profile('a'), profile('b', { interest: 'normal' })]);
  const snapshotV38 = stateWith(
    [profile('x', { targetScore: 81 }), profile('y', { interest: 'treino' })],
    'x'
  );
  snapshotV38.examBlueprint.cutoff = { score: 55 };
  Object.assign(state, structuredClone(snapshotV38));
  const result = syncExamProfiles(state, TODAY);
  assert.equal(result.focusId, 'x');
  assert.equal(state.examBlueprint.targetScore, 81);
  assert.deepEqual(state.examBlueprint.cutoff, { score: 55 });
  assert.deepEqual(state.examProfiles.find(p => p.id === 'x').cutoff, { score: 55 });
  assert.deepEqual(state.examBlueprint.activeExamTags, ['x']);
});

test('removeExamProfile da prova em foco: foco passa para a outra sem tocar conteúdo', () => {
  const state = stateWith([profile('a'), profile('b', { interest: 'normal', targetScore: 50 })]);
  const before = structuredClone({
    subjects: state.subjects,
    studySessions: state.studySessions,
    simulacoes: state.simulacoes,
  });
  removeExamProfile(state, 'a', TODAY);
  assert.deepEqual(
    state.examProfiles.map(p => p.id),
    ['b']
  );
  assert.equal(state.examFocusId, 'b');
  assert.equal(state.examBlueprint.targetScore, 50);
  assert.equal(focusExamProfile(state).id, 'b');
  assert.deepEqual(state.subjects, before.subjects);
  assert.deepEqual(state.studySessions, before.studySessions);
  assert.deepEqual(state.simulacoes, before.simulacoes);
});

test('prova única legada com data passada: realizada, segue em foco e mantém data e pós-prova', () => {
  const postExam = { examDate: inDays(-3), submittedAt: '2026-11-28' };
  const state = stateWith([profile('a', { examDate: inDays(-3) })]);
  state.examBlueprint.postExam = postExam;
  const result = syncExamProfiles(state, TODAY);
  assert.deepEqual(result, { focusId: 'a', focusChanged: false });
  assert.equal(state.examProfiles[0].status, 'realizada');
  assert.equal(state.examFocusId, 'a');
  assert.equal(state.examBlueprint.examDate, inDays(-3));
  assert.equal(state.examDate, inDays(-3));
  assert.deepEqual(state.examBlueprint.postExam, postExam);
  assert.deepEqual(state.examProfiles[0].postExam, postExam);
  assert.deepEqual(state.diagnosis, { stale: true });
});

test('sem prova ativa, o foco vai para a realizada mais recente', () => {
  const state = stateWith(
    [
      profile('a', { status: 'realizada', examDate: inDays(-30) }),
      profile('b', { status: 'realizada', examDate: inDays(-5), targetScore: 66 }),
      profile('c', { status: 'arquivada', examDate: inDays(-1) }),
    ],
    'a'
  );
  const result = syncExamProfiles(state, TODAY);
  assert.deepEqual(result, { focusId: 'b', focusChanged: true });
  assert.equal(state.examBlueprint.examDate, inDays(-5));
  assert.equal(state.examDate, inDays(-5));
  assert.equal(state.examBlueprint.targetScore, 66);
});

test('realizada em foco com data futura volta a ativa e segue em foco diante de uma Treino', () => {
  const state = stateWith([profile('a', { examDate: inDays(-3) })]);
  syncExamProfiles(state, TODAY);
  assert.equal(state.examProfiles[0].status, 'realizada');
  state.examDate = inDays(300);
  state.examBlueprint.examDate = inDays(300);
  syncExamProfiles(state, TODAY);
  assert.equal(state.examProfiles[0].status, 'ativa');
  assert.equal(state.examProfiles[0].examDate, inDays(300));
  assert.equal(state.examFocusId, 'a');
  upsertExamProfile(state, profile('t', { interest: 'treino', examDate: inDays(400) }), TODAY);
  assert.equal(state.examFocusId, 'a');
  assert.equal(state.examDate, inDays(300));
});

test('realizada sem data volta a ativa; arquivada com data futura continua arquivada', () => {
  const state = stateWith(
    [
      profile('a', { status: 'realizada', examDate: null }),
      profile('b', { status: 'arquivada', examDate: inDays(30) }),
    ],
    'a'
  );
  syncExamProfiles(state, TODAY);
  assert.equal(state.examProfiles[0].status, 'ativa');
  assert.equal(state.examProfiles[1].status, 'arquivada');
  assert.equal(state.examFocusId, 'a');
});

test('todas as provas arquivadas: foco null e examDate null', () => {
  const state = stateWith([
    profile('a', { status: 'arquivada', examDate: inDays(-3) }),
    profile('b', { interest: 'normal', status: 'arquivada' }),
  ]);
  const result = syncExamProfiles(state, TODAY);
  assert.deepEqual(result, { focusId: null, focusChanged: true });
  assert.equal(state.examFocusId, null);
  assert.equal(state.examBlueprint.examDate, null);
  assert.equal(state.examDate, '');
  // Mantém o resto do blueprint do último foco.
  assert.equal(state.examBlueprint.targetScore, 70);
  assert.equal(focusExamProfile(state), null);
  // A prova arquivada guarda a própria data.
  assert.equal(state.examProfiles[0].examDate, inDays(-3));
  // Novo sync é estável.
  assert.deepEqual(syncExamProfiles(state, TODAY), { focusId: null, focusChanged: false });
});

test('sem perfis o sync é no-op e não mexe na prova configurada', () => {
  /** @type {any} */
  const state = {
    examProfiles: [],
    examFocusId: null,
    examDate: inDays(20),
    examBlueprint: { examDate: inDays(20), targetScore: 75, activeExamTags: ['bb-escriturario'] },
  };
  const before = structuredClone(state);
  assert.deepEqual(syncExamProfiles(state, TODAY), { focusId: null, focusChanged: false });
  assert.deepEqual(state, before);
});

test('state.examDate vence o blueprint antes de copiar para o perfil', () => {
  const state = stateWith([profile('a')]);
  state.examDate = inDays(45);
  syncExamProfiles(state, TODAY);
  assert.equal(state.examBlueprint.examDate, inDays(45));
  assert.equal(state.examProfiles[0].examDate, inDays(45));
});

test('Normal a 10 dias e Principal a 30: reta final ativa; Normal virando Treino devolve a Principal', () => {
  const state = stateWith(
    [
      profile('principal', { interest: 'principal', examDate: inDays(30) }),
      profile('normal', { interest: 'normal', examDate: inDays(10) }),
    ],
    'principal'
  );
  syncExamProfiles(state, TODAY);
  assert.equal(state.examFocusId, 'normal');
  assert.equal(state.examDate, inDays(10));
  assert.equal(isFinalStretchActive(daysBetweenCalendarDates(TODAY, state.examDate)), true);

  /** @type {any} */
  const normal = { ...focusExamProfile(state), interest: 'treino' };
  upsertExamProfile(state, normal, TODAY);
  assert.equal(state.examFocusId, 'principal');
  assert.equal(state.examDate, inDays(30));
  assert.equal(isFinalStretchActive(daysBetweenCalendarDates(TODAY, state.examDate)), false);
  assert.equal(state.examProfiles.find(p => p.id === 'normal').interest, 'treino');
});

test('upsertExamProfile do foco atualiza o blueprint e invalida derivados', () => {
  const state = stateWith([profile('a', { allContent: true })]);
  upsertExamProfile(state, { ...state.examProfiles[0], targetScore: 90 }, TODAY);
  assert.equal(state.examBlueprint.targetScore, 90);
  assert.deepEqual(state.examBlueprint.activeExamTags, []);
  assert.equal(state.examProfiles[0].targetScore, 90);
  assert.equal(state.diagnosis, null);
  upsertExamProfile(state, profile('c', { interest: 'treino' }), TODAY);
  assert.deepEqual(
    state.examProfiles.map(p => p.id),
    ['a', 'c']
  );
});

test('scheduleSave chama beforePersist antes de serializar', () => {
  const calls = [];
  /** @type {any} */
  const state = { n: 1 };
  const store = createAppStateStore({
    getState: () => state,
    pickPersistentState: s => {
      calls.push(`pick:${s.n}`);
      return s;
    },
    writeLocalState: () => {},
    readLocalState: () => null,
    STORAGE_KEY: 'k',
    nowISO: () => '2026-11-30T12:00:00Z',
    isDemoMode: () => false,
    rotateAutomaticBackup: async () => true,
    showToast: () => {},
    beforePersist: (/** @type {any} */ s) => {
      calls.push('before');
      s.n = 2;
    },
  });
  store.scheduleSave();
  store.cancelPendingSave();
  assert.deepEqual(calls, ['before', 'pick:2']);
});

test('ensureStateDefaults preserva o id do foco em activeExamTags e sincroniza', () => {
  /** @type {any} */
  let state = stateWith([profile('exam-default', { allContent: false })]);
  state.examBlueprint.targetScore = 40;
  ensureStateDefaultsWithDeps({
    getState: () => state,
    setState: next => {
      state = next;
    },
    nowISO: () => '2026-11-30T12:00:00.000Z',
    todayISO: () => TODAY,
    normalizeHistoryEvent: () => {},
    normalizeErrorBreakdown: () => {},
    refreshAllTopicReviewStats: () => {},
  });
  assert.deepEqual(state.examBlueprint.activeExamTags, ['exam-default']);
  assert.equal(state.examProfiles[0].targetScore, 40);
});

test('profilesWithLiveFocus — só a prova em foco troca os pesos pelos do blueprint', async () => {
  const { profilesWithLiveFocus } =
    await import('../../src/application/exams/exam-profiles-sync.js');
  /** @type {any} */
  const stale = [{ subjectId: 's', expectedQuestions: 1, questionWeight: 1 }];
  /** @type {any} */
  const live = [{ subjectId: 's', expectedQuestions: 9, questionWeight: 1 }];
  const [a, b] = profilesWithLiveFocus(
    /** @type {any} */ ([
      { id: 'a', subjects: stale },
      { id: 'b', subjects: stale },
    ]),
    'a',
    live
  );
  assert.equal(a.subjects, live);
  assert.equal(b.subjects, stale);
  assert.deepEqual(profilesWithLiveFocus(undefined, 'a', live), []);
});

test('examFocusOverride: persiste a chave e normaliza valor inválido para null', async () => {
  const { pickPersistentState } = await import('../../src/state/state-boundaries.js');
  assert.equal(pickPersistentState({ examFocusOverride: 'b' }).examFocusOverride, 'b');
  for (const bad of [undefined, 5, {}]) {
    /** @type {any} */
    let state = stateWith([profile('a')]);
    state.examFocusOverride = bad;
    ensureStateDefaultsWithDeps({
      getState: () => state,
      setState: next => {
        state = next;
      },
      nowISO: () => '2026-11-30T12:00:00.000Z',
      todayISO: () => TODAY,
      normalizeHistoryEvent: () => {},
      normalizeErrorBreakdown: () => {},
      refreshAllTopicReviewStats: () => {},
    });
    assert.equal(state.examFocusOverride, null);
  }
});

// A principal na reta final, B normal e distante: o automático escolhe A.
function overrideState() {
  const state = stateWith(
    [
      profile('a', { interest: 'principal', examDate: inDays(10) }),
      profile('b', { interest: 'normal', examDate: inDays(120) }),
    ],
    'a'
  );
  syncExamProfiles(state, TODAY);
  return state;
}

test('override vence a reta final e voltar para automática desfaz', () => {
  const state = overrideState();
  setExamFocusOverride(state, 'b', TODAY);
  assert.equal(state.examFocusId, 'b');
  assert.equal(state.examDate, inDays(120));
  setExamFocusOverride(state, null, TODAY);
  assert.equal(state.examFocusId, 'a');
  assert.equal(state.examFocusOverride, null);
});

test('override para prova arquivada ou removida limpa', () => {
  const archived = overrideState();
  setExamFocusOverride(archived, 'b', TODAY);
  archived.examProfiles.find(p => p.id === 'b').status = 'arquivada';
  syncExamProfiles(archived, TODAY);
  assert.equal(archived.examFocusOverride, null);
  assert.equal(archived.examFocusId, 'a');

  const removed = overrideState();
  setExamFocusOverride(removed, 'b', TODAY);
  removeExamProfile(removed, 'b', TODAY);
  assert.equal(removed.examFocusOverride, null);
});

test('prova realizada mantém o override', () => {
  const state = overrideState();
  setExamFocusOverride(state, 'b', TODAY);
  state.examDate = inDays(-3);
  syncExamProfiles(state, TODAY);
  const b = state.examProfiles.find(p => p.id === 'b');
  assert.equal(b.status, 'realizada');
  assert.equal(state.examFocusId, 'b');
  assert.equal(state.examFocusOverride, 'b');
});

test('override igual ao automático continua gravado', () => {
  const state = overrideState();
  setExamFocusOverride(state, 'a', TODAY);
  assert.equal(state.examFocusOverride, 'a');
});

test('uma prova não arquivada limpa o override', () => {
  const state = overrideState();
  setExamFocusOverride(state, 'a', TODAY);
  state.examProfiles.find(p => p.id === 'b').status = 'arquivada';
  syncExamProfiles(state, TODAY);
  assert.equal(state.examFocusOverride, null);
});

test('pesos editados ficam no perfil que sai do foco', () => {
  const state = overrideState();
  state.examBlueprint.subjects = [{ subjectId: 's1', expectedQuestions: 3, questionWeight: 7 }];
  setExamFocusOverride(state, 'b', TODAY);
  assert.equal(state.examProfiles.find(p => p.id === 'a').subjects[0].questionWeight, 7);
});
