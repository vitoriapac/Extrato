import { test, expect } from '@playwright/test';
import { activateTab, openDemo, expectNoPageOverflow } from './helpers.js';

const agendaDates = page =>
  page.evaluate(() =>
    window.__EXTRATO_TEST__
      .getState()
      .reviewAgenda.filter(item => item.id.startsWith('late-'))
      .map(item => item.date)
  );

test('redistribuir atrasadas mostra prévia sem salvar, confirma e permite desfazer', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-11-02T12:00:00-03:00') });
  await page.goto('/?test=1');
  await expect(page.locator('#testReport')).toBeVisible();
  await page.locator('#testReport').evaluate(node => node.remove());
  await page.evaluate(() => {
    const api = window.__EXTRATO_TEST__,
      state = structuredClone(api.getState());
    state.subjects = [
      {
        id: 'rs',
        name: 'Português',
        archived: false,
        topics: [{ id: 'rt', name: 'Crase', status: 'Concluído', archived: false }],
      },
    ];
    // One hour a day = 3 reviews; Sunday without study.
    state.metas.horasPorDia = { 0: 0, 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1 };
    state.reviewAgenda = ['2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23'].map(
      (date, i) => ({
        id: `late-${i}`,
        subjectId: 'rs',
        topicId: 'rt',
        date,
        status: 'Não iniciado',
        tipo: 'Revisão 7 dias',
      })
    );
    const validation = api.validateBackupData(state);
    if (!validation.valid) throw Error(validation.message);
    api.setState(validation.normalized);
    api.renderAll();
  });
  await activateTab(page, 'agenda');
  const before = await agendaDates(page);
  await page.getByRole('button', { name: 'Redistribuir 4 revisões atrasadas' }).click();
  const preview = page.locator('.review-redistribution');
  await expect(preview).toContainText('Nada foi alterado ainda');
  await expect(preview).toContainText('4 revisões vão para 2 dias');
  expect(await agendaDates(page)).toEqual(before);
  await expectNoPageOverflow(page);
  await preview.getByRole('button', { name: 'Confirmar redistribuição' }).click();
  await expect
    .poll(() => agendaDates(page))
    .toEqual(['2026-11-02', '2026-11-02', '2026-11-02', '2026-11-03']);
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await expect.poll(() => agendaDates(page)).toEqual(before);
});

test('Visão geral mostra a constância de 4 semanas e a densidade compacta fica lembrada', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openDemo(page);
  await activateTab(page, 'dashboard');
  // No celular "Como venho indo" começa fechado.
  await page.locator('#cockpitAnalyticsDisclosure > summary').click();
  const strip = page.locator('#overviewConsistency');
  await expect(
    strip.getByRole('group', { name: /^Consistência: \d+ de 28 dias com estudo$/ })
  ).toBeVisible();
  await expect(strip.locator('.consistency-strip__day')).toHaveCount(28);
  await expectNoPageOverflow(page);

  const prefsBtn = page.locator('#preferencesMenuBtn');
  if (await prefsBtn.isVisible()) await prefsBtn.click();
  const density = page.locator('#densityToggleBtn');
  await expect(density).toHaveAttribute('aria-pressed', 'false');
  await density.click();
  await expect(page.locator('html')).toHaveAttribute('data-density', 'compact');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-density', 'compact');
  await expect(page.locator('#densityToggleBtn')).toHaveAttribute('aria-pressed', 'true');
});

test('transições curtas somem com prefers-reduced-motion e os fades de estado permanecem', async ({
  page,
}) => {
  await page.goto('/');
  const duration = () =>
    page
      .locator('.tab-btn')
      .first()
      .evaluate(node => getComputedStyle(node).transitionDuration);
  expect(await duration()).toMatch(/0\.16s/);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await duration()).not.toMatch(/0\.16s/);
  expect((await duration()).split(',').every(value => parseFloat(value) === 0)).toBe(true);
  // O fade do painel ativo carrega a mudança de aba: não pode ser zerado.
  const panelFade = await page
    .locator('.panel.active')
    .evaluate(node => getComputedStyle(node).animationDuration);
  expect(panelFade.split(',').some(value => parseFloat(value) > 0)).toBe(true);
});

test('no desktop a busca e as Preferências ficam na linha das abas e o menu mostra o modo ativo', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const nav = page.locator('.primary-nav-shell');
  await expect(nav.locator('#globalSearchOpenBtn')).toBeVisible();
  await expect(nav.locator('#preferencesMenuBtn')).toBeVisible();
  await expect(nav.locator('#openHelpMenuLink')).toBeVisible();
  await expect(nav.locator('#preferencesMenuBtn .theme-toggle-label')).toBeHidden();
  await expect(nav.locator('#openHelpMenuLink .theme-toggle-label')).toBeHidden();

  const styleCheck = await page.evaluate(() => {
    const prefs = document.getElementById('preferencesMenuBtn');
    const help = document.getElementById('openHelpMenuLink');
    const inactiveTab = document.querySelector('.primary-nav-shell .tab-btn:not(.active)');
    const prefsStyle = getComputedStyle(prefs);
    const helpStyle = getComputedStyle(help);
    const tabStyle = getComputedStyle(inactiveTab);
    return {
      helpTextDecorationLine: helpStyle.textDecorationLine,
      prefsBorderTopWidth: prefsStyle.borderTopWidth,
      helpBorderTopWidth: helpStyle.borderTopWidth,
      prefsBackgroundColor: prefsStyle.backgroundColor,
      helpBackgroundColor: helpStyle.backgroundColor,
      tabBackgroundColor: tabStyle.backgroundColor,
    };
  });
  expect(styleCheck.helpTextDecorationLine).toBe('none');
  expect(styleCheck.prefsBorderTopWidth).toBe('0px');
  expect(styleCheck.helpBorderTopWidth).toBe('0px');
  expect(styleCheck.prefsBackgroundColor).toBe(styleCheck.tabBackgroundColor);
  expect(styleCheck.helpBackgroundColor).toBe(styleCheck.tabBackgroundColor);

  // Simula a largura do botão Entrar no mount SaaS para validar ausência de overflow em 1280x800 e 1024x800.
  await page.evaluate(() => {
    const mount = document.getElementById('saasAccountMount');
    if (mount && !mount.firstElementChild) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'saas-signin-trigger';
      btn.textContent = 'Entrar';
      mount.appendChild(btn);
    }
  });
  const overflow1280 = await page.evaluate(() => {
    const tabs = document.querySelector('.primary-nav-shell .tabs');
    return tabs.scrollWidth - tabs.clientWidth;
  });
  expect(overflow1280).toBeLessThanOrEqual(0);

  await page.setViewportSize({ width: 1024, height: 800 });
  const overflow1024 = await page.evaluate(() => {
    const tabs = document.querySelector('.primary-nav-shell .tabs');
    return tabs.scrollWidth - tabs.clientWidth;
  });
  expect(overflow1024).toBeLessThanOrEqual(0);

  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.locator('#densityToggleBtn')).toBeHidden();
  await page.locator('#preferencesMenuBtn').click();
  for (const id of [
    'openDataManagementHeaderBtn',
    'essentialToggleBtn',
    'densityToggleBtn',
    'themeToggleBtn',
  ]) {
    await expect(page.locator(`#${id}`)).toBeVisible();
    await expect(page.locator(`#${id} .theme-toggle-label`)).toBeVisible();
  }
  await expect(page.locator('#densityToggleBtn .pref-state')).toHaveText('Confortável');
  await page.locator('#densityToggleBtn').click();
  await expect(page.locator('#densityToggleBtn .pref-state')).toHaveText('Compacta');
  await expect(page.locator('#themeToggleState')).toHaveText(/^(Claro|Escuro)$/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#densityToggleBtn')).toBeHidden();
  await expect(page.locator('#preferencesMenuBtn')).toBeFocused();
});
