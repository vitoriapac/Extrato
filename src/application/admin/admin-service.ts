/**
 * Serviço de Orquestração do Painel de Administração e Backoffice (Fase 8 SaaS)
 *
 * Conecta o cliente à Edge Function admin-api. A base simulada só vale sem endereço ou sem
 * sessão (desenvolvimento local e testes); com a API, falha vira erro na tela, nunca dados fictícios.
 */

import {
  type AdminUserProfile,
  type AdminBillingOrder,
  type AdminAuditLog,
  type AdminKpis,
  calculateAdminKpis,
  calculateNetRevenue,
} from '../../domain/admin/admin-metrics.js';
import { SAAS_PUBLIC_CONFIG } from '../../config/saas-public-config.js';

export interface AdminDashboardData {
  profiles: AdminUserProfile[];
  orders: AdminBillingOrder[];
  auditLogs: AdminAuditLog[];
  kpis: AdminKpis;
  /** Pedidos de reembolso por motivo (3.3), com o código de CANCEL_REASONS. */
  cancelReasons: Record<string, number>;
  /** 'api' = banco de produção; 'mock' = base simulada local. */
  source: 'api' | 'mock';
  generatedAt: string;
}

export interface AdminServiceOptions {
  fetchImpl?: typeof fetch;
  apiUrl?: string;
  authToken?: string;
  storage?: Storage;
}

/**
 * Base de dados simulada para desenvolvimento local, demonstração e testes
 */
export const MOCK_ADMIN_PROFILES: AdminUserProfile[] = [
  {
    id: 'usr_mock_001',
    clerkUserId: 'user_2xyz001',
    email: 'marina.silva@concursos.com.br',
    displayName: 'Marina Silva',
    avatarUrl: null,
    planTier: 'pro',
    subscriptionStatus: 'active',
    paymentMethod: 'card',
    cardBrand: 'visa',
    cardLast4: '4242',
    subscriptionPeriodEnd: '2026-12-15T00:00:00Z',
    cancelAtPeriodEnd: false,
    role: 'student',
    createdAt: '2026-03-10T14:22:00Z',
    lastSyncedAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
    storageUsageKb: 420,
  },
  {
    id: 'usr_mock_002',
    clerkUserId: 'user_2xyz002',
    email: 'rodrigo.santos@email.com',
    displayName: 'Rodrigo Santos',
    avatarUrl: null,
    planTier: 'pro',
    subscriptionStatus: 'past_due', // Tolerância de 3 dias no cartão
    paymentMethod: 'card',
    cardBrand: 'mastercard',
    cardLast4: '8812',
    subscriptionPeriodEnd: '2026-11-09T18:00:00Z',
    cancelAtPeriodEnd: false,
    role: 'student',
    createdAt: '2026-01-20T10:15:00Z',
    lastSyncedAt: new Date(Date.now() - 12 * 3600 * 1000).toISOString(),
    storageUsageKb: 680,
  },
  {
    id: 'usr_mock_003',
    clerkUserId: 'user_2xyz003',
    email: 'camila.oliveira@gmail.com',
    displayName: 'Camila Oliveira',
    avatarUrl: null,
    planTier: 'pro',
    subscriptionStatus: 'active',
    paymentMethod: 'pix',
    cardBrand: null,
    cardLast4: null,
    subscriptionPeriodEnd: new Date(Date.now() + 4 * 86400 * 1000).toISOString(), // Vence em 4 dias
    cancelAtPeriodEnd: false,
    role: 'student',
    createdAt: '2026-04-05T09:00:00Z',
    lastSyncedAt: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
    storageUsageKb: 310,
  },
  {
    id: 'usr_mock_004',
    clerkUserId: 'user_2xyz004',
    email: 'lucas.mentor@carreirasfiscais.com',
    displayName: 'Prof. Lucas Mendes',
    avatarUrl: null,
    planTier: 'mentor',
    subscriptionStatus: 'active',
    paymentMethod: 'card',
    cardBrand: 'elo',
    cardLast4: '9901',
    subscriptionPeriodEnd: '2027-01-01T00:00:00Z',
    cancelAtPeriodEnd: false,
    role: 'mentor',
    createdAt: '2025-11-12T16:45:00Z',
    lastSyncedAt: new Date(Date.now() - 1 * 3600 * 1000).toISOString(),
    storageUsageKb: 1450,
  },
  {
    id: 'usr_mock_005',
    clerkUserId: 'user_2xyz005',
    email: 'ana.carolina@outlook.com',
    displayName: 'Ana Carolina Lima',
    avatarUrl: null,
    planTier: 'free',
    subscriptionStatus: 'inactive',
    paymentMethod: null,
    cardBrand: null,
    cardLast4: null,
    subscriptionPeriodEnd: null,
    cancelAtPeriodEnd: false,
    role: 'student',
    createdAt: '2026-08-01T11:30:00Z',
    lastSyncedAt: new Date(Date.now() - 3 * 86400 * 1000).toISOString(),
    storageUsageKb: 180,
  },
  {
    id: 'usr_mock_006',
    clerkUserId: 'user_2xyz006',
    email: 'admin.operacoes@extratoestudos.com.br',
    displayName: 'Admin Operações',
    avatarUrl: null,
    planTier: 'pro',
    subscriptionStatus: 'active',
    paymentMethod: null,
    cardBrand: null,
    cardLast4: null,
    subscriptionPeriodEnd: '2030-01-01T00:00:00Z',
    cancelAtPeriodEnd: false,
    role: 'admin',
    createdAt: '2025-10-01T08:00:00Z',
    lastSyncedAt: new Date().toISOString(),
    storageUsageKb: 250,
  },
];

export const MOCK_ADMIN_ORDERS: AdminBillingOrder[] = [
  {
    id: 'ord_mock_101',
    userId: 'usr_mock_001',
    customerEmail: 'marina.silva@concursos.com.br',
    planId: 'pro_annual',
    amountCents: 17880,
    feeCents: 753,
    netAmountCents: 17127,
    paymentMethod: 'card',
    status: 'PAID',
    installments: 12,
    cardBrand: 'visa',
    cardLast4: '4242',
    createdAt: '2025-12-15T10:00:00Z',
    settledAt: '2025-12-15T10:02:00Z',
  },
  {
    id: 'ord_mock_102',
    userId: 'usr_mock_003',
    customerEmail: 'camila.oliveira@gmail.com',
    planId: 'pro_monthly',
    amountCents: 1990,
    feeCents: 80, // Taxa fixa PIX
    netAmountCents: 1910,
    paymentMethod: 'pix',
    status: 'PAID',
    installments: 1,
    cardBrand: null,
    cardLast4: null,
    createdAt: '2026-10-12T15:20:00Z',
    settledAt: '2026-10-12T15:21:30Z',
  },
  {
    id: 'ord_mock_103',
    userId: 'usr_mock_002',
    customerEmail: 'rodrigo.santos@email.com',
    planId: 'pro_monthly',
    amountCents: 1990,
    feeCents: 119,
    netAmountCents: 1871,
    paymentMethod: 'card',
    status: 'FAILED', // Renovação recusada
    installments: 1,
    cardBrand: 'mastercard',
    cardLast4: '8812',
    createdAt: '2026-11-08T08:00:00Z',
    settledAt: null,
  },
  {
    id: 'ord_mock_104',
    userId: 'usr_mock_005',
    customerEmail: 'ana.carolina@outlook.com',
    planId: 'pro_monthly',
    amountCents: 1990,
    feeCents: 80,
    netAmountCents: 1910,
    paymentMethod: 'pix',
    status: 'PENDING',
    installments: 1,
    cardBrand: null,
    cardLast4: null,
    createdAt: '2026-11-08T19:40:00Z',
    settledAt: null,
  },
];

export const MOCK_ADMIN_AUDIT_LOGS: AdminAuditLog[] = [
  {
    id: 'log_mock_01',
    adminUserId: 'usr_mock_006',
    targetUserId: 'usr_mock_001',
    action: 'subscription_extended',
    reason: 'Compensação por instabilidade pontual relatada no suporte via e-mail',
    metadata: { days_added: 7 },
    createdAt: '2026-10-20T11:00:00Z',
  },
  {
    id: 'log_mock_02',
    adminUserId: 'usr_mock_006',
    targetUserId: 'usr_mock_004',
    action: 'role_changed',
    reason: 'Validação de parceria de mentoria institucional B2B',
    metadata: { old_role: 'student', new_role: 'mentor' },
    createdAt: '2025-11-12T17:00:00Z',
  },
];

// Estado mutável em memória para sessões locais / testes
let runtimeProfiles = structuredClone(MOCK_ADMIN_PROFILES);
let runtimeOrders = structuredClone(MOCK_ADMIN_ORDERS);
let runtimeAuditLogs = structuredClone(MOCK_ADMIN_AUDIT_LOGS);

/**
 * Reseta o estado em memória para valores de fábrica (útil para suíte de testes)
 */
export function resetAdminMockState(): void {
  runtimeProfiles = structuredClone(MOCK_ADMIN_PROFILES);
  runtimeOrders = structuredClone(MOCK_ADMIN_ORDERS);
  runtimeAuditLogs = structuredClone(MOCK_ADMIN_AUDIT_LOGS);
}

type Row = Record<string, any>;
const pick = (row: Row, camel: string, snake: string) =>
  row[camel] !== undefined ? row[camel] : row[snake];

/**
 * O admin-api devolve linhas do banco (snake_case); o painel calcula em camelCase.
 * Aceita os dois formatos, então os mocks continuam valendo.
 */
export function normalizeAdminDashboardPayload(
  payload: Row
): Pick<AdminDashboardData, 'profiles' | 'orders' | 'auditLogs'> {
  const syncedAt: Record<string, string> = payload.lastSyncedAt || {};
  const syncMeta: Record<string, { lastSyncedAt?: string | null; storageUsageKb?: number }> =
    payload.syncMeta || {};
  const profiles: AdminUserProfile[] = (payload.profiles || []).map((row: Row) => {
    const role = pick(row, 'role', 'role');
    const meta = syncMeta[row.id];
    return {
      id: row.id,
      clerkUserId: pick(row, 'clerkUserId', 'clerk_user_id') || '',
      email: row.email || '',
      displayName: pick(row, 'displayName', 'display_name') || '',
      avatarUrl: pick(row, 'avatarUrl', 'avatar_url') ?? null,
      planTier: pick(row, 'planTier', 'plan_tier') || 'free',
      subscriptionStatus: pick(row, 'subscriptionStatus', 'subscription_status') || 'inactive',
      paymentMethod: pick(row, 'paymentMethod', 'payment_method') ?? null,
      cardBrand: pick(row, 'cardBrand', 'card_brand') ?? null,
      cardLast4: pick(row, 'cardLast4', 'card_last4') ?? null,
      subscriptionPeriodEnd: pick(row, 'subscriptionPeriodEnd', 'subscription_period_end') ?? null,
      cancelAtPeriodEnd: Boolean(pick(row, 'cancelAtPeriodEnd', 'cancel_at_period_end')),
      // No banco o papel comum é 'user'.
      role: role === 'admin' || role === 'mentor' ? role : 'student',
      createdAt: pick(row, 'createdAt', 'created_at') || '',
      lastSyncedAt:
        pick(row, 'lastSyncedAt', 'last_synced_at') ??
        meta?.lastSyncedAt ??
        syncedAt[row.id] ??
        null,
      storageUsageKb:
        Number(pick(row, 'storageUsageKb', 'storage_usage_kb') ?? meta?.storageUsageKb) || 0,
    };
  });
  const emailById = new Map(profiles.map(profile => [profile.id, profile.email]));
  const orders: AdminBillingOrder[] = (payload.orders || []).map((row: Row) => {
    const amountCents = Number(pick(row, 'amountCents', 'amount_cents')) || 0;
    const paymentMethod = pick(row, 'paymentMethod', 'payment_method') === 'card' ? 'card' : 'pix';
    const rawFee = pick(row, 'feeCents', 'fee_cents');
    const { feeCents, netAmountCents } = calculateNetRevenue({
      amountCents,
      paymentMethod,
      feeCents: typeof rawFee === 'number' ? rawFee : undefined,
    });
    const userId = pick(row, 'userId', 'user_id') || '';
    return {
      id: row.id,
      userId,
      customerEmail: pick(row, 'customerEmail', 'customer_email') || emailById.get(userId) || '',
      planId: pick(row, 'planId', 'plan_id'),
      amountCents,
      feeCents,
      netAmountCents,
      paymentMethod,
      status: row.status,
      installments: Number(row.installments) || 1,
      cardBrand: pick(row, 'cardBrand', 'card_brand') ?? null,
      cardLast4: pick(row, 'cardLast4', 'card_last4') ?? null,
      createdAt: pick(row, 'createdAt', 'created_at') || '',
      settledAt: pick(row, 'settledAt', 'paid_at') ?? null,
      couponCode: pick(row, 'couponCode', 'coupon_code') ?? null,
      discountCents: Number(pick(row, 'discountCents', 'discount_cents')) || 0,
      campaignTag: pick(row, 'campaignTag', 'campaign_tag') ?? null,
    };
  });
  const auditLogs: AdminAuditLog[] = (payload.auditLogs || []).map((row: Row) => ({
    id: row.id,
    adminUserId: pick(row, 'adminUserId', 'admin_user_id') || '',
    targetUserId: pick(row, 'targetUserId', 'target_user_id') ?? null,
    action: row.action,
    reason: row.reason || '',
    metadata: row.metadata || {},
    createdAt: pick(row, 'createdAt', 'created_at') || '',
  }));
  return { profiles, orders, auditLogs };
}

/**
 * Endereço de uma rota da admin-api. Aceita a URL do Supabase ou a da própria função
 * (adminApiUrl), que o portal usa: antes o caminho saía duplicado e o painel recebia 404.
 */
export function adminEndpoint(apiUrl: string, route: string): string {
  const base = apiUrl.replace(/\/+$/, '');
  const functionBase = /\/functions\/v1\/admin-api$/.test(base)
    ? base
    : `${base}/functions/v1/admin-api`;
  return `${functionBase}/${route}`;
}

function resolveApi(options: AdminServiceOptions) {
  const fetchFn =
    options.fetchImpl || (typeof fetch !== 'undefined' ? fetch.bind(globalThis) : null);
  const apiUrl =
    options.apiUrl ||
    SAAS_PUBLIC_CONFIG.adminApiUrl ||
    SAAS_PUBLIC_CONFIG.supabaseUrl ||
    (typeof window !== 'undefined'
      ? (window as { APP_CONFIG?: { SUPABASE_URL?: string } }).APP_CONFIG?.SUPABASE_URL
      : '') ||
    '';
  return fetchFn && apiUrl && options.authToken
    ? { fetchFn, apiUrl, authToken: options.authToken }
    : null;
}

async function errorFrom(res: Response, fallback: string): Promise<Error> {
  const payload = (await res.json().catch(() => ({}))) as { error?: string };
  return new Error(payload.error || `${fallback} (erro ${res.status}).`);
}

/** POST numa rota de ação da admin-api; erro do servidor vira exceção com a mensagem dele. */
async function postAdminAction(
  api: NonNullable<ReturnType<typeof resolveApi>>,
  route: string,
  body: Record<string, unknown>,
  fallback: string
): Promise<void> {
  const res = await api.fetchFn(adminEndpoint(api.apiUrl, route), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${api.authToken}` },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw await errorFrom(res, fallback);
}

/**
 * Carrega a visão consolidada do painel administrativo
 */
export async function fetchAdminDashboard(
  options: AdminServiceOptions = {}
): Promise<AdminDashboardData> {
  const api = resolveApi(options);
  if (api) {
    const res = await api.fetchFn(adminEndpoint(api.apiUrl, 'dashboard'), {
      method: 'GET',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${api.authToken}` },
    });
    if (!res.ok) throw await errorFrom(res, 'Não foi possível carregar o backoffice');
    const payload = await res.json();
    if (!payload || !Array.isArray(payload.profiles) || !Array.isArray(payload.orders)) {
      throw new Error('Resposta inesperada da API do backoffice.');
    }
    const { profiles, orders, auditLogs } = normalizeAdminDashboardPayload(payload);
    return {
      profiles,
      orders,
      auditLogs,
      kpis: calculateAdminKpis(profiles, orders),
      cancelReasons: payload.cancelReasons || {},
      source: 'api',
      generatedAt: new Date().toISOString(),
    };
  }

  return {
    profiles: structuredClone(runtimeProfiles),
    orders: structuredClone(runtimeOrders),
    auditLogs: structuredClone(runtimeAuditLogs),
    kpis: calculateAdminKpis(runtimeProfiles, runtimeOrders),
    cancelReasons: {},
    source: 'mock',
    generatedAt: new Date().toISOString(),
  };
}

export interface AdminDataHealth {
  /** Nuvens com menos da metade dos tópicos da maior cópia dos últimos 14 dias. */
  shrunkAccounts: Array<{
    userId: string;
    email: string | null;
    serverUpdatedAt: string;
    currentTopics: number;
    peakTopics: number;
  }>;
  /** Eventos de proteção dos últimos 30 dias: total e contas distintas. */
  events: Partial<
    Record<
      'sync_replace_blocked' | 'sync_base_required' | 'data_state_unreadable',
      { total: number; users: number }
    >
  >;
}

/** Saúde dos dados (admin-api /data-health); na base simulada, tudo vazio. */
export async function fetchAdminDataHealth(
  options: AdminServiceOptions = {}
): Promise<AdminDataHealth> {
  const api = resolveApi(options);
  if (!api) return { shrunkAccounts: [], events: {} };
  const res = await api.fetchFn(adminEndpoint(api.apiUrl, 'data-health'), {
    method: 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${api.authToken}` },
  });
  if (!res.ok) throw await errorFrom(res, 'Não foi possível carregar a saúde dos dados');
  const payload = (await res.json()) as Partial<AdminDataHealth> | null;
  return {
    shrunkAccounts: Array.isArray(payload?.shrunkAccounts) ? payload.shrunkAccounts : [],
    events: payload?.events && typeof payload.events === 'object' ? payload.events : {},
  };
}

/**
 * Concede ou estende dias de acesso Pro a um estudante
 */
export async function adminExtendUserSubscription(
  userId: string,
  days: number,
  reason: string,
  _options: AdminServiceOptions = {}
): Promise<{ success: boolean; newEnd: string }> {
  if (!reason || !reason.trim()) {
    throw new Error('Motivo da concessão é obrigatório para auditoria.');
  }
  if (!Number.isInteger(days) || days <= 0 || days > 366) {
    throw new Error('Quantidade de dias deve ser um número inteiro entre 1 e 366.');
  }

  const api = resolveApi(_options);
  if (api) {
    await postAdminAction(
      api,
      'extend-subscription',
      { userId, days, reason: reason.trim() },
      'Não foi possível conceder o Pro'
    );
    return { success: true, newEnd: '' };
  }

  const user = runtimeProfiles.find(u => u.id === userId);
  if (!user) {
    throw new Error('Usuário não encontrado.');
  }

  const now = Date.now();
  const currentEndTs = user.subscriptionPeriodEnd
    ? new Date(user.subscriptionPeriodEnd).getTime()
    : 0;
  const baseTs = currentEndTs > now ? currentEndTs : now;
  const newEnd = new Date(baseTs + days * 86400 * 1000).toISOString();

  user.planTier = 'pro';
  user.subscriptionStatus = 'active';
  user.subscriptionPeriodEnd = newEnd;

  runtimeAuditLogs.unshift({
    id: `log_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    adminUserId: 'admin_current',
    targetUserId: userId,
    action: 'subscription_extended',
    reason: reason.trim(),
    metadata: { days_added: days, new_end: newEnd },
    createdAt: new Date().toISOString(),
  });

  return { success: true, newEnd };
}

/**
 * Altera o papel (role) do usuário (estudante, mentor ou administrador)
 */
export async function adminChangeUserRole(
  userId: string,
  newRole: 'student' | 'mentor' | 'admin',
  reason: string,
  _options: AdminServiceOptions = {}
): Promise<{ success: boolean }> {
  if (!reason || !reason.trim()) {
    throw new Error('Motivo da alteração de papel é obrigatório para auditoria.');
  }

  const api = resolveApi(_options);
  if (api) {
    await postAdminAction(
      api,
      'change-role',
      { userId, newRole, reason: reason.trim() },
      'Não foi possível alterar o papel'
    );
    return { success: true };
  }

  const user = runtimeProfiles.find(u => u.id === userId);
  if (!user) {
    throw new Error('Usuário não encontrado.');
  }

  const oldRole = user.role;
  user.role = newRole;

  runtimeAuditLogs.unshift({
    id: `log_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    adminUserId: 'admin_current',
    targetUserId: userId,
    action: 'role_changed',
    reason: reason.trim(),
    metadata: { old_role: oldRole, new_role: newRole },
    createdAt: new Date().toISOString(),
  });

  return { success: true };
}

/**
 * Marca como estornado um pedido já estornado no painel da AbacatePay (a API dela não estorna).
 * Com a admin-api, grava no banco e devolve a conta ao Free; sem ela, só a base de simulação muda.
 */
export async function adminRefundOrder(
  orderId: string,
  reason: string,
  options: AdminServiceOptions = {}
): Promise<{ success: boolean }> {
  if (!reason || !reason.trim()) {
    throw new Error('Motivo do estorno é obrigatório para auditoria.');
  }

  const api = resolveApi(options);
  if (api) {
    // Dinheiro: sem recair na simulação, para nunca mostrar "estornado" sem ter gravado.
    await postAdminAction(
      api,
      'mark-refunded',
      { orderId, reason: reason.trim() },
      'Não foi possível marcar o pedido como estornado'
    );
    return { success: true };
  }

  const order = runtimeOrders.find(o => o.id === orderId);
  if (!order) {
    throw new Error('Pedido não encontrado.');
  }

  order.status = 'REFUNDED';

  // Revoga acesso do aluno associado caso estorno seja integral
  const user = runtimeProfiles.find(u => u.id === order.userId);
  if (user) {
    user.planTier = 'free';
    user.subscriptionStatus = 'canceled';
  }

  runtimeAuditLogs.unshift({
    id: `log_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    adminUserId: 'admin_current',
    targetUserId: order.userId,
    action: 'order_refunded',
    reason: reason.trim(),
    metadata: { order_id: orderId, amount_cents: order.amountCents },
    createdAt: new Date().toISOString(),
  });

  return { success: true };
}

/**
 * Tira o Pro concedido (cortesia ou teste): a conta volta ao Free na hora.
 */
export async function adminRevokePro(
  userId: string,
  reason: string,
  options: AdminServiceOptions = {}
): Promise<{ success: boolean }> {
  if (!reason || !reason.trim()) {
    throw new Error('Motivo para tirar o Pro é obrigatório para auditoria.');
  }
  const api = resolveApi(options);
  if (api) {
    await postAdminAction(
      api,
      'revoke-pro',
      { userId, reason: reason.trim() },
      'Não foi possível tirar o Pro'
    );
    return { success: true };
  }

  const user = runtimeProfiles.find(u => u.id === userId);
  if (!user) throw new Error('Usuário não encontrado.');
  const previous = {
    plan: user.planTier,
    status: user.subscriptionStatus,
    end: user.subscriptionPeriodEnd,
  };
  user.planTier = 'free';
  user.subscriptionStatus = 'inactive';
  user.subscriptionPeriodEnd = new Date().toISOString();
  runtimeAuditLogs.unshift({
    id: `log_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    adminUserId: 'admin_current',
    targetUserId: userId,
    action: 'pro_revoked',
    reason: reason.trim(),
    metadata: {
      previous_plan: previous.plan,
      previous_status: previous.status,
      previous_end: previous.end,
    },
    createdAt: new Date().toISOString(),
  });
  return { success: true };
}
