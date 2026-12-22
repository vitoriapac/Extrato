import type { ErrorFlashcard } from '../core/types.js';
import type { CloudMediaUploadResult, CloudSaaSProvider } from './cloud-saas-provider.js';
import type { ErrorCardImageStore } from './error-card-image-store.js';

export type CloudMediaProvider = Pick<
  CloudSaaSProvider,
  'uploadMedia' | 'downloadMedia' | 'deleteMedia'
> & {
  pruneMedia?: CloudSaaSProvider['pruneMedia'];
};

export interface ErrorCardImageSyncOptions {
  imageStore: ErrorCardImageStore;
  document?: Pick<Document, 'addEventListener'> | null;
  providerEventName?: string;
  onCloudPathSynced?: (imageId: string, cloudPath: string, sha256: string | null) => void;
}

async function computeBlobSha256(blob: Blob): Promise<string | null> {
  try {
    if (typeof crypto === 'undefined' || !crypto.subtle || typeof blob.arrayBuffer !== 'function') {
      return null;
    }
    const buffer = await blob.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return null;
  }
}

export function createErrorCardImageSyncService(options: ErrorCardImageSyncOptions) {
  const {
    imageStore,
    document: doc,
    providerEventName = 'extrato:cloud-provider',
    onCloudPathSynced,
  } = options;

  let activeProvider: CloudMediaProvider | null = null;
  const inFlightUploads = new Set<string>();
  const inFlightDownloads = new Map<string, Promise<Blob | null>>();

  if (doc && typeof doc.addEventListener === 'function') {
    doc.addEventListener(providerEventName, (event: Event) => {
      const next =
        (event as CustomEvent<{ provider?: CloudMediaProvider | null }>).detail?.provider ?? null;
      activeProvider = next;
    });
  }

  function setProvider(provider: CloudMediaProvider | null): void {
    activeProvider = provider;
  }

  async function uploadInBackground(imageId: string, blob: Blob): Promise<CloudMediaUploadResult> {
    if (!activeProvider || !imageId || !blob || inFlightUploads.has(imageId)) {
      return { success: false };
    }
    inFlightUploads.add(imageId);
    try {
      const [sha256, res] = await Promise.all([
        computeBlobSha256(blob),
        activeProvider.uploadMedia(imageId, blob),
      ]);
      if (res.success && res.cloudPath) {
        onCloudPathSynced?.(imageId, res.cloudPath, sha256);
      }
      return res;
    } finally {
      inFlightUploads.delete(imageId);
    }
  }

  async function saveImage(
    imageId: string,
    blob: Blob
  ): Promise<{ savedLocally: boolean; sha256: string | null }> {
    const savedLocally = await imageStore.saveImage(imageId, blob);
    if (!savedLocally) return { savedLocally: false, sha256: null };
    const sha256 = await computeBlobSha256(blob);
    if (activeProvider) {
      void uploadInBackground(imageId, blob);
    }
    return { savedLocally: true, sha256 };
  }

  async function loadImage(imageId: string): Promise<Blob | null> {
    if (!imageId) return null;
    const local = await imageStore.loadImage(imageId);
    if (local) return local;
    if (!activeProvider) return null;

    const existingPromise = inFlightDownloads.get(imageId);
    if (existingPromise) return existingPromise;

    const downloadPromise = activeProvider
      .downloadMedia(imageId)
      .then(async remoteBlob => {
        if (!remoteBlob) return null;
        await imageStore.saveImage(imageId, remoteBlob);
        return remoteBlob;
      })
      .catch(() => null)
      .finally(() => {
        inFlightDownloads.delete(imageId);
      });

    inFlightDownloads.set(imageId, downloadPromise);
    return downloadPromise;
  }

  async function deleteImage(imageId: string): Promise<boolean> {
    if (!imageId) return false;
    const ok = await imageStore.deleteImage(imageId);
    if (activeProvider) {
      void activeProvider.deleteMedia(imageId).catch(() => undefined);
    }
    return ok;
  }

  async function syncPendingCards(cards: readonly ErrorFlashcard[] = []): Promise<number> {
    if (!activeProvider) return 0;
    const pending = cards.filter(card => card.imageId && !card.imageCloudPath);
    if (pending.length === 0) return 0;

    let uploaded = 0;
    const CONCURRENCY = 2;
    for (let i = 0; i < pending.length; i += CONCURRENCY) {
      const batch = pending.slice(i, i + CONCURRENCY);
      const results = await Promise.all(
        batch.map(async card => {
          const imageId = card.imageId!;
          const blob = await imageStore.loadImage(imageId);
          if (!blob) return false;
          const res = await uploadInBackground(imageId, blob);
          return res.success;
        })
      );
      uploaded += results.filter(Boolean).length;
    }
    return uploaded;
  }

  async function pruneOrphanedImages(cards: readonly ErrorFlashcard[] = []): Promise<number> {
    if (!activeProvider?.pruneMedia) return 0;
    const activeIds = cards
      .map(card => card.imageId)
      .filter((id): id is string => typeof id === 'string' && id.length > 0);
    const removed = await activeProvider.pruneMedia(activeIds);
    return typeof removed === 'number' ? removed : 0;
  }

  return {
    setProvider,
    saveImage,
    loadImage,
    deleteImage,
    syncPendingCards,
    pruneOrphanedImages,
  };
}
