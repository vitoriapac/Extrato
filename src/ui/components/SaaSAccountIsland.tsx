import { useEffect, useMemo, useState } from 'preact/hooks';
import { getWeeklyShareCardData } from '../../application/analytics/get-weekly-share-card.js';
import {
  getWeeklyDigestOptIn,
  setWeeklyDigestOptIn,
} from '../../application/notifications/weekly-digest-preference.js';
import {
  createSaaSAuthService,
  type CachedUserProfile,
} from '../../auth/saas-auth-service.js';
import { SAAS_PUBLIC_CONFIG } from '../../config/saas-public-config.js';
import type { WeeklyShareCardData, WeeklyShareSessionInput } from '../../domain/analytics/weekly-share-card.js';
import type { BillingCycle, PaymentMethod } from '../../domain/billing/entitlements.js';
import { createCloudSaaSProvider, type SyncStatus } from '../../storage/cloud-saas-provider.js';
import { AuthAccountModal } from './AuthAccountModal.js';
import { ClerkUserAvatarButton } from './ClerkUserAvatarButton.js';
import { CloudSyncBadge } from './CloudSyncBadge.js';
import { PaywallModal, type PixCheckoutData } from './PaywallModal.js';
import { TelemetryConsentBanner } from './TelemetryConsentBanner.js';
import { WeeklyShareCardModal } from './WeeklyShareCardModal.js';

const PRO_WAITLIST_KEY = 'extrato_pro_waitlist_email_v1';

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

  const cloudProvider = useMemo(() => {
    const baseUrl = SAAS_PUBLIC_CONFIG.supabaseUrl?.replace(/\/+$/, '');
    if (!baseUrl || !profile?.userId) return null;
    const session = authService.getSession();
    return createCloudSaaSProvider({
      config: {
        apiUrl: `${baseUrl}/functions/v1/state-sync`,
        authToken: session?.accessToken || '',
      },
    });
  }, [authService, profile?.userId]);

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
    void cloudProvider.healthCheck();
    return () => {
      unsubscribeSync();
    };
  }, [cloudProvider]);

  useEffect(() => {
    const unsubscribe = authService.onAuthStateChanged(next => {
      setProfile(next);
    });
    if (SAAS_PUBLIC_CONFIG.clerkPublishableKey) {
      void authService.initializeClerk();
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
      setAccountOpen(true);
    };
    const onOpenShareCard = (event: Event) => {
      const detail = (
        event as CustomEvent<{ sessions?: ReadonlyArray<WeeklyShareSessionInput> }>
      ).detail;
      setShareCardData(
        getWeeklyShareCardData({
          displayName: profile?.displayName,
          sessionsOverride: detail?.sessions,
        })
      );
      setShareCardOpen(true);
    };

    document.addEventListener('extrato:open-paywall', onOpenPaywall);
    document.addEventListener('extrato:open-account', onOpenAccount);
    document.addEventListener('extrato:open-share-card', onOpenShareCard);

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
      document.removeEventListener('extrato:open-share-card', onOpenShareCard);
    };
  }, [authService, profile?.displayName]);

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
        customerEmail: profile.email,
        customerName: profile.displayName,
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

  async function handleJoinWaitlist(email: string): Promise<{ ok: boolean; error?: string }> {
    if (!email || !email.includes('@')) {
      return { ok: false, error: 'Informe um e-mail válido.' };
    }
    try {
      window.localStorage?.setItem(PRO_WAITLIST_KEY, email);
    } catch {
      // Ignora falhas de storage
    }
    document.dispatchEvent(
      new CustomEvent('extrato:telemetry', {
        detail: {
          event: 'pro_checkout_started',
          properties: { waitlist: true, featureKey: 'pro_waitlist' },
        },
      })
    );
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

  function handleSyncNow() {
    if (!cloudProvider) return;
    document.dispatchEvent(
      new CustomEvent('extrato:telemetry', { detail: { name: 'cloud_sync_manual' } })
    );
    void cloudProvider.healthCheck();
  }

  function handleToggleWeeklyDigest(enabled: boolean) {
    setWeeklyDigestOptInState(enabled);
    setWeeklyDigestOptIn(enabled);
    document.dispatchEvent(
      new CustomEvent('extrato:telemetry', {
        detail: { name: 'weekly_digest_opt_in_changed', enabled },
      })
    );
  }

  function handleOpenShareCard() {
    setShareCardData(getWeeklyShareCardData({ displayName: profile?.displayName }));
    setAccountOpen(false);
    setShareCardOpen(true);
    document.dispatchEvent(
      new CustomEvent('extrato:telemetry', { detail: { name: 'weekly_share_card_opened' } })
    );
  }

  return (
    <>
      <div class="flex items-center gap-2">
        {profile?.userId && (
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
          onOpenSignIn={() => setAccountOpen(true)}
          onOpenUserProfile={() => {
            if (authService.isClerkLoaded()) {
              void authService.openClerkUserProfile();
            } else {
              setAccountOpen(true);
            }
          }}
          onOpenSubscription={() => {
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
        planTier={profile?.planTier || 'free'}
        subscriptionPeriodEnd={profile?.subscriptionPeriodEnd || null}
        paymentMethod={profile?.paymentMethod || 'pix'}
        lastSyncedAt={lastSyncedAt}
        weeklyDigestOptIn={weeklyDigestOptIn}
        onToggleWeeklyDigest={handleToggleWeeklyDigest}
        onOpenShareCard={handleOpenShareCard}
        onSyncNow={handleSyncNow}
        onRequestMagicLink={email => authService.requestMagicLink(email)}
        onGoogleLogin={() => {
          const url = authService.getGoogleOAuthUrl();
          if (url) window.location.assign(url);
        }}
        onClerkSignIn={
          authService.isClerkLoaded() ? () => void authService.openClerkSignIn() : undefined
        }
        onOpenUserProfile={
          authService.isClerkLoaded() ? () => void authService.openClerkUserProfile() : undefined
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
