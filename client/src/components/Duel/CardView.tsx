import { useState } from 'react';
import type { CardDuelRuntime, DuelCard, DuelOwner, DuelState } from '../../types/duel';

const TYPE_LABELS: Record<string, string> = {
    monster: 'Monstro',
    spell: 'Magia',
    equip: 'Magia de Equipamento',
    field: 'Magia de Campo',
    trap: 'Armadilha'
};

export interface CardViewProps {
    card: DuelCard;
    owner: DuelOwner;
    location: 'hand' | 'monster' | 'spellTrap';
    index: number;
    state: DuelState;
    runtime: CardDuelRuntime;
    isSelected?: boolean;
    isTargetable?: boolean;
    elementMatchup?: string | null;
    isSpellTarget?: boolean;
    isTributeTarget?: boolean;
    isTributeSelected?: boolean;
    isReadyAttacker?: boolean;
    isExhausted?: boolean;
    isHandFocused?: boolean;
}

function getEquipTargetDisplay(
    state: DuelState,
    runtime: CardDuelRuntime,
    equipCard: DuelCard
): { ownerKey: DuelOwner; slot: number; label: string } | null {
    if (equipCard.type !== 'equip' || equipCard.faceDown || !equipCard.equippedTo) {
        return null;
    }
    const resolved = runtime.Rules.getEquippedMonster
        ? runtime.Rules.getEquippedMonster(state, equipCard)
        : null;
    if (!resolved || !resolved.card) return null;
    const hiddenFromPlayer = resolved.ownerKey === 'npc' && Boolean(resolved.card.faceDown);
    return {
        ownerKey: resolved.ownerKey,
        slot: resolved.slot,
        label: hiddenFromPlayer ? `Monstro M${resolved.slot + 1}` : resolved.card.name
    };
}

function CardFrontContent({
    card,
    owner,
    location,
    state,
    runtime
}: {
    card: DuelCard;
    owner: DuelOwner;
    location: 'hand' | 'monster' | 'spellTrap';
    state: DuelState;
    runtime: CardDuelRuntime;
}) {
    const [imgFailed, setImgFailed] = useState(false);
    const cardsApi = runtime.Cards;
    const Rules = runtime.Rules;
    const specialMeta = cardsApi?.SPECIAL_EFFECT_META || null;

    const showElemBadge = card.type === 'monster' || card.type === 'field';
    const elemMeta = showElemBadge
        ? cardsApi.getElementMeta(card.element)
        : null;
    const monsterLevel =
        card.type === 'monster'
            ? (cardsApi.getMonsterLevel ? cardsApi.getMonsterLevel(card) : Number(card.level) || 1)
            : null;
    const monsterStars =
        monsterLevel !== null
            ? (cardsApi.formatMonsterStars ? cardsApi.formatMonsterStars(monsterLevel) : '★'.repeat(monsterLevel))
            : '';
    const monsterLevelTitle =
        monsterLevel !== null && cardsApi.formatMonsterLevelRule
            ? cardsApi.formatMonsterLevelRule(card)
            : '';

    const eqMod =
        card.type === 'monster' && location === 'monster' && Rules.getEquipModifierForMonster
            ? Rules.getEquipModifierForMonster(state, card)
            : null;
    const eqCount = eqMod?.equips?.length || 0;
    const eqNames = eqMod?.equips?.map(e => e.card.name).join(', ') || '';

    const isActiveShield =
        card.type === 'monster' &&
        card.specialEffect?.action === 'shield_once' &&
        !card.shieldUsed &&
        location === 'monster';

    const equipTarget =
        card.type === 'equip' && location === 'spellTrap' && !card.faceDown
            ? getEquipTargetDisplay(state, runtime, card)
            : null;

    const showEffective = card.type === 'monster' && location === 'monster';
    const eff = showEffective
        ? Rules.getEffectiveMonsterStats(state, card)
        : { atk: card.atk, def: card.def, totalMod: { status: 'neutral', atkDelta: 0, defDelta: 0 } };
    const totalMod = eff.totalMod || { status: 'neutral', atkDelta: 0, defDelta: 0 };
    const atkStatus = totalMod.atkDelta > 0 ? 'buff' : totalMod.atkDelta < 0 ? 'debuff' : 'neutral';
    const defStatus = totalMod.defDelta > 0 ? 'buff' : totalMod.defDelta < 0 ? 'debuff' : 'neutral';
    const atkArrow = atkStatus === 'buff' ? '▲' : atkStatus === 'debuff' ? '▼' : '';
    const defArrow = defStatus === 'buff' ? '▲' : defStatus === 'debuff' ? '▼' : '';

    const shortDesc =
        card.type === 'equip'
            ? (cardsApi.formatEquipEffect ? cardsApi.formatEquipEffect(card) : card.desc)
            : card.type === 'field'
              ? (cardsApi.formatFieldEffect ? cardsApi.formatFieldEffect(card) : card.desc)
              : card.desc;

    return (
        <>
            <div className="card-header">
                <span className="card-type-dot">{TYPE_LABELS[card.type] || card.type}</span>
                {card.type === 'monster' && monsterStars && (
                    <span className="card-level-stars" title={monsterLevelTitle}>
                        {monsterStars}
                    </span>
                )}
                {showElemBadge && (
                    <span className="card-header-badges">
                        {elemMeta && (
                            <span
                                className={`card-element-badge element-${elemMeta.code}`}
                                title={`Elemento: ${elemMeta.label}`}
                            >
                                {elemMeta.icon}
                            </span>
                        )}
                        {card.type === 'monster' && card.specialEffect && (
                            <span
                                className={`card-special-badge${isActiveShield ? ' is-shield' : ''}`}
                                title={
                                    cardsApi.formatSpecialEffect?.(card.specialEffect, card) ||
                                    'Efeito Especial'
                                }
                            >
                                {isActiveShield
                                    ? '🛡️'
                                    : specialMeta?.triggers[card.specialEffect.trigger]?.icon || '✦'}
                            </span>
                        )}
                        {card.type === 'monster' && location === 'monster' && eqCount > 0 && (
                            <span
                                className="card-equip-badge"
                                title={`Equipado com: ${eqNames}`}
                            >
                                {eqCount > 1 ? `🔗${eqCount}` : '🔗'}
                            </span>
                        )}
                        {card.type === 'monster' && location === 'monster' && (
                            <span
                                className={`card-pos-badge${card.position === 'DEF' ? ' is-def' : ''}`}
                            >
                                {card.position || 'ATK'}
                            </span>
                        )}
                    </span>
                )}
                {card.type === 'equip' && location === 'spellTrap' && !card.faceDown && (
                    <span className="card-header-badges">
                        <span
                            className="card-equip-badge"
                            title={
                                equipTarget
                                    ? `Vinculada a: ${equipTarget.label}`
                                    : `Magia de Equipamento (${owner})`
                            }
                        >
                            🔗
                        </span>
                    </span>
                )}
            </div>

            {card.imageUrl && !imgFailed ? (
                <img
                    className="card-art"
                    src={card.imageUrl}
                    alt={card.name}
                    onError={() => setImgFailed(true)}
                />
            ) : (
                <div className="card-icon">{card.icon || '✦'}</div>
            )}

            <div className="card-name">{card.name}</div>

            {card.type === 'monster' ? (
                <div className="card-stats">
                    <span
                        className={`stat-atk${atkStatus !== 'neutral' ? ` is-field-${atkStatus}` : ''}`}
                    >
                        <span className="stat-prefix">ATK </span>
                        {`${eff.atk}${atkArrow}`}
                    </span>
                    <span
                        className={`stat-def${defStatus !== 'neutral' ? ` is-field-${defStatus}` : ''}`}
                    >
                        <span className="stat-prefix">DEF </span>
                        {`${eff.def}${defArrow}`}
                    </span>
                </div>
            ) : equipTarget ? (
                <div className="card-equip-link-chip">{`🔗 ${equipTarget.label}`}</div>
            ) : (
                <div className="card-short-desc">{shortDesc || card.desc}</div>
            )}

            {location === 'hand' && card.type !== 'monster' && (
                <div className="card-dock-symbol" aria-hidden="true">
                    {card.type === 'field'
                        ? elemMeta?.icon || '🌐'
                        : card.type === 'equip'
                          ? '🔗'
                          : card.type === 'trap'
                            ? '◈'
                            : '✦'}
                </div>
            )}
        </>
    );
}

export function CardView({
    card,
    owner,
    location,
    index,
    state,
    runtime,
    isSelected,
    isTargetable,
    elementMatchup,
    isSpellTarget,
    isTributeTarget,
    isTributeSelected,
    isReadyAttacker,
    isExhausted,
    isHandFocused
}: CardViewProps) {
    const stateClasses = [
        'card',
        isSelected ? 'is-selected' : '',
        isHandFocused ? 'is-hand-focused' : '',
        isTargetable ? 'is-targetable' : '',
        isTargetable && (elementMatchup === 'advantage' || elementMatchup === 'disadvantage')
            ? `is-elem-${elementMatchup}`
            : '',
        isSpellTarget ? 'is-spell-target' : '',
        isTributeTarget ? 'is-tribute-target' : '',
        isTributeSelected ? 'is-tribute-selected' : '',
        isReadyAttacker ? 'is-ready-attacker' : '',
        isExhausted ? 'is-exhausted' : ''
    ]
        .filter(Boolean)
        .join(' ');

    const isDefenseMonster = location === 'monster' && card.position === 'DEF';

    if (isDefenseMonster && card.faceDown) {
        if (owner === 'npc') {
            return (
                <div className="card-defense-wrap">
                    <div
                        className={`${stateClasses} card-facedown card-defense-facedown`}
                        data-owner={owner}
                        data-location={location}
                        data-index={String(index)}
                        data-position={card.position || 'DEF'}
                    >
                        <div className="card-facedown-emblem">🛡️</div>
                        <div className="card-facedown-label">Defesa</div>
                    </div>
                </div>
            );
        }

        return (
            <div className="card-defense-wrap is-peekable">
                <div
                    className={`${stateClasses} card-monster card-defense-peek${card.specialEffect ? ' card-has-special' : ''}`}
                    data-owner={owner}
                    data-location={location}
                    data-index={String(index)}
                    data-position={card.position || 'DEF'}
                >
                    <div className="card-front-face">
                        <CardFrontContent
                            card={card}
                            owner={owner}
                            location={location}
                            state={state}
                            runtime={runtime}
                        />
                    </div>
                    <div className="card-back-face">
                        <div className="card-facedown-emblem">🛡️</div>
                        <div className="card-facedown-label">Defesa</div>
                    </div>
                </div>
            </div>
        );
    }

    if (card.faceDown && location !== 'monster') {
        const downIcon =
            owner === 'npc'
                ? '✦'
                : card.type === 'trap'
                  ? '🔮'
                  : card.type === 'equip'
                    ? '🔗'
                    : '📜';
        const downLabel = owner === 'npc' ? 'Baixada' : card.name;
        return (
            <div
                className={`${stateClasses} card-facedown`}
                data-owner={owner}
                data-location={location}
                data-index={String(index)}
            >
                <div className="card-facedown-emblem">{downIcon}</div>
                <div className="card-facedown-label">{downLabel}</div>
            </div>
        );
    }

    const equipTarget =
        card.type === 'equip' && location === 'spellTrap' && !card.faceDown
            ? getEquipTargetDisplay(state, runtime, card)
            : null;

    const frontNode = (
        <div
            className={`${stateClasses} card-${card.type}${card.type === 'monster' && card.specialEffect ? ' card-has-special' : ''}`}
            data-owner={owner}
            data-location={location}
            data-index={String(index)}
            data-position={card.type === 'monster' ? card.position || 'ATK' : undefined}
            data-equip-target-owner={equipTarget?.ownerKey}
            data-equip-target-slot={equipTarget ? String(equipTarget.slot) : undefined}
        >
            <CardFrontContent
                card={card}
                owner={owner}
                location={location}
                state={state}
                runtime={runtime}
            />
        </div>
    );

    if (isDefenseMonster) {
        return <div className="card-defense-wrap">{frontNode}</div>;
    }

    return frontNode;
}
