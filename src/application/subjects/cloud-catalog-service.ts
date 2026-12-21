/**
 * Serviço de Catálogo Dinâmico de Editais na Nuvem (Fase 5 SaaS)
 *
 * Fornece busca, filtragem por categorias e bancos oficiais,
 * armazenamento em cache offline e conversão para o formato consumido
 * pelo exam-import-service.ts.
 */

import {
  BUILTIN_BLUEPRINTS,
  BUILTIN_EXAM_CATALOG,
  PRESET_BACKED_BLUEPRINTS,
} from './cloud-catalog-data.js';
import { SAAS_PUBLIC_CONFIG } from '../../config/saas-public-config.js';

const CATALOG_FETCH_TIMEOUT_MS = 5000;

function resolveCatalogSupabaseConfig(explicitUrl?: string): { apiUrl: string; anonKey: string } {
  const winConfig =
    typeof window !== 'undefined'
      ? (window as { APP_CONFIG?: { SUPABASE_URL?: string; SUPABASE_ANON_KEY?: string } })
          .APP_CONFIG
      : undefined;
  return {
    apiUrl: explicitUrl || SAAS_PUBLIC_CONFIG.supabaseUrl || winConfig?.SUPABASE_URL || '',
    anonKey: SAAS_PUBLIC_CONFIG.supabaseAnonKey || winConfig?.SUPABASE_ANON_KEY || '',
  };
}

async function fetchCatalogWithTimeout(
  fetchFn: typeof fetch,
  url: string,
  anonKey: string,
  externalSignal?: AbortSignal
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CATALOG_FETCH_TIMEOUT_MS);
  const onAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onAbort, { once: true });
  try {
    return await fetchFn(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(anonKey ? { apikey: anonKey } : {}),
      },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onAbort);
  }
}

export { BUILTIN_BLUEPRINTS, BUILTIN_EXAM_CATALOG };

export type ExamCategory =
  'todos' | 'bancario' | 'fiscal' | 'tribunais' | 'policial' | 'administrativa' | 'enem' | 'oab';

export interface CloudExamCatalogItem {
  id: string;
  slug: string;
  title: string;
  organizerBanca: string;
  examYear: number;
  category: ExamCategory;
  isPremium: boolean;
  version: string;
  description: string;
  subjectsCount: number;
  topicsCount: number;
  publishedAt: string;
}

export interface ExamCatalogBlueprintTopic {
  id: string;
  name: string;
  importance?: number;
  difficulty?: { level: string } | string;
  examImportanceEstimate?: number;
}

export interface ExamCatalogBlueprintSubject {
  id: string;
  name: string;
  weight?: number;
  importance?: number;
  topics: ExamCatalogBlueprintTopic[];
}

export interface ExamCatalogBlueprint {
  id: string;
  name: string;
  version: string;
  sources: string[];
  subjects: ExamCatalogBlueprintSubject[];
  description?: string;
}

export const CLOUD_CATALOG_STORAGE_KEY = 'extrato_cloud_catalog_cache_v1';

/**
 * Normaliza textos para busca (sem acentos e minúsculas)
 */
export function normalizeSearchQuery(query: unknown): string {
  return String(query || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

/**
 * Filtra itens por categoria e texto de busca
 */
export function filterCatalogItems(
  items: CloudExamCatalogItem[],
  filter: { category?: string; query?: string } = {}
): CloudExamCatalogItem[] {
  const normCategory = (filter.category || 'todos').toLowerCase();
  const normQuery = normalizeSearchQuery(filter.query);

  return items.filter(item => {
    // Filtro por categoria
    if (normCategory !== 'todos' && item.category !== normCategory) {
      return false;
    }

    // Filtro por termo de busca
    if (normQuery) {
      const matchTitle = normalizeSearchQuery(item.title).includes(normQuery);
      const matchBanca = normalizeSearchQuery(item.organizerBanca).includes(normQuery);
      const matchDesc = normalizeSearchQuery(item.description).includes(normQuery);
      const matchSlug = normalizeSearchQuery(item.slug).includes(normQuery);
      if (!matchTitle && !matchBanca && !matchDesc && !matchSlug) {
        return false;
      }
    }

    return true;
  });
}

/**
 * Carrega itens do cache offline do navegador
 */
export function loadCatalogCache(storage?: Storage): CloudExamCatalogItem[] | null {
  try {
    const s = storage || (typeof window !== 'undefined' ? window.localStorage : null);
    if (!s) return null;
    const raw = s.getItem(CLOUD_CATALOG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // Falha silenciosa de cache
  }
  return null;
}

/**
 * Salva itens no cache offline
 */
export function saveCatalogCache(items: CloudExamCatalogItem[], storage?: Storage): void {
  try {
    const s = storage || (typeof window !== 'undefined' ? window.localStorage : null);
    if (!s) return;
    s.setItem(CLOUD_CATALOG_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Falha silenciosa de cache
  }
}

/**
 * Busca a lista de editais disponíveis (via API Supabase ou fallback local)
 */
export async function fetchCatalogList(
  options: {
    category?: string;
    query?: string;
    fetchImpl?: typeof fetch;
    apiUrl?: string;
    signal?: AbortSignal;
    storage?: Storage;
  } = {}
): Promise<CloudExamCatalogItem[]> {
  const fetchFn = options.fetchImpl || (typeof fetch !== 'undefined' ? fetch : null);
  const { apiUrl, anonKey } = resolveCatalogSupabaseConfig(options.apiUrl);

  let items: CloudExamCatalogItem[] = [];

  if (fetchFn && apiUrl) {
    try {
      const endpoint = `${apiUrl.replace(/\/+$/, '')}/rest/v1/exam_catalog_templates?select=id,slug,title,organizer_banca,exam_year,category,is_premium,version,description,subjects_count,topics_count,published_at&order=published_at.desc`;
      const res = await fetchCatalogWithTimeout(fetchFn, endpoint, anonKey, options.signal);

      if (res.ok) {
        const rows = await res.json();
        if (Array.isArray(rows) && rows.length > 0) {
          items = rows.map((r: any) => ({
            id: r.id || r.slug,
            slug: r.slug,
            title: r.title,
            organizerBanca: r.organizer_banca,
            examYear: Number(r.exam_year),
            category: r.category as ExamCategory,
            isPremium: Boolean(r.is_premium),
            version: r.version || '2026-v1',
            description: r.description || '',
            subjectsCount: Number(r.subjects_count || 0),
            topicsCount: Number(r.topics_count || 0),
            publishedAt: r.published_at || new Date().toISOString(),
          }));
          saveCatalogCache(items, options.storage);
        }
      }
    } catch {
      // Se falhar a requisição de rede, recai sobre o cache local ou builtin
    }
  }

  if (!items.length) {
    const cached = loadCatalogCache(options.storage);
    items = cached && cached.length ? cached : [...BUILTIN_EXAM_CATALOG];
  }

  return filterCatalogItems(items, {
    category: options.category,
    query: options.query,
  });
}

interface RawPresetLike {
  name: string;
  sources?: string[];
  description?: string;
  subjects?: Array<{
    id: string;
    name?: string;
    topics?: Array<{ id: string; name: string }>;
  }>;
}

async function presetBlueprint(
  slug: string,
  presetId: string,
  fetchFn?: typeof fetch | null,
  signal?: AbortSignal
): Promise<ExamCatalogBlueprint | null> {
  let preset: RawPresetLike | null = null;
  if (typeof window !== 'undefined') {
    const loader = fetchFn || (typeof fetch !== 'undefined' ? fetch : null);
    if (!loader) return null;
    try {
      const base =
        typeof document !== 'undefined' && document.baseURI
          ? document.baseURI
          : window.location.origin + '/';
      const url = new URL(`catalog/${encodeURIComponent(presetId)}.json`, base).href;
      const res = await loader(url, { method: 'GET', signal });
      if (!res.ok) return null;
      preset = (await res.json()) as RawPresetLike;
    } catch {
      return null;
    }
  } else {
    // Mantém os testes unitários em Node independentes de HTTP, sem puxar o catálogo para o bundle do navegador.
    const modulePath = ['..', '..', 'domain', 'exams', 'exam-presets.js'].join('/');
    const { getExamPreset } = (await import(modulePath)) as {
      getExamPreset: (id: string) => RawPresetLike | null;
    };
    preset = getExamPreset(presetId);
  }
  if (!preset) return null;
  return {
    id: slug,
    name: preset.name,
    version: '2026-v2',
    sources: [...(preset.sources || [])],
    description: preset.description,
    subjects: (preset.subjects || []).map(subject => ({
      id: subject.id,
      name: subject.name || '',
      topics: (subject.topics || []).map(topic => ({
        id: topic.id,
        name: topic.name,
      })),
    })),
  };
}

/**
 * Busca o blueprint estruturado completo de um concurso
 */
export async function fetchExamBlueprint(
  slug: string,
  options: {
    fetchImpl?: typeof fetch;
    apiUrl?: string;
    signal?: AbortSignal;
  } = {}
): Promise<ExamCatalogBlueprint | null> {
  const fetchFn = options.fetchImpl || (typeof fetch !== 'undefined' ? fetch : null);
  const { apiUrl, anonKey } = resolveCatalogSupabaseConfig(options.apiUrl);

  if (fetchFn && apiUrl) {
    try {
      const endpoint = `${apiUrl.replace(/\/+$/, '')}/rest/v1/exam_catalog_templates?slug=eq.${encodeURIComponent(slug)}&select=blueprint_json`;
      const res = await fetchCatalogWithTimeout(fetchFn, endpoint, anonKey, options.signal);

      if (res.ok) {
        const rows = await res.json();
        if (Array.isArray(rows) && rows.length > 0 && rows[0].blueprint_json) {
          return rows[0].blueprint_json as ExamCatalogBlueprint;
        }
      }
    } catch {
      // Falha de rede: recai sobre os blueprints embutidos
    }
  }

  if (BUILTIN_BLUEPRINTS[slug]) {
    return structuredClone(BUILTIN_BLUEPRINTS[slug]);
  }
  const presetId = PRESET_BACKED_BLUEPRINTS[slug];
  if (presetId) return presetBlueprint(slug, presetId, fetchFn, options.signal);

  return null;
}

/**
 * Converte o blueprint da nuvem para a estrutura consumida por exam-import-service.ts
 */
export function convertBlueprintToImportPreset(
  item: CloudExamCatalogItem,
  blueprint: ExamCatalogBlueprint
) {
  if (!blueprint || !Array.isArray(blueprint.subjects)) {
    throw new TypeError('Blueprint inválido ou ausente.');
  }

  return Object.freeze({
    id: blueprint.id || item.slug,
    name: blueprint.name || item.title,
    version: blueprint.version || item.version || '2026-v1',
    sources: blueprint.sources && blueprint.sources.length ? blueprint.sources : [item.slug],
    description: blueprint.description || item.description,
    subjects: blueprint.subjects.map(s => ({
      id: s.id,
      name: s.name,
      weight: s.weight ?? 1.0,
      importance: s.importance ?? 1.0,
      topics: (s.topics || []).map(t => ({
        id: t.id,
        name: t.name,
        difficulty: t.difficulty,
        importance: t.importance ?? 1.0,
        examImportanceEstimate: t.examImportanceEstimate ?? t.importance ?? 1.0,
      })),
    })),
  });
}

/**
 * Valida se o usuário tem permissão para importar o edital
 */
export function canUserAccessExam(item: CloudExamCatalogItem, isPro: boolean): boolean {
  if (!item.isPremium) return true;
  return isPro;
}
