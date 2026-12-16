import { useCallback, useEffect, useState } from 'react';
import { adminApi, getToken, setToken } from './api.js';
import AdminLogin from './components/AdminLogin.jsx';
import StatsBar from './components/StatsBar.jsx';
import UserTable from './components/UserTable.jsx';
import ResetPasswordModal from './components/ResetPasswordModal.jsx';
import ConfirmDeleteModal from './components/ConfirmDeleteModal.jsx';

export default function App() {
    const [checkingSession, setCheckingSession] = useState(true);
    const [currentAdmin, setCurrentAdmin] = useState(null);
    const [authError, setAuthError] = useState('');

    const [roles, setRoles] = useState([]);
    const [users, setUsers] = useState([]);
    const [summary, setSummary] = useState(null);

    const [search, setSearch] = useState('');
    const [roleFilter, setRoleFilter] = useState('all');
    const [statusFilter, setStatusFilter] = useState('all');

    const [loadingList, setLoadingList] = useState(false);
    const [busyUserId, setBusyUserId] = useState(null);
    const [feedback, setFeedback] = useState({ kind: '', text: '' });

    const [resetTarget, setResetTarget] = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);

    const loadAdminData = useCallback(
        async (overrides = {}) => {
            setLoadingList(true);
            try {
                const query = {
                    search: overrides.search !== undefined ? overrides.search : search,
                    role: overrides.role !== undefined ? overrides.role : roleFilter,
                    status: overrides.status !== undefined ? overrides.status : statusFilter
                };
                const [rolesRes, usersRes] = await Promise.all([
                    adminApi.getRoles(),
                    adminApi.getUsers(query)
                ]);
                setRoles(rolesRes.roles || []);
                setUsers(usersRes.users || []);
                setSummary(usersRes.summary || null);
            } catch (err) {
                if (err.status === 401 || err.status === 403) {
                    setToken(null);
                    setCurrentAdmin(null);
                    setAuthError(err.message);
                    return;
                }
                setFeedback({ kind: 'error', text: err.message });
            } finally {
                setLoadingList(false);
            }
        },
        [search, roleFilter, statusFilter]
    );

    useEffect(() => {
        async function bootstrap() {
            const token = getToken();
            if (!token) {
                setCheckingSession(false);
                return;
            }
            try {
                const res = await adminApi.me();
                if (res.user && res.user.role === 'admin') {
                    setCurrentAdmin(res.user);
                } else {
                    setAuthError('A sessão atual não pertence a um Administrador. Entre com uma conta Admin.');
                }
            } catch {
                setToken(null);
            } finally {
                setCheckingSession(false);
            }
        }
        bootstrap();
    }, []);

    useEffect(() => {
        if (currentAdmin) {
            loadAdminData();
        }
    }, [currentAdmin, loadAdminData]);

    function handleLogout() {
        setToken(null);
        setCurrentAdmin(null);
        setAuthError('');
        setFeedback({ kind: '', text: '' });
    }

    async function handleChangeRole(user, nextRole) {
        if (nextRole === user.role) return;
        setBusyUserId(user.id);
        setFeedback({ kind: '', text: '' });
        try {
            const res = await adminApi.updateUserRole(user.id, nextRole);
            await loadAdminData();
            setFeedback({
                kind: 'ok',
                text: `Role de ${res.user.displayName} (@${res.user.username}) alterada para "${res.user.role}".`
            });
        } catch (err) {
            setFeedback({ kind: 'error', text: err.message });
        } finally {
            setBusyUserId(null);
        }
    }

    async function handleToggleStatus(user, nextActive) {
        setBusyUserId(user.id);
        setFeedback({ kind: '', text: '' });
        try {
            const res = await adminApi.updateUserStatus(user.id, nextActive);
            await loadAdminData();
            setFeedback({
                kind: 'ok',
                text: nextActive
                    ? `Acesso de ${res.user.displayName} (@${res.user.username}) reativado.`
                    : `Acesso de ${res.user.displayName} (@${res.user.username}) bloqueado e sessões encerradas.`
            });
        } catch (err) {
            setFeedback({ kind: 'error', text: err.message });
        } finally {
            setBusyUserId(null);
        }
    }

    async function handleResetPassword(userId, payload) {
        setBusyUserId(userId);
        setFeedback({ kind: '', text: '' });
        try {
            const res = await adminApi.resetUserPassword(userId, payload);
            await loadAdminData();
            setFeedback({
                kind: 'ok',
                text: `Senha de ${res.user.displayName} (@${res.user.username}) redefinida com sucesso.`
            });
            return res;
        } finally {
            setBusyUserId(null);
        }
    }

    async function handleConfirmDelete(user) {
        setBusyUserId(user.id);
        setFeedback({ kind: '', text: '' });
        try {
            await adminApi.deleteUser(user.id);
            setDeleteTarget(null);
            await loadAdminData();
            setFeedback({
                kind: 'ok',
                text: `Conta "${user.displayName}" (@${user.username}) removida permanentemente.`
            });
        } catch (err) {
            setDeleteTarget(null);
            setFeedback({ kind: 'error', text: err.message });
        } finally {
            setBusyUserId(null);
        }
    }

    if (checkingSession) {
        return (
            <div className="auth-screen">
                <div className="loading-card">Verificando sessão administrativa...</div>
            </div>
        );
    }

    if (!currentAdmin) {
        return (
            <AdminLogin
                initialError={authError}
                onAuthenticated={user => {
                    setAuthError('');
                    setCurrentAdmin(user);
                }}
            />
        );
    }

    return (
        <div className="admin-shell">
            <header className="topbar">
                <div className="brand">
                    <span className="brand-dot" />
                    <div>
                        <h1>
                            CARD DUEL <span className="brand-tag">PAINEL ADMIN</span>
                        </h1>
                        <p className="brand-sub">Controle de usuários, roles, acessos e senhas</p>
                    </div>
                </div>

                <div className="topbar-actions">
                    <div className="admin-chip">
                        <strong>{currentAdmin.displayName}</strong>
                        <span>@{currentAdmin.username} • {currentAdmin.role}</span>
                    </div>
                    <a className="btn btn-outline" href="/">
                        🎮 Voltar ao Jogo
                    </a>
                    <button type="button" className="btn btn-ghost" onClick={handleLogout}>
                        Sair
                    </button>
                </div>
            </header>

            <StatsBar summary={summary} />

            <section className="panel">
                <div className="toolbar">
                    <input
                        className="control-input control-search"
                        type="search"
                        placeholder="Buscar por nome ou @username..."
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                    />

                    <select
                        className="control-input"
                        aria-label="Filtrar por role"
                        value={roleFilter}
                        onChange={e => setRoleFilter(e.target.value)}
                    >
                        <option value="all">Todas as roles</option>
                        {roles.map(r => (
                            <option key={r.code} value={r.code}>
                                {r.name} ({r.code})
                            </option>
                        ))}
                    </select>

                    <select
                        className="control-input"
                        aria-label="Filtrar por status"
                        value={statusFilter}
                        onChange={e => setStatusFilter(e.target.value)}
                    >
                        <option value="all">Todos os status</option>
                        <option value="active">Somente ativos</option>
                        <option value="blocked">Somente bloqueados</option>
                    </select>

                    <button
                        type="button"
                        className="btn btn-primary"
                        disabled={loadingList}
                        onClick={() => loadAdminData()}
                    >
                        {loadingList ? 'Atualizando...' : '↻ Atualizar'}
                    </button>
                </div>

                {feedback.text && (
                    <div className={`feedback is-${feedback.kind || 'ok'}`}>{feedback.text}</div>
                )}

                <UserTable
                    users={users}
                    roles={roles}
                    currentUserId={currentAdmin.id}
                    busyUserId={busyUserId}
                    onChangeRole={handleChangeRole}
                    onToggleStatus={handleToggleStatus}
                    onOpenResetPassword={user => setResetTarget(user)}
                    onOpenDelete={user => setDeleteTarget(user)}
                />
            </section>

            {roles.length > 0 && (
                <section className="panel roles-panel">
                    <h2 className="panel-title">Roles Cadastradas</h2>
                    <div className="roles-grid">
                        {roles.map(role => (
                            <div key={role.code} className="role-card">
                                <div className="role-card-head">
                                    <strong>{role.name}</strong>
                                    <code>{role.code}</code>
                                </div>
                                <p>{role.description}</p>
                            </div>
                        ))}
                    </div>
                </section>
            )}

            <ResetPasswordModal
                user={resetTarget}
                loading={Boolean(resetTarget && busyUserId === resetTarget.id)}
                onClose={() => setResetTarget(null)}
                onSubmit={handleResetPassword}
            />

            <ConfirmDeleteModal
                user={deleteTarget}
                loading={Boolean(deleteTarget && busyUserId === deleteTarget.id)}
                onClose={() => setDeleteTarget(null)}
                onConfirm={handleConfirmDelete}
            />
        </div>
    );
}
