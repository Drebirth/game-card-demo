function formatDate(iso) {
    if (!iso) return '—';
    try {
        return new Date(iso).toLocaleDateString('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
        });
    } catch {
        return '—';
    }
}

export default function UserTable({
    users,
    roles,
    currentUserId,
    busyUserId,
    onChangeRole,
    onToggleStatus,
    onOpenResetPassword,
    onOpenDelete
}) {
    if (!users || users.length === 0) {
        return (
            <div className="empty-box">
                Nenhum usuário encontrado com os filtros aplicados.
            </div>
        );
    }

    const roleNameByCode = Object.fromEntries((roles || []).map(r => [r.code, r.name]));

    return (
        <div className="table-wrap">
            <table className="admin-table">
                <thead>
                    <tr>
                        <th>Usuário</th>
                        <th>Role</th>
                        <th>Status</th>
                        <th>Progresso</th>
                        <th>Cadastro</th>
                        <th className="col-actions">Ações</th>
                    </tr>
                </thead>
                <tbody>
                    {users.map(user => {
                        const isSelf = user.id === currentUserId;
                        const isBusy = busyUserId === user.id;
                        const nextStatus = !user.isActive;

                        return (
                            <tr key={user.id} className={!user.isActive ? 'is-row-blocked' : ''}>
                                <td>
                                    <div className="user-cell">
                                        <strong>
                                            {user.displayName}{' '}
                                            {isSelf && <span className="self-tag">(Você)</span>}
                                        </strong>
                                        <span className="muted-line">@{user.username}</span>
                                    </div>
                                </td>
                                <td>
                                    <select
                                        className={`role-select role-${user.role}`}
                                        value={user.role}
                                        disabled={isSelf || isBusy}
                                        title={isSelf ? 'Você não pode alterar sua própria role.' : 'Alterar role'}
                                        onChange={e => onChangeRole(user, e.target.value)}
                                    >
                                        {(roles && roles.length > 0
                                            ? roles
                                            : [
                                                  { code: 'player', name: 'Jogador' },
                                                  { code: 'admin', name: 'Administrador' }
                                              ]
                                        ).map(r => (
                                            <option key={r.code} value={r.code}>
                                                {r.name} ({r.code})
                                            </option>
                                        ))}
                                    </select>
                                    <div className="role-sub">{roleNameByCode[user.role] || user.role}</div>
                                </td>
                                <td>
                                    <div className="status-stack">
                                        <span className={`status-pill ${user.isActive ? 'is-ok' : 'is-blocked'}`}>
                                            {user.isActive ? '● Ativo' : '⛔ Bloqueado'}
                                        </span>
                                        {user.mustChangePassword && (
                                            <span className="pending-pw-pill">🔑 Troca de senha pendente</span>
                                        )}
                                    </div>
                                </td>
                                <td>
                                    <div className="progress-cell">
                                        <span>
                                            <strong>{user.wins}V</strong> / <strong>{user.losses}D</strong>
                                        </span>
                                        <span className="muted-line">
                                            {user.cardsCount} cartas • {user.duelsCount} duelos
                                        </span>
                                    </div>
                                </td>
                                <td className="date-cell">{formatDate(user.createdAt)}</td>
                                <td>
                                    <div className="row-actions">
                                        <button
                                            type="button"
                                            className={`btn btn-xs ${user.isActive ? 'btn-warn' : 'btn-success'}`}
                                            disabled={isSelf || isBusy}
                                            title={
                                                isSelf
                                                    ? 'Você não pode bloquear sua própria conta.'
                                                    : user.isActive
                                                        ? 'Bloquear acesso e encerrar sessões'
                                                        : 'Reativar acesso'
                                            }
                                            onClick={() => onToggleStatus(user, nextStatus)}
                                        >
                                            {user.isActive ? 'Bloquear' : 'Reativar'}
                                        </button>
                                        <button
                                            type="button"
                                            className="btn btn-xs btn-outline"
                                            disabled={isBusy}
                                            onClick={() => onOpenResetPassword(user)}
                                        >
                                            Resetar Senha
                                        </button>
                                        <button
                                            type="button"
                                            className="btn btn-xs btn-danger"
                                            disabled={isSelf || isBusy}
                                            title={
                                                isSelf
                                                    ? 'Você não pode excluir sua própria conta.'
                                                    : 'Excluir usuário permanentemente'
                                            }
                                            onClick={() => onOpenDelete(user)}
                                        >
                                            Excluir
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
