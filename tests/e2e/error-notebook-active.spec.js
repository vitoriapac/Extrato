import { test, expect } from '@playwright/test';
import { activateTab } from './helpers.js';

test('Caderno de Erros ativo: múltipla escolha, armadilha repetida, edição, Caderno de Véspera e desfazer', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-12-08T12:00:00-03:00') });
  await page.goto('/?test=1');
  await expect(page.locator('#testReport')).toBeVisible();
  await page.locator('#testReport').evaluate(node => node.remove());

  await page.evaluate(() => {
    const api = window.__EXTRATO_TEST__;
    const state = structuredClone(api.getState());
    state.subjects = [
      {
        id: 'subj-pt',
        name: 'Língua Portuguesa',
        archived: false,
        topics: [{ id: 'top-crase', name: 'Crase', status: 'Em andamento', archived: false }],
      },
    ];
    state.errorFlashcards = [];
    const validation = api.validateBackupData(state);
    if (!validation.valid) throw new Error(validation.message);
    api.setState(validation.normalized);
    api.renderAll();
  });

  await activateTab(page, 'questoes');
  await page.locator('#errorNotebookToggleBtn').click();

  const mount = page.locator('#errorNotebookMount');
  await expect(mount).toBeVisible();

  await mount.getByRole('button', { name: 'Novo Card' }).click();

  const dialog = page.locator('dialog[open]');
  await expect(dialog).toBeVisible();

  await dialog.locator('#errCardDifficulty').selectOption('hard');
  await dialog
    .locator('#errCardStatement')
    .fill('Assinale a frase em que o acento grave está correto.');
  await dialog.getByRole('radio', { name: 'Múltipla escolha (A–E)' }).click();
  await dialog.locator('#errCardAltC').fill('Entregou o relatório à uma comissão.');
  await dialog.locator('#errCardAltD').fill('Chegou às 14h para a audiência.');
  await dialog
    .getByRole('radiogroup', { name: 'Gabarito oficial' })
    .getByRole('radio', { name: 'D' })
    .click();
  await dialog
    .getByRole('radiogroup', { name: 'Alternativa marcada no erro' })
    .getByRole('radio', { name: 'C' })
    .click();
  await dialog
    .locator('#errCardTrap')
    .fill('Achei que comissão feminina pedia crase antes de uma.');
  await dialog
    .locator('#errCardConcept')
    .fill('Horas determinadas levam crase; não há crase antes de artigo indefinido.');
  await dialog.locator('#errCardTags').fill('exceção, crase');
  await dialog.getByRole('button', { name: 'Salvar flashcard' }).click();

  await expect(dialog).toBeHidden();
  await expect(
    mount.getByText('Assinale a frase em que o acento grave está correto.')
  ).toBeVisible();

  // Escolhe a mesma alternativa C no treino ativo -> dispara alerta de armadilha repetida
  await mount.getByRole('button', { name: /C Entregou o relatório à uma comissão\./ }).click();
  await expect(
    mount.getByText('Mesma armadilha do dia do erro: releia o fundamento com calma.')
  ).toBeVisible();
  await mount.getByRole('button', { name: 'Registrar erro e seguir (volta amanhã)' }).click();

  // Vai para Catálogo ("Todos") e aciona Caderno de Véspera
  await mount.getByRole('button', { name: /^Todos \(/ }).click();
  await mount.getByRole('button', { name: /Caderno de véspera/ }).click();
  await expect(mount.getByText('Caderno de Véspera ativo:')).toBeVisible();
  await expect(mount.getByRole('button', { name: '#exceção', exact: true })).toBeVisible();

  // Edita o cartão
  await mount.getByRole('button', { name: 'Editar flashcard' }).first().click();
  await expect(dialog).toBeVisible();
  await dialog
    .locator('#errCardStatement')
    .fill('Assinale a frase correta quanto ao uso da crase (editado).');
  await dialog.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(
    mount.getByText('Assinale a frase correta quanto ao uso da crase (editado).')
  ).toBeVisible();

  // Exclui e desfaz via toast
  await mount.getByRole('button', { name: 'Excluir flashcard' }).first().click();
  await expect(
    mount.getByText('Nenhum flashcard encontrado com os filtros selecionados.')
  ).toBeVisible();

  await page.getByRole('button', { name: 'Desfazer' }).click();
  await expect(
    mount.getByText('Assinale a frase correta quanto ao uso da crase (editado).')
  ).toBeVisible();
});
