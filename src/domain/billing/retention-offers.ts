/**
 * Regras puras de retenção orientada ao motivo no fluxo de cancelamento/reembolso.
 * Dependendo do motivo escolhido, oferece desconto de 20% na assinatura ou pausa de 30 dias,
 * sempre preservando o caminho de saída explícito e sem barreiras.
 */
import type { CancelReasonCode } from './entitlements.js';

export type RetentionOfferKind = 'discount_20' | 'pause_30d' | 'congrats_no_pressure';

export interface CancellationRetentionOffer {
  kind: RetentionOfferKind;
  headline: string;
  body: string;
  discountPercent: number | null;
  primaryCtaLabel: string | null;
  offersPauseFallback: boolean;
  secondaryDiscountPercent: number | null;
  secondaryDiscountLabel: string | null;
}

export const RETENTION_DISCOUNT_PERCENT = 20;

export function resolveCancellationRetentionOffer(
  reasonCode: CancelReasonCode | null | undefined,
  options: { alreadyUsedRetentionDiscount?: boolean; canPauseAutoRenew?: boolean } = {}
): CancellationRetentionOffer | null {
  if (!reasonCode) return null;
  const canOfferDiscount = !options.alreadyUsedRetentionDiscount;
  const canPause = Boolean(options.canPauseAutoRenew);

  if (reasonCode === 'passed_exam') {
    return {
      kind: 'congrats_no_pressure',
      headline: 'Parabéns por concluir sua prova',
      body: 'Se estiver aguardando o próximo edital, você pode pausar a renovação por 30 dias ou seguir com o cancelamento — seus dados continuam salvos.',
      discountPercent: null,
      primaryCtaLabel: canPause ? 'Pausar por 30 dias' : null,
      offersPauseFallback: canPause,
      secondaryDiscountPercent: null,
      secondaryDiscountLabel: null,
    };
  }

  if (reasonCode === 'not_using') {
    return {
      kind: 'pause_30d',
      headline: canPause
        ? 'Prefere pausar 30 dias sem perder suas configurações?'
        : 'Quer continuar com 20% de desconto para retomar no seu ritmo?',
      body: canPause
        ? 'Se o ritmo apertou agora, pause a próxima cobrança por 30 dias. Se preferir seguir ativo gastando menos, temos 20% de desconto na assinatura.'
        : 'Para você não perder a sincronização e o histórico enquanto retoma o ritmo, liberamos 20% de desconto na próxima assinatura.',
      discountPercent: !canPause && canOfferDiscount ? RETENTION_DISCOUNT_PERCENT : null,
      primaryCtaLabel: canPause
        ? 'Pausar renovação por 30 dias'
        : canOfferDiscount
          ? 'Garantir 20% de desconto'
          : null,
      offersPauseFallback: canPause,
      secondaryDiscountPercent: canPause && canOfferDiscount ? RETENTION_DISCOUNT_PERCENT : null,
      secondaryDiscountLabel:
        canPause && canOfferDiscount ? 'Prefiro 20% de desconto na assinatura' : null,
    };
  }

  // 'price', 'missing_feature', 'other'
  if (canOfferDiscount) {
    const headlineByReason: Record<'price' | 'missing_feature' | 'other', string> = {
      price: 'Antes de sair: aproveite 20% de desconto na assinatura',
      missing_feature: 'Quer ficar com 20% de desconto enquanto evoluímos esse recurso?',
      other: 'Fique no Pro com 20% de desconto especial',
    };
    const bodyByReason: Record<'price' | 'missing_feature' | 'other', string> = {
      price:
        'Para ajudar o Extrato a caber melhor no seu orçamento de concurso, liberamos um cupom pessoal de 20% OFF válido por 7 dias (no Mensal, Semestral ou Anual).',
      missing_feature:
        'Nossa evolução é guiada pelos pedidos dos assinantes. Enquanto trabalhamos nisso, você pode ativar 20% de desconto pessoal na sua assinatura.',
      other:
        'Se quiser continuar usando nuvem, simulador "E se?" e relatórios A4, você pode aplicar agora 20% de desconto exclusivo na sua assinatura.',
    };
    return {
      kind: 'discount_20',
      headline: headlineByReason[reasonCode],
      body: bodyByReason[reasonCode],
      discountPercent: RETENTION_DISCOUNT_PERCENT,
      primaryCtaLabel: 'Ativar 20% de desconto',
      offersPauseFallback: canPause,
      secondaryDiscountPercent: null,
      secondaryDiscountLabel: null,
    };
  }

  return {
    kind: 'pause_30d',
    headline: 'Você pode pausar a assinatura ou seguir com o cancelamento',
    body: canPause
      ? 'Se preferir dar um tempo sem perder seu histórico na nuvem, pause a renovação por 30 dias com apenas um clique.'
      : 'Você pode confirmar o cancelamento abaixo quando quiser; todos os seus dados seguem preservados no aparelho.',
    discountPercent: null,
    primaryCtaLabel: canPause ? 'Pausar por 30 dias' : null,
    offersPauseFallback: canPause,
    secondaryDiscountPercent: null,
    secondaryDiscountLabel: null,
  };
}
