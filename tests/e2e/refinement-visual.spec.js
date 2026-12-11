import { test, expect } from '@playwright/test';
import {
  activateTab,
  expectNoPageOverflow,
  openDemo,
  openPlanningAdjust,
  openPerformanceSection,
} from './helpers.js';

const sections = ['overview', 'subjects', 'questions', 'simulations', 'exam', 'consistency'];
const screenshotOptions = { animations: 'disabled', caret: 'hide', maxDiffPixelRatio: 0.08 };
const screenshotName = name => name.replace(/\.png$/, `-${process.platform}.png`);

for (const { name, width, theme, columns } of [
  { name: 'desktop-light', width: 1440, theme: 'light', columns: 2 },
  { name: 'desktop-dark', width: 1440, theme: 'dark', columns: 2 },
  { name: 'mobile-light', width: 375, theme: 'light', columns: 1 },
  { name: 'mobile-dark', width: 375, theme: 'dark', columns: 1 },
])
  test(`refinamento visual em Demo densa: ${name}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.clock.install({ time: new Date('2026-09-30T12:00:00-03:00') });
    await page.setViewportSize({ width, height: 900 });
    await openDemo(page);
    await page.evaluate(() => document.fonts.ready);
    if (theme === 'dark') await page.locator('#themeToggleBtn').evaluate(node => node.click());
    await activateTab(page, 'desempenho');
    for (const section of sections) {
      await openPerformanceSection(page, section);
      // Questões, Simulados e Inteligência da prova são seções da aba "Análise de resultados".
      const tabKey = ['simulations', 'exam'].includes(section) ? 'questions' : section;
      await expect(page.locator(`[data-performance-section="${tabKey}"]`)).toHaveAttribute(
        'aria-selected',
        'true'
      );
      await expectNoPageOverflow(page);
      if (section === 'exam')
        await expect(
          page.locator('#performanceSectionContent .exam-intelligence-hub')
        ).toBeVisible();
      else if (section === 'consistency')
        await expect(
          page.locator('#performanceSectionContent .performance-synthesis')
        ).toBeVisible();
      else if (['questions', 'simulations'].includes(section))
        await expect(page.locator(`#prova-${section} .performance-summary`)).toBeVisible();
      else
        await expect(page.locator('#performanceSectionContent .performance-summary')).toBeVisible();
      if (section === 'overview') {
        // A projeção até a prova mora em Simulados; a Visão geral só traz a faixa numa linha.
        await expect(
          page.locator('#performanceSectionContent .achievement-projection')
        ).toHaveCount(0);
        await expect(
          page.locator('#performanceSectionContent .readiness-history-summary')
        ).toHaveCount(1);

        const analyses = page.getByRole('tablist', { name: 'Análises de desempenho' });
        await expect(analyses).toBeVisible();
        const period = await page.locator('#performancePeriod').inputValue();
        const scope = await page.locator('.performance-scope-note').textContent();
        await analyses.getByRole('tab', { name: 'Por disciplina', exact: true }).click();
        await expect(
          page.locator('[data-performance-section="subjects"].performance-section-button')
        ).toHaveAttribute('aria-selected', 'true');
        await expect(page.locator('#performancePeriod')).toHaveValue(period);
        await expect(page.locator('.performance-scope-note')).toHaveText(scope);
        await page
          .locator('.performance-section-button[data-performance-section="overview"]')
          .click();
      }
      if (section === 'overview' && process.platform === 'win32') {
        await page.setViewportSize({ width, height: 1200 });
        const overlays = page.locator('.demo-banner,.sticky-shell,.skip-link,#backToTopBtn');
        const previous = await overlays.evaluateAll(nodes =>
          nodes.map(node => {
            const opacity = node.style.opacity;
            node.style.opacity = '0';
            return opacity;
          })
        );
        try {
          await expect(
            page.locator('#performanceSectionContent .performance-summary')
          ).toHaveScreenshot(screenshotName(`desempenho-resumo-${name}.png`), screenshotOptions);
        } finally {
          await overlays.evaluateAll(
            (nodes, values) =>
              nodes.forEach((node, index) => {
                node.style.opacity = values[index];
              }),
            previous
          );
          await page.setViewportSize({ width, height: 900 });
        }
      }
    }
    await activateTab(page, 'metas');
    await openPlanningAdjust(page);
    expect(
      await page
        .locator('#metasActiveGoals')
        .evaluate(
          node =>
            node.compareDocumentPosition(document.querySelector('#metasCapacity')) &
            Node.DOCUMENT_POSITION_FOLLOWING
        )
    ).toBeTruthy();
    await expect(page.locator('#metasContainer .meta-card')).toHaveCount(6);
    await expect(page.locator('#metasContainer .goal-group--routine')).toContainText(
      'Meta de aderência'
    );
    await expect(page.locator('#metasContainer .goal-group')).toHaveCount(3);
    expect(
      await page
        .locator('#metasContainer .goal-group')
        .evaluateAll(nodes => nodes.map(node => node.id || node.getAttribute('aria-labelledby')))
    ).toEqual(['goalGroup-outcome', 'goalGroup-routine', 'goalGroup-volume']);
    const actualColumns = await page
      .locator('#metasContainer')
      .evaluate(element => getComputedStyle(element).gridTemplateColumns.split(' ').length);
    expect(actualColumns).toBe(columns);
    await expectNoPageOverflow(page);
    if (process.platform === 'win32') {
      const previous = await page
        .locator('.demo-banner,.sticky-shell,.skip-link')
        .evaluateAll(nodes =>
          nodes.map(node => {
            const opacity = node.style.opacity;
            node.style.opacity = '0';
            return opacity;
          })
        );
      try {
        await expect(page.locator('#metasContainer')).toHaveScreenshot(
          screenshotName(`metas-${name}.png`),
          screenshotOptions
        );
      } finally {
        await page
          .locator('.demo-banner,.sticky-shell,.skip-link')
          .evaluateAll(
            (nodes, values) => nodes.forEach((node, index) => (node.style.opacity = values[index])),
            previous
          );
      }
    }
  });

test('Metas usa duas colunas em tablet', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await openDemo(page);
  await activateTab(page, 'metas');
  await page.locator('#metasAdjust > summary').click();
  const columns = await page
    .locator('#metasContainer')
    .evaluate(element => getComputedStyle(element).gridTemplateColumns.split(' ').length);
  expect(columns).toBe(2);
  await expectNoPageOverflow(page);
});

test('Desempenho mantém orientação dentro dos cards quando não há dados', async ({ page }) => {
  await page.goto('/?test=1');
  await expect(page.locator('#testReport')).toBeVisible();
  await page.locator('#testReport').evaluate(element => element.remove());
  await page.evaluate(() => {
    const api = window.__EXTRATO_TEST__,
      state = structuredClone(api.getState());
    state.studySessions = [];
    state.questoes = [];
    state.simulados = [];
    state.dailyPlans = [];
    api.setState(state);
    api.renderAll();
  });
  await activateTab(page, 'desempenho');
  // Sem registro, as abas analíticas mostram o estado do modo iniciante, que diz quando ficam úteis (T32).
  for (const section of ['questions', 'subjects', 'diagnosis']) {
    // Provas não tem blocos #prova-* no modo iniciante: abre pela subaba.
    await page
      .locator(`[data-performance-section="${section}"]`)
      .evaluate(element => element.click());
    const state = page.locator('#performanceSectionContent [data-beginner-state]');
    await expect(state).toBeVisible();
    await expect(state).toContainText('30 questões respondidas ou 2 semanas de estudo');
    await expect(state).not.toHaveText('Sem dados.');
  }
  // Visão geral e Ritmo seguem completas.
  await openPerformanceSection(page, 'overview');
  await expect(page.locator('#performanceSectionContent [data-beginner-state]')).toHaveCount(0);
  await openPerformanceSection(page, 'consistency');
  await expect(page.locator('#performanceSectionContent [data-beginner-state]')).toHaveCount(0);
  await expect(page.locator('#performanceSectionContent')).toContainText('Atividade: 0 dias');
});
