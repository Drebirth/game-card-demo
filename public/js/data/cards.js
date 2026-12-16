(function () {
    'use strict';

    const root = typeof window !== 'undefined' ? window : globalThis;
    root.CardDuel = root.CardDuel || {};

    const MONSTER_POOL = [
        {
            id: 'm_cyber_dragon',
            name: 'Dragão Cibernético',
            type: 'monster',
            atk: 2100,
            def: 1600,
            icon: '🐉',
            desc: 'Ataque de plasma de alta potência.'
        },
        {
            id: 'm_alpha_predator',
            name: 'Predador Alfa',
            type: 'monster',
            atk: 2000,
            def: 1200,
            icon: '🐺',
            desc: 'Caçador ágil focado em ataque.'
        },
        {
            id: 'm_digital_phoenix',
            name: 'Fênix Digital',
            type: 'monster',
            atk: 1900,
            def: 1300,
            icon: '🔥',
            desc: 'Asas de energia solar concentrada.'
        },
        {
            id: 'm_plasma_knight',
            name: 'Cavaleiro de Plasma',
            type: 'monster',
            atk: 1800,
            def: 1400,
            icon: '⚔️',
            desc: 'Guerreiro equilibrado de linha de frente.'
        },
        {
            id: 'm_shadow_blade',
            name: 'Lâmina Sombria',
            type: 'monster',
            atk: 1700,
            def: 1100,
            icon: '🗡️',
            desc: 'Ataques rápidos e precisos.'
        },
        {
            id: 'm_photon_mage',
            name: 'Mago de Fótons',
            type: 'monster',
            atk: 1600,
            def: 1500,
            icon: '✨',
            desc: 'Equilíbrio entre ataque e defesa.'
        },
        {
            id: 'm_optic_sentinel',
            name: 'Sentinela Óptica',
            type: 'monster',
            atk: 1400,
            def: 1800,
            icon: '👁️',
            desc: 'Unidade tática de contenção.'
        },
        {
            id: 'm_swift_drone',
            name: 'Drone Veloz',
            type: 'monster',
            atk: 1300,
            def: 900,
            icon: '🛸',
            desc: 'Unidade leve de reconhecimento.'
        },
        {
            id: 'm_titanium_golem',
            name: 'Golem de Titânio',
            type: 'monster',
            atk: 1200,
            def: 2200,
            icon: '🛡️',
            desc: 'Blindagem pesada de alta defesa.'
        },
        {
            id: 'm_neon_guardian',
            name: 'Guardião Neon',
            type: 'monster',
            atk: 1000,
            def: 2000,
            icon: '💠',
            desc: 'Barreira viva da arena.'
        }
    ];

    const SPELL_POOL = [
        {
            id: 's_overload',
            name: 'Sobrecarga',
            type: 'spell',
            effectType: 'buff_atk',
            value: 500,
            needsTarget: 'ally_monster',
            icon: '⚡',
            desc: '+500 ATK em 1 monstro aliado.'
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
            icon: template.icon || '✦',
            imageUrl: template.imageUrl || null,
            desc: template.desc
        };

        if (template.type === 'monster') {
            instance.atk = template.atk;
            instance.def = template.def;
            instance.baseAtk = template.atk;
            instance.baseDef = template.def;
        } else if (template.type === 'spell') {
            instance.effectType = template.effectType;
            instance.value = template.value;
            instance.needsTarget = template.needsTarget;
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
        MONSTER_POOL,
        SPELL_POOL,
        TRAP_POOL,
        NPC_PROFILES,
        shuffle,
        createCardInstance,
        buildDeckInstances,
        createDemoHand
    };
})();
