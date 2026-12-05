export type TransactionalEmailTemplateId =
  | 'welcome_onboarding'
  | 'pix_pending_recovery'
  | 'pro_activated_receipt'
  | 'pix_expiring_reminder'
  | 'card_payment_failed_past_due'
  | 'subscription_canceled_or_refunded'
  | 'weekly_study_digest'
  | 'lgpd_account_deleted';

export interface RenderedEmailTemplate {
  templateId: TransactionalEmailTemplateId;
  subject: string;
  previewText: string;
  text: string;
  html: string;
}

function escapeHtml(value: string): string {
  return String(value || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function wrapEditorialHtml({
  title,
  previewText,
  bodyHtml,
  appUrl = 'https://extratoestudos.com.br',
}: {
  title: string;
  previewText: string;
  bodyHtml: string;
  appUrl?: string;
}): string {
  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:24px 12px;background-color:#f4f5f3;color:#17221d;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;line-height:1.6;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(previewText)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background-color:#ffffff;border:1px solid #dce1dd;border-radius:10px;overflow:hidden;">
    <tr>
      <td style="padding:20px 28px;border-bottom:1px solid #e7ebe8;background-color:#1e3f35;color:#ffffff;">
        <strong style="font-size:16px;letter-spacing:0.2px;">Extrato de Estudos</strong>
        <span style="display:block;font-size:12px;opacity:0.85;margin-top:2px;">Cada estudo soma</span>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;">
        ${bodyHtml}
      </td>
    </tr>
    <tr>
      <td style="padding:18px 28px;border-top:1px solid #e7ebe8;background-color:#f9faf9;font-size:12px;color:#5a6660;">
        <p style="margin:0 0 6px;">Extrato de Estudos — Organização, revisão espaçada e auditoria de rendimento.</p>
        <p style="margin:0;"><a href="${escapeHtml(appUrl)}" style="color:#1e3f35;text-decoration:underline;">Acessar plataforma</a> · <a href="${escapeHtml(appUrl)}/?legal=privacy" style="color:#1e3f35;text-decoration:underline;">Privacidade e LGPD</a></p>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function ctaButtonHtml(href: string, label: string): string {
  return `<p style="margin:24px 0;"><a href="${escapeHtml(href)}" style="display:inline-block;padding:12px 20px;background-color:#1e3f35;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600;font-size:14px;">${escapeHtml(label)}</a></p>`;
}

/**
 * 1. Boas-vindas no cadastro (`user.created`).
 */
export function buildWelcomeOnboardingEmail({
  recipientName,
  appUrl = 'https://extratoestudos.com.br/app',
}: {
  recipientName: string;
  appUrl?: string;
}): RenderedEmailTemplate {
  const safeName = escapeHtml(recipientName || 'Estudante');
  const subject = 'Bem-vindo ao Extrato de Estudos — seus 3 primeiros passos';
  const previewText = 'Organize seu edital, registre sua primeira sessão e acompanhe sua evolução.';

  const text = [
    `Olá, ${recipientName || 'Estudante'}.`,
    '',
    'Sua conta no Extrato de Estudos está pronta. Para começar em menos de 2 minutos:',
    '1. Escolha um edital no catálogo ou cadastre suas matérias.',
    '2. Defina sua meta semanal e o prazo da prova.',
    '3. Inicie sua primeira sessão no cronômetro na aba Hoje.',
    '',
    'Seus registros funcionam mesmo sem internet (Local-First) e sincronizam automaticamente quando estiver conectado.',
    '',
    `Abrir o app: ${appUrl}`,
  ].join('\n');

  const bodyHtml = `
    <h1 style="margin:0 0 12px;font-size:20px;color:#17221d;">Olá, ${safeName}.</h1>
    <p style="margin:0 0 16px;">Sua conta no Extrato de Estudos está pronta. Para começar em menos de 2 minutos:</p>
    <ol style="margin:0 0 16px;padding-left:20px;">
      <li style="margin-bottom:8px;">Escolha um edital no catálogo ou cadastre suas matérias.</li>
      <li style="margin-bottom:8px;">Defina sua disponibilidade semanal e a data prevista da prova.</li>
      <li>Inicie sua primeira sessão no cronômetro da aba <strong>Hoje</strong>.</li>
    </ol>
    <p style="margin:0 0 8px;font-size:14px;color:#4a5550;">Seus dados funcionam offline no navegador (Local-First) e sincronizam automaticamente com a nuvem.</p>
    ${ctaButtonHtml(appUrl, 'Abrir meu painel de estudos')}
  `;

  return {
    templateId: 'welcome_onboarding',
    subject,
    previewText,
    text,
    html: wrapEditorialHtml({ title: subject, previewText, bodyHtml }),
  };
}

/**
 * 2. Recuperação de PIX pendente ("Pague no celular").
 */
export function buildPixPendingRecoveryEmail({
  recipientName,
  planLabel,
  amountFormatted,
  pixCopyPaste,
  checkoutUrl,
}: {
  recipientName: string;
  planLabel: string;
  amountFormatted: string;
  pixCopyPaste: string;
  checkoutUrl: string;
}): RenderedEmailTemplate {
  const safeName = escapeHtml(recipientName || 'Estudante');
  const subject = `Seu código PIX para o Extrato Pro (${planLabel}) — ${amountFormatted}`;
  const previewText = 'Copie o código PIX abaixo para concluir sua assinatura pelo celular.';

  const text = [
    `Olá, ${recipientName || 'Estudante'}.`,
    '',
    `Geramos seu pedido do Extrato de Estudos Pro (${planLabel}) no valor de ${amountFormatted}.`,
    'Se preferir pagar pelo celular, use o código PIX Copia e Cola abaixo:',
    '',
    pixCopyPaste,
    '',
    `Ou abra a página do QR Code: ${checkoutUrl}`,
    'Assim que o pagamento for compensado, seu acesso Pro é liberado automaticamente.',
  ].join('\n');

  const bodyHtml = `
    <h1 style="margin:0 0 12px;font-size:20px;color:#17221d;">Conclua seu pagamento via PIX</h1>
    <p style="margin:0 0 12px;">Olá, ${safeName}. Seu pedido do plano <strong>${escapeHtml(planLabel)}</strong> (${escapeHtml(amountFormatted)}) está aguardando pagamento.</p>
    <p style="margin:0 0 8px;font-size:14px;">Copie o código <strong>PIX Copia e Cola</strong> abaixo e cole no aplicativo do seu banco:</p>
    <pre style="margin:0 0 16px;padding:12px;background-color:#f4f5f3;border:1px solid #dce1dd;border-radius:6px;font-size:12px;white-space:pre-wrap;word-break:break-all;">${escapeHtml(pixCopyPaste)}</pre>
    ${ctaButtonHtml(checkoutUrl, 'Abrir QR Code PIX')}
    <p style="margin:0;font-size:13px;color:#5a6660;">A liberação do plano Pro acontece automaticamente segundos após a confirmação bancária.</p>
  `;

  return {
    templateId: 'pix_pending_recovery',
    subject,
    previewText,
    text,
    html: wrapEditorialHtml({ title: subject, previewText, bodyHtml }),
  };
}

/**
 * 3. Recibo de ativação Pro + garantia legal de 7 dias (Art. 49 CDC).
 */
export function buildProActivatedReceiptEmail({
  recipientName,
  planLabel,
  paymentMethodLabel,
  amountFormatted,
  periodEndFormatted,
  termsVersion,
  appUrl = 'https://extratoestudos.com.br/app',
}: {
  recipientName: string;
  planLabel: string;
  paymentMethodLabel: string;
  amountFormatted: string;
  periodEndFormatted: string;
  termsVersion: string;
  appUrl?: string;
}): RenderedEmailTemplate {
  const safeName = escapeHtml(recipientName || 'Estudante');
  const subject = `Extrato de Estudos Pro ativo — Recibo (${planLabel})`;
  const previewText = `Pagamento confirmado (${amountFormatted}). Seu acesso Pro está liberado até ${periodEndFormatted}.`;

  const text = [
    `Olá, ${recipientName || 'Estudante'}.`,
    '',
    'Pagamento confirmado! Seu acesso ao Extrato de Estudos Pro está ativo.',
    '',
    `Plano: ${planLabel}`,
    `Valor pago: ${amountFormatted}`,
    `Forma de pagamento: ${paymentMethodLabel}`,
    `Válido até: ${periodEndFormatted}`,
    `Termos aceitos: ${termsVersion}`,
    '',
    'Direito de Arrependimento (Art. 49 do CDC): você pode solicitar o cancelamento e reembolso integral em até 7 dias corridos após a contratação.',
    '',
    `Acessar minha conta: ${appUrl}`,
  ].join('\n');

  const bodyHtml = `
    <h1 style="margin:0 0 12px;font-size:20px;color:#17221d;">Assinatura Pro confirmada</h1>
    <p style="margin:0 0 16px;">Olá, ${safeName}. Recebemos seu pagamento e seu acesso ao <strong>Extrato de Estudos Pro</strong> já está liberado.</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="margin:0 0 16px;border:1px solid #dce1dd;border-radius:6px;font-size:14px;">
      <tr><td style="color:#5a6660;border-bottom:1px solid #eef1ef;">Plano</td><td style="text-align:right;font-weight:600;border-bottom:1px solid #eef1ef;">${escapeHtml(planLabel)}</td></tr>
      <tr><td style="color:#5a6660;border-bottom:1px solid #eef1ef;">Valor</td><td style="text-align:right;font-weight:600;border-bottom:1px solid #eef1ef;">${escapeHtml(amountFormatted)}</td></tr>
      <tr><td style="color:#5a6660;border-bottom:1px solid #eef1ef;">Pagamento</td><td style="text-align:right;border-bottom:1px solid #eef1ef;">${escapeHtml(paymentMethodLabel)}</td></tr>
      <tr><td style="color:#5a6660;border-bottom:1px solid #eef1ef;">Vigência até</td><td style="text-align:right;border-bottom:1px solid #eef1ef;">${escapeHtml(periodEndFormatted)}</td></tr>
      <tr><td style="color:#5a6660;">Termos aceitos</td><td style="text-align:right;">${escapeHtml(termsVersion)}</td></tr>
    </table>
    <p style="margin:0 0 8px;font-size:13px;color:#5a6660;"><strong>Direito de Arrependimento (Art. 49 do CDC):</strong> caso deseje desistir da compra, você tem até 7 dias corridos para solicitar o reembolso integral.</p>
    ${ctaButtonHtml(appUrl, 'Continuar estudando')}
  `;

  return {
    templateId: 'pro_activated_receipt',
    subject,
    previewText,
    text,
    html: wrapEditorialHtml({ title: subject, previewText, bodyHtml }),
  };
}

/**
 * 4. Alerta de vencimento pré-pago PIX (D-7 ou D-1).
 */
export function buildPixExpiringReminderEmail({
  recipientName,
  daysRemaining,
  periodEndFormatted,
  renewUrl = 'https://extratoestudos.com.br/app',
}: {
  recipientName: string;
  daysRemaining: number;
  periodEndFormatted: string;
  renewUrl?: string;
}): RenderedEmailTemplate {
  const safeName = escapeHtml(recipientName || 'Estudante');
  const isLastDay = daysRemaining <= 1;
  const subject = isLastDay
    ? 'Seu Extrato Pro vence amanhã — renove sem perder a sincronização'
    : `Seu Extrato Pro vence em ${daysRemaining} dias (${periodEndFormatted})`;
  const previewText = 'Pagamentos via PIX não possuem renovação automática. Renove em 1 minuto.';

  const text = [
    `Olá, ${recipientName || 'Estudante'}.`,
    '',
    `Seu período Pro via PIX vence em ${periodEndFormatted} (${isLastDay ? 'amanhã' : `em ${daysRemaining} dias`}).`,
    'Como pagamentos PIX são avulsos (sem cobrança automática), é necessário gerar uma nova renovação para manter a sincronização na nuvem, os simuladores e os limites maiores do Pro.',
    '',
    'Seus dados locais no navegador nunca são apagados.',
    `Renovar agora: ${renewUrl}`,
  ].join('\n');

  const bodyHtml = `
    <h1 style="margin:0 0 12px;font-size:20px;color:#17221d;">Lembrete de renovação Pro</h1>
    <p style="margin:0 0 12px;">Olá, ${safeName}. Seu acesso Pro via PIX vence em <strong>${escapeHtml(periodEndFormatted)}</strong> (${isLastDay ? 'amanhã' : `em ${daysRemaining} dias`}).</p>
    <p style="margin:0 0 12px;">Como pagamentos via PIX não renovam automaticamente, você pode renovar pelo painel em menos de 1 minuto (via PIX ou Cartão recorrente).</p>
    <p style="margin:0 0 8px;font-size:13px;color:#5a6660;">Seus registros de estudo permanecem preservados no seu navegador em qualquer cenário.</p>
    ${ctaButtonHtml(renewUrl, 'Renovar minha assinatura')}
  `;

  return {
    templateId: 'pix_expiring_reminder',
    subject,
    previewText,
    text,
    html: wrapEditorialHtml({ title: subject, previewText, bodyHtml }),
  };
}

/**
 * 5. Falha na renovação automática no cartão (`past_due` — tolerância de 3 dias).
 */
export function buildCardPaymentFailedEmail({
  recipientName,
  cardLast4,
  gracePeriodDays = 3,
  updatePaymentUrl = 'https://extratoestudos.com.br/app',
}: {
  recipientName: string;
  cardLast4?: string;
  gracePeriodDays?: number;
  updatePaymentUrl?: string;
}): RenderedEmailTemplate {
  const safeName = escapeHtml(recipientName || 'Estudante');
  const cardText = cardLast4 ? ` (final ${cardLast4})` : '';
  const subject = `Ação necessária: não foi possível renovar seu cartão${cardText}`;
  const previewText = `Mantivemos seu acesso Pro por ${gracePeriodDays} dias de cortesia para você atualizar o pagamento.`;

  const text = [
    `Olá, ${recipientName || 'Estudante'}.`,
    '',
    `A tentativa de renovação automática no seu cartão${cardText} foi recusada pela operadora.`,
    `Para não interromper seus estudos, mantivemos seu acesso Pro ativo por ${gracePeriodDays} dias de cortesia.`,
    '',
    `Atualize seu cartão ou conclua via PIX em: ${updatePaymentUrl}`,
  ].join('\n');

  const bodyHtml = `
    <h1 style="margin:0 0 12px;font-size:20px;color:#17221d;">Atualize sua forma de pagamento</h1>
    <p style="margin:0 0 12px;">Olá, ${safeName}. Não conseguimos processar a renovação automática do seu cartão${escapeHtml(cardText)}.</p>
    <p style="margin:0 0 12px;">Mantivemos o seu acesso Pro liberado por <strong>${gracePeriodDays} dias de cortesia</strong> para que você atualize o cartão ou quite a renovação via PIX sem interrupção.</p>
    ${ctaButtonHtml(updatePaymentUrl, 'Regularizar pagamento')}
  `;

  return {
    templateId: 'card_payment_failed_past_due',
    subject,
    previewText,
    text,
    html: wrapEditorialHtml({ title: subject, previewText, bodyHtml }),
  };
}

/**
 * 6. Comprovante de cancelamento de recorrência ou estorno (`REFUNDED`).
 */
export function buildSubscriptionCanceledOrRefundedEmail({
  recipientName,
  kind,
  periodEndFormatted,
  amountFormatted,
}: {
  recipientName: string;
  kind: 'canceled' | 'refunded';
  periodEndFormatted?: string;
  amountFormatted?: string;
}): RenderedEmailTemplate {
  const safeName = escapeHtml(recipientName || 'Estudante');
  const isRefund = kind === 'refunded';
  const subject = isRefund
    ? 'Comprovante de estorno — Extrato de Estudos'
    : 'Cancelamento de renovação confirmado — Extrato de Estudos';
  const previewText = isRefund
    ? `Estorno processado (${amountFormatted || 'valor integral'}).`
    : `Renovação automática encerrada. Acesso mantido até ${periodEndFormatted || 'o fim do período'}.`;

  const text = isRefund
    ? [
        `Olá, ${recipientName || 'Estudante'}.`,
        '',
        `Confirmamos o estorno integral da sua assinatura (${amountFormatted || ''}) conforme solicitação.`,
        'O prazo de compensação na fatura ou conta segue as regras do meio de pagamento utilizado.',
        'Seus dados locais no navegador continuam acessíveis no plano gratuito.',
      ].join('\n')
    : [
        `Olá, ${recipientName || 'Estudante'}.`,
        '',
        'Confirmamos o cancelamento da renovação automática da sua assinatura Pro.',
        `Você continua com acesso completo aos recursos Pro até ${periodEndFormatted || 'o término do ciclo vigente'}.`,
        'Seus dados de estudo nunca são sequestrados e permanecem disponíveis para exportação e uso gratuito.',
      ].join('\n');

  const bodyHtml = isRefund
    ? `
      <h1 style="margin:0 0 12px;font-size:20px;color:#17221d;">Estorno processado</h1>
      <p style="margin:0 0 12px;">Olá, ${safeName}. Confirmamos o processamento do seu estorno${amountFormatted ? ` no valor de <strong>${escapeHtml(amountFormatted)}</strong>` : ''}.</p>
      <p style="margin:0;font-size:14px;color:#4a5550;">Seus registros locais continuam disponíveis no plano gratuito e você pode exportar seu backup a qualquer momento.</p>
    `
    : `
      <h1 style="margin:0 0 12px;font-size:20px;color:#17221d;">Renovação automática cancelada</h1>
      <p style="margin:0 0 12px;">Olá, ${safeName}. Sua assinatura não será renovada automaticamente.</p>
      <p style="margin:0;font-size:14px;color:#4a5550;">Seu acesso Pro continua ativo até <strong>${escapeHtml(periodEndFormatted || 'o fim do período atual')}</strong>. Depois disso, sua conta retorna ao plano gratuito preservando todos os seus dados.</p>
    `;

  return {
    templateId: 'subscription_canceled_or_refunded',
    subject,
    previewText,
    text,
    html: wrapEditorialHtml({ title: subject, previewText, bodyHtml }),
  };
}

/**
 * 7. Resumo semanal de estudos (Opt-in).
 */
export function buildWeeklyStudyDigestEmail({
  recipientName,
  weekLabel,
  hoursStudiedFormatted,
  weeklyGoalFormatted,
  questionsSolved,
  accuracyPct,
  pendingReviewsCount,
  appUrl = 'https://extratoestudos.com.br/app',
}: {
  recipientName: string;
  weekLabel: string;
  hoursStudiedFormatted: string;
  weeklyGoalFormatted: string;
  questionsSolved: number;
  accuracyPct: number;
  pendingReviewsCount: number;
  appUrl?: string;
}): RenderedEmailTemplate {
  const safeName = escapeHtml(recipientName || 'Estudante');
  const subject = `Seu Extrato da Semana (${weekLabel}): ${hoursStudiedFormatted} registradas`;
  const previewText = `${questionsSolved} questões (${accuracyPct}% de acerto) e ${pendingReviewsCount} revisões pendentes.`;

  const text = [
    `Olá, ${recipientName || 'Estudante'}.`,
    '',
    `Resumo da semana (${weekLabel}):`,
    `- Horas estudadas: ${hoursStudiedFormatted} (meta: ${weeklyGoalFormatted})`,
    `- Questões resolvidas: ${questionsSolved} (${accuracyPct}% de acerto)`,
    `- Revisões pendentes no Caderno de Erros: ${pendingReviewsCount}`,
    '',
    `Abrir seu plano da semana: ${appUrl}`,
  ].join('\n');

  const bodyHtml = `
    <h1 style="margin:0 0 12px;font-size:20px;color:#17221d;">Seu Extrato da Semana</h1>
    <p style="margin:0 0 16px;">Olá, ${safeName}. Confira o consolidado do seu período (${escapeHtml(weekLabel)}):</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="margin:0 0 16px;border:1px solid #dce1dd;border-radius:6px;font-size:14px;">
      <tr><td style="color:#5a6660;border-bottom:1px solid #eef1ef;">Horas estudadas</td><td style="text-align:right;font-weight:600;border-bottom:1px solid #eef1ef;">${escapeHtml(hoursStudiedFormatted)} / ${escapeHtml(weeklyGoalFormatted)}</td></tr>
      <tr><td style="color:#5a6660;border-bottom:1px solid #eef1ef;">Questões e acerto</td><td style="text-align:right;font-weight:600;border-bottom:1px solid #eef1ef;">${questionsSolved} (${accuracyPct}%)</td></tr>
      <tr><td style="color:#5a6660;">Revisões pendentes</td><td style="text-align:right;font-weight:600;">${pendingReviewsCount}</td></tr>
    </table>
    ${ctaButtonHtml(appUrl, 'Ver recomendações da semana')}
  `;

  return {
    templateId: 'weekly_study_digest',
    subject,
    previewText,
    text,
    html: wrapEditorialHtml({ title: subject, previewText, bodyHtml }),
  };
}

/**
 * 8. Atestado de eliminação de conta e dados (Art. 18, VI da LGPD).
 */
export function buildLgpdAccountDeletedEmail({
  recipientEmail,
  deletedAtFormatted,
}: {
  recipientEmail: string;
  deletedAtFormatted: string;
}): RenderedEmailTemplate {
  const subject = 'Confirmação de exclusão de conta e dados (LGPD) — Extrato de Estudos';
  const previewText = `Eliminação definitiva concluída em ${deletedAtFormatted}.`;

  const text = [
    `Confirmamos que a conta vinculada ao e-mail ${recipientEmail} e seus dados sincronizados na nuvem foram excluídos definitivamente em ${deletedAtFormatted}, conforme o Art. 18, VI da LGPD.`,
    '',
    'Observação: registros fiscais obrigatórios previstos em lei são mantidos apenas pelo prazo legal aplicável.',
  ].join('\n');

  const bodyHtml = `
    <h1 style="margin:0 0 12px;font-size:20px;color:#17221d;">Atestado de exclusão de dados</h1>
    <p style="margin:0 0 12px;">Confirmamos que a conta associada ao endereço <strong>${escapeHtml(recipientEmail)}</strong> e todos os seus dados de estudo sincronizados na nuvem foram eliminados em <strong>${escapeHtml(deletedAtFormatted)}</strong> (Art. 18, VI da LGPD).</p>
    <p style="margin:0;font-size:13px;color:#5a6660;">Registros estritamente exigidos por obrigações fiscais ou legais permanecem arquivados somente pelo prazo determinado em lei.</p>
  `;

  return {
    templateId: 'lgpd_account_deleted',
    subject,
    previewText,
    text,
    html: wrapEditorialHtml({ title: subject, previewText, bodyHtml }),
  };
}
