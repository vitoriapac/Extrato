/**
 * Submissão de URLs do sitemap.xml para IndexNow (Bing Webmaster Tools / Yandex / buscadores).
 * Modo padrão (--dry-run): valida sitemap e exibe contagem sem fazer requisições externas.
 * Envio real: INDEXNOW_KEY=<chave> node scripts/submit-indexnow.mjs --submit
 */
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_HOST = 'extratoestudos.com.br';
const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';
const MAX_URLS_PER_BATCH = 10_000;

/**
 * Extrai todas as URLs `<loc>...</loc>` de um sitemap XML.
 * @param {string} xml
 * @returns {string[]}
 */
export function extractSitemapUrls(xml) {
  const urls = [];
  for (const match of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const raw = match[1].trim();
    if (raw) urls.push(raw);
  }
  return urls;
}

/**
 * Monta o payload JSON oficial do protocolo IndexNow.
 * @param {{ host?: string; key: string; keyLocation?: string; urls: readonly string[] }} options
 */
export function buildIndexNowPayload({ host = DEFAULT_HOST, key, keyLocation, urls }) {
  if (!key || !String(key).trim()) {
    throw new Error('INDEXNOW_KEY obrigatoria para gerar payload de envio.');
  }
  const normalizedKey = String(key).trim();
  const resolvedKeyLocation = keyLocation || `https://${host}/${normalizedKey}.txt`;
  return {
    host,
    key: normalizedKey,
    keyLocation: resolvedKeyLocation,
    urlList: [...urls],
  };
}

async function runCli() {
  const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const shouldSubmit = process.argv.includes('--submit');
  const sitemapPath = resolve(projectRoot, 'sitemap.xml');
  const xml = await readFile(sitemapPath, 'utf8');
  const urls = extractSitemapUrls(xml);

  console.log(`IndexNow: ${urls.length} URLs encontradas em sitemap.xml.`);
  if (!urls.length) {
    throw new Error('sitemap.xml vazio.');
  }
  console.log(`Amostra inicial: ${urls.slice(0, 5).join(', ')}`);

  if (!shouldSubmit) {
    console.log('Modo dry-run ativo. Passe --submit com INDEXNOW_KEY=<chave> para enviar.');
    return;
  }

  const key = process.env.INDEXNOW_KEY;
  if (!key) {
    throw new Error('Defina INDEXNOW_KEY antes de executar com --submit.');
  }

  for (let i = 0; i < urls.length; i += MAX_URLS_PER_BATCH) {
    const batch = urls.slice(i, i + MAX_URLS_PER_BATCH);
    const payload = buildIndexNowPayload({
      host: process.env.INDEXNOW_HOST || DEFAULT_HOST,
      key,
      keyLocation: process.env.INDEXNOW_KEY_LOCATION,
      urls: batch,
    });
    const response = await fetch(INDEXNOW_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`Falha no envio IndexNow (${response.status}): ${detail}`);
    }
    console.log(`Lote enviado (${batch.length} URLs): HTTP ${response.status}`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await runCli();
}
