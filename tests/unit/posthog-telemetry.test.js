import assert from 'node:assert/strict';
import test from 'node:test';
import { createAppTelemetryCoordinator } from '../../src/application/telemetry/app-telemetry-coordinator.js';
import {
  createPostHogClient,
  TELEMETRY_CONSENT_KEY,
} from '../../src/application/telemetry/posthog-client.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    get length() {
      return store.size;
    },
    key: index => Array.from(store.keys())[index] ?? null,
    getItem: key => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => {
      store.set(key, String(value));
    },
    removeItem: key => {
      store.delete(key);
    },
    clear: () => store.clear(),
  };
}

test('createPostHogClient bloqueia envios sem consentimento LGPD e envia apos opt-in', async () => {
  const calls = [];
  const storage = createMemoryStorage();
  const client = createPostHogClient({
    apiKey: 'phc_test_key',
    host: 'https://us.i.posthog.com',
    storage,
    fetchImpl: async (url, init) => {
      calls.push({ url, body: JSON.parse(String(init?.body || '{}')) });
      return new Response(JSON.stringify({ status: 1 }), { status: 200 });
    },
  });

  assert.equal(client.hasConsent(), false);
  const blocked = await client.capture('app_opened', { source: 'test' });
  assert.equal(blocked, false);
  assert.equal(calls.length, 0);

  client.setConsent(true);
  assert.equal(client.hasConsent(), true);
  assert.equal(storage.getItem(TELEMETRY_CONSENT_KEY), 'granted');

  const sent = await client.capture('app_opened', { source: 'test' });
  assert.equal(sent, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].body.event, 'app_opened');
  assert.equal(calls[0].body.api_key, 'phc_test_key');

  const identified = await client.identify('usr_123', { plan: 'pro' });
  assert.equal(identified, true);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].body.event, '$identify');
  assert.equal(calls[1].body.distinct_id, 'usr_123');
});

test('createPostHogClient nunca lanca excecao em modo offline', async () => {
  const client = createPostHogClient({
    apiKey: 'phc_test_key',
    initialConsent: true,
    storage: createMemoryStorage(),
    fetchImpl: async () => {
      throw new Error('Network offline');
    },
  });

  const result = await client.capture('study_session_completed', { minutes: 45 });
  assert.equal(result, false);
});

test('createAppTelemetryCoordinator envia para PostHog e Supabase app_usage_events quando autenticado', async () => {
  const requests = [];
  const coordinator = createAppTelemetryCoordinator({
    config: {
      supabaseUrl: 'https://exemplo.supabase.co',
      supabaseAnonKey: 'anon_key',
      posthogKey: 'phc_key',
      posthogHost: 'https://us.i.posthog.com',
    },
    initialConsent: true,
    storage: createMemoryStorage(),
    getAuthContext: () => ({ userId: 'usr_1', accessToken: 'jwt_1' }),
    fetchImpl: async (url, init) => {
      requests.push({ url: String(url), body: JSON.parse(String(init?.body || '{}')) });
      return new Response('', { status: 201 });
    },
  });

  const outcome = await coordinator.track('tab_viewed', {
    tabId: 'hoje',
    featureKey: 'today_plan',
  });
  assert.equal(outcome.posthogSent, true);
  assert.equal(outcome.supabaseSent, true);
  assert.equal(requests.length, 2);
  assert.ok(requests.some(r => r.url.includes('/capture/') && r.body.event === 'tab_viewed'));
  assert.ok(
    requests.some(
      r =>
        r.url.includes('/rest/v1/app_usage_events') &&
        !('user_id' in r.body) &&
        r.body.feature_key === 'today_plan'
    )
  );
});

test('createAppTelemetryCoordinator não grava no Supabase sem consentimento e aceita token assíncrono', async () => {
  const requests = [];
  const storage = createMemoryStorage();
  const coordinator = createAppTelemetryCoordinator({
    config: {
      supabaseUrl: 'https://exemplo.supabase.co',
      supabaseAnonKey: 'anon_key',
      posthogKey: 'phc_key',
    },
    storage,
    getAuthContext: async () => ({ accessToken: 'clerk_jwt' }),
    fetchImpl: async (url, init) => {
      requests.push({ url: String(url), headers: init?.headers });
      return new Response('', { status: 201 });
    },
  });

  const blocked = await coordinator.track('cloud_sync_manual', { featureKey: 'cloud_sync' });
  assert.deepEqual(blocked, { posthogSent: false, supabaseSent: false });
  assert.equal(requests.length, 0);

  coordinator.posthog.setConsent(true);
  const sent = await coordinator.track('cloud_sync_manual', { featureKey: 'cloud_sync' });
  assert.equal(sent.supabaseSent, true);
  const supabaseCall = requests.find(r => r.url.includes('/rest/v1/app_usage_events'));
  assert.equal(supabaseCall.headers.Authorization, 'Bearer clerk_jwt');
});

test('erros do cliente: no máximo 5 por página, mensagem e origem truncadas', async () => {
  const { createClientErrorReporter } =
    await import('../../src/application/telemetry/posthog-client.js');
  const calls = [];
  const report = createClientErrorReporter(async (event, props) => {
    calls.push([event, props]);
    return true;
  });
  report('error', new Error('m'.repeat(300)), 'https://x.com/app.js?token=abc');
  for (let i = 0; i < 10; i++) report('unhandledrejection', 'falhou');
  assert.equal(calls.length, 5);
  assert.equal(calls[0][0], 'client_error');
  assert.equal(calls[0][1].message.length, 200);
  assert.equal(calls[0][1].source, 'https://x.com/app.js');
});

test('createAppTelemetryCoordinator retém fila offline e envia data_state_unreadable autenticado', async () => {
  let failNetwork = true;
  const sentBatches = [];
  const storage = createMemoryStorage();
  const coordinator = createAppTelemetryCoordinator({
    config: {
      supabaseUrl: 'https://exemplo.supabase.co',
      supabaseAnonKey: 'anon_key',
      posthogKey: 'phc_key',
    },
    storage,
    getAuthContext: async () => ({ accessToken: 'clerk_jwt' }),
    fetchImpl: async (url, init) => {
      if (!String(url).includes('/rest/v1/app_usage_events')) {
        return new Response('', { status: 204 });
      }
      if (failNetwork) throw new Error('offline');
      sentBatches.push({
        keepalive: init?.keepalive,
        body: JSON.parse(String(init?.body || 'null')),
      });
      return new Response('', { status: 201 });
    },
  });

  // Evento diagnóstico é enfileirado mesmo sem opt-in do PostHog e sem rede
  const offlineRes = await coordinator.track('data_state_unreadable', {
    featureKey: 'local_state',
  });
  assert.equal(offlineRes.supabaseSent, false);

  // Ao voltar a rede, drena a fila junto com o próximo evento com keepalive=true
  failNetwork = false;
  coordinator.posthog.setConsent(true);
  const onlineRes = await coordinator.track('app_opened');
  assert.equal(onlineRes.supabaseSent, true);
  assert.equal(sentBatches.length, 1);
  assert.equal(sentBatches[0].keepalive, true);
  assert.equal(sentBatches[0].body.length, 2);
  assert.equal(sentBatches[0].body[0].event_name, 'data_state_unreadable');
  assert.equal(sentBatches[0].body[1].event_name, 'app_opened');
});
