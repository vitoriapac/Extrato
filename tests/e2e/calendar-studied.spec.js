import { test, expect } from '@playwright/test';
import { openDemo, activateTab } from './helpers.js';

test('Agenda: a célula mostra o que foi estudado e a gaveta detalha por matéria', async ({
  page,
}) => {
  await openDemo(page);
  await activateTab(page, 'agenda');

  const studied = page.locator('#monthCalendar .month-day:not(.outside) .cal-studied').first();
  // Na virada do mês o mês atual quase não tem estudo: olha o anterior.
  if ((await studied.count()) === 0) await page.locator('#monthPrevBtn').click();
  await expect(studied.locator('.cal-studied-full')).toHaveText(/\d+h(\d{2})?|\d+min|\d+q/);

  await studied.locator('xpath=ancestor::div[@data-calendar-date]').click();
  const drawer = page.locator('#calendarDayDrawerMount');
  await expect(drawer.getByRole('heading', { name: 'Estudado' })).toBeVisible();
  await expect(drawer.locator('.cal-studied-section li').nth(1)).toContainText(/min|questõe?s?/);
});

test('Agenda a 320px: a célula com estudo não estoura e a grade continua rolando', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await openDemo(page);
  await activateTab(page, 'agenda');

  await page.locator('.calendar-view-btn[data-calendar-view="month"]').click();
  await expect(page.locator('#calendarScrollHelp')).toBeVisible();
  const cell = page.locator('#monthCalendar .month-day:has(.cal-studied)').first();
  await expect(cell).toBeAttached();
  const fits = await cell.evaluate(el => el.scrollWidth <= el.clientWidth + 1);
  expect(fits).toBe(true);
  const scrolls = await page
    .locator('.month-grid-wrap')
    .evaluate(el => el.scrollWidth > el.clientWidth);
  expect(scrolls).toBe(true);
});
