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
