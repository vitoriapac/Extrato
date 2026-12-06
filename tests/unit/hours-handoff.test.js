import assert from 'node:assert/strict';
import test from 'node:test';
import {
  HOURS_HANDOFF_PARAM,
  HOURS_HANDOFF_STORAGE_KEY,
  buildHoursByDayFromHandoff,
  parseHoursHandoff,
  serializeHoursHandoff,
} from '../../src/domain/tools/hours-handoff.js';
import { consumeHoursHandoffFromLocation } from '../../src/bootstrap/free-tool-handoff.js';

test('serializeHoursHandoff, parseHoursHandoff e buildHoursByDayFromHandoff validam e preservam faixa', () => {
  const now = 1_700_000_000_000;
  const raw = serializeHoursHandoff(
    {
      examDate: '2027-04-04',
      weekdayHours: 2.5,
      weekendHours: 4.5,
      bufferPercent: 10,
      weeklyHours: 19.3,
      netHours: 320.5,
    },
    now
  );
  const parsed = parseHoursHandoff(raw, now + 60_000);
  assert.ok(parsed);
  assert.equal(parsed.examDate, '2027-04-04');
  assert.equal(parsed.bufferPercent, 10);

  const expired = parseHoursHandoff(raw, now + 25 * 60 * 60 * 1000);
  assert.equal(expired, null);
  assert.equal(parseHoursHandoff('{"v":1,"examDate":"invalida"}', now), null);

  const byDay = buildHoursByDayFromHandoff(parsed);
  assert.equal(byDay['1'], 2.25);
  assert.equal(byDay['0'], 4);
});

test('consumeHoursHandoffFromLocation limpa URL/storage e abre prévia sem mutar estado na demo', () => {
  const now = 1_700_000_000_000;
  const storageMap = new Map();
  storageMap.set(
    HOURS_HANDOFF_STORAGE_KEY,
    serializeHoursHandoff(
      {
        examDate: '2027-05-10',
        weekdayHours: 3,
        weekendHours: 5,
        bufferPercent: 10,
        weeklyHours: 22.5,
        netHours: 400,
      },
      now
    )
  );
  let replacedUrl = '';
  const loaded = [];
  const toasts = [];
  const events = [];

  const ok = consumeHoursHandoffFromLocation({
    location: { search: `?${HOURS_HANDOFF_PARAM}=1&foo=bar`, pathname: '/app', hash: '' },
    history: {
      state: null,
      replaceState: (_d, _u, url) => {
        replacedUrl = url;
      },
    },
    localStorage: {
      getItem: k => storageMap.get(k) ?? null,
      removeItem: k => storageMap.delete(k),
    },
    document: { dispatchEvent: ev => events.push(ev) > 0 },
    isDemoMode: false,
    showToast: msg => toasts.push(msg),
    onLoadDraft: h => loaded.push(h),
    nowMs: now + 1000,
  });

  assert.equal(ok, true);
  assert.equal(replacedUrl, '/app?foo=bar');
  assert.equal(storageMap.has(HOURS_HANDOFF_STORAGE_KEY), false);
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].examDate, '2027-05-10');
  assert.equal(toasts.length, 0);
  assert.equal(events.length, 1);

  const demoBlocked = consumeHoursHandoffFromLocation({
    location: { search: `?${HOURS_HANDOFF_PARAM}=1`, pathname: '/app', hash: '' },
    history: { state: null, replaceState: () => {} },
    localStorage: { getItem: () => null, removeItem: () => {} },
    document: { dispatchEvent: () => true },
    isDemoMode: true,
    showToast: msg => toasts.push(msg),
    onLoadDraft: h => loaded.push(h),
    nowMs: now,
  });
  assert.equal(demoBlocked, false);
  assert.equal(loaded.length, 1);
  assert.match(toasts[0], /demonstração/);
});
