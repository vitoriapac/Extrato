import { test, expect } from '@playwright/test';
import { activateTab } from './helpers.js';

// Prova há 3 dias; edital com Português (peso 1, mínimo 50) e Direito (peso 2).
async function openPostExam(page) {
  await page.clock.install({ time: new Date('2026-11-18T12:00:00-03:00') });
  await page.goto('/?test=1');
  await expect(page.locator('#testReport')).toBeVisible();
  await page.locator('#testReport').evaluate(element => element.remove());
  await page.evaluate(() => {
    const api = window.__EXTRATO_TEST__;
    const state = structuredClone(api.getState());
    state.subjects = ['pt:Português', 'dc:Direito'].map(pair => {
      const [id, name] = pair.split(':');
      return { id, name, archived: false, topics: [] };
    });
    state.examDate = '2026-11-15';
    state.examBlueprint.examDate = '2026-11-15';
    state.examBlueprint.postExam = null;
    state.examBlueprint.subjects = [
      {
        subjectId: 'pt',
        expectedQuestions: 10,
        questionWeight: 1,
        minScore: 50,
        priority: 'media',
      },
      { subjectId: 'dc', expectedQuestions: 20, questionWeight: 2, priority: 'media' },
    ];
    api.setState(state);
    api.renderAll();
  });
  await activateTab(page, 'dashboard');
}

test('Depois da prova: nota por disciplina com pesos, mínimo e persistência', async ({ page }) => {
  await openPostExam(page);
  const card = page.locator('.post-exam');
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Detalhar por disciplina' }).click();

  const dialog = page.getByRole('dialog', { name: 'Gabarito por disciplina' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('Questões').first()).toHaveValue('10');
  await dialog.getByLabel('Acertos').nth(0).fill('4');
  await dialog.getByLabel('Acertos').nth(1).fill('20');
  // (4*1 + 20*2) / (10*1 + 20*2) = 88%
  await expect(dialog.getByText('Nota estimada: 88%')).toBeVisible();
  await dialog.getByRole('button', { name: 'Salvar' }).click();
  await expect(dialog).toBeHidden();

  await expect(card).toContainText('Nota estimada: 88%');
  await expect(card).toContainText('com os pesos do edital');
  await expect(card).toContainText('Abaixo do mínimo em Português (40% de 50%)');
  await expect(card.getByRole('button', { name: 'Editar por disciplina' })).toBeVisible();

  await page.evaluate(() => window.__EXTRATO_TEST__.settleSaves());
  // O modo de teste pula o armazenamento: recarrega pela entrada real.
  await page.goto('/');
  await activateTab(page, 'dashboard');
  await expect(page.locator('.post-exam')).toContainText('Abaixo do mínimo em Português');
});

test('Depois da prova líquida: acertos sem erros bloqueiam o salvar', async ({ page }) => {
  await openPostExam(page);
  await page.evaluate(() => {
    const api = window.__EXTRATO_TEST__;
    const state = structuredClone(api.getState());
    state.examBlueprint.scoringMode = 'certo-errado';
    api.setState(state);
    api.renderAll();
  });
  const card = page.locator('.post-exam');
  await card.getByRole('button', { name: 'Detalhar por disciplina' }).click();
  const dialog = page.getByRole('dialog', { name: 'Gabarito por disciplina' });
  await dialog.getByLabel('Acertos').nth(0).fill('6');
  await dialog.getByRole('button', { name: 'Salvar' }).click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('Erros').nth(0)).toHaveAttribute('aria-invalid', 'true');
  await expect(dialog.getByText('Informe os erros')).toBeVisible();
  await dialog.getByLabel('Erros').nth(0).fill('2');
  await dialog.getByRole('button', { name: 'Salvar' }).click();
  await expect(dialog).toBeHidden();
  await expect(card).toContainText('nota parcial · 1 de 2 disciplinas');
});

test('Depois da prova: apagar o detalhamento mantém a soma nos campos do cartão', async ({
  page,
}) => {
  await openPostExam(page);
  const card = page.locator('.post-exam');
  await card.getByRole('button', { name: 'Detalhar por disciplina' }).click();
  const dialog = page.getByRole('dialog', { name: 'Gabarito por disciplina' });
  await dialog.getByLabel('Acertos').nth(0).fill('4');
  await dialog.getByLabel('Acertos').nth(1).fill('20');
  await dialog.getByRole('button', { name: 'Salvar' }).click();
  await expect(dialog).toBeHidden();
  await expect(card.locator('form').first().getByLabel('Acertos')).toHaveValue('24');

  await card.getByRole('button', { name: 'Editar por disciplina' }).click();
  await dialog.getByLabel('Acertos').nth(0).fill('');
  await dialog.getByLabel('Acertos').nth(1).fill('');
  await dialog.getByRole('button', { name: 'Salvar' }).click();
  await expect(dialog).toBeHidden();
  await expect(card.getByRole('button', { name: 'Calcular nota' })).toBeVisible();
  await expect(card.locator('form').first().getByLabel('Questões')).toHaveValue('30');
  await expect(card.locator('form').first().getByLabel('Acertos')).toHaveValue('24');
});
