// Registra editais novos em todos os pontos do app (idempotente por tag).
import { readFileSync, writeFileSync } from 'node:fs';

const q = v => `'${String(v).replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`;
function patch(path, fn) {
  const raw = readFileSync(path, 'utf8');
  const crlf = raw.includes('\r\n');
  const out = fn(raw.replace(/\r\n/g, '\n'));
  writeFileSync(path, crlf ? out.replace(/\n/g, '\r\n') : out);
}
function insertBefore(s, anchor, text, from = 0) {
  const i = s.indexOf(anchor, from);
  if (i < 0) throw new Error(`âncora não achada: ${anchor.slice(0, 50)}`);
  return s.slice(0, i) + text + s.slice(i);
}

/**
 * exam = { tag, name, shortLabel, source, sourceLabel, institution, badge, year, role, description,
 *          profile: { totalQuestions, scoringNote, disciplines: { nome: questões } },
 *          cloud: { title, banca, category, description, publishedAt, replaces? } }
 */
export function register(exams, counts) {
  assertNoTagPrefix(exams);
  patch('src/domain/exams/exam-constants.ts', s => {
    for (const e of exams) {
      if (s.includes(`'${e.source}': Object.freeze`)) continue;
      // sem a tag em EXAM_TAGS, o catálogo descarta os tópicos e o preset sai vazio
      if (!s.includes(`: '${e.tag}',\n`))
        s = insertBefore(
          s,
          '\n});\nexport const EXAM_TAG_LABELS',
          `\n  ${e.tag.toUpperCase().replace(/-/g, '_')}: ${q(e.tag)},`
        );
      const labelsAt = s.indexOf('export const EXAM_TAG_LABELS');
      s = insertBefore(s, '\n});', `\n  ${q(e.tag)}: ${q(e.shortLabel)},`, labelsAt);
      s = insertBefore(
        s,
        '\n});\n/** Sigla',
        `\n  ${q(e.source)}: Object.freeze({\n    institution: ${q(e.institution)},\n    year: ${e.year},\n    role: ${q(e.role)},\n    official: true,\n    label: ${q(e.sourceLabel)},\n  }),`
      );
      const badgesAt = s.indexOf('export const INSTITUTION_BADGES');
      const badgesEnd = s.indexOf('\n});', badgesAt);
      if (
        !s.slice(badgesAt, badgesEnd).includes(`  ${e.institution}:`) &&
        !s.slice(badgesAt, badgesEnd).includes(`  '${e.institution}':`)
      )
        s =
          s.slice(0, badgesEnd) +
          `\n  ${/^[a-z]+$/.test(e.institution) ? e.institution : q(e.institution)}: ${q(e.badge)},` +
          s.slice(badgesEnd);
    }
    return s;
  });
  patch('src/domain/exams/exam-presets.ts', s => {
    for (const e of exams) {
      if (s.includes(`    ${q(e.tag)},\n    ${q(e.name)},`)) continue;
      s = insertBefore(
        s,
        "  Object.freeze({\n    id: 'empty',",
        `  preset(\n    ${q(e.tag)},\n    ${q(e.name)},\n    [${q(e.tag)}],\n    [${q(e.source)}],\n    ${q(e.description)}\n  ),\n`
      );
    }
    return s;
  });
  patch('src/domain/exams/exam-preset-options.ts', s => {
    for (const e of exams)
      if (!s.includes(`id: ${q(e.tag)}`))
        s = insertBefore(
          s,
          "  Object.freeze({ id: 'empty'",
          `  Object.freeze({ id: ${q(e.tag)}, name: ${q(e.name)} }),\n`
        );
    return s;
  });
  patch('src/domain/exams/edital-page-ids.ts', s => {
    for (const e of exams)
      if (!s.includes(`  ${q(e.tag)},\n`)) s = insertBefore(s, '] as const;', `  ${q(e.tag)},\n`);
    return s;
  });
  patch('sitemap.xml', s => {
    for (const e of exams) {
      const loc = `<loc>https://extratoestudos.com.br/editais/${e.tag}</loc>`;
      if (!s.includes(loc))
        s = insertBefore(
          s,
          '</urlset>',
          `  <url>\n    ${loc}\n    <changefreq>monthly</changefreq>\n    <priority>0.7</priority>\n  </url>\n`
        );
    }
    return s;
  });
  const pp = 'src/domain/exams/exam-profiles-data.json';
  const prof = JSON.parse(readFileSync(pp, 'utf8'));
  for (const e of exams) {
    const d = e.profile.disciplines;
    const sum = Object.values(d).reduce((n, v) => n + v, 0);
    if (sum !== e.profile.totalQuestions)
      throw new Error(`${e.tag}: soma ${sum} ≠ ${e.profile.totalQuestions}`);
    prof[e.source] = {
      label: `${e.name} ${e.year}`,
      totalQuestions: e.profile.totalQuestions,
      totalObjectivePoints: Object.entries(d).reduce(
        (n, [k, v]) => n + v * (e.profile.weights?.[k] || 1),
        0
      ),
      scoringNote: e.profile.scoringNote,
      disciplines: Object.fromEntries(
        Object.entries(d).map(([k, v]) => [
          k,
          {
            questions: v,
            questionWeight: e.profile.weights?.[k] || 1,
            totalPoints: v * (e.profile.weights?.[k] || 1),
          },
        ])
      ),
    };
  }
  writeFileSync(pp, JSON.stringify(prof, null, 2) + '\n');
  patch('src/application/subjects/cloud-catalog-service.ts', s => {
    for (const e of exams) {
      const slugId = e.source;
      const c = counts[e.tag];
      const entry = `  {\n    id: ${q(slugId)},\n    slug: ${q(slugId)},\n    title: ${q(e.cloud.title)},\n    organizerBanca: ${q(e.cloud.banca)},\n    examYear: ${e.year},\n    category: ${q(e.cloud.category)},\n    isPremium: false,\n    version: '2026-v2',\n    description: ${q(e.cloud.description)},\n    subjectsCount: ${c.subjects},\n    topicsCount: ${c.topics},\n    publishedAt: ${q(e.cloud.publishedAt)},\n  },\n`;
      const existing = s.indexOf(`  {\n    id: ${q(slugId)},`);
      if (existing >= 0) {
        const end = s.indexOf('\n  },\n', existing) + 6;
        s = s.slice(0, existing) + entry + s.slice(end);
      } else {
        const at = s.indexOf('export const BUILTIN_EXAM_CATALOG');
        s = insertBefore(s, '\n];', '\n' + entry.replace(/\n$/, ''), at);
      }
      const mapAt = s.indexOf('const PRESET_BACKED_BLUEPRINTS');
      if (!s.slice(mapAt, s.indexOf('\n};', mapAt)).includes(`${q(slugId)}:`))
        s = insertBefore(s, '\n};', `\n  ${q(slugId)}: ${q(e.tag)},`, mapAt);
    }
    return s;
  });
}

/** Contagem de matérias e tópicos por tag no catálogo. */
/** As métricas casam fonte por startsWith(tag): uma tag não pode ser prefixo da fonte de outro edital do catálogo. */
export function assertNoTagPrefix(exams) {
  const data = JSON.parse(readFileSync('src/domain/exams/exam-catalog-data.json', 'utf8'));
  const tags = new Set([...data.examTags.map(t => t.id), ...exams.map(e => e.tag)]);
  const sources = new Set(exams.map(e => e.source));
  for (const s of data.subjects) {
    for (const k of Object.keys(s.examMetrics || {})) sources.add(k);
    for (const t of s.topics) for (const r of t.sourceRefs || []) sources.add(r);
  }
  const bad = [];
  for (const tag of tags)
    for (const src of sources)
      if (src.startsWith(`${tag}-`) && !/^\d{4}$/.test(src.slice(tag.length + 1)))
        bad.push(`${tag} → ${src}`);
  if (bad.length)
    throw new Error(`tag é prefixo de outra fonte (renomeie uma delas):\n  ${bad.join('\n  ')}`);
}

export function countsFor(data, tags) {
  return Object.fromEntries(
    tags.map(tag => {
      const subjects = data.subjects.filter(s => s.topics.some(t => t.examTags.includes(tag)));
      return [
        tag,
        {
          subjects: subjects.length,
          topics: subjects.reduce(
            (n, s) => n + s.topics.filter(t => t.examTags.includes(tag)).length,
            0
          ),
        },
      ];
    })
  );
}

/** Tira do catálogo builtin da nuvem uma entrada antiga (lista e blueprint) que um edital novo substitui. */
export function removeBuiltin(slugId) {
  patch('src/application/subjects/cloud-catalog-service.ts', s => {
    const item = s.indexOf(`  {\n    id: '${slugId}',`);
    if (item >= 0) s = s.slice(0, item) + s.slice(s.indexOf('\n  },\n', item) + 6);
    const bp = s.indexOf(`  '${slugId}': {\n    id: '${slugId}',`);
    if (bp >= 0) {
      // fecha no primeiro "\n  }," com a mesma indentação depois do início
      const end = s.indexOf('\n  },\n', bp) + 6;
      s = s.slice(0, bp) + s.slice(end);
    }
    return s;
  });
}
