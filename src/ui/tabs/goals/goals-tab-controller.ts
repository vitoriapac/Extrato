import type { AppState, ExamBlueprintSubject, Metas, Topic } from '../../../core/types.js';
import { h } from 'preact';
import { HtmlSlot } from '../../components/HtmlSlot.js';
import { decorateAdvancedReveals, openCycleConfig, revealAdvanced } from '../../essential-mode.js';
import { buildStudyCycleCopilotHint } from '../../../application/copilot/study-copilot-service.js';
import { isCapacityInformed } from '../../../application/goals/capacity-informed.js';
import { StudyCycleCenterCard } from '../../components/StudyCycleCenterCard.js';
import type { CycleDraftState } from '../../components/TodayStudyAssistantBar.js';
import {
  applyStudyCycleVersion,
  buildStudyCyclePreview,
  computeDefaultCycleWeights,
  computeStudyCycleLapSummary,
  reorderStudyCycleBlocks,
  setStudyCycleStatus,
  type StudyCycleMode,
  type StudyCycleQueue,
} from '../../../domain/planning/study-cycle-engine.js';
import {
  buildHandoffBlocks,
  encodeSharedCycle,
  pendingSubjectId,
  SHARED_CYCLE_PARAM,
  type CycleHandoff,
} from '../../../domain/tools/cycle-handoff.js';
import {
  buildHoursByDayFromHandoff,
  type HoursHandoff,
} from '../../../domain/tools/hours-handoff.js';
import type {
  ExamWeightHandoff,
  QuestionGoalHandoff,
  Sm2Handoff,
} from '../../../domain/tools/tool-handoffs.js';
import { render } from 'preact-render-to-string';
import { mountPreact } from '../../preact-mount.js';
import { SelectOptionsList } from '../../primitives/select-field.js';
import { GoalsPaceEstimateCard, SubjectGoalsList } from './GoalsTabWidgets.js';
import { WeeklyAvailabilityGrid } from './WeeklyAvailabilityGrid.js';
import { PlanExecutionCard } from './PlanExecutionCard.js';
import { buildWeeklyAvailability as defaultBuildWeeklyAvailability } from '../../../application/goals/weekly-availability.js';
import { buildPlanExecution as defaultBuildPlanExecution } from '../../../application/goals/build-plan-execution.js';
import { renderPlanExecution as defaultRenderPlanExecutionView } from '../../renderers/plan-execution-renderer.js';
import { buildStudyDistribution as defaultBuildStudyDistribution } from '../../../application/goals/build-study-distribution.js';
import { renderStudyDistribution as defaultRenderStudyDistribution } from '../../renderers/study-distribution-renderer.js';
import { buildPlanImpactAlignment as defaultBuildPlanImpactAlignment } from '../../../application/goals/build-plan-impact-alignment.js';
import { renderPlanImpactAlignment as defaultRenderPlanImpactAlignment } from '../../renderers/plan-impact-alignment-renderer.js';
import { buildTopicExamProfile as defaultBuildTopicExamProfile } from '../../../application/exam-intelligence/build-topic-exam-profile.js';
import { resolveValidatedExamImpact as defaultResolveValidatedExamImpact } from '../../../domain/exam-intelligence/validated-impact.js';
import { buildResultGoalsViewModel as defaultBuildResultGoalsViewModel } from '../../../application/goals/build-result-goals-view-model.js';
import { renderGoals as defaultRenderGoals } from '../../renderers/goals-renderer.js';
import { initialGoalSuggestions as defaultInitialGoalSuggestions } from '../../../domain/goals/initial-goal-guidance.js';
import { buildPeriodComparisonViewModel as defaultBuildPeriodComparisonViewModel } from '../../../application/analytics/build-period-comparison-view-model.js';
import { renderPeriodComparisonDetail as defaultRenderPeriodComparisonDetail } from '../../renderers/period-comparison-detail-renderer.js';
import { countStudyDaysThisWeek } from '../../../application/performance/study-day-count.js';
import { renderRhythmBurnup } from '../../renderers/rhythm-burnup-renderer.js';
import { buildRhythmGoalWarning } from '../../../application/goals/rhythm-goal-warning.js';
import { statePlanScopeTags } from '../../../domain/exams/exam-scope.js';

const DEFAULT_WEEKDAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;

export interface GoalsTabControllerContext {
  state?: AppState;
  getState?: () => AppState;
  document?: Document | any;
  parseLocalDate: (iso: string) => any;
  todayISO: () => string;
  buildWeeklyAvailability?: (hoursByDay: any) => any;
  formatPlanMinutes: (mins: number) => string;
  formatDecimal?: (val: number) => string;
  metaHoursToday: () => number;
  metaHoursForDate: (date: string) => number | string;
  addDays: (iso: string, days: number) => string;
  startOfWeek: (iso: string) => string;
  isSameWeek?: (dateStr: string, refDateStr?: string) => boolean;
  isSameMonth?: (dateStr: string, refDateStr?: string) => boolean;
  WEEKDAY_LABELS?: readonly string[];
  buildPlanExecution?: (opts: any) => any;
  buildStudyDistribution?: (opts: any) => any;
  buildPlanImpactAlignment?: (opts: any) => any;
  examScopedTopics?: () => any[];
  resolveValidatedExamImpact?: (profile: any) => { value: any };
  buildTopicExamProfile?: (opts: any) => any;
  renderPlanExecutionView?: (model: any, opts: any) => string;
  renderStudyDistribution?: (distribution: any, opts: any) => string;
  renderPlanImpactAlignment?: (alignment: any, opts: any) => string;
  formatDatePt?: (date: string) => string;
  escapeHtml?: (text: string) => string;
  escapeAttr?: (text: string) => string;
  entitySubjectId?: (item: { subjectId?: string | null } | null | undefined) => string | null;
  buildResultGoalsViewModel?: (opts: any) => any;
  renderGoals?: (model: any, opts: any) => string;
  initialGoalSuggestions?: (metas: any, hasActivity: boolean) => any;
  weeklyStrategyCapacity?: () => number;
  activeSubjects?: () => Array<any>;
  getSubjectName?: (id: string) => string;
  buildPeriodComparisonViewModel?: (opts: any) => any;
  renderPeriodComparisonDetail?: (model: any, opts: any) => string;
  localDateFromTimestamp?: (ts: string) => string;
  somarQuestoesDisciplinaNaSemana?: (subjectId: string | null) => number;
  contarTopicosConcluidosNoPeriodo?: (predicate: (d: string) => boolean) => number;
  somarQuestoesNaSemana?: () => number;
  contarSimuladosNaSemana?: () => number;
  recentPerformance?: () => any;
  addMetaDisciplina?: (subjectId: string, rawMeta: string) => void;
  computeRitmo?: () => any;
  scheduleSave?: () => void;
  persistAndRender?: () => void;
  showToast?: (msg: string) => void;
  nowISO?: () => string;
  activateTab?: (tab: string) => void;
  intelligenceCandidates?: () => any[];
  renderPlanoHoje?: () => void;
  /** Cria uma disciplina e devolve-a (usado ao confirmar ciclo vindo do gerador público). */
  createSubject?: (name: string) => { id: string } | null;
}

export function createGoalsTabController(ctx: GoalsTabControllerContext) {
  const resolveState = (): AppState => (ctx.getState ? ctx.getState() : ctx.state!);
  const buildWeeklyAvailability = ctx.buildWeeklyAvailability || defaultBuildWeeklyAvailability;
  const WEEKDAY_LABELS = ctx.WEEKDAY_LABELS || DEFAULT_WEEKDAY_LABELS;
  const buildPlanExecution = ctx.buildPlanExecution || defaultBuildPlanExecution;
  const renderPlanExecutionView = ctx.renderPlanExecutionView || defaultRenderPlanExecutionView;
  const buildStudyDistribution = ctx.buildStudyDistribution || defaultBuildStudyDistribution;
  const renderStudyDistribution = ctx.renderStudyDistribution || defaultRenderStudyDistribution;
  const buildPlanImpactAlignment = ctx.buildPlanImpactAlignment || defaultBuildPlanImpactAlignment;
  const renderPlanImpactAlignment =
    ctx.renderPlanImpactAlignment || defaultRenderPlanImpactAlignment;
  const buildTopicExamProfile = ctx.buildTopicExamProfile || defaultBuildTopicExamProfile;
  const resolveValidatedExamImpact =
    ctx.resolveValidatedExamImpact || defaultResolveValidatedExamImpact;
  const buildResultGoalsViewModel =
    ctx.buildResultGoalsViewModel || defaultBuildResultGoalsViewModel;
  const renderGoals = ctx.renderGoals || defaultRenderGoals;
  const initialGoalSuggestions = ctx.initialGoalSuggestions || defaultInitialGoalSuggestions;
  const buildPeriodComparisonViewModel =
    ctx.buildPeriodComparisonViewModel || defaultBuildPeriodComparisonViewModel;
  const renderPeriodComparisonDetail =
    ctx.renderPeriodComparisonDetail || defaultRenderPeriodComparisonDetail;

  let hoursToolDraft: HoursHandoff | null = null;
  let questionGoalToolDraft: QuestionGoalHandoff | null = null;
  let examWeightsToolDraft: ExamWeightHandoff | null = null;

  function applyHoursToolDraft(): void {
    if (!hoursToolDraft) return;
    const state = resolveState();
    state.metas = state.metas || ({} as Metas);
    state.metas.horasPorDia = buildHoursByDayFromHandoff(hoursToolDraft);
    if (hoursToolDraft.examDate) {
      state.examDate = hoursToolDraft.examDate;
      if (state.examBlueprint && typeof state.examBlueprint === 'object') {
        state.examBlueprint.examDate = hoursToolDraft.examDate;
      }
    }
    hoursToolDraft = null;
    ctx.persistAndRender?.();
    ctx.showToast?.('Disponibilidade semanal e data da prova aplicadas ao seu plano.');
  }

  function discardHoursToolDraft(): void {
    hoursToolDraft = null;
    renderWeeklyHoursGoalsSection();
  }

  function applyQuestionGoalToolDraft(): void {
    if (!questionGoalToolDraft) return;
    const state = resolveState();
    state.metas = state.metas || ({} as Metas);
    state.metas.questoesSemanal = questionGoalToolDraft.questionsPerWeek;
    questionGoalToolDraft = null;
    ctx.persistAndRender?.();
    ctx.showToast?.(`Meta de ${state.metas.questoesSemanal} questões/semana aplicada ao plano.`);
  }

  function discardQuestionGoalToolDraft(): void {
    questionGoalToolDraft = null;
    renderWeeklyHoursGoalsSection();
  }

  function applyExamWeightsToolDraft(): void {
    if (!examWeightsToolDraft) return;
    const state = resolveState();
    state.subjects = Array.isArray(state.subjects) ? state.subjects : [];
    state.examBlueprint = state.examBlueprint || {
      examDate: state.examDate || null,
      targetScore: 80,
      masteryTarget: 80,
      activeExamTags: [],
      configuredAt: null,
      subjects: [],
    };
    state.examBlueprint.subjects = Array.isArray(state.examBlueprint.subjects)
      ? state.examBlueprint.subjects
      : [];

    const norm = (s: string) =>
      s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();

    let activeCount = state.subjects.filter(s => !s.archived).length;
    for (const row of examWeightsToolDraft.rows) {
      const targetNorm = norm(row.name);
      let subj = state.subjects.find(s => !s.archived && norm(String(s.name || '')) === targetNorm);
      if (!subj && activeCount < 8) {
        const baseId = targetNorm.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'materia';
        subj = {
          id: `tool-${baseId}-${Date.now().toString(36).slice(-4)}`,
          name: row.name,
          collapsed: false,
          archived: false,
          archivedAt: null,
          createdAt: ctx.todayISO(),
          topics: [],
        };
        state.subjects.push(subj);
        activeCount++;
      }
      if (!subj) continue;
      const existingIdx = state.examBlueprint.subjects.findIndex(
        item => item.subjectId === subj.id
      );
      const entry: ExamBlueprintSubject = {
        subjectId: subj.id,
        expectedQuestions: row.questions,
        questionWeight: row.questionWeight,
        priority: row.questionWeight >= 2 ? 'high' : 'normal',
        masteryTarget: 80,
        official: Boolean(examWeightsToolDraft.presetId),
      };
      if (existingIdx >= 0) state.examBlueprint.subjects[existingIdx] = entry;
      else state.examBlueprint.subjects.push(entry);
    }

    examWeightsToolDraft = null;
    ctx.persistAndRender?.();
    ctx.showToast?.('Pesos por matéria aplicados ao seu planejamento.');
  }

  function discardExamWeightsToolDraft(): void {
    examWeightsToolDraft = null;
    renderWeeklyHoursGoalsSection();
  }

  function focusGoalsWeekDraft(selector: string): void {
    ctx.activateTab?.('metas');
    const doc = ctx.document || (typeof document !== 'undefined' ? document : null);
    (doc?.getElementById('metasTab-semana') as HTMLElement | null)?.click?.();
    renderWeeklyHoursGoalsSection();
    const banner = doc?.querySelector(selector) as HTMLElement | null;
    banner?.scrollIntoView?.({ block: 'center' });
    banner?.focus?.({ preventScroll: true });
  }

  function loadHoursDraftFromTool(handoff: HoursHandoff): void {
    hoursToolDraft = handoff;
    focusGoalsWeekDraft('[data-hours-tool-draft]');
  }

  function loadQuestionGoalDraftFromTool(handoff: QuestionGoalHandoff): void {
    questionGoalToolDraft = handoff;
    focusGoalsWeekDraft('[data-qgoal-tool-draft]');
  }

  function loadExamWeightsDraftFromTool(handoff: ExamWeightHandoff): void {
    examWeightsToolDraft = handoff;
    focusGoalsWeekDraft('[data-weights-tool-draft]');
  }

  function loadSm2PreviewFromTool(handoff: Sm2Handoff): void {
    ctx.activateTab?.('hoje');
    ctx.showToast?.(
      `Simulação SM-2 carregada: pico de ${handoff.peakSm2Reviews} revisões/sem (${handoff.savedReviewsPercent >= 0 ? `${handoff.savedReviewsPercent}% menos carga` : 'foco em tópicos difíceis'}). Cadastre ou estude um tópico para gerar sua fila automática.`
    );
  }

  function createWeeklyAvailabilityVNode() {
    const state = resolveState();
    const today = ctx.todayISO();
    const todayDay = ctx.parseLocalDate(today).getDay();
    const availability = buildWeeklyAvailability(state.metas?.horasPorDia);

    const formattedTotal = ctx.formatPlanMinutes(availability.totalMinutes);
    const formattedAverage = ctx.formatPlanMinutes(Math.round(availability.averageHours * 60));
    const formattedToday = ctx.formatPlanMinutes(Math.round(ctx.metaHoursToday() * 60));

    const weekStart = ctx.startOfWeek(today);
    const days = WEEKDAY_LABELS.map((label, dayIndex) => {
      const dateForDay = ctx.addDays(weekStart, dayIndex === 0 ? 6 : dayIndex - 1);
      return {
        dayIndex,
        label,
        isToday: dayIndex === todayDay,
        hours: ctx.metaHoursForDate(dateForDay),
      };
    });

    return h(WeeklyAvailabilityGrid, {
      summary: availability,
      formattedTotal,
      formattedAverage,
      formattedToday,
      days,
      informed: isCapacityInformed(state) || Boolean(hoursToolDraft),
      hoursToolDraft,
      onApplyHoursDraft: applyHoursToolDraft,
      onDiscardHoursDraft: discardHoursToolDraft,
      questionGoalToolDraft,
      onApplyQuestionGoalDraft: applyQuestionGoalToolDraft,
      onDiscardQuestionGoalDraft: discardQuestionGoalToolDraft,
      examWeightsToolDraft,
      onApplyExamWeightsDraft: applyExamWeightsToolDraft,
      onDiscardExamWeightsDraft: discardExamWeightsToolDraft,
    });
  }

  function renderWeeklyAvailabilityHtml(): string {
    return render(createWeeklyAvailabilityVNode());
  }

  function mountWeeklyAvailability(container: any): void {
    mountPreact(createWeeklyAvailabilityVNode(), container);
  }

  function createPlanExecutionVNode() {
    if (!buildPlanExecution || !renderPlanExecutionView) return null;

    const state = resolveState();
    const today = ctx.todayISO();
    const model = buildPlanExecution({
      today,
      dailyPlans: state.dailyPlans,
      sessions: (state.studySessions || []).map(item => ({
        ...item,
        subjectId: ctx.entitySubjectId ? ctx.entitySubjectId(item) : item.subjectId,
      })),
      hoursByDay: state.metas?.horasPorDia,
      subjects: state.subjects,
      activeExamTags: state.examBlueprint?.activeExamTags || [],
      planScopeTags: statePlanScopeTags(state),
    });
    // Antes de a pessoa informar as horas, a capacidade é só o padrão do app e não deve aparecer como número.
    model.capacityInformed = isCapacityInformed(state);

    const distribution = buildStudyDistribution({
      today,
      dailyPlans: state.dailyPlans,
      sessions: (state.studySessions || []).map(item => ({
        ...item,
        subjectId: ctx.entitySubjectId ? ctx.entitySubjectId(item) : item.subjectId,
      })),
      subjects: state.subjects,
    });

    const alignment =
      distribution && ctx.examScopedTopics
        ? buildPlanImpactAlignment({
            distribution,
            topics: ctx.examScopedTopics(),
            impactForTopic: (topic: Topic & { subjectId?: string }) =>
              resolveValidatedExamImpact(
                buildTopicExamProfile({
                  topic,
                  subjectConfig: (state.examBlueprint?.subjects || []).find(
                    item => item.subjectId === topic.subjectId
                  ),
                  activeExamTags: state.examBlueprint?.activeExamTags || [],
                  exams: state.exams,
                  examQuestions: state.examQuestions,
                })
              ).value,
          })
        : null;

    const executionViewHtml = renderPlanExecutionView(model, {
      formatDate: ctx.formatDatePt,
    });
    // Sem dados prontos não há o que abrir: o bloco some em vez de oferecer um disclosure vazio.
    const distributionHtml =
      distribution?.state === 'ready' && distribution.rows?.length
        ? renderStudyDistribution(distribution, {
            escapeHtml: ctx.escapeHtml,
            subjects: state.subjects,
          })
        : '';
    const alignmentHtml =
      alignment?.state === 'ready' && alignment.rows?.length
        ? renderPlanImpactAlignment(alignment, {
            escapeHtml: ctx.escapeHtml,
            subjects: state.subjects,
          })
        : '';

    return h(PlanExecutionCard, {
      executionViewHtml,
      distributionHtml,
      alignmentHtml,
    });
  }

  function renderPlanExecutionHtml(): string {
    const vnode = createPlanExecutionVNode();
    return vnode ? render(vnode) : '';
  }

  function mountPlanExecution(container: any): void {
    const vnode = createPlanExecutionVNode();
    if (vnode) {
      mountPreact(vnode, container);
      // Blocos avançados da Semana nascem depois da carga: o modo Essencial precisa do "Mostrar …".
      if (typeof container.querySelectorAll === 'function') decorateAdvancedReveals(container);
    } else {
      mountPreact(null, container);
    }
  }

  function renderMetas(
    container: any,
    achieved: {
      weeklyTopics: number;
      monthlyTopics: number;
      questions: number;
      simulations: number;
      accuracy: number | null;
      studyDays: number;
    }
  ): void {
    if (!buildResultGoalsViewModel || !renderGoals) return;

    const state = resolveState();
    const m = state.metas;
    const resultGoals = buildResultGoalsViewModel({
      goals: m,
      achieved,
    });

    const hasActivity =
      (state.studySessions || []).length > 0 ||
      (state.questoes || []).length > 0 ||
      (state.simulados || []).length > 0 ||
      achieved.weeklyTopics > 0 ||
      achieved.monthlyTopics > 0;

    const initialSuggestions = initialGoalSuggestions
      ? initialGoalSuggestions(m, hasActivity)
      : null;

    const weeklyCapacityMinutes = ctx.weeklyStrategyCapacity ? ctx.weeklyStrategyCapacity() : 0;

    mountPreact(
      h(HtmlSlot, {
        html: renderGoals(resultGoals, {
          adherenceTarget: m?.aderenciaSemanal,
          escapeHtml: ctx.escapeHtml,
          initialSuggestions,
          weeklyCapacityMinutes,
        }),
      }),
      container
    );
  }

  function renderMetasPorDisciplina(container: any, selectEl?: any): void {
    const state = resolveState();

    if (selectEl && ctx.activeSubjects) {
      const current = selectEl.value;
      const active = ctx.activeSubjects();
      mountPreact(
        h(SelectOptionsList, {
          placeholder: active.length ? 'Selecione...' : 'Nenhuma disciplina cadastrada',
          options: active.map(s => ({
            value: String(s.id || ''),
            label: String(s.name || ''),
          })),
        }),
        selectEl
      );
      if (current) selectEl.value = current;
    }

    const metas = state.metasPorDisciplina || [];
    mountPreact(
      h(SubjectGoalsList, {
        items: metas.map((md: { id: string; subjectId?: string; meta: number }) => {
          const subjectId = ctx.entitySubjectId ? ctx.entitySubjectId(md) : md.subjectId;
          const achieved = ctx.somarQuestoesDisciplinaNaSemana
            ? ctx.somarQuestoesDisciplinaNaSemana(subjectId ?? null)
            : 0;
          const percent = md.meta > 0 ? Math.round((achieved / md.meta) * 100) : 0;
          const name =
            subjectId && ctx.getSubjectName ? ctx.getSubjectName(subjectId) : '(sem disciplina)';
          return {
            id: md.id,
            name,
            achieved,
            target: md.meta,
            percent,
            percentDisplay: Math.min(percent, 100),
          };
        }),
      }),
      container
    );
  }

  function renderSelectedPeriodComparison(
    container?: any,
    presetEl?: any,
    startInput?: any,
    endInput?: any,
    startWrap?: any,
    endWrap?: any
  ): void {
    if (!buildPeriodComparisonViewModel || !renderPeriodComparisonDetail) return;

    const doc = ctx.document || (typeof document !== 'undefined' ? document : null);
    const resolvedContainer = container || doc?.getElementById('periodComparisonResults');
    const resolvedPreset = presetEl || doc?.getElementById('periodComparisonPreset');
    if (!resolvedContainer || !resolvedPreset) return;

    const resolvedStartInput =
      startInput !== undefined ? startInput : doc?.getElementById('periodComparisonStart');
    const resolvedEndInput =
      endInput !== undefined ? endInput : doc?.getElementById('periodComparisonEnd');
    const resolvedStartWrap =
      startWrap !== undefined ? startWrap : doc?.getElementById('periodComparisonStartWrap');
    const resolvedEndWrap =
      endWrap !== undefined ? endWrap : doc?.getElementById('periodComparisonEndWrap');

    const state = resolveState();
    const custom = resolvedPreset.value === 'custom';
    if (resolvedStartWrap) resolvedStartWrap.hidden = !custom;
    if (resolvedEndWrap) resolvedEndWrap.hidden = !custom;

    const start = resolvedStartInput?.value || null;
    const end = resolvedEndInput?.value || null;

    if (custom && (!start || !end || start > end)) {
      mountPreact(
        h(HtmlSlot, {
          html: '<p class="diagnosis-empty">Escolha um intervalo válido para comparar os períodos.</p>',
        }),
        resolvedContainer
      );
      return;
    }

    const reviews = (state.reviewAgenda || []).map(item => ({
      ...item,
      date:
        item.completedAt && ctx.localDateFromTimestamp
          ? ctx.localDateFromTimestamp(item.completedAt)
          : item.date,
    }));

    const model = buildPeriodComparisonViewModel({
      sessions: state.studySessions || [],
      questions: state.questoes || [],
      reviews,
      today: ctx.todayISO(),
      preset: resolvedPreset.value,
      start,
      end,
    });

    mountPreact(
      h(HtmlSlot, {
        html: renderPeriodComparisonDetail(model, {
          escapeHtml: ctx.escapeHtml,
        }),
      }),
      resolvedContainer
    );
  }

  function renderMetasSection(): void {
    const doc = ctx.document || (typeof document !== 'undefined' ? document : null);
    const container = doc?.getElementById('metasContainer');
    if (
      container &&
      ctx.contarTopicosConcluidosNoPeriodo &&
      ctx.isSameWeek &&
      ctx.isSameMonth &&
      ctx.somarQuestoesNaSemana &&
      ctx.contarSimuladosNaSemana &&
      ctx.recentPerformance
    ) {
      const state = resolveState();
      const hasAccuracyEvidence =
        (state.questoes || []).some(item => Number(item.resolved) > 0) ||
        (state.simulados || []).some(item => Number(item.total) > 0);
      renderMetas(container, {
        weeklyTopics: ctx.contarTopicosConcluidosNoPeriodo(ctx.isSameWeek),
        monthlyTopics: ctx.contarTopicosConcluidosNoPeriodo(ctx.isSameMonth),
        questions: ctx.somarQuestoesNaSemana(),
        simulations: ctx.contarSimuladosNaSemana(),
        accuracy: hasAccuracyEvidence ? ctx.recentPerformance().current!.accuracy : null,
        studyDays: countStudyDaysThisWeek(state.studySessions, ctx.todayISO()),
      });
      // As metas nascem depois da carga: o modo Essencial precisa do "Mostrar …" de cada uma.
      if (typeof container.querySelectorAll === 'function') decorateAdvancedReveals(container);
    }
    renderSelectedPeriodComparison();
  }

  let lastCycleDraftSignature = '';
  const cycleDraftState: CycleDraftState = {
    mode: 'adaptive',
    blockDurationMinutes: 60,
    preview: null,
  };

  let toolHandoff: CycleHandoff | null = null;

  function clearToolDraft(): void {
    toolHandoff = null;
    delete cycleDraftState.source;
    delete cycleDraftState.toolOrigin;
    delete cycleDraftState.pendingSubjectNames;
  }

  function buildToolDraft(): void {
    if (!toolHandoff) return;
    const state = resolveState() || ({} as AppState);
    const activeSubs = (state.subjects || []).filter(s => s && !s.archived);
    const { blocks, newSubjectNames } = buildHandoffBlocks(toolHandoff, activeSubs);
    cycleDraftState.mode = 'manual';
    cycleDraftState.blockDurationMinutes = toolHandoff.blockMinutes;
    cycleDraftState.source = 'tool';
    if (toolHandoff.origin) cycleDraftState.toolOrigin = toolHandoff.origin;
    else delete cycleDraftState.toolOrigin;
    cycleDraftState.pendingSubjectNames = newSubjectNames;
    cycleDraftState.preview = buildStudyCyclePreview({
      id: state.studyCycle?.id || 'default-cycle',
      name: state.studyCycle?.name || 'Ciclo de Estudos Principal',
      examId: state.examBlueprint?.activeExamTags?.[0] || null,
      mode: 'manual',
      subjects: activeSubs,
      blockDurationMinutes: toolHandoff.blockMinutes,
      customBlocks: blocks,
      activeSubjectIds: [
        ...activeSubs.map(s => s.id),
        ...newSubjectNames.map((_, i) => pendingSubjectId(i)),
      ],
      nowISO: ctx.nowISO ? ctx.nowISO() : new Date().toISOString(),
    });
  }

  /** Abre o ciclo do gerador público como prévia na Central do Ciclo, sem salvar nada. */
  function loadCycleFromTool(handoff: CycleHandoff): void {
    toolHandoff = handoff;
    buildToolDraft();
    openPlanningCycle();
    // Na abertura do app a rolagem suave de openPlanningCycle se perde até o load terminar.
    const doc = ctx.document || (typeof document !== 'undefined' ? document : null);
    const win = doc?.defaultView;
    if (!doc || !win) return;
    // setTimeout e não rAF: rAF não roda em aba aberta em segundo plano.
    const showBanner = () =>
      win.setTimeout(() => {
        const banner = doc.querySelector('[data-cycle-tool-draft]') as HTMLElement | null;
        banner?.scrollIntoView({ block: 'center' });
        banner?.focus({ preventScroll: true });
      }, 0);
    if (doc.readyState === 'complete') showBanner();
    else win.addEventListener('load', showBanner, { once: true });
  }

  function discardToolDraft(): void {
    clearToolDraft();
    lastCycleDraftSignature = '';
    syncCycleDraftFromState(true);
    renderStudyCycleCenterSection();
  }

  function syncCycleDraftFromState(force = false): void {
    // A prévia do gerador fica parada até confirmar, descartar ou mudar a configuração.
    if (cycleDraftState.source === 'tool' && !force) return;
    const state = resolveState() || ({} as AppState);
    const activeSubs = (state.subjects || []).filter(s => s && !s.archived);
    if (!lastCycleDraftSignature && state.studyCycle) {
      cycleDraftState.mode = state.studyCycle.mode || 'adaptive';
      const firstDuration = Number(state.studyCycle.blocks?.[0]?.durationMinutes);
      if (Number.isFinite(firstDuration) && firstDuration >= 15 && firstDuration <= 120) {
        cycleDraftState.blockDurationMinutes = Math.round(firstDuration);
      }
    }
    const sig = `${cycleDraftState.mode}|${cycleDraftState.blockDurationMinutes}|${activeSubs.map(s => s.id).join(',')}`;
    if (!force && cycleDraftState.preview && lastCycleDraftSignature === sig) return;
    lastCycleDraftSignature = sig;
    const candidates = ctx.intelligenceCandidates ? ctx.intelligenceCandidates() : [];
    const customBlocks =
      cycleDraftState.mode === 'manual' && state.studyCycle?.blocks?.length
        ? state.studyCycle.blocks
        : activeSubs.map((s, idx: number) => ({
            id: `block-${s.id}-${idx + 1}`,
            subjectId: s.id,
            subjectName: s.name,
            durationMinutes: cycleDraftState.blockDurationMinutes,
            order: idx + 1,
          }));
    cycleDraftState.preview = buildStudyCyclePreview({
      id: state.studyCycle?.id || 'default-cycle',
      name: state.studyCycle?.name || 'Ciclo de Estudos Principal',
      examId: state.examBlueprint?.activeExamTags?.[0] || null,
      mode: cycleDraftState.mode,
      subjects: activeSubs,
      subjectWeights: computeDefaultCycleWeights(state?.examBlueprint?.subjects, candidates),
      blockDurationMinutes: cycleDraftState.blockDurationMinutes,
      customBlocks,
      activeSubjectIds: activeSubs.map(s => s.id),
      nowISO: ctx.nowISO ? ctx.nowISO() : new Date().toISOString(),
    });
  }

  function renderStudyCycleCenterSection(forceVisible = false): void {
    const doc = ctx.document || (typeof document !== 'undefined' ? document : null);
    if (!doc || typeof globalThis.document === 'undefined') return;
    const subSemana = doc.getElementById('metasSub-semana') as HTMLElement | null;
    if (!subSemana || subSemana.ownerDocument !== globalThis.document) return;

    const replanSection =
      (doc.getElementById('weeklyReplan')?.closest?.('section') as HTMLElement | null) || null;
    let mount = doc.getElementById('metasCycleCenterMount') as HTMLElement | null;
    if (!mount) {
      const created = doc.createElement('div') as HTMLElement;
      created.id = 'metasCycleCenterMount';
      created.dataset.advanced = 'Central do Ciclo de Estudos';
      if (replanSection && replanSection.parentNode === subSemana) {
        subSemana.insertBefore(created, replanSection.nextSibling);
      } else {
        subSemana.appendChild(created);
      }
      mount = created;
    }
    if (!mount || mount.ownerDocument !== globalThis.document) return;

    const state = resolveState() || ({} as AppState);
    const activeSubs = (state.subjects || []).filter(s => s && !s.archived);
    const fromTool = cycleDraftState.source === 'tool';
    const hasPlanningContext = Boolean(
      forceVisible ||
      fromTool ||
      state.examDate ||
      isCapacityInformed(state) ||
      (Array.isArray(state.studyPlans) && state.studyPlans.length > 0) ||
      (Array.isArray(state.studySessions) && state.studySessions.length > 0) ||
      state.studyCycle
    );
    if ((activeSubs.length === 0 && !fromTool) || !hasPlanningContext) {
      mount.hidden = true;
      return;
    }

    mount.hidden = false;
    decorateAdvancedReveals(subSemana);

    syncCycleDraftFromState();
    const cycle = (state.studyCycle || null) as StudyCycleQueue | null;
    const executionMode = state.executionMode === 'agenda' ? 'agenda' : 'sequence';
    const weeklyHoursMap = state.metas?.horasPorDia;
    const weeklyHoursTotal = isCapacityInformed(state)
      ? weeklyHoursMap && typeof weeklyHoursMap === 'object'
        ? Object.values(weeklyHoursMap).reduce((sum: number, val) => sum + (Number(val) || 0), 0)
        : Math.max(0, Number(state.metas?.horasDiarias || 0)) * 7
      : 0;
    const weeklyCapacityMinutes = Math.round(weeklyHoursTotal * 60);
    const copilotHint = buildStudyCycleCopilotHint({
      cycle,
      mode: cycleDraftState.mode,
      totalDurationMinutes: cycleDraftState.preview?.totalDurationMinutes || 0,
      weeklyCapacityMinutes,
      topRec: null,
    });

    mountPreact(
      h(StudyCycleCenterCard, {
        executionMode,
        cycle,
        subjects: activeSubs,
        copilotHint,
        cycleLap: computeStudyCycleLapSummary(cycle),
        cycleDraft: cycleDraftState,
        onSetExecutionMode: mode => {
          state.executionMode = mode === 'sequence' ? 'sequence' : 'agenda';
          ctx.scheduleSave?.();
          renderStudyCycleCenterSection();
          ctx.renderPlanoHoje?.();
        },
        onToggleCyclePause: () => {
          if (!state.studyCycle) return;
          const now = ctx.nowISO ? ctx.nowISO() : new Date().toISOString();
          state.studyCycle = setStudyCycleStatus(
            state.studyCycle,
            state.studyCycle.status === 'paused' ? 'active' : 'paused',
            now
          );
          ctx.scheduleSave?.();
          renderStudyCycleCenterSection();
          ctx.renderPlanoHoje?.();
        },
        onChangeCycleDraftConfig: (mode: StudyCycleMode, duration: number) => {
          if (toolHandoff && mode === 'manual') {
            // Mudar só a duração mantém a sequência do gerador.
            toolHandoff = { ...toolHandoff, blockMinutes: duration, minutes: undefined };
            buildToolDraft();
            renderStudyCycleCenterSection();
            return;
          }
          clearToolDraft();
          cycleDraftState.mode = mode;
          cycleDraftState.blockDurationMinutes = duration;
          syncCycleDraftFromState(true);
          renderStudyCycleCenterSection();
        },
        onMoveCycleDraftBlock: (fromIdx: number, toIdx: number) => {
          if (!cycleDraftState.preview?.cycle) return;
          const now = ctx.nowISO ? ctx.nowISO() : new Date().toISOString();
          cycleDraftState.preview = {
            ...cycleDraftState.preview,
            cycle: reorderStudyCycleBlocks(cycleDraftState.preview.cycle, fromIdx, toIdx, now),
          };
          renderStudyCycleCenterSection();
        },
        onConfirmCycleDraft: () => {
          if (!cycleDraftState.preview?.valid) return;
          const now = ctx.nowISO ? ctx.nowISO() : new Date().toISOString();
          let draft = cycleDraftState.preview.cycle;
          const pendingNames = cycleDraftState.pendingSubjectNames || [];
          if (pendingNames.length > 0) {
            if (!ctx.createSubject) return;
            const realIdByPending = new Map<string, string>();
            pendingNames.forEach((name, i) => {
              const created = ctx.createSubject?.(name);
              if (created?.id) realIdByPending.set(pendingSubjectId(i), created.id);
            });
            if (realIdByPending.size !== pendingNames.length) {
              ctx.showToast?.(
                'Não foi possível criar todas as disciplinas do ciclo. Tente de novo.'
              );
              return;
            }
            draft = {
              ...draft,
              blocks: draft.blocks.map(block => ({
                ...block,
                subjectId: realIdByPending.get(block.subjectId) || block.subjectId,
              })),
            };
          }
          state.studyCycle = applyStudyCycleVersion(state.studyCycle, draft, now);
          state.executionMode = 'sequence';
          const fromToolConfirm = cycleDraftState.source === 'tool';
          const fromLink = cycleDraftState.toolOrigin === 'link';
          clearToolDraft();
          if (pendingNames.length > 0) ctx.persistAndRender?.();
          else ctx.scheduleSave?.();
          ctx.showToast?.(
            fromToolConfirm
              ? `Ciclo ${fromLink ? 'do link' : 'do gerador'} salvo no seu plano. Ele aparece na aba Hoje.`
              : 'Nova versão do ciclo confirmada sem reescrever o histórico.'
          );
          renderStudyCycleCenterSection();
          ctx.renderPlanoHoje?.();
        },
        onDiscardToolDraft: discardToolDraft,
        onShareCycle: cycle?.blocks?.length ? () => shareCycleLink(cycle) : undefined,
        onGoToTodayCycle: () => {
          ctx.activateTab?.('hoje');
          (doc.getElementById('todayTab-hoje') as HTMLElement | null)?.click?.();
        },
      }),
      mount
    );
  }

  /** Copia um link com a sequência do ciclo (nomes e minutos); quem abre vê uma prévia. */
  function shareCycleLink(cycle: StudyCycleQueue): void {
    const doc = ctx.document || (typeof document !== 'undefined' ? document : null);
    const win = doc?.defaultView;
    const encoded = encodeSharedCycle(cycle.blocks);
    if (!win || !encoded) return;
    const url = `${win.location.origin}${win.location.pathname}?${SHARED_CYCLE_PARAM}=${encoded}`;
    const clipboard = win.navigator?.clipboard;
    if (!clipboard?.writeText) {
      win.prompt?.('Copie o link do seu ciclo:', url);
      return;
    }
    clipboard.writeText(url).then(
      () =>
        ctx.showToast?.(
          'Link do ciclo copiado. Vão só os nomes das disciplinas e os minutos de cada bloco.'
        ),
      () => win.prompt?.('Copie o link do seu ciclo:', url)
    );
  }

  function openPlanningCycle(): void {
    ctx.activateTab?.('metas');
    const doc = ctx.document || (typeof document !== 'undefined' ? document : null);
    (doc?.getElementById('metasTab-semana') as HTMLElement | null)?.click?.();
    renderStudyCycleCenterSection(true);
    const mount = doc?.getElementById('metasCycleCenterMount') as HTMLElement | null;
    if (mount && !mount.hidden) {
      revealAdvanced(mount);
      openCycleConfig(mount);
      mount.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    }
  }

  function renderPlanExecutionSection(): void {
    const doc = ctx.document || (typeof document !== 'undefined' ? document : null);
    const container = doc?.getElementById('planExecutionResults');
    if (container) mountPlanExecution(container);
    renderStudyCycleCenterSection();
  }

  function renderWeeklyHoursGoalsSection(): void {
    const doc = ctx.document || (typeof document !== 'undefined' ? document : null);
    const container = doc?.getElementById('weeklyHoursGoals');
    if (container) mountWeeklyAvailability(container);
    placeCapacityBlock();
  }

  let capacityPlaced = false;

  /** Sem capacidade informada, a disponibilidade fica fora da dobra, logo abaixo do plano; depois volta para "Ajustar". */
  function placeCapacityBlock(): void {
    const doc = ctx.document || (typeof document !== 'undefined' ? document : null);
    const block = doc?.getElementById('metasCapacity');
    const plan = doc?.getElementById('metasPlanning');
    const fold = doc?.getElementById('metasAdjust');
    if (!block || !plan || !fold || block.parentElement == null || plan.parentElement == null)
      return;
    // Só na primeira renderização: ao digitar a primeira hora o bloco não pode sumir para dentro da dobra.
    if (capacityPlaced) return;
    capacityPlaced = true;
    if (!isCapacityInformed(resolveState())) {
      if (plan.nextElementSibling !== block) plan.after(block);
    } else if (block.parentElement !== fold) {
      fold.append(block);
    }
  }

  function renderMetasPorDisciplinaSection(): void {
    const doc = ctx.document || (typeof document !== 'undefined' ? document : null);
    const container = doc?.getElementById('metasPorDisciplinaContainer');
    if (!container) return;
    const sel = doc?.getElementById('novaMetaDisciplinaSelect');
    renderMetasPorDisciplina(container, sel);
  }

  function bindEvents(): void {
    const doc = ctx.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return;
    doc
      .getElementById('periodComparisonPreset')
      ?.addEventListener('change', () => renderSelectedPeriodComparison());
    doc
      .getElementById('periodComparisonStart')
      ?.addEventListener('change', () => renderSelectedPeriodComparison());
    doc
      .getElementById('periodComparisonEnd')
      ?.addEventListener('change', () => renderSelectedPeriodComparison());
    const submitMetaDisciplina = () => {
      const subjectId =
        (doc.getElementById('novaMetaDisciplinaSelect') as HTMLSelectElement)?.value || '';
      const rawMeta =
        (doc.getElementById('novaMetaDisciplinaValor') as HTMLInputElement)?.value || '';
      ctx.addMetaDisciplina?.(subjectId, rawMeta);
    };
    const metaForm = doc.getElementById('metaDisciplinaForm');
    if (metaForm) {
      metaForm.addEventListener('submit', (event: Event) => {
        event.preventDefault();
        submitMetaDisciplina();
      });
    } else {
      doc.getElementById('addMetaDisciplinaBtn')?.addEventListener('click', submitMetaDisciplina);
    }
  }

  function renderRitmo(containerEl?: any): void {
    const doc = ctx.document || (typeof document !== 'undefined' ? document : null);
    const container = containerEl || doc?.getElementById('ritmoContainer');
    if (!container || !ctx.computeRitmo) return;

    const r = ctx.computeRitmo();
    const formatDecimal = ctx.formatDecimal || ((v: number) => String(v));
    const formatDatePt = ctx.formatDatePt || ((d: string) => d);

    if (r.status === 'sem-topicos' || r.status === 'completo') {
      mountPreact(h(GoalsPaceEstimateCard, { status: r.status }), container);
      return;
    }
    if (r.status === 'sem-dados') {
      mountPreact(
        h(GoalsPaceEstimateCard, {
          status: 'sem-dados',
          remaining: r.remaining,
          burnupHtml: renderRhythmBurnup({ ...r, ratePerDay: 0 }),
        }),
        container
      );
      return;
    }

    const ritmoTxt =
      r.ratePerDay! >= 1
        ? `${formatDecimal(r.ratePerDay!)} tópicos por dia`
        : `${formatDecimal(r.ratePerDay! * 7)} tópicos por semana`;

    const comparative: 'no-prazo' | 'atrasado' | 'sem-data' =
      r.comparativo === 'no-prazo'
        ? 'no-prazo'
        : r.comparativo === 'atrasado'
          ? 'atrasado'
          : 'sem-data';
    const slackOrDelayDays =
      comparative === 'no-prazo'
        ? r.daysToExam! - r.daysNeeded!
        : comparative === 'atrasado'
          ? r.daysNeeded! - r.daysToExam!
          : 0;

    const warning = buildRhythmGoalWarning({
      goal: resolveState().metas?.semanal,
      remaining: r.remaining,
      daysToExam: r.daysToExam,
      comparativo: r.comparativo,
    });

    mountPreact(
      h(GoalsPaceEstimateCard, {
        status: 'ativo',
        remaining: r.remaining,
        rateLabel: ritmoTxt,
        daysNeeded: r.daysNeeded,
        finishDateLabel: formatDatePt(r.finishDate!),
        comparative,
        slackOrDelayDays,
        warning,
        goalFormatted: warning?.goal != null ? formatDecimal(warning.goal) : '',
        neededFormatted: warning?.needed != null ? formatDecimal(warning.needed) : '',
        burnupHtml: renderRhythmBurnup(r),
      }),
      container
    );
  }

  return {
    renderWeeklyAvailabilityHtml,
    mountWeeklyAvailability,
    renderPlanExecutionHtml,
    mountPlanExecution,
    renderMetas,
    renderMetasPorDisciplina,
    renderSelectedPeriodComparison,
    renderMetasSection,
    renderPlanExecutionSection,
    openPlanningCycle,
    loadCycleFromTool,
    loadHoursDraftFromTool,
    loadQuestionGoalDraftFromTool,
    loadExamWeightsDraftFromTool,
    loadSm2PreviewFromTool,
    renderWeeklyHoursGoalsSection,
    renderMetasPorDisciplinaSection,
    renderRitmo,
    bindEvents,
  };
}
