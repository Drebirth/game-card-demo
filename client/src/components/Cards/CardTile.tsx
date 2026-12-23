import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import {
    CARD_ACCENTS,
    RARITY_CLASSES,
    RARITY_LABELS,
    TYPE_LABELS,
    formatSpecialEffect,
    formatMonsterStars,
    getMonsterLevel,
    getElementMeta
} from '../../constants/cardsMeta';
import type { Card, DeckRules } from '../../types/game';

interface CardTileProps {
    card: Card;
    owned: number;
    inDeck: number;
    rules: DeckRules;
    totalDraft: number;
    fieldsInDeck: number;
    onAdjust: (cardId: number, delta: number) => void;
}

export function CardTile({
    card,
    owned,
    inDeck,
    rules,
    totalDraft,
    fieldsInDeck,
    onAdjust
}: CardTileProps) {
    const [imgFailed, setImgFailed] = useState(false);

    const accent = CARD_ACCENTS[card.type] || CARD_ACCENTS.monster;
    const rarityCap = rules.maxCopiesByRarity?.[card.rarity] ?? rules.maxCopies;
    const maxUsable = Math.min(owned, rarityCap);
    const fieldCapReached = card.type === 'field' && fieldsInDeck >= rules.maxFieldSpells;
    const canAdd = inDeck < maxUsable && totalDraft < rules.maxDeckSize && !fieldCapReached;
    const showElement = card.type === 'monster' || card.type === 'field';
    const elemMeta = showElement ? getElementMeta(card.element) : null;
    const monsterLevel = card.type === 'monster' ? getMonsterLevel(card) : null;
    const specialText = card.type === 'monster' ? formatSpecialEffect(card.specialEffect) : null;

    return (
        <article
            className={`flex flex-col justify-between gap-2 rounded-xl border bg-surface-slot/95 p-2.5 transition ${accent.border} ${accent.glow}`}
        >
            {/* Topo: Tipo + Nível (monstros) + Raridade */}
            <div className="flex items-center justify-between gap-1">
                <span className={`truncate text-[10px] font-bold uppercase tracking-wide ${accent.badge}`}>
                    {TYPE_LABELS[card.type] || card.type}
                    {monsterLevel !== null && (
                        <span className="ml-1 text-amber-300" title={`Nível ${monsterLevel}`}>
                            {formatMonsterStars(monsterLevel)}
                        </span>
                    )}
                </span>
                <span
                    className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] font-semibold uppercase ${
                        RARITY_CLASSES[card.rarity] || RARITY_CLASSES.common
                    }`}
                >
                    {RARITY_LABELS[card.rarity] || card.rarity}
                </span>
            </div>

            {/* Corpo: Arte, Nome, Elemento, Stats/Descrição */}
            <div className="flex flex-1 flex-col gap-1.5">
                {card.imageUrl && !imgFailed ? (
                    <img
                        src={card.imageUrl}
                        alt={card.name}
                        loading="lazy"
                        onError={() => setImgFailed(true)}
                        className="h-20 w-full rounded-lg border border-outline-subtle object-cover sm:h-24"
                    />
                ) : (
                    <div className="flex h-20 w-full items-center justify-center rounded-lg border border-outline-subtle bg-surface text-3xl sm:h-24">
                        {card.icon || '✦'}
                    </div>
                )}

                <h3 className="truncate text-xs font-bold text-on-surface sm:text-[13px]">
                    {card.name}
                </h3>

                {elemMeta && (
                    <span
                        className={`inline-flex w-fit items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${elemMeta.classes}`}
                    >
                        <span>{elemMeta.icon}</span>
                        <span>{card.type === 'field' ? `Campo ${elemMeta.label}` : elemMeta.label}</span>
                    </span>
                )}

                {card.type === 'monster' ? (
                    <div className="mt-auto space-y-1 pt-0.5">
                        <div className="flex items-center justify-between rounded-md border border-outline-subtle bg-ground/70 px-2 py-1 font-mono text-[11px] font-semibold tabular-nums">
                            <span className="text-warning">ATK {card.atk}</span>
                            <span className="text-primary-bright">DEF {card.def}</span>
                        </div>
                        {specialText && (
                            <p className="line-clamp-2 rounded-md border border-warning/30 bg-secondary-container/40 px-1.5 py-1 text-[10px] leading-tight text-warning">
                                {specialText}
                            </p>
                        )}
                    </div>
                ) : (
                    <p className="line-clamp-2 text-[11px] leading-snug text-on-surface-muted">
                        {card.desc}
                    </p>
                )}
            </div>

            {/* Rodapé: Contador e botões -/+ táteis */}
            <div className="space-y-1.5 border-t border-outline-subtle pt-2">
                <div className="flex items-center justify-between font-mono text-[10px] text-on-surface-muted tabular-nums">
                    <span>
                        Deck: <strong className={inDeck > 0 ? 'text-primary-bright' : 'text-on-surface'}>{inDeck}</strong>/{rarityCap}
                    </span>
                    <span>Possui {owned}</span>
                </div>
                {fieldCapReached && inDeck === 0 && (
                    <p className="text-center font-mono text-[9px] text-warning">
                        Limite de {rules.maxFieldSpells} campos no deck
                    </p>
                )}

                <div className="grid grid-cols-2 gap-1.5">
                    <button
                        type="button"
                        aria-label={`Remover ${card.name} do deck`}
                        disabled={inDeck <= 0}
                        onClick={() => onAdjust(card.id, -1)}
                        className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-outline bg-surface text-on-surface transition hover:border-danger/60 active:scale-95 disabled:opacity-35 disabled:active:scale-100"
                    >
                        <Minus className="h-4 w-4" />
                    </button>
                    <button
                        type="button"
                        aria-label={`Adicionar ${card.name} ao deck`}
                        disabled={!canAdd}
                        onClick={() => onAdjust(card.id, 1)}
                        className="inline-flex min-h-[36px] items-center justify-center rounded-lg bg-gradient-to-r from-primary-deep to-primary text-ground transition hover:brightness-110 active:scale-95 disabled:opacity-35 disabled:active:scale-100"
                    >
                        <Plus className="h-4 w-4" />
                    </button>
                </div>
            </div>
        </article>
    );
}
