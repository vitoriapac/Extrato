// A ilha de conta (dona do Clerk) registra aqui o obtentor de token; o bootstrap só lê.
let tokenProvider: (() => Promise<string | null>) | null = null;

export function setTelemetryTokenProvider(provider: (() => Promise<string | null>) | null): void {
  tokenProvider = provider;
}

export async function getTelemetryAccessToken(): Promise<string | undefined> {
  if (!tokenProvider) return undefined;
  try {
    return (await tokenProvider()) || undefined;
  } catch {
    return undefined;
  }
}
