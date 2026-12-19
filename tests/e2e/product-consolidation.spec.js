import { test, expect } from '@playwright/test';
import {
  activateTab,
  openDemo,
  expectNoPageOverflow,
  openSessionLog,
  openPlanningSubtab,
  openPerformanceSection,
  openPerformanceFilters,
  openPerformanceFold,
} from './helpers.js';
import { createDefaultState } from '../../src/state/defaults.js';
import { generateDemoData } from '../../src/demo/demo-generator.js';
import { DEMO_EXPERIENCE_PROFILES } from '../../src/demo/demo-preparation-profiles.js';

async function showSessions(page) {
  await openSessionLog(page);
  await page.evaluate(() => {
    document.getElementById('desempenho-study').open = true;
  });
}

test('calendário móvel: o mês cabe na tela, sem rolagem lateral, e a lista segue acessível', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await openDemo(page);
  await activateTab(page, 'agenda');
  const grid = page.locator('#monthCalendar .month-grid-wrap');
  await expect(grid).toHaveAttribute('aria-describedby', 'calendarScrollHelp');
  await page.locator('.calendar-view-btn[data-calendar-view="month"]').click();
  // Abaixo de 480px a grade encolhe para caber: os 7 dias aparecem sem arrastar.
  expect(await grid.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await expectNoPageOverflow(page);
  await page.locator('.calendar-view-btn[data-calendar-view="agenda"]').click();
  await expect(page.locator('#panel-agenda')).toHaveAttribute('data-calendar-view', 'agenda');
  await expectNoPageOverflow(page);
});

for (const [width, view] of [
  [1280, 'month'],
  [375, 'month'],
]) {
  test(`agenda abre em ${view === 'month' ? 'Mês' : 'Lista'} a ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await openDemo(page);
    await activateTab(page, 'agenda');
    await expect(page.locator('#panel-agenda')).toHaveAttribute('data-calendar-view', view);
  });
}

test('históricos editoriais distinguem filtros e mantêm estudo legível com poucos e muitos dados', async ({
  page,
}, testInfo) => {
  test.setTimeout(180_000);
  await page.clock.install({ time: new Date('2026-10-03T12:00:00-03:00') });
  await page.goto('/?test=1');
  await expect(page.locator('#testReport')).toBeVisible();
  await page.locator('#testReport').evaluate(node => node.remove());
  await showSessions(page);
  const inspect = async name => {
    // Abas escondidas só desenham na primeira visita; os painéis abaixo são trocados direto no DOM.
    await activateTab(page, 'metas');
    await showSessions(page);
    for (const [width, theme] of [
      [390, 'light'],
      [1440, 'dark'],
    ]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(
        value => document.documentElement.setAttribute('data-theme', value),
        theme
      );
      await expectNoPageOverflow(page);
      await expect(page.locator('.timer-actions')).toHaveAttribute('role', 'group');
      await expect(page.locator('.strategic-timeline-method')).not.toHaveAttribute('open', '');
      const chrome = await page.evaluateHandle(() =>
        [
          ...document.querySelectorAll(
            '.sticky-shell,.overview-nav,.demo-banner,#backToTopBtn,.skip-link,#saveIndicator,#toast'
          ),
        ].map(node => {
          const saved = { node, parent: node.parentNode, next: node.nextSibling };
          node.remove();
          return saved;
        })
      );
      try {
        for (const [id, selector, panel] of [
          ['timeline', '#strategicTimelineDashboard', 'metas'],
          ['study', '#study-timer', 'hoje'],
          ['sessions', '#studySessionsCard', 'desempenho'],
          ['close', '#weeklyCloseDashboard', 'metas'],
        ]) {
          // Navigation chrome is detached here, so show the owning panel directly for the capture.
          await page.evaluate(
            ([name, target]) => {
              document
                .querySelectorAll('.panel')
                .forEach(node => node.classList.toggle('active', node.id === `panel-${name}`));
              // Planejamento shows one sub-tab at a time; the nav is detached here, so reveal directly.
              // Desempenho shows the session history only in its Ritmo e aderência sub-tab.
              if (name === 'desempenho')
                document
                  .getElementById('panel-desempenho')
                  .setAttribute('data-performance-view', 'consistency');
              const owner = document.querySelector(target)?.closest('[data-metas-subpanel]');
              if (owner) owner.open = true;
              if (owner)
                document
                  .querySelectorAll('[data-metas-subpanel]')
                  .forEach(node => (node.hidden = node !== owner));
            },
            [panel, selector]
          );
          const path = testInfo.outputPath(`${name}-${id}-${width}-${theme}.png`);
          await page.locator(selector).screenshot({ path, animations: 'disabled' });
          await testInfo.attach(`${name}-${id}-${width}-${theme}`, {
            path,
            contentType: 'image/png',
          });
        }
      } finally {
        await chrome.evaluate(rows =>
          rows.forEach(({ node, parent, next }) => parent.insertBefore(node, next))
        );
        await chrome.dispose();
        await page.evaluate(() =>
          document
            .querySelectorAll('.panel')
            .forEach(node => node.classList.toggle('active', node.id === 'panel-desempenho'))
        );
      }
    }
    await page.setViewportSize({ width: 320, height: 900 });
    await expectNoPageOverflow(page);
  };
  await expect(page.locator('#studySessionsEmpty')).toContainText(
    'Seu histórico de estudos começa aqui'
  );
  await expect(page.locator('#studySessionsCount')).toHaveText('0 sessões');
  await expect(page.locator('#studySessionsFilterSummary')).toBeHidden();
  await activateTab(page, 'metas');
  await openPlanningSubtab(page, 'historico');
  await page.locator('#strategicTimelineDashboard select').first().selectOption('assessments');
  await expect(page.locator('#strategicTimelineDashboard')).toContainText(
    'Nenhum evento neste filtro'
  );
  await showSessions(page);
  await inspect('empty');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page
    .locator('#studySessionsEmpty')
    .getByRole('button', { name: 'Iniciar estudo', exact: true })
    .click();
  await expect(page.locator('#timerStartBtn')).toBeFocused();
  await expect(page.locator('#panel-hoje')).toBeVisible();
  await showSessions(page);
  await page.evaluate(() => {
    const api = window.__EXTRATO_TEST__,
      state = structuredClone(api.getState());
    // A fresh state has no subjects; the session needs one to belong to.
    state.subjects = [
      {
        id: 'editorial-subject',
        name: 'Português',
        archived: false,
        topics: [
          {
            id: 'editorial-topic',
            name: 'Interpretação de Texto',
            status: 'Não iniciado',
            archived: false,
          },
        ],
      },
    ];
    state.studySessions = [
      {
        id: 'editorial-session',
        date: '2026-10-03',
        startedAt: '2026-10-03T12:00:00-03:00',
        endedAt: '2026-10-03T12:05:00-03:00',
        durationSeconds: 300,
        type: 'study',
        subjectId: 'editorial-subject',
        topicId: null,
        questionsResolved: 0,
        correctAnswers: 0,
        notes: '',
      },
    ];
    api.setState(state);
    api.renderAll();
  });
  await expect(page.locator('#studySessionsCount')).toHaveText('1 sessão');
  await expect(page.locator('#studySessionsFilterSummary')).toBeHidden();
  await page.locator('#studySessionsTypeFilter').selectOption('questions');
  await expect(page.locator('#studySessionsEmpty')).toContainText('Nenhuma sessão neste filtro');
  await expect(page.locator('#studySessionsFilterSummary')).toHaveText(
    '0 de 1 sessão no filtro atual'
  );
  await page
    .locator('#studySessionsEmpty')
    .getByRole('button', { name: 'Limpar filtros', exact: true })
    .click();
  await expect(page.locator('#studySessionsEmpty')).toBeHidden();
  await openDemo(page);
  await showSessions(page);
  await inspect('dense');
});

test('hierarquia editorial da Prontidão preserva ação, ajuda e leitura em mobile e desktop', async ({
  page,
}, testInfo) => {
  test.setTimeout(180_000);
  await page.clock.install({ time: new Date('2026-10-03T12:00:00-03:00') });
  await page.goto('/?test=1');
  await expect(page.locator('#testReport')).toBeVisible();
  await page.locator('#testReport').evaluate(node => node.remove());
  const openTrajectory = async () => {
    const fold = page.locator('details.performance-details--trajectory');
    if (!(await fold.evaluate(node => node.open))) await fold.locator(':scope > summary').click();
  };
  await activateTab(page, 'desempenho');
  await openTrajectory();
  const inspect = async stateName => {
    for (const [width, theme] of [
      [390, 'light'],
      [390, 'dark'],
      [1440, 'light'],
      [1440, 'dark'],
      [320, 'light'],
    ]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(
        value => document.documentElement.setAttribute('data-theme', value),
        theme
      );
      await expectNoPageOverflow(page);
      const root = page.locator('#approvalDashboard'),
        detail = root.locator('.readiness-explanation');
      await expect(root.locator('.kpi-grid')).toBeVisible();
      // A faixa projetada não se repete aqui: mora no topo e em Simulados.
      await expect(root.locator('.readiness-projection-summary')).toHaveCount(0);
      await expect(detail).not.toHaveAttribute('open', '');
      await expect(
        root.getByRole('button', { name: 'Entenda o Índice de Prontidão' })
      ).toBeHidden();
      const path = testInfo.outputPath(`${stateName}-${width}-${theme}.png`);
      await page.evaluate(() => document.activeElement?.blur());
      const chrome = await page.evaluateHandle(() =>
        [
          ...document.querySelectorAll(
            '.sticky-shell,.overview-nav,.demo-banner,#backToTopBtn,.skip-link,#saveIndicator,#toast'
          ),
        ].map(node => {
          const saved = { node, parent: node.parentNode, next: node.nextSibling };
          node.remove();
          return saved;
        })
      );
      try {
        await root.screenshot({ path, animations: 'disabled' });
      } finally {
        await chrome.evaluate(rows =>
          rows.forEach(({ node, parent, next }) => parent.insertBefore(node, next))
        );
        await chrome.dispose();
      }
      await testInfo.attach(`${stateName}-${width}-${theme}`, { path, contentType: 'image/png' });
      await detail.locator('summary').focus();
      await page.keyboard.press('Enter');
      await expect(detail).toHaveAttribute('open', '');
      await expect(
        root.getByRole('button', { name: 'Entenda o Índice de Prontidão' })
      ).toBeVisible();
      await detail.locator('summary').click();
      // O fechamento é registrado no evento toggle (assíncrono); sem esperar, a próxima volta redesenha com o estado antigo.
      await expect(detail).not.toHaveAttribute('open', '');
      await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 50)));
    }
  };
  await inspect('insufficient');
  await page.locator('#approvalDashboard .readiness-explanation > summary').click();
  const help = page
    .locator('#approvalDashboard')
    .getByRole('button', { name: 'Entenda o Índice de Prontidão' });
  await help.click();
  await expect(page.locator('#readiness')).toBeFocused();
  await page.getByRole('button', { name: 'Voltar à análise de origem' }).click();
  await expect(help).toBeFocused();
  await openDemo(page);
  await activateTab(page, 'desempenho');
  await openTrajectory();
  await inspect('dense-demo');
});

test('iniciante sem falsa precisão encontra configuração e coleta de evidências', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-10-03T12:00:00-03:00') });
  await page.goto('/?test=1');
  await expect(page.locator('#testReport')).toBeVisible();
  await page.locator('#testReport').evaluate(node => node.remove());
  await page.evaluate(state => {
    window.__EXTRATO_TEST__.setState(state);
    window.__EXTRATO_TEST__.renderAll();
  }, createDefaultState());
  await activateTab(page, 'dashboard');
  // Um cartão por vez: sem etapa concluída, as boas-vindas oferecem a configuração.
  await expect(page.locator('#overviewNextAction [data-guided-action="open"]')).toBeVisible();
  await expect(page.locator('#guidedOnboarding')).toBeHidden();
  await activateTab(page, 'desempenho');
  await openPerformanceSection(page, 'simulations');
  const projection = page.locator('.achievement-projection');
  await expect(projection.locator('.achievement-projection__status')).toHaveText('Sem evidência');
  const metric = label =>
    projection
      .locator('.achievement-projection__metrics > div')
      .filter({ hasText: label })
      .locator('strong');
  for (const label of ['Simulados comparáveis', 'Faixa projetada', 'Tendência em 30 dias'])
    await expect(metric(label)).toHaveText('—');
  await activateTab(page, 'desempenho');
  await openPerformanceSection(page, 'diagnosis');
  const action = page.locator('#diagnosisCenter .next-best-action');
  // A fresh start has no subjects, so no study action can be justified yet.
  await expect(action).toHaveAttribute('data-action-state', 'INSUFFICIENT_EVIDENCE');
  await expect(action).toContainText('Reunir evidências');
  await expect(action.locator('[data-study-action-source]')).toHaveCount(0);
  await activateTab(page, 'dashboard');
  await expect(page.locator('#overviewNextAction [data-guided-action="open"]')).toBeVisible();
});

test('cinco perfis percorrem a experiência consolidada com ação, contexto e leitura acessível', async ({
  page,
}, testInfo) => {
  test.setTimeout(300_000);
  const today = '2026-10-03';
  await page.clock.install({ time: new Date(today + 'T12:00:00-03:00') });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?test=1');
  await expect(page.locator('#testReport')).toBeVisible();
  await page.locator('#testReport').evaluate(node => node.remove());
  for (const profile of Object.keys(DEMO_EXPERIENCE_PROFILES)) {
    const state = generateDemoData({ today, preparationProfile: profile });
    await page.evaluate(value => {
      const api = window.__EXTRATO_TEST__,
        result = api.validateBackupData(value);
      if (!result.valid) throw Error(result.message);
      api.setState(result.normalized);
      api.renderAll();
    }, state);
    await activateTab(page, 'dashboard');
    await expect(page.locator('#approvalDashboard')).not.toBeEmpty();
    await expectNoPageOverflow(page);
    await activateTab(page, 'hoje');
    await expect(page.locator('#panel-hoje')).toBeVisible();
    await expectNoPageOverflow(page);
    await activateTab(page, 'desempenho');
    await openPerformanceSection(page, 'simulations');
    const trajectory = page.locator('.achievement-projection');
    await expect(trajectory).toBeVisible();
    if (profile === 'beginner')
      await expect(trajectory.locator('.achievement-projection__status')).toHaveText(
        'Sem evidência'
      );
    if (profile === 'high_performance')
      await expect(trajectory.locator('.achievement-projection__status')).toHaveText('No caminho');
    if (profile === 'irregular') await expect(trajectory).toContainText('Execução do plano baixa');
    if (profile === 'final_stretch')
      await expect(trajectory.locator('.achievement-projection__status')).toHaveText('Em risco');
    await expectNoPageOverflow(page);
    const capture = testInfo.outputPath(profile + '-desempenho-390.png');
    const chrome = await page.evaluateHandle(() =>
      [...document.querySelectorAll('.sticky-shell,#backToTopBtn,.skip-link')].map(node => {
        const position = { node, parent: node.parentNode, next: node.nextSibling };
        node.remove();
        return position;
      })
    );
    try {
      await trajectory.screenshot({ path: capture, animations: 'disabled' });
    } finally {
      await chrome.evaluate(positions =>
        positions.forEach(({ node, parent, next }) => parent.insertBefore(node, next))
      );
      await chrome.dispose();
    }
    await testInfo.attach(profile + '-desempenho-390', { path: capture, contentType: 'image/png' });
    await activateTab(page, 'metas');
    await expect(page.locator('#metasContainer')).not.toBeEmpty();
    await expectNoPageOverflow(page);
    await activateTab(page, 'dashboard');
    await expect(page.locator('#weeklyCloseDashboard')).not.toBeEmpty();
    // A análise longa e a comparação só entram no DOM quando a dobra do Histórico abre.
    await expect(page.locator('.weekly-comparison-detail')).toHaveCount(0);
    await expectNoPageOverflow(page);
  }
});

test('Demo apresenta próxima ação, evidências progressivas e explicação da Prontidão', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 375, height: 812 });
  await openDemo(page);
  await activateTab(page, 'desempenho');
  await openPerformanceSection(page, 'diagnosis');
  const action = page.locator('#diagnosisCenter .next-best-action');
  await expect(action).toBeVisible();
  await expect(action).toHaveAttribute(
    'data-action-state',
    /ACTION_REQUIRED|ACTION_OPTIONAL|MAINTAIN_PLAN|INSUFFICIENT_EVIDENCE|NO_ELIGIBLE_ACTION/
  );
  const first = page.locator('#diagnosisCenter .consolidated-diagnosis-row').first();
  await expect(first.locator('.diagnostic-quality')).toBeVisible();
  await expect(first.locator('.diagnostic-detail')).not.toHaveAttribute('open', '');
  await first.locator('.diagnostic-detail > summary').click();
  await expect(first.locator('.diagnostic-detail__body')).toBeVisible();
  // O aviso comum fica uma vez, na dobra "Como ler a fila", não em cada card.
  await expect(page.locator('#diagnosisCenter .diagnosis-reading-guide')).toContainText(
    'evidências e volumes não são somados'
  );
  await expectNoPageOverflow(page);

  await activateTab(page, 'desempenho');
  await openPerformanceSection(page, 'overview');
  await openPerformanceFold(page, 'Evolução da Prontidão');
  const explanation = page.locator('.readiness-change-explanation');
  await expect(explanation).toBeVisible();
  await explanation.locator(':scope > summary').click();
  await expect(explanation).toContainText(/Prontidão|comparação/);
  for (const section of ['questions', 'simulations', 'subjects', 'consistency']) {
    await openPerformanceSection(page, section);
    await expect(page.locator('#performanceSectionContent')).not.toBeEmpty();
    await expectNoPageOverflow(page);
  }
  await openPerformanceFilters(page);
  await page.locator('#performancePeriod').selectOption('90');
  const scope = await page.locator('.performance-scope-note').textContent();
  const records = () => page.evaluate(() => localStorage.getItem('bb-premium-study-data'));
  const before = await records();
  await openPerformanceFold(page, 'Como o plano foi cumprido');
  await page
    .locator('.adherence-summary')
    .getByRole('button', { name: 'Entenda aderência', exact: true })
    .click();
  await expect(page.locator('#adherence')).toBeFocused();
  await page.getByRole('button', { name: 'Voltar à análise de origem' }).click();
  await expect(page.locator('#performancePeriod')).toHaveValue('90');
  await expect(
    page.locator('.performance-section-button[data-performance-section="consistency"]')
  ).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.performance-scope-note')).toHaveText(scope);
  await expect(
    page
      .locator('.adherence-summary')
      .getByRole('button', { name: 'Entenda aderência', exact: true })
  ).toBeFocused();
  await openPerformanceSection(page, 'simulations');
  await page
    .locator('.achievement-projection__details > summary')
    .filter({ hasText: 'Como a faixa foi calculada' })
    .click();
  await page.getByRole('button', { name: 'Entenda faixa e confiança na ajuda' }).click();
  await expect(page.locator('#projections')).toBeFocused();
  await page
    .locator('#projections')
    .getByRole('button', { name: 'Ver projeção em Simulados', exact: true })
    .click();
  await expect(page.locator('.achievement-projection')).toBeFocused();
  await expect(page.locator('#performancePeriod')).toHaveValue('90');
  await expect(page.locator('.performance-scope-note')).toHaveText(scope);
  expect(await records()).toBe(before);
});

test('Diagnóstico não tem o cartão "Situação do preparo"; dias e tópicos ficam no cabeçalho do Extrato', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openDemo(page);
  await activateTab(page, 'desempenho');
  await openPerformanceSection(page, 'diagnosis');
  await expect(page.locator('#panel-desempenho')).not.toContainText('Situação do preparo');
  await expect(page.locator('#diagnosisHeaderMeta')).toHaveText(
    /\d+ dias? até a prova · \d+ tópicos restantes/
  );
});
