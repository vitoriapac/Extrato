import type {
  ErrorFlashcard,
  ErrorFlashcardDifficulty,
  ErrorFlashcardQuestionType,
} from '../../../core/types.js';

export const ERROR_CATEGORY_LABELS: Record<string, string> = {
  letraLei: 'Letra de lei',
  leiSeca: 'Lei seca',
  jurisprudencia: 'Jurisprudência',
  naoSabia: 'Não sabia a teoria',
  esqueci: 'Esqueci o conceito',
  interpretacao: 'Erro de interpretação',
  calculo: 'Erro de cálculo',
  desatencao: 'Desatenção',
  chute: 'Chute sem certeza',
  pegadinha: 'Pegadinha da banca',
  tempo: 'Falta de tempo',
};

export const DIFFICULTY_OPTIONS: Array<{
  value: ErrorFlashcardDifficulty;
  label: string;
  badgeVariant: 'success' | 'warning' | 'danger';
}> = [
  { value: 'easy', label: 'Fácil', badgeVariant: 'success' },
  { value: 'medium', label: 'Médio', badgeVariant: 'warning' },
  { value: 'hard', label: 'Difícil', badgeVariant: 'danger' },
];

export const QUESTION_TYPE_OPTIONS: Array<{
  value: ErrorFlashcardQuestionType;
  label: string;
}> = [
  { value: 'open', label: 'Sem alternativas' },
  { value: 'multiple_choice', label: 'Múltipla escolha (A–E)' },
  { value: 'true_false', label: 'Certo ou errado' },
  { value: 'cloze', label: 'Lacuna (Cloze)' },
];

export const MULTIPLE_CHOICE_CODES = ['A', 'B', 'C', 'D', 'E'] as const;
export const TRUE_FALSE_OPTIONS: Array<{ code: 'C' | 'E'; label: string }> = [
  { code: 'C', label: 'Certo' },
  { code: 'E', label: 'Errado' },
];

export function formatOptionDisplay(
  questionType: ErrorFlashcardQuestionType | undefined,
  code?: string | null
): string {
  const clean = String(code || '')
    .trim()
    .toUpperCase();
  if (!clean) return '';
  if (questionType === 'true_false') {
    return clean === 'C' ? 'Certo' : clean === 'E' ? 'Errado' : clean;
  }
  return clean;
}

export function getSelectableOptionsForCard(
  card: Pick<ErrorFlashcard, 'questionType' | 'alternatives'>
): Array<{ code: string; label: string }> {
  if (card.questionType === 'true_false') {
    return TRUE_FALSE_OPTIONS.map(item => ({ code: item.code, label: item.label }));
  }
  if (card.questionType !== 'multiple_choice') return [];
  const rawAlts = Array.isArray(card.alternatives) ? card.alternatives : [];
  const hasAnyText = rawAlts.some(item => String(item || '').trim().length > 0);
  return MULTIPLE_CHOICE_CODES.map((code, index) => ({
    code,
    label: String(rawAlts[index] || '').trim(),
  }))
    .filter(item => !hasAnyText || item.label.length > 0)
    .map(item => ({
      code: item.code,
      label: item.label || `Alternativa ${item.code}`,
    }));
}

export function formatCardDateBr(isoDate?: string | null): string {
  const raw = String(isoDate || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return 'Hoje';
  return raw.split('-').reverse().join('/');
}
