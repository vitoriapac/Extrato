import { h, type ComponentChildren } from 'preact';
import { buildPlanExecution } from '../../../application/goals/build-plan-execution.js';
import { PLAN_RESERVE_RATIO } from '../../../application/planning/plan-reserve.js';
import { render as renderToString } from 'preact-render-to-string';
import { mountPreact } from '../../preact-mount.js';
import {
  AdaptivePlanningHistory,
  ConfirmedPlanActionsView,
  DailyPlanPreviewView,
  HtmlFragment,
  StudyPlanInsufficientView,
  StudyPlanPreviewView,
  StudyPlanRoadmapView,
} from './StudyPlanBuilderWidgets.js';

import {
  applyAdaptivePlanningAdvice,
  buildAdaptivePlanningAdvice,
  resolveExamPhase,
} from '../../../domain/planning/adaptive-planning.js';
import {
  renderAdaptiveAllocationAdvice,
  renderExamPhase,
} from '../../renderers/adaptive-planning-renderer.js';
import { createPhaseStrategyController } from '../../../application/planning/phase-strategy-controller.js';
import { buildPhasePlanningPreview } from '../../../application/planning/build-phase-planning-preview.js';
import { filterTopicsByExamScope, statePlanScopeTags } from '../../../domain/exams/exam-scope.js';
import { renderPhaseStrategy } from '../../renderers/phase-strategy-renderer.js';
import { buildRecommendationExplanation } from '../../../application/recommendations/build-recommendation-explanation.js';
import { renderRecommendationExplanation } from '../../renderers/recommendation-explanation-renderer.js';
import { buildWeeklyAllocationBarVisual } from '../../../domain/planning/planning-visual-models.js';
import { renderAllocationBar } from '../../primitives/charts/charts.js';
import { selectPlanningSubtab } from '../../planning-subtabs.js';
import { isCapacityInformed } from '../../../application/goals/capacity-informed.js';
import { decorateAdvancedReveals } from '../../essential-mode.js';
import { scrollBehavior } from '../../accessibility.js';

export interface StudyPlanBuilderControllerDeps {
  /** Grava a data da prova (a mesma função do campo do cabeçalho). */
  updateExamBlueprint?: (field: string, value: any) => void;
  document?: any;
  window?: any;
  getState: () => any;
  studyPlanService: {
    calculate: (options: any) => any;
    confirm: (proposal: any) => any;
    getActive: () => any;
  };
  dailyPlanService: {
    calculate: (options: any) => any;
    confirm: (proposal: any, studyPlan: any) => any;
    undo: (operation: any, studyPlan: any) => any;
  };
  recoveryController?: {
    revert: (id: string) => Promise<any>;
  };
  intelligenceCandidates: () => any[];
  getTopicById?: (id: string) => any;
  getTopicName?: (id: string) => string;
  getSubjectName?: (id: string) => string;
  todayISO: () => string;
  nowISO: () => string;
  addDays: (dateStr: string, days: number) => string;
  diasParaRevisao: (dateStr: string) => number | null;
  formatDatePt: (dateStr: string) => string;
  formatPlanMinutes: (minutes: number) => string;
  pluralize: (count: number, singular: string, plural?: string) => string;
  escapeHtml: (text: any) => string;
  escapeAttr: (text: any) => string;
  metaHoursForDate: (dateStr: string) => number;
  uid: (prefix: string) => string;
  showToast: (message: string) => void;
  scheduleSave: () => void;
  renderPlanoHoje?: () => void;
  captureReadinessBeforeStrategy?: (reason: string) => void;
  readinessResult?: (metrics: any) => any;
  computeApprovalMetrics?: () => any;
  currentAchievementProjection?: (date?: any, tags?: any, candidates?: any) => { model: any };
  examEvidenceContext?: () => any;
  analysisContextBanner?: (section: string) => string;
  feedbackRecoveryResult?: (result: any) => any;
}

export function createStudyPlanBuilderController(deps: StudyPlanBuilderControllerDeps) {
  const doc = deps.document || (typeof document !== 'undefined' ? document : null);
  const escapeHtml = deps.escapeHtml;
  const formatPlanMinutes = deps.formatPlanMinutes;
  const formatDatePt = deps.formatDatePt;
  const pluralize = deps.pluralize;
  const showToast = deps.showToast;
  const scheduleSave = deps.scheduleSave;
  const todayISO = deps.todayISO;
  const nowISO = deps.nowISO;
  const addDays = deps.addDays;
  const diasParaRevisao = deps.diasParaRevisao;
  const uid = deps.uid;

  let studyPlanPreview: any = null;
  let dailyPlanPreview: any = null;

  function focusPlanControl(selector: string) {
    const control = doc?.getElementById('examStudyPlan')?.querySelector?.(selector);
    control?.focus?.({ preventScroll: true });
    control?.scrollIntoView?.({ block: 'start' });
  }

  function latestStudyPlan() {
    return deps.studyPlanService.getActive();
  }

  function getStudyPlanPreview() {
    return studyPlanPreview;
  }

  function getDailyPlanPreview() {
    return dailyPlanPreview;
  }

  function clearStudyPlanPreviewState() {
    studyPlanPreview = null;
  }

  function clearDailyPlanPreviewState() {
    dailyPlanPreview = null;
  }

  function invalidatePreviews() {
    studyPlanPreview = null;
    dailyPlanPreview = null;
  }

  function weeklyStrategyCapacity(): number {
    const state = deps.getState();
    return Object.values(state.metas?.horasPorDia || {}).reduce<number>(
      (sum, hours) => sum + Math.max(0, Number(hours) || 0) * 60,
      0
    );
  }

  function currentPhaseStrategy() {
    const state = deps.getState();
    const candidates = deps.intelligenceCandidates();
    const readiness =
      deps.readinessResult && deps.computeApprovalMetrics
        ? deps.readinessResult(deps.computeApprovalMetrics())
        : null;
    const trajectory = deps.currentAchievementProjection
      ? deps.currentAchievementProjection(undefined, undefined, candidates).model
      : null;
    const content = deps.examEvidenceContext
      ? deps.examEvidenceContext().content
      : { catalogTopics: [], personalTopics: [] };
    // O plano pode trazer tópicos de qualquer prova ativa; o carimbo segue o foco.
    const planTopics = filterTopicsByExamScope(
      [...content.catalogTopics, ...content.personalTopics],
      statePlanScopeTags(state)
    );

    return buildPhasePlanningPreview({
      plan: latestStudyPlan(),
      weeklyCapacityMinutes: weeklyStrategyCapacity(),
      candidates,
      daysToExam: state.examDate ? diasParaRevisao(state.examDate) : null,
      today: todayISO(),
      history: state.adaptivePlanningHistory || [],
      readiness,
      trajectory,
      examDate: state.examDate,
      activeExamTags: state.examBlueprint?.activeExamTags || [],
      eligibleTopicIds: planTopics.map(topic => topic.id),
      candidateProfile: state.metas?.candidateProfile || 'iniciante',
      examBanca: state.metas?.examBanca || state.examBlueprint?.banca || null,
      activityMixOverride: state.metas?.activityMixOverride || null,
    });
  }

  const phaseStrategyController = createPhaseStrategyController({
    getProposal: currentPhaseStrategy,
    getLatestPlan: latestStudyPlan,
    getPlans: () => deps.getState().studyPlans,
    confirmPlan: (proposal: Record<string, any>) => deps.studyPlanService.confirm(proposal),
    getCapacity: weeklyStrategyCapacity,
    getExamDate: () => deps.getState().examDate,
    clock: { nowISO },
    onBeforeChange: deps.captureReadinessBeforeStrategy || (() => {}),
  });

  function previewPhaseStrategy() {
    phaseStrategyController.preview();
    renderStudyPlanBuilder();
  }

  function cancelPhaseStrategy() {
    phaseStrategyController.cancel();
    renderStudyPlanBuilder();
  }

  function savePhaseStrategyResult(result: Record<string, any>) {
    if (!['applied', 'reverted'].includes(result.state)) {
      renderStudyPlanBuilder();
      showToast(result.reason || 'A proposta mudou. Confira os dados e confirme novamente.');
      return;
    }
    studyPlanPreview = null;
    dailyPlanPreview = null;
    scheduleSave();
    renderStudyPlanBuilder();
    showToast(
      result.state === 'applied'
        ? 'Estratégia confirmada em uma nova versão. Distribua o plano nos próximos dias.'
        : 'Divisão anterior restaurada em uma nova versão. Planos diários existentes foram preservados.'
    );
  }

  function confirmPhaseStrategy() {
    savePhaseStrategyResult(phaseStrategyController.confirm());
  }

  function revertPhaseStrategy() {
    savePhaseStrategyResult(phaseStrategyController.revert());
  }

  function studyPlanCandidates({ guidedDefaults = false }: any = {}) {
    return deps
      .intelligenceCandidates()
      .filter((item: any) => item.topicId)
      .map((item: any) => {
        let estimatedMinutes = item.remainingMinutes;
        if (guidedDefaults && estimatedMinutes == null && deps.getTopicById) {
          const topic = deps.getTopicById(item.topicId)?.topic;
          estimatedMinutes =
            topic?.difficulty === 'Difícil' ? 120 : topic?.difficulty === 'Fácil' ? 45 : 75;
        }
        return { ...item, completed: false, estimatedMinutes, remainingMinutes: estimatedMinutes };
      });
  }

  function buildCurrentStudyPlanProposal({ guidedDefaults = false }: any = {}) {
    const state = deps.getState();
    const days = state.examDate ? diasParaRevisao(state.examDate) : null;
    const weeklyAvailableMinutes = Object.values(state.metas?.horasPorDia || {}).reduce<number>(
      (sum, hours) => sum + Math.max(0, Number(hours) || 0) * 60,
      0
    );
    const candidates = studyPlanCandidates({ guidedDefaults });
    const plan = deps.studyPlanService.calculate({
      topics: candidates,
      weeklyAvailableMinutes,
      weeksUntilExam: days === null ? 0 : Math.max(0, days / 7),
    });
    return {
      ...plan,
      examPhase: resolveExamPhase(days),
      adaptiveAdvice: buildAdaptivePlanningAdvice({
        plan,
        candidates,
        history: state.adaptivePlanningHistory || [],
        today: todayISO(),
      }),
    };
  }

  function calculateStudyPlanPreview() {
    phaseStrategyController.cancel();
    studyPlanPreview = buildCurrentStudyPlanProposal();
    renderStudyPlanBuilder();
    focusPlanControl('[data-plan-preview-title]');
  }

  function recordAdaptiveDecision(
    advice: Record<string, any>,
    status: string,
    planBefore: Record<string, any> | null = null,
    planAfter: Record<string, any> | null = null
  ) {
    const state = deps.getState();
    const from = advice?.from || {};
    const to = advice?.to || {};
    if (advice?.state !== 'proposal') return null;

    const changed =
      planAfter?.items?.filter(
        (item: any) =>
          item.minutes !==
          planBefore?.items?.find((previous: any) => previous.topicId === item.topicId)?.minutes
      ) || [];
    const sourceItem = changed.find((item: any) => item.subjectId === from.subjectId);
    const targetItem = changed.find((item: any) => item.subjectId === to.subjectId);

    const entry = {
      id: uid('adaptive-plan'),
      activeExamTags: [...(state.examBlueprint?.activeExamTags || [])],
      createdAt: nowISO(),
      explanationSnapshot: buildRecommendationExplanation(advice, {
        createdAt: nowISO(),
        weeklyPlannedMinutes: (planBefore || studyPlanPreview)?.weeklyPlannedMinutes,
        weeklyAvailableMinutes: (planBefore || studyPlanPreview)?.weeklyAvailableMinutes,
      }),
      sourceSubjectId: from.subjectId,
      targetSubjectId: to.subjectId,
      sourceName: from.name,
      targetName: to.name,
      minutes: advice.transferMinutes,
      sourceBefore: from.beforeMinutes,
      sourceAfter: from.afterMinutes,
      targetBefore: to.beforeMinutes,
      targetAfter: to.afterMinutes,
      reasons: [...(advice.rationale || [])],
      algorithmVersion: advice.algorithmVersion,
      status,
      planId: null as any,
      sourceTopicId: sourceItem?.topicId || null,
      targetTopicId: targetItem?.topicId || null,
      sourceItemBefore: sourceItem
        ? planBefore!.items.find((item: any) => item.topicId === sourceItem.topicId)?.minutes
        : null,
      targetItemBefore: targetItem
        ? planBefore!.items.find((item: any) => item.topicId === targetItem.topicId)?.minutes
        : null,
      sourceMixBefore: sourceItem
        ? structuredClone(
            planBefore!.items.find((item: any) => item.topicId === sourceItem.topicId)?.activityMix
          )
        : null,
      targetMixBefore: targetItem
        ? structuredClone(
            planBefore!.items.find((item: any) => item.topicId === targetItem.topicId)?.activityMix
          )
        : null,
    };
    if (!state.adaptivePlanningHistory) state.adaptivePlanningHistory = [];
    state.adaptivePlanningHistory.push(entry);
    scheduleSave();
    return entry;
  }

  function useAdaptivePlanAdvice() {
    const adjusted = applyAdaptivePlanningAdvice(
      studyPlanPreview,
      studyPlanPreview?.adaptiveAdvice
    );
    if (!adjusted) {
      showToast(
        'Não há capacidade livre suficiente nos tópicos indicados para aplicar esta sugestão.'
      );
      return;
    }
    const entry = recordAdaptiveDecision(
      studyPlanPreview.adaptiveAdvice,
      'suggested',
      studyPlanPreview,
      adjusted
    );
    adjusted.adaptiveHistoryId = entry?.id || null;
    studyPlanPreview = adjusted;
    renderStudyPlanBuilder();
    focusPlanControl('[data-plan-preview-title]');
  }

  function rejectAdaptivePlanAdvice() {
    if (
      studyPlanPreview?.adaptiveAdvice?.state !== 'proposal' ||
      studyPlanPreview.adaptiveAdvice.applied
    )
      return;
    recordAdaptiveDecision(studyPlanPreview.adaptiveAdvice, 'rejected');
    studyPlanPreview.adaptiveAdvice = {
      state: 'rejected',
      reason: 'Sugestão recusada. O plano calculado continua disponível para confirmação.',
    };
    renderStudyPlanBuilder();
    focusPlanControl('[data-plan-preview-title]');
  }

  function clearStudyPlanPreview() {
    const state = deps.getState();
    const entry = (state.adaptivePlanningHistory || []).find(
      (item: any) => item.id === studyPlanPreview?.adaptiveHistoryId && item.status === 'suggested'
    );
    if (entry) {
      entry.status = 'rejected';
      entry.decidedAt = nowISO();
      scheduleSave();
    }
    studyPlanPreview = null;
    renderStudyPlanBuilder();
    focusPlanControl('[data-delegated-click="calculateStudyPlanPreview()"]');
  }

  function confirmStudyPlan() {
    if (
      !studyPlanPreview ||
      studyPlanPreview.state === 'insufficient' ||
      !studyPlanPreview.items?.length
    )
      return;
    if (deps.captureReadinessBeforeStrategy) {
      deps.captureReadinessBeforeStrategy('Antes de confirmar o plano semanal');
    }
    const confirmed = deps.studyPlanService.confirm({
      ...studyPlanPreview,
      examDate: deps.getState().examDate || null,
    });
    const state = deps.getState();
    const entry = (state.adaptivePlanningHistory || []).find(
      (item: any) => item.id === studyPlanPreview.adaptiveHistoryId && item.status === 'suggested'
    );
    if (entry && confirmed) {
      entry.status = 'applied';
      entry.planId = confirmed.id;
      entry.decidedAt = nowISO();
    }
    studyPlanPreview = null;
    dailyPlanPreview = null;
    scheduleSave();
    renderStudyPlanBuilder();
    focusPlanControl('[data-delegated-click="calculateDailyPlanPreview()"]');
    showToast('Plano semanal confirmado e salvo.');
  }

  async function revertAdaptivePlanningDecision(id: string) {
    if (!deps.recoveryController) return;
    const res = await deps.recoveryController.revert(id);
    return deps.feedbackRecoveryResult ? deps.feedbackRecoveryResult(res) : res;
  }

  function calculateDailyPlanPreview() {
    const studyPlan = latestStudyPlan();
    if (!studyPlan) return;
    const days = Array.from({ length: 7 }, (_, index) => {
      const date = addDays(todayISO(), index);
      return { date, availableMinutes: Math.round(deps.metaHoursForDate(date) * 60) };
    });
    const end = days.at(-1)!.date;
    const state = deps.getState();
    const dueReviews = (state.reviewAgenda || [])
      .filter(
        (review: any) =>
          review.status !== 'Concluído' &&
          review.topicId &&
          review.date >= todayISO() &&
          review.date <= end
      )
      .map((review: any) => ({
        id: review.id,
        date: review.date,
        subjectId: review.subjectId,
        topicId: review.topicId,
        subjectName: deps.getSubjectName ? deps.getSubjectName(review.subjectId) : '',
        topicName: deps.getTopicName ? deps.getTopicName(review.topicId) : '',
        minutes: 25,
      }));

    dailyPlanPreview = deps.dailyPlanService.calculate({
      studyPlan,
      examProfileId: deps.getState().examFocusId ?? null,
      days,
      dueReviews,
      eligibleTopicIds: deps
        .intelligenceCandidates()
        .filter((item: any) => !item.archived && !item.blockedPrerequisites?.length)
        .map((item: any) => item.topicId),
    });
    renderStudyPlanBuilder();
    focusPlanControl('[data-plan-preview-title]');
  }

  /** Leva à Disponibilidade semanal, que fica dentro de "Ajustar metas e disponibilidade". */
  /** Passo 1 do roteiro: grava a data da prova e redesenha o card. */
  function setRoadmapExamDate(value: string) {
    if (!value) return;
    deps.updateExamBlueprint?.('examDate', value);
    renderStudyPlanBuilder();
  }

  /** Leva às metas ativas, dentro de "Ajustar metas e disponibilidade" na Semana. */
  function openGoalsAdjust() {
    selectPlanningSubtab('semana', { doc: doc as any });
    const fold = doc?.getElementById('metasAdjust');
    if (fold) fold.open = true;
    const goals = doc?.getElementById('metasActiveGoals');
    goals?.scrollIntoView?.({ block: 'start', behavior: scrollBehavior() });
    goals?.querySelector?.('input')?.focus?.({ preventScroll: true });
  }

  function openAvailabilityAdjust() {
    const fold = doc?.getElementById('metasAdjust');
    if (!fold) return;
    fold.open = true;
    const capacity = doc?.getElementById('metasCapacity');
    capacity?.scrollIntoView?.({ block: 'start', behavior: scrollBehavior() });
    capacity?.querySelector?.('input')?.focus?.({ preventScroll: true });
  }

  function clearDailyPlanPreview() {
    dailyPlanPreview = null;
    renderStudyPlanBuilder();
    focusPlanControl('[data-delegated-click="calculateDailyPlanPreview()"]');
  }

  function confirmDailyPlanPreview() {
    if (dailyPlanPreview?.state !== 'proposal') return;
    const studyPlan = latestStudyPlan();
    const result = deps.dailyPlanService.confirm(dailyPlanPreview, studyPlan);
    dailyPlanPreview = null;
    scheduleSave();
    renderStudyPlanBuilder();
    focusPlanControl('[data-delegated-click="calculateDailyPlanPreview()"]');
    showToast(
      `${pluralize(result.createdItems, 'atividade')} criada${result.createdItems === 1 ? '' : 's'} no plano diário.`
    );
  }

  function undoLatestDailyPlanGeneration() {
    const studyPlan = latestStudyPlan();
    const operation = [...(studyPlan?.dailyPlanOperations || [])]
      .reverse()
      .find((item: any) => !item.undoneAt);
    if (!operation) return;
    const result = deps.dailyPlanService.undo(operation, studyPlan);
    scheduleSave();
    renderStudyPlanBuilder();
    if (deps.renderPlanoHoje) deps.renderPlanoHoje();
    showToast(
      result.protectedItems?.length
        ? `${pluralize(result.removedItems, 'atividade')} removida${result.removedItems === 1 ? '' : 's'}; itens executados foram preservados.`
        : 'Criação dos planos diários desfeita.'
    );
  }

  function renderAdaptivePlanningHistory() {
    if (!doc) return;
    const rawContainer = doc.getElementById('adaptivePlanningHistory');
    if (!rawContainer) return;
    const state = deps.getState();
    const entries = [...(state.adaptivePlanningHistory || [])].sort((a, b) =>
      String(b.createdAt).localeCompare(String(a.createdAt))
    );
    const labels: Record<string, string> = {
      suggested: 'Sugestão na prévia',
      applied: 'Aplicado',
      rejected: 'Recusado',
      reverted: 'Revertido',
    };
    mountMemo(
      h(AdaptivePlanningHistory, {
        entries,
        labels,
        latestPlanId: latestStudyPlan()?.id,
        formatMinutes: formatPlanMinutes,
        getSubjectName: deps.getSubjectName,
        renderExplanationHtml: snapshot =>
          renderRecommendationExplanation(snapshot as never, { headingLevel: 4 }),
      }),
      rawContainer
    );
  }

  /**
   * Só repinta quando o conteúdo mudou. O `blur` de um campo redesenha o card no `mousedown` do botão
   * seguinte; trocar o botão por um nó novo ali perde o `click` (a pessoa precisaria clicar duas vezes).
   */
  const lastPaint = new WeakMap<object, string>();
  function mountMemo(vnode: ComponentChildren, el: any) {
    const html = renderToString(vnode as never);
    if (lastPaint.get(el) === html && el.childNodes?.length) return;
    lastPaint.set(el, html);
    mountPreact(vnode, el);
  }

  /** Modo Essencial: coloca "Mostrar …" antes dos blocos avançados recém-renderizados. */
  function decorateReveals(container: any) {
    if (typeof container?.querySelectorAll === 'function') decorateAdvancedReveals(container);
  }

  /** Perfil sem plano: o card do plano (roteiro) abre a subaba; com plano, o Resumo volta ao topo. */
  function placePlanCard(first: boolean) {
    const card = doc?.getElementById('metasPlanning');
    const summary = doc?.getElementById('planExecutionCard');
    if (!card || !summary || !card.parentElement || card.parentElement !== summary.parentElement)
      return;
    // 4 = DOCUMENT_POSITION_FOLLOWING: o Resumo vem depois do card.
    const summaryFollowsCard = Boolean(card.compareDocumentPosition(summary) & 4);
    if (first && !summaryFollowsCard) summary.before(card);
    if (!first && summaryFollowsCard) summary.after(card);
    // A disponibilidade, enquanto fora da dobra, anda junto com o card do plano.
    const capacity = doc?.getElementById('metasCapacity');
    if (
      capacity &&
      capacity.parentElement === card.parentElement &&
      card.nextElementSibling !== capacity
    )
      card.after(capacity);
  }

  function renderStudyPlanBuilder() {
    if (!doc) return;
    const rawContainer = doc.getElementById('examStudyPlan');
    if (!rawContainer) return;
    const contextContainer = doc.getElementById('analysisPlanningContext');
    if (contextContainer && deps.analysisContextBanner) {
      mountPreact(h(HtmlFragment, { html: deps.analysisContextBanner('metas') }), contextContainer);
    }
    renderAdaptivePlanningHistory();
    const latest = latestStudyPlan();

    if (!studyPlanPreview) {
      if (dailyPlanPreview) {
        mountMemo(
          h(DailyPlanPreviewView, {
            proposal: dailyPlanPreview,
            reserveRatio: PLAN_RESERVE_RATIO,
            formatDatePt,
            formatPlanMinutes,
          }),
          rawContainer
        );
        return;
      }
      const activeOperation = [...(latest?.dailyPlanOperations || [])]
        .reverse()
        .find((item: any) => !item.undoneAt);
      const phaseView = phaseStrategyController.view();
      const phaseProposal = latest && !phaseView ? currentPhaseStrategy() : null;
      if (latest) {
        placePlanCard(false);
        // Medidas da semana (as mesmas do Resumo): quanto do plano já tem tarefa marcada.
        const state = deps.getState();
        const marked =
          buildPlanExecution({
            today: todayISO(),
            dailyPlans: state.dailyPlans,
            hoursByDay: state.metas?.horasPorDia,
          }).plannedMinutes ?? 0;
        const missing = Math.max(0, (latest.weeklyPlannedMinutes || 0) - marked);
        const confirmedAt = new Date(latest.confirmedAt).toLocaleString('pt-BR', {
          dateStyle: 'short',
          timeStyle: 'short',
        });
        mountMemo(
          h(ConfirmedPlanActionsView, {
            weeklyPlannedMinutes: latest.weeklyPlannedMinutes,
            markedMinutes: marked,
            missingMinutes: missing,
            confirmedAt,
            examDateLabel: latest.examDate ? formatDatePt(latest.examDate) : 'data não definida',
            hasActiveOperation: Boolean(activeOperation),
            showPhaseProposal: phaseProposal?.state === 'proposal',
            showRevertPhaseStrategy: latest.phaseStrategy?.status === 'applied',
            phaseCooldownReason:
              phaseProposal?.state === 'cooldown'
                ? (phaseProposal as { reason?: string }).reason
                : undefined,
            phaseViewHtml: phaseView
              ? renderPhaseStrategy(phaseView, {
                  preview: phaseView.state === 'proposal',
                  canRevert: false,
                })
              : undefined,
            formatPlanMinutes,
          }),
          rawContainer
        );
        decorateReveals(rawContainer);
        return;
      }
      // Perfil sem plano: o roteiro de 4 passos tem a única ação cheia e vem antes do Resumo vazio.
      placePlanCard(true);
      mountMemo(
        h(StudyPlanRoadmapView, {
          hasExamDate: Boolean(deps.getState().examDate),
          hasHours: isCapacityInformed(deps.getState()),
          hasContent: (deps.getState().subjects || []).some(
            (subject: { archived?: boolean; topics?: unknown[] }) =>
              !subject.archived && (subject.topics || []).length > 0
          ),
          hasPlan: false,
        }),
        rawContainer
      );
      return;
    }

    const plan = studyPlanPreview;
    const totalBlockedCount = plan.blockedTopics?.length || 0;
    const blockedItems = (plan.blockedTopics || []).slice(0, 5).map((item: any) => ({
      id: String(item.id || item.topicName || ''),
      label: String(item.topicName || item.id),
      prerequisitesText: (item.prerequisites || [])
        .map((id: any) => (deps.getTopicName ? deps.getTopicName(id) || id : id))
        .join(', '),
    }));

    if (plan.state === 'insufficient') {
      mountMemo(
        h(StudyPlanInsufficientView, {
          blockedItems,
          totalBlockedCount,
        }),
        rawContainer
      );
      return;
    }

    const planAllocationVisual = buildWeeklyAllocationBarVisual({
      planItems: plan.items || [],
      subjects: deps.getState()?.subjects || [],
      weeklyCapacityMinutes: plan.weeklyAvailableMinutes || plan.weeklyPlannedMinutes || 0,
    });
    const planAllocationBarHtml = renderAllocationBar({
      visual: planAllocationVisual,
      weeklyCapacityMinutes: plan.weeklyAvailableMinutes || 0,
      label: 'Distribuição proposta da capacidade semanal por disciplina',
    });

    const allExamSubjects = deps.getState()?.subjects || [];
    const allocatedSubjectIds = new Set((plan.subjects || []).map((s: any) => s.subjectId));
    const omittedSubjectsCount = Math.max(0, allExamSubjects.length - allocatedSubjectIds.size);

    const phase = plan.examPhase;
    const advice = plan.adaptiveAdvice;
    const adaptiveHtml = renderAdaptiveAllocationAdvice(advice, {
      weeklyPlannedMinutes: plan.weeklyPlannedMinutes,
      weeklyAvailableMinutes: plan.weeklyAvailableMinutes,
      formatMinutes: formatPlanMinutes,
      escapeHtml,
    });
    const phaseAndAdviceHtml = `${renderExamPhase(phase, { escapeHtml })}${adaptiveHtml}`;

    mountMemo(
      h(StudyPlanPreviewView, {
        plan,
        blockedItems,
        totalBlockedCount,
        omittedSubjectsCount,
        allocationBarHtml: planAllocationBarHtml,
        phaseAndAdviceHtml,
        formatPlanMinutes,
      }),
      rawContainer
    );
  }

  return {
    latestStudyPlan,
    getStudyPlanPreview,
    getDailyPlanPreview,
    clearStudyPlanPreviewState,
    clearDailyPlanPreviewState,
    invalidatePreviews,
    studyPlanCandidates,
    buildCurrentStudyPlanProposal,
    calculateStudyPlanPreview,
    clearStudyPlanPreview,
    confirmStudyPlan,
    useAdaptivePlanAdvice,
    rejectAdaptivePlanAdvice,
    revertAdaptivePlanningDecision,
    calculateDailyPlanPreview,
    clearDailyPlanPreview,
    openAvailabilityAdjust,
    openGoalsAdjust,
    setRoadmapExamDate,
    confirmDailyPlanPreview,
    undoLatestDailyPlanGeneration,
    currentPhaseStrategy,
    previewPhaseStrategy,
    cancelPhaseStrategy,
    confirmPhaseStrategy,
    revertPhaseStrategy,
    savePhaseStrategyResult,
    renderStudyPlanBuilder,
    renderAdaptivePlanningHistory,
    phaseStrategyController,
  };
}
