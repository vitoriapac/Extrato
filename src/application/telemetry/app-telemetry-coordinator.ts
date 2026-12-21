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

const PENDING_TELEMETRY_KEY = 'extrato_pending_telemetry_v1';
const MAX_PENDING_TELEMETRY = 20;
const DIAGNOSTIC_EVENTS = new Set<TelemetryEventName>(['data_state_unreadable']);

interface PendingTelemetryRow {
  event_name: TelemetryEventName;
  feature_key: string | null;
  properties: Record<string, unknown>;
  occurred_on: string;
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

  function readQueue(): PendingTelemetryRow[] {
    try {
      const raw = storage?.getItem(PENDING_TELEMETRY_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as PendingTelemetryRow[]) : [];
    } catch {
      return [];
    }
  }

  function writeQueue(items: PendingTelemetryRow[]): void {
    try {
      if (items.length === 0) storage?.removeItem(PENDING_TELEMETRY_KEY);
      else
        storage?.setItem(
          PENDING_TELEMETRY_KEY,
          JSON.stringify(items.slice(-MAX_PENDING_TELEMETRY))
        );
    } catch {
      // Ignora erro de quota
    }
  }

  async function postRows(rows: PendingTelemetryRow[], accessToken: string): Promise<boolean> {
    const response = await fetchImpl(`${supabaseUrl}/rest/v1/app_usage_events`, {
      method: 'POST',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${accessToken}`,
        Prefer: 'return=minimal',
      },
      body: JSON.stringify(rows.length === 1 ? rows[0] : rows),
    });
    return response.ok;
  }

  async function sendToSupabase(
    event: TelemetryEventName,
    properties: Record<string, unknown>,
    featureKey: string | undefined,
    auth: AppTelemetryAuthContext
  ): Promise<boolean> {
    const allowedByConsent = posthog.hasConsent() || DIAGNOSTIC_EVENTS.has(event);
    if (!allowedByConsent || !supabaseUrl || !supabaseAnonKey || !auth.accessToken || !fetchImpl) {
      return false;
    }

    const row: PendingTelemetryRow = {
      event_name: event,
      feature_key: featureKey || null,
      properties,
      occurred_on: createClock().today(),
    };
    const queued = readQueue();
    const batch = queued.length > 0 ? [...queued, row] : [row];

    try {
      const ok = await postRows(batch, auth.accessToken);
      if (ok) {
        if (queued.length > 0) writeQueue([]);
        return true;
      }
      writeQueue(batch);
      return false;
    } catch {
      writeQueue(batch);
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
