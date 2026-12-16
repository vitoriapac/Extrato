import { escapeHtml as coreEscapeHtml } from '../../core/utils.js';
import { buildSubjectStudyDistributionVisual } from '../../domain/planning/planning-visual-models.js';
import { renderGroupedBarChart } from '../primitives/charts/charts.js';
import { formatPlanMinutes } from '../../core/format-duration.js';

const fmt = formatPlanMinutes;

export function renderStudyDistribution(
  model: Record<string, any>,
  {
    escapeHtml = coreEscapeHtml,
    subjects = [],
  }: { escapeHtml?: (s: string) => string; subjects?: any[] } = {}
): string {
  if (model.state !== 'ready' || !model.rows || model.rows.length === 0) {
    return '<div class="ui-state--empty">Registre planos ou sessões para comparar a distribuição do tempo entre disciplinas.</div>';
  }

  const subjectsList =
    subjects && subjects.length > 0
      ? subjects
      : model.rows.map((r: any) => ({ id: r.subjectId, name: r.name }));

  const visual = buildSubjectStudyDistributionVisual({
    distributionRows: model.rows,
    subjects: subjectsList,
  });

  const chartHtml = renderGroupedBarChart({
    rows: visual.rows,
    maxMinutes: visual.maxMinutes,
    label: 'Distribuição de estudo da semana por matéria: Planejado vs Realizado',
  });

  const noteHtml = `<p class="analytics-note mb-3">Até hoje nesta semana: ${fmt(model.plannedMinutes)} com tarefa marcada e ${fmt(model.studiedMinutes)} estudados.</p>`;
  const maskedHtml = visual.maskedNegligence
    ? `<p class="analytics-note mt-2" data-masked-negligence="true">Atenção à distribuição: o superávit ou estudo extra em outras matérias não compensa o déficit em <strong>${escapeHtml(visual.neglectedSubjects.slice(0, 3).join(', '))}</strong>.</p>`
    : '';
  const statusRulesHtml = `<p class="analytics-note mt-1" data-status-rules="true">Status por matéria: <strong>No ritmo</strong> (diferença de até ${fmt(15)}), <strong>Superávit</strong> (acima do planejado na matéria), <strong>Déficit</strong> (abaixo do planejado) e <strong>Extra</strong> (estudo avulso sem meta na semana).</p>`;

  return `<div class="study-distribution-wrap">${noteHtml}${chartHtml}${maskedHtml}${statusRulesHtml}</div>`;
}
