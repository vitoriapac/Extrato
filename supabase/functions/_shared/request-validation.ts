/** Validações puras de entrada das Edge Functions state-sync e abacatepay-checkout. */

export const MAX_STATE_BYTES = 5 * 1024 * 1024; // mesmo teto do CHECK em user_study_states
export const MAX_REQUEST_BYTES = MAX_STATE_BYTES + 16 * 1024; // estado + envelope JSON
export const MAX_CHECKOUT_BODY_BYTES = 8 * 1024;
export const MAX_FLASHCARD_IMAGE_BYTES = 262_144; // 256 KB
export const ALLOWED_FLASHCARD_IMAGE_MIMES = new Set([
  'image/webp',
  'image/jpeg',
  'image/png',
  'application/octet-stream',
]);

export function parseMediaRouteImageId(pathname: string): string | null {
  const match = String(pathname || '').match(/\/media\/(eci_[a-z0-9_]{4,48})$/i);
  return match ? match[1] : null;
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_DEPTH = 64;

function hasForbiddenKey(value: unknown, depth = 0): boolean {
  if (depth > MAX_DEPTH) return true; // profundidade absurda é tratada como inválida
  if (Array.isArray(value)) return value.some(v => hasForbiddenKey(v, depth + 1));
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (FORBIDDEN_KEYS.has(k) || hasForbiddenKey(v, depth + 1)) return true;
    }
  }
  return false;
}

export type PushInput = {
  stateJson: Record<string, unknown>;
  schemaVersion: number;
  clientUpdatedAt: string;
  /** Versão do servidor sobre a qual o cliente editou; null = cliente não informou. */
  baseServerUpdatedAt: string | null;
  /** O aluno confirmou trocar a nuvem por um estado bem menor. */
  confirmReplace: boolean;
};

export type StateSummary = { subjects: number; topics: number; sessions: number; questions: number };

/** Contagens de um estado do app; null quando cifrado ou sem forma de estado. */
export function summarizeState(state: unknown): StateSummary | null {
  if (!state || typeof state !== 'object' || (state as { encrypted?: unknown }).encrypted) return null;
  const data = state as Record<string, unknown>;
  const list = (key: string) => (Array.isArray(data[key]) ? (data[key] as unknown[]) : []);
  const subjects = list('subjects');
  const topics = subjects.reduce<number>((sum, subject) => {
    const items = (subject as { topics?: unknown })?.topics;
    return sum + (Array.isArray(items) ? items.length : 0);
  }, 0);
  const questions = list('questoes').reduce<number>((sum, item) => {
    const total = Number((item as { resolved?: unknown })?.resolved);
    return sum + (Number.isFinite(total) && total > 0 ? total : 0);
  }, 0);
  return { subjects: subjects.length, topics, sessions: list('studySessions').length, questions };
}

/**
 * Envio que apagaria boa parte da nuvem (sem disciplinas, ou menos da metade dos tópicos):
 * devolve os dois resumos para o aluno confirmar. Foi assim que um aparelho vazio apagou um plano.
 */
export function replacementRiskFromSummary(
  remote: StateSummary | null | undefined,
  incoming: unknown
): { remote: StateSummary; local: StateSummary } | null {
  const local = summarizeState(incoming);
  if (!remote || !local || remote.subjects === 0) return null;
  if (local.subjects === 0 || local.topics * 2 < remote.topics) return { remote, local };
  return null;
}

export function replacementRisk(
  existing: unknown,
  incoming: unknown
): { remote: StateSummary; local: StateSummary } | null {
  return replacementRiskFromSummary(summarizeState(existing), incoming);
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/;

/** Valida o corpo do POST /push. Retorna os campos normalizados ou a mensagem de erro. */
export function parsePushBody(body: unknown, now = new Date()): PushInput | { error: string } {
  const b = body as Record<string, unknown> | null;
  const state = b?.stateJson;
  if (!state || typeof state !== 'object' || Array.isArray(state)) return { error: 'Payload inválido.' };
  if (hasForbiddenKey(state)) return { error: 'Payload inválido.' };

  const schemaVersion = b!.schemaVersion ?? (state as Record<string, unknown>).schemaVersion ?? 1;
  if (!Number.isInteger(schemaVersion) || (schemaVersion as number) < 1 || (schemaVersion as number) > 1000) {
    return { error: 'Payload inválido.' };
  }

  let clientUpdatedAt = now.toISOString();
  if (b!.clientUpdatedAt != null) {
    const raw = b!.clientUpdatedAt;
    const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/;
    if (typeof raw !== 'string' || !iso.test(raw) || Number.isNaN(Date.parse(raw))) {
      return { error: 'Payload inválido.' };
    }
    clientUpdatedAt = new Date(raw).toISOString();
  }
  let baseServerUpdatedAt: string | null = null;
  if (b!.baseServerUpdatedAt != null) {
    const raw = b!.baseServerUpdatedAt;
    if (typeof raw !== 'string' || !ISO_DATE.test(raw) || Number.isNaN(Date.parse(raw))) {
      return { error: 'Payload inválido.' };
    }
    baseServerUpdatedAt = raw; // string original: preserva os microssegundos para a comparação no banco
  }
  return {
    stateJson: state as Record<string, unknown>,
    schemaVersion: schemaVersion as number,
    clientUpdatedAt,
    baseServerUpdatedAt,
    confirmReplace: b!.confirmReplace === true,
  };
}
