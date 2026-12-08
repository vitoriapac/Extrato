# Extrato de Estudos — Cada estudo soma

[Experimentar o Extrato de Estudos](https://extratoestudos.com.br)

Extrato de Estudos é uma aplicação web para planejar estudos, registrar sessões, organizar revisões e transformar o histórico em recomendações explicáveis. Funciona integralmente no navegador e pode ser instalada como PWA.

## Funcionalidades

- Disciplinas e tópicos com dificuldade, importância para a prova, esforço e pré-requisitos.
- Planejamento semanal e diário baseado na disponibilidade, necessidade e saldo de capacidade.
- Visão Geral enxuta orientada à ação diária: Operação do Dia (Próxima Ação + Atenção com carga de revisões), Fase atual da preparação, **Leitura do Extrato** (`OverviewCopilotCard` alinhado à Próxima Ação), Resumo dos últimos 7 dias com atalho direto para Desempenho, Constância em 4 semanas e Saldo do Edital (`cockpitSyllabusHealthMount`). Análises detalhadas de trajetória e matriz permanecem concentradas na aba Desempenho.
- Cockpit da aba Hoje com componentes declarativos Preact e primitivas de gráficos SVG: card de metas proporcionais (`TodayGoalsCard` com `BulletBar` e edição inline acessível), ritmo semanal em 7 colunas com linha de meta (`TodayWeeklyRhythmCard` com `ColumnChart`) e partição do orçamento de tempo (`TodayExecutionSummary` com `StackedBar`).
- Atalhos rápidos de teclado (`Alt+Enter` e `Alt+S` para ação prioritária com `aria-keyshortcuts`), navegação contextual para diagnósticos e modo foco do cronômetro calibrado.
- Gráfico de Tendência de Acertos e Simulados com taxa móvel semanal de acertos, dispersão de notas de simulados, meta benchmark e resumo textual explicável.
- Gráficos Visuais Avançados com Cores Oficiais das Disciplinas (`--subject-1` a `--subject-8`) na aba Desempenho: Linha do Tempo Diária em colunas empilhadas segmentadas, Gráfico Donut de distribuição de carga horária, Evolução Multilinear contínua de precisão por matéria e Matriz Pedagógica Domínio × Retenção em 4 quadrantes com dispersão de esferas proporcionais.
- Visualização e Acompanhamento na aba Planejamento: Gráfico de barras horizontais agrupadas (Planejado vs Realizado) com badges de status pedagógico (No ritmo, Superávit, Déficit, Extra), barras duplas de contraste com a relevância do edital, barra contínua de capacidade semanal com mix pedagógico (Teoria, Questões, Revisões) e régua visual da jornada até a prova com contagem regressiva e 4 fases pedagógicas (Construção, Consolidação, Reta Final, Revisão Final).
- Visualização e Acompanhamento na aba Questões & Simulados: Curva contínua de tendência semanal de 8 semanas com barras de volume na cor da disciplina (`WeeklyTrendChart`), análise de causas de falhas em Pareto 80/20 com causa raiz predominante (`ErrorParetoChart`), evolução temporal de notas de simulados vs linha de meta de aprovação com KPIs e tooltips (`SimulationTrendChart`), raio-x de matérias dentro do detalhamento de simulados vs média geral (`SimulationBreakdownBarChart`), e swatches coloridos de disciplinas nas tabelas de questões e simulados.
- Command Palette e Busca Global Inteligente (`Ctrl+K` / `⌘K`): Diálogo flutuante centralizado estilo Raycast / Prestige UI com backdrop blur, ícones Lucide em comandos e rotas, busca rápida nos tópicos do edital com identificação cromática por disciplina (`subject-bg-X`), navegação completa por teclado (`ArrowDown`, `ArrowUp`, `Enter`, `Esc`) e rodapé acessível.
- Detector de Platô de Desempenho na aba Questões & Simulados, alertando estagnação de precisão em alto volume com recomendações de quebra de platô.
- Eficiência e Energia Cronobiológica por Turno na aba Desempenho, correlacionando foco e disposição em Manhã, Tarde e Noite com rendimento real.
- Modal de primeiro acesso acolhedor e acessível (`FirstAccessModal.tsx`) para guiar a configuração inicial (planejamento guiado, configuração manual ou exploração imediata da demonstração), com isolamento automático em testes automatizados.
- Operação do Dia na Visão Geral com seção dedicada (`.overview-now`) unindo Próxima Ação e Atenção em grid responsivo (2 colunas no desktop, empilhado no mobile), com progresso reconciliado e distinção entre estudo adicional e cumprimento do plano.
- **Várias provas com equilíbrio automático:** em Planejamento, _Minhas provas_ guarda mais de uma prova-alvo, cada uma com interesse Principal, Normal ou Treino. O plano equilibra as provas ativas por urgência × interesse; a prova em foco (automática ou fixada) alimenta o cabeçalho e _A prova hoje_, e uma prova Principal ou Normal a 15 dias ou menos assume o foco na reta final.
- **Fiz a prova com disciplinas e recursos:** o cartão _Depois da prova_, na Visão geral, calcula a nota por disciplina com os pesos do edital e avisa o mínimo por disciplina ou bloco (com nota parcial quando falta preencher uma). _Recursos_ guarda cada questão contestada com disciplina, motivo e situação (Preparando, Enviado, Deferido, Indeferido), com prazo e tarefa na véspera; ao arquivar o ciclo, os dois vão para o histórico.
- Cronômetro, histórico de sessões, questões e simulados.
- Agenda de Preparação unificada com revisões espaçadas, tarefas, simulados (com fechamento automático na Agenda e abertura do diagnóstico pós-resultado), redações especializadas (tema, etapa de entrega/correção, nota e painel `EssayEvolutionCard.tsx` de histórico e evolução) e eventos oficiais (visões Mês, Semana e Lista), criação rápida por dia, drag-and-drop com Desfazer, aviso proativo de sobrecarga no cadastro/edição, cálculo de carga vs. disponibilidade, recorrência leve, exportação `.ics`, integração sem duplicidade com **Hoje** (incluindo ações contextuais por tipo) e flashcards em fila própria.
- Índice de prontidão, projeções por faixa e análise multidimensional alocados na aba Desempenho, garantindo profundidade analítica contextual sem sobrecarregar a Visão Geral.
- Diagnóstico de erros e alertas com motivo e ação recomendada. Disciplinas paradas há 14 dias ou mais viram um único alerta, ordenado pelo peso da disciplina na prova.
- **Uma próxima ação só:** quando o diagnóstico sugere algo fora do Plano de hoje, a sugestão aparece como secundária, sem medidor de prioridade e sem botão que concorra com a atividade do plano. **Trocar no plano** põe a sugestão no lugar do bloco de menor prioridade ainda não iniciado, depois de uma confirmação que nomeia os dois blocos, e pode ser desfeito.
- **Prontidão estável no cabeçalho:** o cabeçalho mostra a Prontidão do último fechamento semanal (até 14 dias); o cálculo de agora aparece ao lado como prévia, para o número não oscilar no meio da semana.
- **Triagem do edital:** quando o conteúdo pendente não cabe até a prova, o alerta de déficit abre a triagem: reserva o orçamento de revisão, mostra quanto do peso pendente cabe e lista o que não cabe, do menor peso por minuto para o maior. Os tópicos marcados ficam _fora da estratégia_ (saem do planejamento e das sugestões, continuam no edital e nos indicadores), com desfazer e opção de trazer de volta.
- **Saúde do Edital por pontos em jogo:** disciplinas abaixo da meta aparecem das que deixam mais pontos na prova para as que deixam menos (questões esperadas × peso × distância até a meta da própria disciplina); sem peso no edital, vale a distância da meta.
- **Lembrete diário de revisão (local):** em Preferências, _Lembrete_ liga uma notificação por dia quando há revisão de tópico ou flashcard vencido. O app guarda só as datas de vencimento no Cache Storage e o service worker conta no Periodic Background Sync; nada sai do aparelho. Funciona com o app instalado no Chrome ou no Edge; nos demais navegadores o botão mostra _Indisponível_.
- **Registrar questões pelo atalho do app:** o atalho _Registrar questões_ do app instalado (e o endereço `#questoes/registrar`) abre direto no campo do registro expresso.
- **Menos ruído para quem já estuda:** depois do primeiro uso, Hoje abre no Modo Foco (a escolha salva prevalece). Em Preferências > _Módulos_, _Sono e energia_, _Conquistas_ e _Diário de aprendizagem_ ficam ocultos para quem nunca registrou nada neles e continuam visíveis para quem já usa; desligar esconde a tela, não apaga registros. As abas seguem a ordem do dia (Visão geral, Hoje, Agenda, Questões & Simulados, Desempenho, Disciplinas, Planejamento); Instruções saiu da linha de abas e fica no menu de Preferências, no _Mais_ do celular, em `#instrucoes` e na busca. No primeiro acesso o rodapé não oferece planos pagos; Termos e Privacidade ficam sempre visíveis.
- **Modo Essencial por evidência e "Estudado" na Agenda:** cada análise avançada só abre quando há dados para ela (por exemplo, 50 questões para a análise por tópico), com a linha "libera com N", "Ver mesmo assim" e um aviso único na liberação. Na Agenda, os dias com estudo mostram horas e questões na célula, na semana e numa seção "Estudado" da gaveta do dia.
- **Revisão de hoje em uma fila só:** a aba Hoje soma revisões de tópico (15 min cada) e flashcards (1 min cada) em minutos, contra um teto diário igual ao percentual do orçamento de revisão aplicado à meta do dia, e oferece o resgate de atrasos quando passa do teto.
- Aba Desempenho com comparação de períodos, disciplinas, questões, simulados, prontidão e consistência; navegação contextual até o diagnóstico.
- Resumo Rápido da Última Semana (Últimos 7 dias × Semana anterior): ao abrir a aba Desempenho, exibe uma leitura imediata em três parágrafos com linguagem simples (constância/ritmo, prática/matérias em destaque e próximos passos com indicação de abas), acompanhada de mini-gráfico comparativo SVG (Tempo de estudo, Questões feitas e Taxa de acerto) e atalhos híbridos; na aba inicial (Visão Geral / Início), apresenta uma versão enxuta de um parágrafo com atalho direto para Desempenho.
- **Leitura da preparação** no topo de Desempenho: como estou, o que fazer e o que mais pesa. A ação mantém a recomendação compartilhada com Hoje, com motivo, vínculo ao plano e evidência; prontidão, tendência, projeção e ritmo identificam suas janelas e limites. "Ajustar plano" abre a prévia em Metas, sem aplicar nada.
- Aderência separa volume, crédito ao plano e execução prioritária; fechamentos congelados preservam a interpretação histórica. Meta pessoal opcional de 50–100%, com contexto de execução na Trajetória.
- Diagnóstico consolidado por tópico ou disciplina, próxima melhor ação, prévia do plano e confirmação antes de salvar.
- Resultado mensurável das recomendações, comparando métricas antes e depois.
- Recovery com capacidade preservada, confirmação, reversão segura e detalhes congelados na Timeline.
- Importação de histórico de questões via CSV/TSV (QConcursos, Tec Concursos ou modelo padrão) com prévia, criação controlada de tópicos e prevenção de duplicatas. Questões em branco entram quando o arquivo tem coluna de branco ("Em branco", "Brancas", "Sem resposta") ou resultado por questão "Em branco"; sem essa informação, ficam como não informadas. O modelo CSV para download já traz a coluna.
- **Prova certo ou errado (Cebraspe):** o registro de questões aceita o número de itens deixados em branco. Branco não conta como erro nem desconta na nota líquida da Prontidão, e o cartão _Banca, ritmo e refeitas_ mostra o **acerto quando arrisca** (com 20 itens respondidos ou mais), que diz se arriscar está tirando ou dando pontos.
- **Incidência sem arquivo:** em Inteligência da prova, _Contar uma prova_ registra quantas questões de cada tópico caíram numa prova anterior da banca. A contagem alimenta a mesma incidência histórica do import em JSON, que continua disponível.
- **Faixa projetada na Visão Geral:** _A prova hoje_ mostra a nota projetada como faixa (cenário baixo ao alto), comparada ao corte ou à meta, com a confiança, o número de simulados comparáveis e o acerto em questões dos últimos 30 dias quando ele fica 10 pontos ou mais abaixo dos simulados.
- Sincronização remota opcional via WebDAV com criptografia de ponta a ponta (E2EE AES-GCM 256 bits) antes do envio.
- Mini-timer flutuante em Picture-in-Picture (Document PiP API) com sincronização em tempo real e fallback dinâmico no título da aba.
- Relatório estratégico em PDF e backup completo em JSON.
- Card de Próxima Ação (NextActionCard) com resposta estruturada às 6 perguntas contratuais do estudante e indicador de Ponto de Parada (Bookmark) de material (página, aula ou artigo).
- Simulador de Cenários "E se?" puramente em memória (zero mutação de dados persistidos) para testar impactos de horas adicionais, multiplicadores de foco e antecipação de prova.
- Modo Reta Final automático para provas a menos de 15 dias, priorizando 85% questões/revisão e 15% teoria.
- Detecção de Ilusão de Competência para tópicos dominados com retenção volátil após 14 dias sem revisão prática.
- Edital Verticalizado Interativo com tabela de 4 etapas de estudo (Teoria, Resumo, Lei Seca, Questões) e parser de texto bruto/PDF do edital.
- **Ciclo de Estudos como modo principal de estudo (`executionMode: 'sequence'` por padrão):** fila rotativa contínua com blocos de 15 a 120 minutos nos modos Adaptativo, Equilibrado e Manual (com seletor de posição e arrastar/soltar em `StudyCycleBlockList.tsx`), **gráfico de donut** (`StudyCycleDonut.tsx`) com a divisão de tempo por disciplina nas cores oficiais, ativação em 1 clique em Hoje, Central do Ciclo em Planejamento > Semana e integração direta com a Leitura do Extrato (estimativa de dias por volta, ajuste sugerido após blocos pulados/parciais e conciliação imediata quando o diagnóstico aponta prioridade urgente).
- **Estudo Rápido (`Tenho X minutos`), Diário de Aprendizagem, Leitura do Extrato e Fechamento Semanal Inteligente:** painel rápido com atalhos de 15/30/45/60 min em Hoje, registro qualitativo opcional na lateral de Hoje com conversão de dúvida em revisão (`TodayJournalSidebarCard`), respostas determinísticas auditáveis na Leitura do Extrato e ritual semanal inteligente em Planejamento > Fechamento.
- Análise Cronobiológica de Energia e Fadiga correlacionando foco/energia por turnos (manhã, tarde, noite) com alerta de esgotamento cognitivo no Diagnóstico.
- Caderno de Erros Ativo & Flashcards de Bolso com repetição espaçada adaptativa (Again, Hard, Good, Easy), identificação de pegadinhas da banca e conceito correto, integrado à Agenda de Revisões e ao painel Hoje com avisos em tempo real e sugestões automáticas para questões erradas.
- Central de Ajuda & Instruções 2.0 modularizada em Preact 11 (`.tsx`) com carregamento sob demanda (_code-splitting_ em `help.bundle.js`), busca instantânea, chips de atalho rápido e deep-linking com cópia de URL direta (`#instrucoes?topic=<id>`).
- Micro-simuladores didáticos interativos integrados à documentação: Simulador da Curva de Ebbinghaus (retenção com e sem revisões programadas) e Simulador de Força da Evidência e Amostragem (Lei dos Grandes Números e intervalos de confiança de 95%).
- Arquitetura Local-First e camada preparatória SaaS (`src/ui/components/SalesLandingPage.tsx`, `landing.html` e `src/domain/billing/entitlements.ts`): no runtime atual do aplicativo, toda a persistência opera de forma **Local-First** (IndexedDB/localStorage, backup JSON e WebDAV E2EE opcional); os módulos de conta, planos Free/Pro e sincronização em nuvem (`saas-auth-service.ts`, `cloud-saas-provider.ts`, `AccountMergeConflictModal.tsx` e funções em `supabase/`) estão implementados e testados unitariamente como camada preparatória para ativação no bootstrap.
- Autenticação e Perfil de Usuário com Clerk (`src/auth/saas-auth-service.ts` e `ClerkUserAvatarButton.tsx`): suporte a Google, Apple, e-mail/senha e Passkeys, foto/avatar integrado no cabeçalho com menu de gerenciamento de sessões/dispositivos, cache offline-first de perfil e fusão determinística de conta no primeiro login (`AccountMergeConflictModal.tsx`).
- Sincronização Automática em Nuvem (`src/storage/cloud-saas-provider.ts` e `CloudSyncBadge.tsx` — _módulo preparatório_): push debounced de 3 segundos, fila offline com retomada no evento online, reconciliação em `visibilitychange` e opção de criptografia ponta a ponta (E2EE AES-GCM), aguardando conexão no bootstrap de produção (`wire-storage-and-sync.ts`).
- Catálogo Dinâmico de Editais Oficiais na Nuvem (`src/application/subjects/cloud-catalog-service.ts` e `CloudExamCatalogModal.tsx`): biblioteca de editais verticalizados (Bancária, Fiscal, Tribunais, Policial, Administrativa, OAB, ENEM) com importação estruturada 1-click para o `exam-import-service.ts`, preservando integralmente o histórico de estudos do aluno.
- Painel Administrativo e Backoffice SaaS (`src/ui/views/AdminDashboardView.tsx`, `admin-service.ts` e `admin-metrics.ts`): Cockpit de Receita em tempo real com MRR equivalente, receita líquida com desconto automático de taxas de gateway (PIX e Cartão), Radar de Retenção duplo (tolerância de 3 dias no cartão e radar de vencimento PIX 7 dias), CRM de alunos com extensão de dias e promoção de papéis, conciliação financeira com estorno do Art. 49 do CDC, telemetria de snapshots com restauração de segurança e trilha de auditoria imutável (`admin_audit_logs`).
- Central de Conformidade Legal, Termos de Uso e Privacidade LGPD/CDC (`src/ui/views/LegalComplianceView.tsx` e `legal-documents.ts`): Termos de Uso com Obrigação de Meio e Garantia de Não-Sequestro de Dados, Política de Privacidade Privacy-by-Design, painel de exercício dos direitos do titular do Art. 18 da LGPD (portabilidade em JSON imediata e eliminação) e canal direto com o DPO.
- Rotas Diretas e Deep-Linking via URL: abertura imediata de recursos administrativos, jurídicos e de catálogo por parâmetros de consulta (`/?admin=1`, `/?legal=terms`, `/?legal=privacy`, `/?catalogo=1`, `/?landing=1`).
- Modo demonstração isolado com 140 dias de dados fictícios, 17 disciplinas e 305 tópicos, incluindo Caderno de Erros com flashcards SM-2 e pegadinhas de banca, Detector de Platô com prescrições de estudo, análise cronobiológica de turnos (Manhã pico, Tarde, Noite com fadiga) e balanço de alocação de edital.
- Tema claro/escuro, layout responsivo, verificações automatizadas de contraste e nomes acessíveis, navegação por teclado, focus traps em modais e anúncios `aria-live`. A [auditoria visual](docs/superpowers/plans/2026-11-12-auditoria-visual-extrato.md) registra o escopo verificado e as avaliações de acessibilidade ainda pendentes.
- **Starter Packs de 1 Clique & Importador de Edital por Texto Colado (PDF):** 5 pacotes pré-configurados (BB, Caixa, INSS, Policial PF/PRF e Fiscal & Controle) e importador inteligente de texto bruto de editais em PDF com detecção automática de disciplinas e tópicos.
- **Missão de Resgate de Atrasos (`RecoveryMissionModal.tsx`):** Resgate guiado de revisões atrasadas dimensionado por tempo disponível (30, 45, 60 e 90 minutos), priorizando tópicos por relevância e risco de consolidação, disponível na aba Hoje e na Agenda.
- **Atalhos Diretos para Questões (TEC Concursos, QConcursos & Cadernos Customizados):** Acesso em 1 clique `[TEC]`, `[QC]` e `[Caderno]` no card Próxima Ação e no Edital Verticalizado, com sanitização de numeração e suporte a links personalizados por tópico.
- **Referência interna de ritmo por carreira (`CareerBenchmarkCard.tsx`):** referência geral de horas semanais, volume de questões, acerto e mix pedagógico (Teoria, Questões, Revisões) para 5 carreiras na aba Desempenho. É uma estimativa interna: não vem de pesquisa com aprovados nem de fonte oficial. Calculada no próprio aparelho.
- **Tracking de Páginas Lidas & Blocos de Vídeo-aula:** Registro opcional de páginas lidas e blocos assistidos no término da sessão, com avanço automático do marcador (`TopicBookmark.currentUnit`) e exibição nos cards de metas da aba Hoje e Desempenho.
- **Acolhimento da Semana Real & Microcopy Empática (`RealWeekBanner.tsx`):** Banner acolhedor na aba Hoje quando há imprevistos, recalibração inteligente de horas em 1 clique e eliminação de termos punitivos (_"Atenção prioritária"_, _"Revisões para regularizar"_, _"Sua semana mudou? Reajuste sua capacidade sem culpa"_).
- **Ficha Inteligente do Tópico, Identidade Canônica e Central de Materiais ([contratos](docs/arquivo/CICLOS-1-2-3-CONTRATOS.md)):** agregador contextual somente-leitura por tópico (`TopicIntelligenceModal.tsx` e `build-topic-intelligence.ts`) com ponto de parada, última sessão, caderno de erros e atalhos de prática, além de catálogo híbrido de equivalência canônica sem fusão automática (`topicEquivalences`, schema v33), painel comparativo do edital (`EditalPriorityPanel`) e biblioteca de materiais por URL sanitizada (`StudyMaterial`, schema v34).

## Rotas Diretas e Deep Linking via URL

O Extrato de Estudos suporta navegação direta e atalhos por query parameters no navegador:

| Parâmetro de URL  | Destino                                | Descrição                                                                  |
| :---------------- | :------------------------------------- | :------------------------------------------------------------------------- |
| `/?admin=1`       | **Painel Administrativo & Backoffice** | Cockpit SaaS com métricas MRR, retenção de cartões e PIX, CRM e auditoria. |
| `/?legal=terms`   | **Termos e Condições Gerais de Uso**   | Contrato de prestação de serviços, obrigação de meio e CDC Art. 49.        |
| `/?legal=privacy` | **Política de Privacidade & LGPD**     | Quadro de bases legais, subprocessadores e direitos do titular (Art. 18).  |
| `/?catalogo=1`    | **Catálogo de Editais na Nuvem**       | Biblioteca de concursos oficiais verticalizados prontos para importação.   |
| `/?landing=1`     | **Landing Page de Conversão**          | Apresentação de produto, comparativo de planos e garantia de 7 dias.       |
| `/?firstAccess=1` | **Boas-Vindas e Primeiro Acesso**      | Assistente guiado de montagem de plano e metas semanais.                   |

Para instruções completas sobre promoção de papéis de administrador (`admin`), conexão com Clerk/Supabase, infraestrutura de produção, emissão fiscal e o roteiro de Go-Live, consulte o [Manual Prático de Conexão e Lançamento SaaS](docs/PLANO-TRANSFORMACAO-SAAS.md).

## Como o Extrato de Estudos funciona

Quem já tem dados salvos retoma o estudo sem repetir o primeiro uso. Para começar, os três caminhos de conteúdo levam a uma prévia; importar ou gerar um plano só altera os dados depois da confirmação. Na Visão Geral, o primeiro acesso mostra apenas o cartão de boas-vindas; o botão **Montar meu plano de estudos** abre o assistente com o roteiro de 4 etapas, e o cartão de configuração só aparece depois que há progresso.

```mermaid
flowchart TD
    A["Abrir o Extrato de Estudos"] --> B{"Já tem histórico?"}
    B -- Sim --> H["Retomar em Hoje"]
    B -- Não --> C["Primeiro uso: prova e disponibilidade"]
    C --> D{"Escolher conteúdo"}
    D --> E["Edital do catálogo"]
    D --> F["Arquivo JSON ou CSV"]
    D --> G["Cadastro manual"]
    E --> P["Revisar prévia"]
    F --> P
    G --> P
    P --> Q{"Confirmar?"}
    Q -- Não --> D
    Q -- Sim --> R["Gerar e confirmar planejamento"]
    R --> H
    H --> S["Estudar e registrar a atividade"]
    S --> T["Ver diagnóstico e recomendações"]
    T --> U["Revisar o plano quando necessário"]
    U --> H
```

Veja os cenários de referência na [jornada do produto](docs/arquivo/product-journey.md).

## Como o planejamento decide o que estudar

O conteúdo elegível no concurso ativo, a disponibilidade e as evidências pessoais alimentam candidatos de estudo. A importância para a prova é combinada com a necessidade do estudante; o histórico da prova só ajusta o impacto estimado quando tem confiança suficiente. O mesmo cálculo de prioridade orienta recomendações e propostas de plano, respeitando a capacidade disponível.

```mermaid
flowchart TD
    C["Conteúdo e pré-requisitos"] --> E["Tópicos elegíveis"]
    P["Concurso ativo e prova"] --> E
    E --> K["Candidatos de estudo"]
    H["Sessões, questões e revisões"] --> K
    I["Impacto na prova"] --> K
    K --> S["Prioridade: importância e necessidade pessoal"]
    S --> R["Recomendações explicadas"]
    S --> W["Proposta de plano semanal"]
    D["Disponibilidade"] --> W
    D --> R
    W --> L{"Cabe na capacidade?"}
    L -- Sim --> F["Confirmar e distribuir no plano diário"]
    L -- Não --> V["Revisar disponibilidade ou proposta"]
    F --> J["Hoje"]
    R --> J
```

## Como funciona o planejamento adaptativo

Há dois ajustes distintos. **Recuperação de atrasos** redistribui atividades pendentes nos dias com espaço; no cenário de três faltas, a parte que não cabe aparece como excedente, sem criar uma agenda impossível. **Adaptação semanal** propõe mover de 15 a 40 minutos de uma disciplina consolidada para outra com lacuna e impacto relevantes, sem aumentar a carga semanal. Ambos mostram uma prévia e exigem confirmação. O cooldown de 14 dias vale para o par de disciplinas após uma adaptação aplicada.

```mermaid
flowchart TD
    A["Plano e execução registrada"] --> B{"Que ajuste é necessário?"}
    B -- "Atividades atrasadas" --> C["Calcular tempo pendente"]
    C --> D["Verificar espaço nos próximos dias"]
    D --> E["Prévia: redistribuição e excedente declarado"]
    E --> F{"Confirmar recuperação?"}
    F -- Sim --> G["Aplicar e registrar ajuste"]
    F -- Não --> Z["Manter plano"]
    G --> H["Desfazer preserva itens já executados"]
    B -- "Lacuna prioritária com evidência" --> I["Comparar impacto, domínio e capacidade"]
    I --> J{"Transferência justificada?"}
    J -- Não --> Z
    J -- Sim --> K["Prévia: 15 a 40 min entre disciplinas"]
    K --> L{"Confirmar adaptação?"}
    L -- Não --> Z
    L -- Sim --> M["Aplicar sem aumentar a carga semanal"]
    M --> N["Registrar decisão e cooldown de 14 dias"]
```

## Do estudo à recomendação

Sessões, questões e simulados alimentam métricas e diagnóstico. As recomendações mostram tanto a importância para a prova quanto a situação pessoal; ao aceitar uma ação, o StudyTrack vincula a sessão e depois compara os resultados. Essa comparação registra evidências para análise, sem alterar pesos ou decisões automaticamente.

```mermaid
flowchart TD
    P["Planejamento"] --> E["Estudo"]
    E --> S["Sessões"]
    E --> Q["Questões"]
    E --> M["Simulados"]
    S --> H["Histórico pessoal"]
    Q --> H
    M --> H
    H --> A["Métricas: domínio, retenção, tendência, erros e consistência"]
    X["Evidências da prova"] --> I["Impacto na prova"]
    A --> D["Diagnóstico e riscos"]
    I --> D
    D --> R["Recomendação explicada: Prova, Você e Ação"]
    R --> C{"Ação aceita?"}
    C -- Sim --> V["Sessão ou atividade vinculada"]
    C -- Não --> F["Decisão registrada"]
    V --> O["Medir resultado posterior"]
    O --> B["Comparar antes e depois"]
    B --> H
```

Os componentes e limites entre camadas estão detalhados na [arquitetura](ARCHITECTURE.md).

## Uso

Acesse a [demo online](https://extratoestudos.com.br) e selecione **Explorar demonstração** para conhecer o fluxo sem alterar seus dados. Para uso pessoal, saia da demonstração e cadastre a data da prova, a disponibilidade semanal, as disciplinas e os tópicos.

No assistente inicial, você pode carregar um edital do catálogo, importar um arquivo JSON/CSV ou cadastrar conteúdo manualmente. Os três caminhos retornam à mesma configuração e usam a proposta real do planejamento. Se nenhuma atividade estiver elegível, a confirmação fica bloqueada até revisar o esforço, os pré-requisitos ou a disponibilidade.

Os dados ficam no navegador. Exporte um backup JSON regularmente pela área de dados. A importação valida o formato e a versão antes de substituir o estado local.

### Da análise ao fechamento

Em **Desempenho**, escolha o período e consulte as visões de questões, simulados, disciplinas e consistência. O comparador de disciplinas mostra precisão, meta, diferença, evolução e prioridade existente; uma precisão menor, isoladamente, não define a próxima ação. Ao abrir o diagnóstico de uma disciplina, o concurso e a disciplina selecionados acompanham a navegação.

Em **Hoje → Diagnóstico**, sinais do mesmo tópico ou disciplina aparecem em um diagnóstico principal, com as demais evidências como contexto. A **Próxima melhor ação** usa uma recomendação elegível do motor atual. Quando houver proposta de planejamento, **Pré-visualizar no plano** abre a distribuição para revisão. A prévia não salva o plano: confirme para gravá-lo. A capacidade semanal é respeitada e a recomendação pode iniciar uma sessão vinculada. O fechamento semanal registra execução e resultados posteriores disponíveis, sem atribuir causalidade à recomendação.

Cada diagnóstico mostra a conclusão, o motivo principal e a qualidade da evidência. **Ver evidências** abre medidas e sinais auxiliares; **Ver metodologia** apresenta os limites e o período da leitura. O [inventário de densidade](docs/arquivo/PRODUCT-CONSOLIDATION-VISUAL-AUDIT.md) registra a hierarquia das demais áreas.

A Próxima Melhor Ação pode indicar uma intervenção prioritária, uma sugestão opcional, manutenção do plano, evidência insuficiente ou ausência de ação elegível. Ela não cria uma prioridade paralela. Em **Desempenho → Visão geral**, **Por que a Prontidão mudou?** compara somente retratos salvos do período atual e do anterior. Versões, pesos ou fatores diferentes bloqueiam a comparação; os fatores exibem valores observados, sem atribuição artificial de pontos.

A linha do tempo estratégica agrupa eventos por semana, mês ou fase registrada e filtra decisões, desempenho, planejamento e avaliações. A trajetória de cada tópico usa retratos congelados; dados antigos não são recalculados com o estado atual. Consulte [Consolidação do ciclo estratégico](docs/STRATEGIC-CYCLE.md) para os critérios de leitura.

Em **Planejamento → Metas por disciplina**, a tabela unificada reúne **meta de acerto (%)** (herdando a meta global ou personalizada individualmente/em lote) e **meta semanal de questões por disciplina** (com comparativo frente à meta global semanal, barra de rascunho pendente e exclusão com Desfazer). São referências para questões pessoais, separadas de domínio e peso oficial. O Diagnóstico também mostra recuperação consistente quando há quatro semanas completas de melhora com volume suficiente e resume a dívida de revisão por relevância; esses indicadores não mudam o plano automaticamente.

Na área **Disciplinas**, a opção **Importar JSON ou CSV** abre uma prévia antes de alterar a base. Ela discrimina itens novos, existentes, atualizações e campos preservados; IDs, progresso, sessões, revisões, histórico e ajustes manuais não são sobrescritos. A mesma importação pode ser repetida sem criar duplicatas. O botão **Baixar modelo CSV** fornece um arquivo inicial com as colunas `disciplina`, `topico`, `dificuldade`, `importancia`, `esforco` e `tags`; somente as duas primeiras são obrigatórias. No JSON, use `subjects: [{ name, topics: [{ name }] }]`. A importância é informada de 0 a 100, o esforço em minutos e múltiplas tags são separadas por `|`.

Na área **Desempenho → Inteligência da prova**, importe provas históricas com JSON no formato `{"exam":{"institution":"Banco do Brasil","role":"Escriturário","board":"Cesgranrio","year":2023,"coverage":"complete"},"questions":[{"number":1,"subject":"Matemática","topic":"Juros Compostos","weight":1}]}`. A cobertura padrão é parcial; declare `complete` somente quando o arquivo representa toda a prova. A prévia exige decidir cada questão sem correspondência antes de confirmar. Reimportar a mesma prova atualiza questões sem duplicá-las. Com histórico suficiente, a evidência ajusta de forma limitada o impacto estimado; pesos oficiais e ajustes manuais são preservados.

O card **Qualidade do histórico** mostra provas completas, questões classificadas, pendências, tópicos mapeados e cobertura da base conhecida. O campo opcional `exam.expectedQuestionCount` informa o total da prova; sem ele, a cobertura se refere às questões presentes no arquivo. Questões ignoradas permanecem pendentes e impedem que a prova seja tratada como completa. Para backups antigos sem total registrado, a cobertura aparece como indisponível.

Em **Revisar classificações**, filtre questões pendentes, de baixa confiança, manuais ou importadas e associe cada uma a um tópico existente com confiança explícita. A correção altera somente a evidência histórica e os próximos cálculos; desempenho pessoal e recomendações já registradas não são reescritos. Uma reimportação preserva classificações revisadas manualmente.

A seção **Configurado × histórico** compara o impacto cadastrado com uma estimativa histórica na mesma escala de 0 a 100 e mostra separadamente o impacto usado pelo planejamento. Diferenças de até 10 pontos aparecem como alinhadas; de 11 a 20, para revisão; acima de 20, como divergentes. Esses avisos só são exibidos com pelo menos quatro provas completas e confiança moderada ou alta. A comparação não altera valores manuais ou oficiais.

A área **Inteligência da prova** começa pela saúde da evidência e pela visualização **Incidência × Domínio**. Depois vêm a comparação entre configuração e histórico, uma oportunidade **Prova × Você** e a importação de novas evidências. Na matriz, alterne entre **Incidência × Domínio**, **Histórico** e **Prioridades**; filtre por concurso e disciplina, busque um tópico e ordene por incidência, impacto, domínio, lacuna ou disciplina. Banca, ano e cargo ficam em **Mais filtros**, recolhidos inicialmente no celular. Ao selecionar um tópico, compare incidência e confiança com domínio, retenção e prioridade pessoal. No celular, a matriz aparece em cards. Provas parciais ficam fora do denominador de incidência.

O **planejamento adaptativo** usa o impacto validado em conjunto com a lacuna de domínio para justificar redistribuições. Quando o histórico participa da proposta, a explicação mostra quantas provas sustentam o impacto e sua confiança. A capacidade semanal não aumenta, ajustes de 15 a 40 minutos exigem confirmação, e um par de disciplinas entra em cooldown por 14 dias após um ajuste aplicado.

As três conquistas estratégicas celebram aprendizagem e qualidade da base: **Estrategista** exige estudo registrado em dez tópicos distintos de alto impacto; **Cobertura crítica** exige domínio 70+ com evidência suficiente em todos os tópicos de alto impacto de uma disciplina com ao menos dois; **Prova mapeada** exige quatro provas históricas completas no concurso ativo. Os critérios usam o concurso selecionado e são recalculados quando o escopo ou os dados mudam.

### Simulação "E se?", Reta Final e Ilusão de Competência

O **Simulador de Cenários "E se?"** (`src/domain/forecasts/what-if-simulator.ts`) permite projetar o impacto de alterações de rotina (ex.: adicionar 30 ou 60 minutos/dia, aplicar multiplicadores de foco em disciplinas-chave ou antecipar a data da prova) na prontidão e na cobertura de conteúdo. A simulação ocorre puramente em memória (`structuredCloneSafe`) sem alterar o histórico real ou o plano salvo.

Quando a data da prova está a menos de 15 dias, o **Modo Reta Final** (`src/domain/planning/final-stretch-policy.ts`) é ativado automaticamente, exibindo um banner de urgência contextual e rebalanceando a sugestão de estudos para 85% questões/revisão e 15% teoria.

O **Detector de Ilusão de Competência** (`src/domain/analytics/volatile-mastery.ts`) sinaliza tópicos cujo domínio aparente (> 75%) sofre queda acentuada após 14 dias sem resolução prática de questões, alertando o concurseiro contra falsas sensações de retenção.

### Edital Verticalizado, Ciclo Flexível e Análise Cronobiológica

Na aba **Disciplinas**, o botão **Edital verticalizado** alterna para uma visão tabular com checklist interativo de 4 etapas por tópico: _Teoria_, _Resumo_, _Lei Seca_ e _Questões_. A opção **Colar Edital (PDF)** permite copiar o texto bruto do edital (padrão Cebraspe, FCC, FGV) e importá-lo estruturadamente após prévia.

O **Ciclo de Estudos em Fila Rotativa** (`src/domain/planning/study-cycle-engine.ts`) organiza as matérias em blocos intercalados de acordo com os pesos configurados, avançando conforme a execução real sem acumular atrasos falsos por imprevistos diários.

No encerramento de cada sessão, é possível registrar o nível subjetivo de **Foco** (_Profundo_, _Normal_, _Distraído_) e **Energia** (_Alta_, _Normal_, _Cansado_). O motor [`focus-energy-analytics.ts`](file:///c:/Users/vitor/Documents/Extrato/src/domain/analytics/focus-energy-analytics.ts) cruza esses dados com os turnos do dia (_Manhã_, _Tarde_, _Noite_) e emite alertas de fadiga cognitiva no Centro de Diagnóstico quando detecta quedas significativas de rendimento associadas a esgotamento.

### Caderno de Erros Ativo & Flashcards de Bolso

Na aba **Questões & Simulados**, o botão **Caderno de Erros (Flashcards)** ativa a interface dedicada de fixação (`src/ui/views/ErrorNotebookView.tsx`). Cada card reúne o enunciado da questão, a **Pegadinha da Banca** (distrator comum) e o **Conceito Correto** associado ao tópico e à disciplina.

O motor de repetição espaçada (`src/domain/notebook/error-notebook-engine.ts`) agenda automaticamente as revisões de acordo com a recuperação informada (_Errei_ = 1 dia, _Difícil_ = 2 dias, _Bom_ = 4 dias, _Fácil_ = 7+ dias), promovendo o card ao status de **Dominado** após 3 recuperações consecutivas bem-sucedidas. Todos os modais contam com fechamento via teclado (`Escape`), foco assistido e conformidade para leitores de tela sem armadilhas de navegação.

## Instalação como PWA

No Chrome ou Edge, abra a versão publicada e use a opção **Instalar Extrato de Estudos** do navegador. O manifest inclui ícones de 192 px, 512 px, maskable e Apple Touch. Depois do primeiro carregamento completo, a aplicação abre offline com o shell armazenado pelo Service Worker.

Quando uma nova versão é publicada, o Service Worker ativa o cache atual e remove caches anteriores. O catálogo de editais é carregado sob demanda ao abrir o assistente ou o importador; abra um desses fluxos enquanto estiver online para deixá-lo disponível offline neste navegador.

## Executar localmente

Requer Node.js 22 ou superior.

```powershell
npm install
npm run build
npm run serve
```

Abra o endereço informado pelo servidor. O Service Worker exige HTTP; abrir `index.html` diretamente não habilita instalação ou funcionamento offline.

## Desenvolvimento e validação

```powershell
npm test
npm run check:types
npm run check:format
npm run test:e2e
npm run check:all
```

`npm run test:fast` é o gate rápido: sintaxe (`.js` e `.ts`), checagem estática de tipos (`npm run check:types` via `tsconfig.json`), bundle reproduzível, todos os unitários em UTC/São Paulo e um smoke E2E. Use `npm run format` (Prettier) para padronizar a formatação de `src/`, `scripts/` e `tests/`. `test:regression` acrescenta jornadas e responsividade representativa; `test:full` (também disponível por `check:all`) preserva a suíte completa e o recorte E2E de timezone (com sharding paralelo no CI). Os testes E2E incluem axe para estrutura ARIA, contraste, modal, telas críticas e modo móvel.

A [estratégia de testes por risco](docs/TEST-STRATEGY.md) define os gates Fast, Regression e Full. O [inventário da suíte](docs/TEST-SUITE-INVENTORY.md) registra cobertura e tempos observados. O CI combina Fast em PRs e Regression em main com testes por impacto; contratos globais ou arquivos desconhecidos ampliam a validação para Full. Releases e execução manual também oferecem Full. As referências visuais Windows têm job próprio no Full.

No GitHub Actions, alterações de código executam essa suíte em UTC e no fuso de São Paulo. Commits que alteram somente arquivos Markdown dispensam a suíte da aplicação; a publicação ainda executa o build do site.

O deploy para GitHub Pages ocorre somente após esse gate passar na branch `main`.

## Arquitetura

O projeto foi modernizado para TypeScript estrito em todo o código-fonte da aplicação (`src/`), com interface migrada progressivamente para componentes declarativos Preact 11 (`.tsx`), primitivas compostas (`src/ui/primitives/*.tsx`), modais nativos em `<dialog>` (`src/ui/modals/*.tsx`) e utilitários sob demanda com Tailwind CSS v4 isolado em `@layer theme, legacy, components, utilities` (`styles/tailwind.input.css` e `styles/app.css`). As camadas são estritamente isoladas: estado (`src/state/`), núcleo (`src/core/`), armazenamento (`src/storage/`), repositórios (`src/repositories/`), domínio (`src/domain/`), aplicação (`src/application/`), interface (`src/ui/`), funcionalidades (`src/features/`), bootstrap (`src/bootstrap/`), demonstração (`src/demo/`) e relatórios (`src/reports/`). O arquivo raiz `src/app.ts` atua exclusivamente como _Pure Composition Root_ (**370 linhas**, reduzido de 10.921 linhas, com zero funções de negócio), delegando a orquestração para stores reativas (`AppStateStore`), wirers de dependências e controladores (`wireAppDependencies`, `wireUiControllers`), fachada analítica (`AppAnalyticsFacade`), seletores puros (`StudyMetricsSelectors`), roteamento desacoplado (`TabRouter`), despachante de eventos declarativos (`DelegatedActions`) e controladores dedicados por aba. Toda a iconografia utiliza exclusivamente vetores **Lucide Icons (`1.5px`)** gerados em `src/ui/primitives/lucide-icons-data.ts`. Apenas os scripts carregados diretamente via tag `<script>` no HTML (`src/pwa.js` e `src/theme-bootstrap.js`) permanecem como JavaScript puro. Consulte [ARCHITECTURE.md](ARCHITECTURE.md), [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md), [PLANOS-CONCLUIDOS.md](docs/PLANOS-CONCLUIDOS.md) e [SECURITY-AUDIT.md](SECURITY-AUDIT.md).

`src/app.bundle.js` e `src/exam-catalog.bundle.js` são gerados pelo esbuild; não devem ser editados manualmente. O catálogo fica no segundo arquivo e só é carregado quando o assistente inicial ou o importador de edital é aberto.

## Privacidade e Arquitetura Local-First

No **Modo Local (Plano Free)**, sessões, questões, simulados, planos e preferências permanecem exclusivamente no IndexedDB e no armazenamento local do navegador, sem envio para servidores externos. Quando a sincronização remota opcional via **WebDAV** é configurada pelo usuário, o backup é cifrado localmente no navegador com AES-GCM de 256 bits (derivado por PBKDF2-SHA256) antes do envio, e nem a senha WebDAV nem a frase secreta de criptografia são salvas em disco (a frase exige 12 caracteres ou mais para enviar).

No **Modo Sincronizado em Nuvem (Planos Pro/Mentor)**, os dados continuam sendo salvos localmente primeiro (_Local-First_) e são sincronizados em nuvem via TLS com isolamento por usuário (Row Level Security) e opção de criptografia ponta a ponta (E2EE AES-GCM). Em caso de perda de conexão, troca de dispositivo ou encerramento da assinatura, o histórico salvo localmente no navegador permanece integralmente preservado e exportável via backup JSON.

## Escopo de concurso e precisão dos dados

Os concursos ativos podem ser Banco do Brasil — Escriturário, Caixa — TBN, Caixa — TBN TI ou uma combinação. Tópicos explicitamente compartilhados entram em todos os editais indicados; conteúdo pessoal sem tags permanece elegível. Sem concurso selecionado, todo o conteúdo não arquivado é considerado.

Métricas de conteúdo, como cobertura, domínio, retenção, lacuna e prioridade, usam somente tópicos elegíveis. Tempo, questões, erros e sessões só são atribuídos a um edital específico quando o registro possui um tópico elegível identificado. Registros somente da disciplina continuam preservados como histórico geral e aparecem separadamente no relatório. Peso oficial é identificado como tal; incidência, dificuldade pedagógica e esforço por tópico podem ser estimativas.

## Relatório e PDF

O relatório estratégico permite escolher o período e reúne planejamento versus execução, desempenho, simulados, revisões, riscos, oportunidades, recomendações e perfil de erros. A seção **Inteligência da prova** resume provas completas, questões analisadas, cobertura, confiança e até três lacunas de alto impacto com domínio medido. O **Foco estratégico da semana** resume os últimos sete dias do período escolhido com execução, tempo de alto impacto e lacunas trabalhadas, sem criar meta obrigatória nem atribuir causalidade ao estudo. Use a impressão do navegador para salvar o relatório em PDF no formato A4.

O **fechamento semanal** informa a parcela do tempo registrado em tópicos de alto impacto e quantas lacunas foram trabalhadas. Melhora ou estabilidade só são exibidas quando há resultado posterior comparável; sem essa medição, a lacuna aparece como pendente de avaliação.

## Modo demonstração

O botão **Explorar demonstração** abre uma prévia; após a confirmação, a Demo começa na Visão geral e no topo. O cenário fictício fica em `sessionStorage`, separado dos dados reais. Ao reiniciar, a Demo restaura apenas esse cenário; ao sair, remove a sessão fictícia e volta à Visão geral, sem alterar os dados reais em `localStorage`.

O tour destaca o título do plano de hoje e orienta fechar a sobreposição antes de experimentar **Iniciar**. Durante o modo foco, um aviso identifica os dados fictícios; ele permanece oculto no modo real. Consulte o [cenário da demonstração](docs/DEMO-SCENARIO.md) e seus [testes de jornada](tests/e2e/demo.spec.js).

## Atalhos

- `Ctrl+K` ou `Cmd+K`: abrir a busca global.
- `Ctrl+Shift+1` a `Ctrl+Shift+8` ou `Cmd+Shift+1` a `Cmd+Shift+8`: alternar entre as oito áreas, na ordem do dia: Visão geral, Hoje, Agenda, Questões & Simulados, Desempenho, Disciplinas, Planejamento e Instruções (que fica no menu de Preferências e no "Mais" do celular).
- `Esc`: fechar busca, menu ou modal ativo.

A aba **Instruções** atua como Central de Ajuda interativa: carregada sob demanda (`help.bundle.js`), organiza os artigos em sete categorias com estimativa de tempo de leitura (`⏱ X min`) e nível pedagógico (`Iniciante`, `Estratégico`, `Avançado`). Oferece busca instantânea com suporte a chips de atalhos rápidos (`#revisão`, `#prontidão`, `#planejamento`, etc.), links diretos compartilháveis por hash (`#instrucoes?topic=<id>`), micro-simuladores visuais interativos (Curva de Ebbinghaus e Força da Evidência/Lei dos Grandes Números) e widget local de utilidade da explicação.

O histórico do **Foco Estratégico** mostra uma linha simples para comparar períodos completos do mesmo concurso. A lista logo abaixo mantém datas, percentuais e minutos explícitos; o gráfico é apenas um apoio visual.

## Estado do roadmap

Os pacotes 3.2 a 3.7, a fase de inteligência histórica e a consolidação pós-3.0 estão entregues: primeiro uso guiado, importadores modulares, qualidade e revisão das provas, auditoria de impacto, matriz Prova × Você, validação com 16 provas, PDF estratégico, fechamento semanal, histórico do foco e conquistas ligadas ao aprendizado. A fase seguinte reuniu análises na aba Desempenho, consolidou sinais no Diagnóstico e ligou a próxima ação à prévia do planejamento, à execução e ao fechamento. A massa de teste e as decisões da calibração V4 estão em [Validação da inteligência da prova](docs/arquivo/EXAM-INTELLIGENCE-VALIDATION.md); o [ciclo estratégico](docs/STRATEGIC-CYCLE.md) registra as condições de comparação e o gate final.

A modernização estrutural para TypeScript (`strict: true`), Preact 11 (`.tsx`) e Tailwind CSS v4 foi concluída (Ondas M1 e M2), assim como a integração de WebDAV E2EE e Mini-timer PiP.

O histórico de evolução e entregas do Extrato de Estudos foi consolidado em [Planos Concluídos](docs/PLANOS-CONCLUIDOS.md) e mapeado em [O que falta implementar](docs/O-QUE-FALTA-IMPLEMENTAR.md), com todas as fases anteriores 100% concluídas, testadas e integradas:

1. **Fase 1 — Decisão Rápida, UX & Primeiro Uso (Concluída):** Card de Próxima Ação com 6 perguntas contratuais, Bookmarks de Ponto de Parada (PDF/vídeo/lei seca) em Preact e Onboarding 2.0 com Missão do 1º Dia ([PLANOS-CONCLUIDOS.md](docs/PLANOS-CONCLUIDOS.md#2-plano-de-primeiro-uso-guiado-onboarding-20--ativação)).
2. **Fase 2 — Inteligência Preditiva & Reta Final (Concluída):** Simulador "E se?" (_What-If Simulator_) em memória, política de Modo Reta Final (< 15 dias) e detecção de Falsa Consolidação (ilusão de competência).
3. **Fase 3 — Hub Completo de Estudos & Flexibilidade (Concluída):** Edital Verticalizado interativo com parser de PDF, Ciclo de Estudos em fila rotativa circular e análise cronobiológica de energia e foco.
4. **Fase 4 & Melhorias Pós-Fase 4 (Concluídas):**
   - **Caderno de Erros Integrado:** Flashcards com repetição espaçada SM-2 adaptada ([CADERNO-ERROS-SM2-CONTRATO.md](docs/CADERNO-ERROS-SM2-CONTRATO.md)), persistência protegida de `errorFlashcards`, rascunhos automáticos de questões erradas e avisos dedicados na Agenda e em Hoje (`ErrorNotebookDueNotice.tsx`).
   - **Acessibilidade e Leitores de Tela:** Focus traps em modais e tour, retorno de foco via `Escape`, anúncios `aria-live` em cronômetro e cards, e roteiro formal de testes manuais em [ROTEIRO-AUDITORIA-NVDA.md](docs/ROTEIRO-AUDITORIA-NVDA.md).
   - **Onboarding 2.0 Refinado:** Feedback visual ativo nos atalhos, nivelamento em lote no Wizard, diagnóstico pedagógico de viabilidade do plano (`calculatePlanFeasibility`) e CTA "Iniciar 1ª atividade" com disparo direto da matéria no plano diário.
   - **Arquitetura Modular:** `error-notebook-controller.ts` isolado sem inflar o `app.ts` e base preparatória SaaS documentada ([PLANO-TRANSFORMACAO-SAAS.md](docs/PLANO-TRANSFORMACAO-SAAS.md)).
5. **Central de Ajuda & Instruções 2.0 (Concluída):**
   - **Arquitetura Reativa & Code-Splitting:** Módulo Preact isolado em `help.bundle.js` (~80 KB) carregado sob demanda via `loadHelpBundle()`, aliviando o carregamento inicial e disponível offline (PWA).
   - **Didática Interativa:** Simulador interativo da Curva de Ebbinghaus (`EbbinghausSimulator.tsx`), simulador de amostragem e força da evidência com intervalos de confiança de 95% (`EvidenceConfidenceSimulator.tsx`) e widget de avaliação local de utilidade (`HelpFeedbackWidget.tsx`).
   - **Novos Guias & Navegabilidade:** Inclusão de guias do PiP Timer, Caderno de Erros e Simulador What-If, com metadados de tempo de leitura/nível (`topic-metadata.ts`), cópia de atalho direto para clipboard e conformidade rigorosa WCAG AA em modo claro e escuro.
   - **Qualidade & Homologação:** 990 testes unitários no Node passando em ~38s e 100% verde em todos os 7 jobs do GitHub Actions.
6. **Auditoria Visual, UX/UI & Acessibilidade (Concluída):**
   - **Contraste & Identidade:** Token semântico `--border-control` (> 3:1 WCAG AA), normalização de raios `var(--radius: 2px)`, e utilitário `formatDelta()` com sinal de menos tipográfico `−` (U+2212) e positivo explícito.
   - **Ergonomia & Pilha Sticky:** Eliminação do vão de 12px da barra fixa, alinhamento fluido de cabeçalho e colapso seletivo de matérias secundárias na demo (queda de 65.600px para 4.500px na altura mobile).
   - **Gerenciamento de Dados Modular:** Bloco de backup e zona de perigo desacoplado e migrado para modal flutuante (originalmente `#dataManagementOverlay`, migrado na Onda 4 para `DataManagementModal.tsx`), com acesso discreto pelo rodapé (`#openDataManagementBtn`) e CTA da demonstração preservado.
   - **Design System & Tipografia:** Escala tipográfica formal com piso universal de 12px (`--text-micro: .75rem`), biblioteca de primitivas de ícones SVG nativos leves (`src/ui/primitives/icon.tsx`) e 992 testes unitários 100% verdes em ~31s.
7. **Modularização Integral do `src/app.ts` em 10 Fases (Concluída):**
   - **Pure Composition Root:** Redução do `src/app.ts` de **10.921 linhas** (473 funções) para **146 linhas (-98,7%)**, cumprindo integralmente a diretriz de zero regras de negócio no ponto de entrada ([PLANO-MODULARIZACAO-APP.md](docs/arquivo/PLANO-MODULARIZACAO-APP.md)).
   - **Arquitetura em Camadas Estritas:** Extração completa de motores de domínio (`src/domain/`), serviços e fachadas de aplicação (`src/application/`), controladores de abas/modais (`src/ui/tabs/`, `src/features/`) e composição de bootstrap (`src/bootstrap/`).
   - **Homologação Completa:** 1.154 testes unitários no Node rodando em ~43s (UTC e `America/Sao_Paulo`) e 100% de aprovação na suíte Full + Visual Windows do GitHub Actions.
8. **Modernização Visual, Cockpit Panorâmico & Experiência de Dados (Concluída):**
   - **Cockpit Panorâmico em 3 Camadas Temáticas:** Visão Geral reorganizada em Camada 1: Operação do Dia (8+4 colunas com Próxima Ação e Coluna de Suporte com Meta Diária, Carga de Revisões e Mini-Heatmap de Consistência 28d), Camada 2: Rendimento & Edital (6+6 colunas com Saúde do Edital e Gráfico de Tendência de Acertos & Simulados com simetria vertical estrita de 476px), e Camada 3: Decisão Pedagógica (Balanço de Alocação de Tempo vs Peso com divulgação progressiva de 5 itens e Duo Grids de Disciplinas e Tópicos Críticos).
   - **Novos Motores e Componentes Analíticos:** Gráfico SVG responsivo de tendência móvel de 8 semanas (`PerformanceTrendCard.tsx` + `build-performance-trend-view-model.ts`), Detector de Platô de Desempenho (`PlateauDetectorCard.tsx` + `plateau-detector.ts`) na aba Questões & Simulados, e Eficiência Cronobiológica por Turno (`ShiftEnergyCard.tsx`) na aba Desempenho.
   - **Realocação Funcional de Grids e Modal de Primeiro Acesso:** Grid de Questões (`#kpiGrid`) realocado cirurgicamente para Questões & Simulados, Grid de Tópicos (`#quickStats`) para Disciplinas, e onboarding inicial transformado em modal acessível (`FirstAccessModal.tsx`) com detecção automática de automação e isolamento em testes E2E.
   - **Qualidade e Governança:** ESLint 9 Flat Config (`eslint.config.js`), 1.276 testes unitários no Node rodando em ~51s e validação estrita de tipos com zero erros.
9. **Modernização Visual High-End: Gráficos Semânticos, Command Palette & Activity Heatmap EasyUI (Concluída):**
   - **Gráficos Semânticos Responsivos por Disciplina:** Nova suíte de gráficos vetoriais nativos em Preact/SVG cobrindo Desempenho (`StackedColumnChart`, `DonutChart`, `MultiLineChart`, `PedagogicalMatrixChart`), Planejamento (`GroupedBarChart`, `PlanImpactAlignment`, `AllocationBar`, `PhaseRoadmapTimeline`) e Questões/Simulados (`WeeklyTrendChart`, `ErrorParetoChart`, `SimulationTrendChart`, `SimulationBreakdownBarChart`), alinhados às cores oficiais dos editais (`--subject-1` a `--subject-8`).
   - **Command Palette Global (`Ctrl+K`):** Busca global modernizada no estilo Raycast/Prestige UI/shadcn, com diálogo modal flutuante centralizado, backdrop blur, agrupamento semântico (`Ações`, `Navegação`, `Tópicos`), ícones Lucide e navegação estrita por teclado (`↑↓`, `Enter`, `Esc`).
   - **Activity Heatmap EasyUI (Dual Modes):** Mapa de consistência e hábitos no padrão EasyUI com comutação instantânea entre **Calendário Contínuo** (estilo GitHub com 5 níveis de intensidade e micro-interações de elevação) e **Horários do Dia (24h)** (matriz 7x24 para hábitos de estudo e cards inteligentes com horário de maior foco, dia mais produtivo e tempo total mapeado).
   - **Micro-Transições nos Gráficos (Padrão Amicro Nativo):** Curvas de física spring (`cubic-bezier(0.16, 1, 0.3, 1)`), elevação suave de cards com iluminação sutil de borda (`.chart-card-interactive`), barras e pontos SVG com resposta tátil (`.chart-bar-interactive`, `.chart-point-interactive`), arcos dinâmicos e suporte rigoroso a `prefers-reduced-motion`.
   - **Homologação:** 1.327 testes unitários no Node rodando em ~62s, 0 erros no TypeScript e conformidade WCAG AA.
10. **Transição Comercial Local-First SaaS, Deploy Fechado & Landing Page de Vendas (Concluída):**

- **Licença Proprietária & Empacotamento Fechado (`npm run build:prod`):** Licença alterada para Todos os Direitos Reservados ([LICENSE](LICENSE)) e pipeline `scripts/build-prod.mjs` gerando diretório `dist/` minificado com zero arquivos `.ts`/`.tsx` expostos, configurado para Cloudflare (`wrangler.jsonc`, `.node-version`, `_headers`).
- **Landing Page de Vendas ("O Extrato Bancário da Aprovação") & Auditoria Impeccable Design:** Componente Preact `SalesLandingPage.tsx` e rota `/landing.html` (`?landing=1`) com simulador interativo de extrato (`Semana 01` vs. `Semana 14`) integrado às primitivas SVG reais (`RingGauge` com `.balance-ring` e cor dinâmica âmbar/sálvia conforme a meta, `Sparkline` por disciplina e amostras cromáticas `--subject-1..4`), textura vertical de 40px no cabeçalho musgo, barra de ação fixa inferior na zona do polegar no mobile (`min-h-[44px]`), comparativo Planilha vs. Extrato Auditável, especificação dos 4 motores, seletor de planos Free/Pro com faixa superior sálvia de 3px (`border-t-[3px] border-t-accent`) e FAQ acessível.
- **Planos Free/Pro, Autenticação e Checkout PIX (AbacatePay):** Regras calibradas em `entitlements.ts` (Free: 8 disciplinas, 1 concurso, 30 flashcards; Pro: R$ 14,90/mês no anual ou R$ 19,90/mês no mensal via PIX), `PaywallModal.tsx` e `AuthAccountModal.tsx` com recuperação de erros acionável e contraste WCAG AA/AAA nos temas claro e escuro, `saas-auth-service.ts` e backend em `supabase/` (PostgreSQL RLS + Edge Functions `state-sync`, `abacatepay-checkout` e `abacatepay-webhook`).
- **Homologação:** 1.332 testes unitários no Node aprovados em `UTC` e `America/Sao_Paulo` e zero violações no detector de design (`impeccable detect`).

11. **Migração para Lucide Icons (`1.5px`) e Primitivos UI Compostos — Ondas 1 a 4 (Concluída):**

- **Iconografia Lucide `1.5px`:** Substituição integral do conjunto anterior de ícones por **Lucide Icons (`1.5px`)** via `lucide-static` e [`scripts/generate-lucide-icons.mjs`](scripts/generate-lucide-icons.mjs), padronizando `<Icon />` e `renderIconSvg(...)` com zero emojis Unicode.
- **Primitivos Compostos & Cascata CSS `@layer`:** Criação de `Tabs`, `SegmentedControl`, `Popover`, `DropdownMenu`, `SelectField`, `Combobox`, `BottomSheet`, `Tooltip` e `Toast`/`ToastViewport` em `src/ui/primitives/`, e isolamento de `styles/app.css` em bloco único `@layer legacy` (com `@keyframes` no nível raiz), sem duplicação de regras `.ui-*` ou `.modal-*` mortas frente ao `@layer components` de `styles/tailwind.input.css`.
- **Implantação em 4 Ondas (`src/app.ts` intacto):** Substituição integral dos overlays estáticos de `index.html` pelos componentes declarativos em `src/ui/modals/*.tsx` e `src/ui/components/` (`ToastViewport`, `RemoteSyncModal`, `ConfirmPromptModal`, `MobileMoreMenu`, `ImportActionMenu`, `SubjectCombobox`, `ReviewRatingSheet`, `SessionModalSheet`, `PerformancePageNav`, `PlanningSubtabsNav`, `TodayExecutionModeSwitch`, `CalendarViewSwitch`, `DataManagementModal`, `ExamClassificationModal`, `StructuredImportModal`, `QuestionsImportModal`, `ExamImportModal` e `GuidedOnboardingModal`) operando via Top Layer nativo `<dialog.showModal()>` sem alterações no `src/app.ts`.
- **Homologação:** Gate rápido (`npm run test:fast`) verde em **63 s** com **1.548 testes unitários** aprovados em `UTC` e `America/Sao_Paulo`, `check:syntax` (`1.139` arquivos), `check:types`/`check:types:tests`, `check:bundle` (`app.bundle.js` com `1.788.530` bytes) e auditoria de `403` arquivos de teste em `tests/config/test-tiers.json`.

12. **Refinamento da Aba Planejamento — adapt, distill, harden, clarify, layout e polish (Concluída):**

- **Sub-abas Exclusivas & Hierarquia Plana:** Conversão das cinco sub-abas (`#metasSub-*`) para painéis exclusivos `role="tabpanel"` com `hidden` (`src/ui/planning-subtabs.ts`, `src/ui/remembered-sections.ts`), remoção do botão `#metasCollapseOthersBtn`, achatamento de cards aninhados (`.metas-adjust-panel`, `#metasHistoryIntro`, `.plan-execution-next-step`) e supressão do histórico de execução vazio.
- **Metas Unificadas, Lote & Reta Final:** Unificação de metas de acerto (%) e meta semanal de questões em `#subjectTargetEditor` (comparativo meta global × soma por disciplina, barra de rascunho pendente com `Salvar alterações`/`Descartar`, envio por `Enter` e exclusão com Desfazer via `runUndoable`), edição em lote na prova (`.exam-subject-bulk`), definição inline de data da prova quando ausente (`#examUndatedDateInput`), badges da matriz em português e acesso direto `Simular "E se?"` em `study-plan-builder-controller.ts`.
- **Paginação, Persistência Silenciosa & Mobile:** `Evolução das prioridades` paginada em 12 tópicos por página com observações sob demanda; `scheduleSave({ silent: true })` em `app-state-store.ts` para reconciliações sem falso `#saveIndicator`; e tabelas empilhadas via `data-label` abaixo de 640 px com alvos de 44 px (`styles/app.css`).
- **Homologação (`src/app.ts` intacto):** `npm run build` (`app.bundle.js` com `1.810.755` bytes) e `npm run test:fast` aprovados em **54,51 s** com **1.560 testes unitários** em `UTC` e `America/Sao_Paulo` (`1.146` arquivos de sintaxe e `404` arquivos de teste auditados).

13. **Evolução da Agenda de Preparação — Schema v32, Visão Semana, Drag-and-Drop e Integração com Hoje (Concluída):**

- **Schema & Migração Determinística (`v31 → v32`):** Extensão de `CalendarItem` em `src/core/types.ts` com `kind` (`task`, `mock_exam`, `essay`, `event`, `manual_review`), `title`, `startTime`/`endTime` (`HH:mm`), `estimatedMinutes`, `recurrence` (`none`, `weekly`, `biweekly`, `monthly`), `location`, `externalUrl` e `linkedSimulationId`, preservando itens legados em `migrateV31toV32`.
- **Domínio Puro & Projeção Unificada (`src/domain/calendar/`):** Ordenação cronológica, cálculo de carga diária vs. disponibilidade (`getAvailableMinutesForDate`), detecção de conflitos de horário, proteção de eventos oficiais contra atraso artificial (`isCalendarItemOverdue`), expansão de recorrências em memória e exportação RFC 5545 em `calendar-ics.ts`.
- **UI Declarativa Preact 11, Hierarquia & Integração com Hoje:** Reordenação da aba Agenda com **Calendário de preparação** no topo (`Mês · Semana · Lista`), seguido de **Status das revisões e tarefas** e **Revisões espaçadas**; novos componentes `CalendarActivityModal.tsx`, `CalendarDayDrawer.tsx` e `CalendarWeekView.tsx`, tabela `CalendarTable.tsx` declarativa em JSX, filtros enxutos (`Mais filtros` + `Limpar filtros`), grade mensal interativa com clique no dia e reagendamento por arrastar e soltar (`runUndoable`), atalhos para cronômetro, resultado de simulado e mover atrasadas para hoje, sincronizados com `#hojeTarefasHoje` sem gerar horas fictícias.
- **Homologação:** Detector `impeccable detect` com **0 achados**, `npm run test:fast` aprovado em **58,42 s** com **1.801 testes unitários** em `UTC` e `America/Sao_Paulo` (`438` arquivos de teste auditados) e jornada E2E `tests/e2e/agenda-evolution.spec.js` aprovada (`17,8 s`).

14. **Continuidade Agenda → Hoje, Sobrecarga Proativa, Jornada de Simulados/Redações (Schema v35) e Ficha do Tópico (Concluída):**

- **Fonte Única de Verdade e Fechamento do Ciclo de Simulados:** Seletores puros `selectTodayPendingNonSimulationItems` e `selectPlannedSimulationsForTodayView` em `calendar-projection.ts` eliminando duplicação de simulados entre `#hojeTarefasHoje` e `#hojeSimuladosPlanejados`; reutilização de `linkedSimulationId` em `onRegisterSimulationResult`, conclusão automática do compromisso na Agenda ao salvar resultado (`total > 0`) e abertura direta do diagnóstico `SimulatedRemediationModal`.
- **Ações Contextuais, Hierarquia de Hoje e Sobrecarga Proativa:** Botão direto _Registrar resultado_ em simulados planejados na aba Hoje, _Ver detalhes_ para eventos e _Iniciar_ para redações; priorização visual de _Agenda e revisões_ na barra lateral de Hoje; e prévia em memória `computeDraftOverloadPreview` exibindo alerta não bloqueante no `CalendarActivityModal.tsx` quando a carga excede a disponibilidade do dia.
- **Redação Especializada (`v34 → v35`), Evolução & Ficha Inteligente do Tópico:** Campos dedicados para redações (`essayTheme`, `essayScore`, `essayMaxScore`, `essayStatus`) com migração sequencial `migrateV34toV35` em `src/state/migrations.ts`, painel `EssayEvolutionCard.tsx` com média normalizada e histórico independente da conclusão da tarefa, e modal unificado `TopicIntelligenceModal.tsx` conectado ao Edital Verticalizado com ponto de parada, última sessão, erros e próximo passo.
- **Homologação:** `npm run test:fast` aprovado em **96,44 s** com **1.843 testes unitários** em `UTC` e `America/Sao_Paulo` (`443` arquivos auditados) e suíte E2E de 3 perfis (Iniciante, Analítico e Experiente) em `tests/e2e/agenda-evolution.spec.js` aprovada (`3/3` em `28,8 s`).

15. **Leitura de concurseiro: ação única, faixa projetada, Cebraspe e incidência sem arquivo (Concluída):**

- **Próxima ação única:** sugestão do diagnóstico fora do Plano de hoje perde o medidor e o botão "Seguir plano de hoje"; o texto diz qual atividade do plano continua sendo a próxima ([contrato](docs/DECISION-EXPERIENCE-CONTRACT.md)).
- **Faixa projetada em A prova hoje:** baixa–alta da projeção calibrada, posição em relação ao corte ou à meta, confiança e acerto em questões de 30 dias (`build-exam-today-signals.ts`, `exam-today-renderer.ts`).
- **Questões em branco (certo/errado):** campo `blank` em `QuestionRecord`, `questionErrorCount` e `normalizeQuestionBlank` em `error-categories.ts`, nota líquida `2·acertos − resolvidas + brancos` e seção _arriscar ou deixar em branco_ em `ExamFitCard.tsx`.
- **Alertas agregados:** disciplinas paradas viram o alerta `subjects-neglected`, da maior para a menor carga na prova (`alerts.ts`).
- **Contar uma prova:** `buildExamCountImport` em `import-exam-json.ts` e `exam-count-controller.ts` reaproveitam a gravação do import em JSON; recontar a mesma prova substitui a contagem.
- **Homologação:** 1.940 testes unitários, `check:types` e E2E das áreas afetadas aprovados.

As versões atuais são **Exam Intelligence V1**, **Priority Engine V5**, **Adaptive Planning V4** e **Weekly Close 2.2.0**. Registros históricos preservam as versões conhecidas no momento da decisão; valores de versões ausentes em dados antigos não são inventados retroativamente. A comparação do foco estratégico usa fechamentos salvos sem sobreposição, com dados completos e do mesmo concurso ativo; fechamentos antigos sem esse escopo não entram na comparação.

## Licença

Software proprietário — Todos os direitos reservados. Consulte [LICENSE](LICENSE).
Veja também a [jornada do produto](docs/arquivo/product-journey.md), com cenários e medidas de referência para o primeiro uso e semanas irregulares.

## Fluxos entregues

- Primeiro uso guiado com importação de edital e encaminhamento para **Hoje**.
- Execução por **Agenda** ou **Sequência flexível**, usando as mesmas atividades.
- Recuperação de atrasos com confirmação, desfazer e declaração de excedente.
- Recomendações com ação direta, vínculo à sessão, resultado posterior e motivo opcional ao trocar.
- Fechamento semanal com diagnóstico e até três prioridades estimadas.
- Sustentabilidade do planejamento com semanas comparáveis, prioridades congeladas e prévia de revisão de capacidade. Veja o [contrato e a validação](docs/PLANNING-SUSTAINABILITY.md).
- Registro de sessão enxuto, com detalhes adicionais recolhidos.

Para validar a área alterada, use `npm run test:affected -- --dry-run` antes da execução. O [mapa de impacto e as métricas](docs/TEST-IMPACT-SELECTION.md) explicam o fallback Full e a política está em [AGENTS.md](AGENTS.md). Para gerar e importar um histórico realista de 6+ meses para testes analíticos e visuais, execute `npm run seed:6m` e consulte [a documentação do seed de 6 meses](docs/SEED-6-MESES.md).

O [contrato da experiência de decisão](docs/DECISION-EXPERIENCE-CONTRACT.md) explica como as superfícies compartilham evidências e preservam o controle do usuário. O [fechamento do ciclo](docs/arquivo/DECISION-EXPERIENCE-CLOSURE.md) registra validações e limitações.
