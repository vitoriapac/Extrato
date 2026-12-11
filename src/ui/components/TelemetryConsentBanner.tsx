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
      data-telemetry-banner="open"
      class="fixed bottom-[calc(var(--bottom-nav-height,64px)+8px+env(safe-area-inset-bottom))] left-2 right-2 sm:left-4 sm:right-auto sm:bottom-4 z-[105] max-w-none sm:max-w-sm rounded-default border border-border-default bg-surface-card px-3 py-2 sm:p-4 shadow-md flex flex-row sm:flex-col items-center sm:items-stretch justify-between gap-2 sm:gap-3 text-xs"
    >
      <div class="flex items-center sm:items-start gap-2 min-w-0">
        <Icon name="shield-check" size={16} class="text-accent shrink-0 sm:mt-0.5" />
        <p class="m-0 text-secondary leading-snug sm:leading-relaxed">
          <span class="sm:hidden">Métricas anônimas de uso. </span>
          <span class="hidden sm:inline">
            Usamos métricas anônimas de uso (PostHog) para melhorar o Extrato. Seus dados de estudo
            nunca são compartilhados.{' '}
          </span>
          <a href="/privacidade" class="underline text-primary hover:text-accent">
            Privacidade
          </a>
        </p>
      </div>
      <div class="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0">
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
