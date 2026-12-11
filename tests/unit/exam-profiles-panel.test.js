import test from 'node:test';
import assert from 'node:assert/strict';
import { h } from 'preact';
import { render } from 'preact-render-to-string';
import {
  ExamProfilesPanel,
  ExamOthersBadge,
  ExamProfileForm,
} from '../../src/ui/components/ExamProfilesPanel.js';
import {
  createExamMatrixController,
  examChangeToast,
  hasConfirmedPlanThisWeek,
  scopedProfileIds,
} from '../../src/ui/tabs/goals/exam-matrix-controller.js';
import { ensureCatalogExamProfiles } from '../../src/application/exams/exam-profiles-sync.js';
import { CLERK_PROFILE_CACHE_KEY } from '../../src/auth/saas-auth-service.js';

const TODAY = '2026-11-30';

/** @returns {any} */
const profile = (id, extra = {}) => ({
  id,
  name: `Prova ${id}`,
  examDate: '2027-03-01',
  targetScore: 80,
  masteryTarget: 80,
  configuredAt: null,
  subjects: [],
  interest: 'normal',
  status: 'ativa',
  ...extra,
});

const noop = () => {};
const panel = (profiles, focusId = profiles[0]?.id ?? null, extra = {}) =>
  render(
    h(ExamProfilesPanel, {
      profiles,
      focusId,
      today: TODAY,
      subjects: [{ id: 's1', name: 'Português' }],
      onAdd: noop,
      onEdit: noop,
      onArchive: noop,
      onDelete: noop,
      manualFocus: false,
      onFocus: noop,
      ...extra,
    })
  );

test('ExamProfilesPanel — uma prova: só a linha e Adicionar, sem status', () => {
  const html = panel([profile('a', { interest: 'principal' })]);
  assert.equal((html.match(/data-exam-profile-row/g) || []).length, 1);
  assert.match(html, /Prova a/);
  assert.match(html, /Adicionar prova/);
  assert.doesNotMatch(html, /Ativa/);
  assert.doesNotMatch(html, /editáveis quando ela estiver em foco/);
  assert.doesNotMatch(html, /Excluir/);
  assert.doesNotMatch(html, /Arquivar/);
});

test('ExamProfilesPanel — três provas: linhas, interesse e status em pt-BR', () => {
  const html = panel([
    profile('a', { interest: 'principal' }),
    profile('b', { examDate: null, preEdital: true }),
    profile('c', { interest: 'treino', status: 'arquivada' }),
  ]);
  assert.equal((html.match(/data-exam-profile-row/g) || []).length, 3);
  for (const label of ['Principal', 'Normal', 'Treino', 'Ativa', 'Arquivada', 'Pré-edital'])
    assert.match(html, new RegExp(label));
  assert.match(html, /faltam 91 dias/);
  assert.match(html, /Em foco/);
  assert.doesNotMatch(html, /Pesos e corte: editáveis quando ela estiver em foco/);
});

test('ExamProfilesPanel — Pôr em foco só fora do foco e não arquivada', () => {
  const html = panel([profile('a'), profile('b'), profile('c', { status: 'arquivada' })], 'a');
  assert.equal((html.match(/Pôr em foco/g) || []).length, 1);
  const row = id => html.split('data-exam-profile-row="').find(r => r.startsWith(id + '"'));
  assert.match(row('b'), /Pôr em foco/);
  assert.doesNotMatch(row('a'), /Pôr em foco/);
  assert.doesNotMatch(row('c'), /Pôr em foco/);
});

test('ExamProfilesPanel — uma prova só não mostra o seletor', () => {
  assert.doesNotMatch(panel([profile('a')]), /Pôr em foco/);
});

test('ExamProfilesPanel — marca do foco e Voltar para automática', () => {
  const two = [profile('a'), profile('b')];
  const manual = panel(two, 'a', { manualFocus: true });
  assert.match(manual, /Em foco · escolhida/);
  assert.match(manual, /Voltar para automática/);
  const auto = panel(two, 'a');
  assert.match(auto, /Em foco · automática · Ativa/);
  assert.doesNotMatch(auto, /Voltar para automática/);
});

test('ExamProfilesPanel — foco realizado mantém o status na linha', () => {
  const html = panel([profile('a', { status: 'realizada' }), profile('b')], 'a', {
    manualFocus: true,
  });
  assert.match(html, /Em foco · escolhida · Realizada/);
});

test('ExamOthersBadge — some com uma prova não arquivada e lista as outras', () => {
  const props = {
    focusId: 'a',
    manualFocus: false,
    formatDate: d => d.split('-').reverse().join('/'),
  };
  assert.equal(
    render(
      h(ExamOthersBadge, {
        ...props,
        profiles: [profile('a'), profile('b', { status: 'arquivada' })],
      })
    ),
    ''
  );
  const html = render(
    h(ExamOthersBadge, { ...props, profiles: [profile('a'), profile('b'), profile('c')] })
  );
  assert.match(html, /\+2 provas/);
});

function controllerFor(state, extra = {}) {
  const toasts = [];
  const confirms = [];
  let persists = 0;
  /** @type {any} */
  const doc = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
  const controller = createExamMatrixController({
    document: doc,
    window: /** @type {any} */ ({}),
    getState: () => state,
    examEvidenceContext: () => ({ questions: { included: [] } }),
    intelligenceCandidates: () => [],
    examScopedTopics: () => [],
    activeTopics: () => [],
    activeSubjects: () => [],
    currentAchievementProjection: () => ({ model: {} }),
    nowISO: () => `${TODAY}T12:00:00.000Z`,
    todayISO: () => TODAY,
    idGenerator: prefix => `${prefix}-new`,
    escapeHtml: s => s,
    escapeAttr: s => s,
    formatDatePt: s => s,
    showToast: message => toasts.push(message),
    showConfirm: (message, onConfirm, _cancel, options) =>
      confirms.push({ message, onConfirm, options }),
    persistAndRender: () => persists++,
    captureReadinessBeforeStrategy: noop,
    invalidatePlanPreview: noop,
    resetRecordListLimits: noop,
    EXAM_TAGS: {},
    EXAM_SOURCES: {},
    ...extra,
  });
  return { controller, toasts, confirms, persists: () => persists };
}

/** @returns {any} */
const baseState = (profiles = [profile('a', { interest: 'principal' })]) => ({
  examDate: profiles[0]?.examDate || '',
  examBlueprint: {
    examDate: profiles[0]?.examDate || null,
    targetScore: 80,
    masteryTarget: 80,
    activeExamTags: [],
    configuredAt: null,
    subjects: [],
  },
  examProfiles: profiles,
  examFocusId: profiles[0]?.id ?? null,
  studyPlans: [],
  subjects: [
    { id: 's1', name: 'Português', topics: [{ id: 't1', examTags: ['a'] }, { id: 't2' }] },
    { id: 's2', name: 'Matemática', topics: [{ id: 't3' }] },
  ],
});

test('deleteExamProfile — só remove depois da confirmação', () => {
  const state = baseState([profile('a', { interest: 'principal' }), profile('b')]);
  const { controller, confirms, persists } = controllerFor(state);
  controller.deleteExamProfile('b');
  assert.equal(state.examProfiles.length, 2);
  assert.equal(persists(), 0);
  assert.equal(confirms.length, 1);
  assert.match(confirms[0].message, /Tópicos, sessões e simulados continuam\./);
  confirms[0].onConfirm();
  assert.deepEqual(
    state.examProfiles.map(p => p.id),
    ['a']
  );
  assert.equal(persists(), 1);
  assert.equal(state.subjects[0].topics[0].examTags.includes('a'), true);
});

/** Simula o perfil Pro em cache (o plano Free só permite 1 prova ativa). */
function withProPlan(fn) {
  const previous = globalThis.localStorage;
  const pro = {
    userId: 'u',
    email: 'a@b.c',
    role: 'user',
    planTier: 'pro',
    subscriptionStatus: 'active',
    subscriptionPeriodEnd: null,
    cachedAt: '',
  };
  globalThis.localStorage = /** @type {any} */ ({
    getItem: key => (key === CLERK_PROFILE_CACHE_KEY ? JSON.stringify(pro) : null),
  });
  try {
    return fn();
  } finally {
    globalThis.localStorage = previous;
  }
}

test('addExamProfile — plano Free com uma prova ativa abre o paywall e não cria outra', () => {
  const state = baseState();
  const before = state.examProfiles.length;
  const { controller, toasts } = controllerFor(state);
  controller.addExamProfile({
    name: 'Caixa',
    examDate: '2027-06-01',
    preEdital: false,
    banca: '',
    interest: 'normal',
    allContent: true,
    subjectIds: [],
  });
  assert.equal(state.examProfiles.length, before);
  assert.deepEqual(toasts, []);
});

test('addExamProfile — marca os tópicos das disciplinas escolhidas sem tirar outras tags', () => {
  const state = baseState();
  const { controller, toasts } = controllerFor(state);
  withProPlan(() =>
    controller.addExamProfile({
      name: 'Caixa',
      examDate: '2027-06-01',
      preEdital: false,
      banca: 'Cesgranrio',
      interest: 'normal',
      allContent: false,
      subjectIds: ['s1'],
    })
  );
  const created = state.examProfiles.find(p => p.id === 'exam-new');
  assert.equal(created.name, 'Caixa');
  assert.equal(created.banca, 'Cesgranrio');
  assert.equal(created.allContent, undefined);
  assert.deepEqual(state.subjects[0].topics[0].examTags, ['a', 'exam-new']);
  assert.deepEqual(state.subjects[0].topics[1].examTags, ['exam-new']);
  assert.equal(state.subjects[1].topics[0].examTags, undefined);
  assert.equal(state.examFocusId, 'a');
  assert.deepEqual(toasts, ['Prova salva.']);
});

test('addExamProfile — sem perfis, a primeira prova herda o blueprint configurado', () => {
  const state = baseState([]);
  state.examDate = '2027-02-10';
  state.examBlueprint.examDate = '2027-02-10';
  state.examBlueprint.subjects = [{ subjectId: 's1', expectedQuestions: 10, questionWeight: 1 }];
  const { controller } = controllerFor(state);
  controller.addExamProfile({
    name: 'Minha prova',
    examDate: null,
    preEdital: false,
    banca: '',
    interest: 'principal',
    allContent: false,
    subjectIds: [],
  });
  const [first] = state.examProfiles;
  assert.equal(first.examDate, '2027-02-10');
  assert.equal(first.subjects.length, 1);
  assert.equal(first.allContent, true);
  assert.equal(state.examFocusId, first.id);
});

test('editExamProfile — plano confirmado ativo mostra o aviso do plano mantido', () => {
  const state = baseState([profile('a', { interest: 'principal' }), profile('b')]);
  state.studyPlans = [{ id: 'p1', confirmedAt: `${TODAY}T08:00:00.000Z` }];
  const { controller, toasts } = controllerFor(state);
  controller.editExamProfile('b', {
    name: 'Prova B nova',
    examDate: '2027-03-01',
    preEdital: false,
    banca: '',
    interest: 'treino',
    allContent: true,
  });
  const b = state.examProfiles.find(p => p.id === 'b');
  assert.equal(b.name, 'Prova B nova');
  assert.equal(b.interest, 'treino');
  assert.equal(b.allContent, true);
  assert.deepEqual(toasts, [
    'Prova salva. As prioridades mudaram com a alteração nas provas; o plano desta semana continua como está.',
  ]);
});

test('archiveExamProfile — arquiva e desarquiva', () => {
  const state = baseState([profile('a', { interest: 'principal' }), profile('b')]);
  const { controller } = controllerFor(state);
  controller.archiveExamProfile('b');
  assert.equal(state.examProfiles[1].status, 'arquivada');
  controller.archiveExamProfile('b');
  assert.equal(state.examProfiles[1].status, 'ativa');
});

test('setExamFocus — passa pelo commit, grava a escolha e volta para automática', () => {
  const state = baseState([profile('a', { interest: 'principal' }), profile('b')]);
  const steps = [];
  const { controller, toasts, persists } = controllerFor(state, {
    captureReadinessBeforeStrategy: () => steps.push('capture'),
    invalidatePlanPreview: () => steps.push('invalidate'),
  });
  controller.setExamFocus('b');
  assert.equal(state.examFocusOverride, 'b');
  assert.equal(state.examFocusId, 'b');
  assert.deepEqual(steps, ['capture', 'invalidate']);
  assert.equal(persists(), 1);
  controller.setExamFocus(null);
  assert.equal(state.examFocusOverride, null);
  assert.deepEqual(toasts, ['Prova posta em foco.', 'Foco automático.']);
});

test('ensureCatalogExamProfiles — cria perfil com o id e o rótulo do catálogo, sem duplicar', () => {
  const state = baseState([]);
  state.examBlueprint.activeExamTags = ['bb-escriturario'];
  ensureCatalogExamProfiles(state, ['bb-escriturario'], TODAY);
  ensureCatalogExamProfiles(state, ['bb-escriturario', 'caixa-tbn'], TODAY);
  assert.deepEqual(
    state.examProfiles.map(p => [p.id, p.name, p.interest, p.allContent]),
    [
      ['bb-escriturario', 'Banco do Brasil — Escriturário', 'principal', undefined],
      ['caixa-tbn', 'Caixa — TBN', 'normal', undefined],
    ]
  );
  assert.equal(state.examFocusId, 'bb-escriturario');
});

test('deleteExamProfile — com uma prova só, não pede confirmação nem exclui', () => {
  const state = baseState();
  const { controller, confirms, persists } = controllerFor(state);
  controller.deleteExamProfile('a');
  assert.equal(confirms.length, 0);
  assert.equal(state.examProfiles.length, 1);
  assert.equal(persists(), 0);
});

test('hasConfirmedPlanThisWeek — só plano confirmado, não desfeito e da semana corrente', () => {
  const at = day => ({ confirmedAt: `${day}T12:00:00.000Z` });
  assert.equal(hasConfirmedPlanThisWeek([at('2026-11-30')], TODAY), true);
  assert.equal(hasConfirmedPlanThisWeek([at('2026-09-01')], TODAY), false);
  assert.equal(hasConfirmedPlanThisWeek([{ ...at('2026-11-30'), undoneAt: 'x' }], TODAY), false);
  assert.equal(hasConfirmedPlanThisWeek([{}], TODAY), false);
  assert.equal(hasConfirmedPlanThisWeek(undefined, TODAY), false);
});

test('examChangeToast — mantém o retorno da ação e muda o texto ao adicionar', () => {
  assert.equal(examChangeToast('Prova arquivada.', false, false), 'Prova arquivada.');
  assert.equal(
    examChangeToast('Prova excluída.', true, false),
    'Prova excluída. As prioridades mudaram com a alteração nas provas; o plano desta semana continua como está.'
  );
  assert.equal(
    examChangeToast('Prova salva.', true, true),
    'Prova salva. As prioridades mudaram com a nova prova; o plano desta semana continua como está.'
  );
});

test('editExamProfile — plano confirmado em outra semana não mostra o aviso', () => {
  const state = baseState([profile('a', { interest: 'principal' }), profile('b')]);
  state.studyPlans = [{ id: 'p1', confirmedAt: '2026-09-01T08:00:00.000Z' }];
  const { controller, toasts } = controllerFor(state);
  controller.archiveExamProfile('b');
  assert.deepEqual(toasts, ['Prova arquivada.']);
});

test('scopedProfileIds — ids presentes em examTags de algum tópico', () => {
  assert.deepEqual(
    scopedProfileIds([
      { topics: [{ examTags: ['a'] }, {}] },
      { topics: [{ examTags: ['a', 'b'] }] },
    ]),
    ['a', 'b']
  );
  assert.deepEqual(scopedProfileIds(undefined), []);
});

test('ExamProfileForm — "Vale para todo o conteúdo" só destrava com tópicos marcados', () => {
  const form = canNarrow =>
    render(
      h(ExamProfileForm, {
        initial: {
          name: 'A',
          examDate: null,
          preEdital: false,
          banca: '',
          interest: 'normal',
          allContent: true,
        },
        subjects: [],
        isNew: false,
        canNarrow,
        onSave: noop,
        onCancel: noop,
      })
    );
  const locked = form(false);
  assert.ok(locked.includes('<input type="checkbox" checked disabled/>'));
  assert.match(locked, /Marque disciplinas desta prova para recortar o conteúdo./);
  const open = form(true);
  assert.doesNotMatch(open, /<input type="checkbox"[^>]* disabled/);
  assert.doesNotMatch(open, /Marque disciplinas desta prova/);
});

/** Percorre o vnode do painel do selo (o Popover fechado não o renderiza em string). */
function badgePanel(props) {
  const popover = ExamOthersBadge({
    profiles: [profile('a'), profile('b'), profile('c')],
    focusId: 'a',
    manualFocus: false,
    formatDate: d => d,
    ...props,
  });
  const buttons = [];
  const walk = node => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== 'object') return;
    if (typeof node.type === 'function' && node.props.onClick) buttons.push(node.props);
    walk(node.props?.children);
  };
  walk(popover.props.children);
  return { label: popover.props.triggerLabel, buttons };
}

test('ExamOthersBadge — escolhida no rótulo, Pôr em foco por prova e Voltar para automática', () => {
  const calls = [];
  const onFocus = id => calls.push(id);
  const auto = badgePanel({ onFocus });
  assert.doesNotMatch(auto.label, /escolhida/);
  assert.equal(auto.buttons.length, 2);
  auto.buttons[1].onClick();
  assert.deepEqual(calls, ['c']);

  const manual = badgePanel({ onFocus, manualFocus: true });
  assert.match(manual.label, /escolhida/);
  assert.equal(manual.buttons.length, 3);
  manual.buttons[2].onClick();
  assert.deepEqual(calls, ['c', null]);

  assert.equal(badgePanel({ manualFocus: true }).buttons.length, 0);
});
