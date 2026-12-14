import { scrollBehavior } from '../accessibility.js';
import { initRememberedSections, openSectionFor } from '../remembered-sections.js';
import { initPlanningSubtabs } from '../planning-subtabs.js';
/**
 * Shell UI Controller
 *
 * Responsável pela orquestração de elementos estruturais do shell da aplicação:
 * - Sincronização e acessibilidade de modais/overlays (inert no #mainContent, .modal-open no body).
 * - Navegação Home via botões de branding ([data-go-home]).
 * - Botão flutuante "Voltar ao topo" (backToTopBtn) com scroll suave e foco acessível.
 * - Alternadores de modo de execução diária (agenda vs sequência).
 * - Ações globais do Tour Guiado e Primeiros Passos.
 *
 * Camada: UI Controller / Shell.
 */

export interface ShellUiControllerOptions {
  document: Document | any;
  window: Window | any;
  activateTab: (tab: string) => void;
  state?: {
    executionMode?: string;
    [key: string]: any;
  };
  getState?: () => {
    executionMode?: string;
    subjects?: any[];
    [key: string]: any;
  };
  scheduleSave: () => void;
  persistAndRender?: () => void;
  renderPlanoHoje?: () => void;
  guidedTourController?: {
    start: () => void;
    [key: string]: any;
  };
  dismissFirstSteps?: () => void;
  restoreFirstSteps?: () => void;
  renderFirstStepsMissionCard?: () => void;
  showToast?: (message: string) => void;
  onboardingController?: {
    openGuidedOnboarding?: (opts?: any) => void;
    [key: string]: any;
  };
}

export function createShellUiController(options: ShellUiControllerOptions) {
  const {
    activateTab,
    state: initialState,
    getState,
    scheduleSave,
    persistAndRender,
    renderPlanoHoje,
    guidedTourController,
    dismissFirstSteps,
    restoreFirstSteps,
    renderFirstStepsMissionCard,
    showToast,
    onboardingController,
  } = options;
  const document = options.document as Document;
  const window = options.window as Window;

  const resolveState = () => (getState ? getState() : initialState || {});

  let modalObserver: MutationObserver | null = null;

  function getModalLayers(): HTMLElement[] {
    const overlays = Array.from(document.querySelectorAll<HTMLElement>('.modal-overlay'));
    const guidedOverlay = document.getElementById('guidedOnboardingOverlay');
    if (guidedOverlay && !overlays.includes(guidedOverlay)) {
      overlays.push(guidedOverlay);
    }
    return overlays.filter(Boolean);
  }

  function syncModalShell(): void {
    const layers = getModalLayers();
    const hasOverlay = layers.some(layer => layer.classList.contains('show') && !layer.hidden);
    const openDialogs =
      typeof document.querySelectorAll === 'function'
        ? Array.from(document.querySelectorAll<HTMLDialogElement>('dialog[open]'))
        : [];
    const hasOpenDialog = openDialogs.some(dialog => !dialog.hidden);
    const active = hasOverlay || hasOpenDialog;
    const mainContent = document.getElementById('mainContent');
    if (mainContent) {
      mainContent.inert = active;
    }
    document.body?.classList.toggle('modal-open', active);
  }

  function initModalObserver(): () => void {
    const layers = getModalLayers();
    if (typeof MutationObserver !== 'undefined') {
      modalObserver = new MutationObserver(syncModalShell);
      layers.forEach(layer =>
        modalObserver?.observe(layer, { attributes: true, attributeFilter: ['class', 'hidden'] })
      );
      [
        'remoteSyncMount',
        'confirmModalMount',
        'reviewRatingMount',
        'sessionModalMount',
        'mobileMoreSheetMount',
        'dataManagementMount',
        'examClassificationMount',
        'structuredImportMount',
        'questionsImportMount',
        'guidedOnboardingMount',
        'examImportMount',
        'whatIfSimulatorMount',
        'firstAccessModalMount',
        'recoveryMissionModalMount',
        'globalCommandPaletteMount',
        // O diálogo de card do Caderno de Erros abre e fecha dentro deste mount.
        'errorNotebookMount',
        'examProtocolSlot',
      ].forEach(mountId => {
        const mount = document.getElementById(mountId);
        if (mount) {
          modalObserver?.observe(mount, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['open', 'class', 'hidden'],
          });
        }
      });
    }
    syncModalShell();

    return () => {
      modalObserver?.disconnect();
      modalObserver = null;
    };
  }

  function initGoHomeNavigation(): void {
    document.querySelectorAll<HTMLElement>('[data-go-home]').forEach(button => {
      button.addEventListener('click', () => {
        activateTab('dashboard');
        const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({
          top: 0,
          behavior: reducedMotion ? 'auto' : 'smooth',
        });
        document
          .querySelector<HTMLElement>('.statement [data-go-home]')
          ?.focus({ preventScroll: true });
      });
    });
  }

  function initBackToTop(): () => void {
    const backToTopBtn = document.getElementById('backToTopBtn');
    if (!backToTopBtn) return () => {};

    // No celular o botão cobre o conteúdo: só aparece ao rolar para cima.
    const phone = window.matchMedia?.('(max-width: 760px)');
    let lastY = window.scrollY || 0;
    const syncBackToTop = () => {
      const y = window.scrollY || 0;
      backToTopBtn.hidden = y < 600 || Boolean(phone?.matches && y > lastY);
      lastY = y;
    };

    window.addEventListener('scroll', syncBackToTop, { passive: true });
    backToTopBtn.addEventListener('click', () => {
      const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
      document.getElementById('mainContent')?.focus({ preventScroll: true });
    });

    syncBackToTop();

    return () => {
      window.removeEventListener('scroll', syncBackToTop);
    };
  }

  function initExecutionModeSwitchers(): void {
    if (document.getElementById('todayExecutionModeMount')) {
      return;
    }
    document.getElementById('executionAgendaBtn')?.addEventListener('click', () => {
      resolveState().executionMode = 'agenda';
      scheduleSave();
      renderPlanoHoje?.();
    });

    document.getElementById('executionSequenceBtn')?.addEventListener('click', () => {
      resolveState().executionMode = 'sequence';
      scheduleSave();
      renderPlanoHoje?.();
    });
  }

  function jumpToTopic(subjectId: string, topicId: string): void {
    const currentState = resolveState();
    const s = (currentState.subjects || []).find((x: any) => x.id === subjectId);
    if (s) s.collapsed = false;
    const input = document.getElementById('globalSearchInput') as HTMLInputElement | null;
    if (input) {
      input.value = '';
      input.setAttribute('aria-expanded', 'false');
    }
    document.getElementById('globalSearchResults')?.classList.remove('show');
    (document.querySelector('.tab-btn[data-tab="disciplinas"]') as HTMLElement | null)?.click();
    persistAndRender?.();
    setTimeout(() => {
      const row = document.getElementById('topic-row-' + topicId);
      if (row) {
        row.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
        row.classList.add('highlight-flash');
        setTimeout(() => row.classList.remove('highlight-flash'), 1700);
      }
    }, 150);
  }

  function initStickyHeaderAndOverviewNav(): void {
    const stickyShell = document.querySelector('.sticky-shell');
    const overviewNav = document.querySelector('.overview-nav');

    const syncStickyMetrics = () => {
      const banner = document.getElementById('demoBanner');
      const bannerHeight =
        banner && !banner.hidden && getComputedStyle(banner).position === 'sticky'
          ? Math.ceil(banner.getBoundingClientRect().height)
          : 0;
      // Altura da faixa compacta: ao aparecer, ela é compensada em CSS para o conteúdo não descer.
      const compactHeight = Math.ceil(
        document.querySelector('.compact-header')?.getBoundingClientRect().height || 0
      );
      if (compactHeight)
        document.documentElement.style.setProperty('--compact-header-height', `${compactHeight}px`);
      document.documentElement.style.setProperty('--demo-banner-height', `${bannerHeight}px`);
      document.documentElement.style.setProperty(
        '--sticky-stack-height',
        `${Math.ceil(stickyShell?.getBoundingClientRect().height || 0) + bannerHeight}px`
      );
      document.documentElement.style.setProperty(
        '--overview-nav-height',
        `${Math.ceil(overviewNav?.getBoundingClientRect().height || 0)}px`
      );
      // Floating controls (back to top, saved notice) sit above the phone bottom bar.
      const bottomNav = document.querySelector('.primary-nav-shell');
      const bottomNavHeight =
        bottomNav && getComputedStyle(bottomNav).position === 'fixed'
          ? Math.ceil(
              bottomNav.getBoundingClientRect().height +
                (parseFloat(getComputedStyle(bottomNav).bottom) || 0)
            )
          : 0;
      document.documentElement.style.setProperty('--bottom-nav-height', `${bottomNavHeight}px`);
    };

    if (typeof IntersectionObserver !== 'undefined') {
      const statementEl = document.querySelector('.statement');
      if (statementEl) {
        const headerObserver = new IntersectionObserver(
          entries => {
            const hero = entries[0];
            stickyShell?.classList.toggle(
              'is-compact',
              !hero.isIntersecting && hero.boundingClientRect.bottom < 0
            );
            syncStickyMetrics();
          },
          { threshold: 0 }
        );
        headerObserver.observe(statementEl);
      }
    }

    initRememberedSections();
    initPlanningSubtabs();

    const demoBanner = document.getElementById('demoBanner');
    const demoMenu = document.getElementById('demoMenuToggle');
    const setDemoMenu = (open: boolean) => {
      demoBanner?.classList.toggle('is-menu-open', open);
      demoMenu?.setAttribute('aria-expanded', String(open));
    };
    demoMenu?.addEventListener('click', () =>
      setDemoMenu(!demoBanner?.classList.contains('is-menu-open'))
    );
    // Picking an action closes the menu so the strip goes back to one line.
    document.getElementById('demoBannerActions')?.addEventListener('click', event => {
      if ((event.target as Element)?.closest?.('button')) setDemoMenu(false);
    });

    document
      .querySelectorAll('.overview-nav-mobile select:not(#metasSubtabSelect)')
      .forEach((select: Element) =>
        select.addEventListener('change', (event: any) => {
          const target = document.getElementById((event.target as HTMLInputElement).value);
          if (!target) return;
          openSectionFor(target);
          target.scrollIntoView({
            block: 'start',
            behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
              ? 'auto'
              : 'smooth',
          });
          window.history.replaceState(null, '', `#${target.id}`);
        })
      );

    document
      .getElementById('overviewAttentionViewAll')
      ?.addEventListener('click', () => activateTab('hoje'));

    document.getElementById('overviewOpenPerformance')?.addEventListener('click', () => {
      activateTab('desempenho');
      // Balanço, Radar e Queda de retenção agora ficam na subaba Diagnóstico.
      window.location.hash = '#desempenho/diagnosis';
      const details = document.getElementById(
        'performanceDecisionDetails'
      ) as HTMLDetailsElement | null;
      if (!details) return;
      details.open = true;
      // activateTab rola ao topo e o roteador reaplica a aba em seguida: o scroll espera isso passar.
      window.setTimeout(
        () =>
          details.scrollIntoView({
            behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
              ? 'auto'
              : 'smooth',
            block: 'start',
          }),
        300
      );
    });

    if ('ResizeObserver' in window) {
      const stickyMetricsObserver = new ResizeObserver(syncStickyMetrics);
      if (stickyShell) stickyMetricsObserver.observe(stickyShell);
      const demoBanner = document.getElementById('demoBanner');
      if (demoBanner) stickyMetricsObserver.observe(demoBanner);
      if (overviewNav) stickyMetricsObserver.observe(overviewNav);
    }

    window.addEventListener('resize', syncStickyMetrics, { passive: true });
    window.requestAnimationFrame?.(syncStickyMetrics);
  }

  function initGuidedTourAndFirstSteps(): void {
    document.addEventListener('click', event => {
      const target = event.target as HTMLElement | null;
      if (!target) return;

      if (target.closest('[data-guided-tour-start]')) {
        guidedTourController?.start();
      }
      if (target.closest('[data-first-steps-dismiss]')) {
        dismissFirstSteps?.();
        renderFirstStepsMissionCard?.();
      }
      if (target.closest('[data-first-steps-restore]')) {
        restoreFirstSteps?.();
        activateTab('hoje');
        renderFirstStepsMissionCard?.();
        showToast?.('Guia de primeiros passos reativado.');
      }
    });

    document.querySelector('[data-guided-manual-return]')?.addEventListener('click', () => {
      activateTab('dashboard');
      onboardingController?.openGuidedOnboarding?.({ step: 'content' });
    });
  }

  function initPreferencesMenu(): () => void {
    const menu = document.getElementById('preferencesMenu');
    const trigger = document.getElementById('preferencesMenuBtn');
    if (!menu || !trigger) return () => {};
    const close = () => {
      menu.classList.remove('is-open');
      trigger.setAttribute('aria-expanded', 'false');
    };
    const onTriggerClick = (event: Event) => {
      event.stopPropagation();
      const willOpen = !menu.classList.contains('is-open');
      menu.classList.toggle('is-open', willOpen);
      trigger.setAttribute('aria-expanded', String(willOpen));
    };
    const onDocClick = (event: Event) => {
      if (!menu.classList.contains('is-open')) return;
      if (!menu.contains(event.target as Node)) close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !menu.classList.contains('is-open')) return;
      close();
      trigger.focus();
    };
    trigger.addEventListener('click', onTriggerClick);
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      trigger.removeEventListener('click', onTriggerClick);
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }

  /**
   * Dados e Tema moram no menu Preferências em qualquer largura. No desktop a busca vai para a linha
   * das abas; no celular volta para baixo do cabeçalho. Os elementos são movidos, não recriados.
   */
  function initControlsPlacement(): () => void {
    const row = document.querySelector<HTMLElement>('.global-search-row');
    const nav = document.querySelector<HTMLElement>('.primary-nav-shell');
    const home = row?.previousElementSibling;
    const items = document.getElementById('preferencesMenuItems');
    const data = document.getElementById('openDataManagementHeaderBtn');
    const theme = document.getElementById('themeToggleBtn');
    if (!row || !nav || !home || !items || !data || !theme || !window.matchMedia) return () => {};
    items.prepend(data);
    items.append(theme);
    const query = window.matchMedia('(min-width: 761px)');
    let inNav: boolean | null = null;
    const place = () => {
      if (inNav === query.matches) return;
      inNav = query.matches;
      if (query.matches) nav.append(row);
      else home.after(row);
      row.classList.toggle('global-search-row--in-nav', query.matches);
    };
    place();
    query.addEventListener('change', place);
    window.addEventListener('resize', place);
    return () => {
      query.removeEventListener('change', place);
      window.removeEventListener('resize', place);
    };
  }

  function registerShellEvents(): () => void {
    const cleanupModal = initModalObserver();
    initGoHomeNavigation();
    const cleanupBackToTop = initBackToTop();
    initExecutionModeSwitchers();
    initGuidedTourAndFirstSteps();
    const cleanupPrefsMenu = initPreferencesMenu();
    const cleanupPlacement = initControlsPlacement();

    return () => {
      cleanupPlacement();
      cleanupModal();
      cleanupBackToTop();
      cleanupPrefsMenu();
    };
  }

  return {
    syncModalShell,
    initModalObserver,
    initGoHomeNavigation,
    initBackToTop,
    initExecutionModeSwitchers,
    initGuidedTourAndFirstSteps,
    initStickyHeaderAndOverviewNav,
    jumpToTopic,
    registerShellEvents,
  };
}
