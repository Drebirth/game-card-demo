import { useEffect, useState } from 'react';
import type {
    CardDuelRuntime,
    DuelCard,
    DuelOwner,
    DuelResultResponse,
    DuelState,
    ReadyTrapEntry,
    TwistOption,
    TwistResult
} from '../../types/duel';

const TYPE_LABELS: Record<string, string> = {
    monster: 'Monstro',
    spell: 'Magia',
    equip: 'Magia de Equipamento',
    field: 'Magia de Campo',
    trap: 'Armadilha'
};

const RARITY_LABELS: Record<string, string> = {
    common: 'Comum',
    rare: 'Rara',
    epic: 'Épica'
};

export interface ActionModalButton {
    label: string;
    className?: string;
    disabled?: boolean;
    onClick: () => void;
}

export interface ActionModalState {
    title: string;
    subtitle: string;
    card: DuelCard | null;
    buttons: ActionModalButton[];
}

export interface TrapPromptState {
    attackerCard: DuelCard;
    targetCard: DuelCard | null;
    readyTraps: ReadyTrapEntry[];
    deadlineMs: number | null;
    resolve: (slot: number | null) => void;
}

export interface TwistModalState {
    mode: 'choose' | 'dice';
    title: string;
    subtitle: string;
    options?: Array<{ option: TwistOption; ok: boolean; error?: string }>;
    diceResult?: TwistResult;
    rollerKey?: DuelOwner;
    rollingValue?: number;
    isRolling?: boolean;
    showContinue?: boolean;
}

export interface GraveyardPromptState {
    cards: DuelCard[];
    deadlineMs?: number | null;
    resolve: (index: number | null) => void;
}

function CardSpotlightInner({
    card,
    state,
    runtime,
    compact = false,
    hideDesc = false
}: {
    card: DuelCard;
    state: DuelState;
    runtime: CardDuelRuntime;
    compact?: boolean;
    hideDesc?: boolean;
}) {
    const [imgFailed, setImgFailed] = useState(false);
    const cardsApi = runtime.Cards;
    const elemMeta =
        card.type === 'monster' || card.type === 'field'
            ? cardsApi.getElementMeta(card.element)
            : null;
    const eff =
        card.type === 'monster'
            ? runtime.Rules.getEffectiveMonsterStats(state, card)
            : null;
    const mod = eff?.totalMod || { status: 'neutral', atkDelta: 0, defDelta: 0 };
    const monsterLevel =
        card.type === 'monster'
            ? (cardsApi.getMonsterLevel ? cardsApi.getMonsterLevel(card) : Number(card.level) || 1)
            : null;
    const monsterStars =
        monsterLevel !== null
            ? (cardsApi.formatMonsterStars
                  ? cardsApi.formatMonsterStars(monsterLevel)
                  : '★'.repeat(monsterLevel))
            : '';

    return (
        <div
            className={`spotlight-card is-type-${card.type}${compact ? ' is-compact' : ''}${elemMeta ? ` element-${elemMeta.code}` : ''}`}
        >
            <div className="spotlight-top-row">
                <span className={`spotlight-type-pill type-${card.type}`}>
                    {TYPE_LABELS[card.type] || card.type}
                </span>
                {monsterLevel !== null && (
                    <span className="spotlight-level-pill" title={`Nível ${monsterLevel}`}>
                        {`${monsterStars} Nv. ${monsterLevel}`}
                    </span>
                )}
                {card.rarity && RARITY_LABELS[card.rarity] && (
                    <span className={`spotlight-rarity-pill rarity-${card.rarity}`}>
                        {RARITY_LABELS[card.rarity]}
                    </span>
                )}
            </div>

            <div className="spotlight-art-wrap">
                {card.imageUrl && !imgFailed ? (
                    <img
                        className="spotlight-art"
                        src={card.imageUrl}
                        alt={card.name}
                        onError={() => setImgFailed(true)}
                    />
                ) : (
                    <div className="spotlight-icon">{card.icon || '✦'}</div>
                )}
                <div className="spotlight-art-overlay">
                    <div className="spotlight-title-row">
                        <h3 className="spotlight-name">{card.name}</h3>
                    </div>
                </div>
            </div>

            {card.type === 'monster' && eff && (
                <div className="spotlight-stats">
                    <div className="spotlight-stat-box">
                        <span className="spotlight-stat-label">ATK</span>
                        <strong
                            className={`stat-atk${mod.atkDelta > 0 ? ' is-field-buff' : mod.atkDelta < 0 ? ' is-field-debuff' : ''}`}
                        >
                            {mod.atkDelta
                                ? `${eff.atk} (${mod.atkDelta > 0 ? '+' : ''}${mod.atkDelta})`
                                : String(card.atk)}
                        </strong>
                    </div>
                    <div className="spotlight-stat-box">
                        <span className="spotlight-stat-label">DEF</span>
                        <strong
                            className={`stat-def${mod.defDelta > 0 ? ' is-field-buff' : mod.defDelta < 0 ? ' is-field-debuff' : ''}`}
                        >
                            {mod.defDelta
                                ? `${eff.def} (${mod.defDelta > 0 ? '+' : ''}${mod.defDelta})`
                                : String(card.def)}
                        </strong>
                    </div>
                </div>
            )}

            {card.type === 'monster' && monsterLevel !== null && monsterLevel >= 2 && cardsApi.formatMonsterLevelRule && (
                <div className="spotlight-level-box">
                    {`🔺 ${cardsApi.formatMonsterLevelRule(card)}`}
                </div>
            )}

            {card.type === 'monster' && card.specialEffect && (
                <div className="spotlight-special-box">
                    {`✨ ${cardsApi.formatSpecialEffect?.(card.specialEffect, card) || ''}`}
                </div>
            )}

            {card.type === 'field' && elemMeta && (
                <div className={`spotlight-element-box element-${elemMeta.code}`}>
                    {`${elemMeta.icon} ${elemMeta.label} • ${cardsApi.formatFieldEffect?.(card) || card.desc}`}
                </div>
            )}

            {card.type === 'equip' && (
                <div className="spotlight-equip-box">
                    {`🔗 ${cardsApi.formatEquipEffect?.(card) || card.desc}`}
                </div>
            )}

            {!hideDesc && card.desc && <p className="spotlight-desc">{card.desc}</p>}
        </div>
    );
}

interface DuelModalsProps {
    state: DuelState;
    runtime: CardDuelRuntime;
    actionModal: ActionModalState | null;
    onCloseActionModal: () => void;
    trapPrompt: TrapPromptState | null;
    onResolveTrap: (slot: number | null) => void;
    twistModal: TwistModalState | null;
    onSelectTwistOption: (optionId: string) => void;
    onSkipTwist: () => void;
    onMinimizeTwist: () => void;
    onContinueTwist: () => void;
    graveyardPrompt: GraveyardPromptState | null;
    onResolveGraveyard: (index: number | null) => void;
    spotlightCard: DuelCard | null;
    onCloseSpotlight: () => void;
    rewardInfo: DuelResultResponse | null;
    onPlayAgain: () => void;
    onBackLobby: () => void;
}

export function DuelModals({
    state,
    runtime,
    actionModal,
    onCloseActionModal,
    trapPrompt,
    onResolveTrap,
    twistModal,
    onSelectTwistOption,
    onSkipTwist,
    onMinimizeTwist,
    onContinueTwist,
    graveyardPrompt,
    onResolveGraveyard,
    spotlightCard,
    onCloseSpotlight,
    rewardInfo,
    onPlayAgain,
    onBackLobby
}: DuelModalsProps) {
    const [trapSecsLeft, setTrapSecsLeft] = useState<number | null>(null);
    const [graveyardSecsLeft, setGraveyardSecsLeft] = useState<number | null>(null);

    useEffect(() => {
        if (!trapPrompt?.deadlineMs) {
            setTrapSecsLeft(null);
            return;
        }
        const update = () => {
            const left = Math.max(0, Math.ceil((trapPrompt.deadlineMs! - Date.now()) / 1000));
            setTrapSecsLeft(left);
        };
        update();
        const id = window.setInterval(update, 250);
        return () => window.clearInterval(id);
    }, [trapPrompt?.deadlineMs]);

    useEffect(() => {
        if (!graveyardPrompt?.deadlineMs) {
            setGraveyardSecsLeft(null);
            return;
        }
        const update = () => {
            const left = Math.max(0, Math.ceil((graveyardPrompt.deadlineMs! - Date.now()) / 1000));
            setGraveyardSecsLeft(left);
        };
        update();
        const id = window.setInterval(update, 250);
        return () => window.clearInterval(id);
    }, [graveyardPrompt?.deadlineMs]);

    const isP2p = state.mode === 'p2p';
    const gameOverTitle =
        state.winner === 'player'
            ? 'Vitória na Arena!'
            : state.winner === 'npc'
              ? 'Derrota!'
              : 'Empate!';
    const oppLabel = isP2p ? state.players.npc.name : 'NPC';

    return (
        <>
            {/* Action Modal */}
            <div
                id="action-modal"
                className={`modal-backdrop${actionModal ? '' : ' hidden'}`}
                role="dialog"
                aria-modal="true"
                onClick={e => {
                    if (e.target === e.currentTarget) onCloseActionModal();
                }}
            >
                <div className="modal-card">
                    <h3 id="action-modal-title" className="modal-title">
                        {actionModal?.title || 'Ação'}
                    </h3>
                    <p id="action-modal-subtitle" className="modal-subtitle">
                        {actionModal?.subtitle || ''}
                    </p>
                    <div
                        id="action-modal-card-preview"
                        className={`action-modal-card-preview${actionModal?.card ? '' : ' hidden'}`}
                    >
                        {actionModal?.card && (
                            <CardSpotlightInner
                                card={actionModal.card}
                                state={state}
                                runtime={runtime}
                                compact
                                hideDesc
                            />
                        )}
                    </div>
                    <div id="action-modal-buttons" className="modal-actions">
                        {actionModal?.buttons.map((cfg, i) => (
                            <button
                                key={i}
                                type="button"
                                className={`btn ${cfg.className || 'btn-primary'}`}
                                disabled={Boolean(cfg.disabled)}
                                onClick={() => {
                                    onCloseActionModal();
                                    cfg.onClick();
                                }}
                            >
                                {cfg.label}
                            </button>
                        ))}
                    </div>
                    <button
                        id="btn-close-action-modal"
                        className="btn btn-ghost modal-close-btn"
                        type="button"
                        onClick={onCloseActionModal}
                    >
                        Cancelar
                    </button>
                </div>
            </div>

            {/* Trap Modal */}
            <div
                id="trap-modal"
                className={`modal-backdrop${trapPrompt ? '' : ' hidden'}`}
                role="dialog"
                aria-modal="true"
            >
                <div className="modal-card modal-trap">
                    <h3 className="modal-title">⚡ Ativar Armadilha?</h3>
                    <p id="trap-modal-desc" className="modal-subtitle">
                        {trapPrompt
                            ? trapPrompt.targetCard
                                ? `${trapPrompt.attackerCard.name} (ATK ${trapPrompt.attackerCard.atk}) está atacando seu ${trapPrompt.targetCard.name}! Deseja ativar uma Armadilha?`
                                : `${trapPrompt.attackerCard.name} (ATK ${trapPrompt.attackerCard.atk}) está realizando um ataque direto! Deseja ativar uma Armadilha?`
                            : ''}
                    </p>
                    <p
                        id="trap-modal-timer"
                        className={`trap-modal-timer${trapSecsLeft !== null ? '' : ' hidden'}`}
                    >
                        {trapSecsLeft !== null ? `Tempo restante: ${trapSecsLeft}s` : ''}
                    </p>
                    <div id="trap-modal-options" className="modal-actions">
                        {trapPrompt?.readyTraps.map(entry => (
                            <button
                                key={entry.slot}
                                type="button"
                                className="btn btn-combat"
                                onClick={() => onResolveTrap(entry.slot)}
                            >
                                {`Ativar ${entry.card.name} (${entry.card.desc})`}
                            </button>
                        ))}
                    </div>
                    <button
                        id="btn-skip-trap"
                        className="btn btn-ghost modal-close-btn"
                        type="button"
                        onClick={() => onResolveTrap(null)}
                    >
                        Não Ativar
                    </button>
                </div>
            </div>

            {/* Twist Modal */}
            <div
                id="twist-modal"
                className={`modal-backdrop${twistModal ? '' : ' hidden'}`}
                role="dialog"
                aria-modal="true"
            >
                <div className="modal-card modal-twist">
                    <h3 id="twist-modal-title" className="modal-title">
                        {twistModal?.title || '🎲 Reviravolta!'}
                    </h3>
                    <p id="twist-modal-subtitle" className="modal-subtitle">
                        {twistModal?.subtitle || ''}
                    </p>

                    <div
                        id="twist-options-stage"
                        className={twistModal?.mode === 'choose' ? '' : 'hidden'}
                    >
                        <div id="twist-options-list" className="twist-options-list">
                            {twistModal?.options?.map(({ option, ok, error }) => (
                                <button
                                    key={option.id}
                                    type="button"
                                    className="twist-option-btn"
                                    disabled={!ok}
                                    onClick={() => onSelectTwistOption(option.id)}
                                >
                                    <span className="twist-option-icon">{option.icon}</span>
                                    <div className="twist-option-text">
                                        <strong>{`${option.number}. ${option.title}`}</strong>
                                        <span>{ok ? option.desc : `${option.desc} (${error})`}</span>
                                    </div>
                                </button>
                            ))}
                        </div>
                        <div className="twist-footer-actions">
                            <button
                                id="btn-twist-minimize"
                                className="btn btn-outline"
                                type="button"
                                onClick={onMinimizeTwist}
                            >
                                Ver Mesa
                            </button>
                            <button
                                id="btn-twist-skip"
                                className="btn btn-ghost"
                                type="button"
                                onClick={onSkipTwist}
                            >
                                Pular Reviravolta
                            </button>
                        </div>
                    </div>

                    <div
                        id="twist-dice-stage"
                        className={`twist-dice-stage${twistModal?.mode === 'dice' ? '' : ' hidden'}`}
                    >
                        <p id="twist-chosen-label" className="twist-chosen-label">
                            {twistModal?.diceResult
                                ? `${twistModal.diceResult.option.icon} ${twistModal.diceResult.option.title}`
                                : ''}
                        </p>
                        <div
                            id="twist-die-box"
                            className={`twist-die-box${
                                twistModal?.isRolling
                                    ? ' is-rolling'
                                    : twistModal?.diceResult?.outcome === 'cancelled'
                                      ? ' is-cancelled'
                                      : twistModal?.diceResult?.outcome === 'roller'
                                        ? ' is-success'
                                        : twistModal?.diceResult?.outcome === 'opponent'
                                          ? ' is-reversed'
                                          : ''
                            }`}
                        >
                            <span id="twist-die-value">
                                {twistModal?.isRolling
                                    ? String(twistModal.rollingValue ?? '?')
                                    : String(twistModal?.diceResult?.roll ?? '?')}
                            </span>
                        </div>
                        <p
                            id="twist-result-text"
                            className={`twist-result-text${
                                twistModal?.isRolling
                                    ? ''
                                    : twistModal?.diceResult?.outcome === 'cancelled'
                                      ? ' is-cancelled'
                                      : twistModal?.diceResult?.outcome === 'roller'
                                        ? ' is-success'
                                        : twistModal?.diceResult?.outcome === 'opponent'
                                          ? ' is-reversed'
                                          : ''
                            }`}
                        >
                            {twistModal?.isRolling
                                ? 'Rolando dado d10...'
                                : twistModal?.diceResult?.outcome === 'cancelled'
                                  ? 'Dado 5 — Reviravolta ANULADA!'
                                  : twistModal?.diceResult?.outcome === 'roller'
                                    ? twistModal.rollerKey === 'player'
                                        ? `Dado ${twistModal.diceResult.roll} — Vantagem ATIVADA!`
                                        : `Dado ${twistModal.diceResult.roll} — ${oppLabel} ativou a vantagem!`
                                    : twistModal?.diceResult
                                      ? twistModal.diceResult.beneficiary === 'player'
                                          ? `Dado ${twistModal.diceResult.roll} — REVERTIDA para você!`
                                          : `Dado ${twistModal.diceResult.roll} — REVERTIDA para ${oppLabel}!`
                                      : ''}
                        </p>
                        <p id="twist-result-detail" className="twist-result-detail">
                            {twistModal?.isRolling || !twistModal?.diceResult
                                ? ''
                                : twistModal.diceResult.outcome === 'cancelled'
                                  ? 'Ninguém recebeu a vantagem neste turno.'
                                  : twistModal.diceResult.outcome === 'roller'
                                    ? twistModal.diceResult.option.desc
                                    : `A vantagem "${twistModal.diceResult.option.title}" foi para o oponente!`}
                        </p>
                        <button
                            id="btn-twist-continue"
                            className={`btn btn-primary${twistModal?.showContinue ? '' : ' hidden'}`}
                            type="button"
                            onClick={onContinueTwist}
                        >
                            Continuar
                        </button>
                    </div>
                </div>
            </div>

            {/* Graveyard Modal */}
            <div
                id="graveyard-modal"
                className={`modal-backdrop${graveyardPrompt ? '' : ' hidden'}`}
                role="dialog"
                aria-modal="true"
            >
                <div className="modal-card modal-graveyard">
                    <h3 className="modal-title">🪦 Resgatar do Cemitério</h3>
                    <p className="modal-subtitle">
                        Escolha 1 carta do seu cemitério para retornar à sua mão.
                    </p>
                    <p
                        id="graveyard-modal-timer"
                        className={`trap-modal-timer${graveyardSecsLeft !== null ? '' : ' hidden'}`}
                    >
                        {graveyardSecsLeft !== null ? `Tempo restante: ${graveyardSecsLeft}s` : ''}
                    </p>
                    <div id="graveyard-cards-list" className="graveyard-cards-list">
                        {graveyardPrompt?.cards.map((card, i) => (
                            <button
                                key={`${card.id}-${i}`}
                                type="button"
                                className="graveyard-card-btn"
                                onClick={() => onResolveGraveyard(i)}
                            >
                                <span className="graveyard-card-icon">{card.icon || '✦'}</span>
                                <div className="graveyard-card-info">
                                    <strong>{card.name}</strong>
                                    <span>
                                        {card.type === 'monster'
                                            ? `ATK ${card.atk} / DEF ${card.def}`
                                            : card.desc}
                                    </span>
                                </div>
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Game Over Modal */}
            <div
                id="gameover-modal"
                className={`modal-backdrop${state.winner ? '' : ' hidden'}`}
                role="dialog"
                aria-modal="true"
            >
                <div className="modal-card modal-gameover">
                    <h2 id="gameover-title" className="gameover-title">
                        {gameOverTitle}
                    </h2>
                    <p id="gameover-reason" className="modal-subtitle">
                        {state.winReason}
                    </p>
                    <div id="gameover-stats" className="gameover-stats">
                        <span>
                            Seus PV: <strong>{state.players.player.lp}</strong>
                        </span>
                        <span>
                            {isP2p ? 'PV do Oponente' : 'PV do NPC'}:{' '}
                            <strong>{state.players.npc.lp}</strong>
                        </span>
                        <span>
                            Turnos: <strong>{state.turnNumber}</strong>
                        </span>
                    </div>
                    <div
                        id="gameover-reward"
                        className={`gameover-reward${rewardInfo?.rewardCard || rewardInfo?.unlockedNpc ? '' : ' hidden'}`}
                    >
                        {rewardInfo?.rewardCard && (
                            <div>
                                <div className="reward-heading">NOVA CARTA CONQUISTADA!</div>
                                <div className="reward-card-row">
                                    <span className="reward-icon">
                                        {rewardInfo.rewardCard.icon || '✦'}
                                    </span>
                                    <div>
                                        <strong>{rewardInfo.rewardCard.name}</strong>
                                        <div className="reward-desc">
                                            {rewardInfo.rewardCard.desc}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                        {rewardInfo?.unlockedNpc && (
                            <div className="unlock-banner">
                                <div className="reward-heading">
                                    🔓 NOVO DUELISTA DESBLOQUEADO!
                                </div>
                                <div className="reward-card-row">
                                    <span className="reward-icon">
                                        {rewardInfo.unlockedNpc.avatar || '🤖'}
                                    </span>
                                    <div>
                                        <strong>{`${rewardInfo.unlockedNpc.name} (Nv. ${rewardInfo.unlockedNpc.level})`}</strong>
                                        <div className="reward-desc">
                                            {`${rewardInfo.unlockedNpc.title} agora está disponível no Lobby!`}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                    <div className="gameover-actions">
                        <button
                            id="btn-play-again"
                            className="btn btn-primary"
                            type="button"
                            disabled={Boolean(isP2p && state.pvp?.rematchRequestedByMe)}
                            onClick={onPlayAgain}
                        >
                            {isP2p
                                ? state.pvp?.rematchRequestedByMe
                                    ? 'Aguardando Revanche...'
                                    : state.pvp?.rematchRequestedByOpponent
                                      ? 'Aceitar Revanche!'
                                      : 'Pedir Revanche'
                                : 'Jogar Novamente'}
                        </button>
                        <button
                            id="btn-gameover-lobby"
                            className="btn btn-outline"
                            type="button"
                            onClick={onBackLobby}
                        >
                            Voltar ao Lobby
                        </button>
                    </div>
                </div>
            </div>

            {/* Card Spotlight */}
            <div
                id="card-spotlight"
                className={`card-spotlight-backdrop${spotlightCard ? '' : ' hidden'}`}
                role="dialog"
                aria-modal="true"
                onClick={e => {
                    if (e.target === e.currentTarget) onCloseSpotlight();
                }}
            >
                <div className="card-spotlight-frame">
                    <button
                        type="button"
                        aria-label="Fechar visualização"
                        className="card-spotlight-close"
                        onClick={onCloseSpotlight}
                    >
                        ×
                    </button>
                    <div id="card-spotlight-body" className="card-spotlight-body">
                        {spotlightCard && (
                            <CardSpotlightInner
                                card={spotlightCard}
                                state={state}
                                runtime={runtime}
                            />
                        )}
                    </div>
                    <div className="card-spotlight-hint">
                        Toque fora ou pressione Esc para fechar
                    </div>
                </div>
            </div>
        </>
    );
}
