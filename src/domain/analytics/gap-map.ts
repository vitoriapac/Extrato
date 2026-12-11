export const GAP_MAP_VERSION = '2.0.0';
const finite = (value: unknown) =>
  Number.isFinite(Number(value)) ? Math.max(0, Math.min(100, Number(value))) : null;
// The default keeps untyped callers' rows open through the spread below.
export function buildGapMap<T extends Record<string, any> = any>(
  rows: T[] = [],
  { limit = 10 }: { limit?: number } = {}
) {
  const weights: Record<string, number> = {
      masteryGap: 0.3,
      examImpact: 0.3,
      retentionRisk: 0.2,
      trendRisk: 0.1,
      coverageGap: 0.1,
    },
    list = (Array.isArray(rows) ? rows : [])
      .map(row => {
        const mastery = finite(row.mastery),
          impact = finite(row.examImpact),
          retention = finite(row.retention),
          trendRisk = finite(row.trendRisk),
          coverage = finite(row.coverage),
          factors: Record<string, number | null> = {
            masteryGap: mastery == null ? null : 100 - mastery,
            examImpact: impact,
            retentionRisk: retention == null ? null : 100 - retention,
            trendRisk,
            coverageGap: coverage == null ? null : 100 - coverage,
          },
          available = Object.entries(factors).filter(([, value]) => value != null),
          weight = available.reduce((sum, [key]) => sum + weights[key], 0),
          score = weight
            ? Math.round(
                available.reduce((sum, [key, value]) => sum + value! * weights[key], 0) / weight
              )
            : null,
          confidence = available.length / Object.keys(weights).length;
        return {
          ...row,
          accuracyGap:
            row.accuracy == null || row.accuracyTarget == null
              ? null
              : Math.max(0, Math.round((row.accuracyTarget - row.accuracy) * 10) / 10),
          gap: factors.masteryGap,
          priority: score,
          severity:
            score == null
              ? 'insufficient'
              : score >= 70
                ? 'critical'
                : score >= 45
                  ? 'high'
                  : score >= 25
                    ? 'medium'
                    : 'low',
          confidence,
          evidence: {
            availableFactors: available.map(([key]) => key),
            missingFactors: Object.keys(weights).filter(key => factors[key] == null),
          },
          factors,
          reason:
            factors.masteryGap == null
              ? 'Sem evidência de domínio'
              : `Lacuna de ${Math.round(factors.masteryGap)}/100 com impacto de prova ${impact == null ? 'não informado' : `${Math.round(impact)}/100`}`,
          recommendedAction:
            (score ?? 0) >= 60 ? 'Revisar e resolver questões' : 'Manter revisão espaçada',
        };
      })
      .sort((a, b) => (b.priority ?? -1) - (a.priority ?? -1));
  return {
    algorithmVersion: GAP_MAP_VERSION,
    state: list.length ? 'available' : 'insufficient',
    items: list.slice(0, limit),
    total: list.length,
  };
}
