/**
 * Métricas e Regras de Negócio do Painel Administrativo / Backoffice (Fase 8 SaaS)
 *
 * Módulo puro, determinístico e sem dependências de UI/DOM.
 */

export interface AdminUserProfile {
  id: string;
  clerkUserId: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  planTier: 'free' | 'pro' | 'mentor';
  subscriptionStatus: 'active' | 'past_due' | 'canceled' | 'trialing' | 'inactive';
  paymentMethod: 'pix' | 'card' | null;
  cardBrand: string | null;
  cardLast4: string | null;
  subscriptionPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  role: 'student' | 'mentor' | 'admin';
  createdAt: string;
  lastSyncedAt: string | null;
  storageUsageKb: number;
}

export interface AdminBillingOrder {
  id: string;
  userId: string;
  customerEmail: string;
  planId: 'pro_monthly' | 'pro_semiannual' | 'pro_annual';
  amountCents: number;
  feeCents: number;
  netAmountCents: number;
  paymentMethod: 'pix' | 'card';
  status: 'PENDING' | 'PAID' | 'FAILED' | 'EXPIRED' | 'REFUNDED';
  installments: number;
  cardBrand: string | null;
  cardLast4: string | null;
  createdAt: string;
  settledAt: string | null;
  couponCode?: string | null;
  discountCents?: number;
  campaignTag?: string | null;
}

export interface AdminAuditLog {
  id: string;
  adminUserId: string;
  targetUserId: string | null;
  action: string;
  reason: string;
  metadata: Record<string, any>;
  createdAt: string;
}

export interface AdminUserStateSnapshot {
  id: string;
  userId: string;
  schemaVersion: number;
  sizeBytes: number;
  checksumSha256: string;
  reason: string;
  createdAt: string;
}

export interface AdminKpis {
  totalUsers: number;
  freeUsers: number;
  proUsers: number;
  mentorUsers: number;
  adminUsers: number;
  activePast7DaysCount: number;
  activePast7DaysPercent: number;
  mrrCents: number;
  grossRevenueCents: number;
  totalFeesCents: number;
  netRevenueCents: number;
  paidOrdersCount: number;
  pendingOrdersCount: number;
  refundedOrdersCount: number;
  pixOrdersPaid: number;
  cardOrdersPaid: number;
  cardPastDueCount: number;
  pixExpiringCount: number;
  churnRatePercent: number;
  /** Receita (5.1): assinantes pagantes por ciclo, pelo último pedido pago de cada um. */
  annualSubscribers: number;
  semiannualSubscribers: number;
  monthlySubscribers: number;
  /** Primeiro pagamento nos últimos 30 dias. */
  newSubscriptions30d: number;
  /** Pedidos estornados criados nos últimos 30 dias. */
  refunds30d: number;
  /** Pro vencido há até GRACE_DAYS, ainda com acesso, ou cartão em atraso. */
  inGracePeriod: number;
  trialsActive: number;
  /** Recebido (pedidos pagos) por mês civil de Brasília, bruto e líquido de taxas. */
  receivedThisMonthCents: number;
  receivedThisMonthNetCents: number;
  receivedLastMonthCents: number;
  receivedLastMonthNetCents: number;
  couponRedemptions: number;
}

export interface AdminUserFilter {
  query?: string;
  planTier?: string;
  subscriptionStatus?: string;
  paymentMethod?: string;
  role?: string;
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Mesma tolerância de has_active_pro (banco) e do cron. */
const GRACE_DAYS = 3;
const BRT_OFFSET_MS = 3 * 60 * 60 * 1000;
const MONTHLY_CENTS = 1990;
const SEMIANNUAL_MONTHLY_CENTS = 1665; // R$ 99,90 / 6
const ANNUAL_MONTHLY_CENTS = 1490; // R$ 178,80 / 12

/** AAAA-MM do instante em horário de Brasília. */
function brtMonth(timestamp: number): string {
  return new Date(timestamp - BRT_OFFSET_MS).toISOString().slice(0, 7);
}
export const FLAT_PIX_FEE_CENTS = 80; // R$ 0,80 por transação PIX

/**
 * Calcula taxa do gateway e receita líquida de um pedido
 */
export function calculateNetRevenue(order: {
  amountCents: number;
  paymentMethod: 'pix' | 'card';
  feeCents?: number;
}): { feeCents: number; netAmountCents: number } {
  let fee = order.feeCents;
  if (typeof fee !== 'number' || fee < 0) {
    if (order.paymentMethod === 'pix') {
      fee = FLAT_PIX_FEE_CENTS;
    } else {
      // Padrão de mercado para cartão: 3.99% + R$ 0,40
      fee = Math.round(order.amountCents * 0.0399 + 40);
    }
  }
  const net = Math.max(0, order.amountCents - fee);
  return { feeCents: fee, netAmountCents: net };
}

/**
 * Normaliza termo de busca removendo acentos e convertendo para minúsculas
 */
function normalizeQuery(str: unknown): string {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

/**
 * Filtra lista de perfis administrativos por múltiplos critérios
 */
export function filterAdminUsers(
  profiles: AdminUserProfile[],
  filter: AdminUserFilter = {}
): AdminUserProfile[] {
  const q = normalizeQuery(filter.query);
  const plan = filter.planTier && filter.planTier !== 'all' ? filter.planTier : null;
  const status = filter.subscriptionStatus && filter.subscriptionStatus !== 'all' ? filter.subscriptionStatus : null;
  const method = filter.paymentMethod && filter.paymentMethod !== 'all' ? filter.paymentMethod : null;
  const role = filter.role && filter.role !== 'all' ? filter.role : null;

  return profiles.filter(user => {
    if (plan && user.planTier !== plan) return false;
    if (status && user.subscriptionStatus !== status) return false;
    if (method && user.paymentMethod !== method) return false;
    if (role && user.role !== role) return false;

    if (q) {
      const matchName = normalizeQuery(user.displayName).includes(q);
      const matchEmail = normalizeQuery(user.email).includes(q);
      const matchClerk = normalizeQuery(user.clerkUserId).includes(q);
      const matchCard = user.cardLast4 ? user.cardLast4.includes(q) : false;
      if (!matchName && !matchEmail && !matchClerk && !matchCard) {
        return false;
      }
    }

    return true;
  });
}

/**
 * Identifica alunos sob risco no radar de retenção:
 * 1. Inadimplência no cartão (past_due) na janela de 3 dias
 * 2. Vencimento de assinatura pré-paga PIX nos próximos 7 dias
 */
export function detectRetentionRadar(
  profiles: AdminUserProfile[],
  nowTimestamp: number = Date.now()
): {
  pastDueCard: AdminUserProfile[];
  expiringSoonPix: AdminUserProfile[];
} {
  const pastDueCard: AdminUserProfile[] = [];
  const expiringSoonPix: AdminUserProfile[] = [];

  for (const user of profiles) {
    if (user.subscriptionStatus === 'past_due' && user.paymentMethod === 'card') {
      pastDueCard.push(user);
    } else if (user.planTier === 'pro' && user.paymentMethod === 'pix' && user.subscriptionPeriodEnd) {
      const endTs = new Date(user.subscriptionPeriodEnd).getTime();
      if (!isNaN(endTs) && endTs >= nowTimestamp && endTs <= nowTimestamp + SEVEN_DAYS_MS) {
        expiringSoonPix.push(user);
      }
    }
  }

  return { pastDueCard, expiringSoonPix };
}

/**
 * Consolida todas as métricas executivas e operacionais do SaaS
 */
export function calculateAdminKpis(
  profiles: AdminUserProfile[],
  orders: AdminBillingOrder[],
  nowTimestamp: number = Date.now()
): AdminKpis {
  let freeUsers = 0;
  let proUsers = 0;
  let mentorUsers = 0;
  let adminUsers = 0;
  let activePast7DaysCount = 0;
  let mrrCents = 0;
  let canceledCount = 0;
  let annualSubscribers = 0;
  let semiannualSubscribers = 0;
  let monthlySubscribers = 0;
  let inGracePeriod = 0;
  let trialsActive = 0;

  // Último pedido pago e primeiro pagamento de cada titular.
  const latestPaidPlan = new Map<string, AdminBillingOrder['planId']>();
  const latestPaidAt = new Map<string, number>();
  const firstPaidAt = new Map<string, number>();
  for (const order of orders) {
    if (order.status !== 'PAID') continue;
    const paidAt = new Date(order.settledAt || order.createdAt).getTime();
    if (isNaN(paidAt)) continue;
    if (paidAt >= (latestPaidAt.get(order.userId) ?? -Infinity)) {
      latestPaidAt.set(order.userId, paidAt);
      latestPaidPlan.set(order.userId, order.planId);
    }
    if (paidAt < (firstPaidAt.get(order.userId) ?? Infinity)) firstPaidAt.set(order.userId, paidAt);
  }

  for (const user of profiles) {
    if (user.role === 'admin') adminUsers++;
    if (user.role === 'mentor') mentorUsers++;

    if (user.planTier === 'free') {
      freeUsers++;
    } else if (user.planTier === 'pro' || user.planTier === 'mentor') {
      proUsers++;
      // Cálculo de MRR Equivalente
      const periodEnd = user.subscriptionPeriodEnd ? new Date(user.subscriptionPeriodEnd).getTime() : NaN;
      if (user.subscriptionStatus === 'trialing') {
        // Teste grátis não é receita.
        if (!isNaN(periodEnd) && periodEnd > nowTimestamp) trialsActive++;
      } else if (user.subscriptionStatus === 'active' || user.subscriptionStatus === 'past_due') {
        const graceEnds = isNaN(periodEnd) ? Infinity : periodEnd + GRACE_DAYS * DAY_MS;
        if (graceEnds > nowTimestamp) {
          // Sem pedido pago conhecido (concessão manual), cai na regra antiga do vencimento distante.
          const plan = latestPaidPlan.get(user.id);
          const inferredPlan: AdminBillingOrder['planId'] =
            plan ??
            (!isNaN(periodEnd) && periodEnd - nowTimestamp > 200 * DAY_MS
              ? 'pro_annual'
              : !isNaN(periodEnd) && periodEnd - nowTimestamp > 45 * DAY_MS
                ? 'pro_semiannual'
                : 'pro_monthly');
          if (inferredPlan === 'pro_annual') {
            mrrCents += ANNUAL_MONTHLY_CENTS;
            annualSubscribers++;
          } else if (inferredPlan === 'pro_semiannual') {
            mrrCents += SEMIANNUAL_MONTHLY_CENTS;
            semiannualSubscribers++;
          } else {
            mrrCents += MONTHLY_CENTS;
            monthlySubscribers++;
          }
          if (user.subscriptionStatus === 'past_due' || (!isNaN(periodEnd) && periodEnd <= nowTimestamp)) inGracePeriod++;
        }
      }
    }

    if (user.subscriptionStatus === 'canceled') {
      canceledCount++;
    }

    if (user.lastSyncedAt) {
      const lastSyncTs = new Date(user.lastSyncedAt).getTime();
      if (!isNaN(lastSyncTs) && nowTimestamp - lastSyncTs <= SEVEN_DAYS_MS) {
        activePast7DaysCount++;
      }
    }
  }

  let grossRevenueCents = 0;
  let totalFeesCents = 0;
  let netRevenueCents = 0;
  let paidOrdersCount = 0;
  let pendingOrdersCount = 0;
  let refundedOrdersCount = 0;
  let pixOrdersPaid = 0;
  let cardOrdersPaid = 0;
  let refunds30d = 0;
  let receivedThisMonthCents = 0;
  let receivedThisMonthNetCents = 0;
  let receivedLastMonthCents = 0;
  let receivedLastMonthNetCents = 0;
  let couponRedemptions = 0;
  const thisMonth = brtMonth(nowTimestamp);
  const lastMonthDate = new Date(nowTimestamp - BRT_OFFSET_MS);
  lastMonthDate.setUTCDate(1);
  lastMonthDate.setUTCMonth(lastMonthDate.getUTCMonth() - 1);
  const lastMonth = lastMonthDate.toISOString().slice(0, 7);

  for (const order of orders) {
    if (order.status === 'PAID') {
      paidOrdersCount++;
      grossRevenueCents += order.amountCents;

      const { feeCents, netAmountCents } = calculateNetRevenue(order);
      totalFeesCents += feeCents;
      netRevenueCents += netAmountCents;

      if (order.paymentMethod === 'pix') pixOrdersPaid++;
      if (order.paymentMethod === 'card') cardOrdersPaid++;
      if (order.couponCode) couponRedemptions++;

      const paidAt = new Date(order.settledAt || order.createdAt).getTime();
      const month = isNaN(paidAt) ? '' : brtMonth(paidAt);
      if (month === thisMonth) {
        receivedThisMonthCents += order.amountCents;
        receivedThisMonthNetCents += netAmountCents;
      } else if (month === lastMonth) {
        receivedLastMonthCents += order.amountCents;
        receivedLastMonthNetCents += netAmountCents;
      }
    } else if (order.status === 'PENDING') {
      pendingOrdersCount++;
    } else if (order.status === 'REFUNDED') {
      refundedOrdersCount++;
      const createdAt = new Date(order.createdAt).getTime();
      if (!isNaN(createdAt) && nowTimestamp - createdAt <= 30 * DAY_MS) refunds30d++;
    }
  }

  const { pastDueCard, expiringSoonPix } = detectRetentionRadar(profiles, nowTimestamp);

  const totalUsers = profiles.length;
  const activePast7DaysPercent = totalUsers > 0 ? Math.round((activePast7DaysCount / totalUsers) * 100) : 0;
  const churnDenom = proUsers + canceledCount;
  const churnRatePercent = churnDenom > 0 ? Number(((canceledCount / churnDenom) * 100).toFixed(1)) : 0;

  return {
    totalUsers,
    freeUsers,
    proUsers,
    mentorUsers,
    adminUsers,
    activePast7DaysCount,
    activePast7DaysPercent,
    mrrCents,
    grossRevenueCents,
    totalFeesCents,
    netRevenueCents,
    paidOrdersCount,
    pendingOrdersCount,
    refundedOrdersCount,
    pixOrdersPaid,
    cardOrdersPaid,
    cardPastDueCount: pastDueCard.length,
    pixExpiringCount: expiringSoonPix.length,
    churnRatePercent,
    annualSubscribers,
    semiannualSubscribers,
    monthlySubscribers,
    newSubscriptions30d: [...firstPaidAt.values()].filter(paidAt => nowTimestamp - paidAt <= 30 * DAY_MS).length,
    refunds30d,
    inGracePeriod,
    trialsActive,
    receivedThisMonthCents,
    receivedThisMonthNetCents,
    receivedLastMonthCents,
    receivedLastMonthNetCents,
    couponRedemptions,
  };
}

/**
 * Formata centavos em moeda brasileira BRL (ex: R$ 1.490,00)
 */
export function formatCurrencyBRL(cents: number): string {
  const value = (cents || 0) / 100;
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/**
 * Formata data ISO para padrão brasileiro civil (DD/MM/AAAA HH:MM)
 */
export function formatDateBR(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '—';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return '—';
  }
}
