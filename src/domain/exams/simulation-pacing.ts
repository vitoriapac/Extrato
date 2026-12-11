import type { SimulationRecord } from '../../core/types.ts';

export interface SimulationTimeCost {
  simulationId: string;
  date: string;
  timeShortageId: string | null;
  blankByTimeCount: number;
  totalQuestions: number;
  /** Pontos percentuais potenciais deixados sem resposta por falta de tempo. */
  potentialPointsLostPp: number;
  blockOrder: string[];
}

export interface SimulationTimePatternSummary {
  totalWithShortage: number;
  totalBlankByTime: number;
  recurringShortageId: string | null;
  recurringLabel: string | null;
  recurringCount: number;
  latestCost: SimulationTimeCost | null;
  summaryText: string | null;
}

const round1 = (value: number) => Math.round(value * 10) / 10;

/**
 * Calcula o custo potencial de itens deixados em branco por falta de tempo em um simulado.
 * Tanto no modelo padrão quanto no Cebraspe, cada questão não lida vale 0 em vez de até 1 ponto.
 */
export function analyzeSimulationTimeCost(
  simulation: Pick<
    SimulationRecord,
    'id' | 'date' | 'total' | 'breakdown' | 'blockOrder' | 'timeShortageId' | 'blankByTimeCount'
  >
): SimulationTimeCost | null {
  const blankByTime = Math.max(0, Math.floor(Number(simulation.blankByTimeCount) || 0));
  const shortageId =
    typeof simulation.timeShortageId === 'string' && simulation.timeShortageId.trim()
      ? simulation.timeShortageId.trim()
      : null;
  const blockOrder = Array.isArray(simulation.blockOrder)
    ? simulation.blockOrder.filter(
        (id): id is string => typeof id === 'string' && id.trim().length > 0
      )
    : [];

  if (!blankByTime && !shortageId && !blockOrder.length) return null;

  const breakdownTotal = Array.isArray(simulation.breakdown)
    ? simulation.breakdown.reduce((sum, row) => sum + Math.max(0, Number(row.total) || 0), 0)
    : 0;
  const totalQuestions = Math.max(0, Math.floor(breakdownTotal || Number(simulation.total) || 0));
  const potentialPointsLostPp =
    totalQuestions > 0 && blankByTime > 0
      ? round1((Math.min(blankByTime, totalQuestions) / totalQuestions) * 100)
      : 0;

  return {
    simulationId: simulation.id,
    date: simulation.date,
    timeShortageId: shortageId,
    blankByTimeCount: blankByTime,
    totalQuestions,
    potentialPointsLostPp,
    blockOrder,
  };
}

/**
 * Resume o histórico de falta de tempo nos simulados e identifica recorrência na mesma
 * disciplina ou bloco para orientar ajuste de ordem de resolução.
 */
export function summarizeSimulationTimePatterns(
  simulations: SimulationRecord[] = [],
  resolveLabel: (id: string) => string = id => id
): SimulationTimePatternSummary {
  const costs = simulations
    .map(sim => analyzeSimulationTimeCost(sim))
    .filter((item): item is SimulationTimeCost => item !== null)
    .sort((a, b) => b.date.localeCompare(a.date));

  const shortageCounts = new Map<string, number>();
  let totalWithShortage = 0;
  let totalBlankByTime = 0;

  for (const item of costs) {
    if (item.timeShortageId || item.blankByTimeCount > 0) {
      totalWithShortage += 1;
    }
    totalBlankByTime += item.blankByTimeCount;
    if (item.timeShortageId) {
      shortageCounts.set(item.timeShortageId, (shortageCounts.get(item.timeShortageId) || 0) + 1);
    }
  }

  let recurringShortageId: string | null = null;
  let recurringCount = 0;
  for (const [id, count] of shortageCounts.entries()) {
    if (count > recurringCount) {
      recurringCount = count;
      recurringShortageId = id;
    }
  }
  if (recurringCount < 2) {
    recurringShortageId = null;
  }

  const recurringLabel = recurringShortageId ? resolveLabel(recurringShortageId) : null;
  const latestCost = costs[0] ?? null;

  let summaryText: string | null = null;
  if (recurringLabel) {
    summaryText = `Faltou tempo em ${recurringLabel} em ${recurringCount} dos ${simulations.length} simulados — vale testar começar por outro bloco ou ajustar o ritmo.`;
  } else if (latestCost && latestCost.blankByTimeCount > 0) {
    const target = latestCost.timeShortageId
      ? ` em ${resolveLabel(latestCost.timeShortageId)}`
      : '';
    summaryText = `No último simulado, ${latestCost.blankByTimeCount} ${latestCost.blankByTimeCount === 1 ? 'item ficou' : 'itens ficaram'} sem resposta por falta de tempo${target} (até ${String(latestCost.potentialPointsLostPp).replace('.', ',')} p.p. em disputa).`;
  }

  return {
    totalWithShortage,
    totalBlankByTime,
    recurringShortageId,
    recurringLabel,
    recurringCount,
    latestCost,
    summaryText,
  };
}
