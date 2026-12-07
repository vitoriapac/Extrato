import { useEffect, useState } from 'preact/hooks';
import { TELEMETRY_CONSENT_KEY } from '../../application/telemetry/posthog-client.js';
import { Button } from '../primitives/button.js';
import { Icon } from '../primitives/icon.js';

/** Reabre o aviso a partir do link "Preferências de métricas" do rodapé. */
export const OPEN_TELEMETRY_PREFERENCES_EVENT = 'extrato:open-telemetry-preferences';

export interface TelemetryConsentBannerProps {
  onConsentChange?: (granted: boolean) => void;
}

function readInitialDecision(): 'granted' | 'denied' | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'denied';
    const val = window.localStorage.getItem(TELEMETRY_CONSENT_KEY);
    return val === 'granted' || val === 'denied' ? val : null;
  } catch {
    return 'denied';
  }
}

/**
 * Banner discreto de consentimento LGPD para telemetria opt-in (PostHog).
 */
export function TelemetryConsentBanner({ onConsentChange }: TelemetryConsentBannerProps) {
  const [decision, setDecision] = useState<'granted' | 'denied' | null>('denied');

  useEffect(() => {
    setDecision(readInitialDecision());
    const reopen = () => setDecision(null);
    window.addEventListener(OPEN_TELEMETRY_PREFERENCES_EVENT, reopen);
    return () => window.removeEventListener(OPEN_TELEMETRY_PREFERENCES_EVENT, reopen);
  }, []);

  if (decision !== null) return null;

  function choose(granted: boolean) {
    const next = granted ? 'granted' : 'denied';
    try {
      window.localStorage?.setItem(TELEMETRY_CONSENT_KEY, next);
    } catch {
      // Ignora falhas de storage em modo privado
    }
    setDecision(next);
    onConsentChange?.(granted);
  }

  return (
    <aside
      role="region"
      aria-label="Preferências de telemetria e privacidade"
      class="fixed bottom-[calc(var(--bottom-nav-height,64px)+12px+env(safe-area-inset-bottom))] left-3 right-3 sm:left-auto sm:right-4 sm:bottom-4 z-[105] max-w-sm rounded-default border border-border-default bg-surface-card p-4 shadow-md flex flex-col gap-3 text-xs"
    >
      <div class="flex items-start gap-2">
        <Icon name="shield-check" size={16} class="text-accent shrink-0 mt-0.5" />
        <p class="m-0 text-secondary leading-relaxed">
          Usamos métricas anônimas de uso (PostHog) para melhorar o Extrato. Seus dados de estudo
          nunca são compartilhados.{' '}
          <a href="/privacidade" class="underline text-primary hover:text-brand">
            Privacidade
          </a>
        </p>
      </div>
      <div class="flex items-center justify-end gap-2">
        <Button variant="ghost" size="small" onClick={() => choose(false)}>
          Recusar
        </Button>
        <Button variant="primary" size="small" onClick={() => choose(true)}>
          Aceitar
        </Button>
      </div>
    </aside>
  );
}
