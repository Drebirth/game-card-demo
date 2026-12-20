const CACHE_VERSION = 'v1';
const SHELL_CACHE = `card-duel-shell-${CACHE_VERSION}`;
const ASSET_CACHE = `card-duel-assets-${CACHE_VERSION}`;

const PRECACHE_URLS = [
    '/offline.html',
    '/manifest.webmanifest',
    '/icons/icon.svg',
    '/icons/icon-192.png',
    '/icons/icon-512.png'
];

const STATIC_PREFIXES = ['/app/', '/css/', '/js/', '/img/', '/icons/', '/audio/'];

function shouldBypass(url) {
    return (
        url.pathname.startsWith('/api/') ||
        url.pathname === '/api' ||
        url.pathname.startsWith('/ws') ||
        url.pathname.startsWith('/admin')
    );
}

function isStaticAsset(pathname) {
    return STATIC_PREFIXES.some(prefix => pathname.startsWith(prefix));
}

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(SHELL_CACHE).then(async cache => {
            await Promise.all(
                PRECACHE_URLS.map(url =>
                    cache.add(url).catch(() => {
                        // Não aborta a instalação caso um recurso opcional falhe
                    })
                )
            );
        })
    );
});

self.addEventListener('activate', event => {
    const validCaches = new Set([SHELL_CACHE, ASSET_CACHE]);
    event.waitUntil(
        caches
            .keys()
            .then(keys =>
                Promise.all(
                    keys
                        .filter(key => key.startsWith('card-duel-') && !validCaches.has(key))
                        .map(key => caches.delete(key))
                )
            )
            .then(() => self.clients.claim())
    );
});

self.addEventListener('message', event => {
    if (event.data && event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
});

self.addEventListener('fetch', event => {
    const { request } = event;
    if (request.method !== 'GET') return;

    let url;
    try {
        url = new URL(request.url);
    } catch {
        return;
    }

    if (url.origin !== self.location.origin) return;
    if (shouldBypass(url)) return;

    // Navegação da SPA: Network-First com fallback para app shell em cache e depois offline.html
    if (request.mode === 'navigate') {
        event.respondWith(
            (async () => {
                try {
                    const response = await fetch(request);
                    if (response && response.ok && response.type === 'basic') {
                        const clone = response.clone();
                        caches.open(SHELL_CACHE).then(cache => {
                            cache.put('/app/index.html', clone).catch(() => {});
                        });
                    }
                    return response;
                } catch {
                    const shell = await caches.match('/app/index.html');
                    if (shell) return shell;
                    const offline = await caches.match('/offline.html');
                    if (offline) return offline;
                    return new Response('Sem conexão com a Arena.', {
                        status: 503,
                        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
                    });
                }
            })()
        );
        return;
    }

    // Assets estáticos: Stale-While-Revalidate
    if (isStaticAsset(url.pathname)) {
        event.respondWith(
            (async () => {
                const cache = await caches.open(ASSET_CACHE);
                const cached = await cache.match(request);

                const networkPromise = fetch(request)
                    .then(response => {
                        if (response && response.ok && response.type === 'basic') {
                            cache.put(request, response.clone()).catch(() => {});
                        }
                        return response;
                    })
                    .catch(() => null);

                if (cached) {
                    event.waitUntil(networkPromise);
                    return cached;
                }

                const fresh = await networkPromise;
                if (fresh) return fresh;

                return new Response('', { status: 504, statusText: 'Offline' });
            })()
        );
    }
});
