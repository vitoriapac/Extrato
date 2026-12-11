import { useState, useEffect, useMemo } from 'preact/hooks';
import { Button } from '../primitives/button.js';
import { Badge } from '../primitives/badge.js';
import { Icon } from '../primitives/icon.js';
import { InputField } from '../primitives/input-field.js';
import { SelectField } from '../primitives/select-field.js';
import { Tabs } from '../primitives/tabs.js';
import {
  type AdminUserProfile,
  filterAdminUsers,
  formatCurrencyBRL,
  formatDateBR,
  detectRetentionRadar,
} from '../../domain/admin/admin-metrics.js';
import {
  type AdminDashboardData,
  fetchAdminDashboard,
  fetchAdminDataHealth,
  type AdminDataHealth,
  adminExtendUserSubscription,
  adminChangeUserRole,
  adminRefundOrder,
  adminRevokePro,
} from '../../application/admin/admin-service.js';
import { CANCEL_REASONS } from '../../domain/billing/entitlements.js';

export interface AdminDashboardViewProps {
  apiUrl?: string;
  authToken?: string;
}

type AdminTab = 'cockpit' | 'users' | 'orders' | 'audit';
type Role = 'student' | 'mentor' | 'admin';

const ROLE_LABELS: Record<Role, string> = { student: 'Aluno', mentor: 'Mentor', admin: 'Admin' };
const STATUS_LABELS: Record<string, string> = {
  active: 'Ativo',
  trialing: 'Teste grátis',
  past_due: 'Em carência',
  canceled: 'Cancelado',
  inactive: 'Inativo',
};
const ORDER_STATUS_LABELS: Record<string, string> = {
  PAID: 'Pago',
  PENDING: 'Pendente',
  REFUNDED: 'Estornado',
  EXPIRED: 'Expirado',
  CANCELLED: 'Cancelado',
};
const AUDIT_ACTION_LABELS: Record<string, string> = {
  subscription_extended: 'Pro concedido',
  pro_revoked: 'Pro retirado',
  role_changed: 'Papel alterado',
  order_refunded: 'Pedido estornado',
  create_coupon: 'Cupom criado',
};

function timeBR(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

/**
 * Backoffice SaaS na página do portal de analytics: receita, assinantes, pagamentos e auditoria.
 * Sem API configurada mostra a base simulada com aviso; com API, falha vira erro na tela.
 */
export function AdminDashboardView({ apiUrl, authToken }: AdminDashboardViewProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('cockpit');
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  // Filtros da aba de assinantes
  const [userQuery, setUserQuery] = useState('');
  const [planFilter, setPlanFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');

  // Ação aberta numa linha: um formulário por vez, com motivo obrigatório para a auditoria.
  const [managingUserId, setManagingUserId] = useState<string | null>(null);
  const [refundingOrderId, setRefundingOrderId] = useState<string | null>(null);
  const [days, setDays] = useState('31');
  const [reason, setReason] = useState('');
  const [newRole, setNewRole] = useState<Role>('student');
  const [busy, setBusy] = useState(false);

  const [dataHealth, setDataHealth] = useState<AdminDataHealth | null>(null);
  const [dataHealthError, setDataHealthError] = useState<string | null>(null);

  const loadData = () => {
    setLoading(true);
    setLoadError(null);
    setDataHealthError(null);
    fetchAdminDataHealth({ apiUrl, authToken })
      .then(setDataHealth)
      .catch((error: unknown) =>
        setDataHealthError(
          error instanceof Error ? error.message : 'Falha ao carregar a saúde dos dados.'
        )
      );
    fetchAdminDashboard({ apiUrl, authToken })
      .then(next => setData(next))
      .catch((error: unknown) =>
        setLoadError(
          error instanceof Error ? error.message : 'Não foi possível carregar o backoffice.'
        )
      )
      .finally(() => setLoading(false));
  };

  useEffect(loadData, [apiUrl, authToken]);

  const profiles = data?.profiles ?? [];
  const orders = data?.orders ?? [];
  const auditLogs = data?.auditLogs ?? [];
  const kpis = data?.kpis ?? null;
  const cancelReasons = data?.cancelReasons ?? {};
  const emailById = useMemo(() => new Map(profiles.map(p => [p.id, p.email])), [profiles]);

  const filteredUsers = useMemo(
    () => filterAdminUsers(profiles, { query: userQuery, planTier: planFilter, role: roleFilter }),
    [profiles, userQuery, planFilter, roleFilter]
  );
  const retentionRadar = useMemo(() => detectRetentionRadar(profiles), [profiles]);

  function openManage(user: AdminUserProfile) {
    setRefundingOrderId(null);
    setManagingUserId(id => (id === user.id ? null : user.id));
    setDays('31');
    setReason('');
    setNewRole(user.role as Role);
  }

  async function runAction(action: () => Promise<unknown>, success: string) {
    if (!reason.trim()) {
      setNotice({ kind: 'error', text: 'Escreva o motivo: ele fica registrado na auditoria.' });
      return;
    }
    setBusy(true);
    try {
      await action();
      setNotice({ kind: 'ok', text: success });
      setManagingUserId(null);
      setRefundingOrderId(null);
      setReason('');
      loadData();
    } catch (error) {
      setNotice({
        kind: 'error',
        text: error instanceof Error ? error.message : 'A operação falhou.',
      });
    } finally {
      setBusy(false);
    }
  }

  const reasonField = (
    <InputField
      label="Motivo (vai para a auditoria)"
      size="compact"
      fullWidth
      maxLength={200}
      value={reason}
      onInput={e => setReason((e.target as HTMLInputElement).value)}
      placeholder="Ex.: conta de teste do Pro"
    />
  );

  const tabItems = [
    { id: 'cockpit', label: 'Receita', icon: 'layout-dashboard' },
    { id: 'users', label: 'Assinantes', icon: 'users', badge: profiles.length },
    { id: 'orders', label: 'Pagamentos', icon: 'credit-card', badge: orders.length },
    { id: 'audit', label: 'Auditoria', icon: 'history', badge: auditLogs.length },
  ];

  return (
    <section class="flex flex-col gap-stack" aria-label="Backoffice SaaS">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2 text-xs text-secondary">
          {data?.source === 'api' && <Badge variant="success">Dados em produção</Badge>}
          {data?.source === 'mock' && (
            <Badge variant="warning">Dados fictícios: sem API configurada neste ambiente</Badge>
          )}
          {data && <span>Atualizado às {timeBR(data.generatedAt)}</span>}
        </div>
        <Button
          variant="secondary"
          size="small"
          iconLeft="refresh"
          onClick={loadData}
          disabled={loading}
        >
          {loading ? 'Atualizando…' : 'Atualizar'}
        </Button>
      </div>

      {loadError ? (
        <div
          role="alert"
          class="p-4 rounded-default border border-red/30 bg-red-bg text-sm flex flex-col gap-2"
        >
          <p class="m-0 font-semibold text-red">Não foi possível carregar o backoffice.</p>
          <p class="m-0 text-text">{loadError}</p>
          <div>
            <Button variant="secondary" size="small" onClick={loadData}>
              Tentar de novo
            </Button>
          </div>
        </div>
      ) : loading && !data ? (
        <div class="flex flex-col items-center justify-center py-12 gap-2 text-secondary">
          <Icon name="loader-2" size={28} class="animate-spin text-brand dark:text-accent" />
          <span class="text-xs">Carregando o backoffice…</span>
        </div>
      ) : (
        <>
          <Tabs
            variant="contained"
            label="Seções do backoffice"
            value={activeTab}
            onValueChange={id => setActiveTab(id as AdminTab)}
            items={tabItems}
          />

          {notice && (
            <div
              role={notice.kind === 'error' ? 'alert' : 'status'}
              class={`flex items-center justify-between px-3 py-2 rounded-default text-xs border ${
                notice.kind === 'error'
                  ? 'bg-red-bg text-red border-red/30'
                  : 'bg-green-bg text-green border-green/20'
              }`}
            >
              <div class="flex items-center gap-2">
                <Icon
                  name={notice.kind === 'error' ? 'alert-triangle' : 'circle-check'}
                  size={16}
                />
                <span>{notice.text}</span>
              </div>
              <button
                type="button"
                aria-label="Fechar aviso"
                onClick={() => setNotice(null)}
                class="min-h-control min-w-control p-2 inline-flex items-center justify-center rounded hover:opacity-75 cursor-pointer"
              >
                <Icon name="x" size={14} />
              </button>
            </div>
          )}

          {activeTab === 'cockpit' && kpis && (
            <div class="flex flex-col gap-stack">
              {/* Grid de KPIs Principais */}
              <div class="grid grid-cols-2 md:grid-cols-4 gap-stack-sm">
                <div class="p-card rounded-default bg-surface-card border border-border-default flex flex-col gap-1">
                  <span class="text-xs font-medium text-secondary">MRR estimado</span>
                  <span class="text-xl font-semibold font-display text-text">
                    {formatCurrencyBRL(kpis.mrrCents)}
                  </span>
                  <span class="text-xs text-muted">
                    Assinantes pagantes; anual conta R$ 14,90/mês, teste grátis não conta
                  </span>
                </div>

                <div class="p-card rounded-default bg-surface-card border border-border-default flex flex-col gap-1">
                  <span class="text-xs font-medium text-secondary">Recebido neste mês</span>
                  <span class="text-xl font-semibold font-display text-brand dark:text-accent">
                    {formatCurrencyBRL(kpis.receivedThisMonthCents)}
                  </span>
                  <span class="text-xs text-muted">
                    {formatCurrencyBRL(kpis.receivedThisMonthNetCents)} líquido · mês passado{' '}
                    {formatCurrencyBRL(kpis.receivedLastMonthCents)} (
                    {formatCurrencyBRL(kpis.receivedLastMonthNetCents)} líquido)
                  </span>
                </div>

                <div class="p-card rounded-default bg-surface-card border border-border-default flex flex-col gap-1">
                  <span class="text-xs font-medium text-secondary">Assinantes Pro / Alunos</span>
                  <span class="text-xl font-semibold font-display text-text">
                    {kpis.proUsers}{' '}
                    <span class="text-xs font-normal font-body text-secondary">
                      / {kpis.totalUsers}
                    </span>
                  </span>
                  <span class="text-xs text-muted">{kpis.freeUsers} no plano Free</span>
                </div>

                <div class="p-card rounded-default bg-surface-card border border-border-default flex flex-col gap-1">
                  <span class="text-xs font-medium text-secondary">
                    Sincronizaram nos últimos 7 dias
                  </span>
                  <span class="text-xl font-semibold font-display text-text">
                    {kpis.activePast7DaysPercent}%
                  </span>
                  <span class="text-xs text-muted">{kpis.activePast7DaysCount} contas</span>
                </div>
              </div>

              {/* Receita do período (5.1): pedidos pagos e estados das assinaturas */}
              <dl class="m-0 grid grid-cols-2 md:grid-cols-3 gap-stack-sm text-xs">
                {[
                  [
                    'Assinaturas novas (30 dias)',
                    kpis.newSubscriptions30d,
                    'Primeiro pagamento no período',
                  ],
                  ['Estornos (30 dias)', kpis.refunds30d, `${kpis.refundedOrdersCount} no total`],
                  [
                    'Anual / semestral / mensal',
                    `${kpis.annualSubscribers} / ${kpis.semiannualSubscribers} / ${kpis.monthlySubscribers}`,
                    'Pelo último pedido pago',
                  ],
                  ['Em carência', kpis.inGracePeriod, 'Vencidos há até 3 dias, ainda com acesso'],
                  ['Testes grátis em andamento', kpis.trialsActive, 'Não entram no MRR'],
                  [
                    'Pedidos pagos (total)',
                    kpis.paidOrdersCount,
                    `${formatCurrencyBRL(kpis.netRevenueCents)} líquido acumulado`,
                  ],
                  [
                    'Cupons resgatados',
                    kpis.couponRedemptions,
                    'Pedidos pagos com cupom promocional ou retenção',
                  ],
                ].map(([label, value, hint]) => (
                  <div
                    key={String(label)}
                    class="p-card rounded-default bg-surface-card border border-border-default flex flex-col gap-1"
                  >
                    <dt class="font-medium text-secondary">{label}</dt>
                    <dd class="m-0 text-lg font-semibold font-display text-text">{value}</dd>
                    <dd class="m-0 text-muted">{hint}</dd>
                  </div>
                ))}
              </dl>

              {/* Radar Duplo de Retenção e Alertas de Receita */}
              <div class="flex flex-col gap-stack-sm">
                <h4 class="text-xs font-semibold text-secondary uppercase tracking-wider">
                  Radar de Retenção & Cobrança Preventiva
                </h4>

                {/* Alerta de Inadimplência no Cartão (past_due) */}
                {retentionRadar.pastDueCard.length > 0 ? (
                  <div class="p-3 rounded-default bg-amber-bg text-amber border border-amber/30 flex items-start gap-3 text-xs">
                    <span class="inline-flex h-4 items-center shrink-0">
                      <Icon name="alert-triangle" size={18} />
                    </span>
                    <div class="flex-1">
                      <p class="font-semibold">
                        {retentionRadar.pastDueCard.length} aluno(s) com falha na renovação do
                        cartão (Janela de Tolerância de 3 Dias ativa):
                      </p>
                      <ul class="mt-1 list-disc list-inside text-text/80 space-y-1">
                        {retentionRadar.pastDueCard.map(u => (
                          <li key={u.id}>
                            <strong>{u.displayName}</strong> ({u.email}) — Cartão final ••••{' '}
                            {u.cardLast4 || '****'}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ) : (
                  <div class="p-3 rounded-default bg-surface-card border border-border-subtle text-secondary text-xs flex items-center gap-2">
                    <Icon name="circle-check" size={16} class="text-green shrink-0" />
                    <span>Zero faturas de cartão pendentes de renovação no momento.</span>
                  </div>
                )}

                {/* Alerta de Vencimento Pré-pago PIX (Próximos 7 dias) */}
                {retentionRadar.expiringSoonPix.length > 0 ? (
                  <div class="p-3 rounded-default bg-info-bg text-brand-secondary border border-border-default flex items-start gap-3 text-xs">
                    <span class="inline-flex h-4 items-center shrink-0">
                      <Icon name="clock" size={18} />
                    </span>
                    <div class="flex-1">
                      <p class="font-semibold">
                        {retentionRadar.expiringSoonPix.length} aluno(s) PIX com plano vencendo nos
                        próximos 7 dias:
                      </p>
                      <ul class="mt-1 list-disc list-inside text-text/80 space-y-1">
                        {retentionRadar.expiringSoonPix.map(u => (
                          <li key={u.id}>
                            <strong>{u.displayName}</strong> — Vence em:{' '}
                            {formatDateBR(u.subscriptionPeriodEnd)}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ) : (
                  <div class="p-3 rounded-default bg-surface-card border border-border-subtle text-secondary text-xs flex items-center gap-2">
                    <Icon name="circle-check" size={16} class="text-green shrink-0" />
                    <span>Nenhum plano PIX expirando nos próximos 7 dias.</span>
                  </div>
                )}
              </div>

              {/* Resumo de Métodos de Pagamento & Churn */}
              <div class="grid grid-cols-1 md:grid-cols-3 gap-stack-sm">
                <div class="p-card rounded-default bg-surface-card border border-border-default flex flex-col gap-1 text-xs">
                  <span class="font-semibold text-text flex items-center gap-2">
                    <Icon name="building-bank" size={15} /> Pagamentos via PIX
                  </span>
                  <span class="text-secondary">
                    {kpis.pixOrdersPaid} liquidados (Tarifa fixa R$ 0,80)
                  </span>
                </div>

                <div class="p-card rounded-default bg-surface-card border border-border-default flex flex-col gap-1 text-xs">
                  <span class="font-semibold text-text flex items-center gap-2">
                    <Icon name="credit-card" size={15} /> Pagamentos via Cartão
                  </span>
                  <span class="text-secondary">
                    {kpis.cardOrdersPaid} aprovados (Recorrência e parcelas)
                  </span>
                </div>

                <div class="p-card rounded-default bg-surface-card border border-border-default flex flex-col gap-1 text-xs">
                  <span class="font-semibold text-text flex items-center gap-2">
                    <Icon name="trending-down" size={15} /> Taxa de Churn
                  </span>
                  <span class="text-secondary">
                    {kpis.churnRatePercent}% de cancelamentos acumulados
                  </span>
                </div>
              </div>

              {/* Motivos dos pedidos de reembolso (3.3) */}
              <div class="p-card rounded-default bg-surface-card border border-border-default flex flex-col gap-1 text-xs">
                <span class="font-semibold text-text">Motivos de cancelamento</span>
                {Object.keys(cancelReasons).length === 0 ? (
                  <span class="text-secondary">Nenhum pedido de reembolso ainda.</span>
                ) : (
                  <ul class="m-0 p-0 list-none flex flex-wrap gap-x-4 gap-y-1">
                    {Object.entries(cancelReasons)
                      .sort((a, b) => b[1] - a[1])
                      .map(([code, count]) => (
                        <li key={code} class="text-secondary">
                          {CANCEL_REASONS.find(reason => reason.code === code)?.label ||
                            'Não informado'}
                          : <strong class="text-text">{count}</strong>
                        </li>
                      ))}
                  </ul>
                )}
              </div>

              <DataHealthCard health={dataHealth} error={dataHealthError} />
            </div>
          )}

          {activeTab === 'users' && (
            <div class="flex flex-col gap-stack-sm">
              <div class="flex flex-col md:flex-row items-center gap-2">
                <div class="relative flex-1 w-full">
                  <span class="absolute left-3 top-1/2 -translate-y-1/2 text-secondary pointer-events-none">
                    <Icon name="search" size={14} />
                  </span>
                  <InputField
                    label="Buscar assinante"
                    hideLabel
                    size="compact"
                    fullWidth
                    inputClassName="pl-10"
                    type="text"
                    placeholder="Buscar por nome, e-mail, ID Clerk ou final do cartão…"
                    value={userQuery}
                    onInput={e => setUserQuery((e.target as HTMLInputElement).value)}
                  />
                </div>
                <SelectField
                  label="Filtrar por plano"
                  hideLabel
                  size="compact"
                  value={planFilter}
                  onChange={e => setPlanFilter((e.target as HTMLSelectElement).value)}
                  options={[
                    { value: 'all', label: 'Todos os planos' },
                    { value: 'pro', label: 'Pro' },
                    { value: 'mentor', label: 'Mentor' },
                    { value: 'free', label: 'Free' },
                  ]}
                />
                <SelectField
                  label="Filtrar por papel"
                  hideLabel
                  size="compact"
                  value={roleFilter}
                  onChange={e => setRoleFilter((e.target as HTMLSelectElement).value)}
                  options={[
                    { value: 'all', label: 'Todos os papéis' },
                    { value: 'student', label: 'Aluno' },
                    { value: 'mentor', label: 'Mentor' },
                    { value: 'admin', label: 'Admin' },
                  ]}
                />
              </div>

              <div class="overflow-x-auto border border-border-default rounded-default">
                <table class="w-full text-left text-xs border-collapse">
                  <thead class="bg-surface-subtle text-secondary font-medium border-b border-border-default">
                    <tr>
                      <th class="px-3 py-2">Assinante</th>
                      <th class="px-3 py-2">Papel</th>
                      <th class="px-3 py-2">Plano / situação</th>
                      <th class="px-3 py-2">Pagamento</th>
                      <th class="px-3 py-2">Validade</th>
                      <th class="px-3 py-2 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-border-subtle bg-surface-card text-text">
                    {filteredUsers.length === 0 ? (
                      <tr>
                        <td colspan={6} class="p-6 text-center text-secondary">
                          Nenhum assinante corresponde aos filtros.
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map(user => {
                        const isPro = user.planTier === 'pro' || user.planTier === 'mentor';
                        const managing = managingUserId === user.id;
                        return [
                          <tr key={user.id} class="hover:bg-surface-subtle/50 transition-colors">
                            <td class="px-3 py-2">
                              <div class="flex flex-col min-w-0">
                                <span class="font-medium truncate">
                                  {user.displayName || 'Sem nome'}
                                </span>
                                <span class="text-xs text-secondary truncate">{user.email}</span>
                              </div>
                            </td>
                            <td class="px-3 py-2 text-secondary">
                              {ROLE_LABELS[user.role as Role] ?? user.role}
                            </td>
                            <td class="px-3 py-2">
                              <div class="flex items-center gap-2 flex-wrap">
                                <Badge variant={isPro ? 'success' : 'default'}>
                                  {user.planTier.toUpperCase()}
                                </Badge>
                                <span class="text-secondary">
                                  {STATUS_LABELS[user.subscriptionStatus] ??
                                    user.subscriptionStatus}
                                </span>
                              </div>
                            </td>
                            <td class="px-3 py-2">
                              {user.paymentMethod === 'card' ? (
                                <span class="text-secondary">
                                  Cartão •••• {user.cardLast4 || '****'}
                                </span>
                              ) : user.paymentMethod === 'pix' ? (
                                <span class="text-secondary">PIX</span>
                              ) : (
                                <span class="text-muted">—</span>
                              )}
                            </td>
                            <td class="px-3 py-2 text-secondary">
                              {formatDateBR(user.subscriptionPeriodEnd)}
                            </td>
                            <td class="px-3 py-2 text-right">
                              <Button
                                variant={managing ? 'secondary' : 'ghost'}
                                size="small"
                                aria-expanded={managing}
                                onClick={() => openManage(user)}
                              >
                                {managing ? 'Fechar' : 'Gerenciar'}
                              </Button>
                            </td>
                          </tr>,
                          managing ? (
                            <tr key={`${user.id}-manage`} class="bg-surface-subtle/60">
                              <td colspan={6} class="px-3 py-3">
                                <div class="flex flex-col gap-3 max-w-3xl">
                                  {reasonField}
                                  <div class="flex flex-wrap items-end gap-2">
                                    <InputField
                                      label="Dias de Pro"
                                      size="compact"
                                      type="number"
                                      min={1}
                                      max={366}
                                      value={days}
                                      onInput={e => setDays((e.target as HTMLInputElement).value)}
                                    />
                                    <Button
                                      variant="primary"
                                      size="small"
                                      disabled={busy}
                                      onClick={() =>
                                        void runAction(
                                          () =>
                                            adminExtendUserSubscription(
                                              user.id,
                                              Number(days),
                                              reason,
                                              { apiUrl, authToken }
                                            ),
                                          `Pro concedido a ${user.email} por ${days} dias.`
                                        )
                                      }
                                    >
                                      {isPro ? 'Somar dias de Pro' : 'Conceder Pro'}
                                    </Button>
                                    {isPro && (
                                      <Button
                                        variant="danger"
                                        size="small"
                                        disabled={busy}
                                        onClick={() =>
                                          void runAction(
                                            () =>
                                              adminRevokePro(user.id, reason, {
                                                apiUrl,
                                                authToken,
                                              }),
                                            `${user.email} voltou ao plano Free.`
                                          )
                                        }
                                      >
                                        Tirar o Pro agora
                                      </Button>
                                    )}
                                  </div>
                                  <div class="flex flex-wrap items-end gap-2">
                                    <SelectField
                                      label="Papel"
                                      size="compact"
                                      value={newRole}
                                      onChange={e =>
                                        setNewRole((e.target as HTMLSelectElement).value as Role)
                                      }
                                      options={[
                                        { value: 'student', label: 'Aluno' },
                                        { value: 'mentor', label: 'Mentor' },
                                        { value: 'admin', label: 'Admin' },
                                      ]}
                                    />
                                    <Button
                                      variant="secondary"
                                      size="small"
                                      disabled={busy || newRole === user.role}
                                      onClick={() =>
                                        void runAction(
                                          () =>
                                            adminChangeUserRole(user.id, newRole, reason, {
                                              apiUrl,
                                              authToken,
                                            }),
                                          `Papel de ${user.email} alterado para ${ROLE_LABELS[newRole]}.`
                                        )
                                      }
                                    >
                                      Alterar papel
                                    </Button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          ) : null,
                        ];
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'orders' && (
            <div class="overflow-x-auto border border-border-default rounded-default">
              <table class="w-full text-left text-xs border-collapse">
                <thead class="bg-surface-subtle text-secondary font-medium border-b border-border-default">
                  <tr>
                    <th class="px-3 py-2">Pedido / data</th>
                    <th class="px-3 py-2">Cliente</th>
                    <th class="px-3 py-2">Forma</th>
                    <th class="px-3 py-2">Valor bruto</th>
                    <th class="px-3 py-2">Tarifa</th>
                    <th class="px-3 py-2">Líquido</th>
                    <th class="px-3 py-2">Situação</th>
                    <th class="px-3 py-2 text-right">Estorno</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-border-subtle bg-surface-card text-text">
                  {orders.length === 0 ? (
                    <tr>
                      <td colspan={8} class="p-6 text-center text-secondary">
                        Nenhum pagamento registrado ainda.
                      </td>
                    </tr>
                  ) : (
                    orders.map(order => [
                      <tr key={order.id} class="hover:bg-surface-subtle/50 transition-colors">
                        <td class="px-3 py-2">
                          <div class="flex flex-col">
                            <span class="font-mono text-xs text-secondary">{order.id}</span>
                            <span class="text-xs text-muted">{formatDateBR(order.createdAt)}</span>
                          </div>
                        </td>
                        <td class="px-3 py-2">
                          <span class="truncate block max-w-[180px]">{order.customerEmail}</span>
                        </td>
                        <td class="px-3 py-2">
                          {order.paymentMethod === 'card'
                            ? `Cartão (${order.installments}x)`
                            : 'PIX'}
                        </td>
                        <td class="px-3 py-2 font-medium">
                          {formatCurrencyBRL(order.amountCents)}
                        </td>
                        <td class="px-3 py-2 text-red">-{formatCurrencyBRL(order.feeCents)}</td>
                        <td class="px-3 py-2 font-semibold text-green">
                          {formatCurrencyBRL(order.netAmountCents)}
                        </td>
                        <td class="px-3 py-2">
                          <Badge
                            variant={
                              order.status === 'PAID'
                                ? 'success'
                                : order.status === 'PENDING'
                                  ? 'warning'
                                  : order.status === 'REFUNDED'
                                    ? 'default'
                                    : 'danger'
                            }
                          >
                            {ORDER_STATUS_LABELS[order.status] ?? order.status}
                          </Badge>
                        </td>
                        <td class="px-3 py-2 text-right">
                          {order.status === 'PAID' ? (
                            <Button
                              variant="ghost"
                              size="small"
                              className="text-red hover:bg-red-bg"
                              aria-expanded={refundingOrderId === order.id}
                              onClick={() => {
                                setManagingUserId(null);
                                setReason('');
                                setRefundingOrderId(id => (id === order.id ? null : order.id));
                              }}
                            >
                              {refundingOrderId === order.id ? 'Fechar' : 'Marcar estornado'}
                            </Button>
                          ) : (
                            <span class="text-muted">—</span>
                          )}
                        </td>
                      </tr>,
                      refundingOrderId === order.id ? (
                        <tr key={`${order.id}-refund`} class="bg-surface-subtle/60">
                          <td colspan={8} class="px-3 py-3">
                            <div class="flex flex-col gap-3 max-w-3xl">
                              <p class="m-0 text-xs text-text">
                                Só marque depois de estornar {formatCurrencyBRL(order.amountCents)}{' '}
                                no painel da AbacatePay. A conta de {order.customerEmail} volta ao
                                Free.
                              </p>
                              {reasonField}
                              <div>
                                <Button
                                  variant="danger"
                                  size="small"
                                  disabled={busy}
                                  onClick={() =>
                                    void runAction(
                                      () =>
                                        adminRefundOrder(order.id, reason, { apiUrl, authToken }),
                                      `Pedido ${order.id} marcado como estornado.`
                                    )
                                  }
                                >
                                  Confirmar: já estornei na AbacatePay
                                </Button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : null,
                    ])
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'audit' && (
            <div class="overflow-x-auto border border-border-default rounded-default">
              <table class="w-full text-left text-xs border-collapse">
                <thead class="bg-surface-subtle text-secondary font-medium border-b border-border-default">
                  <tr>
                    <th class="px-3 py-2">Data</th>
                    <th class="px-3 py-2">Quem fez</th>
                    <th class="px-3 py-2">Ação</th>
                    <th class="px-3 py-2">Conta afetada</th>
                    <th class="px-3 py-2">Motivo</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-border-subtle bg-surface-card text-text">
                  {auditLogs.length === 0 ? (
                    <tr>
                      <td colspan={5} class="p-6 text-center text-secondary">
                        Nenhuma ação administrativa registrada ainda.
                      </td>
                    </tr>
                  ) : (
                    auditLogs.map(log => (
                      <tr key={log.id} class="hover:bg-surface-subtle/50 transition-colors">
                        <td class="px-3 py-2 text-secondary whitespace-nowrap">
                          {formatDateBR(log.createdAt)}
                        </td>
                        <td class="px-3 py-2">
                          {emailById.get(log.adminUserId) || log.adminUserId}
                        </td>
                        <td class="px-3 py-2">
                          <Badge variant="default">
                            {AUDIT_ACTION_LABELS[log.action] ?? log.action}
                          </Badge>
                        </td>
                        <td class="px-3 py-2">
                          {log.targetUserId
                            ? emailById.get(log.targetUserId) || log.targetUserId
                            : '—'}
                        </td>
                        <td class="px-3 py-2 max-w-xs">{log.reason}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}

const DATA_HEALTH_EVENTS: Array<[keyof AdminDataHealth['events'], string]> = [
  ['data_state_unreadable', 'Estado ilegível no aparelho'],
  ['sync_replace_blocked', 'Envio que encolheria a nuvem, pedido de confirmação'],
  ['sync_base_required', 'Envio sem base recusado'],
];

/** Saúde dos dados: pega o próximo "aparelho vazio apagou a nuvem" antes do aluno. */
function DataHealthCard({
  health,
  error,
}: {
  health: AdminDataHealth | null;
  error: string | null;
}) {
  return (
    <div class="p-card rounded-default bg-surface-card border border-border-default flex flex-col gap-2 text-xs">
      <span class="font-semibold text-text flex items-center gap-2">
        <Icon name="shield" size={15} /> Saúde dos dados
      </span>
      {error ? (
        <span role="alert" class="text-danger">
          {error}
        </span>
      ) : !health ? (
        <span class="text-secondary">Carregando…</span>
      ) : (
        <>
          <ul class="m-0 p-0 list-none flex flex-wrap gap-x-4 gap-y-1">
            {DATA_HEALTH_EVENTS.map(([key, label]) => {
              const item = health.events[key];
              return (
                <li key={key} class="text-secondary">
                  {label} (30 dias): <strong class="text-text">{item?.total ?? 0}</strong>
                  {item ? ` em ${item.users} ${item.users === 1 ? 'conta' : 'contas'}` : ''}
                </li>
              );
            })}
          </ul>
          {health.shrunkAccounts.length === 0 ? (
            <span class="text-secondary">
              Nenhuma nuvem com menos da metade dos tópicos da maior cópia dos últimos 14 dias.
            </span>
          ) : (
            <div class="flex flex-col gap-1">
              <span class="text-text">
                Nuvens que encolheram mais da metade frente à maior cópia dos últimos 14 dias:
              </span>
              <ul class="m-0 p-0 list-none flex flex-col gap-1">
                {health.shrunkAccounts.map(account => (
                  <li key={account.userId} class="text-secondary">
                    <strong class="text-text">{account.email || account.userId}</strong>:{' '}
                    {account.currentTopics} de {account.peakTopics} tópicos, último envio em{' '}
                    {new Date(account.serverUpdatedAt).toLocaleString('pt-BR', {
                      timeZone: 'America/Sao_Paulo',
                    })}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
