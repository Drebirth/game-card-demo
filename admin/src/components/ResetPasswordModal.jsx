import { useState } from 'react';

export default function ResetPasswordModal({ user, loading, onClose, onSubmit }) {
    const [newPassword, setNewPassword] = useState('');
    const [mustChangePassword, setMustChangePassword] = useState(true);
    const [generatedPassword, setGeneratedPassword] = useState('');
    const [copied, setCopied] = useState(false);
    const [error, setError] = useState('');

    if (!user) return null;

    async function handleManualSubmit(event) {
        event.preventDefault();
        setError('');
        if (newPassword.length < 4 || newPassword.length > 100) {
            setError('A nova senha deve ter entre 4 e 100 caracteres.');
            return;
        }
        try {
            await onSubmit(user.id, {
                generate: false,
                newPassword,
                mustChangePassword
            });
            onClose();
        } catch (err) {
            setError(err.message);
        }
    }

    async function handleGenerateTemp() {
        setError('');
        setCopied(false);
        try {
            const res = await onSubmit(user.id, {
                generate: true,
                mustChangePassword
            });
            if (res && res.temporaryPassword) {
                setGeneratedPassword(res.temporaryPassword);
            }
        } catch (err) {
            setError(err.message);
        }
    }

    async function handleCopy() {
        if (!generatedPassword) return;
        try {
            await navigator.clipboard.writeText(generatedPassword);
            setCopied(true);
        } catch {
            setCopied(false);
        }
    }

    return (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="reset-modal-title">
            <div className="modal-card">
                <h3 id="reset-modal-title" className="modal-title">
                    🔐 Resetar Senha — {user.displayName}
                </h3>
                <p className="modal-subtitle">
                    Todas as sessões ativas de <strong>@{user.username}</strong> serão encerradas imediatamente.
                </p>

                {generatedPassword ? (
                    <div className="generated-box">
                        <div className="feedback is-ok">
                            Senha temporária redefinida com sucesso! Copie e envie ao jogador:
                        </div>
                        <div className="generated-row">
                            <code className="generated-code">{generatedPassword}</code>
                            <button type="button" className="btn btn-primary btn-xs" onClick={handleCopy}>
                                {copied ? '✓ Copiado!' : 'Copiar'}
                            </button>
                        </div>
                        <div className="modal-actions">
                            <button type="button" className="btn btn-outline btn-full" onClick={onClose}>
                                Fechar
                            </button>
                        </div>
                    </div>
                ) : (
                    <form className="auth-form" onSubmit={handleManualSubmit}>
                        <div className="form-field">
                            <label htmlFor="reset-new-password">Definir Nova Senha Manualmente</label>
                            <input
                                id="reset-new-password"
                                type="text"
                                minLength={4}
                                maxLength={100}
                                placeholder="Mínimo 4 caracteres"
                                value={newPassword}
                                onChange={e => setNewPassword(e.target.value)}
                            />
                        </div>

                        <label className="checkbox-row">
                            <input
                                type="checkbox"
                                checked={mustChangePassword}
                                onChange={e => setMustChangePassword(e.target.checked)}
                            />
                            <span>Exigir troca de senha no próximo login do usuário</span>
                        </label>

                        {error && <div className="feedback is-error">{error}</div>}

                        <div className="modal-actions-stack">
                            <button type="submit" className="btn btn-primary btn-full" disabled={loading}>
                                {loading ? 'Salvando...' : 'Salvar Nova Senha'}
                            </button>
                            <button
                                type="button"
                                className="btn btn-warn btn-full"
                                disabled={loading}
                                onClick={handleGenerateTemp}
                            >
                                🎲 Gerar Senha Temporária Automática
                            </button>
                            <button type="button" className="btn btn-ghost btn-full" disabled={loading} onClick={onClose}>
                                Cancelar
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
}
