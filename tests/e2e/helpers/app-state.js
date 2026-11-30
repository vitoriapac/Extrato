import { expect } from '@playwright/test';

export async function waitForAppReady(page) {
  await page.waitForLoadState('domcontentloaded');
  await expect(page.locator('#mainContent')).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.readyState)).toMatch(/interactive|complete/);
}

export async function waitForImportReady(page) {
  await expect(page.locator('.subjects-import-menu > button')).toBeVisible();
  await expect(page.locator('.subjects-import-menu > button')).toBeEnabled();
}

export async function waitForStatePersisted(page, predicate = state => Boolean(state?.updatedAt)) {
  await expect
    .poll(async () =>
      predicate(await page.evaluate(() => window.__EXTRATO_TEST__?.getState() || null))
    )
    .toBeTruthy();
}

export async function waitForRenderSettled(page, selector) {
  const target = page.locator(selector);
  await expect(target).toBeVisible();
  await expect
    .poll(() =>
      target.evaluate(
        element =>
          `${element.getBoundingClientRect().width}:${element.getBoundingClientRect().height}`
      )
    )
    .toBeTruthy();
}

/**
 * Parte do estado do teste (já com blueprint e tópicos prontos) e o transforma em duas provas:
 * BB Escriturário (Principal, foco) e Caixa TBN (Normal), ambas ativas.
 */
export async function seedBbAndCaixaProfiles(page, { bbDate, caixaDate }) {
  await page.evaluate(
    ({ bbDate, caixaDate }) => {
      const api = window.__EXTRATO_TEST__,
        state = structuredClone(api.getState()),
        { activeExamTags: _tags, ...fields } = state.examBlueprint;
      state.examDate = bbDate;
      state.examProfiles = [
        {
          ...fields,
          examDate: bbDate,
          id: 'bb-escriturario',
          name: 'BB Escriturário',
          interest: 'principal',
          status: 'ativa',
        },
        {
          ...fields,
          examDate: caixaDate,
          id: 'caixa-tbn',
          name: 'Caixa TBN',
          interest: 'normal',
          status: 'ativa',
        },
      ];
      state.examFocusId = 'bb-escriturario';
      state.examBlueprint.activeExamTags = ['bb-escriturario'];
      api.setState(state);
      api.renderAll();
    },
    { bbDate, caixaDate }
  );
}
