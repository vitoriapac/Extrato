/** Builders de e-mails transacionais, retenção e renovação. Puros, testáveis sob Node. */

import { renderBrandedEmailHtml } from './email-layout.ts';

export interface LifecycleEmailContent {
  subject: string;
  text: string;
  html: string;
  ctaLabel: string;
  ctaUrl: string;
}

const APP_URL = 'https://extratoestudos.com.br/app';
const ACCOUNT_LINK = 'https://extratoestudos.com.br/app?conta=1';
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / 86_400_000);
}

/** Texto e HTML do resumo semanal a partir dos totais gravados por set_weekly_digest. */
export function buildWeeklyDigest(
  displayName: string | null,
  summary: Record<string, unknown>,
  unsubscribeUrl?: string
): LifecycleEmailContent {
  const num = (key: string) => Math.max(0, Math.round(Number(summary[key]) || 0));
  const minutes = num('totalMinutes');
  const hours = `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, '0')}`;
  const activeDays = num('activeDaysCount');
  const consistencyPct = Math.min(100, Math.round((activeDays / 7) * 100));
  const streakDays = num('streakDays');
  const dueReviewsCount = num('dueReviewsCount');
  const questions = num('questionsTotal');
  const accuracy = questions > 0 ? Math.round((num('questionsCorrect') / questions) * 100) : null;
  const period = String(summary.periodLabel || 'última semana');
  const greeting = `Olá, ${displayName || 'Estudante'}.`;
  const lines = [
    greeting,
    `Resumo da semana (${period}):`,
    `Tempo estudado: ${hours} em ${activeDays} de 7 dias (${consistencyPct}% de constância), ${plural(num('sessionsCount'), 'sessão', 'sessões')}${streakDays > 1 ? ` · sequência de ${streakDays} dias` : ''}.`,
    questions > 0
      ? `Questões: ${questions} (${accuracy}% de acerto).`
      : 'Nenhuma questão registrada na semana.',
    ...(dueReviewsCount > 0
      ? [`Revisões para hoje na fila SM-2: ${plural(dueReviewsCount, 'pendente', 'pendentes')}.`]
      : []),
    `Abrir seu plano da semana: ${APP_URL}`,
    'Para parar de receber, desligue o resumo semanal em Minha conta.',
    ...(unsubscribeUrl ? [`Descadastrar: ${unsubscribeUrl}`] : []),
  ];
  const bodyParagraphs = lines.slice(0, dueReviewsCount > 0 ? 5 : 4);
  const subject = `Seu Extrato da Semana (${period}): ${hours} estudadas`;
  const ctaLabel = 'Abrir plano da semana';
  const html = renderBrandedEmailHtml({
    eyebrow: 'Resumo semanal',
    title: `Seu Extrato da Semana (${period})`,
    paragraphs: bodyParagraphs,
    ctaLabel,
    ctaUrl: APP_URL,
    footerNote: 'Para parar de receber o resumo às segundas-feiras, desligue a opção em Minha conta.',
    unsubscribeUrl,
  });
  return { subject, text: lines.join('\n'), html, ctaLabel, ctaUrl: APP_URL };
}

const PLAN_LABELS: Record<string, string> = {
  pro_monthly: 'Pro Mensal',
  pro_semiannual: 'Pro Semestral',
  pro_annual: 'Pro Anual',
};

export function planLabel(planId: string | null | undefined): string {
  return PLAN_LABELS[planId ?? ''] ?? 'Pro';
}

export function formatBrl(cents: number): string {
  const value = Math.max(0, Math.round(Number(cents) || 0));
  return `R$ ${Math.floor(value / 100).toLocaleString('pt-BR')},${String(value % 100).padStart(2, '0')}`;
}

export function formatDateBr(iso: string | null | undefined): string {
  const date = new Date(iso ?? '');
  if (Number.isNaN(date.getTime())) return '';
  return `${String(date.getUTCDate()).padStart(2, '0')}/${String(date.getUTCMonth() + 1).padStart(2, '0')}/${date.getUTCFullYear()}`;
}

function lifecycleEmail(
  subject: string,
  eyebrow: string,
  title: string,
  paragraphs: string[],
  ctaLabel: string,
  ctaUrl: string
): LifecycleEmailContent {
  const text = [...paragraphs, `${ctaLabel}: ${ctaUrl}`].join('\n');
  const html = renderBrandedEmailHtml({ eyebrow, title, paragraphs, ctaLabel, ctaUrl });
  return { subject, text, html, ctaLabel, ctaUrl };
}

/** Primeiro pagamento: "ativação" (o que o Pro liberou e 3 passos para as primeiras 24 h) + art. 49 do CDC. */
export function buildProActivationEmail(params: {
  displayName: string | null;
  planId: string | null;
  periodEndIso: string | null;
}): LifecycleEmailContent {
  const plan = planLabel(params.planId);
  const endBr = formatDateBr(params.periodEndIso);
  return lifecycleEmail(
    `Seu Extrato ${plan} está ativo: 3 passos para hoje`,
    'Ativação',
    'Seu Pro está liberado',
    [
      `Olá, ${params.displayName || 'Estudante'}.`,
      `O pagamento foi confirmado e o Extrato ${plan} está ativo${endBr ? ` até ${endBr}` : ''}. O comprovante financeiro chega pela AbacatePay; aqui vai o que muda no seu estudo.`,
      'Liberado agora: sincronização na nuvem entre computador e celular, o Simulador "E se?" para testar metas e prazos e o relatório em PDF da sua evolução.',
      'Para as próximas 24 h: 1) conecte o celular pelo QR Code em Minha conta; 2) abra o Simulador "E se?" e teste sua meta até a prova; 3) gere o primeiro relatório em PDF para ter o ponto de partida.',
      'Direito de arrependimento (art. 49 do CDC): se desistir, peça o reembolso integral em até 7 dias corridos, em Minha conta.',
    ],
    'Conectar meu celular',
    ACCOUNT_LINK
  );
}

/** Estudo feito entre dois pagamentos: diferença das contagens do retrato. Null sem retrato ou sem base. */
export function periodStudyStats(
  snapshot: Record<string, unknown> | null | undefined,
  baseline: Record<string, unknown> | null | undefined
): { minutes: number; sessions: number; streakDays: number } | null {
  if (!snapshot || !baseline) return null;
  const num = (source: Record<string, unknown>, key: string) => Math.max(0, Math.round(Number(source[key]) || 0));
  return {
    minutes: Math.max(0, num(snapshot, 'totalMinutesAllTime') - num(baseline, 'totalMinutesAllTime')),
    sessions: Math.max(0, num(snapshot, 'sessionsCountAllTime') - num(baseline, 'sessionsCountAllTime')),
    streakDays: num(snapshot, 'streakDays'),
  };
}

/** Renovação (cartão automático ou novo PIX): extrato do período pago, custo por hora e próxima cobrança. */
export function buildRenewalStatementEmail(params: {
  displayName: string | null;
  planId: string | null;
  amountCents: number;
  paymentMethod: 'pix' | 'card' | string | null;
  periodEndIso: string | null;
  autoRenew: boolean;
  stats: { minutes: number; sessions: number; streakDays: number } | null;
}): LifecycleEmailContent {
  const plan = planLabel(params.planId);
  const amount = formatBrl(params.amountCents);
  const endBr = formatDateBr(params.periodEndIso);
  const method = params.paymentMethod === 'card' ? 'cartão' : params.paymentMethod === 'pix' ? 'PIX' : 'pagamento online';
  const stats = params.stats;
  const hours = stats ? stats.minutes / 60 : 0;
  const hoursLabel = stats ? `${Math.floor(stats.minutes / 60)}h${String(stats.minutes % 60).padStart(2, '0')}` : '';

  const studyParagraph = !stats
    ? 'Ligue "E-mails de acompanhamento" em Minha conta para ver aqui, na próxima renovação, quanto você estudou no período.'
    : stats.minutes === 0
      ? 'No período que terminou, nenhuma sessão chegou ao seu extrato. Uma sessão curta hoje já recoloca o plano em movimento.'
      : `No período que terminou você estudou ${hoursLabel} em ${plural(stats.sessions, 'sessão', 'sessões')}${stats.streakDays > 1 ? `, e está numa sequência de ${stats.streakDays} dias` : ''}.`;
  const costParagraph =
    stats && hours >= 1
      ? `Na prática, seu Pro saiu a ${formatBrl(params.amountCents / hours)} por hora estudada.`
      : '';
  const nextParagraph = params.autoRenew
    ? `Próxima cobrança automática: ${endBr || 'no fim do período'}, ${amount} no ${method}. Para pausar ou cancelar, use Minha conta; o acesso já pago continua.`
    : `Seu Pro vale até ${endBr || 'o fim do período'}. Não há cobrança automática: para continuar, renove pelo app antes dessa data (${amount} no ${plan}).`;

  return lifecycleEmail(
    `Seu extrato do período: Extrato ${plan} renovado`,
    'Extrato do período',
    stats && stats.minutes > 0 ? `${hoursLabel} estudadas no período` : 'Assinatura renovada',
    [
      `Olá, ${params.displayName || 'Estudante'}.`,
      `Recebemos a renovação do Extrato ${plan} (${amount}, ${method}). O comprovante financeiro chega pela AbacatePay.`,
      studyParagraph,
      costParagraph,
      nextParagraph,
    ].filter(Boolean),
    'Ver minha evolução',
    APP_URL
  );
}

/** Confirmação de que a renovação automática foi cancelada e o acesso segue até o fim do período. */
export function buildRenewalCanceledEmail(displayName: string | null, periodEndIso: string | null): LifecycleEmailContent {
  const endBr = formatDateBr(periodEndIso);
  return lifecycleEmail(
    'Renovação automática cancelada',
    'Assinatura',
    'Sua renovação foi cancelada',
    [
      `Olá, ${displayName || 'Estudante'}.`,
      `Cancelamos a renovação automática do seu Extrato Pro. Nenhuma nova cobrança será feita.${endBr ? ` Seu acesso Pro continua até ${endBr}.` : ''}`,
      'Depois disso a conta volta ao plano Free, sem perder seus registros. Se mudar de ideia, é só assinar de novo em Minha conta.',
    ],
    'Abrir Minha conta',
    ACCOUNT_LINK
  );
}

/** Renovação pausada por 30 dias: o acesso pago continua, a próxima cobrança fica suspensa. */
export function buildRenewalPausedEmail(
  displayName: string | null,
  periodEndIso: string | null,
  pausedUntilIso: string | null
): LifecycleEmailContent {
  const endBr = formatDateBr(periodEndIso);
  const pausedBr = formatDateBr(pausedUntilIso);
  return lifecycleEmail(
    'Renovação automática pausada',
    'Assinatura',
    'Sua renovação está pausada',
    [
      `Olá, ${displayName || 'Estudante'}.`,
      `Pausamos a renovação automática do seu Extrato Pro${pausedBr ? ` até ${pausedBr}` : ''}. Nenhuma cobrança será feita nesse período.${endBr ? ` Seu acesso Pro continua até ${endBr}.` : ''}`,
      'Quando quiser voltar a renovar, é só reativar em Minha conta. Seus registros ficam guardados.',
    ],
    'Abrir Minha conta',
    ACCOUNT_LINK
  );
}

/** Confirmação de reembolso processado pelo provedor de pagamento. */
export function buildRefundCompletedEmail(displayName: string | null, amountCents: number): LifecycleEmailContent {
  const amount = formatBrl(amountCents);
  return lifecycleEmail(
    `Reembolso concluído (${amount})`,
    'Reembolso',
    'Seu reembolso foi concluído',
    [
      `Olá, ${displayName || 'Estudante'}.`,
      `O reembolso de ${amount} foi processado. No PIX o valor volta na hora; no cartão, pode levar até duas faturas para aparecer, conforme o banco.`,
      'Sua conta segue no plano Free com todos os seus registros.',
    ],
    'Abrir o app',
    APP_URL
  );
}

/** Lembrete para quem gerou um PIX no checkout e não pagou. */
export function buildPixPendingEmail(params: {
  displayName: string | null;
  planId: string | null;
  amountCents: number;
  checkoutUrl: string | null;
}): LifecycleEmailContent {
  const plan = planLabel(params.planId);
  const amount = formatBrl(params.amountCents);
  return lifecycleEmail(
    `Seu PIX do Extrato ${plan} está esperando`,
    'PIX pendente',
    'Falta só o pagamento',
    [
      `Olá, ${params.displayName || 'Estudante'}.`,
      `Seu pedido do Extrato ${plan} (${amount}) ainda está aguardando o PIX. Assim que o banco confirmar, o Pro é liberado sozinho.`,
      `Se o código tiver expirado, gere um novo em ${APP_URL}?upgrade=pro.`,
    ],
    'Pagar com PIX',
    params.checkoutUrl || `${APP_URL}?upgrade=pro`
  );
}

const ENGAGEMENT_FOOTER = 'Para não receber estes e-mails, desligue "E-mails de acompanhamento" em Minha conta.';

function engagementEmail(
  subject: string,
  eyebrow: string,
  title: string,
  paragraphs: string[],
  ctaLabel: string,
  ctaUrl: string,
  unsubscribeUrl?: string
): LifecycleEmailContent {
  const text = [
    ...paragraphs,
    `${ctaLabel}: ${ctaUrl}`,
    ENGAGEMENT_FOOTER,
    ...(unsubscribeUrl ? [`Descadastrar: ${unsubscribeUrl}`] : []),
  ].join('\n');
  const html = renderBrandedEmailHtml({
    eyebrow,
    title,
    paragraphs,
    ctaLabel,
    ctaUrl,
    footerNote: ENGAGEMENT_FOOTER,
    unsubscribeUrl,
  });
  return { subject, text, html, ctaLabel, ctaUrl };
}

const DAILY_REVIEWS_FOOTER = 'Para não receber este lembrete, desligue "Lembrete diário de revisões" em Minha conta.';

/**
 * Revisões que vencem até hoje segundo a agenda enviada pelo app ({ "AAAA-MM-DD": contagem }).
 * Datas passadas contam: sem abrir o app, nada foi marcado como feito.
 */
export function dueReviewsUpTo(schedule: Record<string, unknown> | null | undefined, todayIso: string): number {
  if (!schedule || !ISO_DATE.test(todayIso)) return 0;
  let total = 0;
  for (const [date, value] of Object.entries(schedule)) {
    if (!ISO_DATE.test(date) || date > todayIso) continue;
    total += Math.max(0, Math.round(Number(value) || 0));
  }
  return total;
}

/** Lembrete diário (Pro, opcional): quantas revisões vencem hoje. */
export function buildDailyReviewsEmail(
  displayName: string | null,
  dueCount: number,
  unsubscribeUrl?: string
): LifecycleEmailContent {
  const count = Math.max(0, Math.round(dueCount));
  const label = plural(count, 'revisão', 'revisões');
  const paragraphs = [
    `Olá, ${displayName || 'Estudante'}.`,
    `Você tem ${label} para hoje, contando as que ficaram de dias anteriores.`,
    'Comece pelas mais antigas. Se o tempo for curto, 15 minutos já seguram o que você estudou.',
  ];
  const ctaLabel = 'Abrir revisões de hoje';
  const text = [
    ...paragraphs,
    `${ctaLabel}: ${APP_URL}`,
    DAILY_REVIEWS_FOOTER,
    ...(unsubscribeUrl ? [`Descadastrar: ${unsubscribeUrl}`] : []),
  ].join('\n');
  const html = renderBrandedEmailHtml({
    eyebrow: 'Revisões de hoje',
    title: `${label} para hoje`,
    paragraphs,
    ctaLabel,
    ctaUrl: APP_URL,
    footerNote: DAILY_REVIEWS_FOOTER,
    unsubscribeUrl,
  });
  return { subject: `Hoje: ${label}`, text, html, ctaLabel, ctaUrl: APP_URL };
}

/** Primeira sessão concluída: parabéns e os próximos passos. */
export function buildFirstSessionDoneEmail(displayName: string | null, unsubscribeUrl?: string): LifecycleEmailContent {
  return engagementEmail(
    'Primeira sessão registrada',
    'Primeiros passos',
    'Sua primeira sessão está no extrato',
    [
      `Olá, ${displayName || 'Estudante'}.`,
      'Você registrou sua primeira sessão de estudo. A partir de agora, cada sessão entra no seu extrato e o app passa a mostrar seu ritmo.',
      'Próximos passos: defina a meta da semana e a data da prova no Planejamento, e volte amanhã para manter a sequência. As revisões aparecem sozinhas na aba Hoje.',
    ],
    'Definir minha meta da semana',
    APP_URL,
    unsubscribeUrl
  );
}

/** Revisões que passaram da data e ainda não foram feitas. */
export function buildReviewsDueEmail(
  displayName: string | null,
  dueReviewsCount: number,
  unsubscribeUrl?: string
): LifecycleEmailContent {
  const count = Math.max(0, Math.round(dueReviewsCount));
  return engagementEmail(
    `${count} revisões esperando por você`,
    'Revisões',
    `${count} revisões acumuladas`,
    [
      `Olá, ${displayName || 'Estudante'}.`,
      `Na última vez que você abriu o app, havia ${count} revisões com a data vencida. Revisar no prazo é o que segura o conteúdo na memória.`,
      'Dica: faça 15 minutos hoje começando pelas mais antigas. Não precisa zerar tudo de uma vez.',
    ],
    'Abrir minhas revisões',
    APP_URL,
    unsubscribeUrl
  );
}

export const HOUR_MILESTONES = [10, 50, 100, 250, 500] as const;
export const STREAK_MILESTONES = [7, 30, 100] as const;

/** Maior marco alcançado da lista (ou null). */
export function highestMilestone(value: number, milestones: ReadonlyArray<number>): number | null {
  let reached: number | null = null;
  for (const milestone of milestones) if (value >= milestone) reached = milestone;
  return reached;
}

export function buildMilestoneEmail(
  displayName: string | null,
  milestone: { kind: 'hours' | 'streak'; value: number },
  unsubscribeUrl?: string
): LifecycleEmailContent {
  const isHours = milestone.kind === 'hours';
  const headline = isHours
    ? `Você passou de ${milestone.value} horas estudadas`
    : `${milestone.value} dias seguidos de estudo`;
  return engagementEmail(
    headline,
    'Marco',
    headline,
    [
      `Olá, ${displayName || 'Estudante'}.`,
      isHours
        ? `Seu extrato já soma mais de ${milestone.value} horas líquidas de estudo. Cada uma delas está registrada e conta para a sua preparação.`
        : `Você estudou ${milestone.value} dias seguidos. Constância pesa mais do que maratona.`,
      'Abra o app para ver sua evolução e o que vem a seguir no plano.',
    ],
    'Ver minha evolução',
    APP_URL,
    unsubscribeUrl
  );
}

/** Indicação convertida: o amigo assinou e quem indicou ganhou dias de Pro. */
export function buildReferralRewardEmail(
  displayName: string | null,
  rewardDays: number,
  periodEndIso: string | null
): LifecycleEmailContent {
  const days = Math.max(0, Math.round(rewardDays));
  const endBr = formatDateBr(periodEndIso);
  return lifecycleEmail(
    `Sua indicação assinou: +${days} dias de Pro`,
    'Indicação',
    `Você ganhou ${days} dias de Pro`,
    [
      `Olá, ${displayName || 'Estudante'}.`,
      `Uma pessoa que você indicou assinou o Extrato Pro, e ${days} dias foram somados ao seu plano.${endBr ? ` Seu Pro agora vale até ${endBr}.` : ''}`,
      'Continue compartilhando seu link em Minha conta: cada assinatura indicada soma mais dias.',
    ],
    'Ver meu link de indicação',
    ACCOUNT_LINK
  );
}

/** Boas-vindas ao cadastro: três primeiros passos no app. */
export function buildSignupWelcomeEmail(displayName: string | null): LifecycleEmailContent {
  const ctaLabel = 'Abrir meu painel de estudos';
  const subject = 'Bem-vindo ao Extrato de Estudos: seus 3 primeiros passos';
  const paragraphs = [
    `Olá, ${displayName || 'Estudante'}.`,
    'Sua conta no Extrato de Estudos está pronta. Para começar em menos de 2 minutos:',
    '1) Escolha um edital no catálogo ou cadastre suas matérias. 2) Defina sua disponibilidade semanal e a data prevista da prova. 3) Inicie sua primeira sessão no cronômetro da aba Hoje.',
    'Seus registros funcionam mesmo sem internet e sincronizam com a nuvem quando você estiver conectado.',
  ];
  const text = [...paragraphs, `${ctaLabel}: ${APP_URL}`].join('\n');
  const html = renderBrandedEmailHtml({
    eyebrow: 'Boas-vindas',
    title: 'Sua conta está pronta',
    paragraphs,
    ctaLabel,
    ctaUrl: APP_URL,
  });
  return { subject, text, html, ctaLabel, ctaUrl: APP_URL };
}

/** Aviso D+0 de boas-vindas ao teste grátis do Pro com checklist rápido de ativação. */
export function buildTrialWelcomeEmail(
  displayName: string | null,
  endDateBr: string
): LifecycleEmailContent {
  const ctaUrl = ACCOUNT_LINK;
  const ctaLabel = 'Conectar celular agora';
  const subject = 'Seu teste grátis de 7 dias do Extrato Pro começou';
  const paragraphs = [
    `Olá, ${displayName || 'Estudante'}.`,
    `Você ativou 7 dias gratuitos do Extrato de Estudos Pro (válido até ${endDateBr}), sem cartão e sem cobrança automática.`,
    'Dois passos rápidos para sentir a diferença hoje: 1) conecte seu celular na nuvem em Minha conta (há um QR Code pronto lá); 2) abra o Simulador "E se?" para testar cenários de meta e prazo.',
  ];
  const text = [...paragraphs, `${ctaLabel}: ${ctaUrl}`].join('\n');
  const html = renderBrandedEmailHtml({
    eyebrow: 'Teste Pro · 7 dias grátis',
    title: 'Aproveite seus 7 dias do Plano Pro',
    paragraphs,
    ctaLabel,
    ctaUrl,
  });
  return { subject, text, html, ctaLabel, ctaUrl };
}

/** Aviso de fim do teste grátis do Pro: diffDays 2 (D-2) ou 1 (vence nas próximas 24 h). */
export function buildTrialEndingEmail(
  displayName: string | null,
  diffDays: number,
  endDateBr: string
): LifecycleEmailContent {
  const endsToday = diffDays <= 1;
  const ctaUrl = `${APP_URL}?upgrade=pro&ciclo=anual`;
  const ctaLabel = 'Assinar Plano Pro';
  const lines = [
    `Olá, ${displayName || 'Estudante'}.`,
    endsToday
      ? `Seu teste grátis do Extrato Pro termina hoje (${endDateBr}).`
      : `Seu teste grátis do Extrato Pro termina em 2 dias (${endDateBr}).`,
    `Para continuar com a sincronização na nuvem e os recursos Pro, assine por R$ 19,90/mês ou R$ 178,80/ano no PIX: ${ctaUrl}`,
    'Se não assinar, você volta ao plano Gratuito sem cobrança nenhuma, e seus dados continuam no aparelho.',
  ];
  const subject = endsToday ? 'Seu teste do Extrato Pro termina hoje' : 'Seu teste do Extrato Pro termina em 2 dias';
  const html = renderBrandedEmailHtml({
    eyebrow: 'Teste grátis do Pro',
    title: subject,
    paragraphs: [lines[0], lines[1], 'Seus dados locais continuam salvos no aparelho mesmo se você voltar ao Gratuito, sem nenhuma cobrança automática.'],
    ctaLabel,
    ctaUrl,
  });
  return { subject, text: lines.join('\n'), html, ctaLabel, ctaUrl };
}

/** Aviso pós-expiração do teste grátis (enviado quando o cron devolve o perfil ao Gratuito). */
export function buildTrialExpiredEmail(displayName: string | null): LifecycleEmailContent {
  const ctaUrl = `${APP_URL}?upgrade=pro&ciclo=anual`;
  const ctaLabel = 'Continuar com o Plano Pro';
  const subject = 'Seu teste grátis do Extrato Pro terminou';
  const paragraphs = [
    `Olá, ${displayName || 'Estudante'}.`,
    'Seus 7 dias de teste do Plano Pro terminaram hoje e sua conta voltou ao plano Gratuito, sem nenhuma cobrança.',
    'Todos os seus estudos continuam intactos neste navegador. Quando quiser retomar a sincronização entre aparelhos e até 100 disciplinas, reative o Pro em 1 clique no PIX.',
  ];
  const text = [...paragraphs, `${ctaLabel}: ${ctaUrl}`].join('\n');
  const html = renderBrandedEmailHtml({
    eyebrow: 'Resumo do seu teste',
    title: 'Seu teste Pro terminou, e seus estudos seguem salvos',
    paragraphs,
    ctaLabel,
    ctaUrl,
  });
  return { subject, text, html, ctaLabel, ctaUrl };
}

function cycleQueryParam(cycle: 'monthly' | 'semiannual' | 'annual'): 'mensal' | 'semestral' | 'anual' {
  if (cycle === 'monthly') return 'mensal';
  if (cycle === 'semiannual') return 'semestral';
  return 'anual';
}

/** Lembrete D-7 ou D-1 de vencimento do Pro via PIX, com deep-link para o ciclo do assinante. */
export function buildPixExpiringEmail(
  displayName: string | null,
  diffDays: number,
  endDateBr: string,
  cycle: 'monthly' | 'semiannual' | 'annual' = 'annual'
): LifecycleEmailContent {
  const cicloParam = cycleQueryParam(cycle);
  const ctaUrl = `${APP_URL}?upgrade=pro&ciclo=${cicloParam}`;
  const ctaLabel = 'Renovar no PIX agora';
  const subject =
    diffDays <= 1
      ? 'Seu Extrato Pro vence amanhã: renove sem perder a sincronização'
      : `Seu Extrato Pro vence em ${diffDays} dias (${endDateBr})`;
  const paragraphs = [
    `Olá, ${displayName || 'Estudante'}.`,
    `Seu período do Extrato Pro via PIX vence em ${endDateBr}.`,
    'Como o PIX não cobra sozinho, basta gerar o novo código em menos de 1 minuto. Os dias restantes são somados automaticamente se você renovar antes do vencimento.',
  ];
  const text = [...paragraphs, `${ctaLabel}: ${ctaUrl}`].join('\n');
  const html = renderBrandedEmailHtml({
    eyebrow: 'Renovação PIX',
    title: diffDays <= 1 ? 'Seu Extrato Pro vence amanhã' : `Seu Pro vence em ${endDateBr}`,
    paragraphs,
    ctaLabel,
    ctaUrl,
  });
  return { subject, text, html, ctaLabel, ctaUrl };
}

/** Recuperação D+2 para assinantes PIX que passaram do vencimento sem renovar. */
export function buildPixExpiredRecoveryEmail(
  displayName: string | null,
  endDateBr: string,
  cycle: 'monthly' | 'semiannual' | 'annual' = 'annual'
): LifecycleEmailContent {
  const cicloParam = cycleQueryParam(cycle);
  const ctaUrl = `${APP_URL}?upgrade=pro&ciclo=${cicloParam}`;
  const ctaLabel = 'Reativar Extrato Pro no PIX';
  const subject = 'Sua assinatura PIX venceu: reative em 1 minuto';
  const paragraphs = [
    `Olá, ${displayName || 'Estudante'}.`,
    `O período do seu Extrato Pro venceu em ${endDateBr}. Seus registros locais e na nuvem continuam preservados.`,
    'Para retomar a sincronização automática entre computador e celular e os limites completos de edital, gere um novo PIX abaixo.',
  ];
  const text = [...paragraphs, `${ctaLabel}: ${ctaUrl}`].join('\n');
  const html = renderBrandedEmailHtml({
    eyebrow: 'Renovação pendente',
    title: 'Retome sua sincronização na nuvem',
    paragraphs,
    ctaLabel,
    ctaUrl,
  });
  return { subject, text, html, ctaLabel, ctaUrl };
}

/** Convite de upgrade Mensal -> Anual para assinantes PIX recorrentes. */
export function buildMonthlyToAnnualNudgeEmail(displayName: string | null): LifecycleEmailContent {
  const ctaUrl = `${APP_URL}?upgrade=pro&ciclo=anual`;
  const ctaLabel = 'Mudar para o Plano Anual';
  const subject = 'Economize R$ 60,00 trocando seu Pro Mensal pelo Anual';
  const paragraphs = [
    `Olá, ${displayName || 'Estudante'}.`,
    'Você já renovou seu Extrato Pro Mensal no PIX nos últimos meses. No Plano Anual (R$ 178,80 à vista por 12 meses), você paga o equivalente a R$ 14,90/mês, uma economia de R$ 60,00 no ano.',
    'Além disso, seus dias restantes do ciclo atual são somados ao novo período e você resolve 1 ano inteiro em um único PIX.',
  ];
  const text = [...paragraphs, `${ctaLabel}: ${ctaUrl}`].join('\n');
  const html = renderBrandedEmailHtml({
    eyebrow: 'Economize R$ 60,00 no ano',
    title: 'Esqueça a renovação todo mês',
    paragraphs,
    ctaLabel,
    ctaUrl,
  });
  return { subject, text, html, ctaLabel, ctaUrl };
}

export type RetentionNudge =
  | { kind: 'inactive_7d'; key: string; days: number }
  | { kind: 'exam_30d'; key: string; days: number; examDate: string };

/**
 * Avisos de retenção (3.2) a partir das datas que o app grava em set_weekly_digest.
 */
export function retentionNudges(profileId: string, summary: Record<string, unknown>, todayIso: string): RetentionNudge[] {
  const nudges: RetentionNudge[] = [];
  const lastStudyOn = String(summary.lastStudyOn ?? '');
  if (ISO_DATE.test(lastStudyOn)) {
    const days = daysBetween(lastStudyOn, todayIso);
    if (days >= 7 && days <= 9) nudges.push({ kind: 'inactive_7d', key: `reactivation-7d-${profileId}-${lastStudyOn}`, days });
  }
  const examDate = String(summary.examDate ?? '');
  if (ISO_DATE.test(examDate)) {
    const days = daysBetween(todayIso, examDate);
    if (days >= 28 && days <= 30) nudges.push({ kind: 'exam_30d', key: `exam-30d-${profileId}-${examDate}`, days, examDate });
  }
  return nudges;
}

export function buildRetentionEmail(
  displayName: string | null,
  nudge: RetentionNudge,
  unsubscribeUrl?: string
): LifecycleEmailContent {
  const hello = `Olá, ${displayName || 'Estudante'}.`;
  if (nudge.kind === 'inactive_7d') {
    return engagementEmail(
      'Faz uma semana que você não registra estudo',
      'Retomada de ritmo',
      'Faz uma semana que você não registra estudo',
      [
        hello,
        `Seu último estudo registrado foi há ${nudge.days} dias.`,
        'Uma sessão curta hoje já recoloca o plano em dia, e o app mostra por onde começar.',
      ],
      'Abrir o plano de hoje',
      APP_URL,
      unsubscribeUrl
    );
  }
  const [year, month, day] = nudge.examDate.split('-');
  const subject = `Faltam ${nudge.days} dias para a sua prova`;
  return engagementEmail(
    subject,
    'Reta final da prova',
    subject,
    [
      hello,
      `Sua prova está marcada para ${day}/${month}/${year}, daqui a ${nudge.days} dias.`,
      'É uma boa hora para priorizar revisões e simulados. O app mostra as disciplinas que mais pesam e onde você está errando.',
    ],
    'Ver a reta final',
    APP_URL,
    unsubscribeUrl
  );
}
