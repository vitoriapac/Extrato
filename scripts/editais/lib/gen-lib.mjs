// Gerador genérico: transforma o conteúdo programático ("DISCIPLINA: 1 ... 2 ...") em tópicos do catálogo mestre.
import { readFileSync, writeFileSync } from 'node:fs';

export const slug = v =>
  String(v)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
const UP = 'A-ZÁÉÍÓÚÂÊÔÃÕÇÀÜ';

export function htmlToText(buf) {
  let s = buf.toString('utf8');
  if (s.includes('�')) s = buf.toString('latin1');
  return s
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|li|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(n))
    .replace(/&[a-z]+;/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n');
}

/** Corta o texto entre dois marcadores (regex ou string), a partir de `from`. */
export function between(text, start, end, from = 0) {
  const s =
    typeof start === 'string' ? text.indexOf(start, from) : text.slice(from).search(start) + from;
  if (s < from) throw new Error(`início não achado: ${start}`);
  if (!end) return text.slice(s);
  const rest = text.slice(s + 1);
  const e = typeof end === 'string' ? rest.indexOf(end) : rest.search(end);
  return e < 0 ? text.slice(s) : text.slice(s, s + 1 + e);
}

/** Disciplinas de um trecho: [{name, body}]. Cabeçalho = texto em caixa alta seguido de dois-pontos. */
export function parseDisciplines(segment) {
  const re = new RegExp(
    `(?:^|\\n|\\.\\s)\\s*([${UP}][${UP}0-9 ,()/–\\-]{3,}?)\\s*:+\\s*(?=\\d|[${UP}a-z])`,
    'g'
  );
  const heads = [];
  let m;
  while ((m = re.exec(segment))) {
    const name = m[1].replace(/\s+/g, ' ').trim();
    if (/^(CARGO|CARGOS|BLOCO|ÁREA|ANEXO|OBS|NOTA)\b/.test(name) || name.split(' ').length > 12)
      continue;
    heads.push({ name, start: m.index + m[0].length, at: m.index });
  }
  return heads.map((h, i) => ({
    name: h.name,
    body: segment
      .slice(h.start, i + 1 < heads.length ? heads[i + 1].at : undefined)
      .replace(/\s+/g, ' ')
      .replace(
        /\b(BLOCO [IV]+|CONHECIMENTOS (BÁSICOS|ESPECÍFICOS|GERAIS)[^.:]*|CARGO \d+[^.]*)\s*$/g,
        ''
      )
      .trim(),
  }));
}

const cleanPiece = s =>
  s
    .replace(/\.?\s\d+(\.\d+){2,}\.?\s/g, ', ')
    .replace(/\.,/g, ',')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.;,:–-]+|[\s.;,:–-]+$/g, '')
    .trim();
function cap(s, max = 220) {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const at = Math.max(cut.lastIndexOf('; '), cut.lastIndexOf(', '));
  return (at > max * 0.5 ? cut.slice(0, at) : cut.slice(0, cut.lastIndexOf(' '))) + '…';
}

/** Itens numerados de primeiro nível; subitens viram complemento do nome quando o título é curto. */
export function parseItems(body) {
  const starts = [];
  let pos = 0;
  const find = n => {
    const re = new RegExp(`(?<![\\d.,/º°])${n}(?:\\.(?!\\d))?\\s+(?=[${UP}("“])`, 'g');
    re.lastIndex = pos;
    return re.exec(body);
  };
  for (let n = 1; n < 200; n++) {
    let m = find(n);
    // tolera um número pulado na numeração do edital (ex.: 7, 9)
    if (!m && n > 1 && (m = find(n + 1))) n++;
    if (!m) break;
    starts.push({ at: m.index, start: m.index + m[0].length, n });
    pos = m.index + m[0].length;
  }
  if (!starts.length) return body.trim() ? [cap(cleanPiece(body))] : [];
  return starts
    .map((s, i) => {
      const text = body.slice(s.start, i + 1 < starts.length ? starts[i + 1].at : undefined);
      const subs = [];
      let p = 0;
      for (let k = 1; k < 100; k++) {
        const re = new RegExp(`(?<![\\d.])${s.n}\\.${k}(?:\\.(?!\\d))?\\s+`, 'g');
        re.lastIndex = p;
        const m = re.exec(text);
        if (!m) break;
        subs.push({ at: m.index, start: m.index + m[0].length });
        p = m.index + m[0].length;
      }
      const heading = cleanPiece(subs.length ? text.slice(0, subs[0].at) : text);
      if (!subs.length) return cap(heading);
      const subTexts = subs
        .map((x, j) =>
          cleanPiece(text.slice(x.start, j + 1 < subs.length ? subs[j + 1].at : undefined))
        )
        .filter(Boolean);
      return cap(heading.length < 80 ? `${heading}: ${subTexts.join('; ')}` : heading);
    })
    .filter(Boolean);
}

const SUBJECTS = [
  [/^(NOÇÕES DE )?LÍNGUA PORTUGUESA/, 'lingua-portuguesa'],
  [/^(NOÇÕES DE )?LÍNGUA INGLESA|^INGLÊS/, 'lingua-inglesa'],
  [
    /^(NOÇÕES DE )?DIREITO PENAL E (DE )?DIREITO PROCESSUAL PENAL/,
    'direito-penal-e-processual-penal',
    'Direito Penal e Processual Penal',
  ],
  [/^(NOÇÕES DE )?DIREITO PROCESSUAL PENAL/, 'direito-processual-penal'],
  [/^(NOÇÕES DE )?DIREITO PROCESSUAL CIVIL/, 'direito-processual-civil'],
  [/^(NOÇÕES DE )?DIREITO PENAL/, 'direito-penal'],
  [/^(NOÇÕES DE )?DIREITO CIVIL/, 'direito-civil'],
  [/^(NOÇÕES DE )?DIREITO CONSTITUCIONAL/, 'direito-constitucional'],
  [/^(NOÇÕES DE )?DIREITO ADMINISTRATIVO/, 'direito-administrativo'],
  [/^(NOÇÕES DE )?DIREITOS HUMANOS/, 'direitos-humanos'],
  [/^(NOÇÕES DE )?CRIMINOLOGIA/, 'criminologia'],
  [/^(NOÇÕES DE )?CRIMINALÍSTICA/, 'criminalistica'],
  [/^(NOÇÕES DE )?MEDICINA LEGAL/, 'medicina-legal'],
  [/^LEGISLAÇÃO (PENAL )?ESPECIAL/, 'legislacao-penal-especial'],
  [
    /^(NOÇÕES DE )?RACIOC[ÍI]NIO LÓGICO( E MATEMÁTICO|-MATEMÁTICO| MATEMÁTICO)?$/,
    'raciocinio-logico',
  ],
  [/^RACIOC[ÍI]NIO LÓGICO E (ANALÍTICO|NOÇÕES DE ESTATÍSTICA)$/, 'raciocinio-logico'],
  [
    /^(NOÇÕES DE |NOÇÕES BÁSICAS DE )?INFORMÁTICA( BÁSICA| E DADOS)?$|^(NOÇÕES DE )?TECNOLOGIA DA INFORMAÇÃO( E DADOS|, DADOS E NO[ÇC][ÕO]ES DE ESTATÍSTICA)?$/,
    'informatica-e-tic',
  ],
  [/^(NOÇÕES DE )?ESTATÍSTICA|^PROBABILIDADE E ESTATÍSTICA/, 'probabilidade-e-estatistica'],
  [/^MATEMÁTICA FINANCEIRA/, 'matematica-financeira'],
  [/^MATEMÁTICA$/, 'matematica'],
  [/^CONTABILIDADE GERAL|^CONTABILIDADE$|^NOÇÕES DE CONTABILIDADE/, 'contabilidade'],
  [/^BIOLOGIA/, 'biologia'],
  [/^FÍSICA$/, 'fisica'],
  [/^QUÍMICA$/, 'quimica'],
  [/^ATUALIDADES|^CONHECIMENTOS GERAIS$/, 'atualidades'],
  [/^ÉTICA (NO SERVIÇO PÚBLICO|E CIDADANIA)/, 'etica-e-cidadania'],
  [/^(NOÇÕES DE )?GESTÃO DE PESSOAS/, 'gestao-de-pessoas'],
  [/^(NOÇÕES DE )?GOVERNANÇA PÚBLICA/, 'governanca-publica'],
];
const SMALL = new Set([
  'de',
  'da',
  'do',
  'das',
  'dos',
  'e',
  'em',
  'a',
  'o',
  'à',
  'ao',
  'na',
  'no',
  'para',
  'por',
  'com',
]);
export const titleCase = s =>
  s
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map((w, i) => (i && SMALL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ')
    .replace(/\b(Ti|Sus|Cf|Ia|Oab|Pf|Prf|Inss|Tse|Trt|Ibge|Cnu|Sql|Ii|Iii|Iv)\b/g, w =>
      w.toUpperCase()
    );
/** Matéria do catálogo para o nome oficial da disciplina. */
export function subjectFor(discipline) {
  const name = discipline.replace(/\s+/g, ' ').trim();
  for (const [re, id, label] of SUBJECTS) if (re.test(name)) return { id, name: label };
  const clean = name.replace(/^NOÇÕES (BÁSICAS )?DE /, '');
  return { id: slug(clean), name: titleCase(clean) };
}

export function openCatalog() {
  const path = 'src/domain/exams/exam-catalog-data.json';
  const data = JSON.parse(
    readFileSync(path, 'utf8').replace(/: (-?\d+)\.0(,?)\r?$/gm, ': "__F$1__"$2')
  );
  return {
    data,
    save() {
      writeFileSync(path, JSON.stringify(data, null, 2).replace(/"__F(-?\d+)__"/g, '$1.0') + '\n');
    },
  };
}

const NOTE = 'O edital não fixa número de questões por tópico.';
/**
 * Acrescenta um edital ao catálogo.
 * exam = { tag, source, institution, label, idPrefix, blocks: [{ name, questions, disciplines: [{ name, body }] }], extraBlocks? }
 * Disciplinas com o mesmo nome entre cargos de uma família (mesmo idPrefix) viram os mesmos tópicos.
 */
export function addExam(data, exam) {
  const allIds = new Set(data.subjects.flatMap(s => s.topics.map(t => t.id)));
  const stats = { topics: 0, reused: 0 };
  for (const block of exam.blocks) {
    const subjectIds = new Set();
    const perSubject = new Map();
    for (const d of block.disciplines) {
      const subj = subjectFor(d.subject || d.name);
      subjectIds.add(subj.id);
      if (!perSubject.has(subj.id)) perSubject.set(subj.id, { subj, items: [] });
      perSubject.get(subj.id).items.push(...(d.items || parseItems(d.body)));
    }
    for (const { subj, items } of perSubject.values()) {
      let s = data.subjects.find(x => x.id === subj.id);
      if (!s) {
        s = {
          id: subj.id,
          catalogId: subj.id,
          name: subj.name,
          aliases: [],
          topics: [],
          examMetrics: {},
        };
        data.subjects.push(s);
      }
      // sem ®/™: o teste de governança trata esses símbolos como emoji
      for (const name of [...new Set(items.map(i => i.replace(/\s*[®™]/g, '')))]) {
        const base = `${exam.idPrefix}-${slug(name).slice(0, 64).replace(/-$/, '')}`;
        const squash = v => v.replace(/\s+/g, '');
        let topic = s.topics.find(
          t =>
            t.id === base ||
            (t.id.startsWith(`${exam.idPrefix}-`) && squash(t.name) === squash(name)) ||
            (exam.reuseByName && t.name === name)
        );
        if (!topic) {
          let id = base;
          for (let k = 2; allIds.has(id); k++) id = `${base}-${k}`;
          allIds.add(id);
          topic = {
            id,
            catalogId: id,
            name,
            examTags: [],
            institutions: [],
            aliases: [],
            sourceRefs: [],
            difficulty: null,
            incidence: null,
            examMetrics: {},
          };
          s.topics.push(topic);
          stats.topics++;
        } else stats.reused++;
        topic.examTags = [...new Set([...topic.examTags, exam.tag])];
        topic.institutions = [...new Set([...topic.institutions, exam.institution])];
        topic.sourceRefs = [...new Set([...topic.sourceRefs, exam.source])];
        topic.examMetrics[exam.source] = {
          questionWeight: block.weight || 1,
          expectedQuestions: null,
          officialQuestionWeight: true,
          note: NOTE,
        };
      }
      if (block.questions) {
        const direct = subjectIds.size === 1 && block.disciplines.length === 1;
        s.examMetrics[exam.source] = {
          officialDiscipline: block.name,
          mappingType: direct ? 'direct' : 'subset',
          expectedQuestions: direct ? block.questions : null,
          questionWeight: block.weight || 1,
          totalPoints: direct ? block.questions * (block.weight || 1) : null,
          officialDisciplineQuestions: block.questions,
          officialDisciplineTotalPoints: block.questions * (block.weight || 1),
          official: true,
        };
      }
    }
  }
  if (!data.examTags.some(t => t.id === exam.tag))
    data.examTags.push({ id: exam.tag, label: exam.label, institution: exam.institution });
  return stats;
}

const STOP = new Set([
  'de',
  'da',
  'do',
  'das',
  'dos',
  'e',
  'a',
  'o',
  'as',
  'os',
  'em',
  'no',
  'na',
  'nos',
  'nas',
  'se',
  'que',
  'para',
  'com',
  'por',
  'ao',
  'à',
  'um',
  'uma',
  'ou',
  'sua',
  'seu',
  'é',
]);
/** Junta palavras que o PDF partiu ("co nectivos") quando a forma inteira aparece em outro ponto do texto. */
export function desplit(text) {
  // Frequências do próprio texto mais o catálogo, para saber o que é palavra de verdade.
  const dict = text + readFileSync('src/domain/exams/exam-catalog-data.json', 'utf8');
  const freq = new Map();
  for (const w of dict.toLowerCase().match(/\p{L}+/gu) || []) freq.set(w, (freq.get(w) || 0) + 1);
  return text.replace(/(\p{L}+) (?=(\p{L}+))/gu, (all, a, b) => {
    const la = a.toLowerCase(),
      lb = b.toLowerCase();
    if (/^\p{Lu}/u.test(b) && b !== b.toUpperCase()) return all;
    const joined = freq.get(la + lb) || 0;
    return joined >= 1 &&
      Math.min(freq.get(la) || 0, freq.get(lb) || 0) <= 2 &&
      !(STOP.has(la) && STOP.has(lb))
      ? a
      : all;
  });
}

/** Disciplinas no formato FGV ("Nome : conteúdo"), localizadas pela lista de nomes em ordem. */
export function fgvDisciplines(segment, names) {
  const esc = s =>
    s
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\s*-\s*/g, '\\s*-\\s*')
      .replace(/ /g, '\\s+');
  let pos = 0;
  const found = names.map(name => {
    const re = new RegExp(`(^|\\n)${esc(name)}\\s*:`, 'g');
    re.lastIndex = pos;
    const m = re.exec(segment);
    if (!m) throw new Error(`disciplina não achada: ${name}`);
    pos = m.index + m[0].length;
    return { name, at: m.index, start: pos };
  });
  return found.map((f, i) => ({
    name: f.name,
    body: segment
      .slice(f.start, i + 1 < found.length ? found[i + 1].at : undefined)
      .replace(/\[\[p\d+\]\][\s\S]*?EDITAL – Nº 1 \/2022\s*/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  }));
}

/** Itens de um conteúdo FGV: numerados quando houver "1."; senão, uma frase por tópico. */
export function fgvItems(body) {
  if (/(^|\s)1\.?\s+\p{Lu}/u.test(body)) {
    const pre = body.split(/(?:^|\s)1\.?\s+(?=\p{Lu})/u)[0].trim();
    const items = parseItems(body);
    return pre.length > 3 && !/:$/.test(pre) ? [...fgvItems(pre), ...items] : items;
  }
  return body
    .split(/\.\s+(?=\p{Lu})/u)
    .map(s => cap(cleanPiece(s)))
    .filter(s => s.length > 3);
}

/** Conteúdo longo, numerado ou não (Cebraspe em blocos, Cesgranrio): um tópico por frase, por ";" ou por item numerado. */
export function fineItems(body) {
  return body
    .replace(/(^|[\s;.])(\d{1,2})(?=\p{Lu})/gu, '$1$2 ')
    .replace(/\s+/g, ' ')
    .split(/\.\s+(?=\p{Lu}|\d)|;\s*|\s(?=\d{1,2}(?:\.\d{1,2})*\.?\s+\p{Lu})/u)
    .map(s =>
      s
        .replace(/^\s*\d{1,2}(\.\d{1,2})*\.?\s+/, '')
        .replace(/^[\s.;,:–-]+|[\s.;,:–-]+$/g, '')
        .trim()
    )
    .filter(s => s.length > 3)
    .map(s => (s.length > 220 ? s.slice(0, s.lastIndexOf(' ', 218)) + '…' : s));
}
