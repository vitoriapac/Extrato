/**
 * Funil do primeiro acesso: assistente → plano → tour → missões.
 * Vai pelo mesmo canal `extrato:telemetry`, que só envia com consentimento.
 * Só nomes de etapa: nada do que o usuário digitou.
 */
export function trackOnboardingStep(step: string, properties: Record<string, unknown> = {}): void {
  const doc = globalThis.document;
  if (!doc || typeof CustomEvent !== 'function') return;
  doc.dispatchEvent(
    new CustomEvent('extrato:telemetry', {
      detail: { event: 'onboarding_step', properties: { step, ...properties } },
    })
  );
}
