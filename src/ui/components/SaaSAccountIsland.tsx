import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  getRetentionDates,
  getWeeklyShareCardData,
} from '../../application/analytics/get-weekly-share-card.js';
import { STORAGE_KEY } from '../../state/schema.js';
import { repositoryReadLocalState } from '../../storage/repository.js';
import {
  getWeeklyDigestOptIn,
  setWeeklyDigestOptIn,
} from '../../application/notifications/weekly-digest-preference.js';
import {
  createSaaSAuthService,
  type CachedUserProfile,
  type MentorLinkItem,
} from '../../auth/saas-auth-service.js';
import {
  getEngagementEmailsOptIn,
  setEngagementEmailsOptIn,
  summarizeAllTimeSessions,
} from '../../application/notifications/engagement-emails.js';
import {
  buildReviewSchedule,
  countDueReviews,
  getDailyReviewsOptIn,
  setDailyReviewsOptIn,
  type ReviewStateSlice,
} from '../../application/notifications/daily-review-reminder.js';
import type { TelemetryEventName } from '../../application/telemetry/posthog-client.js';
import { setTelemetryTokenProvider } from '../../application/telemetry/telemetry-auth.js';
import { SAAS_PUBLIC_CONFIG } from '../../config/saas-public-config.js';
import type {
  WeeklyShareCardData,
  WeeklyShareSessionInput,
} from '../../domain/analytics/weekly-share-card.js';
import { guardEntitlementLimit } from '../../application/billing/paywall-triggers.js';
import { captureReferralCodeFromLocation } from '../../application/billing/referral-storage.js';
import {
  parseBillingCycle,
  resolveEntitlements,
  type BillingCycle,
  type CancelReasonCode,
  type PaymentMethod,
} from '../../domain/billing/entitlements.js';
import { normalizeCouponCode } from '../../domain/billing/coupons.js';
import { resolveSubscriptionBannerState } from '../../domain/billing/subscription-status-banner.js';
import { createClock } from '../../core/clock.js';
import { backupFileName, serializeBackup } from '../../storage/backup-service.js';
import {
  createCloudSaaSProvider,
  getOrCreateDeviceId,
  type InitialMergeChoice,
  type SyncStatus,
} from '../../storage/cloud-saas-provider.js';
import type { AccountMergeConflictModalProps } from './AccountMergeConflictModal.js';
import type { AuthAccountModalProps } from './AuthAccountModal.js';
import { ClerkUserAvatarButton } from './ClerkUserAvatarButton.js';
import { MentorNoteNotice, latestUnseenMentorNote, type MentorNote } from './MentorNoteNotice.js';
import { Button } from '../primitives/button.js';
import { CloudSyncBadge } from './CloudSyncBadge.js';
import {
  CLOUD_PROVIDER_EVENT,
  CLOUD_RESTORE_VERSION_EVENT,
  CLOUD_SYNC_NOW_EVENT,
  readCurrentCloudSummary,
  readCurrentPersistentState,
} from '../../bootstrap/wire-cloud-saas-sync.js';
import type { PaywallModalProps, PixCheckoutData } from './PaywallModal.js';
import type {
  PdfReportPreviewModalProps,
  PdfReportPreviewSummary,
} from './PdfReportPreviewModal.js';
import { SubscriptionStatusBanner } from './SubscriptionStatusBanner.js';
import { TelemetryConsentBanner } from './TelemetryConsentBanner.js';
import type { WeeklyShareCardModalProps } from './WeeklyShareCardModal.js';
import { Icon } from '../primitives/icon.js';

type LazyModal<P> = ((props: P) => preact.JSX.Element | null) | null;

const PRO_WAITLIST_KEY = 'extrato_pro_waitlist_email_v1';
/** Ciclo escolhido antes do login: o paywall reabre nele depois de entrar, sem cobrar sozinho. */
const RESUME_CHECKOUT_KEY = 'extrato_resume_checkout_v1';

function readSession(key: string): string | null {
  try {
    return globalThis.sessionStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function writeSession(key: string, value: string | null) {
  try {
    if (value === null) globalThis.sessionStorage?.removeItem(key);
    else globalThis.sessionStorage?.setItem(key, value);
  } catch {
    // Sem sessionStorage (modo privado restrito): o ciclo só não sobrevive a um recarregamento.
  }
}

/** Tira ?checkout=success&plan=&method= da URL: recarregar não repete a confirmação. */
function clearCheckoutParams() {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams(window.location.search);
  ['checkout', 'plan', 'method'].forEach(key => params.delete(key));
  const query = params.toString();
  window.history.replaceState(
    window.history.state,
    '',
    window.location.pathname + (query ? `?${query}` : '') + window.location.hash
  );
}

const CHECKOUT_RETURN_COPY = {
  confirming: {
    title: 'Confirmando seu pagamento',
    text: 'O PIX costuma confirmar em segundos. Pode continuar estudando enquanto isso.',
  },
  activated: {
    title: 'Pagamento confirmado. Pro ativado',
    text: 'Sua conta já é Pro: a sincronização e os limites maiores estão liberados.',
  },
  pending: {
    title: 'Ainda não recebemos a confirmação',
    text: 'Se você pagou, ela chega em alguns minutos e o Pro ativa sozinho. Se o PIX venceu sem pagamento, gere outro.',
  },
} as const;

export function CheckoutReturnNotice({
  state,
  onClose,
  onRetry,
}: {
  state: keyof typeof CHECKOUT_RETURN_COPY;
  onClose: () => void;
  onRetry: () => void;
}) {
  const copy = CHECKOUT_RETURN_COPY[state];
  const toneClass =
    state === 'activated'
      ? 'border-green/45 bg-surface-card'
      : state === 'pending'
        ? 'border-highlight-strong/50 bg-surface-highlight'
        : 'border-highlight-strong/40 bg-surface-card';

  const iconBoxClass =
    state === 'activated' ? 'bg-green-bg text-green' : 'bg-highlight-bg text-highlight-text';

  const iconName =
    state === 'activated' ? 'circle-check' : state === 'pending' ? 'alert-triangle' : 'loader-2';

  return (
    <div
      role="status"
      aria-live="polite"
      class={`fixed bottom-4 right-4 left-4 sm:left-auto sm:w-96 z-50 p-4 rounded-default border shadow-xl flex flex-col gap-3 text-content-primary ${toneClass}`}
    >
      <div class="flex items-start gap-3">
        <span class={`grid size-8 place-items-center rounded-full shrink-0 ${iconBoxClass}`}>
          <Icon name={iconName} size={16} class={state === 'confirming' ? 'animate-spin' : ''} />
        </span>
        <div class="flex flex-col gap-0.5">
          <strong class="text-sm font-semibold text-content-primary">{copy.title}</strong>
          <span class="text-xs text-content-secondary leading-relaxed">{copy.text}</span>
        </div>
      </div>
      <div class="flex justify-end gap-2">
        {state === 'pending' && (
          <Button variant="cta" size="small" onClick={onRetry} className="rounded px-4">
            Gerar novo PIX
          </Button>
        )}
        {state !== 'confirming' && (
          <Button variant="ghost" size="small" onClick={onClose} className="rounded">
            Fechar
          </Button>
        )}
      </div>
    </div>
  );
}

function initialPaywallCycle(): BillingCycle | undefined {
  const fromUrl =
    typeof window !== 'undefined'
      ? parseBillingCycle(new URLSearchParams(window.location.search).get('ciclo'))
      : undefined;
  return fromUrl ?? parseBillingCycle(readSession(RESUME_CHECKOUT_KEY));
}

function track(event: TelemetryEventName, properties: Record<string, unknown> = {}) {
  document.dispatchEvent(new CustomEvent('extrato:telemetry', { detail: { event, properties } }));
}

function readLiveOrStoredState(): Record<string, unknown> | null {
  const live = typeof document !== 'undefined' ? readCurrentPersistentState(document) : null;
  if (live && typeof live === 'object') {
    return live as unknown as Record<string, unknown>;
  }
  try {
    return JSON.parse(repositoryReadLocalState(STORAGE_KEY) || 'null') as Record<
      string,
      unknown
    > | null;
  } catch {
    return null;
  }
}

function readLocalReviewSlice(): ReviewStateSlice | null {
  return readLiveOrStoredState() as ReviewStateSlice | null;
}

function countLocalDueReviews(todayIso: string): number {
  return countDueReviews(readLocalReviewSlice(), todayIso);
}

/** Agenda de contagens para o lembrete diário (hoje pela data local do aparelho). */
function localReviewSchedule(): Record<string, number> {
  return buildReviewSchedule(readLocalReviewSlice(), getWeeklyShareCardData().periodEnd);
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
    streakDays: card.streakDays,
    dueReviewsCount: countLocalDueReviews(card.periodEnd),
    ...getRetentionDates(),
  };
}

/** Retrato para os e-mails de acompanhamento: só contagens e a data do último estudo. */
// '0' = a conta não tem link de mentor ativo: o app não reenvia o resumo a cada abertura.
const MENTOR_LINKS_MARKER_KEY = 'studytrack.mentorLinksActive';
// Data do último recado do mentor que o aluno marcou como lido.
const MENTOR_NOTE_SEEN_KEY = 'studytrack.mentorNoteSeenAt';
function readMentorLinksMarker(): string | null {
  try {
    return localStorage.getItem(MENTOR_LINKS_MARKER_KEY);
  } catch {
    return null;
  }
}
function writeMentorLinksMarker(value: '0' | '1'): void {
  try {
    localStorage.setItem(MENTOR_LINKS_MARKER_KEY, value);
  } catch {
    // Sem storage, o app só reenvia o resumo na próxima abertura.
  }
}

async function currentMentorSnapshot(displayName?: string | null) {
  const localState: unknown = readLiveOrStoredState() ?? {};
  const { buildSanitizedMentorSnapshot } = await import('../../domain/mentor/mentor-snapshot.js');
  const card = getWeeklyShareCardData({ displayName });
  return buildSanitizedMentorSnapshot(localState, {
    displayName,
    todayIso: card.periodEnd,
    generatedAtIso: new Date().toISOString(),
  });
}

function studySnapshot() {
  const card = getWeeklyShareCardData();
  const parsed = readLiveOrStoredState() as { studySessions?: unknown } | null;
  const sessions: WeeklyShareSessionInput[] = Array.isArray(parsed?.studySessions)
    ? (parsed.studySessions as WeeklyShareSessionInput[])
    : [];
  return {
    ...summarizeAllTimeSessions(sessions),
    streakDays: card.streakDays,
    dueReviewsCount: countLocalDueReviews(card.periodEnd),
    ...getRetentionDates(),
  };
}

const WELCOME_EMAIL_FLAG = 'extrato_welcome_email_v1';

function readLocalSubjectsAndSessionsCount(): { subjectsCount: number; sessionsCount: number } {
  const parsed = readLiveOrStoredState() as {
    subjects?: Array<{ archived?: boolean }>;
    studySessions?: unknown[];
    estudos?: unknown[];
  } | null;
  if (!parsed) return { subjectsCount: 0, sessionsCount: 0 };
  const subjectsCount = Array.isArray(parsed.subjects)
    ? parsed.subjects.filter(s => !s?.archived).length
    : 0;
  const sessionsList = Array.isArray(parsed.studySessions)
    ? parsed.studySessions
    : Array.isArray(parsed.estudos)
      ? parsed.estudos
      : [];
  return { subjectsCount, sessionsCount: sessionsList.length };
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
  // Volta da página de pagamento da AbacatePay: confirmando, Pro ativado ou ainda sem confirmação.
  const [checkoutReturn, setCheckoutReturn] = useState<
    'confirming' | 'activated' | 'pending' | null
  >(null);
  const [paywallFeatureTitle, setPaywallFeatureTitle] = useState<string | undefined>(undefined);
  const [paywallFeatureDescription, setPaywallFeatureDescription] = useState<string | undefined>(
    undefined
  );
  const [checkoutSubmitting, setCheckoutSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [checkoutIntent, setCheckoutIntent] = useState<'subscribe' | 'update_payment_method'>(
    'subscribe'
  );
  const [preferredPaywallMethod, setPreferredPaywallMethod] = useState<PaymentMethod>('pix');
  const [paywallCouponCode, setPaywallCouponCode] = useState<string | null>(() =>
    typeof window !== 'undefined'
      ? normalizeCouponCode(new URLSearchParams(window.location.search).get('cupom'))
      : null
  );
  const [pixCheckoutData, setPixCheckoutData] = useState<PixCheckoutData | null>(null);
  const [mentorLinks, setMentorLinks] = useState<MentorLinkItem[]>([]);
  const [mentorLinksLoading, setMentorLinksLoading] = useState(false);
  const [mentorNote, setMentorNote] = useState<MentorNote | null>(null);
  const [AccountModalComp, setAccountModalComp] = useState<LazyModal<AuthAccountModalProps>>(null);
  const [PaywallModalComp, setPaywallModalComp] = useState<LazyModal<PaywallModalProps>>(null);
  const [ShareModalComp, setShareModalComp] = useState<LazyModal<WeeklyShareCardModalProps>>(null);
  const [PdfModalComp, setPdfModalComp] = useState<LazyModal<PdfReportPreviewModalProps>>(null);
  const [MergeModalComp, setMergeModalComp] =
    useState<LazyModal<AccountMergeConflictModalProps>>(null);
  const [mergeConflict, setMergeConflict] = useState<{
    localUpdatedAt: string | null;
    remoteUpdatedAt: string | null;
  } | null>(null);
  const mergeResolverRef = useRef<((choice: InitialMergeChoice) => void) | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [weeklyDigestOptIn, setWeeklyDigestOptInState] = useState<boolean>(() =>
    getWeeklyDigestOptIn()
  );
  const [engagementEmailsOptIn, setEngagementEmailsOptInState] = useState<boolean>(() =>
    getEngagementEmailsOptIn()
  );
  const [dailyReviewsOptIn, setDailyReviewsOptInState] = useState<boolean>(() =>
    getDailyReviewsOptIn()
  );
  const [shareCardOpen, setShareCardOpen] = useState(false);
  const [shareCardData, setShareCardData] = useState<WeeklyShareCardData>(() =>
    getWeeklyShareCardData({ displayName: authService.getCachedProfile()?.displayName })
  );
  const [pdfPreviewOpen, setPdfPreviewOpen] = useState(false);
  const [pdfPreviewSummary, setPdfPreviewSummary] = useState<PdfReportPreviewSummary>(() => {
    const counts = readLocalSubjectsAndSessionsCount();
    return { periodLabel: 'Últimos 30 dias', readinessScore: null, ...counts };
  });
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [clerkStatus, setClerkStatus] = useState<'idle' | 'loading' | 'ready' | 'failed'>('idle');
  const displayNameRef = useRef<string | undefined>(profile?.displayName);
  // Lido uma vez: ?ciclo= da landing ou o ciclo guardado antes do login.
  const initialCycleRef = useRef<BillingCycle | undefined>(initialPaywallCycle());
  displayNameRef.current = profile?.displayName;

  const [sessionReady, setSessionReady] = useState(false);
  const entitlements = resolveEntitlements(profile);
  const canCloudSync = entitlements.canCloudSync;
  const statusBanner = resolveSubscriptionBannerState(profile);
  const localCounts = readLocalSubjectsAndSessionsCount();

  // Captura eventual ?ref=CODIGO da URL e persiste no aparelho até o checkout.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    captureReferralCodeFromLocation(window.location.search);
  }, []);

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
    if (backFromCheckout) setCheckoutReturn('confirming');
    void (async () => {
      for (let attempt = 0; attempt < (backFromCheckout ? 6 : 1); attempt++) {
        if (attempt > 0) await new Promise(resolve => setTimeout(resolve, 5000));
        if (cancelled) return;
        const session = await authService.refreshSession();
        if (cancelled) return;
        setSessionReady(Boolean(session));
        if (!backFromCheckout) return;
        // shortcut: quem já era Pro (renovação) vê "ativado" na hora; comparar o vencimento se isso confundir.
        if (
          (session?.profile.planTier === 'pro' || session?.profile.planTier === 'mentor') &&
          resolveEntitlements(session.profile).canCloudSync
        ) {
          setCheckoutReturn('activated');
          clearCheckoutParams();
          return;
        }
      }
      if (backFromCheckout && !cancelled) {
        setCheckoutReturn('pending');
        clearCheckoutParams();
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

  // Lembrete diário: reenvia a agenda ao abrir e ao sair do app (revisões feitas saem da contagem).
  useEffect(() => {
    if (!sessionReady || !profile?.userId || !dailyReviewsOptIn || !canCloudSync) return;
    const push = () => void authService.saveDailyReviews(true, localReviewSchedule());
    push();
    const onHidden = () => {
      if (document.visibilityState === 'hidden') push();
    };
    document.addEventListener('visibilitychange', onHidden);
    return () => document.removeEventListener('visibilitychange', onHidden);
  }, [authService, sessionReady, profile?.userId, dailyReviewsOptIn, canCloudSync]);

  // Boas-vindas na hora do cadastro: uma chamada por conta neste aparelho (o servidor também deduplica).
  useEffect(() => {
    if (!sessionReady || !profile?.userId) return;
    const flagKey = `${WELCOME_EMAIL_FLAG}:${profile.userId}`;
    try {
      if (localStorage.getItem(flagKey)) return;
    } catch {
      return;
    }
    void authService.sendAccountEmail('welcome').then(ok => {
      if (!ok) return;
      try {
        localStorage.setItem(flagKey, '1');
      } catch {
        // Ignora falhas de storage
      }
    });
  }, [authService, sessionReady, profile?.userId]);

  // Primeira sessão concluída: e-mail de parabéns (só a primeira do histórico deste aparelho).
  useEffect(() => {
    if (!sessionReady || !profile?.userId) return;
    const onTelemetry = (event: Event) => {
      const name = (event as CustomEvent<{ event?: string }>).detail?.event;
      if (name !== 'study_session_completed') return;
      if (studySnapshot().sessionsCountAllTime > 1) return;
      void authService.sendAccountEmail('first_session');
    };
    document.addEventListener('extrato:telemetry', onTelemetry);
    return () => document.removeEventListener('extrato:telemetry', onTelemetry);
  }, [authService, sessionReady, profile?.userId]);

  // Retrato de estudo para os e-mails de acompanhamento; o servidor diz se a opção está ligada.
  useEffect(() => {
    if (!sessionReady || !profile?.userId) return;
    void authService.saveStudySnapshot(studySnapshot()).then(serverOptIn => {
      if (serverOptIn === null) return;
      setEngagementEmailsOptIn(serverOptIn);
      setEngagementEmailsOptInState(serverOptIn);
    });
  }, [authService, sessionReady, profile?.userId]);

  const cloudProvider = useMemo(() => {
    const baseUrl = SAAS_PUBLIC_CONFIG.supabaseUrl?.replace(/\/+$/, '');
    if (!baseUrl || !profile?.userId || !sessionReady || !canCloudSync) return null;
    return createCloudSaaSProvider({
      config: {
        apiUrl: `${baseUrl}/functions/v1/state-sync`,
        getAuthToken: () => authService.getClerkToken(),
        accountId: profile?.userId || undefined,
        deviceId: getOrCreateDeviceId(
          typeof localStorage !== 'undefined' ? localStorage : undefined
        ),
        compressPush: true,
      },
    });
  }, [authService, profile?.userId, sessionReady, canCloudSync]);

  useEffect(() => {
    if (!cloudProvider) {
      setSyncStatus('idle');
      return;
    }
    cloudProvider.setInitialMergeConfirmer?.(info => {
      return new Promise<InitialMergeChoice>(resolve => {
        mergeResolverRef.current?.('cancel');
        mergeResolverRef.current = resolve;
        setMergeConflict({
          localUpdatedAt: info.localUpdatedAt,
          remoteUpdatedAt: info.remoteUpdatedAt,
        });
        void import('./AccountMergeConflictModal.js').then(m =>
          setMergeModalComp(() => m.AccountMergeConflictModal)
        );
      });
    });
    const unsubscribeSync = cloudProvider.onSyncStatusChanged(event => {
      setSyncStatus(event.status);
      if (event.lastSyncedAt !== undefined) setLastSyncedAt(event.lastSyncedAt);
      setSyncError(event.error ?? null);
    });
    document.dispatchEvent(
      new CustomEvent(CLOUD_PROVIDER_EVENT, { detail: { provider: cloudProvider } })
    );
    return () => {
      cloudProvider.setInitialMergeConfirmer?.(null);
      if (mergeResolverRef.current) {
        const pending = mergeResolverRef.current;
        mergeResolverRef.current = null;
        pending('cancel');
      }
      setMergeConflict(null);
      unsubscribeSync();
      document.dispatchEvent(new CustomEvent(CLOUD_PROVIDER_EVENT, { detail: { provider: null } }));
    };
  }, [cloudProvider]);

  useEffect(() => {
    const unsubscribe = authService.onAuthStateChanged(next => {
      setProfile(next);
      // Voltou do login com um ciclo guardado: reabre o paywall nele (o pagamento continua sendo um clique).
      if (next?.email && parseBillingCycle(readSession(RESUME_CHECKOUT_KEY))) {
        writeSession(RESUME_CHECKOUT_KEY, null);
        setAccountOpen(false);
        setPaywallOpen(true);
      }
    });
    if (SAAS_PUBLIC_CONFIG.clerkPublishableKey) {
      setClerkStatus('loading');
      void authService.initializeClerk().then(ok => {
        setClerkStatus(ok ? 'ready' : 'failed');
      });
    }

    const onOpenPaywall = (event: Event) => {
      const detail = (event as CustomEvent<{ featureTitle?: string; featureDescription?: string }>)
        .detail;
      setPaywallFeatureTitle(detail?.featureTitle);
      setPaywallFeatureDescription(detail?.featureDescription);
      setCheckoutIntent('subscribe');
      setPreferredPaywallMethod('pix');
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
    // Link "desligar avisos" dos e-mails de retenção: abre Minha conta.
    if (
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('conta') === '1'
    ) {
      onOpenAccount();
    }

    return () => {
      unsubscribe();
      document.removeEventListener('extrato:open-paywall', onOpenPaywall);
      document.removeEventListener('extrato:open-account', onOpenAccount);
    };
  }, [authService]);

  useEffect(() => {
    const onOpenShareCard = (event: Event) => {
      const detail = (event as CustomEvent<{ sessions?: ReadonlyArray<WeeklyShareSessionInput> }>)
        .detail;
      setShareCardData(
        getWeeklyShareCardData({
          displayName: displayNameRef.current,
          sessionsOverride: detail?.sessions,
        })
      );
      setShareCardOpen(true);
    };
    document.addEventListener('extrato:open-share-card', onOpenShareCard);
    const onOpenPdfPreview = (event: Event) => {
      const detail = (event as CustomEvent<Partial<PdfReportPreviewSummary>>).detail;
      const counts = readLocalSubjectsAndSessionsCount();
      setPdfPreviewSummary({
        periodLabel: detail?.periodLabel || 'Últimos 30 dias',
        readinessScore: detail?.readinessScore ?? null,
        subjectsCount:
          typeof detail?.subjectsCount === 'number' ? detail.subjectsCount : counts.subjectsCount,
        sessionsCount:
          typeof detail?.sessionsCount === 'number' ? detail.sessionsCount : counts.sessionsCount,
      });
      setPdfPreviewOpen(true);
      track('pdf_preview_opened', { featureKey: 'pdf_export' });
    };
    document.addEventListener('extrato:open-pdf-preview', onOpenPdfPreview);
    return () => {
      document.removeEventListener('extrato:open-share-card', onOpenShareCard);
      document.removeEventListener('extrato:open-pdf-preview', onOpenPdfPreview);
    };
  }, []);

  useEffect(() => {
    if (accountOpen && !AccountModalComp) {
      void import('./AuthAccountModal.js').then(m => setAccountModalComp(() => m.AuthAccountModal));
    }
  }, [accountOpen, AccountModalComp]);

  useEffect(() => {
    if (paywallOpen && !PaywallModalComp) {
      void import('./PaywallModal.js').then(m => setPaywallModalComp(() => m.PaywallModal));
    }
  }, [paywallOpen, PaywallModalComp]);

  useEffect(() => {
    if (shareCardOpen && !ShareModalComp) {
      void import('./WeeklyShareCardModal.js').then(m =>
        setShareModalComp(() => m.WeeklyShareCardModal)
      );
    }
  }, [shareCardOpen, ShareModalComp]);

  useEffect(() => {
    if (pdfPreviewOpen && !PdfModalComp) {
      void import('./PdfReportPreviewModal.js').then(m =>
        setPdfModalComp(() => m.PdfReportPreviewModal)
      );
    }
  }, [pdfPreviewOpen, PdfModalComp]);

  useEffect(() => {
    if (!accountOpen || !sessionReady || !canCloudSync) return;
    let cancelled = false;
    setMentorLinksLoading(true);
    void authService.listMentorLinks().then(list => {
      if (cancelled) return;
      // Link criado em outro aparelho também passa a ser atualizado neste (lista vazia pode ser falha de rede).
      if (list.length > 0) writeMentorLinksMarker('1');
      setMentorLinks(list);
      setMentorLinksLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [accountOpen, sessionReady, canCloudSync, authService]);

  // O mentor vê o resumo de quando o app foi aberto pela última vez, não o do dia em que o link nasceu.
  useEffect(() => {
    if (!sessionReady || !canCloudSync || readMentorLinksMarker() === '0') return;
    void currentMentorSnapshot(profile?.displayName)
      .then(snapshot => authService.refreshMentorLinks(snapshot))
      .then(updated => {
        if (updated != null) writeMentorLinksMarker(updated > 0 ? '1' : '0');
        if (!updated) return null;
        return authService.listMentorLinks();
      })
      .then(list => {
        if (!list) return;
        let seenAt: string | null = null;
        try {
          seenAt = localStorage.getItem(MENTOR_NOTE_SEEN_KEY);
        } catch {
          seenAt = null;
        }
        setMentorNote(latestUnseenMentorNote(list, seenAt));
      });
  }, [authService, sessionReady, canCloudSync, profile?.userId]);

  async function handleSelectCheckout(
    cycle: BillingCycle,
    paymentMethod: PaymentMethod = 'pix',
    installments = 1,
    couponCode?: string | null
  ) {
    setCheckoutError(null);
    setPixCheckoutData(null);

    if (!profile?.email) {
      writeSession(RESUME_CHECKOUT_KEY, cycle);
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
        intent: checkoutIntent,
        ...(couponCode ? { couponCode } : {}),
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

  async function handleClaimRetentionDiscount(reasonCode: CancelReasonCode) {
    track('pro_cancel_reason', { reason: reasonCode, offered: 'retention_20' });
    const res = await authService.claimRetentionDiscount(reasonCode);
    if (res.ok && res.couponCode) {
      setPaywallCouponCode(res.couponCode);
      setAccountOpen(false);
      setCheckoutIntent('subscribe');
      setCheckoutError(null);
      setPixCheckoutData(null);
      setPaywallOpen(true);
    }
    return res;
  }

  async function handleCreateMentorLink(label?: string) {
    const snapshot = await currentMentorSnapshot(profile?.displayName);
    const res = await authService.createMentorLink(snapshot, label);
    if (res.ok && res.link) {
      writeMentorLinksMarker('1');
      setMentorLinks(prev => [res.link!, ...prev]);
      track('mentor_link_created', { featureKey: 'mentor_share' });
    }
    return res;
  }

  async function handleRevokeMentorLink(linkId: string) {
    const res = await authService.revokeMentorLink(linkId);
    if (res.ok) {
      setMentorLinks(prev => prev.filter(item => item.id !== linkId));
      track('mentor_link_revoked', { featureKey: 'mentor_share' });
    }
    return res;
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

  async function handleExportData(): Promise<{ ok: boolean; error?: string }> {
    const cloud = await authService.exportAccountData();
    if (!cloud.ok) return cloud;
    const localState: unknown = readLiveOrStoredState();
    const payload = { app: 'Extrato de Estudos', format: 1, localState, cloud: cloud.data };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `extrato-meus-dados-${createClock().today()}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { ok: true };
  }

  function resolveInitialMerge(choice: InitialMergeChoice) {
    const resolver = mergeResolverRef.current;
    mergeResolverRef.current = null;
    setMergeConflict(null);
    resolver?.(choice);
  }

  function handleDownloadLocalConflictBackup() {
    const localState = readLiveOrStoredState();
    if (!localState) return;
    const content = serializeBackup(localState);
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = backupFileName(createClock().today());
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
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

  async function handleToggleDailyReviews(enabled: boolean) {
    setDailyReviewsOptInState(enabled);
    const saved = await authService.saveDailyReviews(
      enabled,
      enabled ? localReviewSchedule() : null
    );
    if (!saved) {
      setDailyReviewsOptInState(!enabled);
      return;
    }
    setDailyReviewsOptIn(enabled);
  }

  async function handleToggleEngagementEmails(enabled: boolean) {
    setEngagementEmailsOptInState(enabled);
    const saved = await authService.saveEngagementEmails(enabled);
    if (!saved) {
      setEngagementEmailsOptInState(!enabled);
      return;
    }
    setEngagementEmailsOptIn(enabled);
    if (enabled) void authService.saveStudySnapshot(studySnapshot());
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
        {!bannerDismissed && (
          <SubscriptionStatusBanner
            banner={statusBanner}
            variant="chip"
            onDismiss={() => setBannerDismissed(true)}
            onAction={() => {
              track('trial_banner_cta_clicked', {
                kind: statusBanner?.kind || 'none',
                featureKey: 'pro_banner',
              });
              setCheckoutError(null);
              setPixCheckoutData(null);
              setPaywallOpen(true);
            }}
          />
        )}
        {mentorNote && (
          <MentorNoteNotice
            note={mentorNote}
            onSeen={() => {
              try {
                localStorage.setItem(MENTOR_NOTE_SEEN_KEY, mentorNote.noteAt);
              } catch {
                // Sem armazenamento, o recado volta a aparecer na próxima abertura.
              }
              setMentorNote(null);
            }}
          />
        )}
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

      {AccountModalComp && (
        <AccountModalComp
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
          cardBrand={profile?.cardBrand || null}
          cardLast4={profile?.cardLast4 || null}
          autoRenew={Boolean(profile?.autoRenew)}
          cancelAtPeriodEnd={Boolean(profile?.cancelAtPeriodEnd)}
          subscriptionPausedUntil={profile?.subscriptionPausedUntil || null}
          isInGracePeriod={resolveEntitlements(profile).isInGracePeriod}
          lastSyncedAt={lastSyncedAt}
          weeklyDigestOptIn={weeklyDigestOptIn}
          onToggleWeeklyDigest={handleToggleWeeklyDigest}
          dailyReviewsOptIn={dailyReviewsOptIn}
          onToggleDailyReviews={canCloudSync ? handleToggleDailyReviews : undefined}
          engagementEmailsOptIn={engagementEmailsOptIn}
          onToggleEngagementEmails={handleToggleEngagementEmails}
          onOpenShareCard={handleOpenShareCard}
          statusBanner={statusBanner}
          activeSubjectsCount={localCounts.subjectsCount}
          hasLocalData={localCounts.subjectsCount > 0 || localCounts.sessionsCount > 0}
          referralCode={profile?.referralCode || null}
          referralConvertedCount={profile?.referralConvertedCount || 0}
          referralBonusDays={profile?.referralBonusDays || 0}
          onCopyReferral={() => track('referral_link_copied', { featureKey: 'referral' })}
          mentorLinks={mentorLinks}
          mentorLinksLoading={mentorLinksLoading}
          onCreateMentorLink={handleCreateMentorLink}
          onRevokeMentorLink={handleRevokeMentorLink}
          onSyncNow={handleSyncNow}
          onListCloudVersions={cloudProvider ? () => cloudProvider.listVersions() : undefined}
          getCurrentCloudSummary={() => readCurrentCloudSummary(document)}
          onRestoreCloudVersion={
            cloudProvider
              ? async (id: string, label: string) => {
                  const state = await cloudProvider.fetchVersion(id);
                  if (!state) return false;
                  return new Promise<boolean>(resolve => {
                    document.dispatchEvent(
                      new CustomEvent(CLOUD_RESTORE_VERSION_EVENT, {
                        detail: { state, label, done: resolve },
                      })
                    );
                  });
                }
              : undefined
          }
          showMagicLink={clerkStatus === 'failed'}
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
            setCheckoutIntent('subscribe');
            setPreferredPaywallMethod('pix');
            setCheckoutError(null);
            setPixCheckoutData(null);
            setPaywallOpen(true);
          }}
          onChangePaymentMethod={() => {
            setAccountOpen(false);
            setCheckoutIntent('update_payment_method');
            setPreferredPaywallMethod(profile?.paymentMethod === 'card' ? 'card' : 'pix');
            setCheckoutError(null);
            setPixCheckoutData(null);
            setPaywallOpen(true);
          }}
          onCancelAutoRenew={reasonCode => {
            if (reasonCode) track('pro_cancel_reason', { reason: reasonCode });
            return authService.manageSubscription('cancel_auto_renew', reasonCode);
          }}
          onPauseAutoRenew={reasonCode => {
            if (reasonCode) track('pro_cancel_reason', { reason: reasonCode });
            return authService.manageSubscription('pause_auto_renew', reasonCode);
          }}
          onClaimRetentionDiscount={handleClaimRetentionDiscount}
          onLogout={() => void handleLogout()}
          onDeleteAccount={handleDeleteAccount}
          onExportData={handleExportData}
          onRequestRefund={reasonCode => {
            track('pro_cancel_reason', { reason: reasonCode });
            return authService.requestRefund(reasonCode);
          }}
        />
      )}

      {PaywallModalComp && (
        <PaywallModalComp
          open={paywallOpen}
          defaultCycle={initialCycleRef.current}
          defaultPaymentMethod={preferredPaywallMethod}
          examDateIso={getRetentionDates().examDate || null}
          initialCouponCode={paywallCouponCode}
          onValidateCoupon={(code, cycle) => authService.validateCoupon(code, cycle)}
          onClose={() => setPaywallOpen(false)}
          featureTitle={paywallFeatureTitle}
          featureDescription={paywallFeatureDescription}
          onSelectCheckout={(cycle, method, installments, couponCode) =>
            void handleSelectCheckout(cycle, method, installments, couponCode)
          }
          isSubmitting={checkoutSubmitting}
          errorMessage={checkoutError}
          pixCheckoutData={pixCheckoutData}
          defaultEmail={profile?.email || ''}
          onJoinWaitlist={handleJoinWaitlist}
          onStartTrial={!profile?.trialUsed && !canCloudSync ? handleStartTrial : undefined}
        />
      )}

      {checkoutReturn && (
        <CheckoutReturnNotice
          state={checkoutReturn}
          onClose={() => setCheckoutReturn(null)}
          onRetry={() => {
            setCheckoutReturn(null);
            setCheckoutError(null);
            setPixCheckoutData(null);
            setPaywallOpen(true);
          }}
        />
      )}

      <TelemetryConsentBanner />

      {ShareModalComp && (
        <ShareModalComp
          open={shareCardOpen}
          onClose={() => setShareCardOpen(false)}
          data={shareCardData}
          referralCode={profile?.referralCode || null}
        />
      )}

      {PdfModalComp && (
        <PdfModalComp
          open={pdfPreviewOpen}
          onClose={() => setPdfPreviewOpen(false)}
          summary={pdfPreviewSummary}
          onUnlockPro={() => {
            setPdfPreviewOpen(false);
            guardEntitlementLimit({ kind: 'pdf_export' });
          }}
        />
      )}

      {MergeModalComp && mergeConflict && (
        <MergeModalComp
          open={Boolean(mergeConflict)}
          onClose={() => resolveInitialMerge('cancel')}
          localUpdatedAt={mergeConflict.localUpdatedAt}
          remoteUpdatedAt={mergeConflict.remoteUpdatedAt}
          onChooseRemote={() => resolveInitialMerge('remote')}
          onChooseLocal={() => resolveInitialMerge('local')}
          onDownloadBackup={handleDownloadLocalConflictBackup}
        />
      )}
    </>
  );
}
