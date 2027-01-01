// Offline copy of the whole book. Network first, so readers get updates; the cache answers when offline.
const CACHE = 'balagha-15';
const FILES = [
  './', 'styles.css', 'motion.css', 'manifest.webmanifest', 'data/book.json', 'data/book2.json', 'fonts/fonts.css',
  'js/theme.js', 'js/app.mjs', 'js/books.mjs', 'js/views.mjs', 'js/render.mjs', 'js/lib.mjs', 'js/exercises.mjs', 'js/store.mjs', 'js/turn.mjs', 'js/motion.mjs',
  'icons/app.svg', 'icons/logo.svg', 'icons/logo-light.svg', 'icons/icon-192.png', 'icons/icon-512.png',
  'fonts/amiri-quran-400-all.woff2', 'fonts/alexandria-400-arabic.woff2', 'fonts/alexandria-400-latin.woff2',
  'fonts/alexandria-600-arabic.woff2', 'fonts/alexandria-600-latin.woff2', 'fonts/alexandria-700-arabic.woff2', 'fonts/alexandria-700-latin.woff2',
  'fonts/noto-naskh-arabic-400-arabic.woff2', 'fonts/noto-naskh-arabic-400-latin.woff2',
  'fonts/noto-naskh-arabic-700-arabic.woff2', 'fonts/noto-naskh-arabic-700-latin.woff2',
];
addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('balagha-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => clients.claim()),
));
addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const fresh = await fetch(e.request, { cache: 'no-cache' }); // revalidate, so an update never mixes old and new files
      if (fresh.ok) e.waitUntil(cache.put(e.request, fresh.clone()));
      return fresh;
    } catch {
      return (await cache.match(e.request, { ignoreSearch: true })) ?? Response.error();
    }
  })());
});
