(function () {
    'use strict';

    const root = typeof window !== 'undefined' ? window : globalThis;
    root.CardDuel = root.CardDuel || {};

    const STARTING_LP = 4000;
    const ZONE_COUNT = 5;
    const MAX_LOG_ENTRIES = 60;
    const TWIST_INTERVAL = 5;
    const PHASES = {
        MAIN: 'MAIN',
        BATTLE: 'BATTLE'
    };

    const TWIST_OPTIONS = [
        {
            id: 'draw_3',
            number: 1,
            icon: '🃏',
            title: 'Comprar +3 Cartas',
            desc: 'Compre até 3 cartas extras do seu baralho.'
        },
        {
            id: 'heal_1000',
            number: 2,
            icon: '💚',
            title: 'Recuperar 1000 PV',
            desc: 'Restaura 1000 Pontos de Vida imediatamente.'
        },
        {
            id: 'destroy_strongest',
            number: 3,
            icon: '💥',
            title: 'Destruir Monstro Mais Forte',
            desc: 'Destrói o monstro de maior ATK do oponente em campo.'
        },
        {
            id: 'recover_graveyard',
            number: 4,
            icon: '🪦',
            title: 'Resgatar do Cemitério',
            desc: 'Escolha 1 carta do seu cemitério e retorne para a mão.'
        },
        {
            id: 'reveal_hand',
            number: 5,
            icon: '👁️',
            title: 'Revelar Mão do Oponente',
            desc: 'Revela a mão do oponente por 1 rodada completa (2 turnos).'
        }
    ];

    let duelCounter = 1;

    /**
     * Cria o estado inicial de um duelista (jogador ou NPC).
     */
    function createPlayerState(name, hand, lp = STARTING_LP, deck = []) {
        return {
            name,
            lp,
            maxLp: lp,
            hand,
            deck,
            monsterZone: Array(ZONE_COUNT).fill(null),
            spellTrapZone: Array(ZONE_COUNT).fill(null),
            graveyard: [],
            hasSummonedThisTurn: false,
            handRevealedUntilTurn: 0
        };
    }

    /**
     * Retorna a chave do oponente ('npc' ou 'player').
     */
    function getOpponentKey(playerKey) {
        return playerKey === 'player' ? 'npc' : 'player';
    }

    /**
     * Registra uma entrada no histórico de duelo mantendo o limite de linhas.
     */
    function addLog(state, text, category = 'info') {
        state.logs.push({
            turn: state.turnNumber,
            text,
            category
        });
        if (state.logs.length > MAX_LOG_ENTRIES) {
            state.logs.shift();
        }
    }

    /**
     * Cria o estado completo de um novo duelo 1v1 (com baralhos do banco ou modo demo).
     */
    function createInitialState(configOrNpc) {
        const cardsApi = root.CardDuel.Cards;
        const isDeckConfig = Boolean(
            configOrNpc && (Array.isArray(configOrNpc.playerDeck) || Array.isArray(configOrNpc.npcDeck))
        );

        const chosenNpc = isDeckConfig
            ? (configOrNpc.npcProfile || cardsApi.NPC_PROFILES[0])
            : (configOrNpc || cardsApi.NPC_PROFILES[0]);
        const startingLp = chosenNpc.startingLp || STARTING_LP;

        let playerName = 'Você';
        let playerHand;
        let playerDeck = [];
        let npcHand;
        let npcDeck = [];

        if (isDeckConfig) {
            playerName = configOrNpc.playerName || 'Você';
            playerDeck = cardsApi.buildDeckInstances(configOrNpc.playerDeck);
            npcDeck = cardsApi.buildDeckInstances(configOrNpc.npcDeck);
            playerHand = playerDeck.splice(0, 5);
            npcHand = npcDeck.splice(0, 5);
        } else {
            playerHand = cardsApi.createDemoHand();
            npcHand = cardsApi.createDemoHand();
        }

        const mode = configOrNpc && configOrNpc.mode === 'p2p' ? 'p2p' : 'pve';
        const startingPlayer = configOrNpc && configOrNpc.startingPlayer === 'npc' ? 'npc' : 'player';

        const state = {
            duelId: duelCounter++,
            mode,
            turnNumber: 1,
            activePlayer: startingPlayer,
            phase: PHASES.MAIN,
            winner: null,
            winReason: '',
            isBusy: false,
            useDeckRules: isDeckConfig,
            npcId: mode === 'p2p' ? null : (chosenNpc.id || null),
            resultReported: false,
            selectedAttackerSlot: null,
            pendingSpellAction: null,
            pendingTributeSummon: null,
            inspectedCard: null,
            activeField: null,
            twist: {
                available: false,
                resolvedTurn: 0,
                skippedTurn: 0
            },
            npcProfile: chosenNpc,
            players: {
                player: createPlayerState(playerName, playerHand, STARTING_LP, playerDeck),
                npc: createPlayerState(chosenNpc.name, npcHand, startingLp, npcDeck)
            },
            logs: []
        };

        addLog(
            state,
            mode === 'p2p'
                ? `Duelo PvP iniciado! Turno 1 — Vez de ${state.players[startingPlayer].name} (sem ataques no 1º turno).`
                : 'Duelo iniciado! Turno 1 — Sua vez (sem ataques no 1º turno).',
            'phase'
        );

        return state;
    }

    root.CardDuel.State = {
        STARTING_LP,
        ZONE_COUNT,
        TWIST_INTERVAL,
        TWIST_OPTIONS,
        PHASES,
        createPlayerState,
        createInitialState,
        getOpponentKey,
        addLog
    };
})();
