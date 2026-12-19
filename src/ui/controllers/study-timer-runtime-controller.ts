import { dailyActivityType } from '../../domain/planning/execution-contract.js';
import { h } from 'preact';
import { sameStudyActionTarget } from '../../application/recommendations/recommendation-action.js';
import { mountPreact } from '../preact-mount.js';
import { HtmlSlot } from '../components/HtmlSlot.js';
import { orderByDiagnosisQueue } from '../../application/diagnostics/build-next-best-action.js';
import { buildSessionResultViewModel } from '../../application/sessions/build-session-result-view-model.js';
import {
  getCurrentCycleBlock,
  recordStudyCycleBlockExecution,
  type StudyCycleQueue,
} from '../../domain/planning/study-cycle-engine.js';
import {
  buildCompletedSessionRecord,
  findDailyPlanItem as findDailyPlanItemCoordinator,
  formatTimer,
  releaseActivePlanItem as releaseActivePlanItemCoordinator,
} from '../../application/sessions/timer-coordinator.js';
import { formatDuration, formatPlanMinutes } from '../../core/format-duration.js';
import type { ActiveTimerState, AppState } from '../../core/types.js';
import { announceTimerEvent } from '../primitives/a11y.js';
import { renderSessionResult } from '../renderers/session-result-renderer.js';
import { formatDateBR } from '../../core/format-date.js';
import {
  buildTimerMiniView,
  createPipTimerController,
  shouldMarkHidden,
} from './pip-timer-controller.js';
import { createSessionModalController } from './session-modal-controller.js';
import { createStudyTimerViewController } from './study-timer-view-controller.js';
import { keepScreenOn } from '../pwa-device.js';
import {
  activeTimerMatchesRecommendation as activeTimerMatchesRecommendationModule,
  advanceGuidedStrategyStep,
  computeTimerSeconds,
  hasActiveTimer,
  renderActiveStudyTimerNoticeHtml,
} from './timer-controller.js';
import { scrollBehavior } from '../accessibility.js';
import { TIMER_TAB } from './timer-ui-controller.js';
import { studySessionCompletedProperties } from '../../application/telemetry/first-session-timing.js';
import { loadCachedProfile } from '../../auth/saas-auth-service.js';
import { buildTopicReviewDrafts } from '../../domain/reviews.js';

export interface StudyTimerRuntimeControllerOptions {
  document: Document;
  window: Window;
  getState: () => AppState;
  nowISO: () => string;
  todayISO: () => string;
  uid: (prefix: string) => string;
  localDateFromTimestamp: (value: any) => string;
  escapeHtml: (text: any) => string;
  escapeAttr: (text: any) => string;
  getSubjectName: (id: string) => string;
  getTopicName: (id: string) => string;
  getSubjectById: (id: string) => any;
  getTopicById: (id: string | null | undefined) => { subject: any; topic: any } | null;
  subjectsForSelection: (selectedId?: string | null) => any[];
  topicsForSelection: (subjectOrId: any, selectedTopicId?: string | null) => any[];
  recommendationActionKind: (rec: any) => string;
  intelligenceCandidates: () => any[];
  getDailyExecutionItems: () => any;
  /** Current readiness score (0–100) or null; read before and after a save to show the change. */
  getReadinessValue?: () => number | null;
  getReadinessResult?: () => Record<string, any>;
  getCurrentStudyRecommendations: () => any[];
  /** Ids de tópico na ordem da fila do Diagnóstico; a prioridade é o primeiro dela. */
  diagnosisQueue?: () => string[];
  guidedStudyService: {
    current: () => any;
    resume: () => void;
    pause: () => void;
    reset: () => void;
    complete: (session: any) => void;
  };
  sessionService: {
    complete: (session: any) => void;
  };
  timerUiController: {
    openStudyTimerFocus: () => void;
    toggleTimerFocus: (force?: boolean | null) => any;
    clearTimerFocusReturnTab: () => void;
    topicResumeLabel: (topicId: string) => string;
    saveSessionBookmark: (topicId: string, endedAt: string) => void;
  };
  activeTabName: () => string;
  activateTab: (tabName: string, updateHash?: boolean) => void;
  scheduleSave: () => void;
  persistAndRender: () => void;
  renderPlanoHoje: () => void;
  renderStudyRecommendation: () => void;
  renderDiagnosisCenter: () => void;
  addSimuladoRow: () => void;
  showToast: (message: string) => void;
  showConfirm: (
    message: string,
    onConfirm: () => void,
    onCancel?: () => void,
    options?: Record<string, any>
  ) => void;
  /** Conquista desbloqueada agora ou a mais perto, para o resultado da sessão. */
  getAchievementNote?: () => { kind: string; text: string } | null;
  /** Registra no histórico que o tópico foi concluído pelo registro da sessão. */
  onTopicCompleted?: (subjectId: string, topicId: string) => void;
}

export function createStudyTimerRuntimeController(options: StudyTimerRuntimeControllerOptions) {
  const {
    document,
    window,
    getState,
    nowISO,
    todayISO,
    uid,
    localDateFromTimestamp,
    escapeHtml,
    escapeAttr,
    getSubjectName,
    getTopicName,
    getSubjectById,
    getTopicById,
    subjectsForSelection,
    topicsForSelection,
    recommendationActionKind,
    intelligenceCandidates,
    getDailyExecutionItems,
    getReadinessValue = () => null,
    getAchievementNote = () => null,
    getReadinessResult,
    getCurrentStudyRecommendations,
    diagnosisQueue,
    guidedStudyService,
    sessionService,
    timerUiController,
    activateTab,
    scheduleSave,
    persistAndRender,
    renderPlanoHoje,
    renderStudyRecommendation,
    renderDiagnosisCenter,
    addSimuladoRow,
    showToast,
    showConfirm,
  } = options;

  let timerSeconds = 0;
  let timerRunning = false;
  let timerIntervalId: any = null;
  let timerStartedAt: any = null;
  let lastHiddenSeconds = 0;
  let manualEntry = false;

  function isTimerRunning() {
    return timerRunning;
  }

  function topicResumeLabel(topicId: string) {
    return timerUiController.topicResumeLabel(topicId);
  }

  function saveSessionBookmark(topicId: string, endedAt: string) {
    timerUiController.saveSessionBookmark(topicId, endedAt);
  }

  function findDailyPlanItem(itemId: string) {
    return findDailyPlanItemCoordinator(getState().dailyPlans, itemId);
  }

  function releaseActivePlanItem() {
    const state = getState();
    return releaseActivePlanItemCoordinator(
      state.dailyPlans,
      state.activeTimer?.planItemId,
      nowISO
    );
  }

  function currentTimerSeconds() {
    return computeTimerSeconds(getState().activeTimer);
  }

  function hasStartedStudyTimer() {
    return hasActiveTimer(getState().activeTimer);
  }

  function activeTimerMatchesRecommendation(recommendation: Record<string, any>) {
    return activeTimerMatchesRecommendationModule(
      getState().activeTimer,
      recommendation,
      recommendationActionKind
    );
  }

  function renderActiveStudyTimerNotice(recommendation: Record<string, any> | null) {
    const active = (getState().activeTimer || {}) as Partial<ActiveTimerState>;
    return renderActiveStudyTimerNoticeHtml({
      active,
      recommendation,
      subjectName: active.subjectId
        ? getSubjectName(active.subjectId)
        : 'Disciplina não selecionada',
      topicName: active.topicId ? getTopicName(active.topicId) : 'Tópico não selecionado',
      elapsed: formatDuration(currentTimerSeconds()),
      targetMinutes: active.targetMinutes,
      formatTargetFn: formatPlanMinutes,
      escapeFn: escapeHtml,
      getActionKind: recommendationActionKind,
    });
  }

  const pipTimer = createPipTimerController({
    getView: () => {
      const active = (getState().activeTimer || {}) as Partial<ActiveTimerState>,
        steps = active.strategy?.steps || [],
        index = Math.min(active.strategyStep || 0, Math.max(0, steps.length - 1)),
        step = steps[index];
      return buildTimerMiniView({
        running: timerRunning,
        seconds: currentTimerSeconds(),
        targetMinutes: active.targetMinutes,
        subjectName: active.subjectId ? getSubjectName(active.subjectId) : '',
        topicName: active.topicId ? getTopicName(active.topicId) : '',
        bookmarkLabel: topicResumeLabel(active.topicId!),
        stepLabel: step
          ? `Etapa ${index + 1}/${steps.length}: ${step.label} · ${step.minutes} min`
          : '',
        formatTime: formatTimer,
        formatMinutes: formatPlanMinutes,
      });
    },
    onToggle: () => (timerRunning ? pauseTimer() : startTimer()),
    onFinish: () => {
      finishStudyTimer();
      window.focus();
    },
    copyStyles: doc => {
      for (const node of document.querySelectorAll<HTMLLinkElement>(
        'link[rel="stylesheet"],style'
      )) {
        const copy = doc.importNode(node, true);
        if (node.href) copy.href = node.href;
        doc.head.append(copy);
      }
      doc.documentElement.setAttribute(
        'data-theme',
        document.documentElement.getAttribute('data-theme') || 'light'
      );
      doc.body.classList.add('pip-timer-window');
      doc.title = 'Extrato de Estudos';
    },
  });

  const studyTimerViewController = createStudyTimerViewController({
    document,
    formatTimer,
    escapeHtml,
    escapeAttr,
    getSubjectName,
    getTopicName,
    getSubjectById,
    subjectsForSelection,
    topicsForSelection,
    topicResumeLabel,
    findDailyPlanItem,
    getActiveTimer: () => (getState().activeTimer || {}) as Partial<ActiveTimerState>,
    onPipRender: () => pipTimer.render(),
  });

  function updateTimerDisplay() {
    studyTimerViewController.updateTimerDisplay(timerSeconds, timerRunning);
  }

  function renderTimerFocusContext() {
    studyTimerViewController.renderTimerFocusContext();
  }

  function renderGuidedStrategy() {
    studyTimerViewController.renderGuidedStrategy();
  }

  function advanceGuidedStrategy() {
    const state = getState();
    if (state.activeTimer?.strategy) {
      advanceGuidedStrategyStep(state.activeTimer);
      renderGuidedStrategy();
      scheduleSave();
    }
  }

  function updateTimerControls() {
    studyTimerViewController.updateTimerControls(timerSeconds, timerRunning);
    keepScreenOn(Boolean(timerRunning));
  }

  function refreshStudyActionViews() {
    if (document.getElementById('studyRecommendation')) renderStudyRecommendation();
  }

  function populateTimerTopicSelect(subjectId: string, selectedTopicId: string | null) {
    studyTimerViewController.populateTimerTopicSelect(subjectId, selectedTopicId);
  }

  function populateTimerContextControls() {
    studyTimerViewController.populateTimerContextControls();
    updateTimerControls();
  }

  function timerTick() {
    timerSeconds = currentTimerSeconds();
    updateTimerDisplay();
  }

  function startTimer() {
    if (timerRunning) return;
    if (timerSeconds === 0) {
      const result = document.getElementById('sessionResult');
      if (result) result.hidden = true;
    }
    const active = getState().activeTimer;
    if (timerSeconds === 0) {
      active.startedAt = nowISO();
      active.accumulatedSeconds = 0;
    }
    active.subjectId = studyTimerViewController.getSelectedSubjectId() || null;
    active.topicId =
      (document.getElementById('timerTopicSelect') as HTMLSelectElement).value || null;
    active.type =
      (document.getElementById('timerTypeSelect') as HTMLSelectElement).value || 'study';
    active.runStartedAt = nowISO();
    active.isRunning = true;
    active.hiddenAt = null;
    timerStartedAt = active.startedAt;
    timerRunning = true;
    if (guidedStudyService.current()) guidedStudyService.resume();
    clearInterval(timerIntervalId);
    timerIntervalId = setInterval(timerTick, 1000);
    timerTick();
    updateTimerControls();
    announceTimerEvent('start');
    scheduleSave();
    refreshStudyActionViews();
  }

  function pauseTimer(shouldSave = true) {
    const state = getState();
    timerSeconds = currentTimerSeconds();
    state.activeTimer.accumulatedSeconds = timerSeconds;
    state.activeTimer.runStartedAt = null;
    state.activeTimer.isRunning = false;
    state.activeTimer.hiddenAt = null;
    timerRunning = false;
    if (guidedStudyService.current()) guidedStudyService.pause();
    clearInterval(timerIntervalId);
    timerIntervalId = null;
    updateTimerDisplay();
    updateTimerControls();
    announceTimerEvent('pause');
    if (shouldSave) {
      scheduleSave();
      refreshStudyActionViews();
    }
  }

  function resetTimer() {
    const state = getState();
    pauseTimer(false);
    releaseActivePlanItem();
    timerSeconds = 0;
    timerStartedAt = null;
    lastHiddenSeconds = 0;
    Object.assign(state.activeTimer, {
      startedAt: null,
      runStartedAt: null,
      accumulatedSeconds: 0,
      isRunning: false,
      hiddenAt: null,
      planItemId: null,
      targetMinutes: null,
      strategy: null,
      strategyStep: 0,
      recommendationId: null,
      recommendationSource: null,
      recommendationType: null,
      prioritySnapshot: null,
      sessionOrigin: null,
      cycleId: null,
      cycleBlockId: null,
    });
    guidedStudyService.reset();
    pipTimer.close();
    updateTimerDisplay();
    updateTimerControls();
    announceTimerEvent('reset');
    scheduleSave();
    refreshStudyActionViews();
  }

  function restoreTimerFromState() {
    const state = getState();
    clearInterval(timerIntervalId);
    timerIntervalId = null;
    timerSeconds = currentTimerSeconds();
    timerStartedAt = state.activeTimer.startedAt || null;
    timerRunning = Boolean(state.activeTimer.isRunning);
    const runStart = state.activeTimer.runStartedAt
      ? Date.parse(state.activeTimer.runStartedAt)
      : 0;
    const recoveredLongRun = timerRunning && runStart && Date.now() - runStart > 4 * 60 * 60 * 1000;
    if (recoveredLongRun) {
      pauseTimer(false);
      scheduleSave();
      setTimeout(
        () =>
          showConfirm(
            `Uma sessão longa foi recuperada com ${formatDuration(timerSeconds)}. Manter esse tempo e continuar com o cronômetro pausado?`,
            () => showToast('Tempo recuperado. Você pode continuar ou finalizar a sessão.'),
            () => {
              resetTimer();
              showToast('Intervalo recuperado descartado.');
            },
            {
              title: 'Manter o tempo recuperado?',
              confirmLabel: 'Manter tempo',
              cancelLabel: 'Descartar tempo',
              dismissConfirms: true,
              confirmVariant: 'primary',
            }
          ),
        0
      );
    } else if (timerRunning) {
      timerIntervalId = setInterval(timerTick, 1000);
    }
    updateTimerDisplay();
    populateTimerContextControls();
    updateTimerControls();
  }

  function startPlannedActivity(
    itemId: string,
    opts?: { targetMinutes?: number | null; warmup?: boolean }
  ) {
    const state = getState();
    const found = findDailyPlanItem(itemId);
    if (!found) {
      showToast('Esta atividade não está mais disponível no plano.');
      return;
    }
    const execution = getDailyExecutionItems().items!.find((item: any) => item.id === itemId);
    if (!execution || execution.remainingSeconds <= 0) {
      showToast('Esta atividade não está disponível para iniciar.');
      return;
    }
    if (timerSeconds > 0) {
      showToast('Finalize ou zere a sessão atual antes de iniciar outra atividade.');
      return;
    }
    const { plan, item } = found;
    if (item.topicId) {
      const candidate = intelligenceCandidates().find(
        (candidate: any) => candidate.topicId === item.topicId
      );
      if (!candidate || candidate.archived || candidate.blockedPrerequisites.length) {
        showToast(
          'Esta atividade aguarda pré-requisitos ou possui um tópico arquivado. Recalcule o plano.'
        );
        return;
      }
    }
    const remainingMinutes = Math.ceil(execution.remainingSeconds / 60);
    const targetMinutes =
      opts?.targetMinutes != null && opts.targetMinutes > 0
        ? Math.min(Math.round(opts.targetMinutes), Math.max(1, remainingMinutes))
        : remainingMinutes;
    Object.assign(state.activeTimer, {
      subjectId: item.subjectId || null,
      topicId: item.topicId || null,
      type: item.type || 'study',
      planItemId: item.id,
      targetMinutes,
      sessionOrigin: opts?.warmup ? 'quick' : 'regular',
    });
    item.executedSeconds = execution.executedSeconds;
    item.status = 'in_progress';
    item.startedAt = item.startedAt || nowISO();
    plan.updatedAt = nowISO();
    populateTimerContextControls();
    startTimer();
    renderPlanoHoje();
    timerUiController.openStudyTimerFocus();
  }

  function startGuidedTimerSession(
    opts: {
      subjectId?: string | null;
      topicId?: string | null;
      type?: string;
      targetMinutes?: number | null;
      strategy?: any;
      recommendationId?: string | null;
      recommendationSource?: string | null;
      recommendationType?: string | null;
      prioritySnapshot?: number | null;
      sessionOrigin?: 'regular' | 'cycle' | 'quick' | 'copilot';
      cycleId?: string | null;
      cycleBlockId?: string | null;
    } = {}
  ) {
    const state = getState();
    if (timerSeconds > 0) {
      showToast('Finalize ou zere a sessão atual antes de iniciar outra atividade.');
      return false;
    }
    if (opts.topicId) {
      const candidate = intelligenceCandidates().find(
        (candidate: any) => candidate.topicId === opts.topicId
      );
      if (candidate && (candidate.archived || candidate.blockedPrerequisites?.length)) {
        showToast('Esta atividade aguarda pré-requisitos ou possui um tópico arquivado.');
        return false;
      }
    }
    Object.assign(state.activeTimer, {
      subjectId: opts.subjectId || null,
      topicId: opts.topicId || null,
      type: opts.type || 'study',
      planItemId: null,
      targetMinutes:
        opts.targetMinutes != null && opts.targetMinutes > 0
          ? Math.round(opts.targetMinutes)
          : null,
      strategy: opts.strategy || null,
      strategyStep: 0,
      recommendationId: opts.recommendationId || null,
      recommendationSource: opts.recommendationSource || null,
      recommendationType: opts.recommendationType || null,
      prioritySnapshot: opts.prioritySnapshot ?? null,
      sessionOrigin: opts.sessionOrigin || 'regular',
      cycleId: opts.cycleId || null,
      cycleBlockId: opts.cycleBlockId || null,
    });
    populateTimerContextControls();
    startTimer();
    renderPlanoHoje();
    timerUiController.openStudyTimerFocus();
    return true;
  }

  const sessionModalController = createSessionModalController({
    document,
    formatTimer,
    escapeHtml,
    escapeAttr,
    getSubjectById,
    getTopicById,
    subjectsForSelection,
    topicsForSelection,
  });

  function showSessionModal() {
    manualEntry = false;
    const active = getState().activeTimer;
    const hiddenAt = active?.hiddenAt ? Date.parse(active.hiddenAt) : 0;
    const currentHidden = hiddenAt ? Math.max(0, Math.floor((Date.now() - hiddenAt) / 1000)) : 0;
    sessionModalController.show(timerSeconds, active || {}, {
      hiddenSeconds: Math.max(lastHiddenSeconds, currentHidden),
    });
  }

  function closeSessionModal() {
    sessionModalController.hide({ restoreFocus: false });
    if (!manualEntry) resetTimer();
  }

  function dismissSessionModal() {
    if (manualEntry) return discardManualEntry();
    sessionModalController.hide();
    document.getElementById('timerFinishBtn')?.focus();
  }

  function discardSessionFromModal() {
    if (manualEntry) return discardManualEntry();
    sessionModalController.hide({ restoreFocus: false });
    showConfirm(
      `Descartar esta sessão de ${formatDuration(timerSeconds)}? O tempo não será registrado.`,
      closeSessionModal,
      () => {
        sessionModalController.reopen();
        document.getElementById('sessionModalSkipBtn')?.focus();
        queueMicrotask(() => {
          document.getElementById('sessionModalSkipBtn')?.focus();
        });
      },
      { title: 'Descartar a sessão?', confirmLabel: 'Descartar sessão' }
    );
  }

  function finishStudyTimer() {
    if (timerSeconds === 0 && !timerRunning && !hasStartedStudyTimer()) {
      showToast('O cronômetro ainda não começou.');
      return;
    }
    pauseTimer();
    if (timerSeconds === 0) {
      timerSeconds = 1;
      getState().activeTimer.accumulatedSeconds = 1;
    }
    announceTimerEvent('finish');
    showSessionModal();
  }

  // O registro manual não lê nem altera o cronômetro: a sessão em andamento continua como está.
  function openManualSessionModal() {
    manualEntry = true;
    const { subjectId, topicId, type } = getState().activeTimer;
    // Sem matéria no cronômetro, sugere a próxima atividade do plano; a folha avisa que é sugestão.
    const next = subjectId ? null : getDailyExecutionItems?.()?.priority?.nextItem;
    const suggested = next?.subjectId ? next : null;
    sessionModalController.show(
      0,
      suggested
        ? { subjectId: suggested.subjectId, topicId: suggested.topicId, type: suggested.type }
        : { subjectId, topicId, type },
      { manual: true, suggestedFromPlan: Boolean(suggested) }
    );
  }

  function discardManualEntry() {
    const { durationMinutes, resolved, notes } = sessionModalController.readFormValues();
    if (!durationMinutes && !resolved && !notes) {
      sessionModalController.hide();
      return;
    }
    sessionModalController.hide({ restoreFocus: false });
    showConfirm(
      'O que você preencheu não será registrado.',
      () => {},
      () => sessionModalController.reopen(),
      { title: 'Descartar este registro?', confirmLabel: 'Descartar registro' }
    );
  }

  function showSessionResult(
    session: Record<string, any>,
    nextPriority: Record<string, any> | null,
    priorityChanged: boolean,
    day: any = null,
    planNext: Record<string, any> | null = null,
    outcome: Record<string, any> | null = null
  ) {
    const result = document.getElementById('sessionResult');
    if (!result) return;
    const state = getState();
    const isFirstSession = (state.studySessions || []).length === 1;
    const isAuthenticated = Boolean(loadCachedProfile()?.userId);
    mountPreact(
      h(HtmlSlot, {
        html: renderSessionResult(
          {
            ...buildSessionResultViewModel(session, nextPriority, priorityChanged, {
              subjectName: getSubjectName,
              topicName: getTopicName,
              formatMinutes: formatPlanMinutes,
              day,
              planNext,
              outcome,
              formatDate: formatDateBR,
              isFirstSession,
              isAuthenticated,
              sessionsCount: (state.studySessions || []).length,
            }),
            achievement: getAchievementNote(),
          },
          { escapeHtml, escapeAttr }
        ),
      }),
      result
    );
    if (document.body.classList.contains('timer-focus-active')) {
      timerUiController.clearTimerFocusReturnTab();
      timerUiController.toggleTimerFocus(false);
    }
    result.hidden = false;
    activateTab(TIMER_TAB);
    result.scrollIntoView({ block: 'center', behavior: scrollBehavior() });
    result.focus({ preventScroll: true });
  }

  function bindEvents() {
    document.getElementById('timerStartBtn')!.addEventListener('click', startTimer);
    document.getElementById('timerPauseBtn')!.addEventListener('click', () => pauseTimer());
    document.addEventListener?.('keydown', event => {
      if (!event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      const timerPanel = document.getElementById('panel-hoje');
      const isTimerContext = Boolean(timerPanel?.classList.contains('active') || isTimerRunning());
      if (!isTimerContext) return;
      const key = String(event.key || '').toLowerCase();
      if (key === 'p') {
        event.preventDefault();
        if (isTimerRunning()) pauseTimer();
        else startTimer();
      } else if (key === 'f') {
        event.preventDefault();
        document.getElementById('timerFocusToggle')?.click();
      }
    });
    const handleSubjectChange = (subjectId: string | null) => {
      const state = getState();
      state.activeTimer.subjectId = subjectId || null;
      state.activeTimer.topicId = null;
      populateTimerTopicSelect(state.activeTimer.subjectId!, null);
      renderTimerFocusContext();
      scheduleSave();
    };
    const subjectMount = document.getElementById('timerSubjectMount');
    if (
      typeof globalThis.document !== 'undefined' &&
      subjectMount?.ownerDocument === globalThis.document
    ) {
      studyTimerViewController.onSubjectChange(nextSubjectId => {
        handleSubjectChange(nextSubjectId);
      });
    } else {
      document
        .getElementById('timerSubjectSelect')!
        .addEventListener('change', function (this: HTMLSelectElement) {
          handleSubjectChange(this.value || null);
        });
    }
    document
      .getElementById('timerTopicSelect')!
      .addEventListener('change', function (this: HTMLSelectElement) {
        const state = getState();
        state.activeTimer.topicId = this.value || null;
        renderTimerFocusContext();
        scheduleSave();
      });
    document
      .getElementById('timerTypeSelect')!
      .addEventListener('change', function (this: HTMLSelectElement) {
        const state = getState();
        state.activeTimer.type = (this.value as any) || 'study';
        renderTimerFocusContext();
        scheduleSave();
      });
    document.getElementById('timerResetBtn')!.addEventListener('click', () => {
      if (timerSeconds === 0) {
        return;
      }
      showConfirm('O tempo desta sessão será perdido.', resetTimer, undefined, {
        title: 'Zerar o cronômetro?',
        confirmLabel: 'Zerar cronômetro',
      });
    });
    document.getElementById('timerFinishBtn')!.addEventListener('click', finishStudyTimer);
    const timerPipBtn = document.getElementById('timerPipBtn');
    timerPipBtn!.hidden = !pipTimer.supported;
    timerPipBtn!.addEventListener('click', () =>
      pipTimer.open().catch(error => {
        console.warn('Janela flutuante indisponível', error);
        showToast('Não foi possível abrir a janela flutuante.');
      })
    );

    sessionModalController.bindEvents({
      onSkip: discardSessionFromModal,
      onDismiss: dismissSessionModal,
      onSave: formValues => {
        const currentRecs = orderByDiagnosisQueue(
          getCurrentStudyRecommendations(),
          diagnosisQueue?.()
        );
        const previousPriority = currentRecs[0] ? { ...currentRecs[0] } : null;
        const effectiveTimerSeconds =
          formValues.durationMinutes && formValues.durationMinutes > 0
            ? formValues.durationMinutes * 60
            : manualEntry
              ? 0
              : timerSeconds;
        const session = buildCompletedSessionRecord({
          timerSeconds: effectiveTimerSeconds,
          timerStartedAt: manualEntry ? null : timerStartedAt,
          activeTimer: manualEntry ? {} : getState().activeTimer,
          formValues,
          nowISO,
          localDateFromTimestamp,
          uid,
        });
        saveSessionBookmark(formValues.topicId!, session.endedAt);
        const dayBefore = session.date === todayISO() ? getDailyExecutionItems() : null;
        // The result compares in-memory values around the save; nothing extra is stored.
        const readinessBefore = getReadinessResult ? getReadinessResult() : getReadinessValue();
        const reviewIdsBefore = new Set(
          (getState().reviewAgenda || []).map((item: any) => item.id)
        );
        if (!manualEntry && guidedStudyService.current()) guidedStudyService.complete(session);
        else sessionService.complete(session);
        const state = getState();
        if (session.durationSeconds > 0 && session.subjectId && session.topicId) {
          const subject = (state.subjects || []).find((s: any) => s.id === session.subjectId);
          const topic = subject?.topics?.find((t: any) => t.id === session.topicId);
          if (topic && topic.status === 'Não iniciado') {
            topic.status = 'Em andamento';
          }
          if (topic && formValues.topicCompleted && topic.status !== 'Concluído') {
            const now = nowISO();
            topic.status = 'Concluído';
            if (!topic.firstCompletedAt) topic.firstCompletedAt = now;
            topic.lastCompletedAt = now;
            topic.completedAt = session.date || todayISO();
            topic.completionCount = (Number(topic.completionCount) || 0) + 1;
            state.reviewAgenda = state.reviewAgenda || [];
            buildTopicReviewDrafts(
              { ...topic, subjectId: session.subjectId },
              session.date || todayISO(),
              state.reviewAgenda
            ).forEach(draft =>
              state.reviewAgenda.push({ id: uid('review'), ...draft, createdAt: now })
            );
            // Tópico terminado: a teoria que sobrava dele hoje fecha como cumprida, em vez de o
            // resultado mandar "Continuar esta atividade" do que a pessoa acabou de concluir.
            type ExecItem = {
              id: string;
              topicId?: string;
              type?: string;
              remainingSeconds: number;
            };
            const remaining = new Map<string, number>(
              ((getDailyExecutionItems().items || []) as ExecItem[])
                .filter(
                  item =>
                    item.topicId === session.topicId &&
                    dailyActivityType(item.type) === 'study' &&
                    item.remainingSeconds > 0
                )
                .map(item => [item.id, item.remainingSeconds / 60])
            );
            for (const plan of state.dailyPlans || [])
              for (const item of plan.items || [])
                if (remaining.has(item.id))
                  item.closedEarlyMinutes =
                    (Number(item.closedEarlyMinutes) || 0) + remaining.get(item.id)!;
            options.onTopicCompleted?.(session.subjectId, session.topicId);
          }
        }
        const cycle = state.studyCycle as StudyCycleQueue | null | undefined;
        if (cycle && cycle.status !== 'paused') {
          const currentBlock = getCurrentCycleBlock(cycle);
          const matchesCycle =
            Boolean(session.cycleBlockId && currentBlock?.id === session.cycleBlockId) ||
            (state.executionMode === 'sequence' &&
              Boolean(currentBlock?.subjectId && session.subjectId === currentBlock.subjectId));
          if (matchesCycle) {
            const cycleResult = recordStudyCycleBlockExecution(cycle, {
              sessionId: session.id,
              actualMinutes: Math.max(1, Math.round((Number(session.durationSeconds) || 0) / 60)),
              source: (session.origin as any) || 'cycle',
              nowISO: nowISO(),
            });
            if (cycleResult.status !== 'duplicate') {
              state.studyCycle = cycleResult.cycle;
            }
          }
        }
        persistAndRender();
        if (typeof document !== 'undefined') {
          const properties = studySessionCompletedProperties(
            session,
            (getState().studySessions || []).length === 1,
            typeof localStorage !== 'undefined' ? localStorage : null
          );
          document.dispatchEvent(
            new CustomEvent('extrato:telemetry', {
              detail: { event: 'study_session_completed', properties },
            })
          );
        }
        const dayAfter = dayBefore ? getDailyExecutionItems() : null;
        const outcome = {
          readiness: {
            before: readinessBefore,
            after: getReadinessResult ? getReadinessResult() : getReadinessValue(),
          },
          reviewDates: (getState().reviewAgenda || [])
            .filter((item: any) => !reviewIdsBefore.has(item.id) && item.status !== 'Concluído')
            .map((item: any) => item.date)
            .filter(Boolean)
            .sort(),
        };
        renderStudyRecommendation();
        renderDiagnosisCenter();
        const nextPriority =
          orderByDiagnosisQueue(getCurrentStudyRecommendations(), diagnosisQueue?.())[0] || null;
        const priorityChanged =
          previousPriority &&
          nextPriority &&
          !sameStudyActionTarget(previousPriority, nextPriority);
        const openSimulationFlow = formValues.type === 'simulation';
        closeSessionModal();
        showSessionResult(
          session,
          nextPriority,
          priorityChanged,
          dayBefore?.progress && dayAfter?.progress
            ? { before: dayBefore.progress, after: dayAfter.progress, total: dayAfter.items.length }
            : null,
          (dayAfter || getDailyExecutionItems()).priority?.nextItem || null,
          outcome
        );
        if (openSimulationFlow) {
          activateTab('questoes');
          addSimuladoRow();
          showToast('Complete agora os resultados do simulado.');
        }
      },
    });

    document.addEventListener('visibilitychange', () => {
      const state = getState();
      if (document.hidden) {
        if (
          shouldMarkHidden({ isRunning: state.activeTimer.isRunning, pipOpen: pipTimer.isOpen() })
        ) {
          state.activeTimer.hiddenAt = nowISO();
          scheduleSave();
        }
        return;
      }
      const hiddenAt = state.activeTimer.hiddenAt ? Date.parse(state.activeTimer.hiddenAt) : 0;
      if (!state.activeTimer.isRunning || !hiddenAt) return;
      const awaySeconds = Math.max(0, Math.floor((Date.now() - hiddenAt) / 1000));
      if (awaySeconds > lastHiddenSeconds) lastHiddenSeconds = awaySeconds;
      if (awaySeconds >= 2 * 60 * 60) {
        pauseTimer();
        showConfirm(
          `O cronômetro ficou em segundo plano por ${formatDuration(awaySeconds)}. Manter o intervalo no tempo da sessão?`,
          () => showToast('Intervalo mantido. O cronômetro ficou pausado.'),
          () => {
            resetTimer();
            showToast('Intervalo descartado.');
          },
          {
            title: 'Manter o intervalo?',
            confirmLabel: 'Manter intervalo',
            cancelLabel: 'Descartar intervalo',
            dismissConfirms: true,
            confirmVariant: 'primary',
          }
        );
      } else {
        state.activeTimer.hiddenAt = null;
        scheduleSave();
      }
    });
  }

  function refreshTimerDisplay() {
    timerSeconds = currentTimerSeconds();
    updateTimerDisplay();
  }

  return {
    isTimerRunning,
    currentTimerSeconds,
    hasStartedStudyTimer,
    activeTimerMatchesRecommendation,
    renderActiveStudyTimerNotice,
    updateTimerDisplay,
    renderTimerFocusContext,
    renderGuidedStrategy,
    advanceGuidedStrategy,
    updateTimerControls,
    populateTimerTopicSelect,
    populateTimerContextControls,
    startPlannedActivity,
    startGuidedTimerSession,
    startTimer,
    pauseTimer,
    resetTimer,
    restoreTimerFromState,
    finishStudyTimer,
    openManualSessionModal,
    refreshTimerDisplay,
    bindEvents,
  };
}
