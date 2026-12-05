import { useState } from 'preact/hooks';
import { CANCEL_REASONS, type CancelReasonCode, type PlanTier } from '../../domain/billing/entitlements.js';
import type { UserRole } from '../../auth/saas-auth-service.js';
import { Badge } from '../primitives/badge.js';
import { Button } from '../primitives/button.js';
import { Dialog } from '../primitives/dialog.js';
import { Icon } from '../primitives/icon.js';
import { InputField } from '../primitives/input-field.js';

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
  onOpenUpgrade?: () => void;
  onChangePaymentMethod?: () => void;
  onCancelAutoRenew?: () => void;
  onLogout?: () => void;
  onDeleteAccount?: () => Promise<{ ok: boolean; error?: string }>;
  onExportData?: () => Promise<{ ok: boolean; error?: string }>;
  /** Reembolso em 7 dias (CDC art. 49); o servidor confere o prazo. */
  onRequestRefund?: (reasonCode: CancelReasonCode) => Promise<{ ok: boolean; error?: string }>;
  weeklyDigestOptIn?: boolean;
  onToggleWeeklyDigest?: (enabled: boolean) => void;
  onOpenShareCard?: () => void;
}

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
  onOpenUpgrade,
  onChangePaymentMethod,
  onCancelAutoRenew,
  onLogout,
  onDeleteAccount,
  onExportData,
  onRequestRefund,
  weeklyDigestOptIn = false,
  onToggleWeeklyDigest,
  onOpenShareCard,
}: AuthAccountModalProps) {
  const [emailInput, setEmailInput] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [refundState, setRefundState] = useState<'idle' | 'choosing' | 'sending' | 'sent'>('idle');
  const [refundError, setRefundError] = useState<string | null>(null);

  async function handleRequestRefund(reasonCode: CancelReasonCode) {
    if (!onRequestRefund || refundState !== 'choosing') return;
    const confirmed = window.confirm(
      'Pedir o reembolso integral deste pagamento? Quando o estorno for concluído, sua conta volta ao plano Gratuito. Os estudos neste navegador continuam aqui.'
    );
    if (!confirmed) return;
    setRefundState('sending');
    setRefundError(null);
    const result = await onRequestRefund(reasonCode);
    if (result.ok) {
      setRefundState('sent');
    } else {
      setRefundState('choosing');
      setRefundError(result.error || 'Não foi possível registrar o pedido agora.');
    }
  }

  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  async function handleExportData() {
    if (!onExportData || exporting) return;
    setExporting(true);
    setExportError(null);
    const result = await onExportData();
    setExporting(false);
    if (!result.ok) setExportError(result.error || 'Não foi possível reunir seus dados agora.');
  }

  async function handleDeleteAccount() {
    if (!onDeleteAccount || deleting) return;
    const confirmed = window.confirm(
      'Excluir sua conta apaga o perfil, a assinatura e os dados salvos na nuvem. Os estudos guardados neste navegador continuam aqui. Não dá para desfazer. Continuar?'
    );
    if (!confirmed) return;
    setDeleting(true);
    setDeleteError(null);
    const result = await onDeleteAccount();
    setDeleting(false);
    if (!result.ok) setDeleteError(result.error || 'Não foi possível excluir a conta agora.');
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
    setIsSending(true);
    try {
      const result = await onRequestMagicLink(emailInput);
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
      title={isAuthenticated ? 'Sua Conta & Assinatura' : 'Entrar ou Criar Conta'}
      maxWidth="md"
      aria-label="Gerenciar conta, assinatura e sincronização na nuvem"
    >
      {isAuthenticated ? (
        <div class="flex flex-col gap-4 text-text">
          {/* Card Principal do Usuário */}
          <div class="p-card rounded-default border border-border-default bg-surface-subtle flex items-center justify-between gap-3">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-full overflow-hidden bg-surface-card border border-border-default flex items-center justify-center shrink-0">
                {avatarUrl && !imgError ? (
                  <img
                    src={avatarUrl}
                    alt={displayName || userEmail || 'Avatar'}
                    onError={() => setImgError(true)}
                    referrerPolicy="no-referrer"
                    class="w-full h-full object-cover"
                  />
                ) : (
                  <span class="text-xs font-semibold text-text select-none">{initials}</span>
                )}
              </div>
              <div class="flex flex-col gap-1">
                <span class="text-xs text-secondary">Conectado como</span>
                <strong class="text-sm font-semibold text-text">
                  {displayName || userEmail}
                </strong>
                {displayName && userEmail && (
                  <span class="text-xs text-secondary">{userEmail}</span>
                )}
                {lastSyncedAt && (
                  <span class="text-xs font-data text-secondary">
                    Última sincronização: {lastSyncedAt}
                  </span>
                )}
              </div>
            </div>
            <div class="flex flex-col items-end gap-1">
              <Badge variant={isPaid ? 'success' : 'default'} icon={isPaid ? 'circle-check' : false}>
                {isPaid ? (isTrial ? 'Teste grátis do Pro' : 'Plano Pro Ativo') : 'Plano Gratuito'}
              </Badge>
              {isAdmin && (
                <Badge variant="warning" icon="shield-check">
                  Administrador
                </Badge>
              )}
            </div>
          </div>

          {/* Alerta de Período de Tolerância (Grace Period) */}
          {isInGracePeriod && (
            <div
              role="alert"
              class="p-3 rounded-default border border-amber-border bg-amber-bg text-amber flex items-start gap-3 text-xs"
            >
              <span class="inline-flex h-4 items-center shrink-0">
                <Icon name="alert-triangle" size={18} class="shrink-0" />
              </span>
              <div class="flex flex-col gap-1">
                <strong class="font-semibold">Período de tolerância ativo (3 dias)</strong>
                <p class="m-0 leading-relaxed">
                  Identificamos uma pendência na renovação do seu cartão. Seus recursos Pro continuam liberados,
                  mas atualize sua forma de pagamento ou quite via PIX para não perder a sincronização na nuvem.
                </p>
                {onChangePaymentMethod && (
                  <button
                    type="button"
                    onClick={onChangePaymentMethod}
                    class="self-start underline font-semibold cursor-pointer bg-transparent border-0 p-0 text-amber hover:opacity-80"
                  >
                    Regularizar pagamento agora
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Painel de Autoatendimento da Assinatura Pro */}
          {isPaid && (
            <div class="p-card rounded-default border border-border-default bg-surface-card flex flex-col gap-3">
              <div class="flex items-center justify-between gap-2 border-b border-border-default pb-2">
                <span class="text-xs font-semibold uppercase tracking-wide text-secondary">
                  Detalhes do Plano Pro
                </span>
                {expirationFormatted && (
                  <span class="text-xs font-data text-secondary">
                    {isTrial
                      ? `Teste termina em: ${expirationFormatted}`
                      : autoRenew
                        ? `Próxima renovação: ${expirationFormatted}`
                        : `Acesso ativo até: ${expirationFormatted}`}
                  </span>
                )}
              </div>

              <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <Icon
                    name={paymentMethod === 'card' ? 'credit-card' : 'bolt'}
                    size={16}
                    class="text-accent shrink-0"
                  />
                  <div class="flex flex-col">
                    <span class="text-xs font-medium text-text">
                      {isTrial
                        ? 'Teste grátis, sem cartão'
                        : paymentMethod === 'card'
                        ? `Cartão de Crédito ${cardBrand ? cardBrand.toUpperCase() : ''} ${cardLast4 ? `(final •••• ${cardLast4})` : ''}`.trim()
                        : 'PIX Instantâneo Pré-pago'}
                    </span>
                    <span class="text-xs text-secondary">
                      {isTrial
                        ? 'Sem cobrança: no fim do teste você volta ao Gratuito, com os dados no aparelho'
                        : paymentMethod === 'card'
                        ? autoRenew
                          ? 'Renovação automática ativa'
                          : 'Cancelamento programado para o final do período'
                        : 'Sem renovação automática — renovável a qualquer momento'}
                    </span>
                  </div>
                </div>

                <div class="flex items-center gap-2">
                  {onChangePaymentMethod && (
                    <Button variant="ghost" size="small" onClick={onChangePaymentMethod}>
                      Trocar método
                    </Button>
                  )}
                  {autoRenew && onCancelAutoRenew && (
                    <Button variant="ghost" size="small" onClick={onCancelAutoRenew}>
                      Cancelar renovação
                    </Button>
                  )}
                </div>
              </div>

              {!isTrial && onRequestRefund && (
                <div class="flex flex-col gap-1.5 border-t border-border-default pt-2">
                  {refundState === 'sent' ? (
                    <p role="status" class="text-xs text-text m-0">
                      Pedido de reembolso recebido. Você recebe a confirmação por e-mail, e a devolução integral sai pelo mesmo meio do pagamento.
                    </p>
                  ) : refundState === 'idle' ? (
                    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span class="text-xs text-secondary">
                        Reembolso integral em até 7 dias após o pagamento.
                      </span>
                      <Button variant="ghost" size="small" onClick={() => setRefundState('choosing')}>
                        Pedir reembolso
                      </Button>
                    </div>
                  ) : (
                    <div role="group" aria-labelledby="refund-reason-label" class="flex flex-col gap-1.5">
                      <span id="refund-reason-label" class="text-xs text-secondary">
                        {refundState === 'sending' ? 'Enviando pedido…' : 'Qual o principal motivo? Um clique envia o pedido.'}
                      </span>
                      <div class="flex flex-wrap gap-1.5">
                        {CANCEL_REASONS.map(reason => (
                          <Button
                            key={reason.code}
                            variant="secondary"
                            size="small"
                            disabled={refundState === 'sending'}
                            onClick={() => void handleRequestRefund(reason.code)}
                          >
                            {reason.label}
                          </Button>
                        ))}
                        <Button
                          variant="ghost"
                          size="small"
                          disabled={refundState === 'sending'}
                          onClick={() => setRefundState('idle')}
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

          {/* Preferência de Resumo Semanal */}
          {onToggleWeeklyDigest && (
            <div class="p-3 rounded-default border border-border-default bg-surface-subtle flex items-center justify-between gap-3">
              <div class="flex flex-col gap-0.5">
                <span class="text-xs font-semibold text-text">
                  Resumo semanal por e-mail
                </span>
                <span class="text-xs text-secondary">
                  Receba seu extrato da semana às segundas-feiras (horas líquidas, sequência e acerto).
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={weeklyDigestOptIn}
                aria-label="Receber resumo semanal por e-mail às segundas-feiras"
                onClick={() => onToggleWeeklyDigest(!weeklyDigestOptIn)}
                class={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                  weeklyDigestOptIn
                    ? 'bg-accent border-accent'
                    : 'bg-surface-card border-border-default'
                }`}
              >
                <span
                  class={`inline-block h-4 w-4 transform rounded-full bg-surface-elevated transition-transform ${
                    weeklyDigestOptIn ? 'translate-x-5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          )}

          {/* Barra de Ações Rápidas */}
          <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border-default">
            <div class="flex flex-wrap items-center gap-2">
              {onOpenUserProfile && (
                <Button variant="secondary" size="small" iconLeft="photo" onClick={onOpenUserProfile}>
                  Perfil e Foto (Clerk)
                </Button>
              )}
              {onOpenShareCard && (
                <Button variant="secondary" size="small" iconLeft="download" onClick={onOpenShareCard}>
                  Extrato da Semana (PNG)
                </Button>
              )}
              {isPaid && onSyncNow && (
                <Button variant="secondary" size="small" iconLeft="refresh" onClick={onSyncNow}>
                  Sincronizar agora
                </Button>
              )}
              {!isPaid && onOpenUpgrade && (
                <Button variant="primary" size="small" iconLeft="bolt" onClick={onOpenUpgrade}>
                  Conhecer o Plano Pro
                </Button>
              )}
              {isAdmin && onOpenAdminPanel && (
                <Button variant="secondary" size="small" iconLeft="shield" onClick={onOpenAdminPanel}>
                  Painel Admin
                </Button>
              )}
            </div>
            <a
              href="/ajuda"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex min-h-touch items-center text-xs underline text-secondary hover:text-text"
            >
              Central de ajuda: PIX, reembolso, sincronização e exclusão de conta
            </a>
            {onLogout && (
              <Button variant="ghost" size="small" iconLeft="logout" onClick={onLogout}>
                Sair da conta
              </Button>
            )}
            {onExportData && (
              <Button variant="ghost" size="small" iconLeft="download" onClick={() => void handleExportData()} disabled={exporting}>
                {exporting ? 'Reunindo seus dados…' : 'Baixar meus dados'}
              </Button>
            )}
            {exportError && (
              <p role="alert" class="text-xs text-danger m-0">
                {exportError}
              </p>
            )}
            {onDeleteAccount && (
              <Button variant="ghost" size="small" onClick={() => void handleDeleteAccount()} disabled={deleting}>
                {deleting ? 'Excluindo conta…' : 'Excluir conta e dados na nuvem'}
              </Button>
            )}
            {deleteError && (
              <p role="alert" class="text-xs text-danger m-0">
                {deleteError}
              </p>
            )}
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} class="flex flex-col gap-4 text-text">
          <p class="text-xs text-secondary m-0">
            Seus dados já estão salvos neste navegador. Conecte sua conta para vincular seus estudos
            à nuvem, fazer backup automático e sincronizar entre computador e celular.
          </p>

          {onClerkSignIn ? (
            <div class="p-3 rounded-default border border-border-default bg-surface-subtle flex flex-col gap-2">
              <span class="text-xs font-semibold text-text">Acesso Rápido e Seguro</span>
              <Button
                variant="primary"
                onClick={onClerkSignIn}
                iconLeft="login"
                className="w-full"
              >
                Entrar ou criar conta (Google, e-mail e senha)
              </Button>
            </div>
          ) : clerkStatus === 'loading' ? (
            <p role="status" class="text-xs text-secondary m-0">
              Carregando login seguro…
            </p>
          ) : clerkStatus === 'failed' ? (
            <div
              role="alert"
              class="p-3 rounded-default border border-red-border bg-red-bg text-red text-xs flex flex-col gap-3"
            >
              <div class="flex items-start gap-2">
                <span class="inline-flex h-4 items-center shrink-0">
                  <Icon name="alert-circle" size={16} class="shrink-0" />
                </span>
                <span>
                  Não foi possível carregar o serviço de login. Verifique sua conexão ou desative bloqueadores de conteúdo para este site.
                </span>
              </div>
              {onRetryClerk && (
                <div>
                  <Button variant="secondary" size="small" iconLeft="refresh" onClick={onRetryClerk}>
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
                <span class="flex-shrink mx-3 text-xs text-secondary uppercase font-medium">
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
                  class="p-3 rounded bg-green-bg text-green text-xs flex items-start gap-2"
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
                  class="p-3 rounded bg-red-bg text-red text-xs flex items-start gap-2"
                >
                  <span class="inline-flex h-4 items-center shrink-0">
                    <Icon name="alert-circle" size={16} class="shrink-0" />
                  </span>
                  <div class="flex flex-col gap-1">
                    <span>{errorMessage}</span>
                    <span class="text-secondary">
                      Confira o formato do e-mail digitado ou tente entrar com Clerk acima.
                    </span>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Aviso de Termos de Uso e LGPD */}
          <p class="text-xs text-muted text-center leading-relaxed m-0">
            Ao entrar ou se cadastrar, você concorda com os{' '}
            <a href="/app?legal=terms" target="_blank" rel="noopener noreferrer" class="underline hover:text-text">
              Termos de Uso
            </a>{' '}
            e a{' '}
            <a href="/app?legal=privacy" target="_blank" rel="noopener noreferrer" class="underline hover:text-text">
              Política de Privacidade (LGPD)
            </a>
            .
          </p>

          {showMagicLink && (
            <div class="flex flex-col sm:flex-row items-center justify-end gap-2 pt-2 border-t border-border-default">
              {onGoogleLogin && (
                <Button variant="secondary" onClick={onGoogleLogin} className="w-full sm:w-auto">
                  Continuar com Google
                </Button>
              )}
              <Button
                type="submit"
                variant="primary"
                disabled={isSending}
                className="w-full sm:w-auto"
              >
                {isSending ? 'Enviando link...' : 'Receber link de acesso'}
              </Button>
            </div>
          )}
        </form>
      )}
    </Dialog>
  );
}
