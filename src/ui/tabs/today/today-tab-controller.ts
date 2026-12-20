import { escapeHtml as coreEscapeHtml } from '../../../core/utils.js';
import { createClock } from '../../../core/clock.js';
import { h } from 'preact';
import { render } from 'preact-render-to-string';
import { mountPreact } from '../../preact-mount.js';
import { HtmlSlot } from '../../components/HtmlSlot.js';
import { TodayExecutionSummary } from './TodayExecutionSummary.js';
import { TodayExecutionModeSwitch, type ExecutionMode } from './TodayExecutionModeSwitch.js';
import { TodayAgendaSections, type TodayAgendaSectionsProps } from './TodayAgendaSections.js';
import { TodayGoalsCard, type TodayGoalsCardProps } from './TodayGoalsCard.js';
import { TodayWeeklyRhythmCard, type WeeklyRhythmDay } from './TodayWeeklyRhythmCard.js';
import { TodayPlanEmptyState, TodayPlannedSimulationsList } from './TodayPlanAndSimulations.js';
import { subjectColorOf } from '../../../domain/subjects/subject-color.js';
import {
  buildTodayViewModel,
  canGenerateAutomaticTodayPlan,
} from '../../../application/planning/build-today-view-model.js';
import { buildNextBestAction } from '../../../application/diagnostics/build-next-best-action.js';
import { statePlanScopeTags } from '../../../domain/exams/exam-scope.js';
import { createDailyExecutionController } from '../../controllers/daily-execution-controller.js';
import { renderDailyExecution } from '../../renderers/daily-execution-renderer.js';
import { capturePlanPriority } from '../../../domain/planning/plan-priority-snapshot.js';
import { renderIconSvg } from '../../primitives/icon.js';
import { pickPlanAchievementMark } from '../../../application/achievements/achievement-progress-note.js';
import { parseLocalDate } from '../../../core/date-utils.js';
import { initialGoalSuggestions } from '../../../domain/goals/initial-goal-guidance.js';
import { buildUnifiedCalendarItems } from '../../../application/calendar/build-unified-reviews.js';
import { selectPlannedSimulationsForTodayView } from '../../../domain/calendar/calendar-projection.js';
import { createTodayJournalController } from './today-journal-controller.js';
import { createTodayAssistantController } from './today-assistant-controller.js';
import { createTodayBannersController } from './today-banners-controller.js';
import { createDailyFocusController } from '../../controllers/preferences-controller.js';
import { WEEKLY_PLAN_ITEM_REASON } from '../../../application/planning/distribute-study-plan.js';

const PRIORITY_TIER_EMOJI: Record<string, string> = {
  Alta: 'alert-circle',
  Média: 'alert-triangle',
  Baixa: 'circle-check',
};

export interface TodayTabControllerContext {
  formatPlanMinutes: (mins: number) => string;
  formatDatePt: (date: string) => string;
  formatDuration?: (seconds: number) => string;
  formatHoras?: (hours: number) => string;
  onDismissFirstSteps?: () => void;
  onRestoreFirstSteps?: () => void;
  onStartTour?: () => void;
  onExecuteFirstStepsMission?: (action: string) => void;
  onRegisterSimulationResult?: (item: any) => void;
  document?: Document | any;
  getState?: () => any;
  getUiState?: () => any;
  isDemoMode?: () => boolean;
  todayISO?: () => string;
  nowISO?: () => string;
  uid?: (prefix?: string) => string;
  escapeHtml?: (s: string) => string;
  escapeAttr?: (s: string) => string;
  scheduleSave?: () => void;
  showToast?: (msg: string) => void;
  activateTab?: (tab: string) => void;
  getSubjectName?: (id: string) => string;
  getTopicName?: (id: string) => string;
  motivoPrioridade?: (item: any) => string;
  freezePlanExecution?: (item: any, ctx: any) => void;
  metaHoursToday?: () => number;
  hasStartedStudyTimer?: () => boolean;
  openStudyTimerFocus?: () => void;
  startPlannedActivity?: (
    planItemId: string,
    opts?: { targetMinutes?: number | null; warmup?: boolean }
  ) => void;
  openGuidedOnboarding?: (opts?: any) => void;
  guidedTourController?: { start: () => void };
  whatIfController?: { open: () => void };
  latestStudyPlan?: () => any;
  weeklyStrategyCapacity?: () => number;
  computeStudyPriorities?: () => any[];
  getCurrentStudyRecommendations?: () => any[];
  /** Ids de tópico na ordem da fila do Diagnóstico; a sugestão é o primeiro dela. */
  diagnosisQueue?: () => string[];
  refreshStudyRecommendationItems?: (opts?: any) => any;
  renderOverviewDecisionArea?: () => void;
  uniqueTopicsCompletedBetween?: (start: string, end: string) => number;
  getRevisoesUnificadas?: () => any[];
  segundosEstudadosHoje?: () => number;
  diasParaRevisao?: (date: string) => number | null;
  startOfWeek?: (iso: string) => string;
  /** Conquistas avaliadas, para marcar a atividade do plano que completa uma. */
  getAchievements?: () => any[];
  /** Hoje já conta na sequência de dias (mesma regra da sequência). */
  hasActivityToday?: () => boolean;
  onOpenRecoveryMission?: () => void;
  onRecalibrateWeek?: () => void;
  intelligenceCandidates?: () => any[];
  startGuidedTimerSession?: (opts: any) => boolean;
  createManualReview?: (payload: any) => any;
  calculateStudyPlanPreview?: () => void;
  openWeeklyClose?: () => void;
  addDays?: (iso: string, days: number) => string;
  showConfirm?: (message: string, onConfirm: () => void, onCancel?: () => void, opts?: any) => void;
  persistAndRender?: () => void;
  createSafetyBackup?: () => Promise<unknown> | unknown;
}

export function createTodayTabController(ctx: TodayTabControllerContext) {
  const {
    formatPlanMinutes,
    formatDatePt,
    formatDuration = (s: number) => `${Math.floor(s / 60)}m`,
    formatHoras = (h: number) => `${h}h`,
    document: doc = typeof document !== 'undefined' ? document : (null as any),
    getState = () => ({}),
    todayISO = createClock().today,
    nowISO = () => new Date().toISOString(),
    uid = (p = 'id') => `${p}_${Date.now()}`,
    escapeHtml = coreEscapeHtml,
    escapeAttr = coreEscapeHtml,
    scheduleSave = () => {},
    showToast: _showToast = () => {},
    activateTab: _activateTab = () => {},
    getSubjectName = () => '',
    getTopicName = () => '',
    motivoPrioridade = () => '',
    freezePlanExecution = () => {},
    metaHoursToday = () => 0,
    hasStartedStudyTimer = () => false,
    openStudyTimerFocus = () => {},
    startPlannedActivity = () => {},
    openGuidedOnboarding: _openGuidedOnboarding = () => {},
    guidedTourController: _guidedTourController,
    whatIfController,
    latestStudyPlan = () => null,
    weeklyStrategyCapacity = () => 0,
    computeStudyPriorities = () => [],
    getCurrentStudyRecommendations = () => [],
    refreshStudyRecommendationItems = () => ({ availableMinutes: 0 }),
    renderOverviewDecisionArea: _renderOverviewDecisionArea = () => {},
    uniqueTopicsCompletedBetween = () => 0,
    getRevisoesUnificadas = () => [],
    segundosEstudadosHoje = () => 0,
    startOfWeek = (iso: string) => iso,
    getAchievements = () => [],
    hasActivityToday = () => false,
  } = ctx;

  const journal = createTodayJournalController({
    doc,
    getState,
    todayISO,
    nowISO,
    uid,
    scheduleSave,
    showToast: _showToast,
    formatDatePt,
    addDays: ctx.addDays,
    showConfirm: ctx.showConfirm,
    createManualReview: ctx.createManualReview,
    persistAndRender: ctx.persistAndRender,
    renderAssistantBar: () => assistant.render(),
  });

  const {
    renderFirstStepsMissionHtml,
    mountFirstStepsMission,
    isFirstStepsDismissed,
    dismissFirstSteps,
    restoreFirstSteps,
    renderFirstStepsMissionCard,
    renderFinalStretchBanner,
    renderRealWeekBannerHtml,
    mountRealWeekBanner,
    renderRealWeekBanner,
    isRealWeekBannerDismissed,
    dismissRealWeekBanner,
    restoreRealWeekBanner,
  } = createTodayBannersController(ctx);

  const assistant = createTodayAssistantController({
    ctx,
    journal,
    renderPlanoHoje: () => renderPlanoHoje(),
  });

  function createExecutionSummaryVNode(model: {
    availableMinutes: number;
    plannedMinutes: number;
    executedMinutes: number;
    date: string;
    progress: number | null;
    planCompletedMinutes?: number;
    planRemainingMinutes?: number;
    execution?: {
      needsPlanReview?: boolean;
      progress?: { completedActivities?: number; pendingActivities?: number } | null;
    } | null;
  }) {
    const plannedMinutesFormatted = formatPlanMinutes(model.plannedMinutes);
    const executedMinutesFormatted = formatPlanMinutes(model.executedMinutes);
    const dateFormatted = formatDatePt(model.date);

    return h(TodayExecutionSummary, {
      plannedMinutesFormatted,
      executedMinutesFormatted,
      dateFormatted,
      progressPercent: model.progress,
      availableMinutes: model.availableMinutes,
      plannedMinutes: model.plannedMinutes,
      executedMinutes: model.executedMinutes,
      planCompletedMinutes: model.planCompletedMinutes,
      planRemainingMinutes: model.planRemainingMinutes,
      needsPlanReview: Boolean(model.execution?.needsPlanReview),
      completedActivities: model.execution?.progress?.completedActivities,
      pendingActivities: model.execution?.progress?.pendingActivities,
    });
  }

  function renderExecutionSummaryHtml(model: {
    availableMinutes: number;
    plannedMinutes: number;
    executedMinutes: number;
    date: string;
    progress: number | null;
  }): string {
    return render(createExecutionSummaryVNode(model));
  }

  function mountExecutionSummary(
    container: Element,
    model: {
      availableMinutes: number;
      plannedMinutes: number;
      executedMinutes: number;
      date: string;
      progress: number | null;
    }
  ): void {
    mountPreact(createExecutionSummaryVNode(model), container);
  }

  function renderAgendaSectionsHtml(props: TodayAgendaSectionsProps): string {
    return render(h(TodayAgendaSections, props));
  }

  function mountAgendaSections(container: Element, props: TodayAgendaSectionsProps): void {
    mountPreact(h(TodayAgendaSections, props), container);
  }

  function renderTodayGoalsHtml(props: TodayGoalsCardProps): string {
    return render(h(TodayGoalsCard, props));
  }

  function mountTodayGoals(container: Element, props: TodayGoalsCardProps): void {
    mountPreact(h(TodayGoalsCard, props), container);
  }

  function renderWeeklyRhythmCard(): void {
    if (!doc) return;
    const slot = doc.getElementById('todayWeeklyRhythmSlot');
    if (!slot) return;
    const state = getState();
    const today = todayISO();
    const mondayISO = startOfWeek(today);
    const sessions = state.studySessions || [];
    const dayLabels = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

    let totalWeekMinutes = 0;
    let activeDaysCount = 0;

    const days: WeeklyRhythmDay[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(`${mondayISO}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() + i);
      const dateISO = d.toISOString().slice(0, 10);

      const dayStudiedSeconds = sessions
        .filter((s: any) => s.date === dateISO)
        .reduce((sum: number, s: any) => sum + (Number(s.durationSeconds) || 0), 0);
      const studiedMinutes = Math.round(dayStudiedSeconds / 60);

      if (studiedMinutes > 0) activeDaysCount++;
      totalWeekMinutes += studiedMinutes;

      days.push({
        dayName: dayLabels[i],
        dateISO,
        studiedMinutes,
        studiedFormatted: formatPlanMinutes(studiedMinutes),
        isToday: dateISO === today,
        isPast: dateISO < today,
      });
    }

    const dailyTargetMinutes = goalsUnset() ? 0 : Math.round(metaHoursToday() * 60);
    const dailyTargetFormatted = formatHoras(metaHoursToday());
    const totalWeekFormatted = formatPlanMinutes(totalWeekMinutes);

    mountPreact(
      h(TodayWeeklyRhythmCard, {
        days,
        dailyTargetMinutes,
        dailyTargetFormatted,
        totalWeekMinutes,
        totalWeekFormatted,
        activeDaysCount,
      }),
      slot
    );
  }

  function buildDailyStudyPlan(priorities: any[], availableMinutes: number) {
    let remaining = Math.max(0, Math.round(Number(availableMinutes) || 0));
    const items = [];
    for (const priority of (priorities || []).slice(0, 5)) {
      if (remaining < 15) break;
      const desired = Math.max(
        15,
        Math.min(60, Math.round(Number(priority.estimatedMinutes) || 30))
      );
      let minutes = Math.min(desired, remaining);
      if (remaining - minutes > 0 && remaining - minutes < 15) minutes = remaining;
      items.push({ ...priority, minutes });
      remaining -= minutes;
      if (remaining <= 0) break;
    }
    return {
      items,
      plannedMinutes: items.reduce((sum, item) => sum + item.minutes, 0),
      flexMinutes: remaining,
    };
  }

  function materializeDailyStudyPlan(priorities: any[], availableMinutes: number) {
    const calculated = buildDailyStudyPlan(priorities, availableMinutes);
    if (!calculated.items.length) return null;
    const createdAt = nowISO();
    const state = getState();
    const plan = {
      id: uid('plan'),
      date: todayISO(),
      availableMinutes,
      plannedMinutes: calculated.plannedMinutes,
      flexMinutes: calculated.flexMinutes,
      createdAt,
      updatedAt: createdAt,
      items: calculated.items.map((item, index) => ({
        id: uid('plan-item'),
        subjectId: item.subjectId || null,
        topicId: item.topicId || null,
        subjectName: item.subjectName || getSubjectName(item.subjectId),
        topicName: item.topicName || getTopicName(item.topicId),
        type: item.studyType || 'study',
        prioritySnapshot: capturePlanPriority(item, {
          capturedAt: createdAt,
          algorithmVersion: state.algorithmVersions?.recommendations || 1,
        }),
        plannedMinutes: item.minutes,
        executedSeconds: 0,
        status: 'planned',
        sessionIds: [] as any[],
        score: Number(item.score) || 0,
        tier: item.tier || 'Baixa',
        position: index + 1,
        statusIcon: item.diagnosis?.statusIcon || PRIORITY_TIER_EMOJI[item.tier] || 'bookmark',
        statusLabel: item.diagnosis?.status || 'Prioridade ' + (index + 1),
        reason: motivoPrioridade(item),
        action: item.recommendedAction || 'Estudar o tópico',
        recommendedQuestions: Number(item.recommendedQuestions) || 0,
        originalDate: todayISO(),
        currentDate: todayISO(),
        rescheduleCount: 0,
        skippedReason: null as any,
        recommendationId: null as any,
        createdAt,
      })),
    };
    plan.items.forEach(item =>
      freezePlanExecution(item, {
        date: plan.date,
        activeExamTags: state.examBlueprint?.activeExamTags || [],
        examProfileId: state.examFocusId ?? null,
        capturedAt: createdAt,
      })
    );
    state.dailyPlans = state.dailyPlans || [];
    state.dailyPlans.push(plan);
    scheduleSave();
    return plan;
  }

  function todayDailyStudyPlan() {
    const state = getState();
    return (state.dailyPlans || []).find((plan: any) => plan.date === todayISO()) || null;
  }

  const CLOSED_PLAN_STATUSES = ['completed', 'skipped', 'deferred', 'replaced', 'discarded'];

  /** 1ª atividade aberta do próximo dia com plano (ex.: hoje é folga e o plano começa amanhã). */
  function nextUpcomingPlanItem() {
    const today = todayISO();
    const isOpen = (item: Record<string, unknown>) =>
      !CLOSED_PLAN_STATUSES.includes(String(item.status));
    const plans: Array<{ date: string; items?: Array<Record<string, unknown>> }> =
      getState().dailyPlans || [];
    const plan = plans
      .filter(row => row.date > today && (row.items || []).some(isOpen))
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    const item = plan?.items?.find(isOpen);
    return plan && item ? { date: plan.date, item } : null;
  }

  /** Estuda hoje a próxima atividade do plano sem mexer na distribuição (sessão avulsa). */
  function startUpcomingActivityToday(): boolean {
    const next = nextUpcomingPlanItem();
    if (!next || !ctx.startGuidedTimerSession) return false;
    const { item } = next;
    return ctx.startGuidedTimerSession({
      subjectId: item.subjectId || null,
      topicId: item.topicId || null,
      type: item.type || 'study',
      targetMinutes: Number(item.plannedMinutes) || null,
    });
  }

  function upcomingDayLabel(date: string) {
    if (ctx.addDays?.(todayISO(), 1) === date) return 'amanhã';
    const weekday = new Date(`${date}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long' });
    return `na ${weekday}`.replace('na sábado', 'no sábado').replace('na domingo', 'no domingo');
  }

  function ensureTodayDailyStudyPlan(priorities: any[], availableMinutes: number) {
    return (
      todayDailyStudyPlan() ||
      (canGenerateAutomaticTodayPlan(getState(), latestStudyPlan())
        ? materializeDailyStudyPlan(priorities, availableMinutes)
        : null)
    );
  }

  function planItemStatusLabel(status: string) {
    return (
      (
        {
          planned: 'Planejada',
          in_progress: 'Em andamento',
          partial: 'Parcial',
          completed: 'Concluída',
          deferred: 'Adiada',
          replaced: 'Substituída',
          skipped: 'Ignorada',
        } as Record<string, string>
      )[status] || 'Planejada'
    );
  }

  function renderTodayExecutionSummary(model: any) {
    if (!doc) return;
    const container = doc.getElementById('todayExecutionSummary');
    if (!container) return;
    mountExecutionSummary(container, model);
  }

  const dailyExecutionController = createDailyExecutionController({
    getContext: () => {
      const state = getState();
      return {
        today: todayISO(),
        dailyPlans: state.dailyPlans || [],
        sessions: state.studySessions || [],
        subjects: state.subjects || [],
        activeExamTags: state.examBlueprint?.activeExamTags || [],
        planScopeTags: statePlanScopeTags(state),
        activePlan: latestStudyPlan(),
        availableMinutes: Math.round(metaHoursToday() * 60),
      };
    },
    getNextBestAction: () =>
      buildNextBestAction({
        recommendations: getCurrentStudyRecommendations(),
        queueOrder: ctx.diagnosisQueue?.() ?? null,
        activePlan: latestStudyPlan(),
        weeklyCapacityMinutes: weeklyStrategyCapacity(),
      }),
    onStart: startPlannedActivity,
    onResume: openStudyTimerFocus,
    getTimer: () => {
      const state = getState();
      return { active: hasStartedStudyTimer(), planItemId: state.activeTimer?.planItemId };
    },
  });

  function renderDailyExecutionCard() {
    if (!doc) return;
    const container = doc.getElementById('dailyExecutionDashboard');
    if (!container) return;
    const state = getState();
    const hasConfigured = Boolean(
      state.examDate ||
      (Array.isArray(state.subjects) && state.subjects.length > 0) ||
      (Array.isArray(state.studyPlans) && state.studyPlans.length > 0) ||
      (Array.isArray(state.studySessions) && state.studySessions.length > 0)
    );
    if (!hasConfigured) {
      mountPreact(null, container);
      container.hidden = true;
      return;
    }
    container.hidden = false;
    refreshStudyRecommendationItems({ recordHistory: false });
    mountPreact(
      h(HtmlSlot, {
        html: renderDailyExecution(dailyExecutionController.build(), {
          escapeHtml,
          formatMinutes: formatPlanMinutes,
        }),
      }),
      container
    );
  }

  function setExecutionMode(mode: ExecutionMode): void {
    const normalized: ExecutionMode = mode === 'sequence' ? 'sequence' : 'agenda';
    const state = getState();
    if (state) state.executionMode = normalized;
    scheduleSave();
    renderPlanoHoje();
  }

  function getDailyFocusController() {
    if (!doc) return null;
    const storage = typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null;
    // Depois do primeiro uso (há disciplinas), Hoje abre no Modo Foco; a escolha salva prevalece.
    const defaultOn = (getState()?.subjects || []).some(
      (subject: { archived?: boolean }) => !subject.archived
    );
    return createDailyFocusController({ document: doc, storage, defaultOn });
  }

  function applyDailyFocusVisibility(active: boolean): void {
    if (!doc) return;
    // CSS hides the secondary blocks (resumo, Atenção, metas, mais detalhes), so
    // re-renders that toggle `hidden` on them cannot bring them back while focus is on.
    const panel = doc.getElementById('panel-hoje');
    // Ao ligar o foco de novo, o que o aluno tinha chamado (o Diário) volta a ficar escondido.
    if (active && !panel?.hasAttribute('data-daily-focus-active')) {
      doc.getElementById('todayMoreDetails')?.removeAttribute('data-focus-reveal');
    }
    panel?.toggleAttribute('data-daily-focus-active', active);
    const focusNotice = doc.getElementById('todayFocusModeNotice');
    if (focusNotice) {
      focusNotice.hidden = !active;
    }
  }

  function renderExecutionModeSwitch(): void {
    if (!doc) return;
    const state = getState();
    const mode: ExecutionMode = state?.executionMode === 'agenda' ? 'agenda' : 'sequence';
    const focusCtrl = getDailyFocusController();
    const dailyFocusMode = focusCtrl ? focusCtrl.init() : false;
    applyDailyFocusVisibility(dailyFocusMode);
    const mount = doc.getElementById('todayExecutionModeMount') as Element | null;
    if (
      mount &&
      typeof globalThis.document !== 'undefined' &&
      mount.ownerDocument === globalThis.document
    ) {
      mountPreact(
        h(TodayExecutionModeSwitch, {
          value: mode,
          onChange: setExecutionMode,
          dailyFocusMode,
          onToggleDailyFocus: (next: boolean) => {
            focusCtrl?.set(next);
            applyDailyFocusVisibility(next);
            renderPlanoHoje();
          },
        }),
        mount
      );
      return;
    }
    const agendaBtn = doc.getElementById('executionAgendaBtn');
    const sequenceBtn = doc.getElementById('executionSequenceBtn');
    if (agendaBtn && sequenceBtn) {
      agendaBtn.setAttribute('aria-pressed', String(mode === 'agenda'));
      sequenceBtn.setAttribute('aria-pressed', String(mode === 'sequence'));
    }
  }

  function renderPlanoHoje() {
    if (!doc) return;
    renderExecutionModeSwitch();
    const container = doc.getElementById('planoHojeContent');
    if (!container) return;
    const state = getState();
    const priorities = computeStudyPriorities();
    const availableMinutes = Math.max(0, Math.round(metaHoursToday() * 60));
    const plan = ensureTodayDailyStudyPlan(priorities, availableMinutes);
    const todayModel = buildTodayViewModel({
      date: todayISO(),
      availableMinutes,
      plan,
      priorities,
      pastPlans: (state.dailyPlans || []).filter((row: any) => row.date >= startOfWeek(todayISO())),
      sessions: state.studySessions || [],
      subjects: state.subjects || [],
      activeExamTags: state.examBlueprint?.activeExamTags || [],
      planScopeTags: statePlanScopeTags(state),
      activePlan: latestStudyPlan(),
      nextBestAction: buildNextBestAction({
        recommendations: getCurrentStudyRecommendations(),
        queueOrder: ctx.diagnosisQueue?.() ?? null,
        activePlan: latestStudyPlan(),
        weeklyCapacityMinutes: weeklyStrategyCapacity(),
      }),
    });
    renderTodayExecutionSummary(todayModel);
    renderWeeklyRhythmCard();
    renderFirstStepsMissionCard();
    renderRealWeekBanner();
    assistant.render();
    journal.render();

    const upcoming = !plan && latestStudyPlan() ? nextUpcomingPlanItem() : null;
    if (upcoming) {
      mountPreact(
        h(TodayPlanEmptyState, {
          kind: 'upcoming',
          isRestDay: availableMinutes === 0,
          upcoming: {
            dayLabel: upcomingDayLabel(upcoming.date),
            minutes: Math.round(Number(upcoming.item.plannedMinutes) || 0),
            label: [upcoming.item.subjectName, upcoming.item.topicName].filter(Boolean).join(' — '),
          },
          onStartUpcoming: startUpcomingActivityToday,
        }),
        container
      );
      return;
    }
    if (!plan && priorities.length === 0) {
      mountPreact(
        h(TodayPlanEmptyState, {
          kind: 'no-content',
          hasSubjects: (state.subjects || []).length > 0,
        }),
        container
      );
      return;
    }
    if (!plan) {
      mountPreact(
        h(TodayPlanEmptyState, {
          kind: latestStudyPlan() ? 'no-today-items' : 'no-plan',
        }),
        container
      );
      return;
    }

    const reconciled = new Map(
      (todayModel.execution?.items || []).map((item: any) => [item.id, item])
    );
    const eligibleItems = plan.items
      .filter((item: any) => !['discarded'].includes(item.status))
      .map((item: any) =>
        reconciled.has(item.id)
          ? {
              ...item,
              ...reconciled.get(item.id),
              status:
                state.activeTimer?.planItemId === item.id && hasStartedStudyTimer()
                  ? 'in_progress'
                  : reconciled.get(item.id).status,
            }
          : item
      );
    const items =
      state.executionMode === 'sequence'
        ? [...eligibleItems].sort(
            (a: any, b: any) => (Number(b.score) || 0) - (Number(a.score) || 0)
          )
        : eligibleItems;

    const achievementMark = pickPlanAchievementMark(items, getAchievements(), {
      studiedToday: hasActivityToday(),
    });
    let primaryStartAssigned = false;
    const listaHtml = items
      .map((item: any) => {
        const progress =
          item.plannedMinutes > 0
            ? Math.min(100, Math.round((item.executedSeconds / (item.plannedMinutes * 60)) * 100))
            : 0;
        const hasTimer = hasStartedStudyTimer(),
          active = hasTimer && state.activeTimer?.planItemId === item.id,
          running = active && state.activeTimer?.isRunning;
        const canStart =
            !['completed', 'deferred', 'replaced', 'skipped'].includes(item.status) && !active,
          blocked = hasTimer && !active;
        const colorSlot = subjectColorOf(item, state.subjects || []);
        const statusIconName =
          item.status === 'completed'
            ? 'circle-check'
            : active
              ? 'player-play'
              : PRIORITY_TIER_EMOJI[item.tier] || 'clock';
        const statusIconClass =
          item.status === 'completed'
            ? 'text-green'
            : active
              ? 'text-brand dark:text-accent'
              : 'text-content-secondary';
        const isPrimaryStart = canStart && !blocked && !primaryStartAssigned;
        if (isPrimaryStart) primaryStartAssigned = true;
        const actionButton = active
          ? `<button type="button" class="btn small" data-delegated-click="openStudyTimerFocus()">${renderIconSvg('focus-2', { size: 13, className: 'icon-inline' })}Retomar sessão</button>`
          : canStart && !blocked
            ? `<button type="button" class="btn small ${isPrimaryStart ? 'tonal' : 'ghost'}" data-delegated-click="startPlannedActivity('${escapeAttr(item.id)}')">${renderIconSvg('player-play', { size: 13, className: 'icon-inline' })}${item.executedSeconds > 0 ? 'Continuar' : 'Iniciar'}</button>`
            : canStart && blocked
              ? '<button type="button" class="btn small" disabled title="Retome ou finalize a sessão em andamento antes de iniciar outra.">Finalize a sessão atual</button>'
              : '';
        return `
      <div class="plano-item ${active ? 'is-active' : ''} ${item.status === 'completed' ? 'is-completed' : ''}">
        <div class="plano-item-head flex items-center gap-2">
          <span class="inline-flex shrink-0 ${statusIconClass}">${renderIconSvg(statusIconName, { size: 13 })}</span>
          <span>${escapeHtml(item.statusLabel || planItemStatusLabel(item.status))}${Number.isFinite(Number(item.score)) ? ' · ' + Math.round(Number(item.score)) + '/100' : ''}</span>
        </div>
        <div class="plano-item-title flex items-start gap-2">
          <span class="subject-color-swatch subject-color-${colorSlot} shrink-0 mt-1" aria-hidden="true"></span>
          <span class="plano-item-title__text min-w-0 flex-1" title="${escapeAttr(item.topicName || getTopicName(item.topicId) || '')}">${escapeHtml(item.subjectName || getSubjectName(item.subjectId) || 'Disciplina')} — ${escapeHtml(item.topicName || getTopicName(item.topicId) || 'Tópico')}</span>
        </div>
        ${item.reason && item.reason !== WEEKLY_PLAN_ITEM_REASON ? `<div class="plano-item-reason">${escapeHtml(item.reason)}</div>` : ''}
        <div class="plano-item-reason">${[formatPlanMinutes(item.plannedMinutes), item.action && escapeHtml(item.action), item.recommendedQuestions && item.recommendedQuestions + ' questões'].filter(Boolean).join(' · ')}</div>
        ${achievementMark && achievementMark.itemId === item.id ? `<div class="plano-item-achievement" data-achievement-mark="${escapeAttr(achievementMark.achievementId)}">${renderIconSvg('award', { size: 13, className: 'icon-inline' })}<span>${escapeHtml(achievementMark.text)}</span></div>` : ''}
        <div class="plano-item-progress" title="${progress}% executado"><span style="width:${progress}%"></span></div>
        <div class="plano-item-actions">
          ${actionButton}
          <span class="plano-item-status">${[
            active
              ? running
                ? 'Sessão em andamento · cronômetro rodando'
                : 'Sessão em andamento · pausada'
              : item.status === 'planned' ||
                  planItemStatusLabel(item.status) ===
                    (item.statusLabel || planItemStatusLabel(item.status))
                ? ''
                : escapeHtml(planItemStatusLabel(item.status)),
            item.executedSeconds > 0 ? `${formatDuration(item.executedSeconds)} executado` : '',
          ]
            .filter(Boolean)
            .join(' · ')}</span>
        </div>
      </div>
    `;
      })
      .join('');

    const executedSeconds = plan.items.reduce(
      (sum: number, item: any) => sum + (Number(item.executedSeconds) || 0),
      0
    );
    const executionHint =
      (state.studySessions || []).length === 0
        ? `
      <div class="today-plan-hint text-xs text-content-secondary mb-3 p-3 rounded bg-surface-subtle border border-border-subtle flex items-center gap-2">
        <span class="text-brand dark:text-accent shrink-0 inline-flex">${renderIconSvg('bulb', { size: 15 })}</span>
        <span>Aperte <strong>Iniciar</strong> numa atividade para estudar com o cronômetro, ou registre o tempo depois de estudar.</span>
      </div>
    `
        : '';

    mountPreact(
      h(HtmlSlot, {
        html: `
      ${listaHtml}
      ${executionHint}
      <div class="plano-meta">
        <div class="plano-depois-item">${formatPlanMinutes(plan.plannedMinutes)} planejados${executedSeconds > 0 ? ` · ${formatDuration(executedSeconds)} executado` : ''}</div>
      </div>
    `,
      }),
      container
    );
  }

  // Sem nenhum registro e com as metas ainda nos valores iniciais, não há meta do usuário para mostrar.
  function goalsUnset(): boolean {
    const state = getState();
    const hasActivity =
      (state.studySessions || []).length > 0 ||
      (state.questoes || []).length > 0 ||
      (state.simulados || []).length > 0;
    return initialGoalSuggestions(state.metas, hasActivity).includes('questoesSemanal');
  }

  function renderMetasHoje() {
    if (!doc) return;
    const container = doc.getElementById('hojeMetas');
    if (!container) return;
    const state = getState();
    const today = todayISO();

    const topicosHoje = uniqueTopicsCompletedBetween(today, today);
    const metaTopicosHoje = Math.max(1, Math.round((state.metas?.semanal || 7) / 7));

    const questoesHoje = (state.questoes || [])
      .filter((q: any) => q.date === today)
      .reduce((sum: number, q: any) => sum + (Number(q.resolved) || 0), 0);
    const metaQuestoesHoje = Math.max(1, Math.round((state.metas?.questoesSemanal || 70) / 7));

    const revisoesHoje = getRevisoesUnificadas().filter((r: any) => r.date === today);
    const revisoesConcluidasHoje = revisoesHoje.filter((r: any) => r.status === 'Concluído').length;
    const paginasHoje = (state.studySessions || [])
      .filter((s: any) => s.date === today)
      .reduce((sum: number, s: any) => sum + (Number(s.pagesRead) || 0), 0);
    const tempoHoje = segundosEstudadosHoje();
    const metaTempo = metaHoursToday() * 3600;
    const pctTempo = metaTempo > 0 ? Math.round((tempoHoje / metaTempo) * 100) : 0;
    const todayDayOfWeek = parseLocalDate(today)?.getDay?.() ?? new Date().getDay();

    mountTodayGoals(container, {
      goalsUnset: goalsUnset(),
      topicosHoje,
      metaTopicosHoje,
      questoesHoje,
      metaQuestoesHoje,
      revisoesConcluidasHoje,
      totalRevisoesHoje: revisoesHoje.length,
      tempoHojeSegundos: tempoHoje,
      tempoHojeFormatado: formatDuration(tempoHoje),
      metaHorasHoje: metaHoursToday(),
      metaHorasFormatado: formatHoras(metaHoursToday()),
      pctTempo,
      todayDayOfWeek,
      paginasHoje,
    });
  }

  function renderSimuladosPlanejados() {
    if (!doc) return;
    const ul = doc.getElementById('hojeSimuladosPlanejados');
    if (!ul) return;
    const state = getState();
    const today = todayISO();
    const unified = buildUnifiedCalendarItems({
      calendar: state.calendar || [],
      reviewAgenda: state.reviewAgenda || [],
      simulados: state.simulados || [],
      today,
    });
    const planejados = selectPlannedSimulationsForTodayView(unified, today);

    mountPreact(
      h(TodayPlannedSimulationsList, {
        items: planejados.map(s => ({
          id: s.id,
          dateFormatted: formatDatePt(s.date),
          startTime: s.startTime,
          title: s.title || 'Simulado sem nome',
          isToday: s.date === today,
        })),
      }),
      ul
    );
  }

  function bindEvents() {
    if (!doc) return;
    renderExecutionModeSwitch();
    doc.addEventListener('click', (event: any) => {
      const start = (event.target as HTMLElement)?.closest?.<HTMLElement>('[data-daily-start]');
      if (start) {
        const result = dailyExecutionController.start(start.dataset.dailyStart!);
        if (result.state === 'unavailable') _showToast('A atividade mudou. Confira o plano atual.');
        if (result.state === 'blocked')
          _showToast('Finalize a sessão atual antes de iniciar outra.');
        renderDailyExecutionCard();
        _renderOverviewDecisionArea();
      }
      if ((event.target as HTMLElement)?.closest?.('[data-daily-resume]')) openStudyTimerFocus();
      if ((event.target as HTMLElement)?.closest?.('[data-open-what-if]')) whatIfController?.open();

      const simRegisterBtn = (event.target as HTMLElement)?.closest?.<HTMLElement>(
        '[data-today-sim-register]'
      );
      if (simRegisterBtn) {
        const simItemId = simRegisterBtn.dataset.todaySimRegister;
        const state = getState();
        const today = todayISO();
        const unified = buildUnifiedCalendarItems({
          calendar: state.calendar || [],
          reviewAgenda: state.reviewAgenda || [],
          simulados: state.simulados || [],
          today,
        });
        const item = selectPlannedSimulationsForTodayView(unified, today).find(
          s => s.id === simItemId
        );
        if (item && ctx.onRegisterSimulationResult) {
          ctx.onRegisterSimulationResult(item);
        } else {
          _activateTab('questoes');
        }
      }

      const firstStepsBtn = (event.target as HTMLElement)?.closest?.<HTMLElement>(
        '[data-first-steps-action]'
      );
      if (firstStepsBtn) {
        const action = firstStepsBtn.dataset.firstStepsAction;
        if (action === 'open-onboarding') {
          _openGuidedOnboarding();
        } else if (action === 'open-questions') {
          _activateTab('questoes');
          if (!(getState().questoes || []).length) {
            (doc.getElementById('addQuestaoRowBtn') as HTMLElement | null)?.click();
          }
        } else if (action === 'start-first-session' || action === 'start-quick-warmup') {
          const currentPlan = todayDailyStudyPlan();
          const firstItem = currentPlan?.items?.find(
            (it: any) => it.status !== 'completed' && it.status !== 'skipped'
          );
          if (firstItem) {
            const startResult = dailyExecutionController.start(firstItem.id);
            if (startResult.state === 'blocked') {
              _showToast('Finalize a sessão atual antes de iniciar outra.');
            }
            renderDailyExecutionCard();
            _renderOverviewDecisionArea();
          } else if (!startUpcomingActivityToday()) {
            _activateTab('hoje');
            doc.getElementById('study-timer')?.scrollIntoView({ behavior: 'smooth' });
          }
        }
      }
    });
  }

  return {
    renderExecutionSummaryHtml,
    mountExecutionSummary,
    renderAgendaSectionsHtml,
    mountAgendaSections,
    renderTodayGoalsHtml,
    mountTodayGoals,
    renderFirstStepsMissionHtml,
    mountFirstStepsMission,
    buildDailyStudyPlan,
    materializeDailyStudyPlan,
    startUpcomingActivityToday,
    todayDailyStudyPlan,
    ensureTodayDailyStudyPlan,
    planItemStatusLabel,
    renderTodayExecutionSummary,
    isFirstStepsDismissed,
    dismissFirstSteps,
    restoreFirstSteps,
    renderFirstStepsMissionCard,
    renderFinalStretchBanner,
    renderRealWeekBannerHtml,
    mountRealWeekBanner,
    renderRealWeekBanner,
    isRealWeekBannerDismissed,
    dismissRealWeekBanner,
    restoreRealWeekBanner,
    dailyExecutionController,
    renderDailyExecutionCard,
    renderPlanoHoje,
    renderMetasHoje,
    renderWeeklyRhythmCard,
    renderSimuladosPlanejados,
    renderStudyAssistantBar: assistant.render,
    openAssistantPanel: assistant.open,
    bindEvents,
  };
}
