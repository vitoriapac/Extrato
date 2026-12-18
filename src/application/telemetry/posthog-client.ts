export const TELEMETRY_CONSENT_KEY = 'extrato_telemetry_consent_v1';
export const TELEMETRY_ANON_ID_KEY = 'extrato_telemetry_anon_id_v1';

export type TelemetryEventName =
  | 'landing_cta_click'
  | 'app_opened'
  | 'tab_viewed'
  | 'study_session_completed'
  | 'paywall_opened'
  | 'pro_checkout_started'
  | 'pro_waitlist_joined'
  | 'pro_trial_started'
  | 'pro_cancel_reason'
  | 'cloud_sync_manual'
  | 'weekly_digest_opt_in_changed'
  | 'weekly_share_card_opened'
  | 'referral_link_copied'
  | 'mentor_link_created'
  | 'mentor_link_revoked'
  | 'pdf_preview_opened'
  | 'trial_banner_cta_clicked'
  | 'onboarding_step'
  | 'client_error'
  | 'data_state_unreadable';

export interface PostHogClientConfig {
  apiKey?: string;
  host?: string;
  fetchImpl?: typeof fetch;
  storage?: Storage;
  initialConsent?: boolean;
}

export interface TelemetryClient {
  hasConsent: () => boolean;
  setConsent: (granted: boolean) => void;
  identify: (userId: string, traits?: Record<string, unknown>) => Promise<boolean>;
  reset: () => void;
  capture: (event: TelemetryEventName, properties?: Record<string, unknown>) => Promise<boolean>;
}

function generateAnonymousId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `anon_${globalThis.crypto.randomUUID()}`;
  }
  return `anon_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Cliente de telemetria opt-in para PostHog via API `/capture/`, compatível com CSP estrita e offline-first.
 */
export function createPostHogClient({
  apiKey = '',
  host = 'https://us.i.posthog.com',
  fetchImpl = globalThis.fetch,
  storage = typeof globalThis !== 'undefined' ? globalThis.localStorage : undefined,
  initialConsent,
}: PostHogClientConfig = {}): TelemetryClient {
  const cleanKey = String(apiKey || '').trim();
  const cleanHost = String(host || 'https://us.i.posthog.com').replace(/\/+$/, '');

  let consent = (() => {
    if (typeof initialConsent === 'boolean') return initialConsent;
    try {
      return storage?.getItem(TELEMETRY_CONSENT_KEY) === 'granted';
    } catch {
      return false;
    }
  })();

  let identifiedUserId: string | null = null;
  let anonymousId: string = (() => {
    try {
      const existing = storage?.getItem(TELEMETRY_ANON_ID_KEY);
      if (existing) return existing;
      const created = generateAnonymousId();
      storage?.setItem(TELEMETRY_ANON_ID_KEY, created);
      return created;
    } catch {
      return generateAnonymousId();
    }
  })();

  function hasConsent(): boolean {
    return consent;
  }

  function setConsent(granted: boolean): void {
    consent = Boolean(granted);
    try {
      storage?.setItem(TELEMETRY_CONSENT_KEY, consent ? 'granted' : 'denied');
    } catch {
      // Ignora falhas de storage em modo restrito
    }
  }

  async function sendPayload(payload: Record<string, unknown>): Promise<boolean> {
    if (!consent || !cleanKey || typeof fetchImpl !== 'function') {
      return false;
    }
    try {
      const response = await fetchImpl(`${cleanHost}/capture/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: cleanKey,
          ...payload,
        }),
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  async function capture(
    event: TelemetryEventName,
    properties: Record<string, unknown> = {}
  ): Promise<boolean> {
    return sendPayload({
      event,
      distinct_id: identifiedUserId || anonymousId,
      properties: {
        ...properties,
        app: 'extrato-de-estudos',
      },
      timestamp: new Date().toISOString(),
    });
  }

  async function identify(userId: string, traits: Record<string, unknown> = {}): Promise<boolean> {
    const cleanId = String(userId || '').trim();
    if (!cleanId) return false;
    identifiedUserId = cleanId;
    return sendPayload({
      event: '$identify',
      distinct_id: cleanId,
      properties: {
        $anon_distinct_id: anonymousId,
        $set: traits,
      },
      timestamp: new Date().toISOString(),
    });
  }

  function reset(): void {
    identifiedUserId = null;
    anonymousId = generateAnonymousId();
    try {
      storage?.setItem(TELEMETRY_ANON_ID_KEY, anonymousId);
    } catch {
      // Ignora falhas de storage
    }
  }

  return Object.freeze({
    hasConsent,
    setConsent,
    identify,
    reset,
    capture,
  });
}

/**
 * Relata erros de JavaScript não tratados ao PostHog (só com consentimento, via capture).
 * No máximo `limit` por carregamento de página; mensagem e origem truncadas.
 */
export function createClientErrorReporter(capture: TelemetryClient['capture'], limit = 5) {
  let sent = 0;
  return (kind: 'error' | 'unhandledrejection', reason: unknown, source = ''): void => {
    if (sent >= limit) return;
    sent++;
    const message = reason instanceof Error ? reason.message : String(reason ?? '');
    void capture('client_error', {
      kind,
      message: message.slice(0, 200),
      source: String(source).split('?')[0].slice(0, 200),
    }).catch(() => undefined);
  };
}
