// Petrobras (Cebraspe): PSP RH 2023.2 nível técnico (16 ênfases, edital nº 1 – PETROBRAS/PSP 23.2, versão atualizada
// pela retificação 3) e PSP RH 2021.1 nível superior (24 ênfases, edital nº 1 – PETROBRAS/PSP1 2021).
// Textos: petro23.txt e petro21.txt (pdf-texto.cjs dos PDFs do CDN do Cebraspe).
import { readFileSync } from 'node:fs';
import {
  between,
  desplit,
  fgvItems,
  fineItems as fine,
  parseDisciplines,
  slug,
  openCatalog,
  addExam,
} from '../lib/gen-lib.mjs';
import { register, countsFor } from '../lib/register.mjs';

const S = process.env.EDITAIS_TXT || '.tmp-editais/';
const load = f =>
  desplit(
    readFileSync(S + f, 'utf8').replace(/\[\[p\d+\]\]\s*(\d+\s*\n)?\s*(PÚBLICA\s*\n)?/g, ' ')
  ); // marcador, número e cabeçalho da página
const t23 = load('petro23.txt');
const t21 = load('petro21.txt');

// "1Tecnologia Mecânica; 2Ensaios" → "1 Tecnologia…" (senão a numeração não é reconhecida)
const items = body =>
  fgvItems(
    body
      .replace(/(^|[\s;.])(\d{1,2})(?=\p{Lu})/gu, '$1$2 ')
      .replace(/\s+/g, ' ')
      .trim()
  );

// Ênfases: "ÊNFASE n: NOME – BLOCO I: …" até a próxima ênfase; cada ênfase vira uma disciplina (blocos I a III juntos).
function enfases(text) {
  const re = /ÊNFASE\s*(\d+)\s*:\s*([^\n]+?)\s*–\s*BLOCO\s*I\s*:/g;
  const found = [];
  let m;
  while ((m = re.exec(text)))
    found.push({
      n: +m[1],
      name: m[2].replace(/\s+/g, ' ').trim(),
      at: m.index,
      start: m.index + m[0].length,
    });
  return found.map((f, i) => {
    const body = text.slice(
      f.start,
      i + 1 < found.length ? found[i + 1].at : text.search(/ANEXO\s+[IV ]+\s*[-–]\s*CRONOGRAMA/)
    );
    const blocos = body.split(/BLOCO\s*I{1,3}\s*:/).map(fine);
    return { ...f, items: blocos.flat() };
  });
}

// Matéria por ênfase: reaproveita as do catálogo quando é a mesma área.
const SUBJ = [
  [/^ENFERMAGEM DO TRABALHO$/, 'ENFERMAGEM'],
  [/^SEGURANÇA DO TRABALHO$/, 'SEGURANÇA DO TRABALHO'],
  [/^ENGENHARIA CIVIL$/, 'ENGENHARIA CIVIL'],
  [/^ENGENHARIA DE SEGURANÇA DO TRABALHO$/, 'ENGENHARIA DE SEGURANÇA DO TRABALHO'],
  [/^ADMINISTRAÇÃO$/, 'ADMINISTRAÇÃO'],
  [/^ECONOMIA$/, 'ECONOMIA'],
];
const fix = s =>
  s
    .replace(/QUÍMICO DE PETRÓLEO/, 'QUÍMICA DE PETRÓLEO')
    .replace(/TERMINAS E DUTOS/, 'TERMINAIS E DUTOS')
    .replace(/CONTROL E/, 'CONTROLE');
const subjectOf = name =>
  (SUBJ.find(([re]) => re.test(name)) || [])[1] || `PETROBRAS — ${name.replace(/\s*–\s*/g, ' — ')}`;
const label = name =>
  name
    .toLowerCase()
    .replace(/(^|\s|—|–|\()\p{L}/gu, c => c.toUpperCase())
    .replace(/\b(De|Da|Do|Das|Dos|E)\b/g, w => w.toLowerCase());

const common = { institution: 'petrobras', badge: 'Petrobras', reuseByName: true };
const exams = [];

// 2023.2 — nível técnico: 40 itens básicos (Português e Matemática) e 60 específicos
const bas23 = parseDisciplines(
  between(
    t23,
    'CONHECIMENTOS BÁSICOS',
    'CONHECIMENTOS ESPECÍFICOS',
    t23.indexOf('OBJETOS DE AVALIAÇÃO')
  )
).map(d => ({ name: d.name.replace('MATEMÁTIC A', 'MATEMÁTICA'), items: items(d.body) }));
const esp23 = enfases(t23.slice(t23.indexOf('OBJETOS DE AVALIAÇÃO')));
if (esp23.length !== 16) throw new Error(`2023.2: esperava 16 ênfases, achei ${esp23.length}`);
for (const e of esp23) {
  const name = fix(e.name.toUpperCase());
  const lbl = label(name);
  const tag = `petrobras-tecnico-${slug(name).replace(/^operacao-de-lastro$/, 'lastro')}`; // senão "operacao" é prefixo dela
  exams.push({
    ...common,
    tag,
    year: 2024,
    idPrefix: 'petro23',
    name: `Petrobras — Técnico (${lbl})`,
    shortLabel: `Petrobras — Técnico ${lbl}`,
    role: `Profissional Petrobras de Nível Técnico Júnior — ${lbl}`,
    sourceLabel: 'Edital nº 1 – Petrobras/PSP RH 2023.2 (Cebraspe)',
    blocks: [
      { name: 'Conhecimentos básicos', questions: 40, disciplines: bas23 },
      {
        name: 'Conhecimentos específicos',
        questions: 60,
        disciplines: [{ name: lbl, subject: subjectOf(name), items: e.items }],
      },
    ],
    profile: {
      totalQuestions: 100,
      disciplines: { 'Conhecimentos básicos': 40, 'Conhecimentos específicos': 60 },
      scoringNote:
        'Itens de certo ou errado: cada acerto vale 1 ponto e cada erro tira 1 ponto. É preciso ao menos 8 pontos nos básicos, 18 nos específicos e 30 no total.',
    },
    description: `Conteúdo do edital nº 1 – Petrobras/PSP RH 2023.2 (Cebraspe), ênfase ${lbl}: 100 itens de certo ou errado.`,
    cloud: {
      title: `Petrobras — Técnico (${lbl})`,
      banca: 'Cebraspe',
      category: 'administrativa',
      publishedAt: '2023-12-20T00:00:00Z',
      description: `Edital nº 1 – Petrobras/PSP RH 2023.2 (Cebraspe), nível técnico, ênfase ${lbl}. 40 itens de Português e Matemática e 60 específicos.`,
    },
  });
}

// 2021 — nível superior: 50 itens básicos (Português e Inglês) e 70 específicos
const b21 = t21.slice(t21.indexOf('ANEXO III – OBJETOS DE AVALIAÇÃO'));
const bas21 = [
  {
    name: 'LÍNGUA PORTUGUESA',
    items: items(
      between(b21, 'LÍNGUA PORTUGUESA', 'LÍNGUA INGLESA')
        .replace(/^LÍNGUA PORTUGUESA/, '')
        .replace(/ 33 (?=tipos)/, ' ')
    ),
  },
  {
    name: 'LÍNGUA INGLESA',
    items: items(
      between(b21, 'LÍNGUA INGLESA', 'CONHECIMENTOS ESPECÍFICOS').replace(/^LÍNGUA INGLESA/, '')
    ),
  },
];
const esp21 = enfases(b21);
if (esp21.length !== 24) throw new Error(`2021: esperava 24 ênfases, achei ${esp21.length}`);
for (const e of esp21) {
  const name = fix(e.name.toUpperCase());
  const lbl = label(name);
  const tag = `petrobras-superior-${slug(name)}`;
  exams.push({
    ...common,
    tag,
    year: 2022,
    idPrefix: 'petro21',
    name: `Petrobras — Nível Superior (${lbl})`,
    shortLabel: `Petrobras — ${lbl}`,
    role: `Profissional Petrobras de Nível Superior Júnior — ${lbl}`,
    sourceLabel: 'Edital nº 1 – Petrobras/PSP RH 2021.1 (Cebraspe)',
    blocks: [
      { name: 'Conhecimentos básicos', questions: 50, disciplines: bas21 },
      {
        name: 'Conhecimentos específicos',
        questions: 70,
        disciplines: [{ name: lbl, subject: subjectOf(name), items: e.items }],
      },
    ],
    profile: {
      totalQuestions: 120,
      disciplines: { 'Conhecimentos básicos': 50, 'Conhecimentos específicos': 70 },
      scoringNote:
        'Itens de certo ou errado: cada acerto vale 1 ponto e cada erro tira 1 ponto. É preciso ao menos 10 pontos nos básicos, 21 nos específicos e 36 no total.',
    },
    description: `Conteúdo do edital nº 1 – Petrobras/PSP RH 2021.1 (Cebraspe), ênfase ${lbl}: 120 itens de certo ou errado.`,
    cloud: {
      title: `Petrobras — Nível Superior (${lbl})`,
      banca: 'Cebraspe',
      category: 'administrativa',
      publishedAt: '2021-12-15T00:00:00Z',
      description: `Edital nº 1 – Petrobras/PSP RH 2021.1 (Cebraspe), nível superior, ênfase ${lbl}. 50 itens de Português e Inglês e 70 específicos.`,
    },
  });
}
for (const e of exams) {
  e.source = `${e.tag}-${e.year}`;
  e.label = e.name;
}
if (new Set(exams.map(e => e.tag)).size !== exams.length) throw new Error('tags repetidas');

const cat = openCatalog();
for (const e of exams) {
  for (const b of e.blocks)
    for (const d of b.disciplines)
      if (!d.items.length) throw new Error(`${e.tag}: ${d.name} vazio`);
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
      const xs = s.topics.filter(x => /^petro2[13]-/.test(x.id));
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
