export interface ExamWeightPreset {
  id: string;
  title: string;
  totalQuestions: number;
  totalPoints: number;
  scoringNote: string | null;
  distribution: {
    name: string;
    questions: number;
    questionWeight: number;
    points: number;
  }[];
}

/**
 * Resolve o preset de edital informado em `?edital=<id>` dentro dos presets disponíveis na ferramenta.
 */
export function findEditalPresetFromSearch(
  search: string,
  examPresets: readonly ExamWeightPreset[]
): ExamWeightPreset | null {
  if (!search || !examPresets.length) return null;
  const editalId = new URLSearchParams(search).get('edital');
  if (!editalId) return null;
  return examPresets.find(item => item.id === editalId) || null;
}
