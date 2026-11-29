import { formatPercent } from '../../core/format-number.js';

export interface ErrorCategoryRecord {
  label: string;
  count: number;
}

export interface ErrorProfileChartProps {
  categories: ErrorCategoryRecord[];
  uncategorizedCount?: number;
  totalErrors: number;
  escapeHtml: (text: string) => string;
}

export function renderErrorProfileChart({
  categories,
  uncategorizedCount = 0,
  totalErrors,
  escapeHtml,
}: ErrorProfileChartProps): string {
  if (!totalErrors) return '';

  // Tipos de erro não são disciplinas: uma cor só, do maior para o menor, com o tom marcando a posição.
  const allParts: Array<{ label: string; count: number; tone: string; color: string }> = categories
    .filter(c => c.count > 0)
    .sort((a, b) => b.count - a.count)
    .map(c => ({ label: c.label, count: c.count, tone: 'primary', color: 'var(--chart-series-primary)' }));

  if (uncategorizedCount > 0) {
    allParts.push({
      label: 'Sem categoria',
      count: uncategorizedCount,
      tone: 'neutral',
      color: 'currentColor',
    });
  }

  const shade = (index: number) => Math.max(0.3, 1 - index * 0.14).toFixed(2);

  // Segmentos da barra empilhada superior
  let accumulated = 0;
  const segmentsSvg = allParts
    .map((part, index) => {
      const share = (part.count / totalErrors) * 100;
      const x = accumulated;
      accumulated += share;
      const opacity = part.tone === 'neutral' ? '0.2' : shade(index);
      return `<rect x="${x.toFixed(2)}%" y="0" width="${share.toFixed(2)}%" height="100%" fill="${part.color}" fill-opacity="${opacity}" rx="0"><title>${escapeHtml(part.label)}: ${part.count} erros (${Math.round(share)}%)</title></rect>`;
    })
    .join('');

  // Linhas detalhadas de cada categoria
  const rowsHtml = allParts
    .map((part, index) => {
      const share = Math.round((part.count / totalErrors) * 100);
      return `<div class="error-profile-row flex items-center justify-between text-xs py-2 border-b border-surface-subtle last:border-0">
        <div class="flex items-center gap-2">
          <span class="w-2 h-2 rounded-full shrink-0" style="background-color:${part.color}; opacity:${part.tone === 'neutral' ? '0.35' : shade(index)}"></span>
          <span class="font-medium text-content-primary">${escapeHtml(part.label)}</span>
        </div>
        <div class="flex items-center gap-3">
          <span class="text-content-secondary">${part.count} ${part.count === 1 ? 'erro' : 'erros'}</span>
          <span class="font-semibold text-content-primary w-10 text-right">${formatPercent(share)}</span>
        </div>
      </div>`;
    })
    .join('');

  return `<div class="error-profile-chart mt-2 space-y-3" role="region" aria-label="Distribuição do perfil de erros">
    <div class="w-full h-3 rounded overflow-hidden flex bg-surface-subtle/50" role="img" aria-label="Gráfico de distribuição de categorias de erro: ${allParts.map(p => `${escapeHtml(p.label)} ${Math.round((p.count / totalErrors) * 100)}%`).join(', ')}">
      <svg class="w-full h-full" preserveAspectRatio="none">
        ${segmentsSvg}
      </svg>
    </div>
    <div class="error-profile-legend space-y-1">
      ${rowsHtml}
    </div>
  </div>`;
}
