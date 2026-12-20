import type { CardDuelRuntime, DuelState } from '../../types/duel';

interface ArenaTopbarProps {
    state: DuelState;
    runtime: CardDuelRuntime;
    speed: number;
    sfxEnabled: boolean;
    bgmEnabled: boolean;
    bgmVolume: number;
    onToggleSpeed: () => void;
    onToggleSound: () => void;
    onToggleBgm: () => void;
    onBgmVolumeChange: (val: number) => void;
    onNewDuel: () => void;
    onConcede: () => void;
    onBackLobby: () => void;
}

export function ArenaTopbar({
    state,
    runtime,
    speed,
    sfxEnabled,
    bgmEnabled,
    bgmVolume,
    onToggleSpeed,
    onToggleSound,
    onToggleBgm,
    onBgmVolumeChange,
    onNewDuel,
    onConcede,
    onBackLobby
}: ArenaTopbarProps) {
    const isP2p = state.mode === 'p2p';
    const isBattle = state.phase === 'BATTLE';
    const twistReady = runtime.Rules.canUseTwist(state, 'player');
    const turnsUntilTwist = runtime.Rules.getTurnsUntilNextTwist(state);
    const showRoom = Boolean(isP2p && state.pvp?.roomCode);

    return (
        <header className="topbar">
            <div className="brand">
                <span className="brand-dot" />
                <div>
                    <h1>
                        CARD DUEL <span className="brand-tag">ARENA NEON</span>
                    </h1>
                    <p className="brand-sub">Duelo 1 vs 1 • 5 Monstros • 5 Magias/Armadilhas</p>
                </div>
            </div>
            <div className="topbar-meta">
                <div className="topbar-badges">
                    <span id="turn-badge" className="badge badge-turn">
                        Turno {state.turnNumber}
                    </span>
                    <span
                        id="phase-badge"
                        className={`badge badge-phase${isBattle ? ' is-battle' : ''}`}
                    >
                        {isBattle ? 'Fase de Batalha' : 'Fase Principal'}
                    </span>
                    <span
                        id="twist-badge"
                        className={`badge badge-twist${twistReady ? ' is-ready is-active' : ''}`}
                    >
                        {twistReady
                            ? '🎲 Reviravolta!'
                            : `🎲 Reviravolta em ${turnsUntilTwist}T`}
                    </span>
                    <span
                        id="pvp-room-badge"
                        className={`badge badge-pvp${showRoom ? '' : ' hidden'}`}
                    >
                        {showRoom
                            ? state.pvp?.opponentConnected === false
                                ? `🌐 Sala ${state.pvp?.roomCode} • Reconectando`
                                : `🌐 Sala ${state.pvp?.roomCode}`
                            : '🌐 Sala'}
                    </span>
                </div>
                <span className="topbar-divider" aria-hidden="true" />
                <div className="topbar-controls">
                    <button
                        id="btn-toggle-speed"
                        className="btn btn-outline btn-compact"
                        type="button"
                        title="Alternar velocidade das animações"
                        onClick={onToggleSpeed}
                    >
                        {`⚡ ${speed}x`}
                    </button>
                    <button
                        id="btn-toggle-sound"
                        className="btn btn-outline btn-compact"
                        type="button"
                        title="Ativar/silenciar efeitos sonoros"
                        onClick={onToggleSound}
                    >
                        {sfxEnabled ? '🔊' : '🔇'}
                    </button>
                    <div className="bgm-control-group">
                        <button
                            id="btn-toggle-bgm"
                            className="btn btn-outline btn-compact"
                            type="button"
                            title="Ativar/silenciar música de fundo"
                            onClick={onToggleBgm}
                        >
                            {bgmEnabled ? '🎵' : '🔇'}
                        </button>
                        <input
                            id="bgm-volume-slider"
                            className="bgm-volume-slider"
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            value={bgmVolume}
                            aria-label="Volume da música"
                            title="Volume da música"
                            onChange={e => onBgmVolumeChange(Number(e.target.value))}
                        />
                    </div>
                    <span className="topbar-divider" aria-hidden="true" />
                    <button
                        id="btn-new-duel"
                        className={`btn btn-outline${isP2p ? ' hidden' : ''}`}
                        type="button"
                        onClick={onNewDuel}
                    >
                        Novo Duelo
                    </button>
                    <button
                        id="btn-concede-duel"
                        className={`btn btn-danger${!isP2p || Boolean(state.winner) ? ' hidden' : ''}`}
                        type="button"
                        onClick={onConcede}
                    >
                        🏳️ Render-se
                    </button>
                    <button
                        id="btn-back-lobby"
                        className="btn btn-ghost"
                        type="button"
                        onClick={onBackLobby}
                    >
                        Voltar ao Lobby
                    </button>
                </div>
            </div>
        </header>
    );
}
