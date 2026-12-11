import { test, expect } from '@playwright/test';
import {
  openDemo,
  expectNoPageOverflow,
  activateTab,
  openSessionLog,
  openPerformanceSection,
  openPlanningSubtab,
} from './helpers.js';

test('desempenho do simulado separa consulta e edição', async ({ page }) => {
  await openDemo(page);
  await page.locator('[data-tab="questoes"]').evaluate(button => button.click());
  await page.locator('#questionsSubtab-simulados').click();
  await page
    .locator('#simuladosBody')
    .getByRole('button', { name: 'Ver desempenho' })
    .first()
    .click();
  const editor = page.locator('#simuladosBody .simulation-breakdown-edit').first();
  await expect(editor).not.toHaveAttribute('open');
  await expect(editor.locator('input').first()).toBeHidden();
  await editor.locator('summary').click();
  await expect(editor).toHaveAttribute('open');
  await editor.getByRole('button', { name: /Adicionar disciplina/ }).click();
  await expect(page.locator('#simuladosBody .simulation-breakdown-edit').first()).toHaveAttribute(
    'open'
  );
});

test('prévia e selo da demonstração funcionam no mobile sem alterar a base antes de carregar', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/');
  const before = await page.evaluate(
    () => JSON.parse(localStorage.getItem('bb-premium-study-data'))?.subjects
  );
  await page
    .getByRole('button', { name: /Explorar demonstração/i })
    .first()
    .click();
  const dialog = page.locator('#demoIntroDialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('1.750 questões de estudo');
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialog).toBeHidden();
  expect(await page.evaluate(() => sessionStorage.getItem('bb-premium-mode'))).toBeNull();
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('bb-premium-study-data'))?.subjects)
  ).toEqual(before);
  for (const width of [320, 375, 390, 430]) {
    await page.setViewportSize({ width, height: 720 });
    await page
      .getByRole('button', { name: /Explorar demonstração/i })
      .first()
      .click();
    await expect(dialog).toBeVisible();
    const bounds = await dialog.boundingBox();
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width + 1);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  }
  await page
    .getByRole('button', { name: /Explorar demonstração/i })
    .first()
    .click();
  await page.getByRole('button', { name: 'Carregar demonstração' }).click();
  await expect(page.locator('#demoHeaderBadge')).toBeVisible();
  await expect(page.locator('#demoHeaderBadge')).toContainText('Dados fictícios');
  await expectNoPageOverflow(page);
});

test('entrada pelo CTA do rodapé abre a Demo no topo da Visão geral', async ({ page }) => {
  await page.goto('/');
  await activateTab(page, 'hoje');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.locator('#enterDemoBtn').click();
  await expect(page.locator('#demoIntroDialog')).toBeVisible();
  await page.locator('#confirmDemoIntroBtn').click();

  await expect(page.locator('#panel-dashboard')).toBeVisible();
  expect(await page.evaluate(() => location.hash)).toBe('');
  expect(await page.evaluate(() => window.scrollY)).toBeLessThanOrEqual(1);
  await expect(page.locator('#demoHeaderBadge')).toBeInViewport();
});

test('isola, reinicia e encerra a demonstração sem alterar o estado real', async ({ page }) => {
  await page.goto('/?test=1');
  await expect(page).toHaveTitle(/OK — Testes do Extrato/);
  const realState = await page.evaluate(async () => {
    const api = window.__EXTRATO_TEST__;
    await api.settleSaves();
    const state = structuredClone(api.getState());
    state.subjects = [
      {
        id: 'real-subject',
        name: 'Registro real preservado',
        topics: [{ id: 'real-topic', name: 'Tópico real preservado', status: 'Em andamento' }],
      },
    ];
    state.questoes = [
      {
        id: 'real-q-1',
        date: '2026-01-10',
        subjectId: 'real-subject',
        topicId: 'real-topic',
        resolved: 30,
        correct: 24,
      },
    ];
    state.updatedAt = '2099-01-01T12:00:00.000Z';
    api.setState(state);
    await new Promise((resolve, reject) => {
      const request = indexedDB.deleteDatabase('extrato-estudos-db');
      request.onsuccess = resolve;
      request.onerror = () => reject(request.error);
      request.onblocked = resolve;
    });
    const serialized = JSON.stringify(state);
    localStorage.setItem('bb-premium-study-data', serialized);
    return serialized;
  });
  await openDemo(page);
  const realStateDuringDemo = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('bb-premium-study-data'))
  );
  await expect(page.locator('#demoBanner')).toBeVisible();
  await expect(page.locator('#guidedOnboarding')).toBeHidden();
  await expect(page.locator('#guidedOnboarding + #overviewExamPhase')).toHaveCount(1);
  await expect(page.locator('#panel-dashboard .exam-phase-compact')).toHaveCount(1);
  await expect(page.locator('[data-demo-protected]').first()).toBeDisabled();
  const firstDemo = await page.evaluate(() => sessionStorage.getItem('bb-premium-study-demo'));
  expect(firstDemo).toBeTruthy();
  const parsed = JSON.parse(firstDemo);
  expect(parsed.progressHistory).toHaveLength(140);
  expect(parsed.studySessions).toHaveLength(200);
  expect(parsed.simulados).toHaveLength(9);
  parsed.subjects[0].name = 'Alteração fictícia';
  await page.evaluate(
    value => sessionStorage.setItem('bb-premium-study-demo', JSON.stringify(value)),
    parsed
  );
  await page.getByRole('button', { name: /Reiniciar demo/i }).click();
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await expect(
    page.locator('#demoBanner').getByText('MODO DEMONSTRAÇÃO', { exact: true })
  ).toBeVisible();
  const restarted = JSON.parse(
    await page.evaluate(() => sessionStorage.getItem('bb-premium-study-demo'))
  );
  expect(restarted.subjects[0].name).not.toBe('Alteração fictícia');
  await activateTab(page, 'hoje');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.getByRole('button', { name: /Sair da demonstração/i }).click();
  await expect(page.locator('#panel-dashboard')).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBeLessThanOrEqual(1);
  await expect(page.locator('#demoBanner')).toBeHidden();
  await expect(page.getByRole('button', { name: /Explorar demonstração/i }).first()).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('bb-premium-study-demo'))).toBeNull();
  expect(await page.evaluate(() => sessionStorage.getItem('bb-premium-mode'))).toBe('real');
  const restored = JSON.parse(
    await page.evaluate(() => localStorage.getItem('bb-premium-study-data'))
  );
  expect(restored).toEqual(realStateDuringDemo);
  expect(JSON.parse(realState).subjects[0].name).toBe('Registro real preservado');
  expect(restored.subjects[0].name).toBe('Registro real preservado');
  expect(restored.subjects.some(subject => subject.name === 'Alteração fictícia')).toBe(false);
  expect(restored.studySessions.some(session => String(session.id).startsWith('demo-'))).toBe(
    false
  );
  await activateTab(page, 'desempenho');
  await openPerformanceSection(page, 'subjects');
  // O progresso por disciplina mora no modo Progresso da comparação; basta o registro real estar na página.
  await expect(page.getByTitle('Registro real preservado', { exact: true })).toBeAttached();
});

test('encerra a demo em uma nova sessão do navegador', async ({ browser }) => {
  const first = await browser.newContext();
  const page = await first.newPage();
  await openDemo(page);
  await first.close();
  const second = await browser.newContext();
  const next = await second.newPage();
  await next.goto('/');
  await expect(next.locator('#demoBanner')).toBeHidden();
  await second.close();
});

test('roteiro da demonstração navega pelas áreas preservando o cenário', async ({ page }) => {
  await openDemo(page);
  await expect(page.locator('.demo-tour')).toBeVisible();
  for (const target of ['hoje', 'dashboard', 'agenda', 'metas']) {
    await page.locator(`[data-demo-target="${target}"]`).click();
    await expect(page.locator(`#panel-${target}`)).toBeVisible();
  }
});

test('modo foco identifica dados fictícios na Demo e permite sair do foco', async ({ page }) => {
  await openDemo(page);
  await activateTab(page, 'hoje');
  await page
    .locator('.plano-hoje-card')
    .getByRole('button', { name: 'Iniciar', exact: true })
    .first()
    .click();

  await expect(page.locator('body')).toHaveClass(/timer-focus-active/);
  await expect(page.locator('#timerFocusDemoLabel')).toBeVisible();
  await expect(page.locator('#studyTimerDisplay')).toBeVisible();
  await expect(page.locator('#timerFocusToggle')).toHaveAccessibleName('Sair do modo foco');
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 720 });
    await expect(page.locator('#timerFocusDemoLabel')).toBeInViewport();
    await expectNoPageOverflow(page);
  }
  await page.locator('#timerFocusToggle').click();
  await expect(page.locator('body')).not.toHaveClass(/timer-focus-active/);
  await expect(page.locator('#panel-hoje')).toBeVisible();
});

test('tour da Demo destaca Hoje sem cobrir a ação Iniciar', async ({ page }) => {
  await openDemo(page);
  for (const height of [720, 900]) {
    await page.setViewportSize({ width: 1280, height });
    await page.getByRole('button', { name: 'Iniciar tour guiado pelo aplicativo' }).click();
    const popover = page.locator('#guidedTourPopover');
    await expect(popover).toContainText('1 de 3 · Hoje');
    await expect(popover).not.toContainText(/Ao clicar em Iniciar/);
    await expect(popover.getByRole('button', { name: 'Próxima parada' })).toBeFocused();
    await expectNoPageOverflow(page);
    const startButton = page
      .locator('.plano-hoje-card')
      .getByRole('button', { name: 'Iniciar', exact: true })
      .first();
    const popoverBox = await popover.boundingBox();
    const startBox = await startButton.boundingBox();
    expect(
      popoverBox.x < startBox.x + startBox.width &&
        popoverBox.x + popoverBox.width > startBox.x &&
        popoverBox.y < startBox.y + startBox.height &&
        popoverBox.y + popoverBox.height > startBox.y
    ).toBe(false);
    await expect(startButton).toBeVisible();
    await popover.getByRole('button', { name: 'Próxima parada' }).click();
    await popover.getByRole('button', { name: 'Parada anterior' }).click();
    await expect(popover).toContainText('1 de 3 · Hoje');
    await page.keyboard.press('Escape');
    await expect(popover).toBeHidden();
    await expect(
      page.getByRole('button', { name: 'Iniciar tour guiado pelo aplicativo' })
    ).toBeFocused();
    await expectNoPageOverflow(page);
  }
});

test('cenário de 140 dias renderiza todas as áreas sem perder dados', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await openDemo(page);
  const baseline = await page.evaluate(() => {
    const state = JSON.parse(sessionStorage.getItem('bb-premium-study-demo'));
    return {
      history: state.progressHistory.length,
      sessions: state.studySessions.length,
      simulations: state.simulados.length,
    };
  });
  expect(baseline).toEqual({ history: 140, sessions: 200, simulations: 9 });
  for (const name of [
    'dashboard',
    'hoje',
    'disciplinas',
    'agenda',
    'questoes',
    'metas',
    'instrucoes',
  ]) {
    await page.locator(`[data-tab="${name}"]`).evaluate(button => button.click());
    const panel = page.locator(`#panel-${name}`);
    await expect(panel).toBeVisible();
    await expect(panel).not.toBeEmpty();
    expect(
      await panel.locator('text=/NaN|Invalid Date|undefined/').count(),
      `${name} exibiu valor inválido`
    ).toBe(0);
  }
  const after = await page.evaluate(() => {
    const state = JSON.parse(sessionStorage.getItem('bb-premium-study-demo'));
    return {
      history: state.progressHistory.length,
      sessions: state.studySessions.length,
      simulations: state.simulados.length,
    };
  });
  expect(after).toEqual(baseline);
  expect(pageErrors).toEqual([]);
});

test('listas acumulativas da demo limitam, expandem e filtram sem duplicar', async ({ page }) => {
  await openDemo(page);
  const assertUnique = async locator => {
    const ids = await locator.evaluateAll(rows => rows.map(row => row.dataset.id).filter(Boolean));
    expect(new Set(ids).size).toBe(ids.length);
  };
  await openSessionLog(page);
  await page.locator('#desempenho-study > summary').click();
  const sessionDays = page.locator('#studySessionsBody .session-day-row');
  const initialDays = await sessionDays.count();
  expect(initialDays).toBeGreaterThan(0);
  expect(initialDays).toBeLessThanOrEqual(7);
  const sessionsNav = page.locator('#studySessionsBody .list-pagination');
  await expect(sessionsNav).toContainText('Página 1 de');
  await sessionsNav.getByRole('button', { name: /Próxima/ }).click();
  await expect(sessionsNav).toContainText('Página 2 de');
  expect(await sessionDays.count()).toBeGreaterThan(0);
  await page.locator('#studySessionsTypeFilter').selectOption('questions');
  await expect(page.locator('#studySessionsFilterSummary')).toContainText(
    /sessões? no filtro atual/
  );
  await assertUnique(page.locator('#studySessionsBody tr[data-id]'));
  await page.locator('[data-tab="questoes"]').evaluate(button => button.click());
  const questions = page.locator('#questoesBody tr[data-id]');
  await expect(questions).toHaveCount(10);
  await page
    .locator('#questoesBody')
    .getByRole('button', { name: /Próxima/ })
    .click();
  await expect(page.locator('#questoesBody .list-pagination')).toContainText('Página 2 de');
  expect(await questions.count()).toBeGreaterThan(0);
  await assertUnique(questions);
  const simulations = page.locator('#simuladosBody tr[data-id]');
  // Até 10 simulados cabem numa página; acima disso o rodapé de páginas aparece.
  expect(await simulations.count()).toBeGreaterThan(5);
  expect(await simulations.count()).toBeLessThanOrEqual(10);
  await assertUnique(simulations);
  await page.locator('[data-tab="agenda"]').evaluate(button => button.click());
  await page.locator('#panel-agenda .mobile-filter-toggle').click();
  await page.locator('#agendaFilterStatus').selectOption('Atrasadas');
  await expect(page.locator('#panel-agenda .mobile-filter-toggle')).toHaveText('Filtros (1 ativo)');
  await expect(page.locator('#agendaBody')).toContainText('Atrasadas');
  await page.locator('[data-tab="metas"]').evaluate(button => button.click());
  await openPlanningSubtab(page, 'historico');
  await page.locator('#weeklyCloseFullAnalysis .weekly-close-analysis > summary').click();
  await expect(page.locator('#weeklyCloseFullAnalysis')).toContainText('Diagnóstico');
  await expect(page.locator('#decisionHistoryDashboard .data-row').first()).toBeAttached();
});

test('massa de 140 dias mantém navegação completa dentro do orçamento de renderização', async ({
  page,
}) => {
  await openDemo(page);
  const started = Date.now();
  for (const name of [
    'dashboard',
    'hoje',
    'disciplinas',
    'agenda',
    'questoes',
    'metas',
    'instrucoes',
  ])
    await page.locator(`[data-tab="${name}"]`).evaluate(button => button.click());
  // Shared CI runners showed ~16.6 s twice; retain a bounded smoke budget with headroom.
  expect(Date.now() - started).toBeLessThan(25_000);
});

test('busca local de tópicos preserva consulta e filtros ao voltar de Hoje', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 900 });
  await openDemo(page);
  await page.locator('#moreTabButton').click();
  await page.locator('[data-more-tab="disciplinas"]').click();
  const search = page.getByRole('searchbox', { name: 'Buscar disciplina ou tópico' });
  await search.fill('matematica financeira juros');
  const groups = page.locator('#subjectsContainer .subject-block');
  await expect(groups).toHaveCount(1);
  await expect(groups).toContainText('Matemática Financeira');
  const filter = groups.getByRole('combobox', { name: /por dificuldade/ });
  await filter.selectOption('Médio');
  await page.locator('[data-tab="hoje"]').click();
  await page.locator('#moreTabButton').click();
  await page.locator('[data-more-tab="disciplinas"]').click();
  await expect(search).toHaveValue('matematica financeira juros');
  await expect(filter).toHaveValue('Médio');
  await search.fill('conteudo inexistente');
  await expect(groups).toHaveCount(0);
  await expect(search).toBeFocused();
  await search.fill('');
  await expect(groups).toHaveCount(17);
  await expectNoPageOverflow(page);
});

test('Agenda e disciplinas mantêm contagens identificáveis e questões mostram evidência', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await openDemo(page);
  await activateTab(page, 'agenda');
  await expect(page.locator('#calAtrasadas')).toContainText('pendências atrasadas');
  await expect(page.locator('#calAtrasadas')).toContainText(/revisões? \+ \d+ tarefas?/);
  await expect(page.locator('#upcomingTitle')).toContainText('Próximas');
  await activateTab(page, 'disciplinas');
  for (const label of ['Não iniciados', 'Em andamento', 'Em revisão', 'Concluídos'])
    await expect(page.locator('#quickStats')).toContainText(label);
  await activateTab(page, 'questoes');
  await expect(page.locator('#weakTopicsMount')).toContainText('questões');
  await expect(page.locator('#weakTopicsMount')).toContainText('amostras menores são provisórias');
  await expectNoPageOverflow(page);
});
