/**
 * Serviço de Autenticação, Sessão, Clerk e Checkout SaaS (src/auth/saas-auth-service.ts)
 *
 * Integração híbrida e offline-first:
 * 1. Suporte a Clerk Auth (@clerk/clerk-js) com autenticação Third-Party no Supabase
 *    via JWT (claim 'sub'), cache local de perfil em localStorage e gerenciamento de perfil/avatar.
 * 2. Fallback de autenticação leve via Magic Link e Google OAuth.
 * 3. Integração com AbacatePay para checkout PIX.
 */

import {
  planIdForCycle,
  type BillingCycle,
  type CancelReasonCode,
  type PlanTier,
  type SubscriptionStatus,
  type UserSubscriptionProfile,
} from '../domain/billing/entitlements.js';
import type { SanitizedMentorSnapshot } from '../domain/mentor/mentor-snapshot.js';
import { loadCapturedReferralCode } from '../application/billing/referral-storage.js';
import { loadClerkScript } from './clerk-script-loader.js';

export type UserRole = 'user' | 'admin';

export interface CachedUserProfile {
  userId: string;
  email: string;
  displayName?: string;
  avatarUrl?: string;
  role: UserRole;
  planTier: PlanTier;
  subscriptionStatus: SubscriptionStatus;
  subscriptionPeriodEnd?: string | null;
  paymentMethod?: 'pix' | 'card' | null;
  autoRenew?: boolean;
  cancelAtPeriodEnd?: boolean;
  cardBrand?: string | null;
  cardLast4?: string | null;
  subscriptionPausedUntil?: string | null;
  /** O teste grátis do Pro já foi usado nesta conta (um por perfil). */
  trialUsed?: boolean;
  referralCode?: string | null;
  referralConvertedCount?: number;
  referralBonusDays?: number;
  cachedAt: string;
}

export interface ClerkUser {
  id: string;
  primaryEmailAddress?: { emailAddress: string } | null;
  emailAddresses?: Array<{ emailAddress: string }>;
  fullName?: string | null;
  firstName?: string | null;
  imageUrl?: string | null;
  publicMetadata?: Record<string, unknown>;
}

export interface ClerkClient {
  loaded?: boolean;
  load?: (opts?: {
    publishableKey?: string;
    ui?: { ClerkUI: unknown };
    localization?: unknown;
    appearance?: unknown;
  }) => Promise<void>;
  user?: ClerkUser | null;
  session?: {
    getToken: (options?: { template?: string }) => Promise<string | null>;
  } | null;
  openSignIn?: (options?: any) => Promise<void> | void;
  openSignUp?: (options?: any) => Promise<void> | void;
  openUserProfile?: (options?: any) => Promise<void> | void;
  signOut?: () => Promise<void>;
  addListener?: (
    listener: (emission: { user: ClerkUser | null; session: any }) => void
  ) => () => void;
}

export interface SaaSAuthConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  checkoutEndpoint?: string;
  redirectTo?: string;
  clerkPublishableKey?: string;
  clerkJwtTemplate?: string;
}

export interface SaaSUserSession {
  userId: string;
  email: string;
  displayName?: string;
  avatarUrl?: string;
  role?: UserRole;
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  profile: UserSubscriptionProfile;
}

export interface MagicLinkResult {
  success: boolean;
  error?: string;
}

export interface AbacatePayCheckoutResult {
  success: boolean;
  checkoutUrl?: string;
  billingId?: string;
  pixQrCodeBase64?: string;
  pixCopyPaste?: string;
  error?: string;
}

export const CLERK_PROFILE_CACHE_KEY = 'extrato_saas_clerk_profile_v1';

export function loadCachedProfile(storage?: Storage): CachedUserProfile | null {
  try {
    const s = storage ?? (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
    if (!s) return null;
    const raw = s.getItem(CLERK_PROFILE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedUserProfile;
    if (parsed && typeof parsed === 'object' && parsed.userId && parsed.email) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveCachedProfile(profile: CachedUserProfile, storage?: Storage): void {
  try {
    const s = storage ?? (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
    if (!s) return;
    s.setItem(CLERK_PROFILE_CACHE_KEY, JSON.stringify(profile));
  } catch {
    // Falha silenciosa no armazenamento local
  }
}

export function clearCachedProfile(storage?: Storage): void {
  try {
    const s = storage ?? (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
    if (!s) return;
    s.removeItem(CLERK_PROFILE_CACHE_KEY);
  } catch {
    // Falha silenciosa
  }
}

export interface CouponPreviewResult {
  valid: boolean;
  couponCode?: string;
  discountKind?: 'PERCENTAGE' | 'FIXED';
  discountValue?: number;
  discountCents?: number;
  finalAmountCents?: number;
  campaignTag?: string | null;
  error?: string;
}

export interface MentorLinkItem {
  id: string;
  label: string;
  createdAt: string;
  expiresAt: string;
  viewCount: number;
  lastViewedAt: string | null;
  /** Data do resumo que o mentor vê agora. */
  generatedAt: string | null;
  /** Recado que o mentor deixou pelo link (o novo substitui o anterior). */
  mentorNote?: string | null;
  mentorNoteAt?: string | null;
  /** Recados já gravados neste link, do mais novo ao mais antigo (inclui o atual). */
  mentorNoteHistory?: Array<{ note: string; at: string }>;
}

export interface SaaSAuthService {
  // Métodos Clerk & Sessão Offline-First
  initializeClerk: (opts?: { publishableKey?: string }) => Promise<boolean>;
  isClerkLoaded: () => boolean;
  getClerkToken: (template?: string) => Promise<string | null>;
  openClerkSignIn: (options?: { fallbackRedirectUrl?: string }) => Promise<void>;
  openClerkSignUp: (options?: { fallbackRedirectUrl?: string }) => Promise<void>;
  openClerkUserProfile: () => Promise<void>;
  clerkSignOut: () => Promise<void>;
  joinProWaitlist: (email: string) => Promise<boolean>;
  saveWeeklyDigest: (optIn: boolean, summary?: Record<string, unknown> | null) => Promise<boolean>;
  saveEngagementEmails: (optIn: boolean) => Promise<boolean>;
  saveStudySnapshot: (snapshot: Record<string, unknown>) => Promise<boolean | null>;
  saveDailyReviews: (optIn: boolean, schedule?: Record<string, number> | null) => Promise<boolean>;
  sendAccountEmail: (event: 'welcome' | 'first_session') => Promise<boolean>;
  startProTrial: () => Promise<{ ok: boolean; error?: string }>;
  deleteAccount: () => Promise<{ ok: boolean; error?: string }>;
  exportAccountData: () => Promise<{ ok: boolean; data?: Record<string, unknown>; error?: string }>;
  requestRefund: (reasonCode?: CancelReasonCode) => Promise<{ ok: boolean; error?: string }>;
  manageSubscription: (
    action: 'cancel_auto_renew' | 'pause_auto_renew',
    reasonCode?: CancelReasonCode
  ) => Promise<{ ok: boolean; error?: string }>;
  claimRetentionDiscount: (
    reasonCode?: CancelReasonCode
  ) => Promise<{ ok: boolean; couponCode?: string; discountPercent?: number; error?: string }>;
  validateCoupon: (code: string, cycle: BillingCycle) => Promise<CouponPreviewResult>;
  listMentorLinks: () => Promise<MentorLinkItem[]>;
  createMentorLink: (
    snapshot: SanitizedMentorSnapshot,
    label?: string
  ) => Promise<{ ok: boolean; shareUrl?: string; link?: MentorLinkItem; error?: string }>;
  revokeMentorLink: (linkId: string) => Promise<{ ok: boolean; error?: string }>;
  refreshMentorLinks: (snapshot: SanitizedMentorSnapshot) => Promise<number | null>;
  getCachedProfile: () => CachedUserProfile | null;
  setCachedProfile: (profile: CachedUserProfile | null) => void;
  onAuthStateChanged: (listener: (profile: CachedUserProfile | null) => void) => () => void;

  // Métodos de autenticação Supabase & Fallback
  requestMagicLink: (email: string) => Promise<MagicLinkResult>;
  getGoogleOAuthUrl: () => string;
  fetchSubscriptionProfile: (accessToken: string) => Promise<UserSubscriptionProfile | null>;
  refreshSession: () => Promise<SaaSUserSession | null>;
  createAbacatePayCheckout: (params: {
    cycle: BillingCycle;
    accessToken?: string;
    paymentMethod?: 'pix' | 'card';
    installments?: number;
    intent?: 'subscribe' | 'update_payment_method';
    referralCode?: string | null;
    couponCode?: string | null;
  }) => Promise<AbacatePayCheckoutResult>;
  getSession: () => SaaSUserSession | null;
  setSession: (session: SaaSUserSession | null) => void;
}

/** Login e cadastro do Clerk em pt-BR; o pacote vem num pedaço próprio, só quando o Clerk carrega. */
async function loadClerkPtBR(): Promise<unknown> {
  try {
    return (await import('@clerk/localizations/pt-BR')).ptBR;
  } catch {
    return undefined; // Sem a tradução o login continua funcionando, em inglês.
  }
}

/** Cores da marca nos componentes do Clerk (botões, links e estados de erro) conforme tema ativo. */
function getClerkAppearance() {
  const isDark =
    typeof document !== 'undefined' &&
    document.documentElement.getAttribute('data-theme') === 'dark';
  return {
    variables: isDark
      ? {
          colorPrimary: '#A8D3B8',
          colorDanger: '#E58A78',
          colorBackground: '#16211D',
          colorText: '#E3EAE4',
          colorTextSecondary: '#9DADA4',
          colorInputBackground: '#0F1714',
          colorInputText: '#E3EAE4',
          borderRadius: '0.5rem',
        }
      : {
          colorPrimary: '#1E3F35',
          colorDanger: '#A23B2A',
          borderRadius: '0.5rem',
        },
  };
}

export function createSaaSAuthService({
  config,
  fetchImpl = globalThis.fetch,
  storage,
  clerkClient,
  loadClerk = (key: string) => loadClerkScript({ publishableKey: key }),
}: {
  config: SaaSAuthConfig;
  fetchImpl?: any;
  storage?: Storage;
  clerkClient?: ClerkClient;
  loadClerk?: (key: string) => Promise<ClerkClient | null>;
}): SaaSAuthService {
  const baseUrl = String(config.supabaseUrl || '').replace(/\/+$/, '');
  const activeStorage =
    storage ?? (typeof globalThis !== 'undefined' ? globalThis.localStorage : undefined);

  let currentSession: SaaSUserSession | null = null;
  let cachedProfile: CachedUserProfile | null = loadCachedProfile(activeStorage);
  let activeClerk: ClerkClient | null = clerkClient ?? null;
  let listenerAttached = false;
  let initPromise: Promise<boolean> | null = null;
  const listeners: Set<(profile: CachedUserProfile | null) => void> = new Set();

  function notifyListeners() {
    listeners.forEach(fn => {
      try {
        fn(cachedProfile);
      } catch {
        // Ignora erros no listener
      }
    });
  }

  function buildSupabaseHeaders(accessToken?: string): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      apikey: config.supabaseAnonKey || '',
    };
    if (accessToken) {
      headers['Authorization'] = `Bearer ${accessToken}`;
    } else if (config.supabaseAnonKey) {
      headers['Authorization'] = `Bearer ${config.supabaseAnonKey}`;
    }
    return headers;
  }

  function resolveClerkUserRole(clerkUser?: ClerkUser | null): UserRole {
    if (!clerkUser?.publicMetadata) return 'user';
    const metaRole = clerkUser.publicMetadata.role;
    return metaRole === 'admin' ? 'admin' : 'user';
  }

  function syncClerkUserToCache(clerkUser?: ClerkUser | null): CachedUserProfile | null {
    if (!clerkUser) {
      cachedProfile = null;
      clearCachedProfile(activeStorage);
      notifyListeners();
      return null;
    }

    const email =
      clerkUser.primaryEmailAddress?.emailAddress ||
      (clerkUser.emailAddresses && clerkUser.emailAddresses[0]?.emailAddress) ||
      '';

    const displayName =
      clerkUser.fullName || clerkUser.firstName || (email ? email.split('@')[0] : 'Estudante');

    const role = resolveClerkUserRole(clerkUser);
    const existingTier = cachedProfile?.planTier || 'free';
    const existingStatus = cachedProfile?.subscriptionStatus || 'inactive';

    const newProfile: CachedUserProfile = {
      userId: clerkUser.id,
      email,
      displayName,
      avatarUrl: clerkUser.imageUrl || undefined,
      role,
      planTier: existingTier,
      subscriptionStatus: existingStatus,
      subscriptionPeriodEnd: cachedProfile?.subscriptionPeriodEnd || null,
      paymentMethod: cachedProfile?.paymentMethod || null,
      trialUsed: cachedProfile?.trialUsed,
      referralCode: cachedProfile?.referralCode ?? null,
      referralConvertedCount: cachedProfile?.referralConvertedCount,
      referralBonusDays: cachedProfile?.referralBonusDays,
      cachedAt: new Date().toISOString(),
    };

    cachedProfile = newProfile;
    saveCachedProfile(newProfile, activeStorage);
    notifyListeners();
    return newProfile;
  }

  function attachClerkListener(): void {
    if (!listenerAttached && activeClerk && typeof activeClerk.addListener === 'function') {
      listenerAttached = true;
      activeClerk.addListener(emission => {
        syncClerkUserToCache(emission?.user);
      });
    }
  }

  // Se já tivermos o cliente Clerk injetado, registramos o listener de estado
  if (activeClerk) {
    attachClerkListener();
    if (activeClerk.user) {
      syncClerkUserToCache(activeClerk.user);
    }
  }

  async function initializeClerk(opts?: { publishableKey?: string }): Promise<boolean> {
    if (activeClerk?.loaded) {
      attachClerkListener();
      return true;
    }
    if (initPromise) {
      return initPromise;
    }

    const key = opts?.publishableKey || config.clerkPublishableKey;
    if (!key && !activeClerk) {
      return false;
    }

    initPromise = (async (): Promise<boolean> => {
      try {
        // Se window.Clerk já estiver disponível no navegador como instância ou construtor
        if (!activeClerk && typeof window !== 'undefined' && (window as any).Clerk) {
          const globalClerk = (window as any).Clerk;
          if (typeof globalClerk === 'function' && key) {
            activeClerk = new globalClerk(key) as ClerkClient;
          } else if (typeof globalClerk === 'object') {
            activeClerk = globalClerk as ClerkClient;
          }
        }

        if (!activeClerk && key) {
          activeClerk = await loadClerk(key);
        }

        if (!activeClerk) {
          return false;
        }

        if (typeof activeClerk.load === 'function' && !activeClerk.loaded) {
          // Core 3: os componentes vêm do @clerk/ui, que se registra em window ao carregar.
          const ClerkUI =
            typeof window !== 'undefined'
              ? (window as { __internal_ClerkUICtor?: unknown }).__internal_ClerkUICtor
              : undefined;
          await activeClerk.load({
            publishableKey: key,
            localization: await loadClerkPtBR(),
            appearance: getClerkAppearance(),
            ...(ClerkUI ? { ui: { ClerkUI } } : {}),
          });
        }

        attachClerkListener();
        if (activeClerk.user) {
          syncClerkUserToCache(activeClerk.user);
        }
        return Boolean(activeClerk.loaded || activeClerk.user);
      } catch {
        return false;
      }
    })().then(ok => {
      if (!ok) {
        initPromise = null;
      }
      return ok;
    });

    return initPromise;
  }

  function isClerkLoaded(): boolean {
    return Boolean(activeClerk && (activeClerk.loaded || activeClerk.user));
  }

  // Sem template: o Third-Party Auth do Supabase usa o token de sessão padrão do Clerk
  // (com role=authenticated). Tokens do Clerk vivem ~60 s: peça um novo a cada uso.
  async function getClerkToken(template = config.clerkJwtTemplate): Promise<string | null> {
    if (!activeClerk?.session) return null;
    try {
      return await activeClerk.session.getToken(template ? { template } : undefined);
    } catch {
      return null;
    }
  }

  async function openClerkSignIn(options?: { fallbackRedirectUrl?: string }): Promise<void> {
    if (activeClerk && typeof activeClerk.openSignIn === 'function') {
      await activeClerk.openSignIn(options);
    }
  }

  async function openClerkSignUp(options?: { fallbackRedirectUrl?: string }): Promise<void> {
    if (activeClerk && typeof activeClerk.openSignUp === 'function') {
      await activeClerk.openSignUp(options);
    }
  }

  async function openClerkUserProfile(): Promise<void> {
    if (activeClerk && typeof activeClerk.openUserProfile === 'function') {
      await activeClerk.openUserProfile();
    }
  }

  async function clerkSignOut(): Promise<void> {
    if (activeClerk && typeof activeClerk.signOut === 'function') {
      try {
        await activeClerk.signOut();
      } catch {
        // Ignora erro em offline
      }
    }
    cachedProfile = null;
    currentSession = null;
    clearCachedProfile(activeStorage);
    notifyListeners();
  }

  async function requestMagicLink(email: string): Promise<MagicLinkResult> {
    const normalizedEmail = String(email || '')
      .trim()
      .toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      return { success: false, error: 'Informe um endereço de e-mail válido.' };
    }
    if (!baseUrl || !config.supabaseAnonKey) {
      return {
        success: false,
        error: 'Serviço de autenticação na nuvem ainda não configurado neste ambiente.',
      };
    }

    try {
      const response = await fetchImpl(`${baseUrl}/auth/v1/otp`, {
        method: 'POST',
        headers: buildSupabaseHeaders(),
        body: JSON.stringify({
          email: normalizedEmail,
          create_user: true,
          options: config.redirectTo ? { emailRedirectTo: config.redirectTo } : undefined,
        }),
      });

      if (!response.ok) {
        return {
          success: false,
          error: `Não foi possível enviar o link de acesso (HTTP ${response.status}).`,
        };
      }

      return { success: true };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Falha de conexão.';
      return { success: false, error: message };
    }
  }

  function getGoogleOAuthUrl(): string {
    if (!baseUrl) return '#';
    const params = new URLSearchParams({ provider: 'google' });
    if (config.redirectTo) {
      params.set('redirect_to', config.redirectTo);
    }
    return `${baseUrl}/auth/v1/authorize?${params.toString()}`;
  }

  /**
   * Cria (no 1º acesso) e lê o perfil do titular no servidor via RPC ensure_profile.
   * O id do perfil é derivado do `sub` do token no banco; o cliente não precisa conhecê-lo.
   * Devolve null se o servidor não respondeu (o cache local continua valendo).
   */
  async function fetchSubscriptionProfile(
    accessToken: string
  ): Promise<UserSubscriptionProfile | null> {
    if (!baseUrl || !accessToken) return null;

    try {
      const response = await fetchImpl(`${baseUrl}/rest/v1/rpc/ensure_profile`, {
        method: 'POST',
        headers: buildSupabaseHeaders(accessToken),
        body: JSON.stringify({
          p_email: cachedProfile?.email || null,
          p_display_name: cachedProfile?.displayName || null,
        }),
      });
      if (!response.ok) return null;

      const row = (await response.json()) as {
        planTier?: PlanTier;
        subscriptionStatus?: SubscriptionStatus;
        subscriptionPeriodEnd?: string | null;
        paymentMethod?: 'pix' | 'card' | null;
        autoRenew?: boolean;
        cancelAtPeriodEnd?: boolean;
        cardBrand?: string | null;
        cardLast4?: string | null;
        subscriptionPausedUntil?: string | null;
        role?: string;
        trialUsed?: boolean;
        referralCode?: string | null;
        referralConvertedCount?: number;
        referralBonusDays?: number;
      } | null;
      if (!row || typeof row !== 'object') return null;

      const server: UserSubscriptionProfile = {
        planTier: row.planTier || 'free',
        subscriptionStatus: row.subscriptionStatus || 'inactive',
        subscriptionPeriodEnd: row.subscriptionPeriodEnd || null,
        paymentMethod: row.paymentMethod || null,
      };

      if (cachedProfile) {
        cachedProfile = {
          ...cachedProfile,
          ...server,
          paymentMethod: row.paymentMethod || null,
          autoRenew: Boolean(row.autoRenew),
          cancelAtPeriodEnd: Boolean(row.cancelAtPeriodEnd),
          cardBrand: row.cardBrand ?? null,
          cardLast4: row.cardLast4 ?? null,
          subscriptionPausedUntil: row.subscriptionPausedUntil ?? null,
          trialUsed: row.trialUsed === true,
          referralCode: row.referralCode ?? cachedProfile.referralCode ?? null,
          referralConvertedCount:
            typeof row.referralConvertedCount === 'number'
              ? row.referralConvertedCount
              : cachedProfile.referralConvertedCount,
          referralBonusDays:
            typeof row.referralBonusDays === 'number'
              ? row.referralBonusDays
              : cachedProfile.referralBonusDays,
          role: row.role === 'admin' ? 'admin' : cachedProfile.role,
          cachedAt: new Date().toISOString(),
        };
        saveCachedProfile(cachedProfile, activeStorage);
        notifyListeners();
      }
      return server;
    } catch {
      return null;
    }
  }

  /** Token fresco do Clerk + perfil do servidor numa sessão. Null se não houver usuário no Clerk. */
  async function refreshSession(): Promise<SaaSUserSession | null> {
    const token = await getClerkToken();
    if (!token || !cachedProfile) return null;
    const profile = await fetchSubscriptionProfile(token);
    if (!profile) return null;
    currentSession = {
      userId: cachedProfile.userId,
      email: cachedProfile.email,
      displayName: cachedProfile.displayName,
      avatarUrl: cachedProfile.avatarUrl,
      role: cachedProfile.role,
      accessToken: token,
      profile,
    };
    return { ...currentSession };
  }

  async function createAbacatePayCheckout(params: {
    cycle: BillingCycle;
    accessToken?: string;
    paymentMethod?: 'pix' | 'card';
    installments?: number;
    intent?: 'subscribe' | 'update_payment_method';
    referralCode?: string | null;
    couponCode?: string | null;
  }): Promise<AbacatePayCheckoutResult> {
    const endpoint =
      config.checkoutEndpoint || (baseUrl ? `${baseUrl}/functions/v1/abacatepay-checkout` : '');

    if (!endpoint) {
      return {
        success: false,
        error: 'Endpoint de checkout PIX não configurado.',
      };
    }

    const token = params.accessToken || (await getClerkToken()) || currentSession?.accessToken;
    if (!token) {
      return { success: false, error: 'Entre na sua conta para assinar o plano Pro.' };
    }

    const capturedReferral =
      params.referralCode !== undefined
        ? params.referralCode
        : loadCapturedReferralCode(activeStorage);
    const referralCode =
      capturedReferral && capturedReferral !== cachedProfile?.referralCode
        ? capturedReferral
        : null;

    try {
      const response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: buildSupabaseHeaders(token),
        body: JSON.stringify({
          cycle: params.cycle,
          planId: planIdForCycle(params.cycle),
          paymentMethod: params.paymentMethod || 'pix',
          installments: params.installments || 1,
          ...(params.intent ? { intent: params.intent } : {}),
          ...(referralCode ? { referralCode } : {}),
          ...(params.couponCode ? { couponCode: params.couponCode } : {}),
        }),
      });

      if (!response.ok) {
        return {
          success: false,
          error: `Erro ao gerar cobrança PIX (HTTP ${response.status}).`,
        };
      }

      const data = (await response.json()) as {
        url?: string;
        checkoutUrl?: string;
        billingId?: string;
        pixQrCodeBase64?: string;
        pixCopyPaste?: string;
      };

      return {
        success: true,
        checkoutUrl: data.checkoutUrl || data.url,
        billingId: data.billingId,
        pixQrCodeBase64: data.pixQrCodeBase64,
        pixCopyPaste: data.pixCopyPaste,
      };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Falha ao conectar com AbacatePay.';
      return { success: false, error: message };
    }
  }

  async function callRpc(
    name: string,
    body: Record<string, unknown>,
    requireAuth: boolean
  ): Promise<boolean> {
    if (!baseUrl) return false;
    const token = (await getClerkToken()) || undefined;
    if (requireAuth && !token) return false;
    try {
      const response = await fetchImpl(`${baseUrl}/rest/v1/rpc/${name}`, {
        method: 'POST',
        headers: buildSupabaseHeaders(token),
        body: JSON.stringify(body),
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  /** Pré-reserva do Pro: o e-mail vai para public.pro_waitlist (aceita visitante sem login). */
  const joinProWaitlist = (email: string) =>
    callRpc('join_pro_waitlist', { p_email: email }, false);

  /** Opt-in do resumo semanal; com opt-in, envia só os totais da semana calculados no aparelho. */
  const saveWeeklyDigest = (optIn: boolean, summary?: Record<string, unknown> | null) =>
    callRpc(
      'set_weekly_digest',
      { p_opt_in: optIn, p_summary: optIn ? summary || null : null },
      true
    );

  /** Lembrete diário de revisões (Pro): com opt-in, envia só a contagem de revisões por data. */
  const saveDailyReviews = (optIn: boolean, schedule?: Record<string, number> | null) =>
    callRpc(
      'set_daily_reviews',
      { p_opt_in: optIn, p_schedule: optIn ? schedule || null : null },
      true
    );

  /** E-mails de acompanhamento (ligados por padrão no servidor); desligar apaga o retrato de estudo. */
  const saveEngagementEmails = (optIn: boolean) =>
    callRpc('set_engagement_emails', { p_opt_in: optIn }, true);

  /** Pede ao servidor um e-mail de evento da conta (cada um sai uma vez só; o servidor confere). */
  async function sendAccountEmail(event: 'welcome' | 'first_session'): Promise<boolean> {
    const token = await getClerkToken();
    if (!baseUrl || !token) return false;
    try {
      const response = await fetchImpl(`${baseUrl}/functions/v1/account-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ event }),
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  /** Envia o retrato de estudo; devolve a opção de e-mails de acompanhamento do servidor (null se falhar). */
  async function saveStudySnapshot(snapshot: Record<string, unknown>): Promise<boolean | null> {
    const token = await getClerkToken();
    if (!baseUrl || !token) return null;
    try {
      const response = await fetchImpl(`${baseUrl}/rest/v1/rpc/set_study_snapshot`, {
        method: 'POST',
        headers: buildSupabaseHeaders(token),
        body: JSON.stringify({ p_snapshot: snapshot }),
      });
      if (!response.ok) return null;
      return (await response.json()) === true;
    } catch {
      return null;
    }
  }

  /** Teste grátis do Pro por 7 dias (RPC start_pro_trial): um por conta, sem cartão. */
  async function startProTrial(): Promise<{ ok: boolean; error?: string }> {
    const token = await getClerkToken();
    if (!baseUrl || !token) return { ok: false, error: 'Entre na sua conta para testar o Pro.' };
    try {
      const response = await fetchImpl(`${baseUrl}/rest/v1/rpc/start_pro_trial`, {
        method: 'POST',
        headers: buildSupabaseHeaders(token),
        body: '{}',
      });
      const data = (await response.json().catch(() => ({}))) as {
        planTier?: PlanTier;
        subscriptionStatus?: SubscriptionStatus;
        subscriptionPeriodEnd?: string | null;
        message?: string;
      };
      if (!response.ok) {
        const reason = String(data.message || '');
        if (reason.includes('trial_already_used')) {
          if (cachedProfile) {
            cachedProfile = { ...cachedProfile, trialUsed: true };
            saveCachedProfile(cachedProfile, activeStorage);
            notifyListeners();
          }
          return { ok: false, error: 'O teste grátis já foi usado nesta conta.' };
        }
        if (reason.includes('already_pro'))
          return { ok: false, error: 'Sua conta já tem o Pro ativo.' };
        return {
          ok: false,
          error: 'Não foi possível ativar o teste agora. Tente de novo em instantes.',
        };
      }
      if (cachedProfile) {
        cachedProfile = {
          ...cachedProfile,
          planTier: data.planTier || 'pro',
          subscriptionStatus: data.subscriptionStatus || 'trialing',
          subscriptionPeriodEnd: data.subscriptionPeriodEnd || null,
          trialUsed: true,
          cachedAt: new Date().toISOString(),
        };
        saveCachedProfile(cachedProfile, activeStorage);
        notifyListeners();
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'Sem conexão. Tente de novo em instantes.' };
    }
  }

  /** Portabilidade (LGPD art. 18, V): o que o banco guarda sobre o titular. */
  async function exportAccountData(): Promise<{
    ok: boolean;
    data?: Record<string, unknown>;
    error?: string;
  }> {
    const token = await getClerkToken();
    if (!baseUrl || !token)
      return { ok: false, error: 'Entre na sua conta para baixar os dados da nuvem.' };
    try {
      const response = await fetchImpl(`${baseUrl}/functions/v1/account-export`, {
        method: 'POST',
        headers: buildSupabaseHeaders(token),
        body: '{}',
      });
      const data = (await response.json().catch(() => ({}))) as Record<string, unknown> & {
        error?: string;
      };
      if (response.ok) return { ok: true, data };
      return { ok: false, error: data.error || 'Não foi possível reunir seus dados agora.' };
    } catch {
      return { ok: false, error: 'Sem conexão. Tente de novo em instantes.' };
    }
  }

  /** Exclusão da conta (LGPD art. 18, VI): apaga perfil, dados na nuvem e o usuário no Clerk. */
  async function deleteAccount(): Promise<{ ok: boolean; error?: string }> {
    const token = await getClerkToken();
    if (!baseUrl || !token) return { ok: false, error: 'Entre na sua conta para excluí-la.' };
    try {
      const response = await fetchImpl(`${baseUrl}/functions/v1/account-delete`, {
        method: 'POST',
        headers: buildSupabaseHeaders(token),
        body: JSON.stringify({ confirm: true }),
      });
      if (response.ok) return { ok: true };
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      return { ok: false, error: data.error || 'Não foi possível excluir a conta agora.' };
    } catch {
      return { ok: false, error: 'Sem conexão. Tente de novo em instantes.' };
    }
  }

  /** Reembolso em 7 dias (CDC art. 49): registra o pedido; o estorno sai pelo painel da AbacatePay. */
  async function requestRefund(
    reasonCode?: CancelReasonCode
  ): Promise<{ ok: boolean; error?: string }> {
    const token = await getClerkToken();
    if (!baseUrl || !token)
      return { ok: false, error: 'Entre na sua conta para pedir o reembolso.' };
    try {
      const response = await fetchImpl(`${baseUrl}/functions/v1/refund-request`, {
        method: 'POST',
        headers: buildSupabaseHeaders(token),
        body: JSON.stringify(reasonCode ? { reasonCode } : {}),
      });
      if (response.ok) return { ok: true };
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      return { ok: false, error: data.error || 'Não foi possível registrar o pedido agora.' };
    } catch {
      return { ok: false, error: 'Sem conexão. Tente de novo em instantes.' };
    }
  }

  /** Autoatendimento de cartão recorrente: cancela ou pausa renovação automática sem perder dias pagos. */
  async function manageSubscription(
    action: 'cancel_auto_renew' | 'pause_auto_renew',
    reasonCode?: CancelReasonCode
  ): Promise<{ ok: boolean; error?: string }> {
    const token = await getClerkToken();
    if (!baseUrl || !token) {
      return { ok: false, error: 'Entre na sua conta para gerenciar a renovação.' };
    }
    try {
      const response = await fetchImpl(`${baseUrl}/functions/v1/subscription-manage`, {
        method: 'POST',
        headers: buildSupabaseHeaders(token),
        body: JSON.stringify({ action, ...(reasonCode ? { reasonCode } : {}) }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        autoRenew?: boolean;
        cancelAtPeriodEnd?: boolean;
        subscriptionPausedUntil?: string | null;
        error?: string;
      };
      if (!response.ok) {
        return { ok: false, error: data.error || 'Não foi possível atualizar a renovação agora.' };
      }
      if (cachedProfile) {
        cachedProfile = {
          ...cachedProfile,
          autoRenew: Boolean(data.autoRenew),
          cancelAtPeriodEnd: Boolean(data.cancelAtPeriodEnd ?? true),
          subscriptionPausedUntil: data.subscriptionPausedUntil ?? null,
          cachedAt: new Date().toISOString(),
        };
        saveCachedProfile(cachedProfile, activeStorage);
        notifyListeners();
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'Sem conexão. Tente de novo em instantes.' };
    }
  }

  /** Resgata cupom pessoal de 20% de desconto na assinatura conforme o motivo informado no cancelamento. */
  async function claimRetentionDiscount(
    reasonCode?: CancelReasonCode
  ): Promise<{ ok: boolean; couponCode?: string; discountPercent?: number; error?: string }> {
    const token = await getClerkToken();
    if (!baseUrl || !token) {
      return { ok: false, error: 'Entre na sua conta para ativar o desconto.' };
    }
    try {
      const response = await fetchImpl(`${baseUrl}/functions/v1/subscription-manage`, {
        method: 'POST',
        headers: buildSupabaseHeaders(token),
        body: JSON.stringify({
          action: 'claim_retention_discount',
          ...(reasonCode ? { reasonCode } : {}),
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        couponCode?: string;
        discountPercent?: number;
        error?: string;
      };
      if (!response.ok || !data.couponCode) {
        return { ok: false, error: data.error || 'Não foi possível gerar o desconto agora.' };
      }
      return {
        ok: true,
        couponCode: data.couponCode,
        discountPercent: data.discountPercent ?? 20,
      };
    } catch {
      return { ok: false, error: 'Sem conexão. Tente de novo em instantes.' };
    }
  }

  /** Valida um código de cupom antes do checkout sem alterar estado. */
  async function validateCoupon(code: string, cycle: BillingCycle): Promise<CouponPreviewResult> {
    const endpoint =
      config.checkoutEndpoint || (baseUrl ? `${baseUrl}/functions/v1/abacatepay-checkout` : '');
    const token = (await getClerkToken()) || currentSession?.accessToken;
    if (!endpoint || !token) {
      return { valid: false, error: 'Entre na sua conta para validar um cupom.' };
    }
    try {
      const url = `${endpoint}?validateCoupon=${encodeURIComponent(code.trim())}&planId=${encodeURIComponent(planIdForCycle(cycle))}`;
      const response = await fetchImpl(url, {
        method: 'GET',
        headers: buildSupabaseHeaders(token),
      });
      const data = (await response.json().catch(() => ({}))) as CouponPreviewResult;
      if (!response.ok) {
        return { valid: false, error: data.error || 'Não foi possível validar o cupom.' };
      }
      return data;
    } catch {
      return { valid: false, error: 'Sem conexão. Tente de novo em instantes.' };
    }
  }

  /** Lista links de acompanhamento com mentor ainda ativos do estudante. */
  async function listMentorLinks(): Promise<MentorLinkItem[]> {
    const token = await getClerkToken();
    if (!baseUrl || !token) return [];
    try {
      const response = await fetchImpl(`${baseUrl}/functions/v1/mentor-snapshot?mine=1`, {
        method: 'GET',
        headers: buildSupabaseHeaders(token),
      });
      if (!response.ok) return [];
      const data = (await response.json().catch(() => ({}))) as {
        links?: Array<Record<string, unknown>>;
      };
      return (data.links || []).map(row => ({
        id: String(row.id || ''),
        label: String(row.label || 'Acompanhamento semanal'),
        createdAt: String(row.created_at || row.createdAt || ''),
        expiresAt: String(row.expires_at || row.expiresAt || ''),
        viewCount: Number(row.view_count ?? row.viewCount ?? 0),
        lastViewedAt: (row.last_viewed_at ?? row.lastViewedAt ?? null) as string | null,
        generatedAt: (row.generated_at ?? row.generatedAt ?? null) as string | null,
        mentorNote: (row.mentor_note ?? null) as string | null,
        mentorNoteAt: (row.mentor_note_at ?? null) as string | null,
        mentorNoteHistory: Array.isArray(row.note_history)
          ? (row.note_history as Array<Record<string, unknown>>).flatMap(item =>
              typeof item?.note === 'string' && typeof item?.at === 'string'
                ? [{ note: item.note, at: item.at }]
                : []
            )
          : [],
      }));
    } catch {
      return [];
    }
  }

  /** Cria novo link somente-leitura para compartilhamento com mentor/professor. */
  async function createMentorLink(
    snapshot: SanitizedMentorSnapshot,
    label?: string
  ): Promise<{ ok: boolean; shareUrl?: string; link?: MentorLinkItem; error?: string }> {
    const token = await getClerkToken();
    if (!baseUrl || !token) {
      return { ok: false, error: 'Entre na sua conta para gerar o link.' };
    }
    try {
      const response = await fetchImpl(`${baseUrl}/functions/v1/mentor-snapshot`, {
        method: 'POST',
        headers: buildSupabaseHeaders(token),
        body: JSON.stringify({ action: 'create', snapshot, ...(label ? { label } : {}) }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        id?: string;
        label?: string;
        createdAt?: string;
        expiresAt?: string;
        shareUrl?: string;
        error?: string;
      };
      if (!response.ok || !data.shareUrl || !data.id) {
        return { ok: false, error: data.error || 'Não foi possível gerar o link agora.' };
      }
      return {
        ok: true,
        shareUrl: data.shareUrl,
        link: {
          id: data.id,
          label: data.label || label || 'Acompanhamento semanal',
          createdAt: data.createdAt || new Date().toISOString(),
          expiresAt: data.expiresAt || '',
          viewCount: 0,
          lastViewedAt: null,
          generatedAt: snapshot.generatedAtIso,
        },
      };
    } catch {
      return { ok: false, error: 'Sem conexão. Tente de novo em instantes.' };
    }
  }

  /** Revoga imediatamente um link de acompanhamento com mentor. */
  async function revokeMentorLink(linkId: string): Promise<{ ok: boolean; error?: string }> {
    const token = await getClerkToken();
    if (!baseUrl || !token) {
      return { ok: false, error: 'Entre na sua conta para revogar o link.' };
    }
    try {
      const response = await fetchImpl(`${baseUrl}/functions/v1/mentor-snapshot`, {
        method: 'POST',
        headers: buildSupabaseHeaders(token),
        body: JSON.stringify({ action: 'revoke', linkId }),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        return { ok: false, error: data.error || 'Não foi possível revogar o link.' };
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'Sem conexão. Tente de novo em instantes.' };
    }
  }

  /** Troca o resumo dos links ativos pelo atual. Devolve quantos links foram atualizados (null em falha). */
  async function refreshMentorLinks(snapshot: SanitizedMentorSnapshot): Promise<number | null> {
    const token = await getClerkToken();
    if (!baseUrl || !token) return null;
    try {
      const response = await fetchImpl(`${baseUrl}/functions/v1/mentor-snapshot`, {
        method: 'POST',
        headers: buildSupabaseHeaders(token),
        body: JSON.stringify({ action: 'refresh', snapshot }),
      });
      if (!response.ok) return null;
      const data = (await response.json().catch(() => ({}))) as { updated?: number };
      return Number(data.updated ?? 0);
    } catch {
      return null;
    }
  }

  return Object.freeze({
    initializeClerk,
    joinProWaitlist,
    saveWeeklyDigest,
    saveEngagementEmails,
    saveStudySnapshot,
    saveDailyReviews,
    sendAccountEmail,
    startProTrial,
    deleteAccount,
    exportAccountData,
    requestRefund,
    manageSubscription,
    claimRetentionDiscount,
    validateCoupon,
    listMentorLinks,
    createMentorLink,
    revokeMentorLink,
    refreshMentorLinks,
    isClerkLoaded,
    getClerkToken,
    openClerkSignIn,
    openClerkSignUp,
    openClerkUserProfile,
    clerkSignOut,
    getCachedProfile: () => (cachedProfile ? { ...cachedProfile } : null),
    setCachedProfile: (profile: CachedUserProfile | null) => {
      cachedProfile = profile ? { ...profile } : null;
      if (profile) {
        saveCachedProfile(profile, activeStorage);
      } else {
        clearCachedProfile(activeStorage);
      }
      notifyListeners();
    },
    onAuthStateChanged: (listener: (profile: CachedUserProfile | null) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    requestMagicLink,
    getGoogleOAuthUrl,
    fetchSubscriptionProfile,
    refreshSession,
    createAbacatePayCheckout,
    getSession: () => (currentSession ? { ...currentSession } : null),
    setSession: (session: SaaSUserSession | null) => {
      currentSession = session ? { ...session } : null;
    },
  });
}
