import test from 'node:test';
import assert from 'node:assert/strict';
import { renderCalendarMonth } from '../../src/ui/renderers/calendar-renderer.js';

const event = (date, label) => ({
  date,
  status: 'Pendente',
  subject: 'S',
  label,
  origem: 'Agenda',
});
const render = studied =>
  renderCalendarMonth({
    month: new Date(2026, 9, 1),
    events: ['A', 'B', 'C'].flatMap(l => [event('2026-10-05', l), event('2026-10-06', l)]),
    today: '2026-10-01',
    daysUntil: () => 1,
    escapeHtml: String,
    escapeAttr: String,
    studied,
  }).html;
const cell = (html, n) =>
  html.match(
    new RegExp(
      `<div class="month-day[^"]*"[^>]*><div class="day-number">${n}(?:<span[^<]*</span>)?</div>.*?</div></div>(?=<div class="month-day|</div>)`,
      's'
    )
  )[0];
const summary = (date, over = {}) => ({
  date,
  minutes: 130,
  questions: 35,
  correct: 24,
  subjects: [],
  simulations: [],
  ...over,
});

test('célula com estudo: linha curta, 2 atividades, +1 mais e aria-label com o estudo', () => {
  const html = render(new Map([['2026-10-05', summary('2026-10-05')]]));
  const day = cell(html, 5);
  assert.match(day, /cal-studied/);
  assert.match(day, /2h10 · 35q/);
  assert.equal(day.match(/class="cal-event /g).length, 2);
  assert.match(day, /\+1 mais/);
  assert.match(day, /estudou 2 h 10 min e 35 questões/);
});

test('célula sem estudo continua com 3 atividades e sem linha', () => {
  const day = cell(render(new Map([['2026-10-05', summary('2026-10-05')]])), 6);
  assert.equal(day.match(/class="cal-event /g).length, 3);
  assert.doesNotMatch(day, /cal-studied|estudou/);
});

test('dia só de questões cai no texto completo no celular; só simulado não ganha linha', () => {
  const html = render(
    new Map([
      ['2026-10-05', summary('2026-10-05', { minutes: 0 })],
      [
        '2026-10-06',
        summary('2026-10-06', {
          minutes: 0,
          questions: 0,
          simulations: [{ id: 's', scorePct: 70 }],
        }),
      ],
    ])
  );
  assert.match(cell(html, 5), /cal-studied-compact">35q</);
  assert.doesNotMatch(cell(html, 6), /cal-studied/);
});

test('dia futuro com plano diário mostra a carga planejada; dia passado não', () => {
  const html = renderCalendarMonth({
    month: new Date(2026, 9, 1),
    events: [],
    today: '2026-10-05',
    daysUntil: () => 1,
    escapeHtml: String,
    escapeAttr: String,
    planned: new Map([
      ['2026-10-04', 90],
      ['2026-10-06', 150],
    ]),
  }).html;
  assert.match(html, />Plano <\/span>2h30</);
  assert.match(html, /aria-label="Dia 6, 0 pendências, plano de [^"]+"/);
  assert.doesNotMatch(html, />Plano <\/span>1h30</);
});

test('hoje com estudo registrado ainda mostra o plano do dia', () => {
  const html = renderCalendarMonth({
    month: new Date(2026, 9, 1),
    events: [],
    today: '2026-10-05',
    daysUntil: () => 0,
    escapeHtml: String,
    escapeAttr: String,
    studied: new Map([['2026-10-05', summary('2026-10-05', { minutes: 0, questions: 10 })]]),
    planned: new Map([['2026-10-05', 135]]),
  }).html;
  assert.match(html, />Plano <\/span>2h15</);
});
