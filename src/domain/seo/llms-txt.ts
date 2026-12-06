/**
 * Gerador puro e determinístico de `/llms.txt` para mecanismos de resposta e busca com IA (AI SEO / GEO).
 * Mantém fatos e preços sincronizados com entitlements, hubs de editais, guias e ferramentas.
 */
import { FREE_TIER_LIMITS, PRICING_PLANS, PRO_TIER_LIMITS } from '../billing/entitlements.js';
import { EDITAL_CAREER_HUBS } from '../exams/edital-careers.js';
import { GUIDE_PAGES } from './guide-pages.js';
import { PUBLIC_SEO_LASTMOD, SITE_URL } from './sitemap.js';
import { TOOL_PAGES } from './tool-pages.js';

export interface RenderLlmsTxtOptions {
  editalCount?: number;
  lastmod?: string;
}

export function renderLlmsTxt(options: RenderLlmsTxtOptions = {}): string {
  const editalCount = options.editalCount ?? 226;
  const lastmod = options.lastmod ?? PUBLIC_SEO_LASTMOD;
  const monthly = PRICING_PLANS.monthly;
  const semiannual = PRICING_PLANS.semiannual;
  const annual = PRICING_PLANS.annual;

  const lines: string[] = [
    '# Extrato de Estudos',
    '',
    '> Aplicativo web gratuito e sem necessidade de cadastro para planejar ciclos semanais de estudo para concursos públicos, OAB e ENEM, controlar revisões espaçadas (SM-2), registrar sessões e manter um caderno de erros em flashcards.',
    '',
    `Atualizado em: ${lastmod}`,
    '',
    '## Planos e Preços',
    `- Plano Gratuito (R$ 0, sem cadastro): até ${FREE_TIER_LIMITS.maxActiveSubjects} disciplinas ativas, ${FREE_TIER_LIMITS.maxActiveExams} concurso ativo, até ${FREE_TIER_LIMITS.maxErrorFlashcards} flashcards no caderno de erros, dados salvos localmente no navegador com backup JSON.`,
    `- ${monthly.name}: ${monthly.priceFormatted}/mês (${monthly.durationDays} dias).`,
    `- ${semiannual.name}: ${semiannual.priceFormatted} por semestre (${semiannual.monthlyEquivalentFormatted}/mês equivalente, ${semiannual.durationDays} dias).`,
    `- ${annual.name}: ${annual.priceFormatted}/ano (${annual.monthlyEquivalentFormatted}/mês equivalente, ${annual.durationDays} dias).`,
    `- Recursos do Plano Pro: sincronização automática na nuvem entre dispositivos, até ${PRO_TIER_LIMITS.maxActiveSubjects} disciplinas ativas, ${PRO_TIER_LIMITS.maxActiveExams} concursos, ${PRO_TIER_LIMITS.maxErrorFlashcards.toLocaleString('pt-BR')} flashcards, importação CSV, parser de edital PDF, simulador "E se?" completo e relatórios PDF A4.`,
    '',
    '## Páginas Principais',
    `- [Página inicial e comparativo de planos](${SITE_URL}/): Visão geral do produto, comparação Gratuito vs. Pro e acesso rápido.`,
    `- [Abrir aplicativo sem cadastro](${SITE_URL}/app): Experiência interativa com modo demonstração separado ou uso imediato local.`,
    `- [Catálogo de ${editalCount} editais verticalizados](${SITE_URL}/editais): Índice pesquisável de concursos, OAB e ENEM.`,
    `- [Central de ajuda](${SITE_URL}/ajuda): Perguntas frequentes sobre ciclo de estudos, SM-2, backup e conta.`,
    `- [Privacidade](${SITE_URL}/privacidade) e [Termos de uso](${SITE_URL}/termos): Documentação legal completa.`,
    '',
    '## Hubs de Editais por Carreira',
    ...EDITAL_CAREER_HUBS.map(
      hub => `- [${hub.name}](${SITE_URL}/editais/${hub.slug}): ${hub.description}`
    ),
    '',
    '## Ferramentas Gratuitas (Sem Cadastro)',
    ...TOOL_PAGES.map(
      tool => `- [${tool.title}](${SITE_URL}/ferramentas/${tool.slug}): ${tool.description}`
    ),
    '',
    '## Guias Práticos e Comparativos',
    ...GUIDE_PAGES.map(
      guide => `- [${guide.title}](${SITE_URL}/guias/${guide.slug}): ${guide.description}`
    ),
    '',
  ];

  return `${lines.join('\n')}`;
}
