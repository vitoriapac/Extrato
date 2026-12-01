import type { AppState } from '../../core/types.js';
import { localDateRange } from '../../core/date-utils.js';
import { formatPlanMinutes } from '../../core/format-duration.js';
import { getAvailableMinutesForDate } from '../calendar/calendar-projection.js';
import { summarizeStudyByDay } from '../calendar/study-day-summary.js';

export interface PreEditalSummary {
  coverage: { studied: number; total: number; pct: number } | null;
  month: { minutes: number; targetMinutes: number };
  retentionPct: number | null;
}

const STUDIED = new Set(['Em andamento', 'Revisão', 'Concluído']);

export function buildPreEditalSummary(input: {
  state: AppState;
  today: string;
  topics: Array<{ status?: string }>;
  retention: { available: boolean; raw: number | null } | null | undefined;
}): PreEditalSummary {
  const { state, today, topics, retention } = input;
  const total = topics.length;
  const studied = topics.filter((t) => STUDIED.has(String(t.status))).length;

  const [y, m] = today.split('-').map(Number);
  const first = `${today.slice(0, 7)}-01`;
  const last = `${today.slice(0, 7)}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
  const targetMinutes = localDateRange(first, last).reduce(
    (sum, d) => sum + getAvailableMinutesForDate(state.metas, d),
    0
  );
  let minutes = 0;
  for (const day of summarizeStudyByDay(state, first, today).values()) minutes += day.minutes;

  return {
    coverage: total ? { studied, total, pct: Math.round((studied / total) * 100) } : null,
    month: { minutes, targetMinutes },
    retentionPct:
      retention?.available && retention.raw != null ? Math.round(retention.raw) : null,
  };
}

export function formatPreEditalLine(s: PreEditalSummary): string {
  const base = s.coverage
    ? `Base ${s.coverage.pct}% (${s.coverage.studied} de ${s.coverage.total} tópicos)`
    : 'Base: cadastre os tópicos';
  const month =
    `Este mês ${formatPlanMinutes(s.month.minutes)}` +
    (s.month.targetMinutes > 0 ? ` de ${formatPlanMinutes(s.month.targetMinutes)}` : '');
  const ret =
    s.retentionPct == null ? 'Retenção: sem revisões ainda' : `Retenção ${s.retentionPct}%`;
  return [base, month, ret].join(' · ');
}
