import { Trash2 } from 'lucide-react';
import type { Card } from '../../types/game';

interface DeleteCardModalProps {
    card: Card | null;
    deleting: boolean;
    onConfirm: () => void;
    onCancel: () => void;
}

export function DeleteCardModal({ card, deleting, onConfirm, onCancel }: DeleteCardModalProps) {
    if (!card) return null;

    const usage = card.usage || { npcNames: [], playerOwnersCount: 0, playerDecksCount: 0 };
    const extraNotice =
        usage.playerOwnersCount > 0 || usage.playerDecksCount > 0
            ? ` Ela está atualmente na coleção de ${usage.playerOwnersCount} jogador(es) e será removida automaticamente.`
            : '';

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-ground/85 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="studio-delete-title"
            onClick={e => {
                if (e.target === e.currentTarget && !deleting) onCancel();
            }}
        >
            <div className="neon-panel w-full max-w-md border-danger/50 p-5 sm:p-6">
                <div className="mb-3 flex items-center gap-2.5">
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-danger/50 bg-red-950/60 text-danger">
                        <Trash2 className="h-4 w-4" />
                    </span>
                    <h2 id="studio-delete-title" className="text-base font-bold text-on-surface">
                        Excluir Carta do Catálogo?
                    </h2>
                </div>

                <p className="mb-5 text-xs leading-relaxed text-on-surface-muted sm:text-sm">
                    Tem certeza que deseja excluir{' '}
                    <strong className="text-on-surface">"{card.name}"</strong>{' '}
                    <span className="font-mono text-xs text-primary-bright">({card.code})</span> do
                    catálogo global?{extraNotice}
                </p>

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        disabled={deleting}
                        onClick={onConfirm}
                        className="flex-1 rounded-xl border border-danger/60 bg-danger px-4 py-2.5 text-sm font-bold text-ground transition hover:brightness-110 disabled:opacity-50"
                    >
                        {deleting ? 'Excluindo...' : 'Excluir Carta'}
                    </button>
                    <button
                        type="button"
                        disabled={deleting}
                        onClick={onCancel}
                        className="rounded-xl border border-outline bg-surface-slot px-4 py-2.5 text-sm font-medium text-on-surface-muted transition hover:text-on-surface disabled:opacity-50"
                    >
                        Cancelar
                    </button>
                </div>
            </div>
        </div>
    );
}
