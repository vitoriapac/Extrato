// TRT da 4ª Região (RS) 2026 (FCC): edital nº 01/2026, 23 cargos/áreas/especialidades de Analista e Técnico Judiciário.
// Texto: trt4.txt (pdf-texto.cjs do PDF da FCC, concursosfcc.com.br/concursos/trt4r125).
// Formato FCC: parágrafos "Disciplina: tópico. tópico." — um tópico por frase.
import { readFileSync } from 'node:fs';
import { desplit, fgvItems, openCatalog, addExam } from '../lib/gen-lib.mjs';
import { register, countsFor } from '../lib/register.mjs';

const S = process.env.EDITAIS_TXT || '.tmp-editais/';
const raw = readFileSync(S + 'trt4.txt', 'utf8');
const t = desplit(
  raw
    .slice(raw.indexOf('\nCONTEÚDO PROGRAMÁTICO'), raw.indexOf('\nANEXO III'))
    .replace(/\[\[p\d+\]\]\n(\s*\d+\s*\n)?/g, '')
);
const lines = t.split('\n');

// Disciplina = linha que começa com um nome de disciplina conhecido seguido de ":" (os subtítulos internos da FCC
// são irregulares, então só esta lista abre disciplina; o resto fica no corpo da anterior).
const HEAD =
  /^\s*((?:Noções de )?(?:Língua Portuguesa|Matemática e Raciocínio lógico|Legislação|Direitos Humanos|Informática|Direito [A-Za-zçãáéíóú ]+?|Administração Pública|Orçamento Público|Contabilidade [A-Za-zçãáéíóú ]+?|Administração Financeira e Orçamentária|Gestão de Pessoas))\s*:\s/;
function fccDisciplines(seg) {
  const ls = seg.split('\n');
  const heads = [];
  ls.forEach((l, i) => {
    const m = HEAD.exec(l);
    const prev = (
      ls
        .slice(0, i)
        .reverse()
        .find(x => x.trim()) || '.'
    ).trim(); // só no início de parágrafo
    if (m && /[.;)]$/.test(prev))
      heads.push({ i, name: m[1].replace(/\s+/g, ' ').trim(), cut: m[0].length });
  });
  return heads.map((h, k) => ({
    name: h.name,
    body: [
      ls[h.i].slice(h.cut),
      ...ls.slice(h.i + 1, k + 1 < heads.length ? heads[k + 1].i : undefined),
    ]
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim(),
  }));
}
const SUBJ = {
  'MATEMÁTICA E RACIOCÍNIO LÓGICO': 'RACIOCÍNIO LÓGICO',
  'ADMINISTRAÇÃO PÚBLICA': 'DIREITO ADMINISTRATIVO',
  'NOÇÕES DE ADMINISTRAÇÃO PÚBLICA': 'DIREITO ADMINISTRATIVO',
  'NOÇÕES DE LEGISLAÇÃO': 'LEGISLAÇÃO DO TRT-4 E DO PODER JUDICIÁRIO',
};
const toDs = seg =>
  fccDisciplines(seg).map(d => {
    const up = d.name.toUpperCase();
    return { name: d.name, subject: SUBJ[up] || up, items: fgvItems(d.body) };
  });
// Especialidade sem disciplinas da lista: o conteúdo inteiro vira uma disciplina com a matéria da especialidade.
const SPEC_SUBJ = [
  [/Arquitetura/, 'ARQUITETURA E URBANISMO'],
  [/Engenharia \(Civil\)/, 'ENGENHARIA CIVIL'],
  [/Engenharia \(Elétrica\)/, 'ENGENHARIA ELÉTRICA'],
  [/Segurança do Trabalho/, 'ENGENHARIA DE SEGURANÇA DO TRABALHO'],
  [/Estatística/, 'ESTATÍSTICA'],
  [/Medicina/, 'MEDICINA'],
  [/Tecnologia da Informação/, 'TECNOLOGIA DA INFORMAÇÃO ESPECÍFICA'],
  [/Biblioteconomia/, 'BIBLIOTECONOMIA'],
  [/Comunicação Social/, 'COMUNICAÇÃO SOCIAL'],
  [/Serviço Social/, 'SERVIÇO SOCIAL'],
  [/Psicologia/, 'PSICOLOGIA'],
  [/Enfermagem/, 'ENFERMAGEM'],
  [/Polícia Judicial/, 'SEGURANÇA INSTITUCIONAL'],
];
const BY_DISCIPLINE = new Set([1, 2, 3, 4, 19]); // cargos jurídicos/administrativos, com disciplinas nomeadas
const espDs = (text, title, label, code) => {
  text = text.replace(/^Conhecimentos (Específicos|Gerais)\s*$/gm, ''); // cabeçalho repetido entre cargos
  if (BY_DISCIPLINE.has(code)) return toDs(text);
  const subject = (SPEC_SUBJ.find(([re]) => re.test(title)) || [])[1];
  if (!subject) throw new Error(`sem matéria para ${title}`);
  return [{ name: label, subject, items: fgvItems(text.replace(/\s+/g, ' ').trim()) }];
};

const lineAt = (re, from = 0) => {
  const i = lines.findIndex((l, k) => k >= from && re.test(l));
  if (i < 0) throw new Error(`linha não achada: ${re}`);
  return i;
};
const seg = (a, b) => lines.slice(a, b).join('\n');
// Conhecimentos gerais: 4 grupos; o cabeçalho (lista de cargos) termina na primeira linha com ponto final.
const gStarts = [];
for (let i = 0; i < lines.length; i++)
  if (/^Conhecimentos Gerais para/.test(lines[i])) gStarts.push(i);
const espStart = lineAt(/^Conhecimentos Específicos\s*$/);
const gerais = gStarts.map((a, k) => {
  let b = a;
  while (!/\.\s*$/.test(lines[b])) b++;
  const codes = seg(a, b + 1)
    .match(/\b\d{2}(?= –)/g)
    .map(Number);
  return { codes, ds: toDs(seg(b + 1, k + 1 < gStarts.length ? gStarts[k + 1] : espStart)) };
});
const geraisFor = code => {
  const g = gerais.find(x => x.codes.includes(code));
  if (!g) throw new Error(`sem gerais: ${code}`);
  return g.ds;
};

// Específicos: um trecho por "NN – Cargo – Área – Especialidade"
const heads = [];
for (let i = espStart; i < lines.length; i++) {
  const m = /^(\d{2}) – ((Analista|Técnico) Judiciário.*)$/.exec(lines[i].trim());
  if (m) heads.push({ i, code: +m[1], title: m[2].trim() });
}
if (heads.length !== 23) throw new Error(`esperava 23 cargos, achei ${heads.length}`);

const NOTE_A =
  'Questões de múltipla escolha: conhecimentos gerais com peso 1 e específicos com peso 2. Há prova discursiva (estudo de caso ou redação).';
const NOTE_POL =
  'Questões de múltipla escolha: conhecimentos gerais com peso 1 e específicos com peso 2. Há também teste de aptidão física.';
const short = title =>
  title
    .replace(/^(Analista|Técnico) Judiciário – /, '')
    .replace(/Área Apoio Especializado – Especialidade /, '')
    .replace(/Área (Administrativa|Judiciária) – Especialidade /, '')
    .replace(/^Área /, '');
const tagOf = (code, title) => {
  const cargo = /^Analista/.test(title) ? 'analista' : 'tecnico';
  // 21: "enfermagem-trabalho" teria "enfermagem" (20) como prefixo de tag
  const key =
    {
      1: 'judiciaria',
      2: 'oficial-justica',
      3: 'administrativa',
      19: 'administrativa',
      21: 'enf-trabalho',
      23: 'policia-judicial',
    }[code] ||
    short(title)
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/\b(do|de|da)\b/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  return `trt4-${cargo}-${key}`;
};
const exams = heads.map((h, k) => {
  const cargo = /^Analista/.test(h.title) ? 'Analista Judiciário' : 'Técnico Judiciário';
  const label = short(h.title);
  const blocks = [
    { name: 'Conhecimentos Gerais', questions: 30, weight: 1, disciplines: geraisFor(h.code) },
    {
      name: 'Conhecimentos Específicos',
      questions: 30,
      weight: 2,
      disciplines: espDs(
        seg(h.i + 1, k + 1 < heads.length ? heads[k + 1].i : undefined),
        h.title,
        label,
        h.code
      ),
    },
  ];
  const name = `TRT-4 — ${cargo} (${label})`;
  return {
    tag: tagOf(h.code, h.title),
    year: 2026,
    institution: 'trt4',
    badge: 'TRT-4',
    idPrefix: 'trt4-26',
    reuseByName: true,
    name,
    label: name,
    shortLabel: `TRT-4 — ${label}`,
    role: h.title,
    sourceLabel: 'Edital TRT-4 nº 01/2026 (FCC)',
    blocks,
    profile: {
      totalQuestions: 60,
      disciplines: { 'Conhecimentos Gerais': 30, 'Conhecimentos Específicos': 30 },
      weights: { 'Conhecimentos Gerais': 1, 'Conhecimentos Específicos': 2 },
      scoringNote: h.code === 23 ? NOTE_POL : NOTE_A,
    },
    description: `Conteúdo do edital TRT-4 nº 01/2026 (FCC), ${h.title}: 60 questões objetivas${h.code === 23 ? ' e teste físico' : ' e discursiva'}.`,
    cloud: {
      title: name,
      banca: 'FCC',
      category: 'tribunais',
      publishedAt: '2026-10-22T00:00:00Z',
      description: `Edital TRT-4 nº 01/2026 (FCC). 30 questões de conhecimentos gerais e 30 específicas (peso 2): ${blocks[1].disciplines
        .slice(0, 4)
        .map(d => d.name)
        .join(', ')}.`,
    },
  };
});
for (const e of exams) e.source = `${e.tag}-2026`;
if (new Set(exams.map(e => e.tag)).size !== exams.length) throw new Error('tags repetidas');

const cat = openCatalog();
for (const e of exams) {
  for (const b of e.blocks) {
    if (!b.disciplines.length) throw new Error(`${e.tag}: bloco vazio ${b.name}`);
    for (const d of b.disciplines)
      if (!d.items.length) throw new Error(`${e.tag}: ${d.name} vazio`);
  }
  console.log(
    e.tag,
    '|',
    e.blocks
      .map(b => b.disciplines.map(x => `${x.name}(${x.items.length})`).join(', '))
      .join(' || '),
    addExam(cat.data, e)
  );
}
if (process.argv.includes('--dry')) {
  if (process.argv.includes('--topics'))
    for (const s of cat.data.subjects) {
      const xs = s.topics.filter(x => x.id.startsWith('trt4-26-'));
      if (xs.length)
        console.log(
          `## ${s.id} (${xs.length})\n  ` + xs.map(x => x.name.slice(0, 110)).join('\n  ')
        );
    }
  process.exit(0);
}
cat.save();
const counts = countsFor(
  cat.data,
  exams.map(e => e.tag)
);
console.log(counts);
if (process.argv.includes('--register')) register(exams, counts);
