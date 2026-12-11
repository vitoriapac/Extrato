import { useEffect, useState } from 'preact/hooks';
import {
  CARD_PAYMENTS_ENABLED,
  PRO_SALES_OPEN,
  FREE_TIER_LIMITS,
  PRO_TIER_LIMITS,
  PRICING_PLANS,
  type BillingCycle,
  type PaymentMethod,
} from '../../domain/billing/entitlements.js';
import { formatCentsBRL, normalizeCouponCode } from '../../domain/billing/coupons.js';
import { recommendBillingCycleForExam } from '../../domain/billing/paywall-context.js';
import type { CouponPreviewResult } from '../../auth/saas-auth-service.js';
import { Badge } from '../primitives/badge.js';
import { Button } from '../primitives/button.js';
import { Dialog } from '../primitives/dialog.js';
import { Icon } from '../primitives/icon.js';
import { InputField } from '../primitives/input-field.js';
import { SelectField } from '../primitives/select-field.js';

export interface PixCheckoutData {
  pixCopyPaste?: string;
  pixQrCodeBase64?: string;
  checkoutUrl?: string;
}

export interface PaywallModalProps {
  open: boolean;
  onClose: () => void;
  featureTitle?: string;
  featureDescription?: string;
  defaultCycle?: BillingCycle;
  defaultPaymentMethod?: PaymentMethod;
  examDateIso?: string | null;
  todayIso?: string | null;
  initialCouponCode?: string | null;
  onValidateCoupon?: (code: string, cycle: BillingCycle) => Promise<CouponPreviewResult>;
  onSelectCheckout: (
    cycle: BillingCycle,
    paymentMethod?: PaymentMethod,
    installments?: number,
    couponCode?: string | null
  ) => void;
  onExploreDemo?: () => void;
  isSubmitting?: boolean;
  errorMessage?: string | null;
  pixCheckoutData?: PixCheckoutData | null;
  defaultEmail?: string;
  onJoinWaitlist?: (email: string) => Promise<{ ok: boolean; error?: string }>;
  /** Com esta função, o paywall oferece o teste grátis de 7 dias (só para quem ainda não usou). */
  onStartTrial?: () => Promise<{ ok: boolean; error?: string }>;
  /** Vendas abertas (padrão: PRO_SALES_OPEN). Fechadas: sem cobrança, só o aviso de abertura. */
  salesOpen?: boolean;
}

/** Três ganhos concretos no primeiro nível; os números vêm de PRO_TIER_LIMITS, como na landing. */
const PRO_HIGHLIGHTS: ReadonlyArray<{ label: string; detail: string }> = [
  {
    label: 'Estude em dois aparelhos',
    detail: 'Seus estudos sincronizam sozinhos entre o computador e o celular.',
  },
  {
    label: 'Cubra um edital maior',
    detail: `Até ${PRO_TIER_LIMITS.maxActiveSubjects} disciplinas, ${PRO_TIER_LIMITS.maxActiveExams} concursos e ${PRO_TIER_LIMITS.maxErrorFlashcards.toLocaleString('pt-BR')} flashcards (no Gratuito: ${FREE_TIER_LIMITS.maxActiveSubjects}, ${FREE_TIER_LIMITS.maxActiveExams} e ${FREE_TIER_LIMITS.maxErrorFlashcards}).`,
  },
  {
    label: 'Entenda onde melhorar',
    detail:
      'Simulador "E se?", análise por banca, rendimento por turno, tópicos estagnados e relatório em PDF.',
  },
];

export function PaywallModal({
  open,
  onClose,
  featureTitle,
  featureDescription,
  defaultCycle,
  defaultPaymentMethod = 'pix',
  examDateIso = null,
  todayIso = null,
  initialCouponCode = null,
  onValidateCoupon,
  onSelectCheckout,
  onExploreDemo,
  isSubmitting = false,
  errorMessage = null,
  pixCheckoutData = null,
  defaultEmail = '',
  onJoinWaitlist,
  onStartTrial,
  salesOpen = PRO_SALES_OPEN,
}: PaywallModalProps) {
  const examRec = recommendBillingCycleForExam({ examDateIso, todayIso });
  const resolvedDefaultCycle = defaultCycle ?? examRec.recommendedCycle;
  const [selectedCycle, setSelectedCycle] = useState<BillingCycle>(resolvedDefaultCycle);
  const [chosenMethod, setPaymentMethod] = useState<PaymentMethod>(defaultPaymentMethod);
  const paymentMethod: PaymentMethod = CARD_PAYMENTS_ENABLED ? chosenMethod : 'pix';
  const [selectedInstallments, setSelectedInstallments] = useState<number>(
    PRICING_PLANS[resolvedDefaultCycle].maxCardInstallments
  );
  const [couponBoxOpen, setCouponBoxOpen] = useState<boolean>(Boolean(initialCouponCode));
  const [couponInput, setCouponInput] = useState<string>(initialCouponCode || '');
  const [couponValidating, setCouponValidating] = useState<boolean>(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [appliedCoupon, setAppliedCoupon] = useState<CouponPreviewResult | null>(null);

  useEffect(() => {
    setSelectedCycle(resolvedDefaultCycle);
    setSelectedInstallments(PRICING_PLANS[resolvedDefaultCycle].maxCardInstallments);
  }, [resolvedDefaultCycle]);

  useEffect(() => {
    setPaymentMethod(defaultPaymentMethod);
  }, [defaultPaymentMethod]);

  useEffect(() => {
    if (!open || !initialCouponCode) return;
    const normalized = normalizeCouponCode(initialCouponCode);
    if (!normalized) return;
    setCouponBoxOpen(true);
    setCouponInput(normalized);
    if (!onValidateCoupon) return;
    let cancelled = false;
    setCouponValidating(true);
    setCouponError(null);
    void onValidateCoupon(normalized, selectedCycle).then(res => {
      if (cancelled) return;
      setCouponValidating(false);
      if (res.valid) {
        setAppliedCoupon(res);
      } else {
        setAppliedCoupon(null);
        setCouponError(res.error || 'Cupom indisponível para este ciclo.');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [open, initialCouponCode]);
  const [pixCopied, setPixCopied] = useState(false);
  const [pixCopyFailed, setPixCopyFailed] = useState(false);
  const [waitlistEmail, setWaitlistEmail] = useState(defaultEmail);
  const [waitlistJoined, setWaitlistJoined] = useState(false);
  const [waitlistError, setWaitlistError] = useState('');
  const [trialSubmitting, setTrialSubmitting] = useState(false);
  const [trialError, setTrialError] = useState('');

  const selectedPlan = PRICING_PLANS[selectedCycle];
  const hasInstallments = selectedPlan.maxCardInstallments > 1;
  const isCard = paymentMethod === 'card';
  const effectiveFinalCents =
    appliedCoupon?.valid && typeof appliedCoupon.finalAmountCents === 'number'
      ? appliedCoupon.finalAmountCents
      : selectedPlan.priceCents;
  const effectiveFinalFormatted = formatCentsBRL(effectiveFinalCents);

  function handleCycleChange(nextCycle: BillingCycle) {
    setSelectedCycle(nextCycle);
    setSelectedInstallments(PRICING_PLANS[nextCycle].maxCardInstallments);
    if (appliedCoupon?.valid && appliedCoupon.couponCode && onValidateCoupon) {
      setCouponValidating(true);
      setCouponError(null);
      void onValidateCoupon(appliedCoupon.couponCode, nextCycle).then(res => {
        setCouponValidating(false);
        if (res.valid) {
          setAppliedCoupon(res);
        } else {
          setAppliedCoupon(null);
          setCouponError(res.error || 'Cupom não aplicável a este ciclo.');
        }
      });
    }
  }

  async function handleApplyCoupon() {
    const code = normalizeCouponCode(couponInput);
    if (!code) {
      setCouponError('Digite um código de cupom válido.');
      return;
    }
    if (!onValidateCoupon) return;
    setCouponValidating(true);
    setCouponError(null);
    const res = await onValidateCoupon(code, selectedCycle);
    setCouponValidating(false);
    if (!res.valid) {
      setAppliedCoupon(null);
      setCouponError(res.error || 'Cupom inválido.');
      return;
    }
    setCouponInput(res.couponCode || code);
    setAppliedCoupon(res);
  }

  const installmentOption =
    hasInstallments && isCard
      ? selectedPlan.installments.find(opt => opt.installments === selectedInstallments) ||
        selectedPlan.installments[selectedPlan.installments.length - 1]
      : null;

  function handleCheckout() {
    onSelectCheckout(
      selectedCycle,
      paymentMethod,
      hasInstallments && isCard
        ? (installmentOption?.installments ?? selectedPlan.maxCardInstallments)
        : 1,
      appliedCoupon?.valid ? appliedCoupon.couponCode || null : null
    );
  }

  const footerContent = (
    <div class="w-full flex flex-col gap-2">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div class="flex items-center gap-2 text-xs text-content-secondary">
          <Icon name="shield-check" size={16} class="text-accent shrink-0" />
          <span>
            {!salesOpen
              ? 'Seus dados locais preservados'
              : paymentMethod === 'pix'
                ? 'PIX Instantâneo via AbacatePay · Garantia de 7 dias (CDC)'
                : 'Ambiente seguro tokenizado · Garantia de 7 dias (CDC)'}
          </span>
        </div>

        <div class="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2 justify-end">
          {onExploreDemo && (
            <Button
              variant="ghost"
              size="default"
              onClick={onExploreDemo}
              className="rounded whitespace-nowrap"
            >
              Explorar demo com dados fictícios
            </Button>
          )}
          {salesOpen && (
            <Button
              variant="cta"
              size="touch"
              iconRight="arrow-right"
              disabled={isSubmitting}
              onClick={handleCheckout}
              className="w-full sm:w-auto rounded px-6 shrink-0 whitespace-nowrap"
            >
              {isSubmitting
                ? 'Processando...'
                : paymentMethod === 'pix'
                  ? `Assinar por ${effectiveFinalFormatted} no PIX`
                  : hasInstallments && installmentOption
                    ? appliedCoupon?.valid
                      ? `Assinar com cupom por ${effectiveFinalFormatted}`
                      : `Assinar em ${installmentOption.label}`
                    : `Assinar por ${effectiveFinalFormatted}/mês no Cartão`}
            </Button>
          )}
        </div>
      </div>

      <p class="text-xs text-content-secondary text-center sm:text-left leading-relaxed m-0">
        Ao prosseguir, você concorda com os{' '}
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
        . Dúvidas?{' '}
        <a
          href="/ajuda"
          target="_blank"
          rel="noopener noreferrer"
          class="text-content-secondary hover:text-content-primary underline underline-offset-2"
        >
          Central de ajuda
        </a>
        .
      </p>
    </div>
  );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      variant="saas"
      title="Extrato de Estudos Pro"
      description="Sincronize aparelhos, cubra editais maiores e desbloqueie análises avançadas."
      headerLeading={
        <span class="grid size-10 place-items-center rounded-full bg-highlight text-on-highlight shrink-0">
          <Icon name="crown" size={20} />
        </span>
      }
      maxWidth="2xl"
      aria-label="Conhecer o Plano Extrato de Estudos Pro"
      footer={footerContent}
    >
      <div class="flex flex-col gap-5 text-content-primary">
        {featureTitle && (
          <div class="rounded-default border border-highlight-strong/45 bg-surface-highlight px-4 py-3 flex items-start gap-3">
            <span class="grid size-8 place-items-center rounded-full bg-highlight text-on-highlight shrink-0 mt-0.5">
              <Icon name="bolt" size={16} />
            </span>
            <div class="flex flex-col gap-1 min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <p class="text-sm font-semibold text-content-primary m-0">{featureTitle}</p>
                <Badge variant="highlight" icon="crown" className="rounded">
                  Plano Pro
                </Badge>
              </div>
              {featureDescription && (
                <p class="text-xs text-content-secondary m-0 leading-relaxed">
                  {featureDescription}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Recomendação contextual pela data da prova */}
        {examRec.reasonNote && (
          <div class="rounded-default border border-border-default bg-surface-subtle/70 px-3.5 py-2.5 flex items-center gap-2 text-xs text-content-primary">
            <Icon name="calendar" size={15} class="text-accent shrink-0" />
            <span>{examRec.reasonNote}</span>
          </div>
        )}

        {/* Seletor de Ciclo de Assinatura (Good-Better-Best) */}
        <div
          role="group"
          aria-label="Escolha a periodicidade da assinatura"
          class="grid grid-cols-1 sm:grid-cols-3 gap-3"
        >
          {(['annual', 'semiannual', 'monthly'] as const).map(cycle => {
            const plan = PRICING_PLANS[cycle];
            const isSelected = selectedCycle === cycle;
            const contextBadge =
              examRec.daysUntilExam !== null && examRec.recommendedCycle === cycle
                ? examRec.reasonBadge
                : plan.badgeLabel;
            const periodLabel =
              cycle === 'annual'
                ? 'à vista por 12 meses'
                : cycle === 'semiannual'
                  ? 'à vista por 6 meses'
                  : '/mês';
            return (
              <button
                key={plan.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => handleCycleChange(cycle)}
                class={`text-left p-4 rounded-default border transition-colors cursor-pointer flex flex-col justify-start gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-highlight-strong ${
                  isSelected
                    ? 'border-2 border-highlight-strong bg-surface-highlight'
                    : 'border-border-default bg-surface-card hover:border-highlight-strong/50 hover:bg-surface-subtle/50'
                }`}
              >
                <div class="flex items-start justify-between gap-2 w-full min-h-[26px]">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="text-sm font-semibold text-content-primary">{plan.name}</span>
                    {contextBadge && (
                      <Badge
                        variant={
                          (examRec.daysUntilExam !== null && examRec.recommendedCycle === cycle) ||
                          cycle === 'annual'
                            ? 'highlight'
                            : 'info'
                        }
                        icon={
                          (examRec.daysUntilExam !== null && examRec.recommendedCycle === cycle) ||
                          cycle === 'annual'
                            ? 'sparkles'
                            : false
                        }
                        className="rounded"
                      >
                        {contextBadge}
                      </Badge>
                    )}
                  </div>
                  <span
                    aria-hidden="true"
                    class={`grid size-5 place-items-center rounded-full shrink-0 mt-0.5 ${
                      isSelected
                        ? 'bg-highlight text-on-highlight'
                        : 'border border-border-control bg-surface-card'
                    }`}
                  >
                    {isSelected && <Icon name="check" size={12} stroke={2.5} />}
                  </span>
                </div>

                <div class="flex flex-wrap items-baseline gap-1.5">
                  <span class="text-2xl sm:text-3xl font-semibold font-display leading-none text-heading">
                    {plan.priceFormatted}
                  </span>
                  <span class="text-xs font-data text-content-secondary">{periodLabel}</span>
                </div>

                <span
                  class={`text-xs leading-relaxed mt-auto ${
                    cycle === 'annual'
                      ? 'font-medium text-highlight-text'
                      : 'font-data text-content-secondary'
                  }`}
                >
                  {cycle !== 'monthly' && !CARD_PAYMENTS_ENABLED
                    ? `Equivale a ${plan.monthlyEquivalentFormatted}/mês · pagamento único`
                    : plan.billingNotice}
                </span>
              </button>
            );
          })}
        </div>

        {/* Campo discreto de cupom promocional ou desconto de retenção */}
        {salesOpen && onValidateCoupon && (
          <div class="flex flex-col gap-2">
            {!couponBoxOpen ? (
              <button
                type="button"
                onClick={() => setCouponBoxOpen(true)}
                class="self-start text-xs font-medium text-content-secondary hover:text-content-primary underline underline-offset-2 cursor-pointer bg-transparent border-0 p-0"
              >
                Tem um cupom de desconto?
              </button>
            ) : (
              <div class="p-3.5 rounded-default border border-border-default bg-surface-subtle/60 flex flex-col gap-2">
                <div class="flex flex-wrap items-center gap-2">
                  <InputField
                    id="paywall-coupon-input"
                    label="Código do cupom"
                    hideLabel
                    size="compact"
                    placeholder="Ex.: RET20ABCD"
                    value={couponInput}
                    className="flex-1 min-w-[160px]"
                    onInput={(e: Event) => {
                      setCouponInput((e.currentTarget as HTMLInputElement).value.toUpperCase());
                      setCouponError(null);
                    }}
                  />
                  <Button
                    variant="secondary"
                    size="small"
                    disabled={couponValidating}
                    onClick={() => void handleApplyCoupon()}
                    className="rounded px-4"
                  >
                    {couponValidating ? 'Validando…' : 'Aplicar'}
                  </Button>
                  {appliedCoupon?.valid && (
                    <Button
                      variant="ghost"
                      size="small"
                      onClick={() => {
                        setAppliedCoupon(null);
                        setCouponInput('');
                        setCouponError(null);
                      }}
                      className="rounded"
                    >
                      Remover
                    </Button>
                  )}
                </div>
                {appliedCoupon?.valid && typeof appliedCoupon.discountCents === 'number' && (
                  <p role="status" class="text-xs text-green m-0 flex items-center gap-1.5">
                    <Icon name="circle-check" size={14} />
                    <span>
                      Cupom <strong>{appliedCoupon.couponCode}</strong> aplicado: de{' '}
                      <s class="text-content-secondary">{selectedPlan.priceFormatted}</s> por{' '}
                      <strong>{effectiveFinalFormatted}</strong> (economia de{' '}
                      {formatCentsBRL(appliedCoupon.discountCents)}).
                    </span>
                  </p>
                )}
                {couponError && (
                  <p role="alert" class="text-xs text-danger m-0">
                    {couponError}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Seletor de Forma de Pagamento (exibido somente quando Cartão estiver ativo) */}
        {CARD_PAYMENTS_ENABLED && (
          <div class="p-4 rounded-default border border-border-default bg-surface-card flex flex-col gap-3">
            <span class="text-xs font-semibold uppercase tracking-wide text-content-secondary">
              Forma de Pagamento
            </span>

            <div
              role="group"
              aria-label="Forma de pagamento"
              class="grid grid-cols-1 sm:grid-cols-2 gap-3"
            >
              <button
                type="button"
                aria-pressed={paymentMethod === 'pix'}
                onClick={() => setPaymentMethod('pix')}
                class={`text-left p-3.5 rounded-default border cursor-pointer transition-colors flex items-start gap-3 focus-visible:outline-2 focus-visible:outline-highlight-strong ${
                  paymentMethod === 'pix'
                    ? 'border-2 border-highlight-strong bg-surface-highlight'
                    : 'border-border-default bg-surface-subtle hover:bg-surface-page'
                }`}
              >
                <span class="grid size-7 place-items-center rounded-full bg-highlight-bg text-highlight-text shrink-0">
                  <Icon name="bolt" size={15} />
                </span>
                <div class="flex flex-col gap-1">
                  <span class="text-xs font-semibold text-content-primary">PIX Instantâneo</span>
                  <span class="text-xs text-content-secondary">
                    Liberação imediata via AbacatePay com QR Code e Copia e Cola
                  </span>
                </div>
              </button>

              <button
                type="button"
                aria-pressed={paymentMethod === 'card'}
                onClick={() => setPaymentMethod('card')}
                class={`text-left p-3.5 rounded-default border cursor-pointer transition-colors flex items-start gap-3 focus-visible:outline-2 focus-visible:outline-highlight-strong ${
                  paymentMethod === 'card'
                    ? 'border-2 border-highlight-strong bg-surface-highlight'
                    : 'border-border-default bg-surface-subtle hover:bg-surface-page'
                }`}
              >
                <span class="grid size-7 place-items-center rounded-full bg-highlight-bg text-highlight-text shrink-0">
                  <Icon name="credit-card" size={15} />
                </span>
                <div class="flex flex-col gap-1">
                  <span class="text-xs font-semibold text-content-primary">Cartão de Crédito</span>
                  <span class="text-xs text-content-secondary">
                    {selectedPlan.cardInstallmentNotice ||
                      'Renovação mensal automática sem interrupção'}
                  </span>
                </div>
              </button>
            </div>

            {isCard && hasInstallments && (
              <div class="pt-2 border-t border-border-default flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                <SelectField
                  id="cardInstallmentsSelect"
                  label="Número de parcelas no cartão:"
                  inline
                  size="compact"
                  value={String(
                    installmentOption?.installments ?? selectedPlan.maxCardInstallments
                  )}
                  onChange={e =>
                    setSelectedInstallments(Number((e.target as HTMLSelectElement).value))
                  }
                  options={selectedPlan.installments.map(opt => ({
                    value: String(opt.installments),
                    label: opt.label,
                  }))}
                />
              </div>
            )}
          </div>
        )}

        {/* Destaques do Plano Pro */}
        <div class="rounded-default border border-border-default bg-surface-subtle/60 p-4 sm:p-5 flex flex-col gap-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-sm font-semibold text-content-primary">
              O que você desbloqueia no Plano Pro
            </span>
            <span class="text-xs font-data text-content-secondary">
              Plano Gratuito atual: até {FREE_TIER_LIMITS.maxActiveSubjects} matérias e{' '}
              {FREE_TIER_LIMITS.maxErrorFlashcards} flashcards
            </span>
          </div>
          <ul class="list-none m-0 p-0 flex flex-col gap-3">
            {PRO_HIGHLIGHTS.map(item => (
              <li key={item.label} class="flex items-start gap-3 text-sm leading-snug">
                <span class="grid size-6 place-items-center rounded-full bg-info-bg text-accent shrink-0 mt-0.5">
                  <Icon name="check" size={14} stroke={2} />
                </span>
                <div>
                  <strong class="text-content-primary font-semibold">{item.label}:</strong>{' '}
                  <span class="text-content-secondary">{item.detail}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* Faixa secundária limpa para Teste Grátis de 7 dias */}
        {onStartTrial && (
          <div class="rounded-default border border-border-default bg-surface-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="flex items-start gap-3">
              <span class="grid size-8 place-items-center rounded-full bg-surface-subtle text-accent shrink-0 mt-0.5">
                <Icon name="clock" size={16} />
              </span>
              <div class="flex flex-col gap-0.5">
                <span class="text-sm font-semibold text-content-primary">
                  Teste o Pro por 7 dias, grátis
                </span>
                <span class="text-xs text-content-secondary leading-relaxed">
                  Sem cartão e sem cobrança automática. No fim do teste você volta ao Gratuito, e
                  seus dados continuam no aparelho.
                </span>
                {trialError && (
                  <span role="alert" class="text-xs text-red mt-1">
                    {trialError}
                  </span>
                )}
              </div>
            </div>
            <Button
              variant="secondary"
              size="default"
              disabled={trialSubmitting}
              className="shrink-0 whitespace-nowrap rounded px-5"
              onClick={async () => {
                setTrialError('');
                setTrialSubmitting(true);
                try {
                  const res = await onStartTrial();
                  if (!res.ok && res.error) setTrialError(res.error);
                } finally {
                  setTrialSubmitting(false);
                }
              }}
            >
              {trialSubmitting ? 'Ativando...' : 'Testar 7 dias grátis'}
            </Button>
          </div>
        )}

        {pixCheckoutData && (pixCheckoutData.pixCopyPaste || pixCheckoutData.pixQrCodeBase64) && (
          <div class="rounded-default border-2 border-highlight-strong/50 bg-surface-highlight p-4 flex flex-col gap-3">
            <div class="flex items-center justify-between gap-2">
              <strong class="text-sm font-semibold text-heading">Pagamento PIX gerado</strong>
              <Badge variant="highlight" icon="bolt" className="rounded">
                Aguardando pagamento
              </Badge>
            </div>
            {pixCheckoutData.pixQrCodeBase64 && (
              <img
                src={
                  pixCheckoutData.pixQrCodeBase64.startsWith('data:')
                    ? pixCheckoutData.pixQrCodeBase64
                    : `data:image/png;base64,${pixCheckoutData.pixQrCodeBase64}`
                }
                alt="QR Code PIX para assinatura Pro"
                class="order-last sm:order-none w-40 h-40 mx-auto rounded-default border border-border-default bg-surface-card p-1.5"
              />
            )}
            {pixCheckoutData.pixCopyPaste && (
              <div class="flex flex-col gap-2">
                <pre class="m-0 p-3 rounded-default border border-border-default bg-surface-card text-xs font-data break-all whitespace-pre-wrap">
                  {pixCheckoutData.pixCopyPaste}
                </pre>
                <div class="flex flex-wrap items-center gap-3">
                  <Button
                    variant="cta"
                    size="small"
                    iconLeft={pixCopied ? 'check' : 'copy'}
                    className="rounded px-4"
                    onClick={async () => {
                      // "Copiado" só depois que a cópia deu certo; no celular o código vem antes do QR.
                      setPixCopyFailed(false);
                      try {
                        await navigator.clipboard.writeText(pixCheckoutData.pixCopyPaste || '');
                        setPixCopied(true);
                        setTimeout(() => setPixCopied(false), 2500);
                      } catch {
                        setPixCopyFailed(true);
                      }
                    }}
                  >
                    {pixCopied ? 'Código PIX copiado' : 'Copiar código PIX'}
                  </Button>
                  {pixCopyFailed && (
                    <span role="alert" class="text-xs text-red">
                      Não deu para copiar. Toque e segure no código acima para copiar.
                    </span>
                  )}
                  {pixCheckoutData.checkoutUrl && (
                    <a
                      href={pixCheckoutData.checkoutUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="text-xs font-medium text-highlight-text hover:text-content-primary underline underline-offset-2"
                    >
                      Abrir página de pagamento
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            class="p-3.5 rounded-default border border-red/40 bg-red-bg text-red text-xs flex flex-col gap-2"
          >
            <div class="flex items-start gap-2">
              <span class="inline-flex h-4 items-center shrink-0">
                <Icon name="alert-circle" size={16} />
              </span>
              <div class="flex flex-col gap-1">
                <span class="font-medium">{errorMessage}</span>
                <span class="text-content-secondary">
                  Verifique sua conexão e tente de novo. Seus dados locais permanecem intactos.
                </span>
              </div>
            </div>
          </div>
        )}

        {!salesOpen && onJoinWaitlist && (
          <div class="p-4 rounded-default border border-border-default bg-surface-subtle flex flex-col gap-2 text-content-primary">
            {waitlistJoined ? (
              <span class="text-xs font-medium text-highlight-text">
                Pronto: avisamos por e-mail quando o Pro abrir.
              </span>
            ) : (
              <div class="flex flex-wrap items-center gap-2">
                <InputField
                  label="E-mail para o aviso de abertura do Pro"
                  hideLabel
                  type="email"
                  size="compact"
                  placeholder="seu@email.com"
                  value={waitlistEmail}
                  className="flex-1 min-w-[180px]"
                  onInput={(e: Event) => {
                    setWaitlistEmail((e.currentTarget as HTMLInputElement).value);
                  }}
                />
                <Button
                  variant="cta"
                  size="small"
                  className="rounded px-4"
                  onClick={async () => {
                    setWaitlistError('');
                    const res = await onJoinWaitlist(waitlistEmail.trim());
                    if (res.ok) {
                      setWaitlistJoined(true);
                    } else if (res.error) {
                      setWaitlistError(res.error);
                    }
                  }}
                >
                  Avise-me quando o Pro abrir
                </Button>
              </div>
            )}
            {waitlistError && <span class="text-xs text-red">{waitlistError}</span>}
          </div>
        )}
      </div>
    </Dialog>
  );
}
