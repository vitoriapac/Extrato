import { render } from 'preact';
import { createSaaSAuthService } from './auth/saas-auth-service.js';
import type { AnalyticsAuthBackendConfig } from './application/analytics/analytics-auth-controller.js';
import { SAAS_PUBLIC_CONFIG } from './config/saas-public-config.js';
import { AnalyticsPortalShell } from './ui/views/AnalyticsPortalShell.js';

declare global {
  interface Window {
    __EXTRATO_SAAS_CONFIG__?: AnalyticsAuthBackendConfig & { posthogProjectUrl?: string };
  }
}

const rootEl = document.getElementById('analytics-root');

if (rootEl) {
  const runtimeConfig: AnalyticsAuthBackendConfig & { posthogProjectUrl?: string } = {
    ...SAAS_PUBLIC_CONFIG,
    ...(typeof window !== 'undefined' && window.__EXTRATO_SAAS_CONFIG__
      ? window.__EXTRATO_SAAS_CONFIG__
      : {}),
  };

  const authService = createSaaSAuthService({
    config: {
      supabaseUrl: runtimeConfig.supabaseUrl || '',
      supabaseAnonKey: runtimeConfig.supabaseAnonKey || '',
      clerkPublishableKey: runtimeConfig.clerkPublishableKey,
    },
  });

  render(<AnalyticsPortalShell authService={authService} backendConfig={runtimeConfig} />, rootEl);
}
