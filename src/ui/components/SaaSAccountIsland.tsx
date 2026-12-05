import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { getWeeklyShareCardData } from '../../application/analytics/get-weekly-share-card.js';
import {
  getWeeklyDigestOptIn,
  setWeeklyDigestOptIn,
} from '../../application/notifications/weekly-digest-preference.js';
import {
  createSaaSAuthService,
  type CachedUserProfile,
} from '../../auth/saas-auth-service.js';
import type { TelemetryEventName } from '../../application/telemetry/posthog-client.js';
import { setTelemetryTokenProvider } from '../../application/telemetry/telemetry-auth.js';
import { SAAS_PUBLIC_CONFIG } from '../../config/saas-public-config.js';
import type { WeeklyShareCardData, WeeklyShareSessionInput } from '../../domain/analytics/weekly-share-card.js';
import { resolveEntitlements, type BillingCycle, type PaymentMethod } from '../../domain/billing/entitlements.js';
import { createCloudSaaSProvider, type SyncStatus } from '../../storage/cloud-saas-provider.js';
import { AuthAccountModal } from './AuthAccountModal.js';
import { ClerkUserAvatarButton } from './ClerkUserAvatarButton.js';
import { CloudSyncBadge } from './CloudSyncBadge.js';
import { CLOUD_PROVIDER_EVENT, CLOUD_SYNC_NOW_EVENT } from '../../bootstrap/wire-cloud-saas-sync.js';
import { PaywallModal, type PixCheckoutData } from './PaywallModal.js';
import { TelemetryConsentBanner } from './TelemetryConsentBanner.js';
import { WeeklyShareCardModal } from './WeeklyShareCardModal.js';

const PRO_WAITLIST_KEY = 'extrato_pro_waitlist_email_v1';

function track(event: TelemetryEventName, properties: Record<string, unknown> = {}) {
  document.dispatchEvent(new CustomEvent('extrato:telemetry', { detail: { event, properties } }));
}

function weeklyDigestSummary(displayName?: string | null) {
  const card = getWeeklyShareCardData({ displayName });
  return {
    periodLabel: card.periodLabel,
    totalMinutes: card.totalMinutes,
    questionsTotal: card.questionsTotal,
    questionsCorrect: card.questionsCorrect,
    sessionsCount: card.sessionsCount,
    activeDaysCount: card.activeDaysCount,
  };
}

/**
 * Ilha reativa do cabeçalho para autenticação SaaS, perfil e cadastro/upgrade para o plano Pro.
 */
export function SaaSAccountIsland() {
  const authService = useMemo(
    () =>
      createSaaSAuthService({
        config: {
          supabaseUrl: SAAS_PUBLIC_CONFIG.supabaseUrl || '',
          supabaseAnonKey: SAAS_PUBLIC_CONFIG.supabaseAnonKey || '',
          clerkPublishableKey: SAAS_PUBLIC_CONFIG.clerkPublishableKey,
          checkoutEndpoint: SAAS_PUBLIC_CONFIG.supabaseUrl
            ? `${SAAS_PUBLIC_CONFIG.supabaseUrl.replace(/\/+$/, '')}/functions/v1/abacatepay-checkout`
            : undefined,
        },
      }),
    []
  );

  const [profile, setProfile] = useState<CachedUserProfile | null>(() =>
    authService.getCachedProfile()
  );
  const [accountOpen, setAccountOpen] = useState(false);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [paywallFeatureTitle, setPaywallFeatureTitle] = useState<string | undefined>(undefined);
  const [paywallFeatureDescription, setPaywallFeatureDescription] = useState<string | undefined>(
    undefined
  );
  const [checkoutSubmitting, setCheckoutSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [pixCheckoutData, setPixCheckoutData] = useState<PixCheckoutData | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [weeklyDigestOptIn, setWeeklyDigestOptInState] = useState<boolean>(() =>
    getWeeklyDigestOptIn()
  );
  const [shareCardOpen, setShareCardOpen] = useState(false);
  const [shareCardData, setShareCardData] = useState<WeeklyShareCardData>(() =>
    getWeeklyShareCardData({ displayName: authService.getCachedProfile()?.displayName })
  );
  const [clerkStatus, setClerkStatus] = useState<'idle' | 'loading' | 'ready' | 'failed'>('idle');
  const displayNameRef = useRef<string | undefined>(profile?.displayName);
  displayNameRef.current = profile?.displayName;

  const [sessionReady, setSessionReady] = useState(false);
  const hasPaidPlan =
    (profile?.planTier === 'pro' || profile?.planTier === 'mentor') &&
    (profile?.subscriptionStatus === 'active' || profile?.subscriptionStatus === 'trialing');

  // Com o Clerk pronto e um usuário logado: token + perfil do servidor (cria o perfil no 1º acesso).
  // Na volta do checkout o webhook pode chegar depois do redirect: tenta de novo até o Pro aparecer.
  useEffect(() => {
    if (clerkStatus !== 'ready' || !profile?.userId) {
      setSessionReady(false);
      return;
    }
    let cancelled = false;
    const backFromCheckout =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('checkout') === 'success';
    void (async () => {
      for (let attempt = 0; attempt < (backFromCheckout ? 6 : 1); attempt++) {
        if (attempt > 0) await new Promise(resolve => setTimeout(resolve, 5000));
        if (cancelled) return;
        const session = await authService.refreshSession();
        if (cancelled) return;
        setSessionReady(Boolean(session));
        if (!backFromCheckout || session?.profile.planTier === 'pro') return;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authService, clerkStatus, profile?.userId]);

  useEffect(() => {
    setTelemetryTokenProvider(() => authService.getClerkToken());
    return () => setTelemetryTokenProvider(null);
  }, [authService]);

  // Com opt-in, atualiza no servidor os totais da semana (uma vez por abertura logada).
  useEffect(() => {
    if (!sessionReady || !profile?.userId || !weeklyDigestOptIn) return;
    void authService.saveWeeklyDigest(true, weeklyDigestSummary(profile.displayName));
  }, [authService, sessionReady, profile?.userId]);

  const cloudProvider = useMemo(() => {
    const baseUrl = SAAS_PUBLIC_CONFIG.supabaseUrl?.replace(/\/+$/, '');
    if (!baseUrl || !profile?.userId || !sessionReady || !hasPaidPlan) return null;
    return createCloudSaaSProvider({
      config: {
        apiUrl: `${baseUrl}/functions/v1/state-sync`,
        getAuthToken: () => authService.getClerkToken(),
      },
    });
  }, [authService, profile?.userId, sessionReady, hasPaidPlan]);

  useEffect(() => {
    if (!cloudProvider) {
      setSyncStatus('idle');
      return;
    }
    const unsubscribeSync = cloudProvider.onSyncStatusChanged(event => {
      setSyncStatus(event.status);
      if (event.lastSyncedAt !== undefined) setLastSyncedAt(event.lastSyncedAt);
      setSyncError(event.error ?? null);
    });
    document.dispatchEvent(new CustomEvent(CLOUD_PROVIDER_EVENT, { detail: { provider: cloudProvider } }));
    return () => {
      unsubscribeSync();
      document.dispatchEvent(new CustomEvent(CLOUD_PROVIDER_EVENT, { detail: { provider: null } }));
    };
  }, [cloudProvider]);

  useEffect(() => {
    const unsubscribe = authService.onAuthStateChanged(next => {
      setProfile(next);
    });
    if (SAAS_PUBLIC_CONFIG.clerkPublishableKey) {
      setClerkStatus('loading');
      void authService.initializeClerk().then(ok => {
        setClerkStatus(ok ? 'ready' : 'failed');
      });
    }

    const onOpenPaywall = (event: Event) => {
      const detail = (
        event as CustomEvent<{ featureTitle?: string; featureDescription?: string }>
      ).detail;
      setPaywallFeatureTitle(detail?.featureTitle);
      setPaywallFeatureDescription(detail?.featureDescription);
      setCheckoutError(null);
      setPixCheckoutData(null);
      setPaywallOpen(true);
    };
    const onOpenAccount = () => {
      if (!authService.getCachedProfile()?.userId && authService.isClerkLoaded()) {
        void authService.openClerkSignIn();
      } else {
        setAccountOpen(true);
      }
    };

    document.addEventListener('extrato:open-paywall', onOpenPaywall);
    document.addEventListener('extrato:open-account', onOpenAccount);

    if (
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('upgrade') === 'pro'
    ) {
      setPaywallOpen(true);
    }

    return () => {
      unsubscribe();
      document.removeEventListener('extrato:open-paywall', onOpenPaywall);
      document.removeEventListener('extrato:open-account', onOpenAccount);
    };
  }, [authService]);

  useEffect(() => {
    const onOpenShareCard = (event: Event) => {
      const detail = (
        event as CustomEvent<{ sessions?: ReadonlyArray<WeeklyShareSessionInput> }>
      ).detail;
      setShareCardData(
        getWeeklyShareCardData({
          displayName: displayNameRef.current,
          sessionsOverride: detail?.sessions,
        })
      );
      setShareCardOpen(true);
    };
    document.addEventListener('extrato:open-share-card', onOpenShareCard);
    return () => {
      document.removeEventListener('extrato:open-share-card', onOpenShareCard);
    };
  }, []);

  async function handleSelectCheckout(
    cycle: BillingCycle,
    paymentMethod: PaymentMethod = 'pix',
    installments = 1
  ) {
    setCheckoutError(null);
    setPixCheckoutData(null);

    if (!profile?.email) {
      setPaywallOpen(false);
      setAccountOpen(true);
      return;
    }

    document.dispatchEvent(
      new CustomEvent('extrato:telemetry', {
        detail: {
          event: 'pro_checkout_started',
          properties: { cycle, paymentMethod, installments, featureKey: 'pro_checkout' },
        },
      })
    );

    setCheckoutSubmitting(true);
    try {
      const result = await authService.createAbacatePayCheckout({
        cycle,
        paymentMethod,
        installments,
      });

      if (result.success && (result.pixCopyPaste || result.pixQrCodeBase64)) {
        setPixCheckoutData({
          pixCopyPaste: result.pixCopyPaste,
          pixQrCodeBase64: result.pixQrCodeBase64,
          checkoutUrl: result.checkoutUrl,
        });
        return;
      }

      if (result.success && result.checkoutUrl) {
        window.location.assign(result.checkoutUrl);
        return;
      }

      setCheckoutError(
        result.error ||
          'Checkout temporariamente indisponível enquanto concluímos a ativação do provedor de pagamentos.'
      );
    } finally {
      setCheckoutSubmitting(false);
    }
  }

  async function handleStartTrial(): Promise<{ ok: boolean; error?: string }> {
    if (!profile?.userId) {
      setPaywallOpen(false);
      setAccountOpen(true);
      return { ok: false };
    }
    const result = await authService.startProTrial();
    if (result.ok) {
      track('pro_trial_started', { featureKey: 'pro_trial' });
      setPaywallOpen(false);
    }
    return result;
  }

  async function handleJoinWaitlist(email: string): Promise<{ ok: boolean; error?: string }> {
    if (!email || !email.includes('@')) {
      return { ok: false, error: 'Informe um e-mail válido.' };
    }
    const saved = await authService.joinProWaitlist(email.trim());
    if (!saved) {
      return { ok: false, error: 'Não foi possível registrar agora. Tente de novo em instantes.' };
    }
    try {
      window.localStorage?.setItem(PRO_WAITLIST_KEY, email.trim());
    } catch {
      // Ignora falhas de storage
    }
    track('pro_waitlist_joined', { featureKey: 'pro_waitlist' });
    return { ok: true };
  }

  async function handleLogout() {
    authService.setSession(null);
    authService.setCachedProfile(null);
    if (authService.isClerkLoaded()) {
      await authService.clerkSignOut();
    }
    setAccountOpen(false);
  }

  async function handleDeleteAccount(): Promise<{ ok: boolean; error?: string }> {
    const result = await authService.deleteAccount();
    if (result.ok) await handleLogout();
    return result;
  }

  function handleSyncNow() {
    if (!cloudProvider) return;
    track('cloud_sync_manual', { featureKey: 'cloud_sync' });
    document.dispatchEvent(new CustomEvent(CLOUD_SYNC_NOW_EVENT));
  }

  async function handleToggleWeeklyDigest(enabled: boolean) {
    setWeeklyDigestOptInState(enabled);
    const saved = await authService.saveWeeklyDigest(
      enabled,
      enabled ? weeklyDigestSummary(profile?.displayName) : null
    );
    if (!saved) {
      // Sem servidor não há envio: volta o interruptor para não prometer o que não sai.
      setWeeklyDigestOptInState(!enabled);
      return;
    }
    setWeeklyDigestOptIn(enabled);
    track('weekly_digest_opt_in_changed', { enabled, featureKey: 'weekly_digest' });
  }

  function handleOpenShareCard() {
    setShareCardData(getWeeklyShareCardData({ displayName: profile?.displayName }));
    setAccountOpen(false);
    setShareCardOpen(true);
    track('weekly_share_card_opened', { featureKey: 'weekly_share_card' });
  }

  function openSignIn() {
    if (clerkStatus === 'ready') {
      void authService.openClerkSignIn();
    } else {
      setAccountOpen(true);
    }
  }

  function retryClerk() {
    setClerkStatus('loading');
    void authService.initializeClerk().then(ok => {
      setClerkStatus(ok ? 'ready' : 'failed');
    });
  }

  return (
    <>
      <div class="flex items-center gap-2">
        {cloudProvider && (
          <CloudSyncBadge
            isCompact
            status={syncStatus}
            lastSyncedAt={lastSyncedAt}
            errorMessage={syncError}
            onSyncNow={handleSyncNow}
          />
        )}
        <ClerkUserAvatarButton
          profile={profile}
          onOpenSignIn={openSignIn}
          onOpenUserProfile={() => {
            if (clerkStatus === 'ready') {
              void authService.openClerkUserProfile();
            } else {
              setAccountOpen(true);
            }
          }}
          onOpenSubscription={() => {
            // Quem já tem Pro (ou teste) vê a própria assinatura, não uma nova oferta.
            if (resolveEntitlements(profile).tier !== 'free') {
              setAccountOpen(true);
              return;
            }
            setPaywallFeatureTitle(undefined);
            setPaywallFeatureDescription(undefined);
            setCheckoutError(null);
            setPixCheckoutData(null);
            setPaywallOpen(true);
          }}
          onOpenAdminPanel={
            profile?.role === 'admin'
              ? () => {
                  window.location.assign('/analytics.html');
                }
              : undefined
          }
          onSignOut={() => void handleLogout()}
        />
      </div>

      <AuthAccountModal
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        userEmail={profile?.email || null}
        displayName={profile?.displayName || null}
        avatarUrl={profile?.avatarUrl || null}
        role={profile?.role || 'user'}
        planTier={resolveEntitlements(profile).tier}
        isTrial={profile?.subscriptionStatus === 'trialing'}
        subscriptionPeriodEnd={profile?.subscriptionPeriodEnd || null}
        paymentMethod={profile?.paymentMethod || 'pix'}
        lastSyncedAt={lastSyncedAt}
        weeklyDigestOptIn={weeklyDigestOptIn}
        onToggleWeeklyDigest={handleToggleWeeklyDigest}
        onOpenShareCard={handleOpenShareCard}
        onSyncNow={handleSyncNow}
        showMagicLink={false}
        clerkStatus={clerkStatus}
        onRetryClerk={retryClerk}
        onRequestMagicLink={email => authService.requestMagicLink(email)}
        onClerkSignIn={
          clerkStatus === 'ready'
            ? () => {
                setAccountOpen(false);
                void authService.openClerkSignIn();
              }
            : undefined
        }
        onOpenUserProfile={
          clerkStatus === 'ready' ? () => void authService.openClerkUserProfile() : undefined
        }
        onOpenAdminPanel={
          profile?.role === 'admin'
            ? () => {
                window.location.assign('/analytics.html');
              }
            : undefined
        }
        onOpenUpgrade={() => {
          setAccountOpen(false);
          setCheckoutError(null);
          setPixCheckoutData(null);
          setPaywallOpen(true);
        }}
        onLogout={() => void handleLogout()}
        onDeleteAccount={handleDeleteAccount}
        onRequestRefund={() => authService.requestRefund()}
      />

      <PaywallModal
        open={paywallOpen}
        onClose={() => setPaywallOpen(false)}
        featureTitle={paywallFeatureTitle}
        featureDescription={paywallFeatureDescription}
        onSelectCheckout={(cycle, method, installments) =>
          void handleSelectCheckout(cycle, method, installments)
        }
        isSubmitting={checkoutSubmitting}
        errorMessage={checkoutError}
        pixCheckoutData={pixCheckoutData}
        defaultEmail={profile?.email || ''}
        onJoinWaitlist={handleJoinWaitlist}
        onStartTrial={!profile?.trialUsed && !hasPaidPlan ? handleStartTrial : undefined}
      />

      <TelemetryConsentBanner />

      <WeeklyShareCardModal
        open={shareCardOpen}
        onClose={() => setShareCardOpen(false)}
        data={shareCardData}
      />
    </>
  );
}
