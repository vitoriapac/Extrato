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
  preset(
    'correios-carteiro',
    'Correios — Agente de Correios (Carteiro)',
    ['correios-carteiro'],
    ['correios-carteiro-2024'],
    'Conteúdo do edital Correios nº 270/2024 (IBFC): 50 questões objetivas em cinco disciplinas.'
  ),
  preset(
    'correios-analista-advogado',
    'Correios — Analista (Advogado)',
    ['correios-analista-advogado'],
    ['correios-analista-advogado-2024'],
    'Conteúdo do edital Correios nº 271/2024 (IBFC), especialidade Advogado: 50 questões e discursiva.'
  ),
  preset(
    'correios-analista-desenvolvimento',
    'Correios — Analista (Analista de Sistemas — Desenvolvimento)',
    ['correios-analista-desenvolvimento'],
    ['correios-analista-desenvolvimento-2024'],
    'Conteúdo do edital Correios nº 271/2024 (IBFC), especialidade Analista de Sistemas — Desenvolvimento: 50 questões e discursiva.'
  ),
  preset(
    'correios-analista-infraestrutura-ti',
    'Correios — Analista (Analista de Sistemas — Produção, Redes, Banco de Dados e Suporte)',
    ['correios-analista-infraestrutura-ti'],
    ['correios-analista-infraestrutura-ti-2024'],
    'Conteúdo do edital Correios nº 271/2024 (IBFC), especialidade Analista de Sistemas — Produção, Redes, Banco de Dados e Suporte: 50 questões e discursiva.'
  ),
  preset(
    'correios-analista-arquiteto',
    'Correios — Analista (Arquiteto)',
    ['correios-analista-arquiteto'],
    ['correios-analista-arquiteto-2024'],
    'Conteúdo do edital Correios nº 271/2024 (IBFC), especialidade Arquiteto: 50 questões e discursiva.'
  ),
  preset(
    'correios-analista-arquivologia',
    'Correios — Analista (Arquivista)',
    ['correios-analista-arquivologia'],
    ['correios-analista-arquivologia-2024'],
    'Conteúdo do edital Correios nº 271/2024 (IBFC), especialidade Arquivista: 50 questões e discursiva.'
  ),
  preset(
    'correios-analista-assistente-social',
    'Correios — Analista (Assistente Social)',
    ['correios-analista-assistente-social'],
    ['correios-analista-assistente-social-2024'],
    'Conteúdo do edital Correios nº 271/2024 (IBFC), especialidade Assistente Social: 50 questões e discursiva.'
  ),
  preset(
    'correios-analista-eng-civil',
    'Correios — Analista (Engenheiro Civil)',
    ['correios-analista-eng-civil'],
    ['correios-analista-eng-civil-2024'],
    'Conteúdo do edital Correios nº 271/2024 (IBFC), especialidade Engenheiro Civil: 50 questões e discursiva.'
  ),
  preset(
    'correios-analista-eng-producao',
    'Correios — Analista (Engenheiro de Produção)',
    ['correios-analista-eng-producao'],
    ['correios-analista-eng-producao-2024'],
    'Conteúdo do edital Correios nº 271/2024 (IBFC), especialidade Engenheiro de Produção: 50 questões e discursiva.'
  ),
  preset(
    'correios-analista-eng-eletrica',
    'Correios — Analista (Engenheiro Eletricista)',
    ['correios-analista-eng-eletrica'],
    ['correios-analista-eng-eletrica-2024'],
    'Conteúdo do edital Correios nº 271/2024 (IBFC), especialidade Engenheiro Eletricista: 50 questões e discursiva.'
  ),
  preset(
    'correios-analista-eng-eletronica',
    'Correios — Analista (Engenheiro Eletrônico)',
    ['correios-analista-eng-eletronica'],
    ['correios-analista-eng-eletronica-2024'],
    'Conteúdo do edital Correios nº 271/2024 (IBFC), especialidade Engenheiro Eletrônico: 50 questões e discursiva.'
  ),
  preset(
    'correios-analista-eng-mecanica',
    'Correios — Analista (Engenheiro Mecânico)',
    ['correios-analista-eng-mecanica'],
    ['correios-analista-eng-mecanica-2024'],
    'Conteúdo do edital Correios nº 271/2024 (IBFC), especialidade Engenheiro Mecânico: 50 questões e discursiva.'
  ),
  preset(
    'correios-analista-eng-telecom',
    'Correios — Analista (Engenheiro de Redes de Comunicação e Telecomunicações)',
    ['correios-analista-eng-telecom'],
    ['correios-analista-eng-telecom-2024'],
    'Conteúdo do edital Correios nº 271/2024 (IBFC), especialidade Engenheiro de Redes de Comunicação e Telecomunicações: 50 questões e discursiva.'
  ),
  preset(
    'camara-analista-legislativo',
    'Câmara dos Deputados — Analista Legislativo (Processo Legislativo e Gestão)',
    ['camara-analista-legislativo'],
    ['camara-analista-legislativo-2025'],
    'Conteúdo do edital CD nº 1/2025 (Cebraspe): 180 itens de certo ou errado e discursiva.'
  ),
  preset(
    'camara-tecnico-legislativo',
    'Câmara dos Deputados — Técnico Legislativo (Assistente Legislativo e Administrativo)',
    ['camara-tecnico-legislativo'],
    ['camara-tecnico-legislativo-2025'],
    'Conteúdo do edital CD nº 1/2025 (Cebraspe): 180 itens de certo ou errado e discursiva.'
  ),
  preset(
    'camara-policial-legislativo',
    'Câmara dos Deputados — Policial Legislativo Federal',
    ['camara-policial-legislativo'],
    ['camara-policial-legislativo-2026'],
    'Conteúdo do edital CD/PLF nº 1/2026 (Cebraspe): 180 itens de certo ou errado, discursiva e teste físico.'
  ),
  preset(
    'trt4-analista-judiciaria',
    'TRT-4 — Analista Judiciário (Judiciária)',
    ['trt4-analista-judiciaria'],
    ['trt4-analista-judiciaria-2026'],
    'Conteúdo do edital TRT-4 nº 01/2026 (FCC), Analista Judiciário – Área Judiciária: 60 questões objetivas e discursiva.'
  ),
  preset(
    'trt4-analista-oficial-justica',
    'TRT-4 — Analista Judiciário (Oficial de Justiça Avaliador Federal)',
    ['trt4-analista-oficial-justica'],
    ['trt4-analista-oficial-justica-2026'],
    'Conteúdo do edital TRT-4 nº 01/2026 (FCC), Analista Judiciário – Área Judiciária – Especialidade Oficial de Justiça Avaliador Federal: 60 questões objetivas e discursiva.'
  ),
  preset(
    'trt4-analista-administrativa',
    'TRT-4 — Analista Judiciário (Administrativa)',
    ['trt4-analista-administrativa'],
    ['trt4-analista-administrativa-2026'],
    'Conteúdo do edital TRT-4 nº 01/2026 (FCC), Analista Judiciário – Área Administrativa: 60 questões objetivas e discursiva.'
  ),
  preset(
    'trt4-analista-contabilidade',
    'TRT-4 — Analista Judiciário (Contabilidade)',
    ['trt4-analista-contabilidade'],
    ['trt4-analista-contabilidade-2026'],
    'Conteúdo do edital TRT-4 nº 01/2026 (FCC), Analista Judiciário – Área Administrativa – Especialidade Contabilidade: 60 questões objetivas e discursiva.'
  ),
  preset(
    'trt4-analista-arquitetura',
    'TRT-4 — Analista Judiciário (Arquitetura)',
    ['trt4-analista-arquitetura'],
    ['trt4-analista-arquitetura-2026'],
    'Conteúdo do edital TRT-4 nº 01/2026 (FCC), Analista Judiciário – Área Apoio Especializado – Especialidade Arquitetura: 60 questões objetivas e discursiva.'
  ),
  preset(
    'trt4-analista-engenharia-civil',
    'TRT-4 — Analista Judiciário (Engenharia (Civil))',
    ['trt4-analista-engenharia-civil'],
    ['trt4-analista-engenharia-civil-2026'],
    'Conteúdo do edital TRT-4 nº 01/2026 (FCC), Analista Judiciário – Área Apoio Especializado – Especialidade Engenharia (Civil): 60 questões objetivas e discursiva.'
  ),
  preset(
    'trt4-analista-engenharia-eletrica',
    'TRT-4 — Analista Judiciário (Engenharia (Elétrica))',
    ['trt4-analista-engenharia-eletrica'],
    ['trt4-analista-engenharia-eletrica-2026'],
    'Conteúdo do edital TRT-4 nº 01/2026 (FCC), Analista Judiciário – Área Apoio Especializado – Especialidade Engenharia (Elétrica): 60 questões objetivas e discursiva.'
  ),
  preset(
    'trt4-analista-engenharia-seguranca-trabalho',
    'TRT-4 — Analista Judiciário (Engenharia (Segurança do Trabalho))',
    ['trt4-analista-engenharia-seguranca-trabalho'],
    ['trt4-analista-engenharia-seguranca-trabalho-2026'],
    'Conteúdo do edital TRT-4 nº 01/2026 (FCC), Analista Judiciário – Área Apoio Especializado – Especialidade Engenharia (Segurança do Trabalho): 60 questões objetivas e discursiva.'
  ),
  preset(
    'trt4-analista-estatistica',
    'TRT-4 — Analista Judiciário (Estatística)',
    ['trt4-analista-estatistica'],
    ['trt4-analista-estatistica-2026'],
    'Conteúdo do edital TRT-4 nº 01/2026 (FCC), Analista Judiciário – Área Apoio Especializado – Especialidade Estatística: 60 questões objetivas e discursiva.'
  ),
  preset(
    'trt4-analista-medicina-clinico-geral',
    'TRT-4 — Analista Judiciário (Medicina (Clínico Geral))',
    ['trt4-analista-medicina-clinico-geral'],
    ['trt4-analista-medicina-clinico-geral-2026'],
    'Conteúdo do edital TRT-4 nº 01/2026 (FCC), Analista Judiciário – Área Apoio Especializado – Especialidade Medicina (Clínico Geral): 60 questões objetivas e discursiva.'
  ),
  preset(
    'trt4-analista-medicina-cardiologia',
    'TRT-4 — Analista Judiciário (Medicina (Cardiologia))',
    ['trt4-analista-medicina-cardiologia'],
    ['trt4-analista-medicina-cardiologia-2026'],
    'Conteúdo do edital TRT-4 nº 01/2026 (FCC), Analista Judiciário – Área Apoio Especializado – Especialidade Medicina (Cardiologia): 60 questões objetivas e discursiva.'
  ),
  preset(
    'trt4-analista-medicina-trabalho',
    'TRT-4 — Analista Judiciário (Medicina (do Trabalho))',
    ['trt4-analista-medicina-trabalho'],
    ['trt4-analista-medicina-trabalho-2026'],
    'Conteúdo do edital TRT-4 nº 01/2026 (FCC), Analista Judiciário – Área Apoio Especializado – Especialidade Medicina (do Trabalho): 60 questões objetivas e discursiva.'
  ),
  preset(
    'trt4-analista-medicina-psiquiatria',
    'TRT-4 — Analista Judiciário (Medicina (Psiquiatria))',
    ['trt4-analista-medicina-psiquiatria'],
    ['trt4-analista-medicina-psiquiatria-2026'],
    'Conteúdo do edital TRT-4 nº 01/2026 (FCC), Analista Judiciário – Área Apoio Especializado – Especialidade Medicina (Psiquiatria): 60 questões objetivas e discursiva.'
  ),
  preset(
    'trt4-analista-tecnologia-informacao',
    'TRT-4 — Analista Judiciário (Tecnologia da Informação)',
    ['trt4-analista-tecnologia-informacao'],
    ['trt4-analista-tecnologia-informacao-2026'],
    'Conteúdo do edital TRT-4 nº 01/2026 (FCC), Analista Judiciário – Área Apoio Especializado – Especialidade Tecnologia da Informação: 60 questões objetivas e discursiva.'
  ),
  preset(
    'trt4-analista-biblioteconomia',
    'TRT-4 — Analista Judiciário (Biblioteconomia)',
    ['trt4-analista-biblioteconomia'],
    ['trt4-analista-biblioteconomia-2026'],
    'Conteúdo do edital TRT-4 nº 01/2026 (FCC), Analista Judiciário – Área Apoio Especializado – Especialidade Biblioteconomia: 60 questões objetivas e discursiva.'
  ),
  preset(
    'trt4-analista-comunicacao-social',
    'TRT-4 — Analista Judiciário (Comunicação Social)',
    ['trt4-analista-comunicacao-social'],
    ['trt4-analista-comunicacao-social-2026'],
    'Conteúdo do edital TRT-4 nº 01/2026 (FCC), Analista Judiciário – Área Apoio Especializado – Especialidade Comunicação Social: 60 questões objetivas e discursiva.'
  ),
  preset(
    'trt4-analista-servico-social',
    'TRT-4 — Analista Judiciário (Serviço Social)',
    ['trt4-analista-servico-social'],
    ['trt4-analista-servico-social-2026'],
    'Conteúdo do edital TRT-4 nº 01/2026 (FCC), Analista Judiciário – Área Apoio Especializado – Especialidade Serviço Social: 60 questões objetivas e discursiva.'
  ),
  preset(
    'trt4-analista-psicologia',
    'TRT-4 — Analista Judiciário (Psicologia)',
    ['trt4-analista-psicologia'],
    ['trt4-analista-psicologia-2026'],
    'Conteúdo do edital TRT-4 nº 01/2026 (FCC), Analista Judiciário – Área Apoio Especializado – Especialidade Psicologia: 60 questões objetivas e discursiva.'
  ),
  preset(
    'trt4-tecnico-administrativa',
    'TRT-4 — Técnico Judiciário (Administrativa)',
    ['trt4-tecnico-administrativa'],
    ['trt4-tecnico-administrativa-2026'],
    'Conteúdo do edital TRT-4 nº 01/2026 (FCC), Técnico Judiciário – Área Administrativa: 60 questões objetivas e discursiva.'
  ),
  preset(
    'trt4-tecnico-enfermagem',
    'TRT-4 — Técnico Judiciário (Enfermagem)',
    ['trt4-tecnico-enfermagem'],
    ['trt4-tecnico-enfermagem-2026'],
    'Conteúdo do edital TRT-4 nº 01/2026 (FCC), Técnico Judiciário – Área Apoio Especializado – Especialidade Enfermagem: 60 questões objetivas e discursiva.'
  ),
  preset(
    'trt4-tecnico-enf-trabalho',
    'TRT-4 — Técnico Judiciário (Enfermagem do Trabalho)',
    ['trt4-tecnico-enf-trabalho'],
    ['trt4-tecnico-enf-trabalho-2026'],
    'Conteúdo do edital TRT-4 nº 01/2026 (FCC), Técnico Judiciário – Área Apoio Especializado – Especialidade Enfermagem do Trabalho: 60 questões objetivas e discursiva.'
  ),
  preset(
    'trt4-tecnico-tecnologia-informacao',
    'TRT-4 — Técnico Judiciário (Tecnologia da Informação)',
    ['trt4-tecnico-tecnologia-informacao'],
    ['trt4-tecnico-tecnologia-informacao-2026'],
    'Conteúdo do edital TRT-4 nº 01/2026 (FCC), Técnico Judiciário – Área Apoio Especializado – Especialidade Tecnologia da Informação: 60 questões objetivas e discursiva.'
  ),
  preset(
    'trt4-tecnico-policia-judicial',
    'TRT-4 — Técnico Judiciário (Agente de Polícia Judicial)',
    ['trt4-tecnico-policia-judicial'],
    ['trt4-tecnico-policia-judicial-2026'],
    'Conteúdo do edital TRT-4 nº 01/2026 (FCC), Técnico Judiciário – Área Administrativa – Especialidade Agente de Polícia Judicial: 60 questões objetivas e teste físico.'
  ),
  preset(
    'petrobras-tecnico-enfermagem-do-trabalho',
    'Petrobras — Técnico (Enfermagem do Trabalho)',
    ['petrobras-tecnico-enfermagem-do-trabalho'],
    ['petrobras-tecnico-enfermagem-do-trabalho-2024'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2023.2 (Cebraspe), ênfase Enfermagem do Trabalho: 100 itens de certo ou errado.'
  ),
  preset(
    'petrobras-tecnico-inspecao-de-equipamentos-e-instalacoes',
    'Petrobras — Técnico (Inspeção de Equipamentos e Instalações)',
    ['petrobras-tecnico-inspecao-de-equipamentos-e-instalacoes'],
    ['petrobras-tecnico-inspecao-de-equipamentos-e-instalacoes-2024'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2023.2 (Cebraspe), ênfase Inspeção de Equipamentos e Instalações: 100 itens de certo ou errado.'
  ),
  preset(
    'petrobras-tecnico-logistica-de-transportes-controle',
    'Petrobras — Técnico (Logística de Transportes – Controle)',
    ['petrobras-tecnico-logistica-de-transportes-controle'],
    ['petrobras-tecnico-logistica-de-transportes-controle-2024'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2023.2 (Cebraspe), ênfase Logística de Transportes – Controle: 100 itens de certo ou errado.'
  ),
  preset(
    'petrobras-tecnico-manutencao-caldeiraria',
    'Petrobras — Técnico (Manutenção – Caldeiraria)',
    ['petrobras-tecnico-manutencao-caldeiraria'],
    ['petrobras-tecnico-manutencao-caldeiraria-2024'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2023.2 (Cebraspe), ênfase Manutenção – Caldeiraria: 100 itens de certo ou errado.'
  ),
  preset(
    'petrobras-tecnico-manutencao-eletrica',
    'Petrobras — Técnico (Manutenção – Elétrica)',
    ['petrobras-tecnico-manutencao-eletrica'],
    ['petrobras-tecnico-manutencao-eletrica-2024'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2023.2 (Cebraspe), ênfase Manutenção – Elétrica: 100 itens de certo ou errado.'
  ),
  preset(
    'petrobras-tecnico-manutencao-instrumentacao',
    'Petrobras — Técnico (Manutenção – Instrumentação)',
    ['petrobras-tecnico-manutencao-instrumentacao'],
    ['petrobras-tecnico-manutencao-instrumentacao-2024'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2023.2 (Cebraspe), ênfase Manutenção – Instrumentação: 100 itens de certo ou errado.'
  ),
  preset(
    'petrobras-tecnico-manutencao-mecanica',
    'Petrobras — Técnico (Manutenção – Mecânica)',
    ['petrobras-tecnico-manutencao-mecanica'],
    ['petrobras-tecnico-manutencao-mecanica-2024'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2023.2 (Cebraspe), ênfase Manutenção – Mecânica: 100 itens de certo ou errado.'
  ),
  preset(
    'petrobras-tecnico-operacao',
    'Petrobras — Técnico (Operação)',
    ['petrobras-tecnico-operacao'],
    ['petrobras-tecnico-operacao-2024'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2023.2 (Cebraspe), ênfase Operação: 100 itens de certo ou errado.'
  ),
  preset(
    'petrobras-tecnico-lastro',
    'Petrobras — Técnico (Operação de Lastro)',
    ['petrobras-tecnico-lastro'],
    ['petrobras-tecnico-lastro-2024'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2023.2 (Cebraspe), ênfase Operação de Lastro: 100 itens de certo ou errado.'
  ),
  preset(
    'petrobras-tecnico-projetos-construcao-e-montagem-edificacoes',
    'Petrobras — Técnico (Projetos, Construção e Montagem – Edificações)',
    ['petrobras-tecnico-projetos-construcao-e-montagem-edificacoes'],
    ['petrobras-tecnico-projetos-construcao-e-montagem-edificacoes-2024'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2023.2 (Cebraspe), ênfase Projetos, Construção e Montagem – Edificações: 100 itens de certo ou errado.'
  ),
  preset(
    'petrobras-tecnico-projetos-construcao-e-montagem-eletrica',
    'Petrobras — Técnico (Projetos, Construção e Montagem – Elétrica)',
    ['petrobras-tecnico-projetos-construcao-e-montagem-eletrica'],
    ['petrobras-tecnico-projetos-construcao-e-montagem-eletrica-2024'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2023.2 (Cebraspe), ênfase Projetos, Construção e Montagem – Elétrica: 100 itens de certo ou errado.'
  ),
  preset(
    'petrobras-tecnico-projetos-construcao-e-montagem-instrumentacao',
    'Petrobras — Técnico (Projetos, Construção e Montagem – Instrumentação)',
    ['petrobras-tecnico-projetos-construcao-e-montagem-instrumentacao'],
    ['petrobras-tecnico-projetos-construcao-e-montagem-instrumentacao-2024'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2023.2 (Cebraspe), ênfase Projetos, Construção e Montagem – Instrumentação: 100 itens de certo ou errado.'
  ),
  preset(
    'petrobras-tecnico-projetos-construcao-e-montagem-mecanica',
    'Petrobras — Técnico (Projetos, Construção e Montagem – Mecânica)',
    ['petrobras-tecnico-projetos-construcao-e-montagem-mecanica'],
    ['petrobras-tecnico-projetos-construcao-e-montagem-mecanica-2024'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2023.2 (Cebraspe), ênfase Projetos, Construção e Montagem – Mecânica: 100 itens de certo ou errado.'
  ),
  preset(
    'petrobras-tecnico-quimica-de-petroleo',
    'Petrobras — Técnico (Química de Petróleo)',
    ['petrobras-tecnico-quimica-de-petroleo'],
    ['petrobras-tecnico-quimica-de-petroleo-2024'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2023.2 (Cebraspe), ênfase Química de Petróleo: 100 itens de certo ou errado.'
  ),
  preset(
    'petrobras-tecnico-seguranca-do-trabalho',
    'Petrobras — Técnico (Segurança do Trabalho)',
    ['petrobras-tecnico-seguranca-do-trabalho'],
    ['petrobras-tecnico-seguranca-do-trabalho-2024'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2023.2 (Cebraspe), ênfase Segurança do Trabalho: 100 itens de certo ou errado.'
  ),
  preset(
    'petrobras-tecnico-suprimento-de-bens-e-servicos-administracao',
    'Petrobras — Técnico (Suprimento de Bens e Serviços – Administração)',
    ['petrobras-tecnico-suprimento-de-bens-e-servicos-administracao'],
    ['petrobras-tecnico-suprimento-de-bens-e-servicos-administracao-2024'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2023.2 (Cebraspe), ênfase Suprimento de Bens e Serviços – Administração: 100 itens de certo ou errado.'
  ),
  preset(
    'petrobras-superior-administracao',
    'Petrobras — Nível Superior (Administração)',
    ['petrobras-superior-administracao'],
    ['petrobras-superior-administracao-2022'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2021.1 (Cebraspe), ênfase Administração: 120 itens de certo ou errado.'
  ),
  preset(
    'petrobras-superior-analise-comercio-e-suprimento',
    'Petrobras — Nível Superior (Análise – Comércio e Suprimento)',
    ['petrobras-superior-analise-comercio-e-suprimento'],
    ['petrobras-superior-analise-comercio-e-suprimento-2022'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2021.1 (Cebraspe), ênfase Análise – Comércio e Suprimento: 120 itens de certo ou errado.'
  ),
  preset(
    'petrobras-superior-analise-transporte-maritimo',
    'Petrobras — Nível Superior (Análise – Transporte Marítimo)',
    ['petrobras-superior-analise-transporte-maritimo'],
    ['petrobras-superior-analise-transporte-maritimo-2022'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2021.1 (Cebraspe), ênfase Análise – Transporte Marítimo: 120 itens de certo ou errado.'
  ),
  preset(
    'petrobras-superior-analista-de-sistemas-engenharia-de-software',
    'Petrobras — Nível Superior (Analista de Sistemas – Engenharia de Software)',
    ['petrobras-superior-analista-de-sistemas-engenharia-de-software'],
    ['petrobras-superior-analista-de-sistemas-engenharia-de-software-2022'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2021.1 (Cebraspe), ênfase Analista de Sistemas – Engenharia de Software: 120 itens de certo ou errado.'
  ),
  preset(
    'petrobras-superior-analista-de-sistemas-infraestrutura',
    'Petrobras — Nível Superior (Analista de Sistemas – Infraestrutura)',
    ['petrobras-superior-analista-de-sistemas-infraestrutura'],
    ['petrobras-superior-analista-de-sistemas-infraestrutura-2022'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2021.1 (Cebraspe), ênfase Analista de Sistemas – Infraestrutura: 120 itens de certo ou errado.'
  ),
  preset(
    'petrobras-superior-analista-de-sistemas-processos-de-negocio',
    'Petrobras — Nível Superior (Analista de Sistemas – Processos de Negócio)',
    ['petrobras-superior-analista-de-sistemas-processos-de-negocio'],
    ['petrobras-superior-analista-de-sistemas-processos-de-negocio-2022'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2021.1 (Cebraspe), ênfase Analista de Sistemas – Processos de Negócio: 120 itens de certo ou errado.'
  ),
  preset(
    'petrobras-superior-ciencia-de-dados',
    'Petrobras — Nível Superior (Ciência de Dados)',
    ['petrobras-superior-ciencia-de-dados'],
    ['petrobras-superior-ciencia-de-dados-2022'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2021.1 (Cebraspe), ênfase Ciência de Dados: 120 itens de certo ou errado.'
  ),
  preset(
    'petrobras-superior-economia',
    'Petrobras — Nível Superior (Economia)',
    ['petrobras-superior-economia'],
    ['petrobras-superior-economia-2022'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2021.1 (Cebraspe), ênfase Economia: 120 itens de certo ou errado.'
  ),
  preset(
    'petrobras-superior-engenharia-ambiental',
    'Petrobras — Nível Superior (Engenharia Ambiental)',
    ['petrobras-superior-engenharia-ambiental'],
    ['petrobras-superior-engenharia-ambiental-2022'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2021.1 (Cebraspe), ênfase Engenharia Ambiental: 120 itens de certo ou errado.'
  ),
  preset(
    'petrobras-superior-engenharia-civil',
    'Petrobras — Nível Superior (Engenharia Civil)',
    ['petrobras-superior-engenharia-civil'],
    ['petrobras-superior-engenharia-civil-2022'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2021.1 (Cebraspe), ênfase Engenharia Civil: 120 itens de certo ou errado.'
  ),
  preset(
    'petrobras-superior-engenharia-de-equipamentos-eletrica',
    'Petrobras — Nível Superior (Engenharia de Equipamentos – Elétrica)',
    ['petrobras-superior-engenharia-de-equipamentos-eletrica'],
    ['petrobras-superior-engenharia-de-equipamentos-eletrica-2022'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2021.1 (Cebraspe), ênfase Engenharia de Equipamentos – Elétrica: 120 itens de certo ou errado.'
  ),
  preset(
    'petrobras-superior-engenharia-de-equipamentos-eletronica',
    'Petrobras — Nível Superior (Engenharia de Equipamentos – Eletrônica)',
    ['petrobras-superior-engenharia-de-equipamentos-eletronica'],
    ['petrobras-superior-engenharia-de-equipamentos-eletronica-2022'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2021.1 (Cebraspe), ênfase Engenharia de Equipamentos – Eletrônica: 120 itens de certo ou errado.'
  ),
  preset(
    'petrobras-superior-engenharia-de-equipamentos-inspecao',
    'Petrobras — Nível Superior (Engenharia de Equipamentos – Inspeção)',
    ['petrobras-superior-engenharia-de-equipamentos-inspecao'],
    ['petrobras-superior-engenharia-de-equipamentos-inspecao-2022'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2021.1 (Cebraspe), ênfase Engenharia de Equipamentos – Inspeção: 120 itens de certo ou errado.'
  ),
  preset(
    'petrobras-superior-engenharia-de-equipamentos-mecanica',
    'Petrobras — Nível Superior (Engenharia de Equipamentos – Mecânica)',
    ['petrobras-superior-engenharia-de-equipamentos-mecanica'],
    ['petrobras-superior-engenharia-de-equipamentos-mecanica-2022'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2021.1 (Cebraspe), ênfase Engenharia de Equipamentos – Mecânica: 120 itens de certo ou errado.'
  ),
  preset(
    'petrobras-superior-engenharia-de-equipamentos-terminais-e-dutos',
    'Petrobras — Nível Superior (Engenharia de Equipamentos – Terminais e Dutos)',
    ['petrobras-superior-engenharia-de-equipamentos-terminais-e-dutos'],
    ['petrobras-superior-engenharia-de-equipamentos-terminais-e-dutos-2022'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2021.1 (Cebraspe), ênfase Engenharia de Equipamentos – Terminais e Dutos: 120 itens de certo ou errado.'
  ),
  preset(
    'petrobras-superior-engenharia-de-petroleo',
    'Petrobras — Nível Superior (Engenharia de Petróleo)',
    ['petrobras-superior-engenharia-de-petroleo'],
    ['petrobras-superior-engenharia-de-petroleo-2022'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2021.1 (Cebraspe), ênfase Engenharia de Petróleo: 120 itens de certo ou errado.'
  ),
  preset(
    'petrobras-superior-engenharia-de-processamento',
    'Petrobras — Nível Superior (Engenharia de Processamento)',
    ['petrobras-superior-engenharia-de-processamento'],
    ['petrobras-superior-engenharia-de-processamento-2022'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2021.1 (Cebraspe), ênfase Engenharia de Processamento: 120 itens de certo ou errado.'
  ),
  preset(
    'petrobras-superior-engenharia-de-producao',
    'Petrobras — Nível Superior (Engenharia de Produção)',
    ['petrobras-superior-engenharia-de-producao'],
    ['petrobras-superior-engenharia-de-producao-2022'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2021.1 (Cebraspe), ênfase Engenharia de Produção: 120 itens de certo ou errado.'
  ),
  preset(
    'petrobras-superior-engenharia-de-seguranca-de-processo',
    'Petrobras — Nível Superior (Engenharia de Segurança de Processo)',
    ['petrobras-superior-engenharia-de-seguranca-de-processo'],
    ['petrobras-superior-engenharia-de-seguranca-de-processo-2022'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2021.1 (Cebraspe), ênfase Engenharia de Segurança de Processo: 120 itens de certo ou errado.'
  ),
  preset(
    'petrobras-superior-engenharia-de-seguranca-do-trabalho',
    'Petrobras — Nível Superior (Engenharia de Segurança do Trabalho)',
    ['petrobras-superior-engenharia-de-seguranca-do-trabalho'],
    ['petrobras-superior-engenharia-de-seguranca-do-trabalho-2022'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2021.1 (Cebraspe), ênfase Engenharia de Segurança do Trabalho: 120 itens de certo ou errado.'
  ),
  preset(
    'petrobras-superior-engenharia-naval',
    'Petrobras — Nível Superior (Engenharia Naval)',
    ['petrobras-superior-engenharia-naval'],
    ['petrobras-superior-engenharia-naval-2022'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2021.1 (Cebraspe), ênfase Engenharia Naval: 120 itens de certo ou errado.'
  ),
  preset(
    'petrobras-superior-geofisica-fisica',
    'Petrobras — Nível Superior (Geofísica – Física)',
    ['petrobras-superior-geofisica-fisica'],
    ['petrobras-superior-geofisica-fisica-2022'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2021.1 (Cebraspe), ênfase Geofísica – Física: 120 itens de certo ou errado.'
  ),
  preset(
    'petrobras-superior-geofisica-geologia',
    'Petrobras — Nível Superior (Geofísica – Geologia)',
    ['petrobras-superior-geofisica-geologia'],
    ['petrobras-superior-geofisica-geologia-2022'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2021.1 (Cebraspe), ênfase Geofísica – Geologia: 120 itens de certo ou errado.'
  ),
  preset(
    'petrobras-superior-geologia',
    'Petrobras — Nível Superior (Geologia)',
    ['petrobras-superior-geologia'],
    ['petrobras-superior-geologia-2022'],
    'Conteúdo do edital nº 1 – Petrobras/PSP RH 2021.1 (Cebraspe), ênfase Geologia: 120 itens de certo ou errado.'
  ),
  preset(
    'transpetro-mar-auxiliar-de-saude',
    'Transpetro — Mar (Auxiliar de Saúde)',
    ['transpetro-mar-auxiliar-de-saude'],
    ['transpetro-mar-auxiliar-de-saude-2026'],
    'Conteúdo do edital nº 01 – Transpetro/PSP/Mar-2026.1 (Cesgranrio), Auxiliar de Saúde: 50 questões objetivas.'
  ),
  preset(
    'transpetro-mar-condutor-bombeador',
    'Transpetro — Mar (Condutor Bombeador)',
    ['transpetro-mar-condutor-bombeador'],
    ['transpetro-mar-condutor-bombeador-2026'],
    'Conteúdo do edital nº 01 – Transpetro/PSP/Mar-2026.1 (Cesgranrio), Condutor Bombeador: 50 questões objetivas.'
  ),
  preset(
    'transpetro-mar-condutor-mecanico',
    'Transpetro — Mar (Condutor Mecânico)',
    ['transpetro-mar-condutor-mecanico'],
    ['transpetro-mar-condutor-mecanico-2026'],
    'Conteúdo do edital nº 01 – Transpetro/PSP/Mar-2026.1 (Cesgranrio), Condutor Mecânico: 50 questões objetivas.'
  ),
  preset(
    'transpetro-mar-cozinheiro',
    'Transpetro — Mar (Cozinheiro)',
    ['transpetro-mar-cozinheiro'],
    ['transpetro-mar-cozinheiro-2026'],
    'Conteúdo do edital nº 01 – Transpetro/PSP/Mar-2026.1 (Cesgranrio), Cozinheiro: 50 questões objetivas.'
  ),
  preset(
    'transpetro-mar-eletricista',
    'Transpetro — Mar (Eletricista)',
    ['transpetro-mar-eletricista'],
    ['transpetro-mar-eletricista-2026'],
    'Conteúdo do edital nº 01 – Transpetro/PSP/Mar-2026.1 (Cesgranrio), Eletricista: 50 questões objetivas.'
  ),
  preset(
    'transpetro-mar-moco-de-conves',
    'Transpetro — Mar (Moço de Convés)',
    ['transpetro-mar-moco-de-conves'],
    ['transpetro-mar-moco-de-conves-2026'],
    'Conteúdo do edital nº 01 – Transpetro/PSP/Mar-2026.1 (Cesgranrio), Moço de Convés: 50 questões objetivas.'
  ),
  preset(
    'transpetro-mar-moco-de-maquinas',
    'Transpetro — Mar (Moço de Máquinas)',
    ['transpetro-mar-moco-de-maquinas'],
    ['transpetro-mar-moco-de-maquinas-2026'],
    'Conteúdo do edital nº 01 – Transpetro/PSP/Mar-2026.1 (Cesgranrio), Moço de Máquinas: 50 questões objetivas.'
  ),
  preset(
    'transpetro-mar-taifeiro',
    'Transpetro — Mar (Taifeiro)',
    ['transpetro-mar-taifeiro'],
    ['transpetro-mar-taifeiro-2026'],
    'Conteúdo do edital nº 01 – Transpetro/PSP/Mar-2026.1 (Cesgranrio), Taifeiro: 50 questões objetivas.'
  ),
  preset(
    'transpetro-segundo-oficial-de-maquinas',
    'Transpetro — Oficial (Segundo Oficial de Máquinas)',
    ['transpetro-segundo-oficial-de-maquinas'],
    ['transpetro-segundo-oficial-de-maquinas-2026'],
    'Conteúdo do edital nº 02 – Transpetro/PSP/Mar-2026.2 (Cesgranrio), Segundo Oficial de Máquinas: 70 questões objetivas.'
  ),
  preset(
    'transpetro-segundo-oficial-de-nautica',
    'Transpetro — Oficial (Segundo Oficial de Náutica)',
    ['transpetro-segundo-oficial-de-nautica'],
    ['transpetro-segundo-oficial-de-nautica-2026'],
    'Conteúdo do edital nº 02 – Transpetro/PSP/Mar-2026.2 (Cesgranrio), Segundo Oficial de Náutica: 70 questões objetivas.'
  ),
  preset(
    'transpetro-tecnico-administracao-e-controle',
    'Transpetro — Técnico (Administração e Controle)',
    ['transpetro-tecnico-administracao-e-controle'],
    ['transpetro-tecnico-administracao-e-controle-2026'],
    'Conteúdo do edital nº 03 – Transpetro/PSP/Terra/Nível Médio-2026.3 (Cesgranrio), Administração e Controle: 60 questões objetivas.'
  ),
  preset(
    'transpetro-tecnico-ambiental',
    'Transpetro — Técnico (Ambiental)',
    ['transpetro-tecnico-ambiental'],
    ['transpetro-tecnico-ambiental-2026'],
    'Conteúdo do edital nº 03 – Transpetro/PSP/Terra/Nível Médio-2026.3 (Cesgranrio), Ambiental: 60 questões objetivas.'
  ),
  preset(
    'transpetro-tecnico-contabilidade',
    'Transpetro — Técnico (Contabilidade)',
    ['transpetro-tecnico-contabilidade'],
    ['transpetro-tecnico-contabilidade-2026'],
    'Conteúdo do edital nº 03 – Transpetro/PSP/Terra/Nível Médio-2026.3 (Cesgranrio), Contabilidade: 60 questões objetivas.'
  ),
  preset(
    'transpetro-tecnico-dutos-e-terminais',
    'Transpetro — Técnico (Dutos e Terminais)',
    ['transpetro-tecnico-dutos-e-terminais'],
    ['transpetro-tecnico-dutos-e-terminais-2026'],
    'Conteúdo do edital nº 03 – Transpetro/PSP/Terra/Nível Médio-2026.3 (Cesgranrio), Dutos e Terminais: 60 questões objetivas.'
  ),
  preset(
    'transpetro-tecnico-enfermagem-do-trabalho',
    'Transpetro — Técnico (Enfermagem do Trabalho)',
    ['transpetro-tecnico-enfermagem-do-trabalho'],
    ['transpetro-tecnico-enfermagem-do-trabalho-2026'],
    'Conteúdo do edital nº 03 – Transpetro/PSP/Terra/Nível Médio-2026.3 (Cesgranrio), Enfermagem do Trabalho: 60 questões objetivas.'
  ),
  preset(
    'transpetro-tecnico-faixa-de-dutos',
    'Transpetro — Técnico (Faixa de Dutos)',
    ['transpetro-tecnico-faixa-de-dutos'],
    ['transpetro-tecnico-faixa-de-dutos-2026'],
    'Conteúdo do edital nº 03 – Transpetro/PSP/Terra/Nível Médio-2026.3 (Cesgranrio), Faixa de Dutos: 60 questões objetivas.'
  ),
  preset(
    'transpetro-tecnico-inspecao-de-equipamentos-e-instalacoes',
    'Transpetro — Técnico (Inspeção de Equipamentos e Instalações)',
    ['transpetro-tecnico-inspecao-de-equipamentos-e-instalacoes'],
    ['transpetro-tecnico-inspecao-de-equipamentos-e-instalacoes-2026'],
    'Conteúdo do edital nº 03 – Transpetro/PSP/Terra/Nível Médio-2026.3 (Cesgranrio), Inspeção de Equipamentos e Instalações: 60 questões objetivas.'
  ),
  preset(
    'transpetro-tecnico-manutencao-eletrica',
    'Transpetro — Técnico (Manutenção – Elétrica)',
    ['transpetro-tecnico-manutencao-eletrica'],
    ['transpetro-tecnico-manutencao-eletrica-2026'],
    'Conteúdo do edital nº 03 – Transpetro/PSP/Terra/Nível Médio-2026.3 (Cesgranrio), Manutenção – Elétrica: 60 questões objetivas.'
  ),
  preset(
    'transpetro-tecnico-manutencao-eletronica',
    'Transpetro — Técnico (Manutenção – Eletrônica)',
    ['transpetro-tecnico-manutencao-eletronica'],
    ['transpetro-tecnico-manutencao-eletronica-2026'],
    'Conteúdo do edital nº 03 – Transpetro/PSP/Terra/Nível Médio-2026.3 (Cesgranrio), Manutenção – Eletrônica: 60 questões objetivas.'
  ),
  preset(
    'transpetro-tecnico-manutencao-instrumentacao',
    'Transpetro — Técnico (Manutenção – Instrumentação)',
    ['transpetro-tecnico-manutencao-instrumentacao'],
    ['transpetro-tecnico-manutencao-instrumentacao-2026'],
    'Conteúdo do edital nº 03 – Transpetro/PSP/Terra/Nível Médio-2026.3 (Cesgranrio), Manutenção – Instrumentação: 60 questões objetivas.'
  ),
  preset(
    'transpetro-tecnico-manutencao-mecanica',
    'Transpetro — Técnico (Manutenção – Mecânica)',
    ['transpetro-tecnico-manutencao-mecanica'],
    ['transpetro-tecnico-manutencao-mecanica-2026'],
    'Conteúdo do edital nº 03 – Transpetro/PSP/Terra/Nível Médio-2026.3 (Cesgranrio), Manutenção – Mecânica: 60 questões objetivas.'
  ),
  preset(
    'transpetro-tecnico-monitoramento-logistico',
    'Transpetro — Técnico (Monitoramento Logístico)',
    ['transpetro-tecnico-monitoramento-logistico'],
    ['transpetro-tecnico-monitoramento-logistico-2026'],
    'Conteúdo do edital nº 03 – Transpetro/PSP/Terra/Nível Médio-2026.3 (Cesgranrio), Monitoramento Logístico: 60 questões objetivas.'
  ),
  preset(
    'transpetro-tecnico-naval',
    'Transpetro — Técnico (Naval)',
    ['transpetro-tecnico-naval'],
    ['transpetro-tecnico-naval-2026'],
    'Conteúdo do edital nº 03 – Transpetro/PSP/Terra/Nível Médio-2026.3 (Cesgranrio), Naval: 60 questões objetivas.'
  ),
  preset(
    'transpetro-tecnico-projeto-construcao-e-montagem-edificacoes',
    'Transpetro — Técnico (Projeto, Construção e Montagem – Edificações)',
    ['transpetro-tecnico-projeto-construcao-e-montagem-edificacoes'],
    ['transpetro-tecnico-projeto-construcao-e-montagem-edificacoes-2026'],
    'Conteúdo do edital nº 03 – Transpetro/PSP/Terra/Nível Médio-2026.3 (Cesgranrio), Projeto, Construção e Montagem – Edificações: 60 questões objetivas.'
  ),
  preset(
    'transpetro-tecnico-projeto-construcao-e-montagem-mecanica',
    'Transpetro — Técnico (Projeto, Construção e Montagem – Mecânica)',
    ['transpetro-tecnico-projeto-construcao-e-montagem-mecanica'],
    ['transpetro-tecnico-projeto-construcao-e-montagem-mecanica-2026'],
    'Conteúdo do edital nº 03 – Transpetro/PSP/Terra/Nível Médio-2026.3 (Cesgranrio), Projeto, Construção e Montagem – Mecânica: 60 questões objetivas.'
  ),
  preset(
    'transpetro-tecnico-quimica-do-petroleo',
    'Transpetro — Técnico (Química do Petróleo)',
    ['transpetro-tecnico-quimica-do-petroleo'],
    ['transpetro-tecnico-quimica-do-petroleo-2026'],
    'Conteúdo do edital nº 03 – Transpetro/PSP/Terra/Nível Médio-2026.3 (Cesgranrio), Química do Petróleo: 60 questões objetivas.'
  ),
  preset(
    'transpetro-tecnico-seguranca',
    'Transpetro — Técnico (Segurança)',
    ['transpetro-tecnico-seguranca'],
    ['transpetro-tecnico-seguranca-2026'],
    'Conteúdo do edital nº 03 – Transpetro/PSP/Terra/Nível Médio-2026.3 (Cesgranrio), Segurança: 60 questões objetivas.'
  ),
  preset(
    'transpetro-tecnico-suprimento-de-bens-e-servicos',
    'Transpetro — Técnico (Suprimento de Bens e Serviços)',
    ['transpetro-tecnico-suprimento-de-bens-e-servicos'],
    ['transpetro-tecnico-suprimento-de-bens-e-servicos-2026'],
    'Conteúdo do edital nº 03 – Transpetro/PSP/Terra/Nível Médio-2026.3 (Cesgranrio), Suprimento de Bens e Serviços: 60 questões objetivas.'
  ),
  preset(
    'transpetro-superior-administracao',
    'Transpetro — Nível Superior (Administração)',
    ['transpetro-superior-administracao'],
    ['transpetro-superior-administracao-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Administração: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-advocacia',
    'Transpetro — Nível Superior (Advocacia)',
    ['transpetro-superior-advocacia'],
    ['transpetro-superior-advocacia-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Advocacia: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-analise-ambiental',
    'Transpetro — Nível Superior (Análise Ambiental)',
    ['transpetro-superior-analise-ambiental'],
    ['transpetro-superior-analise-ambiental-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Análise Ambiental: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-analise-de-sistemas-infraestrutura',
    'Transpetro — Nível Superior (Análise de Sistemas – Infraestrutura)',
    ['transpetro-superior-analise-de-sistemas-infraestrutura'],
    ['transpetro-superior-analise-de-sistemas-infraestrutura-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Análise de Sistemas – Infraestrutura: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-analise-de-sistemas-processos-de-negocios',
    'Transpetro — Nível Superior (Análise de Sistemas – Processos de Negócios)',
    ['transpetro-superior-analise-de-sistemas-processos-de-negocios'],
    ['transpetro-superior-analise-de-sistemas-processos-de-negocios-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Análise de Sistemas – Processos de Negócios: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-analise-de-sistemas-sap',
    'Transpetro — Nível Superior (Análise de Sistemas – SAP)',
    ['transpetro-superior-analise-de-sistemas-sap'],
    ['transpetro-superior-analise-de-sistemas-sap-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Análise de Sistemas – SAP: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-analise-de-sistemas-seguranca-cibernetica-e-da-informacao',
    'Transpetro — Nível Superior (Análise de Sistemas – Segurança Cibernética e da Informação)',
    ['transpetro-superior-analise-de-sistemas-seguranca-cibernetica-e-da-informacao'],
    ['transpetro-superior-analise-de-sistemas-seguranca-cibernetica-e-da-informacao-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Análise de Sistemas – Segurança Cibernética e da Informação: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-ciencia-de-dados',
    'Transpetro — Nível Superior (Ciência de Dados)',
    ['transpetro-superior-ciencia-de-dados'],
    ['transpetro-superior-ciencia-de-dados-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Ciência de Dados: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-comercializacao-e-logistica-comercio-e-suprimentos',
    'Transpetro — Nível Superior (Comercialização e Logística – Comércio e Suprimentos)',
    ['transpetro-superior-comercializacao-e-logistica-comercio-e-suprimentos'],
    ['transpetro-superior-comercializacao-e-logistica-comercio-e-suprimentos-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Comercialização e Logística – Comércio e Suprimentos: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-comercializacao-e-logistica-transporte-maritimo',
    'Transpetro — Nível Superior (Comercialização e Logística – Transporte Marítimo)',
    ['transpetro-superior-comercializacao-e-logistica-transporte-maritimo'],
    ['transpetro-superior-comercializacao-e-logistica-transporte-maritimo-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Comercialização e Logística – Transporte Marítimo: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-comunicacao-social-jornalismo',
    'Transpetro — Nível Superior (Comunicação Social – Jornalismo)',
    ['transpetro-superior-comunicacao-social-jornalismo'],
    ['transpetro-superior-comunicacao-social-jornalismo-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Comunicação Social – Jornalismo: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-comunicacao-social-relacoes-publicas',
    'Transpetro — Nível Superior (Comunicação Social – Relações Públicas)',
    ['transpetro-superior-comunicacao-social-relacoes-publicas'],
    ['transpetro-superior-comunicacao-social-relacoes-publicas-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Comunicação Social – Relações Públicas: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-contabilidade',
    'Transpetro — Nível Superior (Contabilidade)',
    ['transpetro-superior-contabilidade'],
    ['transpetro-superior-contabilidade-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Contabilidade: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-enfermagem-do-trabalho',
    'Transpetro — Nível Superior (Enfermagem do Trabalho)',
    ['transpetro-superior-enfermagem-do-trabalho'],
    ['transpetro-superior-enfermagem-do-trabalho-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Enfermagem do Trabalho: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-engenharia-ambiental',
    'Transpetro — Nível Superior (Engenharia Ambiental)',
    ['transpetro-superior-engenharia-ambiental'],
    ['transpetro-superior-engenharia-ambiental-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Engenharia Ambiental: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-engenharia-civil',
    'Transpetro — Nível Superior (Engenharia Civil)',
    ['transpetro-superior-engenharia-civil'],
    ['transpetro-superior-engenharia-civil-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Engenharia Civil: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-engenharia-de-automacao',
    'Transpetro — Nível Superior (Engenharia de Automação)',
    ['transpetro-superior-engenharia-de-automacao'],
    ['transpetro-superior-engenharia-de-automacao-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Engenharia de Automação: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-engenharia-de-inspecao',
    'Transpetro — Nível Superior (Engenharia de Inspeção)',
    ['transpetro-superior-engenharia-de-inspecao'],
    ['transpetro-superior-engenharia-de-inspecao-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Engenharia de Inspeção: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-engenharia-de-producao',
    'Transpetro — Nível Superior (Engenharia de Produção)',
    ['transpetro-superior-engenharia-de-producao'],
    ['transpetro-superior-engenharia-de-producao-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Engenharia de Produção: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-engenharia-de-seguranca-de-processo',
    'Transpetro — Nível Superior (Engenharia de Segurança de Processo)',
    ['transpetro-superior-engenharia-de-seguranca-de-processo'],
    ['transpetro-superior-engenharia-de-seguranca-de-processo-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Engenharia de Segurança de Processo: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-engenharia-de-seguranca-do-trabalho',
    'Transpetro — Nível Superior (Engenharia de Segurança do Trabalho)',
    ['transpetro-superior-engenharia-de-seguranca-do-trabalho'],
    ['transpetro-superior-engenharia-de-seguranca-do-trabalho-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Engenharia de Segurança do Trabalho: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-engenharia-de-telecomunicacoes',
    'Transpetro — Nível Superior (Engenharia de Telecomunicações)',
    ['transpetro-superior-engenharia-de-telecomunicacoes'],
    ['transpetro-superior-engenharia-de-telecomunicacoes-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Engenharia de Telecomunicações: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-engenharia-eletrica',
    'Transpetro — Nível Superior (Engenharia Elétrica)',
    ['transpetro-superior-engenharia-eletrica'],
    ['transpetro-superior-engenharia-eletrica-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Engenharia Elétrica: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-engenharia-geotecnica',
    'Transpetro — Nível Superior (Engenharia Geotécnica)',
    ['transpetro-superior-engenharia-geotecnica'],
    ['transpetro-superior-engenharia-geotecnica-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Engenharia Geotécnica: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-engenharia-mecanica',
    'Transpetro — Nível Superior (Engenharia Mecânica)',
    ['transpetro-superior-engenharia-mecanica'],
    ['transpetro-superior-engenharia-mecanica-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Engenharia Mecânica: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-engenharia-naval',
    'Transpetro — Nível Superior (Engenharia Naval)',
    ['transpetro-superior-engenharia-naval'],
    ['transpetro-superior-engenharia-naval-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Engenharia Naval: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-engenharia-quimica',
    'Transpetro — Nível Superior (Engenharia Química)',
    ['transpetro-superior-engenharia-quimica'],
    ['transpetro-superior-engenharia-quimica-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Engenharia Química: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-medicina-do-trabalho',
    'Transpetro — Nível Superior (Medicina do Trabalho)',
    ['transpetro-superior-medicina-do-trabalho'],
    ['transpetro-superior-medicina-do-trabalho-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Medicina do Trabalho: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-nutricao',
    'Transpetro — Nível Superior (Nutrição)',
    ['transpetro-superior-nutricao'],
    ['transpetro-superior-nutricao-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Nutrição: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-odontologia',
    'Transpetro — Nível Superior (Odontologia)',
    ['transpetro-superior-odontologia'],
    ['transpetro-superior-odontologia-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Odontologia: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-psicologia',
    'Transpetro — Nível Superior (Psicologia)',
    ['transpetro-superior-psicologia'],
    ['transpetro-superior-psicologia-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Psicologia: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-quimica',
    'Transpetro — Nível Superior (Química)',
    ['transpetro-superior-quimica'],
    ['transpetro-superior-quimica-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Química: 70 questões objetivas.'
  ),
  preset(
    'transpetro-superior-servico-social',
    'Transpetro — Nível Superior (Serviço Social)',
    ['transpetro-superior-servico-social'],
    ['transpetro-superior-servico-social-2026'],
    'Conteúdo do edital nº 04 – Transpetro/PSP/Terra/Nível Superior-2026.4 (Cesgranrio), Serviço Social: 70 questões objetivas.'
  ),
  preset(
    'cnu24-bloco-1',
    'CNU 2024 — Bloco 1: Infraestrutura, Exatas e Engenharia',
    ['cnu24-bloco-1'],
    ['cnu24-bloco-1-2024'],
    'Conteúdo do bloco 1 do CNU 2024 (Cesgranrio): 70 questões objetivas.'
  ),
  preset(
    'cnu24-bloco-2',
    'CNU 2024 — Bloco 2: Tecnologia, Dados e Informação',
    ['cnu24-bloco-2'],
    ['cnu24-bloco-2-2024'],
    'Conteúdo do bloco 2 do CNU 2024 (Cesgranrio): 70 questões objetivas.'
  ),
  preset(
    'cnu24-bloco-3',
    'CNU 2024 — Bloco 3: Ambiental, Agrário e Biológicas',
    ['cnu24-bloco-3'],
    ['cnu24-bloco-3-2024'],
    'Conteúdo do bloco 3 do CNU 2024 (Cesgranrio): 70 questões objetivas.'
  ),
  preset(
    'cnu24-bloco-4',
    'CNU 2024 — Bloco 4: Trabalho e Saúde do Servidor',
    ['cnu24-bloco-4'],
    ['cnu24-bloco-4-2024'],
    'Conteúdo do bloco 4 do CNU 2024 (Cesgranrio): 70 questões objetivas.'
  ),
  preset(
    'cnu24-bloco-5',
    'CNU 2024 — Bloco 5: Educação, Saúde, Desenvolvimento Social e Direitos Humanos',
    ['cnu24-bloco-5'],
    ['cnu24-bloco-5-2024'],
    'Conteúdo do bloco 5 do CNU 2024 (Cesgranrio): 70 questões objetivas.'
  ),
  preset(
    'cnu24-bloco-6',
    'CNU 2024 — Bloco 6: Setores Econômicos e Regulação',
    ['cnu24-bloco-6'],
    ['cnu24-bloco-6-2024'],
    'Conteúdo do bloco 6 do CNU 2024 (Cesgranrio): 70 questões objetivas.'
  ),
  preset(
    'cnu24-bloco-7',
    'CNU 2024 — Bloco 7: Gestão Governamental e Administração Pública',
    ['cnu24-bloco-7'],
    ['cnu24-bloco-7-2024'],
    'Conteúdo do bloco 7 do CNU 2024 (Cesgranrio): 70 questões objetivas. Inclui cargos do IBGE.'
  ),
  preset(
    'cnu24-bloco-8',
    'CNU 2024 — Bloco 8: Nível Intermediário',
    ['cnu24-bloco-8'],
    ['cnu24-bloco-8-2024'],
    'Conteúdo do bloco 8 do CNU 2024 (Cesgranrio): 60 questões objetivas. Inclui o cargo de Técnico em Informações Geográficas e Estatísticas do IBGE.'
  ),
  preset(
    'cnu25-bloco-1',
    'CNU 2025 — Bloco 1: Seguridade Social: Saúde, Assistência Social e Previdência Social',
    ['cnu25-bloco-1'],
    ['cnu25-bloco-1-2025'],
    'Conteúdo do bloco 1 do CNU 2025 (FGV): 90 questões objetivas. Inclui o cargo de Analista do Seguro Social do INSS.'
  ),
  preset(
    'cnu25-bloco-2',
    'CNU 2025 — Bloco 2: Cultura e Educação',
    ['cnu25-bloco-2'],
    ['cnu25-bloco-2-2025'],
    'Conteúdo do bloco 2 do CNU 2025 (FGV): 90 questões objetivas.'
  ),
  preset(
    'cnu25-bloco-3',
    'CNU 2025 — Bloco 3: Ciência, Dados e Tecnologia',
    ['cnu25-bloco-3'],
    ['cnu25-bloco-3-2025'],
    'Conteúdo do bloco 3 do CNU 2025 (FGV): 90 questões objetivas.'
  ),
  preset(
    'cnu25-bloco-4',
    'CNU 2025 — Bloco 4: Engenharia e Arquitetura',
    ['cnu25-bloco-4'],
    ['cnu25-bloco-4-2025'],
    'Conteúdo do bloco 4 do CNU 2025 (FGV): 90 questões objetivas.'
  ),
  preset(
    'cnu25-bloco-5',
    'CNU 2025 — Bloco 5: Administração',
    ['cnu25-bloco-5'],
    ['cnu25-bloco-5-2025'],
    'Conteúdo do bloco 5 do CNU 2025 (FGV): 90 questões objetivas.'
  ),
  preset(
    'cnu25-bloco-6',
    'CNU 2025 — Bloco 6: Desenvolvimento Socioeconômico',
    ['cnu25-bloco-6'],
    ['cnu25-bloco-6-2025'],
    'Conteúdo do bloco 6 do CNU 2025 (FGV): 90 questões objetivas.'
  ),
  preset(
    'cnu25-bloco-7',
    'CNU 2025 — Bloco 7: Justiça e Defesa',
    ['cnu25-bloco-7'],
    ['cnu25-bloco-7-2025'],
    'Conteúdo do bloco 7 do CNU 2025 (FGV): 90 questões objetivas.'
  ),
  preset(
    'cnu25-bloco-8',
    'CNU 2025 — Bloco 8: Intermediário – Saúde',
    ['cnu25-bloco-8'],
    ['cnu25-bloco-8-2025'],
    'Conteúdo do bloco 8 do CNU 2025 (FGV): 68 questões objetivas.'
  ),
  preset(
    'cnu25-bloco-9',
    'CNU 2025 — Bloco 9: Intermediário – Regulação',
    ['cnu25-bloco-9'],
    ['cnu25-bloco-9-2025'],
    'Conteúdo do bloco 9 do CNU 2025 (FGV): 68 questões objetivas.'
  ),
  preset(
    'tse-analista-administrativo',
    'Justiça Eleitoral — Analista Judiciário (Área Administrativa)',
    ['tse-analista-administrativo'],
    ['tse-analista-administrativo-2024'],
    'Conteúdo do edital do Concurso Unificado da Justiça Eleitoral 2024 (Cebraspe): 120 itens de certo ou errado, discursiva e títulos.'
  ),
  preset(
    'tse-analista-contabilidade',
    'Justiça Eleitoral — Analista Judiciário (Contabilidade)',
    ['tse-analista-contabilidade'],
    ['tse-analista-contabilidade-2024'],
    'Conteúdo do edital do Concurso Unificado da Justiça Eleitoral 2024 (Cebraspe): 120 itens de certo ou errado, discursiva e títulos.'
  ),
  preset(
    'tse-analista-arquitetura',
    'Justiça Eleitoral — Analista Judiciário (Arquitetura)',
    ['tse-analista-arquitetura'],
    ['tse-analista-arquitetura-2024'],
    'Conteúdo do edital do Concurso Unificado da Justiça Eleitoral 2024 (Cebraspe): 120 itens de certo ou errado, discursiva e títulos.'
  ),
  preset(
    'tse-analista-arquivologia',
    'Justiça Eleitoral — Analista Judiciário (Arquivologia)',
    ['tse-analista-arquivologia'],
    ['tse-analista-arquivologia-2024'],
    'Conteúdo do edital do Concurso Unificado da Justiça Eleitoral 2024 (Cebraspe): 120 itens de certo ou errado, discursiva e títulos.'
  ),
  preset(
    'tse-analista-biblioteconomia',
    'Justiça Eleitoral — Analista Judiciário (Biblioteconomia)',
    ['tse-analista-biblioteconomia'],
    ['tse-analista-biblioteconomia-2024'],
    'Conteúdo do edital do Concurso Unificado da Justiça Eleitoral 2024 (Cebraspe): 120 itens de certo ou errado, discursiva e títulos.'
  ),
  preset(
    'tse-analista-enfermagem',
    'Justiça Eleitoral — Analista Judiciário (Enfermagem)',
    ['tse-analista-enfermagem'],
    ['tse-analista-enfermagem-2024'],
    'Conteúdo do edital do Concurso Unificado da Justiça Eleitoral 2024 (Cebraspe): 120 itens de certo ou errado, discursiva e títulos.'
  ),
  preset(
    'tse-analista-engenharia-civil',
    'Justiça Eleitoral — Analista Judiciário (Engenharia Civil)',
    ['tse-analista-engenharia-civil'],
    ['tse-analista-engenharia-civil-2024'],
    'Conteúdo do edital do Concurso Unificado da Justiça Eleitoral 2024 (Cebraspe): 120 itens de certo ou errado, discursiva e títulos.'
  ),
  preset(
    'tse-analista-engenharia-eletrica',
    'Justiça Eleitoral — Analista Judiciário (Engenharia Elétrica)',
    ['tse-analista-engenharia-eletrica'],
    ['tse-analista-engenharia-eletrica-2024'],
    'Conteúdo do edital do Concurso Unificado da Justiça Eleitoral 2024 (Cebraspe): 120 itens de certo ou errado, discursiva e títulos.'
  ),
  preset(
    'tse-analista-engenharia-mecanica',
    'Justiça Eleitoral — Analista Judiciário (Engenharia Mecânica)',
    ['tse-analista-engenharia-mecanica'],
    ['tse-analista-engenharia-mecanica-2024'],
    'Conteúdo do edital do Concurso Unificado da Justiça Eleitoral 2024 (Cebraspe): 120 itens de certo ou errado, discursiva e títulos.'
  ),
  preset(
    'tse-analista-estatistica',
    'Justiça Eleitoral — Analista Judiciário (Estatística)',
    ['tse-analista-estatistica'],
    ['tse-analista-estatistica-2024'],
    'Conteúdo do edital do Concurso Unificado da Justiça Eleitoral 2024 (Cebraspe): 120 itens de certo ou errado, discursiva e títulos.'
  ),
  preset(
    'tse-analista-medicina-clinica',
    'Justiça Eleitoral — Analista Judiciário (Medicina (Clínica Médica))',
    ['tse-analista-medicina-clinica'],
    ['tse-analista-medicina-clinica-2024'],
    'Conteúdo do edital do Concurso Unificado da Justiça Eleitoral 2024 (Cebraspe): 120 itens de certo ou errado, discursiva e títulos.'
  ),
  preset(
    'tse-analista-medicina-psiquiatria',
    'Justiça Eleitoral — Analista Judiciário (Medicina (Psiquiatria))',
    ['tse-analista-medicina-psiquiatria'],
    ['tse-analista-medicina-psiquiatria-2024'],
    'Conteúdo do edital do Concurso Unificado da Justiça Eleitoral 2024 (Cebraspe): 120 itens de certo ou errado, discursiva e títulos.'
  ),
  preset(
    'tse-analista-medicina-trabalho',
    'Justiça Eleitoral — Analista Judiciário (Medicina do Trabalho)',
    ['tse-analista-medicina-trabalho'],
    ['tse-analista-medicina-trabalho-2024'],
    'Conteúdo do edital do Concurso Unificado da Justiça Eleitoral 2024 (Cebraspe): 120 itens de certo ou errado, discursiva e títulos.'
  ),
  preset(
    'tse-analista-odontologia',
    'Justiça Eleitoral — Analista Judiciário (Odontologia)',
    ['tse-analista-odontologia'],
    ['tse-analista-odontologia-2024'],
    'Conteúdo do edital do Concurso Unificado da Justiça Eleitoral 2024 (Cebraspe): 120 itens de certo ou errado, discursiva e títulos.'
  ),
  preset(
    'tse-analista-psicologia',
    'Justiça Eleitoral — Analista Judiciário (Psicologia)',
    ['tse-analista-psicologia'],
    ['tse-analista-psicologia-2024'],
    'Conteúdo do edital do Concurso Unificado da Justiça Eleitoral 2024 (Cebraspe): 120 itens de certo ou errado, discursiva e títulos.'
  ),
  preset(
    'tse-analista-servico-social',
    'Justiça Eleitoral — Analista Judiciário (Serviço Social)',
    ['tse-analista-servico-social'],
    ['tse-analista-servico-social-2024'],
    'Conteúdo do edital do Concurso Unificado da Justiça Eleitoral 2024 (Cebraspe): 120 itens de certo ou errado, discursiva e títulos.'
  ),
  preset(
    'tse-analista-tecnologia-informacao',
    'Justiça Eleitoral — Analista Judiciário (Tecnologia da Informação)',
    ['tse-analista-tecnologia-informacao'],
    ['tse-analista-tecnologia-informacao-2024'],
    'Conteúdo do edital do Concurso Unificado da Justiça Eleitoral 2024 (Cebraspe): 120 itens de certo ou errado, discursiva e títulos.'
  ),
  preset(
    'tse-tecnico-policia-judicial',
    'Justiça Eleitoral — Técnico Judiciário (Agente da Polícia Judicial)',
    ['tse-tecnico-policia-judicial'],
    ['tse-tecnico-policia-judicial-2024'],
    'Conteúdo do edital do Concurso Unificado da Justiça Eleitoral 2024 (Cebraspe): 120 itens de certo ou errado e teste físico.'
  ),
  preset(
    'tse-tecnico-programacao',
    'Justiça Eleitoral — Técnico Judiciário (Programação de Sistemas)',
    ['tse-tecnico-programacao'],
    ['tse-tecnico-programacao-2024'],
    'Conteúdo do edital do Concurso Unificado da Justiça Eleitoral 2024 (Cebraspe): 120 itens de certo ou errado.'
  ),
  preset(
    'pf-perito-eletrica-eletronica',
    'PF — Perito Criminal Federal (Engenharia Elétrica/Eletrônica)',
    ['pf-perito-eletrica-eletronica'],
    ['pf-perito-eletrica-eletronica-2025'],
    'Conteúdo do edital PF nº 1/2025 (Cebraspe), área 2: 50 itens básicos, 70 de engenharia elétrica/eletrônica e discursiva.'
  ),
  preset(
    'pf-perito-geologia',
    'PF — Perito Criminal Federal (Geologia Forense)',
    ['pf-perito-geologia'],
    ['pf-perito-geologia-2025'],
    'Conteúdo do edital PF nº 1/2025 (Cebraspe), área 5: 50 itens básicos, 70 de geologia forense e discursiva.'
  ),
  preset(
    'pf-perito-engenharia-civil',
    'PF — Perito Criminal Federal (Engenharia Civil)',
    ['pf-perito-engenharia-civil'],
    ['pf-perito-engenharia-civil-2025'],
    'Conteúdo do edital PF nº 1/2025 (Cebraspe), área 7: 50 itens básicos, 70 de engenharia civil e discursiva.'
  ),
  preset(
    'pf-perito-cartografia',
    'PF — Perito Criminal Federal (Engenharia Cartográfica)',
    ['pf-perito-cartografia'],
    ['pf-perito-cartografia-2025'],
    'Conteúdo do edital PF nº 1/2025 (Cebraspe), área 11: 50 itens básicos, 70 de engenharia cartográfica e discursiva.'
  ),
  preset(
    'pf-perito-medicina-legal',
    'PF — Perito Criminal Federal (Medicina Legal)',
    ['pf-perito-medicina-legal'],
    ['pf-perito-medicina-legal-2025'],
    'Conteúdo do edital PF nº 1/2025 (Cebraspe), área 12: 50 itens básicos, 70 de medicina legal e discursiva.'
  ),
  preset(
    'pf-perito-fisica',
    'PF — Perito Criminal Federal (Física Forense)',
    ['pf-perito-fisica'],
    ['pf-perito-fisica-2025'],
    'Conteúdo do edital PF nº 1/2025 (Cebraspe), área 16: 50 itens básicos, 70 de física forense e discursiva.'
  ),
  preset(
    'pf-perito-minas',
    'PF — Perito Criminal Federal (Engenharia de Minas)',
    ['pf-perito-minas'],
    ['pf-perito-minas-2025'],
    'Conteúdo do edital PF nº 1/2025 (Cebraspe), área 17: 50 itens básicos, 70 de engenharia de minas e discursiva.'
  ),
  preset(
    'pf-perito-genetica',
    'PF — Perito Criminal Federal (Genética Forense)',
    ['pf-perito-genetica'],
    ['pf-perito-genetica-2025'],
    'Conteúdo do edital PF nº 1/2025 (Cebraspe), área 19: 50 itens básicos, 70 de genética forense e discursiva.'
  ),
  preset(
    'pf-perito-engenharia-ambiental',
    'PF — Perito Criminal Federal (Engenharia Ambiental)',
    ['pf-perito-engenharia-ambiental'],
    ['pf-perito-engenharia-ambiental-2025'],
    'Conteúdo do edital PF nº 1/2025 (Cebraspe), área 20: 50 itens básicos, 70 de engenharia ambiental e discursiva.'
  ),
  preset(
    'pf-perito-antropologia',
    'PF — Perito Criminal Federal (Antropologia Forense)',
    ['pf-perito-antropologia'],
    ['pf-perito-antropologia-2025'],
    'Conteúdo do edital PF nº 1/2025 (Cebraspe), área 21: 50 itens básicos, 70 de antropologia forense e discursiva.'
  ),
  preset(
    'pf-perito-meio-ambiente',
    'PF — Perito Criminal Federal (Meio Ambiente)',
    ['pf-perito-meio-ambiente'],
    ['pf-perito-meio-ambiente-2025'],
    'Conteúdo do edital PF nº 1/2025 (Cebraspe), área 22: 50 itens básicos, 70 de meio ambiente e discursiva.'
  ),
  preset(
    'pf-adm-administrador',
    'PF — Administrador',
    ['pf-adm-administrador'],
    ['pf-adm-administrador-2025'],
    'Conteúdo do edital PF Administrativo nº 1/2025 (Cebraspe), cargo de Administrador: 50 itens básicos, 70 específicos e discursiva.'
  ),
  preset(
    'pf-adm-assistente-social',
    'PF — Assistente Social',
    ['pf-adm-assistente-social'],
    ['pf-adm-assistente-social-2025'],
    'Conteúdo do edital PF Administrativo nº 1/2025 (Cebraspe), cargo de Assistente Social: 50 itens básicos, 70 específicos e discursiva.'
  ),
  preset(
    'pf-adm-contador',
    'PF — Contador',
    ['pf-adm-contador'],
    ['pf-adm-contador-2025'],
    'Conteúdo do edital PF Administrativo nº 1/2025 (Cebraspe), cargo de Contador: 50 itens básicos, 70 específicos e discursiva.'
  ),
  preset(
    'pf-adm-enfermeiro',
    'PF — Enfermeiro',
    ['pf-adm-enfermeiro'],
    ['pf-adm-enfermeiro-2025'],
    'Conteúdo do edital PF Administrativo nº 1/2025 (Cebraspe), cargo de Enfermeiro: 50 itens básicos, 70 específicos e discursiva.'
  ),
  preset(
    'pf-adm-estatistico',
    'PF — Estatístico',
    ['pf-adm-estatistico'],
    ['pf-adm-estatistico-2025'],
    'Conteúdo do edital PF Administrativo nº 1/2025 (Cebraspe), cargo de Estatístico: 50 itens básicos, 70 específicos e discursiva.'
  ),
  preset(
    'pf-adm-farmaceutico',
    'PF — Farmacêutico',
    ['pf-adm-farmaceutico'],
    ['pf-adm-farmaceutico-2025'],
    'Conteúdo do edital PF Administrativo nº 1/2025 (Cebraspe), cargo de Farmacêutico: 50 itens básicos, 70 específicos e discursiva.'
  ),
  preset(
    'pf-adm-medico-clinico',
    'PF — Médico Clínico',
    ['pf-adm-medico-clinico'],
    ['pf-adm-medico-clinico-2025'],
    'Conteúdo do edital PF Administrativo nº 1/2025 (Cebraspe), cargo de Médico Clínico: 50 itens básicos, 70 específicos e discursiva.'
  ),
  preset(
    'pf-adm-medico-ortopedista',
    'PF — Médico Ortopedista',
    ['pf-adm-medico-ortopedista'],
    ['pf-adm-medico-ortopedista-2025'],
    'Conteúdo do edital PF Administrativo nº 1/2025 (Cebraspe), cargo de Médico Ortopedista: 50 itens básicos, 70 específicos e discursiva.'
  ),
  preset(
    'pf-adm-medico-psiquiatra',
    'PF — Médico Psiquiatra',
    ['pf-adm-medico-psiquiatra'],
    ['pf-adm-medico-psiquiatra-2025'],
    'Conteúdo do edital PF Administrativo nº 1/2025 (Cebraspe), cargo de Médico Psiquiatra: 50 itens básicos, 70 específicos e discursiva.'
  ),
  preset(
    'pf-adm-nutricionista',
    'PF — Nutricionista',
    ['pf-adm-nutricionista'],
    ['pf-adm-nutricionista-2025'],
    'Conteúdo do edital PF Administrativo nº 1/2025 (Cebraspe), cargo de Nutricionista: 50 itens básicos, 70 específicos e discursiva.'
  ),
  preset(
    'pf-adm-psicologo-clinico',
    'PF — Psicólogo Clínico',
    ['pf-adm-psicologo-clinico'],
    ['pf-adm-psicologo-clinico-2025'],
    'Conteúdo do edital PF Administrativo nº 1/2025 (Cebraspe), cargo de Psicólogo Clínico: 50 itens básicos, 70 específicos e discursiva.'
  ),
  preset(
    'pf-adm-psicologo-organizacional',
    'PF — Psicólogo Organizacional',
    ['pf-adm-psicologo-organizacional'],
    ['pf-adm-psicologo-organizacional-2025'],
    'Conteúdo do edital PF Administrativo nº 1/2025 (Cebraspe), cargo de Psicólogo Organizacional: 50 itens básicos, 70 específicos e discursiva.'
  ),
  preset(
    'pf-adm-pedagogia',
    'PF — Técnico em Assuntos Educacionais (Pedagogia)',
    ['pf-adm-pedagogia'],
    ['pf-adm-pedagogia-2025'],
    'Conteúdo do edital PF Administrativo nº 1/2025 (Cebraspe), cargo de Técnico em Assuntos Educacionais (Pedagogia): 50 itens básicos, 70 específicos e discursiva.'
  ),
  preset(
    'pf-adm-comunicacao-social',
    'PF — Técnico em Comunicação Social',
    ['pf-adm-comunicacao-social'],
    ['pf-adm-comunicacao-social-2025'],
    'Conteúdo do edital PF Administrativo nº 1/2025 (Cebraspe), cargo de Técnico em Comunicação Social: 50 itens básicos, 70 específicos e discursiva.'
  ),
  preset(
    'oab-exame-ordem',
    'OAB — Exame de Ordem Unificado (1ª Fase)',
    ['oab-exame-ordem'],
    ['oab-exame-ordem-2025'],
    'Conteúdo completo da 1ª Fase do Exame de Ordem (FGV): 80 questões distribuídas por disciplina e foco de incidência.'
  ),
  preset(
    'enem-matriz',
    'ENEM — Matriz Geral de Referência',
    ['enem-matriz'],
    ['enem-matriz-2025'],
    'Matriz de Referência do ENEM (INEP): 180 questões divididas igualmente nas 4 áreas do conhecimento mais Redação.'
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
