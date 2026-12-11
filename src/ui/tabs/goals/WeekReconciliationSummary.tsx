import { formatPlanMinutes } from '../../../core/format-duration.js';
import { LedgerLine } from '../../primitives/ledger-line.js';
import { StackedBar, type StackedBarPart } from '../../primitives/charts/charts.js';
import type { WeekReconciliation } from './week-reconciliation.js';

// Formato único de duração do app (1h20, 2h, 48min), o mesmo do restante de Planejamento.
const fmt = formatPlanMinutes;

/** Saldo da semana na escala da capacidade: estudado (ligado a tarefa e avulso), marcado ainda não estudado e livre. */
export function weekBalanceParts(data: WeekReconciliation): {
  parts: StackedBarPart[];
  over: number;
} {
  const linked =
    data.linkedMin === null ? data.studiedMin : Math.min(data.linkedMin, data.studiedMin);
  const unlinked = Math.max(0, data.studiedMin - linked);
  const pending = Math.max(0, data.plannedMin - linked);
  const free = Math.max(0, data.capacityMin - data.studiedMin - pending);
  const all: StackedBarPart[] = [
    {
      label: data.linkedMin === null ? 'Estudado' : 'Estudado ligado a tarefa',
      value: linked,
      tone: 'primary',
    },
    { label: 'Estudado avulso', value: unlinked, tone: 'primary-soft' },
    { label: 'Marcado, ainda não estudado', value: pending, tone: 'secondary' },
    { label: 'Livre', value: free, tone: 'empty' },
  ];
  const parts = all.filter(part => Number(part.value) > 0 || part.tone === 'primary');
  return { parts, over: Math.max(0, data.studiedMin + pending - data.capacityMin) };
}

/** Frase que responde "estou no caminho?": o destaque é o que falta (ou passou) em relação à capacidade. */
export function weekSummaryParts(
  data: WeekReconciliation
): { before: string; hero: string; after: string } | null {
  if (data.capacityMin <= 0)
    return data.studiedMin > 0
      ? { before: '', hero: `Estudado ${fmt(data.studiedMin)} até hoje`, after: '.' }
      : null;
  const studied = `Estudado ${fmt(data.studiedMin)} de ${fmt(data.capacityMin)} disponíveis`;
  const diff = data.capacityMin - data.studiedMin;
  if (diff > 0) return { before: `${studied}; `, hero: `falta ${fmt(diff)}`, after: '.' };
  if (diff === 0) return { before: `${studied}: `, hero: 'capacidade completa', after: '.' };
  return { before: `${studied}: `, hero: `${fmt(-diff)} a mais`, after: '.' };
}

export function weekSummarySentence(data: WeekReconciliation): string | null {
  const parts = weekSummaryParts(data);
  return parts ? parts.before + parts.hero + parts.after : null;
}

/** `headline`: a frase, a barra e o que pede ação. `details`: as linhas e notas de apoio. Sem `part`, tudo. */
export function WeekReconciliationSummary({
  data,
  part,
}: {
  data: WeekReconciliation;
  part?: 'headline' | 'details';
}) {
  const headline = part !== 'details';
  const details = part !== 'headline';
  const multiple =
    data.multiple !== null && Math.round(data.multiple * 10) / 10 > 2 ? data.multiple : null;
  // Capacidade quase toda sem tarefa também merece o aviso, mesmo sem estudo extra.
  const lowCoverage =
    multiple === null &&
    data.plannedMin > 0 &&
    data.capacityMin > 0 &&
    data.plannedMin / data.capacityMin < 0.5;
  const balance = weekBalanceParts(data);
  const sentence = weekSummaryParts(data);
  const excess = data.capacityMin > 0 ? Math.max(0, data.plannedMin - data.capacityMin) : 0;
  const hasBalance = data.capacityMin > 0 || data.plannedMin > 0 || data.studiedMin > 0;
  return (
    <section
      class="week-reconciliation"
      aria-label={`${part === 'details' ? 'Detalhes' : 'Conciliação'} da semana, ${data.periodLabel}`}
    >
      {headline && (
        <p class="week-reconciliation__period">Semana civil (seg–dom): {data.periodLabel}</p>
      )}
      {headline && sentence && (
        <p class="week-reconciliation__sentence">
          {sentence.before}
          <strong>{sentence.hero}</strong>
          {sentence.after}
        </p>
      )}
      {details && (
        <>
          <LedgerLine
            label="Capacidade da semana"
            hint={
              data.capacityMin > 0
                ? 'Soma da disponibilidade dos 7 dias'
                : 'Informe as horas por dia para ver a capacidade'
            }
            value={data.capacityMin > 0 ? fmt(data.capacityMin) : 'Não informada'}
          />
          <LedgerLine
            label="Com tarefa marcada"
            hint="Semana inteira: inclui dias futuros"
            value={fmt(data.plannedMin)}
          />
          <LedgerLine
            label="Estudado até hoje"
            hint="Semana civil atual · todas as provas"
            value={fmt(data.studiedMin)}
            total
          />
        </>
      )}
      {headline && hasBalance && (
        <div class="week-reconciliation__balance">
          <StackedBar
            parts={balance.parts}
            formatValue={fmt}
            label={
              balance.over > 0
                ? `Saldo da semana, ${fmt(balance.over)} acima da capacidade de ${fmt(data.capacityMin)}`
                : `Saldo da semana, capacidade de ${fmt(data.capacityMin)}`
            }
          />
        </div>
      )}
      {headline && excess > 0 && (
        <p class="week-reconciliation__excess" role="note">
          Você marcou <strong>{fmt(excess)}</strong> além da disponibilidade: há mais tarefa do que
          cabe nos dias informados.{' '}
          <button
            type="button"
            class="btn tertiary"
            data-delegated-click="openAvailabilityAdjust()"
          >
            Ajustar disponibilidade
          </button>
        </p>
      )}
      {details &&
        (data.linkedMin !== null && data.unlinkedMin !== null ? (
          <>
            <LedgerLine
              label="Estudo em tarefas desta semana"
              hint="Tempo registrado, inclusive acima do previsto"
              value={fmt(data.linkedMin)}
            />
            {data.unlinkedMin > 0 && (
              <LedgerLine label="Estudo avulso, sem tarefa" value={fmt(data.unlinkedMin)} />
            )}
            {data.incompatibleMin > 0 && (
              <LedgerLine
                label="Ligado a tarefa incompatível ou inativa"
                value={fmt(data.incompatibleMin)}
              />
            )}
            {data.otherPeriodMin > 0 && (
              <LedgerLine
                label="Ligado a tarefa de outro período"
                value={fmt(data.otherPeriodMin)}
              />
            )}
            {data.classifiedStudyMin !== null &&
              Math.round(data.classifiedStudyMin) !== Math.round(data.studiedMin) && (
                <p class="week-reconciliation__note">
                  A análise do estudo ligado a tarefas considera {fmt(data.classifiedStudyMin)} em
                  sessões únicas, com data de execução válida; o total acima usa as datas
                  registradas nas sessões.
                </p>
              )}
          </>
        ) : (
          <p class="week-reconciliation__note">
            Detalhamento do estudo ligado a tarefas indisponível.
          </p>
        ))}
      {details && multiple !== null && (
        <p class="week-reconciliation__note">
          Você estudou {multiple.toFixed(1).replace('.', ',')}× o tempo com tarefa marcada.
        </p>
      )}
      {details && lowCoverage && (
        <p class="week-reconciliation__note">
          Só {fmt(data.plannedMin)} dos {fmt(data.capacityMin)} de capacidade têm tarefa marcada.
        </p>
      )}
      {details &&
        data.recoverability === 'recoverable' &&
        data.pendingPlannedMin > 0 &&
        data.remainingCapacityMin !== null && (
          <p class="week-reconciliation__note" data-week-recoverability="recoverable">
            {data.hasScheduleLag === false ? (
              <>
                As tarefas que restam somam {fmt(data.pendingPlannedMin)} e cabem nas{' '}
                {fmt(data.remainingCapacityMin)} disponíveis até domingo: ritmo em dia.
              </>
            ) : (
              <>
                As tarefas que restam somam {fmt(data.pendingPlannedMin)} e cabem nas{' '}
                {fmt(data.remainingCapacityMin)} disponíveis até domingo: atraso recuperável.
              </>
            )}
          </p>
        )}
      {headline &&
        data.recoverability === 'needs_replan' &&
        data.pendingPlannedMin > 0 &&
        data.remainingCapacityMin !== null && (
          <p class="week-reconciliation__note" data-week-recoverability="needs_replan">
            As tarefas que restam somam {fmt(data.pendingPlannedMin)}, mas só há{' '}
            {fmt(data.remainingCapacityMin)} disponíveis até domingo: exige replanejamento.{' '}
            <button
              type="button"
              class="btn tertiary"
              data-delegated-click="calculateReplanPreview()"
            >
              Redistribuir saldo pendente
            </button>
          </p>
        )}
    </section>
  );
}
