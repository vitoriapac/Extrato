// TSE Unificado 2024 (Cebraspe, CPNUJE_24): Analista Judiciário – Área Judiciária e Técnico Judiciário – Área Administrativa.
// Fonte: versão TXT acessível do edital (por isso "abre/fecha parêntese").
import { readFileSync } from 'node:fs';
import { parseDisciplines, openCatalog, addExam } from '../lib/gen-lib.mjs';
import { register, countsFor } from '../lib/register.mjs';

// Texto do edital extraído com scripts/editais/pdf-texto.cjs (ou HTML/TXT da banca), numa pasta fora do git.
const S = process.env.EDITAIS_TXT || '.tmp-editais/';
const t = readFileSync(S + 'tse24.txt', 'utf8').replace(/\r/g, '')
  .replace(/\s*abre\s+parêntese\s*/g, ' (').replace(/\s*fecha\s+parêntese\s*/g, ') ');
const cut = (from, to, start = 0) => {
  const a = t.indexOf(from, start); if (a < 0) throw new Error(`início não achado: ${from}`);
  const b = t.indexOf(to, a + from.length); if (b < 0) throw new Error(`fim não achado: ${to}`);
  return t.slice(a + from.length, b);
};
const base = t.indexOf('CONHECIMENTOS BÁSICOS\n\nLÍNGUA') >= 0 ? t.indexOf('CONHECIMENTOS BÁSICOS\n\nLÍNGUA') : t.lastIndexOf('CONHECIMENTOS BÁSICOS\n', t.indexOf('NOÇÕES DE DIREITO ELEITORAL (APENAS'));
const lp = cut('LÍNGUA PORTUGUESA:', 'NOÇÕES DE DIREITO ELEITORAL (APENAS', base);
const eleit = cut('ÁREA: ADMINISTRATIVA): ', 'NOÇÕES DE DIREITO ADMINISTRATIVO', base);
const adm = cut('ÁREA: JUDICIÁRIA): ', 'NOÇÕES DE DIREITO CONSTITUCIONAL', base);
const constStart = t.indexOf('NOÇÕES DE DIREITO CONSTITUCIONAL', base);
const cons = cut('ÁREA: ADMINISTRATIVA):', 'CONHECIMENTOS ESPECÍFICOS', constStart);
const flat = s => s.replace(/\s+/g, ' ').trim();
const espStart = t.indexOf('CONHECIMENTOS ESPECÍFICOS', constStart);
const ajaj = parseDisciplines(cut('ÁREA: JUDICIÁRIA\n', 'CARGO 19: TÉCNICO JUDICIÁRIO', t.indexOf('CARGO 18: ANALISTA JUDICIÁRIO', espStart)));
const tjaa = parseDisciplines(cut('ÁREA: ADMINISTRATIVA\n', 'CARGO 20: TÉCNICO JUDICIÁRIO', t.indexOf('CARGO 19: TÉCNICO JUDICIÁRIO', espStart)));

const d = (name, body) => ({ name, body: flat(body) });
const NOTE = 'Itens de certo ou errado. Nos conhecimentos básicos, cada acerto vale 1 ponto e cada erro tira 1; nos específicos, cada acerto vale 2 pontos e cada erro tira 2. É preciso fazer ao menos 10 pontos nos básicos, 40 nos específicos e 55 no total.';
const common = { institution: 'tse', badge: 'TSE', year: 2024, idPrefix: 'tse24', sourceLabel: 'Edital nº 1/2024 — Concurso Unificado da Justiça Eleitoral (Cebraspe)' };
const profile = { totalQuestions: 120, scoringNote: NOTE, disciplines: { 'Conhecimentos básicos': 50, 'Conhecimentos específicos': 70 }, weights: { 'Conhecimentos básicos': 1, 'Conhecimentos específicos': 2 } };
const cloud = (title, description) => ({ title, banca: 'Cebraspe', category: 'tribunais', description, publishedAt: '2024-05-29T00:00:00Z' });
const exams = [
  { ...common, tag: 'tse-analista-judiciario', name: 'Justiça Eleitoral — Analista Judiciário (Área Judiciária)', shortLabel: 'TSE — Analista Judiciário', role: 'Analista Judiciário — Área Judiciária',
    blocks: [{ name: 'Conhecimentos básicos', questions: 50, disciplines: [d('LÍNGUA PORTUGUESA', lp)] }, { name: 'Conhecimentos específicos', questions: 70, weight: 2, disciplines: ajaj }],
    profile, description: 'Conteúdo do edital do Concurso Unificado da Justiça Eleitoral 2024 (Cebraspe): 120 itens de certo ou errado, discursiva e títulos.',
    cloud: cloud('Justiça Eleitoral — Analista Judiciário (Área Judiciária)', 'Concurso Unificado TSE/TREs 2024 (Cebraspe). 50 itens de Português e 70 de Direito Constitucional, Administrativo, Eleitoral, Civil, Processual Civil e Penal.') },
  { ...common, tag: 'tse-tecnico-administrativo', name: 'Justiça Eleitoral — Técnico Judiciário (Área Administrativa)', shortLabel: 'TSE — Técnico Administrativo', role: 'Técnico Judiciário — Área Administrativa',
    blocks: [{ name: 'Conhecimentos básicos', questions: 50, disciplines: [d('LÍNGUA PORTUGUESA', lp), d('DIREITO ELEITORAL', eleit), d('DIREITO ADMINISTRATIVO', adm), d('DIREITO CONSTITUCIONAL', cons)] },
      { name: 'Conhecimentos específicos', questions: 70, weight: 2, disciplines: tjaa }],
    profile, description: 'Conteúdo do edital do Concurso Unificado da Justiça Eleitoral 2024 (Cebraspe): 120 itens de certo ou errado.',
    cloud: cloud('Justiça Eleitoral — Técnico Judiciário (Área Administrativa)', 'Concurso Unificado TSE/TREs 2024 (Cebraspe). 50 itens básicos (Português e noções de Direito Eleitoral, Administrativo e Constitucional) e 70 de Administração Pública, Gestão de Pessoas e Contratos.') },
];
for (const e of exams) { e.source = `${e.tag}-2024`; e.label = e.name; }
for (const x of tjaa) if (x.name === 'GESTÃO DE CONTRATOS') x.subject = 'gestao-de-contratos-e-materiais';

const cat = openCatalog();
for (const e of exams) {
  for (const b of e.blocks) if (!b.disciplines.length) throw new Error(`${e.tag}: bloco vazio ${b.name}`);
  console.log(e.tag, e.blocks.map(b => `${b.name}: ${b.disciplines.map(x => x.name).join(', ')}`).join(' | '), addExam(cat.data, e));
}
if (process.argv.includes('--dry')) {
  for (const s of cat.data.subjects) { const xs = s.topics.filter(x => x.id.startsWith('tse24-')); if (xs.length) console.log(`## ${s.id} (${xs.length})\n  ` + xs.map(x => x.name.slice(0, 110)).join('\n  ')); }
  process.exit(0);
}
cat.save();
const counts = countsFor(cat.data, exams.map(e => e.tag));
console.log(counts);
if (process.argv.includes('--register')) register(exams, counts);
