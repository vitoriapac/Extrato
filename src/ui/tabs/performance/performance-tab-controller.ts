import { h } from 'preact';
import { revealAdvanced } from '../../essential-mode.js';
import { mountPreact } from '../../preact-mount.js';
import { HtmlSlot } from '../../components/HtmlSlot.js';
import { PerformancePageShell } from './PerformancePageShell.js';
import {
  PROOF_SECTIONS,
  resolvePerformanceRange,
  updatePerformanceViewState,
} from '../../../application/performance/performance-view-state.js';
import { buildPerformancePageModel } from '../../../application/performance/build-performance-page-model.js';
import {
  renderPerformanceChromeHtml,
  renderPerformanceDefaultBody,
  renderPerformancePage,
} from '../../performance/performance-page.js';
import { PerformancePageNav } from '../../performance/PerformancePageNav.js';
import { renderPerformanceSection } from '../../performance/render-performance-section.js';
import { createPerformanceAnalyticsController } from '../../controllers/performance-analytics-controller.js';
import { renderProgressChart as renderProgressChartView } from '../../renderers/study-charts-renderer.js';
import { compareStudyBySleep } from '../../../domain/sleep-log.js';
import { NARROW_CHART_BREAKPOINT } from '../../primitives/charts/chart-size.js';
import { fitCharts, watchCharts } from '../../performance/chart-fit.js';
import { buildShiftEnergyViewModel } from '../../../application/analytics/build-shift-energy-view-model.js';
import { decorateTermHints } from '../../essential-mode.js';
import { buildCutoffReference } from '../../../domain/analytics/cutoff-reference.js';
import { routeOfSection, sectionFromRoute } from '../../performance/performance-route.js';
import {
  createPerformanceViewStore,
  recordProgressSnapshot as recordProgressSnapshotInState,
} from './performance-view-store.js';
import { assessBeginner } from '../../../domain/analytics/beginner-gate.js';
import { renderBeginnerState } from '../../performance/performance-beginner-state.js';
import {
  detectCareerCluster,
  aggregateRecentActivity,
  calculateCareerBenchmarkComparison,
  type CareerClusterId,
} from '../../../domain/analytics/career-benchmarks.js';

export interface PerformanceTabControllerDeps {
  document?: any;
  window?: any;
  getState: () => any;
  todayISO: () => string;
  formatDatePt: (dateStr: string) => string;
  formatDecimal?: (val: number | null | undefined) => string;
  escapeHtml: (text: any) => string;
  escapeAttr: (text: any) => string;
  examEvidenceContext: () => any;
  examScopedSubjects: () => any[];
  examScopedSimulations: () => any[];
  currentAchievementProjection?: () => {
    model: any;
    weeklyCapacityMinutes?: number;
    adherenceContext?: any;
  };
  achievementProjectionHistory?: (snapshots: any[], tags: string[], today: string) => any[];
  recoveryController?: { preview: (model: any) => any; revert?: (id: string) => Promise<any> };
  readinessResult?: (metrics: any) => any;
  computeApprovalMetrics?: () => any;
  intelligenceCandidates?: () => any[];
  /** Ids dos tópicos na ordem dos cards do Diagnóstico. */
  diagnosisOrder?: () => string[];
  /** A mesma próxima melhor ação de Hoje, para a leitura da preparação. */
  nextBestAction?: () => any;
  /** Prioridade do dia para a ação: traz a atividade pendente do Plano de hoje. */
  getDailyPriority?: (action: any) => any;
  /** Total de pendências atrasadas (revisões + tarefas), o mesmo da Visão geral e da Agenda. */
  overdueCount?: () => number;
  entitySubjectId?: (item: any) => string | null;
  simuladoEffectiveCounts?: (simulado: any) => any;
  localDateFromTimestamp?: (timestamp: any) => string;
  topicMasteryIndex?: (subjectId: string, topicId: string) => any;
  topicRetentionScore?: (subjectId: string, topicId: string) => any;
  buildTopicExamProfile?: (options: any) => any;
  topicHistoryService?: { list: (options: any) => any[] };
  analysisContextBanner?: (section: string) => string;
  renderExamIntelligenceSection?: () => void;
  projectionController?: { simulate: (scenario: any) => any };
  renderProjectionScenarioResult?: (result: any, options: any) => string;
  applyConfirmedRecoveryPlan?: (sig: string) => void;
  render?: (tab: string) => void;
  activateTab?: (tab: string) => void;
  activeSubjects?: () => any[];
  subjectRadarModel?: (subject: any) => any;
  isDemoMode?: () => boolean;
  /** Estado de visão compartilhado com o bootstrap (seção, período, filtros). */
  viewStore?: ReturnType<typeof createPerformanceViewStore>;
}

export function createPerformanceTabController(deps: PerformanceTabControllerDeps) {
  const doc = deps.document || (typeof document !== 'undefined' ? document : null);
  const escapeHtml = deps.escapeHtml;
  const escapeAttr = deps.escapeAttr;
  const formatDatePt = deps.formatDatePt;
  const todayISO = deps.todayISO;

  // Estado de visão: o bootstrap passa o seu (lido antes de esta aba carregar); testes usam um próprio.
  const viewStore =
    deps.viewStore ??
    createPerformanceViewStore({ document: doc, onSectionChange: () => renderView() });
  // Cruzar o ponto de quebra (celular × desktop) muda a geometria dos gráficos: desenha de novo.
  doc?.defaultView
    ?.matchMedia?.(`(max-width: ${NARROW_CHART_BREAKPOINT - 1}px)`)
    ?.addEventListener?.('change', () => {
      if (
        (doc.querySelector('.tab-btn.active') as HTMLElement | null)?.dataset.tab === 'desempenho'
      )
        renderPerformance();
    });
  // Dobras lembram se estavam abertas ao redesenhar (trocar período, filtro ou semana não as fecha).
  const foldMemory = new Map<string, boolean>();
  const foldKey = (section: string, fold: Element) =>
    `${section}|${(fold as HTMLElement).dataset?.foldKey ?? fold.querySelector(':scope > summary')?.textContent?.trim().slice(0, 80) ?? ''}`;
  let selectedCareerClusterId: CareerClusterId | null = null;
  // Abrir outra subaba monta os blocos dela; trocar período ou filtro redesenha só a visão.
  let renderedSection = '';
  function renderView() {
    if (!deps.render) renderPerformance();
    else
      deps.render(viewStore.get().section === renderedSection ? 'desempenho-visao' : 'desempenho');
  }

  function recordProgressSnapshot(pct: number) {
    recordProgressSnapshotInState(deps.getState(), todayISO(), pct);
  }

  function renderProgressChart() {
    if (!doc) return;
    const container = doc.getElementById('progressChart');
    if (!container) return;
    const state = deps.getState();
    mountPreact(
      h(HtmlSlot, {
        html: renderProgressChartView({
          data: state.progressHistory || [],
          formatDate: formatDatePt,
        }),
      }),
      container
    );
  }

  function renderRadarDisciplinas() {
    if (!doc) return;
    const container = doc.getElementById('radarChart');
    if (!container) return;
    mountPreact(h(HtmlSlot, { html: performanceAnalyticsController.renderRadarHtml() }), container);
  }

  const performanceAnalyticsController = createPerformanceAnalyticsController({
    getSubjects: () =>
      deps.examScopedSubjects
        ? deps.examScopedSubjects()
        : deps.activeSubjects
          ? deps.activeSubjects()
          : [],
    getSubjectRadarModel: deps.subjectRadarModel ? deps.subjectRadarModel : () => ({}),
    onRender: renderRadarDisciplinas,
    escapeHtml,
    escapeAttr,
  });

  function setRadarSubject(slot: string, value: any) {
    performanceAnalyticsController.setRadarSubject(slot, value);
  }

  function performanceScopedPlans(scope: any) {
    const state = deps.getState();
    if (!(state.examBlueprint?.activeExamTags || []).length) return state.dailyPlans || [];
    const eligible = new Set(scope.content.eligibleTopics.map((item: any) => item.id));
    return (state.dailyPlans || [])
      .map((plan: any) => ({
        ...plan,
        items: (plan.items || []).filter((item: any) => item.topicId && eligible.has(item.topicId)),
      }))
      .filter((plan: any) => plan.items.length);
  }

  function renderPerformance() {
    if (!doc) return;
    const target = doc.getElementById('performancePage');
    if (!target) return;

    renderedSection = viewStore.get().section;

    const panel = doc.getElementById('panel-desempenho');
    const examHub = doc.getElementById('examIntelligenceHub');
    const parking = doc.getElementById('examIntelligenceParking');
    if (examHub && parking && examHub.parentElement !== parking) parking.append(examHub);

    const readinessCard = doc.getElementById('performanceReadinessCard');
    const decisionDetails = doc.getElementById('performanceDecisionDetails');
    const todayAnalysisDetails = panel?.querySelector?.('.today-analysis-details') || null;
    const gapsDetails = doc.getElementById('desempenho-gaps');
    const progressSection = doc.getElementById('performance-progress');
    const studyDetails = doc.getElementById('desempenho-study');
    const consistencyMural = doc.getElementById('performanceConsistencyMural');
    const detachedParking = doc.getElementById('performanceDetachedParking') || panel;
    if (detachedParking && typeof detachedParking.append === 'function') {
      for (const node of [
        consistencyMural,
        readinessCard,
        decisionDetails,
        todayAnalysisDetails,
        gapsDetails,
        progressSection,
        studyDetails,
      ]) {
        if (node && node.parentElement && node.parentElement !== detachedParking) {
          detachedParking.append(node);
        }
      }
    }

    const state = deps.getState();
    const today = todayISO();
    const range = resolvePerformanceRange({ today, ...viewStore.get() });
    const scope = deps.examEvidenceContext();
    const activeExamTags = state.examBlueprint?.activeExamTags || [];
    // Questões, Simulados e Inteligência da prova são seções de uma página só ("Provas"); a seção do estado
    // é só a âncora para a qual a página rola.
    const examSection = PROOF_SECTIONS.includes(viewStore.get().section);
    const achievement =
      (viewStore.get().section === 'overview' || examSection) && deps.currentAchievementProjection
        ? deps.currentAchievementProjection()
        : null;

    const buildModelFor = (view: any) => {
      const action =
        view.section === 'overview' && deps.nextBestAction ? deps.nextBestAction() : null;
      return buildPerformancePageModel({
        viewState: view,
        range,
        today,
        activeExamTags,
        scope,
        subjects: deps.examScopedSubjects ? deps.examScopedSubjects() : [],
        simulations:
          view.section === 'overview' ||
          view.section === 'subjects' ||
          view.section === 'simulations'
            ? deps.examScopedSimulations
              ? deps.examScopedSimulations()
              : []
            : [],
        achievementProjection: achievement?.model || null,
        achievementHistory: deps.achievementProjectionHistory
          ? deps.achievementProjectionHistory(
              state.projectionSnapshots || [],
              activeExamTags,
              today
            )
          : [],
        achievementCapacityMinutes: achievement?.weeklyCapacityMinutes || 0,
        adherenceContext: achievement?.adherenceContext || null,
        recoveryPlan:
          achievement && deps.recoveryController
            ? deps.recoveryController.preview(achievement.model)
            : null,
        projectionSnapshots: state.projectionSnapshots || [],
        readinessSnapshots: state.readinessSnapshots || [],
        readiness:
          view.section === 'overview' && deps.readinessResult && deps.computeApprovalMetrics
            ? deps.readinessResult(deps.computeApprovalMetrics())
            : null,
        blueprint: state.examBlueprint,
        globalTarget: state.metas?.metaAprovacao,
        recommendationFeedback: state.recommendationFeedback || [],
        allSessions: state.studySessions || [],
        nextBestAction: action,
        plannedItem: action ? deps.getDailyPriority?.(action)?.nextItem || null : null,
        overdueCount: view.section === 'overview' && deps.overdueCount ? deps.overdueCount() : null,
        diagnosisOrder:
          view.section === 'overview' && deps.diagnosisOrder ? deps.diagnosisOrder() : [],
        candidates:
          ['subjects', 'overview'].includes(view.section) && deps.intelligenceCandidates
            ? deps.intelligenceCandidates()
            : [],
        dailyPlans: performanceScopedPlans(scope),
        isDemoMode: deps.isDemoMode ? Boolean(deps.isDemoMode()) : false,
        executionSource: {
          dailyPlans: state.dailyPlans || [],
          sessions: state.studySessions || [],
          subjects: state.subjects || [],
          capacityHistory: state.planningCapacityHistory || [],
          adherenceTarget: state.metas?.aderenciaSemanal,
        },
        subjectIdFor: deps.entitySubjectId || ((item: any) => item.subjectId),
        simulationCountsFor:
          deps.simuladoEffectiveCounts || ((s: any) => ({ total: s.total, correct: s.correct })),
        reviewCompletedDateFor: (item: Record<string, any>) =>
          deps.localDateFromTimestamp
            ? deps.localDateFromTimestamp(item.completedAt)
            : item.completedAt,
        topicMetricsFor: (subjectId: string, topicId: string) => {
          const mastery = deps.topicMasteryIndex
            ? deps.topicMasteryIndex(subjectId, topicId)
            : null;
          const retention = deps.topicRetentionScore
            ? deps.topicRetentionScore(subjectId, topicId)
            : null;
          return {
            mastery: mastery?.confidence > 0 ? mastery.score : null,
            retention: retention?.available ? retention.score : null,
            evidence: mastery?.confidence || 0,
          };
        },
        topicProfileFor: (topic: Record<string, any>, subject: Record<string, any>) =>
          deps.buildTopicExamProfile
            ? deps.buildTopicExamProfile({
                topic,
                subjectConfig: (state.examBlueprint?.subjects || []).find(
                  (item: any) => item.subjectId === subject.id
                ),
                activeExamTags,
                exams: state.exams || [],
                examQuestions: state.examQuestions || [],
              })
            : {},
        topicHistoryFor: (topicId: string) =>
          deps.topicHistoryService
            ? deps.topicHistoryService.list({ topicId, includeLifecycle: false })
            : [],
      });
    };
    // Poucos registros: as abas analíticas mostram só o estado vazio (Visão geral e Ritmo seguem completas).
    const beginner = assessBeginner({
      questions: state.questoes || [],
      sessions: state.studySessions || [],
      today,
    });
    // Em Provas só o bloco de Questões (dados pessoais) é gateado: Simulados tem o próprio estado vazio e a
    // Inteligência da prova é histórico da banca, que não depende do registro do aluno.
    const beginnerGate =
      beginner.beginner && ['subjects', 'diagnosis'].includes(viewStore.get().section);
    const beginnerQuestions = beginner.beginner && examSection;
    // Análise de resultados mostra um painel por vez (Questões, Simulados ou Inteligência da prova): só o do painel
    // aberto é calculado e desenhado, e a rota diz qual é.
    const proofModels = examSection
      ? {
          questions:
            beginnerQuestions || viewStore.get().section !== 'questions'
              ? null
              : buildModelFor({ ...viewStore.get(), section: 'questions' }),
          simulations:
            viewStore.get().section === 'simulations'
              ? buildModelFor({ ...viewStore.get(), section: 'simulations' })
              : null,
        }
      : null;
    const pageModel = examSection || beginnerGate ? null : buildModelFor(viewStore.get());

    const renderOptions = {
      range,
      today,
      activeExamTags,
      formatDate: formatDatePt,
      escapeHtml,
      escapeAttr,
      targetScore: state.examBlueprint?.configuredAt ? state.examBlueprint.targetScore : null,
      compareMode: viewStore.get().compareMode,
      subjectView: viewStore.get().subjectView,
      selectedQuestionSubjects: viewStore.get().selectedQuestionSubjects,
      // O que o plano semanal comporta (horas por dia × 60); sem horas cadastradas não há linha de capacidade.
      weeklyCapacityMinutes:
        Object.values(state.metas?.horasPorDia || {}).reduce<number>(
          (sum, hours) => sum + (Number(hours) || 0),
          0
        ) * 60 || null,
    };
    const proofBlock = (key: string, title: string, inner: string) =>
      `<section class="performance-proof" id="prova-${key}" aria-labelledby="proofTitle-${key}"><h3 class="performance-proof__title" id="proofTitle-${key}">${title}</h3>${inner}</section>`;
    const proofIndex = `<div class="performance-modes performance-proof-index" role="group" aria-label="Seções de Análise de resultados">${[
      ['questions', 'Questões'],
      ['simulations', 'Simulados'],
      ['exam', 'Inteligência da prova'],
    ]
      .map(
        ([key, label]) =>
          `<button type="button" class="btn ghost small" data-performance-investigate="${key}" aria-pressed="${key === viewStore.get().section}">${label}</button>`
      )
      .join('')}</div>`;
    const nothingYet =
      viewStore.get().section === 'overview' &&
      !(state.questoes || []).length &&
      !(state.studySessions || []).length &&
      !(state.simulados || []).length;
    panel?.toggleAttribute?.('data-performance-empty', nothingYet);
    const sectionHtml = beginnerGate
      ? renderBeginnerState(viewStore.get().section, beginner)
      : examSection
        ? proofIndex +
          (viewStore.get().section === 'simulations'
            ? proofBlock(
                'simulations',
                'Simulados',
                renderPerformanceSection(proofModels!.simulations!, renderOptions)
              )
            : viewStore.get().section === 'exam'
              ? proofBlock(
                  'exam',
                  'Inteligência da prova',
                  '<p class="analytics-note">Histórico das provas da banca: não segue o filtro de período.</p><div id="examIntelligenceMount"></div>'
                )
              : proofBlock(
                  'questions',
                  'Questões',
                  beginnerQuestions
                    ? renderBeginnerState('questions', beginner)
                    : renderPerformanceSection(proofModels!.questions!, renderOptions)
                ))
        : renderPerformanceSection(pageModel!, { ...renderOptions, nothingYet });

    if ((target as HTMLElement).dataset && !(target as HTMLElement).dataset.foldMemory) {
      (target as HTMLElement).dataset.foldMemory = 'true';
      target.addEventListener?.(
        'toggle',
        (event: Event) => {
          const fold = event.target as HTMLDetailsElement;
          if (fold?.tagName !== 'DETAILS' || !fold.closest('#performanceSectionContent')) return;
          foldMemory.set(foldKey(viewStore.get().section, fold), fold.open);
        },
        true
      );
    }
    const fullSectionHtml =
      (deps.analysisContextBanner ? deps.analysisContextBanner('desempenho') : '') + sectionHtml;
    const isRealDomTarget =
      typeof globalThis.document !== 'undefined' &&
      (target as Element).ownerDocument === globalThis.document &&
      typeof (target as Element).querySelector === 'function';

    if (isRealDomTarget) {
      let navMount = target.querySelector('#performanceNavMount') as Element | null;
      if (!navMount) {
        mountPreact(h(PerformancePageShell, null), target);
        navMount = target.querySelector('#performanceNavMount') as Element | null;
      }

      if (navMount) {
        mountPreact(
          h(PerformancePageNav, {
            activeSection: viewStore.get().section,
            onSelectSection: (nextSection: string) => {
              viewStore.set(
                updatePerformanceViewState(viewStore.get(), {
                  section: nextSection,
                })
              );
              renderView();
            },
          }),
          navMount
        );
      }

      const chromeArea = target.querySelector('#performanceChromeArea');
      if (chromeArea) {
        const filtersExpanded =
          chromeArea.querySelector('#performanceToolbar')?.getAttribute('data-collapsed') ===
          'false';
        mountPreact(
          h(HtmlSlot, {
            html: renderPerformanceChromeHtml({
              viewState: viewStore.get(),
              range,
              activeExamCount: (state.examBlueprint?.activeExamTags || []).length,
              filtersExpanded,
              escapeHtml,
            }),
          }),
          chromeArea
        );
      }

      // Progresso e radar moram dentro do conteúdo de Disciplinas só enquanto ele existe: antes de trocar o
      // conteúdo, voltam para a seção de origem, senão a remontagem os destruiria.
      for (const id of ['performanceProgressMode', 'performanceRadarMode']) {
        const mode = doc.getElementById(id);
        if (mode && progressSection && mode.parentElement !== progressSection)
          progressSection.append(mode);
      }
      const sectionContent = target.querySelector('#performanceSectionContent');
      if (sectionContent) {
        sectionContent.setAttribute('role', 'tabpanel');
        sectionContent.setAttribute(
          'aria-labelledby',
          `performanceTab-${examSection ? 'questions' : viewStore.get().section}`
        );
        mountPreact(
          h(HtmlSlot, {
            html:
              fullSectionHtml ||
              renderPerformanceDefaultBody({
                viewState: viewStore.get(),
                escapeHtml,
                escapeAttr,
              }),
          }),
          sectionContent
        );
        // Termos com "?" (Prontidão etc.) ganham a definição curta junto do primeiro uso.
        decorateTermHints(sectionContent as unknown as ParentNode);
        // Radar e progresso moram em painéis do mesmo painel de Desempenho, fora do conteúdo da subaba.
        const panel = (target as Element).closest?.('#panel-desempenho') || target;
        fitCharts(panel as Element);
        watchCharts(panel as Element);
      }
    } else {
      mountPreact(
        h(HtmlSlot, {
          html: renderPerformancePage({
            viewState: viewStore.get(),
            range,
            sectionHtml: fullSectionHtml,
            activeExamCount: (state.examBlueprint?.activeExamTags || []).length,
            escapeHtml,
            escapeAttr,
          }),
        }),
        target
      );
    }

    if (examSection) {
      // O hub da Inteligência da prova só entra na página quando o painel dela está aberto.
      if (viewStore.get().section === 'simulations') {
        syncCalibration();
      }
      if (viewStore.get().section === 'exam') {
        target.querySelector('#examIntelligenceMount')?.append(examHub!);
        if (deps.renderExamIntelligenceSection) deps.renderExamIntelligenceSection();
      }
    } else if (viewStore.get().section === 'overview') {
      const readinessMount = target.querySelector('#performanceReadinessMount');
      if (readinessMount && readinessCard) readinessMount.append(readinessCard);
    } else if (viewStore.get().section === 'subjects') {
      // Matriz, Balanço, Radar e Queda de retenção moraram aqui; agora ficam em Diagnóstico.
      // Evolução e progresso por disciplina saíram de Conquistas e esperam virar modos da Comparação.
      const progressMode = doc.getElementById('performanceProgressMode');
      const radarMode = doc.getElementById('performanceRadarMode');
      if (progressMode) target.querySelector('#compareModeProgressMount')?.append(progressMode);
      if (radarMode) target.querySelector('#compareModeRadarMount')?.append(radarMode);
    } else if (viewStore.get().section === 'diagnosis') {
      const diagnosisMount = target.querySelector('#performanceDiagnosisMount');
      if (diagnosisMount && todayAnalysisDetails) {
        // A subaba já é o disclosure: o bloco fica aberto e o resumo é ocultado por CSS.
        todayAnalysisDetails.setAttribute('open', '');
        revealAdvanced(todayAnalysisDetails as HTMLElement, false);
        diagnosisMount.append(todayAnalysisDetails);
      }
      const gapsMount = target.querySelector('#performanceDiagnosisGapsMount');
      if (gapsMount) {
        // Nasce fechada: Diagnóstico já traz a matriz e o diagnóstico consolidado; a dobra lembra se foi aberta.
        if (decisionDetails && !foldMemory.has(foldKey('diagnosis', decisionDetails)))
          (decisionDetails as HTMLDetailsElement).open = false;
        for (const node of [decisionDetails, gapsDetails]) {
          if (node) gapsMount.append(node);
        }
      }
    } else if (viewStore.get().section === 'consistency') {
      const muralMount = target.querySelector('#performanceConsistencyMuralMount');
      if (muralMount && consistencyMural) muralMount.append(consistencyMural);
      // Tempo de estudo e extrato de sessões são registro de execução: moram em Ritmo e aderência.
      if (studyDetails) target.append(studyDetails);
    }

    for (const fold of (target.querySelectorAll?.('#performanceSectionContent details') ??
      []) as any) {
      const remembered = foldMemory.get(foldKey(viewStore.get().section, fold));
      if (remembered !== undefined && fold.open !== remembered) fold.open = remembered;
    }

    doc
      .getElementById('panel-desempenho')
      ?.setAttribute?.('data-performance-view', viewStore.get().section);
    const win = doc.defaultView;
    if (win && /^#desempenho(\/|$)/.test(win.location.hash)) {
      // Âncora de bloco ("#desempenho/subjects/comparacao"): vale só na seção a que pertence.
      const anchored = /^#desempenho\/([a-z]+)\/([a-z0-9-]+)/.exec(win.location.hash);
      const block =
        anchored && sectionFromRoute(anchored[1]) === viewStore.get().section ? anchored[2] : '';
      const base =
        viewStore.get().section === 'overview'
          ? '#desempenho'
          : `#desempenho/${routeOfSection(viewStore.get().section)}`;
      const next = block
        ? `${base === '#desempenho' ? '#desempenho/overview' : base}/${block}`
        : base;
      if (win.location.hash !== next) win.history.replaceState(null, '', next);
      if (block) doc.getElementById(`bloco-${block}`)?.scrollIntoView?.({ block: 'start' });
    }
    const status = doc.getElementById('performanceStatus');
    const activeTabLabel = (
      target.querySelector('.performance-section-button.active[data-performance-section]') ||
      target.querySelector('.performance-section-nav [role="tab"][aria-selected="true"]')
    )?.textContent?.trim();
    const activeProofLabel = examSection
      ? target.querySelector('.performance-proof-index [aria-pressed="true"]')?.textContent?.trim()
      : '';
    const section = activeProofLabel || activeTabLabel;
    const statusText = section
      ? `Mostrando ${section}${examSection || viewStore.get().section === 'diagnosis' ? '' : ` · ${range.label}`}.`
      : '';
    if (status && status.textContent !== statusText) status.textContent = statusText;

    const dialog = target.querySelector('#performanceTopicDialog') as any;
    if (dialog && typeof dialog.showModal === 'function') {
      const opener = doc.activeElement as HTMLElement | null;
      const openedTopicId = viewStore.get().topicId;
      dialog.addEventListener(
        'close',
        () => {
          viewStore.set(
            updatePerformanceViewState(viewStore.get(), {
              topicId: null,
            })
          );
          if (opener?.isConnected) {
            opener.focus();
          } else if (openedTopicId) {
            (
              target.querySelector(
                `[data-performance-topic="${openedTopicId}"]`
              ) as HTMLElement | null
            )?.focus();
          }
        },
        { once: true }
      );
      dialog.showModal();
    }

    const shiftEnergyMount = doc.getElementById('shiftEnergyMount');
    if (shiftEnergyMount) {
      const scopedSessions = activeExamTags.length
        ? scope.sessions?.included || []
        : state.studySessions || [];
      const shiftModel = buildShiftEnergyViewModel({
        sessions: scopedSessions,
      });
      const focus = (pageModel?.model as any)?.focusByShift;
      const periodFocus =
        viewStore.get().section === 'consistency' && focus?.shifts
          ? {
              label: range.label,
              byShift: Object.fromEntries(
                (['morning', 'afternoon', 'night'] as const).map(key => [
                  key,
                  {
                    rated: focus.shifts[key].focusRatedCount || 0,
                    percent: focus.shifts[key].focusRatedCount
                      ? focus.shifts[key].deepFocusPercent
                      : null,
                  },
                ])
              ),
            }
          : null;
      const sleepData = compareStudyBySleep({
        sleepLog: state.sleepLog || [],
        studySessions: state.studySessions || [],
        questoes: state.questoes || [],
      });
      void import('./ShiftEnergyCard.js').then(({ ShiftEnergyCard }) => {
        mountPreact(
          h(ShiftEnergyCard, {
            model: shiftModel,
            periodFocus,
            sleep: sleepData,
          }),
          shiftEnergyMount
        );
      });
    }

    const careerBenchmarkMount =
      target.querySelector('#performanceCareerBenchmarkMount') ||
      doc.getElementById('performanceCareerBenchmarkMount');
    if (careerBenchmarkMount) {
      const detected = detectCareerCluster(state);
      const activeCareerId = selectedCareerClusterId || detected;
      const scoringMode = state.examBlueprint?.scoringMode || 'padrao';
      const aggregates = aggregateRecentActivity(state.studySessions || [], state.questoes || [], {
        todayISO: today,
        daysWindow: 7,
        scoringMode,
      });
      const planCapacityHours = Object.values(state.metas?.horasPorDia || {}).reduce<number>(
        (sum, hours) => sum + (Number(hours) || 0),
        0
      );
      const comparison = calculateCareerBenchmarkComparison(
        aggregates,
        activeCareerId,
        planCapacityHours > 0 ? planCapacityHours : null,
        scoringMode
      );
      const cutoffOptions = {
        activeExamTags: state.examBlueprint?.activeExamTags || [],
        goalPercent: Number(state.metas?.metaAprovacao) || 80,
        informed: state.examBlueprint?.cutoff,
      };

      // Os perfis de prova (~128 KB) só interessam a este cartão: descem junto com ele.
      void Promise.all([
        import('../../components/CareerBenchmarkCard.js'),
        import('../../../domain/exams/exam-profiles.js'),
      ]).then(([{ CareerBenchmarkCard }, { EXAM_PROFILES }]) => {
        const cutoffReference = buildCutoffReference({ ...cutoffOptions, profiles: EXAM_PROFILES });
        mountPreact(
          h(CareerBenchmarkCard, {
            comparison,
            selectedCareerId: activeCareerId,
            cutoffReference,
            onSelectCareer: (newId: CareerClusterId) => {
              selectedCareerClusterId = newId;
              renderPerformance();
            },
          }),
          careerBenchmarkMount
        );
      });
    }
  }

  const getViewState = viewStore.get;
  const setViewState = viewStore.set;

  // A calibração da faixa mora dentro de "Como a faixa foi calculada", em Simulados. A origem fica estacionada e é
  // renderizada pelo controlador de Prontidão; a cópia acompanha quando ele redesenha.
  function syncCalibration() {
    const mount = doc?.getElementById('simulationsCalibrationMount');
    const source = doc?.querySelector('#readinessInvestigationSource .readiness-calibration');
    if (!mount || !source) return;
    mount.replaceChildren(source.cloneNode(true));
  }
  const calibrationSource = doc?.getElementById('readinessInvestigationSource');
  if (calibrationSource && typeof MutationObserver !== 'undefined')
    new MutationObserver(syncCalibration).observe(calibrationSource, {
      childList: true,
      subtree: true,
    });

  return {
    recordProgressSnapshot,
    renderProgressChart,
    renderRadarDisciplinas,
    setRadarSubject,
    renderPerformance,
    performanceScopedPlans,
    getViewState,
    setViewState,
    renderView,
    performanceAnalyticsController,
  };
}
