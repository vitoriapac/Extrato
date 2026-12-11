import { useState } from 'preact/hooks';
import { validateAnalyticsLoginCredentials } from '../../domain/analytics/analytics-auth-gate.js';
import { Badge } from '../primitives/badge.js';
import { Button } from '../primitives/button.js';
import { Card } from '../primitives/card.js';
import { Icon } from '../primitives/icon.js';
import { InputField } from '../primitives/input-field.js';

export interface AnalyticsLoginViewProps {
  forbiddenEmail?: string;
  forbiddenReason?: string;
  hasBackendConfigured: boolean;
  hasClerkConfigured: boolean;
  allowLocalSandbox: boolean;
  onSubmitCredentials: (
    identifier: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onClerkSignIn?: () => Promise<void>;
  onEnterSandbox?: () => void;
  onSwitchAccount?: () => Promise<void>;
}

/**
 * Tela de login e verificação de acesso administrativo para a rota `/analytics.html`.
 */
export function AnalyticsLoginView({
  forbiddenEmail,
  forbiddenReason,
  hasBackendConfigured,
  hasClerkConfigured,
  allowLocalSandbox,
  onSubmitCredentials,
  onClerkSignIn,
  onEnterSandbox,
  onSwitchAccount,
}: AnalyticsLoginViewProps) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ identifier?: string; password?: string }>({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: Event) {
    event.preventDefault();
    setSubmitError('');
    const validation = validateAnalyticsLoginCredentials({ identifier, password });
    setFieldErrors(validation.errors);
    if (!validation.valid) return;

    setSubmitting(true);
    try {
      const result = await onSubmitCredentials(identifier.trim(), password);
      if (!result.ok && result.error) {
        setSubmitError(result.error);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-surface-subtle">
      <div className="w-full max-w-md space-y-4">
        <Card className="p-6 space-y-5 shadow-md">
          <header className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-heading">
                <Icon name="shield-check" size={18} />
                Extrato de Estudos
              </span>
              <Badge variant="default">Acesso Restrito</Badge>
            </div>
            <h1 className="text-xl font-semibold text-heading">Portal de Analytics</h1>
            <p className="text-sm text-secondary">
              Entre com sua conta administrativa para acessar métricas de uso do app, estudos e
              backoffice SaaS.
            </p>
          </header>

          {forbiddenReason ? (
            <div
              role="alert"
              className="p-4 rounded-default border border-red bg-surface-subtle space-y-3"
            >
              <div className="flex items-start gap-2 text-red">
                <Icon name="alert-circle" size={18} className="shrink-0 mt-0.5" />
                <div className="space-y-1 text-sm">
                  <p className="font-semibold">Acesso não autorizado</p>
                  <p className="text-secondary">
                    {forbiddenEmail ? `Conta atual (${forbiddenEmail}): ` : ''}
                    {forbiddenReason}
                  </p>
                </div>
              </div>
              {onSwitchAccount ? (
                <Button
                  variant="secondary"
                  iconLeft="log-out"
                  onClick={() => void onSwitchAccount()}
                  className="w-full justify-center"
                >
                  Sair e trocar de conta
                </Button>
              ) : null}
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <InputField
                label="Usuário ou e-mail"
                type="email"
                name="identifier"
                autoComplete="username"
                placeholder="admin@seudominio.com"
                value={identifier}
                error={fieldErrors.identifier}
                fullWidth
                onInput={(e: Event) => {
                  setIdentifier((e.currentTarget as HTMLInputElement).value);
                }}
              />

              <InputField
                label="Senha"
                type="password"
                name="password"
                autoComplete="current-password"
                placeholder="Sua senha de acesso"
                value={password}
                error={fieldErrors.password}
                fullWidth
                onInput={(e: Event) => {
                  setPassword((e.currentTarget as HTMLInputElement).value);
                }}
              />

              {submitError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 p-3 rounded-default border border-red bg-surface-subtle text-sm text-red"
                >
                  <Icon name="alert-circle" size={16} className="shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              ) : null}

              <Button
                type="submit"
                variant="primary"
                iconLeft="lock"
                disabled={submitting}
                className="w-full justify-center"
              >
                {submitting ? 'Validando acesso...' : 'Entrar no painel'}
              </Button>
            </form>
          )}

          {(hasClerkConfigured && onClerkSignIn) ||
          (!hasBackendConfigured && allowLocalSandbox && onEnterSandbox) ? (
            <div className="pt-4 border-t border-border-default space-y-2">
              {hasClerkConfigured && onClerkSignIn ? (
                <Button
                  variant="secondary"
                  iconLeft="user"
                  onClick={() => void onClerkSignIn()}
                  className="w-full justify-center"
                >
                  Entrar com Clerk (SSO / Passkey)
                </Button>
              ) : null}

              {!hasBackendConfigured && allowLocalSandbox && onEnterSandbox ? (
                <Button
                  variant="tonal"
                  iconLeft="trending-up"
                  onClick={onEnterSandbox}
                  className="w-full justify-center"
                >
                  Entrar em modo sandbox local
                </Button>
              ) : null}
            </div>
          ) : null}
        </Card>

        <p className="text-center text-xs text-secondary">
          <a href="/app" className="underline underline-offset-2 hover:text-primary">
            Voltar para o aplicativo de estudos
          </a>
        </p>
      </div>
    </main>
  );
}
