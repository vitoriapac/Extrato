/**
 * Taxonomia de carreiras para os hubs públicos de editais (/editais/<carreira>) e seleção
 * determinística de editais relacionados em cada página individual (/editais/<id>).
 */
import type { EditalPageId } from './edital-page-ids.js';
import type { GuidePageSlug } from '../seo/guide-pages.js';
import type { ToolPageSlug } from '../tools/tool-slugs.js';
import { EDITAL_CAREER_SLUGS, type EditalCareerSlug } from './edital-career-slugs.js';

export { EDITAL_CAREER_SLUGS, type EditalCareerSlug };

export interface EditalCareerHub {
  slug: EditalCareerSlug;
  name: string;
  shortLabel: string;
  seoTitle: string;
  description: string;
  lead: string;
  recommendedGuideSlug: GuidePageSlug;
  recommendedGuideLabel: string;
  recommendedToolSlug: ToolPageSlug;
  recommendedToolLabel: string;
}

export const EDITAL_CAREER_HUBS: readonly EditalCareerHub[] = [
  {
    slug: 'policiais',
    name: 'Carreiras Policiais',
    shortLabel: 'Policiais',
    seoTitle: 'Editais de Carreiras Policiais (PF, PRF, PC-SP) · Extrato de Estudos',
    description:
      'Editais verticalizados da Polícia Federal, PRF e Polícia Civil de São Paulo com pesos por disciplina e importação direta para o ciclo de estudos.',
    lead: 'Matérias, pesos por bloco (Cebraspe e Vunesp) e conteúdo programático completo para PF, PRF e Polícia Civil de SP.',
    recommendedGuideSlug: 'como-estudar-por-edital-verticalizado',
    recommendedGuideLabel: 'Como estudar por edital verticalizado',
    recommendedToolSlug: 'nota-liquida-cebraspe',
    recommendedToolLabel: 'Calculadora de Nota Líquida Cebraspe',
  },
  {
    slug: 'tribunais',
    name: 'Tribunais e Justiça Eleitoral',
    shortLabel: 'Tribunais',
    seoTitle: 'Editais de Tribunais e Justiça Eleitoral (TJSP, TRT-4, TSE) · Extrato de Estudos',
    description:
      'Editais verticalizados do TJSP 2026, TRT-4 e TSE Unificado para cargos de Técnico e Analista Judiciário prontos para importar no Extrato.',
    lead: 'Todos os cargos de Técnico e Analista do TJSP 2026, TRT-4 e Justiça Eleitoral organizados por disciplina e tópico.',
    recommendedGuideSlug: 'como-montar-ciclo-de-estudos',
    recommendedGuideLabel: 'Como montar um ciclo de estudos',
    recommendedToolSlug: 'calculadora-peso-edital',
    recommendedToolLabel: 'Calculadora de Peso do Edital',
  },
  {
    slug: 'bancarios',
    name: 'Carreiras Bancárias',
    shortLabel: 'Bancários',
    seoTitle: 'Editais de Carreiras Bancárias (Banco do Brasil e Caixa) · Extrato de Estudos',
    description:
      'Editais verticalizados do Banco do Brasil (Escriturário e TI) e Caixa Econômica Federal (TBN e TI) com distribuição de questões e preparação combinada.',
    lead: 'Editais Cesgranrio do Banco do Brasil e da Caixa com pesos oficiais, conteúdos comuns e trilhas de TI.',
    recommendedGuideSlug: 'como-montar-ciclo-de-estudos',
    recommendedGuideLabel: 'Como montar um ciclo de estudos',
    recommendedToolSlug: 'calculadora-peso-edital',
    recommendedToolLabel: 'Calculadora de Peso do Edital',
  },
  {
    slug: 'fiscais',
    name: 'Área Fiscal e Previdenciária',
    shortLabel: 'Fiscal e INSS',
    seoTitle: 'Editais da Receita Federal e INSS · Extrato de Estudos',
    description:
      'Editais verticalizados de Auditor-Fiscal, Analista-Tributário da Receita Federal e Técnico do INSS com distribuição oficial e importação em 1 clique.',
    lead: 'Estruturas completas da Receita Federal e do INSS para montar seu ciclo de médio e longo prazo com revisão SM-2.',
    recommendedGuideSlug: 'revisao-espacada-sm2-concursos',
    recommendedGuideLabel: 'Revisão espaçada SM-2 para concursos',
    recommendedToolSlug: 'ciclo-de-estudos',
    recommendedToolLabel: 'Gerador de Ciclo de Estudos',
  },
  {
    slug: 'cnu',
    name: 'CNU — Concurso Nacional Unificado',
    shortLabel: 'CNU',
    seoTitle: 'Editais do CNU 2024 e CNU 2025 por Bloco · Extrato de Estudos',
    description:
      'Todos os blocos temáticos do Concurso Nacional Unificado (CNU 2024 e CNU 2025) verticalizados para estudar por eixos e conhecimentos gerais.',
    lead: 'Blocos 1 a 9 do CNU 2025 e Blocos 1 a 8 do CNU 2024 estruturados por eixos temáticos e conhecimentos gerais.',
    recommendedGuideSlug: 'como-estudar-por-edital-verticalizado',
    recommendedGuideLabel: 'Como estudar por edital verticalizado',
    recommendedToolSlug: 'horas-ate-a-prova',
    recommendedToolLabel: 'Calculadora de Horas até a Prova',
  },
  {
    slug: 'petroleo-energia',
    name: 'Petrobras e Transpetro',
    shortLabel: 'Petrobras / Transpetro',
    seoTitle: 'Editais da Petrobras e Transpetro (Técnico, Superior e Mar) · Extrato de Estudos',
    description:
      'Ênfases de nível Técnico, Superior e Quadro de Mar da Petrobras e Transpetro prontas para verticalizar e acompanhar por tópico.',
    lead: 'Catálogo completo de ênfases técnicas, superiores e marítimas da Petrobras e da Transpetro.',
    recommendedGuideSlug: 'como-montar-ciclo-de-estudos',
    recommendedGuideLabel: 'Como montar um ciclo de estudos',
    recommendedToolSlug: 'meta-questoes-concurso',
    recommendedToolLabel: 'Calculadora de Meta de Questões',
  },
  {
    slug: 'administrativo-legislativo',
    name: 'Administrativo, Legislativo e Correios',
    shortLabel: 'Adm. e Correios',
    seoTitle: 'Editais Administrativos, Câmara dos Deputados e Correios · Extrato de Estudos',
    description:
      'Editais da Câmara dos Deputados, PF Administrativo (médio e superior) e Correios para organizar matérias comuns e específicas.',
    lead: 'Cargos administrativos da Polícia Federal, Câmara dos Deputados e Correios prontos para importar e estudar.',
    recommendedGuideSlug: 'revisao-espacada-sm2-concursos',
    recommendedGuideLabel: 'Revisão espaçada SM-2 para concursos',
    recommendedToolSlug: 'horas-ate-a-prova',
    recommendedToolLabel: 'Calculadora de Horas até a Prova',
  },
  {
    slug: 'exames-nacionais',
    name: 'OAB e ENEM — Exames Nacionais',
    shortLabel: 'OAB e ENEM',
    seoTitle: 'Editais da OAB (1ª Fase) e ENEM (Matriz INEP) · Extrato de Estudos',
    description:
      'Estruturas verticalizadas do Exame de Ordem Unificado da OAB (80 questões FGV) e da Matriz Geral do ENEM (180 questões + Redação).',
    lead: 'Matrizes completas da OAB 1ª Fase e do ENEM organizadas por área e peso para importar no seu ciclo de estudos.',
    recommendedGuideSlug: 'como-montar-ciclo-de-estudos',
    recommendedGuideLabel: 'Como montar um ciclo de estudos',
    recommendedToolSlug: 'simulador-revisao-espacada',
    recommendedToolLabel: 'Simulador de Revisão Espaçada',
  },
];

const HUB_BY_SLUG: Readonly<Record<EditalCareerSlug, EditalCareerHub>> = Object.freeze(
  Object.fromEntries(EDITAL_CAREER_HUBS.map(hub => [hub.slug, hub])) as Record<
    EditalCareerSlug,
    EditalCareerHub
  >
);

export function careerSlugForEditalId(id: EditalPageId | string): EditalCareerSlug {
  if (id.startsWith('bb-') || id.startsWith('caixa-')) return 'bancarios';
  if (id.startsWith('rfb-') || id.startsWith('inss-')) return 'fiscais';
  if (id.startsWith('cnu24-') || id.startsWith('cnu25-')) return 'cnu';
  if (id.startsWith('petrobras-') || id.startsWith('transpetro-')) return 'petroleo-energia';
  if (id.startsWith('tjsp-') || id.startsWith('trt4-') || id.startsWith('tse-')) return 'tribunais';
  if (
    id.startsWith('pcsp-') ||
    id.startsWith('prf-') ||
    id === 'pf-delegado' ||
    id === 'pf-escrivao' ||
    id === 'pf-agente-policia' ||
    id === 'pf-papiloscopista' ||
    id.startsWith('pf-perito-')
  ) {
    return 'policiais';
  }
  if (
    id === 'pf-agente-administrativo' ||
    id.startsWith('pf-adm-') ||
    id.startsWith('camara-') ||
    id.startsWith('correios-')
  ) {
    return 'administrativo-legislativo';
  }
  if (id.startsWith('oab-') || id.startsWith('enem-')) {
    return 'exames-nacionais';
  }
  throw new Error(`Edital sem carreira mapeada em edital-careers.ts: ${id}`);
}

export function getEditalCareerHub(slug: EditalCareerSlug): EditalCareerHub {
  return HUB_BY_SLUG[slug];
}

function editalPrefix(id: string): string {
  const idx = id.indexOf('-');
  return idx === -1 ? id : id.slice(0, idx);
}

/**
 * Seleciona até `limit` editais relacionados ao edital atual, priorizando o mesmo órgão,
 * depois a mesma carreira, mantendo a ordem determinística.
 */
export function selectRelatedEditais<T extends { id: EditalPageId; title: string }>(
  currentId: EditalPageId,
  allModels: readonly T[],
  limit = 6
): T[] {
  const currentCareer = careerSlugForEditalId(currentId);
  const currentPrefix = editalPrefix(currentId);
  const sameAgency: T[] = [];
  const sameCareer: T[] = [];
  const others: T[] = [];

  for (const item of allModels) {
    if (item.id === currentId) continue;
    const itemCareer = careerSlugForEditalId(item.id);
    if (itemCareer === currentCareer) {
      if (editalPrefix(item.id) === currentPrefix) {
        sameAgency.push(item);
      } else {
        sameCareer.push(item);
      }
    } else {
      others.push(item);
    }
  }

  return [...sameAgency, ...sameCareer, ...others].slice(0, limit);
}
