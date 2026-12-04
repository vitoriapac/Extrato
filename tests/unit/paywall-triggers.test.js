import assert from 'node:assert/strict';
import test from 'node:test';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { guardEntitlementLimit } from '../../src/application/billing/paywall-triggers.js';
import { PaywallModal } from '../../src/ui/components/PaywallModal.js';
import { TelemetryConsentBanner } from '../../src/ui/components/TelemetryConsentBanner.js';

const emojiRegex = /\p{Extended_Pictographic}/u;

test('guardEntitlementLimit bloqueia limites do plano Free e libera em Pro ou Demo', () => {
  const dispatched = [];
  const target = {
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: event => {
      dispatched.push(event);
      return true;
    },
  };

  assert.equal(guardEntitlementLimit({ kind: 'subject', currentCount: 7, dispatchTarget: target }).allowed, true);
  assert.equal(guardEntitlementLimit({ kind: 'subject', currentCount: 8, dispatchTarget: target }).allowed, false);
  assert.equal(guardEntitlementLimit({ kind: 'exam', currentCount: 1, dispatchTarget: target }).allowed, false);
  assert.equal(guardEntitlementLimit({ kind: 'flashcard', currentCount: 30, dispatchTarget: target }).allowed, false);
  assert.equal(guardEntitlementLimit({ kind: 'what_if', dispatchTarget: target }).allowed, false);
  assert.equal(guardEntitlementLimit({ kind: 'pdf_export', dispatchTarget: target }).allowed, false);
  assert.equal(dispatched.length, 5);
  assert.equal(dispatched[0].type, 'extrato:open-paywall');

  // Demo mode e plano Pro ativo liberam tudo
  assert.equal(guardEntitlementLimit({ kind: 'subject', currentCount: 25, isDemoMode: true, dispatchTarget: target }).allowed, true);
  assert.equal(
    guardEntitlementLimit({
      kind: 'what_if',
      profile: { planTier: 'pro', subscriptionStatus: 'active', subscriptionPeriodEnd: null, paymentMethod: 'pix' },
      dispatchTarget: target,
    }).allowed,
    true
  );
});

test('PaywallModal renderiza PIX inline e pre-reserva sem emojis', () => {
  const html = renderToString(
    h(PaywallModal, {
      open: true,
      onClose: () => {},
      onSelectCheckout: () => {},
      errorMessage: 'Aguardando ativação da AbacatePay.',
      pixCheckoutData: {
        pixCopyPaste: '00020126580014BR.GOV.BCB.PIX',
        checkoutUrl: 'https://extratoestudos.com.br/pix/1',
      },
      defaultEmail: 'marina@exemplo.com',
      onJoinWaitlist: async () => ({ ok: true }),
    })
  );

  assert.match(html, /Pagamento PIX gerado/);
  assert.match(html, /Copiar código PIX/);
  assert.match(html, /Entrar na pré-reserva/);
  assert.equal(emojiRegex.test(html), false);
});

test('TelemetryConsentBanner renderiza sem erros e sem emojis', () => {
  const html = renderToString(h(TelemetryConsentBanner, { onConsentChange: () => {} }));
  assert.equal(emojiRegex.test(html), false);
});

test('guardEntitlementLimit — sem perfil explícito usa o plano em cache e o modo demonstração da sessão', () => {
  const target = new EventTarget();
  const previous = { local: globalThis.localStorage, session: globalThis.sessionStorage };
  const pro = { userId: 'u', email: 'a@b.c', role: 'user', planTier: 'pro', subscriptionStatus: 'active', subscriptionPeriodEnd: null, cachedAt: '' };
  try {
    globalThis.localStorage = /** @type {any} */ ({ getItem: key => (key === 'extrato_saas_clerk_profile_v1' ? JSON.stringify(pro) : null) });
    assert.equal(guardEntitlementLimit({ kind: 'pdf_export', dispatchTarget: target }).allowed, true);

    globalThis.localStorage = /** @type {any} */ ({ getItem: () => null });
    globalThis.sessionStorage = /** @type {any} */ ({ getItem: key => (key === 'bb-premium-mode' ? 'demo' : null) });
    assert.equal(guardEntitlementLimit({ kind: 'what_if', dispatchTarget: target }).allowed, true);
  } finally {
    globalThis.localStorage = previous.local;
    globalThis.sessionStorage = previous.session;
  }
});
