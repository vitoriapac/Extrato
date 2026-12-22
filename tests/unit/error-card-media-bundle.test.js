import test from 'node:test';
import assert from 'node:assert/strict';
import { createErrorFlashcard } from '../../src/domain/notebook/error-notebook-engine.js';
import {
  extractMediaBundleFromParsedBackup,
  MEDIA_BUNDLE_KEY,
  restoreMediaBundleToImageStore,
  serializeBackupWithMedia,
} from '../../src/storage/error-card-media-bundle.js';
import { createErrorCardImageStore } from '../../src/storage/error-card-image-store.js';
import { createErrorCardImageSyncService } from '../../src/storage/error-card-image-sync.js';
import { parseMediaRouteImageId } from '../../supabase/functions/_shared/request-validation.ts';

function makeMemoryStore() {
  const map = new Map();
  return {
    map,
    store: createErrorCardImageStore({
      get: async k => map.get(k) ?? null,
      set: async (k, v) => {
        map.set(k, v);
        return true;
      },
      remove: async k => {
        map.delete(k);
        return true;
      },
    }),
  };
}

test('serializeBackupWithMedia e restoreMediaBundleToImageStore preservam prints entre backups', async () => {
  const { store } = makeMemoryStore();
  const sampleBlob = new Blob([new Uint8Array([1, 2, 3, 4, 5])], { type: 'image/webp' });
  await store.saveImage('eci_test_1', sampleBlob);

  const card = createErrorFlashcard({
    id: 'c1',
    subjectId: 's1',
    topicId: 't1',
    statementSummary: 'Questão com print',
    correctConcept: 'Conceito',
    imageId: 'eci_test_1',
    todayDate: '2026-12-16',
  });

  const state = /** @type {any} */ ({ schemaVersion: 41, subjects: [], errorFlashcards: [card] });
  const json = await serializeBackupWithMedia(state, store);
  const parsed = JSON.parse(json);

  assert.ok(parsed[MEDIA_BUNDLE_KEY]);
  assert.equal(parsed[MEDIA_BUNDLE_KEY].eci_test_1.mime, 'image/webp');

  const extracted = extractMediaBundleFromParsedBackup(parsed);
  assert.equal(extracted.size, 1);

  const { store: targetStore } = makeMemoryStore();
  const count = await restoreMediaBundleToImageStore(extracted, targetStore);
  assert.equal(count, 1);
  const loaded = await targetStore.loadImage('eci_test_1');
  assert.ok(loaded);
  assert.equal(loaded.size, 5);
});

test('extractMediaBundleFromParsedBackup ignora entradas com ID inválido ou MIME proibido', () => {
  const extracted = extractMediaBundleFromParsedBackup({
    [MEDIA_BUNDLE_KEY]: {
      '../evil': { mime: 'image/webp', base64: 'AQID' },
      eci_ok: { mime: 'text/html', base64: 'AQID' },
    },
  });
  assert.equal(extracted.size, 0);
});

test('error-card-image-sync faz cache local no download remoto e upload assíncrono no save', async () => {
  const { store } = makeMemoryStore();
  const remoteStorage = new Map();
  const syncedPaths = [];

  const sync = createErrorCardImageSyncService({
    imageStore: store,
    onCloudPathSynced: (imageId, cloudPath) => {
      syncedPaths.push({ imageId, cloudPath });
    },
  });

  sync.setProvider({
    uploadMedia: async (imageId, blob) => {
      remoteStorage.set(imageId, blob);
      return { success: true, cloudPath: `u1/${imageId}` };
    },
    downloadMedia: async imageId => remoteStorage.get(imageId) ?? null,
    deleteMedia: async imageId => {
      remoteStorage.delete(imageId);
      return true;
    },
  });

  const blob = new Blob([new Uint8Array([9, 8, 7])], { type: 'image/webp' });
  const saved = await sync.saveImage('eci_cloud_1', blob);
  assert.equal(saved.savedLocally, true);

  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(remoteStorage.has('eci_cloud_1'), true);
  assert.deepEqual(syncedPaths, [{ imageId: 'eci_cloud_1', cloudPath: 'u1/eci_cloud_1' }]);

  // Simula outro dispositivo com store local vazio baixando da nuvem e cacheando
  const { store: device2Store } = makeMemoryStore();
  const device2Sync = createErrorCardImageSyncService({ imageStore: device2Store });
  device2Sync.setProvider({
    uploadMedia: async () => ({ success: false }),
    downloadMedia: async imageId => remoteStorage.get(imageId) ?? null,
    deleteMedia: async () => false,
  });

  const downloaded = await device2Sync.loadImage('eci_cloud_1');
  assert.ok(downloaded);
  assert.equal(downloaded.size, 3);
  assert.ok(await device2Store.loadImage('eci_cloud_1'));
});

test('parseMediaRouteImageId aceita apenas IDs válidos e rejeita path traversal', () => {
  assert.equal(parseMediaRouteImageId('/v1/state/media/eci_abc123_xyz'), 'eci_abc123_xyz');
  assert.equal(parseMediaRouteImageId('/state-sync/media/eci_1234'), 'eci_1234');
  assert.equal(parseMediaRouteImageId('/v1/state/media/../secret'), null);
  assert.equal(parseMediaRouteImageId('/v1/state/push'), null);
});

test('syncPendingCards notifica em lote via onCloudPathsBatchSynced uma única vez', async () => {
  const { store } = makeMemoryStore();
  const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/webp' });
  await store.saveImage('eci_batch_1', blob);
  await store.saveImage('eci_batch_2', blob);

  const batches = [];
  const perItem = [];
  const sync = createErrorCardImageSyncService({
    imageStore: store,
    onCloudPathsBatchSynced: items => batches.push(items),
    onCloudPathSynced: (imageId, cloudPath) => perItem.push({ imageId, cloudPath }),
  });
  sync.setProvider({
    uploadMedia: async imageId => ({ success: true, cloudPath: `u1/${imageId}` }),
    downloadMedia: async () => null,
    deleteMedia: async () => true,
  });

  const cards = [
    createErrorFlashcard({
      id: 'cb1',
      subjectId: 's1',
      topicId: 't1',
      statementSummary: 'Card 1',
      correctConcept: 'C1',
      imageId: 'eci_batch_1',
      todayDate: '2026-12-22',
    }),
    createErrorFlashcard({
      id: 'cb2',
      subjectId: 's1',
      topicId: 't1',
      statementSummary: 'Card 2',
      correctConcept: 'C2',
      imageId: 'eci_batch_2',
      todayDate: '2026-12-22',
    }),
  ];

  const synced = await sync.syncPendingCards(cards);
  assert.equal(synced, 2);
  assert.equal(batches.length, 1);
  assert.equal(perItem.length, 0);
  assert.deepEqual(batches[0].map(entry => entry.imageId).sort(), ['eci_batch_1', 'eci_batch_2']);
});
