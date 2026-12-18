import type { ErrorFlashcardQuestionType } from '../../core/types.js';
import { KNOWN_BANCAS, normalizeBanca } from '../questions/bancas.js';

export interface ParsedQuestionDraft {
  statementSummary: string;
  questionType: ErrorFlashcardQuestionType;
  alternatives: string[];
  correctOption: string | null;
  banca: string | null;
  reference: string | null;
  wasStructured: boolean;
}

const OPTION_CODES = ['A', 'B', 'C', 'D', 'E'] as const;

const KNOWN_BANCA_SEARCH_TERMS: Array<{ pattern: RegExp; canonical: string }> = [
  { pattern: /\b(?:cespe\s*\/\s*cebraspe|cebraspe|cespe)\b/i, canonical: 'Cebraspe' },
  { pattern: /\b(?:fgv|funda[çc][ãa]o\s+get[úu]lio\s+vargas)\b/i, canonical: 'FGV' },
  { pattern: /\b(?:fcc|funda[çc][ãa]o\s+carlos\s+chagas)\b/i, canonical: 'FCC' },
  ...KNOWN_BANCAS.filter(b => !['Cebraspe', 'FGV', 'FCC'].includes(b)).map(name => ({
    pattern: new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'),
    canonical: name,
  })),
];

function extractQuestionCode(text: string): string | null {
  const qMatch = text.match(/\b(Q\d{5,9})\b/i);
  if (qMatch) return qMatch[1].toUpperCase();
  const tecMatch = text.match(/\bTEC\s*#?\s*(\d{4,9})\b/i);
  if (tecMatch) return `TEC #${tecMatch[1]}`;
  return null;
}

function extractNormativeReferences(text: string): string[] {
  const patterns: RegExp[] = [
    /\bS[uú]mula(?:\s+Vinculante)?\s+(?:n[º°.]*\s*)?\d+(?:\s*(?:do|\/)\s*(?:STF|STJ|TST|TSE)|\s+(?:STF|STJ|TST|TSE))?/gi,
    /\b(?:CF(?:\/88)?|Constitui[çc][ãa]o\s+Federal),?\s*art\.?\s*\d+[º°]?(?:,\s*§\s*\d+[º°]?)?/gi,
    /\bLei(?:\s+(?:Complementar|Delegada))?\s+(?:n[º°.]*\s*)?[\d.]+\/\d{2,4}/gi,
    /\bDecreto(?:\s+n[º°.]*)?\s*[\d.]+\/\d{2,4}/gi,
    /\b(?:CPC|CPP|CTN|CLT|CDC|ECA|CP|CC),?\s*art\.?\s*\d+[º°]?/gi,
  ];
  const found: string[] = [];
  const seen = new Set<string>();
  for (const pattern of patterns) {
    const matches = text.match(pattern) || [];
    for (const raw of matches) {
      const clean = raw.replace(/\s+/g, ' ').trim();
      const key = clean.toLowerCase();
      if (!clean || seen.has(key)) continue;
      seen.add(key);
      found.push(clean);
      if (found.length >= 2) return found;
    }
  }
  return found;
}

function extractBancaFromHeader(lines: string[]): string | null {
  const headerSlice = lines.slice(0, 4).join('\n');
  const explicit = headerSlice.match(
    /\bBanca:\s*([^\n|·/]+?)(?:\s+(?:Órg[ãa]o|Prova|Ano|Disciplina):|\n|$)/i
  );
  if (explicit) {
    return normalizeBanca(explicit[1]);
  }
  const parenMatch = headerSlice.match(/\(([A-Za-zÀ-ÿ\s./-]{2,40}?)\s*[-–/]\s*(?:19|20)\d{2}/);
  if (parenMatch) {
    const candidate = normalizeBanca(parenMatch[1]);
    if (candidate) return candidate;
  }
  for (const entry of KNOWN_BANCA_SEARCH_TERMS) {
    if (entry.pattern.test(headerSlice)) return entry.canonical;
  }
  return null;
}

function isPureMetadataLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return true;
  if (/^Q\d{5,9}\b/i.test(trimmed) && trimmed.length <= 140) return true;
  if (/^TEC\s*#?\s*\d{4,9}\b/i.test(trimmed) && trimmed.length <= 140) return true;
  if (/^(?:Ano|Banca|Órg[ãa]o|Prova|Disciplina|Assunto|Cargo):\s+/i.test(trimmed)) return true;
  if (/^\([A-Za-zÀ-ÿ\s./-]{2,40}\s*[-–/]\s*(?:19|20)\d{2}[^)]*\)$/.test(trimmed)) return true;
  return false;
}

function extractExplicitAnswer(lines: string[]): {
  correctOption: string | null;
  correctTypeHint: 'multiple_choice' | 'true_false' | null;
  cleanedLines: string[];
} {
  let correctOption: string | null = null;
  let correctTypeHint: 'multiple_choice' | 'true_false' | null = null;
  const cleanedLines: string[] = [];

  for (const line of lines) {
    const match = line
      .trim()
      .match(
        /^(?:Gabarito|Resposta(?:\s+oficial)?)\s*[:=-]\s*(?:Letra\s*|Alternativa\s*)?([A-E]|Certo|Errado)\b\.?$/i
      );
    if (match) {
      const token = match[1].trim().toUpperCase();
      if (token === 'CERTO' || token === 'ERRADO') {
        correctOption = token === 'CERTO' ? 'C' : 'E';
        correctTypeHint = 'true_false';
      } else if (['A', 'B', 'C', 'D', 'E'].includes(token)) {
        correctOption = token;
        correctTypeHint = 'multiple_choice';
      }
      continue;
    }
    cleanedLines.push(line);
  }

  return { correctOption, correctTypeHint, cleanedLines };
}

function parseMultipleChoiceAlternatives(lines: string[]): {
  statementLines: string[];
  alternatives: string[];
} | null {
  const startMatches: Array<{ lineIndex: number; code: string; inlineText: string }> = [];

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    const inline = trimmed.match(/^\(?([A-E])\)?[).:-]\s+(.+)$/i);
    if (inline) {
      startMatches.push({
        lineIndex: i,
        code: inline[1].toUpperCase(),
        inlineText: inline[2].trim(),
      });
      continue;
    }
    const bareLetter = trimmed.match(/^\(?([A-E])\)?$/);
    if (bareLetter && i + 1 < lines.length && lines[i + 1].trim().length > 0) {
      startMatches.push({
        lineIndex: i,
        code: bareLetter[1].toUpperCase(),
        inlineText: '',
      });
    }
  }

  // Encontra sequência iniciando em A seguido de B (e opcionalmente C, D, E)
  const firstAIdx = startMatches.findIndex(m => m.code === 'A');
  if (firstAIdx < 0) return null;

  const sequence: Array<{ lineIndex: number; code: string; inlineText: string }> = [];
  for (let expectedIdx = 0; expectedIdx < OPTION_CODES.length; expectedIdx++) {
    const expectedCode = OPTION_CODES[expectedIdx];
    const searchFrom =
      sequence.length > 0
        ? sequence[sequence.length - 1].lineIndex + 1
        : startMatches[firstAIdx].lineIndex;
    const found = startMatches.find(m => m.code === expectedCode && m.lineIndex >= searchFrom);
    if (!found) break;
    sequence.push(found);
  }

  if (sequence.length < 2) return null;

  const statementLines = lines.slice(0, sequence[0].lineIndex);
  const alternatives = ['', '', '', '', ''];

  for (let s = 0; s < sequence.length; s++) {
    const cur = sequence[s];
    const nextLine = s + 1 < sequence.length ? sequence[s + 1].lineIndex : lines.length;
    const extraLines = lines
      .slice(cur.lineIndex + 1, nextLine)
      .map(l => l.trim())
      .filter(Boolean);
    const combined = [cur.inlineText, ...extraLines].filter(Boolean).join(' ').trim();
    const codeIndex = OPTION_CODES.indexOf(cur.code as (typeof OPTION_CODES)[number]);
    if (codeIndex >= 0) {
      alternatives[codeIndex] = combined.slice(0, 2000);
    }
  }

  if (alternatives.filter(Boolean).length < 2) return null;
  return { statementLines, alternatives };
}

function stripLeadingMetadataPrefix(text: string): string {
  return text.replace(/^\([A-Za-zÀ-ÿ\s./-]{2,40}\s*[-–/]\s*(?:19|20)\d{2}[^)]*\)\s*/u, '').trim();
}

/**
 * Analisa texto bruto copiado de bancos de questões (TEC, Qconcursos, provas em PDF)
 * e extrai enunciado, alternativas, gabarito, banca e referências normativas.
 */
export function parsePastedQuestionText(rawText: string): ParsedQuestionDraft {
  const normalizedInput = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();

  if (!normalizedInput) {
    return {
      statementSummary: '',
      questionType: 'open',
      alternatives: [],
      correctOption: null,
      banca: null,
      reference: null,
      wasStructured: false,
    };
  }

  const rawLines = normalizedInput.split('\n');
  const banca = extractBancaFromHeader(rawLines);
  const questionCode = extractQuestionCode(normalizedInput);
  const normRefs = extractNormativeReferences(normalizedInput);
  const { correctOption, correctTypeHint, cleanedLines } = extractExplicitAnswer(rawLines);

  const mcResult = parseMultipleChoiceAlternatives(cleanedLines);
  let questionType: ErrorFlashcardQuestionType = 'open';
  let alternatives: string[] = [];
  let bodyLines = cleanedLines;

  if (mcResult) {
    questionType = 'multiple_choice';
    alternatives = mcResult.alternatives;
    bodyLines = mcResult.statementLines;
  } else {
    const joinedBody = cleanedLines.join('\n');
    const hasTrueFalseOptions =
      /(?:^|\n)\s*(?:\(\s*\)\s*)?Certo\b[\s\S]{0,30}(?:\(\s*\)\s*)?Errado\s*$/i.test(joinedBody) ||
      /\bJulgue\s+o(?:s)?\s+(?:seguinte(?:s)?\s+)?it(?:em|ens)\b/i.test(joinedBody) ||
      correctTypeHint === 'true_false' ||
      (banca === 'Cebraspe' && cleanedLines.length >= 2);
    if (hasTrueFalseOptions) {
      questionType = 'true_false';
      bodyLines = cleanedLines.filter(
        line =>
          !/^\s*(?:\(\s*\)\s*)?(?:Certo|Errado)(?:\s+(?:\(\s*\)\s*)?(?:Certo|Errado))?\s*$/i.test(
            line
          )
      );
    }
  }

  const filteredBody = [...bodyLines];
  while (filteredBody.length > 1 && isPureMetadataLine(filteredBody[0])) {
    filteredBody.shift();
  }

  const statementSummary = stripLeadingMetadataPrefix(
    filteredBody
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  ).slice(0, 5000);

  const referenceParts = [questionCode, ...normRefs].filter((v): v is string => Boolean(v));
  const reference = referenceParts.length > 0 ? referenceParts.join(' · ').slice(0, 160) : null;

  const normalizedCorrect =
    questionType === 'multiple_choice' &&
    correctOption &&
    ['A', 'B', 'C', 'D', 'E'].includes(correctOption)
      ? correctOption
      : questionType === 'true_false' && correctOption && ['C', 'E'].includes(correctOption)
        ? correctOption
        : null;

  const wasStructured =
    questionType !== 'open' || Boolean(banca) || Boolean(reference) || Boolean(normalizedCorrect);

  return {
    statementSummary: statementSummary || normalizedInput.slice(0, 5000),
    questionType,
    alternatives,
    correctOption: normalizedCorrect,
    banca,
    reference,
    wasStructured,
  };
}
