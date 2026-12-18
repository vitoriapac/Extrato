/**
 * Application Bootstrap & Runtime Orchestration
 *
 * Responsável pelo ponto de entrada de execução do StudyTrack:
 * - Registro do ciclo de vida da aplicação (beforeunload, responsive changes).
 * - Montagem da ponte oficial de testes automatizados (`window.__EXTRATO_TEST__`).
 * - Inicialização do runtime do aplicativo (carregamento de estado persistente ou bootstrap de testes).
 * - Gerenciamento de listas progressivas e navegação por abas.
 *
 * Camada: Bootstrap / Infrastructure (Composition Root Support).
 */

import { bootstrapApplication } from './bootstrap-application.js';
import { registerApplicationLifecycle } from './register-lifecycle.js';
import { registerMobileInputVisibility } from '../ui/mobile-input-visibility.js';
import { mountProgressiveLists } from '../ui/progressive-list.js';
import { mountSaaSAccount } from './mount-saas-account.js';
import { SAAS_PUBLIC_CONFIG } from '../config/saas-public-config.js';
import { createAppTelemetryCoordinator } from '../application/telemetry/app-telemetry-coordinator.js';
import { getTelemetryAccessToken } from '../application/telemetry/telemetry-auth.js';
import { loadCachedProfile } from '../auth/saas-auth-service.js';
import {
  createClientErrorReporter,
  type TelemetryEventName,
} from '../application/telemetry/posthog-client.js';
import { markFirstOpen } from '../application/telemetry/first-session-timing.js';
import {
  acquisitionEventProperties,
  extractAcquisitionContext,
  resolveFirstTouchAttribution,
} from '../domain/telemetry/acquisition-context.js';

export interface ApplicationLifecycleConfig {
  window: Window | any;
  document: Document | any;
  isTestMode: boolean;
  canSaveBeforeUnload: () => boolean;
  onPersistLocal: () => void;
  onResponsiveChange: () => void;
}

export function setupApplicationLifecycle(config: ApplicationLifecycleConfig): void {
  registerApplicationLifecycle({
    window: config.window,
    onBeforeUnload: () => {
      if (!config.isTestMode && config.canSaveBeforeUnload()) {
        config.onPersistLocal();
      }
    },
    onResponsiveChange: config.onResponsiveChange,
  });

  registerMobileInputVisibility({
    window: config.window,
    document: config.document,
  });

  if (
    !config.isTestMode &&
    config.document &&
    typeof config.document.addEventListener === 'function'
  ) {
    const telemetry = createAppTelemetryCoordinator({
      config: SAAS_PUBLIC_CONFIG,
      getAuthContext: async () => ({
        userId: loadCachedProfile()?.userId,
        accessToken: await getTelemetryAccessToken(),
      }),
    });
    const firstTouch = resolveFirstTouchAttribution(
      config.window?.localStorage,
      extractAcquisitionContext({
        search: config.window?.location?.search || '',
        referrer: config.document?.referrer || '',
        currentOrigin: config.window?.location?.origin || '',
      })
    );
    const attributionProps = acquisitionEventProperties(firstTouch);

    markFirstOpen(config.window?.localStorage);
    void telemetry.track('app_opened', { featureKey: 'app_shell', ...attributionProps });
    mountSaaSAccount(config.document);

    config.document.addEventListener('click', (event: Event) => {
      const target = (event.target as Element | null)?.closest?.('[data-tab]');
      const tabId = target?.getAttribute?.('data-tab');
      if (tabId) {
        void telemetry.track('tab_viewed', { tabId, featureKey: tabId });
      }
    });

    const reportClientError = createClientErrorReporter(telemetry.posthog.capture);
    config.window?.addEventListener?.('error', (event: ErrorEvent) => {
      reportClientError('error', event.error ?? event.message, event.filename);
    });
    config.window?.addEventListener?.('unhandledrejection', (event: PromiseRejectionEvent) => {
      reportClientError('unhandledrejection', event.reason);
    });

    const funnelEvents = new Set<TelemetryEventName>([
      'landing_cta_click',
      'onboarding_step',
      'study_session_completed',
      'paywall_opened',
      'pro_trial_started',
      'pro_checkout_started',
      'pro_waitlist_joined',
    ]);

    config.document.addEventListener('extrato:telemetry', (event: Event) => {
      const detail = (
        event as CustomEvent<{ event?: TelemetryEventName; properties?: Record<string, unknown> }>
      ).detail;
      if (detail?.event) {
        const props = funnelEvents.has(detail.event)
          ? { ...attributionProps, ...(detail.properties || {}) }
          : detail.properties || {};
        void telemetry.track(detail.event, props);
      }
    });
  }
}

export interface TestBridgeConfig {
  window: Window | any;
  document: Document | any;
  api: Record<string, any>;
  activateInitialTab: () => void;
  ensureStateDefaults: () => void;
  restoreTimerFromState: () => void;
  render: () => void;
  testScriptPath?: string;
}

export function mountTestBridge(config: TestBridgeConfig): void {
  const win = config.window as any;
  win.__EXTRATO_TEST__ = config.api;

  config.activateInitialTab();
  config.ensureStateDefaults();
  config.restoreTimerFromState();
  config.render();

  const testScript = config.document.createElement('script');
  testScript.src = config.testScriptPath || 'tests/tests.js';
  config.document.body.appendChild(testScript);
}

export interface AppRuntimeConfig {
  isTestMode: boolean;
  context: any;
  loadState: () => Promise<void>;
  activateInitialTab: () => void;
  testBridgeConfig?: TestBridgeConfig;
  onError?: (error: unknown) => void;
}

export async function bootstrapAppRuntime(config: AppRuntimeConfig): Promise<void> {
  if (config.isTestMode && config.testBridgeConfig) {
    mountTestBridge(config.testBridgeConfig);
    return;
  }

  await bootstrapApplication({
    context: config.context,
    start: async () => {
      await config.loadState();
      config.activateInitialTab();
    },
    onError:
      config.onError ||
      ((error: unknown) => console.error('Falha na inicialização do aplicativo', error)),
  });
}

export interface ProgressiveListsConfig {
  document: Document | any;
  window: Window | any;
  onNavigateReset?: () => void;
}

export function setupProgressiveNavigation(config: ProgressiveListsConfig): any {
  const progressive = mountProgressiveLists({
    document: config.document,
    window: config.window,
  });

  (globalThis as Record<string, any>).studytrackProgressiveLists = progressive;

  config.document.addEventListener('studytrack:navigate', () => {
    (globalThis as Record<string, any>).studytrackProgressiveLists?.reset();
    config.onNavigateReset?.();
  });

  return progressive;
}
