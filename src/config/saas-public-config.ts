import type { AnalyticsAuthBackendConfig } from '../application/analytics/analytics-auth-controller.js';

export const SAAS_PUBLIC_CONFIG: AnalyticsAuthBackendConfig & { posthogProjectUrl?: string } = {
  supabaseUrl: 'https://fdpjoixkwnewwmnmjcdg.supabase.co',
  supabaseAnonKey: 'sb_publishable_YZbbTaxM_z89NCILr28xlg_vEDDvR-5',
  adminApiUrl: 'https://fdpjoixkwnewwmnmjcdg.supabase.co/functions/v1/admin-api',
};
