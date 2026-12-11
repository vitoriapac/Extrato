/**
 * Passagem do cálculo de horas até a prova (/ferramentas/horas-ate-a-prova) para o app.
 * Grava em localStorage (mesma origem) e abre /app?horas_calc=1; o app lê, apaga e mostra
 * como prévia em Planejamento. Nada altera o estado real antes de confirmação explícita.
 */

export const HOURS_HANDOFF_STORAGE_KEY = 'extrato:ferramentas:horas';
export const HOURS_HANDOFF_PARAM = 'horas_calc';

const TTL_MS = 24 * 60 * 60 * 1000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export interface HoursHandoff {
  v: 1;
  createdAt: number;
  examDate: string;
  weekdayHours: number;
  weekendHours: number;
  bufferPercent: number;
  weeklyHours: number;
  netHours: number;
}

export function serializeHoursHandoff(
  input: Omit<HoursHandoff, 'v' | 'createdAt'>,
  nowMs: number
): string {
  const payload: HoursHandoff = {
    v: 1,
    createdAt: nowMs,
    examDate: input.examDate,
    weekdayHours: Math.round(input.weekdayHours * 4) / 4,
    weekendHours: Math.round(input.weekendHours * 4) / 4,
    bufferPercent: Math.round(input.bufferPercent),
    weeklyHours: Math.round(input.weeklyHours * 10) / 10,
    netHours: Math.round(input.netHours * 10) / 10,
  };
  return JSON.stringify(payload);
}

/** Valida os parâmetros vindos do localStorage antes de exibir a prévia no app. */
export function parseHoursHandoff(
  raw: string | null | undefined,
  nowMs: number
): HoursHandoff | null {
  if (!raw) return null;
  let data: any;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || data.v !== 1) return null;
  const createdAt = Number(data.createdAt);
  if (!Number.isFinite(createdAt) || nowMs - createdAt > TTL_MS || createdAt - nowMs > TTL_MS) {
    return null;
  }
  const examDate = typeof data.examDate === 'string' ? data.examDate.trim() : '';
  if (!ISO_DATE.test(examDate)) return null;
  const weekdayHours = Number(data.weekdayHours);
  const weekendHours = Number(data.weekendHours);
  const bufferPercent = Number(data.bufferPercent);
  const weeklyHours = Number(data.weeklyHours);
  const netHours = Number(data.netHours);
  if (
    !Number.isFinite(weekdayHours) ||
    weekdayHours < 0 ||
    weekdayHours > 16 ||
    !Number.isFinite(weekendHours) ||
    weekendHours < 0 ||
    weekendHours > 16 ||
    !Number.isFinite(bufferPercent) ||
    bufferPercent < 0 ||
    bufferPercent > 50 ||
    !Number.isFinite(weeklyHours) ||
    weeklyHours <= 0 ||
    !Number.isFinite(netHours) ||
    netHours <= 0
  ) {
    return null;
  }
  return {
    v: 1,
    createdAt,
    examDate,
    weekdayHours: Math.round(weekdayHours * 4) / 4,
    weekendHours: Math.round(weekendHours * 4) / 4,
    bufferPercent: Math.round(bufferPercent),
    weeklyHours: Math.round(weeklyHours * 10) / 10,
    netHours: Math.round(netHours * 10) / 10,
  };
}

/** Converte horas úteis/fim de semana (já com margem de imprevistos opcional) para mapa 0..6 de horasPorDia. */
export function buildHoursByDayFromHandoff(handoff: HoursHandoff): Record<string, number> {
  const factor = 1 - Math.min(50, Math.max(0, handoff.bufferPercent)) / 100;
  const roundQuarter = (v: number) => Math.max(0, Math.min(24, Math.round(v * 4) / 4));
  const weekday = roundQuarter(handoff.weekdayHours * factor);
  const weekend = roundQuarter(handoff.weekendHours * factor);
  return {
    '0': weekend,
    '1': weekday,
    '2': weekday,
    '3': weekday,
    '4': weekday,
    '5': weekday,
    '6': weekend,
  };
}
