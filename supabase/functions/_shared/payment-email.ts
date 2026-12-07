/**
 * E-mail de pagamento confirmado (o comprovante financeiro é da AbacatePay; o nosso fala do estudo):
 * - primeiro pagamento: ativação (o que o Pro liberou e três passos);
 * - renovação (cartão automático ou novo PIX): extrato do período, custo por hora e próxima cobrança.
 * Depois guarda as contagens do retrato como base do próximo período. Nunca lança.
 */

import { sendUserEmailOnce } from './user-email.ts';
import { buildProActivationEmail, buildRenewalStatementEmail, periodStudyStats } from './weekly-digest.ts';

export async function sendPaymentEmail(
  // deno-lint-ignore no-explicit-any
  admin: any,
  params: {
    userId: string;
    key: string;
    planId: string | null;
    amountCents: number;
    paymentMethod: string | null;
    renewal: boolean;
  }
): Promise<void> {
  try {
    const { data: extra } = await admin
      .from('profiles')
      .select('auto_renew, engagement_emails_opt_in, study_snapshot, study_totals_at_payment')
      .eq('id', params.userId)
      .maybeSingle();
    const snapshot = extra?.engagement_emails_opt_in ? (extra.study_snapshot as Record<string, unknown> | null) : null;

    await sendUserEmailOnce(
      admin,
      params.userId,
      params.renewal ? 'pro_renewal_statement' : 'pro_activation',
      profile => ({
        key: params.key,
        content: params.renewal
          ? buildRenewalStatementEmail({
              displayName: profile.display_name,
              planId: params.planId,
              amountCents: params.amountCents,
              paymentMethod: params.paymentMethod,
              periodEndIso: profile.subscription_period_end,
              autoRenew: Boolean(extra?.auto_renew),
              stats: periodStudyStats(snapshot, extra?.study_totals_at_payment),
            })
          : buildProActivationEmail({
              displayName: profile.display_name,
              planId: params.planId,
              periodEndIso: profile.subscription_period_end,
            }),
      })
    );

    // Base do próximo extrato: só com a opção ligada e retrato existente (mesma regra do retrato).
    if (snapshot) {
      await admin
        .from('profiles')
        .update({
          study_totals_at_payment: {
            totalMinutesAllTime: snapshot.totalMinutesAllTime ?? 0,
            sessionsCountAllTime: snapshot.sessionsCountAllTime ?? 0,
            at: new Date().toISOString(),
          },
        })
        .eq('id', params.userId);
    }
  } catch (err) {
    console.warn('e-mail de pagamento: falha', err instanceof Error ? err.message : err);
  }
}
