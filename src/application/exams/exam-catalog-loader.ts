import { CATALOG_VERSION } from '../../domain/exams/exam-constants.js';
import { EXAM_PRESET_OPTIONS } from '../../domain/exams/exam-preset-options.js';

export interface ExamCatalogPresetEntry extends Record<string, unknown> {
  id: string;
  name: string;
  version: string;
  examTags: string[];
  sources: string[];
  description: string;
  subjects: Array<Record<string, unknown>>;
  _partial?: boolean;
}

export interface ExamCatalogLoaderOptions {
  document: Document;
  window: Window & { StudyTrackExamCatalog?: { EXAM_PRESETS?: ExamCatalogPresetEntry[] } };
  buildVersion: string;
  fetchImpl?: typeof fetch;
}

export function createExamCatalogLoader(options: ExamCatalogLoaderOptions) {
  const { document, window, buildVersion, fetchImpl } = options;

  const examPresets: ExamCatalogPresetEntry[] = EXAM_PRESET_OPTIONS.map(option => ({
    ...option,
    version: CATALOG_VERSION,
    examTags: [] as string[],
    sources: [] as string[],
    description: '',
    subjects: [] as Array<Record<string, unknown>>,
    _partial: String(option.id) !== 'empty-custom',
  }));

  let examCatalogLoadPromise: Promise<ExamCatalogPresetEntry[]> | null = null;
  let examCatalogLoaded = false;
  const presetLoadPromises = new Map<string, Promise<ExamCatalogPresetEntry | null>>();

  async function ensureExamCatalog(): Promise<ExamCatalogPresetEntry[]> {
    if (examCatalogLoaded) return examPresets;
    if (!examCatalogLoadPromise) {
      examCatalogLoadPromise = new Promise<ExamCatalogPresetEntry[]>((resolve, reject) => {
        const accept = () => {
          const catalog = window.StudyTrackExamCatalog;
          if (!Array.isArray(catalog?.EXAM_PRESETS)) {
            reject(new Error('O catálogo de editais não carregou corretamente.'));
            return;
          }
          examPresets.splice(0, examPresets.length, ...catalog.EXAM_PRESETS);
          examCatalogLoaded = true;
          resolve(examPresets);
        };
        if (window.StudyTrackExamCatalog) {
          accept();
          return;
        }
        const script = document.createElement('script');
        script.src = new URL(`src/exam-catalog.bundle.js?v=${buildVersion}`, document.baseURI).href;
        script.async = true;
        script.onload = accept;
        script.onerror = () =>
          reject(
            new Error(
              'Não foi possível carregar o catálogo. Conecte-se à internet e tente novamente.'
            )
          );
        document.head.appendChild(script);
      }).catch(error => {
        examCatalogLoadPromise = null;
        throw error;
      });
    }
    return examCatalogLoadPromise;
  }

  async function ensureExamPreset(presetId: string): Promise<ExamCatalogPresetEntry | null> {
    await ensureExamCatalog();
    const target = examPresets.find(item => item.id === presetId);
    if (!target) return null;
    if (!target._partial) return target;

    const existingPromise = presetLoadPromises.get(presetId);
    if (existingPromise) return existingPromise;

    const fetchFn =
      fetchImpl || (typeof window.fetch === 'function' ? window.fetch.bind(window) : fetch);
    const loadPromise = (async () => {
      const url = new URL(
        `catalog/${encodeURIComponent(presetId)}.json?v=${buildVersion}`,
        document.baseURI
      ).href;
      let response: Response;
      try {
        response = await fetchFn(url);
      } catch {
        throw new Error(
          'Não foi possível carregar este edital. Conecte-se à internet e tente novamente.'
        );
      }
      if (!response.ok) {
        throw new Error(
          'Não foi possível carregar este edital. Conecte-se à internet e tente novamente.'
        );
      }
      const loaded = await response.json();
      if (!loaded || !Array.isArray(loaded.subjects)) {
        throw new Error('Os dados deste edital não carregaram corretamente.');
      }
      Object.assign(target, loaded, { _partial: false });
      return target;
    })().catch(error => {
      presetLoadPromises.delete(presetId);
      throw error;
    });

    presetLoadPromises.set(presetId, loadPromise);
    return loadPromise;
  }

  return {
    EXAM_PRESETS: examPresets,
    ensureExamCatalog,
    ensureExamPreset,
  };
}
