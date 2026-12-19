import { isStrategicGap } from '../../domain/strategy/config.js';
import {
  displayReadinessValue,
  readinessPreviewText,
} from '../analytics/build-header-view-model.js';
import { formatReadableMinutes as formatStudyMinutes } from './build-weekly-performance-brief.js';
import { formatDateBR } from '../../core/format-date.js';

type Row = Record<string, any>;

export interface PreparationLink {
  kind: 'section' | 'tab' | 'plan-adjust' | 'reveal';
  target: string;
  subjectId?: string | null;
  label: string;
}

export type ReadinessVerdict = { state: 'down' | 'steady' | 'up'; text: string } | null;

export interface PreparationReading {
  howAmI: {
    readiness: {
      /** Número principal: o último fechamento (o mesmo do cabeçalho) ou, sem fechamento recente, o cálculo de hoje. */
      value: number;
      /** De quando é o número principal. */
      asOf: string;
      /** Prévia de hoje frente ao fechamento; nula quando o número principal já é o de hoje. */
      preview: string | null;
      detail: string | null;
      /** Tendência frente ao período anterior; sem causa. */
      verdict: ReadinessVerdict;
    } | null;
    projection: {
      text: string;
      /** Faixa projetada de nota e meta, em % da escala da prova, para a régua. */
      low: number;
      high: number;
      target: number | null;
    } | null;
    rhythm: { text: string } | null;
  };
  /** Até três pontos que mais pesam, lidos como associação, sem causa. */
  pulling: Array<{ text: string; link: PreparationLink | null }>;
  whatToDo: {
    state: string;
    /** Próxima ação do Plano de hoje, quando é outra que não a sugestão do diagnóstico. */
    planned: string | null;
    /** Mesma ação e mesmo ID da recomendação de Hoje. */
    action: {
      recommendationId: string | null;
      label: string;
      text: string;
      reason: string | null;
      planNote: string;
      /** "No plano" e "Evidência" em pares rótulo/valor, para ler em diagonal. */
      facts: { inPlan: string; evidence: string };
    } | null;
    reason: string | null;
    deficit: string | null;
    /** Há plano de recuperação na trajetória (situação de atenção ou risco). */
    recovery: boolean;
  };
  /** O que já está firme (disciplinas na meta, simulados, semana cumprida): vem antes do alerta, só com evidência. */
  steady: string[];
  /** O que falta registrar para a leitura ficar mais firme; nunca omitido. */
  evidence: string[];
}

const finite = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;
const round = (value: number) => Math.round(value);

/**
 * Compõe a leitura da preparação a partir de modelos que o app já calcula (Prontidão, projeção,
 * resumo semanal, candidatos de estudo e próxima melhor ação). Não cria fórmula nem recomendação:
 * a ação é a de Hoje e só ganha o contexto do plano.
 */
export function buildPreparationReading({
  range = {},
  model = {},
  projection = null,
  weeklyBrief = null,
  readinessChange = null,
  nextBestAction = null,
  plannedItem = null,
  lastClose = null,
  candidates = [],
  diagnosisOrder = [],
  subjectAccuracy = {},
  accuracyTarget = 80,
  isDemoMode,
}: {
  range?: Row;
  model?: Row;
  projection?: Row | null;
  weeklyBrief?: Row | null;
  readinessChange?: Row | null;
  nextBestAction?: Row | null;
  /** Atividade pendente do Plano de hoje: a Próxima ação das outras telas. */
  plannedItem?: Row | null;
  /** O fechamento que o cabeçalho mostra; sem ele, o número principal é o de hoje. */
  lastClose?: { score: number; date: string } | null;
  candidates?: Row[];
  /** Ids dos tópicos na ordem dos cards do Diagnóstico; desempata a pontuação igual do mesmo jeito. */
  diagnosisOrder?: string[];
  /** Precisão em questões por disciplina (id → acerto e questões), do mesmo escopo da leitura. */
  subjectAccuracy?: Record<string, { accuracy: number | null; resolved: number }>;
  /** Meta de precisão (%) para contar as disciplinas que já estão nela. */
  accuracyTarget?: number;
  /** Quando explicitado em runtime, impede que fechamentos importados exibam aviso de demonstração. */
  isDemoMode?: boolean;
} = {}): PreparationReading {
  const evidence: string[] = [];

  // Como estou
  const readinessValue = finite(displayReadinessValue(model.readiness));
  const pair = model.readinessPair;
  // O valor grande é o cálculo de hoje; o fechamento é um retrato de outra data. Se diferem, a frase diz isso.
  const closingDiffers =
    readinessValue != null && pair?.current && Number(pair.current.score) !== readinessValue;
  const formatSignedPoints = (n: number) =>
    `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(Math.round(n))} ${Math.abs(Math.round(n)) === 1 ? 'ponto' : 'pontos'}`;
  const demoClosing =
    isDemoMode !== undefined
      ? Boolean(isDemoMode)
      : String(pair?.current?.id || '').startsWith('demo-readiness-');
  const demoNote = demoClosing ? ' Na demonstração, os fechamentos são fictícios.' : '';
  // Com o fechamento como número principal, a diferença de hoje já aparece ao lado dele.
  const closingNote = closingDiffers
    ? lastClose
      ? demoNote
      : ` Hoje: ${formatSignedPoints(readinessValue! - Number(pair!.current.score))} frente a esse fechamento.${demoNote}`
    : '';
  // A tendência usa os dois últimos fechamentos (independente do período); sem o campo novo, cai no delta do período.
  const closingDelta =
    model.readinessClosingDelta !== undefined ? model.readinessClosingDelta : model.readinessDelta;
  let readinessDetailBase =
    closingDelta != null && pair?.current && pair?.previous
      ? `Último fechamento (${formatDateBR(pair.current.date)}): ${pair.current.score}${
          closingDelta === 0
            ? ', igual ao fechamento anterior.'
            : `, ${closingDelta > 0 ? '+' : '−'}${Math.abs(closingDelta)} ${Math.abs(closingDelta) === 1 ? 'ponto' : 'pontos'} frente ao fechamento anterior.`
        }`
      : pair?.current
        ? `Último fechamento (${formatDateBR(pair.current.date)}): ${pair.current.score}.`
        : null;
  if (lastClose && pair?.current && readinessDetailBase)
    readinessDetailBase =
      closingDelta != null && pair.previous
        ? `${closingDelta > 0 ? '+' : closingDelta < 0 ? '−' : ''}${Math.abs(closingDelta)} ${Math.abs(closingDelta) === 1 ? 'ponto' : 'pontos'} frente ao fechamento anterior.`
        : '';
  const readinessDetail = `${readinessDetailBase || ''}${closingNote}`.trim() || null;
  const delta = finite(closingDelta);
  const readinessVerdict: ReadinessVerdict =
    delta == null
      ? null
      : Math.abs(delta) <= 1
        ? {
            state: 'steady',
            // Estável entre os fechamentos, mas o valor de hoje pode ter se movido: diz as duas coisas numa frase só.
            text:
              !lastClose &&
              closingDiffers &&
              Math.abs(readinessValue! - Number(pair!.current.score)) > 1
                ? `Tendência entre os dois últimos fechamentos: estável; hoje, ${formatSignedPoints(readinessValue! - Number(pair!.current.score))} desde o último`
                : 'Tendência entre os dois últimos fechamentos: estável',
          }
        : delta < 0
          ? { state: 'down', text: 'Tendência entre os dois últimos fechamentos: em queda' }
          : { state: 'up', text: 'Tendência entre os dois últimos fechamentos: em alta' };
  if (readinessValue != null && closingDelta == null)
    evidence.push('Sem fechamento anterior comparável: a Prontidão aparece sem variação.');
  const band = projection?.projection?.calibratedSimulationBand;
  const low = finite(band?.low),
    high = finite(band?.high);
  const confidence = projection?.confidence?.level;
  const confidenceLabel =
    confidence === 'moderate' ? 'moderada' : confidence === 'low' ? 'baixa' : null;
  const projectionText =
    low != null && high != null
      ? `Faixa projetada de ${round(low)}% a ${round(high)}%${confidenceLabel ? `, confiança ${confidenceLabel}` : ''}. ${finite(projection?.current?.targetScore) != null ? `Meta de ${round(projection!.current.targetScore)}%.` : ''} Não é chance de aprovação.`
      : null;
  if (!projectionText) evidence.push('Sem simulados comparáveis para projetar a faixa de nota.');
  const week = weeklyBrief?.current;
  const rhythmText =
    week && week.plannedMinutes > 0 && week.planFulfillmentPct != null
      ? `${formatStudyMinutes(week.studiedMinutes)} estudados de ${formatStudyMinutes(week.plannedMinutes)} planejados nos últimos 7 dias (volume de carga de ${week.planFulfillmentPct}%).`
      : null;
  // Sem plano ativo, a mensagem "Sem plano ativo" abaixo já explica a falta de referência: uma só (T17).
  if (!rhythmText && nextBestAction?.activePlanId)
    evidence.push(
      week?.openDayHasPlan
        ? 'O ritmo aparece depois do 1º dia completo do plano.'
        : 'Sem tempo planejado nos últimos 7 dias: o ritmo não tem referência.'
    );
  const resolved = Number(model.current?.resolved) || 0;
  if (resolved > 0 && resolved < 30)
    evidence.push('Amostra pequena (menos de 30 questões): leia o acerto como indício.');

  // O que puxa
  const pulling: PreparationReading['pulling'] = [];
  const dropped = (readinessChange?.factors || []).filter((item: Row) => item.direction === 'down');
  if (dropped.length)
    pulling.push({
      text: `O fator ${dropped[0].label} da Prontidão caiu de ${dropped[0].before} para ${dropped[0].after} (escala de 0 a 100)${pair?.previous && pair?.current ? ` entre ${formatDateBR(pair.previous.date)} e ${formatDateBR(pair.current.date)}` : ''}.`,
      link: null,
    });
  // Mesma fila do Diagnóstico (pontuação de prioridade do tópico, a que ordena a lista de cards); só entram
  // tópicos fracos com impacto alto. É a resposta oficial para "o que mais pesa"; as outras telas apontam para ela.
  const position = new Map(diagnosisOrder.map((id, index) => [id, index]));
  const gaps = [...candidates]
    .sort(
      (a, b) =>
        (Number(b?.score) || 0) - (Number(a?.score) || 0) ||
        (position.get(a?.topicId) ?? Infinity) - (position.get(b?.topicId) ?? Infinity)
    )
    // Com a fila do Diagnóstico informada, um tópico fora dela não é citado: a Leitura nunca mostra o que a lista não tem.
    .filter(item => isStrategicGap(item) && (!position.size || position.has(item.topicId)));
  // Uma prioridade só: a Leitura não nomeia tópicos (quem nomeia é a Sugestão do diagnóstico, acima, e a fila do Diagnóstico).
  // Aqui só conta quantos tópicos fracos de alto impacto puxam a Prontidão e aponta para a fila.
  if (gaps.length && pulling.length < 3)
    pulling.push({
      text: `${gaps.length} ${gaps.length === 1 ? 'tópico fraco de alto impacto na prova puxa' : 'tópicos fracos de alto impacto na prova puxam'} a Prontidão para baixo; a fila do Diagnóstico os ordena por gravidade.`,
      link: { kind: 'section', target: 'diagnosis', label: 'Ver no Diagnóstico' },
    });
  const overdue = Number(weeklyBrief?.overdueReviews) || 0;
  if (pulling.length < 3 && overdue > 0)
    pulling.push({
      text: `${overdue} ${overdue === 1 ? 'pendência atrasada' : 'pendências atrasadas'} (revisões e tarefas).`,
      link: { kind: 'tab', target: 'agenda', label: 'Abrir Agenda' },
    });
  // Sem pontos de atenção, a seção "O que mais pesa" já diz isso; não repetir na lista de evidências (T17).

  // O que fazer: a ação é a de Hoje; aqui só se mede contra o plano.
  const best = nextBestAction;
  const planned =
    plannedItem &&
    best?.action &&
    (plannedItem.subjectId !== best.action.subjectId || plannedItem.topicId !== best.action.topicId)
      ? `${plannedItem.topicName || 'Tópico'}${plannedItem.subjectName ? ` (${plannedItem.subjectName})` : ''}${finite(plannedItem.plannedMinutes) ? `, ${formatStudyMinutes(plannedItem.plannedMinutes)}` : ''}`
      : null;
  let action: PreparationReading['whatToDo']['action'] = null;
  if (best?.action) {
    const minutes = finite(best.action.suggestedMinutes);
    const planNote = !best.activePlanId
      ? 'Sem plano ativo: esta ação não está medida contra o planejamento.'
      : best.currentAllocationMinutes != null
        ? `No plano da semana: ${formatStudyMinutes(best.currentAllocationMinutes)} para este tópico, de ${formatStudyMinutes(best.weeklyPlannedMinutes)} planejados.`
        : 'Este tópico ainda não tem tempo no plano da semana.';
    const evidenceRaw = String(best.evidence || 'não avaliada').toLowerCase();
    const evidenceText = evidenceRaw.charAt(0).toUpperCase() + evidenceRaw.slice(1);
    const inPlan = !best.activePlanId
      ? 'sem plano ativo'
      : best.currentAllocationMinutes != null
        ? `sim, ${formatStudyMinutes(best.currentAllocationMinutes)} de ${formatStudyMinutes(best.weeklyPlannedMinutes)} na semana`
        : 'não';
    action = {
      facts: { inPlan, evidence: evidenceText },
      recommendationId: best.action.recommendationId || null,
      label: best.label || 'Abrir em Hoje',
      text: `${best.topicName}${best.subjectName ? ` (${best.subjectName})` : ''}${minutes ? `, ${formatStudyMinutes(minutes)}` : ''}`,
      reason: Array.isArray(best.reasons)
        ? best.reasons.find((item: unknown) => typeof item === 'string' && item.trim()) || null
        : null,
      planNote,
    };
  }
  if (!best?.activePlanId) evidence.push('Sem plano ativo: registre um plano para medir o ritmo.');
  const deficit =
    week && week.plannedMinutes > week.studiedMinutes
      ? `Nos últimos 7 dias, você estudou ${formatStudyMinutes(week.plannedMinutes - week.studiedMinutes)} a menos do que planejou.`
      : null;

  // O que já está firme: só números com evidência (10 questões na disciplina), sem elogio vazio.
  const steady: string[] = [];
  const onTarget = Object.values(subjectAccuracy).filter(
    stat => stat.accuracy != null && stat.resolved >= 10 && stat.accuracy >= accuracyTarget
  ).length;
  if (onTarget > 0)
    steady.push(
      `${onTarget} ${onTarget === 1 ? 'disciplina já está' : 'disciplinas já estão'} na meta de acerto de ${round(accuracyTarget)}% (10 questões ou mais no período).`
    );
  const simulation = finite(projection?.current?.simulationAccuracy);
  const simulationTarget = finite(projection?.current?.targetScore);
  if (simulation != null && simulationTarget != null && simulation >= simulationTarget)
    steady.push(
      `O resultado central dos simulados comparáveis (${round(simulation)}%) está na meta de ${round(simulationTarget)}%.`
    );
  if (
    week &&
    week.plannedMinutes > 0 &&
    !week.openDayPendingMinutes &&
    week.studiedMinutes >= week.plannedMinutes
  )
    steady.push(
      `Semana cumprida: ${formatStudyMinutes(week.studiedMinutes)} estudados de ${formatStudyMinutes(week.plannedMinutes)} planejados nos últimos 7 dias.`
    );

  void range;
  return {
    howAmI: {
      readiness:
        readinessValue != null
          ? {
              value: lastClose ? lastClose.score : readinessValue,
              asOf: lastClose
                ? `fechamento de ${formatDateBR(lastClose.date)}`
                : 'hoje (prévia do próximo fechamento)',
              preview: lastClose ? readinessPreviewText(readinessValue, lastClose.score) : null,
              detail: readinessDetail,
              verdict: readinessVerdict,
            }
          : null,
      projection:
        projectionText && low != null && high != null
          ? {
              text: projectionText,
              low: round(low),
              high: round(high),
              target:
                finite(projection?.current?.targetScore) != null
                  ? round(projection!.current.targetScore)
                  : null,
            }
          : null,
      rhythm: rhythmText ? { text: rhythmText } : null,
    },
    pulling,
    steady,
    whatToDo: {
      state: best?.state || 'INSUFFICIENT_EVIDENCE',
      planned,
      action,
      reason: action ? null : best?.reason || null,
      deficit,
      recovery: ['attention', 'at_risk'].includes(projection?.status),
    },
    evidence: [...new Set(evidence)],
  };
}
