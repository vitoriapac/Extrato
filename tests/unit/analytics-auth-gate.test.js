import assert from 'node:assert/strict';
import test from 'node:test';
import {
  authenticateAnalyticsCredentials,
  enterLocalAnalyticsSandbox,
  signOutAnalyticsPortal,
} from '../../src/application/analytics/analytics-auth-controller.js';
import { createSaaSAuthService } from '../../src/auth/saas-auth-service.js';
import {
  resolveAnalyticsAccess,
  validateAnalyticsLoginCredentials,
} from '../../src/domain/analytics/analytics-auth-gate.js';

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

test('validateAnalyticsLoginCredentials rejeita campos vazios ou curtos', () => {
  const empty = validateAnalyticsLoginCredentials({ identifier: '', password: '' });
  assert.equal(empty.valid, false);
  assert.ok(empty.errors.identifier);
  assert.ok(empty.errors.password);

  const short = validateAnalyticsLoginCredentials({ identifier: 'ab', password: '123' });
  assert.equal(short.valid, false);
  assert.ok(short.errors.identifier);
  assert.ok(short.errors.password);

  const valid = validateAnalyticsLoginCredentials({
    identifier: 'admin@extrato.com.br',
    password: 'segredo-seguro',
  });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, {});
});

test('resolveAnalyticsAccess diferencia unauthenticated, forbidden e authorized', () => {
  assert.deepEqual(resolveAnalyticsAccess(null), { status: 'unauthenticated' });

  const studentRes = resolveAnalyticsAccess({
    userId: 'usr_1',
    email: 'aluno@extrato.com.br',
    displayName: 'Aluno',
    role: 'user',
  });
  assert.equal(studentRes.status, 'forbidden');

  const adminRes = resolveAnalyticsAccess(
    {
      userId: 'usr_admin',
      email: 'admin@extrato.com.br',
      displayName: 'Admin',
      role: 'admin',
    },
    { authToken: 'jwt_123', isSandbox: false }
  );
  assert.equal(adminRes.status, 'authorized');
  if (adminRes.status === 'authorized') {
    assert.equal(adminRes.session.userId, 'usr_admin');
    assert.equal(adminRes.session.authToken, 'jwt_123');
    assert.equal(adminRes.session.isSandbox, false);
  }
});

test('authenticateAnalyticsCredentials valida resposta admin, recusa role user e trata erro HTTP', async () => {
  const storage = createMemoryStorage();
  const authService = createSaaSAuthService({
    config: { supabaseUrl: 'https://exemplo.supabase.co', supabaseAnonKey: 'anon' },
    storage,
  });

  const okResult = await authenticateAnalyticsCredentials({
    identifier: 'admin@extrato.com.br',
    password: 'password123',
    config: { supabaseUrl: 'https://exemplo.supabase.co', supabaseAnonKey: 'anon' },
    authService,
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          access_token: 'tok_admin',
          user: {
            id: 'usr_admin_1',
            email: 'admin@extrato.com.br',
            app_metadata: { role: 'admin' },
          },
        }),
        { status: 200 }
      ),
  });

  assert.equal(okResult.ok, true);
  assert.equal(okResult.resolution.status, 'authorized');
  assert.equal(authService.getCachedProfile()?.role, 'admin');
  assert.equal(authService.getSession()?.accessToken, 'tok_admin');

  const forbiddenResult = await authenticateAnalyticsCredentials({
    identifier: 'aluno@extrato.com.br',
    password: 'password123',
    config: { supabaseUrl: 'https://exemplo.supabase.co', supabaseAnonKey: 'anon' },
    authService,
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          access_token: 'tok_user',
          user: {
            id: 'usr_std_1',
            email: 'aluno@extrato.com.br',
            app_metadata: { role: 'user' },
          },
        }),
        { status: 200 }
      ),
  });

  assert.equal(forbiddenResult.ok, false);
  assert.equal(forbiddenResult.resolution.status, 'forbidden');

  const httpErrorResult = await authenticateAnalyticsCredentials({
    identifier: 'admin@extrato.com.br',
    password: 'wrong',
    config: { supabaseUrl: 'https://exemplo.supabase.co', supabaseAnonKey: 'anon' },
    authService,
    fetchImpl: async () =>
      new Response(JSON.stringify({ error_description: 'Invalid login credentials' }), {
        status: 400,
      }),
  });

  assert.equal(httpErrorResult.ok, false);
  assert.equal(httpErrorResult.error, 'Invalid login credentials');
});

test('enterLocalAnalyticsSandbox e signOutAnalyticsPortal gerenciam sessao local', async () => {
  const storage = createMemoryStorage();
  const authService = createSaaSAuthService({
    config: { supabaseUrl: '', supabaseAnonKey: '' },
    storage,
  });

  const sandbox = enterLocalAnalyticsSandbox(authService);
  assert.equal(sandbox.status, 'authorized');
  if (sandbox.status === 'authorized') {
    assert.equal(sandbox.session.isSandbox, true);
  }
  assert.equal(authService.getCachedProfile()?.role, 'admin');

  await signOutAnalyticsPortal(authService);
  assert.equal(authService.getCachedProfile(), null);
  assert.equal(authService.getSession(), null);
});
