import { plannedMinutesForPlan } from '../../../application/goals/build-plan-execution.js';
import { showQuestionsSection } from '../questions/questions-section-nav.js';
import { h } from 'preact';
import { render } from 'preact-render-to-string';
import {
  addLocalDays,
  formatLocalDate,
  parseLocalDate as parseCoreLocalDate,
} from '../../../core/date-utils.js';
import { mountPreact, unmountPreact } from '../../preact-mount.js';
import { HtmlSlot } from '../../components/HtmlSlot.js';
import {
  buildConsistencyStrip,
  renderConsistencyStrip,
} from '../../renderers/consistency-strip-renderer.js';
import { QuickStatsGrid, type QuickStatsData } from './QuickStatsGrid.js';
import {
  ExamProgressBar,
  OverviewKpiGrid,
  UpcomingFooterLink,
} from './DashboardOverviewWidgets.js';
import { ExamOthersBadge, type ExamOthersBadgeProps } from '../../components/ExamProfilesPanel.js';
import { buildTopicStatusSummary } from '../../../application/subjects/build-topic-status-summary.js';
import { SubjectProgressList, type SubjectProgressItem } from './SubjectProgressList.js';
import { UpcomingReviewsList, type UpcomingReviewItem } from './UpcomingReviewsList.js';
import { NextActionCard, type NextActionCardProps } from './NextActionCard.js';
import { AllocationBalanceGrid, type AllocationBalanceGridProps } from './AllocationBalanceGrid.js';
import {
  CriticalVulnerabilitiesGrid,
  type CriticalVulnerabilitiesGridProps,
} from './CriticalVulnerabilitiesGrid.js';
import { VolatileMasteryGrid, type VolatileMasteryGridProps } from './VolatileMasteryGrid.js';
import { SyllabusHealthCard, type SyllabusHealthCardProps } from './SyllabusHealthCard.js';
import { PerformanceTrendCard, type PerformanceTrendCardProps } from './PerformanceTrendCard.js';
import {
  CockpitSidebarCards,
  type CockpitSidebarCardsProps,
  TodayGoalCard,
  WeeklyReviewLoadCard,
} from './CockpitSidebarCards.js';
import { subjectColorOf } from '../../../domain/subjects/subject-color.js';
import { buildAllocationBalanceViewModel } from '../../../application/analytics/build-allocation-balance-view-model.js';
import { buildCriticalVulnerabilitiesViewModel } from '../../../application/analytics/build-critical-vulnerabilities-view-model.js';
import { buildVolatileMasteryViewModel } from '../../../application/analytics/build-volatile-mastery-view-model.js';
import { buildSyllabusHealthViewModel } from '../../../application/analytics/build-syllabus-health-view-model.js';
import { buildPerformanceTrendViewModel } from '../../../application/analytics/build-performance-trend-view-model.js';
import { buildCockpitSidebarViewModel } from '../../../application/analytics/build-cockpit-sidebar-view-model.js';
import { buildWeeklyPerformanceBrief } from '../../../application/performance/build-weekly-performance-brief.js';
import { createDashboardHeatmapController } from './dashboard-heatmap-controller.js';
import { buildHeaderViewModel } from '../../../application/analytics/build-header-view-model.js';
import { calculateRollingWeeksConsistency } from '../../../domain/analytics/consistency.js';
import {
  lastWeeklyCloseReadiness,
  readinessWeeklyTrend,
} from '../../../application/analytics/readiness-history.js';
import {
  editalPhaseLabel,
  resolveExamPhase,
  withPreEdital,
} from '../../../domain/planning/adaptive-planning.js';
import {
  buildPreEditalSummary,
  formatPreEditalLine,
} from '../../../domain/planning/pre-edital-summary.js';
import { scrollBehavior } from '../../accessibility.js';
import { renderExamPhaseCompact } from '../../renderers/adaptive-planning-renderer.js';
import { renderCompactHeader, renderHeroHeader } from '../../renderers/header-renderer.js';
import { renderMiniComparisonChart } from '../../performance/weekly-performance-brief-renderer.js';
import { buildExamTodaySignals } from '../../../application/analytics/build-exam-today-signals.js';
import { ExamTodaySignalsView } from '../../renderers/exam-today-renderer.js';
import { setReviewBadge } from '../../pwa-device.js';

/** Props do selo "+N provas": foco manual vem de examFocusOverride; onFocus é o commit do foco. */
export function examOthersBadgeProps(
  state: any,
  setExamFocus?: (id: string | null) => void
): ExamOthersBadgeProps {
  return {
    profiles: state.examProfiles || [],
    focusId: state.examFocusId ?? null,
    manualFocus: Boolean(state.examFocusOverride),
    onFocus: setExamFocus,
    formatDate: (date: string) => date.split('-').reverse().join('/'),
  };
}

export interface DashboardTabControllerDeps {
  /** Registros do concurso ativo: os mesmos de Desempenho, para os números das duas abas baterem. */
  examEvidenceContext?: () => any;
  examScopedSimulations?: () => any[];
  performanceScopedPlans?: (scope: any) => any[];
  entitySubjectId?: (item: any) => string | null;
  document?: any;
  window?: any;
  getState?: () => any;
  todayISO?: () => string;
  parseLocalDate?: (dateStr: string) => any;
  addDays?: (dateStr: string, days: number) => string;
  formatDecimal?: (val: number | null | undefined) => string;
  formatDatePt?: (dateStr: string) => string;
  formatDuration?: (seconds: number) => string;
  pluralize?: (count: number, singular: string, plural?: string) => string;
  escapeHtml?: (text: any) => string;
  escapeAttr?: (text: any) => string;
  recentPerformance?: () => { current?: { accuracy: number | null } | null } | any;
  projectPerformance?: () => { central?: number | null } | any;
  examMatrixRows?: () => any[];
  intelligenceCandidates?: () => any[];
  revisoesAtrasadas?: () => number;
  getRevisoesUnificadas?: () => any[];
  metaHoursToday?: () => number;
  segundosEstudadosHoje?: () => number;
  getTodayPlannedMinutes?: () => number;
  diasParaRevisao?: (dateStr: string) => number | null;
  activateTab?: (tab: string) => void;
  renderAgenda?: () => void;
  getActivityDates?: () => Set<string> | string[];
  getGoalDates?: () => Set<string> | string[] | any;
  getDailyStudySummary?: (dateStr: string, options?: { subjectId?: string }) => any;
  heatmapMetricLevel?: (summary: any, metric: string) => number;
  computeStreak?: (dates: any) => number;
  activeSubjects?: () => any[];
  examScopedSubjects?: () => any[];
  activeTopics?: () => any[];
  subjectProgress?: (subject: any) => number;
  entitySubjectName?: (item: any) => string;
  getTopicName?: (id: string) => string;
  readinessResult?: (metrics?: any) => any;
  computeApprovalMetrics?: () => any;
  setExamFocus?: (id: string | null) => void;
  recordProgressSnapshot?: (pct: number) => void;
  selectSessionHistoryDate?: (dateStr: string) => void;
  planStartDate?: () => string;
  nowISO?: () => string;
  isDemoMode?: boolean | (() => boolean);
  getCurrentStudyRecommendations?: () => any[];
  /** Ids de tópico na ordem da fila do Diagnóstico. */
  diagnosisQueue?: () => string[];
  getLatestStudyPlan?: () => any;
  getDailyPriority?: () => any;
  weeklyStrategyCapacity?: () => number;
  openAssistantPanel?: (
    panel: 'none' | 'quick' | 'copilot' | 'journal' | 'cycle_config' | 'weekly_closing',
    opts?: { sessionId?: string; quickMinutes?: number }
  ) => void;
  openWeeklyClose?: () => void;
  openPlanningPreview?: () => void;
  startGuidedTimerSession?: (opts: any) => any;
  showToast?: (msg: string) => void;
}

export function createDashboardTabController(deps: DashboardTabControllerDeps = {}) {
  const doc = deps.document || (typeof document !== 'undefined' ? document : null);
  const todayISO = deps.todayISO || (() => formatLocalDate(new Date()) || '');
  const parseLocalDate =
    deps.parseLocalDate || ((s: string) => parseCoreLocalDate(s) || new Date(s + 'T12:00:00'));
  const addDays = deps.addDays || ((s: string, d: number) => addLocalDays(s, d) || s);
  const formatDecimal =
    deps.formatDecimal || ((v: any) => (v != null ? Number(v).toLocaleString('pt-BR') : '0'));
  const formatDatePt = deps.formatDatePt || ((s: string) => s);
  const formatDuration = deps.formatDuration || ((s: number) => `${Math.round(s / 60)} min`);
  const pluralize =
    deps.pluralize || ((c: number, s: string, p?: string) => `${c} ${c === 1 ? s : p || s + 's'}`);
  const escapeHtml =
    deps.escapeHtml ||
    ((str: any) =>
      String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;'));
  const escapeAttr = deps.escapeAttr || ((str: any) => String(str ?? '').replace(/"/g, '&quot;'));

  const {
    heatmapTooltip,
    renderHeatmap,
    setHeatmapFilter,
    setHeatmapMode,
    selectHeatmapDay,
    viewSelectedHeatmapSessions,
    toggleStreakActiveDays,
    getStreakView,
  } = createDashboardHeatmapController(deps, {
    doc,
    todayISO,
    parseLocalDate,
    addDays,
    formatDatePt,
    formatDuration,
    pluralize,
    escapeHtml,
    escapeAttr,
  });

  let selectedConsistencyDate: string | null = null;

  function renderConsistencyBlock(state: Record<string, unknown>, today: string): void {
    const consistencyMount = doc?.getElementById('overviewConsistency');
    if (!consistencyMount) return;
    const strip = buildConsistencyStrip({
      sessions: (state.studySessions as Array<Record<string, unknown>>) || [],
      questions: (state.questoes as Array<Record<string, unknown>>) || [],
      today,
    });
    const selectedSummary =
      selectedConsistencyDate && deps.getDailyStudySummary
        ? deps.getDailyStudySummary(selectedConsistencyDate)
        : null;
    const selectedDetail = selectedSummary
      ? heatmapTooltip(selectedSummary)
      : selectedConsistencyDate
        ? formatDatePt(selectedConsistencyDate)
        : '';
    mountPreact(
      h(HtmlSlot, {
        html: renderConsistencyStrip(strip, {
          formatDate: formatDatePt,
          interactive: true,
          selectedDate: selectedConsistencyDate,
          selectedDetail,
        }),
      }),
      consistencyMount
    );
    if (!consistencyMount.dataset.wired) {
      consistencyMount.dataset.wired = 'true';
      consistencyMount.addEventListener('click', (event: Event) => {
        const target = event.target as HTMLElement | null;
        const dayBtn = target?.closest?.('[data-consistency-date]');
        if (dayBtn) {
          const clickedDate = dayBtn.getAttribute('data-consistency-date');
          if (clickedDate) {
            selectedConsistencyDate = selectedConsistencyDate === clickedDate ? null : clickedDate;
            renderConsistencyBlock(deps.getState ? deps.getState() : {}, todayISO());
          }
          return;
        }
        const sessionsBtn = target?.closest?.('[data-consistency-sessions]');
        if (sessionsBtn) {
          const date = sessionsBtn.getAttribute('data-consistency-sessions');
          if (date) deps.selectSessionHistoryDate?.(date);
          return;
        }
        const fullBtn = target?.closest?.('[data-consistency-open-full]');
        if (fullBtn) {
          const date = fullBtn.getAttribute('data-consistency-open-full');
          if (date) selectHeatmapDay(date);
          goToPerformance('heatmapContainer');
        }
      });
    }
  }

  function renderNextActionCardHtml(props: NextActionCardProps): string {
    return render(h(NextActionCard, props));
  }

  function mountNextActionCard(container: Element, props: NextActionCardProps): void {
    mountPreact(h(NextActionCard, props), container);
  }

  function renderQuickStatsHtml(data: QuickStatsData): string {
    return render(h(QuickStatsGrid, data));
  }

  function mountQuickStats(container: Element, data: QuickStatsData): void {
    mountPreact(h(QuickStatsGrid, data), container);
  }

  function renderProgressBarsHtml(subjects: SubjectProgressItem[]): string {
    return render(h(SubjectProgressList, { subjects }));
  }

  function mountProgressBars(container: Element, subjects: SubjectProgressItem[]): void {
    mountPreact(h(SubjectProgressList, { subjects }), container);
  }

  function renderUpcomingListHtml(items: UpcomingReviewItem[]): string {
    return render(h(UpcomingReviewsList, { items }));
  }

  function mountUpcomingList(container: Element, items: UpcomingReviewItem[]): void {
    mountPreact(h(UpcomingReviewsList, { items }), container);
  }

  function renderAllocationBalanceHtml(props: AllocationBalanceGridProps): string {
    return render(h(AllocationBalanceGrid, props));
  }

  function mountAllocationBalance(container: Element, props: AllocationBalanceGridProps): void {
    mountPreact(h(AllocationBalanceGrid, props), container);
  }

  function renderCriticalVulnerabilitiesHtml(props: CriticalVulnerabilitiesGridProps): string {
    return render(h(CriticalVulnerabilitiesGrid, props));
  }

  function mountCriticalVulnerabilities(
    container: Element,
    props: CriticalVulnerabilitiesGridProps
  ): void {
    mountPreact(h(CriticalVulnerabilitiesGrid, props), container);
  }

  function renderVolatileMasteryHtml(props: VolatileMasteryGridProps): string {
    return render(h(VolatileMasteryGrid, props));
  }

  function mountVolatileMastery(container: Element, props: VolatileMasteryGridProps): void {
    mountPreact(h(VolatileMasteryGrid, props), container);
  }

  function mountSyllabusHealth(container: Element, props: SyllabusHealthCardProps): void {
    mountPreact(h(SyllabusHealthCard, props), container);
  }

  function mountPerformanceTrend(container: Element, props: PerformanceTrendCardProps): void {
    mountPreact(h(PerformanceTrendCard, props), container);
  }

  /** "A prova hoje": nota projetada × meta, mínimos no último simulado e pendências atrasadas. */
  function renderExamToday(hasConfigured: boolean, state: any): void {
    const section = doc?.getElementById('overviewExamToday');
    const grid = doc?.getElementById('overviewExamTodaySignals');
    if (!section || !grid) return;
    section.hidden = !hasConfigured;
    if (!hasConfigured) return;
    let calibration = null;
    try {
      calibration = deps.projectPerformance?.()?.calibration ?? null;
    } catch {
      calibration = null;
    }
    mountPreact(
      h(
        ExamTodaySignalsView,
        buildExamTodaySignals({
          calibration,
          simulations: state.simulados || [],
          blueprint: state.examBlueprint || {},
          subjects: state.subjects || [],
          overdue: deps.revisoesAtrasadas?.() ?? 0,
          questions: examScope().questions,
          today: todayISO(),
        })
      ),
      grid
    );
    if (!grid.dataset.wired) {
      grid.dataset.wired = 'true';
      grid.addEventListener('click', (event: Event) => {
        const button = (event.target as HTMLElement | null)?.closest?.('[data-signal-tab]');
        const tab = button?.getAttribute('data-signal-tab');
        if (tab) navigateKpi(tab);
      });
    }
  }

  function mountCockpitSidebar(container: Element, props: CockpitSidebarCardsProps): void {
    mountPreact(h(CockpitSidebarCards, props), container);
  }

  function renderCockpitDecisionGrids(): void {
    if (!doc) return;
    const state = deps.getState ? deps.getState() : {};
    const today = todayISO();

    const hasConfigured = Boolean(
      state.examDate ||
      (Array.isArray(state.subjects) && state.subjects.length > 0) ||
      (Array.isArray(state.studyPlans) && state.studyPlans.length > 0) ||
      (Array.isArray(state.studySessions) && state.studySessions.length > 0)
    );

    // Gestão de visibilidade de seções secundárias no estado zero para evitar sobrecarga de alertas vazios
    const decisionGrids = doc.querySelector('.cockpit-decision-grids');
    if (decisionGrids) {
      (decisionGrids as HTMLElement).hidden = !hasConfigured;
    }

    const performanceGrid = doc.querySelector('.cockpit-performance-grid');
    if (performanceGrid) {
      (performanceGrid as HTMLElement).hidden = !hasConfigured;
    }

    const reviewLoadSlot = doc.getElementById('cockpitReviewLoadMount');
    if (reviewLoadSlot) (reviewLoadSlot as HTMLElement).hidden = !hasConfigured;

    const analyticsDisclosure = doc.getElementById('cockpitAnalyticsDisclosure');
    if (analyticsDisclosure) {
      analyticsDisclosure.hidden = !hasConfigured;
    }
    renderExamToday(hasConfigured, state);

    // Camada 2: Saúde do Edital por Disciplina
    const healthMount = doc.getElementById('cockpitSyllabusHealthMount');
    if (healthMount) {
      healthMount.hidden = !hasConfigured;
      if (hasConfigured) {
        const { questions, simulations } = examScope();
        const healthModel = buildSyllabusHealthViewModel(state, today, { questions, simulations });
        mountSyllabusHealth(healthMount, {
          model: healthModel,
          onNavigateSubjects: () => navigateKpi('disciplinas'),
        });
      }
    }

    // Camada 2: Tendência de Desempenho (Questões & Simulados)
    const perfMount = doc.getElementById('cockpitPerformanceMount');
    if (perfMount) {
      perfMount.hidden = !hasConfigured;
      if (hasConfigured) {
        const perfModel = buildPerformanceTrendViewModel(state, today, {
          questions: examScope().questions,
        });
        mountPerformanceTrend(perfMount, {
          model: perfModel,
          onNavigateQuestions: () => navigateKpi('questoes'),
        });
      }
    }

    // Meta diária e questões ficam dentro de "Próxima ação"; Carga de Revisões na coluna de Atenção
    const sidebarModel = buildCockpitSidebarViewModel(state, today, {
      goalMinutes: (deps.metaHoursToday?.() ?? 0) * 60,
      planMinutes: deps.getTodayPlannedMinutes?.() ?? 0,
      reviews: deps.getRevisoesUnificadas?.() ?? [],
      overdueCount: deps.revisoesAtrasadas?.(),
    });

    const todayGoalMount = doc.getElementById('cockpitTodayGoalMount');
    if (todayGoalMount) {
      mountPreact(
        h(TodayGoalCard, { data: sidebarModel.todayGoal, variant: 'inline' }),
        todayGoalMount
      );
    }

    const reviewLoadMount = doc.getElementById('cockpitReviewLoadMount');
    if (reviewLoadMount) {
      mountPreact(h(WeeklyReviewLoadCard, { data: sidebarModel.reviewLoad }), reviewLoadMount);
    }

    // Suporte legado se cockpitRightColumnMount ainda existir em algum lugar
    const rightMount = doc.getElementById('cockpitRightColumnMount');
    if (rightMount) {
      mountCockpitSidebar(rightMount, {
        model: sidebarModel,
      });
    }

    const scoped = examScope();
    const weeklyBrief = buildWeeklyPerformanceBrief({
      today,
      questions: scoped.questions,
      sessions: scoped.sessions,
      dailyPlans: scoped.dailyPlans,
      reviews: scoped.reviews,
      simulations: scoped.simulations,
      subjects: state.subjects || [],
      ...(deps.entitySubjectId ? { subjectIdFor: deps.entitySubjectId } : {}),
      overdueReviewsCount: deps.revisoesAtrasadas?.(),
    });

    // Comparativo visual ao lado do resumo: o texto interpreta, o gráfico traz os números.
    const compareMount = doc.getElementById('overviewWeekCompare');
    if (compareMount) {
      const hasWeek =
        weeklyBrief.hasActivity ||
        weeklyBrief.previous.studiedMinutes > 0 ||
        weeklyBrief.previous.resolved > 0;
      compareMount.hidden = !hasConfigured || !hasWeek;
      mountPreact(
        hasConfigured && hasWeek
          ? h(HtmlSlot, {
              html: renderMiniComparisonChart(
                [
                  // O acerto da Visão geral é o de 30 dias; o da semana fica em Desempenho.
                  ...weeklyBrief.chartMetrics.filter(metric => metric.key !== 'accuracy'),
                  ...(weeklyBrief.adherenceMetric ? [weeklyBrief.adherenceMetric] : []),
                ],
                escapeHtml
              ),
            })
          : null,
        compareMount
      );
    }

    const periodEl = doc.getElementById('overviewWeeklyPeriod');
    if (periodEl) {
      periodEl.textContent = weeklyBrief.periodLabel;
      periodEl.hidden = !hasConfigured;
    }

    const note = doc.getElementById('overviewClosingNote');
    if (note) {
      note.textContent = weeklyBrief.shortParagraph;
      note.hidden = !hasConfigured;
    }

    // O mural histórico mora em Desempenho > Consistência; a Visão geral mostra só as últimas 4 semanas.
    renderHeatmap();
    renderConsistencyBlock(state, today);

    const openCopilotBtn = doc.getElementById('overviewOpenCopilot') as HTMLElement | null;
    if (openCopilotBtn) {
      openCopilotBtn.hidden = !hasConfigured;
      if (!openCopilotBtn.dataset.wired) {
        openCopilotBtn.dataset.wired = 'true';
        openCopilotBtn.addEventListener('click', () => {
          deps.openAssistantPanel?.('copilot');
        });
      }
    }

    // 1. Balanço de Alocação de Tempo vs. Peso no Edital
    const allocMount = doc.getElementById('cockpitAllocationMount');
    if (allocMount) {
      const allocModel = buildAllocationBalanceViewModel({
        subjects: state.subjects || [],
        sessions: state.studySessions || [],
        blueprint: state.examBlueprint || {},
        today,
        addDays,
      });
      mountAllocationBalance(allocMount, {
        model: allocModel,
        onNavigatePlanning: () => navigateKpi('metas'),
      });
    }

    // 2. Radar de Vulnerabilidades Críticas
    const vulMount = doc.getElementById('cockpitVulnerabilitiesMount');
    if (vulMount) {
      const vulModel = buildCriticalVulnerabilitiesViewModel({
        subjects: state.subjects || [],
        blueprint: state.examBlueprint || {},
        // O estado não guarda métricas por tópico; vêm dos mesmos candidatos que alimentam a matriz da prova.
        metricsByTopic: Object.fromEntries(
          (deps.intelligenceCandidates ? deps.intelligenceCandidates() : []).map((item: any) => [
            item.topicId,
            // A matriz de domínio lê { value }; os candidatos trazem o número direto.
            {
              mastery: item.mastery == null ? null : { value: item.mastery },
              retention: item.retention == null ? null : { value: item.retention },
              trend: item.trend,
              priority: item.score == null ? null : { value: item.score },
            },
          ])
        ),
        activeExamTags: state.examBlueprint?.activeExamTags || [],
        limit: 4,
      });
      mountCriticalVulnerabilities(vulMount, {
        model: vulModel,
        onTrainTopic: (_topicId, _subjectId) => navigateKpi('questoes'),
        onViewIntelligence: () => goToPerformance('examIntelligenceHub'),
      });
    }

    // 3. Diagnóstico de Domínio Volátil / Falsa Consolidação
    const volMount = doc.getElementById('cockpitVolatileMount');
    if (volMount) {
      const volModel = buildVolatileMasteryViewModel({
        subjects: state.subjects || [],
        questoes: state.questoes || [],
        limit: 4,
      });
      mountVolatileMastery(volMount, {
        model: volModel,
        onScheduleReview: (_topicId, _subjectId) => navigateKpi('agenda'),
        onViewRetentionAnalysis: () => goToPerformance('topicRetentionDashboard'),
      });
    }
  }

  // Os cards de decisão moram em Desempenho: o link leva à seção, não só à aba.
  function goToPerformance(sectionId: string): void {
    navigateKpi('desempenho');
    setTimeout(
      () =>
        doc
          ?.getElementById(sectionId)
          ?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' }),
      150
    );
  }

  // Mesmo recorte de Desempenho (concurso ativo); sem o seletor, o estado inteiro.
  function examScope() {
    const state = deps.getState ? deps.getState() : {};
    const scope = deps.examEvidenceContext?.();
    if (!scope)
      return {
        questions: state.questoes || [],
        sessions: state.studySessions || [],
        reviews: state.reviewAgenda || [],
        dailyPlans: state.dailyPlans || [],
        simulations: state.simulados || [],
      };
    return {
      questions: scope.questions?.included || [],
      sessions: scope.sessions?.included || [],
      reviews: scope.reviews?.included || [],
      dailyPlans: deps.performanceScopedPlans?.(scope) ?? state.dailyPlans ?? [],
      simulations: deps.examScopedSimulations?.() ?? state.simulados ?? [],
    };
  }

  function renderKPIs(): void {
    if (!doc) return;
    const grid = doc.getElementById('kpiGrid');
    if (!grid) return;

    const state = deps.getState ? deps.getState() : { questoes: [], metas: { metaAprovacao: 80 } };
    const resolved = (state.questoes || []).reduce(
      (n: number, q: any) => n + (Number(q.resolved) || 0),
      0
    );
    const accuracy = deps.recentPerformance ? deps.recentPerformance().current?.accuracy : null;
    const simulations = deps.projectPerformance ? deps.projectPerformance().central : null;
    const late = deps.revisoesAtrasadas ? deps.revisoesAtrasadas() : 0;
    const target = state.metas?.metaAprovacao ?? 80;

    const hasResults = accuracy != null;
    // Sem nenhum registro, cinco indicadores em "—" e 0 só confundem quem está começando.
    grid.hidden = !resolved && !hasResults && simulations == null && !late;
    if (grid.hidden) {
      unmountPreact(grid);
      return;
    }
    const shown = (value: any) => (value == null ? '—' : `${formatDecimal(value)}%`);

    mountPreact(
      h(OverviewKpiGrid, {
        resolvedLabel: formatDecimal(resolved),
        accuracyLabel: shown(accuracy),
        accuracyToneClass: hasResults ? (accuracy >= target ? 'ok' : 'warn') : '',
        simulationsLabel: shown(simulations),
        lateCount: late,
        targetPercent: target,
      }),
      grid
    );
  }

  function renderExamProgress(): void {
    if (!doc) return;
    const el = doc.getElementById('examProgress');
    if (!el) return;

    const state = deps.getState ? deps.getState() : {};
    if (!state.examDate) {
      el.style.display = 'none';
      return;
    }
    el.style.display = 'grid';
    const today = todayISO();
    const start = deps.planStartDate ? deps.planStartDate() : today;
    const exam = state.examDate;

    const diff = (a: any, b: any) =>
      Math.max(0, Math.round((Number(parseLocalDate(b)) - Number(parseLocalDate(a))) / 86400000));
    const total = Math.max(1, diff(start, exam));
    const elapsed = Math.min(total, diff(start, today));
    const pct = Math.max(0, Math.min(100, Math.round((elapsed / total) * 100)));

    mountPreact(
      h(ExamProgressBar, {
        percent: pct,
        elapsedDays: elapsed,
        totalDays: total,
      }),
      el
    );
  }

  function renderExamCountdown(): void {
    if (!doc) return;
    const state = deps.getState ? deps.getState() : {};
    const input = doc.getElementById('examDateInput') as HTMLInputElement | null;
    const editorWrap = doc.getElementById('examDateEditorWrap') as HTMLElement | null;
    const displayEl = doc.getElementById('examDateDisplay') as HTMLElement | null;
    if (input && (!editorWrap || editorWrap.hidden) && doc.activeElement !== input) {
      input.value = state.examDate || '';
    }
    if (displayEl) {
      displayEl.textContent = state.examDate
        ? state.examDate.split('-').reverse().join('/')
        : 'Não definida';
    }
    const fig = doc.getElementById('examCountdownFigure');
    renderExamProgress();
    const othersMount = doc.getElementById('examOthersBadgeMount');
    if (othersMount)
      mountPreact(h(ExamOthersBadge, examOthersBadgeProps(state, deps.setExamFocus)), othersMount);
    if (!fig) return;

    if (!state.examDate) {
      if (state.examBlueprint?.preEdital) {
        const line = formatPreEditalLine(
          buildPreEditalSummary({
            state,
            today: todayISO(),
            topics: deps.activeTopics?.() ?? [],
            retention: deps.computeApprovalMetrics?.()?.retencao,
          })
        );
        // Cada item é um span nowrap: em tela estreita a linha quebra entre itens, sem cortar.
        fig.textContent = '';
        line.split(' · ').forEach((item, i) => {
          if (i) fig.append(' · ');
          const span = doc.createElement('span');
          span.className = 'exam-countdown-item';
          span.textContent = item;
          fig.append(span);
        });
      } else fig.textContent = 'defina a data da prova';
      fig.classList.remove('urgent');
      return;
    }
    const dias = deps.diasParaRevisao ? deps.diasParaRevisao(state.examDate) : null;
    fig.classList.toggle('urgent', dias !== null && dias <= 7);
    if (dias === null) fig.textContent = '';
    else if (dias < 0) fig.textContent = 'prova foi há ' + pluralize(Math.abs(dias), 'dia');
    else if (dias === 0) fig.textContent = 'a prova é hoje!';
    else fig.textContent = 'faltam ' + pluralize(dias, 'dia') + ' para a prova';
  }

  function navigateKpi(tab: string, filter?: string): void {
    if (deps.activateTab) deps.activateTab(tab);
    if (tab === 'agenda' && filter === 'overdue' && doc) {
      const select = doc.getElementById('agendaFilterStatus') as HTMLSelectElement | null;
      if (select) {
        select.value = 'Atrasadas';
        if (deps.renderAgenda) deps.renderAgenda();
      }
    }
    if (!doc) return;
    if (tab === 'questoes' && filter === 'simulations') showQuestionsSection(doc, 'simulados');
    // A lista unificada, na Agenda, soma Calendário + Agenda: o mesmo total do KPI.
    const target =
      tab === 'agenda' && filter === 'overdue'
        ? doc.getElementById('agendaAtrasadasCard')
        : tab === 'questoes' && filter === 'simulations'
          ? doc.getElementById('addSimuladoRowBtn')
          : null;
    (target || doc.getElementById('panel-' + tab))?.scrollIntoView({
      behavior: scrollBehavior(),
      block: 'start',
    });
  }

  // Opens the place where the missing readiness factor gets its first evidence (F8).
  function unlockReadinessFactor(factor: string): void {
    const destinations: Record<string, [string, string | null]> = {
      coverage: ['disciplinas', null],
      mastery: ['questoes', 'addQuestaoRowBtn'],
      retention: ['agenda', null],
      consistency: ['hoje', 'timerSubjectSelect'],
      simulations: ['questoes', 'addSimuladoRowBtn'],
    };
    const [tab, controlId] = destinations[factor] || [];
    if (!tab) return;
    if (deps.activateTab) deps.activateTab(tab);
    const control = controlId ? (doc?.getElementById(controlId) as HTMLElement | null) : null;
    if (control?.tagName === 'BUTTON') control.click();
    else control?.focus();
  }

  function renderHeader(): void {
    if (!doc) return;
    const state = deps.getState ? deps.getState() : {};
    const topics = deps.activeTopics ? deps.activeTopics() : [];
    const total = topics.length;
    const done = topics.filter((t: any) => t.status === 'Concluído').length;
    const andamento = topics.filter((t: any) => t.status === 'Em andamento').length;
    const pct = total ? Math.round((done / total) * 100) : 0;

    const readiness =
      deps.readinessResult && deps.computeApprovalMetrics
        ? deps.readinessResult(deps.computeApprovalMetrics())
        : { value: null, statusLabel: '', summary: '' };
    const statAndamentoEl = doc.getElementById('statAndamento');
    const statConcluidoEl = doc.getElementById('statConcluido');
    if (statAndamentoEl) statAndamentoEl.textContent = String(andamento);
    if (statConcluidoEl) statConcluidoEl.textContent = String(done);

    const today = todayISO();
    const revisoesPrevistas =
      (state.calendar || []).filter((c: any) => c.date >= today && c.status !== 'Concluído')
        .length +
      (state.reviewAgenda || []).filter((a: any) => a.date >= today && a.status !== 'Concluído')
        .length;
    setReviewBadge(
      (state.reviewAgenda || []).filter(
        (a: any) => a.date && a.date <= today && a.status !== 'Concluído'
      ).length
    );
    const activityDates = deps.getActivityDates ? deps.getActivityDates() : new Set<string>();
    const rollingWeeks = calculateRollingWeeksConsistency({
      activeDates: activityDates,
      today,
      windowWeeks: 12,
      minActiveDaysPerWeek: state.metas?.consistenciaSemanal ?? 3,
    });
    const model = buildHeaderViewModel({
      readiness,
      subjects: state.subjects || [],
      topics,
      upcomingReviews: revisoesPrevistas,
      streak: deps.computeStreak ? deps.computeStreak(activityDates) : 0,
      rollingWeeksSummary: rollingWeeks.summaryText,
      examDate: state.examDate || '',
      planNumber: doc.getElementById('planNumber')?.textContent || '',
      today,
      lastClose: lastWeeklyCloseReadiness(
        state.readinessSnapshots || [],
        state.examBlueprint?.activeExamTags || [],
        today
      ),
    });
    const readinessTrend = readinessWeeklyTrend(
      state.readinessSnapshots || [],
      state.examBlueprint?.activeExamTags || [],
      today,
      8,
      model.readiness.value
    );
    renderHeroHeader({ ...model, readinessTrend }, { document: doc });
    const todayPlan = (state.dailyPlans || []).find(
      (plan: { date?: string }) => plan?.date === today
    );
    const todayPlanMinutes = todayPlan ? plannedMinutesForPlan(todayPlan) : 0;
    renderCompactHeader(
      {
        ...model,
        todayStudy: {
          seconds: deps.segundosEstudadosHoje?.() ?? 0,
          // Com plano de hoje, a meta é ele (a reserva deixa o plano abaixo das horas informadas e o
          // cabeçalho mostrava 1 h 30 contra 1 h 16 no plano); sem plano, as horas do dia.
          goalSeconds:
            todayPlanMinutes > 0
              ? todayPlanMinutes * 60
              : Math.round((deps.metaHoursToday?.() ?? 0) * 3600),
        },
      },
      { document: doc, formatDate: formatDatePt }
    );

    if (deps.recordProgressSnapshot) deps.recordProgressSnapshot(pct);
    renderExamCountdown();
    const emptyCta = doc.getElementById('demoEmptyCta');
    if (emptyCta) {
      const demoBanner = doc.getElementById('demoBanner');
      const inDemo = Boolean(demoBanner && !demoBanner.hidden);
      emptyCta.hidden =
        inDemo ||
        (state.subjects?.length || 0) > 0 ||
        (state.studySessions?.length || 0) > 0 ||
        (state.studyPlans?.length || 0) > 0 ||
        Boolean(state.dailyPlans?.some((p: any) => p.items?.length > 0));
    }
  }

  // Lives in Desempenho > Progresso e conquistas since C2; rendered with that tab, not the overview.
  function renderSubjectProgressBars(): void {
    if (!doc) return;
    const bars = doc.getElementById('progressBars');
    const getSubjects = deps.examScopedSubjects || deps.activeSubjects;
    if (bars && getSubjects) {
      const allSubjects = getSubjects();
      mountProgressBars(
        bars,
        allSubjects.map((s: any) => ({
          id: s.id,
          name: s.name,
          colorSlot: subjectColorOf(s, allSubjects),
          percentage: deps.subjectProgress ? deps.subjectProgress(s) : 0,
        }))
      );
    }
  }

  function renderDashboard(): void {
    if (!doc) return;
    const state = deps.getState ? deps.getState() : {};
    const phaseDays =
      state.examDate && deps.diasParaRevisao ? deps.diasParaRevisao(state.examDate) : null;
    const phaseChip = doc.getElementById('examPhaseChip');
    if (phaseChip) {
      phaseChip.textContent = editalPhaseLabel({
        examDate: state.examDate,
        preEdital: state.examBlueprint?.preEdital,
        phaseLabel: resolveExamPhase(phaseDays)?.label,
      });
      phaseChip.title = state.examDate
        ? 'Edital publicado: a fase conta os dias até a prova.'
        : 'Edital ainda não publicado: estudo da base comum, sem data de prova.';
      phaseChip.hidden = !phaseChip.textContent;
    }
    const phaseContainer = doc.getElementById('overviewExamPhase');
    if (phaseContainer) {
      const phase = withPreEdital(resolveExamPhase(phaseDays), state.examBlueprint?.preEdital);
      mountPreact(
        h(HtmlSlot, {
          html: renderExamPhaseCompact(phase, {
            escapeHtml,
          }),
        }),
        phaseContainer
      );
    }
    const topics = deps.activeTopics ? deps.activeTopics() : [];
    const qs = doc.getElementById('quickStats');
    if (qs) mountQuickStats(qs, buildTopicStatusSummary(topics));

    const today = todayISO();
    const entitySubjectName = deps.entitySubjectName || ((item: any) => item?.subject || '—');
    const getTopicName = deps.getTopicName || (() => 'Tópico');

    const calItems = (state.calendar || [])
      .filter((c: any) => c.date >= today)
      .map((c: any) => ({
        id: c.id,
        date: c.date,
        dateFormatted: formatDatePt(c.date),
        subject: entitySubjectName(c),
        label: c.reviewType && c.reviewType !== '—' ? c.reviewType : 'Tarefa de estudo',
        status: c.status,
        origem: 'Calendário',
      }));
    const agendaItems = (state.reviewAgenda || [])
      .filter((a: any) => a.date >= today)
      .map((a: any) => ({
        id: a.id,
        date: a.date,
        dateFormatted: formatDatePt(a.date),
        subject: entitySubjectName(a),
        label: `${a.topicId ? getTopicName(a.topicId) : a.topic || 'Tópico'} · ${a.tipo}`,
        status: a.status,
        origem: 'Agenda de Revisões',
      }));

    const allUpcoming = [...calItems, ...agendaItems].sort((a, b) => a.date.localeCompare(b.date));

    const ul = doc.getElementById('upcomingList');
    const title = doc.getElementById('upcomingTitle');
    const footer = doc.getElementById('upcomingFooter');
    if (title) title.textContent = `Próximas · ${allUpcoming.length}`;
    if (ul) {
      // Todos os itens: "Mostrar mais" é do montador de listas (#upcomingList).
      mountUpcomingList(ul, allUpcoming);
    }
    if (footer) {
      mountPreact(h(UpcomingFooterLink, { visible: allUpcoming.length > 0 }), footer);
    }

    renderCockpitDecisionGrids();
  }

  return {
    renderNextActionCardHtml,
    mountNextActionCard,
    renderQuickStatsHtml,
    mountQuickStats,
    renderProgressBarsHtml,
    renderSubjectProgressBars,
    mountProgressBars,
    renderUpcomingListHtml,
    mountUpcomingList,
    renderAllocationBalanceHtml,
    mountAllocationBalance,
    renderCriticalVulnerabilitiesHtml,
    mountCriticalVulnerabilities,
    renderVolatileMasteryHtml,
    mountVolatileMastery,
    mountSyllabusHealth,
    mountCockpitSidebar,
    renderCockpitDecisionGrids,
    renderKPIs,
    renderExamProgress,
    renderExamCountdown,
    navigateKpi,
    unlockReadinessFactor,
    heatmapTooltip,
    renderHeatmap,
    setHeatmapFilter,
    setHeatmapMode,
    selectHeatmapDay,
    viewSelectedHeatmapSessions,
    toggleStreakActiveDays,
    getStreakView,
    renderHeader,
    renderDashboard,
  };
}
