import { test, expect } from '@playwright/test';
import { activateTab } from './helpers.js';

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
      { subjectId: 'pt', expectedQuestions: 10, questionWeight: 1, priority: 'media' },
      { subjectId: 'dc', expectedQuestions: 20, questionWeight: 2, priority: 'media' },
    ];
    api.setState(state);
    api.renderAll();
  });
  await activateTab(page, 'dashboard');
}

test('Depois da prova: recursos com situação, resumo no cartão e remoção', async ({ page }) => {
  await openPostExam(page);
  const card = page.locator('.post-exam');
  await card.getByRole('button', { name: 'Recursos' }).click();
  const dialog = page.getByRole('dialog', { name: 'Recursos' });
  await expect(dialog).toBeVisible();

  const fresh = dialog.getByRole('form', { name: 'Novo recurso' });
  await expect(fresh.getByRole('button', { name: 'Adicionar' })).toBeDisabled();
  await fresh.getByLabel('Questão').fill('42');
  await fresh.getByLabel('Disciplina').selectOption({ label: 'Português' });
  await fresh.getByLabel('Motivo').fill('Duas alternativas corretas');
  await fresh.getByRole('button', { name: 'Adicionar' }).click();

  const item = dialog.getByRole('group', { name: 'Recurso da questão 42' });
  await expect(item.getByLabel('Motivo')).toHaveValue('Duas alternativas corretas');
  await item.getByLabel('Situação').selectOption('enviado');
  await dialog.getByRole('button', { name: 'Fechar' }).last().click();
  await expect(dialog).toBeHidden();
  await expect(card).toContainText('1 recurso · 1 enviado');

  await card.getByRole('button', { name: 'Recursos' }).click();
  await dialog
    .getByRole('group', { name: 'Recurso da questão 42' })
    .getByRole('button', { name: 'Remover' })
    .click();
  await dialog.getByRole('button', { name: 'Fechar' }).last().click();
  await expect(card).not.toContainText('1 recurso');
});

test('Depois da prova: prazo e agenda ficam dentro do diálogo de recursos', async ({ page }) => {
  await openPostExam(page);
  const card = page.locator('.post-exam');
  await card.getByRole('button', { name: 'Recursos' }).click();
  const dialog = page.getByRole('dialog', { name: 'Recursos' });
  await dialog.getByLabel('Prazo final').fill('2026-11-20');
  await expect(dialog.getByText('Faltam 2 dias.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Pôr na Agenda' }).click();
  await expect(dialog.getByRole('button', { name: 'Na Agenda' })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Fechar' }).last().click();
  await expect(card).toContainText('Faltam 2 dias.');
});

test('Depois da prova: Esc salva a edição pendente e Enter adiciona o recurso', async ({
  page,
}) => {
  await openPostExam(page);
  const card = page.locator('.post-exam');
  await card.getByRole('button', { name: 'Recursos' }).click();
  const dialog = page.getByRole('dialog', { name: 'Recursos' });
  const fresh = dialog.getByRole('form', { name: 'Novo recurso' });
  await fresh.getByLabel('Questão').fill('42');
  await fresh.getByLabel('Motivo').fill('Motivo antigo');
  await fresh.getByLabel('Motivo').press('Enter');
  const item = dialog.getByRole('group', { name: 'Recurso da questão 42' });
  await expect(item.getByLabel('Motivo')).toHaveValue('Motivo antigo');

  await item.getByLabel('Motivo').fill('Motivo novo');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await card.getByRole('button', { name: 'Recursos' }).click();
  await expect(
    dialog.getByRole('group', { name: 'Recurso da questão 42' }).getByLabel('Motivo')
  ).toHaveValue('Motivo novo');

  // Rascunho preenchido não se perde ao fechar.
  await dialog.getByRole('form', { name: 'Novo recurso' }).getByLabel('Questão').fill('9');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(card).toContainText('2 recursos');
});
