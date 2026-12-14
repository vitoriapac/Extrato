const CACHE_NAME = 'studytrack-18253cc50dae';
// Catálogo completo de editais (exam-catalog.bundle.js e chunks/exam-presets-*) é cacheado sob demanda via fetch ao abrir o importador.
const APP_SHELL = [
  './',
  './app',
  './styles/tokens.css?v=18253cc50dae',
  './styles/fonts.css',
  './fonts/fraunces-latin-opsz-normal.woff2',
  './fonts/ibm-plex-sans-latin-400-normal.woff2',
  './fonts/ibm-plex-sans-latin-500-normal.woff2',
  './fonts/ibm-plex-sans-latin-600-normal.woff2',
  './fonts/ibm-plex-mono-latin-400-normal.woff2',
  './fonts/ibm-plex-mono-latin-600-normal.woff2',
  './styles/tailwind.css?v=18253cc50dae',
  './styles/app.css?v=18253cc50dae',
  './styles/print.css',
  './src/theme-bootstrap.js',
  './src/app.bundle.js?v=18253cc50dae',
  './src/chunks/AuthAccountModal-QN7TJVTZ.js',
  './src/chunks/BatchQuestionEntryModal-IUDRRGOZ.js',
  './src/chunks/CalendarActivityModal-JTG3STU5.js',
  './src/chunks/CalendarDayDrawer-5235N7TA.js',
  './src/chunks/CalendarWeekView-LXPDB3TR.js',
  './src/chunks/CareerBenchmarkCard-LTSBY7YG.js',
  './src/chunks/ErrorNotebookView-RRC7PSWS.js',
  './src/chunks/EssayEvolutionCard-ULYBJJX2.js',
  './src/chunks/GuidedTourPopover-MOLIESAG.js',
  './src/chunks/PaywallModal-7XP3I2QX.js',
  './src/chunks/PdfReportPreviewModal-34OYW4SS.js',
  './src/chunks/RecoveryMissionModal-NJLRZEVZ.js',
  './src/chunks/ShiftEnergyCard-XQIMXVR7.js',
  './src/chunks/SimulatedRemediationModal-OEMHD3GP.js',
  './src/chunks/TopicIntelligenceModal-U2PPSDRE.js',
  './src/chunks/VerticalizedSyllabusView-4V3F3WGD.js',
  './src/chunks/WeeklyShareCardModal-56GIQU6N.js',
  './src/chunks/WhatIfSimulatorModal-YEF2W6ZQ.js',
  './src/chunks/chunk-23INB5SB.js',
  './src/chunks/chunk-2K5KFKAE.js',
  './src/chunks/chunk-2PJMTPVA.js',
  './src/chunks/chunk-2WYEVHJK.js',
  './src/chunks/chunk-3R2XA6VM.js',
  './src/chunks/chunk-3ZXHBCZM.js',
  './src/chunks/chunk-5KSNA42C.js',
  './src/chunks/chunk-5VGAL77G.js',
  './src/chunks/chunk-7JMQTMMN.js',
  './src/chunks/chunk-B76WWURQ.js',
  './src/chunks/chunk-BGIRQ7GR.js',
  './src/chunks/chunk-BLVK66UC.js',
  './src/chunks/chunk-CNADQZ7S.js',
  './src/chunks/chunk-D6GII5RM.js',
  './src/chunks/chunk-DFPTU3IW.js',
  './src/chunks/chunk-DSK5EGKP.js',
  './src/chunks/chunk-EPH6HTAM.js',
  './src/chunks/chunk-F3BIX7MZ.js',
  './src/chunks/chunk-FAOPTBVZ.js',
  './src/chunks/chunk-FHTQRLJF.js',
  './src/chunks/chunk-FIL5245C.js',
  './src/chunks/chunk-FODWNU2B.js',
  './src/chunks/chunk-FVLI7VTD.js',
  './src/chunks/chunk-H4AUGXVY.js',
  './src/chunks/chunk-HI3WWJPO.js',
  './src/chunks/chunk-HQMZ7BY3.js',
  './src/chunks/chunk-HZQIKIN3.js',
  './src/chunks/chunk-IINUULHB.js',
  './src/chunks/chunk-ILNXBPTS.js',
  './src/chunks/chunk-INS32WXV.js',
  './src/chunks/chunk-IODSFSR3.js',
  './src/chunks/chunk-J43MIQ4U.js',
  './src/chunks/chunk-JKNWRMWW.js',
  './src/chunks/chunk-K35S7YJY.js',
  './src/chunks/chunk-LHE6OFOB.js',
  './src/chunks/chunk-M3GOBJBF.js',
  './src/chunks/chunk-MQBCZF65.js',
  './src/chunks/chunk-MSQVBDLN.js',
  './src/chunks/chunk-NEGFS7ZN.js',
  './src/chunks/chunk-NW34TV6A.js',
  './src/chunks/chunk-OFC7NYGD.js',
  './src/chunks/chunk-OPJQFDTH.js',
  './src/chunks/chunk-OTQA7W3W.js',
  './src/chunks/chunk-OTRHJ3S4.js',
  './src/chunks/chunk-OZ4XY5OC.js',
  './src/chunks/chunk-PDBBDQXZ.js',
  './src/chunks/chunk-QFBDLBSN.js',
  './src/chunks/chunk-R23AW7S5.js',
  './src/chunks/chunk-RLLOFEDZ.js',
  './src/chunks/chunk-RPEWLTIC.js',
  './src/chunks/chunk-SASTW6EE.js',
  './src/chunks/chunk-SSJ2TEDN.js',
  './src/chunks/chunk-SUIAGQ6E.js',
  './src/chunks/chunk-SYEXYXIJ.js',
  './src/chunks/chunk-U2JQVAN3.js',
  './src/chunks/chunk-U3DOETOA.js',
  './src/chunks/chunk-URMXB6LH.js',
  './src/chunks/chunk-VXHN25KP.js',
  './src/chunks/chunk-WOHNZZWV.js',
  './src/chunks/chunk-XG2WUCAH.js',
  './src/chunks/chunk-XSSWLLCW.js',
  './src/chunks/chunk-XVSMQAWJ.js',
  './src/chunks/chunk-Y6N6NZBX.js',
  './src/chunks/chunk-YUJY62NL.js',
  './src/chunks/chunk-Z4IYBCIY.js',
  './src/chunks/exam-profiles-A5SY7QAH.js',
  './src/chunks/first-access-views-UDCTMTT3.js',
  './src/chunks/free-tool-handoff-Q27RPLFT.js',
  './src/chunks/goals-tab-controller-QIJJF7TR.js',
  './src/chunks/mentor-snapshot-Q3RIBG4E.js',
  './src/chunks/onboarding-modal-controller-SZWJUQON.js',
  './src/chunks/pt-BR-GLWS3UCK.js',
  './src/chunks/questions-tab-group-3MKPBMA5.js',
  './src/chunks/weekly-close-modal-controller-PQCYF7H5.js',
  './src/report.bundle.js?v=18253cc50dae',
  './src/help.bundle.js?v=18253cc50dae',
  './src/demo.bundle.js?v=18253cc50dae',
  './src/pwa.js',
  './src/landing.bundle.js?v=18253cc50dae',
  './manifest.webmanifest',
  './icons/app-icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './assets/achievements/allsubjects.png',
  './assets/achievements/coverage50.png',
  './assets/achievements/criticalCoverage.png',
  './assets/achievements/firstSession.png',
  './assets/achievements/hours10.png',
  './assets/achievements/hours100.png',
  './assets/achievements/hours50.png',
  './assets/achievements/mappedExam.png',
  './assets/achievements/q100.png',
  './assets/achievements/q1000.png',
  './assets/achievements/q500.png',
  './assets/achievements/recommendation1.png',
  './assets/achievements/recommendationPositive.png',
  './assets/achievements/reviews25.png',
  './assets/achievements/sim1.png',
  './assets/achievements/sim5.png',
  './assets/achievements/strategist.png',
  './assets/achievements/streak14.png',
  './assets/achievements/streak3.png',
  './assets/achievements/streak30.png',
  './assets/achievements/streak7.png',
  './assets/achievements/subject100.png',
  './assets/achievements/topics10.png',
  './assets/achievements/topics50.png',
];

self.addEventListener('install', event =>
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL.map(url => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  )
);

self.addEventListener('activate', event =>
  event.waitUntil(
    caches
      .keys()
      .then(keys =>
        Promise.all(
          keys
            .filter(key => key !== CACHE_NAME && key !== REMINDER_CACHE)
            .map(key => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  )
);

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== location.origin)
    return;
  if (event.request.mode === 'navigate') {
    const url = new URL(event.request.url);
    event.respondWith(fetch(event.request).catch(() => {
      if (url.pathname === '/app/') {
        url.pathname = '/app';
        return Response.redirect(url.href, 308);
      }
      return caches.match(url.pathname === '/app' ? './app' : './');
    }));
    return;
  }
  event.respondWith(
    caches.match(event.request).then(cached => {
      const network = fetch(event.request).then(response => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy)));
        }
        return response;
      });
      return cached ? (event.waitUntil(network.catch(() => null)), cached) : network;
    })
  );
});

// Local review reminder (Periodic Background Sync, Chrome/Edge with the app installed). The page
// stores only dates; countDue, reminderText and studyNudgeText mirror src/domain/reviews/review-reminder.ts.
const REMINDER_CACHE = 'extrato-reminder';
const REMINDER_TAG = 'extrato-review-reminder';
const reminderKey = name => new URL(name, self.registration.scope).href;

function localToday() {
  const now = new Date();
  const pad = value => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function countDue(digest, today) {
  return {
    reviews: (digest.reviewDates || []).filter(date => date <= today).length,
    flashcards: (digest.flashcardDates || []).filter(date => date <= today).length,
  };
}

function reminderText({ reviews, flashcards }) {
  if (!reviews && !flashcards) return null;
  const parts = [
    reviews ? `${reviews} ${reviews === 1 ? 'revisão de tópico' : 'revisões de tópico'}` : '',
    flashcards ? `${flashcards} ${flashcards === 1 ? 'flashcard' : 'flashcards'}` : '',
  ].filter(Boolean);
  return `${parts.join(' e ')} para hoje. Abra a Revisão de hoje no Extrato.`;
}

function studyNudgeText(digest, today, hour) {
  if (!digest.lastStudyDate || digest.lastStudyDate >= today || hour < 18) return null;
  return 'Nenhum estudo registrado hoje. Abra o plano de hoje no Extrato.';
}

async function remindDueReviews() {
  const cache = await caches.open(REMINDER_CACHE);
  const [digestResponse, lastResponse] = await Promise.all([
    cache.match(reminderKey('__reminder-digest')),
    cache.match(reminderKey('__reminder-last')),
  ]);
  if (!digestResponse) return;
  const today = localToday();
  // At most one notice a day.
  if (lastResponse && (await lastResponse.text()) === today) return;
  const digest = await digestResponse.json();
  const reviewBody = reminderText(countDue(digest, today));
  const body = reviewBody || studyNudgeText(digest, today, new Date().getHours());
  if (!body) return;
  await self.registration.showNotification(reviewBody ? 'Revisão de hoje' : 'Plano de hoje', {
    body,
    tag: REMINDER_TAG,
    icon: 'icons/icon-192.png',
    data: { url: './app#hoje' },
  });
  await cache.put(reminderKey('__reminder-last'), new Response(today));
}

self.addEventListener('periodicsync', event => {
  if (event.tag === REMINDER_TAG) event.waitUntil(remindDueReviews());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || './app#hoje', self.location.href).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
      const open = clients.find(client => new URL(client.url).pathname.startsWith('/app'));
      if (open) return open.navigate(url).then(client => (client || open).focus());
      return self.clients.openWindow(url);
    })
  );
});
