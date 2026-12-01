# Pré-edital: cobertura, horas do mês e retenção

Status: implementado em 01/12/2026

## Por quê

Quem estuda antes de o edital sair passa meses, às vezes anos, sem data de prova. Hoje o pré-edital é só um rótulo: a contagem regressiva diz "aguardando o edital", e o resto do cabeçalho não diz se a preparação está avançando. Sem data, o que importa é quanto da base já foi vista, se o estudo do mês está em dia e se o que foi visto está ficando.

## Objetivos

- Com o pré-edital marcado e sem data de prova, o bloco "Data da prova" da Visão geral mostra três números no lugar de "aguardando o edital": cobertura da base, horas do mês e retenção.

## Fora do escopo

- Prontidão: sem data, o fator Prazo já fica fora da nota (`available: false`). Nada muda.
- Selo de fase: continua "Pré-edital".
- Campos novos, migração de schema e tela nova.
- Sem pré-edital e sem data: continua "defina a data da prova".
- Com data: a contagem regressiva continua como hoje.

## Anti-objetivos

- O bloco não pode crescer além de uma linha de texto no lugar da frase atual.
- Nenhum 0% enganoso: o que não tem dado diz que não tem.

## Abordagens

1. **Só o cabeçalho, com dados existentes (escolhida).** Os três números saem do que já existe: o status dos tópicos, as sessões e a meta de horas por dia da semana, e o fator Retenção da Prontidão.
2. Tela ou cartão próprio de pré-edital. Daria mais espaço, mas a Visão geral é um resumo visual e o que faltava era só o cabeçalho.
3. Base marcada à parte ou vinda de um edital anterior. A autora escolheu a base = tudo o que está cadastrado (opção A).

## Design

Linha no lugar de "aguardando o edital":

`Base 42% (126 de 300 tópicos) · Este mês 31 h de 60 h · Retenção 68%`

- **Base:** tópicos ativos (`activeTopics()`) cujo status não é "Não iniciado", sobre o total de tópicos ativos. Sem tópicos: `Base: cadastre os tópicos`.
- **Este mês:** minutos de sessões do mês civil corrente até hoje (mesma fonte de `summarizeStudyByDay`), comparados com a soma de `getAvailableMinutesForDate(metas, dia)` para cada dia do mês inteiro. A meta zerada mostra só as horas: `Este mês 31 h`. As durações usam `formatPlanMinutes`.
- **Retenção:** o `raw` do fator `retencao` de `computeApprovalMetrics()`, arredondado. Com `available: false`, aparece `Retenção: sem revisões ainda`.
- No celular, a linha quebra entre os itens, sem cortar.

## Decisões minhas

- **Meta de horas:** "Metas > mensal" conta tópicos concluídos, não horas. A meta do mês sai, então, das horas por dia da semana (`horasPorDia`, com recuo para `horasDiarias`), somadas em todos os dias do mês. É a mesma meta que a Agenda já usa.
- **Cobertura:** conta "Em andamento", "Revisão" e "Concluído" ("estudado pelo menos uma vez"). O "Conteúdo" do cabeçalho continua contando só os concluídos; as duas medidas respondem perguntas diferentes.
- **Retenção:** é a mesma conta do fator da Prontidão, para os dois lugares nunca discordarem.

## Testes esperados

- Unidade da função pura que monta os três números:
  - sem tópicos;
  - sem meta;
  - sem retenção;
  - mês com sessões fora do mês;
  - arredondamento.
- Unidade do controlador:
  - pré-edital sem data mostra a linha;
  - sem pré-edital mostra "defina a data da prova";
  - com data mostra a contagem.
- E2E: pré-edital marcado sem data mostra `Base`, `Este mês` e `Retenção` no cabeçalho.
