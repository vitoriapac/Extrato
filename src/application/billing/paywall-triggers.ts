import {
  checkExamLimit,
  checkFlashcardLimit,
  checkSubjectLimit,
  FREE_TIER_LIMITS,
  resolveEntitlements,
  type UserSubscriptionProfile,
} from '../../domain/billing/entitlements.js';
import { loadCachedProfile } from '../../auth/saas-auth-service.js';
import { APP_MODES, readAppMode } from '../demo/demo-mode.js';

export type EntitlementGateKind = 'subject' | 'exam' | 'flashcard' | 'what_if' | 'pdf_export';

export interface EntitlementGateResult {
  allowed: boolean;
  featureTitle?: string;
  featureDescription?: string;
}

const GATE_COPY: Record<EntitlementGateKind, { title: string; description: string }> = {
  subject: {
    title: `Limite de ${FREE_TIER_LIMITS.maxActiveSubjects} disciplinas no plano Free`,
    description:
      'O plano Free permite até 8 disciplinas ativas. Faça upgrade para o Pro para cadastrar editais completos sem limites.',
  },
  exam: {
    title: `Limite de ${FREE_TIER_LIMITS.maxActiveExams} concurso ativo no plano Free`,
    description:
      'O plano Free acompanha 1 concurso ativo por vez. No plano Pro você gerencia até 10 concursos simultâneos.',
  },
  flashcard: {
    title: `Limite de ${FREE_TIER_LIMITS.maxErrorFlashcards} flashcards no plano Free`,
    description:
      'Você atingiu o teto de 30 cartões no Caderno de Erros. Libere revisões ilimitadas no plano Pro.',
  },
  what_if: {
    title: 'Simulador de Cenários "E se?" (Plano Pro)',
    description:
      'Simule horas extras, redistribuição de foco e Modo Reta Final sem alterar seu planejamento real.',
  },
  pdf_export: {
    title: 'Relatório Estratégico em PDF A4 (Plano Pro)',
    description:
      'Exporte seu dossiê completo de evolução, lacunas e aderência em PDF com o plano Pro.',
  },
};

/**
 * Verifica os limites do plano Free/Pro e dispara a abertura do PaywallModal quando bloqueado.
 */
export function guardEntitlementLimit({
  kind,
  currentCount = 0,
  // Sem argumentos: plano do perfil em cache (servidor via ensure_profile) e modo demonstração da sessão.
  profile = loadCachedProfile(),
  isDemoMode = readAppMode(globalThis.sessionStorage) === APP_MODES.DEMO,
  dispatchTarget = typeof document !== 'undefined' ? document : undefined,
}: {
  kind: EntitlementGateKind;
  currentCount?: number;
  profile?: UserSubscriptionProfile | null;
  isDemoMode?: boolean;
  dispatchTarget?: EventTarget;
}): EntitlementGateResult {
  const entitlements = resolveEntitlements(profile, Date.now(), { isDemoMode });

  let allowed = true;
  if (kind === 'subject') {
    allowed = checkSubjectLimit(currentCount, entitlements).allowed;
  } else if (kind === 'exam') {
    allowed = checkExamLimit(currentCount, entitlements).allowed;
  } else if (kind === 'flashcard') {
    allowed = checkFlashcardLimit(currentCount, entitlements).allowed;
  } else if (kind === 'what_if') {
    allowed = entitlements.canUseWhatIfSimulator;
  } else if (kind === 'pdf_export') {
    allowed = entitlements.canExportStrategicPdf;
  }

  if (allowed) {
    return { allowed: true };
  }

  const copy = GATE_COPY[kind];
  if (dispatchTarget && typeof CustomEvent === 'function') {
    dispatchTarget.dispatchEvent(
      new CustomEvent('extrato:open-paywall', {
        detail: {
          kind,
          featureTitle: copy.title,
          featureDescription: copy.description,
        },
      })
    );
  }

  return {
    allowed: false,
    featureTitle: copy.title,
    featureDescription: copy.description,
  };
}
