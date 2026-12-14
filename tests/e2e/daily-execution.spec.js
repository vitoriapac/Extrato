import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { generateDemoData } from '../../src/demo/demo-generator.js';
import { activateTab, expectNoPageOverflow } from './helpers.js';
import { withPixelAlignedCapture } from './helpers/visual-capture.js';

async function prepare(page, { dense = true } = {}) {
  await page.clock.install({ time: new Date('2026-10-01T12:00:00-03:00') });
  await page.goto('/?test=1');
  await expect(page.locator('#testReport')).toBeVisible();
  await page.locator('#testReport').evaluate(node => node.remove());
  const state = dense
      ? generateDemoData({ today: '2026-10-01' })
      : await page.evaluate(() => structuredClone(window.__EXTRATO_TEST__.getState())),
    subject = state.subjects[0],
    topic = subject.topics[0];
  state.dailyPlans = state.dailyPlans.map(plan =>
    plan.date === '2026-10-01' ? { ...plan, date: '2026-10-02' } : plan
  );
  state.dailyPlans.push({
    id: 'today',
    date: '2026-10-01',
    availableMinutes: 120,
    plannedMinutes: 20,
    items: [
      {
        id: 'daily-first',
        subjectId: subject.id,
        topicId: topic.id,
        type: 'study',
        plannedMinutes: 10,
        executedSeconds: 0,
        status: 'planned',
        sessionIds: [],
      },
      {
        id: 'daily-second',
        subjectId: subject.id,
        topicId: topic.id,
        type: 'questions',
        plannedMinutes: 10,
        executedSeconds: 0,
        status: 'planned',
        sessionIds: [],
      },
    ],
  });
  await page.evaluate(state => {
    const api = window.__EXTRATO_TEST__,
      validation = api.validateBackupData(state);
    if (!validation.valid) throw Error(validation.message);
    api.setState(validation.normalized);
    api.renderAll();
  }, state);
  await activateTab(page, 'dashboard');
}
test('Hoje inicia sessão vinculada, atualiza progresso e avança sem reload', async ({ page }) => {
  await prepare(page);
  const card = page.locator('.overview-now-action');
  const action = await card.locator('.overview-action-card').boundingBox(),
    progress = await card.locator('.daily-execution-summary').boundingBox();
  expect(progress.y).toBeGreaterThan(action.y + action.height - 1);
  await expect(card).toContainText(/0 de \d+ atividades? concluídas?/);
  await expect(card).not.toContainText('do plano concluído');
  await card.getByRole('button', { name: 'Iniciar estudo', exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window.__EXTRATO_TEST__.getState().activeTimer.planItemId))
    .toBe('daily-first');
  // The timer lives in Hoje; starting from the overview opens it in focus mode, Esc comes back.
  await expect(page.locator('body')).toHaveClass(/timer-focus-active/);
  await page.keyboard.press('Escape');
  await expect(card.getByRole('button', { name: 'Retomar sessão' })).toBeVisible();
  await page.clock.fastForward('00:10:00');
  await card.getByRole('button', { name: 'Retomar sessão' }).click();
  await page.locator('#timerFinishBtn').click();
  await expect(page.locator('#sessionModalOverlay')).toBeVisible();
  await page.locator('#sessionModalSaveBtn').click();
  await activateTab(page, 'dashboard');
  await expect(card).toContainText('50% do plano concluído');
  await expect(
    card.getByRole('img', { name: 'Progresso das atividades planejadas: 50 de 100' })
  ).toBeVisible();
  await expect(card).toContainText('Questões');
  await expect(card.locator('[data-daily-start]')).toHaveAttribute(
    'data-daily-start',
    'daily-second'
  );
  const state = await page.evaluate(() => window.__EXTRATO_TEST__.getState());
  expect(state.studySessions.at(-1).planItemId).toBe('daily-first');
  await page.clock.fastForward('00:00:01');
  await page.evaluate(() => window.__EXTRATO_TEST__.settleSaves());
  await page.goto('/');
  await expect(card).toContainText('50% do plano concluído');
});
for (const [width, theme] of [
  [320, 'light'],
  [375, 'dark'],
  [430, 'light'],
])
  test(`card Hoje acessível: ${width}px ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1100 });
    await prepare(page);
    if (theme === 'dark') await page.locator('#themeToggleBtn').evaluate(node => node.click());
    const card = page.locator('.overview-now-action');
    await expectNoPageOverflow(page);
    expect(
      (
        await new AxeBuilder({ page })
          .include('.overview-now-action')
          .withTags(['wcag2a', 'wcag2aa'])
          .analyze()
      ).violations
    ).toEqual([]);
    await card.evaluate(node => window.scrollBy(0, node.getBoundingClientRect().top - 120));
    if (process.platform === 'win32')
      await withPixelAlignedCapture(card, () =>
        expect(card).toHaveScreenshot(`today-${width}-${theme}-win32.png`, {
          animations: 'disabled',
          maxDiffPixelRatio: 0.03,
        })
      );
    // Uma só resposta na Visão geral: o plano. A sugestão do diagnóstico fora do plano mora em Hoje.
    await expect(card.locator('.overview-action-suggestion')).toHaveCount(0);
    await expect(card.locator('[data-daily-start]')).toHaveCount(1);
    await card.getByRole('button', { name: 'Iniciar estudo', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('body')).toHaveClass(/timer-focus-active/);
    await page.keyboard.press('Escape');
    await expect(card.getByRole('button', { name: 'Retomar sessão' })).toBeVisible();
  });

test('execução diária explica estados vazios, parciais, concluídos e cronômetro com nomes longos', async ({
  page,
}) => {
  await prepare(page, { dense: false });
  const base = await page.evaluate(() => structuredClone(window.__EXTRATO_TEST__.getState()));
  base.studySessions = [];
  base.activeTimer = null;
  base.dailyPlans = base.dailyPlans.filter(plan => plan.id === 'today');
  const subject = base.subjects[0],
    topic = subject.topics[0];
  subject.name = 'Língua Portuguesa e interpretação de textos em contextos de concursos públicos';
  topic.name =
    'Interpretação e compreensão de textos extensos com análise de relações sintáticas e semânticas';
  const apply = state =>
    page.evaluate(state => {
      const api = window.__EXTRATO_TEST__;
      api.setState(state);
      api.renderAll();
    }, state);
  const card = page.locator('.overview-now-action');
  const empty = structuredClone(base);
  empty.dailyPlans[0].items = [];
  empty.dailyPlans[0].plannedMinutes = 0;
  await apply(empty);
  await expect(card).toContainText('Nenhuma atividade do plano para hoje');
  await expect(card.getByRole('button', { name: 'Abrir planejamento' })).toBeVisible();
  await apply(base);
  for (const width of [320, 390, 430, 1440]) {
    await page.setViewportSize({ width, height: 1100 });
    await expectNoPageOverflow(page);
    const boxes = await card.evaluate(node => {
      const action = node.querySelector('.overview-action-card').getBoundingClientRect(),
        summary = node.querySelector('.daily-execution-summary').getBoundingClientRect();
      return { action: action.bottom, summary: summary.top };
    });
    expect(boxes.summary).toBeGreaterThanOrEqual(boxes.action);
  }
  await card.screenshot({ path: test.info().outputPath('execution-desktop-long-names.png') });
  const partial = structuredClone(base);
  partial.studySessions = [
    {
      id: 'partial',
      date: '2026-10-01',
      subjectId: subject.id,
      topicId: topic.id,
      type: 'study',
      durationSeconds: 300,
      planItemId: 'daily-first',
    },
  ];
  await apply(partial);
  await expect(card).toContainText('25% do plano concluído');
  await expect(card).toContainText('0 de 2 atividades concluídas');
  await card.getByRole('button', { name: 'Continuar estudo', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(card.getByRole('button', { name: 'Retomar sessão' })).toBeVisible();
  const blocked = await page.evaluate(() => structuredClone(window.__EXTRATO_TEST__.getState()));
  blocked.studySessions[0].durationSeconds = 600;
  await apply(blocked);
  await expect(card.getByRole('button', { name: 'Finalize a sessão atual' })).toBeDisabled();
  const extra = structuredClone(base);
  extra.studySessions = [
    { ...partial.studySessions[0], type: 'questions', durationSeconds: 300 },
    { ...partial.studySessions[0], id: 'additional', planItemId: null, durationSeconds: 300 },
  ];
  await apply(extra);
  const context = card.locator('.daily-execution-context');
  await expect(context).not.toHaveAttribute('open');
  await expect(context.locator('p').first()).toBeHidden();
  await context.locator('summary').focus();
  await page.keyboard.press('Enter');
  await expect(context).toHaveAttribute('open', '');
  await expect(context).toContainText('estudo adicional');
  await expect(context).toContainText('atividade diferente');
  await expect(card.locator('.daily-execution-footer')).toBeVisible();
  const complete = structuredClone(base);
  complete.studySessions = [
    { ...partial.studySessions[0], durationSeconds: 600 },
    {
      ...partial.studySessions[0],
      id: 'questions',
      type: 'questions',
      planItemId: 'daily-second',
      durationSeconds: 600,
    },
  ];
  await apply(complete);
  await expect(card).toContainText('100% do plano concluído');
  await expect(card).toContainText('2 de 2 atividades concluídas');
  await expect(card).toContainText('Todas as atividades de hoje foram cumpridas');
  await expect(card.locator('[data-daily-start]')).toHaveCount(0);
});

test('sugestão fora do plano permite dispensar sem alterar a agenda', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 900 });
  await prepare(page);
  await page.evaluate(() => {
    const api = window.__EXTRATO_TEST__,
      state = structuredClone(api.getState());
    state.studySessions = state.studySessions.filter(session => session.date !== '2026-10-01');
    api.setState(state);
    api.renderAll();
  });
  await activateTab(page, 'hoje');
  const action = page.locator('#studyRecommendation .study-recommendation').first();
  await expect(action).toContainText('Sugestão do diagnóstico fora do Plano de hoje');
  await expect(action).toContainText('A próxima ação continua sendo');
  // Uma ação principal só: a sugestão fora do plano não tem medidor nem botão de seguir o plano.
  await expect(action).toHaveClass(/is-outside-plan/);
  await expect(action.locator('.priority-score-gauge')).toHaveCount(0);
  await expect(action.getByRole('button', { name: /Seguir plano de hoje/ })).toHaveCount(0);
  // Recolhida por padrão: o Plano de hoje é a única prioridade à vista.
  const fold = page.locator('#studyRecommendation .recommendation-outside-fold');
  await expect(fold).not.toHaveAttribute('open', '');
  await fold.locator(':scope > summary').click();
  await expect(
    action.getByRole('button', { name: /Estudar como atividade adicional/ })
  ).toBeVisible();
  const state = () =>
    page.evaluate(() => {
      const s = window.__EXTRATO_TEST__.getState();
      return JSON.stringify({
        plans: s.dailyPlans,
        weekly: s.studyPlans,
        sessions: s.studySessions,
        capacity: s.metas.horasPorDia,
      });
    });
  const before = await state();
  await expectNoPageOverflow(page);
  expect(
    (
      await new AxeBuilder({ page })
        .include('#studyRecommendation')
        .withTags(['wcag2a', 'wcag2aa'])
        .analyze()
    ).violations
  ).toEqual([]);
  await expect(
    action.getByRole('button', { name: 'Dispensar esta sugestão agora', exact: true })
  ).toBeHidden();
  await action.locator('.recommendation-more-options > summary').click();
  await action.getByRole('button', { name: 'Dispensar esta sugestão agora', exact: true }).click();
  await expect(action).toBeHidden();
  expect(await state()).toBe(before);
  await expectNoPageOverflow(page);
});

test('iniciar pelo Plano de hoje mostra disciplina e tópico no cronômetro', async ({ page }) => {
  await prepare(page);
  const names = await page.evaluate(() => {
    const s = window.__EXTRATO_TEST__.getState().subjects[0];
    return { subject: s.name, topic: s.topics[0].name };
  });
  await activateTab(page, 'hoje');
  await page
    .locator(`#planoHojeContent [data-delegated-click="startPlannedActivity('daily-first')"]`)
    .click();
  await expect
    .poll(() => page.evaluate(() => window.__EXTRATO_TEST__.getState().activeTimer.planItemId))
    .toBe('daily-first');
  const target = page.locator('#studyTimerTarget');
  await expect(target).toContainText(`${names.subject} — ${names.topic}`);
  await expect(target).not.toContainText('undefined');
});

test('iniciar pelo Plano de hoje abre o modo foco e Esc devolve ao Hoje', async ({ page }) => {
  await prepare(page);
  await activateTab(page, 'hoje');
  await page
    .locator(`#planoHojeContent [data-delegated-click="startPlannedActivity('daily-first')"]`)
    .click();
  await expect(page.locator('body')).toHaveClass(/timer-focus-active/);
  await expect(page.locator('#timerFocusDemoLabel')).toBeHidden();
  await expect(page.locator('#studyTimerDisplay')).toBeInViewport();
  await expect(page.locator('#timerPauseBtn')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('#panel-hoje')).toBeVisible();
  await expect(
    page.locator(`#panel-hoje [data-delegated-click="openStudyTimerFocus()"]`).first()
  ).toBeFocused();
});

test('Esc no fim da sessão mantém o tempo e descartar pede confirmação', async ({ page }) => {
  await prepare(page);
  await activateTab(page, 'hoje');
  await expect(page.locator('#timerFinishBtn')).toBeDisabled();
  await expect(page.locator('#timerResetBtn')).toBeDisabled();
  await page.locator('#timerStartBtn').click();
  await page.clock.fastForward('00:05:00');
  await page.locator('#timerFinishBtn').click();
  await expect(page.locator('#sessionModalOverlay')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#sessionModalOverlay')).toBeHidden();
  await expect(page.locator('#studyTimerDisplay')).not.toHaveText('00:00');
  await page.locator('#timerFinishBtn').click();
  await page.locator('#sessionModalSkipBtn').click();
  await expect(page.locator('#modalOverlay')).toBeVisible();
  await page.locator('#modalCancelBtn').click();
  await expect(page.locator('#sessionModalOverlay')).toBeVisible();
  await expect(page.locator('#studyTimerDisplay')).not.toHaveText('00:00');
  await page.locator('#sessionModalSkipBtn').click();
  await page.locator('#modalConfirmBtn').click();
  await expect(page.locator('#studyTimerDisplay')).toHaveText('00:00');
});

test('finalizar no modo foco mostra o registro da sessão por cima do cronômetro', async ({
  page,
}) => {
  await prepare(page);
  await activateTab(page, 'hoje');
  await page
    .locator(`#planoHojeContent [data-delegated-click="startPlannedActivity('daily-first')"]`)
    .click();
  await expect(page.locator('body')).toHaveClass(/timer-focus-active/);
  await page.clock.fastForward('00:02:00');
  await page.locator('#timerFinishBtn').click();
  await expect(page.locator('#sessionModalOverlay')).toBeVisible();
  // toBeVisible and elementFromPoint both miss this: the open modal makes the focus card inert, which removes it from hit testing while it still paints on top.
  const layers = await page.evaluate(() => ({
    modal: Number(getComputedStyle(document.getElementById('sessionModalOverlay')).zIndex),
    focus: Number(getComputedStyle(document.querySelector('#study-timer')).zIndex),
  }));
  expect(layers.modal).toBeGreaterThan(layers.focus);
  await page.locator('#sessionModalSaveBtn').click();
  await expect(page.locator('body')).not.toHaveClass(/timer-focus-active/);
});
