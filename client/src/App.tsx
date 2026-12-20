import { Suspense, lazy } from 'react';
import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { PwaProvider } from './context/PwaContext';
import { ChangePasswordModal } from './components/Auth/ChangePasswordModal';
import { PwaOverlay } from './components/Pwa/PwaOverlay';

const LoginPage = lazy(() => import('./pages/LoginPage'));
const LobbyPage = lazy(() => import('./pages/LobbyPage'));
const DeckBuilderPage = lazy(() => import('./pages/DeckBuilderPage'));
const CardStudioPage = lazy(() => import('./pages/CardStudioPage'));
const DuelPage = lazy(() => import('./pages/DuelPage'));

function FullScreenLoader({ label = 'Carregando Arena Neon...' }: { label?: string }) {
    return (
        <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-4">
            <span className="h-8 w-8 animate-spin rounded-full border-2 border-outline border-t-primary-bright" />
            <p className="font-mono text-xs text-on-surface-muted">{label}</p>
        </div>
    );
}

function RequireAuth({ children }: { children: ReactNode }) {
    const { user, loading } = useAuth();
    if (loading) return <FullScreenLoader />;
    if (!user) return <Navigate to="/login" replace />;
    return <>{children}</>;
}

function RequireAdmin({ children }: { children: ReactNode }) {
    const { user, loading } = useAuth();
    if (loading) return <FullScreenLoader />;
    if (!user) return <Navigate to="/login" replace />;
    if (user.role !== 'admin') return <Navigate to="/lobby" replace />;
    return <>{children}</>;
}

function PublicOnly({ children }: { children: ReactNode }) {
    const { user, loading } = useAuth();
    if (loading) return <FullScreenLoader />;
    if (user && !user.mustChangePassword) return <Navigate to="/lobby" replace />;
    return <>{children}</>;
}

function RootRedirect() {
    const { user, loading } = useAuth();
    if (loading) return <FullScreenLoader />;
    return <Navigate to={user ? '/lobby' : '/login'} replace />;
}

export default function App() {
    return (
        <PwaProvider>
            <AuthProvider>
                <BrowserRouter>
                    <ChangePasswordModal />
                    <PwaOverlay />
                    <Suspense fallback={<FullScreenLoader />}>
                    <Routes>
                        <Route path="/" element={<RootRedirect />} />
                        <Route
                            path="/login"
                            element={
                                <PublicOnly>
                                    <LoginPage />
                                </PublicOnly>
                            }
                        />
                        <Route
                            path="/lobby"
                            element={
                                <RequireAuth>
                                    <LobbyPage />
                                </RequireAuth>
                            }
                        />
                        <Route
                            path="/deck"
                            element={
                                <RequireAuth>
                                    <DeckBuilderPage />
                                </RequireAuth>
                            }
                        />
                        <Route
                            path="/studio"
                            element={
                                <RequireAdmin>
                                    <CardStudioPage />
                                </RequireAdmin>
                            }
                        />
                        <Route
                            path="/duel"
                            element={
                                <RequireAuth>
                                    <DuelPage />
                                </RequireAuth>
                            }
                        />
                        <Route path="*" element={<RootRedirect />} />
                    </Routes>
                    </Suspense>
                </BrowserRouter>
            </AuthProvider>
        </PwaProvider>
    );
}
