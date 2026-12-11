// Correios 2024 (IBFC): Agente de Correios – Carteiro (edital 270/2024) e Analista de Correios (edital 271/2024),
// uma entrada por especialidade do Analista. Textos: correios-carteiro.txt e correios-analista.txt (pdf-texto.cjs).
import { readFileSync } from 'node:fs';
import {
  between,
  desplit,
  parseDisciplines,
  parseItems,
  openCatalog,
  addExam,
} from '../lib/gen-lib.mjs';
import { register, countsFor } from '../lib/register.mjs';

// Texto do edital extraído com scripts/editais/pdf-texto.cjs (ou HTML/TXT da banca), numa pasta fora do git.
const S = process.env.EDITAIS_TXT || '.tmp-editais/';
// tira o cabeçalho de página e junta "2 ." → "2." (senão a numeração quebra)
const clean = s =>
  desplit(s.replace(/\[\[p\d+\]\][\s\S]*?Página \d+ de \d+\s*/g, '\n')).replace(
    /(\d) \.(?=\s)/g,
    '$1.'
  );
const carteiro = clean(readFileSync(S + 'correios-carteiro.txt', 'utf8'));
const analista = clean(readFileSync(S + 'correios-analista.txt', 'utf8'));

const SUBJ = {
  'CONHECIMENTOS GERAIS': 'GEOGRAFIA DO BRASIL',
  'CÓDIGO DE CONDUTA ÉTICA E INTEGRIDADE': 'CÓDIGO DE CONDUTA DOS CORREIOS',
};
const withSubject = ds => ds.map(d => ({ ...d, subject: SUBJ[d.name] || d.subject }));
const blocksOf = (ds, defs) =>
  defs.map(([name, questions, weight, match]) => ({
    name,
    questions,
    weight,
    disciplines: ds.filter(d => match.test(d.name)),
  }));

// Carteiro
const cartDs = withSubject(
  parseDisciplines(between(carteiro, 'AGENTE DE CORREIOS - CARTEIRO', 'ANEXO V'))
);
const CART = [
  ['Língua Portuguesa', 15, 2, /^LÍNGUA PORTUGUESA/],
  ['Matemática', 10, 1.5, /^MATEMÁTICA/],
  ['Noções de Informática', 10, 0.5, /^NOÇÕES DE INFORMÁTICA/],
  ['Conhecimentos Gerais', 10, 0.5, /^CONHECIMENTOS GERAIS/],
  ['Código de Conduta Ética e Integridade', 5, 1, /^CÓDIGO DE CONDUTA/],
];

// Analista: básicos comuns + específicos da especialidade
const anBase = analista.indexOf('ANALISTA DE CORREIOS - NÍVEL SUPERIOR');
const anBasicos = withSubject(
  parseDisciplines(
    between(analista, 'ANALISTA DE CORREIOS - NÍVEL SUPERIOR', 'CONHECIMENTOS ESPECÍFICOS:')
  )
);
const espSeg = analista.slice(
  analista.indexOf('CONHECIMENTOS ESPECÍFICOS:', anBase),
  analista.indexOf('ANEXO V', anBase)
);
// [tag, rótulo, início do título no edital, matéria]
const ESP = [
  ['advogado', 'Advogado', 'ADVOGADO:', 'DIREITO (ADVOCACIA EMPRESARIAL)'],
  [
    'desenvolvimento',
    'Analista de Sistemas — Desenvolvimento',
    'ANALISTA DE SISTEMA – DESENVOLVIMENTO DE SISTEMAS',
    'DESENVOLVIMENTO DE SISTEMAS E DADOS',
  ],
  [
    'infraestrutura-ti',
    'Analista de Sistemas — Produção, Redes, Banco de Dados e Suporte',
    'ANALISTA DE SISTEMA – PRODUÇÃO',
    'INFRAESTRUTURA E GOVERNANÇA DE TI',
  ],
  ['arquiteto', 'Arquiteto', 'ARQUITETO:', 'ARQUITETURA E URBANISMO'],
  ['arquivologia', 'Arquivista', 'ARQUIVOLOGIA', 'arquivologia'],
  ['assistente-social', 'Assistente Social', 'ASSISTENTE SOCIAL:', 'SERVIÇO SOCIAL'],
  ['eng-civil', 'Engenheiro Civil', 'ENGENHEIRO – ENGENHARIA CIVIL', 'ENGENHARIA CIVIL'],
  [
    'eng-producao',
    'Engenheiro de Produção',
    'ENGENHEIRO – ENGENHARIA DE PRODUÇÃO',
    'ENGENHARIA DE PRODUÇÃO',
  ],
  [
    'eng-eletrica',
    'Engenheiro Eletricista',
    'ENGENHEIRO – ENGENHARIA ELÉTRICA',
    'ENGENHARIA ELÉTRICA',
  ],
  [
    'eng-eletronica',
    'Engenheiro Eletrônico',
    'ENGENHEIRO – ENGENHARIA ELETRÔNICA',
    'ENGENHARIA ELETRÔNICA',
  ],
  [
    'eng-mecanica',
    'Engenheiro Mecânico',
    'ENGENHEIRO – ENGENHARIA MECÂNICA',
    'ENGENHARIA MECÂNICA',
  ],
  [
    'eng-telecom',
    'Engenheiro de Redes de Comunicação e Telecomunicações',
    'ENGENHEIRO – ENGENHARIA DE REDES',
    'ENGENHARIA DE TELECOMUNICAÇÕES',
  ],
];
const starts = ESP.map(e => {
  const i = espSeg.indexOf(e[2]);
  if (i < 0) throw new Error(`especialidade não achada: ${e[2]}`);
  return i;
});
const espBody = i => {
  const seg = espSeg.slice(starts[i], i + 1 < ESP.length ? starts[i + 1] : undefined);
  return seg
    .slice(seg.search(/:\s*\n\s*1\./) + 1)
    .replace(/\s+/g, ' ')
    .trim(); // pula o título (às vezes em duas linhas)
};
const AN = [
  ['Língua Portuguesa', 10, 1, /^LÍNGUA PORTUGUESA/],
  ['Matemática', 5, 0.5, /^MATEMÁTICA/],
  ['Noções de Informática', 10, 0.5, /^NOÇÕES DE INFORMÁTICA/],
  ['Código de Conduta Ética e Integridade', 5, 0.5, /^CÓDIGO DE CONDUTA/],
];

const common = { institution: 'correios', badge: 'Correios', year: 2024, idPrefix: 'correios24' };
const cloud = (title, description) => ({
  title,
  banca: 'IBFC',
  category: 'administrativa',
  description,
  publishedAt: '2024-10-09T00:00:00Z',
});
const weightsOf = blocks => Object.fromEntries(blocks.map(b => [b.name, b.weight]));
const cartBlocks = blocksOf(cartDs, CART);
const exams = [
  {
    ...common,
    tag: 'correios-carteiro',
    name: 'Correios — Agente de Correios (Carteiro)',
    shortLabel: 'Correios — Carteiro',
    role: 'Agente de Correios — Carteiro',
    sourceLabel: 'Edital Correios nº 270/2024 (IBFC)',
    blocks: cartBlocks,
    profile: {
      totalQuestions: 50,
      disciplines: Object.fromEntries(CART.map(c => [c[0], c[1]])),
      weights: weightsOf(cartBlocks),
      scoringNote:
        'Questões de múltipla escolha com pesos diferentes por disciplina, somando 60 pontos. É preciso um mínimo em cada disciplina (12 em Português, 6 em Matemática, 2 nas demais) e 30 pontos no total.',
    },
    description:
      'Conteúdo do edital Correios nº 270/2024 (IBFC): 50 questões objetivas em cinco disciplinas.',
    cloud: cloud(
      'Correios — Agente de Correios (Carteiro)',
      'Edital Correios nº 270/2024 (IBFC). 50 questões: Português, Matemática, Informática, Conhecimentos Gerais (Geografia do Brasil) e Código de Conduta.'
    ),
  },
];
ESP.forEach(([key, label, , subject], i) => {
  const blocks = [
    ...blocksOf(anBasicos, AN),
    {
      name: 'Conhecimentos Específicos',
      questions: 20,
      weight: 2,
      disciplines: [{ name: label, subject, items: parseItems(espBody(i)) }],
    },
  ];
  exams.push({
    ...common,
    tag: `correios-analista-${key}`,
    name: `Correios — Analista (${label})`,
    shortLabel: `Correios — ${label}`,
    role: `Analista de Correios — ${label}`,
    sourceLabel: 'Edital Correios nº 271/2024 (IBFC)',
    blocks,
    profile: {
      totalQuestions: 50,
      disciplines: Object.fromEntries(blocks.map(b => [b.name, b.questions])),
      weights: weightsOf(blocks),
      scoringNote:
        'Questões de múltipla escolha com pesos diferentes, somando 60 pontos; os conhecimentos específicos valem 2 pontos por questão. É preciso 16 pontos nos específicos, um mínimo em cada disciplina básica e 30 pontos no total. Há também prova discursiva.',
    },
    description: `Conteúdo do edital Correios nº 271/2024 (IBFC), especialidade ${label}: 50 questões e discursiva.`,
    cloud: cloud(
      `Correios — Analista (${label})`,
      `Edital Correios nº 271/2024 (IBFC), ${label}. 30 questões básicas e 20 específicas, que valem o dobro.`
    ),
  });
});
for (const e of exams) {
  e.source = `${e.tag}-2024`;
  e.label = e.name;
}

const cat = openCatalog();
for (const e of exams) {
  for (const b of e.blocks)
    for (const d of b.disciplines)
      if (!(d.items || parseItems(d.body)).length) throw new Error(`${e.tag}: ${b.name} vazio`);
  for (const b of e.blocks)
    if (!b.disciplines.length) throw new Error(`${e.tag}: bloco vazio ${b.name}`);
  console.log(e.tag, addExam(cat.data, e));
}
if (process.argv.includes('--dry')) {
  for (const s of cat.data.subjects) {
    const xs = s.topics.filter(x => x.id.startsWith('correios24-'));
    if (xs.length)
      console.log(`## ${s.id} (${xs.length})\n  ` + xs.map(x => x.name.slice(0, 110)).join('\n  '));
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
