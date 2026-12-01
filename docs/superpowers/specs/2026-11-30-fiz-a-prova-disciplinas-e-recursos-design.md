# "Fiz a prova": nota por disciplina e recursos

Status: implementado em 01/12/2026

## Por quê

Nos dias depois da prova, o concurseiro confere o gabarito preliminar, quer saber se passou do corte e se ficou abaixo do mínimo em alguma matéria, e corre atrás dos recursos dentro do prazo. Hoje o cartão "Depois da prova" aceita só três números para a prova inteira (questões, acertos e erros) e avisa que a nota é "sem pesos por disciplina". O recurso se resume a um prazo final e uma tarefa na véspera. Esta mudança completa o ciclo pós-prova que ficou parcial.

## Objetivos

- Registrar acertos (e erros, quando for certo/errado) por disciplina do edital e ver a nota com os pesos do edital, inclusive o mínimo eliminatório por disciplina e por bloco.
- Acompanhar as questões de recurso numa lista, para não perder nenhuma até o prazo.
- Levar o detalhamento e os recursos para o histórico da prova quando o ciclo é encerrado.

## Fora do escopo

- Simular a nota caso uma questão seja anulada ou tenha o gabarito alterado (a autora escolheu só a lista, opção A).
- Guardar a alternativa marcada ou as regras de anulação da banca.
- Mudar o cartão para a aba Provas.

## Anti-objetivos

- A Visão geral não pode ficar mais pesada: o cartão continua curto, e o detalhe abre à parte.
- Quem não quer detalhar não vê nada novo além de dois botões.
- Nenhuma conta nova de nota: a nota ponderada e os mínimos usam as funções que o simulado já usa.

## Abordagens consideradas

1. Tudo dentro do cartão: tabela por disciplina e lista de recursos no próprio cartão. É simples, mas o cartão domina a Visão geral por semanas numa prova com muitas matérias.
2. **O cartão resume e o detalhe abre à parte (escolhida).** O cartão mostra nota, corte, meta e uma linha de recursos; "Detalhar por disciplina" e "Recursos" abrem janelas próprias.
3. Uma tela na aba Provas. Dá mais espaço, mas tira o registro de onde a pessoa já está e cria mais um lugar para procurar.

A autora escolheu a 2: a Visão geral fica leve, e o detalhe está a um clique.

## Design

### Cartão "Depois da prova" (Visão geral)

- Continua com o formulário de três números quando não há detalhamento.
- Com detalhamento salvo, os três campos viram leitura (a soma das disciplinas) e a nota passa a ser a ponderada. O aviso "sem pesos por disciplina" sai e dá lugar a "pelo gabarito preliminar, com os pesos do edital".
- Se alguma disciplina ou bloco ficar abaixo do mínimo, uma linha avisa: `Abaixo do mínimo em Português (45% de 50%)`.
- Dois botões: "Detalhar por disciplina" (só quando o edital tem disciplinas) e "Recursos".
- Uma linha de resumo dos recursos quando houver algum: `3 recursos · 1 enviado · prazo em 2 dias`.

### Janela "Por disciplina"

- Uma linha por disciplina do edital, na ordem do edital: nome, questões (já vem preenchido com `expectedQuestions`, editável), acertos e, em certo/errado, erros.
- Embaixo: a nota ponderada e as disciplinas ou blocos abaixo do mínimo, atualizados enquanto a pessoa digita.
- Salvar grava o detalhamento; os totais do registro passam a ser a soma.
- Uma disciplina deixada em branco não entra na conta.
- O mesmo componente de linha do formulário de simulado por disciplina, se ele puder ser reaproveitado.

### Janela "Recursos"

- Uma lista de questões. Cada item tem: número da questão (texto livre, por exemplo "42" ou "42 – tipo B"), disciplina (opcional, das disciplinas do edital), motivo (texto curto) e situação.
- Situações: Preparando, Enviado, Deferido, Indeferido. "Deferido" cobre anulação e troca de gabarito; a nota não muda sozinha.
- Adicionar, editar e remover itens. Ordem: a de criação.
- O prazo final e a tarefa da véspera, que já existem, passam a morar nesta janela também, e o cartão continua mostrando o prazo.

### Dados

- `PostExamRecord` ganha dois campos opcionais:
  - `breakdown`: lista de `{ subjectId, total, correct, wrong }`;
  - `appeals`: lista de `{ id, question, subjectId, reason, status }`.
- `normalizePostExam` valida os dois. Um item inválido é descartado. Os acertos nunca passam do total, como já acontece hoje.
- A nota usa `weightedSimulationScore` com o detalhamento e as disciplinas do edital. Os mínimos usam `subjectsBelowMinimum` e a função equivalente por bloco.
- Encerrar o ciclo copia `breakdown` e `appeals` para o `ArchivedExamCycle`.
- O registro vale também para o perfil de prova (`examProfiles[].postExam`), como acontece hoje.

## Decisões minhas depois da revisão do construtor

- **Totais gravados:** salvar o detalhamento grava a soma em `total`, `correct` e `wrong` do registro. Quem já lê esses campos (modelo do cartão, arquivamento, prova histórica, perfil) continua funcionando sem mudança. Apagar o detalhamento mantém os totais da última soma, e eles voltam a ser editáveis.
- **Detalhamento parcial:** se alguma disciplina do edital ficou em branco, a nota aparece com o aviso `nota parcial · 3 de 5 disciplinas`. A comparação com o corte e a meta continua aparecendo, mas com esse aviso ao lado.
- **Rótulo dos pesos:** "com os pesos do edital" aparece só quando o edital tem pesos e eles entraram na conta. Sem pesos, o texto diz "pelo gabarito preliminar".
- **Disciplina do edital sem `subjectId`:** fica fora da tabela. "Detalhar por disciplina" só aparece quando ao menos uma disciplina do edital tem `subjectId`.
- **Erros em certo/errado:** numa linha com acertos preenchidos, o campo de erros é obrigatório. Isso evita que um vazio vire zero e infle a nota líquida. Trocar o modo de pontuação depois não apaga os erros gravados.
- **Prova histórica:** o detalhamento e os recursos ficam só no `ArchivedExamCycle`. A Inteligência de Provas não ganha campo novo agora.
- **Mínimo por bloco:** os blocos vêm de `examBlueprint.blocks`, e o aviso usa o nome do bloco: `Abaixo do mínimo no bloco Específicos (48% de 50%)`.

## Deixado para quem constrói

- Se a convenção do projeto pedir subir o schema para campos opcionais novos (v40), sobe. Senão, basta normalizar.
- O texto exato dos botões e das linhas de resumo, dentro do padrão acima.

## Testes esperados

- Unidade:
  - `normalizePostExam` com detalhamento e recursos válidos e inválidos;
  - nota ponderada igual à do simulado com os mesmos números;
  - mínimo por disciplina e por bloco;
  - o arquivamento leva os dois campos.
- E2E:
  - preencher por disciplina e ver a nota ponderada e o aviso de mínimo no cartão;
  - adicionar, editar e remover um recurso e ver o resumo no cartão;
  - o cartão sem detalhamento continua igual ao de hoje.
