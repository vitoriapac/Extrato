import { trackOnboardingStep } from '../../application/telemetry/onboarding-funnel.js';
import { h } from 'preact';
import {
  createGuidedTourState,
  nextTourStep,
  prevTourStep,
  closeTour,
  selectGuidedTourSteps,
  type GuidedTourState,
} from '../../domain/onboarding/guided-tour-steps.js';
import { mountPreact, unmountPreact } from '../preact-mount.js';
import { openSectionFor } from '../remembered-sections.js';

type GuidedTourPopoverComponentType =
  typeof import('../components/GuidedTourPopover.js').GuidedTourPopover;

export const GUIDED_TOUR_COMPLETED_KEY = 'extrato:guided-tour-completed';

export interface GuidedTourContext {
  hasStudyData?: boolean;
  isDemoMode?: boolean;
  activeTab?: string;
}

export interface GuidedTourControllerOptions {
  document?: Document;
  window?: Window;
  activateTab: (tab: string) => void;
  showToast?: (message: string) => void;
  getTourContext?: () => GuidedTourContext;
  onCompleteAction?: () => void;
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
}

export function createGuidedTourController({
  document = globalThis.document,
  window = globalThis.window,
  activateTab,
  showToast = () => {},
  getTourContext,
  onCompleteAction,
  storage,
}: GuidedTourControllerOptions) {
  let tourState: GuidedTourState = Object.freeze({
    active: false,
    currentIndex: -1,
    steps: Object.freeze([]),
    currentStep: null,
    totalSteps: 0,
    isFirst: true,
    isLast: true,
  });

  let previousFocusedElement: HTMLElement | null = null;
  let currentHighlightedElement: HTMLElement | null = null;
  let overlayContainer: HTMLElement | null = null;
  let renderTimeoutId: ReturnType<typeof setTimeout> | null = null;
  let repositionFrameId: number | null = null;
  let originTab: string | null = null;
  let startedFromNewUserFlow = false;
  let GuidedTourPopoverComponent: GuidedTourPopoverComponentType | null = null;
  let popoverLoadPromise: Promise<GuidedTourPopoverComponentType> | null = null;

  function loadPopoverComponent(): Promise<GuidedTourPopoverComponentType> {
    if (GuidedTourPopoverComponent) return Promise.resolve(GuidedTourPopoverComponent);
    popoverLoadPromise ||= import('../components/GuidedTourPopover.js').then(mod => {
      GuidedTourPopoverComponent = mod.GuidedTourPopover;
      return GuidedTourPopoverComponent;
    });
    return popoverLoadPromise;
  }

  function ensureOverlayContainer(): HTMLElement {
    let container = document.getElementById('guidedTourContainer');
    if (!container) {
      container = document.createElement('div');
      container.id = 'guidedTourContainer';
      document.body.appendChild(container);
    }
    overlayContainer = container;
    return container;
  }

  function removeHighlight() {
    if (currentHighlightedElement) {
      currentHighlightedElement.classList.remove('is-tour-highlighted');
      currentHighlightedElement = null;
    }
  }

  function measurePopoverHeight(container: HTMLElement | null): number {
    const popover = container?.querySelector?.<HTMLElement>('#guidedTourPopover');
    const measured = popover?.getBoundingClientRect?.().height || 0;
    return measured > 80 ? Math.ceil(measured) : 236;
  }

  function calculatePosition(target: HTMLElement, popoverHeight = 236): Record<string, string> {
    const rect = target.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let popoverWidth = Math.min(380, Math.max(280, vw - 24));
    const bottomNavMargin = vw <= 760 ? 80 : 16;
    const stickyBottom =
      document.querySelector<HTMLElement>('.sticky-shell')?.getBoundingClientRect().bottom ?? 0;
    const topSafeMargin = Math.max(12, Math.ceil(stickyBottom) + 8);

    let left = rect.left + rect.width / 2 - popoverWidth / 2;
    if (left < 12) left = 12;
    if (left + popoverWidth > vw - 12) left = Math.max(12, vw - popoverWidth - 12);

    let top = rect.bottom + 12;
    if (top + popoverHeight > vh - bottomNavMargin) {
      if (rect.top - popoverHeight - 12 >= topSafeMargin) {
        top = rect.top - popoverHeight - 12;
      } else if (vw >= 900 && rect.width < vw - 300 - 48) {
        // Alvo alto em desktop: tenta posicionar ao lado direito ou esquerdo do alvo
        const rightSpace = vw - rect.right - 24;
        const leftSpace = rect.left - 24;
        // Ao lado cabe um cartão um pouco mais estreito (até 300 px) em vez de cobrir o próprio alvo.
        if (rightSpace >= 300) {
          popoverWidth = Math.min(popoverWidth, rightSpace);
          left = rect.right + 16;
          top = Math.max(topSafeMargin, Math.min(rect.top, vh - popoverHeight - bottomNavMargin));
        } else if (leftSpace >= popoverWidth) {
          left = rect.left - popoverWidth - 16;
          top = Math.max(topSafeMargin, Math.min(rect.top, vh - popoverHeight - bottomNavMargin));
        } else {
          top = Math.max(topSafeMargin, vh - popoverHeight - bottomNavMargin);
        }
      } else {
        top = Math.max(topSafeMargin, vh - popoverHeight - bottomNavMargin);
      }
    }
    if (top + popoverHeight > vh - bottomNavMargin) {
      top = Math.max(topSafeMargin, vh - popoverHeight - bottomNavMargin);
    }
    if (top < topSafeMargin) top = topSafeMargin;

    return {
      left: `${Math.round(left)}px`,
      top: `${Math.round(top)}px`,
      maxWidth: `${popoverWidth}px`,
    };
  }

  function resolveVisibleTarget(selector: string): HTMLElement | null {
    // A lista "a, b" é ordem de preferência (o 1º visível ganha), não ordem do documento.
    const visible = (el: HTMLElement) => {
      if (el.hidden || el.closest?.('[hidden]')) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const parts = selector.split(',').map(part => part.trim());
    for (const part of parts) {
      const found = Array.from(document.querySelectorAll<HTMLElement>(part)).find(visible);
      if (found) return found;
    }
    return document.querySelector<HTMLElement>(selector);
  }

  function mountPopoverForStep({ focusNext = false } = {}) {
    if (!tourState.active || !tourState.currentStep || !GuidedTourPopoverComponent) return;
    const step = tourState.currentStep;
    const target = resolveVisibleTarget(step.selector);

    removeHighlight();
    let targetRect: { left: number; top: number; width: number; height: number } | null = null;
    if (target) {
      target.classList.add('is-tour-highlighted');
      currentHighlightedElement = target;
      const b = target.getBoundingClientRect();
      targetRect = {
        left: Math.round(b.left),
        top: Math.round(b.top),
        width: Math.round(b.width),
        height: Math.round(b.height),
      };
    }

    const container = ensureOverlayContainer();
    const initialHeight = measurePopoverHeight(container);
    const positionStyle = target
      ? calculatePosition(target, initialHeight)
      : {
          left: '50%',
          top: '50%',
          transform: 'translate(-50%, -50%)',
        };

    const showWarmupCta = Boolean(
      tourState.isLast &&
      startedFromNewUserFlow &&
      step.ctaAction === 'start-warmup' &&
      onCompleteAction
    );

    const vnode = h(GuidedTourPopoverComponent, {
      step,
      currentIndex: tourState.currentIndex,
      totalSteps: tourState.totalSteps,
      isFirst: tourState.isFirst,
      isLast: tourState.isLast,
      positionStyle,
      targetRect,
      showWarmupCta,
      onNext: next,
      onPrev: prev,
      onClose: close,
      onWarmupAction: showWarmupCta
        ? () => {
            markCompleted();
            trackOnboardingStep('tour_completed', { via: 'warmup' });
            tourState = closeTour(tourState);
            close();
            onCompleteAction?.();
          }
        : undefined,
    });

    mountPreact(vnode, container);

    if (focusNext) {
      const nextBtn = container.querySelector<HTMLElement>('[data-guided-tour-next="true"]');
      nextBtn?.focus();
    }
  }

  function scheduleReposition() {
    if (!tourState.active) return;
    if (repositionFrameId !== null && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(repositionFrameId);
    }
    const raf =
      typeof window.requestAnimationFrame === 'function'
        ? window.requestAnimationFrame.bind(window)
        : (cb: () => void) => setTimeout(cb, 0) as unknown as number;
    repositionFrameId = raf(() => {
      repositionFrameId = null;
      mountPopoverForStep({ focusNext: false });
    });
  }

  function renderCurrentStep() {
    if (!tourState.active || !tourState.currentStep) {
      teardown();
      return;
    }

    if (renderTimeoutId !== null) {
      clearTimeout(renderTimeoutId);
      renderTimeoutId = null;
    }

    const step = tourState.currentStep;
    activateTab(step.tab);

    // Wait a brief tick for tab rendering and element availability
    renderTimeoutId = setTimeout(async () => {
      renderTimeoutId = null;
      await loadPopoverComponent();
      if (!tourState.active || !tourState.currentStep) return;
      const target = resolveVisibleTarget(step.selector);
      if (target) {
        openSectionFor(target);
        const targetRect = target.getBoundingClientRect();
        const isCompactTallTarget =
          window.innerWidth <= 760 && targetRect.height > window.innerHeight * 0.42;
        target.scrollIntoView({
          block: isCompactTallTarget ? 'start' : 'center',
          behavior: 'instant',
        });
        // O cabeçalho fixo não pode cobrir o topo do alvo destacado.
        const stickyHeight =
          document.querySelector<HTMLElement>('.sticky-shell')?.getBoundingClientRect().bottom ?? 0;
        const overlap = stickyHeight + 12 - target.getBoundingClientRect().top;
        if (overlap > 0) window.scrollBy(0, -overlap);
      }

      mountPopoverForStep({ focusNext: true });
      // Recalcula após o primeiro frame caso a altura real do popover difira da estimativa inicial
      if (typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(() => mountPopoverForStep({ focusNext: false }));
      }
    }, 100);
  }

  function getStore() {
    return storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  }

  function markCompleted() {
    try {
      getStore()?.setItem(GUIDED_TOUR_COMPLETED_KEY, '1');
    } catch {
      // Falha silenciosa em ambientes sem storage
    }
  }

  /** Abre o tour de novo usuário logo após o primeiro plano, só se nunca foi concluído. */
  function startIfNew() {
    // Navegador automatizado (e2e) segue o fluxo sem o overlay, como o modal de primeiro acesso.
    if (window?.navigator?.webdriver) return;
    try {
      if (getStore()?.getItem(GUIDED_TOUR_COMPLETED_KEY)) return;
    } catch {
      return;
    }
    start({ mode: 'new-user' });
  }

  function start(opts: { mode?: 'auto' | 'essential' | 'full' | 'new-user' } = {}) {
    if (tourState.active) return;
    void loadPopoverComponent();
    previousFocusedElement = (document.activeElement as HTMLElement) || null;
    const context = getTourContext?.() || {};
    originTab = context.activeTab || null;
    const steps = selectGuidedTourSteps({
      hasStudyData: Boolean(context.hasStudyData),
      isDemoMode: Boolean(context.isDemoMode),
      mode: opts.mode || 'auto',
    });
    startedFromNewUserFlow = !context.isDemoMode && !context.hasStudyData && opts.mode !== 'full';
    tourState = createGuidedTourState(0, steps);
    trackOnboardingStep('tour_started', { mode: opts.mode || 'auto', steps: steps.length });
    document.body?.classList?.add('guided-tour-active');
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', scheduleReposition, { passive: true });
    window.addEventListener('scroll', scheduleReposition, { passive: true, capture: true });
    renderCurrentStep();
  }

  function next() {
    if (tourState.isLast) {
      markCompleted();
      trackOnboardingStep('tour_completed');
      tourState = closeTour(tourState);
      const destinationTab =
        startedFromNewUserFlow || originTab === 'hoje' || originTab === 'instrucoes'
          ? 'hoje'
          : originTab || 'hoje';
      close();
      activateTab(destinationTab);
      showToast(
        startedFromNewUserFlow
          ? 'Tour concluído! Comece pelo aquecimento de 15 min ou pela 1ª atividade.'
          : 'Tour concluído! Comece agora pela sua recomendação prioritária.'
      );
      return;
    }
    tourState = nextTourStep(tourState);
    renderCurrentStep();
  }

  function prev() {
    tourState = prevTourStep(tourState);
    renderCurrentStep();
  }

  function teardown() {
    if (renderTimeoutId !== null) {
      clearTimeout(renderTimeoutId);
      renderTimeoutId = null;
    }
    if (repositionFrameId !== null && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(repositionFrameId);
      repositionFrameId = null;
    }
    removeHighlight();
    document.body?.classList?.remove('guided-tour-active');
    document.removeEventListener('keydown', handleKeyDown);
    window.removeEventListener('resize', scheduleReposition);
    window.removeEventListener('scroll', scheduleReposition, { capture: true });
    if (overlayContainer) {
      unmountPreact(overlayContainer);
      overlayContainer.remove();
      overlayContainer = null;
    } else {
      const container = document.getElementById('guidedTourContainer');
      if (container) {
        unmountPreact(container);
        container.remove();
      }
    }
    if (previousFocusedElement) {
      previousFocusedElement.focus();
      previousFocusedElement = null;
    }
    originTab = null;
  }

  function close() {
    const restoreTab = originTab;
    // Concluir também passa por aqui; só a saída antecipada conta como abandono.
    if (tourState.active)
      trackOnboardingStep('tour_closed', { at: tourState.currentStep?.id || null });
    tourState = closeTour(tourState);
    teardown();
    if (restoreTab && restoreTab !== 'hoje') {
      activateTab(restoreTab);
    }
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (!tourState.active) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key === 'ArrowRight' && !tourState.isLast) {
      event.preventDefault();
      next();
      return;
    }
    if (event.key === 'ArrowLeft' && !tourState.isFirst) {
      event.preventDefault();
      prev();
    }
  }

  return {
    start,
    startIfNew,
    next,
    prev,
    close,
    getState: () => tourState,
  };
}
