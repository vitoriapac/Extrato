/**
 * Páginas estáticas públicas de guias práticos e comparativos (/guias e /guias/<slug>).
 * Módulo puro e determinístico de domínio: gera HTML acessível com CSS semântico e Schema JSON-LD.
 */

import {
  ANNUAL_SAVINGS_FORMATTED,
  FREE_TIER_LIMITS,
  PRICING_PLANS,
  PRO_TIER_LIMITS,
} from '../billing/entitlements.js';
import { renderPublicFooter, renderPublicHeader } from './public-chrome.js';
import { PUBLIC_SEO_LASTMOD, SITE_URL } from './sitemap.js';

const OG_IMAGE_URL = `${SITE_URL}/assets/og/og-guias.png`;

export const GUIDE_PAGE_SLUGS = [
  'como-montar-ciclo-de-estudos',
  'revisao-espacada-sm2-concursos',
  'caderno-de-erros-pratico',
  'planilha-de-estudos-vs-extrato',
  'como-estudar-por-edital-verticalizado',
  'notion-trello-vs-extrato-concursos',
  'anki-vs-revisao-espacada-extrato',
  'como-estudar-banca-cebraspe',
  'como-estudar-banca-fgv',
  'como-estudar-banca-fcc',
] as const;

export type GuidePageSlug = (typeof GUIDE_PAGE_SLUGS)[number];

interface GuideTableBlock {
  caption?: string;
  headers: readonly string[];
  rows: readonly (readonly string[])[];
}

interface GuideLinkItem {
  href: string;
  label: string;
}

interface GuideSection {
  id: string;
  title: string;
  paragraphs: readonly string[];
  bullets?: readonly string[];
  table?: GuideTableBlock;
  links?: readonly GuideLinkItem[];
}

interface GuideFaqItem {
  question: string;
  answer: string;
}

export interface GuidePageModel {
  slug: GuidePageSlug;
  title: string;
  seoTitle: string;
  description: string;
  category: string;
  readingMinutes: number;
  tldr: string;
  sections: readonly GuideSection[];
  appConnection: {
    heading: string;
    body: string;
    primaryCtaLabel: string;
    primaryCtaHref: string;
    secondaryCtaLabel?: string;
    secondaryCtaHref?: string;
  };
  faqs: readonly GuideFaqItem[];
  relatedSlugs: readonly GuidePageSlug[];
}

const escapeHtml = (value: unknown): string =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

// Escapa '<' em JSON-LD para impedir que textos que contenham '</script>' fechem a tag antes da hora.
const jsonLd = (value: unknown): string => JSON.stringify(value).replaceAll('<', '\\u003c');

const monthlyPrice = PRICING_PLANS.monthly.priceFormatted;
const annualPrice = PRICING_PLANS.annual.priceFormatted;

export const GUIDE_PAGES: readonly GuidePageModel[] = [
  {
    slug: 'como-montar-ciclo-de-estudos',
    title: 'Como montar um ciclo de estudos para concursos (passo a passo)',
    seoTitle: 'Como montar um ciclo de estudos para concursos (passo a passo) · Extrato de Estudos',
    description:
      'Aprenda a montar um ciclo de estudos ponderado por peso e dificuldade, veja um exemplo calculado de 15 h/semana e evite acumular atrasos quando um dia falha.',
    category: 'Planejamento',
    readingMinutes: 6,
    tldr: 'Diferente da grade fixa por dia da semana, o ciclo de estudos organiza as matérias em uma fila sequencial ponderada pelo peso da prova e pelo seu domínio atual. Quando um dia falha por imprevisto, você retoma exatamente do próximo bloco da fila na manhã seguinte.',
    sections: [
      {
        id: 'grade-fixa-vs-ciclo',
        title: 'Por que a grade fixa costuma quebrar na terceira semana',
        paragraphs: [
          'Quem estuda por grade semanal tradicional ("segunda: Português e Constitucional; terça: Administrativo e RLM") depende de dias previsíveis. Basta uma hora extra no trabalho ou um imprevisto familiar para que toda a terça-feira fique pendente.',
          'Ao tentar compensar depois, o estudante dobra a carga do dia seguinte ou pula matérias inteiras. No ciclo de estudos, as sessões seguem uma ordem circular: cada hora concluída avança a roda, independentemente de qual dia da semana caiu no calendário.',
        ],
        bullets: [
          'Continuidade simples: perdeu a quarta-feira? Na quinta você executa o bloco que estava agendado na sequência.',
          'Proporção real: disciplinas com mais questões e menor acerto recebem mais blocos dentro de uma mesma volta.',
          'Fim do efeito culpa: o atraso não exige refazer a tabela inteira toda segunda-feira.',
        ],
      },
      {
        id: 'quatro-passos',
        title: 'Passo a passo para montar seu ciclo em 15 minutos',
        paragraphs: [
          'Você só precisa de três números honestos antes de começar: horas líquidas reais que cabem na semana, lista de disciplinas do edital e percentual de pontos que cada matéria vale na prova.',
        ],
        bullets: [
          '1. Defina sua carga conservadora: conte apenas as horas em que você realmente consegue sentar e estudar, deixando 1 dia mais leve para imprevistos ou simulado.',
          '2. Calcule o peso relativo de cada disciplina: divida os pontos possíveis da matéria pelo total da prova (use nossa página de editais para ver essa conta pronta).',
          '3. Ajuste pelo nível de dificuldade: matérias em que seu acerto em questões está abaixo de 65% ganham um bloco extra frente às disciplinas em que você já passa de 80%. Esses cortes são um ponto de partida: ajuste-os ao nível da sua banca.',
          '4. Quebre em sessões de 50 a 90 minutos: blocos curtos demais fragmentam a leitura; blocos de 3 horas derrubam a atenção na segunda metade.',
        ],
      },
      {
        id: 'exemplo-calculado',
        title: 'Exemplo prático de ciclo para 15 horas por semana',
        paragraphs: [
          'Suponha uma preparação de 15 horas semanais com blocos padrão de 60 minutos, distribuídos proporcionalmente entre cinco disciplinas com pesos diferentes na prova e níveis distintos de base:',
        ],
        table: {
          caption:
            'Distribuição semanal sugerida para 15 blocos de 1 hora por volta completa do ciclo',
          headers: [
            'Disciplina',
            'Peso na prova',
            'Base atual',
            'Blocos por volta',
            'Horas / semana',
          ],
          rows: [
            ['Língua Portuguesa', '25%', 'Intermediária (72%)', '4 blocos de 60 min', '4 h'],
            ['Direito Constitucional', '20%', 'Boa (81%)', '2 blocos de 60 min', '2 h'],
            ['Direito Administrativo', '25%', 'Baixa (58%)', '4 blocos de 60 min', '4 h'],
            ['Raciocínio Lógico', '15%', 'Baixa (55%)', '3 blocos de 60 min', '3 h'],
            ['Informática', '15%', 'Intermediária (69%)', '2 blocos de 60 min', '2 h'],
          ],
        },
        links: [
          {
            href: '/ferramentas/ciclo-de-estudos?horas=15',
            label: 'Testar este exemplo no gerador de ciclo (editável, grátis)',
          },
        ],
      },
      {
        id: 'quando-recalibrar',
        title: 'Quando recalibrar as horas do ciclo',
        paragraphs: [
          'Não mexa no ciclo todos os dias. Avalie o fechamento a cada 7 dias: se você planejou 15 horas e entregou 11 horas por duas semanas seguidas, reduza a meta semanal para 11–12 horas em vez de manter um número teórico que gera frustração.',
          'Também vale reduzir temporariamente uma matéria quando ela passa com folga da sua meta de acerto em baterias recentes (20+ questões) para transferir energia aos gargalos.',
        ],
      },
    ],
    appConnection: {
      heading: 'Como o Extrato monta e ajusta esse ciclo automaticamente',
      body: `No Extrato de Estudos, você importa um edital pronto ou cadastra até ${FREE_TIER_LIMITS.maxActiveSubjects} disciplinas grátis (sem cadastro), informa suas horas livres na semana e recebe o próximo bloco exato na aba Hoje. Se um dia falhar, o modo de recuperação redistribui o saldo em memória antes de alterar sua meta.`,
      primaryCtaLabel: 'Montar meu ciclo grátis no app',
      primaryCtaHref: '/app',
      secondaryCtaLabel: 'Ver editais com horas sugeridas',
      secondaryCtaHref: '/editais',
    },
    faqs: [
      {
        question: 'Quantas matérias devo colocar por dia em um ciclo de estudos?',
        answer:
          'Entre duas e três matérias por dia funciona bem para a maioria dos editais. Alternar disciplinas mantém a concentração mais estável do que passar 4 horas seguidas no mesmo assunto.',
      },
      {
        question: 'Ciclo de estudos funciona para quem trabalha 8 horas por dia?',
        answer:
          'Sim. Para quem tem 1,5 h a 2,5 h por dia útil, o ciclo evita que uma reunião estendida ou trânsito atrase sempre as matérias de quarta e quinta-feira.',
      },
      {
        question: 'Onde encaixar revisão espaçada e questões dentro do ciclo?',
        answer:
          'Reserve os primeiros 20 a 30 minutos do dia para cumprir as revisões vencidas e o restante do bloco da matéria para avançar conteúdo acompanhado de questões da banca.',
      },
    ],
    relatedSlugs: [
      'revisao-espacada-sm2-concursos',
      'como-estudar-por-edital-verticalizado',
      'planilha-de-estudos-vs-extrato',
    ],
  },
  {
    slug: 'revisao-espacada-sm2-concursos',
    title: 'Revisão espaçada SM-2 para concursos: como funciona na prática',
    seoTitle: 'Revisão espaçada SM-2 para concursos: guia prático · Extrato de Estudos',
    description:
      'Entenda por que revisões fixas em 24h, 7d e 30d viram bola de neve e como o algoritmo SM-2 adapta intervalos conforme sua taxa de acerto em questões.',
    category: 'Memória e Revisão',
    readingMinutes: 6,
    tldr: 'Modelos fixos de 24h/7d/30d tratam igual um tópico em que você acerta 90% e outro em que acerta 45%, criando acúmulo impagável após o segundo mês. O SM-2 ajusta o próximo intervalo pelo seu desempenho real em cada tópico.',
    sections: [
      {
        id: 'problema-24-7-30',
        title: 'O problema escondido do esquema fixo 24h, 7d e 30d',
        paragraphs: [
          'Na primeira semana de estudo, revisar após 24 horas, 7 dias e 30 dias parece organizado. O gargalo aparece por volta da sexta semana, quando tópicos antigos de 30 dias passam a colidir no mesmo dia com tópicos de 7 dias e conteúdos novos de ontem.',
          'Em pouco tempo, metade do seu tempo livre vai para conferir cadernos de assuntos que você já domina bem, sobrando pouco fôlego para corrigir os tópicos em que ainda erra questões básicas.',
        ],
      },
      {
        id: 'como-sm2-calcula',
        title: 'Como o SM-2 decide quando cada assunto volta',
        paragraphs: [
          'Criado originalmente para sistemas de aprendizagem por repetição espaçada, o algoritmo SM-2 usa um fator de facilidade individual por item ou tópico. Depois de estudar e resolver questões, você avalia a qualidade da recuperação:',
        ],
        bullets: [
          'Acerto alto e lembrança segura (ex.: 85%+ em bateria de questões): o intervalo cresce rapidamente (1 dia -> 6 dias -> 15 dias -> 35+ dias).',
          'Acerto mediano com hesitação (65% a 79%): o intervalo cresce devagar para consolidar detalhes antes de espaçar muito.',
          'Erro frequente ou branco no tópico (< 60%): o intervalo volta para o início curto e recebe mais prioridade até estabilizar.',
        ],
      },
      {
        id: 'comparativo-modelos',
        title: 'Modelo fixo (24h/7d/30d) vs. SM-2 adaptativo',
        paragraphs: [
          'A tabela abaixo resume o comportamento prático dos dois métodos ao longo de um ciclo de 12 semanas com 60 tópicos ativos:',
        ],
        table: {
          caption:
            'Diferença operacional entre revisão por calendário fixo e SM-2 guiado por desempenho',
          headers: ['Critério', 'Fixo (24h / 7d / 30d)', 'SM-2 adaptativo por tópico'],
          rows: [
            [
              'Intervalo para tema fácil (90% acerto)',
              'Igual ao tema difícil',
              'Espaça mais rápido, poupando tempo',
            ],
            [
              'Intervalo para tema difícil (50% acerto)',
              'Espera os mesmos 7 ou 30 dias',
              'Retorna antes para estancar esquecimento',
            ],
            [
              'Carga diária após 60 dias',
              'Acúmulo rígido em dias cheios',
              'Distribuída pela dificuldade real',
            ],
            [
              'Critério de agendamento',
              'Apenas data no papel',
              'Histórico de acertos + facilidade do tópico',
            ],
            [
              'Esforço manual de controle',
              'Alto em planilhas e anotações',
              'Calculado automaticamente após registrar sessão',
            ],
          ],
        },
      },
      {
        id: 'combinar-questoes',
        title: 'Revisão ativa: releia menos e teste mais',
        paragraphs: [
          'O maior erro ao aplicar repetição espaçada em concursos é usar o dia da revisão para reler grifos passivos. Toda revisão do SM-2 rende mais quando começa por 10 a 15 questões do tópico ou flashcards curtos do seu caderno de erros — só então você volta à lei seca ou ao resumo nos pontos em que tropeçou.',
        ],
      },
    ],
    appConnection: {
      heading: 'Fila automática de revisões SM-2 no Extrato',
      body: 'No Extrato de Estudos, cada sessão registrada com questões ou conclusão de tópico atualiza a próxima data de revisão pelo algoritmo SM-2. A aba Agenda e a tela Hoje mostram exatamente o que vence hoje e o que pode esperar sem sobrecarregar seu tempo diário.',
      primaryCtaLabel: 'Testar revisão SM-2 grátis',
      primaryCtaHref: '/app',
      secondaryCtaLabel: 'Abrir demonstração preenchida',
      secondaryCtaHref: '/app?demo=1',
    },
    faqs: [
      {
        question: 'Qual intervalo inicial usar no SM-2 para concursos?',
        answer:
          'Um ciclo comum começa com 1 dia após o primeiro contato, salta para 6 dias na segunda revisão bem-sucedida e depois multiplica o intervalo pelo fator de facilidade calculado pelas suas notas.',
      },
      {
        question: 'Posso usar SM-2 junto com o caderno de erros?',
        answer:
          'Sim. Deixe o SM-2 gerenciar os grandes tópicos do edital e aplique revisões ainda mais focadas nos flashcards dos erros que você marcou por pegadinha ou dúvida conceitual.',
      },
      {
        question: 'E se eu acumular revisões atrasadas por ficar doente ou viajar?',
        answer:
          'Não tente zerar 50 revisões em um único domingo. Execute primeiro os tópicos vencidos com menor taxa de acerto histórica e deixe o plano absorver o restante gradualmente.',
      },
    ],
    relatedSlugs: [
      'caderno-de-erros-pratico',
      'como-montar-ciclo-de-estudos',
      'como-estudar-por-edital-verticalizado',
    ],
  },
  {
    slug: 'caderno-de-erros-pratico',
    title: 'Caderno de erros prático para concursos: o que anotar e como revisar',
    seoTitle: 'Caderno de erros prático para concursos: método e modelo · Extrato de Estudos',
    description:
      'Pare de copiar enunciados inteiros: aprenda a estrutura de 4 campos de um caderno de erros enxuto, classifique a causa do erro e faça reteste espaçado.',
    category: 'Prática e Questões',
    readingMinutes: 5,
    tldr: 'Um bom caderno de erros não copia a questão inteira nem vira um segundo PDF gigantesco. Registre apenas a ideia central que faltou, classifique por que você errou e revise em formato de pergunta e resposta curta.',
    sections: [
      {
        id: 'erro-comum',
        title: 'Por que a maioria abandona o caderno de erros em 15 dias',
        paragraphs: [
          'O padrão mais comum é tirar print de todas as questões erradas e colar em um documento ou copiar três parágrafos de comentário do professor. Em três semanas, o arquivo tem 40 páginas impossíveis de revisar antes da prova.',
          'Seu objetivo não é guardar o histórico da questão, e sim isolar a regra exata, a exceção legal ou a pegadinha da banca que separou você do acerto.',
        ],
      },
      {
        id: 'anatomia-registro',
        title: 'O formato de 4 campos (leva menos de 45 segundos por erro)',
        paragraphs: [
          'Ao encerrar uma bateria de 20 ou 30 questões, filtre só os erros reais e os acertos "no chute". Para cada um, preencha quatro linhas objetivas:',
        ],
        bullets: [
          '1. Disciplina e tópico do edital: ex. "Direito Administrativo > Atos Administrativos (anulação x revogação)".',
          '2. Causa real do erro: lacuna de conteúdo, confusão entre institutos, leitura apressada ("exceto"/"incorreta") ou pegadinha recorrente da banca.',
          '3. Pergunta-gatilho (frente do card): ex. "Quem pode revogar um ato administrativo legal e inconveniente — Administração ou Judiciário?"',
          '4. Regra seca em 1 ou 2 frases (verso do card): "Somente a Administração Pública revoga por mérito (conveniência e oportunidade); o Judiciário apenas anula por ilegalidade."',
        ],
      },
      {
        id: 'acao-por-causa',
        title: 'O que fazer conforme a causa do erro',
        paragraphs: [
          'Nem todo erro pede releitura da aula. Classificar o motivo evita gastar horas revendo teoria quando o problema foi só atenção:',
        ],
        table: {
          caption: 'Classificação prática dos erros em simulados e baterias',
          headers: ['Causa identificada', 'Sinal típico', 'Ação que resolve mais rápido'],
          rows: [
            [
              'Lacuna teórica',
              'Não reconheceu o conceito ou o artigo citado',
              'Criar flashcard + rever trecho exato da lei/resumo',
            ],
            [
              'Confusão entre pares',
              'Trocou prazo, competência ou exceção parecida',
              'Card comparativo direto ("X vs Y") lado a lado',
            ],
            [
              'Pegadinha da banca',
              'Banca cobra sempre o mesmo detalhe de jurisprudência',
              'Card com a palavra-chave que denuncia a armadilha',
            ],
            [
              'Desatenção / comando',
              'Sabia a matéria, mas pulou um "não" ou "exceto"',
              'Marcar no registro da bateria; não infla flashcard',
            ],
          ],
        },
      },
      {
        id: 'limites-e-rotina',
        title: 'Rotina semanal de 15 minutos antes das baterias',
        paragraphs: [
          'Antes de iniciar o bloco da disciplina no dia, passe 10 a 15 minutos testando os flashcards vencidos daquele assunto. Tente responder mentalmente antes de olhar a regra salva: se respondeu firme, empurre o reteste para frente; se travou, mantenha no ciclo curto.',
        ],
      },
    ],
    appConnection: {
      heading: 'Caderno de erros integrado em flashcards no Extrato',
      body: `Dentro do próprio Extrato de Estudos, você transforma erros das suas sessões em flashcards com classificação por causa e agendamento automático. No plano Gratuito você testa sem cadastro com até ${FREE_TIER_LIMITS.maxErrorFlashcards} flashcards; no Pro (${monthlyPrice}/mês ou ${annualPrice}/ano, no Pix ou no cartão) o limite sobe para ${PRO_TIER_LIMITS.maxErrorFlashcards.toLocaleString('pt-BR')} flashcards sincronizados em nuvem.`,
      primaryCtaLabel: 'Abrir caderno de erros grátis',
      primaryCtaHref: '/app',
      secondaryCtaLabel: 'Entender revisão SM-2',
      secondaryCtaHref: '/guias/revisao-espacada-sm2-concursos',
    },
    faqs: [
      {
        question: 'Devo anotar no caderno de erros uma questão que acertei sem ter certeza?',
        answer:
          'Sim. Acerto no chute mascara uma lacuna real de conteúdo que provavelmente vai falhar na prova oficial. Registre como erro conceitual para consolidar a regra.',
      },
      {
        question: 'Vale a pena anotar erro de cálculo ou distração boba?',
        answer:
          'Anote o padrão apenas se estiver acontecendo mais de duas vezes na mesma matéria (por exemplo, sempre trocar unidade de medida ou errar sinal), para criar alerta consciente na próxima bateria.',
      },
      {
        question: 'Quantos flashcards por semana é um volume saudável?',
        answer:
          'Entre 15 e 35 novos registros bem enxutos por semana costuma ser sustentável para quem faz 150 a 300 questões semanais. Se passar de 60 cards novos por dia, você está copiando aula em vez de destilar erros.',
      },
    ],
    relatedSlugs: [
      'revisao-espacada-sm2-concursos',
      'planilha-de-estudos-vs-extrato',
      'como-montar-ciclo-de-estudos',
    ],
  },
  {
    slug: 'planilha-de-estudos-vs-extrato',
    title: 'Planilha de estudos vs. Extrato de Estudos: qual faz sentido para você',
    seoTitle: 'Planilha de estudos vs. Extrato de Estudos: comparativo honesto',
    description:
      'Comparação direta e transparente entre usar planilhas (Excel/Google Sheets) e o Extrato de Estudos para ciclo, revisões SM-2, caderno de erros e edital.',
    category: 'Comparativo',
    readingMinutes: 5,
    tldr: 'Se você gosta de montar fórmulas próprias, gráficos personalizados e já mantém sua planilha rodando sem atrito, continue nela. O Extrato economiza horas para quem cansa de quebrar células ao replanejar atrasos, calcular revisões SM-2 ou verticalizar editais.',
    sections: [
      {
        id: 'quando-planilha-ganha',
        title: 'Quando a planilha continua sendo a melhor escolha',
        paragraphs: [
          'Planilhas como Excel, LibreOffice Calc e Google Sheets têm pontos fortes difíceis de superar para certo perfil de estudante. Se você se identifica com os cenários abaixo, migrar não é urgente:',
        ],
        bullets: [
          'Você quer liberdade total para criar colunas exóticas, cores condicionais e fórmulas próprias ligando simulados a metas pessoais.',
          'Você estuda principalmente no computador com tela grande e prefere visualizar meses inteiros em uma grade tabular única.',
          'Seu método atual usa revisões simples por data fixa e você não perde mais de 10 minutos por semana ajustando células.',
        ],
      },
      {
        id: 'tabela-comparativa',
        title: 'Comparativo direto em 8 critérios práticos',
        paragraphs: [
          'Abaixo está a comparação objetiva considerando uma planilha comum gratuita para concursos e os planos Gratuito (sem cadastro) e Pro do Extrato de Estudos:',
        ],
        table: {
          caption: 'Planilha tradicional vs. Extrato de Estudos (Gratuito e Pro)',
          headers: ['Critério', 'Planilha (Excel / Sheets)', 'Extrato de Estudos'],
          rows: [
            [
              'Montagem inicial do edital',
              'Digitar ou copiar tópicos na mão',
              'Importação pronta de editais publicados + tópicos',
            ],
            [
              'Ciclo e metas semanais',
              'Fórmulas manuais de horas/peso',
              'Ciclo ponderado automático na aba Hoje',
            ],
            [
              'Recálculo ao perder um dia',
              'Requer ajustar datas e metas à mão',
              'Modo recuperação e simulador "E se?" sem perder histórico',
            ],
            [
              'Revisão espaçada (SM-2)',
              'Difícil manter fator de facilidade sem script',
              'Agenda automática por tópico baseada no acerto',
            ],
            [
              'Caderno de erros integrado',
              'Aba separada estática sem fila de treino',
              `Flashcards ativos (${FREE_TIER_LIMITS.maxErrorFlashcards} grátis / ${PRO_TIER_LIMITS.maxErrorFlashcards.toLocaleString('pt-BR')} Pro)`,
            ],
            [
              'Uso no celular e offline',
              'Edição desconfortável em telas pequenas',
              'PWA responsivo e funcional offline (Local-First)',
            ],
            [
              'Posse e backup dos dados',
              'Arquivo XLSX/CSV sob seu controle',
              'Exportação integral JSON + nuvem/WebDAV opcional',
            ],
            [
              'Custo',
              'Grátis (ou assinatura Office)',
              `Gratuito sem cadastro (${FREE_TIER_LIMITS.maxActiveSubjects} matérias) ou Pro ${monthlyPrice}/mês / ${annualPrice}/ano`,
            ],
          ],
        },
      },
      {
        id: 'quando-extrato-compensa',
        title: 'Quando o Extrato economiza tempo toda semana',
        paragraphs: [
          'Na prática, a planilha costuma quebrar quando a rotina aperta: férias encerradas, edital novo publicado ou entrada no pós-edital. Nessa hora, gastar domingo à tarde consertando fórmula rouba horas que deveriam ir para questões.',
          'O Extrato foi desenhado para manter a posse local dos seus dados (tudo funciona direto no navegador sem obrigar criação de conta, com backup JSON) enquanto automatiza o tripé operacional: próximo bloco de hoje, fila de revisão SM-2 e diagnóstico semanal por disciplina e banca.',
        ],
      },
      {
        id: 'como-testar',
        title: 'Como comparar na prática em 3 minutos sem apagar sua planilha',
        paragraphs: [
          'Não abandone sua planilha antes de validar o fluxo. Abra a demonstração já preenchida do Extrato para enxergar semanas registradas, gráficos e caderno de erros em ação, ou importe seu edital no modo gratuito do próprio navegador sem digitar e-mail.',
        ],
      },
    ],
    appConnection: {
      heading: 'Experimente com dados reais da demonstração ou comece zerado',
      body: 'Você pode abrir a demonstração completa sem sobrescrever nada ou iniciar seu plano gratuito no navegador e exportar tudo em JSON sempre que quiser.',
      primaryCtaLabel: 'Abrir demonstração pronta',
      primaryCtaHref: '/app?demo=1',
      secondaryCtaLabel: 'Começar grátis sem cadastro',
      secondaryCtaHref: '/app',
    },
    faqs: [
      {
        question: 'Se eu não renovar o Extrato Pro depois, perco meu histórico de estudos?',
        answer:
          'Não. Os estudos registrados continuam salvos localmente no seu navegador e você sempre pode baixar o backup completo em JSON, além de continuar usando o app dentro dos limites do plano Gratuito.',
      },
      {
        question: 'Preciso digitar meu edital inteiro como na planilha?',
        answer:
          'Não para os concursos disponíveis no catálogo público: basta escolher o edital em /editais e clicar em Importar no Extrato, ou colar/cadastrar suas próprias disciplinas e tópicos.',
      },
      {
        question: 'O pagamento do Pro cobra renovação automática no cartão?',
        answer:
          'No Pix, o pagamento é avulso e não renova sozinho. No cartão, o plano mensal renova a cada mês e pode ser cancelado quando quiser; semestral e anual podem ser parcelados (o anual tem economia de ' +
          ANNUAL_SAVINGS_FORMATTED +
          '). Em todos há garantia de arrependimento de 7 dias.',
      },
    ],
    relatedSlugs: [
      'como-montar-ciclo-de-estudos',
      'como-estudar-por-edital-verticalizado',
      'caderno-de-erros-pratico',
    ],
  },
  {
    slug: 'como-estudar-por-edital-verticalizado',
    title: 'Edital verticalizado: como transformar o conteúdo programático em plano semanal',
    seoTitle: 'Edital verticalizado: como transformar em plano semanal · Extrato de Estudos',
    description:
      'Aprenda a ler o peso real das matérias no edital, evitar a ilusão de marcar tópicos no checklist e priorizar o que mais movimenta sua nota.',
    category: 'Estratégia de Edital',
    readingMinutes: 6,
    tldr: 'Um edital verticalizado útil não é só uma lista para riscar tópicos lidos. Ele cruza o conteúdo programático com o número de pontos por disciplina e sua taxa de acerto em questões para definir onde cada hora da semana traz mais retorno.',
    sections: [
      {
        id: 'erro-do-checklist',
        title: 'A armadilha de transformar o edital verticalizado em checklist decorativo',
        paragraphs: [
          'Baixar um PDF bonito e marcar três colunas ("Teoria / Resumo / Questões") dá sensação imediata de progresso, mas esconde dois riscos: gastar a mesma energia em uma matéria de 5 pontos e outra de 25 pontos, e considerar um tópico "vencido" mesmo errando 40% das questões dele.',
          'Antes de marcar qualquer assunto como dominado, amarre cada linha do edital verticalizado a uma métrica objetiva: questões feitas e percentual de acerto recente.',
        ],
      },
      {
        id: 'matriz-priorizacao',
        title: 'Como cruzar peso no edital com taxa de acerto atual',
        paragraphs: [
          'Depois de listar os tópicos por disciplina, use a tabela abaixo para decidir o que entra no topo da sua semana de estudos:',
        ],
        table: {
          caption: 'Matriz prática de priorização dentro do edital verticalizado',
          headers: [
            'Peso da matéria + incidência',
            'Seu acerto atual',
            'Decisão prática na semana',
          ],
          rows: [
            [
              'Peso alto + tema frequente',
              'Abaixo de 65%',
              'Prioridade máxima: mais blocos no ciclo + caderno de erros',
            ],
            [
              'Peso alto + tema frequente',
              'Acima de 80%',
              'Manutenção: revisões espaçadas SM-2 e baterias rápidas',
            ],
            [
              'Peso baixo ou tópico raro',
              'Abaixo de 60%',
              'Entra após estabilizar os blocos principais do edital',
            ],
            [
              'Peso baixo ou tópico raro',
              'Acima de 80%',
              'Apenas revisão leve periódica; não roubar horas do núcleo',
            ],
          ],
        },
      },
      {
        id: 'editais-prontos-exemplos',
        title: 'Exemplos práticos com divisão oficial já calculada',
        paragraphs: [
          'Em concursos grandes, pequenas mudanças no peso da questão ou na divisão entre Conhecimentos Básicos e Específicos alteram totalmente a distribuição ideal da semana. Você já pode consultar essa matemática pronta por cargo e importar direto para o seu plano:',
        ],
        links: [
          {
            href: '/editais/tjsp-escrevente',
            label: 'TJ-SP Escrevente Técnico Judiciário — distribuição e tópicos',
          },
          {
            href: '/editais/pf-agente-policia',
            label: 'Polícia Federal (Agente de Polícia) — pesos e blocos',
          },
          {
            href: '/editais/inss-tecnico',
            label: 'INSS Técnico do Seguro Social — matérias e horas sugeridas',
          },
          {
            href: '/editais/bb-escriturario',
            label: 'Banco do Brasil Escriturário — divisão da prova e edital',
          },
        ],
      },
      {
        id: 'regra-80-20',
        title: 'Regra de execução no pré e pós-edital',
        paragraphs: [
          'No pré-edital, foque em construir base sólida nas 4 a 6 matérias que respondem por 70%+ da nota do cargo. Quando o edital sair com banca definida, congele resumos extensos e suba a proporção de baterias cronometradas na banca específica para calibrar o ritmo de prova.',
        ],
      },
    ],
    appConnection: {
      heading: 'Importe o edital verticalizado direto no seu plano semanal',
      body: 'Escolha um dos concursos disponíveis em /editais para abrir o Extrato já preenchido com matérias, pesos e lista de tópicos pronta para registrar sessões, revisões SM-2 e percentual de acerto.',
      primaryCtaLabel: 'Explorar editais prontos',
      primaryCtaHref: '/editais',
      secondaryCtaLabel: 'Abrir aplicativo grátis',
      secondaryCtaHref: '/app',
    },
    faqs: [
      {
        question: 'Quando um tópico do edital pode ser marcado como concluído?',
        answer:
          'Considere o tópico maduro quando você concluiu o primeiro contato teórico, resolveu uma bateria relevante de questões da banca (ex.: 20+ questões) e manteve o acerto perto da sua meta.',
      },
      {
        question: 'Posso usar um edital anterior se o concurso deste ano ainda não saiu?',
        answer:
          'Sim. A estrutura central de concursos como TJ-SP, INSS, Banco do Brasil e Polícia Federal costuma variar pouco entre editais; quando sair a nova publicação, você ajusta apenas os tópicos inéditos.',
      },
      {
        question: 'Quanto do tempo semanal deve ir para Conhecimentos Específicos?',
        answer:
          'Siga a proporção da pontuação oficial da prova. Se os Específicos valem 60% dos pontos totais, sua semana deve destinar algo próximo de 55% a 65% das horas líquidas para esse bloco.',
      },
    ],
    relatedSlugs: [
      'como-montar-ciclo-de-estudos',
      'planilha-de-estudos-vs-extrato',
      'revisao-espacada-sm2-concursos',
    ],
  },
  {
    slug: 'notion-trello-vs-extrato-concursos',
    title: 'Notion e Trello vs. Extrato de Estudos para concursos: qual usar',
    seoTitle: 'Notion e Trello vs. Extrato de Estudos para concursos · Extrato de Estudos',
    description:
      'Entenda quando quadros no Notion ou Trello funcionam para organizar notas de aula e quando um gerenciador dedicado economiza horas de manutenção semanal.',
    category: 'Comparativos',
    readingMinutes: 5,
    tldr: 'Notion e Trello são ótimos repositórios de resumos e documentos, mas não recalculam revisões espaçadas, não balanceiam pesos de edital nem preservam aderência semanal automática. Você pode manter seus resumos no Notion e executar ciclo, cronômetro e revisões no Extrato.',
    sections: [
      {
        id: 'onde-notion-brilha',
        title: 'Onde Notion e Trello funcionam bem (e onde travam)',
        paragraphs: [
          'Montar um painel bonito no Notion traz sensação imediata de organização no início dos estudos. O problema aparece depois da quarta semana, quando cartões vencem e o estudante precisa arrastar dezenas de revisões manualmente toda segunda-feira.',
          'Ferramentas genéricas também não calculam intervalo SM-2 por acerto nem cruzam o seu tempo líquido real com a carga prevista pelo peso de cada matéria na prova.',
        ],
        table: {
          caption: 'Comparativo prático para rotina semanal de concursos',
          headers: ['Critério', 'Notion / Trello (template)', 'Extrato de Estudos'],
          rows: [
            ['Ciclo ponderado por peso', 'Configuração manual', 'Calculado por peso e dificuldade'],
            [
              'Agenda de revisões SM-2',
              'Datas manuais ou fórmulas complexas',
              'Fila automática por desempenho',
            ],
            [
              'Edital verticalizado',
              'Copiar e colar tópico a tópico',
              '226 editais prontos em 1 clique',
            ],
            ['Caderno de erros', 'Base de dados avulsa', 'Flashcards integrados à revisão diária'],
            [
              'Resumo de aulas e PDFs',
              'Excelente para anotações longas',
              'Foco em execução e métricas',
            ],
          ],
        },
      },
      {
        id: 'combinacao-pratica',
        title: 'Como combinar os dois sem retrabalho',
        paragraphs: [
          'Se você já guarda mapas mentais ou anotações extensas no Notion, não precisa apagar nada. Deixe o Notion apenas como biblioteca de consulta e transfira a execução diária, o controle de tópicos do edital e as revisões para o Extrato.',
        ],
        links: [
          {
            href: '/ferramentas/diagnostico-plano-estudos',
            label: 'Diagnosticar meu plano de estudos atual',
          },
          { href: '/ferramentas/ciclo-de-estudos', label: 'Gerar ciclo ponderado grátis' },
        ],
      },
    ],
    appConnection: {
      heading: 'Troque a manutenção de quadros pela execução guiada',
      body: `No plano Gratuito você já gerencia até ${FREE_TIER_LIMITS.maxActiveSubjects} disciplinas e ${FREE_TIER_LIMITS.maxErrorFlashcards} flashcards sem cadastro. Se quiser sincronização automática e até ${PRO_TIER_LIMITS.maxActiveSubjects} matérias, o Plano Pro custa ${annualPrice}/ano (${PRICING_PLANS.annual.monthlyEquivalentFormatted}/mês equivalente).`,
      primaryCtaLabel: 'Abrir no navegador grátis',
      primaryCtaHref: '/app',
      secondaryCtaLabel: 'Ver comparativo com planilhas',
      secondaryCtaHref: '/guias/planilha-de-estudos-vs-extrato',
    },
    faqs: [
      {
        question: 'Posso continuar guardando meus resumos no Notion?',
        answer:
          'Sim. O papel do Extrato é organizar o ciclo semanal, cronometrar sessões, cobrar revisões no dia certo e registrar questões; seus materiais teóricos podem ficar onde preferir.',
      },
      {
        question: 'Quanto tempo leva para migrar um cronograma simples?',
        answer:
          'Menos de dois minutos se você importar um dos editais verticalizados já prontos ou montar o ciclo inicial pela calculadora gratuita.',
      },
      {
        question: 'Preciso assinar o Plano Pro para abandonar o Trello?',
        answer:
          'Não. O plano Gratuito já oferece ciclo semanal, cronômetro, revisões SM-2 e edital verticalizado localmente no navegador sem cadastro.',
      },
    ],
    relatedSlugs: [
      'planilha-de-estudos-vs-extrato',
      'como-montar-ciclo-de-estudos',
      'anki-vs-revisao-espacada-extrato',
    ],
  },
  {
    slug: 'anki-vs-revisao-espacada-extrato',
    title: 'Anki vs. revisão espaçada integrada no Extrato: qual escolher',
    seoTitle: 'Anki vs. revisão espaçada integrada no Extrato · Extrato de Estudos',
    description:
      'Compare o Anki tradicional com a fila unificada de tópicos e caderno de erros do Extrato para decidir sem duplicar sua rotina de revisões.',
    category: 'Comparativos',
    readingMinutes: 5,
    tldr: 'O Anki é imbatível para baralhos massivos de decoreba pura (vocabulário ou milhares de prazos isolados), mas cria uma segunda fila desligada do seu edital e das horas estudadas. O Extrato aplica intervalos SM-2 direto nos tópicos do edital e nos erros de questões em uma única agenda.',
    sections: [
      {
        id: 'duas-filas-problema',
        title: 'O custo oculto de manter duas agendas de estudo',
        paragraphs: [
          'Muitos concurseiros abrem o Anki pela manhã, gastam 45 minutos zerando cartões atrasados e só depois percebem que o tempo para avançar em matéria nova e questões no edital acabou.',
          'Como o Anki não enxerga suas metas semanais nem o peso de cada disciplina na prova, um baralho antigo pode roubar horas de matérias que valem o dobro de pontos no certame.',
        ],
        table: {
          caption: 'Anki dedicado vs. revisão SM-2 integrada ao plano',
          headers: ['Critério', 'Anki', 'Extrato de Estudos'],
          rows: [
            ['Algoritmo base', 'SM-2 / FSRS configurável', 'SM-2 calibrado para tópicos e erros'],
            [
              'Visão do edital verticalizado',
              'Não nativa (só por tags manuais)',
              'Nativa por disciplina e tópico',
            ],
            [
              'Integração com metas semanais',
              'Separada do cronograma',
              'Revisões cabem dentro do tempo semanal',
            ],
            [
              'Milhares de cartões de idioma/mídia',
              'Ponto mais forte do Anki',
              'Focado em erros e pontos-chave',
            ],
          ],
        },
      },
      {
        id: 'simular-carga-revisoes',
        title: 'Calcule quantas revisões você suporta antes de acumular',
        paragraphs: [
          'Antes de criar dezenas de cartões por dia, vale projetar a curva de revisões acumuladas em 8 a 16 semanas usando o simulador gratuito.',
        ],
        links: [
          {
            href: '/ferramentas/simulador-revisao-espacada',
            label: 'Simular carga de revisões SM-2',
          },
          {
            href: '/ferramentas/modelo-caderno-de-erros',
            label: 'Gerar folha A4 de caderno de erros',
          },
        ],
      },
    ],
    appConnection: {
      heading: 'Unifique edital, questões e revisão SM-2 em uma fila só',
      body: 'No Extrato, cada erro registrado vira flashcard dentro do próprio tópico do concurso, sem você precisar alternar entre aplicativo de baralho e planilha.',
      primaryCtaLabel: 'Testar revisão integrada grátis',
      primaryCtaHref: '/app',
      secondaryCtaLabel: 'Ler guia de revisão SM-2',
      secondaryCtaHref: '/guias/revisao-espacada-sm2-concursos',
    },
    faqs: [
      {
        question: 'Se eu já uso Anki para Inglês ou lei seca, preciso parar?',
        answer:
          'Não precisa parar se já está em dia. Você pode manter baralhos específicos no Anki e usar o Extrato para o caderno de erros de questões e controle de tópicos do edital.',
      },
      {
        question: 'Quantos flashcards cabem no plano Gratuito do Extrato?',
        answer: `Até ${FREE_TIER_LIMITS.maxErrorFlashcards} flashcards gratuitos. No Plano Pro (${monthlyPrice}/mês ou ${annualPrice}/ano), o limite sobe para ${PRO_TIER_LIMITS.maxErrorFlashcards.toLocaleString('pt-BR')} flashcards com nuvem.`,
      },
      {
        question: 'Por que o SM-2 reduz o acúmulo comparado a revisar tudo em 24h/7d/30d?',
        answer:
          'Tópicos em que você acerta com facilidade ganham intervalos mais longos rapidamente, liberando espaço na agenda para revisar os erros reais.',
      },
    ],
    relatedSlugs: [
      'revisao-espacada-sm2-concursos',
      'caderno-de-erros-pratico',
      'notion-trello-vs-extrato-concursos',
    ],
  },
  {
    slug: 'como-estudar-banca-cebraspe',
    title: 'Como estudar para a banca Cebraspe (Cespe): Certo/Errado e nota líquida',
    seoTitle:
      'Como estudar para a banca Cebraspe (Certo/Errado) e nota líquida · Extrato de Estudos',
    description:
      'Entenda a matemática da penalidade na banca Cebraspe, quando vale deixar itens em branco e como montar seu ciclo para PF, PRF e INSS.',
    category: 'Bancas',
    readingMinutes: 6,
    tldr: 'No modelo padrão 1 errada anula 1 certa do Cebraspe, o ponto de equilíbrio matemático do chute é 50%: se sua chance real no item é menor que 50%, deixar em branco protege a nota líquida. Treinar marcação consciente em simulados vale tanto quanto ganhar conteúdo novo.',
    sections: [
      {
        id: 'matematica-penalidade',
        title: 'A matemática do Certo/Errado sem achismo',
        paragraphs: [
          'Quando uma resposta errada desconta 1 ponto (fator 1:1), cada chute com menos de 50% de probabilidade de acerto tem valor esperado negativo.',
          'Em provas recentes da Polícia Federal, PRF e INSS, candidatos bem preparados perdem posições por forçar 15 a 25 itens chutados no escuro para tentar preencher o gabarito.',
        ],
        bullets: [
          'Separe na prova os itens em três grupos: certeza (>80%), dúvida fundada (55% a 75%) e chute cego (<50%).',
          'Registre nos simulados o seu percentual real de acerto especificamente nos itens marcados com dúvida.',
          'Se seus itens de dúvida rendem abaixo de 52% de acerto, ajuste seu filtro antes de chegar ao dia da prova.',
        ],
        links: [
          {
            href: '/ferramentas/nota-liquida-cebraspe',
            label: 'Abrir calculadora de nota líquida Cebraspe',
          },
        ],
      },
      {
        id: 'ciclo-banca-cebraspe',
        title: 'Como ajustar o caderno de erros para o estilo Cebraspe',
        paragraphs: [
          'O Cebraspe costuma trocar exceções por regras gerais, inserir restrições absolutas ("sempre", "exclusivamente") e cobrar jurisprudência recente dentro de situações hipotéticas.',
          'Ao anotar um erro, copie exatamente a expressão que tornou o item errado e crie um flashcard curto testando aquela exceção.',
        ],
        links: [
          {
            href: '/editais/policiais',
            label: 'Explorar editais de Carreiras Policiais (PF, PRF)',
          },
          {
            href: '/editais/pf-agente-policia',
            label: 'Edital verticalizado Polícia Federal — Agente',
          },
          { href: '/editais/inss-tecnico', label: 'Edital verticalizado INSS — Técnico' },
        ],
      },
    ],
    appConnection: {
      heading: 'Controle taxa líquida e erros de pegadinha em um só painel',
      body: 'No Extrato você importa editais da PF, PRF e INSS prontos, acompanha a evolução semanal por disciplina e transforma cada pegadinha em revisão SM-2.',
      primaryCtaLabel: 'Importar edital Cebraspe grátis',
      primaryCtaHref: '/editais/policiais',
      secondaryCtaLabel: 'Simular nota líquida agora',
      secondaryCtaHref: '/ferramentas/nota-liquida-cebraspe',
    },
    faqs: [
      {
        question: 'Sempre vale deixar itens em branco na prova do Cebraspe?',
        answer:
          'Só quando a prova aplica fator de penalidade (1:1 ou 0,5:1) e sua taxa histórica de acerto nas dúvidas fica abaixo do ponto de equilíbrio (50% no 1:1).',
      },
      {
        question: 'Quantos simulados devo fazer antes da prova Cebraspe?',
        answer:
          'O ideal é calibrar seu critério de chute em pelo menos 6 a 10 simulados cronometrados com marcação explícita de dúvida antes da prova oficial.',
      },
      {
        question: 'O Cebraspe cobra só Certo ou Errado?',
        answer:
          'Não. Embora seja famoso pelos 120 itens de Certo/Errado, a banca também aplica múltipla escolha (A a E) sem penalidade em vários concursos; confira sempre o edital.',
      },
    ],
    relatedSlugs: [
      'caderno-de-erros-pratico',
      'como-estudar-por-edital-verticalizado',
      'como-estudar-banca-fgv',
    ],
  },
  {
    slug: 'como-estudar-banca-fgv',
    title: 'Como estudar para a banca FGV: interpretação, casos longos e gestão de tempo',
    seoTitle: 'Como estudar para a banca FGV em concursos e OAB · Extrato de Estudos',
    description:
      'Veja como treinar leitura ativa, casos práticos de Direito e Português da banca FGV sem estourar o relógio no dia da prova.',
    category: 'Bancas',
    readingMinutes: 5,
    tldr: 'A FGV cobra menos decoreba literal e mais aplicação em casos práticos e enunciados longos, tanto em Língua Portuguesa quanto em Direito e Raciocínio Lógico. O maior inimigo na prova é o tempo por questão: treine baterias cronometradas e mapeie termos clássicos da banca.',
    sections: [
      {
        id: 'caracteristicas-fgv',
        title: 'O que muda no seu treino diário ao enfrentar a FGV',
        paragraphs: [
          'Mesmo quem domina a lei seca costuma cair no rendimento quando resolve questões da FGV pela primeira vez porque os enunciados trazem histórias contextualizadas com quatro ou cinco linhas antes da pergunta.',
          'Em Língua Portuguesa, a banca prioriza semântica, reescrita, valor contextual de conectivos e interpretação fina em cima de frases curtas.',
        ],
        bullets: [
          'Resolva blocos cronometrados de 20 a 30 questões da FGV medindo minutos médios por item.',
          'Em Direito e Contabilidade, resolva sempre buscando identificar qual instituto ou súmula está escondido no caso narrado.',
          'Registre no caderno de erros os padrões recorrentes de Português da FGV sem misturar com questões de outras bancas.',
        ],
        links: [
          {
            href: '/ferramentas/meta-questoes-concurso',
            label: 'Calcular meta diária de questões até a prova',
          },
        ],
      },
      {
        id: 'editais-fgv',
        title: 'Editais FGV prontos para organizar sua rotina',
        paragraphs: [
          'Você já encontra no catálogo do Extrato modelos de provas organizadas pela FGV para testar a divisão de pesos e montar o seu ciclo semanal.',
        ],
        links: [
          {
            href: '/editais/oab-exame-ordem',
            label: 'Edital OAB — Exame de Ordem (FGV, 80 questões)',
          },
          { href: '/editais/rfb-auditor-fiscal', label: 'Edital Receita Federal — Auditor-Fiscal' },
          { href: '/editais/exames-nacionais', label: 'Ver hub de Exames Nacionais' },
        ],
      },
    ],
    appConnection: {
      heading: 'Meça sua velocidade e acerto por banca dentro do Extrato',
      body: 'Ao registrar questões no Extrato você enxerga acurácia ponderada e revisita no caderno de erros exatamente os enunciados FGV em que trocou a alternativa certa na reta final.',
      primaryCtaLabel: 'Abrir plano para FGV grátis',
      primaryCtaHref: '/app?edital=oab-exame-ordem',
      secondaryCtaLabel: 'Ver edital OAB (FGV)',
      secondaryCtaHref: '/editais/oab-exame-ordem',
    },
    faqs: [
      {
        question: 'Vale fazer questões de outras bancas ao estudar para FGV?',
        answer:
          'No início de um tópico novo pode ajudar a fixar o conceito básico, mas nos últimos 60% do treino em Português e Direito vale priorizar questões reais da FGV.',
      },
      {
        question: 'Como não faltar tempo na prova da FGV?',
        answer:
          'Treine com cronômetro marcando um teto de 2,5 a 3 minutos por questão e pratique pular enunciados extensos na primeira passada para voltar depois.',
      },
      {
        question: 'Preciso ler doutrina extensa para ir bem na FGV?',
        answer:
          'Na maioria das carreiras policiais, tribunais, fiscais e OAB, uma boa base de lei seca comentada somada a centenas de casos práticos da própria FGV traz retorno mais rápido.',
      },
    ],
    relatedSlugs: [
      'como-estudar-banca-cebraspe',
      'como-estudar-banca-fcc',
      'caderno-de-erros-pratico',
    ],
  },
  {
    slug: 'como-estudar-banca-fcc',
    title: 'Como estudar para a banca FCC: lei seca, ritmo e foco em tribunais',
    seoTitle:
      'Como estudar para a banca FCC em tribunais e carreiras administrativas · Extrato de Estudos',
    description:
      'Estratégia objetiva para provas da Fundação Carlos Chagas (FCC): peso da letra da lei, súmulas em blocos específicos e distribuição de revisões.',
    category: 'Bancas',
    readingMinutes: 5,
    tldr: 'A FCC combina cobrança rigorosa da literalidade legal em disciplinas específicas com enunciados objetivos e alternativas parecidas nos detalhes (prazos, exceções e quóruns). Revisões espaçadas curtas de lei seca e resolução intensa de provas de TRTs, TREs e TJs garantem regularidade acima de 80%.',
    sections: [
      {
        id: 'perfil-fcc',
        title: 'Onde estão os pontos decisivos nas provas da FCC',
        paragraphs: [
          'Em concursos de Tribunais e área Administrativa, a nota de corte costuma ser alta: não basta "entender a ideia" do artigo, porque a banca altera uma palavra do parágrafo ou troca o prazo de 10 por 15 dias entre as cinco alternativas.',
          'Por isso, marcar os artigos que você errou por detalhe dentro do seu edital verticalizado evita reler o código inteiro sem direção.',
        ],
        bullets: [
          'Alterne leitura dirigida de lei seca com baterias de 30 questões da FCC por bloco.',
          'Marque cada prazo, competência privativa ou exceção errada em flashcards objetivos.',
          'Respeite os pesos de Conhecimentos Específicos na hora de dividir as horas semanais.',
        ],
        links: [
          {
            href: '/ferramentas/ciclo-de-estudos',
            label: 'Gerar ciclo semanal ponderado por peso',
          },
          {
            href: '/ferramentas/calculadora-peso-edital',
            label: 'Simular nota ponderada em tribunais',
          },
        ],
      },
      {
        id: 'hub-tribunais-fcc',
        title: 'Explore editais de tribunais com pesos mapeados',
        paragraphs: [
          'Compare a distribuição de pontos entre Português, Direito e blocos específicos nos principais editais de tribunais antes de travar sua carga semanal.',
        ],
        links: [
          { href: '/editais/tribunais', label: 'Explorar hub de Tribunais e Justiça Eleitoral' },
          { href: '/editais/tjsp-escrevente', label: 'Edital verticalizado TJSP — Escrevente' },
        ],
      },
    ],
    appConnection: {
      heading: 'Transforme prazos e detalhes de lei seca em memória estável',
      body: 'No Extrato, você distribui seu ciclo pelo peso real do edital de tribunal e usa o caderno de erros SM-2 para fixar cada detalhe cobrado em prova.',
      primaryCtaLabel: 'Montar ciclo grátis no Extrato',
      primaryCtaHref: '/app',
      secondaryCtaLabel: 'Ver editais de tribunais',
      secondaryCtaHref: '/editais/tribunais',
    },
    faqs: [
      {
        question: 'Na FCC compensa decorar prazos e competências?',
        answer:
          'Sim, especialmente nos artigos mais recorrentes em provas anteriores de TRTs, TREs e TJs, revisados em intervalos espaçados curtos em vez de releitura passiva.',
      },
      {
        question: 'Qual a diferença prática entre estudar para FCC e FGV?',
        answer:
          'A FCC tende a premiar precisão literal e domínio direto da norma e súmulas clássicas; a FGV exige mais tempo de leitura interpretativa em situações hipotéticas.',
      },
      {
        question: 'Como manter a regularidade em Português para a FCC?',
        answer:
          'Mantenha ao menos dois blocos curtos semanais focados em concordância, regência, pontuação e reescrita com questões da própria banca.',
      },
    ],
    relatedSlugs: [
      'como-estudar-banca-fgv',
      'como-montar-ciclo-de-estudos',
      'revisao-espacada-sm2-concursos',
    ],
  },
];

const GUIDE_MAP = new Map<string, GuidePageModel>(GUIDE_PAGES.map(guide => [guide.slug, guide]));

export function getGuidePageBySlug(slug: string): GuidePageModel | null {
  return GUIDE_MAP.get(slug) ?? null;
}

function renderHead(options: {
  title: string;
  description: string;
  path: string;
  ogType: 'website' | 'article';
  structuredData: unknown;
}): string {
  const canonical = `${SITE_URL}${options.path}`;
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(options.title)}</title>
  <meta name="description" content="${escapeHtml(options.description)}">
  <link rel="canonical" href="${canonical}">
  <meta property="og:type" content="${options.ogType}">
  <meta property="og:locale" content="pt_BR">
  <meta property="og:site_name" content="Extrato de Estudos">
  <meta property="og:title" content="${escapeHtml(options.title)}">
  <meta property="og:description" content="${escapeHtml(options.description)}">
  <meta property="og:url" content="${canonical}">
  <meta property="og:image" content="${OG_IMAGE_URL}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(options.title)}">
  <meta name="twitter:description" content="${escapeHtml(options.description)}">
  <meta name="twitter:image" content="${OG_IMAGE_URL}">
  <link rel="icon" type="image/svg+xml" href="/icons/app-icon.svg">
  <link rel="stylesheet" href="/styles/fonts.css">
  <link rel="stylesheet" href="/styles/tokens.css">
  <link rel="stylesheet" href="/styles/public-pages.css">
  <script type="application/ld+json">${jsonLd(options.structuredData)}</script>
</head>`;
}

function renderSectionBlock(section: GuideSection): string {
  const paragraphs = section.paragraphs.map(p => `      <p>${escapeHtml(p)}</p>`).join('\n');
  const bullets = section.bullets?.length
    ? `\n      <ul class="guide-list">\n${section.bullets.map(item => `        <li>${escapeHtml(item)}</li>`).join('\n')}\n      </ul>`
    : '';
  const table = section.table
    ? `\n      <div class="table-wrap">\n        <table>${
        section.table.caption
          ? `\n          <caption class="note">${escapeHtml(section.table.caption)}</caption>`
          : ''
      }\n          <thead><tr>${section.table.headers
        .map(header => `<th scope="col">${escapeHtml(header)}</th>`)
        .join('')}</tr></thead>\n          <tbody>\n${section.table.rows
        .map(
          row =>
            `            <tr><th scope="row">${escapeHtml(row[0])}</th>${row
              .slice(1)
              .map(cell => `<td>${escapeHtml(cell)}</td>`)
              .join('')}</tr>`
        )
        .join('\n')}\n          </tbody>\n        </table>\n      </div>`
    : '';
  const links = section.links?.length
    ? `\n      <ul class="cards">\n${section.links
        .map(
          link =>
            `        <li><a href="${escapeHtml(link.href)}">${escapeHtml(link.label)}</a></li>`
        )
        .join('\n')}\n      </ul>`
    : '';

  return `    <section aria-labelledby="${escapeHtml(section.id)}">
      <h2 id="${escapeHtml(section.id)}">${escapeHtml(section.title)}</h2>
${paragraphs}${bullets}${table}${links}
    </section>`;
}

/**
 * Renderiza o hub estático /guias listando todos os guias práticos e comparativos.
 */
export function renderGuideIndexHtml(guides: readonly GuidePageModel[] = GUIDE_PAGES): string {
  const title = 'Guias práticos de estudo para concursos · Extrato de Estudos';
  const description =
    'Guias diretos ao ponto sobre ciclo de estudos, revisão espaçada SM-2, caderno de erros, bancas (Cebraspe, FGV, FCC) e comparativos honestos.';

  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        name: 'Guias práticos de estudo para concursos',
        description,
        url: `${SITE_URL}/guias`,
        inLanguage: 'pt-BR',
        dateModified: PUBLIC_SEO_LASTMOD,
      },
      {
        '@type': 'ItemList',
        itemListElement: guides.map((guide, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: guide.title,
          url: `${SITE_URL}/guias/${guide.slug}`,
        })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Extrato de Estudos', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'Guias', item: `${SITE_URL}/guias` },
        ],
      },
    ],
  };

  return `${renderHead({
    title,
    description,
    path: '/guias',
    ogType: 'website',
    structuredData,
  })}
<body>
${renderPublicHeader('guias')}
  <main class="pub-main pub-main--wide">
    <section class="pub-hero">
      <p class="pub-pill"><span class="pub-pill-dot" aria-hidden="true"></span>Método prático · Sem cadastro</p>
      <h1>Guias práticos e comparativos</h1>
      <p class="lead">Ciclo ponderado, revisão espaçada SM-2, caderno de erros, edital verticalizado e comparativo honesto entre planilha e o Extrato.</p>
    </section>

    <h2 id="todos-guias">Escolha por tema</h2>
    <ul class="pub-card-grid">
${guides
  .map(
    guide =>
      `      <li><a class="pub-card" href="/guias/${escapeHtml(guide.slug)}"><span class="pub-card-top"><span class="pub-tag">${escapeHtml(guide.category)}</span><span class="pub-card-meta">${guide.readingMinutes} min de leitura</span></span><span class="pub-card-title">${escapeHtml(guide.title)}</span><span class="pub-card-desc">${escapeHtml(guide.description)}</span><span class="pub-card-link">Ler guia →</span></a></li>`
  )
  .join('\n')}
    </ul>

    <div class="guide-cta-box">
      <h2>Prefere explorar direto com dados preenchidos?</h2>
      <p>Abra a demonstração interativa ou monte seu próprio plano no navegador gratuitamente.</p>
      <div class="guide-actions">
        <a class="cta-accent" href="/app">Começar grátis sem cadastro</a>
        <a class="cta-on-dark" href="/editais">Ver editais verticalizados</a>
      </div>
    </div>
${renderPublicFooter()}
  </main>
</body>
</html>
`;
}

/**
 * Renderiza a página estática de um guia individual em /guias/<slug>.
 */
export function renderGuidePageHtml(guide: GuidePageModel): string {
  const path = `/guias/${guide.slug}`;
  const canonical = `${SITE_URL}${path}`;
  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        headline: guide.title,
        description: guide.description,
        inLanguage: 'pt-BR',
        datePublished: PUBLIC_SEO_LASTMOD,
        dateModified: PUBLIC_SEO_LASTMOD,
        image: OG_IMAGE_URL,
        mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
        author: { '@type': 'Organization', name: 'Extrato de Estudos', url: `${SITE_URL}/` },
        publisher: {
          '@type': 'Organization',
          name: 'Extrato de Estudos',
          url: `${SITE_URL}/`,
          logo: { '@type': 'ImageObject', url: `${SITE_URL}/icons/icon-512.png` },
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Extrato de Estudos', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'Guias', item: `${SITE_URL}/guias` },
          { '@type': 'ListItem', position: 3, name: guide.title, item: canonical },
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: guide.faqs.map(faq => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: { '@type': 'Answer', text: faq.answer },
        })),
      },
    ],
  };

  const relatedGuides = guide.relatedSlugs
    .map(slug => GUIDE_MAP.get(slug))
    .filter((item): item is GuidePageModel => Boolean(item));

  return `${renderHead({
    title: guide.seoTitle,
    description: guide.description,
    path,
    ogType: 'article',
    structuredData,
  })}
<body>
${renderPublicHeader('guias')}
  <main class="pub-main pub-main--article">
    <a class="pub-breadcrumb" href="/guias">← Todos os guias</a>
    <h1>${escapeHtml(guide.title)}</h1>
    <div class="pub-meta-row">
      <span class="pub-tag">${escapeHtml(guide.category)}</span>
      <span>${guide.readingMinutes} min de leitura</span>
      <span>Atualizado em ${escapeHtml(PUBLIC_SEO_LASTMOD)}</span>
    </div>
    <p class="lead">${escapeHtml(guide.description)}</p>

    <aside class="guide-tldr" aria-label="Resumo rápido">
      <strong>Em resumo</strong>
      <p>${escapeHtml(guide.tldr)}</p>
    </aside>

${guide.sections.map(renderSectionBlock).join('\n\n')}

    <section class="guide-cta-box" aria-labelledby="aplicar-no-extrato">
      <h2 id="aplicar-no-extrato">${escapeHtml(guide.appConnection.heading)}</h2>
      <p>${escapeHtml(guide.appConnection.body)}</p>
      <div class="guide-actions">
        <a class="cta-accent" href="${escapeHtml(guide.appConnection.primaryCtaHref)}">${escapeHtml(guide.appConnection.primaryCtaLabel)}</a>
${
  guide.appConnection.secondaryCtaHref && guide.appConnection.secondaryCtaLabel
    ? `        <a class="cta-on-dark" href="${escapeHtml(guide.appConnection.secondaryCtaHref)}">${escapeHtml(guide.appConnection.secondaryCtaLabel)}</a>\n`
    : ''
}      </div>
    </section>

    <h2 id="perguntas-frequentes">Perguntas frequentes</h2>
${guide.faqs
  .map(
    faq => `    <details>
      <summary>${escapeHtml(faq.question)}</summary>
      <p>${escapeHtml(faq.answer)}</p>
    </details>`
  )
  .join('\n')}

${
  relatedGuides.length
    ? `    <h2 id="guias-relacionados">Continue lendo</h2>
    <ul class="pub-card-grid">
${relatedGuides
  .map(
    item =>
      `      <li><a class="pub-card" href="/guias/${escapeHtml(item.slug)}"><span class="pub-card-top"><span class="pub-tag">${escapeHtml(item.category)}</span><span class="pub-card-meta">${item.readingMinutes} min</span></span><span class="pub-card-title">${escapeHtml(item.title)}</span><span class="pub-card-link">Ler guia →</span></a></li>`
  )
  .join('\n')}
    </ul>\n`
    : ''
}${renderPublicFooter()}
  </main>
</body>
</html>
`;
}
