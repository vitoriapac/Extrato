import { test, expect } from '@playwright/test';
import { activateTab } from './helpers.js';
import { waitForAppReady } from './helpers/app-state.js';

test('pré-edital sem data mostra o resumo no cabeçalho e troca pela contagem ao informar a data', async ({
  page,
}) => {
  await page.goto('/?test=1');
  await waitForAppReady(page);
  await page.locator('#testReport').evaluate(element => element.remove());
  await page.evaluate(() => {
    const api = window.__EXTRATO_TEST__,
      state = structuredClone(api.getState());
    state.examDate = '';
    state.examBlueprint.examDate = '';
    state.examBlueprint.preEdital = true;
    api.setState(state);
    api.renderAll();
  });
  await activateTab(page, 'dashboard');
  const figure = page.locator('#examCountdownFigure');
  await expect(figure).toContainText('Base');
  await expect(figure).toContainText('Este mês');
  await expect(figure).toContainText('Retenção');

  await page.locator('#examDateEditBtn').click();
  await page.locator('#examDateInput').fill('2099-12-31');
  await page.locator('#examDateConfirmBtn').click();
  await expect(figure).toContainText('faltam');
});
