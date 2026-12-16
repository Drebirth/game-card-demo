import { useState } from 'react';
import { adminApi, setToken } from '../api.js';

export default function AdminLogin({ initialError = '', onAuthenticated }) {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState(initialError);
    const [loading, setLoading] = useState(false);

    async function handleSubmit(event) {
        event.preventDefault();
        setError('');
        setLoading(true);

        try {
            const res = await adminApi.login({
                username: username.trim(),
                password
            });
            if (!res.user || res.user.role !== 'admin') {
                setToken(null);
                setError('Acesso negado: esta conta não possui permissão de Administrador.');
                return;
            }
            setToken(res.token);
            onAuthenticated(res.user);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }

    return (
        <section className="auth-screen">
            <div className="auth-card">
                <div className="auth-brand">
                    <span className="brand-dot" />
                    <div>
                        <h1>
                            CARD DUEL <span className="brand-tag">PAINEL ADMIN</span>
                        </h1>
                        <p className="brand-sub">Gerencie jogadores, permissões (roles), acessos e senhas</p>
                    </div>
                </div>

                <form className="auth-form" onSubmit={handleSubmit}>
                    <div className="form-field">
                        <label htmlFor="admin-username">Usuário Administrador</label>
                        <input
                            id="admin-username"
                            type="text"
                            autoComplete="username"
                            placeholder="ex: Admin"
                            value={username}
                            onChange={e => setUsername(e.target.value)}
                            required
                        />
                    </div>

                    <div className="form-field">
                        <label htmlFor="admin-password">Senha</label>
                        <input
                            id="admin-password"
                            type="password"
                            autoComplete="current-password"
                            placeholder="Digite sua senha"
                            value={password}
                            onChange={e => setPassword(e.target.value)}
                            required
                        />
                    </div>

                    {error && <div className="feedback is-error">{error}</div>}

                    <button className="btn btn-primary btn-full" type="submit" disabled={loading}>
                        {loading ? 'Validando acesso...' : 'Entrar no Painel Admin'}
                    </button>

                    <a className="btn btn-outline btn-full" href="/">
                        Voltar para o Jogo
                    </a>
                </form>
            </div>
        </section>
    );
}
