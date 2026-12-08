import test from 'node:test';
import assert from 'node:assert/strict';
import { createErrorCardImageStore } from '../../src/storage/error-card-image-store.js';

test('createErrorCardImageStore salva, carrega e remove Blobs no provider isolado', async () => {
  const memory = new Map();
  const store = createErrorCardImageStore({
    get: async key => memory.get(key) ?? null,
    set: async (key, value) => {
      memory.set(key, value);
      return true;
    },
    remove: async key => {
      memory.delete(key);
      return true;
    },
  });

  const sample = new Blob(['img-bytes'], { type: 'image/webp' });
  assert.equal(await store.saveImage('eci_1', sample), true);
  const loaded = await store.loadImage('eci_1');
  assert.ok(loaded);
  assert.equal(loaded.size, sample.size);

  assert.equal(await store.deleteImage('eci_1'), true);
  assert.equal(await store.loadImage('eci_1'), null);
});

test('createErrorCardImageStore falha de forma segura quando IndexedDB está bloqueado', async () => {
  const brokenStore = createErrorCardImageStore({
    get: async () => {
      throw new Error('IndexedDB bloqueado');
    },
    set: async () => {
      throw new Error('QuotaExceededError');
    },
    remove: async () => {
      throw new Error('IndexedDB indisponível');
    },
  });

  const sample = new Blob(['x'], { type: 'image/png' });
  assert.equal(await brokenStore.saveImage('eci_fail', sample), false);
  assert.equal(await brokenStore.loadImage('eci_fail'), null);
  assert.equal(await brokenStore.deleteImage('eci_fail'), false);
});
