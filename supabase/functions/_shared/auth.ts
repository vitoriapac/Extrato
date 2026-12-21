import { createClient } from './supabase.ts';

export type RequestProfile = {
  id: string;
  email: string;
  emailVerified?: boolean;
  displayName: string | null;
  role: string;
  planTier: string;
  subscriptionStatus: string;
  subscriptionPeriodEnd: string | null;
  paymentMethod: string | null;
  autoRenew?: boolean;
  cancelAtPeriodEnd?: boolean;
  cardBrand?: string | null;
  cardLast4?: string | null;
  subscriptionPausedUntil?: string | null;
};

/**
 * Autentica o request pelo token do Clerk (ou do login nativo do Supabase) e devolve o perfil do titular.
 * Quem valida o token é o PostgREST, que conhece o Third-Party Auth do projeto; auth.getUser() só aceita
 * tokens emitidos pelo próprio Supabase e recusava o Clerk. ensure_profile cria o perfil free no 1º acesso.
 */
export async function authenticateRequest(req: Request) {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return null;

  const client = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const fast = await client.rpc('get_current_profile');
  if (!fast.error && fast.data?.id) {
    return { client, profile: fast.data as RequestProfile };
  }

  const { data, error } = await client.rpc('ensure_profile');
  if (error || !data?.id) {
    if (error) console.warn('auth: token recusado', error.code, error.message);
    return null;
  }
  return { client, profile: data as RequestProfile };
}
