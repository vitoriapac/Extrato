# Plano de Implementação — Ciclo da Prova, Estratégia de Simulado e Constância

Data: 30/11/2026 · Schema atual: **v37** → alvo **v38**

## Visão geral

| Fase | Entrega | Impacto | Schema |
|---|---|---|---|
| 1 | Fluxo "Fiz a prova" + Inteligência de Provas + acurácia histórica + snapshot de segurança | Alto | Sim (v38) |
| 2 | Ordem e tempo no simulado + replanejamento consciente de tempo + migração para `.tsx` | Médio-Alto | Sim (v38) |
| 3 | Constância em janelas longas ("X de 12 semanas ativas") | Médio | Não |
| 4 | Transição "O edital saiu" (`preEdital` → pós-edital) + snapshot de segurança | Médio | Não |
| 5 | Filtro e agrupamento por norma/súmula no Caderno de Erros | Médio | Não |
| 6 | Ajuste da documentação | Necessário | Não |

```mermaid
flowchart LR
    F1["Fase 1: Fiz a prova"] --> M["Migração v37 para v38"]
    F2["Fase 2: Simulado e tempo"] --> M
    M --> F3["Fase 3: 12 semanas"]
    F3 --> F4["Fase 4: O edital saiu"]
    F4 --> F5["Fase 5: Norma e súmula"]
    F5 --> F6["Fase 6: Documentação"]
```

> [!IMPORTANT]
> As Fases 1 e 2 compartilham uma única migração (v37 → v38), o que evita rodar `npm run test:full` duas vezes. A documentação (Fase 6) é atualizada **no mesmo commit de cada fase**. A seção final só confere se nada ficou para trás.

## Diretriz transversal: o celular não pode ficar mais denso

Vale para 320px e 375px e preserva o que o commit `252d07b` entregou.

- Nenhuma fase adiciona card fixo na primeira dobra de Hoje.
- Fase 1: tudo dentro do `PostExamCard` (só aparece nos 60 dias após a prova) e do painel de projeção.
- Fase 2: os campos novos ficam recolhidos em "Estratégia e tempo (opcional)".
- Fase 3: uma linha compacta junto ao indicador de sequência.
- Fase 4: o botão só aparece com `preEdital === true`.
- Fase 5: um filtro na barra que o Caderno de Erros já tem.

---

## Fase 1 — "Fiz a prova", Inteligência de Provas e acurácia histórica

### Domínio
- `src/core/types.ts`
  - `PostExamRecord` ganha `projectedRangeAtExam?: { min: number; max: number } | null` e `archivedAt?: string | null`.
  - Novo `ArchivedExamCycle`, um retrato imutável com prova, data, corte, meta, nota preliminar, faixa projetada e prontidão no fechamento.
- [post-exam.ts](file:///c:/Users/vitor/Documents/Extrato/src/domain/planning/post-exam.ts): funções puras
  - `comparePostExamWithProjection(estimate, projectedRange)` → `inside | above | below` e diferença em p.p.
  - `buildArchivedExamCycle(...)`
  - `buildHistoricalExamFromPostExam(...)` gera um registro válido para `createExam`/`validateExam` ([exam.ts](file:///c:/Users/vitor/Documents/Extrato/src/domain/exam-intelligence/exam.ts)), com `source: 'manual'`, `coverage: 'unknown'`, `date`/`year`, `expectedQuestionCount` e `examTags`. Com `coverage: 'unknown'`, [exam-evidence.ts](file:///c:/Users/vitor/Documents/Extrato/src/domain/exam-intelligence/exam-evidence.ts) não conta a prova na incidência.
  - `summarizeProjectionAccuracy(archivedCycles)` responde a partir de 2 ciclos, por exemplo "Em 2 de 3 provas a nota real ficou dentro da faixa projetada".

### Aplicação: `src/application/exams/archive-post-exam-cycle.ts`
1. Grava um snapshot de segurança no backup automático (`BACKUP_INDEX_KEY`).
2. Salva o `ArchivedExamCycle` em `state.archivedExamCycles`. Sessões, questões e revisões ficam intactas.
3. Se "Registrar também na Inteligência de Provas" estiver marcado, valida `institution`, `examName`, `role` e `board`, verifica duplicidade por `examName` + `date` e grava em `state.exams`.
4. Limpa `examBlueprint.postExam` e leva o usuário à próxima prova-foco ou ao `preEdital`.

### Interface
- [PostExamCard.tsx](file:///c:/Users/vitor/Documents/Extrato/src/ui/components/PostExamCard.tsx) e [today-banners-controller.ts](file:///c:/Users/vitor/Documents/Extrato/src/ui/tabs/today/today-banners-controller.ts):
  - mostram a nota preliminar contra a faixa projetada;
  - oferecem "Arquivar ciclo e seguir para a próxima prova", com confirmação explícita, o checkbox pré-marcado e campos só para os metadados vazios.
- Painel de projeção: linha de acurácia histórica a partir de 2 ciclos.

---

## Fase 2 — Tempo no simulado, replanejamento e migração para `.tsx`

### Domínio
- Simulado ganha campos opcionais: `blockOrder?: string[]`, `timeShortageSubjectId?: string | null`, `blankByTimeCount?: number | null`.
- `src/domain/exams/simulation-pacing.ts`: `analyzeSimulationTimeCost(...)` calcula os pontos perdidos por falta de tempo (nos modos bruto e Cebraspe) e detecta se o problema se repete entre simulados.
- [post-simulation-replan.ts](file:///c:/Users/vitor/Documents/Extrato/src/domain/planning/post-simulation-replan.ts): se a queda na disciplina veio sobretudo de brancos por falta de tempo, o replanejamento não aumenta as horas de teoria e recomenda ajustar a ordem ou o ritmo de prova. Subir `POST_SIMULATION_REPLAN_VERSION`.

### Estado e migração
- [schema.ts](file:///c:/Users/vitor/Documents/Extrato/src/state/schema.ts): `CURRENT_SCHEMA_VERSION = 38`.
- `src/state/migrations.ts`: migração pura e sequencial que cria `archivedExamCycles: []` e normaliza os campos novos.
- `src/state/ensure-state-defaults.ts` e `src/storage/backup-validator.ts` passam a aceitar os campos novos.

### Interface
- [simulations-renderer.ts](file:///c:/Users/vitor/Documents/Extrato/src/ui/renderers/simulations-renderer.ts) e [simulations-tab-controller.ts](file:///c:/Users/vitor/Documents/Extrato/src/ui/tabs/questions/simulations-tab-controller.ts): os blocos alterados (edição, detalhamento e "Estratégia e tempo (opcional)") viram componentes Preact `.tsx`, com tokens, `<Icon />` e WCAG AA.
- `performance-simulations-renderer.ts`: resumo do custo de tempo e da recorrência.

---

## Fase 3 — Constância em 12 semanas

- [study-streak.ts](file:///c:/Users/vitor/Documents/Extrato/src/domain/analytics/study-streak.ts) / `consistency.ts`: `calculateRollingWeeksConsistency({ activeDates, today, windowWeeks = 12 })` usando `src/core/dates.ts`. O mínimo semanal vem de `metas.consistenciaSemanal`. As semanas anteriores ao primeiro registro não contam.
- View-model de cabeçalho ou desempenho: linha "X de 12 semanas ativas" com `<Icon name="calendar-check" size={14} />`.

---

## Fase 4 — "O edital saiu"

- `src/application/exams/publish-edital-transition.ts`:
  1. Gera uma prévia em memória com [post-edital-diff.ts](file:///c:/Users/vitor/Documents/Extrato/src/domain/exams/post-edital-diff.ts) (tópicos incluídos, removidos e alterados).
  2. Na confirmação: grava um snapshot de segurança, sai do `preEdital`, define `examDate` e recalibra as metas.
- `src/ui/tabs/goals/`: botão "O edital saiu", visível só com `preEdital === true`.

---

## Fase 5 — Norma e súmula no Caderno de Erros

- [error-notebook-engine.ts](file:///c:/Users/vitor/Documents/Extrato/src/domain/notebook/error-notebook-engine.ts): função pura que extrai e agrupa o diploma do campo `reference` (CF, Lei nº, Decreto, Súmula/STF/STJ, CP, CPC, CTN, CLT). Referências que não forem reconhecidas vão para "Outras".
- [ErrorNotebookView.tsx](file:///c:/Users/vitor/Documents/Extrato/src/ui/views/ErrorNotebookView.tsx): filtro "Por norma / súmula", com contagem de cards pendentes por diploma.

---

## Fase 6 — Ajuste da documentação

> [!WARNING]
> Desalinhamento encontrado: [ARCHITECTURE.md](file:///c:/Users/vitor/Documents/Extrato/ARCHITECTURE.md) (linha 268) diz que o schema atual é **v35**, mas o código está em **v37**. A correção já entra nesta fase, com o histórico de v36, v37 e v38.

### Documentos a atualizar

| Documento | Ajuste | Fase |
|---|---|---|
| [ARCHITECTURE.md](file:///c:/Users/vitor/Documents/Extrato/ARCHITECTURE.md) | Schema v35 → v38 (v36, v37 e v38 documentados); `archivedExamCycles`; vínculo pós-prova → `exams` com `coverage: 'unknown'`; novos módulos `archive-post-exam-cycle.ts`, `publish-edital-transition.ts` e `simulation-pacing.ts`; componentes `.tsx` de simulado na seção "Migração incremental para Preact" | 1, 2, 4 |
| [README.md](file:///c:/Users/vitor/Documents/Extrato/README.md) | Recursos: ciclo pós-prova com arquivamento, estratégia de tempo no simulado, 12 semanas ativas, "O edital saiu" e filtro por norma | 1–5 |
| [PROJECTION-EVIDENCE-CONTRACT.md](file:///c:/Users/vitor/Documents/Extrato/docs/PROJECTION-EVIDENCE-CONTRACT.md) e [projecao-atingimento-contrato.md](file:///c:/Users/vitor/Documents/Extrato/docs/projecao-atingimento-contrato.md) | Regra da acurácia histórica: mínimo de 2 ciclos, faixa congelada em `projectedRangeAtExam` e nenhum ajuste automático de pesos | 1 |
| [STRATEGIC-CYCLE.md](file:///c:/Users/vitor/Documents/Extrato/docs/STRATEGIC-CYCLE.md) | Encerramento do ciclo (arquivar, registrar a prova, seguir para a próxima) e entrada simétrica pelo "O edital saiu" | 1, 4 |
| [RECOVERY-EXECUTION.md](file:///c:/Users/vitor/Documents/Extrato/docs/RECOVERY-EXECUTION.md) / [PLANNING-SUSTAINABILITY.md](file:///c:/Users/vitor/Documents/Extrato/docs/PLANNING-SUSTAINABILITY.md) | Replanejamento pós-simulado separa falta de tempo de lacuna de conteúdo | 2 |
| [CADERNO-ERROS-SM2-CONTRATO.md](file:///c:/Users/vitor/Documents/Extrato/docs/CADERNO-ERROS-SM2-CONTRATO.md) | Agrupamento por diploma e o que acontece com referências não reconhecidas | 5 |
| [INFORMATION-OWNERSHIP.md](file:///c:/Users/vitor/Documents/Extrato/docs/INFORMATION-OWNERSHIP.md) | Responsável por cada informação nova: acurácia (Projeção), custo de tempo (Simulados), 12 semanas (cabeçalho/Desempenho) | 1–3 |
| [MICROCOPY-CONTRACT.md](file:///c:/Users/vitor/Documents/Extrato/docs/MICROCOPY-CONTRACT.md) | Textos novos sem culpa e sem promessa de aprovação ("Arquivar ciclo", "O edital saiu", "X de 12 semanas ativas") | 1–4 |
| [DEMO-SCENARIO.md](file:///c:/Users/vitor/Documents/Extrato/docs/DEMO-SCENARIO.md) | Dados de demo para os campos de tempo do simulado e para as referências normativas, se a Demo for alterada | 2, 5 |
| `src/ui/help/help-content.ts` | Tópicos de ajuda: "Depois da prova", "Estratégia de tempo no simulado", "Constância em 12 semanas" | 1–3 |
| [TEST-SUITE-INVENTORY.md](file:///c:/Users/vitor/Documents/Extrato/docs/TEST-SUITE-INVENTORY.md) | Novos arquivos de teste e seus tiers (lido por `scripts/audit-test-suite.mjs`) | 1–5 |
| [O-QUE-FALTA-IMPLEMENTAR.md](file:///c:/Users/vitor/Documents/Extrato/docs/O-QUE-FALTA-IMPLEMENTAR.md) | Entra como pendência ativa no início; sai quando a fase é concluída | Início/fim |
| [PLANOS-CONCLUIDOS.md](file:///c:/Users/vitor/Documents/Extrato/docs/PLANOS-CONCLUIDOS.md) | Registro da entrega com critérios de aceite, ao final | Fim |
| [recomendacoes-futuras.md](file:///c:/Users/vitor/Documents/Extrato/docs/recomendacoes-futuras.md) | Ideias descartadas (parser QC/TEC e modo pré-edital separado) com o motivo | Início |
| [docs/README.md](file:///c:/Users/vitor/Documents/Extrato/docs/README.md) | Link para este plano em `docs/superpowers/plans/` enquanto estiver ativo | Início |

### Onde o plano fica no repositório
- Durante a execução: `docs/superpowers/plans/2026-11-30-ciclo-prova-simulado-constancia.md`.
- Depois de concluído: mover para `docs/arquivo/` e registrar em `PLANOS-CONCLUIDOS.md`.

### Como validar a documentação
Pelo `AGENTS.md`, mudança só em Markdown se valida revisando as referências. Ainda assim:
- conferir que os links relativos abrem;
- rodar `node scripts/audit-test-suite.mjs` depois de atualizar `TEST-SUITE-INVENTORY.md`;
- procurar menções antigas: `v35`, `v37`, "Depois da prova" sem o arquivamento.

---

## Validação técnica

1. `npm run test:fast`, com testes novos para:
   - `post-exam` (calibração, arquivamento, `buildHistoricalExamFromPostExam`, `summarizeProjectionAccuracy`);
   - `simulation-pacing` e `post-simulation-replan`;
   - `rolling-weeks-consistency` em `TZ=UTC` e `TZ=America/Sao_Paulo`;
   - `publish-edital-transition` (prévia sem efeitos colaterais e aplicação confirmada);
   - agrupamento por norma no `error-notebook-engine`;
   - migração v37 → v38 a partir de schemas legados e `backup-validator`.
2. Classificar os testes novos em `tests/config/test-tiers.json` e rodar `node scripts/check-test-tiers.mjs`.
3. `npm run check:types` e `npm run build`. Bundles não são editados à mão.
4. `npm run test:full`, obrigatório por causa da migração.
5. E2E direcionado para arquivar o ciclo e para simulado com falta de tempo, nos temas claro e escuro, a 320px e 375px.
6. Demo densa, se a Fase 2 ou a 5 alterar dados da Demo.
