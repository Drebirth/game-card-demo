import type { Card, CardRarity, CardType, ElementCode, SpecialEffect, User } from './game';

export type DuelOwner = 'player' | 'npc';
export type DuelPhase = 'MAIN' | 'BATTLE';
export type MonsterPosition = 'ATK' | 'DEF';

export interface DuelCard {
    id: number | string;
    instanceId?: string;
    code?: string;
    name: string;
    type: CardType;
    rarity?: CardRarity;
    level?: number | null;
    atk: number;
    def: number;
    element: ElementCode | null;
    effectType?: string | null;
    value?: number;
    needsTarget?: string | null;
    trigger?: string | null;
    specialEffect?: SpecialEffect | null;
    vfxPreset?: string | null;
    icon?: string;
    imageUrl?: string | null;
    desc: string;
    position?: MonsterPosition;
    faceDown?: boolean;
    hasAttacked?: boolean;
    attacksUsedThisTurn?: number;
    summonedTurn?: number;
    setTurn?: number;
    shieldUsed?: boolean;
    equippedTo?: {
        ownerKey: DuelOwner;
        slot: number;
        instanceId?: string;
    } | null;
}

export interface DuelPlayerState {
    name: string;
    lp: number;
    maxLp: number;
    hand: DuelCard[];
    deck: DuelCard[];
    monsterZone: Array<DuelCard | null>;
    spellTrapZone: Array<DuelCard | null>;
    graveyard: DuelCard[];
    hasSummonedThisTurn: boolean;
    handRevealedUntilTurn: number;
}

export interface DuelLogEntry {
    turn: number;
    text: string;
    category: string;
}

export interface ActiveFieldState {
    card: DuelCard;
    ownerKey: DuelOwner;
}

export interface TwistOption {
    id: string;
    number: number;
    icon: string;
    title: string;
    desc: string;
}

export interface PvpTurnTimer {
    durationMs: number;
    remainingMs: number;
    paused: boolean;
    pauseReason?: 'trap' | 'graveyard' | string | null;
    activeSeat?: DuelOwner;
    consecutiveTimeouts?: Record<DuelOwner, number>;
    maxConsecutiveTimeouts?: number;
}

export interface PvpMeta {
    roomCode?: string;
    opponentConnected?: boolean;
    awaitingTrap?: boolean;
    awaitingGraveyard?: boolean;
    rematchRequestedByMe?: boolean;
    rematchRequestedByOpponent?: boolean;
    turnTimer?: PvpTurnTimer | null;
}

export interface DuelState {
    duelId: number;
    mode: 'pve' | 'p2p';
    turnNumber: number;
    activePlayer: DuelOwner;
    phase: DuelPhase;
    winner: DuelOwner | 'draw' | null;
    winReason: string;
    isBusy: boolean;
    useDeckRules: boolean;
    npcId: number | null;
    resultReported: boolean;
    selectedAttackerSlot: number | null;
    pendingSpellAction: {
        source: 'hand' | 'field';
        index: number;
        card: DuelCard;
    } | null;
    pendingTributeSummon?: {
        handIndex: number;
        position: MonsterPosition;
        card: DuelCard;
        requiredCount: number;
        eligibleSlots: number[];
        selectedSlots: number[];
    } | null;
    inspectedCard: DuelCard | null;
    activeField: ActiveFieldState | null;
    twist: {
        available: boolean;
        resolvedTurn: number;
        skippedTurn: number;
    };
    pvp?: PvpMeta;
    npcProfile: {
        id?: number | string;
        name: string;
        title?: string;
        avatar?: string;
        level?: number;
        startingLp?: number;
    };
    players: Record<DuelOwner, DuelPlayerState>;
    logs: DuelLogEntry[];
}

export interface DuelSetupResponse {
    player: {
        displayName: string;
        deck: Card[];
    };
    npc: {
        id: number;
        name: string;
        title: string;
        avatar: string;
        level: number;
        aiProfile: string;
        startingLp: number;
        deck: Card[];
    };
}

export interface DuelResultResponse {
    user?: User;
    rewardCard?: Card | null;
    unlockedNpc?: {
        id: number;
        name: string;
        title: string;
        avatar: string;
        level: number;
    } | null;
}

export interface RuleResult {
    ok: boolean;
    error?: string;
    slot?: number;
    card?: DuelCard;
    requiredTributes?: number;
    eligibleSlots?: number[];
    tributeSlots?: number[];
    sacrificedSlots?: number[];
    sacrificedCards?: Array<{ slot: number; card: DuelCard }>;
    destroyedEquips?: Array<Record<string, unknown>>;
    replacedField?: ActiveFieldState | null;
    destroyedField?: { card: DuelCard; ownerKey: DuelOwner } | null;
    drawnBy?: DuelOwner | null;
    drawnCard?: DuelCard | null;
    specialEvents?: Array<Record<string, unknown>>;
    winner?: DuelOwner | 'draw';
    winReason?: string;
}

export interface TwistResult {
    ok: boolean;
    roll: number;
    outcome: 'roller' | 'opponent' | 'cancelled';
    beneficiary: DuelOwner | null;
    roller?: DuelOwner;
    option: TwistOption;
    needsGraveyardChoice?: boolean;
    effectData?: {
        drawnCount?: number;
        destroyedOwner?: DuelOwner;
        destroyedSlot?: number | null;
        destroyedCard?: DuelCard;
    };
    specialEvents?: Array<Record<string, unknown>>;
}

export interface ReadyTrapEntry {
    slot: number;
    card: DuelCard;
}

export interface EffectiveMonsterStats {
    atk: number;
    def: number;
    maxAttacks?: number;
    fieldMod?: { status: string; atkDelta: number; defDelta: number };
    totalMod?: { status: string; atkDelta: number; defDelta: number };
}

export interface CardDuelRuntime {
    Cards: {
        getElementMeta: (code?: string | null) => {
            code: string;
            label: string;
            icon: string;
            color: string;
            strongAgainst: string[];
            weakAgainst: string[];
        };
        formatFieldEffect?: (card: DuelCard) => string;
        formatEquipEffect?: (card: DuelCard) => string;
        formatSpecialEffect?: (effect: SpecialEffect | null | undefined, card?: DuelCard) => string | null;
        getMonsterLevel?: (card: DuelCard) => number | null;
        formatMonsterStars?: (level?: number | null) => string;
        formatMonsterLevelRule?: (card: DuelCard) => string;
        SPECIAL_EFFECT_META?: {
            triggers: Record<string, { icon: string; label: string; actions: string[] }>;
            actions: Record<string, { label: string }>;
        };
        ELEMENT_CODES?: string[];
    };
    State: {
        TWIST_OPTIONS: TwistOption[];
        TWIST_INTERVAL: number;
        createInitialState: (config: {
            playerName: string;
            playerDeck: Card[];
            npcProfile: DuelSetupResponse['npc'];
            npcDeck: Card[];
        }) => DuelState;
    };
    Rules: {
        getMonsterLevel?: (card: DuelCard) => number | null;
        getRequiredTributes?: (card: DuelCard) => number;
        isValidTributeMonster?: (summonCard: DuelCard, tributeCard: DuelCard) => boolean;
        getEligibleTributeSlots?: (state: DuelState, owner: DuelOwner, summonCard: DuelCard) => number[];
        canSummonMonster: (state: DuelState, owner: DuelOwner, handIndex: number, tributeSlots?: number[] | null) => RuleResult;
        summonMonster: (state: DuelState, owner: DuelOwner, handIndex: number, pos: MonsterPosition, tributeSlots?: number[]) => RuleResult;
        canChangePosition: (state: DuelState, owner: DuelOwner, slotIndex: number) => RuleResult;
        changeMonsterPosition: (state: DuelState, owner: DuelOwner, slotIndex: number) => RuleResult;
        canSetSpellOrTrap: (state: DuelState, owner: DuelOwner, handIndex: number) => RuleResult;
        setSpellOrTrap: (state: DuelState, owner: DuelOwner, handIndex: number) => RuleResult;
        canActivateSpell: (state: DuelState, owner: DuelOwner, source: 'hand' | 'field', index: number) => RuleResult;
        activateSpell: (state: DuelState, owner: DuelOwner, source: 'hand' | 'field', index: number, targetSlot: number | null) => RuleResult;
        canActivateFieldSpell: (state: DuelState, owner: DuelOwner, handIndex: number) => RuleResult;
        activateFieldSpell: (state: DuelState, owner: DuelOwner, handIndex: number) => RuleResult;
        canEnterBattlePhase: (state: DuelState, owner: DuelOwner) => RuleResult;
        enterBattlePhase: (state: DuelState, owner: DuelOwner) => RuleResult;
        getReadyTraps: (state: DuelState, owner: DuelOwner) => ReadyTrapEntry[];
        canAttackWith: (state: DuelState, owner: DuelOwner, slotIndex: number) => RuleResult;
        resolveAttack: (
            state: DuelState,
            attackerKey: DuelOwner,
            attackerSlot: number,
            targetSlot: number | null,
            trapSlot: number | null
        ) => RuleResult;
        getFieldMonsters: (state: DuelState, owner: DuelOwner) => Array<{ slot: number; card: DuelCard }>;
        getElementMatchup: (attackerElem?: string | null, defenderElem?: string | null) => string;
        getEffectiveMonsterStats: (state: DuelState, card: DuelCard) => EffectiveMonsterStats;
        getEquipModifierForMonster: (
            state: DuelState,
            card: DuelCard
        ) => {
            equips: Array<{ ownerKey: DuelOwner; slot: number; card: DuelCard }>;
            extraAttacks: number;
            atkDelta: number;
            defDelta: number;
        } | null;
        getEquippedMonster: (
            state: DuelState,
            equipCard: DuelCard
        ) => { ownerKey: DuelOwner; slot: number; card: DuelCard } | null;
        getAttachedEquips: (
            state: DuelState,
            owner: DuelOwner,
            slot: number,
            card: DuelCard
        ) => Array<{ ownerKey: DuelOwner; slot: number; card: DuelCard }>;
        findPreferredEquipSlot?: (state: DuelState, owner: DuelOwner, targetSlot: number | null) => number | null;
        isHandRevealed: (state: DuelState, owner: DuelOwner) => boolean;
        getTurnsUntilNextTwist: (state: DuelState) => number;
        canUseTwist: (state: DuelState, owner: DuelOwner) => boolean;
        canSelectTwistOption: (state: DuelState, owner: DuelOwner, optionId: string) => RuleResult;
        skipTwist: (state: DuelState, owner: DuelOwner) => RuleResult;
        resolveTwist: (state: DuelState, rollerKey: DuelOwner, optionId: string) => TwistResult;
        completeTwistGraveyardRecovery: (state: DuelState, owner: DuelOwner, graveyardIndex: number) => RuleResult;
        drawCard?: (state: DuelState, owner: DuelOwner) => RuleResult;
        isTechnicalStalemate?: (state: DuelState) => boolean;
        endTurn: (state: DuelState) => RuleResult;
        canConcedeDuel: (state: DuelState, owner: DuelOwner) => RuleResult;
        concedeDuel: (state: DuelState, owner: DuelOwner) => RuleResult;
    };
    NpcAI: {
        chooseNpcTrapToActivate?: (state: DuelState, attackerSlot: number, targetSlot: number | null) => number | null;
        runNpcTurn: (state: DuelState, callbacks: Record<string, unknown>) => Promise<void>;
    };
    VFX: {
        getSpeedMultiplier: () => number;
        toggleSpeed: () => number;
        wait: (ms: number) => Promise<void>;
        clearAll: () => void;
        clearFieldHolograms: () => void;
        syncFieldHolograms: (state: DuelState | null) => void;
        playSummonEffect: (owner: DuelOwner, slot: number) => void;
        playSetEffect: (owner: DuelOwner, slot: number) => void;
        playFieldActivate: (owner: DuelOwner, card: DuelCard, replacedField?: ActiveFieldState | null) => void;
        playSpellBefore: (
            owner: DuelOwner,
            card: DuelCard,
            targetSlot: number | null,
            isStale: () => boolean,
            state: DuelState,
            sourceSlot?: number | null
        ) => Promise<void>;
        playSpellAfter: (
            owner: DuelOwner,
            card: DuelCard,
            targetSlot: number | null,
            state: DuelState,
            opts?: Record<string, unknown>
        ) => void;
        playAttackBefore: (
            owner: DuelOwner,
            attackerSlot: number,
            targetSlot: number | null,
            trapCard: DuelCard | null,
            trapSlot: number | null,
            isStale: () => boolean,
            state: DuelState,
            fallbackAttackerCard?: DuelCard | null
        ) => Promise<void>;
        playAttackAfter: (
            owner: DuelOwner,
            attackerSlot: number,
            targetSlot: number | null,
            preSnapshot: Record<string, unknown>,
            result: Record<string, unknown>,
            state: DuelState
        ) => Promise<void>;
        playDrawAnimation: (owner: DuelOwner, count: number, isStale: () => boolean) => Promise<void>;
        playOpeningDeal: (isStale: () => boolean) => Promise<void>;
        playTwistEffect: (result: TwistResult, state: DuelState) => void;
        playSpecialEvents: (
            events: Array<Record<string, unknown>>,
            state: DuelState,
            isStale: () => boolean
        ) => Promise<void>;
        cacheDestroySnapshot?: (owner: DuelOwner, slot: number, card?: DuelCard | null) => void;
    };
    FieldBackdrop?: {
        sync: (state: DuelState | null) => void;
        clear: () => void;
    };
    SFX?: {
        isEnabled?: () => boolean;
        toggle?: () => boolean;
        playVictory?: () => void;
        playDefeat?: () => void;
        playTimerTick?: () => void;
        playTurnTimeout?: () => void;
    };
    BGM?: {
        isEnabled?: () => boolean;
        getVolume?: () => number;
        setVolume?: (val: number) => void;
        toggle?: () => boolean;
        startBattle?: (opts: { level: number; critical: boolean }) => void;
        setCriticalMode?: (critical: boolean) => void;
        playOutcomeStinger?: (outcome: string) => void;
        stop?: (fade?: boolean) => void;
    };
    PvpClient: {
        connect: () => Promise<void>;
        send: (type: string, payload?: Record<string, unknown>) => boolean;
        on: (type: string, handler: (payload: Record<string, unknown>) => void) => () => void;
        isConnected: () => boolean;
        setAutoReconnect: (enabled: boolean) => void;
        disconnect: () => void;
    };
}
