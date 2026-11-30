# Várias provas-alvo com equilíbrio automático — design

Data: 30/11/2026 · Status: implementado em 30/11/2026

## Intenção

Quem estuda para uma carreira faz várias provas no mesmo ano (TRT, TRF e TJ; Receita, ISS e ICMS). Boa parte do conteúdo é comum, e cada prova tem data, banca, pesos e nota de corte próprios. Hoje o Extrato guarda uma prova só (`state.examBlueprint`). O recorte por concurso (`examTags` nos tópicos e `activeExamTags`) existe, mas só para as tags fixas de BB e Caixa (`src/domain/exams/exam-constants.ts`), e todas compartilham a mesma data, os mesmos pesos e o mesmo corte.

A autora quer que **o app equilibre as provas sozinho**: o estudante cadastra as provas, e o plano e a Próxima ação passam a considerar todas, sem que ele precise alternar entre elas.

## Decisões da autora

1. O app equilibra as provas automaticamente. O estudante não alterna a prova para mudar o plano.
2. O equilíbrio usa **data, pontos em jogo e peso de interesse**. O interesse tem três níveis fixos: **Principal**, **Normal** (padrão) e **Treino**.
3. A construção segue o **caminho híbrido (C)**, descrito em Abordagens.
4. Uma prova **Principal ou Normal** a 15 dias ou menos assume o foco e coloca o plano em reta final. Uma prova de **Treino** nunca faz isso.

## Objetivos

- Cadastrar, editar e arquivar várias provas. Cada uma tem nome, data (ou pré-edital), banca, pesos por disciplina, nota de corte, blocos eliminatórios, discursiva, duração, tipo de pontuação, interesse e registro pós-prova.
- A prioridade dos tópicos, o plano semanal, a Próxima ação, a triagem do edital e as revisões consideram todas as provas ativas ao mesmo tempo.
- Conteúdo comum a várias provas soma importância. Conteúdo exclusivo de uma prova pesa conforme a data e o interesse dela.
- O que só faz sentido para uma prova (prontidão, faixa projetada, corte, blocos, discursiva, simulados, reta final, protocolo da semana e pós-prova) é calculado para a **prova em foco**, que é uma prova real e não uma mistura.
- A explicação da prioridade diz de onde veio o peso: "vale 80 na prova A (em 3 semanas) e 40 na prova B".

## Fora do escopo

- Plano separado por prova.
- Painel comparando provas lado a lado (pode vir depois).
- Prontidão ou nota "geral" que misture provas.
- Descoberta de concursos ou calendário público de provas.
- Mudanças no SaaS, no catálogo em nuvem ou no módulo de mentoria além do necessário para importar um edital como nova prova.

## Anti-objetivos (falharia mesmo funcionando)

- Uma prova de Treino próxima tomar o plano inteiro de uma prova Principal mais distante.
- Média de notas de corte, blocos ou discursiva de provas diferentes.
- Perder ou reinterpretar histórico: sessões, questões, simulados, fechamentos congelados e snapshots de prioridade continuam como foram registrados.
- Mudar um plano semanal já confirmado sem prévia. Isso fere o princípio "o estudante decide".
- Exigir que quem tem uma prova só aprenda algo novo. Com uma prova, o app deve se comportar como hoje.

## Restrições

- TypeScript strict, componentes Preact, camadas `domain` → `application` → `ui` como estão.
- Migração de schema v37 → v38 em `src/state/migrations.ts`, também aplicada a backups JSON e à sincronização WebDAV.
- CI em UTC e America/Sao_Paulo: datas civis, não instantes.
- Regras de produto: prévia antes de salvar, histórico congelado não é recalculado, evidência insuficiente é declarada.
- Nunca editar bundles nem o service worker à mão.

## Abordagens consideradas

|       | Abordagem                                                                             | Custo     | Problema                                                                     |
| ----- | ------------------------------------------------------------------------------------- | --------- | ---------------------------------------------------------------------------- |
| A     | Lista de provas e um blueprint "mesclado" montado na hora para os consumidores atuais | Baixo     | Mistura corte, blocos e discursiva de provas diferentes: números sem sentido |
| B     | Todos os 54 consumidores de `examBlueprint` passam a receber qual prova analisam      | Alto      | Mexe em 54 arquivos e seus testes; risco de regressão alto num app estável   |
| **C** | **Lista de provas; só o fator `examImpact` usa todas; o resto usa a prova em foco**   | **Médio** | Exige separar consumidores "do plano" e "da prova" com clareza               |

**Escolhida: C.** Entrega o equilíbrio onde ele importa (o que estudar) sem inventar números onde misturar provas não faz sentido, e mantém a mudança contida.

## Design

### Modelo de dados (schema v38)

- Novo `state.examProfiles: ExamProfile[]`. `ExamProfile` tem todos os campos atuais de `ExamBlueprint`, exceto `activeExamTags`, mais:
  - `id: string`: o mesmo valor usado em `topic.examTags` e `simulation.examTags`.
  - `name: string`.
  - `interest: 'principal' | 'normal' | 'treino'` (padrão `'normal'`).
  - `status: 'ativa' | 'realizada' | 'arquivada'`.
  - `allContent?: boolean`: a prova vale para todo o conteúdo, sem recorte por tag (veja Migração).
- Nova preferência `state.examFocusOverride: string | null` (`null` = automática). Ela só muda qual prova os painéis "da prova" mostram. **Não muda o plano.**
- `state.examBlueprint` continua existindo e continua gravado, como **cópia da prova em foco**. Os consumidores atuais o leem e escrevem nele como hoje, e o validador de backup (`src/storage/backup-validator.ts:496-506`) continua satisfeito. _Decisão minha, depois da revisão:_ compartilhar a mesma referência não sobrevive ao código atual, que recria o blueprint em `ensure-state-defaults.ts:118`, no import (`wire-import-controllers.ts:166`), na demo e no importador de edital.
- **Sincronização num ponto só:** a função `syncExamProfiles(state)` copia `examBlueprint` para o perfil em foco (as edições feitas no blueprint prevalecem), recalcula o foco e, se o foco mudou, recria `examBlueprint` a partir do novo perfil. Ela roda em `ensureStateDefaults`, depois de qualquer import ou carga de demo, e antes de cada gravação. Cada um dos pontos que recriam o blueprint ganha um teste.
- `examBlueprint.activeExamTags` da prova em foco passa a ser `[foco.id]`, ou `[]` se ela tiver `allContent`. O filtro de tags permitidas em `normalizeExamBlueprint` (`src/state/strategic.ts`, hoje só BB/Caixa) passa a aceitar os `id`s dos perfis existentes.
- `state.examDate` (a segunda cópia da data, usada em cerca de 58 lugares) continua sincronizada com `examBlueprint.examDate`, ou seja, com a data da prova em foco.
- Novos snapshots de prontidão, de prioridade e os fechamentos semanais passam a gravar `examProfileId`. Os antigos não têm esse campo e são exibidos como da primeira prova.

### Pertinência do tópico a uma prova

- Um tópico pertence à prova P se `topic.examTags` inclui `P.id`, ou se P tem `allContent`.
- Tópico sem tags (conteúdo pessoal) pertence a **todas** as provas ativas, como hoje (`isTopicInExamScope`).
- Os pesos por disciplina vêm de `P.subjects` (chave `subjectId`). Como Português existe uma vez e aparece em várias provas, cada prova dá o seu peso.

### Equilíbrio: o fator `examImpact` combinado

Para cada prova ativa P (status `ativa`, data não passada ou pré-edital):

- `impacto_P(tópico)` (0–100): o cálculo atual (`buildTopicExamProfile` + `resolveValidatedExamImpact`) feito com a configuração da disciplina em `P.subjects`, o recorte `[P.id]` e a incidência histórica da banca de P. É zero se o tópico não pertence a P.
- `urgência_P`, pelos dias até a prova:
  - ≤ 15 dias: 1,0
  - mais de 15 dias: `1 / (1 + (dias − 15) / 90)` (≈0,75 em 45 dias, ≈0,5 em 105 dias, ≈0,3 em 225 dias)
  - pré-edital (sem data): 0,25
- `interesse_P`: Principal 1,0 · Normal 0,7 · Treino 0,4.
- `w_P = urgência_P × interesse_P`.

**Impacto combinado** = `Σ_P (w_P × impacto_P) / Σ_P w_P`, somando em todas as provas ativas (não só nas que contêm o tópico).

- Tópico que **não pertence** a P: `impacto_P = 0` e P entra no denominador. É isso que faz o conteúdo exclusivo de uma prova pesar só pela fatia dela.
- Tópico que pertence a P, mas para o qual a cadeia atual (`resolveTopicExamImpact`) não acha nenhum dado (fonte `missing`, por exemplo uma disciplina fora de `P.subjects`): P **sai do numerador e do denominador** desse tópico. _Decisão minha:_ falta de dado não é peso zero. Assim um tópico pessoal não perde prioridade só porque se cadastrou uma segunda prova sem configurar a disciplina dele. Se nenhuma prova tiver dado, o fator fica nulo, como hoje.

Consequências: um tópico máximo em todas as provas vale 100. Um tópico exclusivo de uma prova vale proporcionalmente à fatia de peso dela. Com uma prova só, o resultado é idêntico ao de hoje. As constantes (90 dias, 0,25, níveis de interesse) ficam num único arquivo de política, com teste. _Decisão minha nos valores:_ um Treino a 10 dias (w = 0,4) ainda perde para uma Principal a 30 dias (w ≈ 0,86), o que atende ao anti-objetivo.

O resultado entra em `PRIORITY_WEIGHTS.examImpact` sem mudar os outros fatores. Sobe `PRIORITY_ALGORITHM_VERSION` para 6. Os snapshots antigos mantêm a versão 5.

Explicação: a razão "alto impacto configurado na prova" passa a citar as provas que mais contribuem, com o nome, o valor e a distância ("vale 80 no TRT-2, em 3 semanas, e 40 no TRF-3"). O detalhe por prova vai no disclosure de evidência, com no máximo 3 provas.

### Prova em foco (automática)

- **Regra de reta final primeiro (decisão da autora):** se alguma prova **Principal ou Normal** estiver a 15 dias ou menos, ela é o foco. Se houver mais de uma, vale a mais próxima. Prova de **Treino nunca** assume o foco por proximidade.
- Fora disso, o foco é a prova ativa com maior `w_P`. Em empate, vale a data mais próxima.
- `examFocusOverride` válido muda só o que os painéis da prova mostram. Ele não tira a reta final do plano.
- Recalculado por `syncExamProfiles`. Trocar o foco passa por `setActiveExamTags`, que limpa os derivados (`diagnosis`, `forecast`, `weeklyFocus`, `readiness`, `masteryMatrix`, `pdfPreview`). Os caches de candidatos e de impacto combinado também precisam ser invalidados quando qualquer prova muda (data, interesse, pesos, status), e não só na troca de foco. Isso limpa derivados, nunca os itens do plano já confirmado.
- O horizonte do plano (semanas restantes, ritmo, pré-edital) usa a data da prova em foco, via `state.examDate`.
- Sem nenhuma prova ativa: comportamento atual do app sem prova configurada.

### Quem usa o quê

| Usa todas as provas (recorte = união das provas ativas)     | Usa a prova em foco                                                |
| ----------------------------------------------------------- | ------------------------------------------------------------------ |
| Candidatos de estudo e Próxima ação                         | Prontidão e histórico de prontidão                                 |
| Plano semanal e diário, Ciclo de Estudos                    | "A prova hoje", faixa projetada, corte                             |
| Triagem do edital                                           | Blocos eliminatórios, mínimo por disciplina, discursiva            |
| Revisões espaçadas e Caderno de Erros (manutenção de todas) | Simulados e Autópsia (de cada simulado, pela prova dele)           |
| Saúde do Edital por pontos em jogo (com impacto combinado)  | Reta final, protocolo da semana, pós-prova                         |
| Agenda                                                      | Relatório PDF (cabeçalho com a prova em foco e a lista das demais) |

O construtor deve mapear cada um dos 54 consumidores numa das duas colunas. O critério é: **decide o que estudar → todas; mede se passa nesta prova → foco**.

### Reta final

- Quando uma prova Principal ou Normal está a 15 dias ou menos, ela assume o foco (veja acima) e a política atual de reta final vale para o plano inteiro (mix 15/50/35), porque o estudante está de fato na semana dessa prova. O horizonte do plano passa a ser a data dela.
- Uma prova de Treino próxima não dispara reta final: só a urgência dela sobe no impacto combinado.
- As outras provas não somem: o peso delas continua no impacto combinado (pequeno, pela urgência), e as revisões espaçadas de todos os tópicos seguem rodando. Essa é a "manutenção mínima"; não há cota fixa.

### Ciclo de vida da prova

- Quando a data passa, a prova vira `realizada`: sai do equilíbrio, mantém pós-prova, simulados e histórico, e o foco passa para a próxima.
- `arquivada` tira a prova da lista principal sem apagar nada.
- Excluir uma prova pede confirmação, remove o perfil e **não** apaga tópicos, sessões, questões nem simulados. As `examTags` órfãs são ignoradas.

### Interface (mínimo)

- **Planejamento › Prova** vira **Minhas provas**: uma lista (nome, data/contagem, interesse, status) com Adicionar, Editar, Arquivar. Editar abre o editor atual de prova com aquela prova carregada.
- Adicionar uma prova pelo catálogo ou por um starter pack cria um perfil com o `id` do catálogo. A criação manual gera um `id` novo, e o estudante marca na própria tela quais disciplinas e tópicos caem nela (o fluxo de seleção do importador de edital já faz isso).
- Cabeçalho e "A prova hoje" mostram a prova em foco com o selo "+N provas". O seletor de visualização (Automática / cada prova) grava `examFocusOverride`.
- Mudanças em provas não alteram o plano semanal já confirmado. A nova prioridade vale para as sugestões e para o próximo plano, com o aviso "As prioridades mudaram com a nova prova; o plano desta semana continua como está".
- Com uma prova só, a tela mostra só essa prova e o botão Adicionar. Nada de seletor nem selo.

### Migração v37 → v38

- Para cada tag em `examBlueprint.activeExamTags`, cria-se um perfil com `id = tag`, o nome vindo de `EXAM_TAG_LABELS` e uma cópia dos campos do blueprint atual (data, pesos, corte etc.). O primeiro recebe interesse `principal`, os demais `normal`.
- Sem tags ativas: um perfil `id` novo, nome "Minha prova", interesse `principal` e `allContent: true`. Hoje uma lista vazia significa "todo o conteúdo conta", inclusive os tópicos marcados para BB e Caixa (`exam-scope.ts:9-12`), e o perfil migrado mantém esse comportamento. O estudante pode desligar `allContent` ao editar a prova.
- Fechamentos, snapshots de prontidão e de prioridade não são alterados. Os que não têm prova associada são exibidos como da primeira prova.
- Backups v37 importados passam pela mesma migração.
- Um aparelho ainda em v37 que sincronize pelo WebDAV lê o `examBlueprint` gravado (a prova em foco) e ignora `examProfiles`. Vale a mesma política das outras mudanças de schema; esta funcionalidade não cria nenhuma proteção de versão nova.

### Demonstração

_Decisão minha:_ o modo demonstração passa a ter duas provas (BB Escriturário Principal e Caixa TBN Normal, com datas diferentes), para que o recurso apareça na demo. Os testes visuais afetados devem ser atualizados.

## Testes esperados

- A política de equilíbrio: uma prova só = igual ao algoritmo v5; conteúdo comum soma; Treino próximo não supera Principal a 30 dias; pré-edital; prova passada sai.
- Escolha do foco: automática, empate, override, prova realizada; Normal a 10 dias vence Principal a 30; Treino a 10 dias não vence.
- Migração v37 → v38 com 0, 1 e 2 tags ativas, e para backup JSON.
- Escrita via `examBlueprint` cai no perfil em foco e persiste uma vez só.
- E2E: adicionar uma segunda prova, ver a explicação citando as duas, a prova passar de data e o foco mudar.

## Deixado ao construtor

- O mapeamento exato de cada consumidor de `examBlueprint` na tabela "Quem usa o quê".
- Onde fica o arquivo da política de equilíbrio e como o impacto combinado é passado a `buildStudyCandidates` (hoje ele recebe `blueprint`, `activeExamTags`, `exams` e `examQuestions` de uma prova).
- Os detalhes visuais da lista "Minhas provas", seguindo o DESIGN.md.
- A ordem de entrega em etapas, desde que cada etapa deixe o app funcionando com uma prova só.
