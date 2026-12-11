import { test, expect } from '@playwright/test';
import {
  activateTab,
  openDemo,
  expectNoPageOverflow,
  openAchievements,
  openPlanningSubtab,
  openPerformanceSection,
  selectSubjectCombobox,
} from './helpers.js';
import { withPixelAlignedCapture } from './helpers/visual-capture.js';
test('destaca prontidão e ativa o cabeçalho compacto ao rolar', async ({ page }) => {
  await openDemo(page);
  await expect(page.locator('.balance-label')).toHaveText('Índice de prontidão');
  await expect(page.locator('#statContent')).toContainText('%');
  const hero = (await page.locator('#balanceFigure').innerText()).replace(/\s/g, '');
  await page.evaluate(() => scrollTo(0, 600));
  await expect(page.locator('.sticky-shell')).toHaveClass(/is-compact/);
  const compact = (await page.locator('#compactReadiness').innerText()).replace(/\s/g, '');
  expect(compact).toBe(hero);
});
test('cabeçalho completo fica na Visão Geral e as demais áreas começam pela barra compacta', async ({
  page,
}) => {
  // Com dados (demo): no primeiro acesso vazio o corpo do cabeçalho fica recolhido de propósito.
  await openDemo(page);
  await activateTab(page, 'dashboard');
  await expect(page.locator('.statement')).not.toHaveClass(/statement--compact/);
  await expect(page.locator('.balance-label')).toBeVisible();
  await expect(page.locator('.mini-stats')).toBeVisible();
  await activateTab(page, 'agenda');
  await expect(page.locator('.statement')).toBeHidden();
  await expect(page.locator('.compact-header')).toBeVisible();
});
test('limpeza exige confirmação textual e fica desabilitada na demo', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.reload();
  await page.locator('#openDataManagementBtn').click();
  await expect(page.locator('#dataManagementOverlay, #dataManagementDialog')).toBeVisible();
  await page.getByRole('button', { name: 'Limpar todos os dados' }).click();
  await expect(page.locator('#modalMessage')).toContainText('excluirá');
  await page.getByRole('button', { name: 'Limpar dados…' }).click();
  await expect(page.locator('#modalPromptInput')).toBeVisible();
  await page.locator('#modalPromptInput').fill('ERRADO');
  await page.getByRole('button', { name: 'Limpar dados' }).click();
  await expect(page.locator('#modalPromptError')).toContainText('LIMPAR');
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await openDemo(page);
  await page.locator('#openDataManagementBtn').click();
  await expect(page.locator('#dataManagementOverlay, #dataManagementDialog')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Limpar todos os dados' })).toBeDisabled();
});
test('backup mantém ações destrutivas em zona separada', async ({ page }) => {
  await page.goto('/');
  await page.locator('#openDataManagementBtn').click();
  await expect(page.locator('#dataManagementOverlay, #dataManagementDialog')).toBeVisible();
  const danger = page.locator('.backup-block > .backup-danger-zone');
  await expect(danger).toContainText('Zona de perigo');
  await expect(danger.getByRole('button', { name: 'Limpar todos os dados' })).toBeVisible();
});
test('configuração estratégica comunica herança e conquista de cem horas', async ({ page }) => {
  await page.goto('/?test=1');
  await expect(page.locator('#testReport')).toBeVisible();
  await page.locator('#testReport').evaluate(element => element.remove());
  await page.evaluate(() => {
    const api = window.__EXTRATO_TEST__,
      state = structuredClone(api.getState()),
      subjectId = state.subjects[0].id;
    state.examBlueprint.masteryTarget = 80;
    state.examBlueprint.subjects = [
      {
        subjectId,
        priority: 'normal',
        expectedQuestions: 10,
        questionWeight: 1,
        masteryTarget: null,
      },
    ];
    state.studySessions = [{ id: 'hours-100', date: api.todayISO(), durationSeconds: 360000 }];
    api.setState(state);
    api.renderAll();
  });
  await activateTab(page, 'metas');
  await openPlanningSubtab(page, 'prova');
  await expect(page.locator('#subjectTargetEditor')).toContainText('Prioridade');
  // A meta de domínio herdada da geral aparece como sugestão (placeholder), não como valor salvo.
  await expect(page.locator('#subjectTargetEditor [data-field="mastery"]').first()).toHaveAttribute(
    'placeholder',
    '80'
  );
  await activateTab(page, 'dashboard');
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.__EXTRATO_TEST__
          .getState()
          .studySessions.reduce((sum, item) => sum + (Number(item.durationSeconds) || 0), 0)
      )
    )
    .toBe(360000);
  await openAchievements(page);
  await expect(
    page.locator('#badgesGrid .badge-card.unlocked').filter({ hasText: 'Cem horas' }).first()
  ).toContainText('Cem horas');
  await expect(page.locator('#badgesGrid .achievement-section h4').first()).toContainText(
    'Desbloqueadas'
  );
  await expect(page.locator('#badgesGrid .achievement-upcoming summary')).toContainText(
    'Próximas conquistas'
  );
});

test('modo foco mostra o contexto da tarefa, prende o teclado e Escape devolve o foco', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/?test=1');
  await expect(page.locator('#testReport')).toBeVisible();
  await page.locator('#testReport').evaluate(element => element.remove());
  await activateTab(page, 'hoje');
  const subject = await selectSubjectCombobox(page, '#timerSubjectSelect', { index: 1 });
  expect(subject.value).toBeTruthy();
  const topicSelect = page.locator('#timerTopicSelect'),
    topic = await topicSelect.locator('option').evaluateAll(options => {
      const option = options.find(item => item.value);
      return option ? { value: option.value, text: option.textContent } : null;
    });
  expect(topic).toBeTruthy();
  await topicSelect.selectOption(topic.value);
  await page.locator('#timerTypeSelect').selectOption('questions');
  const toggle = page.locator('#timerFocusToggle');
  await toggle.click();
  await expect(page.locator('body')).toHaveClass(/timer-focus-active/);
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.timer-block')).toHaveAttribute('role', 'region');
  await expect(page.locator('#timerFocusContext')).toBeVisible();
  await expect(page.locator('#timerFocusTitle')).toContainText(subject.text.trim());
  await expect(page.locator('#timerFocusTitle')).toContainText(topic.text.trim());
  await expect(page.locator('#timerFocusSubtitle')).toContainText('Questões');
  await expect(page.locator('.timer-context')).toBeHidden();
  await expect(page.locator('#timerStartBtn')).toBeFocused();
  const surface = page.locator('#study-timer'),
    focusable = surface.locator(
      'button:visible:not([disabled]),a[href]:visible,input:visible:not([disabled]),select:visible:not([disabled]),textarea:visible:not([disabled]),[tabindex]:visible:not([tabindex="-1"])'
    ),
    first = focusable.first(),
    last = focusable.last();
  await first.focus();
  await page.keyboard.press('Shift+Tab');
  await expect(last).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(first).toBeFocused();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    )
  ).toBeLessThanOrEqual(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('body')).not.toHaveClass(/timer-focus-active/);
  await expect(page.locator('#timerFocusContext')).toBeHidden();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(toggle).toBeFocused();
});

test('ações guiadas permanecem fáceis de tocar em celular e o aviso de sessão é anunciado', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openDemo(page);
  await activateTab(page, 'hoje');
  // Fora do plano, a sugestão fica recolhida; abrir para medir os alvos de toque.
  await page.evaluate(() =>
    document
      .querySelectorAll('#studyRecommendation .recommendation-outside-fold')
      .forEach(d => (d.open = true))
  );
  const buttons = page.locator('#studyRecommendation .recommendation-actions .btn');
  await expect(buttons.first()).toBeVisible();
  expect(
    await buttons.evaluateAll(items =>
      items.every(item => item.getBoundingClientRect().height >= 44)
    )
  ).toBe(true);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    )
  ).toBeLessThanOrEqual(1);
  await expect(page.locator('#toast')).toHaveAttribute('aria-live', 'polite');
});
test('componentes visuais não transbordam e controles usam o padrão comum', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await openDemo(page);
  await expect(page.locator('#studyTimerTarget')).toBeHidden();
  await expect(page.locator('#timerSubjectSelect')).toHaveClass(/ui-combobox__input/);
  for (const select of await page
    .locator(
      '#timerTopicSelect,#timerTypeSelect,#studySessionsPeriod,#studySessionsSubjectFilter,#studySessionsTypeFilter'
    )
    .all()) {
    await expect(select).toHaveClass(/select-control/);
    await expect(select).toHaveClass(/ui-select-field__control/);
  }
  const dashboardOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(dashboardOverflow).toBeLessThanOrEqual(1);
  await activateTab(page, 'questoes');
  const errorCards = page.locator('#subjectErrorProfile .error-profile-item');
  if (await errorCards.count())
    expect(
      await errorCards.evaluateAll(cards =>
        cards.every(card => card.scrollWidth <= card.clientWidth + 1)
      )
    ).toBe(true);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    )
  ).toBeLessThanOrEqual(1);
});

test('cronômetro não reserva espaço vazio e instruções explicam dados e rotina', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('#studyTimerTarget')).toBeHidden();
  await expect(page.locator('#guidedStrategy')).toBeHidden();
  await activateTab(page, 'instrucoes');
  await expect(page.getByRole('heading', { name: 'Como usar o Extrato de Estudos' })).toBeVisible();
  await expect(page.locator('#guide-start')).toContainText('Monte o edital');
  await expect(page.locator('#guide-data')).toContainText('Prontidão');
  await expect(page.locator('#guide-safety')).toContainText('Os dados ficam neste navegador');
});

test('meta do cronômetro mostra progresso acessível somente quando configurada', async ({
  page,
}) => {
  await page.goto('/?test=1');
  await expect(page.locator('#testReport')).toBeVisible();
  await page.locator('#testReport').evaluate(element => element.remove());
  await expect(page.locator('#studyTimerProgress')).toBeHidden();
  await page.evaluate(() => {
    const api = window.__EXTRATO_TEST__,
      state = structuredClone(api.getState());
    state.activeTimer = {
      ...(state.activeTimer || {}),
      accumulatedSeconds: 450,
      isRunning: false,
      targetMinutes: 15,
    };
    api.setState(state);
    api.refreshTimerDisplay();
  });
  await activateTab(page, 'hoje');
  const progress = page.locator('#studyTimerProgress');
  await expect(progress).toBeVisible();
  await expect(page.locator('#studyTimerTarget')).toBeVisible();
  await expect(progress).toHaveAttribute('aria-valuetext', / de \d+ min/);
});

test('instruções detalham áreas, fluxos, atalhos e dúvidas', async ({ page }) => {
  await page.goto('/');
  await activateTab(page, 'instrucoes');
  await expect(page.locator('#guide-areas')).toContainText('Questões & Simulados');
  await expect(page.locator('#guide-workflows')).toContainText('Planejar a semana');
  await expect(page.locator('#guide-shortcuts')).toContainText('Ctrl');
  await expect(page.locator('#guide-faq .help-reference-item')).toHaveCount(7);
});

test('atalho modificado navega sem capturar números isolados', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('2');
  await expect(page.locator('#panel-dashboard')).toHaveClass(/active/);
  await page.keyboard.press('Control+Shift+Digit2');
  await expect(page.locator('#panel-hoje')).toHaveClass(/active/);
});

test('botão de retorno permanece visível e volta ao topo', async ({ page }) => {
  await openDemo(page);
  await page.evaluate(() => scrollTo(0, 0));
  await expect(page.locator('#backToTopBtn')).toBeHidden();
  await page.evaluate(() => scrollTo(0, 900));
  await expect(page.locator('#backToTopBtn')).toBeVisible();
  await page.locator('#backToTopBtn').click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await expect(page.locator('#mainContent')).toBeFocused();
});
test('marca do cabeçalho volta para a Visão Geral e ao topo', async ({ page }) => {
  await openDemo(page);
  await activateTab(page, 'metas');
  await page.evaluate(() => scrollTo(0, 900));
  await page.locator('[data-go-home]:visible').first().click();
  await expect(page.locator('#panel-dashboard')).toHaveClass(/active/);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await expect(page.locator('[data-go-home]').first()).toBeFocused();
});

test('fechamento semanal e configuração estratégica preservam a hierarquia visual', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openDemo(page);
  await activateTab(page, 'metas');
  await openPlanningSubtab(page, 'fechamento');
  await expect(page.locator('#weeklyCloseDashboard .weekly-close-line')).toBeVisible();
  await openPlanningSubtab(page, 'historico');
  await page.locator('#weeklyCloseFullAnalysis .weekly-close-analysis > summary').click();
  await expect(page.locator('#weeklyCloseFullAnalysis .weekly-assessment')).toContainText(
    'Diagnóstico'
  );
  await openPlanningSubtab(page, 'semana');
  await expect(page.locator('#periodComparisonResults .comparison-head')).toContainText('Anterior');
  await activateTab(page, 'dashboard');
  const rows = page.locator('#gapMapDashboard .data-row');
  if (await rows.count())
    await expect(rows.first().locator('.data-score')).toContainText(/Gravidade \d+\/100/);
  await activateTab(page, 'metas');
  await openPlanningSubtab(page, 'prova');
  const strategicRow = page.locator('#subjectTargetEditor .subject-target-table tbody tr').first();
  expect(await strategicRow.evaluate(row => row.scrollWidth <= row.clientWidth + 1)).toBe(true);
});

test('diagnóstico separa interpretação do sinal, score e cobertura', async ({ page }) => {
  await openDemo(page);
  await activateTab(page, 'desempenho');
  await openPerformanceSection(page, 'diagnosis');
  const diagnosis = page.locator('#diagnosisCenter');
  await expect(diagnosis.locator('.diagnostic-row').first()).toBeVisible();
  await expect(diagnosis.locator('[data-consolidated-signal]').first()).toBeVisible();
  await expect(diagnosis.locator('.diagnostic-quality').first()).toContainText('Evidência');
  const firstRow = diagnosis.locator('.diagnostic-row').first();
  await expect(firstRow.locator('.diagnostic-primary-reason')).toBeVisible();
  // As ações secundárias ficam em "Detalhes"; o primário é o único botão à vista.
  await firstRow.locator('.diagnostic-detail > summary').click();
  const action = firstRow.getByRole('button', { name: 'Ver evolução' });
  await expect(action).toBeVisible();
  await action.click();
  await expect(page.locator('#panel-desempenho')).toHaveClass(/active/);
});

test('diagnóstico vazio orienta o cadastro sem inventar risco', async ({ page }) => {
  await page.goto('/?test=1');
  await expect(page.locator('#testReport')).toBeVisible();
  await page.locator('#testReport').evaluate(element => element.remove());
  await page.evaluate(() => {
    const api = window.__EXTRATO_TEST__,
      state = structuredClone(api.getState());
    state.subjects = [];
    state.questoes = [{ id: 'q-empty-diag', total: 30, correct: 20, date: '2026-10-01' }];
    api.setState(state);
    api.renderAll();
  });
  await activateTab(page, 'desempenho');
  await openPerformanceSection(page, 'diagnosis');
  const empty = page.locator('#diagnosisCenter .diagnosis-empty-state');
  await expect(empty).toContainText('O diagnóstico ainda não pode ser calculado');
  await expect(empty).toContainText('Cadastre disciplinas e tópicos');
  await expect(
    empty.getByRole('button', { name: 'Cadastrar disciplinas e tópicos' })
  ).toBeVisible();
  await empty.getByRole('button', { name: 'Cadastrar disciplinas e tópicos' }).click();
  await expect(page.locator('#panel-disciplinas')).toHaveClass(/active/);
});

import AxeBuilder from '@axe-core/playwright';
test('ajuda visual mantém mapa, estudo, busca e navegação acessíveis', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/?test=1');
  await page.locator('#testReport').evaluate(node => node.remove());
  await activateTab(page, 'instrucoes');
  for (const [width, theme] of [
    [375, 'light'],
    [1440, 'dark'],
  ]) {
    await page.setViewportSize({ width, height: 1100 });
    await page.evaluate(theme => (document.documentElement.dataset.theme = theme), theme);
    await page.locator('[data-help-category="guide-start"]').click();
    await expect(page.locator('.help-guide-card')).toHaveCount(7);
    await expect(page.locator('#how-it-works .instruction-flow li')).toHaveCount(6);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
    expect(
      (
        await new AxeBuilder({ page })
          .include('#helpCenter')
          .withTags(['wcag2a', 'wcag2aa'])
          .analyze()
      ).violations
    ).toEqual([]);
    await page
      .locator('#how-it-works')
      .evaluate(node => window.scrollBy(0, node.getBoundingClientRect().top - 120));
    if (process.platform === 'win32')
      await expect(page.locator('#how-it-works .instruction-example')).toHaveScreenshot(
        'help-map-' + width + '-' + theme + '-win32.png',
        { animations: 'disabled', maxDiffPixelRatio: 0.02 }
      );
    await page.locator('[data-help-category="guide-areas"]').click();
    await expect(page.locator('#today-guide')).toBeVisible();
    await expect(page.locator('#today-guide')).toContainText('do plano · 57%');
    expect(
      (
        await new AxeBuilder({ page })
          .include('#helpCenter')
          .withTags(['wcag2a', 'wcag2aa'])
          .analyze()
      ).violations
    ).toEqual([]);
    await page.locator('#helpSearch').fill('execução diária');
    await expect(page.locator('#today-guide')).toBeVisible();
    await expect(page.locator('#helpNoResults')).toBeHidden();
    await page.locator('#helpSearch').press('Escape');
    await expect(page.locator('#helpSearch')).toHaveValue('');
    await page.locator('[data-help-category="guide-workflows"]').click();
    await expect(page.locator('#recovery-guide')).toContainText('Aumento de 30 minutos');
    await expect(page.locator('#sustainability-guide')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
    expect(
      (
        await new AxeBuilder({ page })
          .include('#helpCenter')
          .withTags(['wcag2a', 'wcag2aa'])
          .analyze()
      ).violations
    ).toEqual([]);
    await page.locator('[data-help-category="guide-data"]').click();
    await expect(page.locator('#adherence')).toContainText('Prioridades executadas');
    await expect(page.locator('#readiness')).toContainText('72/100 não significa');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
    expect(
      (
        await new AxeBuilder({ page })
          .include('#helpCenter')
          .withTags(['wcag2a', 'wcag2aa'])
          .analyze()
      ).violations
    ).toEqual([]);
    await page.locator('#helpSearch').fill('amostra insuficiente');
    await expect(page.locator('#insufficient-sample-guide')).toBeVisible();
    await page.locator('#helpSearch').press('Escape');

    for (const category of ['guide-exam', 'guide-goals', 'guide-safety']) {
      await page.locator('[data-help-category="' + category + '"]').click();
      await expect(page.locator('#' + category)).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true
      );
      expect(
        (
          await new AxeBuilder({ page })
            .include('#helpCenter')
            .withTags(['wcag2a', 'wcag2aa'])
            .analyze()
        ).violations
      ).toEqual([]);
    }
    await expect(page.locator('#guide-glossary')).toBeVisible();
    if (process.platform === 'win32' && width === 1440) {
      const glossary = page.locator('#guide-glossary');
      await withPixelAlignedCapture(glossary, () =>
        expect(glossary).toHaveScreenshot('help-glossary-1440-dark-win32.png', {
          animations: 'disabled',
          maxDiffPixelRatio: 0.02,
        })
      );
    }
    await page.locator('#helpSearch').fill('SALVAR dados');
    await expect(page.locator('#backup')).toBeVisible();
    await page.locator('#helpSearchClear').click();
    await expect(page.locator('#helpSearch')).toBeFocused();
    await page.locator('#helpSearch').fill('revisões');
    await expect(page.locator('#guide-areas [data-help-topic]:visible').first()).toHaveAttribute(
      'id',
      'reviews'
    );
    await page.locator('#helpSearch').press('Escape');
    await page.locator('[data-help-category="guide-workflows"]').click();
    await expect(page.locator('#calendar-guide')).toBeVisible();
    await page.locator('[data-help-category="guide-areas"]').click();
    await expect(page.locator('#pending-guide')).toBeVisible();
    await expect(page.locator('#guide-areas [data-help-topic]').first()).toHaveAttribute(
      'id',
      'today-guide'
    );
    await page.locator('#helpSearch').fill('zzzinexistente');
    await expect(page.locator('#helpNoResults')).toBeVisible();
    await page.locator('#helpSearch').press('Escape');
    await expect(page.locator('#helpNoResults')).toBeHidden();
    await page.locator('[data-help-category="guide-exam"]').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#guide-exam')).toBeFocused();
    if (process.platform === 'win32' && width === 375)
      await expect(page.locator('#exam-matrix .instruction-example')).toHaveScreenshot(
        'help-matrix-375-light-win32.png',
        { animations: 'disabled', maxDiffPixelRatio: 0.02 }
      );
    await page.locator('[data-help-category="guide-areas"]').click();
  }
  // Narrow-width smoke stays in this journey; the full category audit uses representative widths above.
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 1100 });
    await page.locator('[data-help-category="guide-areas"]').click();
    await page.locator('#helpSearch').fill('revisao');
    await expect(page.locator('#reviews')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
    await page.locator('#helpSearchClear').click();
    await expect(page.locator('#helpSearch')).toBeFocused();
    await page.locator('[data-help-category="guide-workflows"]').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#guide-workflows')).toBeFocused();
    await expect(page.locator('#calendar-guide')).toBeVisible();
    await page.locator('[data-help-category="guide-areas"]').click();
  }
  await page.locator('#today-guide [data-help-action="today"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#panel-hoje')).toBeVisible();
});
test('tipografia separa ações em Sans, valores em Fraunces e durações em mono', async ({
  page,
}) => {
  await openDemo(page);
  const family = selector =>
    page
      .locator(selector)
      .first()
      .evaluate(el => getComputedStyle(el).fontFamily);
  expect(await family('.tab-btn.active')).toMatch(/^["']?IBM Plex Sans/);
  expect(await family('#panel-dashboard .btn')).toMatch(/^["']?IBM Plex Sans/);
  expect(await family('.kpi-cell .n')).toMatch(/^["']?Fraunces/);
  expect(await family('#studyTimerDisplay')).toMatch(/^["']?Fraunces/);
  expect(await family('.daily-execution-metrics strong')).toMatch(/^["']?IBM Plex Mono/);
  await page.setViewportSize({ width: 375, height: 812 });
  const bodySize = await page.evaluate(() => getComputedStyle(document.body).fontSize);
  expect(parseFloat(bodySize)).toBeGreaterThanOrEqual(15);
});
test('barra flutuante mantém nome acessível, toque de 44 px, Registrar e Menu', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/');
  const buttons = page.locator(
    '.primary-nav-shell .tab-btn:visible, .primary-nav-shell .more-tab-btn:visible'
  );
  await expect(buttons).toHaveCount(4);
  for (const button of await buttons.all()) {
    await expect(button.locator('svg[aria-hidden="true"]')).toHaveCount(1);
    expect((await button.evaluate(el => el.textContent || '')).trim().length).toBeGreaterThan(0);
    const box = await button.boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  await expect(page.getByRole('tab', { name: 'Hoje' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  // A cápsula flutua: solta das bordas e com o ＋ no meio da barra.
  const bar = await page.locator('.primary-nav-shell').boundingBox();
  const plus = await page.getByRole('button', { name: 'Registrar', exact: true }).boundingBox();
  expect(bar.x).toBeGreaterThan(0);
  expect(bar.y + bar.height).toBeLessThan(700);
  expect(Math.abs(plus.x + plus.width / 2 - 160)).toBeLessThan(2);
  await page.getByRole('button', { name: 'Registrar', exact: true }).click();
  await expect(page.locator('#mobileRegisterSheet')).toBeVisible();
  await page.locator('[data-more-action="timer"]').click();
  await expect(page.locator('#mobileRegisterSheet')).toBeHidden();
  await expect(page.locator('#panel-hoje')).toBeVisible();
  await expect(page.locator('#study-timer')).toBeInViewport();
  // The click lands on the icon, not on the button itself.
  await page.locator('#moreTabButton svg').click();
  await expect(page.locator('#mobileMoreMenu')).toBeVisible();
  await page.locator('#mobileMoreMenu').getByRole('button', { name: 'Planejamento' }).click();
  await expect(page.locator('#panel-metas')).toBeVisible();
});
test('prontidão no topo tem anel e tendência acessíveis; sem dados não mostra zero', async ({
  page,
}) => {
  await page.goto('/');
  const ring = page.locator('#balanceRing svg[role="img"]');
  await expect(ring).toHaveAttribute('aria-label', 'Índice de prontidão: sem dados suficientes');
  await expect(ring).toHaveClass(/chart-ring--empty/);
  // F8: no number yet; the figure says what is missing and each factor is an action (Prontidão v2 = 4 fatores).
  await expect(page.locator('#balanceFigure')).toHaveText('faltam 4 de 4 fatores');
  await expect(page.locator('.readiness-factor-action')).toHaveCount(4);
  // Primeiro acesso: o corpo do cabeçalho fica recolhido; os controles continuam no DOM e respondem a clique programático.
  await page.locator('.readiness-factors > summary').evaluate(node => node.click());
  await expect(page.locator('#balanceTrend svg[role="img"]')).toHaveAttribute(
    'aria-label',
    /histórico insuficiente/
  );

  await page
    .locator('.readiness-factor-action', { hasText: 'Domínio: registrar questões' })
    .evaluate(node => node.click());
  await expect(page.locator('#panel-questoes')).toBeVisible();

  await openDemo(page);
  await expect(page.locator('.readiness-factor-action')).toHaveCount(0);
  const value = Number((await page.locator('#balanceFigure').innerText()).split('/')[0].trim());
  expect(Number.isFinite(value)).toBe(true);
  await expect(ring).toHaveAttribute(
    'aria-label',
    new RegExp(`^Índice de prontidão: ${value} de 100`)
  );
  await expect(ring).toHaveClass(value < 70 ? /chart-ring--attention/ : /chart-ring--ok/);
  await expect(page.locator('#balanceTrend svg[role="img"]')).toHaveAttribute(
    'aria-label',
    new RegExp(`a ${value} pontos, com dados em \\d de 8 períodos$`)
  );
});
test('primeira tela mostra a próxima ação sem rolar no celular e no desktop', async ({ page }) => {
  // Phone, first visit: the welcome card and its button sit above the bottom bar.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  const navTop = async () => (await page.locator('.primary-nav-shell').boundingBox()).y;
  const welcome = await page.locator('[data-welcome-hero]').boundingBox();
  expect(welcome.y + welcome.height).toBeLessThanOrEqual(await navTop());

  // Phone, with data: "Iniciar" of the next action is in the first screen.
  await openDemo(page);
  await page.evaluate(() => scrollTo(0, 0));
  const start = await page
    .locator('#panel-dashboard .overview-now-action .overview-action-card .btn')
    .first()
    .boundingBox();
  // D-K (20/11): o cabeçalho do celular foi mantido; com a demo, o botão fica logo abaixo da primeira tela.
  // O limite guarda contra o cabeçalho crescer ainda mais (hoje ~840 px).
  expect(start.y + start.height).toBeLessThanOrEqual(900);

  // Desktop: the next action starts above 400px; the demo strip is discounted.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => scrollTo(0, 0));
  await expect(page.locator('.sticky-shell')).not.toHaveClass(/is-compact/);
  const banner = await page.locator('#demoBanner').boundingBox();
  const action = await page.locator('#panel-dashboard .overview-now-action').boundingBox();
  expect(action.y - banner.height).toBeLessThan(400);
});
test('primeiro acesso no desktop: próxima ação acima de 400 px e sem convite duplicado à demo', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.locator('[data-welcome-hero]')).toBeVisible();
  await expect(page.locator('#demoEmptyCta')).toBeHidden();
  const action = await page.locator('#panel-dashboard .overview-now-action').boundingBox();
  expect(action.y).toBeLessThan(400);
  const welcome = await page.locator('[data-welcome-hero]').boundingBox();
  expect(welcome.y + welcome.height).toBeLessThanOrEqual(900);
});
test('gráficos de acerto, carga de revisões e status das disciplinas têm texto além da cor', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openDemo(page);

  await activateTab(page, 'disciplinas');
  // Disciplinas vêm fechadas: o resumo de status e acerto aparece só nas abertas.
  await expect(page.locator('.subject-block .subject-overview')).toHaveCount(0);
  await page.locator('.subject-toggle').first().click();
  const overview = page.locator('.subject-block .subject-overview').first();
  await expect(
    overview.getByRole('img', { name: /por status: Concluído \d+ \(\d+%\)/ })
  ).toBeVisible();
  await expect(overview.locator('.chart-stacked__legend')).toContainText('Não iniciado');
  await expect(overview.getByRole('img', { name: /^Acerto semanal em questões/ })).toBeVisible();
  await expect(page.locator('.subject-block .subject-overview')).toHaveCount(1);

  await activateTab(page, 'agenda');
  const load = page.locator('#reviewLoad');
  await expect(load.getByRole('img', { name: /^Carga de revisões: / })).toBeVisible();
  await expect(load.locator('.chart-columns__bar--primary')).toHaveCount(30);
  await expect(load.locator('.review-load__label strong')).toHaveText(
    /^(\d+ revis(ão|ões) atrasadas?(, de \d+ pendências?)?|nenhuma atrasada)$/
  );

  // The accuracy summary lives inside the weekly close analysis.
  await openPlanningSubtab(page, 'historico');
  await page.locator('#weeklyCloseFullAnalysis .weekly-close-analysis > summary').click();
  const accuracy = page.locator('.subject-accuracy-summary');
  await accuracy.evaluate(node => {
    node.closest('.weekly-close-analysis')?.setAttribute('open', '');
    node.setAttribute('open', '');
  });
  const below = accuracy.locator('.subject-accuracy-chart__row.is-below');
  if (await below.count())
    await expect(below.first().locator('.subject-accuracy-chart__state')).toHaveText(
      /p\.p\. abaixo da meta/
    );
  await accuracy.locator('.subject-accuracy-data > summary').click();
  await expect(accuracy.getByRole('table')).toBeVisible();
  await expect(accuracy.getByRole('columnheader', { name: 'Simulados detalhados' })).toBeVisible();
  await expectNoPageOverflow(page);
});
test('gráficos do Planejamento, Questões e Calendário descrevem os valores em texto', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openDemo(page);

  await activateTab(page, 'metas');
  await openPlanningSubtab(page, 'historico');
  const series = page.getByRole('img', { name: /^Agendado e estudado por semana: / });
  await expect(series).toBeAttached();
  await expect(
    page.locator('#weeklyHistorySeries .chart-columns__bar--primary').first()
  ).toBeAttached();
  await openPlanningSubtab(page, 'semana');
  const week = page.getByRole('img', { name: /^Capacidade, tarefa marcada e estudado por dia: / });
  await expect(week).toBeVisible();
  expect(await week.locator('.chart-columns__bar').count()).toBe(21);
  await openPlanningSubtab(page, 'prova');
  const burnup = page.locator('#ritmoContainer .rhythm-burnup');
  await expect(
    burnup.getByRole('img', { name: /^Cobertura do edital até a prova: \d+ de \d+ tópicos/ })
  ).toBeVisible();
  await expect(burnup.locator('.rhythm-burnup__gap')).toContainText(
    'necessário para terminar até a prova'
  );

  await activateTab(page, 'questoes');
  await page.locator('#topicPerformanceCard').evaluate(node => (node.open = true));
  const cumulative = await page
    .locator('#subjectErrorProfile .error-profile-cumulative-text')
    .allInnerTexts();
  const values = cumulative.map(text => Number(text.match(/\d+/)[0]));
  expect(values.length).toBeGreaterThan(0);
  expect(values).toEqual([...values].sort((a, b) => a - b));

  await activateTab(page, 'agenda');
  await expect(page.locator('.cal-legend')).toContainText('mais revisões pendentes');
  await expectNoPageOverflow(page);
});

test('alvos de toque móveis, modo foco inerte, envio de metas e indicador de salvamento sem colisões', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openDemo(page);

  await activateTab(page, 'hoje');
  const segmentedBtns = page.locator('.ui-segmented--sm .ui-segmented__item:visible');
  if (await segmentedBtns.count()) {
    const segBox = await segmentedBtns.first().boundingBox();
    expect(segBox.height).toBeGreaterThanOrEqual(43);
  }
  const smallUiBtns = page.locator('.ui-btn.btn-small:visible');
  if (await smallUiBtns.count()) {
    const smallBox = await smallUiBtns.first().boundingBox();
    expect(smallBox.height).toBeGreaterThanOrEqual(43);
  }

  // Modo foco isola irmãos com inert e oculta utilitários globais
  await page.locator('#timerFocusToggle').click();
  await expect(page.locator('body')).toHaveClass(/timer-focus-active/);
  await expect(page.locator('.global-search-row')).toBeHidden();
  await expect(page.locator('#appFooter')).toBeHidden();
  expect(await page.locator('.today-layout-grid__side').evaluate(el => el.inert)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('body')).not.toHaveClass(/timer-focus-active/);
  expect(await page.locator('.today-layout-grid__side').evaluate(el => el.inert)).toBe(false);
  await expect(page.locator('#appFooter')).toBeVisible();

  // Folha do menu Mais no mobile abre e fecha ao tocar fora (no fundo do diálogo)
  await page.locator('#moreTabButton').click();
  await expect(page.locator('#mobileMoreMenu')).toBeVisible();
  await page.mouse.click(20, 120);
  await expect(page.locator('#mobileMoreMenu')).toBeHidden();

  // Tabela unificada de metas por disciplina remove e restaura a meta semanal de questões via Enter
  await activateTab(page, 'metas');
  await openPlanningSubtab(page, 'prova');
  const weekly = page.locator('#subjectTargetEditor [data-field="weekly"]');
  const filled = () => weekly.evaluateAll(items => items.filter(item => item.value !== '').length);
  const initialCount = await filled();
  expect(initialCount).toBeGreaterThan(0);
  const filledIndex = await weekly.evaluateAll(items => items.findIndex(item => item.value !== ''));
  const field = weekly.nth(filledIndex);
  const subject = await field.getAttribute('data-subject');
  await field.fill('');
  await field.press('Enter');
  await expect.poll(filled).toBe(initialCount - 1);
  const again = page.locator(
    `#subjectTargetEditor [data-field="weekly"][data-subject="${subject}"]`
  );
  await again.fill('45');
  await again.press('Enter');
  await expect.poll(filled).toBe(initialCount);

  // Indicador de salvamento e botão Sair da demonstração nunca colidem no desktop
  await page.setViewportSize({ width: 1280, height: 800 });
  const indicatorBox = await page.locator('#saveIndicator').boundingBox();
  const exitBox = await page.locator('#exitDemoBtn').boundingBox();
  expect(indicatorBox.y).toBeGreaterThan(exitBox.y + exitBox.height);
});
