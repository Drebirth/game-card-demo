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
    usage?: CardUsage;
}

export interface CardPayload {
    name: string;
    code?: string;
    type: CardType;
    rarity: CardRarity;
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

export interface DeckRules {
    minDeckSize: number;
    maxDeckSize: number;
    maxCopies: number;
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
    rules: DeckRules;
}

export interface SaveDeckResponse {
    deck: DeckEntry[];
    totalCards: number;
}

export interface AuthResponse {
    token: string;
    user: User;
}

export interface NpcsResponse {
    npcs: NpcProfile[];
}
