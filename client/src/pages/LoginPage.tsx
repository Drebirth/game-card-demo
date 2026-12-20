import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Swords } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PwaInstallButton } from '../components/Pwa/PwaInstallButton';

export default function LoginPage() {
    const { login, register } = useAuth();
    const navigate = useNavigate();

    const [mode, setMode] = useState<'login' | 'register'>('login');
    const [username, setUsername] = useState('');
    const [displayName, setDisplayName] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [submitting, setSubmitting] = useState(false);

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();
        setError('');
        setSubmitting(true);

        try {
            if (mode === 'register') {
                await register(username.trim(), displayName.trim(), password);
            } else {
                await login(username.trim(), password);
            }
            navigate('/lobby', { replace: true });
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Não foi possível autenticar.');
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <div className="flex min-h-dvh items-center justify-center px-4 py-8">
            <div className="neon-panel w-full max-w-md p-6 sm:p-7">
                <div className="mb-6 flex items-center gap-3">
                    <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-primary/50 bg-primary-container/80 text-primary-bright shadow-[0_0_18px_rgba(6,182,212,0.28)]">
                        <Swords className="h-5 w-5" />
                    </span>
                    <div>
                        <div className="flex items-center gap-2">
                            <h1 className="text-lg font-extrabold tracking-wide text-on-surface">
                                CARD DUEL
                            </h1>
                            <span className="rounded-full border border-primary/40 bg-primary-container px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-primary-bright">
                                ARENA NEON
                            </span>
                        </div>
                        <p className="text-xs text-on-surface-muted">
                            Monte seu deck, enfrente oponentes e conquiste novas cartas
                        </p>
                    </div>
                </div>

                <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-xl border border-outline-subtle bg-surface-slot p-1">
                    <button
                        type="button"
                        onClick={() => {
                            setMode('login');
                            setError('');
                        }}
                        className={`rounded-lg py-2 text-xs font-bold transition ${
                            mode === 'login'
                                ? 'bg-primary text-ground'
                                : 'text-on-surface-muted hover:text-on-surface'
                        }`}
                    >
                        Entrar
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setMode('register');
                            setError('');
                        }}
                        className={`rounded-lg py-2 text-xs font-bold transition ${
                            mode === 'register'
                                ? 'bg-primary text-ground'
                                : 'text-on-surface-muted hover:text-on-surface'
                        }`}
                    >
                        Criar Conta
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <label className="block space-y-1">
                        <span className="text-xs font-medium text-on-surface-muted">Usuário</span>
                        <input
                            type="text"
                            required
                            autoComplete="username"
                            placeholder="ex: duelista_pro"
                            value={username}
                            onChange={e => setUsername(e.target.value)}
                            className="w-full rounded-xl border border-outline bg-surface-slot px-3.5 py-2.5 text-base text-on-surface outline-none transition placeholder:text-on-surface-muted/50 focus:border-primary-bright sm:text-sm"
                        />
                    </label>

                    {mode === 'register' && (
                        <label className="block space-y-1">
                            <span className="text-xs font-medium text-on-surface-muted">
                                Nome de Exibição
                            </span>
                            <input
                                type="text"
                                required
                                maxLength={32}
                                placeholder="ex: Comandante Kael"
                                value={displayName}
                                onChange={e => setDisplayName(e.target.value)}
                                className="w-full rounded-xl border border-outline bg-surface-slot px-3.5 py-2.5 text-base text-on-surface outline-none transition placeholder:text-on-surface-muted/50 focus:border-primary-bright sm:text-sm"
                            />
                        </label>
                    )}

                    <label className="block space-y-1">
                        <span className="text-xs font-medium text-on-surface-muted">Senha</span>
                        <input
                            type="password"
                            required
                            minLength={4}
                            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                            placeholder="••••••"
                            value={password}
                            onChange={e => setPassword(e.target.value)}
                            className="w-full rounded-xl border border-outline bg-surface-slot px-3.5 py-2.5 text-base text-on-surface outline-none transition placeholder:text-on-surface-muted/50 focus:border-primary-bright sm:text-sm"
                        />
                    </label>

                    {error && (
                        <div className="rounded-xl border border-danger/50 bg-red-950/50 px-3 py-2 text-xs text-red-200">
                            {error}
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={submitting}
                        className="w-full rounded-xl bg-gradient-to-r from-primary-deep to-primary py-3 text-sm font-bold text-ground shadow-[0_0_18px_rgba(6,182,212,0.3)] transition hover:brightness-110 disabled:opacity-50"
                    >
                        {submitting
                            ? 'Aguarde...'
                            : mode === 'login'
                              ? 'Entrar na Arena'
                              : 'Criar Conta e Começar'}
                    </button>
                </form>

                <PwaInstallButton variant="card" />
            </div>
        </div>
    );
}
