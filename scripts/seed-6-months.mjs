import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

await import('./ts-resolve-hook.mjs');
const { addLocalDays } = await import('../src/core/date-utils.ts');
const { generateDemoData } = await import('../src/demo/demo-generator.ts');
const { serializeBackup } = await import('../src/storage/backup-service.ts');
const { validateBackupData } = await import('../src/storage/backup-validator.ts');

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  let outPath = '.tmp/backup-6-meses.json';
  let today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if ((arg === '--out' || arg === '-o') && argv[i + 1]) {
      outPath = argv[++i];
    } else if (arg.startsWith('--out=')) {
      outPath = arg.slice('--out='.length);
    } else if (arg === '--today' && argv[i + 1]) {
      today = argv[++i];
    } else if (arg.startsWith('--today=')) {
      today = arg.slice('--today='.length);
    } else if (arg === '--help' || arg === '-h') {
      console.log(
        [
          'Uso: node scripts/seed-6-months.mjs [--out <caminho>] [--today YYYY-MM-DD]',
          '',
          'Gera um backup JSON validado (Schema atual) com ~6 meses (190 dias) de histórico realista:',
          '  --out, -o   Caminho do arquivo de saída (padrão: .tmp/backup-6-meses.json)',
          '  --today     Data civil de referência (padrão: hoje em America/Sao_Paulo)',
        ].join('\n')
      );
      process.exit(0);
    }
  }
  return { outPath: resolve(projectRoot, outPath), today };
}

function buildSixMonthScenario(baseScenario) {
  const scenario = structuredClone(baseScenario);
  scenario.meta.seed = 'studytrack-6months-v1';
  scenario.meta.historyDays = 190;
  scenario.meta.description =
    'Cenário denso de 6+ meses (190 dias / 27 semanas) para auditoria analítica.';

  scenario.profile.phases = [
    { name: 'Adaptação', days: [1, 35], weeklyHours: 8 },
    { name: 'Ganho de volume', days: [36, 75], weeklyHours: 11 },
    { name: 'Diagnóstico', days: [76, 115], weeklyHours: 13 },
    { name: 'Queda temporária', days: [116, 145], weeklyHours: 9 },
    { name: 'Recuperação estratégica', days: [146, 190], weeklyHours: 14 },
  ];

  scenario.targets = {
    ...scenario.targets,
    studySessions: 320,
    studyQuestions: 3600,
    simulations: 14,
    essays: 12,
    weeklyCloses: 24,
    recommendations: 24,
    reviews: 75,
  };

  const simAccuracies = [54, 57, 60, 62, 65, 67, 66, 69, 71, 73, 75, 78, 80, 82];
  scenario.simulations = simAccuracies.map((accuracyPct, index) => ({
    index: index + 1,
    dayOffset: -182 + index * 13,
    accuracyPct,
  }));

  scenario.essays = {
    scores: [62, 66, 68, 70, 72, 74, 73, 77, 79, 81, 83, 86],
    dayOffsets: [-180, -165, -150, -135, -120, -105, -90, -75, -60, -45, -30, -12],
  };

  scenario.questions.monthlyAccuracyPct = [56, 61, 66, 70, 68, 74, 79];

  scenario.goals.history = Array.from({ length: 24 }, (_, idx) => {
    const week = idx + 1;
    const plannedMinutes = week <= 5 ? 480 : week <= 10 ? 660 : 780;
    const dip = week >= 16 && week <= 19 ? 0.72 : 0.92;
    const actualMinutes = Math.round(plannedMinutes * (dip + ((idx % 3) - 1) * 0.06));
    return { week, plannedMinutes, actualMinutes };
  });

  scenario.weeklyClose = {
    strategicFocusPct: [
      48, 51, 54, 56, 55, 59, 62, 60, 64, 67, 65, 68, 70, 66, 63, 61, 65, 69, 72, 74, 73, 76, 78,
      81,
    ],
  };

  scenario.readinessHistory = [46, 50, 54, 57, 61, 60, 64, 67, 65, 69, 72, 75];
  return scenario;
}

function enrichAnalyticalState(state, today, scenario) {
  const subjects = state.subjects || [];
  const sessions = state.studySessions || [];

  // 1. Registro de sono nos últimos 90 dias (permite correlação Sono × Rendimento).
  const qualities = ['good', 'good', 'ok', 'good', 'poor', 'ok', 'good', 'poor', 'good', 'ok'];
  state.sleepLog = Array.from({ length: 90 }, (_, idx) => {
    const date = addLocalDays(today, idx - 89);
    return { date, quality: qualities[idx % qualities.length] };
  });

  // 2. Diário de aprendizagem vinculado às 16 sessões mais recentes.
  const recentSessions = [...sessions]
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .slice(0, 16);
  const journalTags = ['entendi', 'duvida', 'pegadinha', 'revisar', 'estrategia'];
  const difficulties = ['easy', 'medium', 'hard'];
  const energies = ['high', 'normal', 'low'];
  state.learningJournal = recentSessions.map((session, idx) => ({
    id: `seed-journal-${idx + 1}`,
    localDate: session.date,
    sessionId: session.id,
    subjectId: session.subjectId || null,
    topicId: session.topicId || null,
    note: `Síntese da sessão ${idx + 1}: revisei pontos de incidência alta da banca e anotei pegadinhas recorrentes.`,
    nextStep:
      idx % 2 === 0 ? 'Refazer bateria de 15 questões em 7 dias' : 'Revisar resumo e artigos-chave',
    tags: [journalTags[idx % journalTags.length], journalTags[(idx + 2) % journalTags.length]],
    difficultyRating: difficulties[idx % difficulties.length],
    energyRating: energies[idx % energies.length],
    createdAt: session.endedAt || `${session.date}T12:00:00.000Z`,
  }));

  // 3. Pontos de parada (bookmarks) em até 3 tópicos ainda em andamento.
  const inProgressTopics = subjects
    .flatMap(subject => (subject.topics || []).map(topic => ({ subject, topic })))
    .filter(({ topic }) => topic.status === 'Em andamento' && !topic.archived)
    .slice(0, 3);
  const bookmarkTemplates = [
    {
      resourceType: 'pdf',
      label: 'Aula 04 - Questões Comentadas.pdf',
      currentUnit: 48,
      totalUnits: 120,
    },
    { resourceType: 'video', label: 'Bloco 02 - Revisão Dirigida', currentUnit: 3, totalUnits: 8 },
    { resourceType: 'law', label: 'Lei Seca Comentada', positionText: 'Art. 37, § 6º' },
  ];
  inProgressTopics.forEach(({ topic }, idx) => {
    const tpl = bookmarkTemplates[idx % bookmarkTemplates.length];
    topic.bookmark = {
      ...tpl,
      updatedAt: `${addLocalDays(today, -idx)}T14:00:00.000Z`,
    };
  });

  // 4. Caderno de Lei Seca e Jurisprudência com itens reais para revisão.
  const findSubject = (...needles) =>
    needles
      .map(needle =>
        subjects.find(s =>
          String(s.name || '')
            .toLowerCase()
            .includes(needle)
        )
      )
      .find(Boolean) || null;
  const sLaw =
    findSubject('compliance', 'legisla', 'ética', 'etica', 'banc', 'consumidor', 'direito') ||
    subjects[0];
  const sTech = findSubject('inform', 'dados', 'tecnologia', 'ti') || sLaw;

  state.lawNotebook = [
    {
      id: 'seed-law-1',
      name: 'Constituição Federal (Arts. 5º e 37)',
      subjectId: sLaw?.id || null,
      startArticle: 5,
      endArticle: 41,
      hotArticles: 'Art. 5º, inc. LXXVIII; Art. 37, caput e § 6º',
      topicIds: sLaw?.topics?.slice(0, 2).map(t => t.id) || [],
    },
    {
      id: 'seed-law-2',
      name: 'Código de Defesa do Consumidor (Lei 8.078/90)',
      subjectId: sLaw?.id || null,
      startArticle: 1,
      endArticle: 54,
      hotArticles: 'Arts. 6º, 14, 39 e 51',
      topicIds: sLaw?.topics?.slice(0, 1).map(t => t.id) || [],
    },
    {
      id: 'seed-law-3',
      name: 'LGPD (Lei 13.709/2018)',
      subjectId: sTech?.id || null,
      startArticle: 1,
      endArticle: 22,
      hotArticles: 'Arts. 5º, 7º, 11 e 46',
      topicIds: sTech?.topics?.slice(0, 1).map(t => t.id) || [],
    },
  ];

  state.jurisprudenceNotebook = [
    {
      id: 'seed-juris-1',
      kind: 'sumula_stj',
      code: 'Súmula 297 STJ',
      title: 'Aplicação do CDC às instituições financeiras',
      thesisSummary: 'O Código de Defesa do Consumidor é aplicável às instituições financeiras.',
      subjectId: sLaw?.id || null,
      topicId: sLaw?.topics?.[0]?.id || null,
      laps: 2,
      lastReadAt: addLocalDays(today, -12),
      nextReviewDate: addLocalDays(today, -1),
    },
    {
      id: 'seed-juris-2',
      kind: 'sumula_stj',
      code: 'Súmula 479 STJ',
      title: 'Responsabilidade objetiva dos bancos por fortuito interno',
      thesisSummary:
        'As instituições financeiras respondem objetivamente pelos danos gerados por fortuito interno relativo a fraudes e delitos praticados por terceiros no âmbito de operações bancárias.',
      subjectId: sLaw?.id || null,
      topicId: sLaw?.topics?.[0]?.id || null,
      laps: 1,
      lastReadAt: addLocalDays(today, -8),
      nextReviewDate: addLocalDays(today, 2),
    },
    {
      id: 'seed-juris-3',
      kind: 'informativo_stf',
      code: 'Info 1120 STF',
      title: 'Direito à proteção de dados pessoais como garantia autônoma',
      thesisSummary:
        'A proteção de dados pessoais exige base legal específica e observância dos princípios da finalidade e necessidade.',
      subjectId: sTech?.id || null,
      topicId: sTech?.topics?.[0]?.id || null,
      laps: 0,
      lastReadAt: addLocalDays(today, -20),
      nextReviewDate: addLocalDays(today, -3),
    },
  ];

  // 5. Redações discursivas estruturadas na Agenda (alimenta EssayEvolutionCard).
  const sEssay = findSubject('redaç', 'redac', 'discurs') || sLaw;
  const essayThemes = [
    'Open Finance e inclusão financeira no Brasil',
    'Segurança cibernética e proteção de dados no setor bancário',
    'ESG e crédito sustentável em bancos públicos',
    'Educação financeira como política de redução do superendividamento',
    'Inovação no sistema de pagamentos instantâneos (PIX)',
    'Compliance, prevenção à lavagem de dinheiro e ética corporativa',
    'Inteligência artificial no atendimento e concessão de crédito',
    'Papel dos bancos públicos no desenvolvimento regional',
    'Fraudes digitais e responsabilidade objetiva das instituições',
    'Digitalização de serviços e acessibilidade para idosos',
    'Finanças verdes e descarbonização da economia',
    'Cibersegurança e confiança institucional no sistema financeiro',
  ];
  const essayItems = (scenario?.essays?.dayOffsets || []).map((offset, idx) => {
    const date = addLocalDays(today, offset);
    const score = scenario.essays.scores[idx] ?? 75;
    const grammarErrors = Math.max(1, Math.round((100 - score) / 5));
    return {
      id: `seed-essay-cal-${idx + 1}`,
      date,
      kind: 'essay',
      title: `Redação ${idx + 1}`,
      reviewType: '—',
      subjectId: sEssay?.id || null,
      topicId: sEssay?.topics?.[idx % Math.max(1, sEssay?.topics?.length || 1)]?.id || null,
      status: 'Concluído',
      startTime: '09:00',
      estimatedMinutes: 60,
      essayTheme: essayThemes[idx % essayThemes.length],
      essayKind: 'redacao',
      essayScoringMode: 'padrao',
      essayStatus: 'graded',
      essayScore: score,
      essayMaxScore: 100,
      essayLinesWritten: 28 + (idx % 3),
      essayGrammarErrors: grammarErrors,
      essayContent: Math.min(100, score + 2),
      essayStructure: Math.max(50, score - 1),
      essayLanguage: Math.max(50, score - 2),
      createdAt: `${date}T09:00:00.000Z`,
    };
  });
  state.calendar = [...(state.calendar || []), ...essayItems];

  state.readinessSnapshots = (state.readinessSnapshots || []).map((item, index) => ({
    ...item,
    id: `seed-6m-readiness-${index + 1}`,
  }));
  state.weeklyCloseSnapshots = (state.weeklyCloseSnapshots || []).map((item, index) => ({
    ...item,
    id: String(item.id || '').startsWith('demo-') ? `seed-6m-close-${index + 1}` : item.id,
  }));

  return state;
}

async function main() {
  const { outPath, today } = parseArgs(process.argv.slice(2));
  const baseRaw = await readFile(resolve(projectRoot, 'src/demo/demo-scenario.json'), 'utf8');
  const baseScenario = JSON.parse(baseRaw);
  const scenario6m = buildSixMonthScenario(baseScenario);

  const generated = generateDemoData({
    seed: scenario6m.meta.seed,
    today,
    demoScenario: scenario6m,
  });
  enrichAnalyticalState(generated, today, scenario6m);

  const validation = validateBackupData(generated);
  if (!validation.valid) {
    console.error('Falha na validação do backup gerado:', validation.message);
    process.exit(1);
  }

  const json = serializeBackup(validation.normalized, { space: 2 });
  await mkdir(dirname(outPath), { recursive: true });
  await writeFile(outPath, json, 'utf8');

  const s = validation.normalized;
  const totalTopics = s.subjects.reduce((acc, subj) => acc + (subj.topics?.length || 0), 0);
  const totalQuestions = s.questoes.reduce((acc, q) => acc + (Number(q.resolved) || 0), 0);
  const sizeKb = Math.round(Buffer.byteLength(json, 'utf8') / 1024);

  console.log('Backup de 6+ meses gerado e validado com sucesso!');
  console.log(`- Arquivo: ${outPath} (${sizeKb} KB, Schema v${validation.version})`);
  console.log(
    `- Janela: ${addLocalDays(today, -(scenario6m.meta.historyDays - 1))} até ${today} (${scenario6m.meta.historyDays} dias)`
  );
  console.log(`- Disciplinas / Tópicos: ${s.subjects.length} / ${totalTopics}`);
  console.log(`- Sessões de estudo: ${s.studySessions.length}`);
  console.log(`- Questões registradas: ${totalQuestions} (${s.questoes.length} lotes)`);
  console.log(`- Simulados / Provas históricas: ${s.simulados.length} / ${s.exams.length}`);
  console.log(`- Revisões / Flashcards: ${s.reviewAgenda.length} / ${s.errorFlashcards.length}`);
  console.log(
    `- Fechamentos semanais / Recomendações: ${s.weeklyCloseSnapshots.length} / ${s.recommendationFeedback.length}`
  );
  console.log(
    `- Sono / Diário / Leis / Jurisprudência: ${s.sleepLog.length} / ${s.learningJournal.length} / ${s.lawNotebook.length} / ${s.jurisprudenceNotebook.length}`
  );
  console.log(
    'Como carregar no app: abra "Dados" no cabeçalho -> "Restaurar / Importar backup" e selecione este arquivo.'
  );
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
