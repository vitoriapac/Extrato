import { useEffect, useMemo, useState } from 'preact/hooks';
import type { SaaSAuthService } from '../../auth/saas-auth-service.js';
import {
  authenticateAnalyticsCredentials,
  enterLocalAnalyticsSandbox,
  loadAnalyticsSessionToken,
  signOutAnalyticsPortal,
  type AnalyticsAuthBackendConfig,
} from '../../application/analytics/analytics-auth-controller.js';
import {
  buildSandboxAppAnalyticsSnapshot,
  fetchAppAnalyticsSnapshot,
  type AppAnalyticsSnapshot,
} from '../../application/analytics/app-analytics-portal-service.js';
import {
  buildAppAnalyticsPortalViewModel,
  type AnalyticsWindowDays,
} from '../../application/analytics/build-app-analytics-portal-view-model.js';
import {
  resolveAnalyticsAccess,
  type AnalyticsAccessResolution,
} from '../../domain/analytics/analytics-auth-gate.js';
import { Badge } from '../primitives/badge.js';
import { Button } from '../primitives/button.js';
import { Card } from '../primitives/card.js';
import { Icon } from '../primitives/icon.js';
import { Tabs } from '../primitives/tabs.js';
import { AdminDashboardView } from './AdminDashboardView.js';
import { AnalyticsLoginView } from './AnalyticsLoginView.js';
import { AppUsageAnalyticsView } from './AppUsageAnalyticsView.js';
import { StudyPlatformAnalyticsView } from './StudyPlatformAnalyticsView.js';

type PortalTab = 'usage' | 'study' | 'backoffice';

export interface AnalyticsPortalShellProps {
  authService: SaaSAuthService;
  backendConfig: AnalyticsAuthBackendConfig & { posthogProjectUrl?: string };
}

const WINDOW_OPTIONS: AnalyticsWindowDays[] = [7, 14, 30];

/**
 * Shell principal da rota `/analytics.html` com gate de autenticação e abas do portal.
 */
export function AnalyticsPortalShell({ authService, backendConfig }: AnalyticsPortalShellProps) {
  const [resolution, setResolution] = useState<AnalyticsAccessResolution>(() =>
    resolveAnalyticsAccess(authService.getCachedProfile(), {
      authToken: authService.getSession()?.accessToken || loadAnalyticsSessionToken(),
    })
  );
  const [activeTab, setActiveTab] = useState<PortalTab>('usage');
  const [windowDays, setWindowDays] = useState<AnalyticsWindowDays>(7);
  const [snapshot, setSnapshot] = useState<AppAnalyticsSnapshot>(() =>
    buildSandboxAppAnalyticsSnapshot(undefined, backendConfig.posthogProjectUrl)
  );
  const [loadingSnapshot, setLoadingSnapshot] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);

  useEffect(() => {
    const unsubscribe = authService.onAuthStateChanged(profile => {
      setResolution(
        resolveAnalyticsAccess(profile, {
          authToken: authService.getSession()?.accessToken || loadAnalyticsSessionToken(),
        })
      );
    });
    if (backendConfig.clerkPublishableKey) {
      void authService.initializeClerk();
    }
    return unsubscribe;
  }, [authService, backendConfig.clerkPublishableKey]);

  async function refreshSnapshot(authToken?: string) {
    setLoadingSnapshot(true);
    try {
      const next = await fetchAppAnalyticsSnapshot({
        apiUrl: backendConfig.adminApiUrl,
        authToken,
        posthogProjectUrl: backendConfig.posthogProjectUrl,
      });
      setSnapshot(next);
    } finally {
      setLoadingSnapshot(false);
    }
  }

  useEffect(() => {
    if (resolution.status !== 'authorized') return;
    void refreshSnapshot(resolution.session.authToken);
  }, [resolution.status, backendConfig.adminApiUrl]);

  const viewModel = useMemo(
    () => buildAppAnalyticsPortalViewModel({ snapshot, windowDays }),
    [snapshot, windowDays]
  );

  const hasBackendConfigured = Boolean(backendConfig.authEndpoint || backendConfig.supabaseUrl);
  const hasClerkConfigured = Boolean(backendConfig.clerkPublishableKey);
  const allowLocalSandbox = backendConfig.allowLocalSandbox !== false;

  async function handleLogin(identifier: string, password: string) {
    const result = await authenticateAnalyticsCredentials({
      identifier,
      password,
      config: backendConfig,
      authService,
    });
    if (result.ok || result.resolution.status === 'forbidden') {
      setResolution(result.resolution);
    }
    return { ok: result.ok, error: result.error };
  }

  async function handleSignOut() {
    await signOutAnalyticsPortal(authService);
    setAdminModalOpen(false);
    setResolution({ status: 'unauthenticated' });
  }

  if (resolution.status !== 'authorized') {
    return (
      <AnalyticsLoginView
        forbiddenEmail={resolution.status === 'forbidden' ? resolution.email : undefined}
        forbiddenReason={resolution.status === 'forbidden' ? resolution.reason : undefined}
        hasBackendConfigured={hasBackendConfigured}
        hasClerkConfigured={hasClerkConfigured}
        allowLocalSandbox={allowLocalSandbox}
        onSubmitCredentials={handleLogin}
        onClerkSignIn={hasClerkConfigured ? () => authService.openClerkSignIn() : undefined}
        onEnterSandbox={() => setResolution(enterLocalAnalyticsSandbox(authService))}
        onSwitchAccount={handleSignOut}
      />
    );
  }

  const { session } = resolution;

  return (
    <div className="min-h-screen bg-surface-page text-primary">
      <header className="border-b border-border-default bg-surface-card">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-2 font-semibold text-heading">
              <Icon name="trending-up" size={20} />
              Portal de Analytics
            </span>
            <Badge variant={session.isSandbox || viewModel.source === 'sandbox' ? 'warning' : 'success'}>
              {session.isSandbox
                ? 'Sandbox local'
                : viewModel.source === 'api'
                  ? 'Dados em produção'
                  : 'Fallback local'}
            </Badge>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-secondary hidden sm:inline">
              {session.displayName} ({session.email})
            </span>
            <Button variant="secondary" size="small" iconLeft="log-out" onClick={handleSignOut}>
              Sair
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-4 md:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs
            label="Seções do Portal de Analytics"
            value={activeTab}
            onValueChange={id => setActiveTab(id as PortalTab)}
            items={[
              { id: 'usage', label: 'Uso do App (Produto & PostHog)' },
              { id: 'study', label: 'Analytics de Estudo' },
              { id: 'backoffice', label: 'Backoffice SaaS' },
            ]}
          />

          {activeTab !== 'backoffice' ? (
            <div className="flex items-center gap-2" role="group" aria-label="Período de análise">
              {WINDOW_OPTIONS.map(days => (
                <Button
                  key={days}
                  variant={windowDays === days ? 'primary' : 'secondary'}
                  size="small"
                  onClick={() => setWindowDays(days)}
                >
                  {days}d
                </Button>
              ))}
              <Button
                variant="tonal"
                size="small"
                iconLeft="refresh-cw"
                disabled={loadingSnapshot}
                onClick={() => void refreshSnapshot(session.authToken)}
                aria-label="Atualizar métricas"
              >
                {loadingSnapshot ? 'Atualizando...' : 'Atualizar'}
              </Button>
            </div>
          ) : null}
        </div>

        {activeTab === 'usage' ? (
          <AppUsageAnalyticsView
            model={viewModel.usage}
            windowDays={windowDays}
            posthogProjectUrl={viewModel.posthogProjectUrl}
          />
        ) : null}

        {activeTab === 'study' ? (
          <StudyPlatformAnalyticsView model={viewModel.study} windowDays={windowDays} />
        ) : null}

        {activeTab === 'backoffice' ? (
          <Card className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-lg font-semibold text-heading">
                  Painel Administrativo e Backoffice SaaS
                </h2>
                <p className="text-sm text-secondary">
                  Gerencie usuários, assinaturas, snapshots e trilha de auditoria.
                </p>
              </div>
              <Button
                variant="primary"
                iconLeft="shield"
                onClick={() => setAdminModalOpen(true)}
              >
                Abrir Backoffice Completo
              </Button>
            </div>
          </Card>
        ) : null}
      </main>

      <AdminDashboardView
        open={adminModalOpen}
        onClose={() => setAdminModalOpen(false)}
        apiUrl={backendConfig.adminApiUrl}
        authToken={session.authToken}
      />
    </div>
  );
}
