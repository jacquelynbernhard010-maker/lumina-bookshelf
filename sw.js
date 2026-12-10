/**
 * Lumina Bookshelf - Offline Service Worker
 * Provides offline shell caching and instant load times.
 */

const CACHE_NAME = 'lumina-bookshelf-v1.6';

const PRECACHE_ASSETS = [
    './',
    './index.html',
    './reader.html',
    './manifest.json',
    './assets/css/tailwind.css',
    './assets/css/style.css',
    './assets/css/reader.css',
    './assets/vendor/jszip.min.js',
    './assets/vendor/epub.min.js',
    './assets/vendor/pdf.min.js',
    './assets/vendor/pdf.worker.min.js',
    './assets/vendor/opendyslexic/index.css',
    './assets/vendor/opendyslexic/700.css',
    './assets/vendor/opendyslexic/files/opendyslexic-latin-400-normal.woff2',
    './assets/vendor/opendyslexic/files/opendyslexic-latin-700-normal.woff2',
    './assets/js/db.js',
    './assets/js/app.js',
    './assets/js/reader.js',
    './assets/js/sound.js',
    './assets/js/epub_extractor.js',
    './assets/js/mobi_parser.js',
    './assets/images/icons/icon-192.png',
    './assets/images/icons/icon-512.png',
    './assets/images/icons/close.png',
    './assets/images/icons/reload.png',
    './assets/images/icons/star.png',
    './assets/images/icons/book.png',
    './assets/images/icons/folder.png',
    './assets/images/ui/cat_paw.png',
    './assets/images/cat_loaf.png',
    './assets/sounds/click_soft_01.wav',
    './assets/sounds/confirm_01.wav',
    './assets/sounds/pop_03.wav',
    './assets/sounds/meow_hello_02.wav',
    './assets/sounds/toggle_on_01.wav',
    './assets/images/shelves/oak_back.png',
    './assets/images/shelves/walnut_back.png',
    './assets/images/shelves/sage_back.png',
    './assets/images/shelves/sakura_back.png',
    './assets/images/bookends/bookend_01.png',
    './assets/images/bookends/bookend_02.png',
    './assets/images/bookends/bookend_03.png',
    './assets/images/bookends/bookend_04.png',
    './assets/images/decorations/bella_sheet.png',
    './assets/images/decorations/marmi_sheet.png',
    './assets/images/decorations/bella_marmi_cozy_sheet.png',
    './assets/images/decorations/growing_plants_sheet.png',
    './assets/images/decorations/fairy_lights_sheet.png',
    ...Array.from({ length: 20 }, (_, i) => {
        const n = String(i + 1).padStart(2, '0');
        return [`./assets/images/spines/spine_${n}.png`, `./assets/images/spines/spine_${n}_h.png`];
    }).flat()
];

// Install: precache app shell
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            return cache.addAll(PRECACHE_ASSETS).catch((err) => {
                console.warn('[SW] Some precache assets skipped:', err);
            });
        }).then(() => self.skipWaiting())
    );
});

// Activate: delete old cache versions
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => {
            return Promise.all(
                keys.map((key) => {
                    if (key !== CACHE_NAME) {
                        return caches.delete(key);
                    }
                })
            );
        }).then(() => self.clients.claim())
    );
});

// Fetch: network-first for HTML, stale-while-revalidate for assets
self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;

    // Ignore non-http requests, Vercel analytics, and OTA bundle endpoints
    if (!req.url.startsWith('http') || req.url.includes('/_vercel/') || req.url.includes('/ota/')) return;

    // HTML, app JS, and app CSS: network-first so updates apply immediately, fallback to offline cache
    const isHtml = req.headers.get('accept') && req.headers.get('accept').includes('text/html');
    const isAppCode = req.url.includes('/assets/js/') || req.url.includes('/assets/css/');
    if (isHtml || isAppCode) {
        event.respondWith(
            fetch(req)
                .then((res) => {
                    if (res && res.status === 200) {
                        const copy = res.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
                    }
                    return res;
                })
                .catch(() => caches.match(req, { ignoreSearch: true }).then((cached) => cached || (isHtml ? caches.match('./index.html') : null)))
        );
        return;
    }

    // Static assets: cache-first with network background update (stale-while-revalidate)
    event.respondWith(
        caches.match(req, { ignoreSearch: true }).then((cached) => {
            const networkFetch = fetch(req).then((res) => {
                if (res && res.status === 200) {
                    const copy = res.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
                }
                return res;
            }).catch(() => null);

            return cached || networkFetch;
        })
    );
});
