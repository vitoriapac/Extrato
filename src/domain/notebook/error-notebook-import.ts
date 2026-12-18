/**
 * Importador universal de flashcards com prévia sem efeitos colaterais (src/domain/notebook/error-notebook-import.ts)
 *
 * Aceita Anki TSV (`Front\tBack\tTags`), planilhas CSV (`;` ou `,`) e tabelas Markdown do Notion.
 * Faz correspondência determinística por nome de disciplina/tópico, detecta `{{c1::...}}` (Cloze),
 * deduplica contra o caderno atual e respeita o teto de cartões do plano antes de qualquer gravação.
 */

import type { ErrorFlashcard, ErrorFlashcardDifficulty } from '../../core/types.js';
import { hasClozeTokens } from './cloze-parser.js';
import {
  createErrorFlashcard,
  normalizeFlashcardTags,
  type CreateFlashcardInput,
} from './error-notebook-engine.js';

export type FlashcardImportFormat = 'auto' | 'anki_tsv' | 'csv' | 'markdown';

export interface ImportSubjectOption {
  id: string;
  name: string;
  topics: Array<{ id: string; name: string }>;
}

export interface ParseFlashcardImportInput {
  rawText: string;
  format?: FlashcardImportFormat;
  subjects: readonly ImportSubjectOption[];
  existingCards?: readonly ErrorFlashcard[];
  maxFlashcards?: number;
  fallbackSubjectId?: string;
  fallbackTopicId?: string;
  todayDate?: string;
}

export interface ParsedImportPreviewRow {
  rowNumber: number;
  input: CreateFlashcardInput;
  subjectName: string;
  topicName: string;
}

export interface FlashcardImportPreviewResult {
  detectedFormat: Exclude<FlashcardImportFormat, 'auto'>;
  totalParsedRows: number;
  validItems: CreateFlashcardInput[];
  importableItems: CreateFlashcardInput[];
  previewRows: ParsedImportPreviewRow[];
  duplicateCount: number;
  overflowCount: number;
  invalidCount: number;
  availableSlots: number;
}

function normalizeLookupKey(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function stripBom(raw: string): string {
  return raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
}

function decodeHtmlText(raw: string): string {
  return String(raw || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function parseDelimitedRows(rawText: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < rawText.length; i++) {
    const ch = rawText[i];
    const next = rawText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function parseMarkdownTableRows(rawText: string): string[][] {
  const lines = rawText
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line.includes('|'));
  const rows: string[][] = [];
  for (const line of lines) {
    const stripped = line.replace(/^\|/, '').replace(/\|$/, '');
    const cells = stripped.split('|').map(c => c.trim());
    // Pula a linha separadora `| --- | --- |`
    if (cells.length > 0 && cells.every(c => /^:?-{2,}:?$/.test(c))) continue;
    rows.push(cells);
  }
  return rows;
}

function detectFormat(rawText: string): Exclude<FlashcardImportFormat, 'auto'> {
  const trimmed = stripBom(rawText).trim();
  const firstLines = trimmed.split(/\r?\n/).slice(0, 5);
  if (firstLines.some(line => /^#(separator|html|tags column|columns):/i.test(line.trim()))) {
    return 'anki_tsv';
  }
  if (
    firstLines.length >= 2 &&
    firstLines[0].includes('|') &&
    firstLines[1] &&
    /^\|?[\s:|-]+\|?$/.test(firstLines[1].trim())
  ) {
    return 'markdown';
  }
  const nonComment = firstLines.find(l => l.trim().length > 0) || '';
  if (nonComment.includes('\t')) return 'anki_tsv';
  if (nonComment.includes('|') && !nonComment.includes(';')) return 'markdown';
  return 'csv';
}

function detectCsvDelimiter(line: string): ';' | ',' {
  const semis = (line.match(/;/g) || []).length;
  const commas = (line.match(/,/g) || []).length;
  return semis >= commas ? ';' : ',';
}

function mapDifficulty(raw: string): ErrorFlashcardDifficulty | undefined {
  const norm = normalizeLookupKey(raw);
  if (norm === 'facil' || norm === 'easy') return 'easy';
  if (norm === 'medio' || norm === 'medium') return 'medium';
  if (norm === 'dificil' || norm === 'hard') return 'hard';
  return undefined;
}

function isHeaderRow(cells: readonly string[]): boolean {
  const joined = cells.map(c => normalizeLookupKey(c)).join('|');
  return (
    joined.includes('enunciado') ||
    joined.includes('frente') ||
    joined.includes('front') ||
    joined.includes('fundamento') ||
    joined.includes('verso') ||
    joined.includes('back') ||
    joined.includes('disciplina')
  );
}

function buildContextKey(card: {
  subjectId: string;
  topicId: string;
  statementSummary: string;
}): string {
  const statement = String(card.statementSummary || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
  return `${card.subjectId}|${card.topicId}|${statement}`;
}

export function parseFlashcardImportPreview({
  rawText,
  format = 'auto',
  subjects,
  existingCards = [],
  maxFlashcards = 5000,
  fallbackSubjectId,
  fallbackTopicId,
  todayDate,
}: ParseFlashcardImportInput): FlashcardImportPreviewResult {
  const cleanRaw = stripBom(String(rawText || ''));
  const resolvedFormat: Exclude<FlashcardImportFormat, 'auto'> =
    format === 'auto' ? detectFormat(cleanRaw) : format;

  const availableSlots = Math.max(0, maxFlashcards - existingCards.length);
  if (!cleanRaw.trim() || subjects.length === 0) {
    return {
      detectedFormat: resolvedFormat,
      totalParsedRows: 0,
      validItems: [],
      importableItems: [],
      previewRows: [],
      duplicateCount: 0,
      overflowCount: 0,
      invalidCount: 0,
      availableSlots,
    };
  }

  let rows: string[][] = [];
  if (resolvedFormat === 'anki_tsv') {
    const bodyLines = cleanRaw
      .split(/\r?\n/)
      .filter(line => !/^#(separator|html|tags column|columns|deck|notetype):/i.test(line.trim()))
      .join('\n');
    rows = parseDelimitedRows(bodyLines, '\t');
  } else if (resolvedFormat === 'markdown') {
    rows = parseMarkdownTableRows(cleanRaw);
  } else {
    const firstNonEmpty = cleanRaw.split(/\r?\n/).find(l => l.trim().length > 0) || '';
    rows = parseDelimitedRows(cleanRaw, detectCsvDelimiter(firstNonEmpty));
  }

  const nonEmptyRows = rows.filter(r => r.some(cell => String(cell || '').trim().length > 0));
  if (nonEmptyRows.length === 0) {
    return {
      detectedFormat: resolvedFormat,
      totalParsedRows: 0,
      validItems: [],
      importableItems: [],
      previewRows: [],
      duplicateCount: 0,
      overflowCount: 0,
      invalidCount: 0,
      availableSlots,
    };
  }

  let startIndex = 0;
  let headerMap: Record<string, number> | null = null;
  if (isHeaderRow(nonEmptyRows[0])) {
    headerMap = {};
    nonEmptyRows[0].forEach((col, idx) => {
      headerMap![normalizeLookupKey(col)] = idx;
    });
    startIndex = 1;
  }

  const defaultSubject = subjects.find(s => s.id === fallbackSubjectId) || subjects[0];
  const defaultTopicId =
    defaultSubject.topics.find(t => t.id === fallbackTopicId)?.id ||
    defaultSubject.topics[0]?.id ||
    'general';

  const findCol = (...candidates: string[]): number => {
    if (!headerMap) return -1;
    for (const candidate of candidates) {
      const idx = headerMap[candidate];
      if (idx !== undefined) return idx;
    }
    return -1;
  };

  const findBestMatch = <T extends { id: string; name: string }>(
    items: readonly T[],
    rawLabel: string
  ): T | null => {
    const key = normalizeLookupKey(rawLabel);
    if (!key) return null;
    const exact = items.find(item => normalizeLookupKey(item.name) === key);
    if (exact) return exact;
    const startsWith = items.find(
      item =>
        normalizeLookupKey(item.name).startsWith(key) ||
        key.startsWith(normalizeLookupKey(item.name))
    );
    if (startsWith) return startsWith;
    return (
      items.find(
        item =>
          normalizeLookupKey(item.name).includes(key) || key.includes(normalizeLookupKey(item.name))
      ) || null
    );
  };

  const resolveSubjectAndTopic = (
    subjLabel: string,
    topicLabel: string
  ): { subjectId: string; subjectName: string; topicId: string; topicName: string } => {
    const matchedSubject = findBestMatch(subjects, subjLabel);
    const subj = matchedSubject || defaultSubject;
    const matchedTopic = findBestMatch(subj.topics, topicLabel);
    const fallbackTid =
      subj.id === defaultSubject.id ? defaultTopicId : subj.topics[0]?.id || 'general';
    const topicId = matchedTopic?.id || fallbackTid;
    const topicName =
      matchedTopic?.name || subj.topics.find(t => t.id === topicId)?.name || 'Geral';
    return { subjectId: subj.id, subjectName: subj.name, topicId, topicName };
  };

  const seenKeys = new Set(existingCards.map(c => buildContextKey(c)));
  const validItems: CreateFlashcardInput[] = [];
  const previewRows: ParsedImportPreviewRow[] = [];
  let duplicateCount = 0;
  let invalidCount = 0;

  for (let i = startIndex; i < nonEmptyRows.length; i++) {
    const cells = nonEmptyRows[i];
    const rowNumber = i + 1;
    const readAt = (idx: number): string =>
      idx >= 0 && idx < cells.length ? decodeHtmlText(cells[idx]) : '';

    let statement = '';
    let concept = '';
    let trap = '';
    let subjRaw = '';
    let topicRaw = '';
    let bancaRaw = '';
    let refRaw = '';
    let tagsRaw = '';
    let diffRaw = '';

    if (headerMap) {
      statement = readAt(findCol('enunciado', 'frente', 'front', 'pergunta', 'questao'));
      concept = readAt(
        findCol('fundamento correto', 'fundamento', 'verso', 'back', 'resposta', 'conceito')
      );
      trap = readAt(findCol('armadilha / raciocinio errado', 'armadilha', 'pegadinha'));
      subjRaw = readAt(findCol('disciplina', 'materia', 'subject'));
      topicRaw = readAt(findCol('topico', 'assunto', 'topic'));
      bancaRaw = readAt(findCol('banca'));
      refRaw = readAt(findCol('referencia', 'ref', 'norma'));
      tagsRaw = readAt(findCol('tags', 'tag', 'etiquetas'));
      diffRaw = readAt(findCol('dificuldade', 'difficulty'));
    } else if (resolvedFormat === 'anki_tsv' || cells.length === 2 || cells.length === 3) {
      statement = readAt(0);
      concept = readAt(1);
      tagsRaw = readAt(2);
    } else {
      subjRaw = readAt(0);
      topicRaw = readAt(1);
      statement = readAt(2);
      concept = readAt(3);
      trap = readAt(4);
      tagsRaw = readAt(5);
    }

    // No Anki TSV ou cards simples, permite importar só Frente + Conceito ou gerar Cloze sem conceito vazio
    if (!statement && !concept) {
      invalidCount += 1;
      continue;
    }
    const finalStatement = statement || concept;
    const finalConcept = concept || statement;
    if (!finalStatement.trim() || !finalConcept.trim()) {
      invalidCount += 1;
      continue;
    }

    const { subjectId, subjectName, topicId, topicName } = resolveSubjectAndTopic(
      subjRaw,
      topicRaw
    );
    const isCloze = hasClozeTokens(finalStatement);
    const tags = normalizeFlashcardTags(tagsRaw.replace(/\s+/g, ','));

    const candidate: CreateFlashcardInput = {
      subjectId,
      topicId,
      statementSummary: finalStatement.slice(0, 5000),
      ...(isCloze ? { questionType: 'cloze', clozeText: finalStatement.slice(0, 5000) } : {}),
      correctConcept: finalConcept.slice(0, 5000),
      ...(trap ? { bancaTrap: trap.slice(0, 5000) } : {}),
      ...(bancaRaw ? { banca: bancaRaw.slice(0, 120) } : {}),
      ...(refRaw ? { reference: refRaw.slice(0, 200) } : {}),
      ...(mapDifficulty(diffRaw) ? { difficulty: mapDifficulty(diffRaw) } : {}),
      ...(tags.length > 0 ? { tags } : {}),
      todayDate,
    };

    const normalizedForKey = createErrorFlashcard(candidate);
    const key = buildContextKey(normalizedForKey);
    if (seenKeys.has(key)) {
      duplicateCount += 1;
      continue;
    }
    seenKeys.add(key);
    validItems.push(candidate);
    if (previewRows.length < 5) {
      previewRows.push({
        rowNumber,
        input: candidate,
        subjectName,
        topicName,
      });
    }
  }

  const importableItems = validItems.slice(0, availableSlots);
  const overflowCount = Math.max(0, validItems.length - importableItems.length);

  return {
    detectedFormat: resolvedFormat,
    totalParsedRows: Math.max(0, nonEmptyRows.length - startIndex),
    validItems,
    importableItems,
    previewRows,
    duplicateCount,
    overflowCount,
    invalidCount,
    availableSlots,
  };
}
