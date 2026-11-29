import { h } from 'preact';
import {
  applyReviewMoves,
  buildReviewRedistribution,
  MINUTES_PER_REVIEW,
  revertReviewMoves,
  type ReviewMove,
} from '../../../application/reviews/redistribute-overdue-reviews.js';
import { renderIconSvg } from '../../primitives/icon.js';
import { mountPreact } from '../../preact-mount.js';
import {
  ReviewRatingSheet,
  type ReviewPractice,
  type ReviewRatingKey,
} from '../../modals/ReviewRatingSheet.js';
import { SubjectCombobox } from '../../components/SubjectCombobox.js';
import type { ComboboxOption } from '../../primitives/select-field.js';
import { render } from 'preact-render-to-string';
import { ReviewsTable, type ReviewItem } from './ReviewsTable.js';
import { createReviewViewModel } from '../../view-models/review-view-model.js';
import {
  renderReviewRead,
  renderReviewEdit,
  buildReviewLoad,
  renderReviewLoad,
} from '../../renderers/reviews-renderer.js';
import { createReviewsController } from '../../controllers/reviews-controller.js';
import { createProgressiveList } from '../../progressive-list.js';
import {
  STATUS_CLASS,
  STATUS_OPTIONS,
  DIFFICULTY_CLASS,
  DIFFICULTY_WEIGHT,
  TIPO_AGENDA_OPTIONS,
} from '../../../state/schema.js';
import {
  AGENDA_INTERVALS,
  DIFFICULTY_INTERVALS,
  REVIEW_RATINGS,
  buildPreExamGeneralReviewItems,
  calculateAdaptiveInterval,
  reviewBaseDaysFromType,
} from '../../../domain/reviews.js';
import { parseLocalDate } from '../../../core/date-utils.js';
import { isOverdueItem, isTodayItem } from '../../../application/reviews/build-agenda-buckets.js';
import { runUndoable } from '../../undoable.js';
import { countActiveFilters, filterPanelLabel } from '../../filter-panel.js';
import {
  buildMixedReviewBatches,
  evaluateWeeklyReviewBudget,
  type MixedReviewBatch,
  type MixedReviewBlueprintSubjectEntry,
  type MixedReviewSubjectEntry,
} from '../../../domain/reviews/mixed-review-batch.js';
import {
  MixedReviewBatchSheet,
  MixedReviewBudgetPanel,
} from '../../modals/MixedReviewBatchSheet.js';

export interface ReviewsTabControllerContext {
  /** Pendências atrasadas (revisões e tarefas): o mesmo número do resto do app. */
  getOverduePendingCount?: () => number | null;
  state: {
    reviewAgenda: ReviewItem[];
    subjects?: MixedReviewSubjectEntry[];
    metas?: {
      orcamentoRevisaoPct?: number | null;
      horasPorDia?: Record<string, number>;
      horasDiarias?: number;
    };
    examBlueprint?: { subjects?: MixedReviewBlueprintSubjectEntry[] };
    studySessions?: Array<{ type?: string; date?: string; durationSeconds?: number }>;
  };
  updateGoal?: (key: string, value: number | null) => unknown;
  filters?: {
    subjectId: string;
    status: string;
    month: string;
    type: string;
  };
  reviewAgendaRepo?: any;
  reviewService?: any;
  /** Registra as questões feitas na revisão. */
  questionService?: { create: (input: Record<string, unknown>) => unknown };
  diagnoseTopic?: (subjectId: string, topicId: string) => any;
  subjectAccuracyTarget?: (subjectId: string) => number;
  getTopicById?: (topicId: string) => { subject: any; topic: any } | null;
  activeTopics?: () => any[];
  activeSubjects?: () => Array<{ id: string; name: string }>;
  subjectsForSelection?: (selectedId?: any) => Array<{ id: string; name: string }>;
  topicsForSelection?: (
    subjectId?: any,
    selectedTopicId?: any
  ) => Array<{ id: string; name: string }>;
  entitySubjectId?: (item: any) => string | null;
  getSubjectName?: (id?: any) => string;
  getTopicName?: (id?: any) => string;
  formatDatePt?: (iso?: any) => string;
  todayISO?: () => string;
  nowISO?: () => string;
  uid?: (prefix?: string) => string;
  addHistoryEvent?: (type: any, subjectId: any, topicId?: any, payload?: any) => void;
  refreshTopicReviewStats?: (topicId: string) => void;
  showToast?: (msg: string) => void;
  showConfirm?: (msg: string, onConfirm: () => void, onCancel?: () => void, opts?: any) => void;
  persistAndRender?: () => void;
  monthKey?: (date?: any) => string;
  monthLabel?: (key?: any) => string;
  collectMonthKeys?: (items: any[]) => string[];
  diasParaRevisaoPill?: (date?: any, status?: any) => string;
  DIFFICULTY_WEIGHT?: Record<string, number>;
  getTopicDifficulty?: (topicId?: string | null) => string;
  agendaUiState?: {
    editingId: string | null;
    editingIsNew?: boolean;
    draft?: Record<string, any> | null;
    completedExpanded: boolean;
  };
  listViewState?: {
    agendaTodayPage: number;
    agendaOverduePage: number;
    agendaUpcomingPage: number;
    agendaCompletedPage: number;
    [key: string]: any;
  };
  renderAgendaReadRow?: (item: ReviewItem) => string;
  renderAgendaEditRow?: (item: ReviewItem) => string;
  renderGroupHeader?: (opts: any) => string;
  renderCollectionFooter?: (opts: any) => string;
  isMobileHistoryLayout?: () => boolean;
  escapeHtml?: (str?: string | null) => string;
  escapeAttr?: (str?: string | null) => string;
  pluralize?: (count: number, singular: string, plural: string) => string;
  document?: any;
}

const defaultEscapeHtml = (str?: string | null) =>
  String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const defaultEscapeAttr = defaultEscapeHtml;

const defaultPluralize = (count: number, singular: string, plural: string) =>
  count === 1 ? `1 ${singular}` : `${count} ${plural}`;

const defaultTodayISO = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const defaultNowISO = () => new Date().toISOString();

const cloneRecord = <T>(v: T): T => (v ? JSON.parse(JSON.stringify(v)) : v);

function getRealMount(doc: any, id: string): Element | null {
  if (typeof globalThis.document === 'undefined' || !doc) return null;
  const mount = doc.getElementById?.(id);
  return mount && mount.ownerDocument === globalThis.document ? mount : null;
}

export function createReviewsTabController(ctx: ReviewsTabControllerContext) {
  const getDoc = () => ctx.document || (typeof document !== 'undefined' ? document : null);
  const escapeHtml = ctx.escapeHtml || defaultEscapeHtml;
  const escapeAttr = ctx.escapeAttr || defaultEscapeAttr;
  const pluralize = ctx.pluralize || defaultPluralize;
  const todayISO = ctx.todayISO || defaultTodayISO;
  const nowISO = ctx.nowISO || defaultNowISO;
  const uid =
    ctx.uid || ((prefix = 'review') => `${prefix}_${Math.random().toString(36).slice(2, 9)}`);
  const formatDatePt = ctx.formatDatePt || ((iso?: string | null) => iso || '—');
  const entitySubjectId = ctx.entitySubjectId || ((item: any) => item?.subjectId || null);
  const getSubjectName = ctx.getSubjectName || ((id?: string | null) => id || '—');
  const getTopicName = ctx.getTopicName || ((_id?: string | null) => '');
  const monthKey = ctx.monthKey || ((date?: string) => (date ? String(date).slice(0, 7) : ''));
  const monthLabel = ctx.monthLabel || ((k: string) => k);
  const collectMonthKeys =
    ctx.collectMonthKeys ||
    ((items: any[]) =>
      Array.from(
        new Set((items || []).map(x => (x.date ? String(x.date).slice(0, 7) : '')).filter(Boolean))
      ).sort());
  const diasParaRevisaoPill =
    ctx.diasParaRevisaoPill || ((_date?: string | null, _status?: string) => '');
  const isMobileHistoryLayout = ctx.isMobileHistoryLayout || (() => false);
  const showToast = ctx.showToast || (() => {});
  const persistAndRender = ctx.persistAndRender || (() => {});
  const renderGroupHeader = ctx.renderGroupHeader || (() => '');
  const renderCollectionFooter = ctx.renderCollectionFooter || (() => '');

  const difficultyWeightMap = ctx.DIFFICULTY_WEIGHT || DIFFICULTY_WEIGHT;

  function getTopicDifficulty(topicId?: string | null): string {
    if (ctx.getTopicDifficulty) return ctx.getTopicDifficulty(topicId);
    if (!topicId) return 'Médio';
    for (const s of ctx.state.subjects || []) {
      const t = (s.topics || []).find(x => x.id === topicId);
      if (t) return t.difficulty || 'Médio';
    }
    return 'Médio';
  }

  const listViewState = ctx.listViewState || {
    agendaTodayPage: 1,
    agendaOverduePage: 1,
    agendaUpcomingPage: 1,
    agendaCompletedPage: 1,
  };
  const resetAgendaPages = () => {
    listViewState.agendaTodayPage = 1;
    listViewState.agendaOverduePage = 1;
    listViewState.agendaUpcomingPage = 1;
    listViewState.agendaCompletedPage = 1;
  };
  const agendaUiState = ctx.agendaUiState || {
    completedExpanded: false,
    editingId: null,
    editingIsNew: false,
    draft: null,
  };

  let pendingReviewRatingId: string | null = null;
  let reviewRatingOrigin: HTMLElement | null = null;
  let reviewRatingOpen = false;
  let reviewRatingTopicLabel = '';
  let reviewRatingTarget = 70;
  let reviewRatingRestoreFocus = true;
  let selectedAgendaSubjectId = '';
  let agendaSubjectOptions: ComboboxOption[] = [{ value: '', label: 'Todas as disciplinas' }];
  let activeMixedBatch: MixedReviewBatch | null = null;

  function renderMixedReviewBatchSheet() {
    const doc = getDoc();
    const mount = getRealMount(doc, 'mixedReviewBatchSheetMount');
    if (!mount) return;
    const accuracyTarget =
      activeMixedBatch?.subjectId && ctx.subjectAccuracyTarget
        ? ctx.subjectAccuracyTarget(activeMixedBatch.subjectId)
        : 70;
    mountPreact(
      h(MixedReviewBatchSheet, {
        open: Boolean(activeMixedBatch),
        batch: activeMixedBatch,
        accuracyTarget,
        onConfirm: ({ batch, resolved, correct, ratingsByReviewId }) => {
          activeMixedBatch = null;
          runUndoable(`Bateria mista concluída (${batch.count} revisões).`, () => {
            const touchedTopics = new Set<string>();
            for (const item of batch.items) {
              const ratingKey = ratingsByReviewId[item.id] || 'good';
              const ratingDef =
                REVIEW_RATINGS[ratingKey as keyof typeof REVIEW_RATINGS] || REVIEW_RATINGS.good;
              ctx.reviewService?.rateReview(item.id, ratingKey, { label: ratingDef.label });
              if (item.topicId) touchedTopics.add(item.topicId);
            }
            if (resolved > 0 && ctx.questionService) {
              ctx.questionService.create({
                date: todayISO(),
                subjectId: batch.subjectId,
                topicId: batch.items[0]?.topicId || null,
                resolved,
                correct,
                retry: true,
                minutes: batch.estimatedMinutes,
                recommendationId: null,
              });
            }
            for (const tid of touchedTopics) {
              ctx.refreshTopicReviewStats?.(tid);
            }
          });
        },
        onCancel: () => {
          activeMixedBatch = null;
          renderMixedReviewBatchSheet();
        },
      }),
      mount
    );
  }

  function renderMixedReviewBatchPanel() {
    const doc = getDoc();
    const mount = getRealMount(doc, 'mixedReviewBatchMount');
    if (!mount) return;
    const today = todayISO();
    const ref = parseLocalDate(today);
    const weekOffset = ref ? (ref.getDay() + 6) % 7 : 0;
    const weekStart = addDays(today, -weekOffset) || today;
    const weekEnd = addDays(weekStart, 6) || today;

    const horasPorDia = ctx.state?.metas?.horasPorDia || {};
    const plannedWeeklyHours =
      Object.values(horasPorDia).reduce<number>((sum, hVal) => sum + (Number(hVal) || 0), 0) ||
      (Number(ctx.state?.metas?.horasDiarias) || 0) * 7;
    const plannedWeeklyMinutes = Math.round(plannedWeeklyHours * 60);

    const reviewSessionMinutes = (ctx.state?.studySessions || [])
      .filter(s => s?.type === 'review' && s.date && s.date >= weekStart && s.date <= weekEnd)
      .reduce((sum, s) => sum + Math.round((Number(s.durationSeconds) || 0) / 60), 0);
    const dueReviewMinutes =
      (ctx.state?.reviewAgenda || []).filter(
        r => r?.status !== 'Concluído' && r.date && r.date >= weekStart && r.date <= weekEnd
      ).length * MINUTES_PER_REVIEW;

    const budgetPct = ctx.state?.metas?.orcamentoRevisaoPct ?? null;
    const budget = evaluateWeeklyReviewBudget({
      plannedWeeklyMinutes,
      reviewMinutesThisWeek: reviewSessionMinutes + dueReviewMinutes,
      budgetPct,
    });
    const batches = buildMixedReviewBatches({
      reviewAgenda: ctx.state?.reviewAgenda || [],
      subjects: ctx.state?.subjects || [],
      blueprintSubjects: ctx.state?.examBlueprint?.subjects || [],
      today,
      entitySubjectId,
      getTopicName,
    });

    mountPreact(
      h(MixedReviewBudgetPanel, {
        batches,
        budget,
        orcamentoRevisaoPct: budgetPct,
        onChangeBudgetPct: value => {
          const parsed = value === '' ? null : Number(value);
          if (ctx.updateGoal) {
            ctx.updateGoal('orcamentoRevisaoPct', parsed);
          } else if (ctx.state?.metas) {
            ctx.state.metas.orcamentoRevisaoPct = parsed;
          }
          persistAndRender();
        },
        onOpenBatch: batch => {
          activeMixedBatch = batch;
          renderMixedReviewBatchSheet();
        },
      }),
      mount
    );
  }

  function renderReviewRatingSheet() {
    const doc = getDoc();
    const mount = getRealMount(doc, 'reviewRatingMount');
    if (!mount) return;
    mountPreact(
      h(ReviewRatingSheet, {
        open: reviewRatingOpen,
        topicLabel: reviewRatingTopicLabel,
        restoreFocusOnClose: reviewRatingRestoreFocus,
        accuracyTarget: reviewRatingTarget,
        onRate: (rating: ReviewRatingKey, practice: ReviewPractice | null) =>
          rateCompletedReview(rating, practice),
        onCancel: () => closeReviewRating({ restoreFocus: true }),
      }),
      mount
    );
  }

  function renderAgendaSubjectFilter() {
    const doc = getDoc();
    const mount = getRealMount(doc, 'agendaFilterSubjectMount');
    if (!mount) return;
    mountPreact(
      h(SubjectCombobox, {
        id: 'agendaFilterSubject',
        label: 'Filtrar revisões por disciplina',
        hideLabel: true,
        placeholder: 'Todas as disciplinas',
        options: agendaSubjectOptions,
        value: selectedAgendaSubjectId,
        onChange: (nextSubjectId: string) => {
          selectedAgendaSubjectId = nextSubjectId;
          renderAgendaSubjectFilter();
          resetAgendaPages();
          renderAgenda();
          const input = doc?.getElementById('agendaFilterSubject') as HTMLInputElement | null;
          input?.dispatchEvent?.(
            new CustomEvent('change', { bubbles: true, detail: { value: nextSubjectId } })
          );
        },
      }),
      mount
    );
  }

  function toLocalDateString(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function addDays(iso: string, days: number): string {
    const d = parseLocalDate(iso);
    if (!d) return '';
    d.setDate(d.getDate() + Number(days || 0));
    return toLocalDateString(d);
  }

  function getFilters() {
    if (ctx.filters) return ctx.filters;
    const doc = getDoc();
    if (!doc) return { subjectId: '', status: '', month: '', type: '' };
    const subjectId = getRealMount(doc, 'agendaFilterSubjectMount')
      ? selectedAgendaSubjectId
      : (doc.getElementById('agendaFilterSubject') as HTMLSelectElement)?.value || '';
    const status = (doc.getElementById('agendaFilterStatus') as HTMLSelectElement)?.value || '';
    const month = (doc.getElementById('agendaFilterMes') as HTMLSelectElement)?.value || '';
    const type = (doc.getElementById('agendaFilterTipo') as HTMLSelectElement)?.value || '';
    return { subjectId, status, month, type };
  }

  function getFilteredAndSortedReviews(): ReviewItem[] {
    const today = todayISO();
    const { subjectId, status, month, type } = getFilters();

    return (ctx.state.reviewAgenda || [])
      .filter(a => !subjectId || entitySubjectId(a) === subjectId)
      .filter(a =>
        !status
          ? true
          : status === 'Atrasadas'
            ? Boolean(a.date && a.date < today && a.status !== 'Concluído')
            : a.status === status
      )
      .filter(a => !month || monthKey(a.date) === month)
      .filter(a => !type || a.tipo === type)
      .sort((a, b) => {
        const dateCompare = (a.date || '').localeCompare(b.date || '');
        if (dateCompare !== 0) return dateCompare;
        const wA =
          (difficultyWeightMap as Record<string, number>)[
            getTopicDifficulty(a.topicId || a.topicRef)
          ] || 2;
        const wB =
          (difficultyWeightMap as Record<string, number>)[
            getTopicDifficulty(b.topicId || b.topicRef)
          ] || 2;
        return wB - wA;
      });
  }

  function getGroupedReviews(rows: ReviewItem[]) {
    const today = todayISO();
    return {
      overdue: rows.filter(item => isOverdueItem(item, today)),
      today: rows.filter(item => isTodayItem(item, today)),
      upcoming: rows.filter(
        item => item.status !== 'Concluído' && (!item.date || item.date > today)
      ),
      completed: rows
        .filter(item => item.status === 'Concluído')
        .sort((a, b) =>
          String(b.completedAt || b.date || '').localeCompare(String(a.completedAt || a.date || ''))
        ),
    };
  }

  function agendaViewModel(item: Record<string, any>) {
    const topicId = item.topicId || item.topicRef;
    return createReviewViewModel(item, {
      subjectName: getSubjectName(entitySubjectId(item)),
      topicName: topicId ? getTopicName(topicId) : '',
      difficulty: getTopicDifficulty(topicId),
      formatDate: formatDatePt,
    });
  }

  function renderAgendaReadRow(item: ReviewItem): string {
    if (ctx.renderAgendaReadRow) return ctx.renderAgendaReadRow(item);
    return renderReviewRead({
      item,
      view: agendaViewModel(item),
      mobile: isMobileHistoryLayout(),
      escapeHtml,
      escapeAttr,
      daysPill: diasParaRevisaoPill(item.date, item.status),
      difficultyClass: DIFFICULTY_CLASS,
      statusClass: STATUS_CLASS,
      ratingLabel: (key: string) => (REVIEW_RATINGS as Record<string, any>)[key]?.label || key,
      today: todayISO(),
    });
  }

  function renderAgendaEditRow(item: ReviewItem): string {
    if (ctx.renderAgendaEditRow) return ctx.renderAgendaEditRow(item);
    const draft = agendaUiState.draft;
    const subjectId = entitySubjectId(draft!);
    if (!draft) return '';
    const subjectOpts = ctx.subjectsForSelection ? ctx.subjectsForSelection(subjectId) : [];
    return renderReviewEdit({
      item,
      draft,
      subjectOptions: subjectOpts
        .map(
          subject =>
            `<option value="${escapeAttr(subject.id)}" ${subject.id === subjectId ? 'selected' : ''}>${escapeHtml(subject.name)}</option>`
        )
        .join(''),
      topicName: draft.topicId ? getTopicName(draft.topicId) : draft.topic || '',
      typeOptions: TIPO_AGENDA_OPTIONS.map(
        option =>
          `<option value="${option}" ${option === draft.tipo ? 'selected' : ''}>${option}</option>`
      ).join(''),
      statusOptions: STATUS_OPTIONS.map(
        option =>
          `<option value="${option}" ${option === draft.status ? 'selected' : ''}>${option}</option>`
      ).join(''),
      escapeAttr,
    });
  }

  function renderHtml(): string {
    const rows = getFilteredAndSortedReviews();
    const groups = getGroupedReviews(rows);
    // Grava a página já limitada: concluir ou apagar o último item da última página cai na anterior.
    const clamp = (items: ReviewItem[], page: number) =>
      createProgressiveList({ items, mode: 'pages', page }).page;
    listViewState.agendaTodayPage = clamp(groups.today, listViewState.agendaTodayPage);
    listViewState.agendaOverduePage = clamp(groups.overdue, listViewState.agendaOverduePage);
    listViewState.agendaUpcomingPage = clamp(groups.upcoming, listViewState.agendaUpcomingPage);
    listViewState.agendaCompletedPage = clamp(groups.completed, listViewState.agendaCompletedPage);

    return render(
      h(ReviewsTable, {
        groups,
        totalCount: rows.length,
        editingId: agendaUiState.editingId,
        completedExpanded: agendaUiState.completedExpanded,
        todayPage: listViewState.agendaTodayPage,
        overduePage: listViewState.agendaOverduePage,
        upcomingPage: listViewState.agendaUpcomingPage,
        completedPage: listViewState.agendaCompletedPage,
        renderReadRow: renderAgendaReadRow,
        renderEditRow: renderAgendaEditRow,
        renderGroupHeader: ctx.renderGroupHeader || renderGroupHeader,
        renderFooter: ctx.renderCollectionFooter || renderCollectionFooter,
      })
    );
  }

  function renderAgenda() {
    const doc = getDoc();
    if (!doc) return;
    const body = doc.getElementById('agendaBody');
    if (!body) return;
    body.innerHTML = renderHtml();
    syncAgendaFilterToggle();
    const load = doc.getElementById('reviewLoad');
    if (load)
      load.innerHTML = renderReviewLoad(
        buildReviewLoad(getFilteredAndSortedReviews(), todayISO()),
        {
          formatDate: formatDatePt,
          overduePending: ctx.getOverduePendingCount?.() ?? null,
        }
      );
    renderMixedReviewBatchPanel();
    renderMixedReviewBatchSheet();
    renderRedistribution();
  }

  // C7: redistributing overdue reviews. The plan lives in memory until "Confirmar"; the last
  // applied moves stay available for "Desfazer" until the page is reloaded.
  let redistributionPreview: ReturnType<typeof buildReviewRedistribution> | null = null;
  let lastRedistribution: ReviewMove[] = [];

  function renderRedistribution() {
    const doc = getDoc();
    const container = doc?.getElementById('reviewRedistribution');
    if (!container) return;
    const today = todayISO();
    const overdue = (ctx.state.reviewAgenda || []).filter(
      (item: any) => item.status !== 'Concluído' && item.date && item.date < today
    ).length;
    const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
    const undo = lastRedistribution.length
      ? `<p class="review-redistribution__done" role="status">${plural(lastRedistribution.length, 'revisão redistribuída', 'revisões redistribuídas')}. <button type="button" class="btn ghost small" data-review-redistribute-undo>${renderIconSvg('arrow-back-up', { size: 14, className: 'icon-inline' })}Desfazer</button></p>`
      : '';
    if (!redistributionPreview) {
      container.innerHTML =
        undo +
        (overdue
          ? `<button type="button" class="btn tonal small" data-review-redistribute title="Só as revisões atrasadas são redistribuídas; as tarefas atrasadas ficam como estão.">${renderIconSvg('arrows-shuffle', { size: 14, className: 'icon-inline' })}Redistribuir ${plural(overdue, 'revisão atrasada', 'revisões atrasadas')}</button>`
          : '');
      return;
    }
    const plan = redistributionPreview;
    const body = !plan.hasCapacity
      ? '<p>Não há disponibilidade nos próximos 14 dias. Defina as horas por dia em Planejamento para redistribuir.</p>'
      : `<p>${plural(plan.moves.length, 'revisão vai', 'revisões vão')} para ${plural(plan.days.length, 'dia', 'dias')}, sem passar da capacidade de cada um (${MINUTES_PER_REVIEW} min por revisão).${plan.unplaced.length ? ` ${plural(plan.unplaced.length, 'revisão continua atrasada', 'revisões continuam atrasadas')}: não há vaga nos próximos 14 dias.` : ''}</p><ul class="review-redistribution__days">${plan.days.map(day => `<li><strong>${escapeHtml(formatDatePt(day.date))}</strong> +${day.after - day.before} · ${day.after} de ${day.capacity} revisões</li>`).join('')}</ul>`;
    container.innerHTML = `<section class="review-redistribution" aria-labelledby="reviewRedistributionTitle"><h3 id="reviewRedistributionTitle" tabindex="-1">Prévia da redistribuição</h3>${body}<p class="analytics-note">Nada foi alterado ainda. Dias sem estudo ficam de fora.</p><div class="action-group">${plan.moves.length ? '<button type="button" class="btn small" data-review-redistribute-confirm>Confirmar redistribuição</button>' : ''}<button type="button" class="btn ghost small" data-review-redistribute-cancel>Cancelar</button></div></section>`;
  }

  function previewRedistribution() {
    redistributionPreview = buildReviewRedistribution({
      reviews: ctx.state.reviewAgenda || [],
      today: todayISO(),
      hoursByDay: (ctx.state as any).metas?.horasPorDia || {},
    });
    renderRedistribution();
    (getDoc()?.getElementById('reviewRedistributionTitle') as HTMLElement | null)?.focus?.();
  }

  function confirmRedistribution() {
    if (!redistributionPreview) return;
    lastRedistribution = applyReviewMoves(
      ctx.state.reviewAgenda || [],
      redistributionPreview.moves
    );
    redistributionPreview = null;
    persistAndRender();
    showToast(
      `${lastRedistribution.length} ${lastRedistribution.length === 1 ? 'revisão redistribuída' : 'revisões redistribuídas'}.`
    );
  }

  function undoRedistribution() {
    const reverted = revertReviewMoves(ctx.state.reviewAgenda || [], lastRedistribution);
    lastRedistribution = [];
    persistAndRender();
    showToast(
      `${reverted.length} ${reverted.length === 1 ? 'revisão voltou' : 'revisões voltaram'} para a data anterior.`
    );
  }

  function renderAgendaFilters() {
    const doc = getDoc();
    if (!doc) return;
    const subjectMount = getRealMount(doc, 'agendaFilterSubjectMount');
    const sel = subjectMount
      ? null
      : (doc.getElementById('agendaFilterSubject') as HTMLSelectElement | null);
    const selMes = doc.getElementById('agendaFilterMes') as HTMLSelectElement | null;
    const selTipo = doc.getElementById('agendaFilterTipo') as HTMLSelectElement | null;
    if ((!subjectMount && !sel) || !selMes || !selTipo) return;

    if (subjectMount) {
      const options: ComboboxOption[] = [
        { value: '', label: 'Todas as disciplinas' },
        ...(ctx.state.subjects || []).map((s: any) => ({
          value: String(s.id),
          label: String(s.name || ''),
        })),
      ];
      agendaSubjectOptions = options;
      if (selectedAgendaSubjectId && !options.some(opt => opt.value === selectedAgendaSubjectId)) {
        selectedAgendaSubjectId = '';
      }
      renderAgendaSubjectFilter();
    } else if (sel) {
      const current = sel.value;
      sel.innerHTML =
        `<option value="">Todas as disciplinas</option>` +
        (ctx.state.subjects || [])
          .map((s: any) => `<option value="${escapeAttr(s.id)}">${escapeHtml(s.name)}</option>`)
          .join('');
      sel.value = current;
    }

    const currentMes = selMes.value;
    const meses = collectMonthKeys(ctx.state.reviewAgenda || []);
    selMes.innerHTML =
      `<option value="">Todos os meses</option>` +
      meses.map(k => `<option value="${k}">${monthLabel(k)}</option>`).join('');
    selMes.value = currentMes;

    const currentTipo = selTipo.value;
    selTipo.innerHTML =
      `<option value="">Todos os tipos</option>` +
      TIPO_AGENDA_OPTIONS.map(o => `<option value="${o}">${o}</option>`).join('');
    selTipo.value = currentTipo;

    syncAgendaFilterToggle();
  }

  // Os filtros ficam recolhidos; o botão diz quantos estão valendo.
  function syncAgendaFilterToggle() {
    const toggle = getDoc()?.querySelector('[aria-controls="agendaFilters"]');
    if (toggle) toggle.textContent = filterPanelLabel(countActiveFilters(getFilters()));
  }

  function toggleCompletedReviews() {
    agendaUiState.completedExpanded = !agendaUiState.completedExpanded;
    renderAgenda();
  }

  function addAgendaRow() {
    const activeSub = ctx.activeSubjects ? ctx.activeSubjects()[0]?.id : null;
    const item = ctx.reviewService
      ? ctx.reviewService.createManualReview({ subjectId: activeSub || null })
      : {
          id: uid('review'),
          subjectId: activeSub || null,
          topicId: null,
          date: todayISO(),
          tipo: 'Manual',
          status: 'Não iniciado',
        };
    agendaUiState.editingId = item.id;
    agendaUiState.editingIsNew = true;
    agendaUiState.draft = cloneRecord(item);
    renderAgenda();
    const body = getDoc()?.getElementById('agendaBody');
    const fold = body?.closest?.('details') as HTMLDetailsElement | null | undefined;
    if (fold) {
      fold.open = true;
      body!.querySelector?.('tr.row-editing')?.scrollIntoView?.({ block: 'center' });
    }
  }

  function editAgenda(id: string) {
    if (agendaUiState.editingIsNew && agendaUiState.editingId !== id) {
      ctx.state.reviewAgenda = (ctx.state.reviewAgenda || []).filter(
        item => item.id !== agendaUiState.editingId
      );
    }
    const item = (ctx.state.reviewAgenda || []).find(entry => entry.id === id);
    if (!item) return;
    agendaUiState.editingId = id;
    agendaUiState.editingIsNew = false;
    agendaUiState.draft = cloneRecord(item);
    renderAgenda();
  }

  function cancelAgendaEdit() {
    if (agendaUiState.editingIsNew) {
      ctx.state.reviewAgenda = (ctx.state.reviewAgenda || []).filter(
        item => item.id !== agendaUiState.editingId
      );
    }
    agendaUiState.editingId = null;
    agendaUiState.editingIsNew = false;
    agendaUiState.draft = null;
    renderAgenda();
  }

  function updateAgendaDraft(field: string, value: any) {
    const draft = agendaUiState.draft;
    if (!draft) return;
    draft[field] = value;
    if (
      field === 'subjectId' &&
      draft.topicId &&
      ctx.topicsForSelection &&
      !ctx.topicsForSelection(value, draft.topicId).some((t: any) => t.id === draft.topicId)
    ) {
      draft.topicId = null;
    }
  }

  function applyAgendaField(item: Record<string, any>, field: string, value: any) {
    const oldStatus = item.status;
    const oldValue = item[field];
    item[field] = value;
    if (field === 'date' && value !== oldValue) {
      item.manualDate = true;
      item.adaptive = false;
    }
    if (field === 'status' && value === 'Concluído' && oldStatus !== 'Concluído') {
      item.completedAt = nowISO();
      const topicId = item.topicId || item.topicRef || null;
      ctx.addHistoryEvent?.('review_completed', entitySubjectId(item), topicId, {
        reviewId: item.id,
        reviewType: item.tipo,
      });
      if (topicId) ctx.refreshTopicReviewStats?.(topicId);
    } else if (field === 'status' && value !== 'Concluído' && oldStatus === 'Concluído') {
      const topicId = item.topicId || item.topicRef || null;
      item.completedAt = null;
      ctx.addHistoryEvent?.('review_reopened', entitySubjectId(item), topicId, {
        reviewId: item.id,
        newStatus: value,
      });
      if (topicId) ctx.refreshTopicReviewStats?.(topicId);
    }
  }

  function saveAgendaEdit() {
    const draft = agendaUiState.draft;
    const item = (ctx.state.reviewAgenda || []).find(entry => entry.id === agendaUiState.editingId);
    if (!draft || !item) return cancelAgendaEdit();

    ['date', 'subjectId', 'topicId', 'topic', 'tipo', 'status'].forEach(field => {
      if ((item as Record<string, any>)[field] !== draft[field]) {
        applyAgendaField(item, field, draft[field]);
      }
    });
    agendaUiState.editingId = null;
    agendaUiState.editingIsNew = false;
    agendaUiState.draft = null;
    persistAndRender();
    showToast('Revisão atualizada.');
  }

  function deleteAgendaRow(id: string) {
    runUndoable('Revisão excluída.', () => {
      if (ctx.reviewService?.removeReview) {
        ctx.reviewService.removeReview(id);
      } else {
        ctx.state.reviewAgenda = (ctx.state.reviewAgenda || []).filter(item => item.id !== id);
      }
      agendaUiState.editingId = null;
      agendaUiState.editingIsNew = false;
      agendaUiState.draft = null;
    });
  }

  function updateAgenda(id: string, field: string, value: any) {
    const a = (ctx.state.reviewAgenda || []).find(x => x.id === id);
    if (!a) return;
    applyAgendaField(a, field, value);
    persistAndRender();
  }

  // SM-2 / Avaliação Adaptativa
  function adaptiveReviewSuggestion(topicId: string, baseDays: number, baseDate: string) {
    const found = ctx.getTopicById ? ctx.getTopicById(topicId) : null;
    const diagnosis =
      found && ctx.diagnoseTopic ? ctx.diagnoseTopic(found.subject.id, topicId) : null;
    const result = calculateAdaptiveInterval({
      baseDays,
      accuracy: diagnosis?.performance?.accuracy,
      volume: diagnosis?.performance?.resolved || 0,
      target: ctx.subjectAccuracyTarget ? ctx.subjectAccuracyTarget(found?.subject.id) : 80,
      trendKey: diagnosis?.trend?.key,
      dominantErrorKey: diagnosis?.dominantError?.key,
      reviews: Number(found?.topic?.reviewCount) || 0,
    });
    return { ...result, date: addDays(baseDate, result.days) };
  }

  function resetAdaptiveReviewDate(id: string) {
    const repo = ctx.reviewAgendaRepo;
    const review = repo?.findById?.(id) || (ctx.state.reviewAgenda || []).find(x => x.id === id);
    if (!review || !review.topicId) return;
    const found = ctx.getTopicById ? ctx.getTopicById(review.topicId) : null;
    const baseDate = found?.topic?.completedAt || todayISO();
    const suggestion = adaptiveReviewSuggestion(
      review.topicId,
      review.baseIntervalDays || reviewBaseDaysFromType(review.tipo),
      baseDate
    );
    ctx.reviewService?.restoreAdaptiveSchedule(id, suggestion);
    persistAndRender();
  }

  function gerarAgendaAutomatica() {
    const concluidos = ctx.activeTopics
      ? ctx.activeTopics().filter((t: any) => t.status === 'Concluído' && t.completedAt)
      : [];
    if (concluidos.length === 0) {
      showToast(
        'Nenhum tópico concluído com data registrada ainda. Marque tópicos como "Concluído" na aba Disciplinas primeiro.'
      );
      return;
    }
    let adicionados = 0;
    concluidos.forEach((t: any) => {
      const intervalos =
        (t.difficulty && (DIFFICULTY_INTERVALS as Record<string, any>)[t.difficulty]) ||
        AGENDA_INTERVALS;
      intervalos.forEach((intervalo: any) => {
        const jaExiste = (ctx.state.reviewAgenda || []).some(
          a => (a.topicId || a.topicRef) === t.id && a.tipo === intervalo.tipo
        );
        if (!jaExiste) {
          const suggestion = adaptiveReviewSuggestion(t.id, intervalo.dias, t.completedAt);
          (ctx.state.reviewAgenda as any[]).push({
            id: uid('review'),
            subjectId: t.subjectId,
            topicId: t.id,
            date: suggestion.date,
            suggestedDate: suggestion.date,
            baseIntervalDays: intervalo.dias,
            adaptive: true,
            manualDate: false,
            adaptiveReason: suggestion.reason,
            tipo: intervalo.tipo,
            status: 'Não iniciado',
            createdAt: nowISO(),
            completedAt: null,
          });
          adicionados++;
        }
      });
    });
    const preExamDrafts = buildPreExamGeneralReviewItems({
      topics: concluidos,
      existingAgenda: ctx.state.reviewAgenda || [],
      examDate: (ctx.state as { examDate?: string | null }).examDate || null,
      today: todayISO(),
    });
    preExamDrafts.forEach(draft => {
      (ctx.state.reviewAgenda as any[]).push({
        id: uid('review'),
        ...draft,
        createdAt: nowISO(),
        completedAt: null,
      });
      adicionados++;
    });
    persistAndRender();
    if (adicionados > 0) {
      showToast(
        `${pluralize(adicionados, 'revisão', 'revisões')} ${adicionados === 1 ? 'adicionada' : 'adicionadas'} à agenda — tópicos difíceis ganham revisões mais próximas.`
      );
    } else {
      showToast('A agenda já está atualizada — nenhuma revisão nova para gerar.');
    }
  }

  function closeReviewRating({ restoreFocus = true }: { restoreFocus?: boolean } = {}) {
    pendingReviewRatingId = null;
    const doc = getDoc();
    if (getRealMount(doc, 'reviewRatingMount')) {
      reviewRatingRestoreFocus = restoreFocus;
      reviewRatingOpen = false;
      reviewRatingTopicLabel = '';
      renderReviewRatingSheet();
      reviewRatingOrigin = null;
      return;
    }
    const overlay = doc?.getElementById('reviewRatingOverlay');
    if (overlay) {
      overlay.classList?.remove('show');
      overlay.setAttribute?.('aria-hidden', 'true');
    }
    const origin = reviewRatingOrigin;
    if (restoreFocus && origin)
      queueMicrotask(() => {
        if (origin.isConnected) origin.focus();
      });
    reviewRatingOrigin = null;
  }

  function completeAgendaReview(id: string) {
    const repo = ctx.reviewAgendaRepo;
    const item = repo?.findById?.(id) || (ctx.state.reviewAgenda || []).find(x => x.id === id);
    if (!item || item.status === 'Concluído') return;

    if (!(item.topicId || item.topicRef)) {
      ctx.reviewService?.completeReview(id);
      persistAndRender();
      showToast('Revisão concluída.');
      return;
    }
    pendingReviewRatingId = id;
    const doc = getDoc();
    reviewRatingOrigin = doc?.activeElement || null;
    if (getRealMount(doc, 'reviewRatingMount')) {
      const topicId = item.topicId || item.topicRef;
      const subjectName = getSubjectName(entitySubjectId(item));
      const topicName = topicId ? getTopicName(topicId) : item.topic || '';
      reviewRatingTopicLabel = [subjectName, topicName].filter(Boolean).join(' — ');
      const subjectId = entitySubjectId(item);
      reviewRatingTarget = (subjectId && ctx.subjectAccuracyTarget?.(subjectId)) || 70;
      reviewRatingRestoreFocus = true;
      reviewRatingOpen = true;
      renderReviewRatingSheet();
      return;
    }
    const overlay = doc?.getElementById('reviewRatingOverlay');
    if (overlay) {
      overlay.classList?.add('show');
      overlay.removeAttribute?.('aria-hidden');
      overlay.querySelector?.('[data-review-rating="good"]')?.focus?.();
    }
  }

  function rateCompletedReview(rating: any, practice: ReviewPractice | null = null) {
    const ratingKey = String(rating || '');
    const ratingDef = (REVIEW_RATINGS as Record<string, any>)[ratingKey];
    if (!ratingDef) {
      return closeReviewRating({ restoreFocus: true });
    }
    const reviewItem = (ctx.state.reviewAgenda || []).find(x => x.id === pendingReviewRatingId);
    const result = ctx.reviewService?.rateReview(pendingReviewRatingId, ratingKey, {
      label: ratingDef.label,
    });
    if (!result) return closeReviewRating({ restoreFocus: true });
    const topicId = reviewItem?.topicId || reviewItem?.topicRef || null;
    if (practice && topicId && ctx.questionService) {
      ctx.questionService.create({
        date: todayISO(),
        subjectId: reviewItem ? entitySubjectId(reviewItem) : null,
        topicId,
        resolved: practice.resolved,
        correct: practice.correct,
        retry: practice.retry,
        recommendationId: null,
      });
    }
    closeReviewRating({ restoreFocus: false });
    persistAndRender();
    const list = getDoc()?.getElementById('agendaBody');
    if (list) {
      list.tabIndex = -1;
      queueMicrotask(() => list.focus());
    }
    showToast(
      `Revisão concluída${practice ? ` com ${practice.resolved} questões registradas` : ''}. Próxima em ${formatDatePt(result.adaptiveState?.nextReviewDate)}.`
    );
  }

  function bindEvents(doc?: any) {
    const d = doc || getDoc();
    if (!d) return;

    renderReviewRatingSheet();
    renderMixedReviewBatchSheet();
    renderAgendaSubjectFilter();

    createReviewsController({
      root: d,
      actions: {
        rate: rateCompletedReview,
        cancelRating: closeReviewRating,
        filtersChanged: () => {
          resetAgendaPages();
          renderAgenda();
        },
        createManual: addAgendaRow,
        generateAutomatic: gerarAgendaAutomatica,
      },
    }).register();
    d.addEventListener('click', (event: Event) => {
      const target = event.target as Element | null;
      if (target?.closest?.('[data-review-redistribute]')) previewRedistribution();
      else if (target?.closest?.('[data-review-redistribute-confirm]')) confirmRedistribution();
      else if (target?.closest?.('[data-review-redistribute-cancel]')) {
        redistributionPreview = null;
        renderRedistribution();
      } else if (target?.closest?.('[data-review-redistribute-undo]')) undoRedistribution();
    });
  }

  return {
    agendaUiState,
    getTopicDifficulty,
    getFilteredAndSortedReviews,
    getGroupedReviews,
    agendaViewModel,
    renderAgendaReadRow,
    renderAgendaEditRow,
    renderHtml,
    renderAgenda,
    renderAgendaFilters,
    toggleCompletedReviews,
    addAgendaRow,
    editAgenda,
    cancelAgendaEdit,
    updateAgendaDraft,
    applyAgendaField,
    saveAgendaEdit,
    deleteAgendaRow,
    updateAgenda,
    adaptiveReviewSuggestion,
    resetAdaptiveReviewDate,
    gerarAgendaAutomatica,
    completeAgendaReview,
    closeReviewRating,
    rateCompletedReview,
    bindEvents,
  };
}
