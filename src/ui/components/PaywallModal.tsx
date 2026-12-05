import { useState } from 'preact/hooks';
import {
  ANNUAL_SAVINGS_FORMATTED,
  CARD_PAYMENTS_ENABLED,
  PRO_SALES_OPEN,
  FREE_TIER_LIMITS,
  PRO_TIER_LIMITS,
  PRICING_PLANS,
  type BillingCycle,
  type PaymentMethod,
} from '../../domain/billing/entitlements.js';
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
  onSelectCheckout: (cycle: BillingCycle, paymentMethod?: PaymentMethod, installments?: number) => void;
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
    detail: 'Simulador "E se?", rendimento por turno, tópicos estagnados e relatório em PDF.',
  },
];

export function PaywallModal({
  open,
  onClose,
  featureTitle,
  featureDescription,
  defaultCycle = 'annual',
  defaultPaymentMethod = 'pix',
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
  const [selectedCycle, setSelectedCycle] = useState<BillingCycle>(defaultCycle);
  const [chosenMethod, setPaymentMethod] = useState<PaymentMethod>(defaultPaymentMethod);
  const paymentMethod: PaymentMethod = CARD_PAYMENTS_ENABLED ? chosenMethod : 'pix';
  const [selectedInstallments, setSelectedInstallments] = useState<number>(12);
  const [pixCopied, setPixCopied] = useState(false);
  const [pixCopyFailed, setPixCopyFailed] = useState(false);
  const [waitlistEmail, setWaitlistEmail] = useState(defaultEmail);
  const [waitlistJoined, setWaitlistJoined] = useState(false);
  const [waitlistError, setWaitlistError] = useState('');
  const [trialSubmitting, setTrialSubmitting] = useState(false);
  const [trialError, setTrialError] = useState('');

  const selectedPlan = PRICING_PLANS[selectedCycle];
  const isAnnual = selectedCycle === 'annual';
  const isCard = paymentMethod === 'card';

  const installmentOption = isAnnual && isCard
    ? selectedPlan.installments.find(opt => opt.installments === selectedInstallments) || selectedPlan.installments[selectedPlan.installments.length - 1]
    : null;

  function handleCheckout() {
    onSelectCheckout(
      selectedCycle,
      paymentMethod,
      isAnnual && isCard ? selectedInstallments : 1
    );
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Extrato de Estudos Pro — Acelere sua Aprovação"
      maxWidth="lg"
      aria-label="Conhecer o Plano Extrato de Estudos Pro"
    >
      <div class="flex flex-col gap-stack text-text">
        {featureTitle && (
          <div class="p-card rounded-default border border-border-default bg-surface-subtle flex items-start gap-3">
            <span class="inline-flex h-4 items-center shrink-0">
              <Icon name="bolt" size={18} class="text-accent" />
            </span>
            <div class="flex flex-col gap-1">
              <span class="text-xs font-semibold uppercase tracking-wide text-secondary">
                Recurso exclusivo do Plano Pro
              </span>
              <p class="text-sm font-semibold text-text m-0">{featureTitle}</p>
              {featureDescription && (
                <p class="text-xs text-secondary m-0">{featureDescription}</p>
              )}
            </div>
          </div>
        )}

        {onStartTrial && (
          <div class="p-card rounded-default border border-border-default border-t-[3px] border-t-accent bg-surface-elevated flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="flex flex-col gap-1">
              <span class="text-sm font-semibold text-text">Teste o Pro por 7 dias, grátis</span>
              <span class="text-xs text-secondary">
                Sem cartão e sem cobrança automática. No fim do teste você volta ao Gratuito, e seus
                dados continuam no aparelho.
              </span>
              {trialError && (
                <span role="alert" class="text-xs text-red">
                  {trialError}
                </span>
              )}
            </div>
            <Button
              variant="primary"
              size="default"
              iconLeft="bolt"
              disabled={trialSubmitting}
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

        {/* Seletor de Ciclo de Assinatura */}
        <div
          role="group"
          aria-label="Escolha a periodicidade da assinatura"
          class="grid grid-cols-1 sm:grid-cols-2 gap-3"
        >
          {(['annual', 'monthly'] as const).map(cycle => {
            const plan = PRICING_PLANS[cycle];
            const isSelected = selectedCycle === cycle;
            return (
              <button
                key={plan.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedCycle(cycle)}
                class={`text-left p-card rounded-default border transition-colors cursor-pointer flex flex-col justify-between gap-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${
                  isSelected
                    ? 'border-border-default border-t-[3px] border-t-accent bg-surface-elevated'
                    : 'border-border-default border-t-[3px] border-t-transparent bg-surface-card hover:bg-surface-subtle'
                }`}
              >
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="text-sm font-semibold text-text">{plan.name}</span>
                  {plan.badgeLabel && (
                    <Badge variant="info" icon="circle-check">
                      {plan.badgeLabel}
                    </Badge>
                  )}
                </div>
                <div class="flex flex-wrap items-baseline gap-1">
                  <span class="text-xl font-semibold font-display text-text">
                    {plan.priceFormatted}
                  </span>
                  <span class="text-xs font-data text-secondary">
                    {cycle === 'annual' ? 'à vista por 12 meses' : '/mês'}
                  </span>
                </div>
                <span class="text-xs font-data text-secondary">
                  {cycle === 'annual' && !CARD_PAYMENTS_ENABLED
                    ? `Equivale a ${plan.monthlyEquivalentFormatted}/mês, economia de ${ANNUAL_SAVINGS_FORMATTED} no ano`
                    : plan.billingNotice}
                </span>
              </button>
            );
          })}
        </div>

        {/* Seletor de Forma de Pagamento (PIX vs Cartão) */}
        <div class="p-card rounded-default border border-border-default bg-surface-card flex flex-col gap-3">
          <span class="text-xs font-semibold uppercase tracking-wide text-secondary">
            Forma de Pagamento
          </span>

          <div
            role="group"
            aria-label="Forma de pagamento"
            class={`grid grid-cols-1 gap-3 ${CARD_PAYMENTS_ENABLED ? 'sm:grid-cols-2' : ''}`}
          >
            {/* Botão PIX */}
            <button
              type="button"
              aria-pressed={paymentMethod === 'pix'}
              onClick={() => setPaymentMethod('pix')}
              class={`text-left p-3 rounded border cursor-pointer transition-colors flex items-start gap-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${
                paymentMethod === 'pix'
                  ? 'border-accent bg-surface-elevated'
                  : 'border-border-default bg-surface-subtle hover:bg-surface-page'
              }`}
            >
              <span class="inline-flex h-4 items-center shrink-0">
                <Icon name="bolt" size={18} class="text-accent" />
              </span>
              <div class="flex flex-col gap-1">
                <span class="text-xs font-semibold text-text">PIX Instantâneo</span>
                <span class="text-xs text-secondary">
                  Liberação imediata via AbacatePay com QR Code e Copia e Cola
                </span>
              </div>
            </button>

            {/* Botão Cartão */}
            {CARD_PAYMENTS_ENABLED && (
            <button
              type="button"
              aria-pressed={paymentMethod === 'card'}
              onClick={() => setPaymentMethod('card')}
              class={`text-left p-3 rounded border cursor-pointer transition-colors flex items-start gap-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${
                paymentMethod === 'card'
                  ? 'border-accent bg-surface-elevated'
                  : 'border-border-default bg-surface-subtle hover:bg-surface-page'
              }`}
            >
              <span class="inline-flex h-4 items-center shrink-0">
                <Icon name="credit-card" size={18} class="text-accent" />
              </span>
              <div class="flex flex-col gap-1">
                <span class="text-xs font-semibold text-text">Cartão de Crédito</span>
                <span class="text-xs text-secondary">
                  {isAnnual ? 'Em até 12x sem juros (R$ 14,90/mês)' : 'Renovação mensal automática sem interrupção'}
                </span>
              </div>
            </button>
            )}
          </div>

          {/* Opções de Parcelamento no Cartão (Plano Anual) */}
          {isCard && isAnnual && (
            <div class="pt-2 border-t border-border-default flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
              <SelectField
                id="cardInstallmentsSelect"
                label="Número de parcelas no cartão:"
                inline
                size="compact"
                value={String(selectedInstallments)}
                onChange={e => setSelectedInstallments(Number((e.target as HTMLSelectElement).value))}
                options={selectedPlan.installments.map(opt => ({
                  value: String(opt.installments),
                  label: opt.label,
                }))}
              />
            </div>
          )}
        </div>

        {/* Destaques do Plano Pro */}
        <div class="rounded-default border border-border-default bg-surface-subtle p-card flex flex-col gap-3">
          <div class="flex flex-wrap items-center justify-between gap-1">
            <span class="text-xs font-semibold uppercase tracking-wide text-secondary">
              O que você desbloqueia no Plano Pro
            </span>
            <span class="text-xs font-data text-secondary">
              Plano Gratuito atual: até {FREE_TIER_LIMITS.maxActiveSubjects} matérias e{' '}
              {FREE_TIER_LIMITS.maxErrorFlashcards} flashcards
            </span>
          </div>
          <ul class="list-none m-0 p-0 flex flex-col gap-2">
            {PRO_HIGHLIGHTS.map(item => (
              <li key={item.label} class="flex items-start gap-2 text-xs">
                <span class="inline-flex h-4 items-center shrink-0">
                  <Icon name="check" size={15} class="text-accent" />
                </span>
                <div>
                  <strong class="text-text font-medium">{item.label}:</strong>{' '}
                  <span class="text-secondary">{item.detail}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {pixCheckoutData && (pixCheckoutData.pixCopyPaste || pixCheckoutData.pixQrCodeBase64) && (
          <div class="rounded-default border border-border-default bg-surface-subtle p-card flex flex-col gap-3">
            <div class="flex items-center justify-between gap-2">
              <strong class="text-sm text-heading">Pagamento PIX gerado</strong>
              <Badge variant="info">Aguardando pagamento</Badge>
            </div>
            {pixCheckoutData.pixQrCodeBase64 && (
              <img
                src={
                  pixCheckoutData.pixQrCodeBase64.startsWith('data:')
                    ? pixCheckoutData.pixQrCodeBase64
                    : `data:image/png;base64,${pixCheckoutData.pixQrCodeBase64}`
                }
                alt="QR Code PIX para assinatura Pro"
                class="order-last sm:order-none w-40 h-40 mx-auto rounded border border-border-default bg-surface-card p-1"
              />
            )}
            {pixCheckoutData.pixCopyPaste && (
              <div class="flex flex-col gap-2">
                <pre class="m-0 p-2 rounded border border-border-default bg-surface-card text-xs font-data break-all whitespace-pre-wrap">
                  {pixCheckoutData.pixCopyPaste}
                </pre>
                <div class="flex flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    size="small"
                    iconLeft={pixCopied ? 'check' : 'copy'}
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
                      class="text-xs underline text-heading"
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
            class="p-3 rounded bg-red-bg text-red text-xs flex flex-col gap-2"
          >
            <div class="flex items-start gap-2">
              <span class="inline-flex h-4 items-center shrink-0">
                <Icon name="alert-circle" size={16} />
              </span>
              <div class="flex flex-col gap-1">
                <span>{errorMessage}</span>
                <span class="text-secondary">
                  Verifique sua conexão e tente de novo. Seus dados locais permanecem intactos.
                </span>
              </div>
            </div>
          </div>
        )}

        {!salesOpen && onJoinWaitlist && (
          <div class="p-3 rounded-default border border-border-default bg-surface-subtle flex flex-col gap-2 text-primary">
            {waitlistJoined ? (
              <span class="text-xs font-medium text-accent">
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
                  variant="secondary"
                  size="small"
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

        {/* Aviso de Conformidade Legal e CDC */}
        <p class="text-xs text-muted text-center leading-relaxed m-0">
          Ao prosseguir, você concorda com os{' '}
          <a href="/app?legal=terms" target="_blank" rel="noopener noreferrer" class="underline hover:text-text">
            Termos de Uso
          </a>{' '}
          e a{' '}
          <a href="/app?legal=privacy" target="_blank" rel="noopener noreferrer" class="underline hover:text-text">
            Política de Privacidade (LGPD)
          </a>
          . Garantia de arrependimento em até 7 dias (Art. 49 do CDC). Dúvidas sobre PIX ou reembolso?{' '}
          <a href="/ajuda" target="_blank" rel="noopener noreferrer" class="underline hover:text-text">
            Central de ajuda
          </a>
          .
        </p>

        <div class="flex flex-col sm:flex-row items-center justify-between gap-2 pt-2 border-t border-border-default">
          <div class="flex items-center gap-2 text-xs text-secondary">
            <Icon name="shield-check" size={16} class="text-accent shrink-0" />
            <span>
              {!salesOpen
                ? 'Seus dados locais preservados'
                : paymentMethod === 'pix'
                ? 'Liberação instantânea no PIX · Seus dados locais preservados'
                : 'Ambiente seguro tokenizado · Seus dados locais preservados'}
            </span>
          </div>
          <div class="flex items-center gap-2 w-full sm:w-auto justify-end">
            {onExploreDemo && (
              <Button variant="secondary" size="default" onClick={onExploreDemo}>
                Explorar demo com dados fictícios
              </Button>
            )}
            {salesOpen && (
            <Button
              variant="primary"
              size="default"
              iconLeft="bolt"
              disabled={isSubmitting}
              onClick={handleCheckout}
            >
              {isSubmitting
                ? 'Processando...'
                : paymentMethod === 'pix'
                  ? `Assinar por ${selectedPlan.priceFormatted} no PIX`
                  : isAnnual && installmentOption
                    ? `Assinar em ${installmentOption.label}`
                    : `Assinar por ${selectedPlan.priceFormatted}/mês no Cartão`}
            </Button>
            )}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
