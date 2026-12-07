/**
 * E-mail único para um usuário a partir de um evento (webhook, autoatendimento).
 * Só envia para e-mail verificado, uma vez por chave (email_logs.idempotency_key), e nunca lança:
 * falha de e-mail não pode derrubar o pagamento ou o cancelamento que a disparou.
 */

import { sendTransactionalEmail } from './resend-mailer.ts';
import { buildRenewalCanceledEmail, type LifecycleEmailContent } from './weekly-digest.ts';

export interface EmailProfile {
  id: string;
  email: string | null;
  display_name: string | null;
  email_verified: boolean | null;
  subscription_period_end: string | null;
}

export async function sendUserEmailOnce(
  // deno-lint-ignore no-explicit-any
  admin: any,
  userId: string,
  templateId: string,
  build: (profile: EmailProfile) => { key: string; content: LifecycleEmailContent; headers?: Record<string, string> }
): Promise<void> {
  try {
    const apiKey = Deno.env.get('RESEND_API_KEY') ?? '';
    if (!apiKey) return;
    const { data: profile } = await admin
      .from('profiles')
      .select('id, email, display_name, email_verified, subscription_period_end')
      .eq('id', userId)
      .maybeSingle();
    if (!profile?.email || !profile.email_verified) return;

    const { key, content, headers } = build(profile as EmailProfile);
    const { data: sent } = await admin
      .from('email_logs')
      .select('id')
      .eq('idempotency_key', key)
      .neq('status', 'failed')
      .limit(1);
    if (sent && sent.length > 0) return;

    const result = await sendTransactionalEmail({
      apiKey,
      to: profile.email,
      subject: content.subject,
      text: content.text,
      html: content.html,
      idempotencyKey: key,
      templateId,
      headers,
      userId,
      adminClient: admin,
    });
    if (!result.ok) console.warn(`e-mail ${templateId} não saiu`, result.error);
  } catch (err) {
    console.warn(`e-mail ${templateId}: falha`, err instanceof Error ? err.message : err);
  }
}

/** Cancelamento pelo app e o webhook do provedor que vem logo depois usam a mesma chave: sai um e-mail só. */
// deno-lint-ignore no-explicit-any
export function sendRenewalCanceledEmail(admin: any, userId: string): Promise<void> {
  return sendUserEmailOnce(admin, userId, 'subscription_canceled', profile => ({
    key: `renewal-canceled-${userId}-${(profile.subscription_period_end ?? '').slice(0, 10)}`,
    content: buildRenewalCanceledEmail(profile.display_name, profile.subscription_period_end),
  }));
}
