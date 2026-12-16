export default function StatsBar({ summary }) {
    const data = summary || { total: 0, active: 0, blocked: 0, admins: 0 };

    return (
        <div className="stats-grid">
            <div className="stat-card">
                <span className="stat-label">Total Cadastrados</span>
                <strong className="stat-value">{data.total}</strong>
            </div>
            <div className="stat-card is-active">
                <span className="stat-label">Acessos Ativos</span>
                <strong className="stat-value">{data.active}</strong>
            </div>
            <div className="stat-card is-blocked">
                <span className="stat-label">Acessos Bloqueados</span>
                <strong className="stat-value">{data.blocked}</strong>
            </div>
            <div className="stat-card is-admin">
                <span className="stat-label">Administradores</span>
                <strong className="stat-value">{data.admins}</strong>
            </div>
        </div>
    );
}
