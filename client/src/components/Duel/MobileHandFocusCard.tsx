import { useEffect, useState } from 'react';
import type { CardDuelRuntime, DuelCard, DuelState } from '../../types/duel';

interface MobileHandFocusCardProps {
    card: DuelCard | null;
    handIndex: number;
    state: DuelState;
    runtime: CardDuelRuntime;
    onPlayCard?: (handIndex: number) => void;
    onOpenSpotlight?: (card: DuelCard) => void;
}

const ACTION_LABELS: Record<string, string> = {
    monster: 'Invocar Monstro',
    spell: 'Ativar Magia',
    equip: 'Equipar / Baixar',
    field: 'Ativar Campo',
    trap: 'Baixar Armadilha'
};

function getCategorySubtitle(card: DuelCard, elemLabel?: string, stars?: string): string {
    switch (card.type) {
        case 'monster':
            return `Monstro ${stars || '★'} • ${elemLabel || 'Neutro'}`;
        case 'spell':
            return 'Magia';
        case 'equip':
            return 'Equipamento';
        case 'field':
            return `Campo • ${elemLabel || 'Arena'}`;
        case 'trap':
            return 'Armadilha';
        default:
            return card.type;
    }
}

function getCategorySymbol(card: DuelCard, elemIcon?: string): string {
    switch (card.type) {
        case 'monster':
            return elemIcon || '⚔';
        case 'field':
            return elemIcon || '🌐';
        case 'spell':
            return '✦';
        case 'equip':
            return '🔗';
        case 'trap':
            return '◈';
        default:
            return '✦';
    }
}

function getFocusDescription(card: DuelCard, runtime: CardDuelRuntime): string {
    const cardsApi = runtime.Cards;
    if (card.type === 'monster' && card.specialEffect && cardsApi.formatSpecialEffect) {
        return cardsApi.formatSpecialEffect(card.specialEffect, card) || card.desc;
    }
    if (card.type === 'equip' && cardsApi.formatEquipEffect) {
        return cardsApi.formatEquipEffect(card) || card.desc;
    }
    if (card.type === 'field' && cardsApi.formatFieldEffect) {
        return cardsApi.formatFieldEffect(card) || card.desc;
    }
    return card.desc;
}

export function MobileHandFocusCard({
    card,
    handIndex,
    state,
    runtime,
    onPlayCard,
    onOpenSpotlight
}: MobileHandFocusCardProps) {
    const [imgFailed, setImgFailed] = useState(false);

    useEffect(() => {
        setImgFailed(false);
    }, [card?.instanceId, card?.id]);

    if (!card || handIndex < 0) {
        return (
            <div className="mobile-hand-empty">
                Nenhuma carta na mão neste momento.
            </div>
        );
    }

    const showElement = card.type === 'monster' || card.type === 'field';
    const elemMeta = showElement ? runtime.Cards.getElementMeta(card.element) : null;
    const monsterLevel =
        card.type === 'monster'
            ? (runtime.Cards.getMonsterLevel ? runtime.Cards.getMonsterLevel(card) : Number(card.level) || 1)
            : null;
    const monsterStars =
        monsterLevel !== null
            ? (runtime.Cards.formatMonsterStars
                  ? runtime.Cards.formatMonsterStars(monsterLevel)
                  : '★'.repeat(monsterLevel))
            : '';
    const isMainTurnActive =
        state.activePlayer === 'player' &&
        !state.isBusy &&
        !state.winner &&
        state.phase === 'MAIN';
    const actionLabel = ACTION_LABELS[card.type] || 'Usar Carta';

    return (
        <div
            className={`mobile-hand-focus is-type-${card.type}`}
            data-mobile-focus-card="true"
        >
            {card.imageUrl && !imgFailed ? (
                <img
                    className="mobile-hand-focus-art"
                    src={card.imageUrl}
                    alt={card.name}
                    title="Toque para ampliar a carta"
                    onError={() => setImgFailed(true)}
                    onClick={e => {
                        e.stopPropagation();
                        onOpenSpotlight?.(card);
                    }}
                />
            ) : (
                <div
                    className="mobile-hand-focus-icon"
                    title="Toque para ampliar a carta"
                    role="button"
                    tabIndex={0}
                    aria-label={`Ampliar ${card.name}`}
                    onClick={e => {
                        e.stopPropagation();
                        onOpenSpotlight?.(card);
                    }}
                    onKeyDown={e => {
                        if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            e.stopPropagation();
                            onOpenSpotlight?.(card);
                        }
                    }}
                >
                    {card.icon || getCategorySymbol(card, elemMeta?.icon)}
                </div>
            )}

            <div className="mobile-hand-focus-info">
                <div className="mobile-hand-focus-top">
                    <div className="mobile-hand-focus-titles">
                        <h3 className="mobile-hand-focus-name">{card.name}</h3>
                        <span className={`mobile-hand-focus-sub is-type-${card.type}`}>
                            {getCategorySubtitle(card, elemMeta?.label, monsterStars)}
                        </span>
                    </div>
                    <span className="mobile-hand-focus-symbol" aria-hidden="true">
                        {getCategorySymbol(card, elemMeta?.icon)}
                    </span>
                </div>

                {card.type === 'monster' && (
                    <div className="mobile-hand-focus-stats">
                        <span className="focus-atk">
                            ATK <strong>{card.atk}</strong>
                        </span>
                        <span className="focus-def">
                            DEF <strong>{card.def}</strong>
                        </span>
                    </div>
                )}

                <p className="mobile-hand-focus-desc">
                    {monsterLevel && monsterLevel >= 2 && runtime.Cards.formatMonsterLevelRule
                        ? `${runtime.Cards.formatMonsterLevelRule(card)} • ${getFocusDescription(card, runtime)}`
                        : getFocusDescription(card, runtime)}
                </p>

                <button
                    type="button"
                    className={`mobile-hand-focus-btn is-type-${card.type}`}
                    disabled={!isMainTurnActive}
                    onClick={e => {
                        e.stopPropagation();
                        onPlayCard?.(handIndex);
                    }}
                >
                    {actionLabel}
                </button>
            </div>
        </div>
    );
}
