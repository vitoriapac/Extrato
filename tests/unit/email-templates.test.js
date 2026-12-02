import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCardPaymentFailedEmail,
  buildLgpdAccountDeletedEmail,
  buildPixExpiringReminderEmail,
  buildPixPendingRecoveryEmail,
  buildProActivatedReceiptEmail,
  buildSubscriptionCanceledOrRefundedEmail,
  buildWeeklyStudyDigestEmail,
  buildWelcomeOnboardingEmail,
} from '../../src/domain/notifications/email-templates.js';

const emojiRegex = /\p{Extended_Pictographic}/u;

test('templates de e-mail transacionais geram assunto, texto e HTML escapado sem emojis', () => {
  const templates = [
    buildWelcomeOnboardingEmail({ recipientName: 'Marina <script>alert(1)</script>' }),
    buildPixPendingRecoveryEmail({
      recipientName: 'Marina',
      planLabel: 'Pro Mensal',
      amountFormatted: 'R$ 19,90',
      pixCopyPaste: '00020126580014BR.GOV.BCB.PIX',
      checkoutUrl: 'https://extratoestudos.com.br/pix/123',
    }),
    buildProActivatedReceiptEmail({
      recipientName: 'Marina',
      planLabel: 'Pro Anual',
      paymentMethodLabel: 'PIX',
      amountFormatted: 'R$ 178,80',
      periodEndFormatted: '02/12/2027',
      termsVersion: 'v2026-11-v1',
    }),
    buildPixExpiringReminderEmail({
      recipientName: 'Marina',
      daysRemaining: 7,
      periodEndFormatted: '09/12/2026',
    }),
    buildCardPaymentFailedEmail({
      recipientName: 'Marina',
      cardLast4: '4242',
    }),
    buildSubscriptionCanceledOrRefundedEmail({
      recipientName: 'Marina',
      kind: 'refunded',
      amountFormatted: 'R$ 19,90',
    }),
    buildWeeklyStudyDigestEmail({
      recipientName: 'Marina',
      weekLabel: '25/11 a 01/12',
      hoursStudiedFormatted: '14h 30m',
      weeklyGoalFormatted: '16h 00m',
      questionsSolved: 210,
      accuracyPct: 78,
      pendingReviewsCount: 12,
    }),
    buildLgpdAccountDeletedEmail({
      recipientEmail: 'marina@exemplo.com',
      deletedAtFormatted: '02/12/2026 18:20',
    }),
  ];

  assert.equal(templates.length, 8);
  for (const tpl of templates) {
    assert.ok(tpl.subject.length > 10);
    assert.ok(tpl.text.length > 40);
    assert.match(tpl.html, /<!doctype html>/i);
    assert.equal(emojiRegex.test(tpl.subject), false);
    assert.equal(emojiRegex.test(tpl.text), false);
    assert.equal(emojiRegex.test(tpl.html), false);
  }

  // Garante escape de XSS no primeiro template
  assert.equal(templates[0].html.includes('<script>alert(1)</script>'), false);
  assert.ok(templates[0].html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  // Garante menção ao Art. 49 CDC no recibo Pro
  assert.match(templates[2].text, /Art\. 49 do CDC/);
});
