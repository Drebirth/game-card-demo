import { useEffect, useRef, useState } from 'react';
import type { CardDuelRuntime, DuelState } from '../../types/duel';

interface ControlBarProps {
    state: DuelState;
    runtime: CardDuelRuntime;
    hintOverride?: string | null;
    onOpenTwist: () => void;
    onBattlePhase: () => void;
    onDirectAttack: () => void;
    onCancelAction: () => void;
    onEndTurn: () => void;
    onMobileConcede: () => void;
}

function getHintMessage(state: DuelState, runtime: CardDuelRuntime): string {
    const oppName = state.mode === 'p2p' ? state.players.npc.name : 'o NPC';
    if (state.winner) return state.winReason;
    if (state.isBusy) return 'Executando ação...';
    if (state.activePlayer !== 'player') {
        return `Vez de ${state.players.npc.name}...`;
    }
    if (state.pendingTributeSummon) {
        const pt = state.pendingTributeSummon;
        const chosen = pt.selectedSlots.length;
        if (pt.requiredCount === 1) {
            return `Sacrifício para ${pt.card.name}: selecione 1 monstro aliado destacado no campo.`;
        }
        const elemCode = String(pt.card.element || 'neutral').toLowerCase();
        if (elemCode === 'neutral') {
            return `Sacrifício para ${pt.card.name} (${chosen}/${pt.requiredCount}): selecione ${pt.requiredCount} monstros ⚪ Neutro.`;
        }
        const meta = runtime.Cards.getElementMeta(elemCode);
        return `Sacrifício para ${pt.card.name} (${chosen}/${pt.requiredCount}): selecione ${pt.requiredCount} monstros ${meta.icon} ${meta.label} ou ⚪ Neutro.`;
    }
    if (state.pendingSpellAction) {
        return state.pendingSpellAction.card.needsTarget === 'ally_monster'
            ? `Escolha um monstro aliado para equipar ${state.pendingSpellAction.card.name}.`
            : `Escolha um monstro de ${oppName} para destruir.`;
    }
    if (state.phase === 'MAIN') {
        if (runtime.Rules.canUseTwist(state, 'player')) {
            return '🎲 Reviravolta disponível! Clique no botão dourado para rolar o d10.';
        }
        return state.turnNumber === 1
            ? '1º Turno: invoque monstros, ative magias ou baixe armadilhas (sem ataques).'
            : 'Fase Principal: jogue cartas ou avance para a Fase de Batalha.';
    }
    if (state.selectedAttackerSlot !== null) {
        const oppMonsters = runtime.Rules.getFieldMonsters(state, 'npc');
        return oppMonsters.length === 0
            ? 'Campo inimigo vazio! Clique em "Ataque Direto" ou na área inimiga.'
            : 'Escolha um monstro inimigo destacado para atacar.';
    }
    return 'Fase de Batalha: selecione um monstro seu em modo de Ataque.';
}

export function ControlBar({
    state,
    runtime,
    hintOverride,
    onOpenTwist,
    onBattlePhase,
    onDirectAttack,
    onCancelAction,
    onEndTurn,
    onMobileConcede
}: ControlBarProps) {
    const isPlayerTurn = state.activePlayer === 'player';
    const turnTimer = state.mode === 'p2p' && !state.winner ? state.pvp?.turnTimer || null : null;
    const anchorRef = useRef<{ receivedAt: number; remainingMs: number; paused: boolean }>({
        receivedAt: Date.now(),
        remainingMs: turnTimer?.remainingMs ?? 0,
        paused: Boolean(turnTimer?.paused)
    });
    const lastTickSecRef = useRef<number | null>(null);
    const [timerSecsLeft, setTimerSecsLeft] = useState<number | null>(
        turnTimer ? Math.max(0, Math.ceil(turnTimer.remainingMs / 1000)) : null
    );

    useEffect(() => {
        if (!turnTimer) {
            setTimerSecsLeft(null);
            lastTickSecRef.current = null;
            return;
        }
        anchorRef.current = {
            receivedAt: Date.now(),
            remainingMs: turnTimer.remainingMs,
            paused: turnTimer.paused
        };
        const computeSecs = () => {
            const { receivedAt, remainingMs, paused } = anchorRef.current;
            const leftMs = paused ? remainingMs : Math.max(0, remainingMs - (Date.now() - receivedAt));
            return Math.max(0, Math.ceil(leftMs / 1000));
        };
        const initialSecs = computeSecs();
        setTimerSecsLeft(initialSecs);
        if (turnTimer.paused || initialSecs > 5) {
            lastTickSecRef.current = null;
        }

        const interval = window.setInterval(() => {
            const nextSecs = computeSecs();
            setTimerSecsLeft(nextSecs);
            if (
                isPlayerTurn &&
                !anchorRef.current.paused &&
                nextSecs >= 1 &&
                nextSecs <= 5 &&
                lastTickSecRef.current !== nextSecs
            ) {
                lastTickSecRef.current = nextSecs;
                runtime.SFX?.playTimerTick?.();
            }
        }, 250);

        return () => window.clearInterval(interval);
    }, [turnTimer, isPlayerTurn, runtime.SFX]);

    const showTwist = !state.isBusy && runtime.Rules.canUseTwist(state, 'player');
    const canBattle = !state.isBusy && runtime.Rules.canEnterBattlePhase(state, 'player').ok;
    const canDirect =
        isPlayerTurn &&
        !state.isBusy &&
        !state.winner &&
        state.phase === 'BATTLE' &&
        state.selectedAttackerSlot !== null &&
        runtime.Rules.getFieldMonsters(state, 'npc').length === 0;
    const hasCancelable =
        isPlayerTurn &&
        !state.isBusy &&
        (state.selectedAttackerSlot !== null ||
            state.pendingSpellAction !== null ||
            Boolean(state.pendingTributeSummon));

    const timerPaused = Boolean(turnTimer?.paused);
    const timerIsCritical = !timerPaused && timerSecsLeft !== null && timerSecsLeft <= 10;
    const timerIsWarning = !timerPaused && timerSecsLeft !== null && timerSecsLeft > 10 && timerSecsLeft <= 15;
    const timerTitle = turnTimer
        ? timerPaused
            ? turnTimer.pauseReason === 'trap'
                ? 'Cronômetro pausado aguardando decisão de Armadilha'
                : 'Cronômetro pausado aguardando escolha no Cemitério'
            : `Tempo do turno${
                  (turnTimer.consecutiveTimeouts?.[state.activePlayer] || 0) > 0
                      ? ` • Timeouts seguidos: ${turnTimer.consecutiveTimeouts?.[state.activePlayer]}/${turnTimer.maxConsecutiveTimeouts || 3}`
                      : ''
              }`
        : undefined;

    return (
        <div className="control-bar">
            <div className="control-status">
                <span
                    id="turn-status-pill"
                    className={`status-pill ${isPlayerTurn ? 'is-player' : 'is-npc'}`}
                >
                    {isPlayerTurn ? 'SEU TURNO' : state.mode === 'p2p' ? 'TURNO OPONENTE' : 'TURNO DO NPC'}
                </span>
                {turnTimer && timerSecsLeft !== null && (
                    <span
                        id="pvp-turn-timer"
                        className={`turn-timer-pill${isPlayerTurn ? ' is-mine' : ''}${
                            timerPaused ? ' is-paused' : ''
                        }${timerIsWarning ? ' is-warning' : ''}${
                            timerIsCritical ? ' is-critical' : ''
                        }`}
                        title={timerTitle}
                        aria-live="polite"
                    >
                        {timerPaused ? `⏸ ${timerSecsLeft}s` : `⏱ ${timerSecsLeft}s`}
                    </span>
                )}
                <p id="action-hint" className="action-hint">
                    {hintOverride || getHintMessage(state, runtime)}
                </p>
            </div>
            <div className="control-actions">
                <button
                    id="btn-open-twist"
                    className={`btn btn-twist${showTwist ? '' : ' hidden'}`}
                    type="button"
                    onClick={onOpenTwist}
                >
                    🎲 Reviravolta!
                </button>
                <button
                    id="btn-battle-phase"
                    className={`btn btn-combat${state.phase === 'BATTLE' ? ' hidden' : ''}`}
                    type="button"
                    disabled={!canBattle}
                    onClick={onBattlePhase}
                >
                    Fase de Batalha
                </button>
                <button
                    id="btn-direct-attack"
                    className={`btn btn-danger${canDirect ? '' : ' hidden'}`}
                    type="button"
                    onClick={onDirectAttack}
                >
                    Ataque Direto
                </button>
                <button
                    id="btn-cancel-action"
                    className={`btn btn-ghost${hasCancelable ? '' : ' hidden'}`}
                    type="button"
                    onClick={onCancelAction}
                >
                    Cancelar
                </button>
                <button
                    id="btn-end-turn"
                    className="btn btn-primary"
                    type="button"
                    disabled={!isPlayerTurn || state.isBusy || Boolean(state.winner)}
                    onClick={onEndTurn}
                >
                    Encerrar Turno
                </button>
                <button
                    id="btn-mobile-concede"
                    className={`btn btn-danger btn-mobile-concede${state.winner ? ' hidden' : ''}`}
                    type="button"
                    disabled={!isPlayerTurn || state.isBusy || Boolean(state.winner)}
                    onClick={onMobileConcede}
                >
                    🏳️ Desistir
                </button>
            </div>
        </div>
    );
}
