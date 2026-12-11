import assert from 'node:assert/strict';
import test from 'node:test';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import {
  buildClerkScriptUrl,
  buildClerkUiScriptUrl,
  clerkFrontendApiFromPublishableKey,
  loadClerkScript,
} from '../../src/auth/clerk-script-loader.ts';
import { createSaaSAuthService } from '../../src/auth/saas-auth-service.ts';
import { AuthAccountModal } from '../../src/ui/components/AuthAccountModal.tsx';

function createMemoryStorage() {
  const map = new Map();
  return {
    get length() {
      return map.size;
    },
    key: index => Array.from(map.keys())[index] ?? null,
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: key => map.delete(key),
    clear: () => map.clear(),
  };
}

function createFakeDom() {
  const appendedScripts = [];
  const listenersByScript = new WeakMap();

  const documentRef = {
    head: {
      appendChild(node) {
        appendedScripts.push(node);
        return node;
      },
    },
    createElement(tag) {
      assert.equal(tag, 'script');
      const listeners = new Map();
      const attrs = new Map();
      const scriptEl = {
        src: '',
        async: false,
        crossOrigin: null,
        attributes: attrs,
        setAttribute(name, value) {
          attrs.set(name, String(value));
        },
        addEventListener(event, handler) {
          if (!listeners.has(event)) listeners.set(event, []);
          listeners.get(event).push(handler);
        },
        removeEventListener(event, handler) {
          const list = listeners.get(event);
          if (!list) return;
          const idx = list.indexOf(handler);
          if (idx >= 0) list.splice(idx, 1);
        },
        remove() {
          const idx = appendedScripts.indexOf(scriptEl);
          if (idx >= 0) appendedScripts.splice(idx, 1);
        },
      };
      listenersByScript.set(scriptEl, listeners);
      return scriptEl;
    },
    querySelector(selector) {
      if (selector === 'script[data-extrato-clerk]') {
        return appendedScripts.find(s => s.attributes.has('data-extrato-clerk')) ?? null;
      }
      return null;
    },
  };

  function emit(scriptEl, eventName) {
    const listeners = listenersByScript.get(scriptEl)?.get(eventName) || [];
    for (const fn of [...listeners]) fn();
  }

  return { documentRef, appendedScripts, emit };
}

test('clerkFrontendApiFromPublishableKey decodifica chave válida e rejeita inválidas', () => {
  assert.equal(
    clerkFrontendApiFromPublishableKey('pk_live_Y2xlcmsuZXh0cmF0b2VzdHVkb3MuY29tLmJyJA'),
    'clerk.extratoestudos.com.br'
  );
  assert.equal(clerkFrontendApiFromPublishableKey(''), null);
  assert.equal(clerkFrontendApiFromPublishableKey('invalid_key'), null);
  assert.equal(clerkFrontendApiFromPublishableKey('pk_live_!!!'), null);
});

test('buildClerkScriptUrl e buildClerkUiScriptUrl montam as URLs do Core 3', () => {
  assert.equal(
    buildClerkScriptUrl('clerk.extratoestudos.com.br'),
    'https://clerk.extratoestudos.com.br/npm/@clerk/clerk-js@6/dist/clerk.browser.js'
  );
  assert.equal(
    buildClerkUiScriptUrl('https://clerk.extratoestudos.com.br/'),
    'https://clerk.extratoestudos.com.br/npm/@clerk/ui@1/dist/ui.browser.js'
  );
});

test('loadClerkScript reutiliza script em chamadas concorrentes e resolve instância no load', async () => {
  const { documentRef, appendedScripts, emit } = createFakeDom();
  const windowRef = { Clerk: undefined };
  const publishableKey = 'pk_live_Y2xlcmsuZXh0cmF0b2VzdHVkb3MuY29tLmJyJA';

  const p1 = loadClerkScript({ publishableKey, documentRef, windowRef, timeoutMs: 2000 });
  const p2 = loadClerkScript({ publishableKey, documentRef, windowRef, timeoutMs: 2000 });

  // Core 3: UI e clerk-js, uma vez só mesmo com chamadas concorrentes.
  assert.equal(appendedScripts.length, 2);
  const [uiEl, scriptEl] = appendedScripts;
  assert.equal(uiEl.src, 'https://clerk.extratoestudos.com.br/npm/@clerk/ui@1/dist/ui.browser.js');
  assert.equal(
    scriptEl.src,
    'https://clerk.extratoestudos.com.br/npm/@clerk/clerk-js@6/dist/clerk.browser.js'
  );
  assert.equal(scriptEl.async, true);
  assert.equal(scriptEl.crossOrigin, 'anonymous');
  assert.equal(scriptEl.attributes.get('data-clerk-publishable-key'), publishableKey);
  assert.equal(scriptEl.attributes.get('data-extrato-clerk'), '');

  windowRef.Clerk = class FakeClerkConstructor {
    constructor(key) {
      this.key = key;
      this.loaded = false;
    }
  };
  emit(scriptEl, 'load');
  emit(uiEl, 'load');

  const [c1, c2] = await Promise.all([p1, p2]);
  assert.ok(c1);
  assert.equal(c1, c2);
  assert.equal(Reflect.get(c1, 'key'), publishableKey);
});

test('loadClerkScript resolve null em error e em timeout', async () => {
  const { documentRef: docErr, appendedScripts: scriptsErr, emit: emitErr } = createFakeDom();
  const key = 'pk_live_Y2xlcmsuZXh0cmF0b2VzdHVkb3MuY29tLmJyJA';
  const errPromise = loadClerkScript({
    publishableKey: key,
    documentRef: docErr,
    windowRef: {},
    timeoutMs: 2000,
  });
  assert.equal(scriptsErr.length, 2);
  emitErr(scriptsErr[1], 'error');
  assert.equal(await errPromise, null);

  const { documentRef: docTimeout } = createFakeDom();
  const timeoutResult = await loadClerkScript({
    publishableKey: key,
    documentRef: docTimeout,
    windowRef: {},
    timeoutMs: 15,
  });
  assert.equal(timeoutResult, null);
});

test('createSaaSAuthService inicializa Clerk uma única vez e sincroniza perfil em cache', async () => {
  let loadCalls = 0;
  let addListenerCalls = 0;

  const fakeClerk = {
    loaded: false,
    user: null,
    async load() {
      loadCalls += 1;
      fakeClerk.loaded = true;
      fakeClerk.user = {
        id: 'usr_123',
        primaryEmailAddress: { emailAddress: 'estudante@extrato.com.br' },
        fullName: 'Maria Estudante',
      };
    },
    addListener() {
      addListenerCalls += 1;
      return () => {};
    },
  };

  const service = createSaaSAuthService({
    config: {
      supabaseUrl: '',
      supabaseAnonKey: '',
      clerkPublishableKey: 'pk_live_Y2xlcmsuZXh0cmF0b2VzdHVkb3MuY29tLmJyJA',
    },
    storage: createMemoryStorage(),
    loadClerk: async () => fakeClerk,
  });

  const [ok1, ok2] = await Promise.all([service.initializeClerk(), service.initializeClerk()]);
  assert.equal(ok1, true);
  assert.equal(ok2, true);
  assert.equal(service.isClerkLoaded(), true);
  assert.equal(service.getCachedProfile()?.email, 'estudante@extrato.com.br');
  assert.equal(loadCalls, 1);
  assert.equal(addListenerCalls, 1);

  const failingService = createSaaSAuthService({
    config: {
      supabaseUrl: '',
      supabaseAnonKey: '',
      clerkPublishableKey: 'pk_live_Y2xlcmsuZXh0cmF0b2VzdHVkb3MuY29tLmJyJA',
    },
    storage: createMemoryStorage(),
    loadClerk: async () => null,
  });
  assert.equal(await failingService.initializeClerk(), false);
  assert.equal(failingService.isClerkLoaded(), false);
});

test('Core 3: initializeClerk passa a UI do @clerk/ui ao load()', async () => {
  class FakeClerkUI {}
  const previousWindow = globalThis.window;
  globalThis.window = /** @type {any} */ ({ __internal_ClerkUICtor: FakeClerkUI });
  let loadOptions;
  const fakeClerk = {
    loaded: false,
    user: null,
    async load(opts) {
      loadOptions = opts;
      fakeClerk.loaded = true;
    },
    addListener: () => () => {},
  };
  try {
    const service = createSaaSAuthService({
      config: {
        supabaseUrl: '',
        supabaseAnonKey: '',
        clerkPublishableKey: 'pk_live_Y2xlcmsuZXh0cmF0b2VzdHVkb3MuY29tLmJyJA',
      },
      storage: createMemoryStorage(),
      loadClerk: async () => fakeClerk,
    });
    assert.equal(await service.initializeClerk(), true);
    assert.equal(loadOptions.ui.ClerkUI, FakeClerkUI);
  } finally {
    globalThis.window = previousWindow;
  }
});

test('AuthAccountModal SSR com showMagicLink=false e estados do Clerk sem emojis', () => {
  const readyHtml = renderToString(
    h(AuthAccountModal, {
      open: true,
      onClose: () => {},
      showMagicLink: false,
      clerkStatus: 'ready',
      onClerkSignIn: () => {},
    })
  );
  assert.match(readyHtml, /Entrar ou criar conta/);
  assert.doesNotMatch(readyHtml, /Receber link de acesso/);
  assert.doesNotMatch(readyHtml, /saasAuthEmailInput/);
  assert.equal(/\p{Extended_Pictographic}/u.test(readyHtml), false);

  const failedHtml = renderToString(
    h(AuthAccountModal, {
      open: true,
      onClose: () => {},
      showMagicLink: false,
      clerkStatus: 'failed',
      onRetryClerk: () => {},
    })
  );
  assert.match(failedHtml, /role="alert"/);
  assert.match(failedHtml, /Tentar novamente/);
  assert.equal(/\p{Extended_Pictographic}/u.test(failedHtml), false);

  const calmFallbackHtml = renderToString(
    h(AuthAccountModal, {
      open: true,
      onClose: () => {},
      showMagicLink: true,
      clerkStatus: 'failed',
      onRetryClerk: () => {},
    })
  );
  assert.match(calmFallbackHtml, /role="alert"/);
  assert.doesNotMatch(calmFallbackHtml, /bg-red-bg/);
  assert.match(calmFallbackHtml, /Continuar sem conta \(salvar neste navegador\)/);
});

test('config pública: produção só no domínio próprio; staging nos outros hosts quando preenchido', async () => {
  const { selectSaaSPublicConfig, PRODUCTION_CONFIG } =
    await import('../../src/config/saas-public-config.ts');
  const staging = {
    supabaseUrl: 'https://stg.supabase.co',
    supabaseAnonKey: 'k',
    clerkPublishableKey: 'pk_test_x',
  };
  assert.equal(selectSaaSPublicConfig('extratoestudos.com.br', staging), PRODUCTION_CONFIG);
  assert.equal(selectSaaSPublicConfig('www.extratoestudos.com.br', staging), PRODUCTION_CONFIG);
  assert.equal(selectSaaSPublicConfig('extratoestudos.com.br.evil.com', staging), staging);
  assert.equal(selectSaaSPublicConfig('abc.extrato.workers.dev', staging), staging);
  assert.equal(selectSaaSPublicConfig('localhost', { supabaseUrl: '' }), PRODUCTION_CONFIG);
});

test('AuthAccountModal Pro: lista o que o plano libera e mostra a sincronização em tempo relativo', () => {
  const html = renderToString(
    h(AuthAccountModal, {
      open: true,
      onClose: () => {},
      userEmail: 'aluno@example.com',
      planTier: 'pro',
      paymentMethod: 'pix',
      subscriptionPeriodEnd: '2099-01-10T00:00:00.000Z',
      lastSyncedAt: new Date(Date.now() - 6 * 60 * 1000).toISOString(),
    })
  );
  assert.match(html, /O que o seu Pro libera/);
  assert.match(html, /Simulador &quot;E se\?&quot;|Simulador "E se\?"/);
  assert.match(html, /Última sincronização: há 6 min/);
  assert.match(html, /A renovação abre 7 dias antes do vencimento/);
});
