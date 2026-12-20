import { RefreshCw, Share, WifiOff, X } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { usePwa } from '../../context/PwaContext';

export function PwaOverlay() {
    const location = useLocation();
    const {
        isOnline,
        updateAvailable,
        updateDismissed,
        iosGuideOpen,
        applyUpdate,
        dismissUpdate,
        closeIosGuide
    } = usePwa();

    const isInDuel = location.pathname.startsWith('/duel');
    const showUpdateBanner = updateAvailable && !updateDismissed && !isInDuel;

    return (
        <>
            {/* Banner discreto quando o dispositivo fica sem conexão */}
            {!isOnline && (
                <div
                    role="status"
                    className="safe-pt fixed inset-x-0 top-0 z-50 flex items-center justify-center border-b border-amber-400/40 bg-amber-950/90 px-4 py-2 text-xs font-semibold text-amber-100 backdrop-blur-md"
                >
                    <div className="flex items-center gap-2.5">
                        <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                        <span>Sem conexão com a Arena. Algumas ações precisam de internet.</span>
                        <button
                            type="button"
                            onClick={() => window.location.reload()}
                            className="rounded-md border border-amber-300/40 bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-100 transition hover:bg-amber-500/35"
                        >
                            Recarregar
                        </button>
                    </div>
                </div>
            )}

            {/* Banner de atualização controlada (nunca aparece durante /duel) */}
            {showUpdateBanner && (
                <div
                    role="status"
                    className="fixed bottom-20 right-3 z-50 w-[min(360px,calc(100vw-24px))] rounded-2xl border border-primary/50 bg-surface/95 p-3.5 shadow-[0_14px_34px_rgba(2,6,23,0.75)] backdrop-blur-md md:bottom-5 md:right-5"
                >
                    <div className="flex items-start gap-3">
                        <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-primary/40 bg-primary-container/70 text-primary-bright">
                            <RefreshCw className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-on-surface">
                                Nova versão disponível
                            </p>
                            <p className="mt-0.5 text-[11px] text-on-surface-muted">
                                Atualize para aplicar melhorias e correções na Arena Neon.
                            </p>
                            <div className="mt-2.5 flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={applyUpdate}
                                    className="rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-ground transition hover:brightness-110"
                                >
                                    Atualizar
                                </button>
                                <button
                                    type="button"
                                    onClick={dismissUpdate}
                                    className="rounded-lg border border-outline bg-surface-slot px-3 py-1.5 text-xs font-semibold text-on-surface-muted transition hover:text-on-surface"
                                >
                                    Depois
                                </button>
                            </div>
                        </div>
                        <button
                            type="button"
                            aria-label="Fechar aviso de atualização"
                            onClick={dismissUpdate}
                            className="rounded-md p-1 text-on-surface-muted transition hover:bg-surface-slot hover:text-on-surface"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    </div>
                </div>
            )}

            {/* Guia rápido para instalação no iOS Safari */}
            {iosGuideOpen && (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 flex items-center justify-center bg-ground/80 p-4 backdrop-blur-sm"
                    onClick={e => {
                        if (e.target === e.currentTarget) closeIosGuide();
                    }}
                >
                    <div className="neon-panel w-full max-w-sm p-5">
                        <div className="mb-3 flex items-center justify-between gap-2">
                            <h2 className="text-base font-bold text-on-surface">
                                Instalar no iPhone / iPad
                            </h2>
                            <button
                                type="button"
                                aria-label="Fechar guia"
                                onClick={closeIosGuide}
                                className="rounded-lg p-1 text-on-surface-muted hover:bg-surface-slot hover:text-on-surface"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                        <p className="mb-4 text-xs leading-relaxed text-on-surface-muted">
                            Adicione o <strong className="text-on-surface">Card Duel</strong> à tela inicial para abrir em tela cheia como um app:
                        </p>
                        <ol className="mb-5 space-y-2.5 text-xs text-on-surface">
                            <li className="flex items-start gap-2.5 rounded-xl border border-outline-subtle bg-surface-slot p-2.5">
                                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-primary-container text-primary-bright">
                                    <Share className="h-3.5 w-3.5" />
                                </span>
                                <span>
                                    Toque no ícone <strong>Compartilhar</strong> na barra do Safari.
                                </span>
                            </li>
                            <li className="flex items-start gap-2.5 rounded-xl border border-outline-subtle bg-surface-slot p-2.5">
                                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-primary-container font-mono text-xs font-bold text-primary-bright">
                                    +
                                </span>
                                <span>
                                    Role as opções e toque em <strong>&ldquo;Adicionar à Tela de Início&rdquo;</strong>.
                                </span>
                            </li>
                        </ol>
                        <button
                            type="button"
                            onClick={closeIosGuide}
                            className="w-full rounded-xl bg-primary py-2.5 text-xs font-bold text-ground transition hover:brightness-110"
                        >
                            Entendi
                        </button>
                    </div>
                </div>
            )}
        </>
    );
}
