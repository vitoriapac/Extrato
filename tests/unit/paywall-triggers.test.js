import assert from 'node:assert/strict';
import test from 'node:test';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import {
  catalogSubjectsBeyondLimit,
  guardEntitlementLimit,
} from '../../src/application/billing/paywall-triggers.js';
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

  assert.equal(
    guardEntitlementLimit({ kind: 'subject', currentCount: 7, dispatchTarget: target }).allowed,
    true
  );
  assert.equal(
    guardEntitlementLimit({ kind: 'subject', currentCount: 8, dispatchTarget: target }).allowed,
    false
  );
  assert.equal(
    guardEntitlementLimit({ kind: 'exam', currentCount: 1, dispatchTarget: target }).allowed,
    false
  );
  assert.equal(
    guardEntitlementLimit({ kind: 'flashcard', currentCount: 30, dispatchTarget: target }).allowed,
    false
  );
  assert.equal(guardEntitlementLimit({ kind: 'what_if', dispatchTarget: target }).allowed, false);
  assert.equal(
    guardEntitlementLimit({ kind: 'pdf_export', dispatchTarget: target }).allowed,
    false
  );
  assert.equal(dispatched.length, 5);
  assert.equal(dispatched[0].type, 'extrato:open-paywall');

  // Demo mode e plano Pro ativo liberam tudo
  assert.equal(
    guardEntitlementLimit({
      kind: 'subject',
      currentCount: 25,
      isDemoMode: true,
      dispatchTarget: target,
    }).allowed,
    true
  );
  assert.equal(
    guardEntitlementLimit({
      kind: 'what_if',
      profile: {
        planTier: 'pro',
        subscriptionStatus: 'active',
        subscriptionPeriodEnd: null,
        paymentMethod: 'pix',
      },
      dispatchTarget: target,
    }).allowed,
    true
  );
});

test('PaywallModal renderiza PIX inline sem emojis e, com vendas abertas, sem lista de espera', () => {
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
  assert.doesNotMatch(html, /Avise-me quando o Pro abrir/);
  assert.match(html, /Assinar por/);
  assert.equal(emojiRegex.test(html), false);
});

test('PaywallModal com vendas fechadas: sem botão de cobrança, só o aviso de abertura', () => {
  const html = renderToString(
    h(PaywallModal, {
      open: true,
      onClose: () => {},
      onSelectCheckout: () => {},
      onJoinWaitlist: async () => ({ ok: true }),
      salesOpen: false,
    })
  );
  assert.match(html, /Avise-me quando o Pro abrir/);
  assert.doesNotMatch(html, /Assinar por/);
  assert.doesNotMatch(html, /Liberação instantânea no PIX/);
});

test('TelemetryConsentBanner renderiza sem erros e sem emojis', () => {
  const html = renderToString(h(TelemetryConsentBanner, { onConsentChange: () => {} }));
  assert.equal(emojiRegex.test(html), false);
});

test('guardEntitlementLimit — sem perfil explícito usa o plano em cache e o modo demonstração da sessão', () => {
  const target = new EventTarget();
  const previous = { local: globalThis.localStorage, session: globalThis.sessionStorage };
  const pro = {
    userId: 'u',
    email: 'a@b.c',
    role: 'user',
    planTier: 'pro',
    subscriptionStatus: 'active',
    subscriptionPeriodEnd: null,
    cachedAt: '',
  };
  try {
    globalThis.localStorage = /** @type {any} */ ({
      getItem: key => (key === 'extrato_saas_clerk_profile_v1' ? JSON.stringify(pro) : null),
    });
    assert.equal(
      guardEntitlementLimit({ kind: 'pdf_export', dispatchTarget: target }).allowed,
      true
    );

    globalThis.localStorage = /** @type {any} */ ({ getItem: () => null });
    globalThis.sessionStorage = /** @type {any} */ ({
      getItem: key => (key === 'bb-premium-mode' ? 'demo' : null),
    });
    assert.equal(guardEntitlementLimit({ kind: 'what_if', dispatchTarget: target }).allowed, true);
  } finally {
    globalThis.localStorage = previous.local;
    globalThis.sessionStorage = previous.session;
  }
});

test('isEntitlementAllowed só verifica; o texto da 9ª disciplina explica o que muda com o Pro', async () => {
  const { isEntitlementAllowed, subjectGateCopy } =
    await import('../../src/application/billing/paywall-triggers.js');
  const dispatched = [];
  const previous = globalThis.document;
  globalThis.document = /** @type {any} */ ({ dispatchEvent: e => dispatched.push(e) });
  try {
    assert.equal(
      isEntitlementAllowed({ kind: 'what_if', profile: null, isDemoMode: false }),
      false
    );
    assert.equal(
      isEntitlementAllowed({ kind: 'subject', currentCount: 7, profile: null, isDemoMode: false }),
      true
    );
    assert.equal(dispatched.length, 0, 'não abre o paywall');
  } finally {
    globalThis.document = previous;
  }

  const copy = subjectGateCopy(8);
  assert.equal(copy.title, 'Sua 9ª disciplina entra com o Pro');
  assert.match(copy.description, /até 8 disciplinas/);
  assert.match(copy.description, /continuam como estão/);
  assert.equal(subjectGateCopy(12).title, 'Sua 13ª disciplina entra com o Pro');

  const target = {
    dispatchEvent: e => {
      dispatched.push(e);
      return true;
    },
  };
  const result = guardEntitlementLimit({
    kind: 'subject',
    currentCount: 8,
    profile: null,
    isDemoMode: false,
    dispatchTarget: /** @type {any} */ (target),
  });
  assert.equal(result.featureTitle, 'Sua 9ª disciplina entra com o Pro');
  assert.equal(dispatched[0].detail.featureTitle, 'Sua 9ª disciplina entra com o Pro');
});

test('PaywallModal — três ganhos concretos com os limites reais, sem "ilimitado" e com o nome Gratuito', () => {
  const html = renderToString(
    h(PaywallModal, { open: true, onClose: () => {}, onSelectCheckout: () => {} })
  );
  assert.match(html, /Estude em dois aparelhos/);
  assert.match(html, /Cubra um edital maior/);
  assert.match(html, /Entenda onde melhorar/);
  assert.match(html, /Até 100 disciplinas, 10 concursos e 5\.000 flashcards/);
  assert.doesNotMatch(html, /ilimitad/i);
  assert.doesNotMatch(html, /\bFree\b/);
});

test('CheckoutReturnNotice — confirmando, Pro ativado e sem confirmação com "Gerar novo PIX"', async () => {
  const { CheckoutReturnNotice } = await import('../../src/ui/components/SaaSAccountIsland.js');
  const render = state =>
    renderToString(h(CheckoutReturnNotice, { state, onClose: () => {}, onRetry: () => {} }));
  const confirming = render('confirming');
  assert.match(confirming, /Confirmando seu pagamento/);
  assert.doesNotMatch(confirming, /Fechar/);
  assert.match(render('activated'), /Pro ativado/);
  const pending = render('pending');
  assert.match(pending, /Ainda não recebemos a confirmação/);
  assert.match(pending, /Gerar novo PIX/);
});

test('catalogSubjectsBeyondLimit: ficam as de maior peso na prova, o resto sai na ordem do edital', () => {
  const subject = (id, expectedQuestions, questionWeight = 1) => ({
    id,
    name: id,
    examMetrics: { src: { expectedQuestions, questionWeight } },
  });
  const subjects = [
    subject('portugues', 10),
    subject('ingles', 5),
    subject('parte-de-outra', null),
    subject('vendas', 15),
    subject('matematica', 5, 1.5),
  ];
  assert.deepEqual(catalogSubjectsBeyondLimit(subjects, 5), []);
  assert.deepEqual(
    catalogSubjectsBeyondLimit(subjects, 3).map(s => s.id),
    ['ingles', 'parte-de-outra']
  );
  assert.deepEqual(catalogSubjectsBeyondLimit(subjects, 0).length, 5);
  assert.deepEqual(catalogSubjectsBeyondLimit(subjects, -2).length, 5);
});
