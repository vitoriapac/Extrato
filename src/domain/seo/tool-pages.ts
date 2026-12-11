/**
 * Páginas estáticas públicas de ferramentas gratuitas (/ferramentas e /ferramentas/<slug>).
 * Geram HTML pré-renderizado + Schema WebApplication/FAQPage + dados compactos para hidratação CSP-safe.
 */

import { EDITAL_PAGE_IDS } from '../exams/edital-page-ids.js';
import { buildEditalPageModel } from '../exams/edital-pages.js';
import { type ToolPageSlug } from '../tools/tool-slugs.js';
import type { ExamWeightPreset } from '../../ui/tools/tool-types.js';
import { renderPublicFooter, renderPublicHeader } from './public-chrome.js';
import { PUBLIC_SEO_LASTMOD, SITE_URL } from './sitemap.js';

export { TOOL_PAGE_SLUGS, type ToolPageSlug } from '../tools/tool-slugs.js';

const OG_IMAGE_URL = `${SITE_URL}/assets/og/og-ferramentas.png`;

interface ToolFaqItem {
  question: string;
  answer: string;
}

interface ToolLinkItem {
  href: string;
  label: string;
}

export interface ToolPageModel {
  slug: ToolPageSlug;
  title: string;
  seoTitle: string;
  description: string;
  category: string;
  usesExamPresets?: boolean;
  howToInterpretTitle: string;
  howToInterpretParagraphs: readonly string[];
  appConnectionTitle: string;
  appConnectionBody: string;
  appPrimaryLabel: string;
  appPrimaryHref: string;
  appSecondaryLabel?: string;
  appSecondaryHref?: string;
  faqs: readonly ToolFaqItem[];
  relatedLinks: readonly ToolLinkItem[];
}

export const TOOL_PAGES: readonly ToolPageModel[] = [
  {
    slug: 'horas-ate-a-prova',
    title: 'Calculadora de horas líquidas até a prova',
    seoTitle: 'Calculadora de horas líquidas até a prova de concurso · Extrato de Estudos',
    description:
      'Calcule exatamente quantas horas líquidas reais você ainda tem entre hoje e a data da prova, considerando dias úteis, fins de semana e margem para imprevistos.',
    category: 'Planejamento',
    howToInterpretTitle: 'Como usar esse número sem montar um cronograma impossível',
    howToInterpretParagraphs: [
      'A maioria dos candidatos estima horas multiplicando o melhor cenário possível ("4 h todo dia") pelos meses até o edital. Quando a rotina real aperta, o plano acumula atrasos logo na segunda semana.',
      'Ao aplicar uma margem de 10% a 20% para imprevistos, você passa a planejar sobre sua capacidade real e enxerga quantos blocos de 50 minutos cabem para teoria, questões e revisão.',
    ],
    appConnectionTitle: 'Transforme essas horas em ciclo semanal no Extrato',
    appConnectionBody:
      'Com sua média semanal realista calculada, abra o Extrato de Estudos para dividir essas horas entre as matérias do edital sem cadastro e acompanhar sua aderência semana a semana.',
    appPrimaryLabel: 'Montar plano semanal grátis',
    appPrimaryHref: '/app',
    appSecondaryLabel: 'Explorar editais prontos',
    appSecondaryHref: '/editais',
    faqs: [
      {
        question: 'Qual margem para imprevistos devo usar até a prova?',
        answer:
          'Quem trabalha em horário integral costuma se dar melhor reservando 15% a 20% de margem. Quem estuda em tempo integral consegue operar com 10%.',
      },
      {
        question: 'O dia da prova entra na contagem das horas?',
        answer:
          'Não. A calculadora conta até a véspera da prova para manter sua projeção realista.',
      },
      {
        question: 'Devo dividir todo o tempo desde o início em 60/25/15?',
        answer:
          'No pré-edital faz sentido pesar mais em base teórica (60%); na reta final, vale inverter parte desse tempo para baterias de questões e simulados.',
      },
    ],
    relatedLinks: [
      { href: '/ferramentas/ciclo-de-estudos', label: 'Gerador de ciclo de estudos por peso' },
      {
        href: '/ferramentas/meta-questoes-concurso',
        label: 'Calculadora de meta de questões até a prova',
      },
      {
        href: '/guias/como-montar-ciclo-de-estudos',
        label: 'Guia: Como montar um ciclo de estudos',
      },
    ],
  },
  {
    slug: 'ciclo-de-estudos',
    title: 'Gerador de ciclo de estudos por peso',
    seoTitle: 'Gerador de ciclo de estudos gratuito para concursos · Extrato de Estudos',
    description:
      'Gere seu ciclo de estudos ponderado pelo peso da prova e pela dificuldade em cada disciplina, com blocos intercalados para não repetir matérias em sequência.',
    category: 'Planejamento',
    usesExamPresets: true,
    howToInterpretTitle: 'Como rodar a sequência do ciclo sem refazer toda semana',
    howToInterpretParagraphs: [
      'Ao contrário da tabela rígida por dia da semana, o ciclo funciona como uma fila circular. Sempre que você concluir um bloco da sequência, avance para o número seguinte na próxima sessão de estudo.',
      'Matérias com peso maior na prova e dificuldade alta recebem mais blocos dentro de uma mesma volta sem excluir as disciplinas mais leves.',
    ],
    appConnectionTitle: 'Leve seu ciclo para o app e acompanhe cada volta',
    appConnectionBody:
      'No Extrato de Estudos, você configura até 8 disciplinas gratuitamente (sem cadastro), marca os blocos concluídos direto na aba Hoje e integra suas revisões SM-2 na mesma fila.',
    appPrimaryLabel: 'Abrir ciclo grátis no Extrato',
    appPrimaryHref: '/app',
    appSecondaryLabel: 'Ler guia de ciclo de estudos',
    appSecondaryHref: '/guias/como-montar-ciclo-de-estudos',
    faqs: [
      {
        question: 'Qual a melhor duração de bloco no ciclo?',
        answer:
          'Blocos entre 50 e 60 minutos costumam equilibrar profundidade de leitura e atenção antes de alternar de matéria.',
      },
      {
        question: 'Preciso terminar uma volta inteira dentro da mesma semana?',
        answer:
          'Não obrigatoriamente. Se a semana tiver menos horas por um imprevisto, basta continuar exatamente do bloco em que você parou.',
      },
      {
        question: 'Quando ajustar os níveis de dificuldade no ciclo?',
        answer:
          'Revise ao fim de cada semana ou após acumular novas baterias de questões: se uma matéria passou de 80% de acerto estável, baixe a dificuldade para liberar horas aos gargalos.',
      },
    ],
    relatedLinks: [
      {
        href: '/guias/como-montar-ciclo-de-estudos',
        label: 'Guia: Como montar um ciclo de estudos',
      },
      {
        href: '/ferramentas/horas-ate-a-prova',
        label: 'Calculadora de horas líquidas até a prova',
      },
      {
        href: '/ferramentas/calculadora-peso-edital',
        label: 'Calculadora de nota ponderada por edital',
      },
    ],
  },
  {
    slug: 'nota-liquida-cebraspe',
    title: 'Calculadora de nota líquida Cebraspe ("Vale chutar?")',
    seoTitle: 'Calculadora de nota líquida Cebraspe (Certo/Errado) e chute · Extrato de Estudos',
    description:
      'Calcule sua nota líquida no modelo Certo/Errado do Cebraspe, descubra o ponto de equilíbrio e veja se responder os itens em dúvida melhora ou piora seu saldo.',
    category: 'Simulados e Banca',
    howToInterpretTitle: 'A matemática por trás de "uma errada anula uma certa"',
    howToInterpretParagraphs: [
      'Na regra clássica 1:1 do Cebraspe, cada item respondido às cegas (50% de chance) gera valor esperado zero no longo prazo. Basta ter confiança real acima de 50% nos itens em dúvida para o saldo esperado ficar positivo.',
      'Use o controle deslizante com honestidade: analise em simulados anteriores quantos % dos "chutes conscientes" você realmente acerta antes de decidir na prova oficial.',
    ],
    appConnectionTitle: 'Meça sua taxa real de acerto em dúvidas por disciplina',
    appConnectionBody:
      'Importe editais Certo/Errado publicados (PF, PRF, INSS) no Extrato de Estudos e registre suas sessões de questões para saber em quais matérias seu palpite estatístico compensa.',
    appPrimaryLabel: 'Importar edital Cebraspe no app',
    appPrimaryHref: '/editais',
    appSecondaryLabel: 'Abrir aplicativo grátis',
    appSecondaryHref: '/app',
    faqs: [
      {
        question: 'No padrão 1 errada anula 1 certa, a partir de quanto compensa responder?',
        answer:
          'A partir de mais de 50% de probabilidade real de acerto. Se você ficou entre duas interpretações razoáveis com leve vantagem para uma delas, responder tende a somar pontos ao longo da prova.',
      },
      {
        question: 'Quando deixar em branco é melhor estratégia?',
        answer:
          'Quando você desconhece completamente o assunto ou quando o item exige decorar detalhe isolado sem pista contextual, situação em que sua chance cai para perto ou abaixo de 50%.',
      },
      {
        question: 'Essa conta muda se o edital aplicar penalidade de 0,5 ponto?',
        answer:
          'Sim. Com penalidade de 0,5 por erro, o ponto de equilíbrio cai para 33,3%, mudando bastante a decisão sobre deixar em branco.',
      },
    ],
    relatedLinks: [
      {
        href: '/editais/pf-agente-policia',
        label: 'Edital PF Agente de Polícia (distribuição e tópicos)',
      },
      { href: '/editais/prf-policial', label: 'Edital PRF Policial Rodoviário Federal' },
      {
        href: '/ferramentas/calculadora-peso-edital',
        label: 'Calculadora de nota ponderada por peso do edital',
      },
    ],
  },
  {
    slug: 'calculadora-peso-edital',
    title: 'Calculadora de nota ponderada por peso do edital',
    seoTitle: 'Calculadora de nota ponderada e pesos do edital · Extrato de Estudos',
    description:
      'Simule sua pontuação considerando os pesos oficiais de cada bloco ou disciplina do edital e descubra onde +10 pontos percentuais de acerto geram mais pontos.',
    category: 'Estratégia de Edital',
    usesExamPresets: true,
    howToInterpretTitle: 'Por que acerto bruto engana na hora de priorizar a semana',
    howToInterpretParagraphs: [
      'Acertar 80% em Conhecimentos Básicos com peso 1 e 60% em Específicos com peso 2 ou 3 produz notas finais muito diferentes do que sugere a média simples.',
      'A coluna "+10 p.p. rende" mostra diretamente onde evoluir seu percentual traz o maior ganho marginal de pontuação na prova.',
    ],
    appConnectionTitle: 'Importe o edital selecionado direto para o seu plano',
    appConnectionBody:
      'Todos os concursos listados no seletor acima têm plano pronto para importar no Extrato de Estudos com distribuição de matérias, pesos e lista de tópicos.',
    appPrimaryLabel: 'Ver todos os editais',
    appPrimaryHref: '/editais',
    appSecondaryLabel: 'Começar grátis no app',
    appSecondaryHref: '/app',
    faqs: [
      {
        question: 'Como interpretar o ranking "+10 p.p. rende"?',
        answer:
          'Ele calcula quantos pontos extras você ganharia na nota final se aumentasse em até 10 pontos percentuais o seu acerto naquela disciplina/bloco.',
      },
      {
        question: 'Posso simular um edital que ainda não está no catálogo?',
        answer:
          'Sim. Escolha "Modelo personalizado" no seletor e preencha o nome dos blocos, quantidade de questões e peso de cada item.',
      },
      {
        question: 'A calculadora aplica automaticamente notas de corte eliminatórias por bloco?',
        answer:
          'Aqui ela calcula a soma ponderada de pontos; quando o edital selecionado possui regra eliminatória conhecida, exibimos o lembrete logo abaixo do seletor.',
      },
    ],
    relatedLinks: [
      {
        href: '/guias/como-estudar-por-edital-verticalizado',
        label: 'Guia: Como estudar por edital verticalizado',
      },
      { href: '/ferramentas/ciclo-de-estudos', label: 'Gerador de ciclo de estudos por peso' },
      { href: '/ferramentas/nota-liquida-cebraspe', label: 'Calculadora de nota líquida Cebraspe' },
    ],
  },
  {
    slug: 'meta-questoes-concurso',
    title: 'Calculadora de meta de questões até a prova',
    seoTitle: 'Calculadora de meta diária de questões para concursos · Extrato de Estudos',
    description:
      'Descubra quantas questões por dia de estudo você precisa resolver para cobrir seu edital até a prova, incluindo o tempo real de correção dos erros.',
    category: 'Prática e Questões',
    howToInterpretTitle: 'Meta realista inclui minutos de correção, não só cliques',
    howToInterpretParagraphs: [
      'Prometer "150 questões por dia" ignorando o tempo de ler comentários e registrar erros gera metas impossíveis para quem também avança teoria e trabalha.',
      'Multiplicar a meta diária por 2,5 a 4 minutos por questão revela rapidamente se o volume cabe na sua rotina semanal.',
    ],
    appConnectionTitle: 'Acompanhe sua meta semanal e caderno de erros no Extrato',
    appConnectionBody:
      'No Extrato de Estudos, você define sua meta semanal de questões e registra cada bateria por tópico, transformando os erros direto em flashcards SM-2.',
    appPrimaryLabel: 'Configurar meta de questões no app',
    appPrimaryHref: '/app',
    appSecondaryLabel: 'Guia de caderno de erros prático',
    appSecondaryHref: '/guias/caderno-de-erros-pratico',
    faqs: [
      {
        question: 'Quantas questões por tópico são suficientes no primeiro ciclo?',
        answer:
          'Em geral, 20 a 30 questões por tópico já validam o entendimento inicial; assuntos de alto peso ou baixo acerto pedem 50 a 100 questões acumuladas ao longo das revisões.',
      },
      {
        question: 'Qual tempo médio considerar por questão corrigida?',
        answer:
          'Entre 2,5 e 3,5 minutos por questão (lendo o comando, respondendo e analisando o erro quando houver) é uma referência prática realista.',
      },
      {
        question: 'O que fazer se o resultado marcar "Volume muito alto"?',
        answer:
          'Reduza a meta por tópico nos assuntos de peso menor do edital ou foque primeiro nos 60% dos tópicos que respondem pela maior parte das questões.',
      },
    ],
    relatedLinks: [
      { href: '/guias/caderno-de-erros-pratico', label: 'Guia: Caderno de erros prático' },
      {
        href: '/ferramentas/horas-ate-a-prova',
        label: 'Calculadora de horas líquidas até a prova',
      },
      {
        href: '/ferramentas/modelo-caderno-de-erros',
        label: 'Folha A4 de caderno de erros para imprimir',
      },
    ],
  },
  {
    slug: 'diagnostico-plano-estudos',
    title: 'Diagnóstico rápido do plano de estudos (Raio-X em 6 perguntas)',
    seoTitle: 'Diagnóstico gratuito do plano de estudos em 6 perguntas · Extrato de Estudos',
    description:
      'Avalie em 30 segundos se sua rotina tem gargalos de carga horária, revisão espaçada, caderno de erros ou priorização por peso, com plano prático de ajuste.',
    category: 'Diagnóstico',
    howToInterpretTitle: 'Corrija o gargalo antes de aumentar as horas brutas',
    howToInterpretParagraphs: [
      'Aumentar de 15 para 25 horas semanais em cima de um plano sem revisão nem registro de erros apenas acelera o esquecimento do que foi lido semanas antes.',
      'Priorize os três pontos apontados abaixo em ordem do maior impacto para estabilizar sua constância nas próximas duas semanas.',
    ],
    appConnectionTitle: 'Veja esses ajustes funcionando na prática em 1 minuto',
    appConnectionBody:
      'Abra a demonstração interativa já preenchida do Extrato para visualizar ciclo ponderado, fila SM-2, caderno de erros e acompanhamento semanal sem alterar nenhum dado seu.',
    appPrimaryLabel: 'Abrir demonstração preenchida',
    appPrimaryHref: '/app?demo=1',
    appSecondaryLabel: 'Começar grátis no navegador',
    appSecondaryHref: '/app',
    faqs: [
      {
        question: 'Qual pontuação indica um plano operacional saudável?',
        answer:
          'Acima de 80 pontos indica rotina bem amarrada. Entre 50 e 79 pontos já há boa constância, mas com 2 ou 3 ajustes capazes de melhorar bastante sua retenção.',
      },
      {
        question: 'Preciso resolver todos os gargalos no mesmo dia?',
        answer:
          'Não. Ataque o gargalo número 1 nesta semana (normalmente calibrar carga realista ou ativar revisão espaçada) e implemente o seguinte após 7 dias.',
      },
      {
        question: 'Quem usa planilha também se beneficia deste diagnóstico?',
        answer:
          'Sim. Veja também nosso comparativo entre planilha e aplicativo para decidir onde vale automatizar seu controle.',
      },
    ],
    relatedLinks: [
      {
        href: '/guias/planilha-de-estudos-vs-extrato',
        label: 'Planilha de estudos vs. Extrato de Estudos',
      },
      { href: '/guias/revisao-espacada-sm2-concursos', label: 'Guia: Revisão espaçada SM-2' },
      { href: '/ferramentas/ciclo-de-estudos', label: 'Gerador de ciclo de estudos por peso' },
    ],
  },
  {
    slug: 'modelo-caderno-de-erros',
    title: 'Gerador de folha de caderno de erros para imprimir (A4)',
    seoTitle: 'Modelo de caderno de erros para imprimir em PDF A4 grátis · Extrato de Estudos',
    description:
      'Personalize sua folha A4 de caderno de erros com matérias do concurso e legenda de causas (teoria, leitura, pegadinha, desatenção) para imprimir ou salvar em PDF.',
    category: 'Prática e Questões',
    usesExamPresets: true,
    howToInterpretTitle: 'Como preencher a folha sem virar um segundo caderno gigante',
    howToInterpretParagraphs: [
      'A coluna da regra exige caber em uma única frase curta. Se você precisar de meio caderno para explicar o erro, isole primeiro o artigo ou a exceção exata que faltou.',
      'Marque a coluna Causa (T, L, P ou D) no fim da bateria: após duas folhas, fica evidente se você perde mais pontos por lacuna teórica ou por leitura apressada.',
    ],
    appConnectionTitle: 'Prefere flashcards digitais com reteste automático no celular?',
    appConnectionBody:
      'Imprima quantas folhas quiser no papel, e quando quiser automatizar quando retestar cada erro pelo algoritmo SM-2, use o caderno de erros do Extrato (até 30 flashcards grátis sem cadastro).',
    appPrimaryLabel: 'Testar caderno de erros digital grátis',
    appPrimaryHref: '/app',
    appSecondaryLabel: 'Ler método em 4 campos',
    appSecondaryHref: '/guias/caderno-de-erros-pratico',
    faqs: [
      {
        question: 'Como salvar a folha como arquivo PDF pelo navegador?',
        answer:
          'Clique em "Imprimir / Salvar PDF A4" e selecione "Salvar como PDF" no destino da janela de impressão do seu navegador. A página já oculta menus e botões automaticamente.',
      },
      {
        question: 'O que significam as siglas T, L, P e D na coluna Causa?',
        answer:
          'T = Lacuna teórica, L = Leitura apressada, P = Pegadinha da banca e D = Desatenção/comando (como pular "exceto" ou "incorreta").',
      },
      {
        question: 'Posso puxar automaticamente as matérias do meu edital?',
        answer:
          'Sim. Escolha um concurso no seletor de editais para pré-preencher o cabeçalho e distribuir as matérias nas linhas da folha.',
      },
    ],
    relatedLinks: [
      {
        href: '/guias/caderno-de-erros-pratico',
        label: 'Guia: Caderno de erros prático em 4 campos',
      },
      {
        href: '/guias/revisao-espacada-sm2-concursos',
        label: 'Guia: Revisão espaçada SM-2 para concursos',
      },
      {
        href: '/ferramentas/meta-questoes-concurso',
        label: 'Calculadora de meta de questões até a prova',
      },
    ],
  },
  {
    slug: 'simulador-revisao-espacada',
    title: 'Simulador de carga de revisão espaçada (SM-2 vs. 24h/7d/30d)',
    seoTitle: 'Simulador de revisão espaçada SM-2 vs. 24h/7d/30d · Extrato de Estudos',
    description:
      'Compare semana a semana o volume acumulado de revisões entre intervalos fixos (24h/7d/30d) e o algoritmo adaptativo SM-2 ao longo do ciclo de estudos.',
    category: 'Revisão',
    howToInterpretTitle: 'Por que intervalos fixos travam a rotina depois da 4ª semana',
    howToInterpretParagraphs: [
      'No modelo fixo 24h/7d/30d, todos os tópicos recebem as mesmas revisões independentemente de você dominar ou errar o assunto. Conforme o edital avança, o acúmulo de revisões semanais consome quase todo o tempo de estudo novo.',
      'O algoritmo SM-2 adapta o espaçamento conforme seu desempenho real: conteúdos firmes avançam para intervalos maiores enquanto os pontos frágeis voltam mais cedo, mantendo a retenção sem sobrecarregar a semana.',
    ],
    appConnectionTitle: 'Automatize sua fila de revisões SM-2 no Extrato',
    appConnectionBody:
      'No Extrato de Estudos, cada sessão e erro registrado no Caderno de Erros agenda automaticamente a próxima revisão no momento certo, sem planilhas nem contas manuais.',
    appPrimaryLabel: 'Usar revisão SM-2 grátis no app',
    appPrimaryHref: '/app',
    appSecondaryLabel: 'Ler guia completo de SM-2',
    appSecondaryHref: '/guias/revisao-espacada-sm2-concursos',
    faqs: [
      {
        question: 'Qual é a diferença prática entre 24h/7d/30d e o algoritmo SM-2?',
        answer:
          'O método 24h/7d/30d repete os mesmos prazos para qualquer assunto. Já o SM-2 ajusta o multiplicador do próximo intervalo conforme a facilidade ou dificuldade que você demonstrou na revisão.',
      },
      {
        question: 'Quantos tópicos novos por semana são sustentáveis junto com revisões?',
        answer:
          'Para quem estuda de 2 a 3 horas por dia, entre 4 e 8 tópicos novos por semana costumam manter a fila de revisões abaixo de 30% da carga semanal no SM-2.',
      },
      {
        question: 'O que acontece quando erro um tópico difícil no SM-2?',
        answer:
          'O intervalo volta para o início (1 dia e depois 6 dias) para reforçar a memória, enquanto os tópicos já dominados continuam sendo espaçados para liberar tempo.',
      },
    ],
    relatedLinks: [
      {
        href: '/guias/revisao-espacada-sm2-concursos',
        label: 'Guia: Revisão espaçada SM-2 para concursos',
      },
      {
        href: '/ferramentas/horas-ate-a-prova',
        label: 'Calculadora de horas líquidas até a prova',
      },
      {
        href: '/ferramentas/modelo-caderno-de-erros',
        label: 'Modelo imprimível de caderno de erros',
      },
    ],
  },
];

const TOOL_MAP = new Map<string, ToolPageModel>(TOOL_PAGES.map(tool => [tool.slug, tool]));

export function getToolPageBySlug(slug: string): ToolPageModel | null {
  return TOOL_MAP.get(slug) ?? null;
}

/**
 * Extrai apenas campos enxutos dos editais com distribuição oficial para alimentar os seletores sem inflar o bundle.
 */
export function buildExamWeightPresets(): ExamWeightPreset[] {
  const presets: ExamWeightPreset[] = [];
  for (const id of EDITAL_PAGE_IDS) {
    const model = buildEditalPageModel(id);
    if (!model.distribution.length || !model.totalQuestions || !model.totalPoints) continue;
    presets.push({
      id: model.id,
      title: model.title,
      totalQuestions: model.totalQuestions,
      totalPoints: model.totalPoints,
      scoringNote: model.scoringNote,
      distribution: model.distribution.map(row => ({
        name: row.name,
        questions: row.questions,
        questionWeight: row.questionWeight,
        points: row.points,
      })),
    });
  }
  return presets;
}

const escapeHtml = (value: unknown): string =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

// Escapa '<' em JSON embutido em <script> para impedir fechamento prematuro da tag.
const safeJson = (value: unknown): string => JSON.stringify(value).replaceAll('<', '\\u003c');

function renderToolHead(options: {
  title: string;
  description: string;
  path: string;
  structuredData: unknown;
  includeClientScript?: boolean;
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
  <meta property="og:type" content="website">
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
  <script type="application/ld+json">${safeJson(options.structuredData)}</script>${
    options.includeClientScript ? '\n  <script src="/src/tools.bundle.js" defer></script>' : ''
  }
</head>`;
}

/**
 * Renderiza o hub estático /ferramentas listando todas as calculadoras e simuladores gratuitos.
 */
export function renderToolIndexHtml(tools: readonly ToolPageModel[] = TOOL_PAGES): string {
  const title = 'Ferramentas gratuitas para concursos · Extrato de Estudos';
  const description =
    'Calculadoras gratuitas e sem cadastro para concurseiros: horas até a prova, ciclo ponderado, nota líquida Cebraspe, peso do edital, meta de questões e caderno de erros A4.';

  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        name: 'Ferramentas gratuitas para concurseiros',
        description,
        url: `${SITE_URL}/ferramentas`,
        inLanguage: 'pt-BR',
        dateModified: PUBLIC_SEO_LASTMOD,
      },
      {
        '@type': 'ItemList',
        itemListElement: tools.map((tool, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: tool.title,
          url: `${SITE_URL}/ferramentas/${tool.slug}`,
        })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Extrato de Estudos', item: `${SITE_URL}/` },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Ferramentas',
            item: `${SITE_URL}/ferramentas`,
          },
        ],
      },
    ],
  };

  return `${renderToolHead({
    title,
    description,
    path: '/ferramentas',
    structuredData,
  })}
<body>
${renderPublicHeader('ferramentas')}
  <main class="pub-main pub-main--wide">
    <section class="pub-hero">
      <p class="pub-pill"><span class="pub-pill-dot" aria-hidden="true"></span>Calculadoras gratuitas · Sem cadastro</p>
      <h1>Ferramentas gratuitas para concursos</h1>
      <p class="lead">Calculadoras, geradores e diagnósticos rápidos que rodam direto no seu navegador, sem cadastro e sem custo.</p>
    </section>

    <h2 id="lista-ferramentas">Escolha uma ferramenta</h2>
    <ul class="pub-card-grid">
${tools
  .map(
    tool =>
      `      <li><a class="pub-card" href="/ferramentas/${escapeHtml(tool.slug)}"><span class="pub-card-top"><span class="pub-tag">${escapeHtml(tool.category)}</span><span class="pub-card-meta">Grátis</span></span><span class="pub-card-title">${escapeHtml(tool.title)}</span><span class="pub-card-desc">${escapeHtml(tool.description)}</span><span class="pub-card-link">Abrir ferramenta →</span></a></li>`
  )
  .join('\n')}
    </ul>

    <div class="guide-cta-box">
      <h2>Quer unir planejamento, cronômetro e revisão SM-2 em um só lugar?</h2>
      <p>Use o Extrato de Estudos gratuitamente no navegador com importação de editais e caderno de erros.</p>
      <div class="guide-actions">
        <a class="cta-accent" href="/app">Começar grátis sem cadastro</a>
        <a class="cta-on-dark" href="/guias">Ler guias de estudo</a>
      </div>
    </div>
${renderPublicFooter()}
  </main>
</body>
</html>
`;
}

/**
 * Renderiza a página estática de uma ferramenta (/ferramentas/<slug>) com SSR interativo + Schema.
 */
export function renderToolPageHtml(
  tool: ToolPageModel,
  ssrToolHtml: string,
  toolData?: { examPresets?: ExamWeightPreset[] }
): string {
  const path = `/ferramentas/${tool.slug}`;
  const canonical = `${SITE_URL}${path}`;
  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: tool.title,
        description: tool.description,
        url: canonical,
        inLanguage: 'pt-BR',
        applicationCategory: 'EducationalApplication',
        operatingSystem: 'Web',
        isAccessibleForFree: true,
        dateModified: PUBLIC_SEO_LASTMOD,
        offers: { '@type': 'Offer', category: 'Free', price: 0, priceCurrency: 'BRL' },
        provider: { '@type': 'Organization', name: 'Extrato de Estudos', url: `${SITE_URL}/` },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Extrato de Estudos', item: `${SITE_URL}/` },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Ferramentas',
            item: `${SITE_URL}/ferramentas`,
          },
          { '@type': 'ListItem', position: 3, name: tool.title, item: canonical },
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: tool.faqs.map(faq => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: { '@type': 'Answer', text: faq.answer },
        })),
      },
    ],
  };

  return `${renderToolHead({
    title: tool.seoTitle,
    description: tool.description,
    path,
    structuredData,
    includeClientScript: true,
  })}
<body>
${renderPublicHeader('ferramentas')}
  <main class="pub-main">
    <a class="pub-breadcrumb no-print" href="/ferramentas">← Todas as ferramentas</a>
    <h1 class="no-print">${escapeHtml(tool.title)}</h1>
    <div class="pub-meta-row no-print">
      <span class="pub-tag">${escapeHtml(tool.category)}</span>
      <span>Grátis e sem cadastro</span>
      <span>Atualiza ao digitar</span>
    </div>
    <p class="lead no-print">${escapeHtml(tool.description)}</p>

    <div id="tool-root" data-tool-slug="${escapeHtml(tool.slug)}">${ssrToolHtml}</div>
${
  toolData
    ? `    <script type="application/json" id="tool-data">${safeJson(toolData)}</script>\n`
    : ''
}
    <section class="no-print" aria-labelledby="como-interpretar">
      <h2 id="como-interpretar">${escapeHtml(tool.howToInterpretTitle)}</h2>
${tool.howToInterpretParagraphs.map(p => `      <p>${escapeHtml(p)}</p>`).join('\n')}
    </section>

    <section class="guide-cta-box no-print" aria-labelledby="levar-para-app">
      <h2 id="levar-para-app">${escapeHtml(tool.appConnectionTitle)}</h2>
      <p>${escapeHtml(tool.appConnectionBody)}</p>
      <div class="guide-actions">
        <a class="cta-accent" href="${escapeHtml(tool.appPrimaryHref)}">${escapeHtml(tool.appPrimaryLabel)}</a>
${
  tool.appSecondaryHref && tool.appSecondaryLabel
    ? `        <a class="cta-on-dark" href="${escapeHtml(tool.appSecondaryHref)}">${escapeHtml(tool.appSecondaryLabel)}</a>\n`
    : ''
}      </div>
    </section>

    <section class="no-print" aria-labelledby="perguntas-frequentes">
      <h2 id="perguntas-frequentes">Perguntas frequentes</h2>
${tool.faqs
  .map(
    faq => `      <details>
        <summary>${escapeHtml(faq.question)}</summary>
        <p>${escapeHtml(faq.answer)}</p>
      </details>`
  )
  .join('\n')}
    </section>

    <section class="no-print" aria-labelledby="links-relacionados">
      <h2 id="links-relacionados">Ferramentas e guias relacionados</h2>
      <ul class="pub-card-grid">
${tool.relatedLinks
  .map(
    link =>
      `        <li><a class="pub-card" href="${escapeHtml(link.href)}"><span class="pub-card-title">${escapeHtml(link.label)}</span><span class="pub-card-link">Acessar →</span></a></li>`
  )
  .join('\n')}
      </ul>
    </section>
${renderPublicFooter()}
  </main>
</body>
</html>
`;
}
