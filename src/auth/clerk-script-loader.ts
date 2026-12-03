import type { ClerkClient } from './saas-auth-service.js';

export type ClerkConstructor = new (publishableKey: string) => ClerkClient;

export interface ClerkScriptElementLike {
  src: string;
  async: boolean;
  crossOrigin: string | null;
  setAttribute: (name: string, value: string) => void;
  addEventListener: (event: string, listener: () => void) => void;
  removeEventListener?: (event: string, listener: () => void) => void;
  remove?: () => void;
}

export interface ClerkDocumentLike {
  head?: {
    appendChild: (node: any) => any;
  } | null;
  createElement: (tagName: string) => any;
  querySelector?: (selector: string) => any;
}

export interface ClerkWindowLike {
  Clerk?: ClerkClient | ClerkConstructor | null;
}

export interface LoadClerkScriptOptions {
  publishableKey: string;
  documentRef?: ClerkDocumentLike | null;
  windowRef?: ClerkWindowLike | null;
  timeoutMs?: number;
  majorVersion?: string;
}

const inflightByDocument = new WeakMap<object, Map<string, Promise<ClerkClient | null>>>();

function decodeBase64(encoded: string): string | null {
  try {
    if (typeof globalThis.atob === 'function') {
      return globalThis.atob(encoded);
    }
    const nodeBuffer = (
      globalThis as {
        Buffer?: { from: (value: string, encoding: string) => { toString: (enc: string) => string } };
      }
    ).Buffer;
    if (nodeBuffer) {
      return nodeBuffer.from(encoded, 'base64').toString('utf8');
    }
    return null;
  } catch {
    return null;
  }
}

export function clerkFrontendApiFromPublishableKey(key: string): string | null {
  if (typeof key !== 'string') return null;
  const trimmed = key.trim();
  const match = /^pk_(?:live|test)_([A-Za-z0-9+/=_-]+)$/.exec(trimmed);
  if (!match) return null;

  const base64Normalized = match[1].replace(/-/g, '+').replace(/_/g, '/');
  const decoded = decodeBase64(base64Normalized);
  if (!decoded) return null;

  const host = decoded.replace(/\$+$/, '').trim();
  if (!host || !host.includes('.') || /[\s/\\:?#]/.test(host)) {
    return null;
  }
  return host;
}

export function buildClerkScriptUrl(host: string, major = '5'): string {
  const cleanHost = host.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  return `https://${cleanHost}/npm/@clerk/clerk-js@${major}/dist/clerk.browser.js`;
}

function resolveClerkInstance(
  clerkGlobal: ClerkClient | ClerkConstructor | null | undefined,
  publishableKey: string
): ClerkClient | null {
  if (!clerkGlobal) return null;
  if (typeof clerkGlobal === 'function') {
    try {
      return new clerkGlobal(publishableKey);
    } catch {
      return null;
    }
  }
  if (typeof clerkGlobal === 'object') {
    return clerkGlobal;
  }
  return null;
}

export function loadClerkScript({
  publishableKey,
  documentRef = (typeof document !== 'undefined' ? document : null) as ClerkDocumentLike | null,
  windowRef = (typeof window !== 'undefined' ? window : null) as ClerkWindowLike | null,
  timeoutMs = 15000,
  majorVersion = '5',
}: LoadClerkScriptOptions): Promise<ClerkClient | null> {
  if (!publishableKey || !windowRef) {
    return Promise.resolve(null);
  }

  const existingInstance = resolveClerkInstance(windowRef.Clerk, publishableKey);
  if (existingInstance) {
    return Promise.resolve(existingInstance);
  }

  const host = clerkFrontendApiFromPublishableKey(publishableKey);
  if (!host || !documentRef?.head || typeof documentRef.createElement !== 'function') {
    return Promise.resolve(null);
  }

  let docPromises = inflightByDocument.get(documentRef);
  if (!docPromises) {
    docPromises = new Map<string, Promise<ClerkClient | null>>();
    inflightByDocument.set(documentRef, docPromises);
  }

  const cachedPromise = docPromises.get(publishableKey);
  if (cachedPromise) {
    return cachedPromise;
  }

  const existingScript = documentRef.querySelector?.('script[data-extrato-clerk]') as
    | ClerkScriptElementLike
    | null
    | undefined;
  if (existingScript) {
    // Reutiliza o elemento já anexado caso tenha vindo de outra instância no mesmo documento
    const fallbackPromise = new Promise<ClerkClient | null>(resolve => {
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const finish = (result: ClerkClient | null) => {
        if (settled) return;
        settled = true;
        if (timer !== undefined) clearTimeout(timer);
        if (!result) docPromises?.delete(publishableKey);
        resolve(result);
      };
      const onLoad = () => finish(resolveClerkInstance(windowRef.Clerk, publishableKey));
      const onError = () => finish(null);
      existingScript.addEventListener?.('load', onLoad);
      existingScript.addEventListener?.('error', onError);
      timer = setTimeout(() => finish(null), timeoutMs);
    });
    docPromises.set(publishableKey, fallbackPromise);
    return fallbackPromise;
  }

  const promise = new Promise<ClerkClient | null>(resolve => {
    const script = documentRef.createElement('script') as ClerkScriptElementLike;
    script.src = buildClerkScriptUrl(host, majorVersion);
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.setAttribute('data-clerk-publishable-key', publishableKey);
    script.setAttribute('data-extrato-clerk', '');

    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const cleanup = () => {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
      script.removeEventListener?.('load', onLoad);
      script.removeEventListener?.('error', onError);
    };

    const finish = (result: ClerkClient | null) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (!result) {
        docPromises?.delete(publishableKey);
        script.remove?.();
      }
      resolve(result);
    };

    const onLoad = () => {
      finish(resolveClerkInstance(windowRef.Clerk, publishableKey));
    };

    const onError = () => {
      finish(null);
    };

    script.addEventListener('load', onLoad);
    script.addEventListener('error', onError);
    timer = setTimeout(() => finish(null), timeoutMs);

    documentRef.head!.appendChild(script);
  });

  docPromises.set(publishableKey, promise);
  return promise;
}
