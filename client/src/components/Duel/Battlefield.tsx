import { useEffect, useRef, useState } from 'react';
import type { CardDuelRuntime, DuelOwner, DuelState } from '../../types/duel';
import { CardView } from './CardView';

interface BattlefieldProps {
    state: DuelState;
    runtime: CardDuelRuntime;
}

function DeckPile({ owner, count }: { owner: DuelOwner; count: number }) {
    const prevRef = useRef<number | null>(null);
    const [drawing, setDrawing] = useState(false);

    useEffect(() => {
        if (prevRef.current !== null && count < prevRef.current) {
            setDrawing(true);
            const t = window.setTimeout(() => setDrawing(false), 360);
            prevRef.current = count;
            return () => window.clearTimeout(t);
        }
        prevRef.current = count;
    }, [count]);

    const stack = count === 0 ? '0' : count <= 3 ? '1' : count <= 9 ? '2' : '3';
    const caption = count === 0 ? 'vazio' : count === 1 ? 'carta' : 'cartas';
    const isNpc = owner === 'npc';

    return (
        <div className={`board-deck-col board-deck-${owner}`}>
            <span className="zone-label">Baralho</span>
            <div
                id={`${owner}-deck-pile`}
                className={`deck-pile deck-pile-${owner}${count === 0 ? ' is-empty' : ''}${count > 0 && count <= 3 ? ' is-low' : ''}${drawing ? ' is-drawing' : ''}`}
                data-stack={stack}
                title={isNpc ? `Baralho: ${count} carta(s)` : `Seu baralho: ${count} carta(s)`}
            >
                <div className="deck-card-back">
                    <span className="deck-emblem">{isNpc ? '✦' : '⚡'}</span>
                    <span className="deck-pile-prefix">Deck:</span>
                    <strong id={`${owner}-deck-pile-count`} className="deck-pile-count">
                        {count}
                    </strong>
                    <span id={`${owner}-deck-pile-caption`} className="deck-pile-caption">
                        {caption}
                    </span>
                </div>
            </div>
        </div>
    );
}

function ZoneRow({
    owner,
    zoneKey,
    state,
    runtime
}: {
    owner: DuelOwner;
    zoneKey: 'monster' | 'spellTrap';
    state: DuelState;
    runtime: CardDuelRuntime;
}) {
    const Rules = runtime.Rules;
    const zone =
        zoneKey === 'monster'
            ? state.players[owner].monsterZone
            : state.players[owner].spellTrapZone;

    const isBattle = state.activePlayer === 'player' && state.phase === 'BATTLE';
    const hasAttackerSelected = state.selectedAttackerSlot !== null;
    const pendingSpell = state.pendingSpellAction;
    const pendingTribute = state.pendingTributeSummon || null;

    const isDirectReady =
        zoneKey === 'monster' &&
        owner === 'npc' &&
        isBattle &&
        hasAttackerSelected &&
        !state.isBusy &&
        Rules.getFieldMonsters(state, 'npc').length === 0;

    const attackerCard =
        hasAttackerSelected && state.selectedAttackerSlot !== null
            ? state.players.player.monsterZone[state.selectedAttackerSlot]
            : null;

    const containerId =
        zoneKey === 'monster' ? `${owner}-monster-zone` : `${owner}-spell-zone`;
    const zoneClass = `card-zone ${zoneKey === 'monster' ? 'monster-zone' : 'spell-zone'}${isDirectReady ? ' is-direct-target' : ''}`;
    const labelText =
        owner === 'npc'
            ? zoneKey === 'monster'
                ? 'Monstros (NPC)'
                : 'Magias / Armadilhas (NPC)'
            : zoneKey === 'monster'
              ? 'Seus Monstros'
              : 'Suas Magias / Armadilhas';

    return (
        <div className="zone-row">
            <span className="zone-label">{labelText}</span>
            <div id={containerId} className={zoneClass} data-owner={owner} data-zone={zoneKey}>
                {zone.map((card, i) => {
                    const isSpellTarget = Boolean(
                        pendingSpell &&
                            !state.isBusy &&
                            zoneKey === 'monster' &&
                            card &&
                            ((pendingSpell.card.needsTarget === 'ally_monster' && owner === 'player') ||
                                (pendingSpell.card.needsTarget === 'enemy_monster' && owner === 'npc'))
                    );

                    const isTributeTarget = Boolean(
                        pendingTribute &&
                            !state.isBusy &&
                            zoneKey === 'monster' &&
                            owner === 'player' &&
                            card &&
                            pendingTribute.eligibleSlots.includes(i)
                    );

                    const isTributeSelected = Boolean(
                        isTributeTarget && pendingTribute?.selectedSlots.includes(i)
                    );

                    const isTargetable = Boolean(
                        zoneKey === 'monster' &&
                            owner === 'npc' &&
                            isBattle &&
                            hasAttackerSelected &&
                            !state.isBusy &&
                            card
                    );

                    let matchup: string | null = null;
                    if (isTargetable && attackerCard && card && !card.faceDown) {
                        matchup = Rules.getElementMatchup(attackerCard.element, card.element);
                    }

                    const isSelected = Boolean(
                        (zoneKey === 'monster' &&
                            owner === 'player' &&
                            state.selectedAttackerSlot === i) ||
                            (zoneKey === 'spellTrap' &&
                                owner === 'player' &&
                                pendingSpell?.source === 'field' &&
                                pendingSpell.index === i)
                    );

                    const isReadyAttacker = Boolean(
                        zoneKey === 'monster' &&
                            owner === 'player' &&
                            isBattle &&
                            !state.isBusy &&
                            card &&
                            Rules.canAttackWith(state, 'player', i).ok
                    );

                    const isExhausted = Boolean(
                        zoneKey === 'monster' &&
                            owner === 'player' &&
                            isBattle &&
                            card &&
                            card.position === 'ATK' &&
                            card.hasAttacked &&
                            !Rules.canAttackWith(state, 'player', i).ok
                    );

                    const fullLabel = zoneKey === 'monster' ? `Monstro ${i + 1}` : `M/A ${i + 1}`;
                    const shortLabel = zoneKey === 'monster' ? `M${i + 1}` : 'M/A';

                    return (
                        <div
                            key={i}
                            className={`zone-slot${card ? ' is-occupied' : ''}`}
                            data-owner={owner}
                            data-location={zoneKey}
                            data-index={String(i)}
                        >
                            {card ? (
                                <CardView
                                    card={card}
                                    owner={owner}
                                    location={zoneKey}
                                    index={i}
                                    state={state}
                                    runtime={runtime}
                                    isSelected={isSelected}
                                    isTargetable={isTargetable}
                                    elementMatchup={matchup}
                                    isSpellTarget={isSpellTarget}
                                    isTributeTarget={isTributeTarget}
                                    isTributeSelected={isTributeSelected}
                                    isReadyAttacker={isReadyAttacker}
                                    isExhausted={isExhausted}
                                />
                            ) : (
                                <>
                                    <span className="slot-label-full">{fullLabel}</span>
                                    <span className="slot-label-short">{shortLabel}</span>
                                </>
                            )}
                            {isTributeSelected && (
                                <span className="tribute-chosen-chip">SACRIFÍCIO ✓</span>
                            )}
                            {isTargetable && (matchup === 'advantage' || matchup === 'disadvantage') && (
                                <span className={`target-matchup-chip is-${matchup}`}>
                                    {matchup === 'advantage' ? '+300 ⚡' : '-300 ⚠️'}
                                </span>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

export function Battlefield({ state, runtime }: BattlefieldProps) {
    const activeField = state.activeField?.card ? state.activeField : null;
    const fieldElem = activeField
        ? runtime.Cards.getElementMeta(activeField.card.element)
        : null;
    const fieldOwnerLabel =
        activeField?.ownerKey === 'player'
            ? 'Seu Campo'
            : state.mode === 'p2p'
              ? state.players.npc.name
              : 'Campo do NPC';
    const fieldSummary =
        activeField && runtime.Cards.formatFieldEffect
            ? runtime.Cards.formatFieldEffect(activeField.card)
            : activeField?.card.desc || '';

    const boardClass = `arena-board-surface${fieldElem ? ` field-theme-${fieldElem.code}` : ''}`;

    return (
        <div className={boardClass}>
            {/* Camada de Cenário Dinâmico da Magia de Campo */}
            <div id="field-backdrop-layer" className="field-backdrop-layer" aria-hidden="true">
                <img id="field-backdrop-img" className="field-backdrop-img" alt="" />
                <div className="field-backdrop-scrim" />
                <div className="field-backdrop-edge" />
                <canvas id="field-backdrop-canvas" className="field-backdrop-canvas" />
            </div>

            {/* Slot Único de Magia de Campo */}
            <div
                id="arena-field-slot"
                className={
                    activeField && fieldElem
                        ? `arena-field-slot is-active element-${fieldElem.code}`
                        : 'arena-field-slot is-empty'
                }
                data-location="field"
                data-field-owner={activeField?.ownerKey === 'npc' ? 'npc' : 'player'}
                role="button"
                tabIndex={0}
                aria-label="Zona de Magia de Campo"
            >
                {activeField && fieldElem ? (
                    <>
                        {activeField.card.imageUrl ? (
                            <img
                                className="field-slot-art"
                                src={activeField.card.imageUrl}
                                alt={activeField.card.name}
                            />
                        ) : (
                            <span className="field-slot-icon">
                                {activeField.card.icon || fieldElem.icon || '🌐'}
                            </span>
                        )}
                        <div className="field-slot-info">
                            <div className="field-slot-title">{activeField.card.name}</div>
                            <div className="field-slot-meta">
                                {`${fieldElem.icon} ${fieldElem.label} • ${fieldOwnerLabel} • ${fieldSummary}`}
                            </div>
                        </div>
                        <span className="field-slot-badge">ATIVA</span>
                    </>
                ) : (
                    <span className="field-slot-empty-text">
                        🌐 Terreno Neutro • Nenhuma Magia de Campo ativa
                    </span>
                )}
            </div>

            {/* Zonas do Oponente */}
            <div className="board-half board-npc">
                <DeckPile owner="npc" count={state.players.npc.deck.length} />
                <div className="board-zones-col">
                    <ZoneRow owner="npc" zoneKey="spellTrap" state={state} runtime={runtime} />
                    <ZoneRow owner="npc" zoneKey="monster" state={state} runtime={runtime} />
                </div>
            </div>

            {/* Divisor Central */}
            <div className="mobile-combat-divider" aria-hidden="true">
                <span className="combat-divider-line" />
                <span className="combat-divider-label combat-label-desktop">ZONA DE COMBATE</span>
                <span className="combat-divider-label combat-label-mobile">COMBATE</span>
                <span className="combat-divider-line" />
            </div>

            {/* Zonas do Jogador */}
            <div className="board-half board-player">
                <div className="board-zones-col">
                    <ZoneRow owner="player" zoneKey="monster" state={state} runtime={runtime} />
                    <ZoneRow owner="player" zoneKey="spellTrap" state={state} runtime={runtime} />
                </div>
                <DeckPile owner="player" count={state.players.player.deck.length} />
            </div>
        </div>
    );
}
