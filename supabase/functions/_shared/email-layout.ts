/**
 * Layout HTML responsivo para e-mails transacionais do Extrato de Estudos.
 * Puro (sem Deno/DOM) e seguro contra injeção HTML via escapeHtml.
 */

import { escapeHtml } from './resend-webhook-logic.ts';

export interface BrandedEmailOptions {
  eyebrow?: string;
  title: string;
  paragraphs: readonly string[];
  ctaLabel?: string;
  ctaUrl?: string;
  footerNote?: string;
  /** Link "Descadastrar" no rodapé (só https). */
  unsubscribeUrl?: string;
}

const BRAND_MOSS = '#1E3F35';
const BRAND_ORANGE = '#E9953F';
const BRAND_SURFACE = '#FBFCFA';
const BRAND_PAGE = '#F4F6F4';
const BRAND_TEXT = '#17302A';
const BRAND_MUTED = '#4F6158';
const BRAND_BORDER = '#D5DDD6';
const ON_BRAND = '#F4F6F4';
const ON_ORANGE = '#172821';

function sanitizeHref(rawUrl: string | undefined): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (/^https:\/\//i.test(trimmed)) return trimmed;
  return null;
}

/**
 * Renderiza um cartão de e-mail HTML com cabeçalho musgo plano, faixa laranja e botão de ação único.
 */
export function renderBrandedEmailHtml(options: BrandedEmailOptions): string {
  const safeEyebrow = escapeHtml(options.eyebrow || 'Extrato de Estudos');
  const safeTitle = escapeHtml(options.title);
  const safeParagraphs = options.paragraphs
    .filter(p => p.trim().length > 0)
    .map(
      p =>
        `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:${BRAND_TEXT};">${escapeHtml(p)}</p>`
    )
    .join('');

  const safeHref = sanitizeHref(options.ctaUrl);
  const ctaHtml =
    options.ctaLabel && safeHref
      ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 6px;">
          <tr>
            <td align="center" bgcolor="${BRAND_ORANGE}" style="border-radius:999px;">
              <a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 24px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:14px;font-weight:600;color:${ON_ORANGE};text-decoration:none;border-radius:999px;">${escapeHtml(options.ctaLabel)}</a>
            </td>
          </tr>
        </table>`
      : '';

  const footerText =
    options.footerNote ||
    'Você está recebendo este aviso sobre sua conta no Extrato de Estudos. Gerencie suas preferências em Minha conta.';

  const unsubscribeHref = sanitizeHref(options.unsubscribeUrl);
  const unsubscribeHtml = unsubscribeHref
    ? ` <a href="${escapeHtml(unsubscribeHref)}" target="_blank" rel="noopener noreferrer" style="color:${BRAND_MUTED};text-decoration:underline;">Descadastrar destes e-mails</a>`
    : '';

  return `<!doctype html>
<html lang="pt-BR">
<body style="margin:0;padding:0;background-color:${BRAND_PAGE};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:${BRAND_TEXT};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${BRAND_PAGE};padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background-color:${BRAND_SURFACE};border:1px solid ${BRAND_BORDER};border-radius:16px;overflow:hidden;">
          <tr>
            <td height="4" style="background-color:${BRAND_ORANGE};font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="background-color:${BRAND_MOSS};padding:22px 28px;color:${ON_BRAND};">
              <div style="font-size:11px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:${BRAND_ORANGE};margin-bottom:6px;">${safeEyebrow}</div>
              <h1 style="margin:0;font-family:Georgia,serif;font-size:21px;line-height:1.28;font-weight:600;color:${ON_BRAND};">${safeTitle}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 28px 20px;">
              ${safeParagraphs}
              ${ctaHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px 22px;border-top:1px solid ${BRAND_BORDER};font-size:12px;line-height:1.5;color:${BRAND_MUTED};">
              ${escapeHtml(footerText)}${unsubscribeHtml}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
