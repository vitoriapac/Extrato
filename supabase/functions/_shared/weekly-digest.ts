/** Texto do resumo semanal a partir dos totais gravados por set_weekly_digest. Puro, testável sob Node. */
export function buildWeeklyDigest(
  displayName: string | null,
  summary: Record<string, unknown>
): { subject: string; text: string } {
  const num = (key: string) => Math.max(0, Math.round(Number(summary[key]) || 0));
  const minutes = num('totalMinutes');
  const hours = `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, '0')}`;
  const questions = num('questionsTotal');
  const accuracy = questions > 0 ? Math.round((num('questionsCorrect') / questions) * 100) : null;
  const period = String(summary.periodLabel || 'última semana');
  const lines = [
    `Olá, ${displayName || 'Estudante'}.`,
    `Resumo da semana (${period}):`,
    `Tempo estudado: ${hours} em ${num('activeDaysCount')} dia(s), ${num('sessionsCount')} sessão(ões).`,
    questions > 0 ? `Questões: ${questions} (${accuracy}% de acerto).` : 'Nenhuma questão registrada na semana.',
    'Abrir seu plano da semana: https://extratoestudos.com.br/app',
    'Para parar de receber, desligue o resumo semanal em Minha conta.',
  ];
  return { subject: `Seu Extrato da Semana (${period}): ${hours} estudadas`, text: lines.join('\n') };
}

/** Aviso de fim do teste grátis do Pro: diffDays 2 (D-2) ou 1 (vence nas próximas 24 h). */
export function buildTrialEndingEmail(
  displayName: string | null,
  diffDays: number,
  endDateBr: string
): { subject: string; text: string } {
  const endsToday = diffDays <= 1;
  const lines = [
    `Olá, ${displayName || 'Estudante'}.`,
    endsToday
      ? `Seu teste grátis do Extrato Pro termina hoje (${endDateBr}).`
      : `Seu teste grátis do Extrato Pro termina em 2 dias (${endDateBr}).`,
    'Para continuar com a sincronização na nuvem e os recursos Pro, assine por R$ 19,90/mês ou R$ 178,80/ano no PIX: https://extratoestudos.com.br/app',
    'Se não assinar, você volta ao plano Gratuito sem cobrança nenhuma, e seus dados continuam no aparelho.',
  ];
  return {
    subject: endsToday ? 'Seu teste do Extrato Pro termina hoje' : 'Seu teste do Extrato Pro termina em 2 dias',
    text: lines.join('\n'),
  };
}

const ACCOUNT_LINK = 'https://extratoestudos.com.br/app?conta=1';
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / 86_400_000);
}

export type RetentionNudge =
  | { kind: 'inactive_7d'; key: string; days: number }
  | { kind: 'exam_30d'; key: string; days: number; examDate: string };

/**
 * Avisos de retenção (3.2) a partir das datas que o app grava em set_weekly_digest.
 * Folga de 2 dias para o cron que falhou um dia; a chave inclui a data, então cada
 * parada (ou cada prova) gera no máximo um aviso.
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

export function buildRetentionEmail(displayName: string | null, nudge: RetentionNudge): { subject: string; text: string } {
  const hello = `Olá, ${displayName || 'Estudante'}.`;
  const footer = `Para parar de receber estes avisos, desligue o resumo semanal em Minha conta: ${ACCOUNT_LINK}`;
  if (nudge.kind === 'inactive_7d') {
    return {
      subject: 'Faz uma semana que você não registra estudo',
      text: [
        hello,
        `Seu último estudo registrado foi há ${nudge.days} dias.`,
        'Uma sessão curta hoje já recoloca o plano em dia, e o app mostra por onde começar.',
        'Abrir o plano de hoje: https://extratoestudos.com.br/app',
        footer,
      ].join('\n'),
    };
  }
  const [year, month, day] = nudge.examDate.split('-');
  return {
    subject: `Faltam ${nudge.days} dias para a sua prova`,
    text: [
      hello,
      `Sua prova está marcada para ${day}/${month}/${year}, daqui a ${nudge.days} dias.`,
      'É uma boa hora para priorizar revisões e simulados. O app mostra as disciplinas que mais pesam e onde você está errando.',
      'Ver a reta final: https://extratoestudos.com.br/app',
      footer,
    ].join('\n'),
  };
}
