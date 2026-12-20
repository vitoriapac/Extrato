import { trackOnboardingStep } from '../../application/telemetry/onboarding-funnel.js';
import { DIFFICULTY_LABELS } from '../../domain/onboarding/level-labels.js';
import {
  buildOnboardingViewModel,
  isValidOnboardingTopic,
  applyOnboardingDateShortcut,
  AVAILABILITY_PRESETS,
} from '../../application/onboarding/build-onboarding-view-model.js';
import { findStarterPackById, type StarterPack } from '../../domain/onboarding/starter-packs.js';
import { applySundayRestDay } from '../../domain/onboarding/routine-sustainability.js';
import { isCapacityInformed } from '../../application/goals/capacity-informed.js';
import { normalizeCandidateProfile } from '../../domain/onboarding/candidate-profile.js';
import { normalizeEditableRatios } from '../../domain/planning/banca-strategy-policy.js';
import { KNOWN_BANCAS, normalizeBanca } from '../../domain/questions/bancas.js';
import { syncOnboardingPhase } from '../../ui/controllers/onboarding-phase-controller.js';
import { h } from 'preact';
import { mountPreact, unmountPreact } from '../../ui/preact-mount.js';
import { GuidedOnboardingModal } from '../../ui/modals/GuidedOnboardingModal.js';
import { syncDialogOpen } from '../../ui/primitives/dialog.js';
import { ManualSubjects } from './ManualSubjects.js';
import {
  validateManualSubjects,
  type ManualSubjectDraft,
} from '../../application/onboarding/manual-subject-drafts.js';
import {
  renderOnboardingEntry,
  renderOnboardingProgress,
  renderOnboardingContent,
  renderOnboardingHelp,
  renderOnboardingActions,
  onboardingBlockedReason,
  onboardingNextLabel,
  guidedProfileHintText,
} from './onboarding-renderer.js';
import { parseRawSyllabusText } from '../../application/subjects/raw-syllabus-parser.js';

export interface DocumentLike {
  getElementById(id: string): any;
  querySelector<T extends Element = Element>(selector: string): T | any;
  querySelectorAll(selector: string): any;
  createElement(tag: string): any;
  body: any;
  activeElement: any;
}

export interface OnboardingModalControllerDependencies {
  document: DocumentLike;
  getState: () => any;
  getUiState: () => any;
  isDemoMode: () => boolean;
  ensureExamCatalog: () => Promise<void>;
  showToast: (msg: string) => void;
  escapeHtml: (s: string) => string;
  escapeAttr: (s: string) => string;
  formatPlanMinutes: (mins: number) => string;
  todayISO: () => string;
  examPresets: any[];
  difficultyOptions: readonly string[];
  subjectService: {
    updateTopic: (subjectId: string, topicId: string, topic: any) => void;
    create?: (name: string) => any;
    addTopic?: (subjectId: string, input: any) => any;
    remove?: (subjectId: string) => any;
  };
  getSubjectById: (id: string) => any;
  activeSubjects: () => any[];
  scheduleSave: () => void;
  persistAndRender: () => void;
  buildStudyPlanProposal: (opts?: any) => any;
  calculateStudyPlanPreview: () => void;
  getStudyPlanPreview: () => any;
  confirmStudyPlan: () => void;
  calculateDailyPlanPreview: () => void;
  getDailyPlanPreview: () => any;
  confirmDailyPlanPreview: () => void;
  render: () => void;
  activateTab: (tabId: string) => void;
  syncModalShell: () => void;
  requestFrame?: (cb: () => void) => void;
  openExamImport?: (presetId: string, source: string) => void;
  onStructuredImport?: () => void;
  updateExamBlueprint?: (field: string, val: any, opts?: any) => void;
  updateMetaHoursDay?: (day: string, hours: string, opts?: any) => void;
  onPlanCreated?: () => void;
}

export function createOnboardingModalController(deps: OnboardingModalControllerDependencies) {
  const {
    document,
    getState,
    getUiState,
    isDemoMode,
    ensureExamCatalog,
    showToast,
    escapeHtml,
    escapeAttr,
    formatPlanMinutes,
    todayISO,
    examPresets,
    difficultyOptions,
    subjectService,
    getSubjectById,
    activeSubjects,
    scheduleSave,
    persistAndRender,
    buildStudyPlanProposal,
    calculateStudyPlanPreview,
    getStudyPlanPreview,
    confirmStudyPlan,
    calculateDailyPlanPreview,
    getDailyPlanPreview,
    confirmDailyPlanPreview,
    render,
    activateTab,
    syncModalShell,
    requestFrame = (cb: () => void) =>
      typeof requestAnimationFrame === 'function' ? requestAnimationFrame(cb) : cb(),
  } = deps;

  const mountNode =
    typeof globalThis.document !== 'undefined' &&
    document === (globalThis.document as unknown) &&
    typeof document?.createElement === 'function'
      ? document.getElementById('guidedOnboardingMount')
      : null;

  let manualDrafts: ManualSubjectDraft[] = [];
  let manualOpen = false;
  let pasteSyllabusOpen = false;
  let lastModalOpen: boolean | null = null;

  function isFocusableCandidate(el: any): boolean {
    if (!el || el === document.body || el.tagName === 'BODY' || typeof el.focus !== 'function') {
      return false;
    }
    if (el.isConnected === false || el.disabled) return false;
    if (
      typeof el.closest === 'function' &&
      el.closest('#guidedOnboardingOverlay, #firstAccessModalMount, [hidden], [inert]')
    ) {
      return false;
    }
    if (typeof el.getClientRects === 'function') {
      return el.getClientRects().length > 0;
    }
    return true;
  }

  function resolveFallbackFocusTarget(previousFocus: any) {
    const candidates = [
      previousFocus,
      document.querySelector?.('#overviewNextAction [data-guided-action="open"]'),
      document.querySelector?.('#guidedOnboarding [data-guided-action="open"]'),
      document.getElementById('tab-dashboard'),
      document.getElementById('mainContent'),
    ];
    return candidates.find(isFocusableCandidate);
  }

  function restoreFocusAfterClose(previousFocus: any): void {
    const mainContent = document.getElementById('mainContent');
    const hasAnotherModal =
      typeof document.querySelector === 'function' &&
      Boolean(document.querySelector('dialog[open], .modal-overlay.show'));
    if (mainContent && !hasAnotherModal) {
      mainContent.inert = false;
    }
    resolveFallbackFocusTarget(previousFocus)?.focus?.();
  }

  function onboardingModel() {
    const state = getState();
    const uiState = getUiState();
    const canPreview =
      Boolean(state.examDate) &&
      Object.values(state.metas.horasPorDia || {}).some(value => Number(value) > 0) &&
      (state.subjects || []).some(
        (subject: any) => !subject.archived && subject.topics?.some(isValidOnboardingTopic)
      );
    const model = buildOnboardingViewModel({
      examDate: state.examDate,
      hoursByDay: state.metas?.horasPorDia || {},
      subjects: [
        ...(state.subjects || []),
        ...manualDrafts.map((draft, index) => ({
          id: `manual-draft-${index}`,
          name: draft.name,
          topics: draft.topics.map((name, topicIndex) => ({ id: `draft-${topicIndex}`, name })),
        })),
      ],
      sessions: state.studySessions || [],
      questions: state.questoes || [],
      dailyPlans: state.dailyPlans || [],
      studyPlans: state.studyPlans || [],
      planPreview: canPreview ? buildStudyPlanProposal({ guidedDefaults: true }) : null,
      currentStep: uiState.onboarding.currentStep,
      today: todayISO(),
      presets: examPresets,
      presetId: uiState.onboarding.presetId,
      customExamName: state.examBlueprint?.customTitle || null,
      candidateProfile: state.metas?.candidateProfile || 'iniciante',
      examBanca: state.metas?.examBanca || state.examBlueprint?.banca || null,
      activityMixOverride: state.metas?.activityMixOverride || null,
    });
    return {
      ...model,
      manualDraftError: validateManualSubjects(
        manualDrafts,
        (state.subjects || []).map((subject: any) => subject.name || '')
      ),
    };
  }

  function syncGuidedNext(model?: Record<string, any>) {
    const effectiveModel = model || onboardingModel();
    // A data muda a fase (e a proporção) sem redesenhar o passo 1.
    const profileHint = document.querySelector?.('.guided-profile-hint');
    if (profileHint) profileHint.textContent = guidedProfileHintText(effectiveModel);
    const actions = document.getElementById('guidedOnboardingActions');
    const next = actions?.querySelector?.(
      '[data-guided-action="next"]'
    ) as HTMLButtonElement | null;
    if (!next) return;
    // Atalhos e o campo de data mudam o modelo sem re-render: o rótulo precisa acompanhar.
    const label = onboardingNextLabel(effectiveModel);
    if (next.firstChild?.nodeType === 3 /* Node.TEXT_NODE, sem depender do global em testes */)
      next.firstChild.textContent = label;
    next.classList?.toggle('ghost', label === 'Continuar sem data');
    const reason = onboardingBlockedReason(effectiveModel);
    next.disabled = Boolean(reason);
    let hint = actions!.querySelector('#guidedActionHint');
    if (!reason) {
      hint?.remove();
      next.removeAttribute('aria-describedby');
      return;
    }
    if (!hint) {
      hint = document.createElement('p');
      hint.className = 'guided-action-hint';
      hint.id = 'guidedActionHint';
      actions!.prepend(hint);
    }
    hint.textContent = reason;
    next.setAttribute('aria-describedby', 'guidedActionHint');
  }

  function syncGuidedModal(open: boolean) {
    if (!mountNode) return;
    if (lastModalOpen === open) return;
    lastModalOpen = open;
    mountPreact(
      h(GuidedOnboardingModal, {
        open,
        onClose: () => closeGuidedOnboarding(),
      }),
      mountNode
    );
    syncDialogOpen(document as unknown as Document, 'guidedOnboardingOverlay', open);
  }

  let lastTrackedStep: string | null = null;

  function renderGuidedOnboarding() {
    const entry = document.getElementById('guidedOnboarding');
    if (mountNode && lastModalOpen === null) {
      syncGuidedModal(false);
    }
    const overlay = document.getElementById('guidedOnboardingOverlay');
    if (!entry || !overlay) return;
    const uiState = getUiState();
    let model = onboardingModel();
    if (applyBeginnerLevels()) model = onboardingModel();
    if (!uiState.onboarding.currentStep) uiState.onboarding.currentStep = model.current.id;
    const visible = model.visible && !isDemoMode();
    const overview = document.querySelector('#panel-dashboard .overview-now');
    if (overview) overview.after(entry);
    // Entrada padrão em /app é o card de boas-vindas; /app?start=onboarding abre o assistente direto.
    const inTest = typeof window !== 'undefined' && Boolean((window as any).__EXTRATO_TEST__);
    const wasOpen = Boolean(uiState.onboarding.open);
    // Keep entry hidden as static card when modal mode is preferred
    entry.hidden = inTest ? !visible : !visible || uiState.onboarding.open;
    // Sem etapa concluída, as boas-vindas já oferecem a ação; o roteiro de 4 etapas vive no assistente.
    entry.setAttribute?.('data-fresh', String(!model.completed));
    const entryInner = document.getElementById('guidedOnboardingEntry');
    if (entryInner) {
      entryInner.innerHTML = visible ? renderOnboardingEntry(model, { escapeHtml }) : '';
    }
    syncOnboardingPhase(document, { visible });
    const modalOpen = Boolean(visible && uiState.onboarding.open);
    if (modalOpen) {
      document.body?.classList?.add?.('onboarding-open');
    } else {
      document.body?.classList?.remove?.('onboarding-open');
    }
    if (!mountNode) {
      overlay.hidden = !modalOpen;
      overlay.classList.toggle('show', modalOpen);
    }
    if (!visible) {
      uiState.onboarding.open = false;
      syncGuidedModal(false);
      return;
    }
    syncGuidedModal(modalOpen);
    // Funil: cada etapa vista conta uma vez por abertura do assistente.
    if (!modalOpen) lastTrackedStep = null;
    else if (uiState.onboarding.currentStep !== lastTrackedStep) {
      lastTrackedStep = uiState.onboarding.currentStep;
      trackOnboardingStep(`wizard_${lastTrackedStep}`);
    }
    if (modalOpen && (!wasOpen || lastModalOpen === false)) {
      requestFrame(() => {
        const currentOverlay = document.getElementById('guidedOnboardingOverlay');
        const active = document.activeElement;
        if (
          getUiState().onboarding.open &&
          (!active || active === document.body || !currentOverlay?.contains?.(active))
        ) {
          (
            document.getElementById('guidedOnboardingTitle') ||
            document.getElementById('guidedOnboardingClose')
          )?.focus?.();
        }
      });
    }
    const progressEl = document.getElementById('guidedOnboardingProgress');
    if (progressEl) progressEl.innerHTML = renderOnboardingProgress(model);

    const contentEl = document.getElementById('guidedOnboardingContent');
    if (contentEl) {
      const previousManual = contentEl.querySelector?.('[data-manual-subjects-mount]');
      if (previousManual) unmountPreact(previousManual);
      const previousPaste = contentEl.querySelector?.('.guided-paste-syllabus-box');
      if (previousPaste) unmountPreact(previousPaste);
      contentEl.innerHTML = renderOnboardingContent(model, {
        escapeHtml,
        escapeAttr,
        formatMinutes: formatPlanMinutes,
      });
      if (model.current.id === 'content' && manualOpen) {
        const mount = document.createElement('div');
        mount.setAttribute('data-manual-subjects-mount', '');
        contentEl.appendChild(mount);
        const renderManual = () =>
          mountPreact(
            h(ManualSubjects, {
              drafts: manualDrafts,
              onChange: (drafts: ManualSubjectDraft[]) => {
                manualDrafts = drafts;
                renderManual();
                syncGuidedNext(onboardingModel());
              },
            }),
            mount
          );
        renderManual();
      }
      if (model.current.id === 'content' && pasteSyllabusOpen) {
        const mount = document.createElement('div');
        mount.className =
          'guided-paste-syllabus-box grid gap-3 border-t border-border-default pt-3 mt-3';
        contentEl.appendChild(mount);
        mountPreact(
          h('div', { class: 'grid gap-3' }, [
            h(
              'label',
              {
                for: 'guidedPasteSyllabusText',
                class: 'font-medium text-sm text-content-primary',
              },
              'Cole o texto do edital copiado do PDF:'
            ),
            h('textarea', {
              id: 'guidedPasteSyllabusText',
              rows: 6,
              class:
                'w-full text-xs p-3 rounded-default border border-border-default bg-surface-card text-content-primary font-mono focus:border-brand focus:ring-1 focus:ring-brand',
              placeholder:
                'Exemplo:\nLÍNGUA PORTUGUESA:\n1. Compreensão de texto.\n2. Ortografia.\nDIREITO CONSTITUCIONAL:\n1. Direitos Fundamentais...',
            }),
            h('div', { class: 'flex flex-wrap items-center gap-2' }, [
              h(
                'button',
                {
                  type: 'button',
                  class: 'btn small',
                  'data-guided-action': 'parse-syllabus-submit',
                },
                'Interpretar e Carregar'
              ),
              h(
                'button',
                {
                  type: 'button',
                  class: 'btn ghost small',
                  'data-guided-action': 'parse-syllabus-cancel',
                },
                'Cancelar'
              ),
            ]),
          ]),
          mount
        );
      }
    }
    const helpEl = document.getElementById('guidedOnboardingHelp');
    if (helpEl) {
      helpEl.innerHTML = renderOnboardingHelp(model, {
        escapeHtml,
      });
    }
    const actionsEl = document.getElementById('guidedOnboardingActions');
    if (actionsEl) {
      actionsEl.innerHTML = renderOnboardingActions(model);
    }
    const manualBanner = document.getElementById('guidedManualReturn');
    if (manualBanner) {
      manualBanner.hidden = !uiState.onboarding.manualReturn;
      const returnBtn = manualBanner.querySelector?.(
        '[data-guided-manual-return]'
      ) as HTMLButtonElement | null;
      if (returnBtn) returnBtn.disabled = !model.hasContent;
    }
  }

  function moveOnboarding(direction: number) {
    const uiState = getUiState();
    const model = onboardingModel();
    const index = Math.max(0, Math.min(model.steps.length - 1, model.currentIndex + direction));
    uiState.onboarding.currentStep = model.steps[index].id;
    renderGuidedOnboarding();
    // Passo novo começa do topo: a prévia abria rolada onde o passo anterior tinha parado.
    let node: HTMLElement | null = document.getElementById('guidedOnboardingContent');
    for (; node; node = node.parentElement) if (node.scrollTop) node.scrollTop = 0;
  }

  async function openGuidedOnboarding({ step = null }: { step?: string | null } = {}) {
    const capturedFocus = document.activeElement;
    try {
      await ensureExamCatalog();
      const uiState = getUiState();
      const model = onboardingModel();
      uiState.onboarding.previousFocus = isFocusableCandidate(capturedFocus)
        ? (capturedFocus as HTMLElement)
        : null;
      uiState.onboarding.open = true;
      uiState.onboarding.manualReturn = false;
      uiState.onboarding.currentStep = step || model.next?.id || model.current.id;
      document.body?.classList?.add?.('onboarding-open');
      renderGuidedOnboarding();
      requestFrame(() => document.getElementById('guidedOnboardingClose')?.focus());
    } catch (error: any) {
      showToast(error.message || 'Não foi possível abrir a configuração inicial.');
    }
  }

  function suspendGuidedOnboarding() {
    const uiState = getUiState();
    uiState.onboarding.open = false;
    renderGuidedOnboarding();
  }

  function resumeGuidedOnboarding(step = 'content') {
    const uiState = getUiState();
    const model = onboardingModel();
    uiState.onboarding.currentStep = step === 'plan' && !model.hasContent ? 'content' : step;
    uiState.onboarding.open = true;
    document.body?.classList?.add?.('onboarding-open');
    renderGuidedOnboarding();
    requestFrame(() => {
      document.getElementById('guidedOnboardingClose')?.focus();
      if (uiState.onboarding.currentStep === 'content' && model.hasContent) {
        document
          .querySelector('#guidedOnboardingContent .guided-levels')
          ?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
      }
    });
  }

  function closeGuidedOnboarding({ manual = false }: { manual?: boolean } = {}) {
    const uiState = getUiState();
    const previousFocus = uiState.onboarding.previousFocus;
    uiState.onboarding.open = false;
    uiState.onboarding.dismissedForSession = !manual;
    uiState.onboarding.manualReturn = manual;
    document.body?.classList?.remove?.('onboarding-open');
    renderGuidedOnboarding();
    syncModalShell();
    restoreFocusAfterClose(previousFocus);
    requestFrame(() => {
      const hasAnotherModal =
        typeof document.querySelector === 'function' &&
        Boolean(document.querySelector('dialog[open], .modal-overlay.show'));
      if (!getUiState().onboarding.open && !hasAnotherModal) {
        const active = document.activeElement;
        if (
          !active ||
          active === document.body ||
          (typeof active.closest === 'function' && active.closest('#guidedOnboardingOverlay'))
        ) {
          restoreFocusAfterClose(previousFocus);
        }
      }
    });
    uiState.onboarding.previousFocus = null;
  }

  /**
   * Perfil Iniciante: as disciplinas recém-trazidas para o primeiro plano começam em "Preciso começar
   * pela base", em vez de "Base intermediária". Uma vez por abertura; níveis já escolhidos à mão ficam.
   */
  function applyBeginnerLevels(): boolean {
    const state = getState();
    const uiState = getUiState();
    if (!uiState.onboarding.open || uiState.onboarding.beginnerLevelsApplied) return false;
    if ((state.studyPlans || []).length) return false;
    if (normalizeCandidateProfile(state.metas?.candidateProfile) !== 'iniciante') return false;
    type TopicRow = { archived?: boolean; fieldOrigins?: { difficulty?: string } };
    const all: Array<{ id: string; archived?: boolean; topics?: TopicRow[] }> =
      state.subjects || [];
    const subjects = all.filter(subject => !subject.archived);
    if (!subjects.length) return false;
    uiState.onboarding.beginnerLevelsApplied = true;
    let changed = false;
    for (const subject of subjects) {
      const topics = (subject.topics || []).filter(topic => !topic.archived);
      if (!topics.length || topics.some(topic => topic.fieldOrigins?.difficulty === 'manual'))
        continue;
      setGuidedSubjectLevel(subject.id, 'Difícil', { refresh: false });
      changed = true;
    }
    return changed;
  }

  function setGuidedSubjectLevel(
    subjectId: string,
    level: string,
    { refresh = true }: { refresh?: boolean } = {}
  ) {
    if (!difficultyOptions.includes(level)) return;
    const subject = getSubjectById(subjectId);
    if (!subject) return;
    for (const topic of (subject.topics || []).filter((item: any) => !item.archived)) {
      subjectService.updateTopic(subjectId, topic.id, {
        ...topic,
        difficulty: level,
        estimatedStudyMinutes:
          topic.estimatedStudyMinutes ?? (level === 'Difícil' ? 120 : level === 'Fácil' ? 45 : 75),
        fieldOrigins: { ...(topic.fieldOrigins || {}), difficulty: 'manual' },
      });
    }
    if (refresh) persistAndRender();
    else scheduleSave();
  }

  function applyGuidedEffortDefaults() {
    for (const subject of activeSubjects()) {
      for (const topic of (subject.topics || []).filter((item: any) => !item.archived)) {
        if (topic.estimatedStudyMinutes == null) {
          topic.estimatedStudyMinutes =
            topic.difficulty === 'Difícil' ? 120 : topic.difficulty === 'Fácil' ? 45 : 75;
        }
      }
    }
  }

  function loadStarterPack(pack: StarterPack) {
    const state = getState();
    const newSubjects = pack.subjects.map((subj, sIdx) => {
      const subjectId = `subj-${Date.now()}-${sIdx}-${Math.random().toString(36).slice(2, 7)}`;
      return {
        id: subjectId,
        name: subj.name,
        archived: false,
        topics: subj.topics.map((top, tIdx) => ({
          id: `top-${Date.now()}-${sIdx}-${tIdx}-${Math.random().toString(36).slice(2, 7)}`,
          name: top.name,
          difficulty: top.difficulty || 'Médio',
          estimatedStudyMinutes: top.estimatedStudyMinutes || 60,
          status: 'Não iniciado',
          archived: false,
        })),
      };
    });

    state.subjects = [...(state.subjects || []), ...newSubjects];
    calculateStudyPlanPreview();
    persistAndRender();
    renderGuidedOnboarding();
    showToast(`Pacote "${pack.name}" carregado com sucesso!`);
    requestFrame(() => {
      document
        .querySelector('#guidedOnboardingContent .guided-levels')
        ?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    });
  }

  function createGuidedInitialPlan() {
    if (!onboardingModel().canCreatePlan) return;
    const uiState = getUiState();
    applyGuidedEffortDefaults();
    calculateStudyPlanPreview();
    const preview = getStudyPlanPreview();
    if (!preview || preview.state === 'insufficient' || !preview.items?.length) {
      uiState.onboarding.currentStep = 'plan';
      renderGuidedOnboarding();
      showToast('Confira os dados indicados antes de confirmar o plano.');
      return;
    }
    confirmStudyPlan();
    trackOnboardingStep('plan_created');
    calculateDailyPlanPreview();
    const dailyPreview = getDailyPlanPreview();
    if (dailyPreview?.state === 'proposal') confirmDailyPlanPreview();
    uiState.onboarding.currentStep = 'plan';
    uiState.onboarding.open = false;
    document.body.classList.remove('onboarding-open');
    renderGuidedOnboarding();
    render();
    activateTab('hoje');
    window?.scrollTo?.({ top: 0, behavior: 'auto' });
    showToast('Plano semanal pronto! Comece pela primeira atividade de hoje.');
    requestFrame(() => {
      const target =
        document.querySelector<HTMLElement>('#firstStepsMissionCard button') ||
        document.querySelector<HTMLElement>('#planoHojeContent .btn');
      target?.focus?.({ preventScroll: true });
      // O tour devolve o foco a este alvo ao terminar.
      deps.onPlanCreated?.();
    });
  }

  function applyRestDayHours() {
    const newHours = applySundayRestDay(getState().metas?.horasPorDia || {});
    for (let day = 0; day <= 6; day++) {
      const hours = newHours[String(day)] ?? 0;
      deps.updateMetaHoursDay?.(String(day), String(hours), { refresh: false });
      const input = document.querySelector<HTMLInputElement>(`[data-guided-day="${day}"]`);
      if (input) input.value = String(hours);
    }
    syncGuidedNext(onboardingModel());
    renderGuidedOnboarding();
  }

  /** Quem ainda não informou horas começa na rotina "Trabalho + Estudo" (14 h, folga no domingo),
   * e não nas 17 h 30 do padrão, que pesam para quem está começando. */
  function suggestRestDayOnFirstVisit() {
    if (getUiState().onboarding.currentStep !== 'availability' || isCapacityInformed(getState()))
      return;
    const preset = AVAILABILITY_PRESETS.find(p => p.id === 'work_study');
    if (!preset) return applyRestDayHours();
    for (let day = 0; day <= 6; day++)
      deps.updateMetaHoursDay?.(String(day), String(preset.hoursByDay[String(day)] ?? 0), {
        refresh: false,
      });
    syncGuidedNext(onboardingModel());
    renderGuidedOnboarding();
  }

  let lastAutoInferredBanca: string | null = null;
  // O que a pessoa digitou no filtro vira o nome sugerido se ela escolher "Outro concurso".
  let lastExamQuery = '';
  // updateExamBlueprint não conhece "customTitle": o nome de "Outro concurso" se perdia ao salvar.
  function saveCustomExamName(name: string) {
    const state = getState();
    state.examBlueprint = { ...(state.examBlueprint || {}), customTitle: name.trim() || undefined };
    scheduleSave();
  }

  function inferPresetBanca(preset: any): string | null {
    if (!preset) return null;
    if (preset.banca) return normalizeBanca(preset.banca);
    const haystack = `${preset.name || ''} ${preset.description || ''}`;
    for (const banca of KNOWN_BANCAS) {
      const escaped = banca.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`\\b${escaped}\\b`, 'i').test(haystack)) {
        return banca;
      }
    }
    if (/\bcespe\b/i.test(haystack)) return 'Cebraspe';
    if (/^(bb|caixa)\b/i.test(String(preset.id || ''))) return 'Cesgranrio';
    return null;
  }

  async function handleOverlayClick(event: MouseEvent) {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    const dateOffsetBtn = target.closest<HTMLElement>('[data-guided-date-offset]');
    if (dateOffsetBtn) {
      const offset = Number(dateOffsetBtn.dataset.guidedDateOffset) || 0;
      const input = document.getElementById('guidedExamDate') as HTMLInputElement | null;
      if (input) {
        const today = input.min || todayISO();
        input.value = applyOnboardingDateShortcut(today, offset);
        deps.updateExamBlueprint?.('examDate', input.value, { refresh: false });
        const buttons = document.querySelectorAll('[data-guided-date-offset]');
        buttons.forEach((b: any) => {
          const active = (b as HTMLElement).dataset.guidedDateOffset === String(offset);
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        syncGuidedNext(onboardingModel());
      }
      return;
    }

    const routinePresetBtn = target.closest<HTMLElement>('[data-guided-availability-preset]');
    if (routinePresetBtn) {
      const presetId = routinePresetBtn.dataset.guidedAvailabilityPreset;
      const preset = AVAILABILITY_PRESETS.find(p => p.id === presetId);
      if (preset) {
        for (let day = 0; day <= 6; day++) {
          const hours = preset.hoursByDay[String(day)] ?? 0;
          deps.updateMetaHoursDay?.(String(day), String(hours), { refresh: false });
          const input = document.querySelector<HTMLInputElement>(`[data-guided-day="${day}"]`);
          if (input) input.value = String(hours);
        }
        const customization = document.getElementById(
          'guidedAvailabilityDetails'
        ) as HTMLDetailsElement | null;
        if (customization) customization.open = false;
        const buttons = document.querySelectorAll('[data-guided-availability-preset]');
        buttons.forEach((b: any) => {
          const active = (b as HTMLElement).dataset.guidedAvailabilityPreset === presetId;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        const model = onboardingModel();
        syncGuidedNext(model);
        const cap = document.querySelector('#guidedOnboardingContent .guided-capacity strong');
        if (cap) cap.textContent = formatPlanMinutes(model.availableMinutes);
        const capSummary = document.querySelector(
          '#guidedOnboardingContent .guided-capacity-summary'
        );
        if (capSummary) capSummary.textContent = model.availabilitySummary || '';
      }
      return;
    }

    const bulkLevelBtn = target.closest<HTMLElement>('[data-guided-bulk-level]');
    if (bulkLevelBtn) {
      const level = bulkLevelBtn.dataset.guidedBulkLevel;
      if (level) {
        const selects = document.querySelectorAll('[data-guided-level]');
        selects.forEach((select: any) => {
          select.value = level;
          const subjectId = select.dataset.guidedLevel;
          if (subjectId) {
            setGuidedSubjectLevel(subjectId, level, { refresh: false });
          }
        });
        document.querySelectorAll('[data-guided-bulk-level]').forEach((button: HTMLElement) => {
          const on = button.dataset.guidedBulkLevel === level;
          button.setAttribute('aria-pressed', String(on));
          if (on) button.dataset.active = 'true';
          else delete button.dataset.active;
        });
        showToast(`Todas as disciplinas em "${DIFFICULTY_LABELS[level] || level}".`);
      }
      return;
    }

    const starterPackBtn = target.closest<HTMLElement>('[data-guided-starter-pack]');
    if (starterPackBtn) {
      const packId = starterPackBtn.dataset.guidedStarterPack;
      const pack = findStarterPackById(packId || '');
      if (pack) {
        loadStarterPack(pack);
      }
      return;
    }

    const profileBtn = target.closest<HTMLElement>('[data-guided-candidate-profile]');
    if (profileBtn) {
      const state = getState();
      state.metas = state.metas || {};
      state.metas.candidateProfile = normalizeCandidateProfile(
        profileBtn.dataset.guidedCandidateProfile
      );
      state.metas.activityMixOverride = null;
      scheduleSave();
      renderGuidedOnboarding();
      return;
    }

    const action = target.closest<HTMLElement>('[data-guided-action]')?.dataset.guidedAction;
    if (!action) return;
    if (action === 'cancel') closeGuidedOnboarding();
    if (action === 'back') moveOnboarding(-1);
    if (action === 'next') {
      const model = onboardingModel();
      if (onboardingBlockedReason(model)) return;
      if (model.current.id === 'content' && manualDrafts.length) {
        if (!subjectService.create || !subjectService.addTopic || !subjectService.remove) {
          showToast('Não foi possível adicionar as disciplinas.');
          return;
        }
        const created: string[] = [];
        try {
          for (const draft of manualDrafts) {
            const subject = subjectService.create(draft.name.trim());
            if (!subject?.id) throw new Error('Disciplina não criada.');
            created.push(subject.id);
            for (const name of draft.topics)
              if (!subjectService.addTopic(subject.id, { name: name.trim() }))
                throw new Error('Tópico não criado.');
          }
        } catch {
          created.forEach(id => subjectService.remove?.(id));
          showToast('Não foi possível adicionar as matérias. Revise e tente novamente.');
          return;
        }
        // Matéria digitada à mão segue o nível já escolhido para as outras (ex.: "Começar pela base").
        const levels = new Set(
          (model.subjects || [])
            .filter((subject: { id?: string }) => !String(subject.id).startsWith('manual-draft-'))
            .map((subject: { level?: string }) => subject.level)
            .filter(Boolean)
        );
        const shared = levels.size === 1 ? String([...levels][0]) : null;
        if (shared) created.forEach(id => setGuidedSubjectLevel(id, shared, { refresh: false }));
        manualDrafts = [];
        manualOpen = false;
        scheduleSave();
      }
      moveOnboarding(1);
      suggestRestDayOnFirstVisit();
    }
    if (action === 'rest-sunday') {
      applyRestDayHours();
      showToast('Domingo definido como dia de folga.');
      return;
    }
    if (action === 'import' && deps.openExamImport) {
      const importBtn = target.closest<HTMLButtonElement>('[data-guided-action="import"]');
      const originalHtml = importBtn?.innerHTML ?? '';
      if (importBtn) {
        importBtn.disabled = true;
        importBtn.setAttribute('aria-busy', 'true');
        importBtn.textContent = 'Carregando edital…';
      }
      try {
        await deps.openExamImport(getUiState().onboarding.presetId, 'onboarding');
      } finally {
        if (importBtn && importBtn.isConnected) {
          importBtn.disabled = false;
          importBtn.removeAttribute('aria-busy');
          importBtn.innerHTML = originalHtml;
        }
      }
      return;
    }
    if (action === 'paste-syllabus') {
      pasteSyllabusOpen = true;
      manualOpen = false;
      renderGuidedOnboarding();
      document.getElementById('guidedPasteSyllabusText')?.focus();
      return;
    }
    if (action === 'parse-syllabus-submit') {
      const textarea = document.getElementById(
        'guidedPasteSyllabusText'
      ) as HTMLTextAreaElement | null;
      const text = textarea?.value || '';
      if (!text.trim()) {
        showToast('Cole o texto do edital antes de interpretar.');
        return;
      }
      const parsed = parseRawSyllabusText(text);
      if (!parsed.subjects.length) {
        showToast(
          'Nenhuma disciplina identificada. Verifique se os títulos de matérias estão no texto.'
        );
        return;
      }
      manualDrafts = parsed.subjects.map(s => ({
        name: s.name,
        topics: s.topics.map(t => t.name),
      }));
      pasteSyllabusOpen = false;
      manualOpen = true;
      renderGuidedOnboarding();
      showToast(
        `${parsed.totalSubjects} disciplinas e ${parsed.totalTopics} tópicos extraídos! Revise abaixo.`
      );
      return;
    }
    if (action === 'parse-syllabus-cancel') {
      pasteSyllabusOpen = false;
      renderGuidedOnboarding();
      return;
    }
    if (action === 'structured' && deps.onStructuredImport) {
      deps.onStructuredImport();
    }
    if (action === 'manual') {
      if (onboardingModel().current.id === 'content') {
        manualOpen = true;
        if (!manualDrafts.length) manualDrafts = [{ name: '', topics: [''] }];
        renderGuidedOnboarding();
        document.querySelector<HTMLElement>('[data-manual-subjects-mount] input')?.focus();
      } else {
        closeGuidedOnboarding({ manual: true });
        activateTab('disciplinas');
        document.getElementById('addSubjectBtn')?.focus();
      }
    }
    if (action === 'availability') {
      getUiState().onboarding.currentStep = 'availability';
      renderGuidedOnboarding();
      suggestRestDayOnFirstVisit();
    }
    if (action === 'create-plan') createGuidedInitialPlan();
    // Sem data, o iniciante saía sem plano e "Montar meu plano" voltava a esta tela: um prazo estimado
    // de 6 meses cria o plano já, e a data se troca depois em Planejamento.
    if (action === 'estimate-date') {
      deps.updateExamBlueprint?.('examDate', applyOnboardingDateShortcut(todayISO(), 180), {
        refresh: false,
      });
      renderGuidedOnboarding();
      return;
    }
    if (action === 'explore-no-plan') {
      closeGuidedOnboarding();
      activateTab('hoje');
      requestFrame(() => {
        if (!document.activeElement || document.activeElement === document.body) {
          document.getElementById('tab-hoje')?.focus?.();
        }
      });
      showToast('Você pode informar a data depois em Planejamento. Nenhum plano foi criado.');
      return;
    }
    if (['back', 'next', 'availability'].includes(action)) {
      document.getElementById('guidedOnboardingClose')?.focus();
    }
  }

  function handleOverlayKeydown(event: KeyboardEvent | any) {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeGuidedOnboarding();
    }
  }

  function bindEvents() {
    if (mountNode) {
      syncGuidedModal(false);
    }
    const overlay = document.getElementById('guidedOnboardingOverlay');
    if (overlay) {
      overlay.addEventListener('click', handleOverlayClick);
      if (!mountNode) {
        overlay.addEventListener('keydown', handleOverlayKeydown);
      }
      overlay.addEventListener('input', (event: Event) => {
        const target = event.target as HTMLInputElement | null;
        if (target?.id !== 'guidedExamSearch') return;
        const select = document.getElementById('guidedExamPreset') as HTMLSelectElement | null;
        if (!select) return;
        const normalize = (value: string) =>
          value
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .trim();
        const query = normalize(target.value || '');
        lastExamQuery = (target.value || '').trim();
        const selected = select.value;
        let matches = 0;
        select.querySelectorAll('optgroup').forEach(group => {
          let visibleInGroup = 0;
          const groupMatch = query ? normalize(group.label || '').includes(query) : false;
          group.querySelectorAll('option').forEach(option => {
            const keep =
              !query ||
              groupMatch ||
              option.value === selected ||
              normalize(option.textContent || '').includes(query);
            option.hidden = !keep;
            if (keep) visibleInGroup++;
          });
          group.hidden = visibleInGroup === 0;
          matches += visibleInGroup;
        });
        const hint = document.getElementById('guidedExamSearchHint');
        if (hint) {
          hint.hidden = !query || matches > 0;
          hint.textContent = hint.hidden
            ? ''
            : `Nenhum concurso com "${lastExamQuery}" no catálogo. Escolha "Outro concurso ou exame..." e o nome vem preenchido.`;
        }
      });
      overlay.addEventListener('change', (event: any) => {
        const target = event.target as HTMLElement;
        if (target?.id === 'guidedExamPreset') {
          const ui = getUiState();
          if (ui.onboarding) {
            const presetId = (target as HTMLInputElement).value;
            ui.onboarding.presetId = presetId;
            if (presetId === 'custom' && lastExamQuery && !getState().examBlueprint?.customTitle)
              saveCustomExamName(lastExamQuery);
            const state = getState();
            const currentBanca = state.metas?.examBanca || null;
            if (!currentBanca || currentBanca === lastAutoInferredBanca) {
              const preset = examPresets.find((item: any) => item.id === presetId);
              const inferred = inferPresetBanca(preset);
              if (inferred || currentBanca === lastAutoInferredBanca) {
                state.metas = state.metas || {};
                state.metas.examBanca = inferred;
                state.metas.activityMixOverride = null;
                lastAutoInferredBanca = inferred;
                scheduleSave();
              }
            }
            renderGuidedOnboarding();
          }
          return;
        }
        if (target?.id === 'guidedCustomExamName') {
          saveCustomExamName((target as HTMLInputElement).value);
          return;
        }
        if (target?.id === 'guidedExamBanca') {
          const state = getState();
          state.metas = state.metas || {};
          state.metas.examBanca = (target as HTMLSelectElement).value || null;
          state.metas.activityMixOverride = null;
          scheduleSave();
          return;
        }
        if (target?.dataset?.guidedRatio) {
          const theory = Number(
            (document.getElementById('guidedRatioTheory') as HTMLInputElement | null)?.value ?? 45
          );
          const questions = Number(
            (document.getElementById('guidedRatioQuestions') as HTMLInputElement | null)?.value ??
              40
          );
          const reviews = Number(
            (document.getElementById('guidedRatioReviews') as HTMLInputElement | null)?.value ?? 15
          );
          const state = getState();
          state.metas = state.metas || {};
          const normalized = normalizeEditableRatios({
            theory,
            questions,
            reviews,
          });
          state.metas.activityMixOverride = normalized;
          const summaryEl = document.querySelector('.guided-strategy-summary-text');
          if (summaryEl) {
            summaryEl.textContent = `${Math.round(normalized.theory * 100)}% Teoria · ${Math.round(normalized.questions * 100)}% Questões · ${Math.round(normalized.reviews * 100)}% Revisões — Ajustar`;
          }
          scheduleSave();
          return;
        }
        if (target?.id === 'guidedExamDate') {
          deps.updateExamBlueprint?.('examDate', (target as HTMLInputElement).value, {
            refresh: false,
          });
          syncGuidedNext(onboardingModel());
          return;
        }
        if (target?.dataset?.guidedDay !== undefined) {
          deps.updateMetaHoursDay?.(target.dataset.guidedDay, (target as HTMLInputElement).value, {
            refresh: false,
          });
          const model = onboardingModel();
          syncGuidedNext(model);
          const cap = document.querySelector('#guidedOnboardingContent .guided-capacity strong');
          if (cap) cap.textContent = formatPlanMinutes(model.availableMinutes);
          const capSummary = document.querySelector(
            '#guidedOnboardingContent .guided-capacity-summary'
          );
          if (capSummary) capSummary.textContent = model.availabilitySummary || '';
          return;
        }
        if (target?.dataset?.guidedLevel) {
          setGuidedSubjectLevel(target.dataset.guidedLevel, (target as HTMLInputElement).value, {
            refresh: false,
          });
        }
      });
    }
    if (!mountNode) {
      document
        .getElementById('guidedOnboardingClose')
        ?.addEventListener('click', () => closeGuidedOnboarding());
    }
    // Boas-vindas (Visão geral) e cartão de configuração abrem o mesmo assistente.
    for (const id of ['overviewNextAction', 'guidedOnboarding'])
      document.getElementById(id)?.addEventListener('click', (event: any) => {
        if ((event.target as HTMLElement)?.closest('[data-guided-action="open"]'))
          openGuidedOnboarding();
      });
  }

  return {
    onboardingModel,
    syncGuidedNext,
    renderGuidedOnboarding,
    moveOnboarding,
    openGuidedOnboarding,
    suspendGuidedOnboarding,
    resumeGuidedOnboarding,
    closeGuidedOnboarding,
    setGuidedSubjectLevel,
    applyGuidedEffortDefaults,
    createGuidedInitialPlan,
    handleOverlayClick,
    handleOverlayKeydown,
    bindEvents,
  };
}
