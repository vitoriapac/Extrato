/**
 * Meta de retenção das revisões ("quanto quero lembrar"). 90% é o padrão e não muda nada.
 *
 * O SM-2 guarda o intervalo-base; a meta só desloca a data da próxima revisão. Assim o fator
 * não se acumula de uma revisão para a outra.
 * A escala vem da curva de esquecimento do FSRS (potência com decaimento −0,5): para a mesma
 * memória, o intervalo que leva a uma retenção R é proporcional a R^−2 − 1.
 */
export const RETENTION_TARGETS = [85, 90, 95] as const;
export type RetentionTarget = (typeof RETENTION_TARGETS)[number];
export const DEFAULT_RETENTION_TARGET: RetentionTarget = 90;

export function normalizeRetentionTarget(value: unknown): RetentionTarget {
  const num = Number(value);
  return (RETENTION_TARGETS as readonly number[]).includes(num)
    ? (num as RetentionTarget)
    : DEFAULT_RETENTION_TARGET;
}

const spacing = (pct: number) => Math.pow(pct / 100, -2) - 1;

/** 85% → ×1,64 · 90% → ×1 · 95% → ×0,46. */
export function retentionIntervalFactor(target: unknown): number {
  return spacing(normalizeRetentionTarget(target)) / spacing(DEFAULT_RETENTION_TARGET);
}

/** Dias até a próxima revisão. Intervalos de 1 dia (reaprendizagem) ficam como estão. */
export function scheduledReviewDays(baseDays: number, target: unknown, maxDays = 365): number {
  const base = Math.max(0, Math.round(Number(baseDays) || 0));
  if (base <= 1) return base;
  return Math.min(maxDays, Math.max(1, Math.round(base * retentionIntervalFactor(target))));
}
