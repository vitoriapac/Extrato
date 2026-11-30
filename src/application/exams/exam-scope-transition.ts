import { normalizeExamTags } from '../../domain/exams/exam-scope.js';
const DERIVED_FIELDS = Object.freeze([
  'diagnosis',
  'forecast',
  'weeklyFocus',
  'readiness',
  'masteryMatrix',
  'pdfPreview',
]);
export function setActiveExamTags(
  state: Record<string, any>,
  tags: string[] = [],
  { configuredAt = null }: any = {}
) {
  if (!state?.examBlueprint) throw new TypeError('Estado da prova inválido.');
  const next = normalizeExamTags(tags),
    changed =
      JSON.stringify(next) !==
      JSON.stringify(normalizeExamTags(state.examBlueprint.activeExamTags));
  if (!changed) return false;
  state.examBlueprint.activeExamTags = next;
  if (configuredAt) state.examBlueprint.configuredAt = configuredAt;
  invalidateExamDerived(state);
  return true;
}
/** Descarta os caches derivados da prova; histórico e plano confirmado ficam intactos. */
export function invalidateExamDerived(state: object): void {
  const target = state as Record<string, unknown>;
  for (const field of DERIVED_FIELDS) if (field in target) target[field] = null;
}
export { DERIVED_FIELDS };
