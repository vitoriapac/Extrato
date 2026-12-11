// Concurso Público Nacional Unificado: CNU 2024 (Cesgranrio, 8 blocos; editais por bloco no gov.br, versões
// retificadas de 09/10/2024) e CNU 2025 (FGV, 9 blocos; anexos I a IX do edital Enap nº 114/2025, últimas retificações).
// Um preset por bloco, com os conhecimentos gerais por tema e os específicos por eixo temático.
// Textos: cnu24-b1.txt…cnu24-b8.txt e cnu25-b1.txt…cnu25-b9.txt (pdf-texto.cjs).
import { readFileSync } from 'node:fs';
import { desplit, fineItems, openCatalog, addExam } from '../lib/gen-lib.mjs';
import { register, countsFor } from '../lib/register.mjs';

const S = process.env.EDITAIS_TXT || '.tmp-editais/';
// conteúdo programático sem marcador, número e cabeçalho de página ("ANEXO I, BLOCO 1 - Concurso Público / Nacional Unificado 2")
const content = (f, start) => {
  const t = readFileSync(S + f, 'utf8');
  const a = t.lastIndexOf(start);
  if (a < 0) throw new Error(`${f}: sem ${start}`);
  return desplit(
    t
      .slice(a)
      .replace(
        /\[\[p\d+\]\]\s*\d*\s*(ANEXO [IVX ]+,\s*BLOCO \d+ - Concurso Público\s*Nacional Unificado 2\s*)?/g,
        ' '
      )
  );
};
const clean = s =>
  s
    .replace(/\s+/g, ' ')
    .replace(/^[\s.;:–-]+|[\s.;:–-]+$/g, '')
    .trim();
const cap = (s, n = 90) => (s.length > n ? s.slice(0, s.lastIndexOf(' ', n - 2)) + '…' : s);

// Temas numerados ("1 POLÍTICAS PÚBLICAS 1.1 …" ou "Desafios…. 1.1. … 2. Políticas públicas. 2.1. …"): um por disciplina.
function themes(text) {
  const marks = [];
  let pos = 0;
  for (let n = 1; n < 30; n++) {
    const re = new RegExp(`(?<!\\d\\.?)${n}\\.?\\s+(?=\\p{Lu})`, 'gu'); // aceita "públicas.3. Ética", recusa "1.3"
    re.lastIndex = pos;
    const m = re.exec(text);
    if (!m) {
      if (n === 1) {
        marks.push({ at: 0, start: 0, n });
        continue;
      }
      break;
    } // 2025 começa sem o "1."
    if (n === 1 && m.index > 40) {
      marks.push({ at: 0, start: 0, n });
      pos = 0;
      continue;
    }
    marks.push({ at: m.index, start: m.index + m[0].length, n });
    pos = m.index + m[0].length;
  }
  return marks.map((m, i) => {
    const seg = text.slice(m.start, i + 1 < marks.length ? marks[i + 1].at : undefined);
    const sub = seg.search(new RegExp(`(?<![\\d.])${m.n}\\.1\\.?\\s`));
    const head = clean(sub >= 0 ? seg.slice(0, sub) : seg.split(/\.\s/)[0]);
    const body = sub >= 0 ? seg.slice(sub) : seg.slice(head.length);
    const name = cap(
      head.charAt(0) +
        head
          .slice(1)
          .toLowerCase()
          .replace(/\bdireito\b/, 'direito')
    );
    const items = fineItems(body);
    return { name, subject: head.toUpperCase().slice(0, 80), items: items.length ? items : [head] };
  });
}
// Eixos temáticos: "EIXO TEMÁTICO n – NOME" (o nome pode quebrar a linha) até o próximo eixo
function eixos(text) {
  const re = /EIXO TEMÁTICO\s*(\d)\s*[–-]\s*([^\n]+)(\n[^\n]+)?/g;
  const found = [];
  let m;
  while ((m = re.exec(text))) {
    let name = m[2].trim();
    let start = m.index + m[0].length - (m[3] || '').length;
    re.lastIndex = start;
    if (/(\bE|,|–)\s*$/.test(name) && m[3] && !/^\s*\d/.test(m[3])) {
      name = `${name} ${m[3].trim()}`;
      start = m.index + m[0].length;
    }
    name = clean(name).replace(/\b([B-DF-NP-Z]) ([A-ZÁÉÍÓÚÂÊÔÃÕÇ]{2,})/g, '$1$2'); // "G ESTÃO" → "GESTÃO" (letra partida pelo PDF)
    found.push({ n: +m[1], name, at: m.index, start });
  }
  return found.map((f, i) => ({
    n: f.n,
    name: f.name,
    body: text.slice(
      f.start,
      i + 1 < found.length ? found[i + 1].at : text.search(/ANEXO V\b|\n\s*ANEXO V /)
    ),
  }));
}
// Disciplinas com título em linha própria, em caixa alta (níveis intermediários)
function titled(text, names) {
  const at = names.map(n => {
    const i = text.search(new RegExp(`\\n\\s*${n}\\s*\\n`));
    if (i < 0) throw new Error(`sem ${n}`);
    return i;
  });
  return names.map((n, i) => ({
    name: title(n),
    subject: n,
    items: fineItems(
      text.slice(
        at[i] + n.length + 2,
        i + 1 < names.length
          ? at[i + 1]
          : text.search(/\n\s*ANEXO [VIX]+\b/) > at[i]
            ? text.search(/\n\s*ANEXO [VIX]+\b/)
            : undefined
      )
    ),
  }));
}
const title = s =>
  s
    .toLowerCase()
    .replace(/(^|\s|–|:|\()\p{L}/gu, c => c.toUpperCase())
    .replace(/(?<=\s)(De|Da|Do|Das|Dos|E|Em|Ao|À|No|Na|Nos|Nas|Para|Com|Por)\b/g, w =>
      w.toLowerCase()
    )
    .replace(/\((\p{L}{2,4})\)/gu, (_, a) => `(${a.toUpperCase()})`);
const eixoSubject = name => `CNU — ${title(name.replace(/:.*/, ''))}`.toUpperCase();

const exams = [];
const push = (y, n, blockTitle, blocks, profile, extra = '') => {
  const name = `CNU ${y} — Bloco ${n}: ${blockTitle}`;
  const banca = y === 2024 ? 'Cesgranrio' : 'FGV';
  const ed =
    y === 2024
      ? `Edital nº ${String(n).padStart(2, '0')}/2024 do CNU (Cesgranrio)`
      : 'Edital Enap nº 114/2025 do CNU 2 (FGV)';
  exams.push({
    tag: `cnu${String(y).slice(2)}-bloco-${n}`,
    year: y,
    institution: 'cnu',
    badge: 'CNU',
    idPrefix: `cnu${String(y).slice(2)}`,
    reuseByName: true,
    name,
    label: name,
    shortLabel: `CNU ${y} — Bloco ${n}`,
    role: `Bloco ${n} — ${blockTitle}`,
    sourceLabel: ed,
    blocks,
    profile,
    description: `Conteúdo do bloco ${n} do CNU ${y} (${banca}): ${profile.totalQuestions} questões objetivas.${extra ? ` ${extra}` : ''}`,
    cloud: {
      title: name,
      banca,
      category: 'administrativa',
      publishedAt: y === 2024 ? '2024-01-10T00:00:00Z' : '2025-06-30T00:00:00Z',
      description: `${ed}. ${blocks.map(b => `${b.questions} de ${b.name.toLowerCase()}`).join(', ')}.${extra ? ` ${extra}` : ''}`,
    },
  });
};

// CNU 2024 — blocos 1 a 7: 20 gerais (comuns) e 50 específicas em 5 eixos (peso dos eixos varia por cargo)
const T24 = [
  'Infraestrutura, Exatas e Engenharia',
  'Tecnologia, Dados e Informação',
  'Ambiental, Agrário e Biológicas',
  'Trabalho e Saúde do Servidor',
  'Educação, Saúde, Desenvolvimento Social e Direitos Humanos',
  'Setores Econômicos e Regulação',
  'Gestão Governamental e Administração Pública',
  'Nível Intermediário',
];
const NOTE24 =
  'Questões de múltipla escolha: 20 de conhecimentos gerais e 50 específicas, distribuídas em 5 eixos cujo peso varia conforme o cargo. Há prova discursiva e, em alguns cargos, títulos.';
for (let n = 1; n <= 7; n++) {
  const t = content(`cnu24-b${n}.txt`, 'ANEXO IV - CONTEÚDOS PROGRAMÁTICOS');
  const gerais = themes(
    t.slice(t.indexOf('CONHECIMENTOS GERAIS') + 20, t.indexOf('CONHECIMENTOS ESPECÍFICOS'))
  );
  const es = eixos(t.slice(t.indexOf('CONHECIMENTOS ESPECÍFICOS')));
  if (es.length !== 5) throw new Error(`CNU 2024 bloco ${n}: ${es.length} eixos`);
  push(
    2024,
    n,
    T24[n - 1],
    [
      { name: 'Conhecimentos Gerais', questions: 20, disciplines: gerais },
      {
        name: 'Conhecimentos Específicos',
        questions: 50,
        disciplines: es.map(e => ({
          name: title(e.name),
          subject: eixoSubject(e.name),
          items: fineItems(e.body),
        })),
      },
    ],
    {
      totalQuestions: 70,
      disciplines: { 'Conhecimentos Gerais': 20, 'Conhecimentos Específicos': 50 },
      scoringNote: NOTE24,
    },
    n === 7 ? 'Inclui cargos do IBGE.' : ''
  );
}
{
  // bloco 8 — nível intermediário: 4 disciplinas de 15 questões
  const t = content('cnu24-b8.txt', 'ANEXO IV - CONTEÚDOS PROGRAMÁTICOS');
  const ds = titled(t, [
    'LÍNGUA PORTUGUESA',
    'NOÇÕES DE DIREITO',
    'MATEMÁTICA',
    'REALIDADE BRASILEIRA',
  ]);
  push(
    2024,
    8,
    T24[7],
    ds.map(d => ({ name: title(d.name), questions: 15, disciplines: [d] })),
    {
      totalQuestions: 60,
      disciplines: Object.fromEntries(ds.map(d => [title(d.name), 15])),
      scoringNote: 'Questões de múltipla escolha, 15 em cada disciplina, cada uma valendo 1 ponto.',
    },
    'Inclui o cargo de Técnico em Informações Geográficas e Estatísticas do IBGE.'
  );
}

// CNU 2025 — blocos 1 a 7: 30 gerais (peso 1) e 60 específicas, 12 por eixo (pesos de 1 a 5 conforme o cargo)
const T25 = [
  'Seguridade Social: Saúde, Assistência Social e Previdência Social',
  'Cultura e Educação',
  'Ciência, Dados e Tecnologia',
  'Engenharia e Arquitetura',
  'Administração',
  'Desenvolvimento Socioeconômico',
  'Justiça e Defesa',
  'Intermediário – Saúde',
  'Intermediário – Regulação',
];
const NOTE25 =
  'Questões de múltipla escolha: 30 de conhecimentos gerais (1 ponto cada) e 60 específicas, 12 por eixo temático, com pesos de 1 a 5 que variam conforme o cargo (até 150 pontos). Há prova discursiva.';
for (let n = 1; n <= 7; n++) {
  const t = content(`cnu25-b${n}.txt`, 'CONTEÚDO PROGRAMÁTICO PARA AS PROVAS');
  const gerais = themes(
    t.slice(t.indexOf('CONHECIMENTOS GERAIS') + 20, t.indexOf('CONHECIMENTOS ESPECÍFICOS'))
  );
  const es = eixos(t.slice(t.indexOf('CONHECIMENTOS ESPECÍFICOS')));
  if (es.length !== 5) throw new Error(`CNU 2025 bloco ${n}: ${es.length} eixos`);
  push(
    2025,
    n,
    T25[n - 1],
    [
      { name: 'Conhecimentos Gerais', questions: 30, disciplines: gerais },
      ...es.map(e => ({
        name: `Eixo ${e.n} — ${title(e.name)}`,
        questions: 12,
        disciplines: [
          { name: title(e.name), subject: eixoSubject(e.name), items: fineItems(e.body) },
        ],
      })),
    ],
    {
      totalQuestions: 90,
      disciplines: {
        'Conhecimentos Gerais': 30,
        ...Object.fromEntries(es.map(e => [`Eixo ${e.n} — ${title(e.name)}`, 12])),
      },
      scoringNote: NOTE25,
    },
    n === 1 ? 'Inclui o cargo de Analista do Seguro Social do INSS.' : ''
  );
}
for (const [n, area] of [
  [8, 'SAÚDE'],
  [9, 'REGULAÇÃO E AGÊNCIAS REGULADORAS'],
]) {
  // intermediários: 68 questões
  const t = content(`cnu25-b${n}.txt`, 'CONTEÚDO PROGRAMÁTICO PARA AS PROVAS');
  const [lp, mat, dir, rb, esp] = titled(t, [
    'LÍNGUA PORTUGUESA',
    'MATEMÁTICA',
    'NOÇÕES DE DIREITO',
    'REALIDADE BRASILEIRA',
    area,
  ]);
  const blocks = [
    { name: 'Português e Realidade Brasileira', questions: 20, disciplines: [lp, rb] },
    { name: 'Noções de Direito', questions: 11, disciplines: [dir] },
    { name: 'Matemática', questions: 13, disciplines: [mat] },
    { name: title(area), questions: 24, disciplines: [{ ...esp, subject: `CNU — ${area}` }] },
  ];
  push(2025, n, T25[n - 1], blocks, {
    totalQuestions: 68,
    disciplines: Object.fromEntries(blocks.map(b => [b.name, b.questions])),
    scoringNote:
      'Questões de múltipla escolha, cada uma valendo 1 ponto (68 no total). Há redação.',
  });
}
for (const e of exams) e.source = `${e.tag}-${e.year}`;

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
      .map(b => b.disciplines.map(x => `${x.name.slice(0, 40)}(${x.items.length})`).join(', '))
      .join(' || '),
    addExam(cat.data, e)
  );
}
if (process.argv.includes('--dry')) {
  if (process.argv.includes('--topics'))
    for (const s of cat.data.subjects) {
      const xs = s.topics.filter(x => /^cnu2[45]-/.test(x.id));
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
