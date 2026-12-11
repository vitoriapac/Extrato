import assert from 'node:assert/strict';
import test from 'node:test';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import {
  getWeeklyDigestOptIn,
  setWeeklyDigestOptIn,
  WEEKLY_DIGEST_OPT_IN_KEY,
} from '../../src/application/notifications/weekly-digest-preference.ts';
import {
  buildWeeklyShareCaption,
  buildWeeklyShareCardData,
} from '../../src/domain/analytics/weekly-share-card.ts';
import { AuthAccountModal } from '../../src/ui/components/AuthAccountModal.tsx';
import { CloudSyncBadge } from '../../src/ui/components/CloudSyncBadge.tsx';
import { WeeklyShareCardModal } from '../../src/ui/components/WeeklyShareCardModal.tsx';

function createMemoryStorage() {
  const map = new Map();
  return {
    get length() {
      return map.size;
    },
    key: index => Array.from(map.keys())[index] ?? null,
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: key => map.delete(key),
    clear: () => map.clear(),
  };
}

test('weekly-digest-preference persiste e lê opt-in no storage', () => {
  const storage = createMemoryStorage();
  assert.equal(getWeeklyDigestOptIn(storage), false);

  const enabled = setWeeklyDigestOptIn(true, storage);
  assert.equal(enabled, true);
  assert.equal(storage.getItem(WEEKLY_DIGEST_OPT_IN_KEY), 'true');
  assert.equal(getWeeklyDigestOptIn(storage), true);

  const disabled = setWeeklyDigestOptIn(false, storage);
  assert.equal(disabled, false);
  assert.equal(storage.getItem(WEEKLY_DIGEST_OPT_IN_KEY), 'false');
  assert.equal(getWeeklyDigestOptIn(storage), false);
});

test('buildWeeklyShareCardData calcula horas, streak, dias ativos e taxa de acerto da janela de 7 dias', () => {
  const data = buildWeeklyShareCardData({
    displayName: 'Vitor',
    todayLocalDate: '2026-12-03',
    sessions: [
      { date: '2026-11-25', durationMinutes: 120, questionsTotal: 40, questionsCorrect: 20 }, // fora dos 7 dias, mas sem gap? há gap em 26
      { date: '2026-12-01', durationMinutes: 90, questionsTotal: 30, questionsCorrect: 24 },
      { date: '2026-12-02', durationMinutes: 60, questionsTotal: 20, questionsCorrect: 16 },
      { date: '2026-12-03', durationMinutes: 45, questionsTotal: 10, questionsCorrect: 10 },
    ],
  });

  assert.equal(data.displayName, 'Vitor');
  assert.equal(data.periodStart, '2026-11-27');
  assert.equal(data.periodEnd, '2026-12-03');
  assert.equal(data.periodLabel, '27/11 a 03/12');
  assert.equal(data.totalMinutes, 195);
  assert.equal(data.formattedHours, '3h 15m');
  assert.equal(data.activeDaysCount, 3);
  assert.equal(data.streakDays, 3);
  assert.equal(data.questionsTotal, 60);
  assert.equal(data.questionsCorrect, 50);
  assert.equal(data.accuracyPercent, 83);
  assert.equal(data.sessionsCount, 3);

  const caption = buildWeeklyShareCaption(data);
  assert.match(caption, /Extrato da Semana \(27\/11 a 03\/12\) — Vitor/);
  assert.match(caption, /3h 15m líquidos em 3 dia\(s\)/);
  assert.match(caption, /83% de acerto/);
  assert.equal(/\p{Extended_Pictographic}/u.test(caption), false);
});

test('WeeklyShareCardModal renderiza prévia limpa e sem emojis', () => {
  const data = buildWeeklyShareCardData({
    displayName: 'Ana',
    todayLocalDate: '2026-12-03',
    sessions: [
      { date: '2026-12-03', durationMinutes: 75, questionsTotal: 20, questionsCorrect: 18 },
    ],
  });
  const html = renderToString(h(WeeklyShareCardModal, { open: true, onClose: () => {}, data }));
  assert.match(html, /Extrato da Semana/);
  assert.match(html, /1h 15m/);
  assert.match(html, /90%/);
  assert.match(html, /Baixar cartão PNG/);
  assert.equal(/\p{Extended_Pictographic}/u.test(html), false);
});

test('AuthAccountModal exibe toggle de resumo semanal e botão Extrato da Semana sem emojis', () => {
  const html = renderToString(
    h(AuthAccountModal, {
      open: true,
      onClose: () => {},
      userEmail: 'aluno@exemplo.com',
      displayName: 'Aluno Teste',
      weeklyDigestOptIn: true,
      onToggleWeeklyDigest: () => {},
      onOpenShareCard: () => {},
      onRequestMagicLink: async () => ({ success: true }),
    })
  );
  assert.match(html, /Resumo semanal por e-mail/);
  assert.match(html, /aria-checked="true"/);
  assert.match(html, /Extrato da Semana \(PNG\)/);
  assert.equal(/\p{Extended_Pictographic}/u.test(html), false);
});

test('CloudSyncBadge renderiza estados compactos sem emojis', () => {
  const html = renderToString(
    h(CloudSyncBadge, {
      status: 'synced',
      isCompact: true,
      lastSyncedAt: '2026-12-03T12:00:00.000Z',
    })
  );
  assert.match(html, /Sincronização na nuvem em dia/);
  assert.equal(/\p{Extended_Pictographic}/u.test(html), false);
});
