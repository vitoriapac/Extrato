import type {
  ErrorFlashcard,
  ErrorFlashcardDifficulty,
  ErrorFlashcardStatus,
} from '../../core/types.js';
import { hasClozeTokens, stripClozeToPlainText } from './cloze-parser.js';
import { getCardRecurrenceCount, getTopicRecurrenceMap } from './error-notebook-engine.js';

export interface ExportFlashcardResolvers {
  resolveSubjectName: (subjectId: string) => string;
  resolveTopicName: (subjectId: string, topicId: string) => string;
  resolveCategoryLabel?: (categoryKey?: string) => string;
}

export interface ExportFlashcardOptions {
  title?: string;
  filterSummary?: string;
  generatedDate?: string;
  recurrenceMap?: Map<string, number>;
  imageSources?: ReadonlyMap<string, string>;
}

export interface ErrorNotebookPrintItem {
  id: string;
  topicName: string;
  dateLabel: string;
  difficultyLabel: string;
  categoryLabel: string;
  statusLabel: string;
  recurrenceCount: number;
  banca: string | null;
  reference: string | null;
  tags: string[];
  statementSummary: string;
  imageId: string | null;
  imageSrc: string | null;
  alternatives: Array<{ code: string; text: string }>;
  correctOptionLabel: string;
  markedOptionLabel: string;
  bancaTrap: string;
  correctConcept: string;
}

export interface ErrorNotebookPrintGroup {
  subjectId: string;
  subjectName: string;
  items: ErrorNotebookPrintItem[];
}

export interface ErrorNotebookPrintModel {
  title: string;
  subtitle: string;
  generatedAtLabel: string;
  totalCount: number;
  groups: ErrorNotebookPrintGroup[];
}

const DIFFICULTY_LABELS: Record<ErrorFlashcardDifficulty, string> = {
  easy: 'Fácil',
  medium: 'Médio',
  hard: 'Difícil',
};

const STATUS_LABELS: Record<ErrorFlashcardStatus, string> = {
  pending: 'Pendente',
  reviewing: 'Em fixação',
  mastered: 'Dominado',
  suspended: 'Suspenso',
};

const QUESTION_TYPE_LABELS: Record<string, string> = {
  open: 'Sem alternativas',
  multiple_choice: 'Múltipla escolha',
  true_false: 'Certo ou errado',
  cloze: 'Lacuna (Cloze)',
};

const MULTIPLE_CHOICE_CODES = ['A', 'B', 'C', 'D', 'E'] as const;

function formatDateBr(isoDate?: string | null): string {
  const raw = String(isoDate || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return '—';
  return raw.split('-').reverse().join('/');
}

function getCardDateIso(card: ErrorFlashcard): string {
  if (card.errorDate && /^\d{4}-\d{2}-\d{2}$/.test(card.errorDate)) return card.errorDate;
  return String(card.createdAt || '').slice(0, 10);
}

function formatOptionLabel(questionType: string | undefined, code?: string | null): string {
  const normalized = String(code || '')
    .trim()
    .toUpperCase();
  if (!normalized) return '';
  if (questionType === 'true_false') {
    return normalized === 'C' ? 'Certo' : normalized === 'E' ? 'Errado' : normalized;
  }
  return normalized;
}

function buildAlternativesList(card: ErrorFlashcard): Array<{ code: string; text: string }> {
  if (card.questionType !== 'multiple_choice') return [];
  const rawAlts = Array.isArray(card.alternatives) ? card.alternatives : [];
  const hasAnyText = rawAlts.some(item => String(item || '').trim().length > 0);
  return MULTIPLE_CHOICE_CODES.map((code, index) => ({
    code,
    text: String(rawAlts[index] || '').trim(),
  })).filter(item => !hasAnyText || item.text.length > 0);
}

function formatAlternativesCsv(card: ErrorFlashcard): string {
  if (card.questionType === 'true_false') return 'Certo | Errado';
  const alts = buildAlternativesList(card);
  if (!alts.length) return '';
  return alts.map(alt => `${alt.code}) ${alt.text || '(no texto/print)'}`).join(' | ');
}

function escapeCsvCell(value: unknown): string {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

/**
 * Exporta a seleção de flashcards para CSV compatível com Excel PT-BR (BOM UTF-8 + `;`).
 */
export function exportFlashcardsToCsv(
  cards: ErrorFlashcard[],
  resolvers: ExportFlashcardResolvers,
  options: Pick<ExportFlashcardOptions, 'recurrenceMap'> = {}
): string {
  const recurrenceMap = options.recurrenceMap || getTopicRecurrenceMap(cards);
  const headers = [
    'Data',
    'Disciplina',
    'Tópico',
    'Recorrente',
    'Dificuldade',
    'Causa',
    'Banca',
    'Referência',
    'Tags',
    'Status',
    'Tipo',
    'Enunciado',
    'Alternativas',
    'Gabarito',
    'Minha marcação',
    'Armadilha / Raciocínio errado',
    'Fundamento correto',
    'Revisões',
    'Próxima revisão',
  ];

  const rows = cards.map(card => {
    const recurrence = getCardRecurrenceCount(card, recurrenceMap);
    const category = resolvers.resolveCategoryLabel
      ? resolvers.resolveCategoryLabel(card.errorCategory)
      : card.errorCategory || '';
    const rawStatement = card.clozeText || card.statementSummary || '';
    const displayStatement =
      card.questionType === 'cloze' || hasClozeTokens(rawStatement)
        ? stripClozeToPlainText(rawStatement, 'revealed')
        : rawStatement;
    return [
      formatDateBr(getCardDateIso(card)),
      resolvers.resolveSubjectName(card.subjectId),
      resolvers.resolveTopicName(card.subjectId, card.topicId),
      recurrence > 1 ? `×${recurrence}` : '',
      DIFFICULTY_LABELS[card.difficulty || 'medium'],
      category,
      card.banca || '',
      card.reference || '',
      (card.tags || []).join(', '),
      STATUS_LABELS[card.status],
      QUESTION_TYPE_LABELS[card.questionType || 'open'] || 'Sem alternativas',
      displayStatement,
      formatAlternativesCsv(card),
      formatOptionLabel(card.questionType, card.correctOption),
      formatOptionLabel(card.questionType, card.markedOption),
      card.bancaTrap || '',
      card.correctConcept || '',
      card.reviewCount || 0,
      formatDateBr(card.nextReviewDate),
    ];
  });

  return '\uFEFF' + [headers, ...rows].map(row => row.map(escapeCsvCell).join(';')).join('\r\n');
}

/**
 * Exporta os flashcards filtrados para Markdown organizado por disciplina.
 */
export function exportFlashcardsToMarkdown(
  cards: ErrorFlashcard[],
  resolvers: ExportFlashcardResolvers,
  options: ExportFlashcardOptions = {}
): string {
  const title = options.title || 'Caderno de Erros';
  const summary = options.filterSummary || 'todos os cartões';
  const generated = formatDateBr(options.generatedDate);
  const recurrenceMap = options.recurrenceMap || getTopicRecurrenceMap(cards);

  const grouped = new Map<string, ErrorFlashcard[]>();
  for (const card of cards) {
    const subjectName = resolvers.resolveSubjectName(card.subjectId);
    const bucket = grouped.get(subjectName) || [];
    bucket.push(card);
    grouped.set(subjectName, bucket);
  }

  let output = `# ${title}\n\n_${cards.length} ${cards.length === 1 ? 'erro' : 'erros'} · ${summary} · gerado em ${generated}_\n`;

  for (const [subjectName, list] of grouped.entries()) {
    output += `\n## ${subjectName}\n`;
    for (const card of list) {
      const topicName = resolvers.resolveTopicName(card.subjectId, card.topicId);
      const diff = DIFFICULTY_LABELS[card.difficulty || 'medium'];
      const dateBr = formatDateBr(getCardDateIso(card));
      const recurrence = getCardRecurrenceCount(card, recurrenceMap);
      const recTag = recurrence > 1 ? ` · recorrente ×${recurrence}` : '';
      output += `\n### ${topicName} (${diff}, ${dateBr})${recTag}\n\n`;
      const rawStatement = card.clozeText || card.statementSummary || '';
      const mdStatement =
        card.questionType === 'cloze' || hasClozeTokens(rawStatement)
          ? stripClozeToPlainText(rawStatement, 'revealed')
          : rawStatement;
      output += `**Enunciado:** ${mdStatement || '(ver imagem anexada no aplicativo)'}\n`;

      const alts = buildAlternativesList(card);
      if (alts.length > 0) {
        output +=
          '\n' +
          alts
            .map(alt => `- ${alt.code}) ${alt.text || '(alternativa no enunciado/imagem)'}`)
            .join('\n') +
          '\n';
      }

      const marked = formatOptionLabel(card.questionType, card.markedOption);
      const correct = formatOptionLabel(card.questionType, card.correctOption);
      output += `\n- **Meu erro / armadilha:** ${marked ? `marquei ${marked}. ` : ''}${card.bancaTrap || '—'}\n`;
      output += `- **Regra correta:** ${correct ? `gabarito ${correct}. ` : ''}${card.correctConcept || '—'}\n`;

      const metaParts = [
        `Causa: ${resolvers.resolveCategoryLabel ? resolvers.resolveCategoryLabel(card.errorCategory) : card.errorCategory || '—'}`,
        `Status: ${STATUS_LABELS[card.status]}`,
        card.banca ? `Banca: ${card.banca}` : '',
        card.reference ? `Ref.: ${card.reference}` : '',
        card.tags && card.tags.length > 0 ? `Tags: ${card.tags.map(t => `#${t}`).join(' ')}` : '',
      ].filter(Boolean);
      output += `- _${metaParts.join(' · ')}_\n`;
    }
  }

  return output;
}

/**
 * Constrói o modelo estruturado e puro para renderização declarativa da impressão A4.
 */
export function buildErrorNotebookPrintModel(
  cards: ErrorFlashcard[],
  resolvers: ExportFlashcardResolvers,
  options: ExportFlashcardOptions = {}
): ErrorNotebookPrintModel {
  const title = options.title || 'Caderno de Erros';
  const summary = options.filterSummary || 'todos os cartões';
  const generatedAtLabel = formatDateBr(options.generatedDate);
  const recurrenceMap = options.recurrenceMap || getTopicRecurrenceMap(cards);

  const grouped = new Map<string, ErrorNotebookPrintGroup>();
  for (const card of cards) {
    const subjectName = resolvers.resolveSubjectName(card.subjectId);
    const existing = grouped.get(card.subjectId) || {
      subjectId: card.subjectId,
      subjectName,
      items: [],
    };
    const imageId = card.imageId || null;
    const imageSrc = imageId ? options.imageSources?.get(imageId) || null : null;
    const rawStatement = card.clozeText || card.statementSummary || '';
    const printStatement =
      card.questionType === 'cloze' || hasClozeTokens(rawStatement)
        ? stripClozeToPlainText(rawStatement, 'revealed')
        : rawStatement;
    existing.items.push({
      id: card.id,
      topicName: resolvers.resolveTopicName(card.subjectId, card.topicId),
      dateLabel: formatDateBr(getCardDateIso(card)),
      difficultyLabel: DIFFICULTY_LABELS[card.difficulty || 'medium'],
      categoryLabel: resolvers.resolveCategoryLabel
        ? resolvers.resolveCategoryLabel(card.errorCategory)
        : card.errorCategory || '—',
      statusLabel: STATUS_LABELS[card.status],
      recurrenceCount: getCardRecurrenceCount(card, recurrenceMap),
      banca: card.banca || null,
      reference: card.reference || null,
      tags: card.tags || [],
      statementSummary:
        printStatement || (imageSrc ? '' : '(questão registrada com imagem no aplicativo)'),
      imageId,
      imageSrc,
      alternatives: buildAlternativesList(card),
      correctOptionLabel: formatOptionLabel(card.questionType, card.correctOption),
      markedOptionLabel: formatOptionLabel(card.questionType, card.markedOption),
      bancaTrap: card.bancaTrap || '',
      correctConcept: card.correctConcept || '',
    });
    grouped.set(card.subjectId, existing);
  }

  return {
    title,
    subtitle: `${cards.length} ${cards.length === 1 ? 'erro' : 'erros'} · ${summary}`,
    generatedAtLabel,
    totalCount: cards.length,
    groups: [...grouped.values()],
  };
}

function escapeAnkiHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\t/g, ' ')
    .replace(/\r?\n/g, '<br>');
}

function slugAnkiTag(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_:-]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Exporta os flashcards selecionados em TSV compatível com importação direta no Anki Desktop/Web.
 * Preserva marcações `{{c1::...}}` em cards Cloze e escapa HTML antes de inserir `<br>`.
 */
export function exportFlashcardsToAnkiTsv(
  cards: ErrorFlashcard[],
  resolvers: ExportFlashcardResolvers
): string {
  const lines = ['#separator:tab', '#html:true', '#tags column:3'];

  for (const card of cards) {
    const subjectName = resolvers.resolveSubjectName(card.subjectId);
    const topicName = resolvers.resolveTopicName(card.subjectId, card.topicId);
    const rawFront = card.clozeText || card.statementSummary || '(imagem registrada no Extrato)';

    const frontParts = [
      `<b>${escapeAnkiHtml(`${subjectName} · ${topicName}`)}</b>`,
      escapeAnkiHtml(rawFront),
    ];
    const alts = buildAlternativesList(card);
    if (alts.length > 0) {
      frontParts.push(
        alts.map(alt => escapeAnkiHtml(`${alt.code}) ${alt.text || '...'}`)).join('<br>')
      );
    }

    const backParts: string[] = [];
    const correctLabel = formatOptionLabel(card.questionType, card.correctOption);
    if (correctLabel) {
      backParts.push(`<b>Gabarito:</b> ${escapeAnkiHtml(correctLabel)}`);
    }
    if (card.bancaTrap) {
      backParts.push(`<b>Pegadinha:</b> ${escapeAnkiHtml(card.bancaTrap)}`);
    }
    backParts.push(`<b>Fundamento:</b> ${escapeAnkiHtml(card.correctConcept || '')}`);
    if (card.reference) {
      backParts.push(`<i>Ref.: ${escapeAnkiHtml(card.reference)}</i>`);
    }

    const tagSet = new Set<string>(['extrato']);
    const subjTag = slugAnkiTag(subjectName);
    if (subjTag) tagSet.add(`extrato::${subjTag}`);
    if (card.banca) {
      const bancaTag = slugAnkiTag(card.banca);
      if (bancaTag) tagSet.add(`banca::${bancaTag}`);
    }
    for (const tag of card.tags || []) {
      const clean = slugAnkiTag(tag);
      if (clean) tagSet.add(clean);
    }

    lines.push(
      [frontParts.join('<br><br>'), backParts.join('<br>'), [...tagSet].join(' ')].join('\t')
    );
  }

  return lines.join('\n');
}
