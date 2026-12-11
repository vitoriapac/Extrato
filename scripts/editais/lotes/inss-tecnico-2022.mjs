// INSS 2022 (Cebraspe), Técnico do Seguro Social. Substitui o blueprint antigo 'inss-tecnico-2022' da nuvem.
import { readFileSync } from 'node:fs';
import { between, parseDisciplines, openCatalog, addExam } from '../lib/gen-lib.mjs';
import { register, countsFor, removeBuiltin } from '../lib/register.mjs';

// Texto do edital extraído com scripts/editais/pdf-texto.cjs (ou HTML/TXT da banca), numa pasta fora do git.
const S = process.env.EDITAIS_TXT || '.tmp-editais/';
// O PDF quebra algumas palavras; conserta as que aparecem no conteúdo programático.
const FIX = [
  ['CONSTITUCIONA L', 'CONSTITUCIONAL'],
  ['P ÚBLICO', 'PÚBLICO'],
  ['individ uais', 'individuais'],
  ['arti gos', 'artigos'],
  ['alteraçõe s', 'alterações'],
  ['pol ícia', 'polícia'],
  ['e c ontrole', 'e controle'],
  ['mo dos', 'modos'],
  ['Segura dos', 'Segurados'],
  ['inscri ção', 'inscrição'],
  ['dom éstico', 'doméstico'],
  ['admin istrativas', 'administrativas'],
  ['M anutenção', 'Manutenção'],
  ['Bene fício', 'Benefício'],
  ['v italícia', 'vitalícia'],
  ['especia l', 'especial'],
  ['Complement ar', 'Complementar'],
  ['tabela - verdade', 'tabela-verdade'],
  ['Auxílio - Inclusão', 'Auxílio-Inclusão'],
  ['7.070/ 1982', '7.070/1982'],
  ['2 2 O servidor', '22 O servidor'],
  ['Conceituação .', 'Conceituação.'],
  ['RACIOCÍNIO LÓGICO - MATEMÁTICO', 'RACIOCÍNIO LÓGICO-MATEMÁTICO'],
];
let t = readFileSync(S + 'inss22.txt', 'utf8').replace(/\[\[p\d+\]\]\n\s*\d+\s*\n/g, '');
for (const [a, b] of FIX) t = t.replaceAll(a, b);
const basicos = parseDisciplines(
  between(t, '14.2.2 CONHECIMENTOS BÁSICOS', '14.2.3 CONHECIMENTOS ESPECÍFICOS')
);
const especificos = between(t, '14.2.3 CONHECIMENTOS ESPECÍFICOS', 'GUILHERME GASTALDELLO').replace(
  /^[^\n]*\n/,
  ''
);

const exam = {
  tag: 'inss-tecnico',
  source: 'inss-tecnico-2022',
  institution: 'inss',
  badge: 'INSS',
  year: 2022,
  idPrefix: 'inss22',
  name: 'INSS — Técnico do Seguro Social',
  shortLabel: 'INSS — Técnico',
  role: 'Técnico do Seguro Social',
  sourceLabel: 'Edital INSS nº 1/2022 (Cebraspe)',
  blocks: [
    { name: 'Conhecimentos básicos', questions: 50, disciplines: basicos },
    {
      name: 'Conhecimentos específicos',
      questions: 70,
      disciplines: [
        { name: 'DIREITO PREVIDENCIÁRIO', subject: 'direito-previdenciario', body: especificos },
      ],
    },
  ],
  profile: {
    totalQuestions: 120,
    scoringNote:
      'Itens de certo ou errado: cada acerto vale 1 ponto e cada erro tira 1 ponto. É preciso fazer ao menos 10 pontos nos conhecimentos básicos, 21 nos específicos e 36 no total.',
    disciplines: { 'Conhecimentos básicos': 50, 'Conhecimentos específicos': 70 },
  },
  description:
    'Conteúdo do edital INSS nº 1/2022 (Cebraspe): 120 itens de certo ou errado, 50 básicos e 70 de seguridade social e legislação previdenciária.',
  cloud: {
    title: 'INSS — Técnico do Seguro Social',
    banca: 'Cebraspe',
    category: 'administrativa',
    description:
      'Edital INSS nº 1/2022 (Cebraspe). 120 itens: Português, Ética, Direito Constitucional e Administrativo, Informática, Raciocínio Lógico e 70 de Direito Previdenciário.',
    publishedAt: '2022-09-13T00:00:00Z',
  },
};
exam.label = exam.name;

const cat = openCatalog();
for (const b of exam.blocks) for (const d of b.disciplines) console.log(b.name, '>', d.name);
console.log(addExam(cat.data, exam));
if (process.argv.includes('--dry')) {
  for (const s of cat.data.subjects)
    for (const x of s.topics) if (x.id.startsWith('inss22-')) console.log(s.id, '|', x.name);
  process.exit(0);
}
cat.save();
const counts = countsFor(cat.data, [exam.tag]);
console.log(counts);
if (process.argv.includes('--register')) {
  removeBuiltin('inss-tecnico-2022');
  register([exam], counts);
}
