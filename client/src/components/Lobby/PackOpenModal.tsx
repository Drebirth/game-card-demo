import { Sparkles, X } from 'lucide-react';
import { CARD_ACCENTS, RARITY_CLASSES, RARITY_LABELS, TYPE_LABELS } from '../../constants/cardsMeta';
import type { OpenPackResponse } from '../../types/game';

interface PackOpenModalProps {
    result: OpenPackResponse | null;
    onClose: () => void;
}

export function PackOpenModal({ result, onClose }: PackOpenModalProps) {
    if (!result) return null;

    return (
        <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center bg-ground/85 p-4 backdrop-blur-sm"
            onClick={e => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div className="neon-panel w-full max-w-2xl p-5 sm:p-6">
                <div className="mb-4 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-primary/50 bg-primary-container/60 text-xl">
                            {result.pack.icon}
                        </span>
                        <div>
                            <h2 className="flex items-center gap-1.5 text-base font-extrabold text-on-surface sm:text-lg">
                                <Sparkles className="h-4 w-4 text-warning" />
                                {result.pack.name} Aberto!
                            </h2>
                            <p className="text-xs text-on-surface-muted">
                                {result.pulledCards.length} carta(s) adicionada(s) à sua coleção.
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        aria-label="Fechar"
                        onClick={onClose}
                        className="rounded-lg border border-outline bg-surface-slot p-1.5 text-on-surface-muted hover:text-on-surface"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {result.pulledCards.map((card, idx) => {
                        const accent = CARD_ACCENTS[card.type] || CARD_ACCENTS.monster;
                        return (
                            <article
                                key={`${card.id}-${idx}`}
                                className={`flex flex-col gap-1.5 rounded-xl border bg-surface-slot p-2.5 ${accent.border} ${accent.glow}`}
                            >
                                <div className="flex items-center justify-between gap-1">
                                    <span className={`text-[10px] font-bold uppercase ${accent.badge}`}>
                                        {TYPE_LABELS[card.type] || card.type}
                                    </span>
                                    <span
                                        className={`rounded-full border px-1.5 py-0.5 text-[9px] font-semibold uppercase ${
                                            RARITY_CLASSES[card.rarity] || RARITY_CLASSES.common
                                        }`}
                                    >
                                        {RARITY_LABELS[card.rarity] || card.rarity}
                                    </span>
                                </div>
                                {card.imageUrl ? (
                                    <img
                                        src={card.imageUrl}
                                        alt={card.name}
                                        className="h-24 w-full rounded-lg border border-outline-subtle object-cover"
                                    />
                                ) : (
                                    <div className="flex h-24 w-full items-center justify-center rounded-lg border border-outline-subtle bg-surface text-3xl">
                                        {card.icon || '✦'}
                                    </div>
                                )}
                                <strong className="truncate text-xs text-on-surface">{card.name}</strong>
                                {card.type === 'monster' ? (
                                    <div className="flex items-center justify-between font-mono text-[10px]">
                                        <span className="text-warning">ATK {card.atk}</span>
                                        <span className="text-primary-bright">DEF {card.def}</span>
                                    </div>
                                ) : (
                                    <p className="line-clamp-2 text-[10px] text-on-surface-muted">{card.desc}</p>
                                )}
                            </article>
                        );
                    })}
                </div>

                <button
                    type="button"
                    onClick={onClose}
                    className="w-full rounded-xl bg-gradient-to-r from-primary-deep to-primary py-2.5 text-sm font-bold text-ground transition hover:brightness-110"
                >
                    Guardar na Coleção
                </button>
            </div>
        </div>
    );
}
