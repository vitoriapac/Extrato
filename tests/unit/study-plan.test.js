import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStudyPlan } from '../../src/application/build-study-plan.js';
import { buildDailyPlanProposal } from '../../src/application/planning/distribute-study-plan.js';

test('prazo longo produz bloco distribuível sem ultrapassar capacidade ou esforço', () => {
  const weekly = buildStudyPlan({
    weeklyAvailableMinutes: 840,
    weeksUntilExam: 26,
    topics: [{ id: 't', topicId: 't', subjectId: 's', estimatedMinutes: 75 }],
  });
  assert.equal(weekly.weeklyNeedMinutes, 3);
  // Com folga, o plano usa a capacidade: o tópico inteiro cabe na semana.
  assert.equal(weekly.weeklyPlannedMinutes, 75);
  const daily = buildDailyPlanProposal({
    studyPlan: { ...weekly, id: 'w' },
    days: [{ date: '2026-11-06', availableMinutes: 120 }],
  });
  assert.equal(daily.plannedMinutes, weekly.weeklyPlannedMinutes);
  assert.equal(daily.unallocatedMinutes, 0);
});

test('carga e capacidade menores que 15 minutos não são aumentadas', () => {
  const short = buildStudyPlan({
    weeklyAvailableMinutes: 840,
    weeksUntilExam: 26,
    topics: [{ id: 't', estimatedMinutes: 7 }],
  });
  assert.equal(short.weeklyPlannedMinutes, 7);
  const limited = buildStudyPlan({
    weeklyAvailableMinutes: 8,
    weeksUntilExam: 26,
    topics: [{ id: 't', estimatedMinutes: 75 }],
  });
  assert.equal(limited.weeklyPlannedMinutes, 7);
});

test('distribui o orçamento semanal sem ultrapassar disponibilidade', () => {
  const plan = buildStudyPlan({
    weeklyAvailableMinutes: 600,
    weeksUntilExam: 10,
    topics: [
      {
        id: 'a',
        subjectId: 's1',
        subjectName: 'A',
        estimatedMinutes: 300,
        examImpact: 90,
        masteryGap: 70,
        retentionNeed: 60,
      },
      {
        id: 'b',
        subjectId: 's2',
        subjectName: 'B',
        estimatedMinutes: 300,
        examImpact: 40,
        masteryGap: 40,
        retentionNeed: 30,
      },
    ],
  });
  // Ocupa a disponibilidade menos a reserva (600 → 540), não só o ritmo mínimo (60).
  assert.equal(plan.weeklyPlannedMinutes, 540);
  assert.ok(plan.subjects[0].minutes > plan.subjects[1].minutes);
  assert.equal(
    Object.values(plan.activityMix).reduce((sum, value) => sum + value, 0),
    540
  );
});

test('identifica esforço ausente sem inventar carga', () => {
  const plan = buildStudyPlan({
    weeklyAvailableMinutes: 600,
    weeksUntilExam: 5,
    topics: [
      { id: 'a', estimatedMinutes: null },
      { id: 'b', estimatedMinutes: 100 },
    ],
  });
  assert.deepEqual(plan.missingEffort, ['a']);
  assert.equal(plan.remainingMinutes, 100);
  assert.equal(plan.confidence, 0.33);
});

test('exige prova, disponibilidade e ao menos um esforço configurado', () => {
  assert.equal(
    buildStudyPlan({ topics: [], weeklyAvailableMinutes: 0, weeksUntilExam: 0 }).state,
    'insufficient'
  );
});

test('redistribui minutos quando um tópico atinge sua carga restante', () => {
  const plan = buildStudyPlan({
    weeklyAvailableMinutes: 100,
    weeksUntilExam: 1,
    topics: [
      { id: 'a', subjectId: 's1', subjectName: 'A', estimatedMinutes: 10, examImpact: 100 },
      { id: 'b', subjectId: 's2', subjectName: 'B', estimatedMinutes: 90, examImpact: 10 },
    ],
  });
  assert.equal(plan.weeklyPlannedMinutes, 90);
  assert.equal(plan.items.find(item => item.id === 'a').minutes, 10);
});

test('expõe capacidade, necessidade, saldo e ritmo semanal', () => {
  const deficit = buildStudyPlan({
    weeklyAvailableMinutes: 100,
    weeksUntilExam: 2,
    topics: [{ id: 'a', subjectId: 's1', estimatedMinutes: 300 }],
  });
  assert.equal(deficit.weeklyNeedMinutes, 150);
  assert.equal(deficit.weeklyBalanceMinutes, -50);
  assert.equal(deficit.paceState, 'deficit');
  const surplus = buildStudyPlan({
    weeklyAvailableMinutes: 300,
    weeksUntilExam: 2,
    topics: [{ id: 'a', subjectId: 's1', estimatedMinutes: 300 }],
  });
  assert.equal(surplus.weeklyBalanceMinutes, 150);
  assert.equal(surplus.paceState, 'surplus');
});

test('não cria blocos semanais menores que 15 minutos quando o tópico é maior', () => {
  const topics = Array.from({ length: 40 }, (_, index) => ({
    id: 't' + index,
    subjectId: 's' + (index % 8),
    subjectName: 'S' + (index % 8),
    estimatedMinutes: 240,
    examImpact: 90 - index,
    masteryGap: 60,
    retentionNeed: 40,
  }));
  const plan = buildStudyPlan({ weeklyAvailableMinutes: 300, weeksUntilExam: 4, topics });
  assert.ok(plan.items.length > 0);
  for (const item of plan.items)
    assert.ok(item.minutes >= 15, `${item.id} recebeu ${item.minutes} min`);
  assert.equal(plan.weeklyPlannedMinutes, 270);
  const short = buildStudyPlan({
    weeklyAvailableMinutes: 300,
    weeksUntilExam: 1,
    topics: [
      { id: 'curto', estimatedMinutes: 10, examImpact: 50 },
      { id: 'longo', estimatedMinutes: 400, examImpact: 90 },
    ],
  });
  assert.equal(short.items.find(item => item.id === 'curto')?.minutes, 10);
});

test('manutenção semanal conta revisões vencendo e tópicos frágeis, não todo tópico concluído', () => {
  const covered = (id, extra) => ({
    id,
    subjectId: 's1',
    covered: true,
    estimatedMinutes: 60,
    ...extra,
  });
  const plan = buildStudyPlan({
    weeklyAvailableMinutes: 600,
    weeksUntilExam: 4,
    topics: [
      covered('so-retencao', { retentionRisk: 70 }),
      covered('revisao-vencida', { retentionRisk: 70, reviewUrgency: 52 }),
      covered('fragil', { masteryGap: 55 }),
    ],
  });
  // revisão vencida = 1 bloco de 15 min; frágil mantém a sessão semanal (60 min); só retenção espera a revisão.
  assert.equal(plan.weeklyNeedMinutes, 75);
});

test('com folga, a semana ocupa a capacidade e alterna disciplinas', () => {
  const topic = (id, subjectId, examImpact) => ({
    id,
    topicId: id,
    subjectId,
    subjectName: subjectId,
    estimatedMinutes: 120,
    examImpact,
    masteryGap: 70,
  });
  const plan = buildStudyPlan({
    weeklyAvailableMinutes: 600,
    weeksUntilExam: 26,
    topics: [
      ...['p1', 'p2', 'p3', 'p4', 'p5', 'p6'].map(id => topic(id, 'pt', 95)),
      topic('m1', 'mat', 40),
      topic('d1', 'dir', 30),
    ],
  });
  assert.equal(plan.weeklyPlannedMinutes, 540);
  assert.deepEqual(plan.subjects.map(s => s.subjectId).sort(), ['dir', 'mat', 'pt']);
  const pt = plan.subjects.find(s => s.subjectId === 'pt').minutes;
  assert.ok(pt > 0 && pt < 540, 'Português não fica com a semana inteira');
});

test('empate de prioridade segue a ordem do edital, não o id', () => {
  // Ids em ordem alfabética inversa à do edital: antes o 1º tópico era sorteado pelo UUID.
  const plan = buildStudyPlan({
    weeklyAvailableMinutes: 60,
    weeksUntilExam: 26,
    topics: ['z-origem', 'm-meio', 'a-talidomida'].map(id => ({
      id,
      topicId: id,
      subjectId: 's',
      estimatedMinutes: 120,
    })),
  });
  assert.equal(plan.items[0].id, 'z-origem');
});

test('semana de iniciante com muitos tópicos novos concentra e inclui questões', () => {
  const topics = Array.from({ length: 22 }, (_, index) => ({
    id: `t${index}`,
    topicId: `t${index}`,
    subjectId: `s${index % 6}`,
    estimatedMinutes: 180,
  }));
  const plan = buildStudyPlan({ weeklyAvailableMinutes: 567, weeksUntilExam: 18, topics });
  assert.ok(plan.items.length < 22, String(plan.items.length));
  assert.ok(plan.items.every(item => item.minutes >= 40));
  assert.ok(plan.items.some(item => item.activityMix.questions > 0));
});
