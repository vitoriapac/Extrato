import { execFileSync } from 'node:child_process';
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const distRoot = resolve(projectRoot, 'dist');
const skipCompile = process.argv.includes('--skip-compile');

const ROOT_FILES = [
  'manifest.webmanifest',
  'service-worker.js',
  'robots.txt',
  'sitemap.xml',
  'llms.txt',
  'ajuda.html',
  'privacidade.html',
  'termos.html',
  'mentor.html',
  'descadastrar.html',
  '404.html',
];

const SRC_RUNTIME_FILES = [
  'src/theme-bootstrap.js',
  'src/pwa.js',
  'src/edital-index-search.js',
  'src/app.bundle.js',
  'src/landing.bundle.js',
  'src/analytics.bundle.js',
  'src/exam-catalog.bundle.js',
  'src/report.bundle.js',
  'src/help.bundle.js',
  'src/demo.bundle.js',
  'src/tools.bundle.js',
  'src/mentor.bundle.js',
  'src/descadastrar.js',
  'src/status-check.js',
];

const STYLE_FILES = [
  'styles/tokens.css',
  'styles/fonts.css',
  'styles/tailwind.css',
  'styles/app.css',
  'styles/print.css',
  'styles/public-pages.css',
];

// src/chunks: pedaços do app (ESM com divisão de código), nomes com hash.
const STATIC_DIRECTORIES = [
  'icons',
  'fonts',
  'assets/landing',
  'assets/og',
  'assets/achievements',
  'src/chunks',
];

// app.css e tailwind.css sempre levam ?v=<hash> (ver build.mjs): cache de 1 ano. Os demais CSS
// aparecem sem versão nas páginas públicas, então ficam com cache curto.
const cloudflareHeaders = csp => `/*
  Content-Security-Policy: ${csp}; frame-ancestors 'none'
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  X-Frame-Options: DENY
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()

/src/*.bundle.js
  Cache-Control: public, max-age=31536000, immutable

/src/chunks/*
  Cache-Control: public, max-age=31536000, immutable

/styles/app.css
  Cache-Control: public, max-age=31536000, immutable

/styles/tailwind.css
  Cache-Control: public, max-age=31536000, immutable

/styles/tokens.css
  Cache-Control: public, max-age=3600, stale-while-revalidate=86400

/styles/fonts.css
  Cache-Control: public, max-age=3600, stale-while-revalidate=86400

/styles/print.css
  Cache-Control: public, max-age=3600, stale-while-revalidate=86400

/styles/public-pages.css
  Cache-Control: public, max-age=3600, stale-while-revalidate=86400

/assets/*
  Cache-Control: public, max-age=86400, stale-while-revalidate=604800

/catalog/*
  Cache-Control: public, max-age=86400, stale-while-revalidate=604800

/icons/*
  Cache-Control: public, max-age=86400, stale-while-revalidate=604800

/fonts/*
  Cache-Control: public, max-age=31536000, immutable

/service-worker.js
  Cache-Control: no-cache, no-store, must-revalidate
`;

async function collectFilesRecursively(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await collectFilesRecursively(fullPath)));
    } else {
      results.push(fullPath);
    }
  }
  return results;
}

export async function buildProductionDist({
  rootDir = projectRoot,
  outDir = distRoot,
  compile = !skipCompile,
} = {}) {
  if (compile) {
    execFileSync(process.execPath, [resolve(rootDir, 'scripts/build.mjs')], {
      cwd: rootDir,
      stdio: 'inherit',
    });
  }

  await rm(outDir, { recursive: true, force: true });
  await mkdir(resolve(outDir, 'src'), { recursive: true });
  await mkdir(resolve(outDir, 'styles'), { recursive: true });

  for (const relPath of [...ROOT_FILES, ...SRC_RUNTIME_FILES, ...STYLE_FILES]) {
    const srcPath = resolve(rootDir, relPath);
    const destPath = resolve(outDir, relPath);
    await cp(srcPath, destPath);
  }

  await cp(resolve(rootDir, 'index.html'), resolve(outDir, 'app.html'));
  await cp(resolve(rootDir, 'landing.html'), resolve(outDir, 'index.html'));
  await cp(resolve(rootDir, 'analytics.html'), resolve(outDir, 'analytics.html'));

  for (const dirName of STATIC_DIRECTORIES) {
    const srcDir = resolve(rootDir, dirName);
    const destDir = resolve(outDir, dirName);
    await cp(srcDir, destDir, { recursive: true });
  }

  execFileSync(
    process.execPath,
    [
      '--import',
      './scripts/ts-resolve-hook.mjs',
      resolve(rootDir, 'scripts/build-edital-pages.mjs'),
      outDir,
    ],
    { cwd: rootDir, stdio: 'inherit' }
  );

  execFileSync(
    process.execPath,
    [
      '--import',
      './scripts/ts-resolve-hook.mjs',
      resolve(rootDir, 'scripts/build-guide-pages.mjs'),
      outDir,
    ],
    { cwd: rootDir, stdio: 'inherit' }
  );

  execFileSync(
    process.execPath,
    [
      '--import',
      './scripts/ts-resolve-hook.mjs',
      resolve(rootDir, 'scripts/build-tool-pages.mjs'),
      outDir,
    ],
    { cwd: rootDir, stdio: 'inherit' }
  );

  execFileSync(
    process.execPath,
    [
      '--import',
      './scripts/ts-resolve-hook.mjs',
      resolve(rootDir, 'scripts/build-catalog-presets.mjs'),
      outDir,
    ],
    { cwd: rootDir, stdio: 'inherit' }
  );

  await writeFile(resolve(outDir, '.nojekyll'), '', 'utf8');
  const indexHtml = await readFile(resolve(rootDir, 'index.html'), 'utf8');
  const csp = indexHtml.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1];
  if (!csp) throw new Error('CSP nao encontrada em index.html; _headers nao pode ser gerado.');
  await writeFile(resolve(outDir, '_headers'), cloudflareHeaders(csp), 'utf8');

  const packagedFiles = await collectFilesRecursively(outDir);
  const leakedSourceFiles = packagedFiles.filter(filePath =>
    ['.ts', '.tsx', '.map'].includes(extname(filePath).toLowerCase())
  );

  if (leakedSourceFiles.length > 0) {
    throw new Error(
      `Falha de segurança no empacotamento: arquivos de código-fonte detectados em dist/: ${leakedSourceFiles.join(', ')}`
    );
  }

  let totalBytes = 0;
  for (const filePath of packagedFiles) {
    const fileStat = await stat(filePath);
    totalBytes += fileStat.size;
  }

  return {
    outDir,
    fileCount: packagedFiles.length,
    totalBytes,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const summary = await buildProductionDist();
  const sizeMb = (summary.totalBytes / (1024 * 1024)).toFixed(2);
  console.log(
    `Pacote de produção fechado gerado em ${summary.outDir} (${summary.fileCount} arquivos, ${sizeMb} MB, zero arquivos .ts/.tsx expostos).`
  );
}
