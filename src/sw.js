// Filled in by vite.config.ts at build time.
const CACHE = 'tally-__VERSION__'
const FILES = [/* files */]

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('tally-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  )
})
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  // Firebase serves its own sign-in pages under /__/, and its data never passes through here.
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/__/')) return
  // Online, the page is always the newest; built files never change under the same name.
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => caches.match(FILES[0])))
  else e.respondWith(caches.match(e.request).then((hit) => hit ?? fetch(e.request)))
})
