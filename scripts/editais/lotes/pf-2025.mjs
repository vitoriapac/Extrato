// PF 2025 (Cebraspe): Delegado, Escrivão, Agente, Papiloscopista e Perito (Informática Forense e Contábil-Financeira).
import { readFileSync } from 'node:fs';
import { between, fineItems, parseDisciplines, openCatalog, addExam } from '../lib/gen-lib.mjs';
import { register, countsFor } from '../lib/register.mjs';

// Texto do edital extraído com scripts/editais/pdf-texto.cjs (ou HTML/TXT da banca), numa pasta fora do git.
const S = process.env.EDITAIS_TXT || '.tmp-editais/';
const t = readFileSync(S + 'pf25h.txt', 'utf8');
const base = t.indexOf('CARGO 1: DELEGADO DE POLÍCIA FEDERAL\nDIREITO');
const seg = (a, b) => between(t, a, b, base);
const blocks = (segment, defs) => {
  const ds = parseDisciplines(segment);
  return defs.map(([name, questions, match]) => ({
    name,
    questions,
    disciplines: ds.filter(d => match.test(d.name)),
  }));
};

const ITEM = 'Itens de certo ou errado: cada acerto vale 1 ponto e cada erro tira 1 ponto.';
const EPA_NOTE = `${ITEM} É preciso fazer ao menos 6 pontos no Bloco I, 3 no Bloco II, 2 no Bloco III e 48 no total.`;
const PER_NOTE = `${ITEM} É preciso fazer ao menos 10 pontos nos conhecimentos básicos, 21 nos específicos e 48 no total.`;
const BLOCO_I =
  /^(LÍNGUA PORTUGUESA|NOÇÕES DE DIREITO|DIREITOS HUMANOS|LEGISLAÇÃO ESPECIAL|ESTATÍSTICA|RACIOCÍNIO LÓGICO)/;
const epa = (cargoSeg, blocoIII) =>
  blocks(cargoSeg, [
    ['Bloco I', 60, BLOCO_I],
    ['Bloco II', 36, /^INFORMÁTICA/],
    ['Bloco III', 24, blocoIII],
  ]);

const peritoBasico = parseDisciplines(
  seg('CONHECIMENTOS BÁSICOS PARA TODAS AS ÁREAS', 'CONHECIMENTOS ESPECÍFICOS\nCARGO 2')
);
const area = (from, to, subject) => ({
  name: 'Conhecimentos específicos',
  questions: 70,
  disciplines: [{ name: subject, body: seg(from, to).replace(/^[^\n]*\n/, '') }],
});

const common = { institution: 'pf', badge: 'PF', year: 2025, idPrefix: 'pf25' };
const cloud = (title, description) => ({
  title,
  banca: 'Cebraspe',
  category: 'policial',
  description,
  publishedAt: '2025-06-01T00:00:00Z',
});
const exams = [
  {
    ...common,
    tag: 'pf-delegado',
    name: 'PF — Delegado de Polícia Federal',
    shortLabel: 'PF — Delegado',
    role: 'Delegado de Polícia Federal',
    blocks: blocks(seg('CARGO 1: DELEGADO', 'CARGOS 2 A 17'), [
      ['Conhecimentos específicos', 120, /./],
    ]),
    profile: {
      totalQuestions: 120,
      scoringNote: `${ITEM} É preciso fazer ao menos 48 pontos na prova objetiva.`,
      disciplines: { 'Conhecimentos específicos': 120 },
    },
    description:
      'Conteúdo do edital PF nº 1/2025 (Cebraspe): 120 itens de certo ou errado, discursiva com peça profissional e prova oral.',
    cloud: cloud(
      'PF — Delegado de Polícia Federal',
      'Edital PF nº 1/2025 (Cebraspe). 120 itens de certo ou errado em 14 disciplinas jurídicas, discursiva e prova oral.'
    ),
  },
  {
    ...common,
    tag: 'pf-escrivao',
    name: 'PF — Escrivão de Polícia Federal',
    shortLabel: 'PF — Escrivão',
    role: 'Escrivão de Polícia Federal',
    blocks: epa(seg('CARGO 15: ESCRIVÃO', 'CARGO 16: AGENTE'), /^(CONTABILIDADE|ARQUIVOLOGIA)/),
    profile: {
      totalQuestions: 120,
      scoringNote: EPA_NOTE,
      disciplines: { 'Bloco I': 60, 'Bloco II': 36, 'Bloco III': 24 },
    },
    description:
      'Conteúdo do edital PF nº 1/2025 (Cebraspe): 120 itens de certo ou errado em três blocos e discursiva.',
    cloud: cloud(
      'PF — Escrivão de Polícia Federal',
      'Edital PF nº 1/2025 (Cebraspe). 120 itens: Bloco I (Português, Direito, Estatística, Lógica), Informática, Contabilidade e Arquivologia.'
    ),
  },
  {
    ...common,
    tag: 'pf-agente-policia',
    name: 'PF — Agente de Polícia Federal',
    shortLabel: 'PF — Agente',
    role: 'Agente de Polícia Federal',
    blocks: epa(seg('CARGO 16: AGENTE', 'CARGO 17: PAPILOSCOPISTA'), /^CONTABILIDADE/),
    profile: {
      totalQuestions: 120,
      scoringNote: EPA_NOTE,
      disciplines: { 'Bloco I': 60, 'Bloco II': 36, 'Bloco III': 24 },
    },
    description:
      'Conteúdo do edital PF nº 1/2025 (Cebraspe): 120 itens de certo ou errado em três blocos e discursiva.',
    cloud: cloud(
      'PF — Agente de Polícia Federal',
      'Edital PF nº 1/2025 (Cebraspe). 120 itens: Bloco I (Português, Direito, Estatística, Lógica), Informática e Contabilidade.'
    ),
  },
  {
    ...common,
    tag: 'pf-papiloscopista',
    name: 'PF — Papiloscopista Policial Federal',
    shortLabel: 'PF — Papiloscopista',
    role: 'Papiloscopista Policial Federal',
    blocks: epa(
      seg('CARGO 17: PAPILOSCOPISTA', 'ANEXO I CRONOGRAMA'),
      /^(BIOLOGIA|FÍSICA|QUÍMICA)/
    ),
    profile: {
      totalQuestions: 120,
      scoringNote: EPA_NOTE,
      disciplines: { 'Bloco I': 60, 'Bloco II': 36, 'Bloco III': 24 },
    },
    description:
      'Conteúdo do edital PF nº 1/2025 (Cebraspe): 120 itens de certo ou errado em três blocos e discursiva.',
    cloud: cloud(
      'PF — Papiloscopista Policial Federal',
      'Edital PF nº 1/2025 (Cebraspe). 120 itens: Bloco I (Português, Direito, Estatística, Lógica), Informática, Biologia, Física e Química.'
    ),
  },
  {
    ...common,
    tag: 'pf-perito-informatica',
    name: 'PF — Perito Criminal Federal (Informática Forense)',
    shortLabel: 'PF — Perito (Informática)',
    role: 'Perito Criminal Federal — Informática Forense',
    blocks: [
      { name: 'Conhecimentos básicos', questions: 50, disciplines: peritoBasico },
      area('CARGO 4: PERITO CRIMINAL FEDERAL – ÁREA 3', 'CARGO 5: PERITO', 'INFORMÁTICA FORENSE'),
    ],
    profile: {
      totalQuestions: 120,
      scoringNote: PER_NOTE,
      disciplines: { 'Conhecimentos básicos': 50, 'Conhecimentos específicos': 70 },
    },
    description:
      'Conteúdo do edital PF nº 1/2025 (Cebraspe), área 3: 50 itens básicos, 70 de informática forense e discursiva.',
    cloud: cloud(
      'PF — Perito Criminal Federal (Informática Forense)',
      'Edital PF nº 1/2025 (Cebraspe), área 3. 120 itens: conhecimentos básicos e informática forense.'
    ),
  },
  {
    ...common,
    tag: 'pf-perito-contabil',
    name: 'PF — Perito Criminal Federal (Contábil-Financeira)',
    shortLabel: 'PF — Perito (Contábil)',
    role: 'Perito Criminal Federal — Contábil-Financeira',
    blocks: [
      { name: 'Conhecimentos básicos', questions: 50, disciplines: peritoBasico },
      area(
        'CARGO 2: PERITO CRIMINAL FEDERAL – ÁREA 1',
        'CARGO 3: PERITO',
        'PERÍCIA CONTÁBIL-FINANCEIRA'
      ),
    ],
    profile: {
      totalQuestions: 120,
      scoringNote: PER_NOTE,
      disciplines: { 'Conhecimentos básicos': 50, 'Conhecimentos específicos': 70 },
    },
    description:
      'Conteúdo do edital PF nº 1/2025 (Cebraspe), área 1: 50 itens básicos, 70 de perícia contábil-financeira e discursiva.',
    cloud: cloud(
      'PF — Perito Criminal Federal (Contábil-Financeira)',
      'Edital PF nº 1/2025 (Cebraspe), área 1. 120 itens: conhecimentos básicos e perícia contábil-financeira.'
    ),
  },
];
// Demais áreas de Perito: [cargo, área no edital, chave da tag, rótulo, matéria]
const PERITOS = [
  [3, 2, 'eletrica-eletronica', 'Engenharia Elétrica/Eletrônica', 'ENGENHARIA ELÉTRICA'],
  [5, 5, 'geologia', 'Geologia Forense', 'GEOLOGIA FORENSE'],
  [6, 7, 'engenharia-civil', 'Engenharia Civil', 'ENGENHARIA CIVIL'],
  [7, 11, 'cartografia', 'Engenharia Cartográfica', 'ENGENHARIA CARTOGRÁFICA'],
  [8, 12, 'medicina-legal', 'Medicina Legal', 'MEDICINA LEGAL'],
  [9, 16, 'fisica', 'Física Forense', 'FÍSICA FORENSE'],
  [10, 17, 'minas', 'Engenharia de Minas', 'ENGENHARIA DE MINAS'],
  [11, 19, 'genetica', 'Genética Forense', 'GENÉTICA FORENSE'],
  [12, 20, 'engenharia-ambiental', 'Engenharia Ambiental', 'ENGENHARIA AMBIENTAL'],
  [13, 21, 'antropologia', 'Antropologia Forense', 'ANTROPOLOGIA FORENSE'],
  [14, 22, 'meio-ambiente', 'Meio Ambiente', 'PERÍCIA AMBIENTAL'],
];
for (const [cargo, ar, key, label, subject] of PERITOS) {
  const next = cargo < 14 ? `CARGO ${cargo + 1}: PERITO` : 'CARGO 15: ESCRIVÃO';
  exams.push({
    ...common,
    tag: `pf-perito-${key}`,
    name: `PF — Perito Criminal Federal (${label})`,
    shortLabel: `PF — Perito (${label})`,
    role: `Perito Criminal Federal — ${label}`,
    blocks: [
      { name: 'Conhecimentos básicos', questions: 50, disciplines: peritoBasico },
      (b => ({
        ...b,
        disciplines: b.disciplines.map(d => ({ name: d.name, items: fineItems(d.body) })),
      }))(area(`CARGO ${cargo}: PERITO CRIMINAL FEDERAL – ÁREA ${ar}`, next, subject)),
    ],
    profile: {
      totalQuestions: 120,
      scoringNote: PER_NOTE,
      disciplines: { 'Conhecimentos básicos': 50, 'Conhecimentos específicos': 70 },
    },
    description: `Conteúdo do edital PF nº 1/2025 (Cebraspe), área ${ar}: 50 itens básicos, 70 de ${label.toLowerCase()} e discursiva.`,
    cloud: cloud(
      `PF — Perito Criminal Federal (${label})`,
      `Edital PF nº 1/2025 (Cebraspe), área ${ar}. 120 itens: conhecimentos básicos e ${label.toLowerCase()}.`
    ),
  });
}
for (const e of exams) {
  e.source = `${e.tag}-2025`;
  e.label = e.name;
  e.sourceLabel = 'Edital PF nº 1/2025 (Cebraspe)';
}

const cat = openCatalog();
for (const e of exams) {
  for (const b of e.blocks)
    if (!b.disciplines.length) throw new Error(`${e.tag}: bloco vazio ${b.name}`);
  const st = addExam(cat.data, e);
  console.log(
    e.tag,
    e.blocks.map(b => `${b.name}: ${b.disciplines.map(d => d.name).join(', ')}`).join(' | '),
    st
  );
}
if (process.argv.includes('--dry')) process.exit(0);
cat.save();
const counts = countsFor(
  cat.data,
  exams.map(e => e.tag)
);
console.log(counts);
if (process.argv.includes('--register')) register(exams, counts);
