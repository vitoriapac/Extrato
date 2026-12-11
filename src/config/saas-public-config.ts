import type { AnalyticsAuthBackendConfig } from '../application/analytics/analytics-auth-controller.js';

export interface SaaSPublicConfig extends AnalyticsAuthBackendConfig {
  posthogKey?: string;
  posthogHost?: string;
  posthogProjectUrl?: string;
}

export const PRODUCTION_CONFIG: SaaSPublicConfig = {
  supabaseUrl: 'https://fdpjoixkwnewwmnmjcdg.supabase.co',
  supabaseAnonKey: 'sb_publishable_YZbbTaxM_z89NCILr28xlg_vEDDvR-5',
  adminApiUrl: 'https://fdpjoixkwnewwmnmjcdg.supabase.co/functions/v1/admin-api',
  clerkPublishableKey: 'pk_live_Y2xlcmsuZXh0cmF0b2VzdHVkb3MuY29tLmJyJA',
  posthogKey: 'phc_mmxoyW9uXtpKkNgzJCLLTwbxJGLv32K7UzKvQPRKtQjk',
  posthogHost: 'https://us.i.posthog.com',
  posthogProjectUrl: 'https://us.posthog.com/project/785929',
};

/**
 * Staging: segundo projeto Supabase + instância de desenvolvimento do Clerk (docs/OPERACAO-SAAS.md).
 * Vazio = staging desligado e todo host usa produção. Sem PostHog, para não sujar as métricas.
 */
export const STAGING_CONFIG: SaaSPublicConfig = {
  supabaseUrl: '',
  supabaseAnonKey: '',
  adminApiUrl: '',
  clerkPublishableKey: '',
};

/** Produção só no domínio próprio; previews do Cloudflare e localhost usam o staging, se existir. */
export function selectSaaSPublicConfig(
  hostname: string,
  staging: SaaSPublicConfig = STAGING_CONFIG
): SaaSPublicConfig {
  const isProductionHost = /(^|\.)extratoestudos\.com\.br$/i.test(hostname);
  return !isProductionHost && staging.supabaseUrl ? staging : PRODUCTION_CONFIG;
}

export const SAAS_PUBLIC_CONFIG: SaaSPublicConfig = selectSaaSPublicConfig(
  globalThis.location?.hostname ?? ''
);
