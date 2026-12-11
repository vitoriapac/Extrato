// PF Administrativo 2025 (Cebraspe, pf_25_adm): os 14 cargos de nível superior.
// O cargo 15 (Agente Administrativo, nível médio) já está no catálogo como pf-agente-administrativo.
import { readFileSync } from 'node:fs';
import { desplit, fineItems, parseDisciplines, openCatalog, addExam } from '../lib/gen-lib.mjs';
import { register, countsFor } from '../lib/register.mjs';

const S = process.env.EDITAIS_TXT || '.tmp-editais/';
const raw = readFileSync(S + 'pf-adm.txt', 'utf8');
const from = raw.search(/CONHECIMENTOS BÁSICOS PARA OS CARGOS DE N\s?ÍVEL SUPERIOR/);
const t = desplit(
  raw.slice(from, raw.search(/\n\s*ANEXO I\s*\n/)).replace(/\[\[p\d+\]\]\s*(\d+\s*\n)?/g, ' ')
);

const basicSeg = t.slice(0, t.search(/CONHECIMENTOS BÁSICOS PARA O CARGO DE N/));
const basicos = parseDisciplines(basicSeg).filter(d => !/^ATUALIDADES/.test(d.name));
const espAt = t.search(/CONHECIMENTOS ESPEC\s?ÍFICOS PARA OS CARGOS DE N/);
const cargoAt = n => {
  const m = new RegExp(`\\n\\s*CARGO ${n}\\s*:[^\\n]*\\n`).exec(t.slice(espAt));
  if (!m) throw new Error(`cargo ${n}`);
  return { at: espAt + m.index, start: espAt + m.index + m[0].length };
};

// [cargo, chave da tag, rótulo, matéria quando o cargo não divide em disciplinas]
const CARGOS = [
  [1, 'administrador', 'Administrador'],
  [2, 'assistente-social', 'Assistente Social', 'SERVIÇO SOCIAL'],
  [3, 'contador', 'Contador'],
  [4, 'enfermeiro', 'Enfermeiro', 'ENFERMAGEM'],
  [5, 'estatistico', 'Estatístico', 'ESTATÍSTICA'],
  [6, 'farmaceutico', 'Farmacêutico', 'FARMÁCIA'],
  [7, 'medico-clinico', 'Médico Clínico', 'MEDICINA'],
  [8, 'medico-ortopedista', 'Médico Ortopedista', 'MEDICINA'],
  [9, 'medico-psiquiatra', 'Médico Psiquiatra', 'MEDICINA'],
  [10, 'nutricionista', 'Nutricionista', 'NUTRIÇÃO'],
  [11, 'psicologo-clinico', 'Psicólogo Clínico', 'PSICOLOGIA'],
  [12, 'psicologo-organizacional', 'Psicólogo Organizacional', 'PSICOLOGIA'],
  [13, 'pedagogia', 'Técnico em Assuntos Educacionais (Pedagogia)', 'PEDAGOGIA'],
  [14, 'comunicacao-social', 'Técnico em Comunicação Social', 'COMUNICAÇÃO SOCIAL'],
];
const NOTE =
  'Itens de certo ou errado: cada acerto vale 1 ponto e cada erro tira 1 ponto. É preciso fazer ao menos 10 pontos nos conhecimentos básicos, 21 nos específicos e 36 no total.';
const exams = CARGOS.map(([n, key, label, subject]) => {
  const { start } = cargoAt(n);
  const seg = t.slice(start, n < 15 ? cargoAt(n + 1).at : undefined);
  const esp = subject ? [{ name: subject, items: fineItems(seg) }] : parseDisciplines(seg);
  const name = `PF — ${label}`;
  return {
    institution: 'pf',
    badge: 'PF',
    year: 2025,
    idPrefix: 'pf25adm',
    tag: `pf-adm-${key}`,
    source: `pf-adm-${key}-2025`,
    name,
    label: name,
    shortLabel: `PF — ${label.replace('Técnico em Assuntos Educacionais (Pedagogia)', 'Pedagogia')}`,
    role: `${label} — Plano Especial de Cargos da PF`,
    sourceLabel: 'Edital nº 1/2025 — PF Administrativo (Cebraspe)',
    blocks: [
      { name: 'Conhecimentos básicos', questions: 50, disciplines: basicos },
      { name: 'Conhecimentos específicos', questions: 70, disciplines: esp },
    ],
    profile: {
      totalQuestions: 120,
      scoringNote: NOTE,
      disciplines: { 'Conhecimentos básicos': 50, 'Conhecimentos específicos': 70 },
    },
    description: `Conteúdo do edital PF Administrativo nº 1/2025 (Cebraspe), cargo de ${label}: 50 itens básicos, 70 específicos e discursiva.`,
    cloud: {
      title: name,
      banca: 'Cebraspe',
      category: 'administrativa',
      publishedAt: '2025-04-28T00:00:00Z',
      description: `Edital PF Administrativo nº 1/2025 (Cebraspe). 120 itens de certo ou errado: conhecimentos básicos e específicos de ${label}.`,
    },
  };
});

const cat = openCatalog();
for (const e of exams) {
  for (const b of e.blocks)
    if (!b.disciplines.length) throw new Error(`${e.tag}: bloco vazio ${b.name}`);
  console.log(
    e.tag,
    '|',
    e.blocks
      .map(b => b.disciplines.map(x => `${x.name}(${(x.items || []).length || 'body'})`).join(', '))
      .join(' || '),
    addExam(cat.data, e)
  );
}
if (process.argv.includes('--dry')) {
  if (process.argv.includes('--topics'))
    for (const s of cat.data.subjects) {
      const xs = s.topics.filter(x => x.id.startsWith('pf25adm-'));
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
