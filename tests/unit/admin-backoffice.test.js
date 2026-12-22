import test from 'node:test';
import assert from 'node:assert/strict';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import {
  calculateNetRevenue,
  calculateAdminKpis,
  filterAdminUsers,
  detectRetentionRadar,
  formatCurrencyBRL,
  formatDateBR,
  FLAT_PIX_FEE_CENTS,
} from '../../src/domain/admin/admin-metrics.js';
import {
  fetchAdminDashboard,
  adminExtendUserSubscription,
  adminChangeUserRole,
  adminRefundOrder,
  adminRevokePro,
  adminEndpoint,
  resetAdminMockState,
  MOCK_ADMIN_PROFILES,
  MOCK_ADMIN_ORDERS,
} from '../../src/application/admin/admin-service.js';
import { AdminDashboardView } from '../../src/ui/views/AdminDashboardView.js';

test('calculateNetRevenue — desconta tarifa fixa de R$ 0,80 no PIX e percentual no Cartão', () => {
  // PIX: R$ 19,90 com tarifa de R$ 0,80
  const pix = calculateNetRevenue({
    amountCents: 1990,
    paymentMethod: 'pix',
  });
  assert.equal(pix.feeCents, FLAT_PIX_FEE_CENTS);
  assert.equal(pix.netAmountCents, 1910);

  // Cartão com fee explícito
  const cardCustom = calculateNetRevenue({
    amountCents: 17880,
    paymentMethod: 'card',
    feeCents: 753,
  });
  assert.equal(cardCustom.feeCents, 753);
  assert.equal(cardCustom.netAmountCents, 17127);

  // Cartão com estimativa automática
  const cardAuto = calculateNetRevenue({
    amountCents: 10000,
    paymentMethod: 'card',
  });
  assert.equal(cardAuto.feeCents, 439); // 3.99% de 10000 + 40 = 399 + 40 = 439
  assert.equal(cardAuto.netAmountCents, 9561);
});

test('calculateAdminKpis — consolida MRR, receita líquida, retenção D7 e contadores de plano', () => {
  const kpis = calculateAdminKpis(MOCK_ADMIN_PROFILES, MOCK_ADMIN_ORDERS);

  assert.equal(kpis.totalUsers, MOCK_ADMIN_PROFILES.length);
  assert.ok(kpis.proUsers >= 4);
  assert.equal(kpis.freeUsers, 1);
  assert.equal(kpis.adminUsers, 1);
  assert.equal(kpis.mentorUsers, 1);

  // MRR deve ser positivo somando os alunos Pro ativos
  assert.ok(kpis.mrrCents > 0);
  assert.ok(kpis.netRevenueCents > 0);
  assert.ok(kpis.grossRevenueCents >= kpis.netRevenueCents);

  // Retenção D7
  assert.ok(kpis.activePast7DaysCount > 0);
  assert.ok(kpis.activePast7DaysPercent > 0 && kpis.activePast7DaysPercent <= 100);

  // Radar
  assert.equal(kpis.cardPastDueCount, 1); // Rodrigo Santos está past_due
});

test('filterAdminUsers — filtra por termo de busca, papel e plano', () => {
  // Busca por nome
  const porNome = filterAdminUsers(MOCK_ADMIN_PROFILES, { query: 'marina' });
  assert.equal(porNome.length, 1);
  assert.equal(porNome[0].displayName, 'Marina Silva');

  // Busca insensível a acentuação
  const porAcento = filterAdminUsers(MOCK_ADMIN_PROFILES, { query: 'operacoes' });
  assert.equal(porAcento.length, 1);
  assert.equal(porAcento[0].role, 'admin');

  // Busca por cartão
  const porCartao = filterAdminUsers(MOCK_ADMIN_PROFILES, { query: '4242' });
  assert.equal(porCartao.length, 1);

  // Filtro por papel
  const mentores = filterAdminUsers(MOCK_ADMIN_PROFILES, { role: 'mentor' });
  assert.equal(mentores.length, 1);
  assert.equal(mentores[0].displayName, 'Prof. Lucas Mendes');

  // Filtro por plano
  const frees = filterAdminUsers(MOCK_ADMIN_PROFILES, { planTier: 'free' });
  assert.equal(frees.length, 1);
  assert.equal(frees[0].displayName, 'Ana Carolina Lima');
});

test('detectRetentionRadar — identifica inadimplência de cartão (past_due) e vencimentos PIX em 7 dias', () => {
  const radar = detectRetentionRadar(MOCK_ADMIN_PROFILES);

  // Rodrigo Santos está no past_due
  assert.equal(radar.pastDueCard.length, 1);
  assert.equal(radar.pastDueCard[0].id, 'usr_mock_002');

  // Camila Oliveira tem plano PIX com vencimento nos próximos 4 dias
  assert.equal(radar.expiringSoonPix.length, 1);
  assert.equal(radar.expiringSoonPix[0].id, 'usr_mock_003');
});

test('formatCurrencyBRL e formatDateBR — formatação civil determinística', () => {
  assert.equal(formatCurrencyBRL(0), 'R$\u00A00,00');
  assert.equal(formatCurrencyBRL(1990), 'R$\u00A019,90');
  assert.equal(formatCurrencyBRL(17880), 'R$\u00A0178,80');

  assert.equal(formatDateBR(null), '—');
  assert.equal(formatDateBR(''), '—');
  const formatted = formatDateBR('2026-11-08T15:30:00Z');
  assert.ok(formatted.includes('2026'));
  assert.ok(formatted.includes(':'));
});

test('adminExtendUserSubscription — estende dias Pro e registra log de auditoria obrigatório', async () => {
  resetAdminMockState();

  // Exige motivo
  await assert.rejects(
    async () => {
      await adminExtendUserSubscription('usr_mock_001', 7, '');
    },
    { message: /Motivo da concessão é obrigatório/ }
  );

  // Concessão com sucesso
  const result = await adminExtendUserSubscription(
    'usr_mock_001',
    14,
    'Extensão de teste de suporte'
  );
  assert.equal(result.success, true);
  assert.ok(result.newEnd);

  // Consulta dashboard para validar mutação e auditoria
  const dash = await fetchAdminDashboard();
  const user = dash.profiles.find(u => u.id === 'usr_mock_001');
  assert.ok(user);
  assert.equal(user.subscriptionPeriodEnd, result.newEnd);

  const log = dash.auditLogs[0];
  assert.equal(log.action, 'subscription_extended');
  assert.equal(log.targetUserId, 'usr_mock_001');
  assert.equal(log.reason, 'Extensão de teste de suporte');
});

test('adminChangeUserRole — altera papel de usuário e grava auditoria', async () => {
  resetAdminMockState();

  const res = await adminChangeUserRole('usr_mock_001', 'mentor', 'Promoção para mentor parceiro');
  assert.equal(res.success, true);

  const dash = await fetchAdminDashboard();
  const user = dash.profiles.find(u => u.id === 'usr_mock_001');
  assert.ok(user);
  assert.equal(user.role, 'mentor');

  const log = dash.auditLogs[0];
  assert.equal(log.action, 'role_changed');
  assert.equal(log.reason, 'Promoção para mentor parceiro');
});

test('adminRefundOrder — estorna pedido integralmente (CDC 7 dias) e revoga plano do aluno', async () => {
  resetAdminMockState();

  const res = await adminRefundOrder(
    'ord_mock_101',
    'Direito de arrependimento manifestado no 3º dia'
  );
  assert.equal(res.success, true);

  const dash = await fetchAdminDashboard();
  const order = dash.orders.find(o => o.id === 'ord_mock_101');
  assert.ok(order);
  assert.equal(order.status, 'REFUNDED');

  const user = dash.profiles.find(u => u.id === order.userId);
  assert.ok(user);
  assert.equal(user.planTier, 'free');
  assert.equal(user.subscriptionStatus, 'canceled');
});

test('adminRefundOrder — com a admin-api, grava pelo mark-refunded e repassa o erro sem recair na simulação', async () => {
  resetAdminMockState();
  const calls = [];
  const okFetch = async (url, init) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ ok: true, result: 'refunded' }), { status: 200 });
  };
  const res = await adminRefundOrder('ord_real_1', ' Estorno feito na AbacatePay ', {
    apiUrl: 'https://x.supabase.co/',
    authToken: 'tok',
    fetchImpl: okFetch,
  });
  assert.equal(res.success, true);
  assert.equal(calls[0].url, 'https://x.supabase.co/functions/v1/admin-api/mark-refunded');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer tok');
  assert.deepEqual(JSON.parse(calls[0].init.body), {
    orderId: 'ord_real_1',
    reason: 'Estorno feito na AbacatePay',
  });

  const failFetch = async () =>
    new Response(JSON.stringify({ error: 'Só um pedido pago pode ser marcado como estornado.' }), {
      status: 400,
    });
  await assert.rejects(
    adminRefundOrder('ord_mock_101', 'motivo', {
      apiUrl: 'https://x.supabase.co',
      authToken: 'tok',
      fetchImpl: failFetch,
    }),
    /Só um pedido pago/
  );
  const dash = await fetchAdminDashboard();
  assert.equal(dash.orders.find(o => o.id === 'ord_mock_101').status, 'PAID');
});

test('adminEndpoint — aceita a URL do Supabase ou a da função, sem duplicar o caminho', () => {
  assert.equal(
    adminEndpoint('https://x.supabase.co/', 'dashboard'),
    'https://x.supabase.co/functions/v1/admin-api/dashboard'
  );
  assert.equal(
    adminEndpoint('https://x.supabase.co/functions/v1/admin-api', 'dashboard'),
    'https://x.supabase.co/functions/v1/admin-api/dashboard'
  );
});

test('fetchAdminDashboard — com API, falha vira erro em vez de dados fictícios', async () => {
  const urls = [];
  const notFound = async url => {
    urls.push(url);
    return new Response('{}', { status: 404 });
  };
  await assert.rejects(
    fetchAdminDashboard({
      apiUrl: 'https://x.supabase.co/functions/v1/admin-api',
      authToken: 'tok',
      fetchImpl: notFound,
    }),
    /erro 404/
  );
  assert.deepEqual(urls, ['https://x.supabase.co/functions/v1/admin-api/dashboard']);

  const ok = async () =>
    new Response(
      JSON.stringify({
        profiles: [{ id: 'u1', email: 'a@b.c', plan_tier: 'pro' }],
        orders: [],
        auditLogs: [],
      }),
      { status: 200 }
    );
  const dash = await fetchAdminDashboard({
    apiUrl: 'https://x.supabase.co',
    authToken: 'tok',
    fetchImpl: ok,
  });
  assert.equal(dash.source, 'api');
  assert.equal(dash.profiles[0].planTier, 'pro');

  const local = await fetchAdminDashboard();
  assert.equal(local.source, 'mock');
});

test('ações do admin com API chamam a rota real e não mexem na base simulada', async () => {
  resetAdminMockState();
  const calls = [];
  const okFetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) });
    return new Response('{"ok":true}', { status: 200 });
  };
  const api = {
    apiUrl: 'https://x.supabase.co/functions/v1/admin-api',
    authToken: 'tok',
    fetchImpl: okFetch,
  };
  await adminExtendUserSubscription('usr_real', 31, ' conta de teste ', api);
  await adminChangeUserRole('usr_real', 'mentor', 'parceria', api);
  await adminRevokePro('usr_real', 'fim do teste', api);
  assert.deepEqual(
    calls.map(c => c.url.split('/').pop()),
    ['extend-subscription', 'change-role', 'revoke-pro']
  );
  assert.deepEqual(calls[0].body, { userId: 'usr_real', days: 31, reason: 'conta de teste' });

  const denied = async () =>
    new Response(JSON.stringify({ error: 'Acesso negado.' }), { status: 403 });
  await assert.rejects(
    adminRevokePro('usr_real', 'x', { ...api, fetchImpl: denied }),
    /Acesso negado/
  );
  await assert.rejects(adminExtendUserSubscription('usr_real', 0, 'x', api), /entre 1 e 366/);
});

test('adminRevokePro — sem API, volta a conta simulada ao Free e grava auditoria', async () => {
  resetAdminMockState();
  const proUser = MOCK_ADMIN_PROFILES.find(u => u.planTier === 'pro');
  await adminRevokePro(proUser.id, 'fim do teste');
  const dash = await fetchAdminDashboard();
  const user = dash.profiles.find(u => u.id === proUser.id);
  assert.equal(user.planTier, 'free');
  assert.equal(user.subscriptionStatus, 'inactive');
  assert.equal(dash.auditLogs[0].action, 'pro_revoked');
});

test('AdminDashboardView — abre na página carregando, sem modal e sem emojis', () => {
  const html = renderToString(h(AdminDashboardView, { apiUrl: undefined, authToken: undefined }));
  assert.ok(html.includes('aria-label="Backoffice SaaS"'));
  assert.ok(html.includes('Carregando o backoffice'));
  assert.ok(!html.includes('role="dialog"'));
  assert.equal(/\p{Extended_Pictographic}/u.test(html), false);
});

test('fetchAdminDashboard sem fetchImpl chama o fetch global com o this certo (Illegal invocation)', async () => {
  const { fetchAdminDashboard } = await import('../../src/application/admin/admin-service.js');
  const original = globalThis.fetch;
  /** @type {any} */
  const strictFetch = /** @this {any} */ function (/** @type {any} */ _url) {
    if (this !== undefined && this !== globalThis)
      throw new TypeError("Failed to execute 'fetch' on 'Window': Illegal invocation");
    return Promise.resolve({ ok: false, status: 500, json: async () => ({}) });
  };
  globalThis.fetch = strictFetch;
  try {
    await assert.rejects(
      fetchAdminDashboard({ apiUrl: 'https://x.supabase.co', authToken: 't' }),
      error => !/Illegal invocation/.test(String(error))
    );
  } finally {
    globalThis.fetch = original;
  }
});

test('saúde dos dados: lê a rota data-health e trata resposta incompleta', async () => {
  const { fetchAdminDataHealth } = await import('../../src/application/admin/admin-service.js');
  const urls = [];
  const health = await fetchAdminDataHealth({
    apiUrl: 'https://x.supabase.co',
    authToken: 't',
    fetchImpl: /** @type {any} */ (
      async url => {
        urls.push(url);
        return {
          ok: true,
          json: async () => ({ events: { sync_replace_blocked: { total: 2, users: 1 } } }),
        };
      }
    ),
  });
  assert.equal(urls[0], 'https://x.supabase.co/functions/v1/admin-api/data-health');
  assert.deepEqual(health.shrunkAccounts, []);
  assert.equal(health.events.sync_replace_blocked?.total, 2);
  assert.deepEqual(await fetchAdminDataHealth({}), { shrunkAccounts: [], events: {} });
});

test('fetchAdminDashboard — lê syncMeta (lastSyncedAt + storageUsageKb) e mantém fallback legado', async () => {
  const withSyncMeta = async () =>
    new Response(
      JSON.stringify({
        profiles: [
          { id: 'u1', email: 'a@b.c', plan_tier: 'pro' },
          { id: 'u2', email: 'd@e.f', plan_tier: 'free' },
        ],
        orders: [],
        auditLogs: [],
        cancelReasons: { price: 2 },
        syncMeta: {
          u1: { lastSyncedAt: '2026-12-22T10:00:00Z', storageUsageKb: 412 },
        },
        lastSyncedAt: {
          u2: '2026-12-21T09:00:00Z',
        },
      }),
      { status: 200 }
    );

  const dash = await fetchAdminDashboard({
    apiUrl: 'https://x.supabase.co',
    authToken: 'tok',
    fetchImpl: withSyncMeta,
  });

  const u1 = dash.profiles.find(p => p.id === 'u1');
  const u2 = dash.profiles.find(p => p.id === 'u2');
  assert.equal(u1?.lastSyncedAt, '2026-12-22T10:00:00Z');
  assert.equal(u1?.storageUsageKb, 412);
  assert.equal(u2?.lastSyncedAt, '2026-12-21T09:00:00Z');
  assert.equal(dash.cancelReasons?.price, 2);
});
