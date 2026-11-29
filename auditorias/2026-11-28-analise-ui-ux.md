# Análise de UI e UX: Extrato de Estudos (28/11/2026)

Skills usadas: impeccable (critique), design-audit, ui-ux-pro-max e craft (critique).
Nada no código foi alterado por esta análise.

⚠️ Análise degradada para o padrão do impeccable: feita em um único contexto, sem os dois avaliadores isolados que ele pede.

## Como foi verificado

- Telas reais da demonstração em 1440, 820 e 390 px; tema claro e escuro no computador; primeiro acesso vazio.
- Detector do impeccable em `index.html` e `src/ui`: nenhum achado.
- axe nas 8 abas, nos dois temas (só a visão inicial de cada aba): nenhuma violação.
- Não testado: leitor de tela, dispositivo físico, fluxos de erro de formulário, a maioria dos modais, subabas no tema escuro e no tablet.

## Veredito

A identidade é própria e coerente: a metáfora do extrato (musgo, serifa nos saldos, mono nos números, linhas de razão) não serviria igual a outro produto. O problema principal não é estética, é **densidade**: muita coisa certa disputando atenção, e a ação diária fica abaixo de cabeçalhos, indicadores e explicações.

### O que funciona

1. **Próxima ação** na Visão geral: uma tarefa, um tempo, um botão laranja.
2. **Primeiro acesso**: quatro passos em linhas, um botão principal e a promessa de privacidade.
3. **Honestidade dos dados**: janela, evidência e confiança sempre escritas; estado nunca só por cor nos selos.
4. **Paleta de comandos** (Ctrl+K): ações claras e navegação por teclado.

### Nota heurística (Nielsen)

| # | Heurística | Nota (0–4) | Principal ponto |
|---|---|---|---|
| 1 | Visibilidade do estado | 3 | Dois valores de Prontidão ao mesmo tempo |
| 2 | Linguagem do usuário | 2 | "Atividade elegível", "pré-requisitos", "teto", títulos longos |
| 3 | Controle e liberdade | 3 | Desfazer e prévias bem aplicados |
| 4 | Consistência | 3 | Dobras e barras de seção ainda diferem entre abas |
| 5 | Prevenção de erro | 3 | Prévia antes de salvar |
| 6 | Reconhecer em vez de lembrar | 3 | Dobras sem seta |
| 7 | Eficiência | 3 | Atalhos e lançamento expresso |
| 8 | Minimalismo | 2 | Repetição de pendências e telas de 4 a 7 alturas |
| 9 | Recuperação de erros | n/a | Não exercitada |
| 10 | Ajuda | 3 | Central pesquisável |
| | **Total** | **25/36** | Bom, no limite inferior |

Carga cognitiva: alta (4 ou mais itens do checklist falham) em Agenda, Planejamento e Questões; baixa no primeiro acesso.

## Fase 1: crítico (atrapalha ou engana)

| # | Onde | Problema | Sugestão | Esforço |
|---|---|---|---|---|
| 1.1 | Desempenho › Ritmo | O mapa de atividade abre em novembro do ano anterior, só com células vazias; as semanas recentes ficam fora da tela (`.heatmap-grid-wrap`, `scrollLeft` 0 de 1483/910). O DESIGN.md manda abrir no dado mais recente. | Rolar até o fim ao montar. | P |
| 1.2 | Cabeçalho | **62/100** grande (último fechamento) e **49/100** pequeno (hoje). Desempenho mostra 49 grande. O aluno não sabe qual é o seu. | Um número principal com rótulo ("Último fechamento · 22/11") e o de hoje com a variação ao lado, no mesmo tamanho de leitura em todas as telas. | M |
| 1.3 | Hoje | Três começos concorrendo: "Iniciar" do plano, "Montar o ciclo na Central do Ciclo" (cheio) e "Iniciar" da Sessão livre. | Só o "Iniciar" do primeiro bloco fica cheio; ciclo vira link; Sessão livre recolhida. | P |
| 1.4 | Hoje | "Revisão de hoje: 1 h 56 min · teto 15 min" parece contradição; a Agenda fala em "330 de 180 min". | Dizer primeiro o que fazer: "Hoje: 15 min de revisão. Há 1 h 56 min na fila." Usar a mesma unidade nas duas abas. | P |
| 1.5 | Celular, Questões | O registro diário (lançamento expresso) fica depois de 4 botões e 5 blocos de indicadores, cerca de uma tela e meia abaixo. | Formulário primeiro; indicadores em uma faixa de 2 ou recolhidos; ações secundárias em "Mais ações". | M |
| 1.6 | Celular, todas as abas | Faixa de demonstração, barra de 5 botões e cabeçalho quase vazio ocupam ~215 px antes do título; na Visão geral a Próxima ação começa a ~510 px. "Instruções" aparece ali e também em "Mais". | Juntar busca e menu no cabeçalho compacto; mover Dados, Tema, Preferências e Instruções para "Mais"; encurtar o cabeçalho hero no celular. | M |
| 1.7 | Hoje vazio | "Nenhuma atividade elegível para o tempo disponível. Confira os pré-requisitos" não leva a lugar nenhum. | Estado vazio com um botão: "Montar meu plano" (ou o passo que falta). | P |

## Fase 2: refinamento (deixa lento)

| # | Onde | Problema | Sugestão | Esforço |
|---|---|---|---|---|
| 2.1 | Agenda | Título, botões, link explicativo, "Filtros", barra de seções e 3 indicadores vêm antes do conteúdo; o calendário fica muito abaixo. | Uma linha com seções e filtros; explicação como "?" ao lado do título. | M |
| 2.2 | Agenda, Visão geral, Hoje | "9 pendências atrasadas" aparece várias vezes na mesma tela e nas vizinhas. | Um lugar por tela, com a ação junto. | M |
| 2.3 | Agenda | Títulos longos e quase iguais ("Tarefas de estudo e revisões atrasadas / de hoje / a partir de hoje"). | "Atrasadas", "Hoje", "Próximas". | P |
| 2.4 | Planejamento | Cerca de 4 telas; "Redistribuir saldo pendente" aparece duas vezes; a Central do Ciclo, destino de um botão de Hoje, está no fim; "Ajustar metas" fica solto fora de um cartão. | Um só botão de redistribuir; Central do Ciclo como subaba; dobra dentro de cartão. | M |
| 2.5 | Desempenho vazio | Três colunas dizendo que não há dados, filtros de período e atalhos de teclado sem nada para filtrar. | Um estado vazio único com o que registrar e o botão. | P |
| 2.6 | Questões | Uma página só para questões e simulados, com 10 linhas de tabela entre eles. | Subabas Questões / Simulados / Análises, como nas outras áreas. | M |
| 2.7 | Disciplinas | Linhas sem "Acerto · 30 dias" deslocam a barra de progresso; as colunas não alinham. | Colunas de largura fixa, com "—" quando não há dado. | P |
| 2.8 | Disciplinas | "Abrir tópicos" repetido 17 vezes. | Linha inteira clicável com seta; manter o menu "…". | P |
| 2.9 | Disciplinas, celular | 15 alvos de 24 px no toque; o padrão do projeto é 44 px. | Aumentar a área clicável. | P |
| 2.10 | Desempenho | "Evolução da Prontidão", "Principais mudanças" e "Turnos de estudo" são dobras sem seta; ao lado há dobras com seta. | Um único estilo de dobra com indicador. | P |
| 2.11 | Tablet (761–1023 px) | A busca vai para uma segunda linha (mudança de hoje para não cortar "Planejamento"), e o topo fica alto, com duas faixas. | Busca como ícone no fim da linha das abas, com Preferências e Instruções em um menu. | M |

## Fase 3: acabamento

| # | Onde | Sugestão |
|---|---|---|
| 3.1 | Desempenho › Por disciplina | Gráfico com 2 pontos ocupa uma área enorme: reduzir a altura quando houver menos de 4 pontos, ou mostrar texto. |
| 3.2 | Desempenho › Perfil de erros | Usa cores de disciplina para tipos de erro e repete tons: usar uma só cor em barras ordenadas. |
| 3.3 | Desempenho › Linha do tempo | Disciplinas identificadas só por cor no gráfico: legenda ou detalhe ao focar a barra. |
| 3.4 | Aviso "Salvo" | Cobre conteúdo no canto esquerdo (visto no tablet): posicionar fora da coluna. |
| 3.5 | Atalhos de teclado | "Alt+1–5…" no meio do conteúdo: mover para a ajuda. O "Ctrl+K" saiu do botão Buscar hoje; segue no rodapé e pode virar dica ao passar o cursor. |
| 3.6 | Barras de seção | Em Agenda e Questões ficam acima do título ou soltas; em Planejamento, abaixo. Padronizar: título, depois subabas. |
| 3.7 | Central de Ajuda | Cartões têm uma faixa vazia no topo só para o botão de link: alinhar o botão ao título. |
| 3.8 | Rodapé | Alto para um app de uso diário: reduzir a uma ou duas linhas. |

## Mudanças no DESIGN.md se aprovadas

- Regra de um número principal de Prontidão e como rotular o outro.
- Orçamento de primeira dobra no celular: a ação principal visível sem rolar.
- Um componente único de dobra e a ordem título → subabas.

## Ordem sugerida

1. Correções pequenas: 1.1, 1.3, 1.4, 1.7, 2.7, 2.10.
2. Celular: 1.5, 1.6, 2.9.
3. Prontidão: 1.2.
4. Densidade por aba: Agenda, Planejamento, Questões.

## Limites das skills

- ui-ux-pro-max: as buscas na base trouxeram pouca coisa aplicável; usei como apoio os itens de estados vazios, alvo de toque e navegação fixa.
- craft: só a crítica; nenhuma tela foi desenhada.
