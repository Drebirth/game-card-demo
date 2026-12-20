import type { CardRarity, CardType, ElementCode, SpecialEffect } from '../types/game';

export const TYPE_LABELS: Record<CardType, string> = {
    monster: 'Monstro',
    spell: 'Magia',
    equip: 'Equipamento',
    field: 'Campo',
    trap: 'Armadilha'
};

export const FILTER_OPTIONS: Array<{ value: 'all' | CardType; label: string }> = [
    { value: 'all', label: 'Todas' },
    { value: 'monster', label: 'Monstros' },
    { value: 'spell', label: 'Magias' },
    { value: 'equip', label: 'Equipamentos' },
    { value: 'field', label: 'Campos' },
    { value: 'trap', label: 'Armadilhas' }
];

export const TYPE_SORT_ORDER: Record<CardType, number> = {
    monster: 1,
    spell: 2,
    equip: 3,
    field: 4,
    trap: 5
};

export const RARITY_LABELS: Record<CardRarity, string> = {
    common: 'Comum',
    rare: 'Rara',
    epic: 'Épica'
};

export const RARITY_CLASSES: Record<CardRarity, string> = {
    common: 'bg-outline-subtle/80 text-on-surface-muted border-outline',
    rare: 'bg-primary-container/80 text-primary-bright border-primary/50',
    epic: 'bg-tertiary-container/80 text-fuchsia-300 border-tertiary/50'
};

export interface CardAccent {
    border: string;
    glow: string;
    badge: string;
    chip: string;
}

export const CARD_ACCENTS: Record<CardType, CardAccent> = {
    monster: {
        border: 'border-secondary/60',
        glow: 'shadow-[0_0_16px_rgba(245,158,11,0.14)]',
        badge: 'text-warning',
        chip: 'bg-secondary-container/70 text-warning border-secondary/40'
    },
    spell: {
        border: 'border-primary/60',
        glow: 'shadow-[0_0_16px_rgba(6,182,212,0.14)]',
        badge: 'text-primary-bright',
        chip: 'bg-primary-container/70 text-primary-bright border-primary/40'
    },
    equip: {
        border: 'border-teal-400/60',
        glow: 'shadow-[0_0_16px_rgba(20,184,166,0.14)]',
        badge: 'text-teal-300',
        chip: 'bg-teal-950/70 text-teal-300 border-teal-400/40'
    },
    field: {
        border: 'border-sky-400/60',
        glow: 'shadow-[0_0_16px_rgba(56,189,248,0.16)]',
        badge: 'text-sky-300',
        chip: 'bg-sky-950/70 text-sky-300 border-sky-400/40'
    },
    trap: {
        border: 'border-tertiary/60',
        glow: 'shadow-[0_0_16px_rgba(217,70,239,0.14)]',
        badge: 'text-fuchsia-300',
        chip: 'bg-tertiary-container/70 text-fuchsia-300 border-tertiary/40'
    }
};

export interface ElementMeta {
    code: ElementCode;
    label: string;
    icon: string;
    classes: string;
}

export const ELEMENT_META: Record<ElementCode, ElementMeta> = {
    neutral: {
        code: 'neutral',
        label: 'Neutro',
        icon: '⚪',
        classes: 'bg-slate-800/80 text-slate-300 border-slate-600/60'
    },
    fire: {
        code: 'fire',
        label: 'Fogo',
        icon: '🔥',
        classes: 'bg-orange-950/80 text-orange-300 border-orange-500/50'
    },
    water: {
        code: 'water',
        label: 'Água',
        icon: '💧',
        classes: 'bg-sky-950/80 text-sky-300 border-sky-500/50'
    },
    ice: {
        code: 'ice',
        label: 'Gelo',
        icon: '❄️',
        classes: 'bg-cyan-950/80 text-cyan-200 border-cyan-400/50'
    },
    air: {
        code: 'air',
        label: 'Ar',
        icon: '🌪️',
        classes: 'bg-emerald-950/80 text-emerald-300 border-emerald-500/50'
    },
    electric: {
        code: 'electric',
        label: 'Eletricidade',
        icon: '⚡',
        classes: 'bg-yellow-950/80 text-yellow-200 border-yellow-400/50'
    },
    light: {
        code: 'light',
        label: 'Luz',
        icon: '✨',
        classes: 'bg-amber-950/80 text-amber-200 border-amber-300/50'
    },
    shadow: {
        code: 'shadow',
        label: 'Sombra',
        icon: '🌑',
        classes: 'bg-purple-950/80 text-purple-200 border-purple-400/50'
    }
};

export function getElementMeta(element: ElementCode | string | null | undefined): ElementMeta {
    const key = String(element || 'neutral').toLowerCase() as ElementCode;
    return ELEMENT_META[key] || ELEMENT_META.neutral;
}

const TRIGGER_LABELS: Record<string, string> = {
    on_summon: 'Ao Invocar',
    on_destroy: 'Ao ser Destruído',
    on_battle_win: 'Ao Vencer',
    passive: 'Passivo'
};

const ACTION_FORMATTERS: Record<string, (value: number) => string> = {
    heal_lp: v => `Recuperar ${v} PV`,
    damage_lp: v => `Causar ${v} dano`,
    draw_cards: v => `Comprar ${v} carta${v > 1 ? 's' : ''}`,
    buff_all_allies_atk: v => `+${v} ATK aliados`,
    debuff_strongest_enemy_atk: v => `-${v} ATK inimigo forte`,
    destroy_strongest_enemy: () => 'Destruir inimigo mais forte',
    piercing_damage: () => 'Dano perfurante',
    shield_once: () => 'Escudo 1x',
    double_attack: () => 'Ataca 2x por turno'
};

export function formatSpecialEffect(effect: SpecialEffect | null | undefined): string | null {
    if (!effect || !effect.trigger || !effect.action) return null;
    const triggerLabel = TRIGGER_LABELS[effect.trigger] || effect.trigger;
    const formatter = ACTION_FORMATTERS[effect.action];
    const actionLabel = formatter ? formatter(Number(effect.value) || 0) : effect.action;
    return `✦ ${triggerLabel}: ${actionLabel}`;
}
