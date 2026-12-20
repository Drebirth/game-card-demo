import type { CardDuelRuntime } from '../types/duel';

const ENGINE_SCRIPTS = [
    '/js/data/cards.js?v=20261220b',
    '/js/api.js?v=20261218',
    '/js/engine/gameState.js?v=20261218c',
    '/js/engine/rules.js?v=20261220e',
    '/js/engine/npcAI.js?v=20261220c',
    '/js/ui/sfx.js?v=20261218',
    '/js/ui/bgm.js?v=20261218',
    '/js/ui/elementalDestroyVfx.js?v=20261218b',
    '/js/ui/vfxEngine.js?v=20261220',
    '/js/ui/fieldBackdrop.js?v=20261220a',
    '/js/ui/vfx.js?v=20261220e',
    '/js/net/pvpClient.js?v=20261218'
];

interface DuelStylesheetSpec {
    href: string;
    media?: string;
}

const DUEL_STYLESHEETS: DuelStylesheetSpec[] = [
    { href: '/css/styles.css?v=20261220e' },
    { href: '/css/arena-stitch.css?v=20261220a' },
    { href: '/css/mobile/base.css?v=20261218', media: '(max-width: 900px)' },
    { href: '/css/mobile/arena.css?v=20261220c', media: '(max-width: 900px)' },
    { href: '/css/mobile/modals.css?v=20261219a', media: '(max-width: 900px)' }
];

let runtimePromise: Promise<CardDuelRuntime> | null = null;

function loadScriptSequential(src: string): Promise<void> {
    const cleanSrc = src.split('?')[0];
    const existing = Array.from(document.querySelectorAll('script')).find(s =>
        s.src.includes(cleanSrc)
    );
    if (existing) {
        return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.async = false;
        script.dataset.duelEngine = 'true';
        script.onload = () => resolve();
        script.onerror = () => reject(new Error(`Falha ao carregar módulo: ${cleanSrc}`));
        document.head.appendChild(script);
    });
}

export function loadDuelRuntime(): Promise<CardDuelRuntime> {
    if (runtimePromise) return runtimePromise;

    runtimePromise = (async () => {
        for (const src of ENGINE_SCRIPTS) {
            await loadScriptSequential(src);
        }
        const rt = (window as unknown as { CardDuel?: CardDuelRuntime }).CardDuel;
        if (!rt || !rt.Rules || !rt.State || !rt.VFX || !rt.PvpClient) {
            throw new Error('Runtime da Arena de Duelo não foi inicializado corretamente.');
        }
        return rt;
    })().catch(err => {
        runtimePromise = null;
        throw err;
    });

    return runtimePromise;
}

export function mountDuelStylesheets(): { ready: Promise<void>; unmount: () => void } {
    const added: HTMLLinkElement[] = [];
    const promises: Array<Promise<void>> = [];

    for (const spec of DUEL_STYLESHEETS) {
        const cleanHref = spec.href.split('?')[0];
        const exists = Array.from(document.querySelectorAll('link[rel="stylesheet"]')).some(l =>
            l.getAttribute('href')?.includes(cleanHref)
        );
        if (exists) continue;

        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = spec.href;
        if (spec.media) link.media = spec.media;
        link.dataset.duelStyle = 'true';

        promises.push(
            new Promise(resolve => {
                const timer = window.setTimeout(resolve, 1500);
                link.onload = () => {
                    window.clearTimeout(timer);
                    resolve();
                };
                link.onerror = () => {
                    window.clearTimeout(timer);
                    resolve();
                };
            })
        );

        document.head.appendChild(link);
        added.push(link);
    }

    return {
        ready: Promise.all(promises).then(() => undefined),
        unmount: () => {
            for (const link of added) {
                link.remove();
            }
        }
    };
}
