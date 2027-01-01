// 每次发布新版本时修改 VERSION，客户端才会下载更新。
const VERSION = 'shouzhi-2.0.1';
const FILES = [
    './',
    './index.html',
    './manifest.webmanifest',
    './css/app.css',
    './js/app.js',
    './js/lib.js',
    './js/ui.js',
    './js/store.js',
    './js/sync.js',
    './js/qr.js',
    './js/rows.js',
    './js/editor.js',
    './js/scanner.js',
    './js/scan-worker.js',
    './js/views/entry.js',
    './js/views/list.js',
    './js/views/report.js',
    './js/views/book.js',
    './js/views/sync.js',
    './js/views/setup.js',
    './lib/jsQR.js',
    './icons/icon-180.png',
    './icons/icon-192.png',
    './icons/icon-512.png',
    './icons/maskable-512.png',
];

// The query gets past copies the CDN still holds from the last release, so a version never mixes old and new files.
self.addEventListener('install', (e) => {
    e.waitUntil(caches.open(VERSION).then((c) => Promise.all(FILES.map((u) =>
        fetch(`${u}?v=${VERSION}`, { cache: 'reload' }).then((r) => {
            if (!r.ok) throw new Error(`${u}: ${r.status}`);
            return c.put(u, r);
        })))));
});

self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
            .then(() => self.clients.claim()),
    );
});

self.addEventListener('fetch', (e) => {
    const req = e.request;
    if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
    e.respondWith(caches.open(VERSION).then((c) => c.match(req, { ignoreSearch: true }).then((hit) =>
        hit || fetch(req).catch(() => (req.mode === 'navigate' ? c.match('./index.html') : Response.error())))));
});

self.addEventListener('message', (e) => {
    if (e.data === 'skip') self.skipWaiting();
});
