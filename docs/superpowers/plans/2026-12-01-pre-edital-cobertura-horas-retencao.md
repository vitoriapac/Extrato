# Pré-edital: cobertura, horas do mês e retenção — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Com o pré-edital marcado e sem data de prova, o bloco "Data da prova" da Visão geral mostra cobertura da base, horas do mês e retenção no lugar de "aguardando o edital".

**Architecture:** Uma função pura de domínio monta os três números a partir do estado (tópicos ativos, sessões, metas de horas por dia) e do fator `retencao` da Prontidão. Uma segunda função formata a linha. `renderExamCountdown` no controlador da Visão geral usa as duas quando `!examDate && examBlueprint.preEdital`.

**Tech Stack:** TypeScript strict, `node:test` (`node --import ./scripts/ts-resolve-hook.mjs --test`), Playwright (precisa de `npm run build` antes).

**Spec:** `docs/superpowers/specs/2026-12-01-pre-edital-cobertura-horas-retencao-design.md`

## Global Constraints

- Textos em pt-BR, exatamente: `Base 42% (126 de 300 tópicos)`, `Este mês 31 h de 60 h`, `Retenção 68%`, separados por ` · `.
- Sem tópicos ativos: `Base: cadastre os tópicos`. Meta do mês zerada: `Este mês 31 h` (sem "de"). Retenção indisponível: `Retenção: sem revisões ainda`.
- Durações sempre via `formatPlanMinutes` (`src/core/format-duration.ts`).
- Cobertura = tópicos ativos com status diferente de `'Não iniciado'` sobre o total de tópicos ativos; porcentagem com `Math.round`.
- Meta do mês = soma de `getAvailableMinutesForDate(state.metas, dia)` (`src/domain/calendar/calendar-projection.ts`) para todos os dias do mês civil de `today`. Minutos estudados = soma de `minutes` de `summarizeStudyByDay(state, primeiroDiaDoMês, today)` (`src/domain/calendar/study-day-summary.ts`).
- Retenção = `Math.round(retencao.raw)` quando `retencao.available`; senão indisponível.
- Sem campo novo, sem migração (schema continua 39). Prontidão, selo de fase e contagem com data não mudam.
- Sem pré-edital e sem data: continua `defina a data da prova`.
- Depois de mudar código: `graphify update .`. Nunca `git add -A`; stage só os arquivos da tarefa. Commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

- Mês com sessões no mês anterior ou no próximo: só as do mês corrente até hoje contam (teste na Task 1).
- `today` no último dia de um mês de 31 dias e em fevereiro: a meta soma todos os dias do mês, nem mais nem menos (teste na Task 1).
- `metas` ausente ou sem `horasPorDia`: não quebra, cai na regra de meta zerada (teste na Task 1).
- Tópicos com status `'Revisão'` contam como estudados (teste na Task 1).
- Pré-edital marcado e depois data informada: a contagem volta, a linha some (teste na Task 2).

---

### Task 1: Função pura do resumo pré-edital

**Files:**
- Create: `src/domain/planning/pre-edital-summary.ts`
- Test: `tests/unit/pre-edital-summary.test.js`

**Interfaces:**
- Produces:
  ```ts
  export interface PreEditalSummary {
    coverage: { studied: number; total: number; pct: number } | null; // null sem tópicos
    month: { minutes: number; targetMinutes: number };
    retentionPct: number | null;
  }
  export function buildPreEditalSummary(input: {
    state: AppState;
    today: string; // YYYY-MM-DD
    topics: Array<{ status?: string }>;
    retention: { available: boolean; raw: number | null } | null | undefined;
  }): PreEditalSummary;
  export function formatPreEditalLine(summary: PreEditalSummary): string;
  ```

- [ ] **Step 1: Escrever os testes que falham** em `tests/unit/pre-edital-summary.test.js`, com estado de `createDefaultState()` e `metas.horasPorDia = {0:0,1:2,2:2,3:2,4:2,5:2,6:0}`:
  - `cobertura conta Em andamento, Revisão e Concluído`: 4 tópicos (`Não iniciado`, `Em andamento`, `Revisão`, `Concluído`) → `coverage` igual a `{ studied: 3, total: 4, pct: 75 }`.
  - `sem tópicos a cobertura é null` e `formatPreEditalLine` contém `Base: cadastre os tópicos`.
  - `meta de dezembro soma os dias úteis`: `today: '2026-12-01'` → `targetMinutes === 23 * 120` (dezembro de 2026 tem 23 dias de segunda a sexta).
  - `fevereiro soma 28 dias`: `today: '2027-02-28'`, `horasPorDia` todos `1` → `targetMinutes === 28 * 60`.
  - `só sessões do mês até hoje contam`: sessões em `2026-11-30` (60 min), `2026-12-01` (90 min) e `2026-12-02` (30 min) com `today: '2026-12-01'` → `month.minutes === 90`. Monte as sessões no mesmo formato que `tests/unit/study-day-summary.test.js` usa.
  - `metas ausente vira meta zerada`: `state.metas = undefined` → `targetMinutes === 0` e a linha contém `Este mês 1 h 30 min` sem ` de `.
  - `retenção indisponível`: `retention: { available: false, raw: null }` → `retentionPct === null` e a linha contém `Retenção: sem revisões ainda`; `{ available: true, raw: 67.6 }` → `68`.
  - `linha completa`: coverage 126/300, 1860 min de 3600, retenção 68 → `formatPreEditalLine` igual a `'Base 42% (126 de 300 tópicos) · Este mês 31 h de 60 h · Retenção 68%'`.

- [ ] **Step 2: Rodar e ver falhar**
  Run: `node --import ./scripts/ts-resolve-hook.mjs --test tests/unit/pre-edital-summary.test.js`
  Expected: FAIL (módulo não existe).

- [ ] **Step 3: Implementar** `buildPreEditalSummary` e `formatPreEditalLine` em `src/domain/planning/pre-edital-summary.ts`, usando `localDateRange` (`src/core/date-utils.ts`) para os dias do mês, `getAvailableMinutesForDate` e `summarizeStudyByDay` conforme as Global Constraints.

- [ ] **Step 4: Rodar e ver passar** (mesmo comando) e `npm run check:types`.
  Expected: PASS, sem erros de tipo.

- [ ] **Step 5: Commit**
  ```bash
  git add src/domain/planning/pre-edital-summary.ts tests/unit/pre-edital-summary.test.js
  git commit -m "feat(pre-edital): resumo de cobertura, horas do mes e retencao"
  ```
  Se `tests/config/test-tiers.json` ou `audit-test-suite` exigir registrar o teste novo, inclua o arquivo no mesmo commit.

### Task 2: Linha no cabeçalho da Visão geral

**Files:**
- Modify: `src/ui/tabs/dashboard/dashboard-tab-controller.ts` (`renderExamCountdown`, ~linha 557-562)
- Modify: `tests/unit/dashboard-components.test.js` (perto do teste `renderExamCountdown e renderExamProgress`, ~linha 153)
- Create: `tests/e2e/pre-edital-summary.spec.js`
- Modify: `src/ui/help/help-content.ts` (onde o pré-edital é explicado; `grep -n "Pré-edital\|pré-edital" src/ui/help/help-content.ts`) e `README.md` se ele descrever o pré-edital.

**Interfaces:**
- Consumes: `buildPreEditalSummary`, `formatPreEditalLine` (Task 1); `deps.activeTopics()`, `deps.computeApprovalMetrics()` (já existem no controlador; o fator é `.retencao`).

- [ ] **Step 1: Testes unitários que falham** em `tests/unit/dashboard-components.test.js`, com o mesmo `mockDoc` do teste existente:
  - `pré-edital sem data mostra o resumo`: `getState` devolve `{ examDate: '', examBlueprint: { preEdital: true }, metas: { horasPorDia: {} }, studySessions: [] }`, `activeTopics` devolve dois tópicos (um `Concluído`, um `Não iniciado`), `computeApprovalMetrics` devolve `{ retencao: { available: false, raw: null } }` → `examCountdownFigure.textContent` igual a `'Base 50% (1 de 2 tópicos) · Este mês 0 min · Retenção: sem revisões ainda'`.
  - `sem pré-edital e sem data`: `preEdital: false` → `'defina a data da prova'`.
  - `pré-edital com data mostra a contagem`: `examDate: '2026-12-31'`, `preEdital: true`, `diasParaRevisao: () => 64` → casa `/faltam 64 dias para a prova/`.

- [ ] **Step 2: Rodar e ver falhar**
  Run: `node --import ./scripts/ts-resolve-hook.mjs --test tests/unit/dashboard-components.test.js`
  Expected: FAIL no primeiro teste novo.

- [ ] **Step 3: Implementar** no ramo `!state.examDate` de `renderExamCountdown`: com `preEdital`, `fig.textContent = formatPreEditalLine(buildPreEditalSummary({ state, today: todayISO(), topics: deps.activeTopics?.() ?? [], retention: deps.computeApprovalMetrics?.()?.retencao }))`. Se a linha quebrar mal a 320 px, ajuste só a regra CSS de `.exam-countdown-figure` (quebra entre itens, sem corte).

- [ ] **Step 4: E2E** `tests/e2e/pre-edital-summary.spec.js`: semeie o estado como `tests/e2e/multi-exam.spec.js` faz, com `examBlueprint.preEdital = true` e sem `examDate`, e espere que `#examCountdownFigure` contenha `Base`, `Este mês` e `Retenção`; depois informe uma data pelo editor `#examDateEditBtn`/`#examDateInput`/`#examDateConfirmBtn` e espere `faltam`. Registre o spec em `tests/config/test-tiers.json` como os vizinhos.

- [ ] **Step 5: Ajuda e docs**: na explicação do pré-edital em `help-content.ts`, uma frase dizendo que, sem data, o cabeçalho mostra base estudada, horas do mês contra a meta de horas por dia e retenção. Se o snapshot `help-matrix` mudar, atualize-o conforme a política do projeto.

- [ ] **Step 6: Verificar**
  Run: `npm run check:types && npm run check:types:tests && npm run test:unit && npm run build && npx playwright test tests/e2e/pre-edital-summary.spec.js tests/e2e/multi-exam.spec.js`
  Expected: tudo passa.

- [ ] **Step 7: `graphify update .` e commit** só dos arquivos tocados:
  ```bash
  git add src/ui/tabs/dashboard/dashboard-tab-controller.ts tests/unit/dashboard-components.test.js tests/e2e/pre-edital-summary.spec.js tests/config/test-tiers.json src/ui/help/help-content.ts
  git commit -m "feat(pre-edital): cabecalho mostra base, horas do mes e retencao"
  ```
