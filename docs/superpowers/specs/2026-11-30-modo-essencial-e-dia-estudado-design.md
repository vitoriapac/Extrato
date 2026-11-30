# Modo essencial por evidência e "Estudado no dia" na Agenda

Status: implementado em 30/11/2026

## Por quê

Quem estuda há anos abre o app cansado e precisa de três coisas: o que estudar agora, registrar rápido e saber se está melhorando. O app tem mais de 60 recursos, e a auditoria de 28/11 deu nota 2/4 em minimalismo. Duas mudanças atacam isso:

1. **Modo essencial por evidência.** Uma análise só aparece quando há dados que a sustentem. Até lá, ela ocupa uma linha dizendo o que falta. Isso reforça a honestidade sobre evidência que o produto já pratica.
2. **"Estudado no dia" na Agenda.** Hoje o calendário mostra só o que foi planejado. O aluno quer ver, dia a dia, quanto estudou, o quê e quantas questões fez, sem que o calendário fique pesado. A referência citada pela autora é o AprovadoApp; a ideia vem de lá, mas o visual segue o DESIGN.md do Extrato.

## Objetivos

- Uma única noção de "modo essencial", em vez dos dois mecanismos atuais (`experience-density.ts` e o botão `data-essential`).
- No modo essencial, cada análise avançada é liberada pela própria evidência e aparece sozinha quando ela é atingida.
- Ver na Agenda, por dia, as horas estudadas, as matérias e as questões, com o detalhe a um clique.

## Fora do escopo

- Esconder abas: as 8 abas continuam sempre visíveis (decisão da autora).
- Novos dados ou nova migração de schema: tudo sai de sessões, questões, revisões, simulados, fechamentos e provas que já existem.
- Mudar o Modo Analítico (completo): ele continua mostrando tudo.

## Anti-objetivos

- Uma análise bloqueada não pode deixar card vazio, gráfico zerado ou bloco alto: no máximo uma linha.
- O calendário do mês não pode ganhar mais de uma linha por dia nem cor nova.
- Ninguém pode ficar preso: toda análise bloqueada tem "Ver mesmo assim", e a busca (Ctrl+K) e os links diretos continuam abrindo a análise (comportamento atual de `revealAdvanced`).

## Parte 1: modo essencial por evidência

### Comportamento

- **Uma preferência só.** O estado inicial segue a regra atual de densidade: começa ligado para quem tem menos de 30 questões e menos de 14 dias de uso. Depois disso, vale o que a pessoa escolher em Preferências ("Modo Essencial" / "Modo Analítico"). O nome e o lugar do botão continuam os de hoje.
- **Modo essencial ligado:** cada bloco `data-advanced` tem um critério de evidência.
  - Critério **atingido**: o bloco aparece aberto, sem o botão "Mostrar …".
  - Critério **não atingido**: o bloco fica escondido e, no lugar dele, aparece uma linha: `Retenção por tópico · libera com 10 revisões concluídas (você tem 4)   Ver mesmo assim`. "Ver mesmo assim" abre o bloco só naquela visita.
- **Modo analítico:** tudo aberto, como hoje.
- **Aviso de liberação:** quando um bloco passa de bloqueado para liberado, aparece uma vez o aviso (toast) `Nova análise liberada: Retenção por tópico`. A lista do que já foi avisado fica na preferência do navegador, no mesmo lugar da preferência do modo, para não repetir. Liberações em lote (por exemplo, ao importar um backup) viram um aviso só: `3 análises liberadas`.
- Não há volta para o bloqueio: se a evidência cair (por exemplo, a pessoa apagou simulados), o bloco continua visível. *Decisão minha:* esconder de novo algo que a pessoa já viu é confuso.

### Critérios (aprovados pela autora)

| Bloco (`data-advanced`) | Libera com |
|---|---|
| Análise por tópico e erros | 50 questões |
| Mapa de lacunas | 100 questões |
| Banca, ritmo e refeitas | 100 questões |
| Matriz Edital × Domínio | edital configurado (blueprint com disciplinas) e 50 questões |
| Retenção por tópico | 10 revisões concluídas |
| Estudo e sessões | 4 semanas com sessões registradas |
| Cronobiologia | 4 semanas com sessões registradas |
| Resumo, diagnóstico e replanejamento (simulado) | 1 simulado |
| Replanejamento pós-simulado | 3 simulados |
| Cenários "E se?" | 3 simulados |
| Retratos e histórico de decisões | 2 fechamentos semanais |
| Inteligência da prova | 1 prova histórica registrada |

- "Questões" é a soma de questões resolvidas (a mesma conta de `essentialGraduation`).
- "Semanas com sessões" são semanas civis distintas, no fuso local, com ao menos uma sessão.
- O histórico de adaptações e as metas avançadas (`goals-renderer`, `strategic-execution-renderer`, `study-plan-builder-controller`) seguem a regra mais próxima. *Decisão minha:* "histórico de adaptações" e os retratos usam 2 fechamentos semanais; metas e execução estratégica usam 4 semanas com sessões. Quem constrói pode ajustar caso o bloco mostre outra coisa.
- Os limites ficam numa tabela única no domínio, perto de `experience-density.ts`, com um texto pt-BR para cada unidade ("questões", "revisões concluídas", "semanas com sessões", "simulados", "fechamentos semanais", "prova histórica registrada").

### Onde mexe

- `src/domain/analytics/experience-density.ts`: a função pura `evaluateAdvancedUnlocks(state, today)` devolve, para cada chave de bloco, `{ unlocked, have, need, unitLabel }`. Ela é a fonte única de verdade, e o perfil de densidade passa a usá-la.
- `src/ui/essential-mode.ts`: `decorateAdvancedReveals` deixa de pôr "Mostrar …" e passa a pôr a linha de bloqueio, ou nada quando o bloco está liberado. `revealAdvanced` continua como está.
- Os blocos `data-advanced` ganham uma chave estável (`data-advanced-key`), sem depender do texto do rótulo.
- O renderizador geral reaplica a decoração a cada render, para que uma liberação apareça sem recarregar a página.

## Parte 2: "Estudado no dia" na Agenda (opção A, aprovada)

### Célula do mês

- Abaixo das atividades planejadas, a célula ganha uma linha discreta: `2h10 · 35q`, com fonte mono pequena e cor de texto secundária. Não há cor nova nem barra.
- Dia sem estudo: a linha não aparece.
- Celular (abaixo de 760px): só as horas (`2h10`).
- Para não aumentar a altura da célula, a linha de estudo usa a vaga de uma das 3 atividades visíveis quando o dia tem estudo: `maxEventsPerDay` cai para 2 nesses dias, e o "+N mais" já existe.
- O `aria-label` da célula inclui a frase "estudou 2 h 10 min e 35 questões". O formato das durações segue `formatPlanMinutes`.

### Gaveta do dia (já existe)

- Uma seção nova, "Estudado", no topo da gaveta, antes das atividades:
  - total do dia: horas, questões e acerto;
  - uma lista por matéria, com tempo e questões (`Português · 1 h 20 min · 20 questões, 75%`), ordenada por tempo;
  - simulado do dia, se houver, numa linha com a nota.
- Dia sem nada estudado: "Nada registrado neste dia", sem botão. Em dia futuro, a seção não aparece.

### Semana

- A visão de semana segue a mesma regra da célula, com uma linha `2h10 · 35q` por dia. *Decisão minha,* para manter coerência.

### Dados

- A função pura `summarizeStudyByDay(state, fromISO, toISO)` agrega sessões e questões por data civil local. O resultado traz minutos, questões, acertos e, por matéria, minutos e questões. Ela é chamada uma vez por mês renderizado, e não por célula.
- As sessões contam pela data de início. Questões sem data não entram.

## Decisões minhas depois da revisão do construtor

- **Bloco fora da tabela:** fica sempre liberado. Quem constrói lista todos os `data-advanced` existentes. Se algum não couber nas regras acima, entra com o critério mais próximo; na falta de um, fica liberado, e isso vai anotado no plano.
- **"Ver mesmo assim":** a escolha vale até recarregar a página. O conjunto de blocos abertos fica guardado na memória do controlador, então um novo render não esconde de novo o bloco aberto. Não é gravado no navegador.
- **Aviso de liberação:**
  - Só aparece com o modo essencial ligado.
  - Na primeira execução da versão nova, tudo que já está liberado entra em silêncio na lista de avisados. Quem já usa o app não recebe uma rajada de avisos.
  - No modo analítico a lista não muda. Ao voltar para o essencial, a lista é atualizada em silêncio antes de o próximo aviso ser calculado.
- **Preferência antiga:** o valor `studytrack.essential` já gravado continua valendo e é a preferência única. Sem valor gravado, vale a regra de densidade (30 questões / 14 dias). Não precisa de migração de dados.
- **Simulado no dia:**
  - Conta pela data do simulado.
  - Na gaveta, aparece numa linha própria.
  - Não entra na soma de questões nem no acerto do dia, para não contar duas vezes. A linha da célula também não o inclui.
- **Célula com estudo:** o "+N mais" conta todas as atividades que ficaram de fora, inclusive a terceira. A visão de semana mostra sempre a linha de estudo e mantém o limite de atividades que tem hoje.
- **Contagens:**
  - "Revisões concluídas" é o total acumulado.
  - "4 semanas com sessões" é o total de semanas distintas, não precisam ser seguidas.
  - "Fechamentos semanais" são os fechamentos salvos em `weeklyCloseSnapshots`.

## Testes esperados

- Unidade: `evaluateAdvancedUnlocks` em cada limite (abaixo, exato e acima) e com estado vazio; o aviso de liberação disparado uma vez só e agrupado em lote.
- Unidade: `summarizeStudyByDay` com virada de dia em São Paulo, sessão sem matéria, questões sem data e várias matérias no mesmo dia.
- E2E:
  - modo essencial com demonstração vazia: as linhas de bloqueio aparecem e "Ver mesmo assim" abre o bloco;
  - demonstração cheia: nenhuma linha de bloqueio;
  - a célula do mês mostra `h · q`, e a gaveta mostra a seção "Estudado";
  - no celular a 320px, a célula não estoura, e a grade continua rolando como hoje.
- Visual: os snapshots afetados da Agenda e das abas com análises são atualizados conforme a política do projeto.

## Deixado para quem constrói

- O texto exato das linhas de bloqueio, dentro do padrão acima.
- Onde guardar a lista de liberações já avisadas, desde que seja por navegador e tolere armazenamento indisponível.
