/**
 * Contexto puro de aquisição orgânica e atribuição de funil (zero PII, zero acesso direto a globals).
 * Conecta entradas de SEO (/editais, /guias, /ferramentas) e UTMs aos eventos do PostHog.
 */
import { EDITAL_CAREER_SLUGS } from '../exams/edital-career-slugs.js';
import { editalPageIdFromSearch } from '../exams/edital-page-ids.js';

export const FIRST_TOUCH_STORAGE_KEY = 'extrato:acquisition-first-touch:v1';

export type EntryOrigin =
  | 'edital_page'
  | 'edital_hub'
  | 'guide_page'
  | 'tool_page'
  | 'landing'
  | 'external'
  | 'direct';

export interface AcquisitionContext {
  entryOrigin: EntryOrigin;
  entryPath?: string;
  referrerHost?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  editalId?: string;
}

type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem'>;

function sanitizeToken(value: string | null, maxLength = 64): string | undefined {
  if (!value) return undefined;
  const cleaned = value.trim().replace(/[^a-zA-Z0-9._:/-]/g, '').slice(0, maxLength);
  return cleaned || undefined;
}

function classifyInternalPath(pathname: string): EntryOrigin {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/' || clean === '/index.html') return 'landing';
  if (clean === '/editais') return 'edital_hub';
  if (clean.startsWith('/editais/')) {
    const slug = clean.slice('/editais/'.length).replace(/\.html$/, '');
    return (EDITAL_CAREER_SLUGS as readonly string[]).includes(slug) ? 'edital_hub' : 'edital_page';
  }
  if (clean === '/guias' || clean.startsWith('/guias/')) return 'guide_page';
  if (clean === '/ferramentas' || clean.startsWith('/ferramentas/')) return 'tool_page';
  return 'landing';
}

export function extractAcquisitionContext({
  search = '',
  referrer = '',
  currentOrigin = '',
}: {
  search?: string;
  referrer?: string;
  currentOrigin?: string;
} = {}): AcquisitionContext {
  const params = new URLSearchParams(search || '');
  const utmSource = sanitizeToken(params.get('utm_source'));
  const utmMedium = sanitizeToken(params.get('utm_medium'));
  const utmCampaign = sanitizeToken(params.get('utm_campaign'));
  const editalId = editalPageIdFromSearch(search || '') ?? undefined;

  let entryOrigin: EntryOrigin = 'direct';
  let entryPath: string | undefined;
  let referrerHost: string | undefined;

  if (referrer) {
    try {
      const refUrl = new URL(referrer);
      const currentHost = currentOrigin ? new URL(currentOrigin).host : '';
      if (currentHost && refUrl.host === currentHost) {
        entryOrigin = classifyInternalPath(refUrl.pathname);
        entryPath = refUrl.pathname.slice(0, 120) || '/';
      } else if (refUrl.protocol === 'http:' || refUrl.protocol === 'https:') {
        entryOrigin = 'external';
        referrerHost = refUrl.hostname.toLowerCase().slice(0, 120);
      }
    } catch {
      // Referrer inválido é ignorado com segurança.
    }
  }

  if (editalId && entryOrigin === 'direct') {
    entryOrigin = 'edital_page';
    entryPath = `/editais/${editalId}`;
  }

  return {
    entryOrigin,
    ...(entryPath ? { entryPath } : {}),
    ...(referrerHost ? { referrerHost } : {}),
    ...(utmSource ? { utmSource } : {}),
    ...(utmMedium ? { utmMedium } : {}),
    ...(utmCampaign ? { utmCampaign } : {}),
    ...(editalId ? { editalId } : {}),
  };
}

function hasStrongSignal(ctx: AcquisitionContext): boolean {
  return Boolean(
    ctx.entryOrigin !== 'direct' || ctx.utmSource || ctx.editalId || ctx.referrerHost
  );
}

/**
 * Preserva o primeiro toque orgânico/UTM no navegador entre navegações de funil,
 * atualizando apenas quando a sessão anterior era `'direct'` e a atual traz sinal explícito.
 */
export function resolveFirstTouchAttribution(
  storage: KeyValueStorage | null | undefined,
  currentContext: AcquisitionContext
): AcquisitionContext {
  let saved: AcquisitionContext | null = null;
  try {
    const raw = storage?.getItem(FIRST_TOUCH_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AcquisitionContext>;
      if (parsed && typeof parsed.entryOrigin === 'string') {
        saved = parsed as AcquisitionContext;
      }
    }
  } catch {
    saved = null;
  }

  const chosen =
    saved && (hasStrongSignal(saved) || !hasStrongSignal(currentContext))
      ? saved
      : currentContext;

  if (!saved || chosen !== saved) {
    try {
      storage?.setItem(FIRST_TOUCH_STORAGE_KEY, JSON.stringify(chosen));
    } catch {
      // Ignora restrições de armazenamento privado.
    }
  }

  return chosen;
}

export function acquisitionEventProperties(ctx: AcquisitionContext): Record<string, string> {
  const props: Record<string, string> = {
    entryOrigin: ctx.entryOrigin,
  };
  if (ctx.entryPath) props.entryPath = ctx.entryPath;
  if (ctx.referrerHost) props.referrerHost = ctx.referrerHost;
  if (ctx.utmSource) props.utmSource = ctx.utmSource;
  if (ctx.utmMedium) props.utmMedium = ctx.utmMedium;
  if (ctx.utmCampaign) props.utmCampaign = ctx.utmCampaign;
  if (ctx.editalId) props.editalId = ctx.editalId;
  return props;
}
