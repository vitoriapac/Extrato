export const EXAM_PRESET_OPTIONS = Object.freeze([
  Object.freeze({ id: 'bb-escriturario', name: 'Banco do Brasil — Escriturário' }),
  Object.freeze({ id: 'caixa-tbn', name: 'Caixa — Técnico Bancário Novo' }),
  Object.freeze({ id: 'caixa-tbn-ti', name: 'Caixa — TBN Tecnologia da Informação' }),
  Object.freeze({ id: 'bb-caixa', name: 'BB + Caixa — preparação combinada' }),
  Object.freeze({ id: 'tjsp-escrevente', name: 'TJSP — Escrevente Técnico Judiciário' }),
  Object.freeze({ id: 'tjsp-oficial-justica', name: 'TJSP — Oficial de Justiça' }),
  Object.freeze({ id: 'pcsp-escrivao', name: 'PC-SP — Escrivão de Polícia' }),
  Object.freeze({ id: 'pcsp-investigador', name: 'PC-SP — Investigador de Polícia' }),
  Object.freeze({ id: 'pcsp-delegado', name: 'PC-SP — Delegado de Polícia' }),
  Object.freeze({ id: 'pcsp-perito-criminal', name: 'PC-SP — Perito Criminal' }),
  Object.freeze({ id: 'prf-policial', name: 'PRF — Policial Rodoviário Federal' }),
  Object.freeze({ id: 'pf-agente-administrativo', name: 'PF — Agente Administrativo' }),
  Object.freeze({ id: 'pf-delegado', name: 'PF — Delegado de Polícia Federal' }),
  Object.freeze({ id: 'pf-escrivao', name: 'PF — Escrivão de Polícia Federal' }),
  Object.freeze({ id: 'pf-agente-policia', name: 'PF — Agente de Polícia Federal' }),
  Object.freeze({ id: 'pf-papiloscopista', name: 'PF — Papiloscopista Policial Federal' }),
  Object.freeze({
    id: 'pf-perito-informatica',
    name: 'PF — Perito Criminal Federal (Informática Forense)',
  }),
  Object.freeze({
    id: 'pf-perito-contabil',
    name: 'PF — Perito Criminal Federal (Contábil-Financeira)',
  }),
  Object.freeze({ id: 'bb-agente-tecnologia', name: 'Banco do Brasil — Agente de Tecnologia' }),
  Object.freeze({ id: 'inss-tecnico', name: 'INSS — Técnico do Seguro Social' }),
  Object.freeze({ id: 'rfb-auditor-fiscal', name: 'Receita Federal — Auditor-Fiscal' }),
  Object.freeze({ id: 'rfb-analista-tributario', name: 'Receita Federal — Analista-Tributário' }),
  Object.freeze({
    id: 'tse-analista-judiciario',
    name: 'Justiça Eleitoral — Analista Judiciário (Área Judiciária)',
  }),
  Object.freeze({
    id: 'tse-tecnico-administrativo',
    name: 'Justiça Eleitoral — Técnico Judiciário (Área Administrativa)',
  }),
  Object.freeze({ id: 'correios-carteiro', name: 'Correios — Agente de Correios (Carteiro)' }),
  Object.freeze({ id: 'correios-analista-advogado', name: 'Correios — Analista (Advogado)' }),
  Object.freeze({
    id: 'correios-analista-desenvolvimento',
    name: 'Correios — Analista (Analista de Sistemas — Desenvolvimento)',
  }),
  Object.freeze({
    id: 'correios-analista-infraestrutura-ti',
    name: 'Correios — Analista (Analista de Sistemas — Produção, Redes, Banco de Dados e Suporte)',
  }),
  Object.freeze({ id: 'correios-analista-arquiteto', name: 'Correios — Analista (Arquiteto)' }),
  Object.freeze({ id: 'correios-analista-arquivologia', name: 'Correios — Analista (Arquivista)' }),
  Object.freeze({
    id: 'correios-analista-assistente-social',
    name: 'Correios — Analista (Assistente Social)',
  }),
  Object.freeze({
    id: 'correios-analista-eng-civil',
    name: 'Correios — Analista (Engenheiro Civil)',
  }),
  Object.freeze({
    id: 'correios-analista-eng-producao',
    name: 'Correios — Analista (Engenheiro de Produção)',
  }),
  Object.freeze({
    id: 'correios-analista-eng-eletrica',
    name: 'Correios — Analista (Engenheiro Eletricista)',
  }),
  Object.freeze({
    id: 'correios-analista-eng-eletronica',
    name: 'Correios — Analista (Engenheiro Eletrônico)',
  }),
  Object.freeze({
    id: 'correios-analista-eng-mecanica',
    name: 'Correios — Analista (Engenheiro Mecânico)',
  }),
  Object.freeze({
    id: 'correios-analista-eng-telecom',
    name: 'Correios — Analista (Engenheiro de Redes de Comunicação e Telecomunicações)',
  }),
  Object.freeze({
    id: 'camara-analista-legislativo',
    name: 'Câmara dos Deputados — Analista Legislativo (Processo Legislativo e Gestão)',
  }),
  Object.freeze({
    id: 'camara-tecnico-legislativo',
    name: 'Câmara dos Deputados — Técnico Legislativo (Assistente Legislativo e Administrativo)',
  }),
  Object.freeze({
    id: 'camara-policial-legislativo',
    name: 'Câmara dos Deputados — Policial Legislativo Federal',
  }),
  Object.freeze({
    id: 'trt4-analista-judiciaria',
    name: 'TRT-4 — Analista Judiciário (Judiciária)',
  }),
  Object.freeze({
    id: 'trt4-analista-oficial-justica',
    name: 'TRT-4 — Analista Judiciário (Oficial de Justiça Avaliador Federal)',
  }),
  Object.freeze({
    id: 'trt4-analista-administrativa',
    name: 'TRT-4 — Analista Judiciário (Administrativa)',
  }),
  Object.freeze({
    id: 'trt4-analista-contabilidade',
    name: 'TRT-4 — Analista Judiciário (Contabilidade)',
  }),
  Object.freeze({
    id: 'trt4-analista-arquitetura',
    name: 'TRT-4 — Analista Judiciário (Arquitetura)',
  }),
  Object.freeze({
    id: 'trt4-analista-engenharia-civil',
    name: 'TRT-4 — Analista Judiciário (Engenharia (Civil))',
  }),
  Object.freeze({
    id: 'trt4-analista-engenharia-eletrica',
    name: 'TRT-4 — Analista Judiciário (Engenharia (Elétrica))',
  }),
  Object.freeze({
    id: 'trt4-analista-engenharia-seguranca-trabalho',
    name: 'TRT-4 — Analista Judiciário (Engenharia (Segurança do Trabalho))',
  }),
  Object.freeze({
    id: 'trt4-analista-estatistica',
    name: 'TRT-4 — Analista Judiciário (Estatística)',
  }),
  Object.freeze({
    id: 'trt4-analista-medicina-clinico-geral',
    name: 'TRT-4 — Analista Judiciário (Medicina (Clínico Geral))',
  }),
  Object.freeze({
    id: 'trt4-analista-medicina-cardiologia',
    name: 'TRT-4 — Analista Judiciário (Medicina (Cardiologia))',
  }),
  Object.freeze({
    id: 'trt4-analista-medicina-trabalho',
    name: 'TRT-4 — Analista Judiciário (Medicina (do Trabalho))',
  }),
  Object.freeze({
    id: 'trt4-analista-medicina-psiquiatria',
    name: 'TRT-4 — Analista Judiciário (Medicina (Psiquiatria))',
  }),
  Object.freeze({
    id: 'trt4-analista-tecnologia-informacao',
    name: 'TRT-4 — Analista Judiciário (Tecnologia da Informação)',
  }),
  Object.freeze({
    id: 'trt4-analista-biblioteconomia',
    name: 'TRT-4 — Analista Judiciário (Biblioteconomia)',
  }),
  Object.freeze({
    id: 'trt4-analista-comunicacao-social',
    name: 'TRT-4 — Analista Judiciário (Comunicação Social)',
  }),
  Object.freeze({
    id: 'trt4-analista-servico-social',
    name: 'TRT-4 — Analista Judiciário (Serviço Social)',
  }),
  Object.freeze({
    id: 'trt4-analista-psicologia',
    name: 'TRT-4 — Analista Judiciário (Psicologia)',
  }),
  Object.freeze({
    id: 'trt4-tecnico-administrativa',
    name: 'TRT-4 — Técnico Judiciário (Administrativa)',
  }),
  Object.freeze({ id: 'trt4-tecnico-enfermagem', name: 'TRT-4 — Técnico Judiciário (Enfermagem)' }),
  Object.freeze({
    id: 'trt4-tecnico-enf-trabalho',
    name: 'TRT-4 — Técnico Judiciário (Enfermagem do Trabalho)',
  }),
  Object.freeze({
    id: 'trt4-tecnico-tecnologia-informacao',
    name: 'TRT-4 — Técnico Judiciário (Tecnologia da Informação)',
  }),
  Object.freeze({
    id: 'trt4-tecnico-policia-judicial',
    name: 'TRT-4 — Técnico Judiciário (Agente de Polícia Judicial)',
  }),
  Object.freeze({
    id: 'petrobras-tecnico-enfermagem-do-trabalho',
    name: 'Petrobras — Técnico (Enfermagem do Trabalho)',
  }),
  Object.freeze({
    id: 'petrobras-tecnico-inspecao-de-equipamentos-e-instalacoes',
    name: 'Petrobras — Técnico (Inspeção de Equipamentos e Instalações)',
  }),
  Object.freeze({
    id: 'petrobras-tecnico-logistica-de-transportes-controle',
    name: 'Petrobras — Técnico (Logística de Transportes – Controle)',
  }),
  Object.freeze({
    id: 'petrobras-tecnico-manutencao-caldeiraria',
    name: 'Petrobras — Técnico (Manutenção – Caldeiraria)',
  }),
  Object.freeze({
    id: 'petrobras-tecnico-manutencao-eletrica',
    name: 'Petrobras — Técnico (Manutenção – Elétrica)',
  }),
  Object.freeze({
    id: 'petrobras-tecnico-manutencao-instrumentacao',
    name: 'Petrobras — Técnico (Manutenção – Instrumentação)',
  }),
  Object.freeze({
    id: 'petrobras-tecnico-manutencao-mecanica',
    name: 'Petrobras — Técnico (Manutenção – Mecânica)',
  }),
  Object.freeze({ id: 'petrobras-tecnico-operacao', name: 'Petrobras — Técnico (Operação)' }),
  Object.freeze({
    id: 'petrobras-tecnico-lastro',
    name: 'Petrobras — Técnico (Operação de Lastro)',
  }),
  Object.freeze({
    id: 'petrobras-tecnico-projetos-construcao-e-montagem-edificacoes',
    name: 'Petrobras — Técnico (Projetos, Construção e Montagem – Edificações)',
  }),
  Object.freeze({
    id: 'petrobras-tecnico-projetos-construcao-e-montagem-eletrica',
    name: 'Petrobras — Técnico (Projetos, Construção e Montagem – Elétrica)',
  }),
  Object.freeze({
    id: 'petrobras-tecnico-projetos-construcao-e-montagem-instrumentacao',
    name: 'Petrobras — Técnico (Projetos, Construção e Montagem – Instrumentação)',
  }),
  Object.freeze({
    id: 'petrobras-tecnico-projetos-construcao-e-montagem-mecanica',
    name: 'Petrobras — Técnico (Projetos, Construção e Montagem – Mecânica)',
  }),
  Object.freeze({
    id: 'petrobras-tecnico-quimica-de-petroleo',
    name: 'Petrobras — Técnico (Química de Petróleo)',
  }),
  Object.freeze({
    id: 'petrobras-tecnico-seguranca-do-trabalho',
    name: 'Petrobras — Técnico (Segurança do Trabalho)',
  }),
  Object.freeze({
    id: 'petrobras-tecnico-suprimento-de-bens-e-servicos-administracao',
    name: 'Petrobras — Técnico (Suprimento de Bens e Serviços – Administração)',
  }),
  Object.freeze({
    id: 'petrobras-superior-administracao',
    name: 'Petrobras — Nível Superior (Administração)',
  }),
  Object.freeze({
    id: 'petrobras-superior-analise-comercio-e-suprimento',
    name: 'Petrobras — Nível Superior (Análise – Comércio e Suprimento)',
  }),
  Object.freeze({
    id: 'petrobras-superior-analise-transporte-maritimo',
    name: 'Petrobras — Nível Superior (Análise – Transporte Marítimo)',
  }),
  Object.freeze({
    id: 'petrobras-superior-analista-de-sistemas-engenharia-de-software',
    name: 'Petrobras — Nível Superior (Analista de Sistemas – Engenharia de Software)',
  }),
  Object.freeze({
    id: 'petrobras-superior-analista-de-sistemas-infraestrutura',
    name: 'Petrobras — Nível Superior (Analista de Sistemas – Infraestrutura)',
  }),
  Object.freeze({
    id: 'petrobras-superior-analista-de-sistemas-processos-de-negocio',
    name: 'Petrobras — Nível Superior (Analista de Sistemas – Processos de Negócio)',
  }),
  Object.freeze({
    id: 'petrobras-superior-ciencia-de-dados',
    name: 'Petrobras — Nível Superior (Ciência de Dados)',
  }),
  Object.freeze({
    id: 'petrobras-superior-economia',
    name: 'Petrobras — Nível Superior (Economia)',
  }),
  Object.freeze({
    id: 'petrobras-superior-engenharia-ambiental',
    name: 'Petrobras — Nível Superior (Engenharia Ambiental)',
  }),
  Object.freeze({
    id: 'petrobras-superior-engenharia-civil',
    name: 'Petrobras — Nível Superior (Engenharia Civil)',
  }),
  Object.freeze({
    id: 'petrobras-superior-engenharia-de-equipamentos-eletrica',
    name: 'Petrobras — Nível Superior (Engenharia de Equipamentos – Elétrica)',
  }),
  Object.freeze({
    id: 'petrobras-superior-engenharia-de-equipamentos-eletronica',
    name: 'Petrobras — Nível Superior (Engenharia de Equipamentos – Eletrônica)',
  }),
  Object.freeze({
    id: 'petrobras-superior-engenharia-de-equipamentos-inspecao',
    name: 'Petrobras — Nível Superior (Engenharia de Equipamentos – Inspeção)',
  }),
  Object.freeze({
    id: 'petrobras-superior-engenharia-de-equipamentos-mecanica',
    name: 'Petrobras — Nível Superior (Engenharia de Equipamentos – Mecânica)',
  }),
  Object.freeze({
    id: 'petrobras-superior-engenharia-de-equipamentos-terminais-e-dutos',
    name: 'Petrobras — Nível Superior (Engenharia de Equipamentos – Terminais e Dutos)',
  }),
  Object.freeze({
    id: 'petrobras-superior-engenharia-de-petroleo',
    name: 'Petrobras — Nível Superior (Engenharia de Petróleo)',
  }),
  Object.freeze({
    id: 'petrobras-superior-engenharia-de-processamento',
    name: 'Petrobras — Nível Superior (Engenharia de Processamento)',
  }),
  Object.freeze({
    id: 'petrobras-superior-engenharia-de-producao',
    name: 'Petrobras — Nível Superior (Engenharia de Produção)',
  }),
  Object.freeze({
    id: 'petrobras-superior-engenharia-de-seguranca-de-processo',
    name: 'Petrobras — Nível Superior (Engenharia de Segurança de Processo)',
  }),
  Object.freeze({
    id: 'petrobras-superior-engenharia-de-seguranca-do-trabalho',
    name: 'Petrobras — Nível Superior (Engenharia de Segurança do Trabalho)',
  }),
  Object.freeze({
    id: 'petrobras-superior-engenharia-naval',
    name: 'Petrobras — Nível Superior (Engenharia Naval)',
  }),
  Object.freeze({
    id: 'petrobras-superior-geofisica-fisica',
    name: 'Petrobras — Nível Superior (Geofísica – Física)',
  }),
  Object.freeze({
    id: 'petrobras-superior-geofisica-geologia',
    name: 'Petrobras — Nível Superior (Geofísica – Geologia)',
  }),
  Object.freeze({
    id: 'petrobras-superior-geologia',
    name: 'Petrobras — Nível Superior (Geologia)',
  }),
  Object.freeze({
    id: 'transpetro-mar-auxiliar-de-saude',
    name: 'Transpetro — Mar (Auxiliar de Saúde)',
  }),
  Object.freeze({
    id: 'transpetro-mar-condutor-bombeador',
    name: 'Transpetro — Mar (Condutor Bombeador)',
  }),
  Object.freeze({
    id: 'transpetro-mar-condutor-mecanico',
    name: 'Transpetro — Mar (Condutor Mecânico)',
  }),
  Object.freeze({ id: 'transpetro-mar-cozinheiro', name: 'Transpetro — Mar (Cozinheiro)' }),
  Object.freeze({ id: 'transpetro-mar-eletricista', name: 'Transpetro — Mar (Eletricista)' }),
  Object.freeze({ id: 'transpetro-mar-moco-de-conves', name: 'Transpetro — Mar (Moço de Convés)' }),
  Object.freeze({
    id: 'transpetro-mar-moco-de-maquinas',
    name: 'Transpetro — Mar (Moço de Máquinas)',
  }),
  Object.freeze({ id: 'transpetro-mar-taifeiro', name: 'Transpetro — Mar (Taifeiro)' }),
  Object.freeze({
    id: 'transpetro-segundo-oficial-de-maquinas',
    name: 'Transpetro — Oficial (Segundo Oficial de Máquinas)',
  }),
  Object.freeze({
    id: 'transpetro-segundo-oficial-de-nautica',
    name: 'Transpetro — Oficial (Segundo Oficial de Náutica)',
  }),
  Object.freeze({
    id: 'transpetro-tecnico-administracao-e-controle',
    name: 'Transpetro — Técnico (Administração e Controle)',
  }),
  Object.freeze({ id: 'transpetro-tecnico-ambiental', name: 'Transpetro — Técnico (Ambiental)' }),
  Object.freeze({
    id: 'transpetro-tecnico-contabilidade',
    name: 'Transpetro — Técnico (Contabilidade)',
  }),
  Object.freeze({
    id: 'transpetro-tecnico-dutos-e-terminais',
    name: 'Transpetro — Técnico (Dutos e Terminais)',
  }),
  Object.freeze({
    id: 'transpetro-tecnico-enfermagem-do-trabalho',
    name: 'Transpetro — Técnico (Enfermagem do Trabalho)',
  }),
  Object.freeze({
    id: 'transpetro-tecnico-faixa-de-dutos',
    name: 'Transpetro — Técnico (Faixa de Dutos)',
  }),
  Object.freeze({
    id: 'transpetro-tecnico-inspecao-de-equipamentos-e-instalacoes',
    name: 'Transpetro — Técnico (Inspeção de Equipamentos e Instalações)',
  }),
  Object.freeze({
    id: 'transpetro-tecnico-manutencao-eletrica',
    name: 'Transpetro — Técnico (Manutenção – Elétrica)',
  }),
  Object.freeze({
    id: 'transpetro-tecnico-manutencao-eletronica',
    name: 'Transpetro — Técnico (Manutenção – Eletrônica)',
  }),
  Object.freeze({
    id: 'transpetro-tecnico-manutencao-instrumentacao',
    name: 'Transpetro — Técnico (Manutenção – Instrumentação)',
  }),
  Object.freeze({
    id: 'transpetro-tecnico-manutencao-mecanica',
    name: 'Transpetro — Técnico (Manutenção – Mecânica)',
  }),
  Object.freeze({
    id: 'transpetro-tecnico-monitoramento-logistico',
    name: 'Transpetro — Técnico (Monitoramento Logístico)',
  }),
  Object.freeze({ id: 'transpetro-tecnico-naval', name: 'Transpetro — Técnico (Naval)' }),
  Object.freeze({
    id: 'transpetro-tecnico-projeto-construcao-e-montagem-edificacoes',
    name: 'Transpetro — Técnico (Projeto, Construção e Montagem – Edificações)',
  }),
  Object.freeze({
    id: 'transpetro-tecnico-projeto-construcao-e-montagem-mecanica',
    name: 'Transpetro — Técnico (Projeto, Construção e Montagem – Mecânica)',
  }),
  Object.freeze({
    id: 'transpetro-tecnico-quimica-do-petroleo',
    name: 'Transpetro — Técnico (Química do Petróleo)',
  }),
  Object.freeze({ id: 'transpetro-tecnico-seguranca', name: 'Transpetro — Técnico (Segurança)' }),
  Object.freeze({
    id: 'transpetro-tecnico-suprimento-de-bens-e-servicos',
    name: 'Transpetro — Técnico (Suprimento de Bens e Serviços)',
  }),
  Object.freeze({
    id: 'transpetro-superior-administracao',
    name: 'Transpetro — Nível Superior (Administração)',
  }),
  Object.freeze({
    id: 'transpetro-superior-advocacia',
    name: 'Transpetro — Nível Superior (Advocacia)',
  }),
  Object.freeze({
    id: 'transpetro-superior-analise-ambiental',
    name: 'Transpetro — Nível Superior (Análise Ambiental)',
  }),
  Object.freeze({
    id: 'transpetro-superior-analise-de-sistemas-infraestrutura',
    name: 'Transpetro — Nível Superior (Análise de Sistemas – Infraestrutura)',
  }),
  Object.freeze({
    id: 'transpetro-superior-analise-de-sistemas-processos-de-negocios',
    name: 'Transpetro — Nível Superior (Análise de Sistemas – Processos de Negócios)',
  }),
  Object.freeze({
    id: 'transpetro-superior-analise-de-sistemas-sap',
    name: 'Transpetro — Nível Superior (Análise de Sistemas – SAP)',
  }),
  Object.freeze({
    id: 'transpetro-superior-analise-de-sistemas-seguranca-cibernetica-e-da-informacao',
    name: 'Transpetro — Nível Superior (Análise de Sistemas – Segurança Cibernética e da Informação)',
  }),
  Object.freeze({
    id: 'transpetro-superior-ciencia-de-dados',
    name: 'Transpetro — Nível Superior (Ciência de Dados)',
  }),
  Object.freeze({
    id: 'transpetro-superior-comercializacao-e-logistica-comercio-e-suprimentos',
    name: 'Transpetro — Nível Superior (Comercialização e Logística – Comércio e Suprimentos)',
  }),
  Object.freeze({
    id: 'transpetro-superior-comercializacao-e-logistica-transporte-maritimo',
    name: 'Transpetro — Nível Superior (Comercialização e Logística – Transporte Marítimo)',
  }),
  Object.freeze({
    id: 'transpetro-superior-comunicacao-social-jornalismo',
    name: 'Transpetro — Nível Superior (Comunicação Social – Jornalismo)',
  }),
  Object.freeze({
    id: 'transpetro-superior-comunicacao-social-relacoes-publicas',
    name: 'Transpetro — Nível Superior (Comunicação Social – Relações Públicas)',
  }),
  Object.freeze({
    id: 'transpetro-superior-contabilidade',
    name: 'Transpetro — Nível Superior (Contabilidade)',
  }),
  Object.freeze({
    id: 'transpetro-superior-enfermagem-do-trabalho',
    name: 'Transpetro — Nível Superior (Enfermagem do Trabalho)',
  }),
  Object.freeze({
    id: 'transpetro-superior-engenharia-ambiental',
    name: 'Transpetro — Nível Superior (Engenharia Ambiental)',
  }),
  Object.freeze({
    id: 'transpetro-superior-engenharia-civil',
    name: 'Transpetro — Nível Superior (Engenharia Civil)',
  }),
  Object.freeze({
    id: 'transpetro-superior-engenharia-de-automacao',
    name: 'Transpetro — Nível Superior (Engenharia de Automação)',
  }),
  Object.freeze({
    id: 'transpetro-superior-engenharia-de-inspecao',
    name: 'Transpetro — Nível Superior (Engenharia de Inspeção)',
  }),
  Object.freeze({
    id: 'transpetro-superior-engenharia-de-producao',
    name: 'Transpetro — Nível Superior (Engenharia de Produção)',
  }),
  Object.freeze({
    id: 'transpetro-superior-engenharia-de-seguranca-de-processo',
    name: 'Transpetro — Nível Superior (Engenharia de Segurança de Processo)',
  }),
  Object.freeze({
    id: 'transpetro-superior-engenharia-de-seguranca-do-trabalho',
    name: 'Transpetro — Nível Superior (Engenharia de Segurança do Trabalho)',
  }),
  Object.freeze({
    id: 'transpetro-superior-engenharia-de-telecomunicacoes',
    name: 'Transpetro — Nível Superior (Engenharia de Telecomunicações)',
  }),
  Object.freeze({
    id: 'transpetro-superior-engenharia-eletrica',
    name: 'Transpetro — Nível Superior (Engenharia Elétrica)',
  }),
  Object.freeze({
    id: 'transpetro-superior-engenharia-geotecnica',
    name: 'Transpetro — Nível Superior (Engenharia Geotécnica)',
  }),
  Object.freeze({
    id: 'transpetro-superior-engenharia-mecanica',
    name: 'Transpetro — Nível Superior (Engenharia Mecânica)',
  }),
  Object.freeze({
    id: 'transpetro-superior-engenharia-naval',
    name: 'Transpetro — Nível Superior (Engenharia Naval)',
  }),
  Object.freeze({
    id: 'transpetro-superior-engenharia-quimica',
    name: 'Transpetro — Nível Superior (Engenharia Química)',
  }),
  Object.freeze({
    id: 'transpetro-superior-medicina-do-trabalho',
    name: 'Transpetro — Nível Superior (Medicina do Trabalho)',
  }),
  Object.freeze({
    id: 'transpetro-superior-nutricao',
    name: 'Transpetro — Nível Superior (Nutrição)',
  }),
  Object.freeze({
    id: 'transpetro-superior-odontologia',
    name: 'Transpetro — Nível Superior (Odontologia)',
  }),
  Object.freeze({
    id: 'transpetro-superior-psicologia',
    name: 'Transpetro — Nível Superior (Psicologia)',
  }),
  Object.freeze({
    id: 'transpetro-superior-quimica',
    name: 'Transpetro — Nível Superior (Química)',
  }),
  Object.freeze({
    id: 'transpetro-superior-servico-social',
    name: 'Transpetro — Nível Superior (Serviço Social)',
  }),
  Object.freeze({
    id: 'cnu24-bloco-1',
    name: 'CNU 2024 — Bloco 1: Infraestrutura, Exatas e Engenharia',
  }),
  Object.freeze({
    id: 'cnu24-bloco-2',
    name: 'CNU 2024 — Bloco 2: Tecnologia, Dados e Informação',
  }),
  Object.freeze({
    id: 'cnu24-bloco-3',
    name: 'CNU 2024 — Bloco 3: Ambiental, Agrário e Biológicas',
  }),
  Object.freeze({ id: 'cnu24-bloco-4', name: 'CNU 2024 — Bloco 4: Trabalho e Saúde do Servidor' }),
  Object.freeze({
    id: 'cnu24-bloco-5',
    name: 'CNU 2024 — Bloco 5: Educação, Saúde, Desenvolvimento Social e Direitos Humanos',
  }),
  Object.freeze({
    id: 'cnu24-bloco-6',
    name: 'CNU 2024 — Bloco 6: Setores Econômicos e Regulação',
  }),
  Object.freeze({
    id: 'cnu24-bloco-7',
    name: 'CNU 2024 — Bloco 7: Gestão Governamental e Administração Pública',
  }),
  Object.freeze({ id: 'cnu24-bloco-8', name: 'CNU 2024 — Bloco 8: Nível Intermediário' }),
  Object.freeze({
    id: 'cnu25-bloco-1',
    name: 'CNU 2025 — Bloco 1: Seguridade Social: Saúde, Assistência Social e Previdência Social',
  }),
  Object.freeze({ id: 'cnu25-bloco-2', name: 'CNU 2025 — Bloco 2: Cultura e Educação' }),
  Object.freeze({ id: 'cnu25-bloco-3', name: 'CNU 2025 — Bloco 3: Ciência, Dados e Tecnologia' }),
  Object.freeze({ id: 'cnu25-bloco-4', name: 'CNU 2025 — Bloco 4: Engenharia e Arquitetura' }),
  Object.freeze({ id: 'cnu25-bloco-5', name: 'CNU 2025 — Bloco 5: Administração' }),
  Object.freeze({
    id: 'cnu25-bloco-6',
    name: 'CNU 2025 — Bloco 6: Desenvolvimento Socioeconômico',
  }),
  Object.freeze({ id: 'cnu25-bloco-7', name: 'CNU 2025 — Bloco 7: Justiça e Defesa' }),
  Object.freeze({ id: 'cnu25-bloco-8', name: 'CNU 2025 — Bloco 8: Intermediário – Saúde' }),
  Object.freeze({ id: 'cnu25-bloco-9', name: 'CNU 2025 — Bloco 9: Intermediário – Regulação' }),
  Object.freeze({
    id: 'tse-analista-administrativo',
    name: 'Justiça Eleitoral — Analista Judiciário (Área Administrativa)',
  }),
  Object.freeze({
    id: 'tse-analista-contabilidade',
    name: 'Justiça Eleitoral — Analista Judiciário (Contabilidade)',
  }),
  Object.freeze({
    id: 'tse-analista-arquitetura',
    name: 'Justiça Eleitoral — Analista Judiciário (Arquitetura)',
  }),
  Object.freeze({
    id: 'tse-analista-arquivologia',
    name: 'Justiça Eleitoral — Analista Judiciário (Arquivologia)',
  }),
  Object.freeze({
    id: 'tse-analista-biblioteconomia',
    name: 'Justiça Eleitoral — Analista Judiciário (Biblioteconomia)',
  }),
  Object.freeze({
    id: 'tse-analista-enfermagem',
    name: 'Justiça Eleitoral — Analista Judiciário (Enfermagem)',
  }),
  Object.freeze({
    id: 'tse-analista-engenharia-civil',
    name: 'Justiça Eleitoral — Analista Judiciário (Engenharia Civil)',
  }),
  Object.freeze({
    id: 'tse-analista-engenharia-eletrica',
    name: 'Justiça Eleitoral — Analista Judiciário (Engenharia Elétrica)',
  }),
  Object.freeze({
    id: 'tse-analista-engenharia-mecanica',
    name: 'Justiça Eleitoral — Analista Judiciário (Engenharia Mecânica)',
  }),
  Object.freeze({
    id: 'tse-analista-estatistica',
    name: 'Justiça Eleitoral — Analista Judiciário (Estatística)',
  }),
  Object.freeze({
    id: 'tse-analista-medicina-clinica',
    name: 'Justiça Eleitoral — Analista Judiciário (Medicina (Clínica Médica))',
  }),
  Object.freeze({
    id: 'tse-analista-medicina-psiquiatria',
    name: 'Justiça Eleitoral — Analista Judiciário (Medicina (Psiquiatria))',
  }),
  Object.freeze({
    id: 'tse-analista-medicina-trabalho',
    name: 'Justiça Eleitoral — Analista Judiciário (Medicina do Trabalho)',
  }),
  Object.freeze({
    id: 'tse-analista-odontologia',
    name: 'Justiça Eleitoral — Analista Judiciário (Odontologia)',
  }),
  Object.freeze({
    id: 'tse-analista-psicologia',
    name: 'Justiça Eleitoral — Analista Judiciário (Psicologia)',
  }),
  Object.freeze({
    id: 'tse-analista-servico-social',
    name: 'Justiça Eleitoral — Analista Judiciário (Serviço Social)',
  }),
  Object.freeze({
    id: 'tse-analista-tecnologia-informacao',
    name: 'Justiça Eleitoral — Analista Judiciário (Tecnologia da Informação)',
  }),
  Object.freeze({
    id: 'tse-tecnico-policia-judicial',
    name: 'Justiça Eleitoral — Técnico Judiciário (Agente da Polícia Judicial)',
  }),
  Object.freeze({
    id: 'tse-tecnico-programacao',
    name: 'Justiça Eleitoral — Técnico Judiciário (Programação de Sistemas)',
  }),
  Object.freeze({
    id: 'pf-perito-eletrica-eletronica',
    name: 'PF — Perito Criminal Federal (Engenharia Elétrica/Eletrônica)',
  }),
  Object.freeze({
    id: 'pf-perito-geologia',
    name: 'PF — Perito Criminal Federal (Geologia Forense)',
  }),
  Object.freeze({
    id: 'pf-perito-engenharia-civil',
    name: 'PF — Perito Criminal Federal (Engenharia Civil)',
  }),
  Object.freeze({
    id: 'pf-perito-cartografia',
    name: 'PF — Perito Criminal Federal (Engenharia Cartográfica)',
  }),
  Object.freeze({
    id: 'pf-perito-medicina-legal',
    name: 'PF — Perito Criminal Federal (Medicina Legal)',
  }),
  Object.freeze({ id: 'pf-perito-fisica', name: 'PF — Perito Criminal Federal (Física Forense)' }),
  Object.freeze({
    id: 'pf-perito-minas',
    name: 'PF — Perito Criminal Federal (Engenharia de Minas)',
  }),
  Object.freeze({
    id: 'pf-perito-genetica',
    name: 'PF — Perito Criminal Federal (Genética Forense)',
  }),
  Object.freeze({
    id: 'pf-perito-engenharia-ambiental',
    name: 'PF — Perito Criminal Federal (Engenharia Ambiental)',
  }),
  Object.freeze({
    id: 'pf-perito-antropologia',
    name: 'PF — Perito Criminal Federal (Antropologia Forense)',
  }),
  Object.freeze({
    id: 'pf-perito-meio-ambiente',
    name: 'PF — Perito Criminal Federal (Meio Ambiente)',
  }),
  Object.freeze({ id: 'pf-adm-administrador', name: 'PF — Administrador' }),
  Object.freeze({ id: 'pf-adm-assistente-social', name: 'PF — Assistente Social' }),
  Object.freeze({ id: 'pf-adm-contador', name: 'PF — Contador' }),
  Object.freeze({ id: 'pf-adm-enfermeiro', name: 'PF — Enfermeiro' }),
  Object.freeze({ id: 'pf-adm-estatistico', name: 'PF — Estatístico' }),
  Object.freeze({ id: 'pf-adm-farmaceutico', name: 'PF — Farmacêutico' }),
  Object.freeze({ id: 'pf-adm-medico-clinico', name: 'PF — Médico Clínico' }),
  Object.freeze({ id: 'pf-adm-medico-ortopedista', name: 'PF — Médico Ortopedista' }),
  Object.freeze({ id: 'pf-adm-medico-psiquiatra', name: 'PF — Médico Psiquiatra' }),
  Object.freeze({ id: 'pf-adm-nutricionista', name: 'PF — Nutricionista' }),
  Object.freeze({ id: 'pf-adm-psicologo-clinico', name: 'PF — Psicólogo Clínico' }),
  Object.freeze({ id: 'pf-adm-psicologo-organizacional', name: 'PF — Psicólogo Organizacional' }),
  Object.freeze({
    id: 'pf-adm-pedagogia',
    name: 'PF — Técnico em Assuntos Educacionais (Pedagogia)',
  }),
  Object.freeze({ id: 'pf-adm-comunicacao-social', name: 'PF — Técnico em Comunicação Social' }),
  Object.freeze({ id: 'oab-exame-ordem', name: 'OAB — Exame de Ordem Unificado (1ª Fase)' }),
  Object.freeze({ id: 'enem-matriz', name: 'ENEM — Matriz Geral de Referência' }),
  Object.freeze({ id: 'empty', name: 'Estrutura vazia' }),
]);
