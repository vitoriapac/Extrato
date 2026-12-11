import { test, expect } from '@playwright/test';
import {
  activateTab,
  expectNoPageOverflow,
  openDemo,
  overviewRecommendationId,
  openPerformanceSection,
} from './helpers.js';

test('Visão Geral e Hoje compartilham a mesma recomendação prioritária', async ({ page }) => {
  await openDemo(page);
  const overviewAction = page.locator('#overviewNextAction .overview-action-card');
  await expect(overviewAction).toBeVisible();
  await expect(page.locator('.overview-now')).toBeVisible();
  const planned = (await overviewAction.getAttribute('data-decision-role')) === 'planned';
  // A pending plan item is the single primary action; a different recommendation is only a suggestion line.
  if (planned)
    await expect(
      overviewAction.locator('[data-daily-start], [data-daily-resume], button:disabled')
    ).toHaveCount(1);
  else await expect(overviewAction).toHaveAttribute('data-study-action-source', 'overview');
  const suggestion = overviewAction.locator('.overview-action-suggestion', {
    hasText: 'Sugestão do diagnóstico',
  });
  const topic = await (
    (await suggestion.count()) ? suggestion : overviewAction.locator('h3')
  ).innerText();
  const actionId = await overviewRecommendationId(page);
  await expect(page.locator('#overviewExamToday')).toBeVisible();
  // O cabeçalho fixo passa de 45px para 87px ao rolar e desloca o conteúdo 42px; o clique por
  // coordenadas erra o botão nesse limite, então o atalho é acionado direto (como activateTab).
  await page.locator('#overviewAttentionViewAll').evaluate(button => button.click());
  await expect(page.locator('#panel-hoje')).toHaveClass(/active/);
  const todayAction = page.locator('#studyRecommendation .study-recommendation').first();
  await expect(todayAction).toHaveAttribute('data-study-action-source', 'today');
  await expect(todayAction).toHaveAttribute('data-study-action-id', actionId);
  // Hoje shows "Disciplina — Tópico" and the overview "Disciplina · Tópico"; subject names may
  // contain " — " themselves (e.g. "Caixa Econômica Federal — Específicos"), so swap the last one.
  const overviewLabel = title => {
    const index = title.lastIndexOf(' — ');
    return index < 0 ? title : `${title.slice(0, index)} · ${title.slice(index + 3)}`;
  };
  if (!planned) {
    await expect
      .poll(async () =>
        topic
          .toLocaleLowerCase()
          .includes(overviewLabel(await todayAction.locator('h4').innerText()).toLocaleLowerCase())
      )
      .toBe(true);
  }
  // Fora do plano, a sugestão fica recolhida em "O diagnóstico também sugere".
  await page.evaluate(() =>
    document
      .querySelectorAll('#studyRecommendation .recommendation-outside-fold')
      .forEach(d => (d.open = true))
  );
  await expect(
    page.locator('#studyRecommendation .recommendation-actions .btn').first()
  ).toBeVisible();
  await activateTab(page, 'desempenho');
  await openPerformanceSection(page, 'diagnosis');
  const diagnosisActions = page.locator(
    '#diagnosisCenter .diagnostic-row button[data-study-action-source="diagnosis"]'
  );
  await expect(diagnosisActions.first()).toBeVisible();
  await expect(diagnosisActions.first()).toHaveAttribute(
    'data-activity-type',
    /study|questions|review|prerequisite/
  );
});

test('aba Hoje prioriza ação e plano e recolhe apenas análises secundárias', async ({ page }) => {
  await openDemo(page);
  await activateTab(page, 'hoje');
  const action = await page
    .locator('#studyRecommendation')
    .evaluate(element => element.getBoundingClientRect().top);
  const plan = await page
    .locator('#planoHojeContent')
    .evaluate(element => element.getBoundingClientRect().top);
  const alerts = await page
    .locator('#alertasInteligentesList')
    .evaluate(element => element.getBoundingClientRect().top);
  expect(plan).toBeLessThan(action);
  // Com o Modo Foco ligado (padrão da demo), "Atenção" sai da tela de propósito.
  if (await page.locator('#alertasInteligentesList').isVisible())
    expect(action).toBeLessThan(alerts);
  await expect(
    page.getByRole('heading', { name: 'Sugestão do diagnóstico', exact: true })
  ).toBeVisible();
  await page.evaluate(() =>
    document
      .querySelectorAll('#studyRecommendation .recommendation-outside-fold')
      .forEach(d => (d.open = true))
  );
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.locator('#planoHojeContent')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true
    );
    if (width === 1440)
      expect(
        await page
          .locator('#studyRecommendation .recommendation-content')
          .first()
          .evaluate(node => node.getBoundingClientRect().width)
      ).toBeGreaterThan(400);
    await page
      .locator('#panel-hoje')
      .screenshot({ path: test.info().outputPath(`today-plan-first-${width}.png`) });
  }
  await activateTab(page, 'desempenho');
  await openPerformanceSection(page, 'diagnosis');
  await expect(page.locator('#diagnosisCenter')).toBeVisible();
  await expect(
    page.locator('section:has(#diagnosisCenter) [data-performance-open="metas"]')
  ).toBeVisible();
  await activateTab(page, 'metas');
  await expect(page.locator('#weeklyReplan')).toBeVisible();
});

test('Foco na fila deixa só plano, cronômetro e compromissos em Hoje', async ({ page }) => {
  await openDemo(page);
  await activateTab(page, 'hoje');
  const toggle = page.locator('#dailyFocusToggleBtn');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.today-recommendation-card')).toBeVisible();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  for (const hidden of ['.today-recommendation-card', '#todayAlertsFold', '.today-metas-section'])
    await expect(page.locator(hidden)).toBeHidden();
  for (const shown of ['#planoHojeContent', '#study-timer', '.today-agenda-card'])
    await expect(page.locator(shown)).toBeVisible();
});

for (const [aba, navegacao, secoes] of [
  [
    'agenda',
    'Seções da Agenda',
    [
      ['Calendário', '#agendaTasksTitle'],
      ['Revisões espaçadas', '#agendaReviewsTitle'],
      ['Status e filas', '#agendaStatusTitle'],
    ],
  ],
  [
    'questoes',
    'Seções de Questões e Simulados',
    [
      ['Simulados', '#simuladosSectionHeading'],
      ['Análises', '#topicPerformanceCard'],
      ['Questões', '#questoesSectionHeading'],
    ],
  ],
]) {
  test(`celular: a faixa de seções de ${aba} leva a cada seção sem cobrir o título`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openDemo(page);
    await activateTab(page, aba);
    const nav = page.getByRole('navigation', { name: navegacao });
    for (const [nome, alvo] of secoes) {
      const link = nav.locator('a,[role="tab"]').filter({ hasText: nome });
      await link.click();
      expect((await link.boundingBox()).height).toBeGreaterThanOrEqual(44);
      await expect(page.locator(`#panel-${aba}`)).toHaveClass(/active/);
      await expect(page.locator(alvo)).toBeInViewport();
      await expect
        .poll(async () => {
          const fim = await nav.boundingBox();
          const titulo = await page.locator(alvo).boundingBox();
          return titulo.y < fim.y || titulo.y >= fim.y + fim.height;
        })
        .toBe(true);
    }
    await expectNoPageOverflow(page);
  });
}
