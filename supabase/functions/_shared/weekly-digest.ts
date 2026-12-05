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
