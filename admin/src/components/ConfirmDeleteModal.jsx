export default function ConfirmDeleteModal({ user, loading, onClose, onConfirm }) {
    if (!user) return null;

    return (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="delete-user-title">
            <div className="modal-card">
                <h3 id="delete-user-title" className="modal-title">
                    ⚠️ Excluir Conta Permanentemente?
                </h3>
                <p className="modal-subtitle">
                    Tem certeza que deseja excluir <strong>{user.displayName}</strong> (<code>@{user.username}</code>)?
                    Toda a coleção, deck e histórico de duelos desse usuário serão removidos permanentemente.
                </p>
                <div className="modal-actions">
                    <button
                        type="button"
                        className="btn btn-danger"
                        disabled={loading}
                        onClick={() => onConfirm(user)}
                    >
                        {loading ? 'Excluindo...' : 'Excluir Definitivamente'}
                    </button>
                    <button type="button" className="btn btn-ghost" disabled={loading} onClick={onClose}>
                        Cancelar
                    </button>
                </div>
            </div>
        </div>
    );
}
