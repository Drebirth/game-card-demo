import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

interface BeforeInstallPromptEvent extends Event {
    readonly platforms: string[];
    readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
    prompt(): Promise<void>;
}

interface PwaContextValue {
    isStandalone: boolean;
    isIosSafari: boolean;
    canInstall: boolean;
    isOnline: boolean;
    updateAvailable: boolean;
    updateDismissed: boolean;
    iosGuideOpen: boolean;
    promptInstall: () => Promise<void>;
    openIosGuide: () => void;
    closeIosGuide: () => void;
    applyUpdate: () => void;
    dismissUpdate: () => void;
}

const PwaContext = createContext<PwaContextValue | null>(null);

function detectStandalone(): boolean {
    if (typeof window === 'undefined') return false;
    const mediaMatch = window.matchMedia?.('(display-mode: standalone)').matches;
    const iosStandalone = Boolean((window.navigator as { standalone?: boolean }).standalone);
    return Boolean(mediaMatch || iosStandalone);
}

function detectIosSafari(): boolean {
    if (typeof window === 'undefined' || detectStandalone()) return false;
    const ua = window.navigator.userAgent || '';
    const isIos = /iPad|iPhone|iPod/.test(ua);
    const isWebKit = /WebKit/.test(ua);
    const isNotOtherBrowser = !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
    return isIos && isWebKit && isNotOtherBrowser;
}

export function PwaProvider({ children }: { children: ReactNode }) {
    const [isStandalone, setIsStandalone] = useState<boolean>(detectStandalone);
    const [isIosSafari] = useState<boolean>(detectIosSafari);
    const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
    const [isOnline, setIsOnline] = useState<boolean>(() =>
        typeof navigator === 'undefined' ? true : navigator.onLine
    );
    const [updateAvailable, setUpdateAvailable] = useState(false);
    const [updateDismissed, setUpdateDismissed] = useState(false);
    const [iosGuideOpen, setIosGuideOpen] = useState(false);

    const waitingWorkerRef = useRef<ServiceWorker | null>(null);
    const reloadingRef = useRef(false);
    const userRequestedReloadRef = useRef(false);

    // Eventos de instalação nativa e status online/offline
    useEffect(() => {
        const onBeforeInstall = (event: Event) => {
            event.preventDefault();
            setDeferredPrompt(event as BeforeInstallPromptEvent);
        };
        const onAppInstalled = () => {
            setDeferredPrompt(null);
            setIsStandalone(true);
            setIosGuideOpen(false);
        };
        const onOnline = () => setIsOnline(true);
        const onOffline = () => setIsOnline(false);

        const mq = window.matchMedia?.('(display-mode: standalone)');
        const onDisplayModeChange = (e: MediaQueryListEvent) => {
            if (e.matches) setIsStandalone(true);
        };

        window.addEventListener('beforeinstallprompt', onBeforeInstall);
        window.addEventListener('appinstalled', onAppInstalled);
        window.addEventListener('online', onOnline);
        window.addEventListener('offline', onOffline);
        mq?.addEventListener?.('change', onDisplayModeChange);

        return () => {
            window.removeEventListener('beforeinstallprompt', onBeforeInstall);
            window.removeEventListener('appinstalled', onAppInstalled);
            window.removeEventListener('online', onOnline);
            window.removeEventListener('offline', onOffline);
            mq?.removeEventListener?.('change', onDisplayModeChange);
        };
    }, []);

    // Registro e acompanhamento de atualização do Service Worker
    useEffect(() => {
        if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

        let disposed = false;
        let regRef: ServiceWorkerRegistration | null = null;

        const markWaiting = (worker: ServiceWorker | null) => {
            if (disposed || !worker) return;
            waitingWorkerRef.current = worker;
            setUpdateAvailable(true);
            setUpdateDismissed(false);
        };

        const onControllerChange = () => {
            if (!userRequestedReloadRef.current || reloadingRef.current) return;
            reloadingRef.current = true;
            window.location.reload();
        };

        const onVisibilityChange = () => {
            if (document.visibilityState === 'visible' && regRef) {
                regRef.update().catch(() => {});
            }
        };

        navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
        document.addEventListener('visibilitychange', onVisibilityChange);

        navigator.serviceWorker
            .register('/sw.js', { scope: '/' })
            .then(registration => {
                if (disposed) return;
                regRef = registration;
                if (registration.waiting) {
                    markWaiting(registration.waiting);
                }
                registration.addEventListener('updatefound', () => {
                    const installing = registration.installing;
                    if (!installing) return;
                    installing.addEventListener('statechange', () => {
                        if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                            markWaiting(installing);
                        }
                    });
                });
            })
            .catch(() => {
                // Silencioso em ambientes que não permitem registro de SW
            });

        return () => {
            disposed = true;
            navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
            document.removeEventListener('visibilitychange', onVisibilityChange);
        };
    }, []);

    const promptInstall = useCallback(async () => {
        if (deferredPrompt) {
            try {
                await deferredPrompt.prompt();
                await deferredPrompt.userChoice;
            } catch {
                // Ignora cancelamento
            } finally {
                setDeferredPrompt(null);
            }
            return;
        }
        if (isIosSafari) {
            setIosGuideOpen(true);
        }
    }, [deferredPrompt, isIosSafari]);

    const applyUpdate = useCallback(() => {
        userRequestedReloadRef.current = true;
        const waiting = waitingWorkerRef.current;
        if (waiting) {
            waiting.postMessage({ type: 'SKIP_WAITING' });
        } else {
            window.location.reload();
        }
    }, []);

    const value = useMemo<PwaContextValue>(
        () => ({
            isStandalone,
            isIosSafari,
            canInstall: !isStandalone && (Boolean(deferredPrompt) || isIosSafari),
            isOnline,
            updateAvailable,
            updateDismissed,
            iosGuideOpen,
            promptInstall,
            openIosGuide: () => setIosGuideOpen(true),
            closeIosGuide: () => setIosGuideOpen(false),
            applyUpdate,
            dismissUpdate: () => setUpdateDismissed(true)
        }),
        [
            isStandalone,
            isIosSafari,
            deferredPrompt,
            isOnline,
            updateAvailable,
            updateDismissed,
            iosGuideOpen,
            promptInstall,
            applyUpdate
        ]
    );

    return <PwaContext.Provider value={value}>{children}</PwaContext.Provider>;
}

export function usePwa(): PwaContextValue {
    const ctx = useContext(PwaContext);
    if (!ctx) {
        throw new Error('usePwa deve ser usado dentro de <PwaProvider>.');
    }
    return ctx;
}
