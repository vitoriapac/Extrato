import { test, expect } from '@playwright/test';
import { activateTab, openDemo, openPerformanceSection, openPlanningSubtab } from './helpers.js';

test('quem começa sem dados entra no modo Essencial: análises a um clique e dicas dos termos (F10)', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-essential', 'on');
  await expect(page.locator('#essentialToggleBtn')).toHaveAttribute('aria-pressed', 'true');
  await activateTab(page, 'desempenho');
  await openPerformanceSection(page, 'subjects');
  await expect(page.locator('.today-analysis-details')).toBeHidden();
  // Sem registro, o Diagnóstico mostra o estado do modo iniciante (T32); com dados, abrir a subaba já mostra o bloco.
  await openPerformanceSection(page, 'diagnosis');
  await expect(page.locator('[data-beginner-state="diagnosis"]')).toBeVisible();
  await activateTab(page, 'dashboard');
  // Primeiro acesso: o cabeçalho completo (e a dica do Índice de prontidão) só aparece depois que há dado a mostrar.
  await expect(page.locator('.statement')).toHaveAttribute('data-first-run', '');
  await expect(page.locator('.statement-body')).toBeHidden();

  await page.locator('#preferencesMenuBtn').click();
  await page.locator('#essentialToggleBtn').click();
  await expect(page.locator('html')).not.toHaveAttribute('data-essential', 'on');
  await page.reload();
  await expect(page.locator('html')).not.toHaveAttribute('data-essential', 'on');
});

test('a demonstração mostra o app completo mesmo com o modo Essencial salvo (F10)', async ({
  page,
}) => {
  await openDemo(page);
  await expect(page.locator('html')).not.toHaveAttribute('data-essential', 'on');
  await activateTab(page, 'questoes');
  await page.locator('#questionsSubtab-analises').click();
  await expect(page.locator('#topicPerformanceCard')).toBeVisible();
  await expect(page.locator('.advanced-reveal:visible')).toHaveCount(0);
});

test('estado vazio no Essencial: "Ver mesmo assim" abre o bloco e ele fica aberto depois de registrar questões', async ({
  page,
}) => {
  test.setTimeout(150_000);
  await page.goto('/?test=1');
  await page.locator('#testReport').evaluate(node => node.remove());
  await page.evaluate(() => document.documentElement.setAttribute('data-essential', 'on'));
  await activateTab(page, 'questoes');
  await page.evaluate(() =>
    document.getElementById('questionsPart-analises').removeAttribute('hidden')
  );
  const card = page.locator('#topicPerformanceCard');
  const lock = page.locator('.advanced-locked', { hasText: 'Análise por tópico e erros' });
  await expect(card).toBeHidden();
  await expect(lock).toContainText('fica confiável com 50 questões (você tem 0)');
  await lock.getByRole('button', { name: 'Ver mesmo assim' }).click();
  await expect(card).toBeVisible();
  await expect(lock).toHaveCount(0);
  // Um render posterior (questões registradas) não pode esconder o bloco de novo.
  await page.evaluate(() => {
    const api = window.__EXTRATO_TEST__;
    const state = api.getState();
    state.questoes.push({
      id: 'essential-q',
      date: new Date().toISOString().slice(0, 10),
      resolved: 5,
      correct: 3,
    });
    api.setState(state);
    api.renderAll();
  });
  await expect(card).toBeVisible();
  await expect(lock).toHaveCount(0);
});

test('na demonstração cheia nenhuma análise fica bloqueada, nem com o Essencial ligado', async ({
  page,
}) => {
  await openDemo(page);
  await page.evaluate(() => document.documentElement.setAttribute('data-essential', 'on'));
  await activateTab(page, 'questoes');
  await page.locator('#questionsSubtab-analises').click();
  await expect(page.locator('#topicPerformanceCard')).toBeVisible();
  await expect(page.locator('.advanced-locked')).toHaveCount(0);
});

test('Ctrl+K para o Diagnóstico libera o bloco bloqueado em estado vazio (Essencial)', async ({
  page,
}) => {
  await page.goto('/?test=1');
  await page.locator('#testReport').evaluate(node => node.remove());
  await page.evaluate(() => document.documentElement.setAttribute('data-essential', 'on'));
  await page.keyboard.press('Control+k');
  await page.locator('#globalSearchInput').fill('ver diagnóstico');
  await page.getByRole('option', { name: /Ver Diagnóstico/ }).click();
  await expect(page.locator('#panel-desempenho')).toHaveClass(/active/);
  const block = page.locator('[data-advanced-key="simulado-resumo"]');
  await expect(block).not.toHaveAttribute('data-advanced-locked', /.*/);
  await expect(page.locator('.advanced-locked', { hasText: 'Resumo, diagnóstico' })).toHaveCount(0);
});
