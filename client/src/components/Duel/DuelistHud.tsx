import { useEffect, useState } from 'react';
import type { CardDuelRuntime, DuelCard, DuelOwner, DuelState } from '../../types/duel';
import { CardView } from './CardView';
import { MobileHandFocusCard } from './MobileHandFocusCard';

interface DuelistHudProps {
    side: DuelOwner;
    state: DuelState;
    runtime: CardDuelRuntime;
    focusedHandIndex?: number;
    onPlayHandCard?: (handIndex: number) => void;
    onOpenSpotlight?: (card: DuelCard) => void;
}

export function DuelistHud({
    side,
    state,
    runtime,
    focusedHandIndex,
    onPlayHandCard,
    onOpenSpotlight
}: DuelistHudProps) {
    const p = state.players[side];
    const maxLp = p.maxLp || 4000;
    const lpPct = Math.max(0, Math.min(100, (p.lp / maxLp) * 100));
    const [trailPct, setTrailPct] = useState(lpPct);

    useEffect(() => {
        if (lpPct >= trailPct) {
            setTrailPct(lpPct);
            return;
        }
        const timer = window.setTimeout(() => setTrailPct(lpPct), 220);
        return () => window.clearTimeout(timer);
    }, [lpPct, trailPct]);

    const isNpc = side === 'npc';
    const isRevealed = runtime.Rules.isHandRevealed(state, side);
    const isPlayerActive =
        state.activePlayer === 'player' && !state.isBusy && !state.winner;
    const resolvedFocusIndex =
        !isNpc && p.hand.length > 0
            ? Math.max(0, Math.min(focusedHandIndex ?? 0, p.hand.length - 1))
            : -1;
    const focusedCard = resolvedFocusIndex >= 0 ? p.hand[resolvedFocusIndex] : null;

    if (isNpc) {
        return (
            <div className="arena-opponent-card">
                <div className="duelist-hud hud-npc">
                    <div className="duelist-identity">
                        <div id="npc-avatar" className="avatar">
                            {state.npcProfile?.avatar || '🤖'}
                        </div>
                        <div className="duelist-id-text">
                            <div className="duelist-name-row">
                                <strong id="npc-name">{p.name}</strong>
                                <span id="npc-title" className="duelist-subtitle">
                                    {state.npcProfile?.title || 'Oponente'}
                                </span>
                            </div>
                            <div className="lp-bar-track">
                                <div
                                    id="npc-lp-trail"
                                    className="lp-bar-trail"
                                    style={{ width: `${trailPct}%` }}
                                />
                                <div
                                    id="npc-lp-bar"
                                    className="lp-bar-fill lp-npc"
                                    style={{ width: `${lpPct}%` }}
                                />
                            </div>
                        </div>
                    </div>
                    <div className="duelist-stats">
                        <div className="lp-readout">
                            <span className="stat-label">PV</span>
                            <strong id="npc-lp-value" className="lp-number">
                                {p.lp}
                            </strong>
                            <span id="npc-lp-max" className="lp-max-readout">
                                {`/ ${maxLp} PV`}
                            </span>
                        </div>
                        <div className="mini-counters">
                            <span className="counter-pill" title="Cartas na mão">
                                <span className="counter-icon">✋</span>
                                <span className="counter-text">Mão</span>{' '}
                                <strong id="npc-hand-count">{p.hand.length}</strong>
                            </span>
                            <span className="counter-pill" title="Cartas no baralho">
                                <span className="counter-icon">🃏</span>
                                <span className="counter-text">Baralho</span>{' '}
                                <strong id="npc-deck-count">{p.deck.length}</strong>
                            </span>
                            <span className="counter-pill" title="Cemitério">
                                <span className="counter-icon">🪦</span>
                                <span className="counter-text">Cemitério</span>{' '}
                                <strong id="npc-grave-count">{p.graveyard.length}</strong>
                            </span>
                        </div>
                    </div>
                </div>

                <div
                    id="npc-hand-revealed-badge"
                    className={`hand-reveal-badge${isRevealed ? '' : ' hidden'}`}
                >
                    {`👁️ Mão de ${p.name} revelada`}
                </div>
                <div
                    id="npc-hand"
                    className={`npc-hand${isRevealed ? ' is-revealed' : ''}`}
                    aria-label="Mão do oponente"
                >
                    {isRevealed
                        ? p.hand.map((card, i) => (
                              <div
                                  key={card.instanceId || `${card.id}-${i}`}
                                  className="npc-revealed-card"
                              >
                                  <CardView
                                      card={card}
                                      owner="npc"
                                      location="hand"
                                      index={i}
                                      state={state}
                                      runtime={runtime}
                                  />
                              </div>
                          ))
                        : p.hand.map((_, i) => <div key={i} className="npc-mini-back" />)}
                </div>
            </div>
        );
    }

    return (
        <div className="arena-player-card">
            <div className="duelist-hud hud-player">
                <div className="duelist-identity">
                    <div className="avatar avatar-player">⚡</div>
                    <div className="duelist-id-text">
                        <div className="duelist-name-row">
                            <strong id="player-name">{p.name}</strong>
                            <span className="duelist-subtitle">Desafiante</span>
                        </div>
                        <div className="lp-bar-track">
                            <div
                                id="player-lp-trail"
                                className="lp-bar-trail"
                                style={{ width: `${trailPct}%` }}
                            />
                            <div
                                id="player-lp-bar"
                                className="lp-bar-fill lp-player"
                                style={{ width: `${lpPct}%` }}
                            />
                        </div>
                    </div>
                </div>
                <div className="duelist-stats">
                    <div className="lp-readout">
                        <span className="stat-label">PV</span>
                        <strong id="player-lp-value" className="lp-number">
                            {p.lp}
                        </strong>
                        <span id="player-lp-max" className="lp-max-readout">
                            {`/ ${maxLp} PV`}
                        </span>
                    </div>
                    <div className="mini-counters">
                        <span className="counter-pill" title="Cartas no baralho">
                            <span className="counter-icon">🃏</span>
                            <span className="counter-text">Baralho</span>{' '}
                            <strong id="player-deck-count">{p.deck.length}</strong>
                        </span>
                        <span className="counter-pill" title="Cartas na mão">
                            <span className="counter-icon">✋</span>
                            <span className="counter-text">Mão</span>{' '}
                            <strong id="player-hand-count">{p.hand.length}</strong>
                        </span>
                        <span className="counter-pill" title="Cemitério">
                            <span className="counter-icon">🪦</span>
                            <span className="counter-text">Cemitério</span>{' '}
                            <strong id="player-grave-count">{p.graveyard.length}</strong>
                        </span>
                    </div>
                </div>
            </div>

            <div className="player-hand-wrapper">
                <div className="player-hand-header">
                    <div className="zone-label">Sua Mão (+1 carta comprada por turno)</div>
                    <span className="mobile-hand-count-label">{`Mão (${p.hand.length})`}</span>
                    <span
                        id="player-hand-revealed-badge"
                        className={`hand-reveal-badge${isRevealed ? '' : ' hidden'}`}
                    >
                        👁️ Mão revelada ao oponente
                    </span>
                </div>
                <MobileHandFocusCard
                    key={
                        focusedCard
                            ? focusedCard.instanceId || `${focusedCard.id}-${resolvedFocusIndex}`
                            : 'empty'
                    }
                    card={focusedCard}
                    handIndex={resolvedFocusIndex}
                    state={state}
                    runtime={runtime}
                    onPlayCard={onPlayHandCard}
                    onOpenSpotlight={onOpenSpotlight}
                />
                <div id="player-hand" className="player-hand" aria-label="Sua mão">
                    {p.hand.map((card, i) => (
                        <CardView
                            key={card.instanceId || `${card.id}-${i}`}
                            card={card}
                            owner="player"
                            location="hand"
                            index={i}
                            state={state}
                            runtime={runtime}
                            isHandFocused={i === resolvedFocusIndex}
                            isSelected={
                                state.pendingSpellAction?.source === 'hand' &&
                                state.pendingSpellAction.index === i
                            }
                            isReadyAttacker={
                                isPlayerActive &&
                                state.phase === 'MAIN' &&
                                (card.type === 'monster'
                                    ? !p.hasSummonedThisTurn
                                    : card.type === 'field'
                                      ? runtime.Rules.canActivateFieldSpell(state, 'player', i).ok
                                      : true)
                            }
                        />
                    ))}
                </div>
            </div>
        </div>
    );
}
