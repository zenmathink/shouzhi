// 每次发布新版本时修改 VERSION，客户端才会下载更新。
const VERSION = 'shouzhi-1.0.4';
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

self.addEventListener('install', (e) => {
    e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((u) => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((k) => k.startsWith('shouzhi-') && k !== VERSION).map((k) => caches.delete(k))))
            .then(() => self.clients.claim()),
    );
});

self.addEventListener('fetch', (e) => {
    const req = e.request;
    if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
    e.respondWith(
        caches.match(req, { ignoreSearch: true }).then((hit) =>
            hit || fetch(req).catch(() => (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()))),
    );
});

self.addEventListener('message', (e) => {
    if (e.data === 'skip') self.skipWaiting();
});
