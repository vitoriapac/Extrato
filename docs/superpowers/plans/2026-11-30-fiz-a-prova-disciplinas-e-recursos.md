# "Fiz a prova": nota por disciplina e recursos — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** registrar o gabarito preliminar por disciplina, com nota ponderada e mínimos, e acompanhar uma lista de recursos, sem deixar o cartão de Hoje mais pesado.

**Architecture:** o domínio (`post-exam.ts`) ganha detalhamento e recursos no `PostExamRecord`, normalização, nota ponderada pelas funções do simulado e resumo dos recursos. O cartão `PostExamCard` continua curto e abre dois diálogos novos (`dialog.tsx` primitivo): "Por disciplina" e "Recursos". O controlador `today-banners-controller.ts` passa ao modelo as disciplinas e blocos do edital e salva pelas mesmas rotas de hoje.

**Tech Stack:** TypeScript strict, Preact, Tailwind v4, esbuild, `node:test`, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-30-fiz-a-prova-disciplinas-e-recursos-design.md`

## Global Constraints

- Sem conta nova de nota: usar `weightedSimulationScore`, `subjectsBelowMinimum` e `blocksBelowMinimum` de `src/domain/exams/simulation-score.ts`.
- Sem migração de schema: os campos novos são opcionais e passam por `normalizePostExam`. O `CURRENT_SCHEMA_VERSION` fica 39.
- Textos exatos:
  - Parcial: `nota parcial · 3 de 5 disciplinas`.
  - Mínimo por disciplina: `Abaixo do mínimo em Português (45% de 50%)`. Por bloco: `Abaixo do mínimo no bloco Específicos (48% de 50%)`.
  - Rodapé da nota:
    - com detalhamento e pesos: `Pelo gabarito preliminar, com os pesos do edital: o resultado oficial pode mudar.`
    - com detalhamento e sem pesos: `Pelo gabarito preliminar: o resultado oficial pode mudar.`
    - sem detalhamento: o texto de hoje.
  - Resumo de recursos: `3 recursos · 1 enviado · prazo em 2 dias`. Usar `1 recurso` no singular, `prazo hoje` e nenhum trecho de prazo quando não houver prazo.
  - Situações: `Preparando`, `Enviado`, `Deferido`, `Indeferido`, com os valores `preparando | enviado | deferido | indeferido`.
  - Botões: `Detalhar por disciplina` e `Recursos`.
- O cartão sem detalhamento e sem recursos fica igual ao de hoje, mais o botão `Recursos` e, quando o edital tiver disciplinas com `subjectId`, o botão `Detalhar por disciplina`.
- Uma disciplina do edital sem `subjectId` fica fora da tabela.
- Em certo/errado, uma linha com acertos exige erros. Trocar o modo de pontuação não apaga os erros gravados.
- Salvar o detalhamento grava a soma em `total`, `correct` e `wrong`. Apagar o detalhamento mantém os totais.
- O detalhamento e os recursos vão para o `ArchivedExamCycle`. A Inteligência de Provas não muda.
- Regras do projeto:
  - pt-BR em toda a interface;
  - bundles só via `npm run build`;
  - testes novos registrados em `tests/config/test-tiers.json`;
  - inventário via `node scripts/audit-test-suite.mjs`;
  - `graphify update .` depois de mudar código;
  - nunca `git add -A`;
  - não tocar em `cloud-saas-provider.ts` nem em `entitlements.ts`.

## Review Focus

1. **Total por disciplina zero ou acertos maiores que o total:** a linha é descartada ou limitada, como já acontece no total geral, e nunca vira NaN. O teste fica na Tarefa 1.
2. **O edital muda depois de salvar** (uma disciplina removida do edital): a linha antiga continua contando na soma salva, mas não aparece na tabela. Ao reabrir e salvar, ela sai. Não pode quebrar o cartão. O teste fica na Tarefa 1 (modelo com breakdown de disciplina que não está no edital).
3. **Recurso sem número da questão:** não salva. O botão fica desabilitado até haver texto. O teste fica na Tarefa 3.
4. **Prova certo/errado com detalhamento:** a nota líquida ponderada tem de ser igual à do simulado com os mesmos números. O teste fica na Tarefa 1.
5. **Perfil de prova** (`examProfiles[].postExam`): o detalhamento e os recursos sobrevivem a `syncExamProfiles`. O teste fica na Tarefa 1.

---

### Task 1: Domínio — detalhamento, recursos e nota ponderada

**Files:**
- Modify: `src/core/types.ts`: `PostExamRecord` e `ArchivedExamCycle`.
- Modify: `src/domain/planning/post-exam.ts`: `normalizePostExam`, `buildPostExamModel`, `buildArchivedExamCycle` e o novo `summarizeAppeals`.
- Modify: `src/storage/backup-validator.ts`, só se ele validar os campos de `archivedExamCycles` item a item. Nesse caso, aceitar `breakdown` e `appeals` como arrays opcionais com no máximo 200 itens.
- Test: `tests/unit/post-exam-breakdown.test.js` (novo, FAST_GATE).

**Interfaces:**
- Produces:
  - `type PostExamAppealStatus = 'preparando' | 'enviado' | 'deferido' | 'indeferido'`
  - `interface PostExamBreakdownItem { subjectId: string; total: number; correct: number; wrong: number | null }`
  - `interface PostExamAppeal { id: string; question: string; subjectId: string | null; reason: string; status: PostExamAppealStatus }`
  - `PostExamRecord` ganha `breakdown?: PostExamBreakdownItem[]` e `appeals?: PostExamAppeal[]`; `ArchivedExamCycle` ganha os mesmos dois campos, obrigatórios (`[]` quando vazio).
  - `normalizePostExam(raw)`:
    - Descarta itens de `breakdown` sem `subjectId` ou com `total < 1`, limita `correct` ao total e `wrong` a `total - correct`.
    - Com `breakdown` não vazio, `total`, `correct` e `wrong` passam a ser as somas. Os erros só são somados quando todo item tem erros; caso contrário, `wrong` vem do campo bruto.
    - Descarta recursos com `question` vazia (após trim) ou com status fora da lista.
    - Corta `question` em 40 caracteres e `reason` em 280.
    - Gera um `id` com `uid('appeal')` quando faltar.
  - `buildPostExamModel({..., blueprintSubjects?: ExamBlueprintSubject[], blocks?: ExamBlockConfig[]})` devolve também:
    - `weighted: boolean`: há breakdown e algum peso entrou na conta;
    - `partial: { filled: number; total: number } | null`: `total` = disciplinas do edital com `subjectId`, `filled` = as que estão no breakdown; `null` quando não há breakdown ou quando todas foram preenchidas;
    - `belowMinimum: Array<{ kind: 'subject'; subjectId: string; score: number; minimum: number } | { kind: 'block'; blockName: string; score: number; minimum: number }>`;
    - `appeals: PostExamAppeal[]`.
  - Com breakdown, `estimate` = `round1(weightedSimulationScore({ total, correct, wrong, scoring, breakdown }, blueprintSubjects))`. Os mínimos usam `subjectsBelowMinimum` e `blocksBelowMinimum` com o mesmo objeto.
  - `summarizeAppeals(appeals: PostExamAppeal[], appealDaysLeft: number | null): string | null`: devolve `null` sem recursos; com recursos, o texto exato das Global Constraints. O trecho do meio conta só `enviado`, e é omitido quando há zero.
  - `buildArchivedExamCycle` copia `record.breakdown ?? []` e `record.appeals ?? []` (cópias rasas).

- [ ] **Step 1: Escrever os testes que falham** em `tests/unit/post-exam-breakdown.test.js`:
  - `normaliza detalhamento e grava a soma nos totais`: breakdown `[{subjectId:'pt',total:20,correct:15,wrong:5},{subjectId:'mat',total:10,correct:12,wrong:0}]` dá `total 30`, `correct 25`, e o item `mat` fica com `correct 10`.
  - `descarta linha sem subjectId ou com total zero`.
  - `recurso sem questão é descartado e status inválido também`; `question` com 50 caracteres é cortada em 40.
  - `nota ponderada igual à do simulado`, para `acertos` e para `certo-errado`: compara `model.estimate` com `round1(weightedSimulationScore(...))` usando os mesmos números e os pesos `{pt:1, mat:2}`.
  - `parcial com 3 de 5 disciplinas`: `model.partial` deep-equals `{filled:3,total:5}`; com as 5 preenchidas, `null`.
  - `abaixo do mínimo por disciplina e por bloco`: `pt` com `minScore 50` e 45% dá o item `{kind:'subject',subjectId:'pt',score:45,minimum:50}`; o bloco `Específicos` com `minScore 50` aparece com `blockName:'Específicos'`.
  - `disciplina fora do edital não quebra o modelo`: um breakdown com `subjectId:'velha'` gera estimate finito e não entra em `partial.filled`.
  - `summarizeAppeals`: 3 recursos com 1 enviado e 2 dias dá `'3 recursos · 1 enviado · prazo em 2 dias'`; 1 recurso, 0 enviados e prazo 0 dá `'1 recurso · prazo hoje'`; sem prazo dá `'1 recurso'`; lista vazia dá `null`.
  - `arquivamento leva detalhamento e recursos`: `buildArchivedExamCycle({ record })` traz `breakdown` e `appeals` com o mesmo conteúdo.
  - `perfil preserva detalhamento após syncExamProfiles`: monte o perfil como em `tests/unit/post-exam-cycle-with-profiles.test.js`, com `postExam.breakdown` e `postExam.appeals`, chame `syncExamProfiles` e confira que os dois continuam.
- [ ] **Step 2: Rodar e ver falhar**: `node --import ./scripts/ts-resolve-hook.mjs --test tests/unit/post-exam-breakdown.test.js`.
- [ ] **Step 3: Implementar** os tipos e as funções acima. Se `syncExamProfiles` ou `strategic.ts` copiarem `postExam` campo a campo, passe a usar `normalizePostExam`.
- [ ] **Step 4: Rodar e ver passar.** Depois rodar também `npm run test:unit`, `npm run check:types` e `npm run check:types:tests`.
- [ ] **Step 5: Commit** `feat(pos-prova): detalhamento por disciplina e recursos no dominio`.

### Task 2: Diálogo "Por disciplina" e cartão com nota ponderada

**Files:**
- Create: `src/ui/components/PostExamBreakdownDialog.tsx`.
- Modify: `src/ui/components/PostExamCard.tsx` e `src/ui/tabs/today/today-banners-controller.ts` (`renderPostExam`).
- Test: `tests/unit/post-exam-breakdown-dialog.test.js` (novo, FAST_GATE, render com `preact-render-to-string` como nos testes vizinhos) e `tests/e2e/post-exam-breakdown.spec.js` (novo, FULL).

**Interfaces:**
- Consumes: Tarefa 1 (`buildPostExamModel` com `blueprintSubjects` e `blocks`, e os campos `weighted`, `partial`, `belowMinimum` e `record.breakdown`).
- Produces:
  - `PostExamBreakdownDialog({ open, rows, net, blueprintSubjects, blocks, onSave, onClose })`, onde:
    - `rows: Array<{ subjectId: string; name: string; expectedQuestions: number }>`;
    - `onSave(breakdown: PostExamBreakdownItem[] | [])`.
  - `PostExamCardProps` ganha:
    - `subjectNames: Record<string, string>`;
    - `breakdownRows`, com o mesmo formato de `rows`; vazio esconde o botão;
    - `onSaveBreakdown(breakdown)`.
  - O controlador passa:
    - `blueprintSubjects: blueprint.subjects`;
    - `blocks: blueprint.blocks`;
    - nomes de `state.subjects` (`id → name`);
    - `breakdownRows`: disciplinas do edital com `subjectId`, na ordem do edital;
    - `onSaveBreakdown: b => save({ breakdown: b })`.

- [ ] **Step 1: Testes que falham**:
  - Unidade:
    - o diálogo já vem com `expectedQuestions` no campo de questões;
    - em `net` mostra a coluna de erros, e o salvar fica bloqueado com acertos sem erros (`aria-invalid` e mensagem `Informe os erros`);
    - a prévia da nota atualiza ao digitar;
    - o cartão com `partial {3,5}` mostra `nota parcial · 3 de 5 disciplinas`;
    - o cartão com `belowMinimum` mostra as duas linhas exatas;
    - o rodapé muda conforme `weighted`;
    - com `breakdownRows` vazio, não aparece o botão `Detalhar por disciplina`.
  - E2E, com `tests/e2e/fixtures` no padrão dos specs de pós-prova existentes (prova há 3 dias, edital com 2 disciplinas, pesos 1 e 2, mínimo 50 numa delas):
    - abrir o cartão, `Detalhar por disciplina`, preencher, salvar;
    - o cartão mostra a nota ponderada e o aviso de mínimo;
    - recarregar mantém.
- [ ] **Step 2: Ver falhar.**
- [ ] **Step 3: Implementar.**
  - Use o `Dialog` de `src/ui/primitives/dialog.tsx`.
  - Com detalhamento, os campos do cartão viram leitura: o formulário de três números mostra a soma com `readonly`, e um link `Editar por disciplina` substitui o botão `Calcular nota`.
  - Uma linha em branco (acertos vazios) não entra no `breakdown`.
- [ ] **Step 4: Ver passar.** Rodar também o e2e de pós-prova existente (grep por `Depois da prova` em `tests/e2e`), `test:unit` e os tipos.
- [ ] **Step 5: Commit** `feat(pos-prova): nota por disciplina com pesos e minimos`.

### Task 3: Diálogo "Recursos" e resumo no cartão

**Files:**
- Create: `src/ui/components/PostExamAppealsDialog.tsx`.
- Modify: `src/ui/components/PostExamCard.tsx` e `src/ui/tabs/today/today-banners-controller.ts`.
- Test: `tests/unit/post-exam-appeals-dialog.test.js` (novo, FAST_GATE) e `tests/e2e/post-exam-appeals.spec.js` (novo, FULL).

**Interfaces:**
- Consumes:
  - Tarefa 1: `PostExamAppeal`, `summarizeAppeals` e `model.appeals`;
  - Tarefa 2: as props `subjectNames` e `breakdownRows`, que dão as opções de disciplina.
- Produces:
  - `PostExamAppealsDialog({ open, appeals, subjectOptions, appealDeadline, appealDaysLeft, appealScheduled, onSave, onSaveAppeal, onScheduleAppeal, onClose })`, com `onSave(appeals: PostExamAppeal[])`.
  - O controlador passa `onSaveAppeals: a => save({ appeals: a })`.

- [ ] **Step 1: Testes que falham**:
  - Unidade:
    - adicionar fica desabilitado com a questão vazia;
    - mudar a situação de um item para `Enviado` atualiza o resumo;
    - remover um item tira ele da lista salva;
    - o prazo e o botão de agendar a tarefa da véspera aparecem dentro do diálogo;
    - o cartão mostra `summarizeAppeals(...)` quando há recursos e não mostra nada quando não há.
  - E2E:
    - abrir `Recursos`, adicionar a questão `42` em Português com o motivo `Duas alternativas corretas`;
    - mudar a situação para `Enviado`;
    - fechar e ver `1 recurso · 1 enviado` no cartão;
    - remover e ver o resumo sumir.
- [ ] **Step 2: Ver falhar.**
- [ ] **Step 3: Implementar.**
  - Cada item tem: campo `Questão`, select `Disciplina` (opcional, com a opção `—`), campo `Motivo` e select `Situação`.
  - A ordem é a de criação. O id vem de `ctx.uid('appeal')`, ou de `uid` em `src/core/utils.ts`.
  - Os campos de prazo e o agendamento da tarefa saem do cartão e vão para o diálogo. O cartão continua mostrando o texto do prazo que já existe (`O prazo termina hoje.` etc.), mesmo sem recursos. Ajustar os e2e existentes que preenchiam o prazo no cartão.
- [ ] **Step 4: Ver passar.** Rodar os e2e de pós-prova, `test:unit` e os tipos.
- [ ] **Step 5: Commit** `feat(pos-prova): lista de recursos com situacao`.

### Task 4: Documentação e gate

- [ ] Atualizar:
  - DESIGN.md: a seção do cartão "Depois da prova", com os dois diálogos;
  - README: um item;
  - Central de Ajuda (`src/ui/help/help-content.ts`): o tópico do pós-prova, se existir; se não existir, um parágrafo no tópico de provas;
  - o status do spec para "implementado".
- [ ] Rodar:
  - `graphify update .`;
  - `npm run build`;
  - `node scripts/audit-test-suite.mjs`;
  - `npx prettier --check` nos arquivos tocados (ignorar `DESIGN.md` e o spec, que já falhavam);
  - `npm run check:all`, em background (cerca de 40 min).
- [ ] Commit `docs: fiz a prova com disciplinas e recursos`.
