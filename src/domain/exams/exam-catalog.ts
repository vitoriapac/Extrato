import catalogData from './exam-catalog-data.json' with { type: 'json' };
import {
  CATALOG_VERSION,
  EXAM_TAGS,
  INSTITUTIONS,
  EXAM_SOURCES,
  institutionForExamTag,
} from './exam-constants.js';

export { CATALOG_VERSION, EXAM_TAGS, INSTITUTIONS, EXAM_SOURCES, institutionForExamTag };

type Row = Record<string, any>;
const clone = <T>(value: T): T => structuredClone(value);
const deepFreeze = <T>(value: T): T => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
};
const slug = (value: unknown) =>
  String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
function normalizeTopic(topic: Row) {
  const topicAliases: Record<string, string[]> = {
    'estrutura-do-sistema-financeiro-nacional': ['Sistema Financeiro Nacional', 'SFN'],
    'prevencao-a-lavagem-de-dinheiro': ['PLD', 'PLD/FT'],
    'lei-geral-de-protecao-de-dados': ['LGPD'],
    'programacao-python': ['Python'],
    'programacao-java': ['Java'],
  };
  const examTags: string[] = [
    ...new Set<string>(
      (topic.examTags || []).filter((tag: string) =>
        (Object.values(EXAM_TAGS) as string[]).includes(tag)
      )
    ),
  ];
  return {
    ...topic,
    id: topic.id || topic.catalogId || slug(topic.name),
    catalogId: topic.catalogId || topic.id || slug(topic.name),
    examTags,
    institutions: [
      ...new Set((topic.institutions || examTags.map(institutionForExamTag)).filter(Boolean)),
    ],
    aliases: [
      ...new Set([...(topic.aliases || []), ...(topicAliases[topic.catalogId || topic.id] || [])]),
    ],
    sourceRefs: [
      ...new Set([...(topic.sourceRefs || []), ...Object.keys(topic.examMetrics || {})]),
    ],
    catalogDifficulty: topic.difficulty ? clone(topic.difficulty) : null,
    difficulty: topic.difficulty ? clone(topic.difficulty) : null,
    incidence: topic.incidence ? clone(topic.incidence) : null,
    examMetrics: clone(topic.examMetrics || {}),
  };
}
function normalizeSubject(subject: Row) {
  const aliases =
    (
      {
        'lingua-portuguesa': ['Português'],
        'informatica-e-tic': ['Informática', 'TIC'],
        'probabilidade-e-estatistica': ['Probabilidade e Estatística'],
        'mercado-financeiro-e-transformacao-digital': ['Atualidades do Mercado Financeiro'],
        'tecnologia-e-inteligencia-artificial': ['Tecnologia da Informação', 'TI'],
        'compliance-etica-e-legislacao-bancaria': ['Compliance'],
      } as Record<string, string[]>
    )[subject.catalogId || subject.id] || [];
  return {
    ...subject,
    id: subject.id || subject.catalogId || slug(subject.name),
    catalogId: subject.catalogId || subject.id || slug(subject.name),
    aliases: [...new Set([...(subject.aliases || []), ...aliases])],
    examMetrics: clone(subject.examMetrics || {}),
    topics: (subject.topics || []).map(normalizeTopic),
  };
}

const tiNames = [
  'Lógica de programação',
  'Algoritmos e estruturas de dados',
  'Programação Java',
  'Programação Python',
  'Bancos de dados relacionais',
  'Bancos de dados NoSQL',
  'Engenharia de software',
  'Arquitetura de software',
  'APIs e microsserviços',
  'DevOps e DevSecOps',
  'Contêineres e orquestração',
  'Testes de software',
  'Métodos ágeis',
  'Ciência de dados',
  'Aprendizado de máquina',
  'Inteligência artificial generativa',
  'Governança de TI',
  'Segurança cibernética',
];
const tiTopics = tiNames.map(name =>
  normalizeTopic({
    id: slug(name),
    catalogId: slug(name),
    name,
    examTags: [EXAM_TAGS.CAIXA_TI],
    institutions: ['caixa'],
    aliases: [],
    sourceRefs: ['studytrack-curated-ti'],
    difficulty: null,
    incidence: null,
    examMetrics: {},
  })
);
const enrichedSubjects = catalogData.subjects.map(normalizeSubject);

export const EXAM_CATALOG = deepFreeze(enrichedSubjects);
export const CURATED_TI_TOPICS = deepFreeze(tiTopics);
export { EXAM_PROFILES } from './exam-profiles.js';
import { EXAM_PROFILES } from './exam-profiles.js';
export const CATALOG_METADATA = deepFreeze({
  schemaVersion: catalogData.schemaVersion,
  catalogVersion: CATALOG_VERSION,
  catalogId: catalogData.catalogId,
  name: catalogData.name,
  description: catalogData.description,
  metadataModel: clone(catalogData.metadataModel || {}),
});

export function catalogForExamTags(examTags: string[] = []) {
  const selected = new Set(examTags),
    // filtra antes de clonar: clonar a disciplina inteira por preset ficava quadrático com ~300 presets
    result = EXAM_CATALOG.flatMap(({ topics, ...group }) => {
      const picked = topics.filter((item: Row) =>
        item.examTags.some((tag: string) => selected.has(tag))
      );
      return picked.length ? [{ ...clone(group), topics: picked.map(clone) }] : [];
    });
  if (selected.has(EXAM_TAGS.CAIXA_TI)) {
    const source = EXAM_CATALOG.find(
        subject => subject.catalogId === 'tecnologia-e-inteligencia-artificial'
      ),
      existing = result.find(subject => subject.catalogId === source?.catalogId);
    if (existing) existing.topics.push(...clone(tiTopics));
    else if (source) result.push({ ...clone(source), topics: clone(tiTopics) });
  }
  return result;
}
/**
 * Notas de corte entram no catálogo só com link oficial (órgão ou banca). Cada perfil de prova
 * pode ter `cutoffScores: [{ banca, cargo, praca, ano, modalidade, score, scale, sourceUrl }]`.
 * Sem link oficial, a nota não é cadastrada: o dado fica "sem dado".
 * shortcut: lista de domínios oficiais mantida à mão, acrescentar a banca ao cadastrar um concurso novo.
 */
export const OFFICIAL_SOURCE_HOSTS: readonly string[] = Object.freeze([
  'gov.br',
  'jus.br',
  'leg.br',
  'mp.br',
  'def.br',
  'bb.com.br',
  'cesgranrio.org.br',
  'cebraspe.org.br',
  'cespe.unb.br',
  'fgv.br',
  'fcc.org.br',
  'vunesp.com.br',
  'idecan.org.br',
  'ibfc.org.br',
  'institutoaocp.org.br',
  'quadrix.org.br',
]);
const CUTOFF_REQUIRED_TEXT = ['banca', 'cargo', 'praca', 'modalidade'] as const;

export function isOfficialSourceUrl(value: unknown): boolean {
  let url: URL;
  try {
    url = new URL(String(value));
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') return false;
  const host = url.hostname.toLowerCase();
  return OFFICIAL_SOURCE_HOSTS.some(allowed => host === allowed || host.endsWith(`.${allowed}`));
}

export function validateCutoffScores(profiles: Row = EXAM_PROFILES) {
  const errors: string[] = [];
  for (const [profileId, profile] of Object.entries<Row>(profiles)) {
    (profile?.cutoffScores || []).forEach((entry: Row, index: number) => {
      const where = `Nota de corte ${profileId}[${index}]`;
      for (const field of CUTOFF_REQUIRED_TEXT)
        if (!String(entry?.[field] ?? '').trim()) errors.push(`${where}: falta ${field}`);
      if (!Number.isInteger(entry?.ano)) errors.push(`${where}: ano inválido`);
      if (!Number.isFinite(entry?.scale) || entry.scale <= 0)
        errors.push(`${where}: escala inválida`);
      else if (!Number.isFinite(entry?.score) || entry.score < 0 || entry.score > entry.scale)
        errors.push(`${where}: nota fora da escala`);
      if (!isOfficialSourceUrl(entry?.sourceUrl))
        errors.push(`${where}: sem link oficial (órgão ou banca)`);
    });
  }
  return Object.freeze({ valid: errors.length === 0, errors });
}

/** Notas de corte cadastradas para um perfil de prova; vazio quando não há dado oficial. */
export function cutoffScoresFor(profileId: string): readonly Row[] {
  return (EXAM_PROFILES as Row)[profileId]?.cutoffScores || [];
}

export function validateExamCatalog(subjects: Row[] = EXAM_CATALOG) {
  const errors: string[] = [...validateCutoffScores().errors],
    subjectIds = new Set<string>(),
    topicIds = new Set<string>();
  for (const subject of subjects) {
    if (!subject.catalogId || subjectIds.has(subject.catalogId))
      errors.push(`Disciplina duplicada ou sem catalogId: ${subject.name || 'sem nome'}`);
    subjectIds.add(subject.catalogId);
    for (const topic of subject.topics || []) {
      const key = `${subject.catalogId}:${topic.catalogId}`;
      if (!topic.catalogId || topicIds.has(key))
        errors.push(`Tópico duplicado ou sem catalogId: ${topic.name || 'sem nome'}`);
      topicIds.add(key);
      if (!(topic.examTags || []).length) errors.push(`Tópico sem examTags: ${topic.name}`);
      if (
        (topic.examTags || []).some(
          (tag: string) => !(Object.values(EXAM_TAGS) as string[]).includes(tag)
        )
      )
        errors.push(`Tag inválida em ${topic.name}`);
    }
  }
  return Object.freeze({
    valid: errors.length === 0,
    errors,
    subjects: subjects.length,
    topics: subjects.reduce((sum: number, subject) => sum + (subject.topics || []).length, 0),
  });
}
