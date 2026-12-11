import type { CachedUserProfile, SaaSAuthService } from '../../auth/saas-auth-service.js';
import {
  resolveAnalyticsAccess,
  validateAnalyticsLoginCredentials,
  type AnalyticsAccessResolution,
} from '../../domain/analytics/analytics-auth-gate.js';

export const ANALYTICS_SESSION_TOKEN_KEY = 'extrato_analytics_session_token_v1';

export function saveAnalyticsSessionToken(token?: string, storage?: Storage): void {
  try {
    const s =
      storage ?? (typeof globalThis !== 'undefined' ? globalThis.sessionStorage : undefined);
    if (!s) return;
    if (token) {
      s.setItem(ANALYTICS_SESSION_TOKEN_KEY, token);
    } else {
      s.removeItem(ANALYTICS_SESSION_TOKEN_KEY);
    }
  } catch {
    // Ignora falhas de sessionStorage
  }
}

export function loadAnalyticsSessionToken(storage?: Storage): string | undefined {
  try {
    const s =
      storage ?? (typeof globalThis !== 'undefined' ? globalThis.sessionStorage : undefined);
    return s?.getItem(ANALYTICS_SESSION_TOKEN_KEY) || undefined;
  } catch {
    return undefined;
  }
}

export interface AnalyticsAuthBackendConfig {
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  authEndpoint?: string;
  adminApiUrl?: string;
  clerkPublishableKey?: string;
  allowLocalSandbox?: boolean;
}

export interface AnalyticsLoginResult {
  ok: boolean;
  resolution: AnalyticsAccessResolution;
  error?: string;
}

function normalizeBaseUrl(url?: string): string {
  return String(url || '').replace(/\/+$/, '');
}

function buildAdminProfileFromResponse(
  payload: Record<string, any>,
  fallbackEmail: string
): { profile: CachedUserProfile; accessToken?: string } {
  const user = payload.user || payload.profile || {};
  const role =
    user.role === 'admin' ||
    user.app_metadata?.role === 'admin' ||
    user.user_metadata?.role === 'admin' ||
    payload.role === 'admin'
      ? 'admin'
      : 'user';

  return {
    accessToken: payload.access_token || payload.token || undefined,
    profile: {
      userId: String(user.id || payload.userId || ''),
      email: String(user.email || fallbackEmail),
      displayName: String(
        user.user_metadata?.display_name ||
          user.user_metadata?.full_name ||
          user.displayName ||
          fallbackEmail.split('@')[0] ||
          'Administrador'
      ),
      role,
      planTier: 'pro',
      subscriptionStatus: 'active',
      cachedAt: new Date().toISOString(),
    },
  };
}

/**
 * Autentica usuário e senha contra o endpoint SaaS (Supabase/Auth API) e atualiza a sessão local.
 */
export async function authenticateAnalyticsCredentials({
  identifier,
  password,
  config = {},
  authService,
  fetchImpl = globalThis.fetch,
}: {
  identifier: string;
  password: string;
  config?: AnalyticsAuthBackendConfig;
  authService?: SaaSAuthService;
  fetchImpl?: typeof fetch;
}): Promise<AnalyticsLoginResult> {
  const validation = validateAnalyticsLoginCredentials({ identifier, password });
  if (!validation.valid) {
    const firstError = validation.errors.identifier || validation.errors.password;
    return {
      ok: false,
      resolution: { status: 'unauthenticated' },
      error: firstError || 'Preencha usuário e senha válidos.',
    };
  }

  const trimmedIdentifier = identifier.trim();
  const authEndpoint = normalizeBaseUrl(config.authEndpoint);
  const supabaseUrl = normalizeBaseUrl(config.supabaseUrl);

  const endpoint =
    authEndpoint || (supabaseUrl ? `${supabaseUrl}/auth/v1/token?grant_type=password` : '');

  if (!endpoint) {
    return {
      ok: false,
      resolution: { status: 'unauthenticated' },
      error:
        'Backend de autenticação não configurado neste ambiente. Configure o endpoint SaaS ou use o modo sandbox local.',
    };
  }

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (config.supabaseAnonKey) {
      headers.apikey = config.supabaseAnonKey;
    }

    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        email: trimmedIdentifier,
        password,
      }),
    });

    const data = (await response.json().catch(() => ({}))) as Record<string, any>;
    if (!response.ok) {
      return {
        ok: false,
        resolution: { status: 'unauthenticated' },
        error:
          data.error_description ||
          data.msg ||
          data.error ||
          `Credenciais inválidas ou acesso recusado (HTTP ${response.status}).`,
      };
    }

    const { profile, accessToken } = buildAdminProfileFromResponse(data, trimmedIdentifier);
    if (!profile.userId) {
      return {
        ok: false,
        resolution: { status: 'unauthenticated' },
        error: 'Resposta de autenticação inválida do servidor.',
      };
    }

    // Se o JWT não trouxer role=admin em app_metadata, consulta o perfil em public.profiles
    if (profile.role !== 'admin' && supabaseUrl && accessToken) {
      try {
        const profileHeaders: Record<string, string> = {
          Authorization: `Bearer ${accessToken}`,
        };
        if (config.supabaseAnonKey) {
          profileHeaders.apikey = config.supabaseAnonKey;
        }
        const profileRes = await fetchImpl(
          `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(profile.userId)}&select=role,display_name`,
          { method: 'GET', headers: profileHeaders }
        );
        if (profileRes.ok) {
          const rows = (await profileRes.json().catch(() => [])) as Array<{
            role?: string;
            display_name?: string;
          }>;
          if (rows[0]?.role === 'admin') {
            profile.role = 'admin';
          }
          if (rows[0]?.display_name) {
            profile.displayName = rows[0].display_name;
          }
        }
      } catch {
        // Mantém o role obtido do token caso a consulta de perfil falhe
      }
    }

    // Fallback: valida diretamente contra a Edge Function admin-api caso REST profiles não retorne
    const adminApiUrl = normalizeBaseUrl(config.adminApiUrl);
    if (profile.role !== 'admin' && adminApiUrl && accessToken) {
      try {
        const adminRes = await fetchImpl(`${adminApiUrl}/analytics-summary`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        });
        if (adminRes.ok) {
          profile.role = 'admin';
        }
      } catch {
        // Ignora falha de rede no fallback
      }
    }

    authService?.setCachedProfile(profile);
    if (accessToken && authService) {
      authService.setSession({
        userId: profile.userId,
        email: profile.email,
        displayName: profile.displayName,
        role: profile.role,
        accessToken,
        profile: {
          planTier: profile.planTier,
          subscriptionStatus: profile.subscriptionStatus,
          subscriptionPeriodEnd: null,
          paymentMethod: null,
        },
      });
    }

    const resolution = resolveAnalyticsAccess(profile, { authToken: accessToken });
    if (resolution.status === 'authorized' && accessToken) {
      saveAnalyticsSessionToken(accessToken);
    }
    return {
      ok: resolution.status === 'authorized',
      resolution,
      error: resolution.status === 'forbidden' ? resolution.reason : undefined,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      resolution: { status: 'unauthenticated' },
      error: err instanceof Error ? err.message : 'Falha de rede ao autenticar.',
    };
  }
}

/**
 * Ativa uma sessão sandbox local apenas em desenvolvimento sem backend configurado.
 */
export function enterLocalAnalyticsSandbox(
  authService?: SaaSAuthService
): AnalyticsAccessResolution {
  const sandboxProfile: CachedUserProfile = {
    userId: 'usr_local_admin_sandbox',
    email: 'admin.sandbox@extrato.local',
    displayName: 'Admin Sandbox Local',
    role: 'admin',
    planTier: 'pro',
    subscriptionStatus: 'active',
    cachedAt: new Date().toISOString(),
  };
  authService?.setCachedProfile(sandboxProfile);
  return resolveAnalyticsAccess(sandboxProfile, { isSandbox: true });
}

/**
 * Encerra a sessão do portal de analytics limpando o cache/Clerk.
 */
export async function signOutAnalyticsPortal(authService?: SaaSAuthService): Promise<void> {
  saveAnalyticsSessionToken(undefined);
  if (!authService) return;
  authService.setSession(null);
  authService.setCachedProfile(null);
  if (authService.isClerkLoaded()) {
    await authService.clerkSignOut();
  }
}
