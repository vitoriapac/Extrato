declare const __STUDYTRACK_BUILD_VERSION__: string;
declare global {
  interface Window {
    StudyTrackExamCatalog?: any;
    appState?: any;
    __EXTRATO_TEST__?: Record<string, unknown>;
  }
}

import type { AppState } from './core/types.js';
import { STORAGE_KEY } from './state/schema.js';
import { uid, structuredCloneSafe, pluralize, escapeHtml, escapeAttr } from './core/utils.js';
import { createClock } from './core/clock.js';
import { createDefaultState } from './state/defaults.js';
import { ensureStateDefaultsWithDeps } from './state/ensure-state-defaults.js';
import { createUiState, pickPersistentState } from './state/state-boundaries.js';
import { createStateMigrator } from './state/migrations.js';
import {
  ERROR_CATEGORIES,
  normalizeErrorBreakdown,
} from './domain/diagnostics/error-categories.js';
import { createAppSelectors } from './application/selectors/app-selectors.js';
import { createExamCatalogLoader } from './application/exams/exam-catalog-loader.js';
import { examBadges } from './ui/subjects/exam-badges.js';
import { APP_MODES, readAppMode } from './application/demo/demo-mode.js';
import {
  createDensityController,
  createEssentialController,
  createPreferencesController,
} from './ui/controllers/preferences-controller.js';
import { evaluateAdvancedUnlocks } from './domain/analytics/advanced-unlocks.js';
import {
  createUnlockNotifier,
  decorateAdvancedReveals,
  decorateTermHints,
  renderEssentialGraduation,
} from './ui/essential-mode.js';
import { mountAppFooter } from './ui/shell/mount-app-footer.js';
import { createModalController } from './ui/controllers/modal-controller.js';
import { createDialogFeedback } from './ui/primitives/modal-dialogs.js';
import { configureUndo } from './ui/undoable.js';
import { createReviewReminderController } from './ui/controllers/review-reminder-controller.js';
import { createOptionalModulesController } from './ui/controllers/optional-modules-controller.js';
import { createErrorBoundaryController } from './ui/controllers/error-boundary-controller.js';
import { watchDailyExecutionDate } from './ui/controllers/daily-execution-controller.js';
import { createApplicationRenderer } from './ui/renderers/application-renderer.js';
import { labelDynamicControls } from './ui/accessibility.js';
import { wireAppDependencies } from './bootstrap/wire-dependencies.js';
import { wireStorageAndSync } from './bootstrap/wire-storage-and-sync.js';
import { wireDomainAnalytics } from './bootstrap/wire-domain-analytics.js';
import { wireImportControllers } from './bootstrap/wire-import-controllers.js';
import { wireUiControllers } from './bootstrap/wire-ui-controllers.js';
import { createMasterRenderer } from './bootstrap/master-renderer.js';
import { createAchievementNotifier } from './ui/controllers/achievement-notifier.js';
import { buildAchievementNotice } from './application/achievements/achievement-notice.js';
import {
  RENDER_SCOPE_SECTIONS,
  buildRenderSections,
  performanceScopeSections,
} from './bootstrap/render-sections-config.js';
import { createDataRevision, createTabFreshness } from './bootstrap/render-freshness.js';
import { createTestBridgeConfig } from './bootstrap/create-test-bridge-api.js';
import { editalPageIdFromSearch } from './domain/exams/edital-page-ids.js';
import {
  CYCLE_HANDOFF_PARAM,
  CYCLE_HANDOFF_STORAGE_KEY,
  parseCycleHandoff,
  parseSharedCycle,
  SHARED_CYCLE_PARAM,
} from './domain/tools/cycle-handoff.js';
import {
  setupApplicationLifecycle,
  bootstrapAppRuntime,
  setupProgressiveNavigation,
} from './bootstrap/application-bootstrap.js';
import { planReleasedAdvancedKeys } from './application/billing/paywall-triggers.js';

const THEME_STORAGE_KEY = 'bb-premium-theme';
const MODE_FLASH_KEY = 'bb-premium-mode-message';
const TEST_MODE = new URLSearchParams(location.search).get('test') === '1';
const APP_MODE = TEST_MODE ? APP_MODES.REAL : readAppMode(globalThis.sessionStorage);
const IS_DEMO_MODE = APP_MODE === APP_MODES.DEMO;
const INSTANCE_ID = uid('instance');

const appClock = createClock();
const nowISO = () => appClock.nowISO();
const todayISO = () => appClock.today();

const preferencesController = createPreferencesController({
  document,
  storage: localStorage,
  key: THEME_STORAGE_KEY,
});
document
  .getElementById('themeToggleBtn')!
  .addEventListener('click', () => preferencesController.toggle());
preferencesController.sync();
const densityController = createDensityController({ document, storage: localStorage });
document
  .getElementById('densityToggleBtn')
  ?.addEventListener('click', () => densityController.toggle());
densityController.sync();
const essentialController = createEssentialController({ document, storage: localStorage });
// Aviso único de transição: quem começou no Essencial e já tem evidência pode passar ao completo.
const syncEssentialGraduation = () =>
  renderEssentialGraduation({
    slot: document.getElementById('essentialGraduationSlot'),
    essentialOn: essentialController.current(),
    state,
    storage: localStorage,
    onShowFull: () => essentialController.set(false),
  });
// Só depois da carga inicial: com o estado ainda vazio, a primeira gravação do aviso causaria uma rajada.
let essentialUnlocksReady = false;
// Demo e modo de teste não gravam a lista de liberações: ela pertence ao perfil real.
const unlockNotifier = createUnlockNotifier({
  storage: IS_DEMO_MODE || TEST_MODE ? null : localStorage,
});
const syncEssentialUnlocks = () => {
  if (!essentialUnlocksReady) return;
  const unlocks = evaluateAdvancedUnlocks(state);
  const essentialOn = essentialController.current();
  const message = unlockNotifier.notify(unlocks, essentialOn);
  decorateAdvancedReveals(document, {
    essentialOn,
    unlocks,
    released: unlockNotifier.released(),
    planReleased: planReleasedAdvancedKeys(),
  });
  if (message) showToast(message);
};
document.getElementById('essentialToggleBtn')?.addEventListener('click', () => {
  essentialController.toggle();
  syncEssentialGraduation();
});
// Qualquer troca do modo (botão, aviso de transição, ajuste direto) redecora as análises.
new MutationObserver(syncEssentialUnlocks).observe(document.documentElement, {
  attributes: true,
  attributeFilter: ['data-essential'],
});
// O rodapé precisa existir antes dos controladores que ligam listeners nos seus botões.
mountAppFooter(document);
decorateTermHints(document);

let state: AppState = createDefaultState();
const uiState = createUiState();

const { EXAM_PRESETS, ensureExamCatalog, ensureExamPreset } = createExamCatalogLoader({
  document,
  window,
  buildVersion: __STUDYTRACK_BUILD_VERSION__,
});

const appSelectors = createAppSelectors({ getState: () => state, getToday: todayISO });
const localDateFromTimestamp = (v: any) => appSelectors.localDateISO(v);

const { migrateState, normalizeHistoryEvent } = createStateMigrator({
  nowISO,
  todayISO,
  toLocalDate: localDateFromTimestamp,
  errorCategoryKeys: Object.keys(ERROR_CATEGORIES),
});

let uiControllers: ReturnType<typeof wireUiControllers>;
let domainAnalytics: ReturnType<typeof wireDomainAnalytics>;
let importControllers: ReturnType<typeof wireImportControllers>;
let masterRenderer: ReturnType<typeof createMasterRenderer>;

function ensureStateDefaults() {
  ensureStateDefaultsWithDeps({
    getState: () => state,
    setState: next => {
      state = next;
    },
    nowISO,
    todayISO,
    normalizeHistoryEvent,
    normalizeErrorBreakdown: q => normalizeErrorBreakdown(q),
    refreshAllTopicReviewStats: () =>
      domainAnalytics.studyMetricsSelectors.refreshAllTopicReviewStats(),
  });
}

const modalController = createModalController({ document, window });
const dialogFeedback = createDialogFeedback({ document, modalController });
const flashSaved = (durationMs?: number) => dialogFeedback.flashSaved(durationMs);
const showToast = (message: string, durationMs?: number) =>
  dialogFeedback.showToast(message, durationMs);
createReviewReminderController({
  document,
  window,
  storage: localStorage,
  getState: () => state,
  showToast,
}).init();
const optionalModules = createOptionalModulesController({
  document,
  storage: localStorage,
  getState: () => state,
});
optionalModules.init();
configureUndo({
  getState: () => state,
  persistAndRender: () => persistAndRender(),
  showToast: message => dialogFeedback.showToast(message),
  showUndoToast: (message, onUndo) => dialogFeedback.showUndoToast(message, onUndo),
});
const showConfirm = (
  message: string,
  onConfirm: (value?: any) => void,
  onCancel?: () => void,
  options: any = {}
) => dialogFeedback.showConfirm(message, onConfirm, onCancel, options);
const showPrompt = (
  message: string,
  options: Record<string, any>,
  onConfirm: (value?: any) => void,
  onCancel?: () => void
) => dialogFeedback.showPrompt(message, options, onConfirm, onCancel);

const coreServices = wireAppDependencies({
  isDemoMode: IS_DEMO_MODE,
  getState: () => state,
  clock: appClock,
  idGenerator: uid,
  getTopicById: appSelectors.getTopicById,
  evidenceScopeForTopic: topicId =>
    domainAnalytics.studyMetricsSelectors.evidenceScopeForTopic(topicId),
  addHistoryEvent: (type, sId, tId, meta) =>
    domainAnalytics.studyMetricsSelectors.addHistoryEvent(type, sId, tId, meta),
  entitySubjectId: appSelectors.entitySubjectId,
  refreshTopicReviewStats: topicId =>
    domainAnalytics.studyMetricsSelectors.refreshTopicReviewStats(topicId),
  measureRecommendationResults: session =>
    uiControllers.studyRecommendationController.measureRecommendationResults(session),
  currentStudyRecommendations: () =>
    uiControllers?.studyRecommendationController?.getCurrentRecommendations() || [],
  allTopics: appSelectors.allTopics,
  captureReadinessBeforeStrategy: reason =>
    domainAnalytics.approvalReadinessService.captureReadinessBeforeStrategy(reason),
  invalidatePlanPreview: () =>
    uiControllers?.studyPlanBuilderController?.clearStudyPlanPreviewState(),
  persistAndRender: () => persistAndRender(),
  renderSubjects: () => uiControllers.subjectsTabController.renderSubjects(),
  showToast: message => showToast(message),
  timestampToLocalDateISO: localDateFromTimestamp,
});

const storageAndSync = wireStorageAndSync({
  document,
  window,
  instanceId: INSTANCE_ID,
  isDemoMode: IS_DEMO_MODE,
  modeFlashKey: MODE_FLASH_KEY,
  storageManager: coreServices.storageManager,
  appContext: coreServices.appContext,
  migrateState,
  nowISO,
  todayISO,
  getState: () => state,
  setState: next => {
    state = next;
  },
  ensureStateDefaults,
  onStateChanged: () => scheduleAchievementCheck(),
  observePlanningCapacity: coreServices.observePlanningCapacity,
  restoreTimerFromState: () => uiControllers.studyTimerRuntime.restoreTimerFromState(),
  render: (scope?: string) => render(scope),
  persistAndRender: () => persistAndRender(),
  activateTab: (tabName, updateHash) => uiControllers.activateTab(tabName, updateHash),
  flashSaved,
  showToast,
  showConfirm,
  showPrompt,
});

domainAnalytics = wireDomainAnalytics({
  getState: () => state,
  appClock,
  todayISO,
  nowISO,
  uid,
  isDemoMode: IS_DEMO_MODE,
  appSelectors,
  goalsService: coreServices.goalsService,
  subjectGoalService: coreServices.subjectGoalService,
  topicHistoryService: coreServices.topicHistoryService,
  storageManager: coreServices.storageManager,
  stateSyncCoordinator: storageAndSync.stateSyncCoordinator,
  scheduleSave: storageAndSync.scheduleSave,
  enqueueStateTransaction: storageAndSync.enqueueStateTransaction,
  persistAndRender: () => persistAndRender(),
  flashSaved: () => flashSaved(),
  showToast,
  getLatestStudyPlan: () => uiControllers?.studyPlanBuilderController?.latestStudyPlan(),
  invalidatePlanPreviews: () =>
    uiControllers?.studyPlanBuilderController?.clearStudyPlanPreviewState(),
  isRendering: () => Boolean(masterRenderer?.isRendering()),
});

uiControllers = wireUiControllers({
  document,
  window,
  getState: () => state,
  uiState,
  isDemoMode: IS_DEMO_MODE,
  isTestMode: TEST_MODE,
  appClock,
  todayISO,
  nowISO,
  uid,
  escapeHtml,
  escapeAttr,
  pluralize,
  appSelectors,
  appContext: coreServices.appContext,
  services: coreServices,
  analytics: domainAnalytics,
  examPresets: EXAM_PRESETS,
  ensureExamCatalog,
  openExamImport: (presetId?: string, source?: string) =>
    importControllers.examImportModalController.openExamImport(presetId, source),
  openStructuredImportFromOnboarding: () => importControllers.openStructuredImportFromOnboarding(),
  scheduleSave: storageAndSync.scheduleSave,
  createSafetyBackup: storageAndSync.createSafetyBackup,
  errorCardImageStore: storageAndSync.errorCardImageStore,
  render: (scope?: string) => render(scope),
  renderTab: (tab, reuse) => renderTab(tab, reuse),
  invalidateTabs: () => tabFreshness.invalidate(),
  persistAndRender: () => persistAndRender(),
  renderAll: () => renderAll(),
  showToast,
  showConfirm,
  showPrompt,
});

importControllers = wireImportControllers({
  document,
  window,
  getState: () => state,
  uiState,
  subjectService: coreServices.subjectService,
  questionService: coreServices.questionService,
  examPresets: EXAM_PRESETS,
  ensureExamCatalog,
  ensureExamPreset,
  suspendGuidedOnboarding: () => uiControllers.onboardingModalController.suspendGuidedOnboarding(),
  resumeGuidedOnboarding: (step?: string) =>
    uiControllers.onboardingModalController.resumeGuidedOnboarding(step),
  examBadges,
  invalidatePlanPreviews: () =>
    uiControllers.studyPlanBuilderController.clearStudyPlanPreviewState(),
  persistAndRender: () => persistAndRender(),
  activateTab: uiControllers.activateTab,
  showToast,
  pluralize,
  nowISO,
  todayISO,
  escapeHtml,
  escapeAttr,
});

const errorBoundary = createErrorBoundaryController({ document, onRetry: () => render('active') });
const applicationRenderer = createApplicationRenderer({
  sections: buildRenderSections(uiControllers.renderHandlers),
  scopes: {
    ...RENDER_SCOPE_SECTIONS,
    get desempenho() {
      return performanceScopeSections(
        uiControllers.performanceTabController.getViewState().section
      );
    },
  },
  globalSections: ['indicadores', 'cabeçalho', 'execução diária', 'controles do cronômetro'],
  getActiveScope: uiControllers.activeTabName,
  afterRender: () => {
    labelDynamicControls();
    optionalModules.apply();
  },
  onError: (error: unknown, name: string) => errorBoundary.report(error, name),
});

// Confere as conquistas depois de salvar. Adiado para não pesar na interação; primeira leitura não avisa.
const achievementNotifier = createAchievementNotifier({
  document,
  onView: () => {
    window.location.hash = '#hoje/conquistas';
  },
});
let achievementCheckQueued = false;
function checkAchievementUnlocks() {
  achievementCheckQueued = false;
  const controller = uiControllers.achievementsController;
  const { newlyUnlocked, changed, persist } = controller.syncUnlocks(todayISO());
  if (!changed) return;
  // A primeira leitura só ajusta a memória: abrir o app não deve reescrever o que está salvo.
  if (persist) storageAndSync.stateSyncCoordinator.scheduleSave();
  if (optionalModules.isOn('achievements'))
    achievementNotifier.notify(
      buildAchievementNotice(newlyUnlocked, controller.getBadgesDefinitions())
    );
}
function scheduleAchievementCheck() {
  if (achievementCheckQueued) return;
  achievementCheckQueued = true;
  setTimeout(() => {
    try {
      checkAchievementUnlocks();
    } catch (error) {
      errorBoundary.report(error, 'conquistas');
    }
  }, 0);
}

// Dados, hora e largura da tela: o que muda o desenho de uma aba sem passar por render().
const dataRevision = createDataRevision(
  () =>
    JSON.stringify({ ...pickPersistentState(state), updatedAt: null, lastBackupAt: null }) +
    todayISO() +
    new Date().getHours() +
    window.innerWidth
);
const tabFreshness = createTabFreshness(dataRevision);
let candidatesRevision = 0;

masterRenderer = createMasterRenderer({
  applicationRenderer,
  getActiveTabName: uiControllers.activeTabName,
  renderStudyTrack32Insights: () =>
    uiControllers.weeklyCloseModalController.renderStudyTrack32Insights(),
  errorBoundary,
  scheduleSave: storageAndSync.scheduleSave,
  onRenderStart: () => {
    const revision = dataRevision();
    if (revision === candidatesRevision) return;
    candidatesRevision = revision;
    domainAnalytics.studyCandidateService.clearRenderCandidatesCache();
  },
  onRenderFinish: () => syncEssentialUnlocks(),
});

// Desenho pedido por uma ação pode mudar o que as outras abas mostram: todas voltam a redesenhar ao abrir.
// Desenho completo: só a ponte de testes, que confere abas escondidas sem abri-las.
const renderEverything = (scope = 'all') => {
  tabFreshness.invalidate();
  return masterRenderer.render(scope);
};
// "Tudo" desenha a aba aberta e as partes comuns; as escondidas esperam a primeira visita.
const render = (scope = 'all') => {
  if (scope !== 'all') return renderEverything(scope);
  tabFreshness.invalidate();
  const tab = uiControllers.activeTabName();
  const result = masterRenderer.render('active');
  tabFreshness.mark(tab);
  return result;
};
const persistAndRender = () => {
  tabFreshness.invalidate();
  masterRenderer.persistAndRender();
};
const renderAll = () => render('all');
const renderTab = (tab: string, reuse = false) => {
  if (reuse && tabFreshness.isFresh(tab)) return;
  if (!reuse) tabFreshness.invalidate();
  masterRenderer.render(tab);
  tabFreshness.mark(tab);
};

watchDailyExecutionDate({ document, window, getToday: todayISO, onChange: () => render('active') });

setupApplicationLifecycle({
  window,
  document,
  isTestMode: TEST_MODE,
  canSaveBeforeUnload: storageAndSync.canSaveBeforeUnload,
  onPersistLocal: () =>
    coreServices.appContext.storage.writeLocal(
      STORAGE_KEY,
      JSON.stringify(pickPersistentState(state))
    ),
  onResponsiveChange: uiControllers.onResponsiveChange,
});

const activateInitialTab = () => {
  // The essential-mode default is decided once, from the data present at the first load (F10).
  essentialController.decide({
    hasData: Boolean(
      state.subjects?.length || state.studySessions?.length || state.questoes?.length
    ),
    demo: IS_DEMO_MODE,
    testMode: TEST_MODE,
  });
  syncEssentialGraduation();
  essentialUnlocksReady = true;
  syncEssentialUnlocks();
  uiControllers.tabRouter.activateInitialTab();
  uiControllers.firstAccessModalController?.checkAndTrigger();
  openEditalFromPublicPage();
  openCycleFromFreeTool();
  if (/(?:horas_calc|questoes_calc|pesos_calc|revisao_sim)=1/.test(location.search)) {
    void import('./bootstrap/free-tool-handoff.js').then(
      ({ consumeAnyFreeToolHandoffFromLocation }) =>
        consumeAnyFreeToolHandoffFromLocation({
          location,
          history,
          localStorage,
          document,
          isDemoMode: IS_DEMO_MODE,
          showToast,
          onLoadHoursDraft: handoff =>
            uiControllers.goalsTabController?.loadHoursDraftFromTool(handoff),
          onLoadQuestionGoalDraft: handoff =>
            uiControllers.goalsTabController?.loadQuestionGoalDraftFromTool(handoff),
          onLoadExamWeightsDraft: handoff =>
            uiControllers.goalsTabController?.loadExamWeightsDraftFromTool(handoff),
          onLoadSm2Preview: handoff =>
            uiControllers.goalsTabController?.loadSm2PreviewFromTool(handoff),
        })
    );
  }
  scheduleAchievementCheck();
};

// "Importar no Extrato" das páginas /editais/<id> chega como ?edital=<id>: abre a importação
// naquele edital, mede o clique e sai da URL para não reabrir ao recarregar.
function openEditalFromPublicPage() {
  const editalId = editalPageIdFromSearch(location.search);
  if (!editalId) return;
  const params = new URLSearchParams(location.search);
  params.delete('edital');
  const query = params.toString();
  history.replaceState(
    history.state,
    '',
    location.pathname + (query ? `?${query}` : '') + location.hash
  );
  document.dispatchEvent(
    new CustomEvent('extrato:telemetry', {
      detail: {
        event: 'landing_cta_click',
        properties: { featureKey: `edital_import:${editalId}` },
      },
    })
  );
  // Na demo a importação fica bloqueada; o edital vale para os dados reais.
  if (!IS_DEMO_MODE)
    void importControllers.examImportModalController.openExamImport(editalId, 'public_page');
}

// "Usar este ciclo no meu plano" do gerador público chega como ?ciclo_gerador=1 com o ciclo no
// localStorage: abre como prévia em Planejamento (nada é salvo antes de confirmar) e limpa a URL.
function openCycleFromFreeTool() {
  const params = new URLSearchParams(location.search);
  if (params.has(SHARED_CYCLE_PARAM)) {
    openSharedCycle(params);
    return;
  }
  if (params.get(CYCLE_HANDOFF_PARAM) !== '1') return;
  params.delete(CYCLE_HANDOFF_PARAM);
  const query = params.toString();
  history.replaceState(
    history.state,
    '',
    location.pathname + (query ? `?${query}` : '') + location.hash
  );
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(CYCLE_HANDOFF_STORAGE_KEY);
    localStorage.removeItem(CYCLE_HANDOFF_STORAGE_KEY);
  } catch {
    raw = null;
  }
  const handoff = parseCycleHandoff(raw, Date.now());
  document.dispatchEvent(
    new CustomEvent('extrato:telemetry', {
      detail: {
        event: 'landing_cta_click',
        properties: { featureKey: 'tool_cycle_handoff', found: Boolean(handoff) },
      },
    })
  );
  if (IS_DEMO_MODE) {
    showToast('Saia da demonstração para levar o ciclo do gerador ao seu plano.');
    return;
  }
  if (!handoff) {
    showToast('Não encontramos o ciclo do gerador. Gere de novo em Ferramentas.');
    return;
  }
  uiControllers.goalsTabController?.loadCycleFromTool(handoff);
}
// Ciclo compartilhado por outra pessoa (?ciclo_link=...): mesma prévia do gerador, nada salvo antes de confirmar.
function openSharedCycle(params: URLSearchParams) {
  const handoff = parseSharedCycle(params.get(SHARED_CYCLE_PARAM), Date.now());
  params.delete(SHARED_CYCLE_PARAM);
  const query = params.toString();
  history.replaceState(
    history.state,
    '',
    location.pathname + (query ? `?${query}` : '') + location.hash
  );
  if (IS_DEMO_MODE) {
    showToast('Saia da demonstração para usar o ciclo do link no seu plano.');
    return;
  }
  if (!handoff) {
    showToast('O link do ciclo está incompleto ou foi alterado. Peça um novo link.');
    return;
  }
  uiControllers.goalsTabController?.loadCycleFromTool(handoff);
}
const pristineTestState = TEST_MODE ? structuredCloneSafe(state) : null;

bootstrapAppRuntime({
  isTestMode: TEST_MODE,
  context: coreServices.appContext,
  loadState: storageAndSync.loadState,
  activateInitialTab,
  testBridgeConfig: TEST_MODE
    ? createTestBridgeConfig({
        window,
        document,
        appMode: APP_MODE,
        isDemoMode: IS_DEMO_MODE,
        pristineTestState,
        getState: () => state,
        setState: next => {
          state = next;
        },
        migrateState,
        ensureStateDefaults,
        todayISO,
        localDateFromTimestamp,
        renderAll: () => renderEverything('all'),
        render: renderEverything,
        activateInitialTab,
        appSelectors,
        coreServices,
        storageAndSync,
        domainAnalytics,
        uiControllers,
      })
    : undefined,
}).finally(() => {
  // O rodapé nasce oculto no HTML: mostrado antes dos painéis, ele pulava quando o conteúdo entrava (CLS).
  const footer = document.getElementById('appFooter');
  if (footer) footer.hidden = false;
});

setupProgressiveNavigation({
  document,
  window,
  onNavigateReset: () => uiControllers.resetRecordListLimits(),
});
