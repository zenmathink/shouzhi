// 每次发布新版本时修改 VERSION，客户端才会下载更新。
const VERSION = 'shouzhi-1.0.7';
const FILES = [
    './',
    './sw.js',
    './index.html',
    './manifest.webmanifest',
    './css/app.css',
    './js/app.js',
    './js/update.js',
    './js/calendar.js',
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

// 每个文件最多试 3 次，偶尔断线不会让整套离线缓存作废。返回文件的修改时间。
async function save(c, u, n = 3) {
    try {
        const r = await fetch(u, { cache: 'reload' });
        if (!r.ok) throw new Error(`${r.status} ${u}`);
        await c.put(u, r);
        return Date.parse(r.headers.get('last-modified'));
    } catch (e) {
        if (n > 1) return save(c, u, n - 1);
        throw e;
    }
}

// GitHub Pages 的 CDN 把每个文件各缓存 10 分钟，刚发布时可能拿到新旧混杂的一套，装上会出错。
// 同一次发布的文件修改时间几乎相同：相差超过 1 分钟就放弃，下次检查时重新下载。
async function download() {
    const c = await caches.open(VERSION);
    const at = await Promise.all(FILES.map((u) => save(c, u)));
    if (location.hostname.endsWith('.github.io') && Math.max(...at) - Math.min(...at) > 6e4) throw new Error('新旧文件混杂');
}

self.addEventListener('install', (e) => e.waitUntil(download()));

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
