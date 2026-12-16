/**
 * Passagem do ciclo do gerador público (/ferramentas/ciclo-de-estudos) para o app.
 * O gerador grava no localStorage (mesma origem) e abre /app?ciclo_gerador=1; o app lê,
 * apaga e mostra como prévia na Central do Ciclo. Nada é salvo antes da confirmação.
 */

import type { StudyCycleBlock } from '../planning/study-cycle-engine.js';

export const CYCLE_HANDOFF_STORAGE_KEY = 'extrato:ferramentas:ciclo';
export const CYCLE_HANDOFF_PARAM = 'ciclo_gerador';
/** Prefixo de id de disciplina que só existe na prévia; vira disciplina real ao confirmar. */
export const PENDING_SUBJECT_PREFIX = 'pending-subject:';

export function pendingSubjectId(index: number): string {
  return `${PENDING_SUBJECT_PREFIX}${index}`;
}

const TTL_MS = 24 * 60 * 60 * 1000;
const MAX_BLOCKS = 200;
const MAX_NAME_LENGTH = 80;

export interface CycleHandoff {
  v: 1;
  createdAt: number;
  blockMinutes: number;
  sequence: string[];
  /** Duração de cada bloco quando ela varia (ciclo compartilhado por link). */
  minutes?: number[];
  /** 'link' quando veio de um ciclo compartilhado por outra pessoa. */
  origin?: 'link';
}

/** Ciclo compartilhado: ?ciclo_link=<base64url de { v, s: nomes, d: minutos }>. */
export const SHARED_CYCLE_PARAM = 'ciclo_link';

const isBlockMinutes = (value: number) => Number.isInteger(value) && value >= 15 && value <= 120;

function toBase64Url(text: string): string {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(encoded: string): string | null {
  try {
    const binary = atob(encoded.replace(/-/g, '+').replace(/_/g, '/'));
    return new TextDecoder('utf-8', { fatal: true }).decode(
      Uint8Array.from(binary, char => char.charCodeAt(0))
    );
  } catch {
    return null;
  }
}

/** Só nomes de disciplina e minutos dos blocos ativos, na ordem: nada de histórico ou ids. */
export function encodeSharedCycle(
  blocks: ReadonlyArray<
    Pick<StudyCycleBlock, 'subjectName' | 'durationMinutes' | 'order' | 'enabled'>
  >
): string | null {
  const active = blocks
    .filter(block => block.enabled !== false && block.subjectName?.trim())
    .sort((a, b) => a.order - b.order)
    .slice(0, MAX_BLOCKS);
  if (active.length === 0) return null;
  return toBase64Url(
    JSON.stringify({
      v: 1,
      s: active.map(block => block.subjectName.trim().slice(0, MAX_NAME_LENGTH)),
      d: active.map(block => Math.round(block.durationMinutes)),
    })
  );
}

/** Lê o parâmetro do link (dado não confiável) e devolve a prévia, sem prazo de validade. */
export function parseSharedCycle(
  encoded: string | null | undefined,
  nowMs: number
): CycleHandoff | null {
  if (!encoded || encoded.length > 20_000) return null;
  const json = fromBase64Url(encoded);
  if (!json) return null;
  let data: any;
  try {
    data = JSON.parse(json);
  } catch {
    return null;
  }
  if (!data || data.v !== 1 || !Array.isArray(data.d)) return null;
  const minutes = data.d.map((value: unknown) => Number(value));
  if (!minutes.every(isBlockMinutes)) return null;
  const base = parseCycleHandoff(
    JSON.stringify({ v: 1, createdAt: nowMs, blockMinutes: minutes[0], sequence: data.s }),
    nowMs
  );
  if (!base || minutes.length !== base.sequence.length) return null;
  return { ...base, minutes, origin: 'link' };
}

export function serializeCycleHandoff(
  blockMinutes: number,
  sequence: readonly string[],
  nowMs: number
): string {
  const payload: CycleHandoff = { v: 1, createdAt: nowMs, blockMinutes, sequence: [...sequence] };
  return JSON.stringify(payload);
}

/** Valida o que veio do localStorage (dado não confiável): tipo, tamanho e validade de 24 h. */
export function parseCycleHandoff(
  raw: string | null | undefined,
  nowMs: number
): CycleHandoff | null {
  if (!raw) return null;
  let data: any;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || data.v !== 1) return null;
  const createdAt = Number(data.createdAt);
  if (!Number.isFinite(createdAt) || nowMs - createdAt > TTL_MS || createdAt - nowMs > TTL_MS) {
    return null;
  }
  const blockMinutes = Math.round(Number(data.blockMinutes));
  if (!Number.isFinite(blockMinutes) || blockMinutes < 15 || blockMinutes > 120) return null;
  if (
    !Array.isArray(data.sequence) ||
    data.sequence.length === 0 ||
    data.sequence.length > MAX_BLOCKS
  ) {
    return null;
  }
  const sequence = data.sequence.map((name: unknown) =>
    typeof name === 'string' ? name.trim().slice(0, MAX_NAME_LENGTH) : ''
  );
  if (sequence.some((name: string) => !name)) return null;
  return { v: 1, createdAt, blockMinutes, sequence };
}

const normalizeName = (name: string): string =>
  name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Converte a sequência do gerador em blocos do ciclo. Nomes iguais (sem acento e caixa) a uma
 * disciplina ativa usam o id dela; os demais recebem id provisório e entram em newSubjectNames.
 */
export function buildHandoffBlocks(
  handoff: CycleHandoff,
  subjects: ReadonlyArray<{ id: string; name: string }>
): { blocks: StudyCycleBlock[]; newSubjectNames: string[] } {
  const byName = new Map(subjects.map(subject => [normalizeName(subject.name), subject]));
  const newSubjectNames: string[] = [];
  const pendingIdByName = new Map<string, string>();

  const blocks = handoff.sequence.map((name, index) => {
    const key = normalizeName(name);
    const existing = byName.get(key);
    let subjectId = existing?.id;
    if (!subjectId) {
      subjectId = pendingIdByName.get(key);
      if (!subjectId) {
        subjectId = pendingSubjectId(newSubjectNames.length);
        pendingIdByName.set(key, subjectId);
        newSubjectNames.push(name);
      }
    }
    return {
      id: `block-tool-${index + 1}`,
      subjectId,
      subjectName: existing?.name || name,
      durationMinutes: handoff.minutes?.[index] ?? handoff.blockMinutes,
      order: index + 1,
      preferredActivity: 'study' as const,
      enabled: true,
    };
  });

  return { blocks, newSubjectNames };
}
