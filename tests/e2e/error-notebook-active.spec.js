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

test('Caderno de Erros: fila congelada não pula cartão, re-fila no erro, Undo no deck e registro de tempo', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-12-16T12:00:00-03:00') });
  await page.goto('/?test=1');
  await expect(page.locator('#testReport')).toBeVisible();
  await page.locator('#testReport').evaluate(node => node.remove());

  await page.evaluate(() => {
    const api = window.__EXTRATO_TEST__;
    const state = structuredClone(api.getState());
    state.subjects = [
      {
        id: 'subj-dir',
        name: 'Direito Administrativo',
        archived: false,
        topics: [
          { id: 'top-contratos', name: 'Contratos', status: 'Em andamento', archived: false },
        ],
      },
    ];
    state.studySessions = [];
    state.errorFlashcards = [];
    const validation = api.validateBackupData(state);
    if (!validation.valid) throw new Error(validation.message);
    api.setState(validation.normalized);
    api.renderAll();
  });

  await activateTab(page, 'questoes');
  await page.locator('#errorNotebookToggleBtn').click();

  const mount = page.locator('#errorNotebookMount');
  await mount.getByRole('button', { name: 'Novo Card' }).click();
  const dialog = page.locator('dialog[open]');

  // Cria 1º cartão via "Salvar e criar outro"
  await dialog.locator('#errCardStatement').fill('Primeiro cartão sobre prazo contratual.');
  await dialog.locator('#errCardConcept').fill('Regra 1 do prazo contratual.');
  await dialog.getByRole('button', { name: 'Salvar e criar outro' }).click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('Card salvo. Pronto para o próximo erro.')).toBeVisible();

  // Cria 2º cartão e fecha o modal
  await dialog.locator('#errCardStatement').fill('Segundo cartão sobre garantia contratual.');
  await dialog.locator('#errCardConcept').fill('Regra 2 da garantia contratual.');
  await dialog.getByRole('button', { name: 'Salvar flashcard' }).click();
  await expect(dialog).toBeHidden();

  // Verifica que ambos os cartões estão na fila (Card 1 de 2)
  await expect(mount.getByText('Segundo cartão sobre garantia contratual.')).toBeVisible();
  await mount.getByRole('button', { name: /Revelar pegadinha e resposta/ }).click();
  await mount.getByRole('button', { name: /Errei/ }).click();

  // Não pode pular o próximo cartão (Card 2 de 3 por causa da re-fila!)
  await expect(mount.getByText('Primeiro cartão sobre prazo contratual.')).toBeVisible();

  // Testa Desfazer no próprio Deck
  await mount.getByRole('button', { name: 'Desfazer última avaliação' }).click();
  await expect(mount.getByText('Segundo cartão sobre garantia contratual.')).toBeVisible();

  // Conclui os 2 cartões com "Bom"
  await mount.getByRole('button', { name: /Revelar pegadinha e resposta/ }).click();
  await mount.getByRole('button', { name: /Bom/ }).click();
  await expect(mount.getByText('Primeiro cartão sobre prazo contratual.')).toBeVisible();
  await mount.getByRole('button', { name: /Revelar pegadinha e resposta/ }).click();
  await mount.getByRole('button', { name: /Bom/ }).click();

  // Resumo da sessão e registro de tempo em 1 clique
  const summary = mount.getByTestId('error-notebook-session-summary');
  await expect(summary).toBeVisible();
  await summary.getByRole('button', { name: /Registrar .* min de revisão no Extrato/ }).click();
  await expect(summary.getByText(/min registrados no Extrato/)).toBeVisible();

  const recordedSessions = await page.evaluate(
    () => window.__EXTRATO_TEST__.getState().studySessions.length
  );
  expect(recordedSessions).toBe(1);
});

test('Ondas 3 e 4: Cloze, suspensão/reativação, Raio-X e prévia de importação Anki sem efeitos colaterais', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-12-17T12:00:00-03:00') });
  await page.goto('/?test=1');
  await expect(page.locator('#testReport')).toBeVisible();
  await page.locator('#testReport').evaluate(node => node.remove());

  await page.evaluate(() => {
    const api = window.__EXTRATO_TEST__;
    const state = structuredClone(api.getState());
    state.subjects = [
      {
        id: 'subj-adm',
        name: 'Direito Administrativo',
        archived: false,
        topics: [{ id: 'top-lic', name: 'Licitações', status: 'Em andamento', archived: false }],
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
  await mount.getByRole('button', { name: 'Novo Card' }).click();
  const dialog = page.locator('dialog[open]');

  // Cria cartão Cloze usando a sintaxe de lacuna com dica
  await dialog.getByRole('radio', { name: 'Lacuna (Cloze)' }).click();
  await dialog
    .locator('#errCardStatement')
    .fill('O prazo recursal na dispensa é de {{c1::3 dias úteis::prazo}}.');
  await dialog.locator('#errCardConcept').fill('Art. 165, I da Lei 14.133/21.');
  await dialog.getByRole('button', { name: 'Salvar flashcard' }).click();
  await expect(dialog).toBeHidden();

  // No Deck ativo, exibe a lacuna oculta [prazo] antes de revelar
  await expect(mount.getByRole('button', { name: /Revelar lacuna 1/ })).toBeVisible();
  await mount.getByRole('button', { name: /Revelar pegadinha e resposta/ }).click();
  await expect(mount.getByText('3 dias úteis', { exact: true })).toBeVisible();
  await mount.getByRole('button', { name: /Bom/ }).click();

  // Suspende via detalhe e verifica saída de pendentes
  await mount.getByRole('button', { name: /^Todos \(/ }).click();
  await mount.getByRole('button', { name: 'Detalhes' }).first().click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Suspender card' }).click();
  await expect(dialog).toBeHidden();
  await expect(mount.getByText('Suspenso', { exact: true })).toBeVisible();
  await expect(mount.getByRole('button', { name: /^Deck \(0\)$/ })).toBeVisible();

  // Reativa via detalhe
  await mount.getByRole('button', { name: 'Detalhes' }).first().click();
  await dialog.getByRole('button', { name: 'Reativar card' }).click();
  await expect(dialog).toBeHidden();

  // Abre o Raio-X analítico
  await mount.getByRole('button', { name: 'Raio-X' }).click();
  const insights = mount.getByTestId('error-notebook-insights');
  await expect(insights).toBeVisible();
  await expect(insights.getByText('Taxa de cura (14+ dias)')).toBeVisible();

  // Abre modal Importar e valida prévia em memória (sem mutar estado ao cancelar)
  await mount.getByRole('button', { name: 'Importar' }).click();
  await expect(dialog).toBeVisible();
  await dialog
    .locator('#errImportRawText')
    .fill('O teto em reformas é {{c1::50%}}\tArt. 125 Lei 14.133/21\tlei_seca');
  await expect(dialog.getByText('Formato: anki_tsv')).toBeVisible();
  await expect(dialog.getByText('Prontos: 1')).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialog).toBeHidden();

  const cardCountAfterCancel = await page.evaluate(
    () => window.__EXTRATO_TEST__.getState().errorFlashcards.length
  );
  expect(cardCountAfterCancel).toBe(1);
});
