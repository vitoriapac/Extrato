import { sendTransactionalEmail, type SendTransactionalEmailParams } from './resend-mailer.ts';

/**
 * Envio em lote pelo Resend (/emails/batch), com a mesma trava de sempre: a chave em email_logs
 * impede que um aviso já enviado saia de novo. Sem Deno aqui: testável sob Node.
 */

/** O Resend aceita 100 por lote; 50 mantém curta a URL da consulta de chaves. */
export const EMAIL_BATCH_SIZE = 50;
const DEFAULT_FROM = 'Extrato de Estudos <nao-responda@extratoestudos.com.br>';

export type QueuedEmail = Pick<
  SendTransactionalEmailParams,
  'to' | 'subject' | 'text' | 'html' | 'idempotencyKey' | 'templateId' | 'headers'
> & { userId: string };

type SendResult = { ok: boolean; messageId?: string; error?: string };

/**
 * Lembrete de PIX a enviar agora, ou null. O de 7 dias vale até 2 dias antes: se o cron falhar no dia exato,
 * sai no seguinte. O estágio (não o dia) vai na chave, então cada lembrete sai uma vez só.
 */
export function pixReminderStage(diffDays: number): 7 | 1 | null {
  if (diffDays === 1) return 1;
  return diffDays >= 2 && diffDays <= 7 ? 7 : null;
}

async function batchKey(emails: QueuedEmail[]): Promise<string> {
  const bytes = new TextEncoder().encode(emails.map(email => email.idempotencyKey).join('\n'));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return 'batch-' + [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

async function postBatch(
  apiKey: string,
  emails: QueuedEmail[],
  fetchImpl: typeof fetch,
  wait: (ms: number) => Promise<unknown>
): Promise<SendResult[]> {
  const idempotencyKey = await batchKey(emails);
  let error = '';
  // Segunda tentativa com a mesma chave: se a primeira chegou a sair, o Resend não envia de novo.
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await wait(1500);
    try {
      const response = await fetchImpl('https://api.resend.com/emails/batch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(
          emails.map(({ to, subject, text, html, headers }) => ({
            from: DEFAULT_FROM,
            to: [to],
            subject,
            text,
            html,
            ...(headers ? { headers } : {}),
          }))
        ),
      });
      const body = (await response.json().catch(() => ({}))) as {
        data?: { id?: string }[];
        message?: string;
      };
      if (response.ok) return emails.map((_, index) => ({ ok: true, messageId: body.data?.[index]?.id }));
      error = body.message || `Erro Resend HTTP ${response.status}`;
      // Um endereço inválido recusa o lote inteiro: envia um a um para só ele falhar.
      if (response.status === 400 || response.status === 422) {
        const results: SendResult[] = [];
        for (const email of emails) {
          if (results.length) await wait(600);
          results.push(await sendTransactionalEmail({ ...email, apiKey, fetchImpl }));
        }
        return results;
      }
    } catch (err: unknown) {
      error = err instanceof Error ? err.message : 'Falha de rede ao enviar e-mail.';
    }
  }
  return emails.map(() => ({ ok: false, error }));
}

export async function sendEmailBatches({
  apiKey,
  emails,
  adminClient,
  fetchImpl = globalThis.fetch,
  wait = ms => new Promise(resolve => setTimeout(resolve, ms)),
}: {
  apiKey: string;
  emails: QueuedEmail[];
  // deno-lint-ignore no-explicit-any
  adminClient: { from: (table: string) => any };
  fetchImpl?: typeof fetch;
  wait?: (ms: number) => Promise<unknown>;
}): Promise<{ sent: number; failed: number }> {
  const unique = [...new Map(emails.map(email => [email.idempotencyKey, email])).values()];
  let sent = 0;
  let failed = 0;
  for (let start = 0; start < unique.length; start += EMAIL_BATCH_SIZE) {
    const chunk = unique.slice(start, start + EMAIL_BATCH_SIZE);
    const { data, error } = await adminClient
      .from('email_logs')
      .select('idempotency_key')
      .in('idempotency_key', chunk.map(email => email.idempotencyKey))
      .neq('status', 'failed');
    // Sem saber o que já saiu, não envia: melhor atrasar que repetir.
    if (error) throw new Error(error.message);
    const done = new Set((data || []).map((row: { idempotency_key: string }) => row.idempotency_key));
    const pending = chunk.filter(email => !done.has(email.idempotencyKey));
    if (!pending.length) continue;

    const results = apiKey
      ? await postBatch(apiKey, pending, fetchImpl, wait)
      : pending.map(() => ({ ok: false, error: 'RESEND_API_KEY ausente.' }) as SendResult);
    // upsert: a falha de ontem já tem linha com a mesma chave; sem trocá-la, o aviso sairia todo dia.
    const { error: logError } = await adminClient.from('email_logs').upsert(
      pending.map((email, index) => ({
        user_id: email.userId,
        recipient_email: email.to,
        template_id: email.templateId,
        idempotency_key: email.idempotencyKey,
        provider_message_id: results[index].messageId ?? null,
        status: results[index].ok ? 'sent' : 'failed',
        error_message: results[index].error ?? null,
      })),
      { onConflict: 'idempotency_key' }
    );
    if (logError) throw new Error(`E-mails enviados sem registro em email_logs: ${logError.message}`);
    for (const result of results) result.ok ? sent++ : failed++;
  }
  return { sent, failed };
}
