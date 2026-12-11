import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateAdminKpis } from '../../src/domain/admin/admin-metrics.js';

const NOW = Date.parse('2026-12-15T15:00:00Z');
const DAY = 86_400_000;
const iso = offsetDays => new Date(NOW + offsetDays * DAY).toISOString();

/** @returns {any} */
function profile(id, overrides = {}) {
  return {
    id,
    clerkUserId: '',
    email: `${id}@x.com`,
    displayName: id,
    avatarUrl: null,
    planTier: 'pro',
    subscriptionStatus: 'active',
    paymentMethod: 'pix',
    cardBrand: null,
    cardLast4: null,
    subscriptionPeriodEnd: iso(20),
    cancelAtPeriodEnd: false,
    role: 'student',
    createdAt: iso(-100),
    lastSyncedAt: null,
    storageUsageKb: 0,
    ...overrides,
  };
}

/** @returns {any} */
function order(id, userId, overrides = {}) {
  return {
    id,
    userId,
    customerEmail: '',
    planId: 'pro_monthly',
    amountCents: 1990,
    feeCents: 80,
    netAmountCents: 1910,
    paymentMethod: 'pix',
    status: 'PAID',
    installments: 1,
    cardBrand: null,
    cardLast4: null,
    createdAt: iso(-5),
    settledAt: iso(-5),
    ...overrides,
  };
}

test('receita: MRR pelo plano pago, teste grátis fora, carência e recebido por mês', () => {
  const profiles = [
    profile('mensal'),
    // Anual com vencimento perto: o plano do pedido manda, não a distância do vencimento.
    profile('anual', { subscriptionPeriodEnd: iso(10) }),
    profile('teste', { subscriptionStatus: 'trialing', subscriptionPeriodEnd: iso(3) }),
    profile('carencia', { subscriptionPeriodEnd: iso(-1) }),
    profile('vencido', { subscriptionPeriodEnd: iso(-10) }),
    profile('gratis', {
      planTier: 'free',
      subscriptionStatus: 'inactive',
      subscriptionPeriodEnd: null,
    }),
  ];
  const orders = [
    order('o1', 'mensal'),
    order('o0', 'mensal', { createdAt: iso(-40), settledAt: iso(-40) }),
    order('o2', 'anual', {
      planId: 'pro_annual',
      amountCents: 17880,
      feeCents: 80,
      createdAt: iso(-20),
      settledAt: iso(-20),
    }),
    order('o3', 'carencia', { createdAt: iso(-31), settledAt: iso(-31) }),
    order('o4', 'gratis', { status: 'REFUNDED', createdAt: iso(-3), settledAt: iso(-3) }),
    order('o5', 'gratis', { status: 'PENDING' }),
  ];
  const kpis = calculateAdminKpis(profiles, orders, NOW);

  assert.equal(kpis.mrrCents, 1990 + 1490 + 1990);
  assert.equal(kpis.monthlySubscribers, 2);
  assert.equal(kpis.annualSubscribers, 1);
  assert.equal(kpis.trialsActive, 1);
  assert.equal(kpis.inGracePeriod, 1);
  // 'mensal' já pagava antes; só 'anual' estreou nos últimos 30 dias.
  assert.equal(kpis.newSubscriptions30d, 1);
  assert.equal(kpis.refunds30d, 1);
  // Dezembro: o1 (dia 10); novembro: o0 (05/11), o2 (25/11) e o3 (14/11).
  assert.equal(kpis.receivedThisMonthCents, 1990);
  assert.equal(kpis.receivedThisMonthNetCents, 1910);
  assert.equal(kpis.receivedLastMonthCents, 1990 + 17880 + 1990);
  assert.equal(kpis.receivedLastMonthNetCents, 1910 + 17800 + 1910);
});

test('painel admin: normaliza linhas do banco (snake_case) e calcula a receita', async () => {
  const { normalizeAdminDashboardPayload } =
    await import('../../src/application/admin/admin-service.js');
  const { profiles, orders, auditLogs } = normalizeAdminDashboardPayload({
    profiles: [
      {
        id: 'p1',
        email: 'a@x.com',
        display_name: 'Ana',
        plan_tier: 'pro',
        subscription_status: 'active',
        payment_method: 'pix',
        subscription_period_end: iso(20),
        role: 'user',
        created_at: iso(-50),
      },
    ],
    orders: [
      {
        id: 'o1',
        user_id: 'p1',
        plan_id: 'pro_annual',
        amount_cents: 17880,
        fee_cents: null,
        payment_method: 'pix',
        status: 'PAID',
        created_at: iso(-2),
        paid_at: iso(-2),
      },
    ],
    auditLogs: [
      {
        id: 'l1',
        admin_user_id: 'adm',
        target_user_id: 'p1',
        action: 'x',
        reason: 'y',
        created_at: iso(-1),
      },
    ],
    lastSyncedAt: { p1: iso(-1) },
  });
  assert.equal(profiles[0].planTier, 'pro');
  assert.equal(profiles[0].role, 'student');
  assert.equal(profiles[0].lastSyncedAt, iso(-1));
  assert.equal(orders[0].customerEmail, 'a@x.com');
  assert.equal(orders[0].feeCents, 80);
  assert.equal(orders[0].netAmountCents, 17800);
  assert.equal(orders[0].settledAt, iso(-2));
  assert.equal(auditLogs[0].adminUserId, 'adm');
  const kpis = calculateAdminKpis(profiles, orders, NOW);
  assert.equal(kpis.mrrCents, 1490);
  assert.equal(kpis.annualSubscribers, 1);
  assert.equal(kpis.semiannualSubscribers, 0);
  assert.equal(kpis.activePast7DaysCount, 1);
});

test('receita: plano semestral entra no MRR como R$ 16,65/mês e conta semiannualSubscribers', () => {
  const profiles = [profile('semestral')];
  const orders = [
    order('o_sem', 'semestral', {
      planId: 'pro_semiannual',
      amountCents: 7992,
      feeCents: 80,
      couponCode: 'RET20TEST',
      discountCents: 1998,
    }),
  ];
  const kpis = calculateAdminKpis(profiles, orders, NOW);
  assert.equal(kpis.mrrCents, 1665);
  assert.equal(kpis.semiannualSubscribers, 1);
  assert.equal(kpis.annualSubscribers, 0);
  assert.equal(kpis.monthlySubscribers, 0);
  assert.equal(kpis.couponRedemptions, 1);
});
