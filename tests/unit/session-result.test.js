import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSessionResultViewModel } from '../../src/application/sessions/build-session-result-view-model.js';
import { renderSessionResult } from '../../src/ui/renderers/session-result-renderer.js';

const options = {
  subjectName: () => 'Português',
  topicName: () => 'Crase',
  formatMinutes: value => value + ' min',
};
const session = {
  subjectId: 's',
  topicId: 't',
  type: 'study',
  durationSeconds: 2700,
  questionsResolved: 0,
  correctAnswers: 0,
};
const day = {
  before: { studiedMinutes: 35, progress: 25, completedActivities: 1 },
  after: { studiedMinutes: 80, progress: 75, completedActivities: 2 },
  total: 3,
};

test('lançamento mostra crédito e saldo do dia antes e depois', () => {
  const model = buildSessionResultViewModel(session, null, false, { ...options, day });
  assert.deepEqual(model.ledger, {
    credit: '+45 min',
    detail: null,
    studied: { before: '35 min', after: '80 min' },
    plan: { before: '25%', after: '75%' },
    completed: { done: 2, total: 3 },
  });
  const html = renderSessionResult(model, { escapeHtml: String });
  assert.match(html, /aria-label="Lançamento no extrato de hoje"/);
  assert.match(
    html,
    /Estudado hoje<\/dt><dd>35 min → <strong class="session-ledger__after">80 min/
  );
  assert.match(html, /Plano de hoje<\/dt><dd>25% → <strong class="session-ledger__after">75%/);
  assert.match(html, /Atividade do plano concluída · 2 de 3/);
});

test('lançamento omite plano e conclusão quando não há dados do dia', () => {
  const noPlan = buildSessionResultViewModel(session, null, false, {
    ...options,
    day: { ...day, after: { ...day.after, progress: null, completedActivities: 1 } },
  });
  assert.equal(noPlan.ledger.plan, null);
  assert.equal(noPlan.ledger.completed, null);
  const html = renderSessionResult(noPlan, { escapeHtml: String });
  assert.doesNotMatch(html, /Plano de hoje/);
  assert.doesNotMatch(html, /concluída/);
  const past = buildSessionResultViewModel(session, null, false, options);
  assert.equal(past.ledger, null);
  assert.doesNotMatch(renderSessionResult(past, { escapeHtml: String }), /session-ledger/);
});

test('resultado aponta a próxima atividade do plano antes da sugestão do motor', () => {
  const planNext = {
    subjectId: 's',
    topicId: 't',
    subjectName: 'Português',
    topicName: 'Crase',
    remainingSeconds: 1800,
  };
  const other = {
    subjectId: 'x',
    topicId: 'y',
    subjectName: 'Inglês',
    topicName: 'Leitura',
    estimatedMinutes: 40,
  };
  const html = renderSessionResult(
    buildSessionResultViewModel(session, other, false, { ...options, planNext }),
    { escapeHtml: String }
  );
  assert.match(html, /Próxima atividade do plano: <strong>Português — Crase · 30 min<\/strong>/);
  assert.match(html, /Depois do plano, o diagnóstico sugere: Inglês — Leitura/);
  assert.doesNotMatch(html, /continua sendo|Nova prioridade/);
  const same = renderSessionResult(
    buildSessionResultViewModel(session, { ...other, subjectId: 's', topicId: 't' }, false, {
      ...options,
      planNext,
    }),
    { escapeHtml: String }
  );
  assert.doesNotMatch(same, /Sugestão do diagnóstico/);
  const noPlan = renderSessionResult(buildSessionResultViewModel(session, other, true, options), {
    escapeHtml: String,
  });
  assert.match(noPlan, /Nova prioridade: <strong>Inglês — Leitura · 40 min<\/strong>/);
});

test('sessão curta lança o que foi feito em vez de +0 min', () => {
  const short = { ...session, durationSeconds: 21, questionsResolved: 10, correctAnswers: 7 };
  const flat = {
    before: { studiedMinutes: 35, progress: 25, completedActivities: 1 },
    after: { studiedMinutes: 35, progress: 25, completedActivities: 1 },
    total: 3,
  };
  const model = buildSessionResultViewModel(short, null, false, { ...options, day: flat });
  assert.equal(model.ledger.credit, '+10 questões');
  assert.equal(model.ledger.detail, '70% de acerto');
  assert.equal(model.ledger.studied, null);
  assert.equal(model.ledger.plan, null);
  const html = renderSessionResult(model, { escapeHtml: String });
  assert.ok(html.includes('<strong>+10 questões</strong>'));
  assert.match(html, /70% de acerto/);
  assert.doesNotMatch(html, /0 min → |<dl>/);
  const seconds = buildSessionResultViewModel({ ...session, durationSeconds: 21 }, null, false, {
    ...options,
    day: flat,
  });
  assert.equal(seconds.ledger.credit, '+21 s');
  const one = buildSessionResultViewModel(
    { ...short, questionsResolved: 1, correctAnswers: 1 },
    null,
    false,
    { ...options, day: flat }
  );
  assert.equal(one.ledger.credit, '+1 questão');
});

test('resumo de sessão curta mostra segundos em vez de 0 min', () => {
  const html = renderSessionResult(
    buildSessionResultViewModel({ ...session, durationSeconds: 21 }, null, false, options),
    { escapeHtml: String }
  );
  assert.ok(html.includes('· 21 s'));
  assert.ok(!html.includes('· 0 min'));
});

test('resultado mostra variação da prontidão e revisões agendadas pela sessão (F5)', () => {
  const outcome = {
    readiness: { before: 46, after: 48 },
    reviewDates: ['2026-11-03', '2026-11-09'],
  };
  const model = buildSessionResultViewModel(session, null, false, {
    ...options,
    outcome,
    formatDate: iso => iso.split('-').reverse().join('/'),
  });
  assert.deepEqual(model.effects, {
    readiness: { text: '46 → 48/100', delta: 2 },
    reviews: { count: 2, text: '2 revisões · próxima em 03/11/2026' },
    goal: null,
  });
  const withGoal = buildSessionResultViewModel(session, null, false, {
    ...options,
    outcome,
    day: {
      before: { studiedMinutes: 35 },
      after: { studiedMinutes: 80, plannedMinutes: 80 },
      total: 1,
    },
  });
  assert.equal(withGoal.effects.goal, '80 min de 80 min · cumprida');
  const subMinuteGoal = buildSessionResultViewModel(
    { ...session, durationSeconds: 15 },
    null,
    false,
    {
      ...options,
      outcome,
      day: {
        before: { studiedMinutes: 0 },
        after: { studiedMinutes: 0.25, plannedMinutes: 60 },
        total: 1,
      },
    }
  );
  assert.equal(subMinuteGoal.effects.goal, '< 1 min de 60 min');
  const html = renderSessionResult(model, { escapeHtml: String });
  assert.match(
    html,
    /Prontidão de hoje \(prévia\)<\/dt><dd>46 → 48\/100 <span class="session-effects__delta">\(\+2\)/
  );
  assert.match(html, /O índice reúne diferentes sinais/);
  assert.match(html, /não representa probabilidade de aprovação/);
  assert.match(html, /Revisões agendadas<\/dt><dd>2 revisões · próxima em 03\/11\/2026/);
  const same = buildSessionResultViewModel(session, null, false, {
    ...options,
    outcome: { readiness: { before: 46, after: 46 }, reviewDates: [] },
  });
  assert.match(renderSessionResult(same, { escapeHtml: String }), /sem variação/);
  assert.equal(same.effects.reviews, null);
  const none = buildSessionResultViewModel(session, null, false, {
    ...options,
    outcome: { readiness: { before: null, after: null }, reviewDates: [] },
  });
  // Sem índice formado, a linha some em vez de mostrar um traço sem explicação.
  assert.doesNotMatch(renderSessionResult(none, { escapeHtml: String }), /Prontidão de hoje/);
});

test('resultado explica fatores comparáveis e não inventa variação quando a base muda', () => {
  const snapshot = (value, factors) => ({
    value,
    factors,
    algorithmVersion: 1,
    availableFactors: Object.keys(factors).filter(key => factors[key] != null),
  });
  const before = snapshot(50, { coverage: 50, mastery: 50, consistency: null });
  const after = snapshot(55, { coverage: 60, mastery: 50, consistency: null });
  const model = buildSessionResultViewModel(session, null, false, {
    ...options,
    outcome: { readiness: { before, after } },
  });
  const html = renderSessionResult(model, { escapeHtml: String });
  assert.match(html, /Cobertura/);
  assert.match(html, /50 → 60/);
  const changed = buildSessionResultViewModel(session, null, false, {
    ...options,
    outcome: {
      readiness: { before, after: snapshot(55, { coverage: 60, mastery: 50, consistency: 40 }) },
    },
  });
  const changedHtml = renderSessionResult(changed, { escapeHtml: String });
  assert.match(changedHtml, /disponibilidade dos fatores mudou/i);
  assert.doesNotMatch(changedHtml, /50 → 55\/100/);
});

test('resultado de sessão teórica ou revisão expõe ação de encadeamento para questões (Fase 1 Alex)', () => {
  const model = buildSessionResultViewModel(
    { ...session, subjectId: 'subj-1', topicId: 'top-2', type: 'study' },
    null,
    false,
    options
  );
  assert.equal(model.subjectId, 'subj-1');
  assert.equal(model.topicId, 'top-2');
  assert.equal(model.rawType, 'study');
  const html = renderSessionResult(model, { escapeHtml: String });
  assert.match(html, /data-delegated-click="chainQuestionsForTopic\('subj-1', 'top-2'\)"/);
  assert.match(html, /Registrar questões deste tópico →/);

  const questionsModel = buildSessionResultViewModel(
    { ...session, subjectId: 'subj-1', topicId: 'top-2', type: 'questions' },
    null,
    false,
    options
  );
  const questionsHtml = renderSessionResult(questionsModel, { escapeHtml: String });
  assert.doesNotMatch(questionsHtml, /chainQuestionsForTopic/);
});

test('a sessão que conclui a última atividade fecha o dia, uma vez só', () => {
  const closingDay = {
    before: { studiedMinutes: 80, progress: 75, completedActivities: 2 },
    after: { studiedMinutes: 125, progress: 100, completedActivities: 3, plannedMinutes: 120 },
    total: 3,
  };
  const model = buildSessionResultViewModel(session, null, false, { ...options, day: closingDay });
  assert.deepEqual(model.dayClosed, { activities: 3, studied: '125 min', planned: '120 min' });
  const html = renderSessionResult(model, { escapeHtml: String });
  assert.match(html, /aria-label="Fechamento do dia"/);
  assert.match(html, /Plano de hoje fechado/);
  assert.match(html, /3 de 3 atividades<\/span><strong>125 min estudados de 120 min planejados/);

  // Depois de fechado, uma sessão extra não repete o fechamento.
  const extra = {
    before: closingDay.after,
    after: { ...closingDay.after, studiedMinutes: 170 },
    total: 3,
  };
  assert.equal(
    buildSessionResultViewModel(session, null, false, { ...options, day: extra }).dayClosed,
    null
  );
  // No meio do dia, nada de fechamento.
  assert.equal(
    buildSessionResultViewModel(session, null, false, { ...options, day }).dayClosed,
    null
  );
});

test('iniciante: continuar a atividade parcial, sem sugestão do motor, diário só da 2ª e conta na 3ª', () => {
  const planNext = {
    subjectId: 's',
    topicId: 't',
    subjectName: 'Português',
    topicName: 'Crase',
    remainingSeconds: 1800,
    executedSeconds: 600,
  };
  const other = { subjectId: 'x', topicId: 'y', subjectName: 'Inglês', topicName: 'Leitura' };
  const render = extra =>
    renderSessionResult(
      buildSessionResultViewModel({ ...session, id: 'sess' }, other, false, {
        ...options,
        planNext,
        ...extra,
      }),
      { escapeHtml: String }
    );
  const first = render({ sessionsCount: 1, isFirstSession: true });
  assert.match(first, /Continuar esta atividade →/);
  assert.match(first, /Falta desta atividade: <strong>Português — Crase/);
  assert.doesNotMatch(first, /diagnóstico sugere|Registrar o que aprendeu|Criar conta grátis/);
  assert.match(render({ sessionsCount: 3 }), /3 sessões registradas!.*Criar conta grátis/);
  assert.match(render({ sessionsCount: 3 }), /Registrar o que aprendeu/);
  assert.match(render({ sessionsCount: 12 }), /diagnóstico sugere: Inglês — Leitura/);
});
