import type { CompositeScoreProjectionResult } from '../../domain/forecasts/composite-score-projection.js';
import type { ProjectionAccuracySummary } from '../../domain/planning/post-exam.js';
import { renderEvidenceQuality } from './evidence-quality-renderer.js';
const escape = (value: unknown) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char: string) =>
      (
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }) as Record<
          string,
          string
        >
      )[char]
  );
export function renderScoreProjectionEvidence(
  model: Record<string, any>,
  candidates: any[] = [],
  composite: CompositeScoreProjectionResult | null = null,
  projectionAccuracy: ProjectionAccuracySummary | null = null
) {
  if (!model?.available)
    return `<section class="chart-frame"><h4>Projeção de pontuação</h4><p>${escape(model?.reason || 'Aguardando simulados comparáveis.')}</p><p>A prontidão resume a preparação e não é uma previsão de nota.</p></section>`;
  const gaps = candidates
    .filter(item => item.examImpact >= 70 && item.mastery != null && item.mastery < 70)
    .sort((a, b) => (b.score || 0) - (a.score || 0))
    .slice(0, 3);
  const compositeHtml =
    composite?.available && composite.compositeBand
      ? `<p><strong>Projeção composta (Objetiva ${composite.objectiveWeightPercent}% + Discursiva ${composite.essayWeightPercent}%):</strong> faixa estimada de <strong>${composite.compositeBand.low}% a ${composite.compositeBand.high}%</strong> (central ${composite.compositeBand.central}%; média de ${composite.gradedEssaysCount} discursiva(s): ${composite.essayAveragePercent}%).${composite.belowEssayMinimum ? ' <strong>Atenção:</strong> média da discursiva abaixo do mínimo eliminatório.' : ''}</p>`
      : '';
  const accuracyHtml = projectionAccuracy
    ? `<p><strong>Acurácia histórica:</strong> ${escape(projectionAccuracy.summaryText)}</p>`
    : '';
  return `<section class="chart-frame"><h4>Base e limites da projeção</h4>${renderEvidenceQuality({ label: model.confidenceLabel, counts: { Simulados: model.evidence.observationCount, Questões: model.evidence.sampleSize, 'Dias de histórico': model.evidence.spanDays }, reasons: [model.reason] })}<p>Confiança ${model.confidenceLabel.toLowerCase()} · meta ${model.target}% · ${({ below: 'faixa abaixo da meta', above: 'faixa acima da meta', overlap: 'meta dentro da faixa estimada' } as Record<string, any>)[model.status]}.</p>${compositeHtml}${accuracyHtml}<p>${model.evidence.observationCount} simulados comparáveis · ${model.evidence.sampleSize} questões · ${model.evidence.spanDays} dias entre observações · ${model.evidence.excludedCount} simulados de outra composição excluídos.</p><p>${escape(model.reason)}</p><p>${model.calibration.state === 'retrospective' ? `Checagem retrospectiva: ${model.calibration.observations} resultados previstos apenas com os três anteriores; erro absoluto médio ${model.calibration.meanAbsoluteError} p.p.` : 'Calibração retrospectiva insuficiente. A faixa usa margem conservadora.'} ${model.evidence.compositionKnown ? 'A composição compara disciplinas e quantidades registradas; dificuldade pode variar.' : 'Sem detalhamento por disciplina, a comparabilidade é limitada e a confiança permanece baixa.'}</p>${gaps.length ? `<details><summary>Cenário de redução das três principais lacunas</summary><ul>${gaps.map(item => `<li>${escape(item.topicName || item.name || 'Tópico')} · domínio ${Math.round(item.mastery)}/100 · impacto ${Math.round(item.examImpact)}/100</li>`).join('')}</ul><p>Melhorar essas lacunas pode favorecer a preparação. Sem pesos oficiais completos e desempenho medido por tópico, não há conversão confiável desse cenário em pontos.</p></details>` : ''}<p>Estimativa descritiva em escala percentual; não garante nota na prova nem probabilidade de aprovação.</p></section>`;
}
