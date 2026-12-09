import { pluralize } from '../../core/utils.js';
import { chartSize } from '../primitives/charts/chart-size.js';
import { formatDelta } from '../../core/format-number.js';
import { renderChartFrame, renderChartTooltip } from '../chart-components.js';
import {
  buildReadinessEvolution,
  compareReadinessSnapshots,
} from '../../application/analytics/build-readiness-evolution.js';
import { displayReadinessValue } from '../../application/analytics/build-header-view-model.js';

type Row = Record<string, any>;
const points = (value: number) =>
  `${formatDelta(value)} ${Math.abs(value) === 1 ? 'ponto' : 'pontos'}`;
const value = (item: Row | null | undefined) => (item ? `${item.score}/100` : '—');

export function renderReadinessHistory(
  items: Row[] = [],
  {
    formatDate,
    escapeHtml,
    current = null,
    today = null,
    activeExamTags = items[0]?.activeExamTags || [],
    showComparisonDetails = true,
    maxPoints = 12,
  }: any = {}
) {
  const model = buildReadinessEvolution({
    snapshots: items,
    activeExamTags,
    current: displayReadinessValue(current) == null ? null : current,
    today,
  });
  const currentDelta = model.currentComparison;
  const weekly = model.weeklyComparison;
  const summary = `<div class="readiness-history-summary"><div><span>Prontidão atual</span><strong>${value(model.current)}</strong><small>${model.current ? 'Cálculo atual · evidência do índice: ' + escapeHtml(model.current.confidenceLabel) : 'Aguardando dados atuais'}</small></div><div><span>Último fechamento</span><strong>${value(model.latest)}</strong><small>${model.latest ? escapeHtml(formatDate(model.latest.date)) : 'Salve um fechamento semanal'}</small></div><div><span>Entre os dois últimos fechamentos</span><strong>${weekly.delta === null ? '—' : points(weekly.delta)}</strong><small>${model.weeklyPeriod ? escapeHtml(formatDate(model.weeklyPeriod.start) + ' a ' + formatDate(model.weeklyPeriod.end)) : 'São necessários dois fechamentos'}${weekly.state === 'comparable' ? ' · ' + weekly.trend : ''}</small></div><div><span>Melhor registro comparável</span><strong>${value(model.best)}</strong><small>${model.best ? escapeHtml(formatDate(model.best.date)) : 'Sem registro com a mesma base de cálculo'}</small></div></div>`;
  const notice =
    weekly.state !== 'comparable' && model.weeklyPeriod
      ? `<p class="context-note context-note--info">${escapeHtml(weekly.reason)}</p>`
      : '';
  const factors = (comparison: Row) => {
    if (comparison.state !== 'comparable')
      return `<p class="analytics-note">${escapeHtml(comparison.reason)}</p>`;
    const rows = comparison.factors.filter((item: any) => item.delta !== 0).slice(0, 5);
    return `<p class="analytics-note">${escapeHtml(comparison.reason)}</p>${rows.length ? `<ul class="readiness-factor-changes">${rows.map((item: any) => `<li><strong>${escapeHtml(item.label)} · ${item.delta > 0 ? 'subiu' : 'caiu'}</strong><span>${item.before} → ${item.after}/100 · contribuição ${points(item.contribution)}</span></li>`).join('')}</ul>` : '<p class="analytics-note">Os fatores disponíveis permaneceram estáveis.</p>'}`;
  };
  const explanation =
    model.latest && model.current
      ? `<details class="readiness-history-explanation"><summary>O que mudou desde o último fechamento?${currentDelta.delta === null ? '' : ' · ' + points(currentDelta.delta)}</summary>${factors(currentDelta)}</details>`
      : '';
  const weeklyFactors = model.weeklyPeriod
    ? `<details class="readiness-history-explanation"><summary>Fatores da variação entre os dois últimos fechamentos</summary>${factors(weekly)}</details>`
    : '';
  const rows = model.history.slice(-Math.max(1, Number(maxPoints) || 12)),
    { width, height } = chartSize(640, 180),
    left = 32,
    right = 16,
    top = 12,
    bottom = 27,
    plotWidth = width - left - right,
    plotHeight = height - top - bottom;
  const currentScore =
    rows.length && Number.isFinite(Number(model.current?.score))
      ? Number(model.current!.score)
      : null;
  const slots = rows.length + (currentScore === null ? 0 : 1);
  const scores = [
    ...rows.map(item => Number(item.score)),
    ...(currentScore === null ? [] : [currentScore]),
  ];
  // Escala ajustada aos dados (0–100 achatava fechamentos entre 50 e 60); mínimo de 20 pontos de altura.
  const lo = scores.length ? Math.max(0, Math.floor((Math.min(...scores) - 8) / 10) * 10) : 0;
  const hi = scores.length
    ? Math.min(100, Math.max(lo + 20, Math.ceil((Math.max(...scores) + 8) / 10) * 10))
    : 100;
  const x = (index: number) =>
    left + (slots === 1 ? plotWidth / 2 : (index * plotWidth) / (slots - 1));
  const y = (score: number) =>
    top + plotHeight - ((Math.max(lo, Math.min(hi, Number(score))) - lo) / (hi - lo)) * plotHeight;
  const grid = [lo, (lo + hi) / 2, hi]
    .map(
      score =>
        `<line class="chart-grid" x1="${left}" y1="${y(score)}" x2="${width - right}" y2="${y(score)}"></line><text x="1" y="${y(score) + 3}">${score}</text>`
    )
    .join('');
  const lines = rows
    .slice(1)
    .map((item, index) =>
      compareReadinessSnapshots(rows[index], item).state === 'comparable'
        ? `<line class="chart-line" x1="${x(index)}" y1="${y(rows[index].score)}" x2="${x(index + 1)}" y2="${y(item.score)}"/>`
        : ''
    )
    .join('');
  const dots = rows
    .map(
      (item, index) =>
        `<circle class="chart-dot" cx="${x(index)}" cy="${y(item.score)}" r="4">${renderChartTooltip(formatDate(item.date) + ': ' + item.score + '/100 · algoritmo ' + (item.algorithmVersion ?? 'não informado') + ' · ' + (item.reason || 'Fechamento semanal'))}</circle>`
    )
    .join('');
  const currentDot =
    currentScore === null
      ? ''
      : `<circle class="chart-dot chart-dot--current" cx="${x(rows.length)}" cy="${y(currentScore)}" r="4.5">${renderChartTooltip('Cálculo atual: ' + currentScore + '/100 · não é um fechamento salvo')}</circle>`;
  const midTickIndices =
    rows.length >= 6
      ? [Math.floor(rows.length / 3), Math.floor((rows.length * 2) / 3)]
      : rows.length >= 4
        ? [Math.floor(rows.length / 2)]
        : [];
  const midAxisDates = midTickIndices
    .filter(idx => idx > 0 && idx < rows.length - 1)
    .map(
      idx =>
        `<text x="${x(idx)}" y="${height - 7}" text-anchor="middle">${escapeHtml(String(formatDate(rows[idx].date)).slice(0, 5))}</text>`
    )
    .join('');
  const axisDates = rows.length
    ? `<text x="${left}" y="${height - 7}">${escapeHtml(formatDate(rows[0].date))}</text>${midAxisDates}<text x="${x(slots - 1)}" y="${height - 7}" text-anchor="end">${currentScore === null ? escapeHtml(formatDate(rows.at(-1)!.date)) : 'atual'}</text>`
    : '';
  const chart = rows.length
    ? `<div class="chart-scroll" tabindex="0" role="region" aria-label="Gráfico do Índice de Prontidão, com rolagem horizontal"><svg class="progress-chart-svg" aria-hidden="true" focusable="false" viewBox="0 0 ${width} ${height}">${grid}${lines}${dots}${currentDot}${axisDates}</svg></div>`
    : '';
  const records = rows.length
    ? `<ol class="simulation-trend-list readiness-history-records">${[...rows]
        .reverse()
        .map(
          item =>
            `<li><span>${escapeHtml(formatDate(item.date))} · ${escapeHtml(item.reason || 'Fechamento semanal')}</span><strong>${item.score}/100</strong><small>Algoritmo ${escapeHtml(item.algorithmVersion ?? 'não informado')} · evidência do índice: ${escapeHtml(item.confidenceLabel || 'não informada')}</small></li>`
        )
        .join('')}</ol>`
    : '';
  return (
    summary +
    notice +
    (showComparisonDetails ? explanation + weeklyFactors : '') +
    renderChartFrame({
      title: 'Evolução do Índice de Prontidão',
      description:
        'Cada ponto preserva o valor registrado. As linhas ligam apenas registros com o mesmo algoritmo, pesos e fatores disponíveis.',
      period: rows.length ? formatDate(rows[0].date) + ' a ' + formatDate(rows.at(-1)!.date) : '',
      evidence: rows.length
        ? rows.length +
          ' registros mais recentes em sequência · ' +
          model.history.length +
          ' no histórico' +
          (model.versionChanges
            ? ' · ' + pluralize(model.versionChanges, 'mudança') + ' de algoritmo'
            : '')
        : 'O histórico é separado por concurso. O valor atual não é salvo a cada atualização da tela.',
      legend: [
        { label: 'Prontidão nos fechamentos', tone: 'primary' },
        ...(currentScore === null ? [] : [{ label: 'Cálculo atual', tone: 'secondary' }]),
      ],
      chart,
      records,
      emptyMessage:
        'Salve um fechamento semanal para iniciar o histórico de prontidão deste concurso.',
    })
  );
}
