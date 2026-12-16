import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';

const projectRoot = resolve(
  new URL('..', import.meta.url).pathname.replace(/^\/(?:([A-Za-z]:))/, '$1')
);
const production = process.argv.includes('--dist');
const root = production ? resolve(projectRoot, 'dist') : projectRoot;
const port = Number(process.env.PORT) || 4173;
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};
let devCatalogPromise = null;
async function getDevCatalogMap() {
  if (!devCatalogPromise) {
    devCatalogPromise = (async () => {
      await import('./ts-resolve-hook.mjs');
      const { EXAM_PRESETS } = await import('../src/domain/exams/exam-presets.ts');
      const entries = new Map();
      const index = [];
      for (const preset of EXAM_PRESETS) {
        const subjects = preset.subjects || [];
        index.push({
          id: preset.id,
          name: preset.name,
          version: preset.version,
          examTags: preset.examTags || [],
          sources: preset.sources || [],
          description: preset.description || '',
          subjectCount: subjects.length,
          topicCount: subjects.reduce((sum, s) => sum + (s.topics || []).length, 0),
        });
        entries.set(`${preset.id}.json`, JSON.stringify(preset));
      }
      entries.set('index.json', JSON.stringify(index));
      return entries;
    })().catch(error => {
      devCatalogPromise = null;
      throw error;
    });
  }
  return devCatalogPromise;
}
createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (pathname === '/app/') {
      response.writeHead(308, {
        Location: `/app${new URL(request.url, 'http://localhost').search}`,
      });
      return response.end();
    }
    if (pathname === '/app') {
      response.setHeader('Content-Type', types['.html']);
      return createReadStream(resolve(root, production ? 'app.html' : 'index.html')).pipe(response);
    }
    if (pathname === '/ajuda') {
      response.setHeader('Content-Type', types['.html']);
      return createReadStream(resolve(root, 'ajuda.html')).pipe(response);
    }
    if (pathname === '/privacidade') {
      response.setHeader('Content-Type', types['.html']);
      return createReadStream(resolve(root, 'privacidade.html')).pipe(response);
    }
    if (pathname === '/termos') {
      response.setHeader('Content-Type', types['.html']);
      return createReadStream(resolve(root, 'termos.html')).pipe(response);
    }
    if (pathname === '/analytics') {
      response.setHeader('Content-Type', types['.html']);
      return createReadStream(resolve(root, 'analytics.html')).pipe(response);
    }
    if (!production && pathname.startsWith('/catalog/') && pathname.endsWith('.json')) {
      const slug = pathname.slice('/catalog/'.length);
      if (!/^[a-z0-9-]+\.json$/.test(slug)) {
        response.writeHead(404);
        return response.end('Nao encontrado');
      }
      const catalogMap = await getDevCatalogMap();
      const payload = catalogMap.get(slug);
      if (!payload) {
        response.writeHead(404);
        return response.end('Nao encontrado');
      }
      response.setHeader('Content-Type', types['.json']);
      return response.end(payload);
    }
    // Páginas de editais, guias e ferramentas: dist/ as tem prontas; em desenvolvimento, gere via build-*.mjs.
    if (
      pathname === '/editais' ||
      pathname.startsWith('/editais/') ||
      pathname === '/guias' ||
      pathname.startsWith('/guias/') ||
      pathname === '/ferramentas' ||
      pathname.startsWith('/ferramentas/')
    ) {
      const page = resolve(projectRoot, 'dist', '.' + pathname + '.html');
      if (page.startsWith(resolve(projectRoot, 'dist') + sep)) {
        response.setHeader('Content-Type', types['.html']);
        return createReadStream(page)
          .on('error', () => {
            response.writeHead(404);
            response.end('Nao encontrado');
          })
          .pipe(response);
      }
    }
    let file = resolve(root, '.' + pathname);
    if (file !== root && !file.startsWith(root + sep)) throw new Error('Caminho invalido');
    if ((await stat(file)).isDirectory()) file = resolve(file, 'index.html');
    response.setHeader('Content-Type', types[extname(file)] || 'application/octet-stream');
    createReadStream(file).pipe(response);
  } catch (error) {
    // Igual ao Cloudflare (not_found_handling: 404-page): URL inexistente recebe 404.html.
    response.writeHead(404, { 'Content-Type': types['.html'] });
    createReadStream(resolve(root, '404.html'))
      .on('error', () => response.end('Nao encontrado'))
      .pipe(response);
  }
}).listen(port, '127.0.0.1', () => console.log(`StudyTrack em http://127.0.0.1:${port}`));
