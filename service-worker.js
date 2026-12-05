const CACHE_NAME = 'studytrack-65951e3a659e';
const APP_SHELL = [
  './',
  './app',
  './styles/tokens.css',
  './styles/fonts.css',
  './fonts/fraunces-latin-opsz-normal.woff2',
  './fonts/ibm-plex-sans-latin-400-normal.woff2',
  './fonts/ibm-plex-sans-latin-500-normal.woff2',
  './fonts/ibm-plex-sans-latin-600-normal.woff2',
  './fonts/ibm-plex-mono-latin-400-normal.woff2',
  './fonts/ibm-plex-mono-latin-600-normal.woff2',
  './styles/tailwind.css?v=65951e3a659e',
  './styles/app.css?v=65951e3a659e',
  './styles/print.css',
  './src/theme-bootstrap.js',
  './src/app.bundle.js?v=65951e3a659e',
  './src/chunks/BatchQuestionEntryModal-BCWUUQLF.js',
  './src/chunks/CalendarActivityModal-VKNGGJGI.js',
  './src/chunks/CalendarDayDrawer-NVPTBNK5.js',
  './src/chunks/CalendarWeekView-35GUBIZG.js',
  './src/chunks/CareerBenchmarkCard-D3G4XSFR.js',
  './src/chunks/ErrorNotebookView-KKWJU4FT.js',
  './src/chunks/EssayEvolutionCard-XRFH4G4K.js',
  './src/chunks/RecoveryMissionModal-LAXUNAX7.js',
  './src/chunks/ShiftEnergyCard-TS3DKRQ6.js',
  './src/chunks/SimulatedRemediationModal-MERXKXFS.js',
  './src/chunks/TopicIntelligenceModal-QQ7CMP7V.js',
  './src/chunks/VerticalizedSyllabusView-ISCLMLYA.js',
  './src/chunks/WhatIfSimulatorModal-RKO3CUT3.js',
  './src/chunks/chunk-2WYEVHJK.js',
  './src/chunks/chunk-4KKR4DMH.js',
  './src/chunks/chunk-5EDNDXNS.js',
  './src/chunks/chunk-5KDXWL73.js',
  './src/chunks/chunk-AK3U5TCW.js',
  './src/chunks/chunk-AZHE2DHE.js',
  './src/chunks/chunk-CXA26EGY.js',
  './src/chunks/chunk-DF3WUE4E.js',
  './src/chunks/chunk-EPH6HTAM.js',
  './src/chunks/chunk-F54T62JK.js',
  './src/chunks/chunk-FGVLQL72.js',
  './src/chunks/chunk-HLRIG5RC.js',
  './src/chunks/chunk-ICIGIEWB.js',
  './src/chunks/chunk-IINUULHB.js',
  './src/chunks/chunk-INS32WXV.js',
  './src/chunks/chunk-N7U4RPHL.js',
  './src/chunks/chunk-OCPREWWR.js',
  './src/chunks/chunk-ORUAPLZQ.js',
  './src/chunks/chunk-OTRHJ3S4.js',
  './src/chunks/chunk-QCCDSMFV.js',
  './src/chunks/chunk-QMXWQXQR.js',
  './src/chunks/chunk-QUVMEMHW.js',
  './src/chunks/chunk-S2VH3WUU.js',
  './src/chunks/chunk-SUIAGQ6E.js',
  './src/chunks/chunk-U2JQVAN3.js',
  './src/chunks/chunk-U6Q36HBW.js',
  './src/chunks/chunk-UFIZZHGP.js',
  './src/chunks/chunk-Y3KXZAYE.js',
  './src/chunks/chunk-ZDSAPQTZ.js',
  './src/chunks/first-access-views-ALH5NXHW.js',
  './src/chunks/pt-BR-MWLNMO6Z.js',
  './src/report.bundle.js?v=65951e3a659e',
  './src/exam-catalog.bundle.js?v=65951e3a659e',
  './src/help.bundle.js?v=65951e3a659e',
  './src/demo.bundle.js?v=65951e3a659e',
  './src/pwa.js',
  './src/landing.bundle.js?v=65951e3a659e',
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
// stores only due dates; countDue and reminderText mirror src/domain/reviews/review-reminder.ts.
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
  const body = reminderText(countDue(await digestResponse.json(), today));
  if (!body) return;
  await self.registration.showNotification('Revisão de hoje', {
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
