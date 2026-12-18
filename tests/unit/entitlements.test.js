import test from 'node:test';
import assert from 'node:assert/strict';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import {
  ANNUAL_SAVINGS_FORMATTED,
  SEMIANNUAL_SAVINGS_FORMATTED,
  billingCycleParam,
  parseBillingCycle,
  planIdForCycle,
  CARD_PAYMENTS_ENABLED,
  FREE_TIER_LIMITS,
  PRICING_PLANS,
  calculateCardInstallments,
  checkSubjectLimit,
  checkExamLimit,
  checkFlashcardLimit,
  partitionOnboardingSubjectsByEntitlement,
  resolveEntitlements,
} from '../../src/domain/billing/entitlements.js';
import { createSaaSAuthService } from '../../src/auth/saas-auth-service.js';
import { PaywallModal } from '../../src/ui/components/PaywallModal.js';
import { AuthAccountModal } from '../../src/ui/components/AuthAccountModal.js';
import { SalesLandingPage } from '../../src/ui/components/SalesLandingPage.js';

test('resolveEntitlements — perfil nulo ou ausente retorna tier free com limites calibrados (8 disciplinas, 1 concurso, 30 flashcards)', () => {
  const result = resolveEntitlements(null);
  assert.equal(result.tier, 'free');
  assert.equal(result.isDemoBypass, false);
  assert.equal(result.canCloudSync, false);
  assert.equal(result.canUseWhatIfSimulator, false);
  assert.equal(result.canUseBancaAnalysis, false);
  assert.equal(result.canParsePdfSyllabus, false);
  assert.equal(result.canImportCsvQuestions, false);
  assert.equal(result.canUseFocusEnergyAnalytics, false);
  assert.equal(result.canExportStrategicPdf, false);
  assert.equal(result.canUseAutoStudyCycle, true);
  assert.equal(result.canUseErrorNotebook, true);
  assert.equal(result.canImportFlashcards, false);
  assert.equal(result.canUseErrorNotebookAnalytics, false);
  assert.equal(result.canUseOfficialExamCatalog, true);
  assert.equal(result.maxActiveSubjects, FREE_TIER_LIMITS.maxActiveSubjects);
  assert.equal(result.maxActiveSubjects, 8);
  assert.equal(result.maxActiveExams, 1);
  assert.equal(result.maxErrorFlashcards, 30);
  assert.equal(result.isMentor, false);
});

test('resolveEntitlements — modo demonstração (isDemoMode: true) libera degustação analítica mantendo canCloudSync falso', () => {
  const result = resolveEntitlements(null, Date.now(), { isDemoMode: true });
  assert.equal(result.tier, 'free');
  assert.equal(result.isDemoBypass, true);
  assert.equal(result.canCloudSync, false);
  assert.equal(result.canUseWhatIfSimulator, true);
  assert.equal(result.canUseBancaAnalysis, true);
  assert.equal(result.canParsePdfSyllabus, true);
  assert.equal(result.canImportCsvQuestions, true);
  assert.equal(result.canUseFocusEnergyAnalytics, true);
  assert.equal(result.canExportStrategicPdf, true);
  assert.equal(result.canImportFlashcards, true);
  assert.equal(result.canUseErrorNotebookAnalytics, true);
  assert.equal(result.maxActiveSubjects, 100);
});

test('resolveEntitlements — assinatura pro ativa libera cloud sync, ferramentas avançadas e limites expandidos', () => {
  const futureDate = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
  const result = resolveEntitlements({
    planTier: 'pro',
    subscriptionStatus: 'active',
    subscriptionPeriodEnd: futureDate,
  });

  assert.equal(result.tier, 'pro');
  assert.equal(result.canCloudSync, true);
  assert.equal(result.canUseWhatIfSimulator, true);
  assert.equal(result.canUseBancaAnalysis, true);
  assert.equal(result.canParsePdfSyllabus, true);
  assert.equal(result.canImportCsvQuestions, true);
  assert.equal(result.canUseFocusEnergyAnalytics, true);
  assert.equal(result.canExportStrategicPdf, true);
  assert.equal(result.canImportFlashcards, true);
  assert.equal(result.canUseErrorNotebookAnalytics, true);
  assert.equal(result.maxActiveSubjects, 100);
  assert.equal(result.maxActiveExams, 10);
  assert.equal(result.maxErrorFlashcards, 5000);
  assert.equal(result.isMentor, false);
});

test('resolveEntitlements — assinatura expirada ou cancelada faz fallback seguro para free', () => {
  const pastDate = new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString();
  const result = resolveEntitlements({
    planTier: 'pro',
    subscriptionStatus: 'past_due',
    subscriptionPeriodEnd: pastDate,
  });

  assert.equal(result.tier, 'free');
  assert.equal(result.isInGracePeriod, false);
  assert.equal(result.canCloudSync, false);
  assert.equal(result.canUseWhatIfSimulator, false);
  assert.equal(result.canUseBancaAnalysis, false);
  assert.equal(result.maxActiveSubjects, 8);
});

test('resolveEntitlements — past_due dentro da tolerância de 3 dias concede grace period com Pro ativo', () => {
  // Venceu há 1 dia (dentro dos 3 dias de tolerância)
  const oneDayAgo = new Date(Date.now() - 1 * 24 * 3600 * 1000).toISOString();
  const result = resolveEntitlements({
    planTier: 'pro',
    subscriptionStatus: 'past_due',
    subscriptionPeriodEnd: oneDayAgo,
  });

  assert.equal(result.tier, 'pro');
  assert.equal(result.isInGracePeriod, true);
  assert.equal(result.canCloudSync, true);
  assert.equal(result.canUseWhatIfSimulator, true);
  assert.equal(result.canUseBancaAnalysis, true);
  assert.equal(result.maxActiveSubjects, 100);
});

test('resolveEntitlements — tier mentor ativa flag isMentor', () => {
  const result = resolveEntitlements({
    planTier: 'mentor',
    subscriptionStatus: 'active',
  });

  assert.equal(result.tier, 'mentor');
  assert.equal(result.isMentor, true);
  assert.equal(result.canCloudSync, true);
});

test('PRICING_PLANS — expõe ofertas Mensal (R$ 19,90) e Anual (R$ 14,90/mês — R$ 178,80/ano)', () => {
  assert.equal(PRICING_PLANS.monthly.priceCents, 1990);
  assert.equal(PRICING_PLANS.monthly.priceFormatted, 'R$ 19,90');
  assert.equal(PRICING_PLANS.annual.priceCents, 17880);
  assert.equal(PRICING_PLANS.annual.monthlyEquivalentCents, 1490);
  assert.equal(PRICING_PLANS.annual.monthlyEquivalentFormatted, 'R$ 14,90');
  assert.equal(PRICING_PLANS.annual.savingsPercent, 25);
  assert.equal(PRICING_PLANS.annual.isRecommended, true);
});

test('partitionOnboardingSubjectsByEntitlement — seleciona as 8 disciplinas de maior peso no Free e libera todas no Pro', () => {
  const catalogSubjects = Array.from({ length: 12 }, (_, idx) => ({
    id: `sub-${idx + 1}`,
    name: `Disciplina ${idx + 1}`,
    weight: (idx + 1) * 10,
  }));

  const freeEntitlements = resolveEntitlements(null);
  const freePartition = partitionOnboardingSubjectsByEntitlement(catalogSubjects, freeEntitlements);
  assert.equal(freePartition.unlockedSubjects.length, 8);
  assert.equal(freePartition.lockedCount, 4);
  assert.equal(freePartition.requiresUpgradeForFullCatalog, true);
  // As 4 de menor peso (10, 20, 30, 40) devem ficar bloqueadas
  assert.deepEqual(
    freePartition.lockedSubjects.map(s => s.weight),
    [10, 20, 30, 40]
  );

  const proEntitlements = resolveEntitlements({ planTier: 'pro', subscriptionStatus: 'active' });
  const proPartition = partitionOnboardingSubjectsByEntitlement(catalogSubjects, proEntitlements);
  assert.equal(proPartition.unlockedSubjects.length, 12);
  assert.equal(proPartition.lockedCount, 0);
  assert.equal(proPartition.requiresUpgradeForFullCatalog, false);
});

test('createSaaSAuthService — valida Magic Link, gera URL Google OAuth e dispara checkout PIX AbacatePay', async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, init });
    if (String(url).includes('/auth/v1/otp')) {
      return { ok: true, status: 200, json: async () => ({}) };
    }
    if (String(url).includes('/functions/v1/abacatepay-checkout')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          billingId: 'bill_123',
          checkoutUrl: 'https://abacatepay.com/pay/bill_123',
        }),
      };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  const authService = createSaaSAuthService({
    config: {
      supabaseUrl: 'https://exemplo.supabase.co',
      supabaseAnonKey: 'anon-key-123',
      redirectTo: 'https://app.extratodeestudos.com.br',
    },
    fetchImpl: fakeFetch,
  });

  const invalidEmail = await authService.requestMagicLink('invalido');
  assert.equal(invalidEmail.success, false);

  const validEmail = await authService.requestMagicLink('estudante@exemplo.com');
  assert.equal(validEmail.success, true);

  const googleUrl = authService.getGoogleOAuthUrl();
  assert.ok(googleUrl.includes('provider=google'));

  // Sem sessão não envia a chave pública como se fosse o usuário (o servidor responderia 401).
  const anonymous = await authService.createAbacatePayCheckout({
    cycle: 'annual',
  });
  assert.equal(anonymous.success, false);
  assert.equal(calls.length, 1);

  const checkout = await authService.createAbacatePayCheckout({
    cycle: 'annual',
    accessToken: 'clerk_token',
  });
  assert.equal(checkout.success, true);
  assert.equal(checkout.billingId, 'bill_123');
  assert.equal(checkout.checkoutUrl, 'https://abacatepay.com/pay/bill_123');
  assert.equal(calls.length, 2);
  assert.equal(calls[1].init.headers.Authorization, 'Bearer clerk_token');
});

test('PaywallModal e AuthAccountModal — renderizam sem emojis e com preços/limites corretos', () => {
  const paywallHtml = renderToString(
    h(PaywallModal, {
      open: true,
      onClose: () => {},
      featureTitle: 'Simulador de Cenários E se?',
      onSelectCheckout: () => {},
    })
  );

  assert.ok(paywallHtml.includes('Extrato de Estudos Pro'));
  assert.ok(!paywallHtml.includes('StudyTrack'));
  assert.ok(paywallHtml.includes('R$ 14,90'));
  assert.ok(paywallHtml.includes('R$ 178,80'));
  assert.ok(paywallHtml.includes('R$ 19,90'));
  assert.ok(paywallHtml.includes('AbacatePay'));
  assert.ok(!/\p{Extended_Pictographic}/u.test(paywallHtml));

  const authHtml = renderToString(
    h(AuthAccountModal, {
      open: true,
      onClose: () => {},
      onRequestMagicLink: async () => ({ success: true }),
    })
  );

  assert.ok(authHtml.includes('Receber link de acesso'));
  assert.ok(!/\p{Extended_Pictographic}/u.test(authHtml));

  const landingHtml = renderToString(
    h(SalesLandingPage, {
      onStartFreeApp: () => {},
      onStartLiveDemo: () => {},
      onSelectProPlan: () => {},
    })
  );

  assert.ok(landingHtml.includes('Extrato de Estudos'));
  assert.ok(!landingHtml.includes('StudyTrack'));
  assert.ok(landingHtml.includes('Saiba o que estudar hoje'));
  assert.ok(landingHtml.includes('R$ 14,90'));
  assert.ok(landingHtml.includes('R$ 19,90'));
  assert.ok(landingHtml.includes('chart-ring'));
  assert.ok(landingHtml.includes('chart-sparkline'));
  assert.ok(!landingHtml.includes('DISC-01'));
  assert.ok(!landingHtml.includes('MOTOR 01'));
  assert.ok(!/\p{Extended_Pictographic}/u.test(landingHtml));
});

test('calculateCardInstallments e limit checks — valida parcelamento e regras de barreira', () => {
  const installments = calculateCardInstallments(17880, 12);
  assert.equal(installments.length, 12);
  assert.equal(installments[0].installments, 1);
  assert.equal(installments[0].installmentFormatted, 'R$ 178,80');
  assert.equal(installments[11].installments, 12);
  assert.equal(installments[11].installmentFormatted, 'R$ 14,90');

  const freeEntitlements = resolveEntitlements(null);
  const subjectCheckFree = checkSubjectLimit(7, freeEntitlements);
  assert.equal(subjectCheckFree.allowed, true);
  assert.equal(subjectCheckFree.remaining, 1);

  const subjectCheckLimitReached = checkSubjectLimit(8, freeEntitlements);
  assert.equal(subjectCheckLimitReached.allowed, false);
  assert.equal(subjectCheckLimitReached.remaining, 0);

  const examCheck = checkExamLimit(1, freeEntitlements);
  assert.equal(examCheck.allowed, false);

  const flashcardCheck = checkFlashcardLimit(30, freeEntitlements);
  assert.equal(flashcardCheck.allowed, false);

  // PaywallModal com Cartão de Crédito
  const paywallCardHtml = renderToString(
    h(PaywallModal, {
      open: true,
      onClose: () => {},
      featureTitle: 'Importador de Edital em PDF',
      defaultCycle: 'annual',
      defaultPaymentMethod: 'card',
      onSelectCheckout: () => {},
    })
  );

  assert.ok(paywallCardHtml.includes('PIX Instantâneo'));
  // Com o cartão desligado (CARD_PAYMENTS_ENABLED), o teste só-PIX abaixo cobre o paywall.
  if (CARD_PAYMENTS_ENABLED) {
    assert.ok(paywallCardHtml.includes('Cartão de Crédito'));
    assert.ok(paywallCardHtml.includes('cardInstallmentsSelect'));
    assert.ok(paywallCardHtml.includes('12x de R$ 14,90 sem juros'));
  }
  assert.ok(!/\p{Extended_Pictographic}/u.test(paywallCardHtml));
});

test('AuthAccountModal — autoatendimento de assinatura com cartão e grace period', () => {
  let changeMethodClicked = false;
  let cancelAutoRenewClicked = false;

  const authAccountHtml = renderToString(
    h(AuthAccountModal, {
      open: true,
      onClose: () => {},
      userEmail: 'assinante.pro@exemplo.com.br',
      displayName: 'Vitória Pac',
      planTier: 'pro',
      paymentMethod: 'card',
      cardBrand: 'visa',
      cardLast4: '4242',
      autoRenew: true,
      isInGracePeriod: true,
      subscriptionPeriodEnd: '2026-12-15T00:00:00Z',
      onRequestMagicLink: async () => ({ success: true }),
      onChangePaymentMethod: () => {
        changeMethodClicked = true;
      },
      onCancelAutoRenew: () => {
        cancelAutoRenewClicked = true;
      },
    })
  );

  assert.ok(authAccountHtml.includes('Período de tolerância ativo'));
  assert.ok(authAccountHtml.includes('Regularizar pagamento agora'));
  assert.ok(authAccountHtml.includes('Cartão de Crédito VISA (final •••• 4242)'));
  assert.ok(authAccountHtml.includes('Renovação automática ativa'));
  assert.ok(authAccountHtml.includes('Trocar método'));
  assert.ok(authAccountHtml.includes('Cancelar renovação'));
  assert.ok(!/\p{Extended_Pictographic}/u.test(authAccountHtml));
});

test('Cartão desligado (conta AbacatePay só PIX): paywall e catálogo oferecem só PIX', async () => {
  const { CARD_PAYMENTS_ENABLED, PRICING_PLANS: plans } =
    await import('../../src/domain/billing/entitlements.ts');
  if (CARD_PAYMENTS_ENABLED) return;
  for (const plan of Object.values(plans)) {
    assert.deepEqual([...plan.availablePaymentMethods], ['pix']);
    assert.doesNotMatch(plan.billingNotice, /Cart[aã]o|12x/i);
  }
  const html = renderToString(
    h(PaywallModal, {
      open: true,
      onClose: () => {},
      defaultPaymentMethod: 'card',
      onSelectCheckout: () => {},
    })
  );
  assert.ok(html.includes('PIX Instantâneo'));
  assert.ok(!html.includes('Cartão de Crédito'));
  assert.ok(!html.includes('cardInstallmentsSelect'));
  assert.match(html, /no PIX/);
});

test('teste grátis: startProTrial liga o trialing no cache e trata o segundo uso; paywall oferece o botão', async () => {
  const storage = new Map();
  const fakeStorage = /** @type {any} */ ({
    getItem: k => storage.get(k) ?? null,
    setItem: (k, v) => storage.set(k, v),
    removeItem: k => storage.delete(k),
  });
  /** @type {any} */
  let reply = {
    ok: true,
    status: 200,
    json: async () => ({
      planTier: 'pro',
      subscriptionStatus: 'trialing',
      subscriptionPeriodEnd: '2026-12-12T00:00:00Z',
    }),
  };
  const calls = [];
  const fakeClerk = /** @type {any} */ ({ session: { getToken: async () => 'tok' } });
  const authService = createSaaSAuthService({
    config: { supabaseUrl: 'https://exemplo.supabase.co', supabaseAnonKey: 'anon' },
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return reply;
    },
    storage: fakeStorage,
    clerkClient: fakeClerk,
  });
  authService.setCachedProfile({
    userId: 'u1',
    email: 'a@b.c',
    role: 'user',
    planTier: 'free',
    subscriptionStatus: 'inactive',
    cachedAt: '',
  });

  assert.deepEqual(await authService.startProTrial(), { ok: true });
  assert.ok(String(calls[0].url).endsWith('/rest/v1/rpc/start_pro_trial'));
  assert.equal(calls[0].init.headers.Authorization, 'Bearer tok');
  const cached = authService.getCachedProfile();
  assert.equal(cached?.subscriptionStatus, 'trialing');
  assert.equal(cached?.trialUsed, true);
  assert.equal(resolveEntitlements(cached, Date.parse('2026-12-10T00:00:00Z')).canCloudSync, true);
  assert.equal(resolveEntitlements(cached, Date.parse('2026-12-13T00:00:00Z')).canCloudSync, false);

  reply = { ok: false, status: 400, json: async () => ({ message: 'trial_already_used' }) };
  const again = await authService.startProTrial();
  assert.equal(again.ok, false);
  assert.equal(again.error, 'O teste grátis já foi usado nesta conta.');

  const withTrial = renderToString(
    h(PaywallModal, {
      open: true,
      onClose: () => {},
      onSelectCheckout: () => {},
      onStartTrial: async () => ({ ok: true }),
    })
  );
  assert.ok(withTrial.includes('Testar 7 dias grátis'));
  const noTrial = renderToString(
    h(PaywallModal, { open: true, onClose: () => {}, onSelectCheckout: () => {} })
  );
  assert.ok(!noTrial.includes('Testar 7 dias grátis'));
});

test('AuthAccountModal — Pro pago mostra "Pedir reembolso"; teste grátis e Free não', () => {
  const base = {
    open: true,
    onClose: () => {},
    userEmail: 'a@b.com',
    onRequestRefund: async () => ({ ok: true }),
  };
  const paid = renderToString(
    h(AuthAccountModal, { ...base, planTier: 'pro', paymentMethod: 'pix' })
  );
  assert.ok(paid.includes('Pedir reembolso'));
  assert.ok(paid.includes('Reembolso integral em até 7 dias após o pagamento.'));
  const trial = renderToString(h(AuthAccountModal, { ...base, planTier: 'pro', isTrial: true }));
  assert.ok(!trial.includes('Pedir reembolso'));
  const free = renderToString(h(AuthAccountModal, { ...base, planTier: 'free' }));
  assert.ok(!free.includes('Pedir reembolso'));
});

test('parseBillingCycle e billingCycleParam — ?ciclo= da landing chega ao paywall; valor estranho é ignorado', () => {
  assert.equal(parseBillingCycle('mensal'), 'monthly');
  assert.equal(parseBillingCycle('semestral'), 'semiannual');
  assert.equal(parseBillingCycle('semiannual'), 'semiannual');
  assert.equal(parseBillingCycle('anual'), 'annual');
  assert.equal(parseBillingCycle('monthly'), 'monthly');
  assert.equal(parseBillingCycle('semanal'), undefined);
  assert.equal(parseBillingCycle(null), undefined);
  assert.equal(parseBillingCycle(billingCycleParam('monthly')), 'monthly');
  assert.equal(parseBillingCycle(billingCycleParam('semiannual')), 'semiannual');
  assert.equal(parseBillingCycle(billingCycleParam('annual')), 'annual');
  assert.equal(planIdForCycle('monthly'), 'pro_monthly');
  assert.equal(planIdForCycle('semiannual'), 'pro_semiannual');
  assert.equal(planIdForCycle('annual'), 'pro_annual');
  assert.equal(SEMIANNUAL_SAVINGS_FORMATTED, 'R$ 19,50');
  assert.equal(ANNUAL_SAVINGS_FORMATTED, 'R$ 60,00');
});

test('PaywallModal — anual e semestral mostram o total à vista antes da equivalência mensal; ciclo inicial respeitado', () => {
  const annual = renderToString(
    h(PaywallModal, { open: true, onClose: () => {}, onSelectCheckout: () => {} })
  );
  const monthlyHint = CARD_PAYMENTS_ENABLED
    ? 'até 12x de R$ 14,90 no Cartão'
    : 'Equivale a R$ 14,90/mês';
  assert.ok(annual.includes(monthlyHint));
  assert.ok(annual.indexOf('R$ 178,80') < annual.indexOf(monthlyHint));
  assert.ok(annual.includes('à vista por 12 meses'));
  assert.ok(annual.includes('Assinar por R$ 178,80 no PIX'));
  assert.ok(annual.includes('Plano Pro Semestral'));
  assert.ok(annual.includes('R$ 99,90'));
  assert.ok(annual.includes('Reta Final · 6 meses'));
  const semiannual = renderToString(
    h(PaywallModal, {
      open: true,
      onClose: () => {},
      onSelectCheckout: () => {},
      defaultCycle: 'semiannual',
    })
  );
  assert.ok(semiannual.includes('Assinar por R$ 99,90 no PIX'));
  const monthly = renderToString(
    h(PaywallModal, {
      open: true,
      onClose: () => {},
      onSelectCheckout: () => {},
      defaultCycle: 'monthly',
    })
  );
  assert.ok(monthly.includes('Assinar por R$ 19,90 no PIX'));
});

test('PRICING_PLANS — selos e parcelas de anual (12x), semestral (6x) e mensal (1x)', () => {
  assert.equal(PRICING_PLANS.annual.badgeLabel, `Economize ${ANNUAL_SAVINGS_FORMATTED}`);
  assert.equal(PRICING_PLANS.semiannual.badgeLabel, 'Reta Final · 6 meses');
  assert.equal(PRICING_PLANS.semiannual.durationDays, 183);
  assert.equal(PRICING_PLANS.semiannual.maxCardInstallments, 6);
  assert.equal(PRICING_PLANS.semiannual.installments.length, 6);
  assert.equal(PRICING_PLANS.monthly.badgeLabel, undefined);
});

test('AuthAccountModal — renderiza pausa de renovação programada e oferta de autoatendimento no cartão', () => {
  const pausedHtml = renderToString(
    h(AuthAccountModal, {
      open: true,
      onClose: () => {},
      userEmail: 'assinante@exemplo.com.br',
      planTier: 'pro',
      paymentMethod: 'card',
      autoRenew: false,
      cancelAtPeriodEnd: true,
      subscriptionPausedUntil: '2027-01-05T00:00:00Z',
      subscriptionPeriodEnd: '2026-12-20T00:00:00Z',
      onChangePaymentMethod: () => {},
      onCancelAutoRenew: async () => ({ ok: true }),
      onPauseAutoRenew: async () => ({ ok: true }),
    })
  );
  assert.ok(pausedHtml.includes('Renovação pausada até'));
  assert.ok(pausedHtml.includes('Trocar método'));
  assert.ok(!/\p{Extended_Pictographic}/u.test(pausedHtml));
});
