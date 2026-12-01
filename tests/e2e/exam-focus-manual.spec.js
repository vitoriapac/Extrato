import { test, expect } from '@playwright/test';
import { activateTab, openPlanningSubtab } from './helpers.js';
import { waitForAppReady } from './helpers/app-state.js';

// A: reta final (10/12/2026). B: data distante. C (opcional): pré-edital, sem data.
async function seed(page, { withPreEdital = false } = {}) {
  await page.clock.install({ time: new Date('2026-11-30T12:00:00-03:00') });
  await page.goto('/?test=1');
  await waitForAppReady(page);
  await page.locator('#testReport').evaluate(element => element.remove());
  await page.evaluate(withC => {
    const api = window.__EXTRATO_TEST__,
      state = structuredClone(api.getState());
    state.examDate = '2026-12-10';
    state.examBlueprint.examDate = '2026-12-10';
    const { activeExamTags: _tags, ...fields } = state.examBlueprint;
    const make = (id, name, examDate, extra = {}) => ({
      ...fields,
      id,
      name,
      examDate,
      interest: 'principal',
      status: 'ativa',
      ...extra,
    });
    state.examProfiles = [
      make('a', 'Prova A', '2026-12-10'),
      make('b', 'Prova B', '2027-06-30'),
      ...(withC ? [make('c', 'Prova C', null, { preEdital: true })] : []),
    ];
    state.examFocusId = 'a';
    state.examFocusOverride = null;
    api.setState(state);
    api.renderAll();
  }, withPreEdital);
  await activateTab(page, 'dashboard');
}

// ?test=1 não persiste: leva o estado semeado para o localStorage e abre o app normal.
async function reopenWithStorage(page) {
  const saved = JSON.stringify(await page.evaluate(() => window.__EXTRATO_TEST__.getState()));
  await page.addInitScript(value => {
    if (!localStorage.getItem('bb-premium-study-data'))
      localStorage.setItem('bb-premium-study-data', value);
  }, saved);
  await page.goto('/');
  await waitForAppReady(page);
  await activateTab(page, 'dashboard');
}

const badge = page => page.locator('#examOthersBadgeMount');
const date = page => page.locator('#examDateDisplay');

test('selo do cabeçalho põe a outra prova em foco, persiste e volta ao automático', async ({
  page,
}) => {
  await seed(page);
  await reopenWithStorage(page);
  await expect(date(page)).toHaveText('10/12/2026');
  await badge(page).getByRole('button', { name: '+1 prova' }).click();
  await badge(page)
    .getByRole('button', { name: /Pôr em foco/ })
    .click();
  await expect(date(page)).toHaveText('30/06/2027');
  await expect(badge(page)).toContainText('escolhida');

  // A escolha sobrevive ao recarregamento.
  await page.reload();
  await waitForAppReady(page);
  await activateTab(page, 'dashboard');
  await expect(date(page)).toHaveText('30/06/2027');
  await expect(badge(page)).toContainText('escolhida');

  await badge(page)
    .getByRole('button', { name: /\+1 prova/ })
    .click();
  await badge(page).getByRole('button', { name: 'Voltar para automática' }).click();
  await expect(date(page)).toHaveText('10/12/2026');
  await expect(badge(page)).not.toContainText('escolhida');
});

test('painel Minhas provas também põe a prova em foco', async ({ page }) => {
  await seed(page);
  await openPlanningSubtab(page, 'prova');
  await page
    .locator('[data-exam-profile-row]', { hasText: 'Prova B' })
    .getByRole('button', { name: /Pôr em foco/ })
    .click();
  await activateTab(page, 'dashboard');
  await expect(date(page)).toHaveText('30/06/2027');
  await expect(badge(page)).toContainText('escolhida');
});

test('prova pré-edital posta em foco mostra o resumo de base no cabeçalho', async ({ page }) => {
  await seed(page, { withPreEdital: true });
  await badge(page)
    .getByRole('button', { name: /\+\d provas?/ })
    .click();
  await badge(page)
    .locator('li', { hasText: 'Prova C' })
    .getByRole('button', { name: /Pôr em foco/ })
    .click();
  await expect(page.locator('#examCountdownFigure')).toContainText('Base');
});
