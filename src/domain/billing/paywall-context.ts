/**
 * Recomendação contextual de plano no paywall pela proximidade da data da prova.
 * Opera exclusivamente com datas civis locais YYYY-MM-DD (seguro em UTC e America/Sao_Paulo).
 */
import type { BillingCycle } from './entitlements.js';

export interface ExamPaywallRecommendation {
  recommendedCycle: BillingCycle;
  daysUntilExam: number | null;
  reasonBadge: string | null;
  reasonNote: string | null;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

function parseCivilDateUtcMs(iso: string): number | null {
  if (!ISO_DATE_RE.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const ms = Date.UTC(y, m - 1, d);
  const check = new Date(ms);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) {
    return null;
  }
  return ms;
}

function localTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Recomenda o ciclo mais adequado à janela até a prova:
 * - 1..74 dias: Mensal (reta final)
 * - 75..200 dias: Semestral (cobre toda a preparação até a prova)
 * - > 200 dias ou sem data: Anual (maior economia por mês)
 */
export function recommendBillingCycleForExam(options: {
  examDateIso?: string | null;
  todayIso?: string | null;
}): ExamPaywallRecommendation {
  const examIso = typeof options.examDateIso === 'string' ? options.examDateIso.trim() : '';
  const todayIso =
    typeof options.todayIso === 'string' && ISO_DATE_RE.test(options.todayIso.trim())
      ? options.todayIso.trim()
      : localTodayIso();

  const examMs = parseCivilDateUtcMs(examIso);
  const todayMs = parseCivilDateUtcMs(todayIso);
  if (examMs === null || todayMs === null) {
    return {
      recommendedCycle: 'annual',
      daysUntilExam: null,
      reasonBadge: null,
      reasonNote: null,
    };
  }

  const daysUntilExam = Math.round((examMs - todayMs) / DAY_MS);
  if (daysUntilExam < 1) {
    return {
      recommendedCycle: 'annual',
      daysUntilExam: null,
      reasonBadge: null,
      reasonNote: null,
    };
  }

  if (daysUntilExam <= 74) {
    return {
      recommendedCycle: 'monthly',
      daysUntilExam,
      reasonBadge: 'Reta final',
      reasonNote: `Sua prova é em ${daysUntilExam} dia(s) — o Mensal cobre sua reta final sem compromisso longo.`,
    };
  }

  if (daysUntilExam <= 200) {
    return {
      recommendedCycle: 'semiannual',
      daysUntilExam,
      reasonBadge: 'Ideal até sua prova',
      reasonNote: `Sua prova é em ${daysUntilExam} dias — o Semestral (183 dias) acompanha você até o grande dia.`,
    };
  }

  return {
    recommendedCycle: 'annual',
    daysUntilExam,
    reasonBadge: 'Mais econômico',
    reasonNote: `Faltam ${daysUntilExam} dias até a prova — o Anual sai por R$ 14,90/mês com 12 meses de cobertura.`,
  };
}
