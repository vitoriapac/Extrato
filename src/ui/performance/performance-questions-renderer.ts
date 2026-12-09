import { formatInteger } from '../../core/format-number.js';
import { pluralize } from '../../core/utils.js';
import { renderWindowBadge } from './window-badge.js';
import { renderMetricCard } from '../components/presentation.js';
import { formatDateBR } from '../../core/format-date.js';
import { formatPercent, formatPoints } from '../../core/format-number.js';
import { renderQuestionEvolution } from '../renderers/question-evolution-renderer.js';
import { renderErrorProfileChart } from './error-profile-chart.js';
import { renderMultiLineChart } from '../primitives/charts/charts.js';
import {
  renderPerformanceStory,
  renderPerformanceSummary,
  renderPerformanceDetails,
} from './performance-story.js';

const percent = (value: number | null | undefined) => formatPercent(value);
const delta = (value: number) =>
  value == null ? 'Sem base anterior' : formatPoints(value);

export function renderPerformanceQuestions({
  evolution,
  analysis,
  previousAccuracy = null,
  multiSubjectPerformance = null,
  range,
  formatDate,
  escapeHtml,
  escapeAttr = escapeHtml,
  targetScore = null,
  selectedQuestionSubjects = [],
  excludedQuestionsCount = 0,
  period = '',
}: any = {}) {
  if (!analysis.questionCount)
    return '<div class="empty-state empty-state--compact" role="status"><strong>Sem questões neste período</strong><p>Registre questões pessoais vinculadas a tópicos do concurso ativo para acompanhar precisão, volume e erros.</p><button type="button" class="btn ghost small" data-performance-open="questoes">Registrar questões</button></div>';
  const trend =
    range.comparePrevious && analysis.accuracy != null && previousAccuracy != null
      ? analysis.accuracy - previousAccuracy
      : null;
  const win = renderWindowBadge('period', range?.label || '');
  const kpis = `<section class="performance-kpis ui-metric-group" aria-label="Indicadores de questões">
    ${renderMetricCard({ label: 'Questões respondidas', windowBadge: win, value: formatInteger(analysis.questionCount), detail: 'Respostas pessoais no período' })}
    ${renderMetricCard({ label: 'Precisão', windowBadge: win, value: percent(analysis.accuracy), detail: 'Acertos ÷ questões respondidas' })}
    ${renderMetricCard({ label: 'Erros', windowBadge: win, value: formatInteger(analysis.errors), detail: 'Inclui erros sem categoria' })}
    ${renderMetricCard({ label: 'Evolução', windowBadge: win, value: delta(trend!), detail: range.comparePrevious ? 'Precisão × período anterior' : 'Comparação desativada' })}
  </section>`;
  const formatBucketPeriod = (key: string) =>
    evolution.monthly && /^\d{4}-\d{2}$/.test(key)
      ? `${key.slice(5, 7)}/${key.slice(0, 4)}`
      : formatDateBR(key);
  const minHalf = Number(analysis.minTopicHalfSample) || 30;
  const buckets = evolution.buckets
    .map(
      (row: any) =>
        `<tr><th scope="row">${escapeHtml(formatBucketPeriod(row.key))}</th><td>${formatInteger(row.resolved)}</td><td>${formatInteger(row.correct)}</td><td>${formatInteger(row.errors)}</td><td>${percent(row.accuracy)}</td></tr>`
    )
    .join('');
  const volume = `<section class="performance-block"><h3>Volume × precisão</h3>${buckets ? `<div class="performance-table-scroll"><table><caption>Acertos, erros e precisão por período (a linha de tendência precisa de amostra mínima).</caption><thead><tr><th>Período</th><th>Questões</th><th>Acertos</th><th>Erros</th><th>Precisão</th></tr></thead><tbody>${buckets}</tbody></table></div>` : '<p class="empty-state empty-state--compact">Sem questões neste período.</p>'}</section>`;
  const categories = analysis.errorCategories.filter((item: any) => item.count > 0);
  const errorChart = renderErrorProfileChart({
    categories,
    uncategorizedCount: analysis.uncategorizedErrors,
    totalErrors: analysis.errors || 0,
    escapeHtml,
  });
  const errors = `<section class="performance-block"><h3>Perfil de erros</h3>${errorChart || '<p class="empty-state empty-state--compact">Nenhum erro categorizado neste período.</p>'}</section>`;
  const comparable = analysis.topics.filter((item: any) => item.delta != null);
  const grouped = (title: string, rows: Array<Record<string, any>>) =>
    `<div><h4>${title}</h4>${rows.length ? `<ul class="performance-changes">${rows.map((row: any) => `<li><strong>${escapeHtml(row.name)}</strong><span>${delta(row.delta)} · ${row.beforeTotal} → ${row.afterTotal} questões</span></li>`).join('')}</ul>` : `<p class="analytics-note">Nenhum tópico com ${minHalf} questões em cada metade do período.</p>`}</div>`;
  const topics = `<section class="performance-block"><h3>Tópicos em evolução</h3><p class="analytics-note">Comparação entre metades do período. Cada metade precisa de pelo menos ${minHalf} questões; a mudança na dificuldade das questões também pode afetar a precisão.</p><div class="performance-topic-groups">${grouped(
    'Maiores evoluções',
    comparable
      .filter((item: any) => item.delta > 0)
      .sort((a: any, b: any) => b.delta - a.delta)
      .slice(0, 5)
  )}${grouped(
    'Maiores quedas',
    comparable
      .filter((item: any) => item.delta < 0)
      .sort((a: any, b: any) => a.delta - b.delta)
      .slice(0, 5)
  )}</div></section>`;
  const summary =
    analysis.accuracy == null
      ? 'Ainda não há precisão calculável.'
      : `Precisão de ${formatPercent(analysis.accuracy)} em ${formatInteger(analysis.questionCount)} questões respondidas.`;
  const scopeNoteHtml =
    excludedQuestionsCount > 0
      ? `<p class="analytics-note">Recorte do concurso ativo: ${formatInteger(excludedQuestionsCount)} ${excludedQuestionsCount === 1 ? 'questão registrada' : 'questões registradas'} no período sem tópico vinculado (ou de outra prova) não ${excludedQuestionsCount === 1 ? 'entra' : 'entram'} neste recorte.</p>`
      : '';

  const msp = multiSubjectPerformance;
  let multiLineSection = '';
  if (msp && msp.series.length > 0 && msp.periods.length > 0) {
    // Muitas curvas geram ruído visual: o gráfico traça até 3 séries simultaneamente (selecionadas ou 3 de menor precisão).
    const chartLimit = 3;
    const seriesById = new Map((msp.series || []).map((s: any) => [s.subjectId, s]));
    const activeSelectedIds = (
      Array.isArray(selectedQuestionSubjects) ? selectedQuestionSubjects : []
    )
      .filter((id: string) => seriesById.has(id))
      .slice(0, chartLimit);
    const hasCustomSelection = activeSelectedIds.length > 0;
    const selectedSet = new Set(activeSelectedIds);
    const chartSeries = hasCustomSelection
      ? activeSelectedIds.map((id: string) => seriesById.get(id))
      : msp.series.length > chartLimit
        ? [...msp.series]
            .sort((a: any, b: any) => (a.overallAccuracy ?? 101) - (b.overallAccuracy ?? 101))
            .slice(0, chartLimit)
        : msp.series;
    const multiChart = renderMultiLineChart({
      series: chartSeries,
      periodLabels: msp.periodLabels,
    });
    const renderSubRow = (s: any) => {
      const isSelected = selectedSet.has(s.subjectId);
      const smallSample = s.totalResolved > 0 && s.totalResolved < 30;
      return `<li class="flex items-center justify-between gap-2 py-1 text-xs border-b border-border-subtle/50 last:border-b-0"><button type="button" class="btn ghost small flex items-center gap-2 min-w-0 text-left" data-performance-question-subject="${escapeAttr(s.subjectId)}" aria-pressed="${isSelected ? 'true' : 'false'}"><span class="subject-color-swatch subject-color-${s.colorSlot} shrink-0" aria-hidden="true"></span><span class="truncate font-medium">${escapeHtml(s.subjectName)}</span></button><div class="shrink-0 text-content-secondary font-data">${formatInteger(s.totalCorrect)}/${formatInteger(s.totalResolved)} <strong class="text-content-primary">(${s.overallAccuracy == null ? 'Sem dados' : formatPercent(s.overallAccuracy)})</strong>${smallSample ? ' <small class="text-content-secondary">· amostra pequena</small>' : ''}</div></li>`;
    };
    const visibleListLimit = 5;
    const primaryRows = msp.series.slice(0, visibleListLimit).map(renderSubRow).join('');
    const extraRows = msp.series.slice(visibleListLimit).map(renderSubRow).join('');
    const subtitleNote = hasCustomSelection
      ? `Mostrando ${pluralize(activeSelectedIds.length, 'disciplina selecionada', 'disciplinas selecionadas')} no gráfico (até ${chartLimit}).`
      : `Evolução da taxa de acerto nas questões por período, nas cores de cada matéria.${msp.series.length > chartLimit ? ` O gráfico traça as ${chartLimit} de menor precisão; selecione até ${chartLimit} na lista.` : ''}`;

    multiLineSection = `<section class="performance-block" aria-label="Evolução da precisão por disciplina">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
        <div>
          <h3 class="m-0">Precisão por disciplina</h3>
          <p class="analytics-note m-0">${subtitleNote}</p>
        </div>
        ${hasCustomSelection ? '<button type="button" class="btn ghost small" data-performance-question-subjects-reset>Mostrar 3 menores precisões</button>' : ''}
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start mt-3">
        <div class="lg:col-span-2 overflow-x-auto">
          ${multiChart}
        </div>
        <div class="bg-surface-subtle/50 p-4 rounded-default border-t border-border-subtle">
          <div class="mb-3">
            <span class="text-3xl font-semibold font-display text-content-primary">${msp.overallAccuracy == null ? 'Sem dados' : formatPercent(msp.overallAccuracy)}</span>
            <p class="text-xs text-content-secondary m-0">${pluralize(msp.totalResolved, 'questão', 'questões')} · ${pluralize(msp.totalCorrect, 'acerto', 'acertos')}</p>
            <span class="text-xs font-medium text-content-secondary mt-1 inline-block">Precisão geral no período</span>
          </div>
          <ul class="m-0 p-0 list-none space-y-1">
            ${primaryRows}
          </ul>
          ${extraRows ? `<details class="performance-more mt-2" data-fold-key="questions-all-subjects"><summary>Mostrar todas as ${formatInteger(msp.series.length)} disciplinas</summary><ul class="m-0 p-0 list-none space-y-1 mt-1">${extraRows}</ul></details>` : ''}
        </div>
      </div>
    </section>`;
  }

  const activePeriod = String(period || range?.period || '');
  const expandActionHtml =
    evolution.state !== 'ready' && activePeriod !== 'all'
      ? activePeriod === '90'
        ? '<button type="button" class="btn ghost small" data-performance-set-period="all">Ver todo o período</button>'
        : '<button type="button" class="btn ghost small" data-performance-set-period="90">Ver últimos 90 dias</button>'
      : '';
  return `${renderPerformanceSummary(renderPerformanceStory({ title: 'Resultado das questões', summary }), kpis, scopeNoteHtml)}${multiLineSection}<section class="performance-block" aria-label="Evolução da precisão">${renderQuestionEvolution(evolution, { formatDate, targetPercent: targetScore == null || targetScore === '' ? null : Number(targetScore), expandActionHtml })}</section>${errors}${renderPerformanceDetails('Volume e tópicos', volume + topics)}`;
}
