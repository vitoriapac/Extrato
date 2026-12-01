# Várias provas: foco escolhido à mão e "restantes" da prova em foco

Status: implementado em 01/12/2026

## Por quê

Quem tem mais de uma prova cadastrada não consegue escolher qual delas o app acompanha. Hoje o foco é sempre automático: a reta final vence e, fora dela, ganha a prova de maior peso. Isso trava três coisas:

- os pesos e o corte só podem ser editados na prova em foco;
- o cartão "Depois da prova" só aparece para a prova em foco;
- os "tópicos restantes" e o ritmo contam os tópicos de todas as provas, mas usam a data da prova em foco, e por isso o número fica inflado.

A spec de várias provas (`docs/superpowers/specs/*varias-provas*.md`, linha 144) já previa um seletor "Automática / cada prova", que nunca foi feito.

## Objetivos

- Escolher à mão qual prova fica em foco e poder voltar para a escolha automática.
- A prova escolhida vira o foco de verdade (opção A, escolhida pela autora). Isso vale para a Prontidão, o corte, os pesos editáveis, o cartão pós-prova, o horizonte das sugestões e a data do cabeçalho.
- "Tópicos restantes", ritmo e fator Prazo contam só os tópicos da prova em foco.

## Fora do escopo

- Painel com as provas lado a lado e prontidão geral misturada, como já dizia a spec anterior.
- Editor de pesos e corte dentro de cada prova fora do foco. Escolher a prova resolve isso.
- O que já está decidido no pré-edital: a Base continua contando todos os tópicos cadastrados.

## Anti-objetivos

- O plano confirmado não muda quando o foco muda. Vale a mesma regra de hoje para a troca automática.
- Com uma prova só, nada muda e o seletor não aparece.
- O foco manual não pode passar despercebido: enquanto ele vale, o cabeçalho mostra que a prova foi escolhida à mão e oferece a volta para a automática.
- Nada de 0% nem de contagem errada quando a prova em foco não tem tópicos marcados. Nesse caso, valem as regras de hoje para "sem tópicos".

## Abordagens

1. **A escolha troca o foco de verdade (escolhida).** Um campo `examFocusOverride` entra em `syncExamProfiles`: se ele aponta para uma prova válida, ela vira o foco. Caso contrário, vale `selectFocusExamId`. Tudo o que já segue `examFocusId`, `examBlueprint` e `examDate` passa a seguir a escolha sem mudança. Os pesos, o corte e o pós-prova ficam resolvidos pela própria troca de foco.
2. A escolha muda só o que é medido. Seria preciso separar a "prova vista" da "prova do plano" nos cerca de 58 usos de `examDate`. Ficou de fora pelo custo.
3. Sem seletor, com pesos e corte em cada prova e um cartão pós-prova para cada prova realizada. Ficou de fora porque traz mais tela e duas fontes de pesos.

## Design

### Estado

- Campo novo `examFocusOverride: string | null` em `AppState` (`src/core/types.ts`, ao lado de `examFocusId`):
  - padrão `null` em `src/state/defaults.ts`;
  - normalizado em `ensure-state-defaults.ts`: tudo o que não for string vira `null`;
  - persistido em `pickPersistentState` (`src/state/state-boundaries.ts`).
- Sem migração, porque o schema continua 39. Um backup antigo, sem o campo, entra como `null`.

### Regra do foco (`syncExamProfiles`, passo 3)

- O override vale quando aponta para uma prova que existe e não está arquivada, seja ativa ou realizada. Nesse caso, `focusId = examFocusOverride`.
- Quando ele aponta para uma prova removida ou arquivada, o override vira `null` e o foco volta para a regra automática de hoje.
- A prova escolhida passar da data não desfaz a escolha. É isso que deixa usar o pós-prova de uma prova que não seria o foco automático.
- A troca de foco por override segue o caminho que já existe (`applyFocusBlueprint` e `invalidateExamDerived`). O plano confirmado não muda.

### Ações

Ficam em `exam-profiles-sync.ts`:

- `setExamFocusOverride(state, id | null, today)`: grava o override e chama `syncExamProfiles`.
- A troca precisa levar os pesos e o corte editados da prova que sai do foco de volta para o perfil dela antes de aplicar o blueprint da nova prova. O passo 1 do sync já faz isso.

### Interface

- **Minhas provas** (`ExamProfilesPanel`, aba Metas):
  - Com mais de uma prova, cada prova fora do foco e não arquivada ganha o botão "Pôr em foco". Ele substitui o aviso "Pesos e corte: editáveis quando ela estiver em foco".
  - A prova em foco mostra "Em foco · escolhida" quando foi escolhida à mão e "Em foco · automática" quando não foi.
  - Com o foco manual, aparece "Voltar para automática".
- **Cabeçalho da Visão geral** (`ExamOthersBadge`):
  - Com o foco manual, o selo ganha a marca "escolhida".
  - O popover das outras provas ganha "Pôr em foco" em cada uma e "Voltar para automática".
- **Hoje:** o cartão "Depois da prova" continua seguindo o foco. Escolher uma prova realizada faz o cartão aparecer.

### "Restantes" da prova em foco

- `computeRitmo()` (`src/application/recommendations/study-candidate-service.ts:316`) passa a usar `examScopedTopics()` em vez de `activeTopics()`. Isso vale para:
  - o total;
  - os concluídos;
  - os concluídos recentes;
  - o histórico do burn-up. Os eventos de conclusão entram só quando o `topicId` está entre os tópicos da prova.
- Com isso, os "tópicos restantes" do resumo executivo (`build-executive-summary.ts:39`) e o fator Prazo da Prontidão ficam coerentes com a data da prova em foco.
- Prova com `allContent` continua contando tudo, porque o escopo dela já é tudo.

## Decisões minhas

- **Override que sobrevive à data:** a escolha só cai quando a prova é arquivada ou removida, ou quando a pessoa volta para a automática. Se caísse com a data, o pós-prova de uma prova fora do foco seria impossível.
- **Onde fica o seletor:** botões nas linhas de Minhas provas, onde se editam pesos e corte, e no popover do selo "+N provas", que já lista as outras provas. Não entra tela nova.
- **Escopo das sugestões:** o conjunto de tópicos do plano continua sendo a união das provas ativas (`planScopeTags`, `exam-scope.ts:19`). O equilíbrio entre provas não muda. A escolha muda a data, o horizonte e as medidas, não quais provas entram nas sugestões.
- **Prova realizada em foco:** "restantes", ritmo, Prazo e resumo executivo se comportam como hoje, quando o foco automático já cai numa prova realizada, ou seja, quando não há prova ativa. Não entra regra nova.
- **Tópicos sem marca:** contam em qualquer prova, como já fazem Retenção e Prontidão (`isTopicInExamScope`). O "restantes" usa o mesmo predicado, para não discordar das outras medidas. O teste deixa isso explícito.
- **Casos de borda do override:**
  - continua valendo quando a prova realizada volta a ser ativa porque a data mudou;
  - mostra "escolhida" mesmo quando coincide com a escolha automática;
  - volta a `null` quando sobra uma única prova não arquivada, porque aí o seletor some.
- **Histórico do burn-up:** `uniqueTopicsCompletedBetween` ganha um filtro opcional de `topicId`. Sem o filtro, o resultado é o mesmo de hoje, e os outros chamadores (fechamento semanal etc.) não mudam.
- **Outros usos de `computeRitmo`:** Diagnóstico, telas de planejamento e Prontidão passam a usar o mesmo total filtrado. Todos já usam a data da prova em foco.
- **Prova pré-edital escolhida:** o cabeçalho mostra a linha do pré-edital (Base, Este mês, Retenção). A Base continua contando tudo o que está cadastrado.
- **Prova de treino escolhida à mão:** é permitida. O anti-objetivo "Treino não toma o plano da Principal" vale para a escolha automática. A escolha manual é da pessoa, e a marca "escolhida" no cabeçalho deixa isso visível.

## Testes esperados

- Unidade de `syncExamProfiles` e `setExamFocusOverride`:
  - o override vence a reta final de outra prova;
  - o override para uma prova arquivada ou removida volta a `null` e o foco segue a regra automática;
  - o override para uma prova realizada se mantém;
  - "voltar para automática" restaura `selectFocusExamId`;
  - os pesos editados da prova que sai do foco ficam no perfil dela;
  - com uma prova só, nada muda;
  - override para a prova que seria a automática continua marcado como escolhido;
  - arquivar todas menos uma limpa o override.
- Persistência: `examFocusOverride` sobrevive a salvar e recarregar, e um backup sem o campo entra como `null`.
- Unidade de `computeRitmo`: com duas provas e tópicos marcados, o total e os concluídos são só os da prova em foco. Uma prova com `allContent` conta tudo, e um tópico sem marca conta em qualquer prova. Sem filtro, `uniqueTopicsCompletedBetween` devolve o mesmo que hoje.
- Painel: "Pôr em foco" aparece só com mais de uma prova e só nas provas fora do foco e não arquivadas. "Voltar para automática" aparece só com override.
- E2E: com duas provas, pôr a segunda em foco muda a data do cabeçalho e mostra "escolhida". Voltar para automática restaura a data anterior.
