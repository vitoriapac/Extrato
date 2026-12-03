import { useEffect, useMemo, useState } from 'preact/hooks';
import {
  createSaaSAuthService,
  type CachedUserProfile,
} from '../../auth/saas-auth-service.js';
import { SAAS_PUBLIC_CONFIG } from '../../config/saas-public-config.js';
import type { BillingCycle, PaymentMethod } from '../../domain/billing/entitlements.js';
import { AuthAccountModal } from './AuthAccountModal.js';
import { ClerkUserAvatarButton } from './ClerkUserAvatarButton.js';
import { PaywallModal } from './PaywallModal.js';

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
  const [checkoutSubmitting, setCheckoutSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = authService.onAuthStateChanged(next => {
      setProfile(next);
    });
    if (SAAS_PUBLIC_CONFIG.clerkPublishableKey) {
      void authService.initializeClerk();
    }

    const onOpenPaywall = () => {
      setCheckoutError(null);
      setPaywallOpen(true);
    };
    const onOpenAccount = () => {
      setAccountOpen(true);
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

  async function handleSelectCheckout(
    cycle: BillingCycle,
    paymentMethod: PaymentMethod = 'pix',
    installments = 1
  ) {
    setCheckoutError(null);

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

  async function handleLogout() {
    authService.setSession(null);
    authService.setCachedProfile(null);
    if (authService.isClerkLoaded()) {
      await authService.clerkSignOut();
    }
    setAccountOpen(false);
  }

  return (
    <>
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
          setCheckoutError(null);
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
          setPaywallOpen(true);
        }}
        onLogout={() => void handleLogout()}
      />

      <PaywallModal
        open={paywallOpen}
        onClose={() => setPaywallOpen(false)}
        onSelectCheckout={(cycle, method, installments) =>
          void handleSelectCheckout(cycle, method, installments)
        }
        isSubmitting={checkoutSubmitting}
        errorMessage={checkoutError}
      />
    </>
  );
}
