import { useState } from 'react';
import type { FormEvent } from 'react';
import { Lock } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

export function ChangePasswordModal() {
    const { user, setUser, logout } = useAuth();
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState('');
    const [submitting, setSubmitting] = useState(false);

    if (!user?.mustChangePassword) return null;

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();
        setError('');

        if (newPassword !== confirmPassword) {
            setError('A confirmação não confere com a nova senha.');
            return;
        }

        setSubmitting(true);
        try {
            const res = await api.changePassword({ currentPassword, newPassword });
            api.setToken(res.token);
            setUser(res.user);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Erro ao alterar senha.');
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-ground/85 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="change-pw-title"
        >
            <div className="neon-panel w-full max-w-md p-5 sm:p-6">
                <div className="mb-4 flex items-center gap-2.5">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-warning/40 bg-secondary-container/70 text-warning">
                        <Lock className="h-4 w-4" />
                    </span>
                    <div>
                        <h2 id="change-pw-title" className="text-base font-bold text-on-surface">
                            Troca de Senha Obrigatória
                        </h2>
                        <p className="text-xs text-on-surface-muted">
                            Defina uma nova senha pessoal para continuar na Arena.
                        </p>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="space-y-3.5">
                    <label className="block space-y-1">
                        <span className="text-xs font-medium text-on-surface-muted">
                            Senha Atual / Temporária
                        </span>
                        <input
                            type="password"
                            required
                            autoComplete="current-password"
                            value={currentPassword}
                            onChange={e => setCurrentPassword(e.target.value)}
                            className="w-full rounded-lg border border-outline bg-surface-slot px-3 py-2.5 text-base text-on-surface outline-none transition focus:border-primary-bright sm:text-sm"
                        />
                    </label>

                    <label className="block space-y-1">
                        <span className="text-xs font-medium text-on-surface-muted">
                            Nova Senha (mín. 4 caracteres)
                        </span>
                        <input
                            type="password"
                            required
                            minLength={4}
                            maxLength={100}
                            autoComplete="new-password"
                            value={newPassword}
                            onChange={e => setNewPassword(e.target.value)}
                            className="w-full rounded-lg border border-outline bg-surface-slot px-3 py-2.5 text-base text-on-surface outline-none transition focus:border-primary-bright sm:text-sm"
                        />
                    </label>

                    <label className="block space-y-1">
                        <span className="text-xs font-medium text-on-surface-muted">
                            Confirmar Nova Senha
                        </span>
                        <input
                            type="password"
                            required
                            minLength={4}
                            maxLength={100}
                            autoComplete="new-password"
                            value={confirmPassword}
                            onChange={e => setConfirmPassword(e.target.value)}
                            className="w-full rounded-lg border border-outline bg-surface-slot px-3 py-2.5 text-base text-on-surface outline-none transition focus:border-primary-bright sm:text-sm"
                        />
                    </label>

                    {error && (
                        <div className="rounded-lg border border-danger/50 bg-red-950/50 px-3 py-2 text-xs text-red-200">
                            {error}
                        </div>
                    )}

                    <div className="flex items-center gap-2 pt-1">
                        <button
                            type="submit"
                            disabled={submitting}
                            className="flex-1 rounded-xl bg-gradient-to-r from-primary-deep to-primary px-4 py-2.5 text-sm font-bold text-ground transition hover:brightness-110 disabled:opacity-50"
                        >
                            {submitting ? 'Salvando...' : 'Salvar Nova Senha'}
                        </button>
                        <button
                            type="button"
                            onClick={logout}
                            className="rounded-xl border border-outline bg-surface-slot px-4 py-2.5 text-sm font-medium text-on-surface-muted transition hover:border-danger/60 hover:text-on-surface"
                        >
                            Sair
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
