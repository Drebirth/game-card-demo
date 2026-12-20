import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { Home, Layers, LogOut, Shield, Wrench } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { PwaInstallButton } from '../Pwa/PwaInstallButton';

interface AppShellProps {
    children: ReactNode;
    deckCountLabel?: string;
}

export function AppShell({ children, deckCountLabel }: AppShellProps) {
    const { user, logout } = useAuth();
    const isAdmin = user?.role === 'admin';

    return (
        <div className="flex min-h-dvh flex-col">
            <header className="safe-pt sticky top-0 z-30 border-b border-outline-subtle/90 bg-ground/90 backdrop-blur-md">
                <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-3 py-2.5 sm:px-5 sm:py-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-primary-bright shadow-[0_0_10px_#38bdf8]" />
                        <div className="flex items-center gap-2 min-w-0">
                            <span className="truncate text-sm font-extrabold tracking-wide text-on-surface sm:text-base">
                                CARD DUEL
                            </span>
                            <span className="shrink-0 rounded-full border border-primary/40 bg-primary-container px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-primary-bright">
                                NEON
                            </span>
                        </div>
                    </div>

                    {/* Navegação Desktop */}
                    <nav className="hidden items-center gap-1.5 md:flex" aria-label="Navegação principal">
                        <NavLink
                            to="/lobby"
                            className={({ isActive }) =>
                                `inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                                    isActive
                                        ? 'border-primary/60 bg-primary-container/80 text-primary-bright'
                                        : 'border-transparent text-on-surface-muted hover:border-outline hover:bg-surface-slot hover:text-on-surface'
                                }`
                            }
                        >
                            <Home className="h-3.5 w-3.5" />
                            Quartel General
                        </NavLink>

                        <NavLink
                            to="/deck"
                            className={({ isActive }) =>
                                `inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                                    isActive
                                        ? 'border-primary/60 bg-primary-container/80 text-primary-bright'
                                        : 'border-transparent text-on-surface-muted hover:border-outline hover:bg-surface-slot hover:text-on-surface'
                                }`
                            }
                        >
                            <Layers className="h-3.5 w-3.5" />
                            Meu Deck
                            {deckCountLabel && (
                                <span className="rounded-full bg-surface-elevated px-1.5 py-0.5 font-mono text-[10px] text-on-surface">
                                    {deckCountLabel}
                                </span>
                            )}
                        </NavLink>

                        {isAdmin && (
                            <>
                                <NavLink
                                    to="/studio"
                                    className={({ isActive }) =>
                                        `inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                                            isActive
                                                ? 'border-primary/60 bg-primary-container/80 text-primary-bright'
                                                : 'border-transparent text-on-surface-muted hover:border-outline hover:bg-surface-slot hover:text-on-surface'
                                        }`
                                    }
                                >
                                    <Wrench className="h-3.5 w-3.5" />
                                    Estúdio de Cartas
                                </NavLink>
                                <a
                                    href="/admin"
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-tertiary/40 bg-tertiary-container/50 px-3 py-1.5 text-xs font-semibold text-fuchsia-200 transition hover:border-tertiary"
                                >
                                    <Shield className="h-3.5 w-3.5" />
                                    Admin
                                </a>
                            </>
                        )}
                    </nav>

                    {/* Perfil e Sair */}
                    <div className="flex shrink-0 items-center gap-2">
                        {user && (
                            <div className="hidden items-center gap-2 rounded-full border border-outline bg-surface-slot px-3 py-1 sm:flex">
                                <span className="max-w-[120px] truncate text-xs font-semibold text-on-surface">
                                    {user.displayName}
                                </span>
                                <span className="font-mono text-[11px] text-success">
                                    {user.wins}V
                                </span>
                                <span className="font-mono text-[11px] text-danger">
                                    {user.losses}D
                                </span>
                            </div>
                        )}

                        {isAdmin && (
                            <a
                                href="/admin"
                                title="Painel Admin"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-tertiary/40 bg-tertiary-container/50 text-fuchsia-200 md:hidden"
                            >
                                <Shield className="h-4 w-4" />
                            </a>
                        )}

                        <PwaInstallButton variant="header" />

                        <button
                            type="button"
                            onClick={logout}
                            title="Sair"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-outline bg-surface-slot px-2.5 py-1.5 text-xs font-semibold text-on-surface-muted transition hover:border-danger/60 hover:text-on-surface"
                        >
                            <LogOut className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">Sair</span>
                        </button>
                    </div>
                </div>
            </header>

            <main className="mx-auto w-full max-w-6xl flex-1 px-3 py-3 pb-24 sm:px-5 sm:py-5 md:pb-8">
                {children}
            </main>

            {/* Bottom Navigation fixa no Mobile */}
            <nav
                aria-label="Navegação mobile"
                className="safe-pb fixed inset-x-0 bottom-0 z-40 border-t border-outline-subtle bg-surface/95 backdrop-blur-md md:hidden"
            >
                <div className={`grid ${isAdmin ? 'grid-cols-3' : 'grid-cols-2'} px-2 py-1.5`}>
                    <NavLink
                        to="/lobby"
                        className={({ isActive }) =>
                            `flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold transition ${
                                isActive
                                    ? 'bg-primary-container/70 text-primary-bright'
                                    : 'text-on-surface-muted'
                            }`
                        }
                    >
                        <Home className="h-4 w-4" />
                        <span>Lobby</span>
                    </NavLink>

                    <NavLink
                        to="/deck"
                        className={({ isActive }) =>
                            `relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold transition ${
                                isActive
                                    ? 'bg-primary-container/70 text-primary-bright'
                                    : 'text-on-surface-muted'
                            }`
                        }
                    >
                        <Layers className="h-4 w-4" />
                        <span>Deck</span>
                        {deckCountLabel && (
                            <span className="absolute right-1/4 top-1 rounded-full border border-primary/40 bg-ground px-1.5 font-mono text-[9px] text-primary-bright">
                                {deckCountLabel}
                            </span>
                        )}
                    </NavLink>

                    {isAdmin && (
                        <NavLink
                            to="/studio"
                            className={({ isActive }) =>
                                `flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold transition ${
                                    isActive
                                        ? 'bg-primary-container/70 text-primary-bright'
                                        : 'text-on-surface-muted'
                                }`
                            }
                        >
                            <Wrench className="h-4 w-4" />
                            <span>Estúdio</span>
                        </NavLink>
                    )}
                </div>
            </nav>
        </div>
    );
}
