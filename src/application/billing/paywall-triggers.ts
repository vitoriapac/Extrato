import {
  checkExamLimit,
  checkFlashcardLimit,
  checkSubjectLimit,
  FREE_TIER_LIMITS,
  PRO_TIER_LIMITS,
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

const GATE_COPY: Record<Exclude<EntitlementGateKind, 'subject'>, { title: string; description: string }> = {
  exam: {
    title: `Limite de ${FREE_TIER_LIMITS.maxActiveExams} concurso ativo no plano Free`,
    description:
      `O plano Gratuito acompanha ${FREE_TIER_LIMITS.maxActiveExams} concurso ativo por vez. No Pro você acompanha até ${PRO_TIER_LIMITS.maxActiveExams} concursos ao mesmo tempo.`,
  },
  flashcard: {
    title: `Limite de ${FREE_TIER_LIMITS.maxErrorFlashcards} flashcards no plano Free`,
    description:
      `Você chegou aos ${FREE_TIER_LIMITS.maxErrorFlashcards} cartões do Caderno de Erros. No Pro, o caderno guarda até ${PRO_TIER_LIMITS.maxErrorFlashcards.toLocaleString('pt-BR')} cartões.`,
  },
  what_if: {
    title: 'Compare todos os cenários com o Pro',
    description:
      'Você viu o cenário de +30 min por dia. No Pro você testa qualquer combinação de tempo, prazo e meta, quantas vezes quiser, sem mexer no seu plano.',
  },
  pdf_export: {
    title: 'Relatório Estratégico em PDF A4 (Plano Pro)',
    description:
      'Exporte seu dossiê completo de evolução, lacunas e aderência em PDF com o plano Pro.',
  },
};

/** Texto do limite de disciplinas: diz o que muda com o Pro, a partir de quantas o aluno já tem. */
export function subjectGateCopy(currentCount: number): { title: string; description: string } {
  const max = FREE_TIER_LIMITS.maxActiveSubjects;
  const next = Math.max(currentCount, max) + 1;
  return {
    title: `Sua ${next}ª disciplina entra com o Pro`,
    description: `No Gratuito, plano do dia, prontidão e ciclo de estudos acompanham até ${max} disciplinas. Com o Pro, a ${next}ª e as próximas entram em tudo isso, e o edital completo cabe no seu plano. Suas ${max} disciplinas atuais continuam como estão.`,
  };
}

type GateInput = {
  kind: EntitlementGateKind;
  currentCount?: number;
  profile?: UserSubscriptionProfile | null;
  isDemoMode?: boolean;
};

/** Só verifica o limite, sem abrir o paywall (para prévias como a do simulador). */
export function isEntitlementAllowed({
  kind,
  currentCount = 0,
  profile = loadCachedProfile(),
  isDemoMode = readAppMode(globalThis.sessionStorage) === APP_MODES.DEMO,
}: GateInput): boolean {
  const entitlements = resolveEntitlements(profile, Date.now(), { isDemoMode });
  if (kind === 'subject') return checkSubjectLimit(currentCount, entitlements).allowed;
  if (kind === 'exam') return checkExamLimit(currentCount, entitlements).allowed;
  if (kind === 'flashcard') return checkFlashcardLimit(currentCount, entitlements).allowed;
  if (kind === 'what_if') return entitlements.canUseWhatIfSimulator;
  return entitlements.canExportStrategicPdf;
}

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
  if (isEntitlementAllowed({ kind, currentCount, profile, isDemoMode })) {
    return { allowed: true };
  }

  const copy = kind === 'subject' ? subjectGateCopy(currentCount) : GATE_COPY[kind];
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
