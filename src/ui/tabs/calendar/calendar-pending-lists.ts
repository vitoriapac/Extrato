import { h } from 'preact';
import { unifiedReviewLabel as defaultUnifiedItemLabel } from '../../../application/calendar/build-unified-reviews.js';
import {
  isCalendarItemOverdue,
  selectTodayPendingNonSimulationItems,
  sortCalendarItemsForDay,
  type UnifiedCalendarItem,
} from '../../../domain/calendar/calendar-projection.js';
import { CALENDAR_ACTIVITY_LABELS } from '../../../state/schema.js';
import { mountPreact } from '../../preact-mount.js';
import {
  OverdueGroupedList,
  OverdueSummaryList,
  TodayPendingList,
} from './CalendarPendingListsView.js';
import type { CalendarTabControllerContext } from './calendar-tab-controller.js';

export interface CalendarPendingListsDeps {
  ctx: CalendarTabControllerContext;
  getDoc: () => any;
  escapeHtml: (s: string) => string;
  escapeAttr: (s: string) => string;
  pluralize: (n: number, one: string, many: string) => string;
  todayISO: () => string;
  formatDatePt: (iso?: string | null) => string;
  diasParaRevisao: (date?: string | null) => number | null;
  showToast: (msg: string) => void;
  getUnifiedCalendarItems: (opts?: { includeRecurring?: boolean }) => UnifiedCalendarItem[];
  getRevisoesUnificadas: () => any[];
  updateCal: (id: string, field: string, value: any) => void;
}

/** Listas de pendências da Agenda e do Hoje: tarefas do dia e atrasadas agrupadas por data. */
export function createCalendarPendingLists(deps: CalendarPendingListsDeps) {
  const {
    ctx,
    getDoc,
    pluralize,
    todayISO,
    formatDatePt,
    diasParaRevisao,
    showToast,
    getUnifiedCalendarItems,
    getRevisoesUnificadas,
    updateCal,
  } = deps;

  const overdueExpandedDates: Record<string, Set<string>> = {
    calAtrasadas: new Set<string>(),
    hojeAtrasadas: new Set<string>(),
  };
  const overdueExpansionInitialized = new Set<string>();
  function toggleOverdueDate(elId: string, date: string) {
    const dates = overdueExpandedDates[elId] || (overdueExpandedDates[elId] = new Set());
    if (dates.has(date)) dates.delete(date);
    else dates.add(date);
    renderCalAtrasadas(elId);
  }

  function renderCalTarefasHoje(elId = 'calTarefasHoje') {
    const doc = getDoc();
    if (!doc) return;
    const ul = doc.getElementById(elId);
    if (!ul) return;
    if (elId === 'calTarefasHoje') {
      const title = ul.parentElement?.querySelector('h3');
      if (title) title.textContent = 'Hoje';
    }
    const today = todayISO();
    const unifiedToday = getUnifiedCalendarItems();
    const items =
      elId === 'hojeTarefasHoje'
        ? selectTodayPendingNonSimulationItems(unifiedToday, today)
        : sortCalendarItemsForDay(
            unifiedToday.filter(
              r => r.date === today && r.status !== 'Concluído' && r.status !== 'Cancelado'
            )
          );

    const emptyLabel =
      elId === 'hojeTarefasHoje'
        ? 'Nenhum compromisso ou tarefa na Agenda para hoje (siga o Plano de hoje acima).'
        : 'Nenhuma tarefa, compromisso ou revisão para hoje.';
    mountPreact(
      h(TodayPendingList, {
        items: items.map(x => ({
          id: x.id,
          title: x.title || defaultUnifiedItemLabel(x),
          subject: x.subject,
          kindLabel: x.kind === 'review' ? 'Revisão' : CALENDAR_ACTIVITY_LABELS[x.kind] || 'Tarefa',
          startTime: x.startTime || undefined,
          status: x.status,
          isEvent: Boolean((x as Record<string, any>).isEvent),
          origem: x.origem,
          kind: x.kind,
          canStartTimer: Boolean(ctx.onStartTimer),
        })),
        emptyLabel,
        elId,
      }),
      ul
    );
  }

  // O total soma Agenda e Calendário; a Agenda só mostra a parte dela, então a origem fica à vista.
  function overdueOrigin(items: any[]): string {
    const agenda = items.filter((x: any) => x.origem === 'Agenda de Revisões').length,
      calendar = items.length - agenda;
    return agenda && calendar
      ? `${agenda} ${agenda === 1 ? 'revisão' : 'revisões'} + ${calendar} ${calendar === 1 ? 'tarefa' : 'tarefas'} · `
      : agenda
        ? `${agenda} ${agenda === 1 ? 'revisão' : 'revisões'} · `
        : calendar
          ? `${calendar} ${calendar === 1 ? 'tarefa' : 'tarefas'} · `
          : '';
  }

  function renderCalAtrasadas(elId = 'calAtrasadas') {
    const doc = getDoc();
    if (!doc) return;
    const ul = doc.getElementById(elId);
    if (!ul) return;
    const today = todayISO();
    const items = getRevisoesUnificadas()
      .filter(r => isCalendarItemOverdue(r, today))
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''));

    // A lista completa mora na Agenda; Hoje e Calendário mostram só a contagem com o caminho até ela.
    if (elId !== 'calAtrasadas') {
      mountPreact(
        h(OverdueSummaryList, {
          countLabel: items.length
            ? pluralize(items.length, 'pendência atrasada', 'pendências atrasadas')
            : null,
          originLabel: items.length ? overdueOrigin(items).replace(/ · $/, '') : '',
          showRecoveryButton: elId !== 'hojeAtrasadas',
        }),
        ul
      );
      return;
    }
    renderCalAtrasadas('calAtrasadasResumo');

    if (!items.length) {
      mountPreact(
        h(OverdueGroupedList, {
          countLabel: null,
          originLabel: '',
          datesCountLabel: '',
          oldestDateLabel: '',
          groups: [],
          elId,
        }),
        ul
      );
      return;
    }
    const groups = new Map<string, any[]>();
    items.forEach(item => {
      if (!groups.has(item.date)) groups.set(item.date, []);
      groups.get(item.date)!.push(item);
    });
    const entries = [...groups.entries()];

    if (!overdueExpansionInitialized.has(elId)) {
      (overdueExpandedDates[elId] || (overdueExpandedDates[elId] = new Set())).add(entries[0][0]);
      overdueExpansionInitialized.add(elId);
    }

    mountPreact(
      h(OverdueGroupedList, {
        countLabel: pluralize(items.length, 'pendência atrasada', 'pendências atrasadas'),
        originLabel: overdueOrigin(items),
        datesCountLabel: pluralize(entries.length, 'data', 'datas'),
        oldestDateLabel: formatDatePt(entries[0][0]),
        elId,
        groups: entries.map(([date, dateItems]) => ({
          date,
          dateLabel: formatDatePt(date),
          countLabel: pluralize(dateItems.length, 'pendência', 'pendências'),
          delayLabel: pluralize(Math.abs(diasParaRevisao(date) || 0), 'dia', 'dias'),
          expanded: Boolean(overdueExpandedDates[elId]?.has(date)),
          items: dateItems.map((x: any) => ({
            id: x.id,
            label: `${x.title || x.subject || '—'} — ${defaultUnifiedItemLabel(x)}`,
            origem: x.origem,
            status: x.status,
            isEvent: Boolean(x.isEvent),
            kind: x.kind,
            canStartTimer: Boolean(ctx.onStartTimer),
          })),
        })),
      }),
      ul
    );
  }

  function completeUnifiedReview(id: string, origin: string) {
    if (origin === 'Agenda de Revisões') {
      if (ctx.onCompleteAgendaReview) {
        ctx.onCompleteAgendaReview(id);
      }
    } else {
      const item = (ctx.state.calendar || []).find(x => x.id === id);
      if (!item || item.status === 'Concluído') return;
      updateCal(id, 'status', 'Concluído');
    }
    showToast(
      origin === 'Agenda de Revisões'
        ? 'Revisão concluída e indicadores atualizados.'
        : 'Tarefa concluída e indicadores atualizados.'
    );
  }

  return { toggleOverdueDate, renderCalTarefasHoje, renderCalAtrasadas, completeUnifiedReview };
}
