# Várias provas: foco manual — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Poder escolher à mão a prova em foco, com volta para a escolha automática. Os "tópicos restantes" e o ritmo passam a contar só os tópicos da prova em foco.

**Architecture:** Um campo persistido, `examFocusOverride`, entra no passo 3 de `syncExamProfiles`. Quando ele aponta para uma prova válida, ela vira o foco. Tudo o que já segue `examFocusId`, `examBlueprint` e `examDate` passa a acompanhar a escolha sem outra mudança. `computeRitmo` troca `activeTopics()` por `examScopedTopics()`, e `uniqueTopicsCompletedBetween` ganha um filtro opcional de tópicos. A interface ganha "Pôr em foco" e "Voltar para automática" em Minhas provas e no selo "+N provas".

**Tech Stack:** TypeScript strict, Preact, `node:test` (`node --import ./scripts/ts-resolve-hook.mjs --test`), Playwright (precisa de `npm run build` antes).

**Spec:** `docs/superpowers/specs/2026-12-01-varias-provas-foco-manual-design.md`

## Global Constraints

- Campo `examFocusOverride: string | null`, com padrão `null`. Schema continua 39, sem migração.
- O override vale quando aponta para uma prova existente e não arquivada, ativa ou realizada.
- O override volta a `null` em três casos:
  - a prova foi arquivada ou removida;
  - sobra no máximo uma prova não arquivada;
  - a pessoa escolhe "Voltar para automática".
- A data passar não limpa o override, e a prova voltar a ser ativa também não.
- O plano confirmado nunca muda com a troca de foco. O escopo de sugestões (`planScopeTags`) não muda.
- Textos exatos em pt-BR:
  - `Pôr em foco`
  - `Voltar para automática`
  - `Em foco · escolhida`
  - `Em foco · automática`
  - a marca `escolhida` no selo do cabeçalho
- Os tópicos da prova em foco são os de `examScopedTopics()`: tópicos sem marca contam, e uma prova com `allContent` conta tudo.
- Sem filtro, `uniqueTopicsCompletedBetween` devolve exatamente o que devolve hoje.
- Nunca `git add -A`: stage só dos arquivos da tarefa.
- Commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- `graphify update .` depois de mudar código.

## Review Focus

- Escolher uma prova pré-edital, sem data: o cabeçalho mostra a linha do pré-edital e não "defina a data da prova" (teste na Task 4).
- Trocar o foco depois de editar os pesos da prova atual: os pesos editados ficam no perfil dela (teste na Task 1).
- Backup antigo, sem o campo: carrega como automática, sem erro (teste na Task 1).
- Excluir a prova escolhida pelo controlador da aba Metas: o foco volta ao automático e nada fica órfão (teste na Task 1, via `removeExamProfile`).
- Ritmo com a prova em foco sem nenhum tópico no escopo: não divide por zero e segue a regra de hoje para "sem tópicos" (teste na Task 2).

---

### Task 1: Campo, regra do foco e ação

**Files:**
- Modify: `src/core/types.ts` (ao lado de `examFocusId`, ~linha 726)
- Modify: `src/state/defaults.ts:34`, `src/state/ensure-state-defaults.ts:122`, `src/state/state-boundaries.ts:86`
- Modify: `src/application/exams/exam-profiles-sync.ts` (`syncExamProfiles`, passo 3)
- Test: `tests/unit/exam-profiles-sync.test.js`, e o teste de persistência que já cobre `examFocusId` (`grep -rln "examFocusId" tests/unit`)

**Interfaces:**
- Produces:
  - `AppState.examFocusOverride: string | null`
  - `export function setExamFocusOverride(state: AppState, id: string | null, today: string): void`, em `exam-profiles-sync.ts`. Grava o campo e chama `syncExamProfiles`.

- [ ] **Step 1: Testes que falham** em `tests/unit/exam-profiles-sync.test.js`. Monte as provas como os testes vizinhos montam. A prova A é principal e está na reta final; a prova B é normal e tem data distante.
  - `override vence a reta final`: `setExamFocusOverride(state, 'B', today)` → `state.examFocusId === 'B'` e `state.examDate` igual à data de B.
  - `voltar para automática`: `setExamFocusOverride(state, null, today)` depois do anterior → `examFocusId === 'A'`.
  - `override para prova arquivada limpa`: B com `status: 'arquivada'` e depois `syncExamProfiles` → `examFocusOverride === null` e `examFocusId === 'A'`.
  - `override para prova removida limpa`: `removeExamProfile(state, 'B', today)` → `examFocusOverride === null`.
  - `prova realizada mantém o override`: B com data anterior a `today` → depois do sync, `examFocusId === 'B'`, `examFocusOverride === 'B'` e `status === 'realizada'`.
  - `override igual ao automático continua gravado`: `setExamFocusOverride(state, 'A', today)` → `examFocusOverride === 'A'`.
  - `uma prova não arquivada limpa o override`: com override em A, arquivar B e rodar o sync → `examFocusOverride === null`.
  - `pesos editados ficam no perfil que sai do foco`: com A em foco, mudar `state.examBlueprint.subjects[0].weight` e chamar `setExamFocusOverride(state, 'B', today)` → o perfil A guarda o peso novo.
- [ ] **Step 2: Teste de persistência que falha:** `pickPersistentState({ examFocusOverride: 'B' })` contém a chave. Um estado sem a chave, depois de `ensureStateDefaults`, fica com `examFocusOverride === null`. Um valor que não é string vira `null`.
- [ ] **Step 3: Rodar e ver falhar:** `node --import ./scripts/ts-resolve-hook.mjs --test tests/unit/exam-profiles-sync.test.js` → FAIL.
- [ ] **Step 4: Implementar.**
  - Campo, padrão, normalização e persistência, como `examFocusId`.
  - No passo 3 de `syncExamProfiles`:
    - Antes de calcular o foco, limpe o override inválido: prova inexistente ou arquivada, ou no máximo uma prova não arquivada.
    - Com override válido, `focusId = state.examFocusOverride`. Sem ele, vale a regra atual.
- [ ] **Step 5: Rodar e ver passar**, junto com `npm run check:types` e `npm run test:unit`.
- [ ] **Step 6: Commit:** `feat(provas): foco escolhido a mao com volta para automatica`.

### Task 2: "Restantes" e ritmo da prova em foco

**Files:**
- Modify: `src/application/selectors/study-metrics-selectors.ts:188` (`uniqueTopicsCompletedBetween`)
- Modify: `src/application/recommendations/study-candidate-service.ts` (tipo da dep, ~linha 55, e `computeRitmo`, ~linha 316)
- Test: `tests/unit/plan-scope-tags.test.js` (já monta `createStudyCandidateService` com `examScopedTopics`) e o teste existente dos seletores de métricas (`grep -rln "createStudyMetricsSelectors" tests/unit`)

**Interfaces:**
- Produces: `uniqueTopicsCompletedBetween(startDate: string, endDate: string, topicIds?: ReadonlySet<string>): number`. Com `topicIds`, só os eventos cujo `topicId` está no conjunto entram na conta.

- [ ] **Step 1: Testes que falham.**
  - Seletores, `sem filtro devolve o mesmo que antes`: com eventos de `t1` e `t2`, sem filtro → 2; com `new Set(['t1'])` → 1.
  - Serviço:
    - `ritmo conta só os tópicos da prova em foco`: `activeTopics` devolve 4 tópicos (2 concluídos); `examScopedTopics` devolve 2 deles (1 concluído) → `computeRitmo()` usa o total 2 e 1 concluído. Confira no campo de restantes que `calculateCoverageRhythm` devolve.
    - `uniqueTopicsCompletedBetween recebe o conjunto do escopo`: um stub registra o terceiro argumento, que deve conter só os ids de `examScopedTopics`.
    - `prova em foco sem tópicos no escopo`: `examScopedTopics` devolve `[]` → `computeRitmo()` não lança e devolve total 0.
- [ ] **Step 2: Rodar e ver falhar** com os dois arquivos de teste.
- [ ] **Step 3: Implementar.** O parâmetro opcional entra no seletor. Em `computeRitmo`, troque `activeTopics()` por `examScopedTopics()` e monte um `Set` dos ids, passado às duas chamadas de `uniqueTopicsCompletedBetween` dentro de `computeRitmo`. A chamada da linha ~431, da meta semanal, fica como está. Atualize o tipo da dep na linha ~55.
- [ ] **Step 4: Rodar e ver passar**, junto com `npm run check:types` e `npm run test:unit`.
- [ ] **Step 5: Commit:** `fix(provas): restantes e ritmo contam so a prova em foco`.

### Task 3: "Pôr em foco" em Minhas provas

**Files:**
- Modify: `src/ui/components/ExamProfilesPanel.tsx` (`ExamProfilesPanelProps`, linhas da prova ~220-240)
- Modify: `src/ui/tabs/goals/exam-matrix-controller.ts` (`renderExamProfilesPanel` ~438, nova ação perto de `archiveExamProfile` ~527, objeto retornado ~791)
- Modify: `src/ui/help/help-content.ts` (onde várias provas são explicadas: `grep -n "foco" src/ui/help/help-content.ts`)
- Test: `tests/unit/exam-profiles-panel.test.js`, `tests/unit/exam-matrix-controller.test.js`

**Interfaces:**
- Consumes: `setExamFocusOverride` (Task 1).
- Produces:
  - props novas `manualFocus: boolean` e `onFocus: (id: string | null) => void` em `ExamProfilesPanelProps`;
  - `setExamFocus(id: string | null): void` no objeto que `createExamMatrixController` devolve.

- [ ] **Step 1: Testes que falham.**
  - Painel:
    - `Pôr em foco só fora do foco e não arquivada`: provas A (foco), B (ativa) e C (arquivada) → um único botão `Pôr em foco`, na linha de B. Clicar nele chama `onFocus('B')`.
    - `uma prova só não mostra o seletor`: nenhum `Pôr em foco`.
    - `marca do foco`: `manualFocus: true` → texto `Em foco · escolhida` e botão `Voltar para automática`, que chama `onFocus(null)`. Com `manualFocus: false` → `Em foco · automática` e nenhum `Voltar para automática`.
    - O aviso `Pesos e corte: editáveis quando ela estiver em foco` some.
  - Controlador: `setExamFocus('B')` passa por `captureReadinessBeforeStrategy`, `invalidatePlanPreview` e `persistAndRender`, como `commitExamProfile`, e deixa `getState().examFocusOverride === 'B'`.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.** `setExamFocus` usa `commitExamProfile`, com os toasts `Prova posta em foco.` e `Foco automático.`. O painel recebe `manualFocus: Boolean(state.examFocusOverride)` e `onFocus: setExamFocus`. Na ajuda, uma frase diz que dá para pôr outra prova em foco em Minhas provas ou no selo "+N provas", e que "Voltar para automática" devolve a escolha ao app. Se o snapshot `help-matrix` mudar, atualize conforme a política do projeto.
- [ ] **Step 4: Rodar e ver passar**, junto com `npm run check:types`, `npm run check:types:tests` e `npm run test:unit`.
- [ ] **Step 5: Commit:** `feat(provas): por em foco e voltar para automatica em Minhas provas`.

### Task 4: Selo do cabeçalho e E2E

**Files:**
- Modify: `src/ui/components/ExamProfilesPanel.tsx` (`ExamOthersBadge`, ~linha 329)
- Modify: `src/ui/tabs/dashboard/dashboard-tab-controller.ts` (~linha 553) e a ligação dele em `src/bootstrap/ui/wire-analytics-and-shell-ui.ts:273`
- Create: `tests/e2e/exam-focus-manual.spec.js`
- Modify: `tests/config/test-tiers.json`, inventário (`node scripts/audit-test-suite.mjs`)
- Test: `tests/unit/exam-profiles-panel.test.js`, `tests/unit/dashboard-components.test.js`

**Interfaces:**
- Consumes: `setExamFocus` (Task 3), entregue ao controlador da Visão geral como a dep `setExamFocus?: (id: string | null) => void`. O `examMatrixController` é criado em `wire-planning-and-goals-ui.ts`. Se ele ainda não existir quando o dashboard é ligado, passe um callback tardio, `id => examMatrixController.setExamFocus(id)`, seguindo o padrão que o bootstrap já usa para deps entre módulos.
- Produces: props novas `manualFocus: boolean` e `onFocus?: (id: string | null) => void` em `ExamOthersBadgeProps`.

- [ ] **Step 1: Testes que falham.**
  - Selo:
    - `manualFocus` → o rótulo do gatilho contém `escolhida`.
    - O popover tem um `Pôr em foco` por prova listada, que chama `onFocus(id)`.
    - Com `manualFocus`, o popover tem `Voltar para automática`, que chama `onFocus(null)`.
    - Sem `onFocus`, nenhum botão aparece.
  - Dashboard: `ExamOthersBadge` recebe `manualFocus: true` quando o estado tem `examFocusOverride`.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar** o selo e a ligação.
- [ ] **Step 4: E2E** `tests/e2e/exam-focus-manual.spec.js`, semeando o estado como `tests/e2e/multi-exam.spec.js`. A prova A está na reta final e a B tem data distante.
  - Abrir o selo `+1 prova`, clicar em `Pôr em foco`: `#examDateDisplay` mostra a data de B e o selo contém `escolhida`.
  - Reabrir o selo, clicar em `Voltar para automática`: a data de A volta.
  - Recarregar a página entre os dois passos: a escolha persiste.
  - Uma terceira prova, pré-edital e sem data, posta em foco: `#examCountdownFigure` contém `Base`.
  - Registrar o spec em `tests/config/test-tiers.json` e rodar `node scripts/audit-test-suite.mjs`.
- [ ] **Step 5: Verificar:** `npm run check:types && npm run check:types:tests && npm run test:unit && npm run build && npx playwright test tests/e2e/exam-focus-manual.spec.js tests/e2e/multi-exam.spec.js tests/e2e/pre-edital-summary.spec.js` → tudo passa.
- [ ] **Step 6: `graphify update .` e commit** só dos arquivos tocados: `feat(provas): selo do cabecalho escolhe a prova em foco`.
