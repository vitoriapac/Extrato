// Transpetro 2026 (Cesgranrio): quatro editais de abertura.
//   tp1 = nº 01 PSP/MAR-2026.1 (8 cargos de nível médio embarcados)  tp2 = nº 02 PSP/MAR-2026.2 (2 cargos de oficial)
//   tp3 = nº 03 PSP/TERRA/NÍVEL MÉDIO-2026.3 (18 ênfases técnicas)   tp4 = nº 04 PSP/TERRA/NÍVEL SUPERIOR-2026.4 (33 ênfases)
// Textos: tp1.txt…tp4.txt (pdf-texto.cjs dos PDFs do portal concursos.cesgranrio.org.br/portal/avaliacoes/22).
// Cada cargo/ênfase vira uma disciplina de conhecimentos específicos; os conhecimentos gerais vêm por disciplina.
import { readFileSync } from 'node:fs';
import { desplit, fgvItems, fineItems, slug, openCatalog, addExam } from '../lib/gen-lib.mjs';
import { register, countsFor } from '../lib/register.mjs';

const S = process.env.EDITAIS_TXT || '.tmp-editais/';
// só o Anexo IV (conteúdos), sem marcador nem número de página
const annex = f => {
  const t = readFileSync(S + f, 'utf8');
  return desplit(
    t
      .slice(t.indexOf('ANEXO IV - CONTEÚDOS PROGRAMÁTICOS'), t.indexOf('ANEXO V - CRONOGRAMA'))
      .replace(/\[\[p\d+\]\]\s*\d*\s*\n/g, ' ')
  );
};
const sp = w =>
  w
    .split('')
    .map(c => (c === ' ' ? '\\s+' : `${c}\\s?`))
    .join(''); // título com letras partidas ("PORTUGUE SA")
const section = (t, title, next) => {
  const a = t.search(new RegExp(sp(title) + ':?'));
  if (a < 0) throw new Error(`não achei ${title}`);
  const rest = t.slice(a);
  const head = rest.match(new RegExp(sp(title) + ':?'))[0].length;
  const b = next.map(n => rest.slice(head).search(new RegExp(n))).filter(x => x >= 0);
  return rest
    .slice(head, head + (b.length ? Math.min(...b) : undefined))
    .replace(/\s+/g, ' ')
    .trim();
};
const basic = (t, title, next, name = title) => ({
  name,
  items: fgvItems(section(t, title, next)),
});

// Cargos/ênfases: "CARGO: NOME" ou "ÊNFASE n: NOME" (o PDF às vezes parte o número: "ÊNFASE 1 4:")
function units(t, kind) {
  const re =
    kind === 'cargo'
      ? /\nCARGO\s*:\s*([^\n]+)/g
      : /\n\s*Ê\s?N\s?F\s?A\s?S\s?E\s*(\d)\s?(\d)?\s*:\s*([^\n]+)/g;
  const espAt = t.search(/CONHECIMENTOS ESPECÍFICOS/);
  const found = [];
  let m;
  while ((m = re.exec(t)))
    if (m.index > espAt)
      found.push({
        name: (kind === 'cargo' ? m[1] : m[3]).replace(/\s+/g, ' ').trim(),
        n: kind === 'cargo' ? found.length + 1 : +(m[1] + (m[2] || '')),
        at: m.index,
        start: m.index + m[0].length,
      });
  return found.map((f, i) => ({
    ...f,
    items: fineItems(t.slice(f.start, i + 1 < found.length ? found[i + 1].at : undefined)),
  }));
}

const fix = s =>
  s
    .toUpperCase()
    .replace(/\s*[–-]\s*/g, ' – ')
    .replace('NEGÓCIO S', 'NEGÓCIOS')
    .replace('MANUT ENÇÃO', 'MANUTENÇÃO')
    .replace('EDIFIC AÇÕES', 'EDIFICAÇÕES')
    .replace('SEGURANÇ A', 'SEGURANÇA')
    .trim();
const label = name =>
  name
    .toLowerCase()
    .replace(/(^|\s|–|\()\p{L}/gu, c => c.toUpperCase())
    .replace(/\b(De|Da|Do|Das|Dos|E)\b/g, w => w.toLowerCase())
    .replace(/\bSap\b/, 'SAP');
// Matérias que o catálogo já tem; as demais ficam como "Transpetro — <ênfase>"
const SUBJ = [
  [/^ENFERMAGEM DO TRABALHO$/, 'ENFERMAGEM'],
  [/^CONTABILIDADE$/, 'CONTABILIDADE'],
  [/^ENGENHARIA CIVIL$/, 'ENGENHARIA CIVIL'],
  [/^ENGENHARIA ELÉTRICA$/, 'ENGENHARIA ELÉTRICA'],
  [/^ENGENHARIA MECÂNICA$/, 'ENGENHARIA MECÂNICA'],
  [/^ENGENHARIA DE PRODUÇÃO$/, 'ENGENHARIA DE PRODUÇÃO'],
  [/^ENGENHARIA DE SEGURANÇA DO TRABALHO$/, 'ENGENHARIA DE SEGURANÇA DO TRABALHO'],
  [/^ADMINISTRAÇÃO$/, 'ADMINISTRAÇÃO'],
  [/^ADVOCACIA$/, 'DIREITO (ADVOCACIA EMPRESARIAL)'],
  [/^MEDICINA DO TRABALHO$/, 'MEDICINA'],
  [/^PSICOLOGIA$/, 'PSICOLOGIA'],
  [/^SERVIÇO SOCIAL$/, 'SERVIÇO SOCIAL'],
  [/^COMUNICAÇÃO SOCIAL/, 'COMUNICAÇÃO SOCIAL'],
  [/^CIÊNCIA DE DADOS$/, 'CIÊNCIA DE DADOS'],
];
const subjectOf = name =>
  (SUBJ.find(([re]) => re.test(name)) || [])[1] || `TRANSPETRO — ${name.replace(/ – /g, ' — ')}`;

const common = { institution: 'transpetro', badge: 'Transpetro', year: 2026, reuseByName: true };
const NOTE = (n, min) =>
  `Questões de múltipla escolha, cada uma valendo 1 ponto (${n} no total). Há nota mínima nos conhecimentos gerais e nos específicos${min ? `; ${min}` : ''}.`;
const exams = [];
const add = ({ tag, edital, short, role, idPrefix, gerais, gQ, espQ, unit, note }) => {
  const lbl = label(fix(unit.name));
  const name = `Transpetro — ${short} (${lbl})`;
  exams.push({
    ...common,
    tag,
    idPrefix,
    name,
    label: name,
    shortLabel: `Transpetro — ${lbl}`,
    role: `${role} — ${lbl}`,
    sourceLabel: `Edital nº ${edital} (Cesgranrio)`,
    blocks: [
      { name: 'Conhecimentos Gerais', questions: gQ, disciplines: gerais },
      {
        name: 'Conhecimentos Específicos',
        questions: espQ,
        disciplines: [{ name: lbl, subject: subjectOf(fix(unit.name)), items: unit.items }],
      },
    ],
    profile: {
      totalQuestions: gQ + espQ,
      disciplines: { 'Conhecimentos Gerais': gQ, 'Conhecimentos Específicos': espQ },
      scoringNote: note,
    },
    description: `Conteúdo do edital nº ${edital} (Cesgranrio), ${lbl}: ${gQ + espQ} questões objetivas.`,
    cloud: {
      title: name,
      banca: 'Cesgranrio',
      category: 'administrativa',
      publishedAt: '2026-08-11T00:00:00Z',
      description: `Edital nº ${edital} (Cesgranrio). ${gQ} questões de conhecimentos gerais e ${espQ} específicas de ${lbl}.`,
    },
  });
};

// nº 01 — MAR 2026.1: 20 gerais (só Português, ou Português + Inglês Técnico Marítimo) e 30 específicas
const t1 = annex('tp1.txt');
const lp1 = basic(t1, 'LÍNGUA PORTUGUESA', ['CARGOS:', 'CONHECIMENTOS']);
const ing1 = basic(t1, 'INGLÊS TÉCNICO MARÍTIMO', ['CONHECIMENTOS'], 'LÍNGUA INGLESA');
const COM_INGLES = /CONDUTOR|ELETRICISTA/;
for (const u of units(t1, 'cargo')) {
  const ing = COM_INGLES.test(u.name);
  add({
    tag: `transpetro-mar-${slug(u.name)}`,
    edital: '01 – Transpetro/PSP/Mar-2026.1',
    short: 'Mar',
    role: 'Quadro de Mar',
    idPrefix: 'tp26mar',
    unit: u,
    gerais: ing ? [lp1, ing1] : [lp1],
    gQ: 20,
    espQ: 30,
    note: NOTE(
      50,
      ing ? '10 questões de Português e 10 de Inglês Técnico Marítimo' : '20 questões de Português'
    ),
  });
}
// nº 02 — MAR 2026.2 (oficiais): 20 gerais (Português e Inglês) e 50 específicas
const t2 = annex('tp2.txt');
const g2 = [
  basic(t2, 'LÍNGUA PORTUGUESA', ['LÍNGUA INGLESA']),
  basic(t2, 'LÍNGUA INGLESA', ['CONHECIMENTOS']),
];
for (const u of units(t2, 'cargo'))
  add({
    tag: `transpetro-${slug(u.name)}`,
    edital: '02 – Transpetro/PSP/Mar-2026.2',
    short: 'Oficial',
    role: 'Quadro de Mar',
    idPrefix: 'tp26mar',
    unit: u,
    gerais: g2,
    gQ: 20,
    espQ: 50,
    note: NOTE(70),
  });
// nº 03 — TERRA nível médio/técnico: 20 gerais (Português e Matemática) e 40 específicas
const t3 = annex('tp3.txt');
const g3 = [
  basic(t3, 'LÍNGUA PORTUGUESA', ['MATEMÁTICA']),
  basic(t3, 'MATEMÁTICA', ['CONHECIMENTOS']),
];
for (const u of units(t3, 'enfase'))
  add({
    tag: `transpetro-tecnico-${slug(fix(u.name))}`,
    edital: '03 – Transpetro/PSP/Terra/Nível Médio-2026.3',
    short: 'Técnico',
    role: 'Profissional Transpetro de Nível Técnico',
    idPrefix: 'tp26tec',
    unit: u,
    gerais: g3,
    gQ: 20,
    espQ: 40,
    note: NOTE(60),
  });
// nº 04 — TERRA nível superior: 20 gerais (Português e Inglês) e 50 específicas (Advocacia tem também discursiva)
const t4 = annex('tp4.txt');
const g4 = [
  basic(t4, 'LÍNGUA PORTUGUESA', ['LÍNGUA INGLESA']),
  basic(t4, 'LÍNGUA INGLESA', ['CONHECIMENTOS']),
];
for (const u of units(t4, 'enfase'))
  add({
    tag: `transpetro-superior-${slug(fix(u.name))}`,
    edital: '04 – Transpetro/PSP/Terra/Nível Superior-2026.4',
    short: 'Nível Superior',
    role: 'Profissional Transpetro de Nível Superior',
    idPrefix: 'tp26sup',
    unit: u,
    gerais: g4,
    gQ: 20,
    espQ: 50,
    note: NOTE(70, /ADVOCACIA/.test(fix(u.name)) ? 'há também prova discursiva' : ''),
  });

const expected = {
  'transpetro-mar-': 8,
  'transpetro-segundo-': 2,
  'transpetro-tecnico-': 18,
  'transpetro-superior-': 33,
};
for (const [p, n] of Object.entries(expected)) {
  const k = exams.filter(e => e.tag.startsWith(p)).length;
  if (k !== n) throw new Error(`${p}: esperava ${n}, achei ${k}`);
}
for (const e of exams) e.source = `${e.tag}-2026`;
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
      const xs = s.topics.filter(x => /^tp26/.test(x.id));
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
