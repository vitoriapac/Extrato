import { h } from 'preact';
import { mountPreact, unmountPreact } from '../preact-mount.js';
import { FirstAccessModal } from '../components/FirstAccessModal.js';
import { parseLegalQueryParam } from '../../domain/legal/legal-query-param.js';
import {
  isFirstAccessSession,
  markFirstAccessDismissed,
} from '../../features/onboarding/first-access-detector.js';
import type { BillingCycle } from '../../domain/billing/entitlements.js';

export type FirstAccessViewMode =
  'closed' | 'welcome' | 'landing' | 'paywall' | 'auth' | 'admin' | 'legal' | 'catalog';

export interface FirstAccessModalControllerContext {
  getContainer: () => HTMLElement | null | any;
  getState: () => any;
  isDemoMode: () => boolean;
  isTestMode: () => boolean;
  onStartGuidedPlan: () => void;
  onStartDemo: () => void;
  onPasteSyllabus?: () => void;
  storage?: {
    getItem: (key: string) => string | null;
    setItem: (key: string, val: string) => void;
  } | null;
  window?: any;
}

export function createFirstAccessModalController(context: FirstAccessModalControllerContext) {
  let activeView: FirstAccessViewMode = 'closed';
  let paywallCycle: BillingCycle = 'annual';
  let paywallFeatureTitle: string | undefined;
  let paywallFeatureDescription: string | undefined;
  let legalInitialTab: 'terms' | 'privacy' | 'rights' = 'terms';
  let triggersBound = false;
  // Quem abriu a primeira tela: as telas são desmontadas ao fechar, então o foco volta por aqui.
  let opener: HTMLElement | null = null;
  let views: typeof import('./first-access-views.js') | null = null;
  let viewsLoading: Promise<void> | null = null;

  function renderModal() {
    const container = context.getContainer();
    if (!container) return;

    if (activeView === 'closed') {
      unmountPreact(container);
      return;
    }

    if (activeView !== 'welcome' && !views) {
      // Primeira vez numa tela rara: baixa o pedaço e desenha a tela que estiver ativa quando chegar.
      viewsLoading ||= import('./first-access-views.js').then(module => {
        views = module;
      });
      viewsLoading.then(renderModal, error => {
        viewsLoading = null;
        console.warn('Não foi possível abrir esta tela agora.', error);
      });
      return;
    }
    const {
      SalesLandingPage,
      PaywallModal,
      AuthAccountModal,
      AdminDashboardView,
      LegalComplianceView,
      CloudExamCatalogModal,
    } = views || ({} as typeof import('./first-access-views.js'));

    if (activeView === 'landing') {
      mountPreact(
        h(
          'div',
          {
            className: 'fixed inset-0 z-[1300] overflow-y-auto bg-surface-page',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': 'Apresentação do StudyTrack — Extrato de Estudos',
          },
          h(SalesLandingPage, {
            onStartFreeApp: () => {
              const shouldStartGuidedPlan = isFirstAccessSession(context.getState(), {
                isDemoMode: context.isDemoMode(),
                isTestMode: context.isTestMode(),
                storage: context.storage,
              });
              markFirstAccessDismissed(context.storage);
              close();
              if (shouldStartGuidedPlan) context.onStartGuidedPlan();
            },
            onStartLiveDemo: () => {
              markFirstAccessDismissed(context.storage);
              close();
              context.onStartDemo();
            },
            onSelectProPlan: (cycle: BillingCycle) => {
              openPaywall(
                cycle,
                'Edital maior e sincronização na nuvem',
                'Desbloqueie editais completos, sincronização entre PC e celular e simuladores preditivos.'
              );
            },
            onToggleTheme: () => {
              const win = context.window || (typeof window !== 'undefined' ? window : null);
              const themeBtn = win?.document?.getElementById?.('themeToggleBtn');
              themeBtn?.click?.();
            },
          })
        ),
        container
      );
      return;
    }

    if (activeView === 'paywall') {
      mountPreact(
        h(PaywallModal, {
          open: true,
          onClose: close,
          defaultCycle: paywallCycle,
          featureTitle: paywallFeatureTitle,
          featureDescription: paywallFeatureDescription,
          onExploreDemo: () => {
            markFirstAccessDismissed(context.storage);
            close();
            context.onStartDemo();
          },
          onSelectCheckout: () => {
            openAuthModal();
          },
        }),
        container
      );
      return;
    }

    if (activeView === 'auth') {
      mountPreact(
        h(AuthAccountModal, {
          open: true,
          onClose: close,
          onRequestMagicLink: async (email: string) => {
            if (!email || !email.includes('@')) {
              return { success: false, error: 'Informe um endereço de e-mail válido.' };
            }
            return {
              success: true,
            };
          },
          onOpenUpgrade: () => openPaywall('annual'),
        }),
        container
      );
      return;
    }

    if (activeView === 'admin') {
      mountPreact(
        h(AdminDashboardView, {
          open: true,
          onClose: close,
        }),
        container
      );
      return;
    }

    if (activeView === 'legal') {
      mountPreact(
        h(LegalComplianceView, {
          open: true,
          onClose: close,
          initialTab: legalInitialTab,
          isModal: true,
        }),
        container
      );
      return;
    }

    if (activeView === 'catalog') {
      mountPreact(
        h(CloudExamCatalogModal, {
          open: true,
          onClose: close,
          isPro: false,
          onImportBlueprint: () => close(),
        }),
        container
      );
      return;
    }

    mountPreact(
      h(FirstAccessModal, {
        open: true,
        onClose: () => close({ restoreFocus: true }),
        onStartGuidedPlan: () => {
          markFirstAccessDismissed(context.storage);
          close();
          context.onStartGuidedPlan();
        },
        onStartDemo: () => {
          markFirstAccessDismissed(context.storage);
          close();
          context.onStartDemo();
        },
        onExploreManually: () => {
          markFirstAccessDismissed(context.storage);
          close({ restoreFocus: true });
        },
      }),
      container
    );
  }

  function rememberOpener() {
    if (activeView !== 'closed') return;
    const win = context.window || (typeof window !== 'undefined' ? window : null);
    const active = win?.document?.activeElement;
    opener = active && active !== win.document.body && typeof active.focus === 'function' ? active : null;
  }

  function open() {
    rememberOpener();
    activeView = 'welcome';
    renderModal();
  }

  function openSalesLanding() {
    rememberOpener();
    activeView = 'landing';
    renderModal();
  }

  function openPaywall(
    cycle: BillingCycle = 'annual',
    featureTitle?: string,
    featureDescription?: string
  ) {
    paywallCycle = cycle;
    paywallFeatureTitle = featureTitle;
    paywallFeatureDescription = featureDescription;
    rememberOpener();
    activeView = 'paywall';
    renderModal();
  }

  function openAuthModal() {
    rememberOpener();
    activeView = 'auth';
    renderModal();
  }

  function openAdmin() {
    rememberOpener();
    activeView = 'admin';
    renderModal();
  }

  function openLegal(tab: 'terms' | 'privacy' | 'rights' = 'terms') {
    legalInitialTab = tab;
    rememberOpener();
    activeView = 'legal';
    renderModal();
  }

  function openCatalog() {
    rememberOpener();
    activeView = 'catalog';
    renderModal();
  }

  function restoreFocusAfterManualDismiss() {
    const win = context.window || (typeof window !== 'undefined' ? window : null);
    const doc = win?.document;
    if (!doc || typeof doc.querySelector !== 'function') return;
    const schedule =
      typeof win?.requestAnimationFrame === 'function'
        ? win.requestAnimationFrame.bind(win)
        : (cb: () => void) => setTimeout(cb, 0);
    schedule(() => {
      if (activeView !== 'closed') return;
      if (doc.querySelector('dialog[open], .modal-overlay.show')) return;
      const active = doc.activeElement;
      if (active && active !== doc.body) return;
      const candidates = [
        doc.querySelector('#overviewNextAction [data-guided-action="open"]'),
        doc.querySelector('#guidedOnboarding [data-guided-action="open"]'),
        doc.getElementById('tab-dashboard'),
        doc.getElementById('mainContent'),
      ];
      const target = candidates.find(el => {
        if (!el || typeof el.focus !== 'function' || el.disabled) return false;
        if (typeof el.closest === 'function' && el.closest('[hidden], [inert]')) return false;
        return typeof el.getClientRects === 'function' ? el.getClientRects().length > 0 : true;
      });
      target?.focus?.();
    });
  }

  function close({ restoreFocus = false }: { restoreFocus?: boolean } = {}) {
    activeView = 'closed';
    renderModal();
    const target = opener;
    opener = null;
    if (!target) {
      if (restoreFocus) restoreFocusAfterManualDismiss();
      return;
    }
    // O botão que fechou só sai da página depois do desmonte: confere o foco no próximo ciclo.
    setTimeout(() => {
      const doc = (context.window || (typeof window !== 'undefined' ? window : null))?.document;
      const active = doc?.activeElement;
      const focusLost = !active || active === doc.body || active.isConnected === false;
      if (activeView === 'closed' && target.isConnected && focusLost) target.focus();
    }, 0);
  }

  function bindGlobalTriggers(win: any) {
    if (triggersBound || !win?.document) return;
    triggersBound = true;

    const plansBtn = win.document.getElementById?.('openSaasPlansBtn');
    plansBtn?.addEventListener?.('click', () => openPaywall('annual'));

    const landingBtn = win.document.getElementById?.('openSalesLandingBtn');
    landingBtn?.addEventListener?.('click', () => {
      if (win.location?.pathname === '/app') {
        win.location.assign?.('/');
        return;
      }
      openSalesLanding();
    });

    win.addEventListener?.('open-admin-panel', () => openAdmin());
    win.addEventListener?.('open-legal-terms', () => openLegal('terms'));
    win.addEventListener?.('open-legal-privacy', () => openLegal('privacy'));
    win.addEventListener?.('open-cloud-catalog', () => openCatalog());

    win.__EXTRATO_MODALS__ = {
      openAdmin,
      openLegal,
      openCatalog,
      openPaywall,
      openAuthModal,
      openSalesLanding,
      close,
    };
  }

  function checkAndTrigger() {
    const state = context.getState();
    const win = context.window || (typeof window !== 'undefined' ? window : null);
    let forceFirstAccess = false;
    let startOnboarding = false;
    let forceLanding = false;
    let isAutomation = false;
    let isTest = context.isTestMode();

    bindGlobalTriggers(win);

    try {
      if (win?.location?.search) {
        const params = new URLSearchParams(win.location.search);
        if (params.get('admin') === '1') {
          openAdmin();
          return true;
        }

        const legalParam = parseLegalQueryParam(win.location.search);
        if (legalParam) {
          openLegal(legalParam);
          return true;
        }

        if (params.get('catalogo') === '1' || params.get('editais') === '1') {
          openCatalog();
          return true;
        }

        if (params.get('firstAccess') === '1' || params.get('welcome') === '1') {
          forceFirstAccess = true;
        }
        if (params.get('start') === 'onboarding') {
          startOnboarding = true;
        }
        if (params.get('landing') === '1' || params.get('vendas') === '1') {
          forceLanding = true;
        }
        if (params.get('test') === '1') {
          isTest = true;
        }
      }
      if (win?.navigator?.webdriver) {
        isAutomation = true;
      }
      if (Boolean(win?.__EXTRATO_TEST__)) {
        isTest = true;
      }
    } catch {
      // Falha silenciosa caso location ou navigator não estejam acessíveis
    }

    if (forceLanding) {
      try {
        const cleanUrl = new URL(win.location.href);
        cleanUrl.searchParams.delete('landing');
        cleanUrl.searchParams.delete('vendas');
        win?.history?.replaceState?.(
          win.history.state,
          '',
          cleanUrl.pathname + cleanUrl.search + cleanUrl.hash
        );
      } catch {
        // Ignora falha caso history/URL não estejam disponíveis
      }
      openSalesLanding();
      return true;
    }

    if (startOnboarding) {
      const canStartOnboarding = isFirstAccessSession(state, {
        isDemoMode: context.isDemoMode(),
        isTestMode: isTest,
        isAutomation,
        forceFirstAccess: true,
        storage: context.storage,
      });
      try {
        const cleanUrl = new URL(win.location.href);
        cleanUrl.searchParams.delete('start');
        win?.history?.replaceState?.(
          win.history.state,
          '',
          cleanUrl.pathname + cleanUrl.search + cleanUrl.hash
        );
      } catch {
        // Ignora falha caso history/URL não estejam disponíveis
      }
      if (canStartOnboarding) {
        context.onStartGuidedPlan();
        return true;
      }
    }

    const shouldOpen = isFirstAccessSession(state, {
      isDemoMode: context.isDemoMode(),
      isTestMode: isTest,
      isAutomation,
      forceFirstAccess,
      storage: context.storage,
    });
    // D-J: o cartão de boas-vindas da Visão geral é a entrada única; o modal só abre se pedido (?firstAccess=1).
    if (shouldOpen && forceFirstAccess) {
      open();
      return true;
    }
    return false;
  }

  return {
    open,
    openSalesLanding,
    openPaywall,
    openAuthModal,
    openAdmin,
    openLegal,
    openCatalog,
    close,
    isOpen: () => activeView !== 'closed',
    getActiveView: () => activeView,
    checkAndTrigger,
  };
}
