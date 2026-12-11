// Receita Federal 2022 (FGV): Auditor-Fiscal e Analista-Tributário. Substitui o blueprint antigo 'receita-federal-afrfb'.
import { readFileSync } from 'node:fs';
import {
  between,
  desplit,
  fgvDisciplines,
  fgvItems,
  openCatalog,
  addExam,
} from '../lib/gen-lib.mjs';
import { register, countsFor, removeBuiltin } from '../lib/register.mjs';

// Texto do edital extraído com scripts/editais/pdf-texto.cjs (ou HTML/TXT da banca), numa pasta fora do git.
const S = process.env.EDITAIS_TXT || '.tmp-editais/';
// Restos que a junção automática não pega: dígitos partidos ("1 5.") e preposições com a inicial solta ("D a").
const t = desplit(readFileSync(S + 'rfb22.txt', 'utf8'))
  .replace(/(\d) (\d)\./g, '$1$2.')
  .replace(/\b([DN]) ([ao]s?) /g, '$1$2 ')
  .replaceAll('modo s', 'modos')
  .replaceAll('da dos', 'dados')
  .replaceAll('troc as', 'trocas')
  .replaceAll('da s ', 'das ')
  .replaceAll('aversão à perda ,', 'aversão à perda,')
  // numeração no formato "1. - Tema", "4.7. – Tema" e "Veículos.3. Tema"
  .replace(/(\d+(?:\.\d+)*)\.?\s*[–-]\s+(?=\p{Lu})/gu, '$1 ')
  .replace(/(\p{L})\.(\d+\.\s)/gu, '$1. $2')
  .replace(/,\s*[–-]\s+/g, ', ');
const anexo = t.slice(t.indexOf('ANEXO I – CONTEÚDO PROGRAMÁTICO'), t.indexOf('ANEXO II'));
const afBas = between(anexo, 'MÓDULO I – CONHECIMENTOS BÁSICOS', 'MÓDULO II');
const afEsp = between(anexo, 'MÓDULO II – CONHECIMENTOS ESPECÍFICOS', 'ANALISTA - TRIBUTÁRIO');
const atStart = anexo.indexOf('ANALISTA - TRIBUTÁRIO');
const atBas = between(anexo, 'MÓDULO I – CONHECIMENTOS BÁSICOS', 'MÓDULO II', atStart);
const atEsp = anexo.slice(anexo.indexOf('MÓDULO II – CONHECIMENTOS ESPECÍFICOS', atStart));

// [nome no edital, matéria do catálogo, questões]
const SUBJ = {
  'Língua Portuguesa': 'LÍNGUA PORTUGUESA',
  'Língua Inglesa': 'LÍNGUA INGLESA',
  'Raciocínio Lógico - Matemático': 'RACIOCÍNIO LÓGICO',
  'Raciocínio Lógico - Matemático e Estatística': 'RACIOCÍNIO LÓGICO',
  Estatística: 'ESTATÍSTICA',
  'Economia e Finanças Públicas': 'ECONOMIA E FINANÇAS PÚBLICAS',
  'Administração Geral': 'ADMINISTRAÇÃO GERAL',
  'Administração Pública': 'ADMINISTRAÇÃO PÚBLICA',
  Auditoria: 'AUDITORIA',
  'Contabilidade Geral e Pública': 'CONTABILIDADE',
  'Contabilidade Geral': 'CONTABILIDADE',
  'Fluência em dados': 'FLUÊNCIA EM DADOS',
  'Direito Administrativo': 'DIREITO ADMINISTRATIVO',
  'Direito Constitucional': 'DIREITO CONSTITUCIONAL',
  'Direito Previdenciário': 'direito-previdenciario',
  'Direito Tributário': 'DIREITO TRIBUTÁRIO',
  'Legislação Tributária': 'LEGISLAÇÃO TRIBUTÁRIA',
  'Comércio Internacional': 'COMÉRCIO INTERNACIONAL',
  'Legislação Aduaneira': 'LEGISLAÇÃO ADUANEIRA',
};
const block = (segment, defs) => {
  const ds = fgvDisciplines(
    segment,
    defs.map(d => d[0])
  );
  return defs.map(([name, questions, split], i) => {
    const d = ds[i];
    // Disciplinas que juntam duas matérias no edital: separa o conteúdo no subtítulo da segunda.
    const parts = split
      ? [
          [split[0], d.body.slice(0, d.body.search(split[2]))],
          [split[1], d.body.slice(d.body.search(split[2]))],
        ]
      : [[name, d.body]];
    return {
      name,
      questions,
      disciplines: parts.map(([n, body]) => ({
        name: n,
        subject: SUBJ[n],
        items: fgvItems(
          body.replace(/^(Direito Tributário|Administração Pública|Previdenciário)\s*:\s*/, '')
        )
          .filter(x => !/^Observação/.test(x))
          .map(x => x.replace(/\.\s\d+$/, '')),
      })),
    };
  });
};

const af = [
  ...block(afBas, [
    ['Língua Portuguesa', 10],
    ['Língua Inglesa', 8],
    ['Raciocínio Lógico - Matemático', 8],
    ['Estatística', 6],
    ['Economia e Finanças Públicas', 6],
    ['Administração Geral', 8],
    ['Administração Pública', 8],
    ['Auditoria', 8],
    ['Contabilidade Geral e Pública', 8],
    ['Fluência em dados', 10],
  ]),
  ...block(afEsp, [
    ['Direito Administrativo', 8],
    ['Direito Constitucional', 8],
    ['Direito Previdenciário', 8],
    ['Direito Tributário', 10],
    ['Legislação Tributária', 8],
    ['Comércio Internacional', 8],
    ['Legislação Aduaneira', 10],
  ]),
];
const at = [
  ...block(atBas, [
    ['Língua Portuguesa', 15],
    ['Língua Inglesa', 10],
    ['Raciocínio Lógico - Matemático e Estatística', 10],
    ['Contabilidade Geral', 10],
    [
      'Administração Geral e Pública',
      10,
      ['Administração Geral', 'Administração Pública', /Administração Pública\s*:/],
    ],
    ['Fluência em dados', 15],
  ]),
  ...block(atEsp, [
    ['Direito Constitucional', 14],
    ['Direito Administrativo', 12],
    [
      'Direito Tributário e Previdenciário',
      16,
      ['Direito Tributário', 'Direito Previdenciário', /Previdenciário\s*:/],
    ],
    ['Legislação Tributária', 14],
    ['Legislação Aduaneira', 14],
  ]),
];

const NOTE =
  'Questões de múltipla escolha valendo 1 ponto cada. É preciso acertar ao menos 50% dos conhecimentos básicos, 50% dos específicos e não zerar nenhuma disciplina.';
const profile = blocks => ({
  totalQuestions: blocks.reduce((n, b) => n + b.questions, 0),
  scoringNote: NOTE,
  disciplines: Object.fromEntries(blocks.map(b => [b.name, b.questions])),
});
const common = {
  institution: 'rfb',
  badge: 'RFB',
  year: 2022,
  idPrefix: 'rfb22',
  sourceLabel: 'Edital RFB nº 1/2022 (FGV)',
};
const cloud = (title, description) => ({
  title,
  banca: 'FGV',
  category: 'fiscal',
  description,
  publishedAt: '2022-12-09T00:00:00Z',
});
const exams = [
  {
    ...common,
    tag: 'rfb-auditor-fiscal',
    name: 'Receita Federal — Auditor-Fiscal',
    shortLabel: 'RFB — Auditor-Fiscal',
    role: 'Auditor-Fiscal da Receita Federal do Brasil',
    blocks: af,
    profile: profile(af),
    description:
      'Conteúdo do edital RFB nº 1/2022 (FGV): 140 questões em 17 disciplinas e duas questões discursivas.',
    cloud: cloud(
      'Receita Federal — Auditor-Fiscal',
      'Edital RFB nº 1/2022 (FGV). 80 questões básicas (inclui Auditoria, Economia e Fluência em Dados) e 60 específicas (Tributário, Aduaneiro, Comércio Internacional).'
    ),
  },
  {
    ...common,
    tag: 'rfb-analista-tributario',
    name: 'Receita Federal — Analista-Tributário',
    shortLabel: 'RFB — Analista-Tributário',
    role: 'Analista-Tributário da Receita Federal do Brasil',
    blocks: at,
    profile: profile(at),
    description:
      'Conteúdo do edital RFB nº 1/2022 (FGV): 140 questões em 11 disciplinas e uma questão discursiva.',
    cloud: cloud(
      'Receita Federal — Analista-Tributário',
      'Edital RFB nº 1/2022 (FGV). 70 questões básicas e 70 específicas (Constitucional, Administrativo, Tributário e Previdenciário, Legislação Tributária e Aduaneira).'
    ),
  },
];
for (const e of exams) {
  e.source = `${e.tag}-2022`;
  e.label = e.name;
}

const cat = openCatalog();
for (const e of exams) {
  if (e.profile.totalQuestions !== 140)
    throw new Error(`${e.tag}: ${e.profile.totalQuestions} questões`);
  for (const b of e.blocks)
    for (const d of b.disciplines)
      if (!d.items.length) throw new Error(`${e.tag}: ${d.name} sem itens`);
  console.log(e.tag, addExam(cat.data, e));
}
if (process.argv.includes('--dry')) {
  for (const s of cat.data.subjects) {
    const xs = s.topics.filter(x => x.id.startsWith('rfb22-'));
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
if (process.argv.includes('--register')) {
  removeBuiltin('receita-federal-afrfb');
  register(exams, counts);
}
