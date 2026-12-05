import { CATALOG_VERSION, EXAM_TAGS } from './exam-constants.js';
import { catalogForExamTags } from './exam-catalog.js';
const preset = (
  id: string,
  name: string,
  examTags: string[],
  sources: string[],
  description: string
) =>
  Object.freeze({
    id,
    name,
    version: CATALOG_VERSION,
    examTags,
    sources,
    description,
    subjects: catalogForExamTags(examTags),
  });
export const EXAM_PRESETS = Object.freeze([
  preset(
    'bb-escriturario',
    'Banco do Brasil — Escriturário',
    [EXAM_TAGS.BB],
    ['bb-escriturario-2023'],
    'Conteúdo e pesos do edital BB 2023; incidência por tópico estimada.'
  ),
  preset(
    'caixa-tbn',
    'Caixa — Técnico Bancário Novo',
    [EXAM_TAGS.CAIXA],
    ['caixa-tbn-2024'],
    'Conteúdo e pesos do edital Caixa 2024; incidência por tópico estimada.'
  ),
  preset(
    'caixa-tbn-ti',
    'Caixa — TBN Tecnologia da Informação',
    [EXAM_TAGS.CAIXA_TI],
    ['studytrack-curated-ti'],
    'Catálogo curado para preparação em TI.'
  ),
  preset(
    'bb-caixa',
    'BB + Caixa — preparação combinada',
    [EXAM_TAGS.BB, EXAM_TAGS.CAIXA],
    ['bb-escriturario-2023', 'caixa-tbn-2024'],
    'Conteúdo único dos dois concursos, sem duplicar tópicos comuns.'
  ),
  preset(
    'tjsp-escrevente',
    'TJSP — Escrevente Técnico Judiciário',
    [EXAM_TAGS.TJSP_ESCREVENTE],
    ['tjsp-escrevente-2026'],
    'Conteúdo do edital TJSP nº 02/2026 (VUNESP): 70 questões e redação.'
  ),
  preset(
    'tjsp-oficial-justica',
    'TJSP — Oficial de Justiça',
    [EXAM_TAGS.TJSP_OFICIAL],
    ['tjsp-oficial-justica-2026'],
    'Conteúdo do edital TJSP nº 01/2026 (VUNESP): 70 questões e 2 discursivas.'
  ),
  preset(
    'pcsp-escrivao',
    'PC-SP — Escrivão de Polícia',
    [EXAM_TAGS.PCSP_ESCRIVAO],
    ['pcsp-escrivao-2023'],
    'Conteúdo do edital PC-SP EP nº 1/2023 (VUNESP): 80 questões na prova preambular.'
  ),
  preset(
    'pcsp-investigador',
    'PC-SP — Investigador de Polícia',
    [EXAM_TAGS.PCSP_INVESTIGADOR],
    ['pcsp-investigador-2023'],
    'Conteúdo do edital PC-SP IP nº 1/2023 (VUNESP): 80 questões na prova preambular.'
  ),
  preset(
    'pcsp-delegado',
    'PC-SP — Delegado de Polícia',
    [EXAM_TAGS.PCSP_DELEGADO],
    ['pcsp-delegado-2023'],
    'Conteúdo do edital PC-SP DP nº 1/2023 (VUNESP): 80 questões na prova preambular.'
  ),
  preset(
    'pcsp-perito-criminal',
    'PC-SP — Perito Criminal',
    [EXAM_TAGS.PCSP_PERITO],
    ['pcsp-perito-criminal-2023'],
    'Conteúdo do edital PC-SP PC nº 1/2023 (VUNESP): 80 questões na prova preambular.'
  ),
  preset(
    'prf-policial',
    'PRF — Policial Rodoviário Federal',
    [EXAM_TAGS.PRF],
    ['prf-policial-2021'],
    'Conteúdo do edital PRF nº 1/2021 (Cebraspe): 120 itens de certo ou errado e discursiva.'
  ),
  preset(
    'pf-agente-administrativo',
    'PF — Agente Administrativo',
    [EXAM_TAGS.PF_ADMINISTRATIVO],
    ['pf-agente-administrativo-2025'],
    'Conteúdo do edital PF Administrativo nº 1/2025 (Cebraspe): 120 itens de certo ou errado e discursiva.'
  ),
  preset(
    'pf-delegado',
    'PF — Delegado de Polícia Federal',
    ['pf-delegado'],
    ['pf-delegado-2025'],
    'Conteúdo do edital PF nº 1/2025 (Cebraspe): 120 itens de certo ou errado, discursiva com peça profissional e prova oral.'
  ),
  preset(
    'pf-escrivao',
    'PF — Escrivão de Polícia Federal',
    ['pf-escrivao'],
    ['pf-escrivao-2025'],
    'Conteúdo do edital PF nº 1/2025 (Cebraspe): 120 itens de certo ou errado em três blocos e discursiva.'
  ),
  preset(
    'pf-agente-policia',
    'PF — Agente de Polícia Federal',
    ['pf-agente-policia'],
    ['pf-agente-policia-2025'],
    'Conteúdo do edital PF nº 1/2025 (Cebraspe): 120 itens de certo ou errado em três blocos e discursiva.'
  ),
  preset(
    'pf-papiloscopista',
    'PF — Papiloscopista Policial Federal',
    ['pf-papiloscopista'],
    ['pf-papiloscopista-2025'],
    'Conteúdo do edital PF nº 1/2025 (Cebraspe): 120 itens de certo ou errado em três blocos e discursiva.'
  ),
  preset(
    'pf-perito-informatica',
    'PF — Perito Criminal Federal (Informática Forense)',
    ['pf-perito-informatica'],
    ['pf-perito-informatica-2025'],
    'Conteúdo do edital PF nº 1/2025 (Cebraspe), área 3: 50 itens básicos, 70 de informática forense e discursiva.'
  ),
  preset(
    'pf-perito-contabil',
    'PF — Perito Criminal Federal (Contábil-Financeira)',
    ['pf-perito-contabil'],
    ['pf-perito-contabil-2025'],
    'Conteúdo do edital PF nº 1/2025 (Cebraspe), área 1: 50 itens básicos, 70 de perícia contábil-financeira e discursiva.'
  ),
  preset(
    'bb-agente-tecnologia',
    'Banco do Brasil — Agente de Tecnologia',
    ['bb-agente-tecnologia'],
    ['bb-agente-tecnologia-2022'],
    'Conteúdo do edital BB nº 1/2022 (Cesgranrio): 70 questões, 35 delas de Tecnologia da Informação, e redação.'
  ),
  preset(
    'inss-tecnico',
    'INSS — Técnico do Seguro Social',
    ['inss-tecnico'],
    ['inss-tecnico-2022'],
    'Conteúdo do edital INSS nº 1/2022 (Cebraspe): 120 itens de certo ou errado, 50 básicos e 70 de seguridade social e legislação previdenciária.'
  ),
  preset(
    'rfb-auditor-fiscal',
    'Receita Federal — Auditor-Fiscal',
    ['rfb-auditor-fiscal'],
    ['rfb-auditor-fiscal-2022'],
    'Conteúdo do edital RFB nº 1/2022 (FGV): 140 questões em 17 disciplinas e duas questões discursivas.'
  ),
  preset(
    'rfb-analista-tributario',
    'Receita Federal — Analista-Tributário',
    ['rfb-analista-tributario'],
    ['rfb-analista-tributario-2022'],
    'Conteúdo do edital RFB nº 1/2022 (FGV): 140 questões em 11 disciplinas e uma questão discursiva.'
  ),
  preset(
    'tse-analista-judiciario',
    'Justiça Eleitoral — Analista Judiciário (Área Judiciária)',
    ['tse-analista-judiciario'],
    ['tse-analista-judiciario-2024'],
    'Conteúdo do edital do Concurso Unificado da Justiça Eleitoral 2024 (Cebraspe): 120 itens de certo ou errado, discursiva e títulos.'
  ),
  preset(
    'tse-tecnico-administrativo',
    'Justiça Eleitoral — Técnico Judiciário (Área Administrativa)',
    ['tse-tecnico-administrativo'],
    ['tse-tecnico-administrativo-2024'],
    'Conteúdo do edital do Concurso Unificado da Justiça Eleitoral 2024 (Cebraspe): 120 itens de certo ou errado.'
  ),
  Object.freeze({
    id: 'empty',
    name: 'Estrutura vazia',
    version: CATALOG_VERSION,
    examTags: [],
    sources: [],
    description: 'Começar sem conteúdo predefinido.',
    subjects: [],
  }),
]);
export function getExamPreset(id: string) {
  return EXAM_PRESETS.find(item => item.id === id) || null;
}
