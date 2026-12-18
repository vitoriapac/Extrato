import type { AppState } from '../core/types.js';
import { isSafeId } from '../core/utils.js';
import type { ErrorCardImageStore } from './error-card-image-store.js';

export const MEDIA_BUNDLE_KEY = '_errorFlashcardMedia';
export const MAX_SINGLE_MEDIA_BYTES = 262_144;
export const MAX_TOTAL_MEDIA_BUNDLE_BYTES = 6 * 1024 * 1024;
export const ALLOWED_MEDIA_MIMES = new Set(['image/webp', 'image/jpeg', 'image/png']);

export interface SerializedMediaEntry {
  mime: string;
  base64: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array | null {
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function blobToUint8Array(blob: Blob): Promise<Uint8Array | null> {
  try {
    if (typeof blob.arrayBuffer === 'function') {
      return new Uint8Array(await blob.arrayBuffer());
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Serializa o estado do backup incluindo as imagens do Caderno de Erros em `_errorFlashcardMedia`
 * (fora de `AppState`, respeitando limites de segurança de tamanho e tipo MIME).
 */
export async function serializeBackupWithMedia(
  state: AppState,
  imageStore: Pick<ErrorCardImageStore, 'loadImage'>,
  serializeBase: (candidate: unknown) => string = v => JSON.stringify(v, null, 2)
): Promise<string> {
  const cards = Array.isArray(state?.errorFlashcards) ? state.errorFlashcards : [];
  const uniqueIds = Array.from(
    new Set(cards.map(c => c?.imageId).filter((id): id is string => Boolean(id && isSafeId(id))))
  );

  if (uniqueIds.length === 0) {
    return serializeBase(state);
  }

  const bundle: Record<string, SerializedMediaEntry> = {};
  let totalBytes = 0;

  for (const imageId of uniqueIds) {
    const blob = await imageStore.loadImage(imageId);
    if (!blob || blob.size <= 0 || blob.size > MAX_SINGLE_MEDIA_BYTES) continue;
    const mime = ALLOWED_MEDIA_MIMES.has(blob.type) ? blob.type : 'image/webp';
    const bytes = await blobToUint8Array(blob);
    if (!bytes || bytes.byteLength === 0 || bytes.byteLength > MAX_SINGLE_MEDIA_BYTES) continue;
    if (totalBytes + bytes.byteLength > MAX_TOTAL_MEDIA_BUNDLE_BYTES) break;
    totalBytes += bytes.byteLength;
    bundle[imageId] = {
      mime,
      base64: bytesToBase64(bytes),
    };
  }

  if (Object.keys(bundle).length === 0) {
    return serializeBase(state);
  }

  return serializeBase({
    ...state,
    [MEDIA_BUNDLE_KEY]: bundle,
  });
}

/**
 * Extrai e valida Blobs de mídia embutidos num backup JSON parseado.
 */
export function extractMediaBundleFromParsedBackup(parsed: unknown): Map<string, Blob> {
  const out = new Map<string, Blob>();
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return out;
  const rawBundle = (parsed as Record<string, unknown>)[MEDIA_BUNDLE_KEY];
  if (!rawBundle || typeof rawBundle !== 'object' || Array.isArray(rawBundle)) return out;

  let totalBytes = 0;
  for (const [imageId, entry] of Object.entries(rawBundle as Record<string, unknown>)) {
    if (!isSafeId(imageId) || !entry || typeof entry !== 'object') continue;
    const { mime, base64 } = entry as Partial<SerializedMediaEntry>;
    if (typeof mime !== 'string' || !ALLOWED_MEDIA_MIMES.has(mime)) continue;
    if (typeof base64 !== 'string' || base64.length === 0 || base64.length > 400_000) continue;
    const bytes = base64ToBytes(base64);
    if (!bytes || bytes.byteLength === 0 || bytes.byteLength > MAX_SINGLE_MEDIA_BYTES) continue;
    if (totalBytes + bytes.byteLength > MAX_TOTAL_MEDIA_BUNDLE_BYTES) break;
    totalBytes += bytes.byteLength;
    out.set(imageId, new Blob([bytes as BlobPart], { type: mime }));
  }

  return out;
}

export async function restoreMediaBundleToImageStore(
  bundle: ReadonlyMap<string, Blob>,
  imageStore: Pick<ErrorCardImageStore, 'saveImage'>
): Promise<number> {
  let restored = 0;
  for (const [imageId, blob] of bundle.entries()) {
    const ok = await imageStore.saveImage(imageId, blob);
    if (ok) restored += 1;
  }
  return restored;
}
