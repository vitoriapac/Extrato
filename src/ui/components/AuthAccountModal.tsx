import { useState } from 'preact/hooks';
import {
  CANCEL_REASONS,
  PRO_TIER_LIMITS,
  type CancelReasonCode,
  type PlanTier,
} from '../../domain/billing/entitlements.js';
import { resolveCancellationRetentionOffer } from '../../domain/billing/retention-offers.js';
import type { SubscriptionBannerState } from '../../domain/billing/subscription-status-banner.js';
import type { UserRole } from '../../auth/saas-auth-service.js';
import { Badge } from '../primitives/badge.js';
import { Button } from '../primitives/button.js';
import { Dialog } from '../primitives/dialog.js';
import { Icon } from '../primitives/icon.js';
import { InputField } from '../primitives/input-field.js';
import { formatRelativeSyncTime } from './CloudSyncBadge.js';
import { ConnectMobileCard } from './ConnectMobileCard.js';
import { CloudVersionsCard, type CloudVersionOption } from './CloudVersionsCard.js';
import { MentorShareCard, type MentorLinkSummary } from './MentorShareCard.js';
import { ReferralCard } from './ReferralCard.js';
import { SubscriptionStatusBanner } from './SubscriptionStatusBanner.js';

export interface AuthAccountModalProps {
  open: boolean;
  onClose: () => void;
  userEmail?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
  role?: UserRole;
  planTier?: PlanTier;
  subscriptionPeriodEnd?: string | null;
  paymentMethod?: 'pix' | 'card' | null;
  cardBrand?: string | null;
  cardLast4?: string | null;
  autoRenew?: boolean;
  cancelAtPeriodEnd?: boolean;
  subscriptionPausedUntil?: string | null;
  isInGracePeriod?: boolean;
  /** Pro vindo do teste grátis de 7 dias (sem pagamento). */
  isTrial?: boolean;
  lastSyncedAt?: string | null;
  onRequestMagicLink?: (email: string) => Promise<{ success: boolean; error?: string }>;
  onGoogleLogin?: () => void;
  onClerkSignIn?: () => void;
  clerkStatus?: 'idle' | 'loading' | 'ready' | 'failed';
  onRetryClerk?: () => void;
  showMagicLink?: boolean;
  onOpenUserProfile?: () => void;
  onOpenAdminPanel?: () => void;
  onSyncNow?: () => void;
  /** Pro: versões diárias na nuvem. */
  onListCloudVersions?: () => Promise<CloudVersionOption[] | null>;
  /** Resumo do estado deste aparelho, para comparar com as versões. */
  getCurrentCloudSummary?: () => NonNullable<CloudVersionOption['summary']> | null;
  onRestoreCloudVersion?: (id: string, label: string) => Promise<boolean>;
  onOpenUpgrade?: () => void;
  onChangePaymentMethod?: () => void;
  onCancelAutoRenew?: (
    reasonCode?: CancelReasonCode
  ) => Promise<{ ok: boolean; error?: string }> | void;
  onPauseAutoRenew?: (
    reasonCode?: CancelReasonCode
  ) => Promise<{ ok: boolean; error?: string }> | void;
  onClaimRetentionDiscount?: (
    reasonCode: CancelReasonCode
  ) => Promise<{ ok: boolean; couponCode?: string; error?: string }>;
  onLogout?: () => void;
  onDeleteAccount?: () => Promise<{ ok: boolean; error?: string }>;
  onExportData?: () => Promise<{ ok: boolean; error?: string }>;
  /** Reembolso em 7 dias (CDC art. 49); o servidor confere o prazo. */
  onRequestRefund?: (reasonCode: CancelReasonCode) => Promise<{ ok: boolean; error?: string }>;
  weeklyDigestOptIn?: boolean;
  onToggleWeeklyDigest?: (enabled: boolean) => void;
  dailyReviewsOptIn?: boolean;
  /** Só para quem tem Pro ativo: sem ele o interruptor não aparece. */
  onToggleDailyReviews?: (enabled: boolean) => void;
  engagementEmailsOptIn?: boolean;
  onToggleEngagementEmails?: (enabled: boolean) => void;
  onOpenShareCard?: () => void;
  statusBanner?: SubscriptionBannerState | null;
  activeSubjectsCount?: number;
  hasLocalData?: boolean;
  referralCode?: string | null;
  referralConvertedCount?: number;
  referralBonusDays?: number;
  onCopyReferral?: (url: string) => void;
  mentorLinks?: readonly MentorLinkSummary[];
  mentorLinksLoading?: boolean;
  onCreateMentorLink?: (
    label?: string
  ) => Promise<{ ok: boolean; shareUrl?: string; error?: string }>;
  onRevokeMentorLink?: (linkId: string) => Promise<{ ok: boolean; error?: string }>;
}

/** O que o Pro libera e onde achar cada recurso; quem paga no PIX decide a renovação vendo esta lista. */
const PRO_INCLUDED_FEATURES: ReadonlyArray<{ label: string; where: string }> = [
  { label: 'Sincronização entre aparelhos', where: 'automática; conecte o celular abaixo' },
  { label: 'Versões diárias na nuvem para restaurar', where: 'nesta tela' },
  {
    label: `Até ${PRO_TIER_LIMITS.maxActiveSubjects} disciplinas e ${PRO_TIER_LIMITS.maxActiveExams} concursos`,
    where: 'Disciplinas',
  },
  { label: 'Simulador "E se?"', where: 'Planejamento › Plano da semana' },
  { label: 'Rendimento por horário do dia', where: 'Desempenho › Ritmo e aderência' },
  { label: 'Tópicos estagnados', where: 'Questões › Análises' },
  { label: 'Banca, ritmo e refeitas', where: 'Questões › Análises' },
  { label: 'Erros viram revisão na Agenda', where: 'Questões › Onde vale insistir' },
  { label: 'Relatório estratégico em PDF', where: 'rodapé › Dados, backup e sincronização' },
  { label: 'Edital em PDF e questões por CSV', where: 'Disciplinas e Questões › Importar' },
  { label: 'Link de acompanhamento para mentor', where: 'nesta tela' },
];

function formatDateBR(isoString?: string | null): string {
  if (!isoString) return '';
  try {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  } catch {
    return '';
  }
}

export function AuthAccountModal({
  open,
  onClose,
  userEmail,
  displayName,
  avatarUrl,
  role = 'user',
  planTier = 'free',
  subscriptionPeriodEnd,
  isTrial = false,
  paymentMethod = 'pix',
  cardBrand,
  cardLast4,
  autoRenew = false,
  cancelAtPeriodEnd = false,
  subscriptionPausedUntil = null,
  isInGracePeriod = false,
  lastSyncedAt,
  onRequestMagicLink,
  onGoogleLogin,
  onClerkSignIn,
  clerkStatus = 'idle',
  onRetryClerk,
  showMagicLink = true,
  onOpenUserProfile,
  onOpenAdminPanel,
  onSyncNow,
  onListCloudVersions,
  getCurrentCloudSummary,
  onRestoreCloudVersion,
  onOpenUpgrade,
  onChangePaymentMethod,
  onCancelAutoRenew,
  onPauseAutoRenew,
  onClaimRetentionDiscount,
  onLogout,
  onDeleteAccount,
  onExportData,
  onRequestRefund,
  weeklyDigestOptIn = false,
  onToggleWeeklyDigest,
  dailyReviewsOptIn = false,
  onToggleDailyReviews,
  engagementEmailsOptIn = true,
  onToggleEngagementEmails,
  onOpenShareCard,
  statusBanner = null,
  activeSubjectsCount,
  hasLocalData = true,
  referralCode = null,
  referralConvertedCount = 0,
  referralBonusDays = 0,
  onCopyReferral,
  mentorLinks = [],
  mentorLinksLoading = false,
  onCreateMentorLink,
  onRevokeMentorLink,
}: AuthAccountModalProps) {
  const [emailInput, setEmailInput] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [refundState, setRefundState] = useState<
    'idle' | 'choosing' | 'confirming' | 'sending' | 'sent'
  >('idle');
  const [selectedRefundReason, setSelectedRefundReason] = useState<CancelReasonCode | null>(null);
  const [refundError, setRefundError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [renewManageState, setRenewManageState] = useState<
    'idle' | 'choosing' | 'submitting' | 'done'
  >('idle');
  const [renewReason, setRenewReason] = useState<CancelReasonCode | null>(null);
  const [renewMessage, setRenewMessage] = useState<string | null>(null);
  const [renewError, setRenewError] = useState<string | null>(null);
  const [claimingDiscount, setClaimingDiscount] = useState(false);
  const [discountError, setDiscountError] = useState<string | null>(null);

  async function handleClaimDiscount(reasonCode: CancelReasonCode) {
    if (!onClaimRetentionDiscount || claimingDiscount) return;
    setClaimingDiscount(true);
    setDiscountError(null);
    const res = await onClaimRetentionDiscount(reasonCode);
    setClaimingDiscount(false);
    if (!res.ok) {
      setDiscountError(res.error || 'Não foi possível aplicar o desconto de 20% agora.');
    }
  }

  function renderRetentionOfferCard(reason: CancelReasonCode | null) {
    if (!reason) return null;
    const offer = resolveCancellationRetentionOffer(reason, {
      canPauseAutoRenew: Boolean(autoRenew && onPauseAutoRenew),
    });
    if (!offer) return null;
    const hasDiscountPrimary = Boolean(offer.discountPercent && onClaimRetentionDiscount);
    const hasDiscountSecondary = Boolean(
      offer.secondaryDiscountPercent && onClaimRetentionDiscount
    );
    if (!offer.primaryCtaLabel && !hasDiscountSecondary) return null;

    return (
      <div class="p-3 rounded-default border border-highlight-strong/60 bg-surface-highlight flex flex-col gap-2">
        <span class="text-xs font-semibold text-content-primary">{offer.headline}</span>
        <p class="text-xs text-content-secondary m-0 leading-relaxed">{offer.body}</p>
        <div class="flex flex-wrap gap-2">
          {hasDiscountPrimary ? (
            <Button
              variant="cta"
              size="small"
              disabled={claimingDiscount}
              onClick={() => void handleClaimDiscount(reason)}
              className="rounded"
            >
              {claimingDiscount ? 'Gerando 20% OFF…' : offer.primaryCtaLabel}
            </Button>
          ) : offer.offersPauseFallback && onPauseAutoRenew ? (
            <Button
              variant="secondary"
              size="small"
              disabled={renewManageState === 'submitting'}
              onClick={() => void handleManageAutoRenew('pause')}
              className="rounded"
            >
              {offer.primaryCtaLabel}
            </Button>
          ) : null}
          {hasDiscountSecondary && (
            <Button
              variant="cta"
              size="small"
              disabled={claimingDiscount}
              onClick={() => void handleClaimDiscount(reason)}
              className="rounded"
            >
              {claimingDiscount ? 'Gerando 20% OFF…' : offer.secondaryDiscountLabel}
            </Button>
          )}
        </div>
        {discountError && (
          <p role="alert" class="text-xs text-danger m-0">
            {discountError}
          </p>
        )}
      </div>
    );
  }

  async function handleManageAutoRenew(mode: 'cancel' | 'pause') {
    const handler = mode === 'pause' ? onPauseAutoRenew : onCancelAutoRenew;
    if (!handler || renewManageState === 'submitting') return;
    setRenewManageState('submitting');
    setRenewError(null);
    const res = await handler(renewReason ?? undefined);
    if (!res || res.ok) {
      setRenewManageState('done');
      setRenewMessage(
        mode === 'pause'
          ? 'Renovação pausada por 30 dias. Seu acesso Pro segue ativo até o fim do período já pago.'
          : 'Renovação automática cancelada. Seu acesso Pro continua normalmente até o fim do período atual.'
      );
    } else {
      setRenewManageState('choosing');
      setRenewError(res.error || 'Não foi possível atualizar a renovação agora.');
    }
  }

  async function handleConfirmRefund() {
    if (!onRequestRefund || !selectedRefundReason || refundState !== 'confirming') return;
    setRefundState('sending');
    setRefundError(null);
    const result = await onRequestRefund(selectedRefundReason);
    if (result.ok) {
      setRefundState('sent');
    } else {
      setRefundState('choosing');
      setRefundError(result.error || 'Não foi possível registrar o pedido agora.');
    }
  }

  async function handleExportData() {
    if (!onExportData || exporting) return;
    setExporting(true);
    setExportError(null);
    const result = await onExportData();
    setExporting(false);
    if (!result.ok) setExportError(result.error || 'Não foi possível reunir seus dados agora.');
  }

  async function handleConfirmDeleteAccount() {
    if (!onDeleteAccount || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    const result = await onDeleteAccount();
    setDeleting(false);
    if (!result.ok) {
      setDeleteError(result.error || 'Não foi possível excluir a conta agora.');
      return;
    }
    setDeleteConfirmOpen(false);
  }

  const isAuthenticated = Boolean(userEmail);
  const isPaid = planTier === 'pro' || planTier === 'mentor';
  const isAdmin = role === 'admin';
  const expirationFormatted = formatDateBR(subscriptionPeriodEnd);

  async function handleSubmit(e: Event) {
    e.preventDefault();
    if (!onRequestMagicLink) return;
    setStatusMessage(null);
    setErrorMessage(null);
    const trimmedEmail = emailInput.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMessage('Informe um endereço de e-mail válido.');
      return;
    }
    setIsSending(true);
    try {
      const result = await onRequestMagicLink(trimmedEmail);
      if (result.success) {
        setStatusMessage(
          'Enviamos um link de acesso para o seu e-mail. Basta clicar nele para conectar e sincronizar seus estudos.'
        );
      } else {
        setErrorMessage(result.error || 'Não foi possível enviar o link de acesso.');
      }
    } finally {
      setIsSending(false);
    }
  }

  const initials = displayName
    ? displayName.slice(0, 2).toUpperCase()
    : userEmail
      ? userEmail.slice(0, 2).toUpperCase()
      : 'EE';

  return (
    <Dialog
      open={open}
      onClose={onClose}
      variant="saas"
      title={isAuthenticated ? 'Sua Conta e Assinatura' : 'Entrar ou criar conta'}
      description={
        isAuthenticated
          ? 'Gerencie assinatura, sincronização e exportação dos seus registros.'
          : 'Crie sua conta grátis ou entre para usar sua assinatura Pro.'
      }
      headerLeading={
        <span class="grid size-10 place-items-center rounded-full bg-highlight text-on-highlight shrink-0">
          <Icon name={isAuthenticated ? 'shield-check' : 'login'} size={20} />
        </span>
      }
      maxWidth={isAuthenticated ? '2xl' : 'lg'}
      aria-label="Gerenciar conta, assinatura e sincronização na nuvem"
    >
      {isAuthenticated ? (
        <div class="flex flex-col gap-5 text-content-primary">
          {/* Card Principal do Usuário */}
          <div class="p-4 rounded-default border border-border-default bg-surface-subtle/70 flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <div
                class={`w-12 h-12 rounded-full overflow-hidden bg-surface-card border border-border-default flex items-center justify-center shrink-0 ${
                  isPaid ? 'ring-2 ring-highlight/70' : ''
                }`}
              >
                {avatarUrl && !imgError ? (
                  <img
                    src={avatarUrl}
                    alt={displayName || userEmail || 'Avatar'}
                    onError={() => setImgError(true)}
                    referrerPolicy="no-referrer"
                    class="w-full h-full object-cover"
                  />
                ) : (
                  <span class="text-sm font-semibold text-content-primary select-none">
                    {initials}
                  </span>
                )}
              </div>
              <div class="flex flex-col gap-0.5 min-w-0">
                <span class="text-xs text-content-secondary">Conectado como</span>
                <strong class="text-base font-semibold text-content-primary truncate">
                  {displayName || userEmail}
                </strong>
                {displayName && userEmail && (
                  <span class="text-xs text-content-secondary truncate">{userEmail}</span>
                )}
                {lastSyncedAt && (
                  <span class="text-xs text-content-secondary" title={lastSyncedAt}>
                    Última sincronização: {formatRelativeSyncTime(lastSyncedAt).toLowerCase()}
                  </span>
                )}
              </div>
            </div>
            <div class="flex flex-col items-end gap-1.5">
              <Badge
                variant={isPaid ? 'highlight' : 'default'}
                icon={isPaid ? 'crown' : false}
                className="rounded"
              >
                {isPaid ? (isTrial ? 'Teste grátis do Pro' : 'Plano Pro Ativo') : 'Plano Gratuito'}
              </Badge>
              {isAdmin && (
                <Badge variant="warning" icon="shield-check" className="rounded">
                  Administrador
                </Badge>
              )}
            </div>
          </div>

          {/* Aviso de trial / vencimento PIX / retorno pós-teste */}
          {statusBanner && onOpenUpgrade && (
            <SubscriptionStatusBanner
              banner={statusBanner}
              variant="card"
              activeSubjectsCount={activeSubjectsCount}
              onAction={onOpenUpgrade}
            />
          )}

          {/* Convite dedicado ao Plano Pro quando no Gratuito (oculto se o banner pós-teste já exibe o CTA) */}
          {!isPaid && onOpenUpgrade && statusBanner?.kind !== 'trial_expired' && (
            <div class="p-4 rounded-default border-2 border-highlight-strong/50 bg-surface-highlight flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div class="flex items-start gap-3">
                <span class="grid size-8 place-items-center rounded-full bg-highlight text-on-highlight shrink-0 mt-0.5">
                  <Icon name="crown" size={16} />
                </span>
                <div class="flex flex-col gap-0.5">
                  <strong class="text-sm font-semibold text-content-primary">
                    Libere a nuvem e editais completos no Pro
                  </strong>
                  <span class="text-xs text-content-secondary leading-relaxed">
                    Sincronize dois aparelhos, cadastre até 100 disciplinas e use o simulador "E
                    se?".
                  </span>
                </div>
              </div>
              <Button
                variant="cta"
                size="default"
                iconRight="arrow-right"
                onClick={onOpenUpgrade}
                className="shrink-0 whitespace-nowrap rounded px-5"
              >
                Conhecer o Plano Pro
              </Button>
            </div>
          )}

          {/* Alerta de Período de Tolerância (Grace Period) */}
          {isInGracePeriod && (
            <div
              role="alert"
              class="p-4 rounded-default border border-amber/45 bg-amber-bg text-amber flex items-start gap-3 text-xs"
            >
              <span class="inline-flex h-4 items-center shrink-0 mt-0.5">
                <Icon name="alert-triangle" size={18} class="shrink-0" />
              </span>
              <div class="flex flex-col gap-1.5">
                <strong class="font-semibold text-sm">Período de tolerância ativo (3 dias)</strong>
                <p class="m-0 leading-relaxed">
                  Identificamos uma pendência na renovação do seu cartão. Seus recursos Pro
                  continuam liberados, mas atualize sua forma de pagamento ou quite via PIX para não
                  perder a sincronização na nuvem.
                </p>
                {onChangePaymentMethod && (
                  <button
                    type="button"
                    onClick={onChangePaymentMethod}
                    class="self-start underline underline-offset-2 font-semibold cursor-pointer bg-transparent border-0 p-0 text-amber hover:opacity-80"
                  >
                    Regularizar pagamento agora
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Painel de Autoatendimento da Assinatura Pro */}
          {isPaid && (
            <div class="p-4 rounded-default border border-border-default bg-surface-card flex flex-col gap-3">
              <div class="flex flex-wrap items-center justify-between gap-2 border-b border-border-default pb-2.5">
                <span class="text-xs font-semibold uppercase tracking-wide text-content-secondary">
                  Detalhes do Plano Pro
                </span>
                {expirationFormatted && (
                  <span class="text-xs font-data text-highlight-text font-medium">
                    {isTrial
                      ? `Teste termina em: ${expirationFormatted}`
                      : autoRenew
                        ? `Próxima renovação: ${expirationFormatted}`
                        : `Acesso ativo até: ${expirationFormatted}`}
                  </span>
                )}
              </div>

              <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div class="flex items-center gap-3">
                  <span class="grid size-8 place-items-center rounded-full bg-highlight-bg text-highlight-text shrink-0">
                    <Icon name={paymentMethod === 'card' ? 'credit-card' : 'bolt'} size={16} />
                  </span>
                  <div class="flex flex-col">
                    <span class="text-xs font-semibold text-content-primary">
                      {isTrial
                        ? 'Teste grátis, sem cartão'
                        : paymentMethod === 'card'
                          ? `Cartão de Crédito ${cardBrand ? cardBrand.toUpperCase() : ''} ${cardLast4 ? `(final •••• ${cardLast4})` : ''}`.trim()
                          : 'PIX Instantâneo Pré-pago'}
                    </span>
                    <span class="text-xs text-content-secondary">
                      {isTrial
                        ? 'Sem cobrança: no fim do teste você volta ao Gratuito, com os dados no aparelho'
                        : paymentMethod === 'card'
                          ? autoRenew
                            ? 'Renovação automática ativa'
                            : subscriptionPausedUntil
                              ? `Renovação pausada até ${formatDateBR(subscriptionPausedUntil)}`
                              : cancelAtPeriodEnd
                                ? 'Cancelamento programado para o final do período'
                                : 'Pagamento único no cartão (sem renovação automática)'
                          : 'Sem renovação automática. A renovação abre 7 dias antes do vencimento'}
                    </span>
                  </div>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                  {onChangePaymentMethod && (paymentMethod === 'card' || isInGracePeriod) && (
                    <Button
                      variant="secondary"
                      size="small"
                      onClick={onChangePaymentMethod}
                      className="rounded"
                    >
                      Trocar método
                    </Button>
                  )}
                  {autoRenew &&
                    (onCancelAutoRenew || onPauseAutoRenew) &&
                    renewManageState === 'idle' && (
                      <Button
                        variant="ghost"
                        size="small"
                        onClick={() => {
                          setRenewError(null);
                          setRenewManageState('choosing');
                        }}
                        className="rounded"
                      >
                        Cancelar renovação
                      </Button>
                    )}
                </div>
              </div>

              <div class="flex flex-col gap-1.5 border-t border-border-default pt-3">
                <span class="text-xs font-semibold text-content-primary">
                  O que o seu Pro libera
                </span>
                <ul
                  aria-label="Recursos do seu Pro"
                  class="m-0 p-0 list-none grid gap-1 sm:grid-cols-2"
                >
                  {PRO_INCLUDED_FEATURES.map(item => (
                    <li key={item.label} class="flex gap-1.5 text-xs leading-snug">
                      <Icon name="check" size={14} class="mt-0.5 shrink-0 text-highlight-text" />
                      <span>
                        <span class="text-content-primary">{item.label}</span>{' '}
                        <span class="text-content-secondary">· {item.where}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {renewManageState === 'choosing' || renewManageState === 'submitting' ? (
                <div
                  role="group"
                  aria-labelledby="renew-manage-label"
                  class="p-3.5 rounded-default border border-border-default bg-surface-subtle flex flex-col gap-2.5"
                >
                  <span id="renew-manage-label" class="text-xs font-medium text-content-primary">
                    Quer pausar a próxima cobrança ou cancelar a renovação automática? Seu acesso
                    atual segue até o vencimento.
                  </span>
                  <div class="flex flex-wrap gap-1.5">
                    {CANCEL_REASONS.map(reason => (
                      <Button
                        key={reason.code}
                        variant={renewReason === reason.code ? 'tonal' : 'secondary'}
                        size="small"
                        disabled={renewManageState === 'submitting'}
                        onClick={() => {
                          setDiscountError(null);
                          setRenewReason(reason.code);
                        }}
                        className="rounded"
                      >
                        {reason.label}
                      </Button>
                    ))}
                  </div>
                  {renderRetentionOfferCard(renewReason)}
                  <div class="flex flex-wrap gap-2 pt-1">
                    {onPauseAutoRenew && (
                      <Button
                        variant="secondary"
                        size="small"
                        disabled={renewManageState === 'submitting'}
                        onClick={() => void handleManageAutoRenew('pause')}
                        className="rounded"
                      >
                        Pausar por 30 dias
                      </Button>
                    )}
                    {onCancelAutoRenew && (
                      <Button
                        variant="danger"
                        size="small"
                        disabled={renewManageState === 'submitting'}
                        onClick={() => void handleManageAutoRenew('cancel')}
                        className="rounded"
                      >
                        {renewManageState === 'submitting' ? 'Salvando…' : 'Confirmar cancelamento'}
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="small"
                      disabled={renewManageState === 'submitting'}
                      onClick={() => {
                        setRenewReason(null);
                        setRenewError(null);
                        setRenewManageState('idle');
                      }}
                      className="rounded"
                    >
                      Voltar
                    </Button>
                  </div>
                  {renewError && (
                    <p role="alert" class="text-xs text-danger m-0">
                      {renewError}
                    </p>
                  )}
                </div>
              ) : renewManageState === 'done' && renewMessage ? (
                <p role="status" class="text-xs text-content-primary m-0">
                  {renewMessage}
                </p>
              ) : null}

              {!isTrial && onRequestRefund && (
                <div class="flex flex-col gap-2 border-t border-border-default pt-3">
                  {refundState === 'sent' ? (
                    <p role="status" class="text-xs text-content-primary m-0">
                      Pedido de reembolso recebido. Você recebe a confirmação por e-mail, e a
                      devolução integral sai pelo mesmo meio do pagamento.
                    </p>
                  ) : refundState === 'idle' ? (
                    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span class="text-xs text-content-secondary">
                        Reembolso integral em até 7 dias após o pagamento.
                      </span>
                      <Button
                        variant="ghost"
                        size="small"
                        onClick={() => setRefundState('choosing')}
                        className="rounded self-start sm:self-auto"
                      >
                        Pedir reembolso
                      </Button>
                    </div>
                  ) : refundState === 'confirming' ? (
                    <div
                      role="alert"
                      class="p-3 rounded-default border border-amber/40 bg-amber-bg flex flex-col gap-2.5"
                    >
                      {renderRetentionOfferCard(selectedRefundReason)}
                      <p class="text-xs text-amber m-0 leading-relaxed">
                        Pedir o reembolso integral deste pagamento? Quando o estorno for concluído,
                        sua conta volta ao plano Gratuito e os estudos neste navegador continuam
                        aqui.
                      </p>
                      <div class="flex flex-wrap gap-2">
                        <Button
                          variant="danger"
                          size="small"
                          onClick={() => void handleConfirmRefund()}
                          className="rounded"
                        >
                          Confirmar reembolso
                        </Button>
                        <Button
                          variant="ghost"
                          size="small"
                          onClick={() => {
                            setSelectedRefundReason(null);
                            setRefundState('choosing');
                          }}
                          className="rounded"
                        >
                          Voltar
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div
                      role="group"
                      aria-labelledby="refund-reason-label"
                      class="flex flex-col gap-2"
                    >
                      <span id="refund-reason-label" class="text-xs text-content-secondary">
                        {refundState === 'sending'
                          ? 'Enviando pedido…'
                          : 'Qual o principal motivo? Selecione para confirmar.'}
                      </span>
                      <div class="flex flex-wrap gap-1.5">
                        {CANCEL_REASONS.map(reason => (
                          <Button
                            key={reason.code}
                            variant="secondary"
                            size="small"
                            disabled={refundState === 'sending'}
                            onClick={() => {
                              setSelectedRefundReason(reason.code);
                              setRefundState('confirming');
                            }}
                            className="rounded"
                          >
                            {reason.label}
                          </Button>
                        ))}
                        <Button
                          variant="ghost"
                          size="small"
                          disabled={refundState === 'sending'}
                          onClick={() => setRefundState('idle')}
                          className="rounded"
                        >
                          Voltar
                        </Button>
                      </div>
                    </div>
                  )}
                  {refundError && (
                    <p role="alert" class="text-xs text-danger m-0">
                      {refundError}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Conectar celular em 10s (QR Code) + Mentor + Programa de indicação (+30 dias) */}
          {isPaid && <ConnectMobileCard />}
          {isPaid && onListCloudVersions && onRestoreCloudVersion && (
            <CloudVersionsCard
              onList={onListCloudVersions}
              onRestore={onRestoreCloudVersion}
              getCurrent={getCurrentCloudSummary}
            />
          )}
          {isPaid && onCreateMentorLink && onRevokeMentorLink && (
            <MentorShareCard
              links={mentorLinks}
              loading={mentorLinksLoading}
              onCreateLink={onCreateMentorLink}
              onRevokeLink={onRevokeMentorLink}
            />
          )}
          {referralCode && (
            <ReferralCard
              referralCode={referralCode}
              convertedCount={referralConvertedCount}
              bonusDays={referralBonusDays}
              onCopyReferral={onCopyReferral}
            />
          )}

          {/* Preferência de Resumo Semanal */}
          {onToggleWeeklyDigest && (
            <div class="p-4 rounded-default border border-border-default bg-surface-subtle/70 flex items-center justify-between gap-3">
              <div class="flex flex-col gap-0.5">
                <span class="text-sm font-semibold text-content-primary">
                  Resumo semanal por e-mail
                </span>
                <span class="text-xs text-content-secondary">
                  Receba seu extrato da semana às segundas-feiras (horas líquidas, sequência e
                  acerto).
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={weeklyDigestOptIn}
                aria-label="Receber resumo semanal por e-mail às segundas-feiras"
                onClick={() => onToggleWeeklyDigest(!weeklyDigestOptIn)}
                class={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-highlight-strong ${
                  weeklyDigestOptIn
                    ? 'bg-highlight border-highlight-strong'
                    : 'bg-surface-card border-border-control'
                }`}
              >
                <span
                  class={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                    weeklyDigestOptIn
                      ? 'translate-x-5 bg-on-highlight'
                      : 'translate-x-1 bg-content-secondary'
                  }`}
                />
              </button>
            </div>
          )}

          {/* Lembrete diário de revisões (Pro, desligado por padrão) */}
          {onToggleDailyReviews && (
            <div class="p-4 rounded-default border border-border-default bg-surface-subtle/70 flex items-center justify-between gap-3">
              <div class="flex flex-col gap-0.5">
                <span class="text-sm font-semibold text-content-primary">
                  Lembrete diário de revisões
                </span>
                <span class="text-xs text-content-secondary">
                  Um e-mail pela manhã nos dias com revisão vencida, em qualquer celular. O app
                  envia só quantas revisões vencem em cada dia.
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={dailyReviewsOptIn}
                aria-label="Receber lembrete diário de revisões por e-mail"
                onClick={() => onToggleDailyReviews(!dailyReviewsOptIn)}
                class={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-highlight-strong ${
                  dailyReviewsOptIn
                    ? 'bg-highlight border-highlight-strong'
                    : 'bg-surface-card border-border-control'
                }`}
              >
                <span
                  class={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                    dailyReviewsOptIn
                      ? 'translate-x-5 bg-on-highlight'
                      : 'translate-x-1 bg-content-secondary'
                  }`}
                />
              </button>
            </div>
          )}

          {/* E-mails de acompanhamento (ligados por padrão) */}
          {onToggleEngagementEmails && (
            <div class="p-4 rounded-default border border-border-default bg-surface-subtle/70 flex items-center justify-between gap-3">
              <div class="flex flex-col gap-0.5">
                <span class="text-sm font-semibold text-content-primary">
                  E-mails de acompanhamento
                </span>
                <span class="text-xs text-content-secondary">
                  Primeira sessão, revisões acumuladas, marcos, retomada após 7 dias parado e reta
                  final da prova. Para isso, o app envia só contagens (horas, sessões, sequência,
                  revisões) e as datas do último estudo e da prova.
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={engagementEmailsOptIn}
                aria-label="Receber e-mails de acompanhamento dos estudos"
                onClick={() => onToggleEngagementEmails(!engagementEmailsOptIn)}
                class={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-highlight-strong ${
                  engagementEmailsOptIn
                    ? 'bg-highlight border-highlight-strong'
                    : 'bg-surface-card border-border-control'
                }`}
              >
                <span
                  class={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                    engagementEmailsOptIn
                      ? 'translate-x-5 bg-on-highlight'
                      : 'translate-x-1 bg-content-secondary'
                  }`}
                />
              </button>
            </div>
          )}

          {/* Barra de Ações Rápidas */}
          <div class="flex flex-col gap-3 pt-3 border-t border-border-default">
            <div class="flex flex-wrap items-center gap-2">
              {onOpenUserProfile && (
                <Button
                  variant="secondary"
                  size="small"
                  iconLeft="photo"
                  onClick={onOpenUserProfile}
                  className="rounded"
                >
                  Perfil e foto
                </Button>
              )}
              {onOpenShareCard && (
                <Button
                  variant="secondary"
                  size="small"
                  iconLeft="download"
                  onClick={onOpenShareCard}
                  className="rounded"
                >
                  Extrato da Semana (PNG)
                </Button>
              )}
              {isPaid && onSyncNow && (
                <Button
                  variant="tonal"
                  size="small"
                  iconLeft="refresh"
                  onClick={onSyncNow}
                  className="rounded"
                >
                  Sincronizar agora
                </Button>
              )}
              {isAdmin && onOpenAdminPanel && (
                <Button
                  variant="secondary"
                  size="small"
                  iconLeft="shield"
                  onClick={onOpenAdminPanel}
                  className="rounded"
                >
                  Painel Admin
                </Button>
              )}
              {onExportData && (
                <Button
                  variant="ghost"
                  size="small"
                  iconLeft="download"
                  onClick={() => void handleExportData()}
                  disabled={exporting}
                  className="rounded"
                >
                  {exporting ? 'Reunindo seus dados…' : 'Baixar meus dados'}
                </Button>
              )}
              {onLogout && (
                <Button
                  variant="ghost"
                  size="small"
                  iconLeft="logout"
                  onClick={onLogout}
                  className="rounded"
                >
                  Sair da conta
                </Button>
              )}
            </div>

            {exportError && (
              <p role="alert" class="text-xs text-danger m-0">
                {exportError}
              </p>
            )}

            <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border-subtle">
              <a
                href="/ajuda"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex min-h-touch items-center text-xs text-content-secondary hover:text-content-primary underline underline-offset-2"
              >
                Central de ajuda: PIX, reembolso, sincronização e exclusão de conta
              </a>

              {onDeleteAccount && !deleteConfirmOpen && (
                <Button
                  variant="ghost"
                  size="small"
                  onClick={() => setDeleteConfirmOpen(true)}
                  disabled={deleting}
                  className="rounded text-red hover:bg-red-bg hover:text-red"
                >
                  Excluir conta e dados na nuvem
                </Button>
              )}
            </div>

            {onDeleteAccount && deleteConfirmOpen && (
              <div
                role="alert"
                class="p-3.5 rounded-default border border-red/40 bg-red-bg flex flex-col gap-2.5"
              >
                <p class="text-xs text-red m-0 leading-relaxed">
                  Excluir sua conta apaga o perfil, a assinatura e os dados salvos na nuvem. Os
                  estudos guardados neste navegador continuam aqui. Não dá para desfazer.
                </p>
                <div class="flex flex-wrap gap-2">
                  <Button
                    variant="danger"
                    size="small"
                    disabled={deleting}
                    onClick={() => void handleConfirmDeleteAccount()}
                    className="rounded"
                  >
                    {deleting ? 'Excluindo conta…' : 'Confirmar exclusão da conta'}
                  </Button>
                  <Button
                    variant="ghost"
                    size="small"
                    disabled={deleting}
                    onClick={() => setDeleteConfirmOpen(false)}
                    className="rounded"
                  >
                    Cancelar
                  </Button>
                </div>
              </div>
            )}

            {deleteError && (
              <p role="alert" class="text-xs text-danger m-0">
                {deleteError}
              </p>
            )}
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate class="flex flex-col gap-5 text-content-primary">
          <p class="text-sm text-content-secondary leading-relaxed m-0">
            {hasLocalData
              ? 'Seus dados já estão salvos neste navegador. Com a conta grátis você recebe o resumo semanal por e-mail. No Pro, seus estudos ganham backup automático na nuvem e sincronizam entre computador e celular.'
              : 'Você pode começar agora sem conta — seus estudos ficam salvos neste navegador. Crie sua conta grátis para receber o resumo semanal por e-mail ou sincronizar na nuvem no Pro.'}
          </p>

          <ul class="grid grid-cols-1 sm:grid-cols-3 gap-3 list-none m-0 p-0">
            <li class="p-3 rounded-default border border-border-default bg-surface-subtle/60 flex items-center gap-2.5">
              <span class="grid size-7 place-items-center rounded-full bg-info-bg text-accent shrink-0">
                <Icon name="inbox" size={14} />
              </span>
              <span class="text-xs text-content-secondary leading-snug">
                Resumo semanal por e-mail
              </span>
            </li>
            <li class="p-3 rounded-default border border-border-default bg-surface-subtle/60 flex items-center gap-2.5">
              <span class="grid size-7 place-items-center rounded-full bg-info-bg text-accent shrink-0">
                <Icon name="cloud" size={14} />
              </span>
              <span class="text-xs text-content-secondary leading-snug">
                Nuvem e sincronização no Pro
              </span>
            </li>
            <li class="p-3 rounded-default border border-border-default bg-surface-subtle/60 flex items-center gap-2.5">
              <span class="grid size-7 place-items-center rounded-full bg-info-bg text-accent shrink-0">
                <Icon name="shield-check" size={14} />
              </span>
              <span class="text-xs text-content-secondary leading-snug">
                Dados locais preservados
              </span>
            </li>
          </ul>

          {onClerkSignIn ? (
            <div class="p-4 rounded-default border border-highlight-strong/40 bg-surface-highlight flex flex-col gap-3">
              <span class="text-xs font-semibold text-content-primary">Acesso Rápido e Seguro</span>
              <Button
                variant="cta"
                size="touch"
                onClick={onClerkSignIn}
                iconLeft="login"
                className="w-full rounded"
              >
                Entrar ou criar conta (Google, e-mail e senha)
              </Button>
            </div>
          ) : clerkStatus === 'loading' ? (
            <div
              role="status"
              class="min-h-[76px] p-4 rounded-default border border-border-default bg-surface-subtle/60 flex items-center gap-2.5 text-xs text-content-secondary"
            >
              <Icon name="loader-2" size={16} class="animate-spin text-accent shrink-0" />
              <span>Carregando login seguro…</span>
            </div>
          ) : clerkStatus === 'failed' ? (
            <div
              role="alert"
              class={`p-4 rounded-default border text-xs flex flex-col gap-3 ${
                showMagicLink
                  ? 'border-border-default bg-surface-subtle text-content-primary'
                  : 'border-red/40 bg-red-bg text-red'
              }`}
            >
              <div class="flex items-start gap-2.5">
                <span class="inline-flex h-4 items-center shrink-0 mt-0.5">
                  <Icon
                    name={showMagicLink ? 'info' : 'alert-circle'}
                    size={16}
                    class={`shrink-0 ${showMagicLink ? 'text-heading' : ''}`}
                  />
                </span>
                <span class="leading-relaxed">
                  {showMagicLink
                    ? 'O login rápido externo não pôde ser carregado neste navegador. Você pode entrar normalmente usando o link de acesso por e-mail logo abaixo ou continuar usando o app offline.'
                    : 'Não foi possível carregar o serviço de login. Verifique sua conexão ou desative bloqueadores de conteúdo para este site.'}
                </span>
              </div>
              {onRetryClerk && (
                <div>
                  <Button
                    variant="secondary"
                    size="small"
                    iconLeft="refresh"
                    onClick={onRetryClerk}
                    className="rounded"
                  >
                    Tentar novamente
                  </Button>
                </div>
              )}
            </div>
          ) : null}

          {showMagicLink && (
            <>
              <div class="relative flex py-1 items-center">
                <div class="flex-grow border-t border-border-default" />
                <span class="flex-shrink mx-3 text-xs text-content-secondary uppercase font-medium">
                  Ou receba um link de acesso por e-mail
                </span>
                <div class="flex-grow border-t border-border-default" />
              </div>

              <InputField
                id="saasAuthEmailInput"
                label="Seu e-mail de estudante"
                fullWidth
                type="email"
                required
                value={emailInput}
                onInput={e => setEmailInput((e.target as HTMLInputElement).value)}
                placeholder="voce@exemplo.com.br"
              />

              {statusMessage && (
                <div
                  role="status"
                  class="p-3.5 rounded-default border border-green/35 bg-green-bg text-green text-xs flex items-start gap-2"
                >
                  <span class="inline-flex h-4 items-center shrink-0">
                    <Icon name="circle-check" size={16} class="shrink-0" />
                  </span>
                  <span>{statusMessage}</span>
                </div>
              )}

              {errorMessage && (
                <div
                  role="alert"
                  class="p-3.5 rounded-default border border-red/40 bg-red-bg text-red text-xs flex items-start gap-2"
                >
                  <span class="inline-flex h-4 items-center shrink-0">
                    <Icon name="alert-circle" size={16} class="shrink-0" />
                  </span>
                  <div class="flex flex-col gap-1">
                    <span>{errorMessage}</span>
                    <span class="text-content-secondary">
                      {onClerkSignIn
                        ? 'Confira o formato do e-mail digitado ou tente o acesso rápido acima.'
                        : 'Confira o e-mail digitado ou continue sem conta — seus estudos já ficam salvos neste navegador.'}
                    </span>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Aviso de Termos de Uso e LGPD */}
          <p class="text-xs text-content-secondary text-center leading-relaxed m-0">
            Ao entrar ou se cadastrar, você concorda com os{' '}
            <a
              href="/app?legal=terms"
              target="_blank"
              rel="noopener noreferrer"
              class="text-content-secondary hover:text-content-primary underline underline-offset-2"
            >
              Termos de Uso
            </a>{' '}
            e a{' '}
            <a
              href="/app?legal=privacy"
              target="_blank"
              rel="noopener noreferrer"
              class="text-content-secondary hover:text-content-primary underline underline-offset-2"
            >
              Política de Privacidade (LGPD)
            </a>
            .
          </p>

          {showMagicLink && (
            <div class="flex flex-col sm:flex-row items-center justify-between gap-2 pt-3 border-t border-border-default">
              <Button
                variant="ghost"
                size="small"
                onClick={onClose}
                className="w-full sm:w-auto shrink-0 sm:whitespace-nowrap rounded text-content-secondary"
              >
                Continuar sem conta (salvar neste navegador)
              </Button>
              <div class="flex flex-col sm:flex-row items-center justify-end gap-2 w-full sm:w-auto">
                {onGoogleLogin && (
                  <Button
                    variant="secondary"
                    onClick={onGoogleLogin}
                    className="w-full sm:w-auto rounded"
                  >
                    Continuar com Google
                  </Button>
                )}
                <Button
                  type="submit"
                  variant="cta"
                  disabled={isSending}
                  className="w-full sm:w-auto rounded px-6"
                >
                  {isSending ? 'Enviando link...' : 'Receber link de acesso'}
                </Button>
              </div>
            </div>
          )}
        </form>
      )}
    </Dialog>
  );
}
