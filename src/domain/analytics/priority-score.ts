import {
  calculateFactorScore,
  createScoreResult,
  describeScoreEvidence,
} from './score-evidence.js';

export const PRIORITY_ALGORITHM_VERSION = 6;
export const PRIORITY_WEIGHTS = Object.freeze({
  examImpact: 0.225,
  retentionRisk: 0.175,
  masteryGap: 0.175,
  trendRisk: 0.1,
  reviewUrgency: 0.1,
  reviewHealthRisk: 0.1,
  planAlignment: 0.0625,
  recencyRisk: 0.0625,
});

export interface PriorityCandidate {
  examImpact?: number | null;
  retentionRisk?: number | null;
  retentionNeed?: number | null;
  masteryGap?: number | null;
  trendRisk?: number | null;
  reviewUrgency?: number | null;
  reviewHealthRisk?: number | null;
  planAlignment?: number | null;
  recencyRisk?: number | null;
  evidenceStrength?: number | null;
  [key: string]: any;
}

function distanceText(days: number | null | undefined) {
  if (days == null) return 'sem data';
  if (days === 0) return 'hoje';
  if (days < 14) return days === 1 ? 'em 1 dia' : `em ${days} dias`;
  if (days < 60) return `em ${Math.round(days / 7)} semanas`;
  const months = Math.round(days / 30);
  return months === 1 ? 'em 1 mês' : `em ${months} meses`;
}

/**
 * Calcula a pontuação e justificativa de prioridade para um tópico ou candidato de estudo.
 */
export function calculatePriorityScore(candidate: PriorityCandidate = {}) {
  const result = calculateFactorScore(
    { ...candidate, retentionRisk: candidate.retentionRisk ?? candidate.retentionNeed },
    PRIORITY_WEIGHTS
  );
  const reasons = [];
  if (result.factors.trendRisk >= 60) reasons.push('tendência recente em queda');
  if (result.factors.reviewUrgency >= 40) reasons.push('revisão atrasada ou prevista para agora');
  if (result.factors.reviewHealthRisk >= 40)
    reasons.push('saúde da revisão (revisões feitas no prazo) requer atenção');
  if (result.factors.retentionRisk >= 40) reasons.push('retenção estimada pede reforço');
  if (result.factors.masteryGap >= 40) reasons.push('há margem relevante para melhorar o domínio');
  if (result.factors.examImpact >= 60) {
    const sources = candidate.examImpactSources as
      Array<{ impact: number; name: string; daysToExam: number | null }> | undefined;
    reasons.push(
      sources?.length
        ? 'vale ' +
            sources
              .map(s => `${Math.round(s.impact)} em ${s.name} (${distanceText(s.daysToExam)})`)
              .join(' e ')
        : 'alto impacto configurado na prova'
    );
  }
  if (result.factors.recencyRisk >= 40) reasons.push('tempo elevado sem contato');
  const evidence = describeScoreEvidence({
    completeness: result.completeness,
    evidenceStrength: candidate.evidenceStrength ?? result.completeness,
  });
  const finalReasons = reasons.length
    ? reasons
    : ['prioridade calculada pelos fatores disponíveis'];
  return {
    ...result,
    ...createScoreResult({
      value: result.value,
      state:
        result.value === null ? 'empty' : result.completeness < 0.5 ? 'insufficient' : 'estimated',
      evidence,
      confidence: evidence.evidenceStrength,
      factors: result.factors,
      reasons: finalReasons,
      algorithmVersion: PRIORITY_ALGORITHM_VERSION,
    }),
    score: result.value ?? 0,
    confidenceLabel: evidence.evidenceLabel,
  };
}
