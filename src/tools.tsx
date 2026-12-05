import { hydrate } from 'preact';
import { TOOL_PAGE_SLUGS, type ToolPageSlug } from './domain/tools/tool-slugs.js';
import { FreeToolApp } from './ui/tools/FreeToolApp.js';
import type { ExamWeightPreset } from './ui/tools/tool-types.js';

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const root = document.getElementById('tool-root');
  const slug = root?.getAttribute('data-tool-slug') as ToolPageSlug | null;
  if (root && slug && (TOOL_PAGE_SLUGS as readonly string[]).includes(slug)) {
    let examPresets: ExamWeightPreset[] = [];
    const dataEl = document.getElementById('tool-data');
    if (dataEl?.textContent) {
      try {
        const parsed = JSON.parse(dataEl.textContent) as { examPresets?: ExamWeightPreset[] };
        if (Array.isArray(parsed?.examPresets)) {
          examPresets = parsed.examPresets;
        }
      } catch {
        examPresets = [];
      }
    }
    hydrate(<FreeToolApp slug={slug} examPresets={examPresets} />, root);
  }
}
