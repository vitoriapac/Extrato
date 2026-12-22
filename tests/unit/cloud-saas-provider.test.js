import test from 'node:test';
import assert from 'node:assert/strict';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { createCloudSaaSProvider } from '../../src/storage/cloud-saas-provider.js';
import {
  extractSyncBaseIds,
  mergeConflictingStates,
} from '../../src/storage/state-conflict-merge.js';
import { validateBackupData } from '../../src/storage/backup-validator.js';
import { CloudSyncBadge } from '../../src/ui/components/CloudSyncBadge.js';

class MemoryStorage {
  constructor() {
    this.store = new Map();
  }
  get length() {
    return this.store.size;
  }
  key(index) {
    return Array.from(this.store.keys())[index] || null;
  }
  getItem(key) {
    return this.store.has(key) ? this.store.get(key) : null;
  }
  setItem(key, value) {
    this.store.set(key, String(value));
  }
  removeItem(key) {
    this.store.delete(key);
  }
  clear() {
    this.store.clear();
  }
}

test('createCloudSaaSProvider — pushState envia payload com autenticação e headers corretos', async () => {
  let capturedUrl = '';
  let capturedHeaders = {};
  let capturedBody = '';

  /** @type {any} */
  const mockFetch = async (url, options) => {
    capturedUrl = url;
    capturedHeaders = options.headers;
    capturedBody = options.body;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        serverUpdatedAt: '2026-10-27T12:00:00Z',
        checksum: 'sha256_mock_hash',
      }),
    };
  };

  const provider = createCloudSaaSProvider({
    config: {
      apiUrl: 'https://api.studytrack.app',
      authToken: 'jwt_mock_token',
      deviceId: 'dev_browser_1',
    },
    fetch: mockFetch,
  });

  /** @type {any} */
  const stateMock = {
    schemaVersion: 28,
    updatedAt: '2026-10-27T11:50:00Z',
    subjects: [],
  };

  const result = await provider.pushState(stateMock);

  assert.equal(result.success, true);
  assert.equal(result.serverUpdatedAt, '2026-10-27T12:00:00Z');
  assert.equal(result.checksum, 'sha256_mock_hash');

  assert.equal(capturedUrl, 'https://api.studytrack.app/v1/state/push');
  assert.equal(capturedHeaders['Authorization'], 'Bearer jwt_mock_token');
  assert.equal(capturedHeaders['X-Device-Id'], 'dev_browser_1');

  const parsedBody = JSON.parse(capturedBody);
  assert.equal(parsedBody.schemaVersion, 28);
  assert.equal(parsedBody.clientUpdatedAt, '2026-10-27T11:50:00Z');
});

test('createCloudSaaSProvider — pullState recupera estado da nuvem com tratamento de erro', async () => {
  /** @type {any} */
  const mockFetchSuccess = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      stateJson: { schemaVersion: 28, subjects: [{ id: 's1', name: 'Direito' }] },
      serverUpdatedAt: '2026-10-27T12:00:00Z',
    }),
  });

  const provider = createCloudSaaSProvider({
    config: { apiUrl: 'https://api.studytrack.app' },
    fetch: mockFetchSuccess,
  });

  const successResult = await provider.pullState();
  assert.equal(successResult.success, true);
  assert.equal(successResult.state.schemaVersion, 28);
  assert.equal(successResult.state.subjects[0].name, 'Direito');

  // Simula erro 401
  /** @type {any} */
  const mockFetchError = async () => ({
    ok: false,
    status: 401,
    statusText: 'Unauthorized',
  });

  const errorProvider = createCloudSaaSProvider({
    config: { apiUrl: 'https://api.studytrack.app' },
    fetch: mockFetchError,
  });

  const errorResult = await errorProvider.pullState();
  assert.equal(errorResult.success, false);
  assert.match(errorResult.error, /401/);
});

test('createCloudSaaSProvider — checkRemoteVersion compara timestamp local e remoto', async () => {
  /** @type {any} */
  const mockFetch = async () => ({
    ok: true,
    json: async () => ({ serverUpdatedAt: '2026-10-27T15:00:00Z' }),
  });

  const provider = createCloudSaaSProvider({
    config: { apiUrl: 'https://api.studytrack.app' },
    fetch: mockFetch,
  });

  // Local mais antigo que servidor -> hasUpdate: true
  const checkOlder = await provider.checkRemoteVersion('2026-10-27T14:00:00Z');
  assert.equal(checkOlder.hasUpdate, true);

  // Local mais recente que servidor -> hasUpdate: false
  const checkNewer = await provider.checkRemoteVersion('2026-10-27T16:00:00Z');
  assert.equal(checkNewer.hasUpdate, false);
});

test('createCloudSaaSProvider — fila offline e debounce retém alterações para push posterior', async () => {
  const storage = /** @type {Storage} */ (new MemoryStorage());
  let isOnlineFlag = false;
  let pushCalls = 0;

  /** @type {any} */
  const mockFetch = async () => {
    pushCalls++;
    return {
      ok: true,
      json: async () => ({
        success: true,
        serverUpdatedAt: '2026-11-08T15:00:00Z',
        checksum: 'hash_offline_sync',
      }),
    };
  };

  const provider = createCloudSaaSProvider({
    config: {
      apiUrl: 'https://api.extratodeestudos.com.br',
      storage,
      isOnline: () => isOnlineFlag,
      debounceMs: 50,
    },
    fetch: mockFetch,
  });

  // Em modo offline, agendar push marca pendência sem disparar rede
  const stateSample = /** @type {any} */ ({ schemaVersion: 28, subjects: [{ id: 'sub-1' }] });
  provider.schedulePush(stateSample, 10);

  assert.equal(provider.hasPendingSync(), true);
  assert.equal(provider.getSyncStatus(), 'offline');
  assert.equal(pushCalls, 0);

  // Quando volta a conexão, flushPendingSync descarrega a fila
  isOnlineFlag = true;
  const flushResult = await provider.flushPendingSync(stateSample);
  assert.ok(flushResult);
  assert.equal(flushResult.success, true);
  assert.equal(provider.hasPendingSync(), false);
  assert.equal(provider.getSyncStatus(), 'synced');
  assert.equal(pushCalls, 1);
});

test('createCloudSaaSProvider — reconcileWithRemote aciona backup e aplica estado mais novo', async () => {
  let backupTriggered = false;
  let remoteStateReceived = null;

  const localState = /** @type {any} */ ({
    schemaVersion: 28,
    updatedAt: '2026-11-08T10:00:00Z',
    subjects: [],
  });
  const remoteState = {
    schemaVersion: 28,
    updatedAt: '2026-11-08T12:00:00Z',
    subjects: [{ id: 's2' }],
  };

  /** @type {any} */
  const mockFetch = async url => {
    if (url.includes('/version')) {
      return {
        ok: true,
        json: async () => ({ serverUpdatedAt: '2026-11-08T12:00:00Z' }),
      };
    }
    if (url.includes('/pull')) {
      return {
        ok: true,
        json: async () => ({
          stateJson: remoteState,
          serverUpdatedAt: '2026-11-08T12:00:00Z',
        }),
      };
    }
    return { ok: false, status: 404 };
  };

  const provider = createCloudSaaSProvider({
    config: { apiUrl: 'https://api.extratodeestudos.com.br' },
    fetch: mockFetch,
  });

  const applied = await provider.reconcileWithRemote({
    localState,
    onBackupBeforeApply: async state => {
      backupTriggered = true;
      assert.equal(state.updatedAt, '2026-11-08T10:00:00Z');
    },
    onRemoteStateApplied: async state => {
      remoteStateReceived = state;
    },
  });

  assert.equal(applied, true);
  assert.equal(backupTriggered, true);
  assert.ok(remoteStateReceived);
  assert.equal(remoteStateReceived.subjects[0].id, 's2');
  assert.equal(provider.getSyncStatus(), 'synced');
});

test('createCloudSaaSProvider — criptografia ponta a ponta (E2EE) cifra no push e decifra no pull', async () => {
  let serverStoredPayload = null;

  /** @type {any} */
  const mockFetch = async (url, options) => {
    if (url.includes('/push')) {
      const parsed = JSON.parse(options.body);
      serverStoredPayload = parsed.stateJson;
      return {
        ok: true,
        json: async () => ({ serverUpdatedAt: '2026-11-08T14:00:00Z' }),
      };
    }
    if (url.includes('/pull')) {
      return {
        ok: true,
        json: async () => ({
          stateJson: serverStoredPayload,
          serverUpdatedAt: '2026-11-08T14:00:00Z',
        }),
      };
    }
    return { ok: false, status: 404 };
  };

  const passphrase = 'chave-ultra-secreta-estudante-2026';
  const provider = createCloudSaaSProvider({
    config: {
      apiUrl: 'https://api.extratodeestudos.com.br',
      encryptionPassphrase: passphrase,
    },
    fetch: mockFetch,
  });

  const originalState = /** @type {any} */ ({
    schemaVersion: 28,
    studyPlans: [{ id: 'plano_e2ee_1' }],
    subjects: [{ id: 's1', name: 'Direito Penal' }],
  });

  const pushRes = await provider.pushState(originalState);
  assert.equal(pushRes.success, true);

  // Garante que o payload enviado para o servidor está criptografado e não contém o texto plano
  assert.ok(serverStoredPayload);
  assert.equal(serverStoredPayload.encrypted, true);
  assert.ok(serverStoredPayload.envelope);
  assert.ok(!JSON.stringify(serverStoredPayload).includes('Direito Penal'));

  // Pull com a mesma senha recupera os dados legíveis
  const pullRes = await provider.pullState();
  assert.equal(pullRes.success, true);
  assert.equal(pullRes.state.studyPlans[0].id, 'plano_e2ee_1');
  assert.equal(pullRes.state.subjects[0].name, 'Direito Penal');
});

test('CloudSyncBadge — renderiza todos os status de sincronização sem emojis', () => {
  let syncNowClicked = false;

  // Status synced
  const syncedHtml = renderToString(
    h(CloudSyncBadge, {
      status: 'synced',
      lastSyncedAt: new Date().toISOString(),
      onSyncNow: () => {
        syncNowClicked = true;
      },
    })
  );
  assert.ok(syncedHtml.includes('cloud-check'));
  assert.ok(syncedHtml.includes('Nuvem em dia'));
  assert.ok(!/\p{Extended_Pictographic}/u.test(syncedHtml));

  // Status syncing
  const syncingHtml = renderToString(
    h(CloudSyncBadge, {
      status: 'syncing',
    })
  );
  assert.ok(syncingHtml.includes('refresh'));
  assert.ok(syncingHtml.includes('Sincronizando...'));
  assert.ok(!/\p{Extended_Pictographic}/u.test(syncingHtml));

  // Status offline
  const offlineHtml = renderToString(
    h(CloudSyncBadge, {
      status: 'offline',
    })
  );
  assert.ok(offlineHtml.includes('cloud-off'));
  assert.ok(offlineHtml.includes('Offline'));
  assert.ok(!/\p{Extended_Pictographic}/u.test(offlineHtml));

  // Status error
  const errorHtml = renderToString(
    h(CloudSyncBadge, {
      status: 'error',
      errorMessage: 'Falha 500 no servidor',
    })
  );
  assert.ok(errorHtml.includes('alert-circle'));
  assert.ok(errorHtml.includes('Erro de sincronização'));
  assert.ok(!/\p{Extended_Pictographic}/u.test(errorHtml));
});

test('envios simultâneos vão em fila e cada um usa a base confirmada pelo anterior', async () => {
  const storage = new MemoryStorage();
  const bases = [];
  let n = 0;
  /** @type {any} */
  const mockFetch = async (_url, init) => {
    bases.push(JSON.parse(init.body).baseServerUpdatedAt ?? null);
    await new Promise(r => setTimeout(r, 5));
    n += 1;
    return {
      ok: true,
      status: 200,
      json: async () => ({ serverUpdatedAt: `2026-12-10T10:00:0${n}Z` }),
    };
  };
  const provider = createCloudSaaSProvider({
    config: { apiUrl: 'https://api.studytrack.app', storage, isOnline: () => true },
    fetch: mockFetch,
  });

  const [a, b] = await Promise.all([
    provider.pushState(/** @type {any} */ ({ schemaVersion: 1, updatedAt: 'x' })),
    provider.pushState(/** @type {any} */ ({ schemaVersion: 1, updatedAt: 'y' })),
  ]);
  assert.equal(a.success && b.success, true);
  assert.deepEqual(bases, [null, '2026-12-10T10:00:01Z']);
});

test('a base mais nova gravada por outra aba vale no próximo envio', async () => {
  const storage = new MemoryStorage();
  let sentBase = null;
  /** @type {any} */
  const mockFetch = async (_url, init) => {
    sentBase = JSON.parse(init.body).baseServerUpdatedAt;
    return {
      ok: true,
      status: 200,
      json: async () => ({ serverUpdatedAt: '2026-12-10T12:00:00Z' }),
    };
  };
  const provider = createCloudSaaSProvider({
    config: { apiUrl: 'https://api.studytrack.app', storage, isOnline: () => true },
    fetch: mockFetch,
  });
  await provider.pushState(/** @type {any} */ ({ schemaVersion: 1 }));
  storage.setItem('extrato_last_cloud_synced_at_v1', '2026-12-10T12:05:00Z');
  await provider.pushState(/** @type {any} */ ({ schemaVersion: 1 }));
  assert.equal(sentBase, '2026-12-10T12:05:00Z');
});

test('versões na nuvem: lista e baixa uma versão pela state-sync', async () => {
  const urls = [];
  /** @type {any} */
  const mockFetch = async url => {
    urls.push(url);
    if (url.includes('?id=')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ stateJson: { schemaVersion: 24, v: 'ontem' } }),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        versions: [
          {
            id: 'v1',
            createdAt: '2026-12-09T11:00:00Z',
            summary: { subjects: 12, topics: 92, sessions: 0, questions: 30 },
          },
          { bad: true },
        ],
      }),
    };
  };
  const provider = createCloudSaaSProvider({
    config: {
      apiUrl: 'https://x.supabase.co/functions/v1/state-sync',
      storage: new MemoryStorage(),
      isOnline: () => true,
    },
    fetch: mockFetch,
  });
  assert.deepEqual(await provider.listVersions(), [
    {
      id: 'v1',
      createdAt: '2026-12-09T11:00:00Z',
      summary: { subjects: 12, topics: 92, sessions: 0, questions: 30 },
    },
  ]);
  assert.deepEqual(await provider.fetchVersion('v1'), { schemaVersion: 24, v: 'ontem' });
  assert.deepEqual(urls, [
    'https://x.supabase.co/functions/v1/state-sync/versions',
    'https://x.supabase.co/functions/v1/state-sync/versions?id=v1',
  ]);
});

/** Nuvem com um estado; responde /version e /pull. */
function cloudWith(serverUpdatedAt) {
  /** @type {any} */
  const mockFetch = async url => {
    if (url.includes('/version')) return { ok: true, json: async () => ({ serverUpdatedAt }) };
    if (url.includes('/pull')) {
      return {
        ok: true,
        json: async () => ({
          stateJson: { schemaVersion: 40, subjects: [{ id: 'tjsp' }] },
          serverUpdatedAt,
        }),
      };
    }
    return { ok: false, status: 404 };
  };
  return mockFetch;
}

test('reconcile: aparelho vazio editado depois do último envio baixa a nuvem em vez de apagá-la', async () => {
  // Incidente de 10/12/2026: estado local vazio de 10:21 venceu a nuvem de 02:43 e foi enviado por cima.
  const provider = createCloudSaaSProvider({
    config: {
      apiUrl: 'https://x.supabase.co/functions/v1/state-sync',
      storage: new MemoryStorage(),
      accountId: 'u1',
    },
    fetch: cloudWith('2026-12-10T02:43:40Z'),
  });
  let applied = null;
  const pulled = await provider.reconcileWithRemote({
    localState: /** @type {any} */ ({
      schemaVersion: 40,
      updatedAt: '2026-12-10T10:21:33Z',
      subjects: [],
    }),
    onRemoteStateApplied: state => {
      applied = state;
    },
  });
  assert.equal(pulled, true, 'sem base sincronizada, a nuvem vence');
  assert.equal(applied?.subjects[0].id, 'tjsp');
});

test('reconcile: com base igual à da nuvem não baixa; base é separada por conta', async () => {
  const storage = new MemoryStorage();
  storage.setItem('extrato_last_cloud_synced_at_v1:u1', '2026-12-10T02:43:40Z');
  const u1 = createCloudSaaSProvider({
    config: { apiUrl: 'https://x.supabase.co/functions/v1/state-sync', storage, accountId: 'u1' },
    fetch: cloudWith('2026-12-10T02:43:40Z'),
  });
  assert.equal(
    await u1.reconcileWithRemote({
      localState: /** @type {any} */ ({ updatedAt: '2026-12-10T10:00:00Z' }),
      onRemoteStateApplied: () => {},
    }),
    false
  );

  // Outra conta no mesmo navegador não herda a base de u1: baixa a própria nuvem.
  const u2 = createCloudSaaSProvider({
    config: { apiUrl: 'https://x.supabase.co/functions/v1/state-sync', storage, accountId: 'u2' },
    fetch: cloudWith('2026-12-01T00:00:00Z'),
  });
  assert.equal(
    await u2.reconcileWithRemote({
      localState: /** @type {any} */ ({ updatedAt: '2026-12-10T10:00:00Z' }),
      onRemoteStateApplied: () => {},
    }),
    true
  );
});

test('reconcile: falha ao consultar a versão da nuvem rejeita, para ninguém enviar por cima às cegas', async () => {
  /** @type {any} */
  const mockFetch = async () => ({ ok: false, status: 500, statusText: 'x' });
  const provider = createCloudSaaSProvider({
    config: {
      apiUrl: 'https://x.supabase.co/functions/v1/state-sync',
      storage: new MemoryStorage(),
      accountId: 'u1',
    },
    fetch: mockFetch,
  });
  await assert.rejects(
    provider.reconcileWithRemote({
      localState: /** @type {any} */ ({}),
      onRemoteStateApplied: () => {},
    }),
    /remote_version_unavailable/
  );
});

test('envio que encolhe muito a nuvem: confirmado reenvia com confirmReplace; recusado esquece a base', async () => {
  const blocked = {
    code: 'replace_requires_confirmation',
    remote: { subjects: 12, topics: 92, sessions: 3, questions: 30 },
    local: { subjects: 0, topics: 0, sessions: 0, questions: 0 },
  };
  const make = storage => {
    const bodies = [];
    const fetch = async (_url, init) => {
      const body = JSON.parse(init.body);
      bodies.push(body);
      if (body.confirmReplace) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ serverUpdatedAt: '2026-12-10T13:00:00Z' }),
        };
      }
      return { ok: false, status: 409, statusText: 'Conflict', json: async () => blocked };
    };
    const provider = createCloudSaaSProvider({
      config: { apiUrl: 'https://x.supabase.co/functions/v1/state-sync', storage, accountId: 'u1' },
      fetch: /** @type {any} */ (fetch),
    });
    return { provider, bodies };
  };

  const storageYes = new MemoryStorage();
  storageYes.setItem('extrato_last_cloud_synced_at_v1:u1', '2026-12-10T12:00:00Z');
  const yes = make(storageYes);
  let asked = null;
  yes.provider.setReplaceConfirmer(async info => {
    asked = info;
    return true;
  });
  const ok = await yes.provider.pushState(/** @type {any} */ ({ schemaVersion: 40, subjects: [] }));
  assert.equal(ok.success, true);
  assert.equal(asked.remote.topics, 92);
  assert.deepEqual(
    yes.bodies.map(body => Boolean(body.confirmReplace)),
    [false, true]
  );

  const storageNo = new MemoryStorage();
  storageNo.setItem('extrato_last_cloud_synced_at_v1:u1', '2026-12-10T12:00:00Z');
  const no = make(storageNo);
  no.provider.setReplaceConfirmer(async () => false);
  const declined = await no.provider.pushState(
    /** @type {any} */ ({ schemaVersion: 40, subjects: [] })
  );
  assert.equal(declined.success, false);
  assert.equal(no.bodies.length, 1);
  assert.equal(no.provider.hasPendingSync(), false);
  assert.equal(
    storageNo.getItem('extrato_last_cloud_synced_at_v1:u1'),
    null,
    'sem base, a próxima reconciliação baixa a nuvem'
  );
});

test('checkRemoteVersion evita pull redundante quando checksum coincide com o último sincronizado', async () => {
  const storage = new MemoryStorage();
  const mockFetch = async url => {
    if (String(url).endsWith('/push')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          serverUpdatedAt: '2026-12-10T12:00:00Z',
          checksum: 'sha256_igual',
        }),
      };
    }
    if (String(url).endsWith('/version')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          serverUpdatedAt: '2026-12-10T12:05:00Z',
          checksum: 'sha256_igual',
        }),
      };
    }
    throw new Error('URL inesperada');
  };

  const provider = createCloudSaaSProvider({
    config: { apiUrl: 'https://x.supabase.co/functions/v1/state-sync', storage, accountId: 'u2' },
    fetch: /** @type {any} */ (mockFetch),
  });
  await provider.pushState(/** @type {any} */ ({ schemaVersion: 42, subjects: [] }));
  const version = await provider.checkRemoteVersion('2026-12-10T12:00:00Z');
  assert.equal(version.hasUpdate, false);
  assert.equal(version.checksum, 'sha256_igual');
});

test('uploadMedia e downloadMedia cifram e decifram imagem quando E2EE está ativa', async () => {
  let storedBytes = null;
  let storedContentType = '';
  const mockFetch = async (_url, init = {}) => {
    if (init.method === 'PUT') {
      storedContentType = init.headers['Content-Type'];
      storedBytes = new Uint8Array(await init.body.arrayBuffer());
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true, cloudPath: 'u1/eci_img_1' }),
      };
    }
    if (init.method === 'GET') {
      return {
        ok: true,
        status: 200,
        blob: async () => new Blob([storedBytes], { type: storedContentType }),
      };
    }
    throw new Error('Método inesperado');
  };

  const provider = createCloudSaaSProvider({
    config: {
      apiUrl: 'https://x.supabase.co/functions/v1/state-sync',
      encryptionPassphrase: 'senha-secreta-midia-e2ee',
    },
    fetch: /** @type {any} */ (mockFetch),
  });

  const rawBytes = new Uint8Array([1, 2, 3, 4, 5, 6]);
  const uploadRes = await provider.uploadMedia(
    'eci_img_1',
    new Blob([rawBytes], { type: 'image/webp' })
  );
  assert.equal(uploadRes.success, true);
  assert.equal(storedContentType, 'application/octet-stream');
  const envelope = JSON.parse(new TextDecoder().decode(storedBytes));
  assert.equal(envelope.algorithm, 'AES-GCM-256');

  const downloaded = await provider.downloadMedia('eci_img_1');
  assert.ok(downloaded);
  assert.equal(downloaded.type, 'image/webp');
  assert.deepEqual(Array.from(new Uint8Array(await downloaded.arrayBuffer())), [1, 2, 3, 4, 5, 6]);
});

test('bindWindowEvents faz flush pendente em pagehide e visibilitychange hidden', async () => {
  let pushCalls = 0;
  const mockFetch = async () => {
    pushCalls += 1;
    return {
      ok: true,
      status: 200,
      json: async () => ({ serverUpdatedAt: '2026-12-10T12:00:00Z', checksum: 'c1' }),
    };
  };

  const winListeners = new Map();
  const docListeners = new Map();
  const origWindow = globalThis.window;
  const origDoc = globalThis.document;
  globalThis.window = /** @type {any} */ ({
    addEventListener: (ev, fn) => winListeners.set(ev, fn),
    removeEventListener: ev => winListeners.delete(ev),
  });
  globalThis.document = /** @type {any} */ ({
    visibilityState: 'hidden',
    addEventListener: (ev, fn) => docListeners.set(ev, fn),
    removeEventListener: ev => docListeners.delete(ev),
  });

  try {
    const provider = createCloudSaaSProvider({
      config: {
        apiUrl: 'https://x.supabase.co/functions/v1/state-sync',
        debounceMs: 5000,
        storage: new MemoryStorage(),
      },
      fetch: /** @type {any} */ (mockFetch),
    });

    const state = /** @type {any} */ ({ schemaVersion: 42, subjects: [{ id: 's1' }] });
    const unbind = provider.bindWindowEvents({
      getCurrentState: () => state,
      onRemoteStateApplied: () => {},
    });

    provider.schedulePush(state);
    assert.equal(provider.hasPendingSync(), true);
    winListeners.get('pagehide')();
    await new Promise(r => setTimeout(r, 20));
    assert.equal(pushCalls, 1);
    assert.equal(provider.hasPendingSync(), false);

    provider.schedulePush(state);
    docListeners.get('visibilitychange')();
    await new Promise(r => setTimeout(r, 20));
    assert.equal(pushCalls, 2);
    unbind();
  } finally {
    globalThis.window = origWindow;
    globalThis.document = origDoc;
  }
});

test('getOrCreateDeviceId gera, persiste e reutiliza identificador estável por navegador', async () => {
  const { getOrCreateDeviceId } = await import('../../src/storage/cloud-saas-provider.js');
  const storage = new MemoryStorage();
  const first = getOrCreateDeviceId(storage);
  assert.ok(first && first.length >= 8);
  const second = getOrCreateDeviceId(storage);
  assert.equal(second, first);
});

test('bindWindowEvents ao voltar online reconcilia antes de enviar pendências para evitar 409', async () => {
  const calls = [];
  let online = false;
  /** @type {any} */
  const mockFetch = async url => {
    calls.push(String(url));
    if (String(url).includes('/version')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ serverUpdatedAt: '2026-12-20T12:00:00Z', checksum: 'remote-c2' }),
      };
    }
    if (String(url).includes('/pull')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          stateJson: { schemaVersion: 42, subjects: [{ id: 'remote-s2' }] },
          serverUpdatedAt: '2026-12-20T12:00:00Z',
          checksum: 'remote-c2',
        }),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ serverUpdatedAt: '2026-12-20T12:05:00Z', checksum: 'c3' }),
    };
  };

  const winListeners = new Map();
  const docListeners = new Map();
  const origWindow = globalThis.window;
  const origDoc = globalThis.document;
  globalThis.window = /** @type {any} */ ({
    addEventListener: (ev, fn) => winListeners.set(ev, fn),
    removeEventListener: ev => winListeners.delete(ev),
  });
  globalThis.document = /** @type {any} */ ({
    visibilityState: 'visible',
    addEventListener: (ev, fn) => docListeners.set(ev, fn),
    removeEventListener: ev => docListeners.delete(ev),
  });

  try {
    const provider = createCloudSaaSProvider({
      config: {
        apiUrl: 'https://x.supabase.co/functions/v1/state-sync',
        debounceMs: 5000,
        storage: new MemoryStorage(),
        isOnline: () => online,
      },
      fetch: /** @type {any} */ (mockFetch),
    });

    const applied = [];
    const unbind = provider.bindWindowEvents({
      getCurrentState: () =>
        /** @type {any} */ ({ schemaVersion: 42, subjects: [{ id: 'local-s1' }] }),
      onRemoteStateApplied: state => {
        applied.push(state);
      },
    });

    provider.schedulePush(
      /** @type {any} */ ({ schemaVersion: 42, subjects: [{ id: 'local-s1' }] })
    );
    assert.equal(provider.hasPendingSync(), true);

    online = true;
    winListeners.get('online')();
    await new Promise(r => setTimeout(r, 30));

    assert.ok(calls.some(c => c.includes('/version')));
    assert.ok(calls.some(c => c.includes('/pull')));
    assert.equal(
      calls.some(c => c.includes('/push')),
      false
    );
    assert.equal(applied.length, 1);
    assert.equal(applied[0].subjects[0].id, 'remote-s2');
    unbind();
  } finally {
    globalThis.window = origWindow;
    globalThis.document = origDoc;
  }
});

test('reconcileWithRemote preserva sessões e questões criadas offline quando há pendência local', async () => {
  const pushedStates = [];
  const mockFetch = async (url, options) => {
    if (String(url).includes('/version')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ serverUpdatedAt: '2026-12-20T12:00:00Z', checksum: 'remote-c2' }),
      };
    }
    if (String(url).includes('/pull')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          stateJson: {
            schemaVersion: 42,
            subjects: [{ id: 's1' }],
            studySessions: [{ id: 'sess-remote-1' }],
            questoes: [{ id: 'q-remote-1' }],
          },
          serverUpdatedAt: '2026-12-20T12:00:00Z',
          checksum: 'remote-c2',
        }),
      };
    }
    if (String(url).includes('/push')) {
      pushedStates.push(JSON.parse(options.body).stateJson);
      return {
        ok: true,
        status: 200,
        json: async () => ({ serverUpdatedAt: '2026-12-20T12:05:00Z', checksum: 'merged-c3' }),
      };
    }
    return { ok: false, status: 404 };
  };

  const provider = createCloudSaaSProvider({
    config: {
      apiUrl: 'https://x.supabase.co/functions/v1/state-sync',
      storage: new MemoryStorage(),
      isOnline: () => false,
    },
    fetch: /** @type {any} */ (mockFetch),
  });

  const localState = /** @type {any} */ ({
    schemaVersion: 42,
    subjects: [{ id: 's1' }],
    studySessions: [{ id: 'sess-remote-1' }, { id: 'sess-offline-2' }],
    questoes: [{ id: 'q-offline-2' }],
  });
  provider.schedulePush(localState);
  assert.equal(provider.hasPendingSync(), true);

  let applied = null;
  const pulled = await provider.reconcileWithRemote({
    localState,
    onRemoteStateApplied: state => {
      applied = state;
    },
  });

  assert.equal(pulled, true);
  assert.deepEqual(
    applied.studySessions.map(s => s.id),
    ['sess-remote-1', 'sess-offline-2']
  );
  assert.deepEqual(
    applied.questoes.map(q => q.id),
    ['q-remote-1', 'q-offline-2']
  );
  assert.equal(provider.hasPendingSync(), true);
});

test('pushState reconcilia automaticamente em 409 conflict quando bindWindowEvents está ativo', async () => {
  let pushAttempts = 0;
  let remotePulled = false;
  let localState = /** @type {any} */ ({
    schemaVersion: 42,
    subjects: [{ id: 's1' }],
    studySessions: [{ id: 'sess-offline' }],
    questoes: [],
  });

  const mockFetch = async (url, options) => {
    if (String(url).includes('/push')) {
      pushAttempts += 1;
      if (pushAttempts === 1) {
        return {
          ok: false,
          status: 409,
          statusText: 'Conflict',
          json: async () => ({ serverUpdatedAt: '2026-12-20T12:00:00Z', checksum: 'c2' }),
        };
      }
      const body = JSON.parse(options.body);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          serverUpdatedAt: '2026-12-20T12:05:00Z',
          checksum: `merged-${body.stateJson.studySessions.length}`,
        }),
      };
    }
    if (String(url).includes('/version')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ serverUpdatedAt: '2026-12-20T12:00:00Z', checksum: 'c2' }),
      };
    }
    if (String(url).includes('/pull')) {
      remotePulled = true;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          stateJson: {
            schemaVersion: 42,
            subjects: [{ id: 's1' }],
            studySessions: [{ id: 'sess-remote' }],
            questoes: [],
          },
          serverUpdatedAt: '2026-12-20T12:00:00Z',
          checksum: 'c2',
        }),
      };
    }
    return { ok: false, status: 404 };
  };

  const origWindow = globalThis.window;
  const origDoc = globalThis.document;
  const noopTarget = () => ({ addEventListener: () => {}, removeEventListener: () => {} });
  globalThis.window = /** @type {any} */ (noopTarget());
  globalThis.document = /** @type {any} */ (noopTarget());

  try {
    const provider = createCloudSaaSProvider({
      config: {
        apiUrl: 'https://x.supabase.co/functions/v1/state-sync',
        storage: new MemoryStorage(),
        isOnline: () => true,
      },
      fetch: /** @type {any} */ (mockFetch),
    });

    const unbind = provider.bindWindowEvents({
      getCurrentState: () => localState,
      onRemoteStateApplied: next => {
        localState = next;
      },
    });

    provider.schedulePush(localState, 0);
    const res = await provider.flushPendingSync(localState);
    unbind();

    assert.equal(res?.success, true);
    assert.equal(remotePulled, true);
    assert.equal(pushAttempts, 2);
    assert.deepEqual(
      localState.studySessions.map(s => s.id),
      ['sess-remote', 'sess-offline']
    );
  } finally {
    globalThis.window = origWindow;
    globalThis.document = origDoc;
  }
});

test('reconcileWithRemote com baseIds respeita exclusões offline e não ressuscita itens apagados', async () => {
  const storage = new MemoryStorage();
  let remoteCalls = 0;
  const mockFetch = async url => {
    if (String(url).includes('/push')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ serverUpdatedAt: '2026-12-20T10:00:00Z', checksum: 'c1' }),
      };
    }
    if (String(url).includes('/version')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ serverUpdatedAt: '2026-12-20T11:00:00Z', checksum: 'c2' }),
      };
    }
    if (String(url).includes('/pull')) {
      remoteCalls += 1;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          stateJson: {
            schemaVersion: 42,
            subjects: [{ id: 's1' }],
            studySessions: [{ id: 'sess-1' }, { id: 'sess-remote-new' }],
            questoes: [],
          },
          serverUpdatedAt: '2026-12-20T11:00:00Z',
          checksum: 'c2',
        }),
      };
    }
    if (String(url).includes('/media/prune')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true, removedCount: 2 }),
      };
    }
    return { ok: false, status: 404 };
  };

  const provider = createCloudSaaSProvider({
    config: {
      apiUrl: 'https://x.supabase.co/functions/v1/state-sync',
      storage,
      isOnline: () => true,
    },
    fetch: /** @type {any} */ (mockFetch),
  });

  // Base sincronizada tinha sess-1 e sess-deleted-remote
  await provider.pushState(
    /** @type {any} */ ({
      schemaVersion: 42,
      subjects: [{ id: 's1' }],
      studySessions: [{ id: 'sess-1' }, { id: 'sess-deleted-remote' }],
      questoes: [],
    })
  );

  // Offline: usuário excluiu sess-1 localmente e criou sess-offline-new;
  // enquanto outro aparelho excluiu sess-deleted-remote e criou sess-remote-new.
  const localAfterOffline = /** @type {any} */ ({
    schemaVersion: 42,
    subjects: [{ id: 's1' }],
    studySessions: [{ id: 'sess-deleted-remote' }, { id: 'sess-offline-new' }],
    questoes: [],
  });
  provider.schedulePush(localAfterOffline, 60_000);

  let merged = null;
  await provider.reconcileWithRemote({
    localState: localAfterOffline,
    onRemoteStateApplied: next => {
      merged = next;
    },
  });
  provider.cancelScheduledPush();

  assert.equal(remoteCalls, 1);
  assert.deepEqual(
    merged.studySessions.map(s => s.id),
    ['sess-remote-new', 'sess-offline-new']
  );

  const removed = await provider.pruneMedia?.(['eci_keep1']);
  assert.equal(removed, 2);
});

test('pushState usa /push-delta quando apenas coleções de log recebem novos itens e faz fallback em 404', async () => {
  const calls = [];
  let deltaStatus = 200;
  const mockFetch = async (url, options) => {
    calls.push({ url: String(url), body: options?.body ? JSON.parse(options.body) : null });
    if (String(url).includes('/push-delta')) {
      if (deltaStatus === 404) return { ok: false, status: 404, statusText: 'Not Found' };
      return {
        ok: true,
        status: 200,
        json: async () => ({ serverUpdatedAt: '2026-12-20T12:05:00Z', checksum: 'delta-c2' }),
      };
    }
    if (String(url).includes('/push')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ serverUpdatedAt: '2026-12-20T12:00:00Z', checksum: 'full-c1' }),
      };
    }
    return { ok: false, status: 404 };
  };

  const provider = createCloudSaaSProvider({
    config: {
      apiUrl: 'https://x.supabase.co/functions/v1/state-sync',
      storage: new MemoryStorage(),
      isOnline: () => true,
    },
    fetch: /** @type {any} */ (mockFetch),
  });

  const baseState = /** @type {any} */ ({
    schemaVersion: 42,
    subjects: [{ id: 's1' }],
    studySessions: [{ id: 'sess-1' }],
    questoes: [],
  });
  await provider.pushState(baseState);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].url.endsWith('/push'));

  // Apenas nova sessão anexada: usa /push-delta com payload enxuto
  const nextState = /** @type {any} */ ({
    schemaVersion: 42,
    subjects: baseState.subjects,
    studySessions: [...baseState.studySessions, { id: 'sess-2' }],
    questoes: baseState.questoes,
  });
  const deltaRes = await provider.pushState(nextState);
  assert.equal(deltaRes.success, true);
  assert.equal(deltaRes.checksum, 'delta-c2');
  assert.ok(calls[1].url.endsWith('/push-delta'));
  assert.deepEqual(calls[1].body.append, { studySessions: [{ id: 'sess-2' }] });

  // Se /push-delta retornar 404, faz fallback transparente para /push completo
  deltaStatus = 404;
  const thirdState = /** @type {any} */ ({
    schemaVersion: 42,
    subjects: baseState.subjects,
    studySessions: [...nextState.studySessions, { id: 'sess-3' }],
    questoes: baseState.questoes,
  });
  const fallbackRes = await provider.pushState(thirdState);
  assert.equal(fallbackRes.success, true);
  assert.ok(calls[2].url.endsWith('/push-delta'));
  assert.ok(calls[3].url.endsWith('/push'));
});

test('duas abas no mesmo storage: aba B não envia /push-delta com base obsoleta avançada pela aba A', async () => {
  const storage = new MemoryStorage();
  const requests = [];
  let seq = 0;
  const mockFetch = async (url, options) => {
    const endpoint = String(url).endsWith('/push-delta') ? '/push-delta' : '/push';
    requests.push({ endpoint, body: options?.body ? JSON.parse(options.body) : null });
    seq += 1;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        serverUpdatedAt: `2026-12-22T10:00:0${seq}Z`,
        checksum: `chk-${seq}`,
      }),
    };
  };

  const tabA = createCloudSaaSProvider({
    config: {
      apiUrl: 'https://x.supabase.co/functions/v1/state-sync',
      storage,
      accountId: 'u-tabs',
      isOnline: () => true,
    },
    fetch: /** @type {any} */ (mockFetch),
  });
  const tabB = createCloudSaaSProvider({
    config: {
      apiUrl: 'https://x.supabase.co/functions/v1/state-sync',
      storage,
      accountId: 'u-tabs',
      isOnline: () => true,
    },
    fetch: /** @type {any} */ (mockFetch),
  });

  const base = /** @type {any} */ ({
    schemaVersion: 42,
    subjects: [{ id: 's1' }],
    studySessions: [{ id: 'sess-1' }],
    questoes: [],
  });
  await tabA.pushState(base);
  // Aba B sincronizou a mesma base inicial (v1)
  storage.setItem('extrato_last_cloud_synced_at_v1:u-tabs', '2026-12-22T10:00:01Z');
  await tabB.pushState(base); // snapshot de B está em v2

  // Aba A avança LAST_SYNCED_KEY via delta (para v3)
  await tabA.pushState(
    /** @type {any} */ ({
      ...base,
      studySessions: [...base.studySessions, { id: 'sess-2' }],
    })
  );
  // Agora LAST_SYNCED_KEY é v3, mas o snapshot em memória de B ainda é v2
  requests.length = 0;
  await tabB.pushState(
    /** @type {any} */ ({
      ...base,
      studySessions: [...base.studySessions, { id: 'sess-b' }],
    })
  );
  assert.equal(requests.length, 1);
  assert.equal(
    requests[0].endpoint,
    '/push',
    'aba B deve cair para /push completo em vez de delta obsoleto'
  );
  assert.equal(requests[0].body.baseServerUpdatedAt, '2026-12-22T10:00:03Z');
});

test('reconcileWithRemote limpa hasPendingSync e chama onLocalChangesArchived quando merge não mantém pendência', async () => {
  const storage = new MemoryStorage();
  let archivedCalled = 0;
  const mockFetch = async url => {
    if (String(url).includes('/version')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ serverUpdatedAt: '2026-12-22T12:00:00Z', checksum: 'c2' }),
      };
    }
    if (String(url).includes('/pull')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          stateJson: {
            schemaVersion: 42,
            subjects: [{ id: 's1' }],
            studySessions: [{ id: 'sess-1' }],
          },
          serverUpdatedAt: '2026-12-22T12:00:00Z',
          checksum: 'c2',
        }),
      };
    }
    return { ok: false, status: 404 };
  };

  const provider = createCloudSaaSProvider({
    config: {
      apiUrl: 'https://x.supabase.co/functions/v1/state-sync',
      storage,
      isOnline: () => false,
    },
    fetch: /** @type {any} */ (mockFetch),
  });

  // Estado local pendente sem novos itens/exclusões em relação à nuvem
  const local = /** @type {any} */ ({
    schemaVersion: 42,
    subjects: [{ id: 's1' }],
    studySessions: [{ id: 'sess-1' }],
  });
  provider.schedulePush(local);
  assert.equal(provider.hasPendingSync(), true);

  const pulled = await provider.reconcileWithRemote({
    localState: local,
    onRemoteStateApplied: () => {},
    onLocalChangesArchived: () => {
      archivedCalled += 1;
    },
  });
  assert.equal(pulled, true);
  assert.equal(provider.hasPendingSync(), false);
  assert.equal(provider.getSyncStatus(), 'synced');
  assert.equal(archivedCalled, 1);
});

test('mergeConflictingStates mescla disciplinas/tópicos offline, limpa FKs órfãs e gera backup válido', () => {
  const emptyCollections = {
    calendar: [],
    reviewAgenda: [],
    simulados: [],
    exams: [],
    examQuestions: [],
    progressHistory: [],
    readinessSnapshots: [],
    projectionSnapshots: [],
    dailyPlans: [],
    studyPlans: [],
    planAdjustments: [],
    adaptivePlanningHistory: [],
    recommendationFeedback: [],
    recommendationHistory: [],
    weeklyCloseSnapshots: [],
    planningCapacityHistory: [],
    alertStates: [],
    topicHistory: [],
    metasPorDisciplina: [],
    metas: { horasPorDia: {} },
    activeTimer: { accumulatedSeconds: 0, subjectId: null, topicId: null, planItemId: null },
    examBlueprint: { examDate: null, targetScore: 80, configuredAt: null, subjects: [] },
    algorithmVersions: { planning: 1 },
  };
  const makeTopic = (id, name, prerequisites = []) => ({
    id,
    name,
    status: 'Não iniciado',
    difficulty: 'Médio',
    tags: [],
    examImportance: null,
    estimatedStudyMinutes: null,
    prerequisites,
  });
  const makeSession = (id, subjectId, topicId, planItemId, date) => ({
    id,
    subjectId,
    topicId,
    planItemId,
    date,
    durationSeconds: 1800,
    questionsResolved: 0,
    correctAnswers: 0,
    type: 'study',
    notes: '',
  });
  const makeDailyPlan = () => ({
    id: 'dp1',
    date: '2026-12-20',
    availableMinutes: 60,
    items: [
      {
        id: 'pi-old',
        plannedMinutes: 30,
        executedSeconds: 0,
        type: 'study',
        status: 'planned',
      },
    ],
  });
  const baseState = /** @type {any} */ ({
    schemaVersion: 42,
    ...emptyCollections,
    subjects: [{ id: 's1', name: 'Português', topics: [makeTopic('t1', 'Crase')] }],
    dailyPlans: [makeDailyPlan()],
    studySessions: [makeSession('sess-1', 's1', 't1', 'pi-old', '2026-12-20')],
    questoes: [
      { id: 'q-1', subjectId: 's1', topicId: 't1', resolved: 10, correct: 8, date: '2026-12-20' },
    ],
  });
  const remoteState = /** @type {any} */ ({
    schemaVersion: 42,
    ...emptyCollections,
    subjects: [
      { id: 's1', name: 'Português', topics: [makeTopic('t1', 'Crase')] },
      { id: 's2', name: 'Direito', topics: [makeTopic('t2', 'Atos')] },
    ],
    dailyPlans: [],
    studySessions: [],
    questoes: [
      { id: 'q-1', subjectId: 's1', topicId: 't1', resolved: 10, correct: 8, date: '2026-12-20' },
    ],
  });
  const localState = /** @type {any} */ ({
    schemaVersion: 42,
    ...emptyCollections,
    subjects: [
      {
        id: 's1',
        name: 'Português',
        topics: [
          makeTopic('t1', 'Crase'),
          makeTopic('t-off', 'Regência', ['t1', 't-missing', 't-off']),
        ],
      },
      {
        id: 's-off',
        name: 'Offline',
        topics: [makeTopic('t-s-off', 'Intro', ['missing'])],
      },
    ],
    dailyPlans: [makeDailyPlan()],
    studySessions: [makeSession('sess-off', 's1', 't-off', 'pi-old', '2026-12-21')],
    questoes: [
      { id: 'q-1', subjectId: 's1', topicId: 't1', resolved: 10, correct: 8, date: '2026-12-20' },
      {
        id: 'q-off',
        subjectId: 's-off',
        topicId: 't-s-off',
        studySessionId: 'sess-missing',
        resolved: 5,
        correct: 4,
        date: '2026-12-21',
      },
    ],
  });

  const merged = mergeConflictingStates(localState, remoteState, {
    baseIds: extractSyncBaseIds(baseState),
  });
  assert.ok(merged.mergedState.subjects.some(s => s.id === 's-off'));
  const s1 = merged.mergedState.subjects.find(s => s.id === 's1');
  const tOff = s1.topics.find(t => t.id === 't-off');
  assert.ok(tOff);
  assert.deepEqual(tOff.prerequisites, ['t1']);
  const offSession = merged.mergedState.studySessions.find(s => s.id === 'sess-off');
  assert.equal(offSession.planItemId, null);
  const offQ = merged.mergedState.questoes.find(q => q.id === 'q-off');
  assert.equal(offQ.studySessionId, null);
  const validation = validateBackupData(merged.mergedState);
  assert.equal(
    validation.valid,
    true,
    validation.valid === false ? validation.message : 'backup mesclado deve ser válido'
  );
});

test('bindWindowEvents envia keepalive: true em pagehide e visibilitychange hidden para payload compacto', async () => {
  const keepalives = [];
  const mockFetch = async (_url, init = {}) => {
    keepalives.push(Boolean(init.keepalive));
    return {
      ok: true,
      status: 200,
      json: async () => ({ serverUpdatedAt: '2026-12-22T12:00:00Z', checksum: 'k1' }),
    };
  };
  const winListeners = new Map();
  const docListeners = new Map();
  const origWindow = globalThis.window;
  const origDoc = globalThis.document;
  globalThis.window = /** @type {any} */ ({
    addEventListener: (ev, fn) => winListeners.set(ev, fn),
    removeEventListener: ev => winListeners.delete(ev),
  });
  globalThis.document = /** @type {any} */ ({
    visibilityState: 'hidden',
    addEventListener: (ev, fn) => docListeners.set(ev, fn),
    removeEventListener: ev => docListeners.delete(ev),
  });
  try {
    const provider = createCloudSaaSProvider({
      config: {
        apiUrl: 'https://x.supabase.co/functions/v1/state-sync',
        debounceMs: 5000,
        storage: new MemoryStorage(),
        isOnline: () => true,
      },
      fetch: /** @type {any} */ (mockFetch),
    });
    const state = /** @type {any} */ ({ schemaVersion: 42, subjects: [{ id: 's1' }] });
    const unbind = provider.bindWindowEvents({
      getCurrentState: () => state,
      onRemoteStateApplied: () => {},
    });
    provider.schedulePush(state);
    winListeners.get('pagehide')();
    await new Promise(r => setTimeout(r, 20));
    provider.schedulePush(state);
    docListeners.get('visibilitychange')();
    await new Promise(r => setTimeout(r, 20));
    assert.deepEqual(keepalives, [true, true]);
    unbind();
  } finally {
    globalThis.window = origWindow;
    globalThis.document = origDoc;
  }
});

test('setInitialMergeConfirmer trata cancel, local (confirmReplace) e remote no primeiro login', async () => {
  const makeFixture = () => {
    const pushed = [];
    const applied = [];
    const mockFetch = async (url, init = {}) => {
      if (String(url).includes('/version')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ serverUpdatedAt: '2026-12-22T12:00:00Z', checksum: 'rem-chk' }),
        };
      }
      if (String(url).includes('/pull')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            stateJson: {
              schemaVersion: 42,
              updatedAt: '2026-12-22T12:00:00Z',
              subjects: [{ id: 's-rem' }],
              studySessions: [{ id: 'sess-rem' }],
            },
            serverUpdatedAt: '2026-12-22T12:00:00Z',
            checksum: 'rem-chk',
          }),
        };
      }
      if (String(url).includes('/push')) {
        pushed.push(JSON.parse(init.body));
        return {
          ok: true,
          status: 200,
          json: async () => ({ serverUpdatedAt: '2026-12-22T12:05:00Z', checksum: 'loc-chk' }),
        };
      }
      return { ok: false, status: 404 };
    };
    const provider = createCloudSaaSProvider({
      config: {
        apiUrl: 'https://x.supabase.co/functions/v1/state-sync',
        storage: new MemoryStorage(),
        accountId: 'first-login',
        isOnline: () => true,
      },
      fetch: /** @type {any} */ (mockFetch),
    });
    const localState = /** @type {any} */ ({
      schemaVersion: 42,
      updatedAt: '2026-12-22T11:00:00Z',
      subjects: [{ id: 's-loc' }],
      studySessions: [{ id: 'sess-loc' }],
    });
    return { provider, localState, pushed, applied };
  };

  // 1) Cancel
  const cancelCase = makeFixture();
  cancelCase.provider.setInitialMergeConfirmer?.(async () => 'cancel');
  await assert.rejects(
    cancelCase.provider.reconcileWithRemote({
      localState: cancelCase.localState,
      onRemoteStateApplied: s => {
        cancelCase.applied.push(s);
      },
    }),
    /merge_conflict_deferred/
  );
  assert.equal(cancelCase.applied.length, 0);
  assert.equal(cancelCase.pushed.length, 0);

  // 2) Local (envia confirmReplace: true)
  const localCase = makeFixture();
  localCase.provider.setInitialMergeConfirmer?.(async () => 'local');
  const localRes = await localCase.provider.reconcileWithRemote({
    localState: localCase.localState,
    onRemoteStateApplied: s => {
      localCase.applied.push(s);
    },
  });
  assert.equal(localRes, true);
  assert.equal(localCase.pushed.length, 1);
  assert.equal(localCase.pushed[0].confirmReplace, true);
  assert.equal(localCase.applied.length, 0);

  // 3) Remote (descarta merge de itens anônimos)
  const remoteCase = makeFixture();
  remoteCase.provider.schedulePush(remoteCase.localState);
  remoteCase.provider.setInitialMergeConfirmer?.(async () => 'remote');
  const remoteRes = await remoteCase.provider.reconcileWithRemote({
    localState: remoteCase.localState,
    onRemoteStateApplied: s => {
      remoteCase.applied.push(s);
    },
  });
  assert.equal(remoteRes, true);
  assert.equal(remoteCase.applied.length, 1);
  assert.deepEqual(
    remoteCase.applied[0].subjects.map(s => s.id),
    ['s-rem']
  );
  assert.equal(remoteCase.provider.hasPendingSync(), false);
});
