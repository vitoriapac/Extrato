// TSE Unificado 2024 (Cebraspe, CPNUJE_24): Analista Judiciário – Área Judiciária e Técnico Judiciário – Área Administrativa.
// Fonte: versão TXT acessível do edital (por isso "abre/fecha parêntese").
import { readFileSync } from 'node:fs';
import { parseDisciplines, openCatalog, addExam } from '../lib/gen-lib.mjs';
import { register, countsFor } from '../lib/register.mjs';

// Texto do edital extraído com scripts/editais/pdf-texto.cjs (ou HTML/TXT da banca), numa pasta fora do git.
const S = process.env.EDITAIS_TXT || '.tmp-editais/';
const t = readFileSync(S + 'tse24.txt', 'utf8')
  .replace(/\r/g, '')
  .replace(/\s*abre\s+parêntese\s*/g, ' (')
  .replace(/\s*fecha\s+parêntese\s*/g, ') ');
const cut = (from, to, start = 0) => {
  const a = t.indexOf(from, start);
  if (a < 0) throw new Error(`início não achado: ${from}`);
  const b = t.indexOf(to, a + from.length);
  if (b < 0) throw new Error(`fim não achado: ${to}`);
  return t.slice(a + from.length, b);
};
const base =
  t.indexOf('CONHECIMENTOS BÁSICOS\n\nLÍNGUA') >= 0
    ? t.indexOf('CONHECIMENTOS BÁSICOS\n\nLÍNGUA')
    : t.lastIndexOf('CONHECIMENTOS BÁSICOS\n', t.indexOf('NOÇÕES DE DIREITO ELEITORAL (APENAS'));
const lp = cut('LÍNGUA PORTUGUESA:', 'NOÇÕES DE DIREITO ELEITORAL (APENAS', base);
const eleit = cut('ÁREA: ADMINISTRATIVA): ', 'NOÇÕES DE DIREITO ADMINISTRATIVO', base);
const adm = cut('ÁREA: JUDICIÁRIA): ', 'NOÇÕES DE DIREITO CONSTITUCIONAL', base);
const constStart = t.indexOf('NOÇÕES DE DIREITO CONSTITUCIONAL', base);
const cons = cut('ÁREA: ADMINISTRATIVA):', 'CONHECIMENTOS ESPECÍFICOS', constStart);
const flat = s => s.replace(/\s+/g, ' ').trim();
const espStart = t.indexOf('CONHECIMENTOS ESPECÍFICOS', constStart);
const ajaj = parseDisciplines(
  cut(
    'ÁREA: JUDICIÁRIA\n',
    'CARGO 19: TÉCNICO JUDICIÁRIO',
    t.indexOf('CARGO 18: ANALISTA JUDICIÁRIO', espStart)
  )
);
const tjaa = parseDisciplines(
  cut(
    'ÁREA: ADMINISTRATIVA\n',
    'CARGO 20: TÉCNICO JUDICIÁRIO',
    t.indexOf('CARGO 19: TÉCNICO JUDICIÁRIO', espStart)
  )
);

const d = (name, body) => ({ name, body: flat(body) });
const NOTE =
  'Itens de certo ou errado. Nos conhecimentos básicos, cada acerto vale 1 ponto e cada erro tira 1; nos específicos, cada acerto vale 2 pontos e cada erro tira 2. É preciso fazer ao menos 10 pontos nos básicos, 40 nos específicos e 55 no total.';
const common = {
  institution: 'tse',
  badge: 'TSE',
  year: 2024,
  idPrefix: 'tse24',
  sourceLabel: 'Edital nº 1/2024 — Concurso Unificado da Justiça Eleitoral (Cebraspe)',
};
const profile = {
  totalQuestions: 120,
  scoringNote: NOTE,
  disciplines: { 'Conhecimentos básicos': 50, 'Conhecimentos específicos': 70 },
  weights: { 'Conhecimentos básicos': 1, 'Conhecimentos específicos': 2 },
};
const cloud = (title, description) => ({
  title,
  banca: 'Cebraspe',
  category: 'tribunais',
  description,
  publishedAt: '2024-05-29T00:00:00Z',
});
const exams = [
  {
    ...common,
    tag: 'tse-analista-judiciario',
    name: 'Justiça Eleitoral — Analista Judiciário (Área Judiciária)',
    shortLabel: 'TSE — Analista Judiciário',
    role: 'Analista Judiciário — Área Judiciária',
    blocks: [
      { name: 'Conhecimentos básicos', questions: 50, disciplines: [d('LÍNGUA PORTUGUESA', lp)] },
      { name: 'Conhecimentos específicos', questions: 70, weight: 2, disciplines: ajaj },
    ],
    profile,
    description:
      'Conteúdo do edital do Concurso Unificado da Justiça Eleitoral 2024 (Cebraspe): 120 itens de certo ou errado, discursiva e títulos.',
    cloud: cloud(
      'Justiça Eleitoral — Analista Judiciário (Área Judiciária)',
      'Concurso Unificado TSE/TREs 2024 (Cebraspe). 50 itens de Português e 70 de Direito Constitucional, Administrativo, Eleitoral, Civil, Processual Civil e Penal.'
    ),
  },
  {
    ...common,
    tag: 'tse-tecnico-administrativo',
    name: 'Justiça Eleitoral — Técnico Judiciário (Área Administrativa)',
    shortLabel: 'TSE — Técnico Administrativo',
    role: 'Técnico Judiciário — Área Administrativa',
    blocks: [
      {
        name: 'Conhecimentos básicos',
        questions: 50,
        disciplines: [
          d('LÍNGUA PORTUGUESA', lp),
          d('DIREITO ELEITORAL', eleit),
          d('DIREITO ADMINISTRATIVO', adm),
          d('DIREITO CONSTITUCIONAL', cons),
        ],
      },
      { name: 'Conhecimentos específicos', questions: 70, weight: 2, disciplines: tjaa },
    ],
    profile,
    description:
      'Conteúdo do edital do Concurso Unificado da Justiça Eleitoral 2024 (Cebraspe): 120 itens de certo ou errado.',
    cloud: cloud(
      'Justiça Eleitoral — Técnico Judiciário (Área Administrativa)',
      'Concurso Unificado TSE/TREs 2024 (Cebraspe). 50 itens básicos (Português e noções de Direito Eleitoral, Administrativo e Constitucional) e 70 de Administração Pública, Gestão de Pessoas e Contratos.'
    ),
  },
];
for (const x of tjaa)
  if (x.name === 'GESTÃO DE CONTRATOS') x.subject = 'gestao-de-contratos-e-materiais';

// Demais 19 cargos. Básicos: Português para todos; Direito Administrativo para todos menos o cargo 18;
// Eleitoral e Constitucional só para os cargos 1 e 19.
const espEnd = t.indexOf(
  'CARGO 1: ANALISTA JUDICIÁRIO',
  t.indexOf('CARGO 21: TÉCNICO JUDICIÁRIO', espStart)
); // o TXT repete os cargos depois
const cargoText = n => {
  const a = t.indexOf(`CARGO ${n}: `, espStart);
  const b = n < 21 ? t.indexOf(`CARGO ${n + 1}: `, a) : espEnd;
  return (
    t
      .slice(a, b)
      .replace('ESPECIALIDADE: ESTATÍSTICAESTATÍSTICA:', '\nESTATÍSTICA:')
      .replace(/^[^\n]*\n(\s*ÁREA:[^\n]*\n)?(\s*ESPECIALIDADE:[^\n]*\n)?/, '')
      // título de disciplina quebrado em duas linhas ("… FISCALIZAÇÃO E\nLEGISLAÇÃO: 1 …")
      .replace(
        /\n([A-ZÁÉÍÓÚÂÊÔÃÕÇ][A-ZÁÉÍÓÚÂÊÔÃÕÇ0-9 ,()/–-]{2,}?)\s*\n(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ][A-ZÁÉÍÓÚÂÊÔÃÕÇ ,()/–-]*:)/g,
        '\n$1 '
      )
  );
};
// disciplinas de obras dos cargos de engenharia numa matéria só; especialidades médicas e de psicologia nas matérias gerais
const SUBJ = [
  [/OBRAS|ORÇAMENTOS|LICITAÇÕES E CONTRATOS|ACESSIBILIDADE/, 'GESTÃO E FISCALIZAÇÃO DE OBRAS'],
  [/^PSIQUIATRA$/, 'MEDICINA'],
  [/^PSICOLOGIA /, 'PSICOLOGIA'],
];
// [cargo, chave da tag, rótulo, papel]
const MORE = [
  [
    1,
    'analista-administrativo',
    'Analista Judiciário (Área Administrativa)',
    'Analista Judiciário — Área Administrativa',
  ],
  ...[
    [2, 'contabilidade', 'Contabilidade'],
    [3, 'arquitetura', 'Arquitetura'],
    [4, 'arquivologia', 'Arquivologia'],
    [5, 'biblioteconomia', 'Biblioteconomia'],
    [6, 'enfermagem', 'Enfermagem'],
    [7, 'engenharia-civil', 'Engenharia Civil'],
    [8, 'engenharia-eletrica', 'Engenharia Elétrica'],
    [9, 'engenharia-mecanica', 'Engenharia Mecânica'],
    [10, 'estatistica', 'Estatística'],
    [11, 'medicina-clinica', 'Medicina (Clínica Médica)'],
    [12, 'medicina-psiquiatria', 'Medicina (Psiquiatria)'],
    [13, 'medicina-trabalho', 'Medicina do Trabalho'],
    [14, 'odontologia', 'Odontologia'],
    [15, 'psicologia', 'Psicologia'],
    [16, 'servico-social', 'Serviço Social'],
    [17, 'tecnologia-informacao', 'Tecnologia da Informação'],
  ].map(([n, k, l]) => [
    n,
    `analista-${k}`,
    `Analista Judiciário (${l})`,
    `Analista Judiciário — ${n === 2 ? 'Área Administrativa' : 'Apoio Especializado'} — ${l}`,
  ]),
  [
    20,
    'tecnico-policia-judicial',
    'Técnico Judiciário (Agente da Polícia Judicial)',
    'Técnico Judiciário — Área Administrativa — Agente da Polícia Judicial',
  ],
  [
    21,
    'tecnico-programacao',
    'Técnico Judiciário (Programação de Sistemas)',
    'Técnico Judiciário — Apoio Especializado — Programação de Sistemas',
  ],
];
for (const [n, key, label, role] of MORE) {
  const esp = parseDisciplines(cargoText(n)).map(x => ({
    ...x,
    subject: SUBJ.find(([re]) => re.test(x.name))?.[1],
  }));
  const basicos =
    n === 1
      ? [
          d('LÍNGUA PORTUGUESA', lp),
          d('DIREITO ELEITORAL', eleit),
          d('DIREITO ADMINISTRATIVO', adm),
          d('DIREITO CONSTITUCIONAL', cons),
        ]
      : [d('LÍNGUA PORTUGUESA', lp), d('DIREITO ADMINISTRATIVO', adm)];
  const analista = n <= 17;
  exams.push({
    ...common,
    tag: `tse-${key}`,
    name: `Justiça Eleitoral — ${label}`,
    shortLabel: `TSE — ${label.replace(/^(Analista|Técnico) Judiciário \((.*)\)$/, '$2')}`,
    role,
    blocks: [
      { name: 'Conhecimentos básicos', questions: 50, disciplines: basicos },
      { name: 'Conhecimentos específicos', questions: 70, weight: 2, disciplines: esp },
    ],
    profile,
    description: `Conteúdo do edital do Concurso Unificado da Justiça Eleitoral 2024 (Cebraspe): 120 itens de certo ou errado${analista ? ', discursiva e títulos' : n === 20 ? ' e teste físico' : ''}.`,
    cloud: cloud(
      `Justiça Eleitoral — ${label}`,
      `Concurso Unificado TSE/TREs 2024 (Cebraspe). 50 itens básicos e 70 específicos: ${esp
        .slice(0, 4)
        .map(x => x.name.toLowerCase())
        .join(', ')}.`
    ),
  });
}
for (const e of exams) {
  e.source = `${e.tag}-2024`;
  e.label = e.name;
}

const cat = openCatalog();
for (const e of exams) {
  for (const b of e.blocks)
    if (!b.disciplines.length) throw new Error(`${e.tag}: bloco vazio ${b.name}`);
  console.log(
    e.tag,
    e.blocks.map(b => `${b.name}: ${b.disciplines.map(x => x.name).join(', ')}`).join(' | '),
    addExam(cat.data, e)
  );
}
if (process.argv.includes('--dry')) {
  for (const s of cat.data.subjects) {
    const xs = s.topics.filter(x => x.id.startsWith('tse24-'));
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
