import { createClock } from '../../core/clock.js';
import type { SaaSPublicConfig } from '../../config/saas-public-config.js';
import {
  createPostHogClient,
  type TelemetryClient,
  type TelemetryEventName,
} from './posthog-client.js';

export interface AppTelemetryAuthContext {
  userId?: string;
  accessToken?: string;
}

export interface AppTelemetryCoordinator {
  track: (
    event: TelemetryEventName,
    properties?: Record<string, unknown> & { featureKey?: string },
    authContext?: AppTelemetryAuthContext
  ) => Promise<{ posthogSent: boolean; supabaseSent: boolean }>;
  posthog: TelemetryClient;
}

/**
 * Orquestra o envio dual de telemetria (PostHog opt-in + tabela `public.app_usage_events` no Supabase).
 */
export function createAppTelemetryCoordinator({
  config,
  fetchImpl = globalThis.fetch,
  storage = typeof globalThis !== 'undefined' ? globalThis.localStorage : undefined,
  getAuthContext,
  initialConsent,
}: {
  config: SaaSPublicConfig;
  fetchImpl?: typeof fetch;
  storage?: Storage;
  getAuthContext?: () => AppTelemetryAuthContext | Promise<AppTelemetryAuthContext>;
  initialConsent?: boolean;
}): AppTelemetryCoordinator {
  const posthog = createPostHogClient({
    apiKey: config.posthogKey,
    host: config.posthogHost,
    fetchImpl,
    storage,
    initialConsent,
  });

  const supabaseUrl = String(config.supabaseUrl || '').replace(/\/+$/, '');
  const supabaseAnonKey = String(config.supabaseAnonKey || '');

  async function sendToSupabase(
    event: TelemetryEventName,
    properties: Record<string, unknown>,
    featureKey: string | undefined,
    auth: AppTelemetryAuthContext
  ): Promise<boolean> {
    // LGPD: o canal próprio respeita o mesmo consentimento do PostHog.
    if (
      !posthog.hasConsent() ||
      !supabaseUrl ||
      !supabaseAnonKey ||
      !auth.accessToken ||
      !fetchImpl
    ) {
      return false;
    }

    try {
      const response = await fetchImpl(`${supabaseUrl}/rest/v1/app_usage_events`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${auth.accessToken}`,
          Prefer: 'return=minimal',
        },
        // user_id fica com o default do banco (current_profile_id): o id do Clerk não é o do perfil.
        body: JSON.stringify({
          event_name: event,
          feature_key: featureKey || null,
          properties,
          occurred_on: createClock().today(),
        }),
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  async function track(
    event: TelemetryEventName,
    properties: Record<string, unknown> & { featureKey?: string } = {},
    explicitAuth?: AppTelemetryAuthContext
  ): Promise<{ posthogSent: boolean; supabaseSent: boolean }> {
    let auth: AppTelemetryAuthContext = explicitAuth || {};
    if (!explicitAuth && getAuthContext) {
      try {
        auth = (await getAuthContext()) || {};
      } catch {
        auth = {};
      }
    }
    const { featureKey, ...cleanProps } = properties;

    const [posthogSent, supabaseSent] = await Promise.all([
      posthog.capture(event, {
        ...cleanProps,
        ...(featureKey ? { feature_key: featureKey } : {}),
      }),
      sendToSupabase(event, cleanProps, featureKey, auth),
    ]);

    return { posthogSent, supabaseSent };
  }

  return Object.freeze({
    track,
    posthog,
  });
}
