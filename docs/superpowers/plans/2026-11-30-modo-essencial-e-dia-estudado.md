# Modo essencial por evidência e "Estudado no dia": plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No modo essencial, cada análise avançada é liberada pela própria evidência e aparece sozinha. Na Agenda, cada dia mostra o que foi estudado sem pesar o calendário.

**Architecture:** Duas funções puras de domínio são a fonte única de verdade. `evaluateAdvancedUnlocks` decide o que está liberado e `summarizeStudyByDay` agrega o que foi estudado em cada dia. A UI só lê o resultado delas. A decoração dos blocos `data-advanced` (`src/ui/essential-mode.ts`) troca o "Mostrar …" por uma linha de bloqueio. O calendário ganha uma linha por célula e uma seção nova na gaveta do dia, que já existe.

**Tech Stack:** TypeScript strict, Preact, Tailwind v4, esbuild, `node:test`, Playwright.

**Spec:** docs/superpowers/specs/2026-11-30-modo-essencial-e-dia-estudado-design.md

## Global Constraints

- Toda a cópia em pt-BR. Durações sempre com `formatPlanMinutes` (`1 h 20 min`, `2 h`, `48 min`). Na célula do mês, a forma curta é `2h10 · 35q` e, no celular (abaixo de 760px), só `2h10`.
- Sem migração de schema e sem campo novo no estado.
- As 8 abas continuam sempre visíveis. O Modo Analítico mostra tudo, como hoje.
- Uma análise bloqueada ocupa no máximo uma linha: `<Rótulo> · libera com <need> <unidade> (você tem <have>)   Ver mesmo assim`.
- Aviso de liberação: `Nova análise liberada: <Rótulo>`. Para mais de uma no mesmo cálculo, `<N> análises liberadas`.
- Uma vez liberado, o bloco nunca volta a ser bloqueado.
- A preferência `studytrack.essential` continua sendo a única chave do modo.
- A célula do mês: no máximo uma linha a mais, nenhuma cor nova, e `maxEventsPerDay` igual a 2 nos dias com estudo.
- O simulado não entra na soma de questões nem no acerto do dia.
- TypeScript strict, sem `any` explícito novo. Bundles e service worker só via `npm run build`. Teste novo registrado em `tests/config/test-tiers.json`, com o inventário regenerado (`node scripts/audit-test-suite.mjs`).
- Antes de qualquer grep, `graphify query`. Depois de mudar código, `graphify update .`.

## Review Focus

1. A pessoa abre "Ver mesmo assim" e qualquer render seguinte (salvar uma sessão, trocar de aba) não pode esconder o bloco de novo antes de recarregar a página.
2. Quem já usa o app e atualiza para esta versão não pode receber uma rajada de avisos de liberação.
3. A busca (Ctrl+K) e os links diretos para um bloco bloqueado precisam abrir o bloco (`revealAdvanced`) e não parar na linha de bloqueio.
4. A virada do dia em São Paulo: uma sessão às 23h30 conta no dia local, e não no dia seguinte em UTC.
5. A célula a 320px, com 2 atividades e a linha de estudo, não pode estourar nem quebrar a rolagem da grade.

---

### Task 1: Regras de liberação por evidência

**Files:**
- Create: `src/domain/analytics/advanced-unlocks.ts`
- Modify: `src/domain/analytics/experience-density.ts` (só reexporta o que for útil; a regra 30q/14d continua decidindo o padrão)
- Test: `tests/unit/advanced-unlocks.test.js`

**Interfaces:**
- Produces:
  - `type AdvancedKey = 'topicos-erros' | 'mapa-lacunas' | 'banca-ritmo' | 'matriz-edital' | 'retencao' | 'estudo-sessoes' | 'cronobiologia' | 'simulado-resumo' | 'replanejamento-simulado' | 'e-se' | 'retratos' | 'adaptacoes' | 'inteligencia-prova' | 'metas-avancadas' | 'execucao-estrategica'`
  - `ADVANCED_UNLOCK_RULES: Readonly<Record<AdvancedKey, { label: string; metric: UnlockMetric; need: number }>>`
  - `type UnlockMetric = 'questions' | 'questionsWithBlueprint' | 'completedReviews' | 'sessionWeeks' | 'simulations' | 'weeklyCloses' | 'historicalExams'`
  - `UNLOCK_UNIT_LABELS: Record<UnlockMetric, string>`:
    - `questions` e `questionsWithBlueprint`: `questões`
    - `completedReviews`: `revisões concluídas`
    - `sessionWeeks`: `semanas com sessões`
    - `simulations`: `simulados`
    - `weeklyCloses`: `fechamentos semanais`
    - `historicalExams`: `prova histórica registrada`
  - `evaluateAdvancedUnlocks(state: AppState): Record<AdvancedKey, { unlocked: boolean; have: number; need: number; unitLabel: string }>`

Valores (copiados do spec):

| Chave | `need` | Métrica |
|---|---|---|
| `topicos-erros` | 50 | `questions` |
| `mapa-lacunas` | 100 | `questions` |
| `banca-ritmo` | 100 | `questions` |
| `matriz-edital` | 50 | `questionsWithBlueprint` |
| `retencao` | 10 | `completedReviews` |
| `estudo-sessoes` | 4 | `sessionWeeks` |
| `cronobiologia` | 4 | `sessionWeeks` |
| `metas-avancadas` | 4 | `sessionWeeks` |
| `execucao-estrategica` | 4 | `sessionWeeks` |
| `simulado-resumo` | 1 | `simulations` |
| `replanejamento-simulado` | 3 | `simulations` |
| `e-se` | 3 | `simulations` |
| `retratos` | 2 | `weeklyCloses` |
| `adaptacoes` | 2 | `weeklyCloses` |
| `inteligencia-prova` | 1 | `historicalExams` |

Regras das métricas:
- `questions`: soma de `questoes[].resolved`, a mesma conta de `essentialGraduation`.
- `questionsWithBlueprint`: igual a `questions`, mas `have` vale 0 quando `examBlueprint.subjects` está vazio.
- `completedReviews`: total acumulado de revisões espaçadas concluídas. Use a fonte da fila de Revisões do app (`graphify query "revisões concluídas fila de revisão"`).
- `sessionWeeks`: semanas civis locais distintas (`startOfWeek` do projeto) com pelo menos uma `studySessions[].date`.
- `simulations`: `simulados.length`.
- `weeklyCloses`: `weeklyCloseSnapshots.length`.
- `historicalExams`: `exams.length`.

- [ ] **Step 1: Teste que falha.** `tests/unit/advanced-unlocks.test.js`, com `createDefaultState()` e estes casos:
  - Estado vazio: todas as chaves `unlocked === false` e `have === 0`.
  - 49 questões deixa `topicos-erros` bloqueado; 50 libera, com `have: 50` e `need: 50`; 51 também libera.
  - `matriz-edital` com 60 questões e blueprint sem disciplinas: `unlocked: false`, `have: 0`.
  - `sessionWeeks` com 4 sessões em 4 semanas não seguidas (`2026-10-05`, `2026-10-19`, `2026-11-02`, `2026-11-16`): `estudo-sessoes.unlocked === true`.
  - Duas sessões na mesma semana contam 1.
  - `unitLabel` de `retencao` é `'revisões concluídas'`.
- [ ] **Step 2:** rodar `node --import ./scripts/ts-resolve-hook.mjs --test tests/unit/advanced-unlocks.test.js`. Esperado: FAIL (módulo inexistente).
- [ ] **Step 3:** implementar em `src/domain/analytics/advanced-unlocks.ts`.
- [ ] **Step 4:** rodar o teste. Esperado: PASS. Registrar o teste em `test-tiers.json` como FAST_GATE e regenerar o inventário.
- [ ] **Step 5:** commit `feat(essencial): regras de liberacao de analises por evidencia`.

### Task 2: Decoração das análises no modo essencial

**Files:**
- Modify: `src/ui/essential-mode.ts`
- Modify: `index.html` (os 11 blocos `data-advanced`), `src/ui/renderers/goals-renderer.ts`, `src/ui/renderers/strategic-execution-renderer.ts`, `src/ui/tabs/goals/study-plan-builder-controller.ts`
- Modify: `src/app.ts` e o renderizador geral (`master-renderer`), para redecorar a cada render
- Modify: `src/ui/controllers/preferences-controller.ts`, só se for preciso expor `current()` ao decorador
- Test: `tests/unit/essential-unlock-decoration.test.js`, mais os e2e existentes do Essencial

**Interfaces:**
- Consumes: `evaluateAdvancedUnlocks`, `ADVANCED_UNLOCK_RULES`, `AdvancedKey` (Task 1).
- Produces:
  - `decorateAdvancedReveals(root: ParentNode, ctx: { essentialOn: boolean; unlocks: ReturnType<typeof evaluateAdvancedUnlocks> }): void`
  - `createUnlockNotifier({ storage, key?: string }): { notify(unlocks, essentialOn: boolean): string | null }`. Devolve o texto do aviso, ou `null`. A chave padrão é `'studytrack.essential.unlocked'`.

Mapeamento de rótulo para chave, para pôr `data-advanced-key` em cada bloco. Use exatamente estes pares:
- `Mapa de lacunas` → `mapa-lacunas`
- `Inteligência da prova` → `inteligencia-prova`
- `Resumo, diagnóstico e replanejamento` → `simulado-resumo`
- `Retenção por tópico` → `retencao`
- `Estudo e sessões` → `estudo-sessoes`
- `Análise por tópico e erros` → `topicos-erros`
- `Banca, ritmo e refeitas` → `banca-ritmo`
- `histórico de adaptações` → `adaptacoes`
- `Matriz Edital × Domínio` → `matriz-edital`
- `Replanejamento pós-simulado` → `replanejamento-simulado`
- `Retratos e histórico de decisões` → `retratos`
- os blocos de `goals-renderer` → `metas-avancadas`
- o de `strategic-execution-renderer` → `execucao-estrategica`
- o de `study-plan-builder-controller` → `metas-avancadas`

Onde estão hoje os blocos de cronobiologia e "E se?": `graphify query "cronobiologia"` e `graphify query "simulador E se"`. Eles recebem `data-advanced` com as chaves `cronobiologia` e `e-se`. Um bloco `data-advanced` sem chave conhecida fica sempre liberado.

Comportamento:
- Essencial ligado e chave liberada: o bloco fica aberto, sem botão.
- Essencial ligado e chave bloqueada: o bloco fica escondido. Antes dele vai a linha `<p class="advanced-locked">`, com o texto do Global Constraints e um botão `Ver mesmo assim` que chama `revealAdvanced(block)` e grava a chave num `Set` na memória do módulo, válido até recarregar.
- Essencial desligado: tudo aberto, como hoje.
- `revealAdvanced` continua sendo chamado pela busca e pelos links diretos, e também grava a chave no `Set`.

`createUnlockNotifier`:
- Na primeira chamada, sem nada gravado, grava em silêncio todas as chaves já liberadas e devolve `null`.
- Com o essencial desligado, atualiza em silêncio e devolve `null`.
- Com o essencial ligado, devolve o aviso para as chaves recém-liberadas (singular ou plural, conforme o Global Constraints) e as grava.
- O armazenamento pode estar indisponível (`try/catch`, como em `createEssentialController`).
- O app chama `notify` depois de cada render e mostra o texto com o toast que já existe.

- [ ] **Step 1: Testes que falham.** `tests/unit/essential-unlock-decoration.test.js`, com o DOM de teste que os outros testes de UI do projeto já usam:
  - Bloco `retencao` bloqueado com o essencial ligado: o bloco recebe `hidden`, existe `.advanced-locked` com o texto `Retenção por tópico · libera com 10 revisões concluídas (você tem 4)`, e o botão `Ver mesmo assim` existe.
  - Clicar em `Ver mesmo assim` e redecorar com os mesmos `unlocks`: o bloco continua visível.
  - Chave liberada: nenhum `.advanced-locked` e nenhum `.advanced-reveal`.
  - Essencial desligado: nenhum bloco escondido.
  - Notifier: a primeira chamada devolve `null` mesmo com 3 chaves liberadas.
  - Notifier: depois de 1 chave nova, devolve `'Nova análise liberada: Retenção por tópico'`.
  - Notifier: com 2 chaves novas, devolve `'2 análises liberadas'`.
  - Notifier: com o essencial desligado, devolve `null` e, ao religar, não avisa o que foi liberado nesse meio-tempo.
- [ ] **Step 2:** rodar. Esperado: FAIL.
- [ ] **Step 3:** implementar. Adicionar `data-advanced-key` em todos os blocos e ligar a redecoração e o notifier ao render.
- [ ] **Step 4:** rodar este teste e depois `npx playwright test` nos specs que citam `advanced-reveal` ou "Mostrar" (achar com `graphify query`). Atualizar esses specs para o novo comportamento sem afrouxar as asserções. Acrescentar um e2e:
  - em estado vazio com o essencial ligado, as linhas de bloqueio aparecem e `Ver mesmo assim` abre o bloco, que continua aberto depois de registrar uma sessão (Review Focus 1);
  - na demonstração cheia, nenhuma `.advanced-locked`;
  - Ctrl+K para "Retenção por tópico" em estado vazio abre o bloco (Review Focus 3).
- [ ] **Step 5:** commit `feat(essencial): analises aparecem quando ha evidencia`.

### Task 3: Resumo do que foi estudado por dia

**Files:**
- Create: `src/domain/calendar/study-day-summary.ts`
- Test: `tests/unit/study-day-summary.test.js`

**Interfaces:**
- Produces:
  - `interface StudyDaySubject { subjectId: string; minutes: number; questions: number; correct: number }`
  - `interface StudyDaySummary { date: string; minutes: number; questions: number; correct: number; subjects: StudyDaySubject[]; simulations: Array<{ id: string; scorePct: number | null }> }`
  - `summarizeStudyByDay(state: AppState, fromISO: string, toISO: string): Map<string, StudyDaySummary>`. A faixa é inclusiva. Dias sem nada não entram no `Map`. `subjects` fica ordenado por minutos, do maior para o menor.
  - `formatStudyDayShort(summary: StudyDaySummary, compact: boolean): string`. Devolve `'2h10 · 35q'`, ou `'2h10'` se `compact` for verdadeiro. Com 0 questões, só as horas. Com 0 minutos e questões, `'35q'`.

Regras:
- Os minutos vêm de `studySessions[].durationSeconds / 60`, arredondados no total do dia.
- As sessões e as questões entram pela `date` delas, que já é civil local. Um registro sem `date` não entra.
- Uma sessão com `subjectId` vazio entra no total, mas fica fora da lista por matéria.
- Os simulados entram só em `simulations`, pela `date`. A nota vem da regra que o app já usa para o percentual do simulado (`graphify query "scorePercent simulado"`).

- [ ] **Step 1: Teste que falha**, com estes casos:
  - Dia com 2 sessões (60 min e 70 min, matérias A e B) e 35 questões (20 de A com 15 certas, 15 de B com 9 certas): `minutes 130`, `questions 35`, `correct 24`, `subjects[0].subjectId === 'B'` (70 min).
  - `formatStudyDayShort` dá `'2h10 · 35q'` e, compacto, `'2h10'`.
  - Uma sessão sem matéria soma no total e não aparece em `subjects`.
  - Uma questão sem `date` é ignorada.
  - Um simulado no dia não altera `questions` nem `correct` e aparece em `simulations`.
  - Um dia fora da faixa não entra.
  - Review Focus 4: a sessão com `date: '2026-11-29'` criada às 23h30 de São Paulo fica em `2026-11-29`. Rodar com `TZ=America/Sao_Paulo`, como o gate de fuso já faz.
- [ ] **Step 2:** rodar. Esperado: FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** rodar. Esperado: PASS. Registrar o teste como FAST_GATE e regenerar o inventário.
- [ ] **Step 5:** commit `feat(agenda): resumo do que foi estudado por dia`.

### Task 4: "Estudado" na célula, na semana e na gaveta do dia

**Files:**
- Modify: `src/ui/renderers/calendar-renderer.ts` (`renderCalendarMonth` e o renderizador da semana)
- Modify: `src/ui/tabs/calendar/calendar-tab-controller.ts` (`renderMonthCalendar`, `renderWeekCalendar`, `renderDayDrawer`)
- Modify: o componente da gaveta do dia (achar com `graphify query "renderDayDrawer gaveta do dia"`)
- Modify: `styles/app.css` (só a classe `.cal-studied`, com fonte mono pequena e `--text-secondary`)
- Test: `tests/unit/calendar-studied-cell.test.js` e um e2e novo, `tests/e2e/calendar-studied.spec.js`

**Interfaces:**
- Consumes: `summarizeStudyByDay` e `formatStudyDayShort` (Task 3).
- Produces: o parâmetro `studied?: Map<string, StudyDaySummary>` em `renderCalendarMonth` e no renderizador da semana.

Comportamento (spec, Parte 2):
- Célula de dia com estudo:
  - Mostra no máximo 2 atividades. O `+N mais` conta todas as que ficaram de fora.
  - Depois das atividades vem `<div class="cal-studied">2h10 · 35q</div>`. No celular, o texto compacto troca por CSS ou pelos dois spans, sem JS de largura.
  - O `aria-label` da célula ganha `, estudou 2 h 10 min e 35 questões`, com `formatPlanMinutes`.
- Dia sem estudo: a célula fica exatamente como hoje, com 3 atividades.
- Semana: a linha de estudo aparece sempre que houver estudo, e o limite de atividades fica como hoje.
- Gaveta, seção `Estudado` antes das atividades:
  - total: `2 h 10 min · 35 questões, 69%`;
  - uma linha por matéria: `Português · 1 h 20 min · 20 questões, 75%` (o nome da matéria vem de `state.subjects`);
  - o simulado do dia numa linha própria: `Simulado · 72%`.
  - Dia passado ou hoje sem nada registrado: `Nada registrado neste dia`. Dia futuro: a seção não aparece.
- `summarizeStudyByDay` é chamada uma vez por render do mês ou da semana, com a faixa da grade de 42 dias.

- [ ] **Step 1: Testes que falham.** No unitário, chamar `renderCalendarMonth` com `studied` para um dia que tem 3 atividades:
  - o HTML do dia contém `cal-studied` e `2h10 · 35q`;
  - tem 2 `cal-event`;
  - tem `+1 mais`;
  - o `aria-label` contém `estudou 2 h 10 min e 35 questões`.
  - Um dia sem estudo continua com 3 `cal-event` e sem `cal-studied`.
- [ ] **Step 2:** rodar. Esperado: FAIL.
- [ ] **Step 3:** implementar a célula, a semana e a gaveta.
- [ ] **Step 4:** rodar o unitário e criar o e2e `tests/e2e/calendar-studied.spec.js` na demonstração:
  - no mês atual, um dia com sessões mostra `.cal-studied` com o padrão `/\d+h\d{2}|\d+q/`;
  - clicar no dia mostra a seção `Estudado`, com pelo menos uma matéria;
  - a 320px (Review Focus 5), a célula não passa da largura da coluna (`scrollWidth <= clientWidth + 1`), e a grade continua rolando (`#calendarScrollHelp` visível).
  - Registrar os dois testes (o unitário como FAST_GATE e o e2e como FULL). Atualizar os snapshots visuais da Agenda, seguindo a política do projeto, só se a mudança for a esperada.
- [ ] **Step 5:** commit `feat(agenda): celula e gaveta mostram o que foi estudado`.

### Task 5: Documentação e gate

- [ ] Atualizar:
  - DESIGN.md, seção "Modo Essencial": liberação por evidência, linha de bloqueio e aviso único;
  - DESIGN.md, seção da Agenda: a linha `.cal-studied` e o limite de 2 atividades nos dias com estudo;
  - README: um item com 1 ou 2 frases;
  - Central de Ajuda (`src/ui/help/help-content.ts`): no tópico do Modo Essencial, explicar a liberação e a tabela em linguagem simples;
  - spec: status "implementado".
- [ ] `graphify update .`, `npx prettier --check` nos arquivos tocados (menos `styles/app.css` se ele já falhava), `npm run build`, `npm run check:all`.
- [ ] Commit `docs: modo essencial por evidencia e dia estudado`.
