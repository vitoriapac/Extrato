// Câmara dos Deputados 2025/2026 (Cebraspe): Analista Legislativo (Processo Legislativo e Gestão), Técnico Legislativo
// (Assistente Legislativo e Administrativo) — edital CD nº 1/2025 — e Policial Legislativo Federal (edital CD/PLF nº 1/2026).
// Textos: camara.txt e camara-plf.txt (pdf-texto.cjs).
import { readFileSync } from 'node:fs';
import { desplit, parseDisciplines, openCatalog, addExam } from '../lib/gen-lib.mjs';
import { register, countsFor } from '../lib/register.mjs';

// Texto do edital extraído com scripts/editais/pdf-texto.cjs (ou HTML/TXT da banca), numa pasta fora do git.
const S = process.env.EDITAIS_TXT || '.tmp-editais/';
const noPages = s => s.replace(/\[\[p\d+\]\]\n(\s*\d+\s*\n)?/g, '\n');
const cd = noPages(readFileSync(S + 'camara.txt', 'utf8'));
const plf = noPages(readFileSync(S + 'camara-plf.txt', 'utf8'));
const slice = (t, from, to, start = 0) => {
  const a = t.search(from);
  if (a < 0) throw new Error(`início não achado: ${from}`);
  const rest = t.slice(a + 1);
  const b = rest.search(to);
  if (b < 0) throw new Error(`fim não achado: ${to}`);
  return desplit(
    t
      .slice(a, a + 1 + b)
      .replace(/\s[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{3,}(\s[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{2,}){2,}\sPresidente[\s\S]*$/, '')
      .replace(/^[^\n]*\n/, '')
  ).replace(/(\d) \.(?=\d)/g, '$1.'); // "6. 3" e "1. 1" ficam: parseItems já tolera
};
const cdGerais = parseDisciplines(
  slice(cd, /14\.2\.2 CONHECIMENTOS GERAIS/, /14\.2\.3 CONHECIMENTOS ESP/)
);
// "CÓDIGO DE ÉTICA" no edital cobre Regimento Interno, Regimento Comum e o Código de Ética
const cdAnalista = (ds =>
  ds.map(d =>
    d.name === 'CÓDIGO DE ÉTICA'
      ? { ...d, subject: 'REGIMENTO INTERNO E CÓDIGO DE ÉTICA DA CÂMARA' }
      : d
  ))(
  parseDisciplines(
    slice(
      cd,
      /CARGO 1: ANALISTA LEGISLATIVO – ATRIBUIÇÃO/,
      /CARGO 2: TÉCNICO LEG\s?ISLATIVO – ATRIBUIÇÃO/
    )
  )
);
const cdTecnico = parseDisciplines(
  slice(cd, /CARGO 2: TÉCNICO LEG\s?ISLATIVO – ATRIBUIÇÃO/, /\n ?ANEXO I\b/)
);
const plfGerais = parseDisciplines(
  slice(plf, /20\.2\.2 CONHECIMENTOS GERAIS/, /20\.2\.3 CONHECIMENTOS ESP/)
);
const plfEsp = parseDisciplines(slice(plf, /20\.2\.3 CONHECIMENTOS ESP/, /\n ?ANEXO I\b/));

const NOTE =
  'Itens de certo ou errado: cada acerto vale 1 ponto e cada erro tira 1 ponto. É preciso fazer ao menos 18 pontos nos conhecimentos gerais, 27 nos específicos e 54 no total; há também prova discursiva.';
const profile = {
  totalQuestions: 180,
  scoringNote: NOTE,
  disciplines: { 'Conhecimentos gerais': 90, 'Conhecimentos específicos': 90 },
};
const blocks = (gerais, esp) => [
  { name: 'Conhecimentos gerais', questions: 90, disciplines: gerais },
  { name: 'Conhecimentos específicos', questions: 90, disciplines: esp },
];
const common = { institution: 'camara', badge: 'Câmara', idPrefix: 'camara25' };
const cloud = (title, description, publishedAt) => ({
  title,
  banca: 'Cebraspe',
  category: 'administrativa',
  description,
  publishedAt,
});
const exams = [
  {
    ...common,
    tag: 'camara-analista-legislativo',
    year: 2025,
    name: 'Câmara dos Deputados — Analista Legislativo (Processo Legislativo e Gestão)',
    shortLabel: 'Câmara — Analista Legislativo',
    role: 'Analista Legislativo — Processo Legislativo e Gestão',
    sourceLabel: 'Edital CD nº 1/2025 (Cebraspe)',
    blocks: blocks(cdGerais, cdAnalista),
    profile,
    description:
      'Conteúdo do edital CD nº 1/2025 (Cebraspe): 180 itens de certo ou errado e discursiva.',
    cloud: cloud(
      'Câmara dos Deputados — Analista Legislativo',
      'Edital CD nº 1/2025 (Cebraspe). 90 itens gerais e 90 específicos: Regimento Interno, Constitucional e Processo Legislativo, Ciência Política, Governança e TI.',
      '2025-12-30T00:00:00Z'
    ),
  },
  {
    ...common,
    tag: 'camara-tecnico-legislativo',
    year: 2025,
    name: 'Câmara dos Deputados — Técnico Legislativo (Assistente Legislativo e Administrativo)',
    shortLabel: 'Câmara — Técnico Legislativo',
    role: 'Técnico Legislativo — Assistente Legislativo e Administrativo',
    sourceLabel: 'Edital CD nº 1/2025 (Cebraspe)',
    blocks: blocks(cdGerais, cdTecnico),
    profile,
    description:
      'Conteúdo do edital CD nº 1/2025 (Cebraspe): 180 itens de certo ou errado e discursiva.',
    cloud: cloud(
      'Câmara dos Deputados — Técnico Legislativo',
      'Edital CD nº 1/2025 (Cebraspe). 90 itens gerais e 90 específicos: Administração Geral, Licitações, TI e Estatística, Orçamento.',
      '2025-12-30T00:00:00Z'
    ),
  },
  {
    ...common,
    tag: 'camara-policial-legislativo',
    year: 2026,
    name: 'Câmara dos Deputados — Policial Legislativo Federal',
    shortLabel: 'Câmara — Policial Legislativo',
    role: 'Técnico Legislativo — Policial Legislativo Federal',
    sourceLabel: 'Edital CD/PLF nº 1/2026 (Cebraspe)',
    blocks: blocks(plfGerais, plfEsp),
    profile,
    description:
      'Conteúdo do edital CD/PLF nº 1/2026 (Cebraspe): 180 itens de certo ou errado, discursiva e teste físico.',
    cloud: cloud(
      'Câmara dos Deputados — Policial Legislativo Federal',
      'Edital CD/PLF nº 1/2026 (Cebraspe). 90 itens gerais e 90 específicos: Penal e Processual Penal, Criminologia, Direitos Humanos e Inteligência.',
      '2026-01-23T00:00:00Z'
    ),
  },
];
for (const e of exams) {
  e.source = `${e.tag}-${e.year}`;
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
    const xs = s.topics.filter(x => x.id.startsWith('camara25-'));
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
