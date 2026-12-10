import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSyllabusHealthViewModel } from '../../src/application/analytics/build-syllabus-health-view-model.js';

test('buildSyllabusHealthViewModel: lida com estado vazio de forma segura', () => {
  const result = buildSyllabusHealthViewModel(null);
  assert.deepEqual(result, { subjects: [] });

  const resultEmpty = buildSyllabusHealthViewModel({ subjects: [] });
  assert.deepEqual(resultEmpty, { subjects: [] });
});

test('buildSyllabusHealthViewModel: calcula progresso empilhado e acerto por disciplina', () => {
  const state = {
    subjects: [
      {
        id: 'sub-admin',
        name: 'Direito Administrativo',
        topics: [
          { id: 'top-1', status: 'Concluído' },
          { id: 'top-2', status: 'Concluído' },
          { id: 'top-3', status: 'Em andamento' },
          { id: 'top-4', status: 'Não iniciado' },
        ],
      },
      {
        id: 'sub-rlm',
        name: 'Raciocínio Lógico',
        topics: [
          { id: 'top-5', status: 'Em andamento' },
          { id: 'top-6', status: 'Não iniciado' },
        ],
      },
    ],
    questoes: [
      { subjectId: 'sub-admin', resolved: 40, correct: 34 }, // 85%
      { subjectId: 'sub-rlm', resolved: 20, correct: 12 }, // 60%
    ],
    metas: {
      metaAprovacao: 80,
    },
  };

  const result = buildSyllabusHealthViewModel(state);
  assert.equal(result.subjects.length, 2);

  // RLM should be first because status is 'attention' (60% < 80%)
  const rlm = result.subjects.find(s => s.id === 'sub-rlm');
  assert.ok(rlm);
  assert.equal(rlm.concludedPct, 0);
  assert.equal(rlm.inProgressPct, 50);
  assert.equal(rlm.accuracy, 60);
  assert.equal(rlm.status, 'attention');
  assert.equal(rlm.gap, -20);

  const admin = result.subjects.find(s => s.id === 'sub-admin');
  assert.ok(admin);
  assert.equal(admin.concludedPct, 50); // 2/4
  assert.equal(admin.inProgressPct, 25); // 1/4
  assert.equal(admin.accuracy, 85);
  assert.equal(admin.status, 'ok');
  assert.equal(admin.gap, 5);
});

test('buildSyllabusHealthViewModel: informa a origem do acerto (questões ou simulados) e o histórico inteiro', () => {
  const state = {
    subjects: [
      { id: 'a', name: 'Com questões', topics: [] },
      { id: 'b', name: 'Só simulado', topics: [] },
      { id: 'c', name: 'Sem dados', topics: [] },
    ],
    // Datas antigas de propósito: o card usa todo o histórico, não só as últimas 4 semanas.
    questoes: [{ subjectId: 'a', date: '2020-01-01', resolved: 20, correct: 10 }],
    simulados: [{ breakdown: [{ subjectId: 'b', total: 20, correct: 15 }] }],
    metas: { metaAprovacao: 80 },
  };
  const bySubject = Object.fromEntries(
    buildSyllabusHealthViewModel(state).subjects.map(s => [s.id, s])
  );
  assert.equal(bySubject.a.accuracy, 50);
  assert.equal(bySubject.a.accuracySource, 'questions');
  assert.equal(bySubject.b.accuracySource, 'simulations');
  assert.equal(bySubject.c.accuracySource, null);
});

test('buildSyllabusHealthViewModel: "abaixo da meta" exige 10 questões, como no Desempenho', () => {
  const state = {
    subjects: [
      { id: 'a', name: 'Amostra suficiente', topics: [] },
      { id: 'b', name: 'Amostra pequena', topics: [] },
    ],
    questoes: [
      { subjectId: 'a', date: '2026-01-01', resolved: 10, correct: 7 },
      { subjectId: 'b', date: '2026-01-01', resolved: 9, correct: 2 },
    ],
    metas: { metaAprovacao: 80 },
  };
  const by = Object.fromEntries(buildSyllabusHealthViewModel(state).subjects.map(s => [s.id, s]));
  assert.equal(by.a.status, 'attention');
  assert.equal(by.b.status, 'insufficient');
  assert.equal(by.b.accuracy, 22.2);
});

test('buildSyllabusHealthViewModel: abaixo da meta ordena por pontos em jogo, não por distância', () => {
  const subject = id => ({ id, name: id, topics: [{ id: id + '-t', status: 'Concluído' }] });
  const state = {
    subjects: [subject('ingles'), subject('especificos')],
    questoes: [
      { subjectId: 'ingles', resolved: 20, correct: 10 }, // 50%: 30 p.p. abaixo
      { subjectId: 'especificos', resolved: 20, correct: 14 }, // 70%: 10 p.p. abaixo
    ],
    metas: { metaAprovacao: 80 },
    examBlueprint: {
      subjects: [
        { subjectId: 'ingles', expectedQuestions: 5, questionWeight: 1 },
        { subjectId: 'especificos', expectedQuestions: 30, questionWeight: 1.5 },
      ],
    },
  };
  const { subjects } = buildSyllabusHealthViewModel(state);
  assert.deepEqual(
    subjects.map(s => s.id),
    ['especificos', 'ingles']
  );
  assert.equal(subjects[0].pointsAtStake, 4.5); // 45 pts × 10%
  assert.equal(subjects[1].pointsAtStake, 1.5); // 5 pts × 30%
});

const multiExamState = profiles => {
  const subject = id => ({ id, name: id, topics: [] });
  const row = (subjectId, expectedQuestions, questionWeight = 1) => ({
    subjectId,
    expectedQuestions,
    questionWeight,
  });
  const a = {
    id: 'a',
    name: 'A',
    status: 'ativa',
    interest: 'principal',
    examDate: null,
    subjects: [row('ingles', 5), row('especificos', 20, 1.5)],
  };
  const b = { ...a, id: 'b', name: 'B', subjects: [row('especificos', 10)] };
  return {
    subjects: [subject('ingles'), subject('especificos')],
    questoes: [
      { subjectId: 'ingles', date: '2026-11-20', resolved: 20, correct: 10 }, // 30 p.p. abaixo
      { subjectId: 'especificos', date: '2026-11-20', resolved: 20, correct: 14 }, // 10 p.p.
    ],
    metas: { metaAprovacao: 80 },
    examBlueprint: { activeExamTags: ['a'], subjects: a.subjects },
    examProfiles: profiles === 1 ? [a] : [a, b],
  };
};

test('pontos em jogo combinam as provas ativas pelo peso de cada prova', () => {
  const by = Object.fromEntries(
    buildSyllabusHealthViewModel(multiExamState(2), '2026-11-30').subjects.map(s => [s.id, s])
  );
  // Mesmo peso: (30 + 10) / 2 = 20 pts × 10%.
  assert.equal(by.especificos.pointsAtStake, 2);
  // Só A tem Inglês no edital: B sai da conta.
  assert.equal(by.ingles.pointsAtStake, 1.5);
});

test('com uma prova ativa os pontos em jogo são os do edital em foco', () => {
  const single = multiExamState(1);
  const { examProfiles, ...withoutProfiles } = single;
  assert.deepEqual(
    buildSyllabusHealthViewModel(single, '2026-11-30'),
    buildSyllabusHealthViewModel(withoutProfiles, '2026-11-30')
  );
  assert.equal(examProfiles.length, 1);
});

test('a prova em foco usa os pesos do blueprint, não a cópia antiga do perfil', () => {
  const state = multiExamState(2);
  state.examFocusId = 'a';
  // Edição de pesos ainda não sincronizada com o perfil: só o blueprint tem Específicos = 40.
  state.examBlueprint.subjects = [
    { subjectId: 'especificos', expectedQuestions: 40, questionWeight: 1 },
  ];
  const by = Object.fromEntries(
    buildSyllabusHealthViewModel(state, '2026-11-30').subjects.map(s => [s.id, s])
  );
  // (30*0 + ...) A=40q x10p.p.; B=10q x 10p.p. -> média 25 x 10p.p. = 2.5
  assert.equal(by.especificos.pointsAtStake, 2.5);
  // Inglês saiu do edital em foco: só B existe e B não o tem.
  assert.equal(by.ingles.pointsAtStake, null);
});

test('buildSyllabusHealthViewModel: com recorte do concurso, usa só as questões do recorte', () => {
  const state = {
    subjects: [{ id: 's', name: 'Português', topics: [{ id: 't', status: 'Em andamento' }] }],
    questoes: [
      { subjectId: 's', resolved: 20, correct: 18 }, // 90%, fora do recorte
      { subjectId: 's', resolved: 20, correct: 10 }, // 50%, no recorte
    ],
    metas: { metaAprovacao: 80 },
  };
  assert.equal(buildSyllabusHealthViewModel(state).subjects[0].accuracy, 70);
  const scoped = buildSyllabusHealthViewModel(state, undefined, { questions: [state.questoes[1]] });
  assert.equal(scoped.subjects[0].accuracy, 50);
});
