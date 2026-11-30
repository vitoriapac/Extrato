# Várias provas-alvo — plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para executar este plano tarefa a tarefa. Os passos usam checkbox (`- [ ]`).

**Objetivo:** o estudante cadastra várias provas (data, banca, pesos, corte, interesse), e o app equilibra o plano entre elas sozinho, mantendo os painéis "da prova" numa prova real, a prova em foco.

**Arquitetura:** `state.examProfiles` guarda as provas. `state.examBlueprint` continua existindo como cópia da prova em foco, sincronizada por `syncExamProfiles` num ponto só. Só o fator `examImpact` da prioridade e o recorte do plano usam todas as provas. Todo o resto continua lendo `examBlueprint` e `examDate` como hoje.

**Stack:** TypeScript strict, Preact `.tsx`, testes `node:test` em `tests/unit/*.test.js` (importam `src/**/*.js` via `scripts/ts-resolve-hook.mjs`), Playwright em `tests/e2e`.

**Spec:** [docs/superpowers/specs/2026-11-30-varias-provas-design.md](../specs/2026-11-30-varias-provas-design.md)

## Desvio do spec (confirmar com a autora)

O seletor de visualização (`examFocusOverride`) **fica fora desta entrega**. O spec diz que ele muda só os painéis e não o plano. Mas os painéis leem `examBlueprint`, e `ensure-state-defaults.ts:127-130` amarra `state.examDate` (o horizonte do plano, usado em ~58 lugares) à data do blueprint. Um override "só visual" exigiria desfazer essa amarra. Nesta entrega, o cabeçalho mostra a prova em foco e o selo "+N provas" com a lista (nome e data) das outras.

**Desvio 2, pelo mesmo motivo:** o spec diz que Editar abre o editor atual com aquela prova carregada. Nesta entrega, pesos, corte, blocos e discursiva só são editáveis na prova em foco. Nome, data, banca, interesse e "todo o conteúdo" são editáveis em qualquer prova.

## Restrições globais

- Interesse: `principal` 1,0 · `normal` 0,7 · `treino` 0,4. Padrão `normal`.
- Urgência: ≤ 15 dias → 1,0; > 15 dias → `1 / (1 + (dias − 15) / 90)`; pré-edital (sem data) → 0,25; data passada → prova fora do equilíbrio.
- `w_P = urgência_P × interesse_P`. Impacto combinado = `Σ w_P·impacto_P / Σ w_P`; tópico fora de P → `impacto_P = 0` (P fica no denominador); fonte `missing` → P sai do numerador e do denominador; sem nenhuma prova com dado → `null`.
- Foco: Principal/Normal a ≤ 15 dias (a mais próxima) → senão o maior `w_P` → em empate, a data mais próxima. Treino nunca assume o foco por proximidade.
- Com uma prova só, o comportamento deve ser idêntico ao atual (mesmos scores, mesmo recorte).
- `PRIORITY_ALGORITHM_VERSION` 5 → 6. Schema 37 → 38.
- O histórico nunca é reescrito, e o plano semanal já confirmado nunca muda por causa de uma prova.
- Copy em pt-BR, de 1 a 2 frases ([docs/MICROCOPY-CONTRACT.md](../../MICROCOPY-CONTRACT.md)). Ao terminar cada tarefa que altera código, rodar `graphify update .`.
- Stage só dos arquivos da tarefa (nunca `git add -A`).

## Foco da revisão

1. **Import de backup v38 em cima de um estado com outra prova em foco:** o foco é recalculado e `examBlueprint` vira a cópia da prova certa, sem perder as edições → teste na Tarefa 3.
2. **Datas no fuso de São Paulo perto da meia-noite:** "15 dias" e "data passada" usam a data civil local (`todayISO`), não o instante UTC → teste na Tarefa 1, rodado com `TZ=America/Sao_Paulo`.
3. **Excluir a prova que está em foco:** o foco passa para a próxima e nenhum tópico, sessão ou simulado é apagado → teste na Tarefa 3.
4. **Todas as provas realizadas ou arquivadas:** o app volta ao comportamento "sem prova configurada", sem quebrar → teste na Tarefa 3.
5. **Tópico pessoal (sem tags) com duas provas, uma sem a disciplina configurada:** o impacto não cai → teste na Tarefa 4.

---

### Task 1: Política de equilíbrio e escolha do foco (domínio puro)

**Arquivos:**

- Criar: `src/domain/exams/exam-balance-policy.ts`
- Teste: `tests/unit/exam-balance-policy.test.js`

**Interfaces — produz:**

```ts
export type ExamInterest = 'principal' | 'normal' | 'treino';
export const EXAM_INTEREST_FACTORS: Readonly<Record<ExamInterest, number>>; // 1, 0.7, 0.4
export const EXAM_URGENCY_DECAY_DAYS = 90;
export const PRE_EDITAL_URGENCY = 0.25;
export function examUrgency(
  examDate: string | null,
  today: string,
  preEdital?: boolean
): number | null; // null = data passada
export function examWeight(
  profile: { examDate: string | null; preEdital?: boolean; interest: ExamInterest },
  today: string
): number | null;
export function combineExamImpacts(
  entries: Array<{ weight: number; impact: number | null; inScope: boolean }>
): number | null;
export function selectFocusExamId(
  profiles: Array<{
    id: string;
    examDate: string | null;
    preEdital?: boolean;
    interest: ExamInterest;
    status: string;
  }>,
  today: string
): string | null;
```

Usa `FINAL_STRETCH_THRESHOLD_DAYS` (15) de `src/domain/planning/final-stretch-policy.ts` e a diferença de datas civis já usada no projeto (`daysBetweenCalendarDates` em `src/application/projection/projection-status.ts`; se a camada não permitir importar dali, mova a função para `src/core` e reexporte).

- [ ] **Passo 1: Testes que falham**
  - `examUrgency('2026-12-10','2026-11-30')` = 1 (10 dias); `('2027-01-14', '2026-11-30')` ≈ 0,75 (45 dias, tolerância 0,01); 105 dias ≈ 0,5; `(null, hoje, true)` = 0,25; data de ontem = `null`; a data de hoje = 1.
  - `combineExamImpacts([{weight:1,impact:80,inScope:true}])` = 80 (uma prova = valor atual).
  - Conteúdo comum: duas provas com peso 1 e impacto 100 nas duas → 100; exclusivo de uma → 50.
  - `inScope:false` conta 0 no numerador e entra no denominador; `impact:null` com `inScope:true` sai dos dois; tudo `null` → `null`.
  - Foco: Normal a 10 dias vence Principal a 30; Treino a 10 dias **não** vence Principal a 30; duas Principal/Normal a ≤ 15 → a mais próxima; empate de `w` → a data mais próxima; `status` diferente de `'ativa'` é ignorado; lista vazia → `null`.
- [ ] **Passo 2:** `npm run test:unit -- --test-name-pattern="equilíbrio"`. Esperado: FAIL (módulo inexistente).
- [ ] **Passo 3:** implementar as funções acima.
- [ ] **Passo 4:** rodar os testes de novo, também com `TZ=America/Sao_Paulo`. Esperado: PASS.
- [ ] **Passo 5:** commit `feat(exams): politica de equilibrio entre provas e escolha do foco`.

### Task 2: Tipo `ExamProfile`, normalização e migração v37 → v38

**Arquivos:**

- Modificar: `src/core/types.ts` (próximo a `ExamBlueprint`, L273), `src/state/strategic.ts` (`normalizeExamBlueprint`, L70; filtro de tags ~L88-96), `src/state/schema.ts` (`CURRENT_SCHEMA_VERSION`), `src/state/migrations.ts` (adicionar `migrateV37toV38` e registrar `37:` no mapa ~L612), `src/state/state-boundaries.ts` (`pickPersistentState` inclui `examProfiles`), `src/storage/backup-validator.ts` (aceitar `examProfiles` opcional, validar que é um array)
- Teste: `tests/unit/schema-migration-v38.test.js`; atualizar a asserção `CURRENT_SCHEMA_VERSION === 37` em `tests/unit/schema-migration-v37.test.js`

**Interfaces — produz:**

```ts
export interface ExamProfile extends Omit<ExamBlueprint, 'activeExamTags'> {
  id: string;
  name: string;
  interest: ExamInterest;
  status: 'ativa' | 'realizada' | 'arquivada';
  allContent?: boolean;
}
// AppState ganha: examProfiles: ExamProfile[]; examFocusId: string | null (persistido)
export function normalizeExamProfiles(value: unknown, legacyExamDate?: string): ExamProfile[]; // em strategic.ts
export function normalizeExamBlueprint(
  value: unknown,
  legacyExamDate?: string,
  allowedTags?: string[]
): ExamBlueprint;
```

`allowedTags` soma-se às 3 tags legadas no filtro de `activeExamTags`.

- [ ] **Passo 1: Testes que falham** (`createStateMigrator` como em `schema-migration-v37.test.js`)
  - v37 com `activeExamTags: ['bb-escriturario','caixa-tbn']` → 2 perfis com `id` igual à tag, nome vindo de `EXAM_TAG_LABELS`, `examDate`/`subjects`/`cutoff` copiados, o primeiro `principal` e o segundo `normal`, ambos `ativa`.
  - v37 com `activeExamTags: []` → 1 perfil, `name: 'Minha prova'`, `interest: 'principal'`, `allContent: true`, com id novo e estável (prefixo `exam-`).
  - Fechamentos semanais, `progressHistory` e `projectionSnapshots` saem idênticos (`deepEqual` com a entrada).
  - `CURRENT_SCHEMA_VERSION === 38`.
  - `normalizeExamBlueprint({activeExamTags:['exam-x']}, '', ['exam-x'])` mantém `'exam-x'`; sem `allowedTags`, descarta.
  - O validador de backup aceita um backup v38 com `examProfiles` e um v37 sem esse campo.
- [ ] **Passo 2:** rodar os testes. Esperado: FAIL.
- [ ] **Passo 3:** implementar. O id novo é derivado de forma determinística (por exemplo `exam-` + hash curto de `configuredAt` ou `'default'`), para que a migração seja idempotente.
- [ ] **Passo 4:** `npm run test:unit` e `npm run check:types`. Esperado: PASS.
- [ ] **Passo 5:** commit `feat(state): perfis de prova e migracao v38`.

### Task 3: `syncExamProfiles` e ciclo de vida da prova

**Arquivos:**

- Criar: `src/application/exams/exam-profiles-sync.ts`
- Modificar: `src/state/ensure-state-defaults.ts` (chamar logo depois de `normalizeExamBlueprint`, L118, e antes da amarra `examDate`, L127), `src/state/app-state-store.ts` (`scheduleSave`, antes de serializar: chamar via um novo `opts.beforePersist?.(state)` ligado no app), `src/application/exams/exam-scope-transition.ts` (exportar `invalidateExamDerived(state)` reutilizando `DERIVED_FIELDS`)
- Teste: `tests/unit/exam-profiles-sync.test.js`

**Interfaces:**

- Consome: `selectFocusExamId`, `examWeight` (Tarefa 1); `ExamProfile`, `normalizeExamProfiles` (Tarefa 2).
- Produz:

```ts
export function syncExamProfiles(
  state: AppState,
  today: string
): { focusId: string | null; focusChanged: boolean };
export function upsertExamProfile(state: AppState, profile: ExamProfile, today: string): void; // e invalida derivados
export function removeExamProfile(state: AppState, id: string, today: string): void; // não toca topics/sessões/simulados
export function focusExamProfile(state: AppState): ExamProfile | null;
```

Algoritmo de `syncExamProfiles`, nesta ordem:

1. Copia os campos de `state.examBlueprint` para o perfil cujo `id` é o foco anterior (`state.examFocusId`, persistido).
2. Marca como `realizada` todo perfil `ativa` com data anterior a `today`.
3. Recalcula o foco.
4. Se o foco mudou, recria `state.examBlueprint` a partir do novo perfil, com `activeExamTags = allContent ? [] : [id]`, grava `state.examFocusId` e chama `invalidateExamDerived`.
5. Sem nenhuma prova ativa, mantém o blueprint do último foco, com `examDate: null`.

- [ ] **Passo 1: Testes que falham**
  - Uma edição em `state.examBlueprint.cutoff` chega ao perfil em foco depois do sync.
  - Duas provas: a de foco passa da data → vira `realizada`, o foco muda, `examBlueprint.examDate` é a data da nova prova e `diagnosis`/`readiness` ficam `null`.
  - Import (`Object.assign(state, snapshotV38)` com outro foco) seguido de sync → `examBlueprint` é a cópia do foco do snapshot (Foco da revisão 1).
  - `removeExamProfile` da prova em foco → o foco passa para a outra; `subjects`, `studySessions` e `simulacoes` ficam inalterados (Foco da revisão 3).
  - Todas as provas `realizada`/`arquivada` → `focusId === null`, sem exceção, e `examBlueprint.examDate === null` (Foco da revisão 4).
  - `scheduleSave` chama `beforePersist` antes de serializar (com stub em `opts`).
  - Uma prova Normal a 10 dias e uma Principal a 30 → depois do sync, `state.examDate` é a data da Normal e a política de reta final (`final-stretch-policy.ts`) fica ativa para o plano; com a Normal trocada para Treino, `state.examDate` é a da Principal.
- [ ] **Passo 2:** rodar. Esperado: FAIL.
- [ ] **Passo 3:** implementar e ligar em `ensure-state-defaults.ts` e no `scheduleSave`. Os pontos que recriam o blueprint (`wire-import-controllers.ts:166`, `demo-generator.ts:147`, `exam-import-modal-controller.ts:127`) já passam por `ensureStateDefaults` ou por `scheduleSave`; confirme cada um e acrescente a chamada onde não passarem.
- [ ] **Passo 4:** `npm run test:unit`. Esperado: PASS.
- [ ] **Passo 5:** commit `feat(exams): sincroniza prova em foco com os perfis`.

### Task 4: Impacto combinado na prioridade

**Arquivos:**

- Modificar: `src/application/build-study-candidates.ts` (novo parâmetro `examProfiles`), `src/application/recommendations/study-candidate-service.ts:233` (passar `examProfiles`), `src/domain/analytics/priority-score.ts` (`PRIORITY_ALGORITHM_VERSION = 6`; a razão de `examImpact` passa a usar `candidate.examImpactSources`)
- Teste: `tests/unit/combined-exam-impact.test.js`

**Interfaces:**

- Consome: `examWeight`, `combineExamImpacts` (Tarefa 1).
- Produz: `buildStudyCandidates({ ..., examProfiles?: Array<{ id; name; weight; subjects; allContent?; banca?; examDate }> })`. Cada candidato ganha `examImpactSources: Array<{ examId; name; impact: number; examDate: string | null }>` (no máximo 3, ordenados por `weight × impact`).

Com 0 ou 1 perfil, mantém o caminho atual sem mudar nada. Com 2 ou mais:

- para cada perfil P, chamar `buildTopicExamProfile({ topic, subjectConfig: P.subjects.find(s => s.subjectId === priority.subjectId), activeExamTags: P.allContent ? [] : [P.id], exams: P.banca ? exams.filter(e => !e.banca || e.banca === P.banca) : exams, examQuestions })` + `resolveValidatedExamImpact`;
- `inScope` = `isTopicInExamScope(topic, P.allContent ? [] : [P.id])`;
- fonte `missing` → `impact: null`.

O serviço monta `examProfiles` a partir de `state.examProfiles` com status `ativa` e `weight = examWeight(p, todayISO())`, descartando peso `null`.

A razão de `examImpact ≥ 60`, com fontes, vira: `vale ${impacto} em ${nome} (${distância})`, com as fontes unidas por " e ". Exemplo: "vale 80 no TRT-2 (em 3 semanas) e 40 no TRF-3 (em 5 meses)". Sem fontes, a frase continua a atual.

- [ ] **Passo 1: Testes que falham**
  - Um perfil → `examImpact` igual ao de `buildStudyCandidates` sem `examProfiles` (mesma entrada).
  - Dois perfis com o mesmo peso, tópico marcado nos dois → impacto maior que o de um tópico marcado só num.
  - Tópico pessoal (sem tags), disciplina configurada só na prova A → o impacto é o de A, sem cair pela metade (Foco da revisão 5).
  - `calculatePriorityScore(...).algorithmVersion === 6`, e a razão cita os dois nomes de prova.
- [ ] **Passo 2:** rodar. Esperado: FAIL.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** `npm run test:unit` e `npm run check:types`. Esperado: PASS. Atualizar os testes existentes que fixam a versão 5 só onde eles verificam a versão corrente; os snapshots históricos com 5 permanecem.
- [ ] **Passo 5:** commit `feat(priority): impacto na prova combina todas as provas ativas`.

### Task 5: Recorte do plano pela união das provas e mapa de consumidores

**Arquivos:**

- Modificar: `src/domain/exams/exam-scope.ts` (adicionar `planScopeTags`), os consumidores "decide o que estudar" (candidatos, triagem, agenda/revisões, Saúde do Edital, ciclo, plano semanal/diário), `ARCHITECTURE.md` (§ "Escopo analítico por concurso": tabela com os 54 arquivos classificados)
- Teste: `tests/unit/plan-scope-tags.test.js`

**Interfaces — produz:** `export function planScopeTags(profiles: ExamProfile[]): string[]`. Devolve `[]` (todo o conteúdo) se alguma prova ativa tem `allContent`; senão a lista ordenada e sem repetição dos `id`s das provas ativas.

Método: listar com `grep -rl examBlueprint src` (54 arquivos) e classificar cada um pelo critério do spec: **decide o que estudar → `planScopeTags(state.examProfiles)`; mede se passa nesta prova → `examBlueprint.activeExamTags` (foco)**. Só os da primeira coluna mudam. Ponto de partida conhecido: `study-candidate-service.ts:244` (`activeExamTags`) e a coleta de prioridades de `collectStudyCandidates` no mesmo serviço.

- [ ] **Passo 1: Testes que falham**
  - `planScopeTags` com A e B ativas → `['a','b']`; com B `realizada` → `['a']`; com `allContent` → `[]`.
  - No serviço de candidatos com 2 provas: um tópico só de B (que não é a de foco) aparece nos candidatos.
  - Triagem do edital e revisões do dia incluem tópicos de B (um teste cada, nos arquivos de teste já existentes desses módulos).
- [ ] **Passo 2:** rodar. Esperado: FAIL.
- [ ] **Passo 3:** implementar e preencher a tabela no ARCHITECTURE.md.
- [ ] **Passo 4:** `npm run test:fast`. Esperado: PASS.
- [ ] **Passo 5:** commit `feat(planning): plano considera o conteudo de todas as provas ativas`.

### Task 6: Snapshots com `examProfileId`

**Arquivos:**

- Modificar: os escritores de snapshot que já gravam `activeExamTags`: `src/application/analytics/weekly-close-snapshot.ts`, `src/application/analytics/readiness-history.ts` e o snapshot de prioridade do plano (`prioritySnapshot`/`planPrioritySnapshot`, localizar com `graphify explain "prioritySnapshot"`). Os leitores que filtram por prova passam a usar `examProfileId ?? primeiroPerfil.id`.
- Teste: estender os testes desses módulos.

- [ ] **Passo 1:** testes: novo snapshot tem `examProfileId === state.examFocusId`; snapshot antigo sem o campo é lido como da primeira prova e **não** é regravado.
- [ ] **Passo 2:** rodar. Esperado: FAIL.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** `npm run test:unit`. Esperado: PASS.
- [ ] **Passo 5:** commit `feat(history): snapshots registram a prova em foco`.

### Task 7: Tela "Minhas provas" e selo no cabeçalho

**Arquivos:**

- Criar: `src/ui/components/ExamProfilesPanel.tsx`
- Modificar: `src/ui/renderers/exam-blueprint-config-renderer.ts:72` (os checkboxes de tags legadas saem e o painel é montado no lugar), `src/ui/tabs/goals/exam-matrix-controller.ts` (`toggleActiveExamTag` sai, e entram as ações `addExamProfile`, `editExamProfile`, `archiveExamProfile`, `deleteExamProfile`, registradas em `src/ui/navigation/delegated-actions-registry.ts:306`), o cabeçalho de prontidão/prova (selo "+N provas")
- Teste: `tests/unit/exam-profiles-panel.test.js` (render com `preact-render-to-string`, como os outros componentes)

Comportamento:

- **Lista:** nome, data ou "Pré-edital", contagem de dias, interesse e status, com Adicionar, Editar, Arquivar e Excluir.
- **Editar:** abre um formulário próprio (nome, data, pré-edital, banca, interesse, "Vale para todo o conteúdo") para qualquer prova. Pesos, corte, blocos e discursiva continuam no editor atual, que edita a prova em foco (veja o Desvio 2). Nas outras provas, a linha mostra "Pesos e corte: editáveis quando ela estiver em foco".
- **Adicionar:** nome, data, banca, interesse, mais uma lista de disciplinas com checkbox. As marcadas recebem o `id` da prova em `topic.examTags` de todos os seus tópicos. A importação pelo catálogo ou por starter pack cria o perfil com o `id` do catálogo.
- **Excluir:** pede uma confirmação que diz "Tópicos, sessões e simulados continuam".
- **Toda alteração:** passa por `upsertExamProfile` e `persistAndRender`. Se houver plano semanal confirmado, mostra o toast "As prioridades mudaram com a nova prova; o plano desta semana continua como está."
- **Com uma prova só:** sem selo e sem coluna de status. Só a linha da prova e o botão Adicionar.
- **Selo do cabeçalho:** "+N provas" abre um popover (primitivo `Popover` existente) com nome e data das outras.

- [ ] **Passo 1: Testes que falham:** render com 1 prova (sem selo, com botão Adicionar); com 3 provas (três linhas, rótulos de interesse em pt-BR); excluir chama `removeExamProfile` só depois da confirmação.
- [ ] **Passo 2:** rodar. Esperado: FAIL.
- [ ] **Passo 3:** implementar seguindo o DESIGN.md (tokens, alvos de 44 px, disclosures operáveis por teclado).
- [ ] **Passo 4:** `npm run test:unit`, `npm run check:types`, `npm run build`. Esperado: PASS.
- [ ] **Passo 5:** commit `feat(ui): tela Minhas provas e selo de outras provas`.

### Task 8: Demonstração com duas provas e E2E

**Arquivos:**

- Modificar: `src/demo/demo-generator.ts` (~L147): perfis BB Escriturário (`principal`, data atual da demo) e Caixa TBN (`normal`, data da demo + 75 dias)
- Criar: `tests/e2e/multi-exam.spec.js`
- Atualizar: os snapshots visuais afetados, seguindo `docs/VISUAL-TEST-POLICY.md`

- [ ] **Passo 1:** escrever o E2E. Partindo de um estado com uma prova, adicionar uma segunda Normal a 10 dias; ver que o cabeçalho passa a mostrar a nova prova em foco e que a explicação de prioridade de um tópico comum cita as duas; avançar o relógio do teste para depois da data e ver que o foco volta para a primeira e a segunda aparece como Realizada. Usar os helpers de `tests/e2e/helpers/app-state.js`.
- [ ] **Passo 2:** `npx playwright test tests/e2e/multi-exam.spec.js`. Esperado: FAIL.
- [ ] **Passo 3:** ajustar a demo; corrigir o que o E2E revelar.
- [ ] **Passo 4:** `npm run test:fast`, depois `npm run check:all`. Esperado: tudo verde; snapshots visuais atualizados só onde a demo mudou de propósito.
- [ ] **Passo 5:** commit `test(e2e): jornada com varias provas e demo com duas provas`.

### Task 9: Documentação

- [ ] Atualizar o README (item de funcionalidade "Várias provas com equilíbrio automático", de 1 a 2 frases), a Central de Ajuda (`src/ui/help/help-content.ts`: um tópico explicando interesse, foco e reta final) e o status do spec para "implementado".
- [ ] `graphify update .`, `npm run check:format`.
- [ ] Commit `docs: varias provas`.
