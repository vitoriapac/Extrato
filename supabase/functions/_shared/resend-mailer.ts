export interface SendTransactionalEmailParams {
  apiKey: string;
  from?: string;
  to: string;
  subject: string;
  text: string;
  html: string;
  idempotencyKey: string;
  templateId: string;
  /** Cabeçalhos extras do e-mail (ex.: List-Unsubscribe). */
  headers?: Record<string, string>;
  userId?: string | null;
  adminClient?: {
    from: (table: string) => {
      insert: (row: Record<string, unknown>) => Promise<{ error?: unknown }>;
    };
  } | null;
  fetchImpl?: typeof fetch;
}

export interface SendTransactionalEmailResult {
  ok: boolean;
  messageId?: string;
  error?: string;
}

const DEFAULT_FROM = 'Extrato de Estudos <nao-responda@extratoestudos.com.br>';

/**
 * Envia e-mail transacional via Resend API com Idempotency-Key e registra em `public.email_logs`.
 */
export async function sendTransactionalEmail({
  apiKey,
  from = DEFAULT_FROM,
  to,
  subject,
  text,
  html,
  idempotencyKey,
  templateId,
  headers,
  userId = null,
  adminClient = null,
  fetchImpl = globalThis.fetch,
}: SendTransactionalEmailParams): Promise<SendTransactionalEmailResult> {
  if (!apiKey || !to || !idempotencyKey) {
    return {
      ok: false,
      error: 'Parâmetros obrigatórios ausentes para envio de e-mail.',
    };
  }

  let messageId: string | undefined;
  let sendError: string | undefined;
  let ok = false;

  try {
    const response = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        text,
        html,
        ...(headers ? { headers } : {}),
      }),
    });

    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (response.ok && typeof data.id === 'string') {
      ok = true;
      messageId = data.id;
    } else {
      sendError =
        typeof data.message === 'string'
          ? data.message
          : `Erro Resend HTTP ${response.status}`;
    }
  } catch (err: unknown) {
    sendError = err instanceof Error ? err.message : 'Falha de rede ao enviar e-mail.';
  }

  if (adminClient) {
    try {
      await adminClient.from('email_logs').insert({
        user_id: userId,
        recipient_email: to,
        template_id: templateId,
        idempotency_key: idempotencyKey,
        provider_message_id: messageId ?? null,
        status: ok ? 'sent' : 'failed',
        error_message: sendError ?? null,
      });
    } catch {
      // Falha no log não deve mascarar o resultado do envio
    }
  }

  return ok ? { ok: true, messageId } : { ok: false, error: sendError };
}
