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
        (state.selectedAttackerSlot !== null || state.pendingSpellAction !== null);

    return (
        <div className="control-bar">
            <div className="control-status">
                <span
                    id="turn-status-pill"
                    className={`status-pill ${isPlayerTurn ? 'is-player' : 'is-npc'}`}
                >
                    {isPlayerTurn ? 'SEU TURNO' : state.mode === 'p2p' ? 'TURNO OPONENTE' : 'TURNO DO NPC'}
                </span>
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
