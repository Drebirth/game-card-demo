import type {
    CardRarity,
    CardType,
    ElementCode,
    SpecialEffect,
    SpecialEffectTrigger
} from '../types/game';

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

export const MONSTER_LEVEL_OPTIONS: Array<{ value: 1 | 2 | 3; label: string }> = [
    { value: 1, label: '★ Nível 1 — Invocação Livre' },
    { value: 2, label: '★★ Nível 2 — 1 Sacrifício' },
    { value: 3, label: '★★★ Nível 3 — 2 Sacrifícios (Elemento ou Neutro)' }
];

export function getMonsterLevel(
    card: { type: CardType; level?: number | null } | null | undefined
): 1 | 2 | 3 | null {
    if (!card || card.type !== 'monster') return null;
    const n = Number(card.level);
    if (n === 2 || n === 3) return n;
    return 1;
}

export function formatMonsterStars(level: number | null | undefined): string {
    const n = Number(level);
    if (n === 3) return '★★★';
    if (n === 2) return '★★';
    return '★';
}

export function formatMonsterLevelRule(card: {
    type: CardType;
    level?: number | null;
    element?: ElementCode | string | null;
}): string {
    if (card.type !== 'monster') return '';
    const lvl = getMonsterLevel(card) || 1;
    if (lvl === 1) return 'Nível 1 (★) • Invocação Livre';
    if (lvl === 2) return 'Nível 2 (★★) • Requer 1 sacrifício';
    const elemCode = String(card.element || 'neutral').toLowerCase();
    if (elemCode === 'neutral') {
        return 'Nível 3 (★★★) • Requer 2 sacrifícios ⚪ Neutro';
    }
    const meta = getElementMeta(elemCode);
    return `Nível 3 (★★★) • Requer 2 sacrifícios (${meta.icon} ${meta.label} ou ⚪ Neutro)`;
}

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

export const ELEMENT_SELECT_OPTIONS: Array<{ value: ElementCode; label: string }> = [
    { value: 'neutral', label: '⚪ Neutro' },
    { value: 'fire', label: '🔥 Fogo (Forte vs Gelo • Fraco vs Água)' },
    { value: 'water', label: '💧 Água (Forte vs Fogo • Fraco vs Eletricidade)' },
    { value: 'ice', label: '❄️ Gelo (Forte vs Ar • Fraco vs Fogo)' },
    { value: 'air', label: '🌪️ Ar (Forte vs Eletricidade • Fraco vs Gelo)' },
    { value: 'electric', label: '⚡ Eletricidade (Forte vs Água • Fraco vs Ar)' },
    { value: 'light', label: '✨ Luz (Vantagem ao atacar Sombra)' },
    { value: 'shadow', label: '🌑 Sombra (Vantagem ao atacar Luz)' }
];

export function getElementMeta(element: ElementCode | string | null | undefined): ElementMeta {
    const key = String(element || 'neutral').toLowerCase() as ElementCode;
    return ELEMENT_META[key] || ELEMENT_META.neutral;
}

export interface EffectOptionSpec {
    value: string;
    label: string;
    requiresValue: boolean;
    defaultVal: number;
    min?: number;
    max?: number;
    step?: number;
}

export const STUDIO_EFFECT_OPTIONS: Record<Exclude<CardType, 'monster'>, EffectOptionSpec[]> = {
    spell: [
        { value: 'heal_lp', label: 'Recuperar PV (+PV)', requiresValue: true, defaultVal: 800, min: 50, max: 3000, step: 50 },
        { value: 'damage_lp', label: 'Dano direto nos PV inimigos', requiresValue: true, defaultVal: 600, min: 50, max: 3000, step: 50 },
        { value: 'destroy_monster', label: 'Destruir 1 monstro inimigo', requiresValue: false, defaultVal: 0 },
        { value: 'destroy_field', label: 'Destruir Magia de Campo ativa', requiresValue: false, defaultVal: 0 }
    ],
    equip: [
        { value: 'buff_atk', label: 'Equipar aliado: Aumentar ATK (+ATK)', requiresValue: true, defaultVal: 500, min: 50, max: 3000, step: 50 },
        { value: 'buff_def', label: 'Equipar aliado: Aumentar DEF (+DEF)', requiresValue: true, defaultVal: 500, min: 50, max: 3000, step: 50 },
        { value: 'extra_attack', label: 'Equipar aliado: Ataques extras por turno (+1 = 2x)', requiresValue: true, defaultVal: 1, min: 1, max: 2, step: 1 }
    ],
    field: [
        { value: 'field_elemental', label: 'Terreno Elemental (+ATK/DEF no elemento e -ATK/DEF no fraco)', requiresValue: true, defaultVal: 300, min: 50, max: 1500, step: 50 }
    ],
    trap: [
        { value: 'negate_and_destroy', label: 'Anular ataque e destruir atacante', requiresValue: false, defaultVal: 0 },
        { value: 'negate_attack', label: 'Anular ataque inimigo', requiresValue: false, defaultVal: 0 },
        { value: 'reflect_damage', label: 'Anular ataque e causar dano nos PV', requiresValue: true, defaultVal: 600, min: 50, max: 3000, step: 50 },
        { value: 'debuff_attacker', label: 'Reduzir ATK do atacante no combate', requiresValue: true, defaultVal: 600, min: 50, max: 3000, step: 50 }
    ]
};

export interface SpecialActionSpec {
    label: string;
    valueLabel: string;
    requiresValue: boolean;
    min: number;
    max: number;
    step: number;
    defaultVal: number;
}

export const SPECIAL_TRIGGERS: Record<SpecialEffectTrigger, { label: string; icon: string; actions: string[] }> = {
    on_summon: {
        label: 'Ao Invocar / Revelar',
        icon: '⚡',
        actions: ['draw_cards', 'heal_lp', 'damage_lp', 'buff_all_allies_atk', 'debuff_strongest_enemy_atk', 'destroy_strongest_enemy']
    },
    on_destroy: {
        label: 'Ao ser Destruído',
        icon: '💀',
        actions: ['draw_cards', 'heal_lp', 'damage_lp', 'buff_all_allies_atk', 'debuff_strongest_enemy_atk', 'destroy_strongest_enemy']
    },
    on_battle_win: {
        label: 'Ao Vencer Combate',
        icon: '🏆',
        actions: ['draw_cards', 'heal_lp', 'damage_lp', 'buff_all_allies_atk', 'debuff_strongest_enemy_atk', 'destroy_strongest_enemy']
    },
    passive: {
        label: 'Passivo em Campo',
        icon: '🛡️',
        actions: ['piercing', 'shield_once']
    }
};

export const SPECIAL_ACTIONS: Record<string, SpecialActionSpec> = {
    draw_cards: {
        label: 'Comprar cartas',
        valueLabel: 'Quantidade de cartas (1–3)',
        requiresValue: true,
        min: 1,
        max: 3,
        step: 1,
        defaultVal: 1
    },
    heal_lp: {
        label: 'Recuperar PV',
        valueLabel: 'PV recuperados (100–2000)',
        requiresValue: true,
        min: 100,
        max: 2000,
        step: 100,
        defaultVal: 500
    },
    damage_lp: {
        label: 'Dano direto nos PV inimigos',
        valueLabel: 'Dano direto (100–2000)',
        requiresValue: true,
        min: 100,
        max: 2000,
        step: 100,
        defaultVal: 500
    },
    buff_all_allies_atk: {
        label: 'Aumentar ATK de todos aliados',
        valueLabel: 'Bônus de ATK (100–1500)',
        requiresValue: true,
        min: 100,
        max: 1500,
        step: 100,
        defaultVal: 300
    },
    debuff_strongest_enemy_atk: {
        label: 'Reduzir ATK do inimigo mais forte',
        valueLabel: 'Redução de ATK (100–1500)',
        requiresValue: true,
        min: 100,
        max: 1500,
        step: 100,
        defaultVal: 400
    },
    destroy_strongest_enemy: {
        label: 'Destruir monstro inimigo mais forte',
        valueLabel: '',
        requiresValue: false,
        min: 0,
        max: 0,
        step: 0,
        defaultVal: 0
    },
    piercing: {
        label: 'Dano Perfurante (contra Defesa)',
        valueLabel: '',
        requiresValue: false,
        min: 0,
        max: 0,
        step: 0,
        defaultVal: 0
    },
    shield_once: {
        label: 'Escudo Único (bloqueia 1ª destruição)',
        valueLabel: '',
        requiresValue: false,
        min: 0,
        max: 0,
        step: 0,
        defaultVal: 0
    }
};

export const VFX_PRESET_OPTIONS: Array<{ value: string; label: string }> = [
    { value: '', label: 'Automático (por tipo/elemento)' },
    { value: 'summon_neon', label: 'Invocação Neon' },
    { value: 'set_stealth', label: 'Baixar Oculto' },
    { value: 'attack_slash', label: 'Corte de Ataque' },
    { value: 'field_surge', label: 'Pulso de Campo' },
    { value: 'fire_slash', label: '🔥 Corte Ígneo (Fogo)' },
    { value: 'water_surge', label: '💧 Onda Abissal (Água)' },
    { value: 'ice_shatter', label: '❄️ Estilhaço Glacial (Gelo)' },
    { value: 'air_gust', label: '🌪️ Rajada Estratosférica (Ar)' },
    { value: 'electric_strike', label: '⚡ Descarga Voltaica (Eletricidade)' },
    { value: 'light_radiance', label: '✨ Radiância Fotônica (Luz)' },
    { value: 'shadow_eclipse', label: '🌑 Eclipse Umbral (Sombra)' }
];

const TRIGGER_LABELS: Record<string, string> = {
    on_summon: 'Ao Invocar',
    on_destroy: 'Ao ser Destruído',
    on_battle_win: 'Ao Vencer',
    passive: 'Passivo'
};

const ACTION_FORMATTERS: Record<string, (value: number) => string> = {
    heal_lp: v => `Recuperar +${v} PV`,
    damage_lp: v => `Causar ${v} de dano`,
    draw_cards: v => `Comprar ${v} carta${v > 1 ? 's' : ''}`,
    buff_all_allies_atk: v => `+${v} ATK aliados`,
    debuff_strongest_enemy_atk: v => `-${v} ATK inimigo forte`,
    destroy_strongest_enemy: () => 'Destruir inimigo mais forte',
    piercing: () => 'Dano perfurante (ATK - DEF nos PV)',
    shield_once: () => 'Escudo Único (bloqueia 1ª destruição)'
};

export function formatSpecialEffect(effect: SpecialEffect | null | undefined): string | null {
    if (!effect || !effect.trigger || !effect.action) return null;
    const triggerLabel = TRIGGER_LABELS[effect.trigger] || effect.trigger;
    const formatter = ACTION_FORMATTERS[effect.action];
    const actionLabel = formatter ? formatter(Number(effect.value) || 0) : effect.action;
    return `✦ ${triggerLabel}: ${actionLabel}`;
}
