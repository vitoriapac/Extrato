import { ORIGIN_LABELS } from '../../../domain/calendar/calendar-projection.js';
import { Icon } from '../../primitives/icon.js';

export interface PendingListItem {
  id: string;
  title: string;
  subject?: string;
  kindLabel: string;
  startTime?: string;
  status: string;
  isEvent?: boolean;
  origem: string;
  kind?: string;
  canStartTimer?: boolean;
}

function QuickReviewButtons({
  item,
  elId,
}: {
  item: {
    id: string;
    status: string;
    isEvent?: boolean;
    origem: string;
    kind?: string;
    canStartTimer?: boolean;
  };
  elId: string;
}) {
  if (!String(elId || '').startsWith('hoje') || item.status === 'Concluído') {
    return null;
  }
  if (item.isEvent) {
    return (
      <button
        type="button"
        class="btn small ghost inline-flex items-center gap-1"
        data-calendar-view-event={item.id}
      >
        Ver detalhes
      </button>
    );
  }
  if (item.origem === 'Simulado') {
    return null;
  }
  return (
    <>
      {item.kind === 'essay' && item.canStartTimer && (
        <button
          type="button"
          class="btn small ghost inline-flex items-center gap-1"
          data-calendar-start-timer={item.id}
        >
          Iniciar
        </button>
      )}
      <button
        type="button"
        class="btn small tonal quick-review-btn inline-flex items-center gap-1"
        data-delegated-click={`completeUnifiedReview('${item.id}','${item.origem}')`}
      >
        <Icon name="check" size={13} class="icon-inline" />
        {item.origem === 'Calendário' ? 'Concluir tarefa' : 'Revisar'}
      </button>
    </>
  );
}

export function TodayPendingList({
  items,
  emptyLabel,
  elId,
}: {
  items: PendingListItem[];
  emptyLabel: string;
  elId: string;
}) {
  if (!items.length) {
    return <li class="upcoming-empty">{emptyLabel}</li>;
  }
  return (
    <>
      {items.map(item => (
        <li key={item.id} class="flex flex-wrap items-center gap-1.5">
          <span class="min-w-0 basis-full">
            <strong>{item.title}</strong>
            {item.subject && item.subject !== item.title ? ` · ${item.subject}` : ''}
          </span>
          <span class="dias-pill dias-hoje">{item.kindLabel}</span>
          {item.startTime && <span class="dias-pill mr-1">{item.startTime}</span>}
          <span class="subject-progress-pill">{item.status}</span>
          <span class="inline-flex flex-wrap items-center gap-1.5">
            <QuickReviewButtons item={item} elId={elId} />
          </span>
        </li>
      ))}
    </>
  );
}

export function OverdueSummaryList({
  countLabel,
  originLabel,
  showRecoveryButton,
}: {
  countLabel: string | null;
  originLabel: string;
  showRecoveryButton: boolean;
}) {
  if (!countLabel) {
    return <li class="upcoming-empty">Nenhuma pendência atrasada.</li>;
  }
  return (
    <li class="overdue-summary">
      <strong>{countLabel}</strong>
      <span>{originLabel}</span>
      <div class="flex items-center gap-2 mt-2">
        {showRecoveryButton && (
          <button
            type="button"
            class="btn small"
            data-action="open-recovery-mission"
            title="Missão guiada de até 30 minutos"
          >
            Resgatar atrasos
          </button>
        )}
        <button
          class="btn ghost small"
          type="button"
          data-delegated-click="navigateKpi('agenda','overdue')"
        >
          Ver na Agenda
        </button>
      </div>
    </li>
  );
}

export interface OverdueDateGroup {
  date: string;
  dateLabel: string;
  countLabel: string;
  delayLabel: string;
  expanded: boolean;
  items: Array<{
    id: string;
    label: string;
    origem: string;
    status: string;
    isEvent?: boolean;
    kind?: string;
    canStartTimer?: boolean;
  }>;
}

export function OverdueGroupedList({
  countLabel,
  originLabel,
  datesCountLabel,
  oldestDateLabel,
  groups,
  elId,
}: {
  countLabel: string | null;
  originLabel: string;
  datesCountLabel: string;
  oldestDateLabel: string;
  groups: OverdueDateGroup[];
  elId: string;
}) {
  if (!countLabel) {
    return <li class="upcoming-empty">Nenhuma pendência atrasada.</li>;
  }
  return (
    <>
      <li class="overdue-summary">
        <strong>{countLabel}</strong>
        <span>
          {originLabel}
          {datesCountLabel} · mais antiga em {oldestDateLabel}
        </span>
        <button type="button" class="btn small mt-2 w-full" data-action="open-recovery-mission">
          Resgatar atrasos
        </button>
      </li>
      {groups.map(group => (
        <li key={group.date} class="overdue-group">
          <button
            type="button"
            class="overdue-group-title"
            aria-expanded={group.expanded}
            data-delegated-click={`toggleOverdueDate('${elId}','${group.date}')`}
          >
            <span>
              <strong>{group.dateLabel}</strong>
              <small>
                {group.countLabel} · {group.delayLabel} de atraso
              </small>
            </span>
            <Icon name="chevron-right" size={14} class="overdue-chevron" />
          </button>
          <ul hidden={!group.expanded}>
            {group.items.map(item => (
              <li key={item.id}>
                <span style={{ flex: 1 }}>
                  {item.label}
                  <span class="item-origin">{ORIGIN_LABELS[item.origem] ?? item.origem}</span>
                </span>
                {item.origem === 'Calendário' && (
                  <button
                    type="button"
                    class="btn ghost small"
                    data-calendar-move-today={item.id}
                  >
                    Mover para hoje
                  </button>
                )}
                <QuickReviewButtons item={item} elId={elId} />
              </li>
            ))}
          </ul>
        </li>
      ))}
    </>
  );
}
