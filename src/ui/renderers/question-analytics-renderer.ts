import { formatDecimal, formatPercent } from '../../core/format-number.js';
import { escapeHtml as defaultEscapeHtml } from '../../core/utils.js';
import { buildSubjectWeeklyTrendVisual } from '../../domain/practice/practice-visual-models.js';
import { renderWeeklyTrendChart } from '../primitives/charts/charts.js';
import { renderIconSvg } from '../primitives/icon.js';

function renderStatusIcon(icon: unknown): string {
  const name = typeof icon === 'string' ? icon.trim() : '';
  if (!name || name === '—') return name ? defaultEscapeHtml(name) : '';
  if (/^[a-z0-9-]+$/i.test(name)) {
    return renderIconSvg(name, { size: 14, className: 'icon-inline' });
  }
  return defaultEscapeHtml(name);
}

export function renderQuestionAnalyticsSummary({
  resolved,
  accuracy,
  coverage,
  trend,
  subjectName,
}: any) {
  const scopeLabel = subjectName ? `Disciplina: ${defaultEscapeHtml(subjectName)} · ` : '';
  return (
    [
      ['Acerto', accuracy === null ? '—' : `${formatPercent(accuracy)}`],
      ['Cobertura por tópico', `${formatPercent(coverage)}`],
      ['Questões', resolved],
    ]
      .map(
        ([label, value]) =>
          `<div class="question-analysis-metric"><strong>${value}</strong><span>${label}</span></div>`
      )
      .join('') +
    `<p class="question-analysis-trend">${scopeLabel}Tendência: ${renderStatusIcon(trend?.icon)} ${defaultEscapeHtml(trend?.label || 'Amostra insuficiente')}. A comparação exige pelo menos 30 questões em cada janela.</p>`
  );
}

export function renderTopicQuestionPerformance({
  mode,
  topics,
  masteryForTopic,
  colorSlot,
  escapeHtml,
}: any) {
  const tabs = `<div class="analytics-view-tabs" role="group" aria-label="Filtrar desempenho por dados"><button class="btn small ${mode === 'with-data' ? '' : 'ghost'}" data-delegated-click="setPerformanceViewMode('with-data')">Com dados</button><button class="btn small ${mode === 'insufficient' ? '' : 'ghost'}" data-delegated-click="setPerformanceViewMode('insufficient')">Amostra insuficiente</button><button class="btn small ${mode === 'without-data' ? '' : 'ghost'}" data-delegated-click="setPerformanceViewMode('without-data')">Sem dados</button><button class="btn small ${mode === 'all' ? '' : 'ghost'}" data-delegated-click="setPerformanceViewMode('all')">Todos</button></div>`;
  if (!topics.length)
    return (
      tabs +
      `<div class="empty-state empty-state--compact"><strong>${mode === 'with-data' ? 'Nenhum tópico possui amostra suficiente' : 'Nenhum tópico nesta categoria'}</strong><p>${mode === 'with-data' ? 'São necessárias pelo menos 30 questões por tópico para esta visualização.' : 'Altere o filtro para visualizar os demais tópicos.'}</p></div>`
    );
  // Todos os tópicos: "Mostrar mais" é do montador de listas (#questionPerformanceRecords).
  const rows = topics
    .map((topic: any) => {
      const mastery = masteryForTopic(topic.id),
        width = topic.accuracy === null ? 0 : topic.accuracy;
      const fillClass = colorSlot
        ? `subject-bg-${colorSlot}`
        : `performance-fill ${topic.classification.key}`;
      return `<div class="performance-row"><div class="performance-name">${escapeHtml(topic.name)}<div class="performance-meta">${formatDecimal(topic.resolved)} questões · ${topic.confidence.label} · domínio ${mastery.value == null ? 'aguardando dados' : mastery.value + '/100'}</div></div><div class="performance-track"><div class="${fillClass} rounded-full" style="width:${width}%"></div></div><div class="performance-value">${renderStatusIcon(topic.classification?.icon)} ${topic.accuracy === null ? '—' : formatDecimal(topic.accuracy) + '%'}</div></div>`;
    })
    .join('');
  return tabs + `<div id="questionPerformanceRecords">${rows}</div>`;
}

export function renderWeeklyQuestionTrend({
  weeks = [],
  trend = {},
  colorSlot = 1,
  formatDate,
}: any) {
  const visual = buildSubjectWeeklyTrendVisual({
    weeks,
    trend,
    colorSlot,
    formatDate,
  });
  return renderWeeklyTrendChart({ visual });
}

export function renderQuestionErrorToolbar({ days, topicId, topics, escapeHtml, escapeAttr }: any) {
  return `<div class="error-analysis-toolbar"><select aria-label="Período do perfil de erros" data-delegated-change="setErrorAnalysisFilter('days',this.value)">${[7, 30, 60, 90].map(option => `<option value="${option}" ${days === option ? 'selected' : ''}>Últimos ${option} dias</option>`).join('')}</select><select aria-label="Tópico do perfil de erros" data-delegated-change="setErrorAnalysisFilter('topicId',this.value)"><option value="">Todos os tópicos</option>${topics.map((topic: any) => `<option value="${escapeAttr(topic.id)}" ${topicId === topic.id ? 'selected' : ''}>${escapeHtml(topic.name)}</option>`).join('')}</select></div>`;
}
