export type CardType = 'monster' | 'spell' | 'equip' | 'field' | 'trap';

export type CardRarity = 'common' | 'rare' | 'epic';

export type ElementCode =
    | 'neutral'
    | 'fire'
    | 'water'
    | 'ice'
    | 'air'
    | 'electric'
    | 'light'
    | 'shadow';

export type SpecialEffectTrigger = 'on_summon' | 'on_destroy' | 'on_battle_win' | 'passive';

export interface SpecialEffect {
    trigger: SpecialEffectTrigger;
    action: string;
    value: number;
}

export interface CardUsage {
    npcNames: string[];
    playerOwnersCount: number;
    playerDecksCount: number;
}

export interface Card {
    id: number;
    code: string;
    name: string;
    type: CardType;
    rarity: CardRarity;
    level?: number | null;
    atk: number;
    def: number;
    element: ElementCode | null;
    effectType: string | null;
    value: number;
    needsTarget: string | null;
    trigger: string | null;
    specialEffect: SpecialEffect | null;
    vfxPreset: string | null;
    icon: string;
    imageUrl: string | null;
    desc: string;
    rewardEnabled?: boolean;
    rewardWeight?: number;
    usage?: CardUsage;
}

export interface CardPayload {
    name: string;
    code?: string;
    type: CardType;
    rarity: CardRarity;
    level?: number;
    icon: string;
    imageUrl: string | null;
    vfxPreset: string | null;
    description: string;
    atk?: number;
    def?: number;
    element?: ElementCode;
    specialEffect?: SpecialEffect | null;
    effectType?: string;
    effectValue?: number;
    rewardEnabled?: boolean;
    rewardWeight?: number;
    grantToAllUsers?: boolean;
}

export interface CardsResponse {
    cards: Card[];
}

export interface CreateCardResponse {
    card: Card;
    grantedQuantity?: number;
    grantedUsersCount?: number;
}

export interface UpdateCardResponse {
    card: Card;
}

export interface User {
    id: number;
    username: string;
    displayName: string;
    role: string;
    wins: number;
    losses: number;
    isActive?: boolean;
    mustChangePassword?: boolean;
}

export interface CollectionEntry {
    card: Card;
    quantity: number;
}

export interface DeckEntry {
    card: Card;
    quantity: number;
}

export interface DeckSummary {
    total: number;
    monsters: number;
    spells: number;
    equips: number;
    fields: number;
    traps: number;
}

export interface DeckValidation {
    ok: boolean;
    errors: string[];
    summary: DeckSummary;
}

export interface PlayerDeckSlot {
    id: number;
    name: string;
    isActive: boolean;
    totalCards: number;
    validation: DeckValidation;
    cards: DeckEntry[];
}

export interface DeckRules {
    minDeckSize: number;
    maxDeckSize: number;
    maxDecksPerUser: number;
    maxCopies: number;
    maxCopiesByRarity: Record<CardRarity, number>;
    minMonsters: number;
    maxFieldSpells: number;
}

export interface NpcProfile {
    id: number;
    code: string;
    name: string;
    title: string;
    avatar: string;
    level: number;
    aiProfile: string;
    startingLp: number;
    deckCount: number;
    winsAgainst: number;
    unlocked: boolean;
    unlockRequirement: string | null;
}

export interface CollectionResponse {
    user: User;
    collection: CollectionEntry[];
    deck: DeckEntry[];
    decks: PlayerDeckSlot[];
    activeDeckId: number | null;
    rules: DeckRules;
}

export interface SaveDeckResponse {
    deck: DeckEntry[];
    savedDeck?: PlayerDeckSlot;
    decks: PlayerDeckSlot[];
    activeDeckId: number | null;
    totalCards: number;
}

export interface DeckSlotResponse {
    deck: PlayerDeckSlot | null;
    decks: PlayerDeckSlot[];
    activeDeckId: number | null;
}

export interface CardPackItem {
    cardId: number;
    weight: number;
    chancePct: number;
    card: Card | null;
}

export interface CardPack {
    id: number;
    code: string;
    name: string;
    description: string;
    icon: string;
    cardsPerPack: number;
    isActive: boolean;
    totalWeight: number;
    items: CardPackItem[];
}

export interface CardPackPayload {
    name: string;
    code?: string;
    description: string;
    icon: string;
    cardsPerPack: number;
    isActive: boolean;
    items: Array<{ cardId: number; weight: number }>;
}

export interface PlayerPackEntry {
    pack: CardPack;
    quantity: number;
}

export interface OpenPackResponse {
    pack: CardPack;
    remainingQuantity: number;
    pulledCards: Card[];
}

export interface AuthResponse {
    token: string;
    user: User;
}

export interface NpcsResponse {
    npcs: NpcProfile[];
}
