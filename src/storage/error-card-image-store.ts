import { createIndexedDbProvider, type IndexedDbProvider } from './indexed-db-provider.js';

export const ERROR_IMAGES_DB_NAME = 'extrato-error-images-db';
export const ERROR_IMAGES_DB_VERSION = 1;
export const ERROR_IMAGES_STORE_NAME = 'images';
export const DEFAULT_MAX_IMAGE_WIDTH = 1100;
export const DEFAULT_MAX_IMAGE_BYTES = 180_000;

export interface ErrorCardImageStore {
  saveImage: (imageId: string, blob: Blob) => Promise<boolean>;
  loadImage: (imageId: string) => Promise<Blob | null>;
  deleteImage: (imageId: string) => Promise<boolean>;
}

export interface CompressedImageResult {
  blob: Blob;
  width: number;
  height: number;
}

/**
 * Cria o repositório isolado para imagens do Caderno de Erros no IndexedDB.
 * Falhas de permissão ou cota retornam `false`/`null` sem interromper o uso do app.
 */
export function createErrorCardImageStore(
  provider: IndexedDbProvider = createIndexedDbProvider({
    dbName: ERROR_IMAGES_DB_NAME,
    dbVersion: ERROR_IMAGES_DB_VERSION,
    storeName: ERROR_IMAGES_STORE_NAME,
  })
): ErrorCardImageStore {
  return {
    async saveImage(imageId: string, blob: Blob): Promise<boolean> {
      if (!imageId || !blob) return false;
      try {
        await provider.set(imageId, blob);
        return true;
      } catch {
        return false;
      }
    },
    async loadImage(imageId: string): Promise<Blob | null> {
      if (!imageId) return null;
      try {
        const result = await provider.get(imageId);
        return result instanceof Blob || (result && typeof (result as Blob).size === 'number')
          ? (result as Blob)
          : null;
      } catch {
        return null;
      }
    },
    async deleteImage(imageId: string): Promise<boolean> {
      if (!imageId) return false;
      try {
        await provider.remove(imageId);
        return true;
      } catch {
        return false;
      }
    },
  };
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise(resolve => {
    if (typeof canvas.toBlob !== 'function') {
      resolve(null);
      return;
    }
    canvas.toBlob(blob => resolve(blob), mimeType, quality);
  });
}

function loadBitmapFromBlob(file: Blob): Promise<{
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}> {
  return new Promise((resolve, reject) => {
    if (typeof URL === 'undefined' || typeof Image === 'undefined') {
      reject(new Error('Canvas/Image API indisponível'));
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || 640,
        height: img.naturalHeight || 360,
        draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
        cleanup: () => URL.revokeObjectURL(url),
      });
    };
    img.onerror = err => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

/**
 * Redimensiona e comprime uma imagem no cliente (WebP com fallback para JPEG) até <= maxBytes.
 */
export async function compressQuestionImage(
  file: Blob,
  options: { maxWidth?: number; maxBytes?: number } = {}
): Promise<CompressedImageResult | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
  const maxWidth = options.maxWidth ?? DEFAULT_MAX_IMAGE_WIDTH;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_IMAGE_BYTES;
  let source: Awaited<ReturnType<typeof loadBitmapFromBlob>> | null = null;
  try {
    source = await loadBitmapFromBlob(file);
    let scale = Math.min(1, maxWidth / Math.max(1, source.width));
    let quality = 0.84;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    let bestBlob: Blob | null = null;
    let bestWidth = Math.max(1, Math.round(source.width * scale));
    let bestHeight = Math.max(1, Math.round(source.height * scale));

    for (let attempt = 0; attempt < 8; attempt++) {
      bestWidth = Math.max(1, Math.round(source.width * scale));
      bestHeight = Math.max(1, Math.round(source.height * scale));
      canvas.width = bestWidth;
      canvas.height = bestHeight;
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, bestWidth, bestHeight);
      source.draw(ctx, bestWidth, bestHeight);

      let candidate = await canvasToBlob(canvas, 'image/webp', quality);
      if (!candidate || candidate.type !== 'image/webp') {
        candidate = await canvasToBlob(canvas, 'image/jpeg', quality);
      }
      if (!candidate) break;
      bestBlob = candidate;
      if (candidate.size <= maxBytes) break;
      if (quality > 0.52) quality -= 0.12;
      else scale *= 0.8;
    }

    if (!bestBlob) return null;
    return { blob: bestBlob, width: bestWidth, height: bestHeight };
  } catch {
    return null;
  } finally {
    source?.cleanup();
  }
}

export function createErrorCardImageId(): string {
  return `eci_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
