import { formatDecimal } from '../../core/format-number.js';
import { formatPeriodBR } from '../../core/format-date.js';

type Row = Record<string, any>;

/**
 * Resumo compacto do último fechamento semanal concluído, exibido acima da semana corrente em
 * Planejamento -> Fechamento semanal com atalho direto para o Histórico consolidado.
 */
export function renderLastWeeklyCloseBanner({
  snapshots = [],
  readinessSnapshots = [],
  currentPeriodStart = null,
  formatMinutes,
  escapeHtml,
}: {
  snapshots?: Row[];
  readinessSnapshots?: Row[];
  currentPeriodStart?: string | null;
  formatMinutes: (minutes: number) => string;
  escapeHtml: (value: unknown) => string;
}): string {
  const candidates = (snapshots || [])
    .filter(item => item?.period?.start && item?.period?.end)
    .filter(item => !currentPeriodStart || item.period.start !== currentPeriodStart)
    .sort(
      (a, b) =>
        String(b.period.end).localeCompare(String(a.period.end)) ||
        String(b.savedAt || '').localeCompare(String(a.savedAt || ''))
    );

  const last = candidates[0];
  if (!last) return '';

  const period = formatPeriodBR(last.period.start, last.period.end);
  const closeData = last.weeklyClose || last;
  const summary = closeData.adherence?.model?.summary;
  const executed = summary?.executedMinutes ?? closeData.investment?.executedMinutes ?? 0;
  const planned = summary?.plannedMinutes ?? closeData.investment?.plannedMinutes;
  const adherence = summary ? summary.temporalAdherence : closeData.investment?.adherence;
  const questions = closeData.questions || {};

  const readinessAtClose = [...(readinessSnapshots || [])]
    .filter(item => item?.date && item.date <= last.period.end)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];

  const readinessChip =
    readinessAtClose && Number.isFinite(Number(readinessAtClose.score))
      ? `Prontidão ${Math.round(Number(readinessAtClose.score))}/100`
      : null;

  const totalCount = (snapshots || []).length;
  const historyLabel =
    totalCount === 1
      ? 'Ver no Histórico (1 fechamento)'
      : `Ver no Histórico (${totalCount} fechamentos)`;

  const stats = [
    planned != null
      ? `${formatMinutes(executed)} de ${formatMinutes(planned)}`
      : `${formatMinutes(executed)} estudados`,
    adherence != null ? `aderência ${formatDecimal(adherence)}%` : null,
    questions.resolved
      ? `${questions.resolved} questões${questions.accuracy != null ? ` (${formatDecimal(questions.accuracy)}%)` : ''}`
      : null,
    readinessChip,
  ].filter(Boolean);

  return `<section class="weekly-last-close-banner" aria-label="Último fechamento concluído"><div class="weekly-last-close-banner__copy"><strong>Último fechamento concluído · ${escapeHtml(period)}</strong><p>${escapeHtml(stats.join(' · '))}</p></div><button class="btn ghost small" type="button" data-delegated-click="openPlanningHistory()">${escapeHtml(historyLabel)}</button></section>`;
}
