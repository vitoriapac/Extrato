/**
 * Persistência local do código de indicação capturado na URL (?ref=...).
 */

import { normalizeReferralCode } from '../../domain/billing/referral.js';
import { extractReferralCodeFromSearch } from '../../domain/billing/referral.js';

export const REFERRAL_STORAGE_KEY = 'extrato_referral_code_v1';

export function saveCapturedReferralCode(code: string, storage?: Storage | null): boolean {
  const normalized = normalizeReferralCode(code);
  if (!normalized) return false;
  try {
    const s = storage ?? (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
    if (!s) return false;
    s.setItem(REFERRAL_STORAGE_KEY, normalized);
    return true;
  } catch {
    return false;
  }
}

export function loadCapturedReferralCode(storage?: Storage | null): string | null {
  try {
    const s = storage ?? (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
    if (!s) return null;
    return normalizeReferralCode(s.getItem(REFERRAL_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function clearCapturedReferralCode(storage?: Storage | null): void {
  try {
    const s = storage ?? (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
    if (!s) return;
    s.removeItem(REFERRAL_STORAGE_KEY);
  } catch {
    // Falha silenciosa em modo privado restrito
  }
}

export function captureReferralCodeFromLocation(
  search: string | null | undefined,
  storage?: Storage | null
): string | null {
  const fromUrl = extractReferralCodeFromSearch(search);
  if (fromUrl) {
    saveCapturedReferralCode(fromUrl, storage);
    return fromUrl;
  }
  return loadCapturedReferralCode(storage);
}
