import { test, expect } from '@playwright/test';
import { openDemo, activateTab, selectSubjectCombobox } from './helpers.js';

test.describe('no celular', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('aviso curto ocupa uma linha no topo sem colidir com a barra inferior (F2)', async ({
    page,
  }) => {
    await openDemo(page);
    await page.evaluate(() => {
      const toast = document.getElementById('toast');
      toast.textContent = 'O cronômetro ainda não começou.';
      toast.classList.add('show');
    });
    const toast = await page.locator('#toast').boundingBox();
    const bar = await page.locator('.primary-nav-shell').boundingBox();
    expect(toast.height).toBeLessThan(40);
    expect(toast.y).toBeGreaterThanOrEqual(8);
    expect(toast.y).toBeLessThan(140);
    expect(toast.y + toast.height).toBeLessThanOrEqual(bar.y);
    const telemetryBanner = page.locator('[data-telemetry-banner="open"]');
    if (await telemetryBanner.isVisible()) {
      const banner = await telemetryBanner.boundingBox();
      expect(toast.y + toast.height).toBeLessThanOrEqual(banner.y);
    }
  });

  test('botão Filtros abre e fecha os filtros da Agenda', async ({ page }) => {
    await openDemo(page);
    await activateTab(page, 'agenda');
    const toggle = page.locator('#panel-agenda .mobile-filter-toggle');
    const panel = page.locator('#agendaFilters');
    await expect(panel).toBeHidden();
    await toggle.click();
    await expect(panel).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await toggle.click();
    await expect(panel).toBeHidden();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  test('a lupa abre a paleta de comandos (F3)', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#globalSearchInput')).toBeHidden();
    await page.getByRole('button', { name: 'Buscar ações, páginas e tópicos' }).click();
    await expect(page.locator('#globalSearchInput')).toBeFocused();
    await expect(page.locator('#globalSearchResults')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#globalSearchInput')).toBeHidden();
  });

  test('registrar questões abre um painel inferior com mais e menos (F4)', async ({ page }) => {
    await openDemo(page);
    await activateTab(page, 'questoes');
    await page.locator('#questionsImportMenuTrigger').click();
    await page.locator('#addQuestaoRowBtn').click();
    const form = page.locator('#questoesBody tr.row-editing .inline-edit-form');
    const box = await form.boundingBox();
    expect(Math.round(box.y + box.height)).toBe(812);
    await expect(page.locator('#questionDraft-resolved')).toHaveAttribute('inputmode', 'numeric');
    await form.getByRole('button', { name: 'Resolvidas: mais uma' }).click();
    await form.getByRole('button', { name: 'Resolvidas: mais uma' }).click();
    for (let i = 0; i < 4; i++)
      await form.getByRole('button', { name: 'Acertos: mais uma' }).click();
    await expect(page.locator('#questionDraft-correct')).toHaveValue('2');
    await page.locator('#questionDraft-resolved').fill('1');
    await expect(page.locator('#questionDraft-correct')).toHaveValue('1');
  });
});

test('novo registro de questões começa na disciplina do último registro (F4)', async ({ page }) => {
  await openDemo(page);
  await activateTab(page, 'questoes');
  await page.locator('#questionsImportMenuTrigger').click();
  await page.locator('#addQuestaoRowBtn').click();
  const subject = page.locator('#questoesBody tr.row-editing select').first();
  const chosen = await subject.locator('option').nth(3).getAttribute('value');
  await subject.selectOption(chosen);
  await page
    .locator('#questoesBody tr.row-editing')
    .getByRole('button', { name: 'Registrar', exact: true })
    .click();
  await page.locator('#questionsImportMenuTrigger').click();
  await page.locator('#addQuestaoRowBtn').click();
  await expect(page.locator('#questoesBody tr.row-editing select').first()).toHaveValue(chosen);
});

test('Ctrl+K continua abrindo a busca no desktop (F3)', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#globalSearchOpenBtn')).toBeVisible();
  await expect(page.locator('#globalSearchInput')).toBeHidden();
  await page.locator('body').press('Control+k');
  await expect(page.locator('#globalSearchInput')).toBeFocused();
});

test('resultado da sessão mostra prontidão e plano do dia (F5)', async ({ page }) => {
  await openDemo(page);
  await activateTab(page, 'hoje');
  await selectSubjectCombobox(page, '#timerSubjectSelect', { index: 1 });
  await page.locator('#timerTopicSelect').selectOption({ index: 1 });
  await page.locator('#timerStartBtn').click();
  await expect(page.locator('#timerFinishBtn')).toBeEnabled();
  await page.locator('#timerFinishBtn').click();
  await page.locator('#sessionModalDurationMinutes').fill('40');
  await page.locator('#sessionModalSaveBtn').click();
  const effects = page.locator('#sessionResult .session-effects');
  await expect(effects).toContainText('Prontidão');
  await expect(effects).toContainText('Plano do dia');
});

test('Alex (Power User) — encadeamento pós-sessão de estudo para questões do mesmo tópico', async ({
  page,
}) => {
  await openDemo(page);
  await activateTab(page, 'hoje');
  const chosenSubject = await selectSubjectCombobox(page, '#timerSubjectSelect', { index: 1 });
  await page.locator('#timerTopicSelect').selectOption({ index: 1 });
  const subjectId =
    (await page.locator('#timerSubjectSelect').getAttribute('data-selected-value')) ||
    chosenSubject.value;
  const topicId = await page.locator('#timerTopicSelect').inputValue();
  await page.locator('#timerStartBtn').click();
  await page.locator('#timerFinishBtn').click();
  await page.locator('#sessionModalSaveBtn').click();

  const chainBtn = page.locator('#sessionResult .chain-questions-btn');
  await expect(chainBtn).toBeVisible();
  await expect(chainBtn).toContainText('Registrar questões deste tópico');
  await chainBtn.click();

  await expect(page.locator('#panel-questoes')).toBeVisible();
  await expect(page.locator('#questionDraft-resolved')).toBeVisible();
  await expect(page.locator('#questionDraft-resolved')).toBeFocused();
  const row = page.locator('#questoesBody tr.row-editing');
  const questionId = await row.getAttribute('data-id');
  await expect(row.locator('select').nth(0)).toHaveValue(subjectId);
  await expect(row.locator('select').nth(1)).toHaveValue(topicId);
  await page.locator('#questionDraft-resolved').fill('10');
  await page.locator('#questionDraft-correct').fill('8');
  await row.getByRole('button', { name: 'Registrar', exact: true }).click();
  await expect(page.locator('#questoesBody tr.row-editing')).toHaveCount(0);
  await expect(page.locator(`#questoesBody tr[data-id="${questionId}"]`)).toHaveCount(1);
  await expect(page.locator(`#questoesBody tr[data-id="${questionId}"]:visible`)).toContainText(
    '10'
  );
});

test.describe('estudar pelo celular', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('o cronômetro aparece na barra em qualquer aba e leva de volta à sessão', async ({
    page,
  }) => {
    await openDemo(page);
    const center = page.locator('#mobileRegisterButton');
    await expect(center).toHaveAccessibleName('Registrar');
    await activateTab(page, 'hoje');
    await page.locator('#timerStartBtn').click();
    await activateTab(page, 'agenda');
    await expect(center).toHaveText(/00:0[1-9]/);
    await expect(center).toHaveAccessibleName('Voltar ao cronômetro em andamento');
    await center.click();
    await expect(page.locator('#panel-hoje')).toBeVisible();
    // Voltar à sessão abre o Modo foco, que esconde a barra até sair dele.
    await expect(page.locator('body')).toHaveClass(/timer-focus-active/);
    await expect(page.locator('#timerPauseBtn')).toBeInViewport();
    await page.locator('#timerPauseBtn').click();
    await page.locator('#timerFocusToggle').click();
    await expect(center).toHaveAccessibleName('Voltar ao cronômetro pausado');
  });

  test('registro manual sugere a matéria do plano e preenche o tempo com um toque', async ({
    page,
  }) => {
    await openDemo(page);
    await page.locator('#mobileRegisterButton').click();
    await page.locator('[data-more-action="session"]').click();
    const subject = page.locator('#sessionModalSubject');
    await expect(subject).not.toHaveValue('');
    await expect(page.locator('#sessionModalSubject-hint')).toContainText('Sugestão do plano');
    await page.getByRole('button', { name: '30 minutos' }).click();
    await expect(page.locator('#sessionModalDurationMinutes')).toHaveValue('30');
    await subject.selectOption('');
    await expect(page.locator('#sessionModalSubject-hint')).toHaveCount(0);
  });

  test('o primeiro Iniciar da Hoje cabe acima da barra num celular pequeno', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await openDemo(page);
    await activateTab(page, 'hoje');
    await page.evaluate(() => scrollTo(0, 0));
    const start = await page
      .locator('#planoHojeContent')
      .getByRole('button', { name: 'Iniciar' })
      .first()
      .boundingBox();
    const bar = await page.locator('.primary-nav-shell').boundingBox();
    expect(start.y + start.height).toBeLessThanOrEqual(bar.y);
  });
});

test.describe('registro manual de sessão', () => {
  const openManual = page =>
    page.evaluate(() =>
      document.querySelector('[data-delegated-click="openManualSessionModal()"]').click()
    );
  const duration = '#sessionModalDurationMinutes';

  test('não toca na sessão em andamento, nem ao descartar nem ao salvar', async ({ page }) => {
    await openDemo(page);
    await activateTab(page, 'hoje');
    const display = page.locator('#studyTimerDisplay');
    await page.locator('#timerStartBtn').click();
    await expect(display).toHaveText(/00:0[2-9]/);

    await openManual(page);
    await expect(page.locator('#sessionModalTitle')).toHaveText('Registrar sessão manual');
    await expect(page.locator(duration)).toHaveValue('');
    await page.locator('#sessionModalSkipBtn').click();
    await expect(page.locator('#sessionModalOverlay')).not.toBeVisible();
    await expect(display).not.toHaveText('00:00');
    await expect(page.locator('#timerPauseBtn')).toBeEnabled();

    await openManual(page);
    await page.locator(duration).fill('45');
    await page.locator('#sessionModalSaveBtn').dblclick({ noWaitAfter: true });
    await expect(page.locator('#sessionResult')).toBeVisible();
    await expect(page.locator('#sessionResult')).toContainText('45 min');
    await expect(display).not.toHaveText('00:00');
    await expect(page.locator('#timerPauseBtn')).toBeEnabled();
  });

  test('cancelar não deixa 30 minutos no cronômetro', async ({ page }) => {
    await openDemo(page);
    await activateTab(page, 'hoje');
    await openManual(page);
    await page.keyboard.press('Escape');
    await expect(page.locator('#sessionModalOverlay')).not.toBeVisible();
    await page.locator('#timerStartBtn').click();
    await expect(page.locator('#studyTimerDisplay')).toHaveText(/00:0\d/);
    await page.locator('#timerFinishBtn').click();
    await expect(page.locator('#sessionModalTitle')).toHaveText('Registrar sessão de estudo');
    await expect(page.locator('#sessionModalDuration')).toHaveText(/00:0\d/);
  });

  test('pede o tempo, recusa valor impossível e confirma antes de perder o que foi digitado', async ({
    page,
  }) => {
    await openDemo(page);
    await activateTab(page, 'hoje');
    await openManual(page);
    const error = page.locator('#sessionModalDurationMinutes-error');
    await expect(error).toHaveCount(0);
    await page.locator('#sessionModalSaveBtn').click();
    await expect(error).toContainText('Informe quantos minutos');
    await expect(page.locator(duration)).toBeFocused();
    for (const value of ['0', '-5', '900']) {
      await page.locator(duration).fill(value);
      await page.locator('#sessionModalSaveBtn').click();
      await expect(error).toContainText('de 1 a 720');
    }
    await expect(page.locator('#sessionModalOverlay')).toBeVisible();

    await page.locator(duration).fill('50');
    await expect(error).toHaveCount(0);
    await page.keyboard.press('Escape');
    const confirm = page.locator('#modalOverlay', { hasText: 'Descartar este registro?' });
    await expect(confirm).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#sessionModalOverlay')).toBeVisible();
    await expect(page.locator(duration)).toHaveValue('50');
    await page.locator('#sessionModalSkipBtn').click();
    await confirm.getByRole('button', { name: 'Descartar registro' }).click();
    await expect(confirm).toBeHidden();
    await expect(page.locator('#sessionModalOverlay')).not.toBeVisible();
  });
});
