// Работа без интернета: все файлы приложения лежат в памяти телефона.
// Личных данных здесь нет. VERSION и FILES обновляет tools/update-sw.mjs.
const VERSION = '20605b2c14';
const FILES = [
  'art/activity.svg',
  'art/applications.svg',
  'art/books.svg',
  'art/cases.svg',
  'art/certs.svg',
  'art/course.svg',
  'art/cushion.svg',
  'art/donation.svg',
  'art/expenses.svg',
  'art/gifts.svg',
  'art/ielts.svg',
  'art/job.svg',
  'art/kbju.svg',
  'art/labs.svg',
  'art/linkedin.svg',
  'art/masters.svg',
  'art/metime.svg',
  'art/mosaics.svg',
  'art/paidax.svg',
  'art/phonefree.svg',
  'art/recs.svg',
  'art/sleep.svg',
  'art/teeth.svg',
  'art/vacation.svg',
  'art/wishlist.svg',
  'fonts.css',
  'fonts/old-standard-tt-400-cyrillic-ext.woff2',
  'fonts/old-standard-tt-400-cyrillic.woff2',
  'fonts/old-standard-tt-400-latin-ext.woff2',
  'fonts/old-standard-tt-400-latin.woff2',
  'fonts/old-standard-tt-700-cyrillic-ext.woff2',
  'fonts/old-standard-tt-700-cyrillic.woff2',
  'fonts/old-standard-tt-700-latin-ext.woff2',
  'fonts/old-standard-tt-700-latin.woff2',
  'fonts/pt-sans-400-cyrillic-ext.woff2',
  'fonts/pt-sans-400-cyrillic.woff2',
  'fonts/pt-sans-400-latin-ext.woff2',
  'fonts/pt-sans-400-latin.woff2',
  'fonts/pt-sans-700-cyrillic-ext.woff2',
  'fonts/pt-sans-700-cyrillic.woff2',
  'fonts/pt-sans-700-latin-ext.woff2',
  'fonts/pt-sans-700-latin.woff2',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-512.png',
  'index.html',
  'logic/album.js',
  'logic/backup.js',
  'logic/board.js',
  'logic/calendar.js',
  'logic/dates.js',
  'logic/doc.js',
  'logic/lines.js',
  'logic/migrate.js',
  'logic/money.js',
  'logic/pace.js',
  'logic/progress.js',
  'logic/report.js',
  'logic/results.js',
  'logic/tables.js',
  'logic/today.js',
  'logic/validate.js',
  'logic/week.js',
  'main.js',
  'manifest.webmanifest',
  'storage.js',
  'styles.css',
  'tokens.css',
  'ui/add-entry.js',
  'ui/album.js',
  'ui/device.js',
  'ui/dom.js',
  'ui/entries.js',
  'ui/extras.js',
  'ui/focus.js',
  'ui/goal.js',
  'ui/money.js',
  'ui/note-form.js',
  'ui/prepare.js',
  'ui/results.js',
  'ui/settings.js',
  'ui/stamps.js',
  'ui/tables.js',
  'ui/text.js',
  'ui/today.js',
  'ui/week.js',
  'waves.svg',
];
const CACHE = `bingo-app-${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) =>
    cache.addAll(['./', ...FILES].map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith('bingo-app-') && name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});

// Новая версия включается, только когда об этом попросили в приложении.
self.addEventListener('message', (event) => { if (event.data === 'update') self.skipWaiting(); });

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = request.mode === 'navigate' ? await cache.match('index.html') : await cache.match(request, { ignoreSearch: true });
    return saved ?? fetch(request);
  })());
});
