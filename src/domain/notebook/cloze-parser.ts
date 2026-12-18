/**
 * Parser determinístico de cartões com lacuna (Cloze Deletion) (src/domain/notebook/cloze-parser.ts)
 *
 * Suporta sintaxe estilo Anki (`{{c1::25%}}`, `{{c2::50%::teto reforma}}`) e simplificada
 * (`{{25%}}`, `{{25%::teto}}`). Puramente algorítmico e seguro contra XSS (nunca gera HTML).
 */

export interface ClozeToken {
  index: number;
  group: number;
  answer: string;
  hint: string | null;
  raw: string;
}

export type ClozeSegment =
  | { kind: 'text'; text: string }
  | { kind: 'blank'; index: number; group: number; answer: string; hint: string | null };

// Captura `{{c1::resposta::dica}}`, `{{c1::resposta}}`, `{{resposta::dica}}` ou `{{resposta}}`
const CLOZE_REGEX = /\{\{(?:c(\d+)::)?([\s\S]+?)(?:::([\s\S]*?))?\}\}/gi;

function parseTokenMatch(match: RegExpExecArray, index: number): ClozeToken | null {
  const answer = String(match[2] || '').trim();
  if (!answer) return null;
  const rawGroup = match[1] ? Number.parseInt(match[1], 10) : 1;
  const group = Number.isFinite(rawGroup) && rawGroup > 0 ? rawGroup : 1;
  const rawHint = match[3] !== undefined ? String(match[3]).trim() : '';
  return {
    index,
    group,
    answer,
    hint: rawHint || null,
    raw: match[0],
  };
}

/** Retorna verdadeiro quando o texto possui pelo menos uma lacuna `{{...}}` válida. */
export function hasClozeTokens(text?: string | null): boolean {
  if (!text) return false;
  return extractClozeTokens(text).length > 0;
}

/** Extrai todas as lacunas presentes no texto em ordem de aparição. */
export function extractClozeTokens(text?: string | null): ClozeToken[] {
  const raw = String(text || '');
  if (!raw.includes('{{')) return [];
  const regex = new RegExp(CLOZE_REGEX.source, 'gi');
  const tokens: ClozeToken[] = [];
  let match: RegExpExecArray | null;
  let index = 0;
  while ((match = regex.exec(raw)) !== null) {
    const parsed = parseTokenMatch(match, index);
    if (!parsed) continue;
    tokens.push(parsed);
    index += 1;
  }
  return tokens;
}

/**
 * Segmenta o texto em blocos puros de texto e lacunas estruturadas para renderização
 * declarativa em Preact (sem `innerHTML`).
 */
export function parseClozeSegments(text?: string | null): ClozeSegment[] {
  const raw = String(text || '');
  if (!raw) return [];
  if (!raw.includes('{{')) return [{ kind: 'text', text: raw }];

  const regex = new RegExp(CLOZE_REGEX.source, 'gi');
  const segments: ClozeSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let blankIndex = 0;

  while ((match = regex.exec(raw)) !== null) {
    const parsed = parseTokenMatch(match, blankIndex);
    if (!parsed) continue;
    if (match.index > lastIndex) {
      segments.push({ kind: 'text', text: raw.slice(lastIndex, match.index) });
    }
    segments.push({
      kind: 'blank',
      index: parsed.index,
      group: parsed.group,
      answer: parsed.answer,
      hint: parsed.hint,
    });
    blankIndex += 1;
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < raw.length) {
    segments.push({ kind: 'text', text: raw.slice(lastIndex) });
  }

  return segments;
}

/**
 * Converte um texto com lacunas para texto simples legível em exportações (Markdown, PDF ou CSV).
 */
export function stripClozeToPlainText(
  text?: string | null,
  mode: 'masked' | 'revealed' = 'revealed'
): string {
  const segments = parseClozeSegments(text);
  if (!segments.length) return '';
  return segments
    .map(seg => {
      if (seg.kind === 'text') return seg.text;
      if (mode === 'masked') return seg.hint ? `[${seg.hint}]` : '[...]';
      return seg.answer;
    })
    .join('');
}

/**
 * Envolve a seleção do editor com a próxima lacuna sequencial `{{cN::seleção}}` ou insere
 * um marcador vazio pronto para digitação quando não há intervalo selecionado.
 */
export function wrapSelectionWithCloze(
  text: string,
  selectionStart: number,
  selectionEnd: number
): { nextText: string; cursorPos: number } {
  const raw = String(text || '');
  const start = Math.max(0, Math.min(raw.length, Math.min(selectionStart, selectionEnd)));
  const end = Math.max(0, Math.min(raw.length, Math.max(selectionStart, selectionEnd)));
  const existing = extractClozeTokens(raw);
  const maxGroup = existing.reduce((max, token) => Math.max(max, token.group), 0);
  const nextGroup = maxGroup + 1;
  const prefix = `{{c${nextGroup}::`;
  const selected = raw.slice(start, end);
  const suffix = '}}';

  if (selected.trim().length > 0) {
    const wrapped = `${prefix}${selected}${suffix}`;
    return {
      nextText: raw.slice(0, start) + wrapped + raw.slice(end),
      cursorPos: start + wrapped.length,
    };
  }

  const placeholder = `${prefix}${suffix}`;
  return {
    nextText: raw.slice(0, start) + placeholder + raw.slice(end),
    cursorPos: start + prefix.length,
  };
}
