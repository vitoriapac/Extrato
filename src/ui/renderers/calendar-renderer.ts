import { ORIGIN_LABELS } from '../../domain/calendar/calendar-projection.js';
import { formatPlanMinutes } from '../../core/format-duration.js';
import {
  formatStudyDayShort,
  type StudyDaySummary,
} from '../../domain/calendar/study-day-summary.js';
import {
  buildAgendaBuckets,
  describeBucket,
} from '../../application/reviews/build-agenda-buckets.js';
export function renderCalendarRead({
  item,
  view,
  mobile,
  escapeHtml,
  daysPill,
  statusClass,
  today,
}: any) {
  if (mobile)
    return `<tr class="mobile-history-row" data-id="${item.id}"><td colspan="7"><article class="mobile-history-card"><div class="mobile-card-head"><div><div class="mobile-card-date">${escapeHtml(view.date)} · ${escapeHtml(view.startTime || view.week)}</div><div class="mobile-card-title">${escapeHtml(view.title || view.subject)}</div><div class="mobile-card-subtitle">${escapeHtml(view.kindLabel || view.reviewType)}${view.title && view.subject && view.subject !== view.title ? ` · ${escapeHtml(view.subject)}` : ''}</div></div><button class="btn ghost small" data-delegated-click="editCalendarItem('${item.id}')" aria-label="Editar tarefa: ${escapeHtml(view.title || view.subject)}, ${escapeHtml(view.kindLabel || view.reviewType)}, ${escapeHtml(view.date)}">Editar</button></div><div class="mobile-card-metrics"><span>${escapeHtml(view.status)}</span><span>${daysPill}</span></div><div class="mobile-card-actions">${view.pending ? `<button class="btn tonal small history-primary-action" data-delegated-click="completeCalendarItem('${item.id}')" aria-label="Concluir tarefa: ${escapeHtml(view.title || view.subject)}, ${escapeHtml(view.kindLabel || view.reviewType)}, ${escapeHtml(view.date)}">Concluir</button>` : ''}</div></article></td></tr>`;
  return `<tr class="history-read-row history-desktop-row ${item.date === today ? 'today' : ''}" data-id="${item.id}"><td class="font-mono tabular-nums">${escapeHtml(view.date)}</td><td class="font-mono tabular-nums">${escapeHtml(view.startTime || '—')}</td><td><div class="row-primary">${escapeHtml(view.title || view.subject)}</div>${view.title && view.subject && view.subject !== view.title ? `<div class="row-secondary">${escapeHtml(view.subject)}</div>` : ''}</td><td>${escapeHtml(view.kindLabel || view.reviewType)}</td><td><span class="history-status ${statusClass[item.status] || ''}">${escapeHtml(view.status)}</span></td><td>${daysPill}</td><td><div class="row-actions">${view.pending ? `<button class="btn tonal small" data-delegated-click="completeCalendarItem('${item.id}')" aria-label="Concluir tarefa: ${escapeHtml(view.title || view.subject)}, ${escapeHtml(view.kindLabel || view.reviewType)}, ${escapeHtml(view.date)}">Concluir</button>` : ''}<button class="btn ghost small" data-delegated-click="editCalendarItem('${item.id}')" aria-label="Editar tarefa: ${escapeHtml(view.title || view.subject)}, ${escapeHtml(view.kindLabel || view.reviewType)}, ${escapeHtml(view.date)}">Editar</button></div></td></tr>`;
}
export function renderCalendarEdit({
  item,
  draft,
  subjectOptions,
  statusOptions,
  reviewOptions,
  escapeAttr,
}: any) {
  if (!draft) return '';
  return `<tr class="row-editing" data-id="${item.id}"><td colspan="7"><div class="inline-edit-form"><label>Data<input type="date" value="${draft.date || ''}" data-delegated-change="updateCalendarDraft('date',this.value)"></label><label>Semana<input type="text" value="${escapeAttr(draft.week || '')}" data-delegated-input="updateCalendarDraft('week',this.value)"></label><label>Disciplina<select data-delegated-change="updateCalendarDraft('subjectId',this.value||null)"><option value="">Sem disciplina</option>${subjectOptions}</select></label><label>Status<select data-delegated-change="updateCalendarDraft('status',this.value)">${statusOptions}</select></label><label>Tipo de revisão<select data-delegated-change="updateCalendarDraft('reviewType',this.value)">${reviewOptions}</select></label><div class="inline-edit-actions"><button class="btn ghost small" data-delegated-click="cancelCalendarEdit()">Cancelar</button><button class="btn small" data-delegated-click="saveCalendarEdit()">Salvar alterações</button><button class="btn danger small" aria-label="Excluir item da agenda" data-delegated-click="deleteCalRow('${item.id}')">Excluir</button></div></div></td></tr>`;
}

export function renderCalendarIndicators({ items = [], today }: any) {
  const b = buildAgendaBuckets(items, today);
  const cell = (
    cls: string,
    bucket: typeof b.overdue,
    label: string,
    period: string,
    empty?: string,
    singular?: string
  ) =>
    `<div class="kpi-cell ${cls}"><div class="n">${bucket.total}</div><div class="l">${label}</div><small>${describeBucket(bucket, period, empty, singular)}</small></div>`;
  return (
    cell(
      b.overdue.total ? 'warn' : '',
      b.overdue,
      'Atrasadas',
      'atrasadas',
      'Nada atrasado',
      'atrasada'
    ) +
    cell(b.today.total ? 'ok' : '', b.today, 'Hoje na agenda', 'hoje', 'Nada na agenda hoje') +
    cell('', b.next7, 'Próx. 7 dias', 'nos próximos 7 dias')
  );
}

export function renderCalendarMonth({
  month,
  events = [],
  filterSubject = '',
  filterStatus = '',
  filterActivityKind = '',
  selectedDate = null,
  today,
  daysUntil,
  escapeHtml,
  escapeAttr,
  maxEventsPerDay = 3,
  studied,
  planned,
}: any & { studied?: Map<string, StudyDaySummary> }) {
  const year = month.getFullYear(),
    monthIndex = month.getMonth();
  const visibleEvents = events.filter(
    (event: any) =>
      (!filterSubject || event.subjectId === filterSubject) &&
      (!filterStatus || event.status === filterStatus) &&
      (!filterActivityKind || event.kind === filterActivityKind)
  );
  const firstDay = new Date(year, monthIndex, 1),
    cursor = new Date(firstDay);
  cursor.setDate(cursor.getDate() - cursor.getDay());
  const title = month.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  // Day intensity: pending reviews per day, in three steps relative to the busiest day of the month.
  const pending = new Map<string, number>();
  for (const event of visibleEvents)
    if (event.status !== 'Concluído' && event.status !== 'Cancelado' && event.date)
      pending.set(event.date, (pending.get(event.date) || 0) + 1);
  const busiest = Math.max(0, ...pending.values());
  const loadLevel = (count: number) =>
    count && busiest ? Math.max(1, Math.ceil((count / busiest) * 3)) : 0;
  const firstMonthIso = `${year}-${String(monthIndex + 1).padStart(2, '0')}-01`;
  const gridCells: Array<{ iso: string; day: number; outside: boolean }> = [];
  const tempCursor = new Date(cursor);
  for (let i = 0; i < 42; i++) {
    gridCells.push({
      iso: `${tempCursor.getFullYear()}-${String(tempCursor.getMonth() + 1).padStart(2, '0')}-${String(tempCursor.getDate()).padStart(2, '0')}`,
      day: tempCursor.getDate(),
      outside: tempCursor.getMonth() !== monthIndex,
    });
    tempCursor.setDate(tempCursor.getDate() + 1);
  }
  const activeTabIso =
    (selectedDate && gridCells.some(c => c.iso === selectedDate) ? selectedDate : null) ||
    (today && gridCells.some(c => c.iso === today) ? today : null) ||
    firstMonthIso;

  let html =
    `<p id="calendarScrollHelp" class="calendar-scroll-help text-xs text-content-secondary">No celular, deslize a grade para ver os outros dias ou use as setas do teclado.</p><div class="month-grid-wrap" role="region" aria-label="Calendário de ${title}" aria-describedby="calendarScrollHelp"><div class="month-grid" role="grid" aria-label="Calendário de ${title}"><div role="row" class="contents">` +
    ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
      .map(day => `<div class="month-header" role="columnheader">${day}</div>`)
      .join('') +
    '</div>';
  for (let week = 0; week < 6; week++) {
    html += '<div role="row" class="contents">';
    for (let dow = 0; dow < 7; dow++) {
      const index = week * 7 + dow;
      const { iso, day, outside } = gridCells[index];
      const dayEvents = visibleEvents.filter((event: any) => event.date === iso),
        isToday = iso === today,
        isSelected = iso === selectedDate;
      const load = pending.get(iso) || 0;
      const tabIndex = iso === activeTabIso ? '0' : '-1';
      const study: StudyDaySummary | undefined = studied?.get(iso);
      const full = study ? formatStudyDayShort(study, false) : '';
      // Dia futuro (ou hoje) sem estudo e com plano diário: mostra a carga planejada, senão a Agenda
      // fica vazia logo depois de criar o plano.
      // Hoje mostra o plano mesmo com estudo registrado: "10q" sozinho escondia o plano do dia.
      const plannedMinutes =
        (!full || iso === today) && (!today || iso >= today) ? planned?.get(iso) || 0 : 0;
      // Dia com estudo ou plano: a linha ocupa o lugar de uma atividade, para a célula não crescer.
      const maxEvents = Math.max(0, maxEventsPerDay - (full ? 1 : 0) - (plannedMinutes ? 1 : 0));
      const studyLabel =
        study && full
          ? `, estudou ${[study.minutes ? formatPlanMinutes(study.minutes) : '', study.questions ? `${study.questions} ${study.questions === 1 ? 'questão' : 'questões'}` : ''].filter(Boolean).join(' e ')}`
          : plannedMinutes
            ? `, plano de ${formatPlanMinutes(plannedMinutes)}`
            : '';
      html += `<div class="month-day ${outside ? 'outside' : ''} ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''} load-${loadLevel(load)}" data-calendar-date="${iso}" data-calendar-drop-date="${iso}" data-grid-index="${index}" role="gridcell" tabindex="${tabIndex}" aria-selected="${isSelected ? 'true' : 'false'}" aria-label="Dia ${day}, ${load} ${load === 1 ? 'pendência' : 'pendências'}${studyLabel}"${load ? ` title="${load} ${load === 1 ? 'atividade pendente' : 'atividades pendentes'}"` : ''}><div class="day-number">${day}${load ? `<span class="sr-only"> (${load} ${load === 1 ? 'atividade pendente' : 'atividades pendentes'})</span>` : ''}</div>`;
      dayEvents.slice(0, maxEvents).forEach((event: any) => {
        const stage = calendarEventStage(event, daysUntil);
        const timePrefix = event.startTime ? `${event.startTime} · ` : '';
        const displayLabel = event.title || event.subject || event.label;
        const tooltip = `${CALENDAR_EVENT_STAGES[stage]} · ${timePrefix}${displayLabel} (${ORIGIN_LABELS[event.origem] ?? event.origem})`;
        const dragAttrs = event.isDraggable
          ? ` draggable="true" data-calendar-drag-id="${escapeAttr(event.id)}"`
          : '';
        const eventCls = event.isEvent ? ' event-marco' : '';
        html += `<div class="cal-event event-${stage}${eventCls}"${dragAttrs} title="${escapeAttr(tooltip)}"><span class="sr-only">${CALENDAR_EVENT_STAGES[stage]}: </span>${escapeHtml(timePrefix + displayLabel)}</div>`;
      });
      if (dayEvents.length > maxEvents)
        html += `<div class="cal-event-more">+${dayEvents.length - maxEvents} mais</div>`;
      // Celular: só as horas; sem horas (dia só de questões), cai no texto completo.
      if (plannedMinutes)
        html += `<div class="cal-studied cal-planned" title="Plano do dia: ${formatPlanMinutes(plannedMinutes)}"><span class="cal-planned-word">Plano </span>${plannedMinutes >= 60 ? `${Math.floor(plannedMinutes / 60)}h${String(plannedMinutes % 60).padStart(2, '0')}` : `${plannedMinutes} min`}</div>`;
      if (study && full)
        html += `<div class="cal-studied"><span class="cal-studied-full">${full}</span><span class="cal-studied-compact">${formatStudyDayShort(study, true) || full}</span></div>`;
      html += '</div>';
    }
    html += '</div>';
  }
  // Cor nunca é o único indicador: a legenda nomeia cada cor dos itens.
  const legend = `<ul class="cal-legend" aria-label="Legenda do calendário">${Object.entries(
    CALENDAR_EVENT_STAGES
  )
    .map(
      ([stage, label]) =>
        `<li><span class="cal-event event-${stage} inline-block w-3 h-3 p-0" aria-hidden="true"></span>${label}</li>`
    )
    .join(
      ''
    )}<li><span class="cal-load-swatch" aria-hidden="true"><i class="load-1"></i><i class="load-2"></i><i class="load-3"></i></span>Fundo do dia: mais escuro, mais revisões pendentes</li></ul>`;
  return {
    title: title.charAt(0).toUpperCase() + title.slice(1),
    html: html + '</div></div>' + legend,
  };
}

const CALENDAR_EVENT_STAGES = {
  atrasada: 'Atrasada',
  hoje: 'Hoje',
  futura: 'Prevista',
  concluida: 'Concluída',
} as const;

function calendarEventStage(event: any, daysUntil: any): keyof typeof CALENDAR_EVENT_STAGES {
  if (event.status === 'Concluído') return 'concluida';
  const days = daysUntil(event.date);
  if (days !== null && days < 0) return 'atrasada';
  if (days === 0) return 'hoje';
  return 'futura';
}

export function renderCalendarFilterOptions({
  subjects = [],
  monthKeys = [],
  reviewTypes = [],
  escapeHtml,
  escapeAttr,
  monthLabel,
}: any) {
  return {
    subjects: `<option value="">Todas as disciplinas</option>${subjects.map((subject: any) => `<option value="${escapeAttr(subject.id)}">${escapeHtml(subject.name)}</option>`).join('')}`,
    months: `<option value="">Todos os meses</option>${monthKeys.map((key: any) => `<option value="${escapeAttr(key)}">${escapeHtml(monthLabel(key))}</option>`).join('')}`,
    types: `<option value="">Todos os tipos de revisão</option>${reviewTypes
      .filter((type: any) => type !== '—')
      .map((type: any) => `<option value="${escapeAttr(type)}">${escapeHtml(type)}</option>`)
      .join('')}`,
  };
}
