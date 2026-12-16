import type { JSX } from 'preact';
import { render } from 'preact-render-to-string';
import type { ExamTodaySignals } from '../../application/analytics/build-exam-today-signals.js';

const dateBR = (iso: string) => iso.split('-').reverse().join('/');
const decimalBR = (value: number) => String(Math.round(value * 10) / 10).replace('.', ',');

interface SignalCellProps {
  id?: string;
  tab: string;
  tone: string;
  value: string;
  label: string;
  detail: string;
  /** Texto completo no title, quando o visível é a versão curta. */
  fullDetail?: string;
}

function SignalCell({
  id,
  tab,
  tone,
  value,
  label,
  detail,
  fullDetail,
}: SignalCellProps): JSX.Element {
  return (
    <button
      type="button"
      class={`overview-signal overview-signal--${tone}`}
      id={id}
      data-signal-tab={tab}
      title={fullDetail || detail}
    >
      <strong class="overview-signal__value">{value}</strong>
      <span class="overview-signal__label">{label}</span>
      <small class="overview-signal__detail">{detail}</small>
    </button>
  );
}

/**
 * Nota projetada como faixa: um número central acima da meta passa segurança que a amostra
 * não sustenta. O corte, quando informado, é a referência; senão, a meta.
 */
function buildRangeCellProps(score: ExamTodaySignals['score']): SignalCellProps {
  const low = score.low!;
  const high = score.high!;
  const ref =
    score.cutoff !== null
      ? {
          value: score.cutoff,
          name: `Corte de ${decimalBR(score.cutoff)}%`,
          of: `do corte de ${decimalBR(score.cutoff)}%`,
          hard: true,
        }
      : score.target !== null
        ? {
            value: score.target,
            name: `Meta de ${score.target}%`,
            of: `da meta de ${score.target}%`,
            hard: false,
          }
        : null;
  const position = !ref
    ? 'Sem meta de nota definida'
    : high < ref.value
      ? `Faixa toda abaixo ${ref.of}`
      : low >= ref.value
        ? `Faixa toda acima ${ref.of}`
        : `${ref.name} dentro da faixa`;
  const gap =
    score.questionAccuracy !== null && score.central !== null
      ? score.central - score.questionAccuracy
      : 0;
  // Simulados bem acima das questões costumam ser mais fáceis que a prova.
  const questionsNote = gap >= 10 ? 'simulados bem acima do acerto em questões' : null;
  const tone = !ref
    ? 'neutral'
    : high < ref.value
      ? ref.hard
        ? 'danger'
        : 'warning'
      : low < ref.value || questionsNote
        ? 'warning'
        : 'success';
  const simulationsText = score.simulations
    ? `${score.simulations} ${score.simulations === 1 ? 'simulado comparável' : 'simulados comparáveis'}${score.comparabilityNote ? ` ${score.comparabilityNote}` : ''}`
    : null;
  const evidence = [
    score.confidenceLabel ? `confiança ${score.confidenceLabel.toLowerCase()}` : null,
    simulationsText,
  ]
    .filter(Boolean)
    .join(', ');

  return {
    tab: 'questoes',
    tone,
    value: `${low}–${high}%`,
    label: score.net ? 'Nota líquida projetada' : 'Nota projetada',
    // Visível: onde a meta cai, confiança e o aviso; a contagem de simulados fica no title.
    detail: [
      position,
      score.cutoff !== null && score.target !== null ? `meta ${score.target}%` : null,
      score.confidenceLabel ? `confiança ${score.confidenceLabel.toLowerCase()}` : null,
      questionsNote,
    ]
      .filter(Boolean)
      .join(' · '),
    fullDetail: [
      position,
      score.cutoff !== null && score.target !== null ? `meta ${score.target}%` : null,
      evidence || null,
      questionsNote,
    ]
      .filter(Boolean)
      .join(' · '),
  };
}

/** Os três sinais de "A prova hoje": cada um leva à aba onde se age sobre ele. */
export function ExamTodaySignalsView(model: ExamTodaySignals): JSX.Element {
  const { score, minimum, overdue } = model;
  const targetDetail =
    score.target === null
      ? 'Sem meta de nota definida'
      : score.gap === 0
        ? `Na meta de ${score.target}%`
        : `${Math.abs(score.gap!)} p.p. ${score.gap! > 0 ? 'acima' : 'abaixo'} da meta de ${score.target}%`;
  // Com corte: abaixo dele é perigo; entre corte e meta, atenção; na meta, ok.
  const cutoffDetail =
    score.cutoffGap === null
      ? null
      : score.cutoffGap === 0
        ? `No corte (${decimalBR(score.cutoff!)}%)`
        : score.cutoffGap < 0
          ? `Você está a ${decimalBR(Math.abs(score.cutoffGap))} p.p. do corte (${decimalBR(score.cutoff!)}%)`
          : `${decimalBR(score.cutoffGap)} p.p. acima do corte (${decimalBR(score.cutoff!)}%)`;

  const scoreProps: SignalCellProps =
    score.available && score.low !== null && score.high !== null
      ? buildRangeCellProps(score)
      : score.available
        ? {
            tab: 'questoes',
            tone:
              score.cutoffGap !== null && score.cutoffGap < 0
                ? 'danger'
                : score.gap !== null && score.gap < 0
                  ? 'warning'
                  : 'success',
            value: `${score.central}%`,
            label: score.net ? 'Nota líquida projetada' : 'Nota projetada',
            detail: cutoffDetail
              ? `${cutoffDetail} · meta ${score.target === null ? 'não definida' : `${score.target}%`}`
              : targetDetail,
          }
        : {
            tab: 'questoes',
            tone: 'neutral',
            value: '—',
            label: 'Nota projetada',
            detail: 'Registre simulados comparáveis para projetar',
          };

  // Sem mínimos definidos não há sinal a mostrar: só o atalho para configurar, numa linha.
  const minimumProps: SignalCellProps | null = !minimum.configured
    ? null
    : !minimum.simulationDate
      ? {
          tab: 'questoes',
          tone: 'neutral',
          value: '—',
          label: 'Abaixo do mínimo',
          detail: 'Registre um simulado com as disciplinas',
        }
      : {
          tab: 'questoes',
          tone: minimum.names.length ? 'danger' : 'success',
          value: String(minimum.names.length),
          label:
            minimum.names.length === 0
              ? 'Disciplinas abaixo do mínimo'
              : minimum.names.length === 1
                ? 'Risco de eliminação · 1 disciplina'
                : `Risco de eliminação · ${minimum.names.length} disciplinas`,
          detail: minimum.names.length
            ? `Abaixo do mínimo: ${minimum.names.slice(0, 2).join(', ')}${minimum.names.length > 2 ? ` e mais ${minimum.names.length - 2}` : ''} · simulado de ${dateBR(minimum.simulationDate)}`
            : `Todas acima no simulado de ${dateBR(minimum.simulationDate)}`,
        };

  const overdueProps: SignalCellProps = {
    id: 'overviewAttentionViewAll',
    tab: 'hoje',
    tone: overdue ? 'warning' : 'success',
    value: String(overdue),
    label: overdue === 1 ? 'Pendência atrasada' : 'Pendências atrasadas',
    detail: overdue ? 'Revisões e tarefas · ver na aba Hoje' : 'Revisões e tarefas em dia',
  };

  return (
    <>
      <SignalCell {...scoreProps} />
      {minimumProps && <SignalCell {...minimumProps} />}
      <SignalCell {...overdueProps} />
      {!minimumProps && (
        <button type="button" class="overview-signal-setup" data-signal-tab="metas">
          Defina os mínimos eliminatórios nas Metas
        </button>
      )}
    </>
  );
}

export function renderExamTodaySignals(signals: ExamTodaySignals): string {
  return render(<ExamTodaySignalsView {...signals} />);
}
