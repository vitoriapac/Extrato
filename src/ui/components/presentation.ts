import { formatDateBR } from '../../core/format-date.js';
export const escapePresentationText = (value: any) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char: string) =>
      (
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }) as Record<
          string,
          string
        >
      )[char]
  );
const escape = escapePresentationText;

// Shared HTML for editorial headings and empty states. Data stays with the caller.
export function renderSectionHeader({
  title,
  description = '',
  eyebrow = '',
  level = 3,
  compact = false,
  className = '',
  period = '',
}: any = {}) {
  const heading = `h${Math.max(2, Math.min(6, Number(level) || 3))}`;
  return `<header class="module-heading${compact ? ' module-heading--compact' : ''}${className ? ' ' + escape(className) : ''}">${eyebrow ? `<span class="module-heading__eyebrow">${escape(eyebrow)}</span>` : ''}<${heading} class="module-heading__title">${escape(title)}</${heading}>${description ? `<p class="module-heading__description">${escape(description)}</p>` : ''}${period ? `<p class="chart-frame__period">Período: ${escape(String(period).split(' a ').map(formatDateBR).join(' a '))}</p>` : ''}</header>`;
}

export function renderEmptyState({ title, message = '', className = '' }: any = {}) {
  return `<div class="empty-state empty-state--compact${className ? ' ' + escape(className) : ''}" role="status"><strong>${escape(title)}</strong>${message ? `<p>${escape(message)}</p>` : ''}</div>`;
}

/** `windowBadge` é HTML já pronto (renderWindowBadge): o selo da janela fica colado ao rótulo do número. */
export function renderMetricCard({
  label,
  value,
  detail = '',
  windowBadge = '',
  trend = '',
}: any = {}) {
  return `<article class="performance-kpi ui-metric"><span>${escape(label)}${windowBadge ? ' ' + windowBadge : ''}</span><strong>${escape(value)}</strong>${detail ? `<small>${escape(detail)}</small>` : ''}${trend}</article>`;
}
