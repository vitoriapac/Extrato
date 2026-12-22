import { test, expect } from '@playwright/test';
import { activateTab, openPlanningSubtab } from './helpers.js';
import { waitForAppReady, seedBbAndCaixaProfiles } from './helpers/app-state.js';

test('troca e combina concursos sem reutilizar a matriz anterior', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-09-29T12:00:00-03:00') });
  await page.goto('/?test=1');
  await waitForAppReady(page);
  // A autoverificação (tests/tests.js) reseta o estado ao terminar: semear só depois do relatório.
  await expect(page.locator('#testReport')).toBeVisible();
  await page.locator('#testReport').evaluate(element => element.remove());
  await page.evaluate(() => {
    const api = window.__EXTRATO_TEST__,
      state = structuredClone(api.getState()),
      subject = state.subjects[0],
      base = subject.topics[0];
    subject.topics = [
      {
        ...base,
        id: 'scope-bb',
        subjectId: subject.id,
        name: 'Tópico exclusivo BB',
        examTags: ['bb-escriturario'],
        archived: false,
      },
      {
        ...base,
        id: 'scope-caixa',
        subjectId: subject.id,
        name: 'Tópico exclusivo Caixa',
        examTags: ['caixa-tbn'],
        archived: false,
      },
    ];
    state.examBlueprint.subjects = [
      {
        subjectId: subject.id,
        priority: 'normal',
        expectedQuestions: 10,
        questionWeight: 1,
        masteryTarget: null,
      },
    ];
    api.setState(state);
    api.renderAll();
  });
  await seedBbAndCaixaProfiles(page, { bbDate: '2026-12-01', caixaDate: '2027-03-01' });
  await openPlanningSubtab(page, 'prova');
  const tags = () =>
    page.evaluate(() => window.__EXTRATO_TEST__.getState().examBlueprint.activeExamTags);
  const row = name => page.locator('[data-exam-profile-row]', { hasText: name });
  // Em foco: só a Principal (BB); a matriz é a dela.
  expect(await tags()).toEqual(['bb-escriturario']);
  await expect(row('Caixa TBN')).toContainText('Ativa');
  // Arquivar a em foco passa a matriz para a outra, sem reaproveitar a anterior.
  await row('BB Escriturário')
    .getByRole('button', { name: /Arquivar/ })
    .click();
  expect(await tags()).toEqual(['caixa-tbn']);
  await expect(row('Caixa TBN')).toContainText('Em foco');
  // Desarquivar combina as duas provas ativas; o foco segue a Principal.
  await row('BB Escriturário')
    .getByRole('button', { name: /Desarquivar/ })
    .click();
  await expect(row('BB Escriturário')).toContainText('Ativa');
  await expect(row('Caixa TBN')).toContainText('Ativa');
  expect(await tags()).toEqual(['bb-escriturario']);
});
