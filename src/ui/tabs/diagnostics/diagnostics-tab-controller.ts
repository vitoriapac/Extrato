import { h } from 'preact';
import { mountPreact } from '../../preact-mount.js';
import { HtmlSlot } from '../../components/HtmlSlot.js';
import { renderNextBestAction as defaultRenderNextBestAction } from '../../renderers/next-best-action-renderer.js';
import { orderByDiagnosisQueue } from '../../../application/diagnostics/build-next-best-action.js';
import { dropSuggestedTopic } from '../../../application/diagnostics/drop-suggested-topic.js';
import { countRemainingTopics, renderTopicUniverse } from '../../performance/topic-universe.js';
import { buildExecutiveSummary as defaultBuildExecutiveSummary } from '../../../application/build-executive-summary.js';
import { renderIntelligentAlerts as defaultRenderIntelligentAlerts } from '../../renderers/overview-renderer.js';
import {
  reconcileAlerts as defaultReconcileAlerts,
  dismissAlert as defaultDismissAlert,
} from '../../../application/alert-lifecycle.js';
import { buildDiagnosisPageModel as defaultBuildDiagnosisPageModel } from '../../../application/diagnostics/build-diagnosis-page-model.js';
import { renderDiagnosisCenter as defaultRenderDiagnosisCenterView } from '../../renderers/diagnosis-renderer.js';
import { renderRecoveryReviewDebt as defaultRenderRecoveryReviewDebt } from '../../renderers/recovery-review-debt-renderer.js';
import { analyzeFocusAndEnergy as defaultAnalyzeFocusAndEnergy } from '../../../domain/analytics/focus-energy-analytics.js';
import { renderPreparationSignals as defaultRenderPreparationSignals } from '../../renderers/preparation-signals-renderer.js';
import { buildDecisionCoherenceReport as defaultBuildDecisionCoherenceReport } from '../../../application/diagnostics/build-decision-coherence-report.js';
import { renderDecisionCoherenceDebug as defaultRenderDecisionCoherenceDebug } from '../../renderers/decision-coherence-debug-renderer.js';
import {
  buildStudyAction as defaultBuildStudyAction,
  recommendationActionLabel as defaultRecommendationActionLabel,
} from '../../../application/recommendations/recommendation-action.js';
import { buildAllocationBalanceViewModel } from '../../../application/analytics/build-allocation-balance-view-model.js';
import {
  computeStateOpportunityCosts,
  formatHourlyReturnHighlights,
} from '../../../domain/analytics/opportunity-cost.js';

export interface DiagnosticsTabControllerOptions {
  document: any;
  getState: () => any;
  scheduleSave: (options?: { silent?: boolean }) => void;
  todayISO: () => string;
  addDays: (iso: string, days: number) => string;
  startOfWeek: (iso: string) => string;
  formatPlanMinutes: (mins: number) => string;
  escapeHtml: (s: string) => string;
  escapeAttr: (s: string) => string;
  pluralize: (count: number, singular: string, plural?: string) => string;
  diasParaRevisao: (dateStr: string) => number | null;
  computeAlertasInteligentes: () => Array<any>;
  computeApprovalMetrics: () => any;
  readinessResult: (metrics: any) => any;
  computeRitmo: () => any;
  computeStudyPriorities: () => Array<any>;
  motivoPrioridade: (priority: any) => string;
  examScopedTopics: () => Array<any>;
  examScopedSubjects: () => Array<any>;
  uniqueTopicsCompletedBetween: (start: string, end: string) => number;
  buildExecutiveSummary?: (opts: any) => any;
  reconcileAlerts?: (alerts: any[], states: any, today: string) => any;
  renderIntelligentAlerts?: (opts: any) => { list: string; overview: string };
  dismissAlert?: (states: any, id: string, today: string, addDays: any, days: number) => any;
  refreshStudyRecommendationItems: () => { candidates: any[] };
  examEvidenceContext: () => any;
  getStudyPlanPreview: () => any;
  currentAchievementProjection: (target?: any, date?: any, candidates?: any) => { model: any };
  buildDiagnosisPageModel?: (opts: any) => any;
  renderDiagnosisCenterView?: (opts: any) => string;
  renderRecoveryReviewDebt?: (opts: any, viewOpts: any) => string;
  analyzeFocusAndEnergy?: (sessions: any[]) => any;
  analysisContextBanner: (context: string) => string;
  renderNextBestAction?: (action: any, opts: any) => string;
  getDailyPriority: (action: any) => any;
  renderPreparationSignals?: (signals: any) => string;
  buildDecisionCoherenceReport?: (opts: any) => any;
  renderDecisionCoherenceDebug?: (report: any, opts: any) => string;
  buildStudyAction?: (recommendation: any, opts: any) => any;
  recommendationActionLabel?: (action: any) => string;
  getCurrentStudyRecommendations: () => any[];
  /** Ids de tópico na ordem da fila do Diagnóstico. */
  diagnosisQueue?: () => string[];
  setCurrentConsolidatedDiagnosis?: (diag: any) => void;
  latestStudyPlan: () => any;
  weeklyStrategyCapacity: () => number;
  locationSearch?: () => string;
}

export function createDiagnosticsTabController(opts: DiagnosticsTabControllerOptions) {
  let currentConsolidatedDiagnosis: any = null;
  const DEFAULT_DIAGNOSIS_FILTERS = { severity: 'all', evidence: 'all', sort: 'queue', search: '' };
  const diagnosisFilters: Record<string, string> = { ...DEFAULT_DIAGNOSIS_FILTERS };
  // Digitar na busca redesenha a lista: o foco e o cursor voltam ao campo depois do desenho.
  let restoreSearchFocus = false;
  let filtersWired = false;
  const reconcileAlerts = opts.reconcileAlerts || defaultReconcileAlerts;
  const renderIntelligentAlerts = opts.renderIntelligentAlerts || defaultRenderIntelligentAlerts;
  const dismissAlert = opts.dismissAlert || defaultDismissAlert;
  const buildExecutiveSummary = opts.buildExecutiveSummary || defaultBuildExecutiveSummary;
  const buildDiagnosisPageModel = opts.buildDiagnosisPageModel || defaultBuildDiagnosisPageModel;
  const renderDiagnosisCenterView =
    opts.renderDiagnosisCenterView || defaultRenderDiagnosisCenterView;
  const renderNextBestAction = opts.renderNextBestAction || defaultRenderNextBestAction;
  const renderRecoveryReviewDebt = opts.renderRecoveryReviewDebt || defaultRenderRecoveryReviewDebt;
  const analyzeFocusAndEnergy = opts.analyzeFocusAndEnergy || defaultAnalyzeFocusAndEnergy;
  const renderPreparationSignals = opts.renderPreparationSignals || defaultRenderPreparationSignals;
  const buildDecisionCoherenceReport =
    opts.buildDecisionCoherenceReport || defaultBuildDecisionCoherenceReport;
  const renderDecisionCoherenceDebug =
    opts.renderDecisionCoherenceDebug || defaultRenderDecisionCoherenceDebug;
  const buildStudyAction = opts.buildStudyAction || defaultBuildStudyAction;
  const recommendationActionLabel =
    opts.recommendationActionLabel || defaultRecommendationActionLabel;

  function renderAlertasInteligentes(): void {
    const container = opts.document.getElementById('alertasInteligentesList');
    const overview = opts.document.getElementById('overviewAttention');
    if (!container && !overview) return;

    const state = opts.getState();
    const reconciliation = reconcileAlerts(
      opts.computeAlertasInteligentes(),
      state.alertStates,
      opts.todayISO()
    );

    if (JSON.stringify(reconciliation.states) !== JSON.stringify(state.alertStates)) {
      state.alertStates = reconciliation.states;
      // Reconciliação feita ao renderizar: grava sem acender o aviso "Salvo".
      opts.scheduleSave({ silent: true });
    }

    const alertas = reconciliation.visible;
    const recommendations = orderByDiagnosisQueue(
      opts.getCurrentStudyRecommendations(),
      opts.diagnosisQueue?.()
    );
    const render = (alerts: typeof alertas) =>
      renderIntelligentAlerts({
        alerts,
        additional: reconciliation.additional,
        currentAction: recommendations[0],
        escapeHtml: opts.escapeHtml,
        escapeAttr: opts.escapeAttr,
      });

    // Pendências atrasadas têm o resumo próprio de Hoje (hojeAtrasadas): a lista de alertas de Hoje não as repete (D-G).
    if (container)
      mountPreact(
        h(HtmlSlot, {
          html: render(
            alertas.filter(
              (alert: { id?: string; topicId?: string | null; subjectId?: string | null }) =>
                alert.id !== 'reviews-overdue' &&
                // O alerta do próprio tópico da sugestão repetiria o "Por quê?" do cartão de estudo (T15).
                !(
                  alert.topicId &&
                  alert.topicId === recommendations[0]?.topicId &&
                  alert.subjectId === recommendations[0]?.subjectId
                )
            )
          ).list,
        }),
        container
      );
    if (overview) mountPreact(h(HtmlSlot, { html: render(alertas).overview }), overview);
  }

  function dismissIntelligentAlert(id: string): void {
    const state = opts.getState();
    state.alertStates = dismissAlert(state.alertStates, id, opts.todayISO(), opts.addDays, 7);
    opts.scheduleSave();
    renderAlertasInteligentes();
  }

  // Dias até a prova e tópicos restantes ficam no cabeçalho do Extrato; a Prontidão e a prioridade do dia
  // têm dono (Leitura da preparação e Hoje), então não há mais cartão "Situação do preparo".
  function renderExecutiveSummary(): void {
    const container = opts.document.getElementById('diagnosisHeaderMeta');
    if (!container) return;
    const state = opts.getState();
    const { cards } = buildExecutiveSummary({
      daysToExam: state.examDate ? (opts.diasParaRevisao(state.examDate) ?? null) : null,
      pace: opts.computeRitmo(),
    });
    const [, exam, pace] = cards;
    container.textContent = [
      exam.value !== '—' ? `${exam.value} ${exam.label}` : '',
      pace.label === 'tópicos restantes' ? `${pace.value} ${pace.label}` : '',
    ]
      .filter(Boolean)
      .join(' · ');
  }

  function renderDiagnosisCenter(): void {
    const container = opts.document.getElementById('diagnosisCenter');
    if (!container) return;

    if (!filtersWired) {
      filtersWired = true;
      container.addEventListener?.('change', (event: any) => {
        const name = event.target?.dataset?.diagnosisFilter;
        if (!name) return;
        diagnosisFilters[name] = event.target.value;
        renderDiagnosisCenter();
      });
      container.addEventListener?.('input', (event: any) => {
        if (!event.target?.matches?.('[data-diagnosis-search]')) return;
        diagnosisFilters.search = event.target.value;
        restoreSearchFocus = true;
        renderDiagnosisCenter();
      });
      container.addEventListener?.('click', (event: any) => {
        const apply = event.target?.closest?.('[data-diagnosis-severity]');
        if (apply) {
          diagnosisFilters.severity = apply.dataset.diagnosisSeverity;
          renderDiagnosisCenter();
          return;
        }
        if (!event.target?.closest?.('[data-diagnosis-reset]')) return;
        Object.assign(diagnosisFilters, DEFAULT_DIAGNOSIS_FILTERS);
        renderDiagnosisCenter();
      });
    }

    const state = opts.getState();
    const { candidates } = opts.refreshStudyRecommendationItems();
    const scoped = opts.examEvidenceContext();
    const studyPlanPreview = opts.getStudyPlanPreview();

    const opportunityCosts =
      studyPlanPreview?.adaptiveAdvice?.state === 'proposal' &&
      !studyPlanPreview.adaptiveAdvice.applied
        ? [studyPlanPreview.adaptiveAdvice]
        : [];

    const projection = opts.currentAchievementProjection(undefined, undefined, candidates).model;
    const currentStudyRecommendations = opts.getCurrentStudyRecommendations();

    const { diagnosis, consolidated, preparationSignals, nextAction, debt } =
      buildDiagnosisPageModel({
        candidates,
        subjects: opts.examScopedSubjects(),
        scope: scoped,
        blueprint: state.examBlueprint,
        globalTarget: state.metas?.metaAprovacao,
        today: opts.todayISO(),
        activeExamTags: state.examBlueprint?.activeExamTags || [],
        recommendations: currentStudyRecommendations,
        opportunityCosts,
        activePlan: opts.latestStudyPlan(),
        weeklyCapacityMinutes: opts.weeklyStrategyCapacity(),
        hoursByDay: state.metas?.horasPorDia || {},
        projection,
      });

    currentConsolidatedDiagnosis = consolidated;
    opts.setCurrentConsolidatedDiagnosis?.(consolidated);

    const diagnosisHtml = renderDiagnosisCenterView({
      model: dropSuggestedTopic(diagnosis, nextAction?.action),
      studyActionForItem: (item: Record<string, any>) => {
        const recommendation = currentStudyRecommendations.find(
          candidate => candidate.subjectId === item.subjectId && candidate.topicId === item.topicId
        );
        const action = buildStudyAction(recommendation, { source: 'diagnosis' });
        return action ? { ...action, label: recommendationActionLabel(action) } : null;
      },
      escapeHtml: opts.escapeHtml,
      escapeAttr: opts.escapeAttr,
      filters: diagnosisFilters,
      nextActionName: nextAction?.topicName || null,
      allocation: Object.fromEntries(
        buildAllocationBalanceViewModel({
          subjects: state.subjects || [],
          sessions: state.studySessions || [],
          blueprint: state.examBlueprint || {},
          today: opts.todayISO(),
          addDays: opts.addDays,
        }).rows.map((row: any) => [row.subjectId, row])
      ),
    });

    const scopedTopics = opts.examScopedTopics();
    const signalCount = (model: any) =>
      (model?.topics || []).filter((item: any) => item.primarySignal).length;
    const withSignal = signalCount(consolidated);
    const universeHtml = renderTopicUniverse({
      inScope: scopedTopics.length,
      remaining: countRemainingTopics(scopedTopics),
      withSignal,
      controlled: consolidated?.summary?.topics?.controlled ?? null,
      inNextAction: Math.max(
        0,
        signalCount(diagnosis?.consolidated) -
          signalCount(dropSuggestedTopic(diagnosis, nextAction?.action)?.consolidated)
      ),
    });

    const secondaryHtml = renderRecoveryReviewDebt(
      { recoveries: preparationSignals.rows.filter((item: any) => item.type === 'recovery'), debt },
      { escapeHtml: opts.escapeHtml }
    );

    const energyAnalysis = analyzeFocusAndEnergy(state.studySessions || []);
    let energyAlertHtml = '';
    if (energyAnalysis.fatigueAlert) {
      // Leitura de uma métrica, não um alerta do app: nota no fluxo, sem faixa de aviso nem ícone.
      energyAlertHtml = `<p class="analytics-note"><strong>Rendimento por turno:</strong> ${opts.escapeHtml(energyAnalysis.fatigueAlert)}</p>`;
    }

    const bpSubjectWeights = new Map<string, number>();
    for (const row of state.examBlueprint?.subjects || []) {
      if (row?.subjectId && Number(row.questionWeight) > 0) {
        bpSubjectWeights.set(row.subjectId, Number(row.questionWeight));
      }
    }
    let hourlyReturnHtml = '';
    // Sem questões registradas o domínio é um valor neutro: "1 h vale +0,17 pt" seria inventado.
    const subjectsWithQuestions = new Set(
      (state.questoes || [])
        .filter(
          (item: { subjectId?: string; resolved?: unknown }) =>
            item?.subjectId && Number(item.resolved) > 0
        )
        .map((item: { subjectId: string }) => item.subjectId)
    );
    if (bpSubjectWeights.size > 0 && subjectsWithQuestions.size > 0) {
      const masterySums = new Map<string, { sum: number; count: number }>();
      for (const c of candidates || []) {
        if (!c?.subjectId || !Number.isFinite(Number(c.mastery))) continue;
        if (!subjectsWithQuestions.has(c.subjectId)) continue;
        const cur = masterySums.get(c.subjectId) || { sum: 0, count: 0 };
        cur.sum += Number(c.mastery);
        cur.count += 1;
        masterySums.set(c.subjectId, cur);
      }
      const subjectMasteryMap = new Map<string, number>();
      for (const [sId, agg] of masterySums.entries()) {
        if (agg.count > 0) subjectMasteryMap.set(sId, agg.sum / agg.count);
      }
      const weightedSubjects = (opts.examScopedSubjects() || [])
        .filter(
          (s: { id: string; name: string }) =>
            bpSubjectWeights.has(s.id) && subjectsWithQuestions.has(s.id)
        )
        .map((s: { id: string; name: string }) => ({
          id: s.id,
          name: s.name,
          questionWeight: bpSubjectWeights.get(s.id),
        }));
      const oppMetrics = computeStateOpportunityCosts(weightedSubjects, subjectMasteryMap);
      const highlight = formatHourlyReturnHighlights(oppMetrics, 2);
      if (highlight) {
        hourlyReturnHtml = `<p class="analytics-note"><strong>Retorno por hora:</strong> ${opts.escapeHtml(highlight)}.</p>`;
      }
    }

    const search = opts.locationSearch ? opts.locationSearch() : '';
    const debugHtml = search.includes('debug=decisions')
      ? renderDecisionCoherenceDebug(
          buildDecisionCoherenceReport({
            trajectory: projection,
            nextBestAction: nextAction,
            examIntelligence: candidates,
            adaptivePlan: opts.latestStudyPlan(),
          }),
          { escapeHtml: opts.escapeHtml }
        )
      : '';

    mountPreact(
      h(HtmlSlot, {
        html:
          opts.analysisContextBanner('hoje') +
          renderNextBestAction(nextAction, {
            escapeHtml: opts.escapeHtml,
            escapeAttr: opts.escapeAttr,
            dailyPriority: opts.getDailyPriority(nextAction),
          }) +
          hourlyReturnHtml +
          energyAlertHtml +
          universeHtml +
          diagnosisHtml +
          `<details class="diagnosis-secondary"><summary>Recuperação e revisões · ${opts.pluralize(debt.count, 'revisão atrasada', 'revisões atrasadas')} na Agenda</summary>${secondaryHtml}</details>` +
          `<details class="diagnosis-method-details"><summary>Como ler esta aba</summary>${renderPreparationSignals(preparationSignals)}<p class="analytics-note">A contagem não altera automaticamente o plano. A relevância vem da prioridade e do impacto já calculados.</p></details>` +
          debugHtml,
      }),
      container
    );

    if (restoreSearchFocus) {
      restoreSearchFocus = false;
      const input = container.querySelector?.('[data-diagnosis-search]') as HTMLInputElement | null;
      if (input) {
        input.focus();
        input.setSelectionRange?.(input.value.length, input.value.length);
      }
    }
  }

  return {
    renderAlertasInteligentes,
    dismissIntelligentAlert,
    renderExecutiveSummary,
    renderDiagnosisCenter,
    getConsolidatedDiagnosis: () => currentConsolidatedDiagnosis,
  };
}
