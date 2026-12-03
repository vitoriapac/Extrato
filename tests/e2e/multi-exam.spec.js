import { test, expect } from '@playwright/test';
import { activateTab, openPlanningSubtab } from './helpers.js';
import { seedProPlan, waitForAppReady } from './helpers/app-state.js';

const profileRows = page => page.locator('[data-exam-profile-row]');
const getProfiles = page =>
  page.evaluate(() =>
    window.__EXTRATO_TEST__.getState().examProfiles.map(p => ({
      id: p.id,
      status: p.status,
      examDate: p.examDate,
    }))
  );

test('segunda prova assume o foco, cita as duas na prioridade e devolve o foco quando passa', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-11-30T12:00:00-03:00') });
  await seedProPlan(page); // duas provas ativas exigem o plano Pro
  await page.goto('/?test=1');
  await waitForAppReady(page);
  await page.locator('#testReport').evaluate(element => element.remove());
  // Estado com uma única prova (BB, em 5 meses) e um tópico marcado para ela.
  await page.evaluate(() => {
    const api = window.__EXTRATO_TEST__,
      state = structuredClone(api.getState()),
      subject = state.subjects[0],
      base = subject.topics[0];
    subject.topics = [
      {
        ...base,
        id: 'comum',
        subjectId: subject.id,
        name: 'Tópico comum',
        examTags: ['bb-escriturario'],
        archived: false,
      },
    ];
    state.examDate = '2027-04-30';
    state.examBlueprint.examDate = '2027-04-30';
    state.examBlueprint.activeExamTags = ['bb-escriturario'];
    state.examBlueprint.subjects = [
      { subjectId: subject.id, priority: 'normal', expectedQuestions: 40, questionWeight: 1 },
    ];
    const { activeExamTags: _tags, ...fields } = state.examBlueprint;
    state.examProfiles = [
      {
        ...fields,
        id: 'bb-escriturario',
        name: 'BB Escriturário',
        interest: 'principal',
        status: 'ativa',
      },
    ];
    state.examFocusId = 'bb-escriturario';
    api.setState(state);
    api.renderAll();
  });
  await openPlanningSubtab(page, 'prova');
  await expect(profileRows(page)).toHaveCount(1);

  // Adiciona a segunda prova, Normal, a 10 dias, valendo para a disciplina do tópico.
  await page.getByRole('button', { name: 'Adicionar prova' }).click();
  const form = page.getByRole('form', { name: 'Nova prova' });
  await form.getByLabel('Nome da prova').fill('Prova relâmpago');
  await form.getByLabel('Data da prova').fill('2026-12-10');
  await form.getByLabel('Interesse').selectOption('normal');
  await form
    .getByRole('group', { name: 'Disciplinas desta prova' })
    .getByRole('checkbox')
    .first()
    .check();
  await form.getByRole('button', { name: 'Salvar' }).click();
  await expect(profileRows(page)).toHaveCount(2);

  // O cabeçalho passa a mostrar a prova nova em foco; a primeira vira "outra prova".
  await activateTab(page, 'dashboard');
  await expect(page.locator('#examCountdownFigure')).toHaveText('faltam 10 dias para a prova');
  await expect(page.locator('#examOthersBadgeMount')).toContainText('+1');
  await page.locator('#examOthersBadgeMount').getByRole('button', { name: '+1 prova' }).click();
  await expect(page.locator('#examOthersBadgeMount').getByRole('dialog')).toContainText(
    'BB Escriturário'
  );

  // Os pesos da prova nova são editados no blueprint do foco (o painel só cria a prova).
  await page.evaluate(() => {
    const api = window.__EXTRATO_TEST__,
      state = structuredClone(api.getState());
    state.examBlueprint.subjects = [
      {
        subjectId: state.subjects[0].id,
        priority: 'normal',
        expectedQuestions: 40,
        questionWeight: 1,
      },
    ];
    api.setState(state);
    api.renderAll();
  });

  // A razão da prioridade do tópico comum cita as duas provas.
  const reasons = await page.evaluate(() =>
    window.__EXTRATO_TEST__
      .intelligenceCandidates()
      .find(item => item.topicId === 'comum')
      .reasons.map(String)
  );
  expect(reasons.join(' ')).toContain(
    'vale 100 em Prova relâmpago (em 10 dias) e 100 em BB Escriturário (em 5 meses)'
  );

  // Passada a data, o foco volta para a primeira e a segunda aparece como Realizada.
  await page.clock.setSystemTime(new Date('2026-12-12T12:00:00-03:00'));
  await page.evaluate(() => {
    const api = window.__EXTRATO_TEST__;
    api.setState(structuredClone(api.getState()));
    api.renderAll();
  });
  const profiles = await getProfiles(page);
  expect(profiles.find(p => p.examDate === '2026-12-10').status).toBe('realizada');
  expect(await page.evaluate(() => window.__EXTRATO_TEST__.getState().examFocusId)).toBe(
    'bb-escriturario'
  );
  await openPlanningSubtab(page, 'prova');
  await expect(
    page.locator('[data-exam-profile-row]', { hasText: 'Prova relâmpago' })
  ).toContainText('Realizada');
});
