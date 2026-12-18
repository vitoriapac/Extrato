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

export type EntitlementGateKind =
  | 'subject'
  | 'exam'
  | 'flashcard'
  | 'what_if'
  | 'pdf_export'
  | 'cloud_sync'
  | 'pdf_syllabus'
  | 'banca_analysis'
  | 'error_review_plan'
  | 'flashcard_import'
  | 'error_notebook_analytics';

export interface EntitlementGateResult {
  allowed: boolean;
  featureTitle?: string;
  featureDescription?: string;
}

const GATE_COPY: Record<
  Exclude<EntitlementGateKind, 'subject'>,
  { title: string; description: string }
> = {
  exam: {
    title: `Limite de ${FREE_TIER_LIMITS.maxActiveExams} concurso ativo no plano Gratuito`,
    description: `O plano Gratuito acompanha ${FREE_TIER_LIMITS.maxActiveExams} concurso ativo por vez. No Pro você acompanha até ${PRO_TIER_LIMITS.maxActiveExams} concursos ao mesmo tempo.`,
  },
  flashcard: {
    title: `Limite de ${FREE_TIER_LIMITS.maxErrorFlashcards} flashcards no plano Gratuito`,
    description: `Você chegou aos ${FREE_TIER_LIMITS.maxErrorFlashcards} cartões do Caderno de Erros. No Pro, o caderno guarda até ${PRO_TIER_LIMITS.maxErrorFlashcards.toLocaleString('pt-BR')} cartões.`,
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
  cloud_sync: {
    title: 'Sincronização automática na nuvem (Plano Pro)',
    description:
      'No plano Pro seus estudos sincronizam entre computador e celular com backup automático na nuvem.',
  },
  banca_analysis: {
    title: 'Banca, ritmo e refeitas (Plano Pro)',
    description:
      'Veja seu acerto na banca da sua prova contra as outras, o ritmo por questão e quanto as refeitas inflam o resultado.',
  },
  error_review_plan: {
    title: 'Erros viram revisão na Agenda (Plano Pro)',
    description:
      'No Pro, os tópicos onde você mais erra entram na Agenda como revisões, uma por dia, sem montar nada à mão.',
  },
  pdf_syllabus: {
    title: 'Importação de edital em PDF (Plano Pro)',
    description: 'Extraia disciplinas e tópicos automaticamente de editais em PDF com o plano Pro.',
  },
  flashcard_import: {
    title: 'Importação em lote de flashcards (Plano Pro)',
    description:
      'Importe seus baralhos do Anki (.tsv), CSV ou tabelas do Notion direto para o Caderno de Erros com mapeamento automático de disciplinas.',
  },
  error_notebook_analytics: {
    title: 'Raio-X avançado do Caderno de Erros (Plano Pro)',
    description:
      'Veja o ranking de armadilhas por banca, artigos/súmulas mais errados e reincidência cognitiva para atacar os gargalos certos.',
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
  if (kind === 'cloud_sync') return entitlements.canCloudSync;
  if (kind === 'pdf_syllabus') return entitlements.canParsePdfSyllabus;
  if (kind === 'banca_analysis') return entitlements.canUseBancaAnalysis;
  if (kind === 'error_review_plan') return entitlements.canUseErrorReviewPlan;
  if (kind === 'flashcard_import') return entitlements.canImportFlashcards;
  if (kind === 'error_notebook_analytics') return entitlements.canUseErrorNotebookAnalytics;
  return entitlements.canExportStrategicPdf;
}

/**
 * Análises avançadas que o plano já libera: no modo essencial elas não ficam atrás do aviso
 * "fica confiável com N…", senão quem assina o Pro não encontra o que comprou.
 */
export function planReleasedAdvancedKeys({
  profile = loadCachedProfile(),
  isDemoMode = readAppMode(globalThis.sessionStorage) === APP_MODES.DEMO,
}: { profile?: GateInput['profile']; isDemoMode?: boolean } = {}): Array<
  'e-se' | 'banca-ritmo' | 'cronobiologia'
> {
  const entitlements = resolveEntitlements(profile, Date.now(), { isDemoMode });
  const keys: Array<'e-se' | 'banca-ritmo' | 'cronobiologia'> = [];
  if (entitlements.canUseWhatIfSimulator) keys.push('e-se');
  if (entitlements.canUseBancaAnalysis) keys.push('banca-ritmo');
  if (entitlements.canUseFocusEnergyAnalytics) keys.push('cronobiologia');
  return keys;
}

/** Vagas de disciplina que ainda cabem no plano atual (Gratuito, Pro ou demonstração). */
export function remainingSubjectSlots(
  activeCount: number,
  profile: UserSubscriptionProfile | null = loadCachedProfile(),
  isDemoMode = readAppMode(globalThis.sessionStorage) === APP_MODES.DEMO
): number {
  return checkSubjectLimit(activeCount, resolveEntitlements(profile, Date.now(), { isDemoMode }))
    .remaining;
}

type CatalogSubject = {
  id: string;
  name: string;
  examMetrics?: Record<
    string,
    { expectedQuestions?: number | null; questionWeight?: number | null }
  >;
};

/** Peso na prova: questões × peso da maior fonte. Disciplina que é só parte de outra fica com 0. */
const catalogSubjectScore = (subject: CatalogSubject) =>
  Math.max(
    0,
    ...Object.values(subject.examMetrics || {}).map(
      metric => (Number(metric?.expectedQuestions) || 0) * (Number(metric?.questionWeight) || 1)
    )
  );

/**
 * Disciplinas novas de um edital que não cabem nas vagas restantes.
 * Ficam as de maior peso na prova; empate mantém a ordem do edital.
 */
export function catalogSubjectsBeyondLimit<T extends CatalogSubject>(
  newSubjects: readonly T[],
  remaining: number
): T[] {
  const slots = Math.max(0, Math.floor(remaining));
  if (newSubjects.length <= slots) return [];
  return newSubjects
    .map((subject, index) => ({ subject, index, score: catalogSubjectScore(subject) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(slots)
    .sort((a, b) => a.index - b.index)
    .map(entry => entry.subject);
}

export interface FreePlanUsageMeter {
  kind: 'subject' | 'flashcard';
  current: number;
  limit: number;
  percent: number;
  nearLimit: boolean;
  atLimit: boolean;
}

/** Retorna medidor de cota apenas quando no plano Gratuito (null no Pro ou Demonstração). */
export function getFreePlanUsageMeter(
  kind: 'subject' | 'flashcard',
  currentCount: number,
  profile: UserSubscriptionProfile | null = loadCachedProfile(),
  isDemoMode = readAppMode(globalThis.sessionStorage) === APP_MODES.DEMO
): FreePlanUsageMeter | null {
  const entitlements = resolveEntitlements(profile, Date.now(), { isDemoMode });
  if (entitlements.tier !== 'free' || entitlements.isDemoBypass) {
    return null;
  }
  const limit =
    kind === 'subject' ? FREE_TIER_LIMITS.maxActiveSubjects : FREE_TIER_LIMITS.maxErrorFlashcards;
  const current = Math.max(0, Math.round(Number(currentCount) || 0));
  const percent = Math.min(100, Math.round((current / limit) * 100));
  return {
    kind,
    current,
    limit,
    percent,
    nearLimit: percent >= 75,
    atLimit: current >= limit,
  };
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
