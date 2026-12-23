(function () {
    'use strict';

    const root = typeof window !== 'undefined' ? window : globalThis;
    root.CardDuel = root.CardDuel || {};

    const ELEMENT_CODES = ['neutral', 'fire', 'water', 'ice', 'air', 'electric', 'light', 'shadow'];

    const ELEMENTS_META = {
        fire: {
            code: 'fire',
            label: 'Fogo',
            icon: '🔥',
            color: '#f97316',
            strongAgainst: ['ice'],
            weakAgainst: ['water']
        },
        water: {
            code: 'water',
            label: 'Água',
            icon: '💧',
            color: '#0ea5e9',
            strongAgainst: ['fire'],
            weakAgainst: ['electric']
        },
        ice: {
            code: 'ice',
            label: 'Gelo',
            icon: '❄️',
            color: '#67e8f9',
            strongAgainst: ['air'],
            weakAgainst: ['fire']
        },
        air: {
            code: 'air',
            label: 'Ar',
            icon: '🌪️',
            color: '#34d399',
            strongAgainst: ['electric'],
            weakAgainst: ['ice']
        },
        electric: {
            code: 'electric',
            label: 'Eletricidade',
            icon: '⚡',
            color: '#facc15',
            strongAgainst: ['water'],
            weakAgainst: ['air']
        },
        light: {
            code: 'light',
            label: 'Luz',
            icon: '✨',
            color: '#fde68a',
            strongAgainst: ['shadow'],
            weakAgainst: ['shadow']
        },
        shadow: {
            code: 'shadow',
            label: 'Sombra',
            icon: '🌑',
            color: '#c084fc',
            strongAgainst: ['light'],
            weakAgainst: ['light']
        },
        neutral: {
            code: 'neutral',
            label: 'Neutro',
            icon: '⚪',
            color: '#94a3b8',
            strongAgainst: [],
            weakAgainst: []
        }
    };

    function getElementMeta(code) {
        return ELEMENTS_META[code] || ELEMENTS_META.neutral;
    }

    function getFieldWeakElement(fieldElement) {
        const meta = getElementMeta(fieldElement);
        return (meta.strongAgainst && meta.strongAgainst[0]) || null;
    }

    function formatFieldEffect(card) {
        if (!card || card.type !== 'field') return '';
        const fieldElem = card.element || 'neutral';
        const elemMeta = getElementMeta(fieldElem);
        const buffVal = Number(card.value) > 0 ? Number(card.value) : (fieldElem === 'neutral' ? 200 : 300);
        const weakCode = getFieldWeakElement(fieldElem);
        if (!weakCode || fieldElem === 'neutral') {
            return `${elemMeta.icon} +${buffVal} ATK/DEF em ${elemMeta.label}`;
        }
        const weakMeta = getElementMeta(weakCode);
        const debuffVal = buffVal === 300 ? 200 : Math.max(50, Math.round((buffVal * 2) / 3));
        return `${elemMeta.icon} +${buffVal} ${elemMeta.label} • ${weakMeta.icon} -${debuffVal} ${weakMeta.label}`;
    }

    function getMonsterLevel(card) {
        if (!card || card.type !== 'monster') return null;
        const num = Number(card.level);
        if (num === 2 || num === 3) return num;
        return 1;
    }

    function formatMonsterStars(level) {
        const n = Number(level);
        if (n === 3) return '★★★';
        if (n === 2) return '★★';
        return '★';
    }

    function formatMonsterLevelRule(card) {
        if (!card || card.type !== 'monster') return '';
        const lvl = getMonsterLevel(card);
        if (lvl === 1) return 'Nível 1 (★) • Invocação Livre';
        if (lvl === 2) return 'Nível 2 (★★) • Requer 1 sacrifício';
        const elemCode = String(card.element || 'neutral').toLowerCase();
        if (elemCode === 'neutral') {
            return 'Nível 3 (★★★) • Requer 2 sacrifícios ⚪ Neutro';
        }
        const elemMeta = getElementMeta(elemCode);
        return `Nível 3 (★★★) • Requer 2 sacrifícios (${elemMeta.icon} ${elemMeta.label} ou ⚪ Neutro)`;
    }

    const MONSTER_POOL = [
        {
            id: 'm_cyber_dragon',
            name: 'Dragão Cibernético',
            type: 'monster',
            rarity: 'rare',
            level: 2,
            atk: 2100,
            def: 1600,
            element: 'fire',
            icon: '🐉',
            desc: 'Ataque de plasma de alta potência.'
        },
        {
            id: 'm_alpha_predator',
            name: 'Predador Alfa',
            type: 'monster',
            rarity: 'rare',
            level: 2,
            atk: 2000,
            def: 1200,
            element: 'air',
            icon: '🐺',
            desc: 'Caçador ágil focado em ataque.'
        },
        {
            id: 'm_digital_phoenix',
            name: 'Fênix Digital',
            type: 'monster',
            rarity: 'rare',
            level: 2,
            atk: 1900,
            def: 1300,
            element: 'fire',
            icon: '🔥',
            desc: 'Asas de energia solar concentrada.'
        },
        {
            id: 'm_plasma_knight',
            name: 'Cavaleiro de Plasma',
            type: 'monster',
            rarity: 'common',
            level: 1,
            atk: 1800,
            def: 1400,
            element: 'electric',
            icon: '⚔️',
            desc: 'Guerreiro equilibrado de linha de frente.'
        },
        {
            id: 'm_shadow_blade',
            name: 'Lâmina Sombria',
            type: 'monster',
            rarity: 'common',
            level: 1,
            atk: 1700,
            def: 1100,
            element: 'shadow',
            icon: '🗡️',
            desc: 'Ataques rápidos e precisos.'
        },
        {
            id: 'm_photon_mage',
            name: 'Mago de Fótons',
            type: 'monster',
            rarity: 'common',
            level: 1,
            atk: 1600,
            def: 1500,
            element: 'light',
            icon: '✨',
            desc: 'Equilíbrio entre ataque e defesa.'
        },
        {
            id: 'm_optic_sentinel',
            name: 'Sentinela Óptica',
            type: 'monster',
            rarity: 'common',
            level: 1,
            atk: 1400,
            def: 1800,
            element: 'neutral',
            icon: '👁️',
            desc: 'Unidade tática de contenção.'
        },
        {
            id: 'm_swift_drone',
            name: 'Drone Veloz',
            type: 'monster',
            rarity: 'common',
            level: 1,
            atk: 1300,
            def: 900,
            element: 'air',
            icon: '🛸',
            desc: 'Unidade leve de reconhecimento.'
        },
        {
            id: 'm_titanium_golem',
            name: 'Golem de Titânio',
            type: 'monster',
            rarity: 'common',
            level: 1,
            atk: 1200,
            def: 2200,
            element: 'neutral',
            icon: '🛡️',
            desc: 'Blindagem pesada de alta defesa.'
        },
        {
            id: 'm_neon_guardian',
            name: 'Guardião Neon',
            type: 'monster',
            rarity: 'common',
            level: 1,
            atk: 1000,
            def: 2000,
            element: 'water',
            icon: '💠',
            desc: 'Barreira viva da arena.'
        }
    ];

    function formatEquipEffect(card) {
        if (!card || card.type !== 'equip') return '';
        const val = Number(card.value) || 0;
        if (card.effectType === 'buff_atk') {
            return `+${val} ATK no monstro equipado`;
        }
        if (card.effectType === 'buff_def') {
            return `+${val} DEF no monstro equipado`;
        }
        if (card.effectType === 'extra_attack') {
            const extra = Math.max(1, val);
            const total = 1 + extra;
            return `+${extra} ataque extra por turno (ataca ${total}x)`;
        }
        return card.desc || '';
    }

    const SPELL_POOL = [
        {
            id: 's_overload',
            name: 'Sobrecarga',
            type: 'equip',
            effectType: 'buff_atk',
            value: 500,
            needsTarget: 'ally_monster',
            icon: '⚡',
            desc: 'Equipa 1 monstro aliado: +500 ATK enquanto ativa no campo.'
        },
        {
            id: 's_heal_pulse',
            name: 'Pulso Curativo',
            type: 'spell',
            effectType: 'heal_lp',
            value: 800,
            needsTarget: null,
            icon: '💚',
            desc: 'Recupera 800 PV.'
        },
        {
            id: 's_plasma_bolt',
            name: 'Raio de Plasma',
            type: 'spell',
            effectType: 'damage_lp',
            value: 600,
            needsTarget: null,
            icon: '☄️',
            desc: 'Causa 600 de dano direto nos PV inimigos.'
        },
        {
            id: 's_short_circuit',
            name: 'Curto-Circuito',
            type: 'spell',
            effectType: 'destroy_monster',
            value: 0,
            needsTarget: 'enemy_monster',
            icon: '💥',
            desc: 'Destrói 1 monstro inimigo no campo.'
        }
    ];

    const TRAP_POOL = [
        {
            id: 't_mirror_shield',
            name: 'Escudo Espelhado',
            type: 'trap',
            trigger: 'on_opponent_attack',
            effectType: 'negate_and_destroy',
            value: 0,
            icon: '🪞',
            desc: 'Anula o ataque e destrói o atacante.'
        },
        {
            id: 't_static_barrier',
            name: 'Barreira Estática',
            type: 'trap',
            trigger: 'on_opponent_attack',
            effectType: 'negate_attack',
            value: 0,
            icon: '🚧',
            desc: 'Anula o ataque inimigo.'
        },
        {
            id: 't_counter_shock',
            name: 'Contra-Choque',
            type: 'trap',
            trigger: 'on_opponent_attack',
            effectType: 'reflect_damage',
            value: 600,
            icon: '⚡',
            desc: 'Anula o ataque e causa 600 de dano nos PV do atacante.'
        },
        {
            id: 't_gravity_field',
            name: 'Campo Gravitacional',
            type: 'trap',
            trigger: 'on_opponent_attack',
            effectType: 'debuff_attacker',
            value: 600,
            icon: '🌀',
            desc: 'Reduz o ATK do atacante em 600 no combate.'
        }
    ];

    const NPC_PROFILES = [
        {
            id: 'npc_virtual_1',
            name: 'Duelista Virtual',
            title: 'NPC Demo • Nv. 1',
            avatar: '🤖',
            startingLp: 4000
        }
    ];

    const SPECIAL_EFFECT_META = {
        triggers: {
            on_summon: {
                label: 'Ao Invocar / Revelar',
                shortLabel: 'Invocar',
                icon: '⚡',
                actions: ['draw_cards', 'heal_lp', 'damage_lp', 'buff_all_allies_atk', 'debuff_strongest_enemy_atk', 'destroy_strongest_enemy']
            },
            on_destroy: {
                label: 'Ao ser Destruído',
                shortLabel: 'Destruição',
                icon: '💀',
                actions: ['draw_cards', 'heal_lp', 'damage_lp', 'buff_all_allies_atk', 'debuff_strongest_enemy_atk', 'destroy_strongest_enemy']
            },
            on_battle_win: {
                label: 'Ao Vencer Combate',
                shortLabel: 'Vitória',
                icon: '🏆',
                actions: ['draw_cards', 'heal_lp', 'damage_lp', 'buff_all_allies_atk', 'debuff_strongest_enemy_atk', 'destroy_strongest_enemy']
            },
            passive: {
                label: 'Passivo em Campo',
                shortLabel: 'Passivo',
                icon: '🛡️',
                actions: ['piercing', 'shield_once']
            }
        },
        actions: {
            draw_cards: {
                label: 'Comprar cartas',
                valueLabel: 'Quantidade de cartas (1–3)',
                requiresValue: true,
                min: 1,
                max: 3,
                step: 1,
                defaultVal: 1,
                format: v => `Comprar ${v} carta${v > 1 ? 's' : ''}`
            },
            heal_lp: {
                label: 'Recuperar PV',
                valueLabel: 'PV recuperados (100–2000)',
                requiresValue: true,
                min: 100,
                max: 2000,
                step: 100,
                defaultVal: 500,
                format: v => `Recuperar +${v} PV`
            },
            damage_lp: {
                label: 'Dano direto nos PV inimigos',
                valueLabel: 'Dano direto (100–2000)',
                requiresValue: true,
                min: 100,
                max: 2000,
                step: 100,
                defaultVal: 500,
                format: v => `Causar ${v} de dano nos PV`
            },
            buff_all_allies_atk: {
                label: 'Aumentar ATK de todos aliados',
                valueLabel: 'Bônus de ATK (100–1500)',
                requiresValue: true,
                min: 100,
                max: 1500,
                step: 100,
                defaultVal: 300,
                format: v => `+${v} ATK para todos aliados`
            },
            debuff_strongest_enemy_atk: {
                label: 'Reduzir ATK do inimigo mais forte',
                valueLabel: 'Redução de ATK (100–1500)',
                requiresValue: true,
                min: 100,
                max: 1500,
                step: 100,
                defaultVal: 400,
                format: v => `-${v} ATK no inimigo mais forte`
            },
            destroy_strongest_enemy: {
                label: 'Destruir monstro inimigo mais forte',
                valueLabel: '',
                requiresValue: false,
                min: 0,
                max: 0,
                step: 0,
                defaultVal: 0,
                format: () => 'Destruir o monstro inimigo mais forte'
            },
            piercing: {
                label: 'Dano Perfurante (contra Defesa)',
                valueLabel: '',
                requiresValue: false,
                min: 0,
                max: 0,
                step: 0,
                defaultVal: 0,
                format: () => 'Dano Perfurante (ATK - DEF nos PV)'
            },
            shield_once: {
                label: 'Escudo Único (bloqueia 1ª destruição)',
                valueLabel: '',
                requiresValue: false,
                min: 0,
                max: 0,
                step: 0,
                defaultVal: 0,
                format: () => 'Escudo Único (bloqueia 1ª destruição)'
            }
        }
    };

    function cloneSpecialEffect(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const trigger = typeof raw.trigger === 'string' ? raw.trigger.trim() : '';
        const action = typeof raw.action === 'string' ? raw.action.trim() : '';
        if (!trigger || !action) return null;
        return {
            trigger,
            action,
            value: Number.isFinite(Number(raw.value)) ? Number(raw.value) : 0
        };
    }

    function formatSpecialEffect(specialEffect, runtimeCard = null) {
        const fx = cloneSpecialEffect(specialEffect);
        if (!fx) return null;
        const tMeta = SPECIAL_EFFECT_META.triggers[fx.trigger];
        const aMeta = SPECIAL_EFFECT_META.actions[fx.action];
        const icon = (tMeta && tMeta.icon) || '✦';
        const trigText = (tMeta && tMeta.label) || fx.trigger;
        const actText = aMeta ? aMeta.format(fx.value) : fx.action;

        let suffix = '';
        if (runtimeCard && fx.action === 'shield_once') {
            suffix = runtimeCard.shieldUsed ? ' (Consumido)' : ' (Ativo)';
        } else if (runtimeCard && fx.trigger === 'on_summon' && runtimeCard.specialEffectTriggered) {
            suffix = ' (Já ativado)';
        }

        return `${icon} ${trigText}: ${actText}${suffix}`;
    }

    let nextInstanceCounter = 1;

    /**
     * Embaralha uma cópia rasa do array usando Fisher-Yates.
     */
    function shuffle(array) {
        const copy = array.slice();
        for (let i = copy.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const temp = copy[i];
            copy[i] = copy[j];
            copy[j] = temp;
        }
        return copy;
    }

    /**
     * Cria uma instância mutável única de carta a partir do molde do catálogo.
     */
    function createCardInstance(template) {
        const instance = {
            instanceId: 'card_' + nextInstanceCounter++,
            id: template.id,
            code: template.code || template.id,
            name: template.name,
            type: template.type,
            rarity: template.rarity || 'common',
            element: (template.type === 'monster' || template.type === 'field') ? (template.element || 'neutral') : null,
            icon: template.icon || '✦',
            imageUrl: template.imageUrl || null,
            vfxPreset: template.vfxPreset || null,
            desc: template.desc
        };

        if (template.type === 'monster') {
            instance.level = getMonsterLevel(template);
            instance.atk = template.atk;
            instance.def = template.def;
            instance.baseAtk = template.atk;
            instance.baseDef = template.def;
            instance.specialEffect = cloneSpecialEffect(template.specialEffect);
            instance.specialEffectTriggered = false;
            instance.shieldUsed = false;
            instance.attacksUsedThisTurn = 0;
        } else if (template.type === 'spell' || template.type === 'equip') {
            instance.level = null;
            instance.effectType = template.effectType;
            instance.value = template.value;
            instance.needsTarget = template.needsTarget;
            if (template.type === 'equip') {
                instance.equippedTo = null;
            }
        } else if (template.type === 'field') {
            instance.effectType = template.effectType || 'field_elemental';
            instance.value = Number(template.value) > 0
                ? Number(template.value)
                : ((instance.element || 'neutral') === 'neutral' ? 200 : 300);
            instance.needsTarget = null;
        } else if (template.type === 'trap') {
            instance.trigger = template.trigger;
            instance.effectType = template.effectType;
            instance.value = template.value;
        }

        return instance;
    }

    /**
     * Embaralha uma lista de moldes de cartas e cria instâncias únicas para o duelo.
     */
    function buildDeckInstances(templates) {
        return shuffle(templates || []).map(createCardInstance);
    }

    /**
     * Sorteia uma mão inicial experimental: 3 monstros distintos, 1 magia e 1 armadilha.
     */
    function createDemoHand() {
        const monsters = shuffle(MONSTER_POOL).slice(0, 3);
        const spell = shuffle(SPELL_POOL)[0];
        const trap = shuffle(TRAP_POOL)[0];
        return shuffle(monsters.concat([spell, trap])).map(createCardInstance);
    }

    root.CardDuel.Cards = {
        ELEMENT_CODES,
        ELEMENTS_META,
        getElementMeta,
        getFieldWeakElement,
        formatFieldEffect,
        formatEquipEffect,
        getMonsterLevel,
        formatMonsterStars,
        formatMonsterLevelRule,
        MONSTER_POOL,
        SPELL_POOL,
        TRAP_POOL,
        NPC_PROFILES,
        SPECIAL_EFFECT_META,
        formatSpecialEffect,
        shuffle,
        createCardInstance,
        buildDeckInstances,
        createDemoHand
    };
})();
