import test from 'node:test';
import assert from 'node:assert/strict';
import { keepScreenOn, setReviewBadge } from '../../src/ui/pwa-device.js';

const tick = () => new Promise(resolve => setTimeout(resolve, 0));
const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
function fakeNavigator(t, value) {
  Object.defineProperty(globalThis, 'navigator', { value, configurable: true, writable: true });
  t.after(() => original && Object.defineProperty(globalThis, 'navigator', original));
}

test('keepScreenOn pede a trava ao iniciar e solta ao parar, mesmo com pedido pendente', async t => {
  const events = [];
  fakeNavigator(t, {
    wakeLock: {
      request: async () => {
        events.push('request');
        return { release: async () => events.push('release'), addEventListener() {} };
      },
    },
  });
  keepScreenOn(true);
  await tick();
  keepScreenOn(false);
  await tick();
  assert.deepEqual(events, ['request', 'release']);

  // Parar antes de o navegador responder não deixa a tela presa acesa.
  events.length = 0;
  keepScreenOn(true);
  keepScreenOn(false);
  await tick();
  assert.deepEqual(events, ['request', 'release']);
});

test('setReviewBadge mostra o número e limpa no zero; sem suporte não faz nada', t => {
  const calls = [];
  fakeNavigator(t, {
    setAppBadge: async n => calls.push(['set', n]),
    clearAppBadge: async () => calls.push(['clear']),
  });
  setReviewBadge(3);
  setReviewBadge(0);
  assert.deepEqual(calls, [['set', 3], ['clear']]);
  fakeNavigator(t, {});
  assert.doesNotThrow(() => setReviewBadge(2));
});
