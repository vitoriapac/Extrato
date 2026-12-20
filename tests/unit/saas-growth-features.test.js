import assert from 'node:assert/strict';
import test from 'node:test';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import {
  formatPeriodEndShortBr,
  resolveSubscriptionBannerState,
} from '../../src/domain/billing/subscription-status-banner.js';
import {
  buildReferralUrl,
  extractReferralCodeFromSearch,
  normalizeReferralCode,
  REFERRAL_BONUS_DAYS,
} from '../../src/domain/billing/referral.js';
import { encodeQrMatrix } from '../../src/domain/ui/qr-matrix.js';
import {
  buildWeeklyShareCaption,
  buildWeeklyShareCardData,
} from '../../src/domain/analytics/weekly-share-card.js';
import {
  captureReferralCodeFromLocation,
  clearCapturedReferralCode,
  loadCapturedReferralCode,
} from '../../src/application/billing/referral-storage.js';
import {
  getFreePlanUsageMeter,
  guardEntitlementLimit,
  isEntitlementAllowed,
} from '../../src/application/billing/paywall-triggers.js';
import { renderBrandedEmailHtml } from '../../supabase/functions/_shared/email-layout.ts';
import {
  buildMonthlyToAnnualNudgeEmail,
  buildPixExpiredRecoveryEmail,
  buildPixExpiringEmail,
  buildTrialExpiredEmail,
  buildFirstSessionDoneEmail,
  buildMilestoneEmail,
  buildRenewalPausedEmail,
  buildPixPendingEmail,
  buildProActivationEmail,
  buildRenewalStatementEmail,
  periodStudyStats,
  buildReferralRewardEmail,
  buildReviewsDueEmail,
  highestMilestone,
  HOUR_MILESTONES,
  STREAK_MILESTONES,
  buildRefundCompletedEmail,
  buildRenewalCanceledEmail,
  buildSignupWelcomeEmail,
  buildTrialWelcomeEmail,
  formatBrl,
} from '../../supabase/functions/_shared/weekly-digest.ts';
import {
  getEngagementEmailsOptIn,
  setEngagementEmailsOptIn,
  summarizeAllTimeSessions,
} from '../../src/application/notifications/engagement-emails.js';
import { ConnectMobileCard } from '../../src/ui/components/ConnectMobileCard.js';
import { PdfReportPreviewModal } from '../../src/ui/components/PdfReportPreviewModal.js';
import { PlanLimitMeter } from '../../src/ui/components/PlanLimitMeter.js';
import { ReferralCard } from '../../src/ui/components/ReferralCard.js';
import { SubscriptionStatusBanner } from '../../src/ui/components/SubscriptionStatusBanner.js';
import { WeeklyShareCardModal } from '../../src/ui/components/WeeklyShareCardModal.js';
import { QrCodeSvg } from '../../src/ui/primitives/qr-code.js';

const emojiRegex = /\p{Extended_Pictographic}/u;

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

test('resolveSubscriptionBannerState cobre trial ativo, urgente, expirado e PIX perto do vencimento', () => {
  const now = Date.parse('2026-12-05T12:00:00.000Z');

  const trial5d = resolveSubscriptionBannerState(
    {
      planTier: 'pro',
      subscriptionStatus: 'trialing',
      subscriptionPeriodEnd: '2026-12-10T12:00:00.000Z',
      trialUsed: true,
    },
    now
  );
  assert.deepEqual(trial5d, {
    kind: 'trial_active',
    daysLeft: 5,
    periodEndIso: '2026-12-10T12:00:00.000Z',
    urgent: false,
  });

  const trial2d = resolveSubscriptionBannerState(
    {
      planTier: 'pro',
      subscriptionStatus: 'trialing',
      subscriptionPeriodEnd: '2026-12-07T10:00:00.000Z',
      trialUsed: true,
    },
    now
  );
  assert.equal(trial2d?.kind, 'trial_active');
  assert.equal(trial2d?.urgent, true);

  const pixExpiring3d = resolveSubscriptionBannerState(
    {
      planTier: 'pro',
      subscriptionStatus: 'active',
      paymentMethod: 'pix',
      subscriptionPeriodEnd: '2026-12-08T12:00:00.000Z',
    },
    now
  );
  assert.equal(pixExpiring3d?.kind, 'pix_expiring');
  assert.equal(pixExpiring3d?.daysLeft, 3);

  const pixFar = resolveSubscriptionBannerState(
    {
      planTier: 'pro',
      subscriptionStatus: 'active',
      paymentMethod: 'pix',
      subscriptionPeriodEnd: '2026-12-20T12:00:00.000Z',
    },
    now
  );
  assert.equal(pixFar, null);

  const pix7d = resolveSubscriptionBannerState(
    {
      planTier: 'pro',
      subscriptionStatus: 'active',
      paymentMethod: 'pix',
      subscriptionPeriodEnd: '2026-12-12T12:00:00.000Z',
    },
    now
  );
  assert.equal(
    pix7d?.kind === 'pix_expiring' && pix7d.daysLeft,
    7,
    'o aviso abre junto com a janela de renovação do checkout'
  );

  const trialExpiredRecent = resolveSubscriptionBannerState(
    {
      planTier: 'free',
      subscriptionStatus: 'inactive',
      subscriptionPeriodEnd: '2026-12-03T12:00:00.000Z',
      trialUsed: true,
    },
    now
  );
  assert.equal(trialExpiredRecent?.kind, 'trial_expired');
  assert.equal(trialExpiredRecent?.daysSinceExpired, 2);

  const trialExpiredOld = resolveSubscriptionBannerState(
    {
      planTier: 'free',
      subscriptionStatus: 'inactive',
      subscriptionPeriodEnd: '2026-11-10T12:00:00.000Z',
      trialUsed: true,
    },
    now
  );
  assert.equal(trialExpiredOld, null);
  assert.equal(formatPeriodEndShortBr('2026-12-08T12:00:00.000Z'), '08/12');
});

test('referral domain + storage normaliza, extrai ?ref= e persiste sem lixo', () => {
  assert.equal(REFERRAL_BONUS_DAYS, 30);
  assert.equal(normalizeReferralCode(' ab12cd34 '), 'AB12CD34');
  assert.equal(normalizeReferralCode('curto'), null);
  assert.equal(normalizeReferralCode('@@@'), null);
  assert.equal(buildReferralUrl('ab12cd34'), 'https://extratoestudos.com.br/app?ref=AB12CD34');
  assert.equal(extractReferralCodeFromSearch('?utm_source=ig&ref=xy98zw76'), 'XY98ZW76');
  assert.equal(extractReferralCodeFromSearch('?indicacao=k9m8n7p6'), 'K9M8N7P6');

  const storage = createMemoryStorage();
  assert.equal(captureReferralCodeFromLocation('?ref=a1b2c3d4', storage), 'A1B2C3D4');
  assert.equal(loadCapturedReferralCode(storage), 'A1B2C3D4');
  // Segunda abertura sem ?ref continua lembrando o código capturado
  assert.equal(captureReferralCodeFromLocation('', storage), 'A1B2C3D4');
  clearCapturedReferralCode(storage);
  assert.equal(loadCapturedReferralCode(storage), null);
});

test('encodeQrMatrix gera matriz determinística ISO/IEC 18004 com padrões de localização válidos', () => {
  const shortQr = encodeQrMatrix('https://extratoestudos.com.br/app?conta=1');
  assert.ok([21, 25, 29, 33, 37].includes(shortQr.size));
  assert.equal(shortQr.modules.length, shortQr.size);
  assert.equal(shortQr.modules[0].length, shortQr.size);
  // Finder pattern superior esquerdo 7x7: cantos escuros e anel interno branco em (1,1)
  assert.equal(shortQr.modules[0][0], true);
  assert.equal(shortQr.modules[0][6], true);
  assert.equal(shortQr.modules[6][0], true);
  assert.equal(shortQr.modules[1][1], false);
  assert.equal(shortQr.modules[3][3], true);
  // Módulo escuro fixo (size - 8, 8)
  assert.equal(shortQr.modules[shortQr.size - 8][8], true);

  const second = encodeQrMatrix('https://extratoestudos.com.br/app?conta=1');
  assert.deepEqual(second, shortQr);

  const longerQr = encodeQrMatrix(
    'https://extratoestudos.com.br/app?ref=AB12CD34&utm_source=story'
  );
  assert.ok(longerQr.size >= 29);
});

test('renderBrandedEmailHtml e builders de ciclo de vida escapam HTML, incluem deep-links e zero emojis', () => {
  const safeHtml = renderBrandedEmailHtml({
    eyebrow: 'Aviso <script>alert(1)</script>',
    title: 'Olá & Bem-vindo',
    paragraphs: ['Conteúdo seguro <b>sem tag crua</b>'],
    ctaLabel: 'Abrir',
    ctaUrl: 'https://extratoestudos.com.br/app?upgrade=pro',
  });
  assert.doesNotMatch(safeHtml, /<script>/);
  assert.match(safeHtml, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(safeHtml, /#1E3F35/);
  assert.match(safeHtml, /#E9953F/);

  const welcome = buildTrialWelcomeEmail('Ana', '12/12/2026');
  const expired = buildTrialExpiredEmail('Ana');
  const pixD7 = buildPixExpiringEmail('Ana', 7, '12/12/2026', 'monthly');
  const pixSemD1 = buildPixExpiringEmail('Ana', 1, '12/12/2026', 'semiannual');
  const pixRec = buildPixExpiredRecoveryEmail('Ana', '10/12/2026', 'annual');
  const pixSemRec = buildPixExpiredRecoveryEmail('Ana', '10/12/2026', 'semiannual');
  const m2a = buildMonthlyToAnnualNudgeEmail('Ana');

  assert.match(welcome.ctaUrl, /\?conta=1/);
  const signup = buildSignupWelcomeEmail(null);
  assert.match(signup.text, /Olá, Estudante\./);
  assert.match(signup.html, /extratoestudos\.com\.br\/app/);

  assert.equal(formatBrl(1234567), 'R$ 12.345,67');
  assert.equal(formatBrl(990), 'R$ 9,90');
  // 1º pagamento: ativação, sem repetir o comprovante da AbacatePay.
  const receipt = buildProActivationEmail({
    displayName: 'Ana',
    planId: 'pro_semiannual',
    periodEndIso: '2027-06-07T12:00:00Z',
  });
  assert.match(receipt.subject, /Pro Semestral está ativo/);
  assert.match(receipt.text, /até 07\/06\/2027/);
  assert.match(receipt.text, /Simulador "E se\?"/);
  assert.match(receipt.text, /relatório em PDF/);
  assert.match(receipt.text, /art\. 49/);
  assert.doesNotMatch(receipt.text, /R\$/);
  assert.match(buildRefundCompletedEmail(null, 2990).subject, /R\$ 29,90/);
  assert.match(
    buildRenewalCanceledEmail('Ana', '2027-01-10T00:00:00Z').text,
    /continua até 10\/01\/2027/
  );
  assert.doesNotMatch(buildRenewalCanceledEmail('Ana', null).text, /continua até/);
  const pixWithUrl = buildPixPendingEmail({
    displayName: 'Ana',
    planId: 'pro_annual',
    amountCents: 19990,
    checkoutUrl: 'https://pay.example/abc',
  });
  assert.equal(pixWithUrl.ctaUrl, 'https://pay.example/abc');
  const pixNoUrl = buildPixPendingEmail({
    displayName: 'Ana',
    planId: 'pro_annual',
    amountCents: 19990,
    checkoutUrl: null,
  });
  assert.match(pixNoUrl.ctaUrl, /\?upgrade=pro$/);
  for (const mail of [receipt, pixWithUrl])
    assert.doesNotMatch(mail.subject + mail.text, emojiRegex);

  // E-mails de acompanhamento: rodapé de desligar em todos; indicação é aviso de conta, sem rodapé.
  const engagement = [
    buildFirstSessionDoneEmail(null),
    buildReviewsDueEmail('Ana', 12.4),
    buildMilestoneEmail('Ana', { kind: 'hours', value: 50 }),
    buildMilestoneEmail('Ana', { kind: 'streak', value: 7 }),
  ];
  for (const mail of engagement) {
    assert.match(mail.text, /E-mails de acompanhamento/);
    assert.match(mail.html, /E-mails de acompanhamento/);
    assert.doesNotMatch(mail.subject + mail.text, emojiRegex);
  }
  assert.match(engagement[1].subject, /^12 revisões/);
  assert.match(engagement[2].subject, /50 horas/);
  assert.match(engagement[3].subject, /7 dias seguidos/);
  const referralMail = buildReferralRewardEmail('Ana', 30, '2027-02-01T00:00:00Z');
  assert.match(referralMail.subject, /\+30 dias/);
  assert.match(referralMail.text, /01\/02\/2027/);
  assert.doesNotMatch(referralMail.text, /E-mails de acompanhamento/);

  assert.equal(highestMilestone(9.9, HOUR_MILESTONES), null);
  assert.equal(highestMilestone(120, HOUR_MILESTONES), 100);
  assert.equal(highestMilestone(30, STREAK_MILESTONES), 30);

  assert.deepEqual(
    summarizeAllTimeSessions([
      { durationMinutes: 50 },
      { minutes: 25.4 },
      { durationMinutes: -5 },
      {},
    ]),
    { totalMinutesAllTime: 75, sessionsCountAllTime: 4 }
  );
  const prefStorage = createMemoryStorage();
  assert.equal(getEngagementEmailsOptIn(prefStorage), true);
  setEngagementEmailsOptIn(false, prefStorage);
  assert.equal(getEngagementEmailsOptIn(prefStorage), false);

  // Renovação: extrato do período, custo por hora e próxima cobrança.
  const stats = periodStudyStats(
    { totalMinutesAllTime: 3200, sessionsCountAllTime: 70, streakDays: 12 },
    { totalMinutesAllTime: 800, sessionsCountAllTime: 40 }
  );
  assert.deepEqual(stats, { minutes: 2400, sessions: 30, streakDays: 12 });
  assert.equal(periodStudyStats(null, { totalMinutesAllTime: 1 }), null);
  assert.equal(periodStudyStats({ totalMinutesAllTime: 10 }, null), null);
  assert.deepEqual(
    periodStudyStats({ totalMinutesAllTime: 5 }, { totalMinutesAllTime: 50 }).minutes,
    0
  );
  const renewalBase = {
    displayName: 'Ana',
    planId: 'pro_monthly',
    amountCents: 1990,
    paymentMethod: 'card',
    periodEndIso: '2027-01-07T00:00:00Z',
  };
  const renewal = buildRenewalStatementEmail({ ...renewalBase, autoRenew: true, stats });
  assert.match(renewal.subject, /Pro Mensal renovado/);
  assert.match(renewal.text, /40h00 em 30 sessões/);
  assert.match(renewal.text, /sequência de 12 dias/);
  assert.match(renewal.text, /R\$ 0,50 por hora estudada/);
  assert.match(renewal.text, /Próxima cobrança automática: 07\/01\/2027, R\$ 19,90 no cartão/);
  assert.doesNotMatch(renewal.text, /art\. 49/);
  const pixRenewal = buildRenewalStatementEmail({
    ...renewalBase,
    planId: 'pro_annual',
    amountCents: 17880,
    paymentMethod: 'pix',
    autoRenew: false,
    stats: { minutes: 30, sessions: 1, streakDays: 1 },
  });
  assert.match(pixRenewal.text, /Não há cobrança automática/);
  assert.doesNotMatch(pixRenewal.text, /por hora estudada/);
  const noStats = buildRenewalStatementEmail({ ...renewalBase, autoRenew: true, stats: null });
  assert.match(noStats.text, /Ligue "E-mails de acompanhamento"/);
  assert.doesNotMatch(noStats.subject + noStats.text, emojiRegex);
  const paused = buildRenewalPausedEmail('Ana', '2027-01-07T00:00:00Z', '2027-02-06T00:00:00Z');
  assert.match(paused.text, /até 06\/02\/2027/);
  assert.match(paused.text, /continua até 07\/01\/2027/);
  const withUnsub = buildMilestoneEmail(
    'Ana',
    { kind: 'hours', value: 10 },
    'https://extratoestudos.com.br/descadastrar.html?x=1'
  );
  assert.match(withUnsub.html, /href="https:\/\/extratoestudos\.com\.br\/descadastrar\.html\?x=1"/);
  assert.doesNotMatch(
    buildMilestoneEmail('Ana', { kind: 'hours', value: 10 }, 'javascript:alert(1)').html,
    /javascript:/
  );
  assert.match(expired.ctaUrl, /\?upgrade=pro&ciclo=anual/);
  assert.match(pixD7.ctaUrl, /\?upgrade=pro&ciclo=mensal/);
  assert.match(pixSemD1.ctaUrl, /\?upgrade=pro&ciclo=semestral/);
  assert.match(pixRec.ctaUrl, /\?upgrade=pro&ciclo=anual/);
  assert.match(pixSemRec.ctaUrl, /\?upgrade=pro&ciclo=semestral/);
  assert.match(m2a.subject, /R\$ 60,00/);

  for (const msg of [welcome, expired, pixD7, pixSemD1, pixRec, pixSemRec, m2a]) {
    assert.equal(emojiRegex.test(msg.subject), false);
    assert.equal(emojiRegex.test(msg.text), false);
    assert.equal(emojiRegex.test(msg.html), false);
    assert.match(msg.html, /^<!doctype html>/i);
  }
});

test('paywall-triggers usa plano Gratuito, cobre gates cloud_sync/pdf_syllabus e calcula medidor de uso', () => {
  const dispatched = [];
  const target = {
    dispatchEvent: event => {
      dispatched.push(event);
      return true;
    },
  };

  assert.equal(
    isEntitlementAllowed({ kind: 'cloud_sync', profile: null, isDemoMode: false }),
    false
  );
  assert.equal(
    isEntitlementAllowed({ kind: 'pdf_syllabus', profile: null, isDemoMode: false }),
    false
  );

  const examBlock = guardEntitlementLimit({
    kind: 'exam',
    currentCount: 1,
    profile: null,
    isDemoMode: false,
    dispatchTarget: /** @type {any} */ (target),
  });
  assert.equal(examBlock.allowed, false);
  assert.match(examBlock.featureTitle || '', /plano Gratuito/);

  const meterLow = getFreePlanUsageMeter('subject', 4, null, false);
  assert.deepEqual(meterLow, {
    kind: 'subject',
    current: 4,
    limit: 8,
    percent: 50,
    nearLimit: false,
    atLimit: false,
  });

  const meterNear = getFreePlanUsageMeter('subject', 6, null, false);
  assert.equal(meterNear?.nearLimit, true);
  assert.equal(meterNear?.atLimit, false);

  const meterPro = getFreePlanUsageMeter(
    'subject',
    6,
    { planTier: 'pro', subscriptionStatus: 'active', subscriptionPeriodEnd: null },
    false
  );
  assert.equal(meterPro, null);

  const meterDemo = getFreePlanUsageMeter('flashcard', 25, null, true);
  assert.equal(meterDemo, null);
});

test('novos componentes SaaS renderizam acessíveis, com tokens e zero emojis', () => {
  const bannerHtml = renderToString(
    h(SubscriptionStatusBanner, {
      banner: {
        kind: 'trial_active',
        daysLeft: 2,
        periodEndIso: '2026-12-07T12:00:00.000Z',
        urgent: true,
      },
      variant: 'card',
      activeSubjectsCount: 11,
      onAction: () => {},
    })
  );
  assert.match(bannerHtml, /restam 2 dia\(s\)/);
  assert.match(bannerHtml, /11 disciplina\(s\)/);
  assert.equal(emojiRegex.test(bannerHtml), false);

  const meterHtml = renderToString(
    h(PlanLimitMeter, {
      meter: {
        kind: 'subject',
        current: 7,
        limit: 8,
        percent: 88,
        nearLimit: true,
        atLimit: false,
      },
      onOpenUpgrade: () => {},
    })
  );
  assert.match(meterHtml, /role="progressbar"/);
  assert.match(meterHtml, /7 de 8 disciplinas ativas no plano Gratuito/);
  const farMeter = {
    kind: /** @type {'subject'} */ ('subject'),
    current: 1,
    limit: 8,
    percent: 13,
    nearLimit: false,
  };
  assert.equal(
    renderToString(
      h(PlanLimitMeter, { meter: { ...farMeter, atLimit: false }, onOpenUpgrade() {} })
    ),
    ''
  );
  assert.equal(emojiRegex.test(meterHtml), false);

  const previewHtml = renderToString(
    h(PdfReportPreviewModal, {
      open: true,
      onClose: () => {},
      onUnlockPro: () => {},
      summary: {
        periodLabel: 'Últimos 30 dias',
        readinessScore: 72,
        subjectsCount: 6,
        sessionsCount: 14,
      },
    })
  );
  assert.match(previewHtml, /Prévia do Relatório Estratégico/);
  assert.match(previewHtml, /72%/);
  assert.match(previewHtml, /Desbloquear PDF no Pro/);
  assert.equal(emojiRegex.test(previewHtml), false);

  const qrHtml = renderToString(
    h(QrCodeSvg, { value: 'https://extratoestudos.com.br/app?conta=1', label: 'QR Conta' })
  );
  assert.match(qrHtml, /role="img"/);
  assert.match(qrHtml, /aria-label="QR Conta"/);

  const mobileHtml = renderToString(
    h(ConnectMobileCard, { connectUrl: 'https://extratoestudos.com.br/app?conta=1' })
  );
  assert.match(mobileHtml, /Conectar seu celular em 10 segundos/);
  assert.equal(emojiRegex.test(mobileHtml), false);

  const refHtml = renderToString(
    h(ReferralCard, { referralCode: 'AB12CD34', convertedCount: 2, bonusDays: 60 })
  );
  assert.match(refHtml, /https:\/\/extratoestudos\.com\.br\/app\?ref=AB12CD34/);
  assert.match(refHtml, /2 indicações · \+60 dias no seu Pro/);
  assert.equal(emojiRegex.test(refHtml), false);

  const shareData = buildWeeklyShareCardData({
    displayName: 'Marina',
    todayLocalDate: '2026-12-05',
    sessions: [
      { date: '2026-12-05', durationMinutes: 90, questionsTotal: 25, questionsCorrect: 20 },
    ],
  });
  const shareHtml = renderToString(
    h(WeeklyShareCardModal, {
      open: true,
      onClose: () => {},
      data: shareData,
      referralCode: 'AB12CD34',
    })
  );
  assert.match(shareHtml, /Stories 9:16/);
  assert.match(shareHtml, /extratoestudos\.com\.br\/app\?ref=AB12CD34/);
  assert.equal(emojiRegex.test(shareHtml), false);

  const captionWithRef = buildWeeklyShareCaption(shareData, {
    referralUrl: 'https://extratoestudos.com.br/app?ref=AB12CD34',
  });
  assert.match(captionWithRef, /extratoestudos\.com\.br\/app\?ref=AB12CD34/);
});

test('Banca, ritmo e refeitas: no Gratuito mostra o convite ao Pro, sem os números', async () => {
  const { ExamFitCard } = await import('../../src/ui/tabs/questions/ExamFitCard.js');
  const { isEntitlementAllowed } =
    await import('../../src/application/billing/paywall-triggers.js');
  /** @type {any} */
  const model = {
    windowDays: 90,
    totalResolved: 120,
    banca: null,
    pace: null,
    retries: null,
    risk: null,
  };
  const html = renderToString(h(ExamFitCard, { model, locked: true, onUnlock: () => {} }));
  assert.match(html, /Liberar no Pro/);
  assert.match(html, /Suas 120 questões dos últimos 90 dias/);
  assert.doesNotMatch(html, /Banca da prova/);
  assert.equal(
    isEntitlementAllowed({ kind: 'banca_analysis', profile: null, isDemoMode: false }),
    false
  );
  assert.equal(
    isEntitlementAllowed({
      kind: 'banca_analysis',
      profile: {
        planTier: 'pro',
        subscriptionStatus: 'active',
        subscriptionPeriodEnd: '2099-01-01T00:00:00Z',
      },
      isDemoMode: false,
    }),
    true
  );
});

test('Versões na nuvem: rótulo no horário de Brasília e cartão começa pelo botão Ver versões', async () => {
  const { CloudVersionsCard, cloudVersionLabel } =
    await import('../../src/ui/components/CloudVersionsCard.js');
  assert.equal(cloudVersionLabel('2026-12-09T11:14:00Z'), '09/12, às 08:14');
  const html = renderToString(
    h(CloudVersionsCard, { onList: async () => [], onRestore: async () => true })
  );
  assert.match(html, /Versões na nuvem/);
  assert.match(html, /Ver versões/);
});

test('modo essencial: o Pro libera simulador, banca e turno; o gratuito não', async () => {
  const { planReleasedAdvancedKeys } =
    await import('../../src/application/billing/paywall-triggers.js');
  const pro = {
    planTier: 'pro',
    subscriptionStatus: 'active',
    subscriptionPeriodEnd: '2099-01-01T00:00:00Z',
  };
  assert.deepEqual(
    planReleasedAdvancedKeys({ profile: /** @type {any} */ (pro), isDemoMode: false }),
    ['e-se', 'banca-ritmo', 'cronobiologia']
  );
  assert.deepEqual(planReleasedAdvancedKeys({ profile: null, isDemoMode: false }), []);
});

test('Versões na nuvem: resumo de cada cópia e vazia sem botão de restaurar', async () => {
  const { CloudVersionsCard, cloudVersionSummaryText } =
    await import('../../src/ui/components/CloudVersionsCard.js');
  assert.equal(
    cloudVersionSummaryText({ subjects: 12, topics: 92, sessions: 1, questions: 30 }),
    '12 disciplinas · 92 tópicos · 1 sessão · 30 questões'
  );
  assert.equal(
    cloudVersionSummaryText({ subjects: 0, topics: 0, sessions: 0, questions: 0 }),
    'Vazia: sem disciplinas'
  );
  assert.ok(CloudVersionsCard);
});

test('matriz pedagógica: disciplina sem estudo nem questões fica fora em vez de virar Vulnerabilidade Crítica', async () => {
  const { buildPedagogicalMatrixModel } =
    await import('../../src/domain/analytics/pedagogical-matrix.js');
  const model = buildPedagogicalMatrixModel({
    subjects: [
      {
        id: 'a',
        name: 'Português',
        mastery: 50,
        retention: 50,
        studyMinutes: 0,
        questionsResolved: 0,
      },
      {
        id: 'b',
        name: 'Matemática',
        mastery: 40,
        retention: 30,
        studyMinutes: 90,
        questionsResolved: 20,
      },
    ],
  });
  assert.equal(model.withoutEvidence, 1);
  assert.deepEqual(
    model.items.map(item => item.id),
    ['b']
  );
  assert.equal(model.quadrantCounts.critical, 1);
});
