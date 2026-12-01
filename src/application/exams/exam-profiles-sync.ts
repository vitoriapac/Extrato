import type { AppState, ExamBlueprint, ExamProfile } from '../../core/types.js';
import { structuredCloneSafe } from '../../core/utils.js';
import { selectFocusExamId } from '../../domain/exams/exam-balance-policy.js';
import { EXAM_TAG_LABELS } from '../../domain/exams/exam-constants.js';
import { normalizeExamProfiles } from '../../state/strategic.js';
import { invalidateExamDerived } from './exam-scope-transition.js';

export function focusExamProfile(state: AppState): ExamProfile | null {
  return (state.examProfiles || []).find(p => p.id === state.examFocusId) ?? null;
}

/** A prova em foco lê os pesos do examBlueprint: a cópia no perfil só alcança o blueprint depois do sync. */
export function profilesWithLiveFocus(
  profiles: ExamProfile[] | undefined,
  focusId: string | null | undefined,
  focusSubjects: ExamProfile['subjects'] | undefined
): ExamProfile[] {
  return (profiles || []).map(p =>
    p.id === focusId && focusSubjects ? { ...p, subjects: focusSubjects } : p
  );
}

function blueprintFromProfile(profile: ExamProfile): ExamBlueprint {
  const {
    id,
    name: _n,
    interest: _i,
    status: _s,
    allContent,
    ...fields
  } = structuredCloneSafe(profile);
  return { ...fields, activeExamTags: allContent ? [] : [id] } as ExamBlueprint;
}

function applyFocusBlueprint(state: AppState, profile: ExamProfile): void {
  state.examBlueprint = blueprintFromProfile(profile);
  state.examDate = state.examBlueprint.examDate ?? '';
}

/**
 * Mantém `state.examBlueprint` como cópia da prova em foco. Sem perfis, não faz nada.
 * Nunca toca histórico nem o plano confirmado: só descarta os derivados da prova.
 */
export function syncExamProfiles(
  state: AppState,
  today: string
): { focusId: string | null; focusChanged: boolean } {
  const profiles = state.examProfiles;
  if (!Array.isArray(profiles) || !profiles.length) return { focusId: null, focusChanged: false };
  const previousId = state.examFocusId;
  const blueprint = state.examBlueprint;
  // 1. A amarra de examDate (state.examDate vence) e depois blueprint → perfil do foco anterior.
  if (blueprint) {
    if (!state.examDate && blueprint.examDate) state.examDate = blueprint.examDate;
    blueprint.examDate = state.examDate || null;
    const index = profiles.findIndex(p => p.id === previousId);
    if (index >= 0) {
      const { id, name, interest, status, allContent } = profiles[index];
      const { activeExamTags: _tags, ...fields } = structuredCloneSafe(blueprint);
      profiles[index] = {
        ...fields,
        id,
        name,
        interest,
        status,
        ...(allContent ? { allContent } : {}),
      };
    }
  }
  // 2. Status segue a data civil nos dois sentidos; arquivada nunca muda.
  for (const p of profiles) {
    const past = Boolean(p.examDate && p.examDate < today);
    if (p.status === 'ativa' && past) p.status = 'realizada';
    else if (p.status === 'realizada' && !past) p.status = 'ativa';
  }
  // 3. Novo foco.
  // Override some se a prova sumiu/foi arquivada ou se sobrou no máximo uma não arquivada.
  const open = profiles.filter(p => p.status !== 'arquivada');
  if (!open.some(p => p.id === state.examFocusOverride) || open.length < 2) {
    state.examFocusOverride = null;
  }
  // Sem prova ativa, a realizada mais recente segue em foco: mantém o fluxo pós-prova (gabarito, recurso).
  const focusId =
    state.examFocusOverride ??
    selectFocusExamId(profiles, today) ??
    profiles
      .filter(p => p.status === 'realizada')
      .sort((a, b) => (b.examDate ?? '').localeCompare(a.examDate ?? ''))[0]?.id ??
    null;
  const focusChanged = focusId !== previousId;
  if (focusChanged) {
    const focus = profiles.find(p => p.id === focusId);
    if (focus) applyFocusBlueprint(state, focus);
    else if (state.examBlueprint) {
      // 5. Nenhuma prova ativa nem realizada: fica o blueprint do último foco, sem data.
      state.examBlueprint.examDate = null;
      state.examDate = '';
    }
    state.examFocusId = focusId;
    invalidateExamDerived(state);
  }
  return { focusId, focusChanged };
}

export function upsertExamProfile(state: AppState, profile: ExamProfile, today: string): void {
  const next = structuredCloneSafe(profile);
  const index = state.examProfiles.findIndex(p => p.id === next.id);
  if (index >= 0) state.examProfiles[index] = next;
  else state.examProfiles.push(next);
  // O blueprint é a cópia viva do foco: sem isto o sync devolveria a versão antiga ao perfil.
  if (next.id === state.examFocusId) applyFocusBlueprint(state, next);
  syncExamProfiles(state, today);
  invalidateExamDerived(state);
}

/** Fixa o foco numa prova (id) ou volta ao automático (null). */
export function setExamFocusOverride(state: AppState, id: string | null, today: string): void {
  state.examFocusOverride = id;
  syncExamProfiles(state, today);
}

/** Remove só o perfil; assuntos, sessões e simulados ficam como estão. */
export function removeExamProfile(state: AppState, id: string, today: string): void {
  state.examProfiles = state.examProfiles.filter(p => p.id !== id);
  syncExamProfiles(state, today);
  invalidateExamDerived(state);
}

/**
 * Monta um perfil completo. Sem perfis, a primeira prova herda o blueprint já configurado
 * (principal, todo o conteúdo) para nada se perder; os campos preenchidos vencem o herdado.
 */
export function draftExamProfile(
  state: AppState,
  fields: Partial<ExamProfile> & Pick<ExamProfile, 'id' | 'name'>
): ExamProfile {
  const blueprint = state.examBlueprint;
  const seed =
    !state.examProfiles?.length &&
    Boolean(state.examDate || blueprint?.examDate || blueprint?.subjects?.length);
  let base: Record<string, unknown> = { interest: 'normal' };
  if (seed) {
    const { activeExamTags: _tags, ...inherited } = structuredCloneSafe(blueprint);
    base = {
      ...inherited,
      examDate: state.examDate || blueprint.examDate,
      interest: 'principal',
      allContent: true,
    };
  }
  // Campo vazio no formulário não apaga o que veio do blueprint.
  const filled = Object.fromEntries(
    Object.entries(fields).filter(([, v]) => v != null && v !== '' && v !== false)
  );
  return normalizeExamProfiles([{ ...base, ...filled }])[0];
}

/** Importação pelo catálogo: cada concurso vira um perfil com o id do catálogo, sem duplicar. */
export function ensureCatalogExamProfiles(state: AppState, tags: string[], today: string): void {
  if (!Array.isArray(state.examProfiles)) state.examProfiles = [];
  for (const tag of tags) {
    if (state.examProfiles.some(p => p.id === tag)) continue;
    const first = !state.examProfiles.length;
    // Prova do catálogo vale só para os tópicos marcados com a tag dela.
    const { allContent: _all, ...profile } = draftExamProfile(state, {
      id: tag,
      name: EXAM_TAG_LABELS[tag] ?? tag,
    });
    upsertExamProfile(state, { ...profile, interest: first ? 'principal' : 'normal' }, today);
  }
}
