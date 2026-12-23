import 'dotenv/config';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { createPrismaClient } from './database.js';

export const SEED_ROLES = [
    {
        code: 'player',
        name: 'Jogador',
        description: 'Acesso padrão à arena, coleção, decks e duelos.'
    },
    {
        code: 'admin',
        name: 'Administrador',
        description: 'Acesso total ao jogo, Estúdio de Cartas e Painel Admin (usuários, roles, senhas e acessos).'
    }
];

export const DEFAULT_ADMIN_CONFIG = {
    username: 'admin',
    displayName: 'Admin',
    password: process.env.DEFAULT_ADMIN_PASSWORD || 'Discipline@1',
    role: 'admin'
};

export const SEED_CARDS = [
    // 14 Monstros (Nível 1: Comuns, Nível 2: Raros, Nível 3: Épicos)
    {
        code: 'm_cyber_dragon',
        name: 'Dragão Cibernético',
        type: 'monster',
        rarity: 'rare',
        level: 2,
        atk: 2100,
        def: 1600,
        element: 'fire',
        icon: '🐉',
        image_url: '/img/cards/m_cyber_dragon.jpg',
        description: 'Ataque de plasma de alta potência.'
    },
    {
        code: 'm_alpha_predator',
        name: 'Predador Alfa',
        type: 'monster',
        rarity: 'rare',
        level: 2,
        atk: 2000,
        def: 1200,
        element: 'air',
        icon: '🐺',
        image_url: '/img/cards/m_alpha_predator.jpg',
        description: 'Caçador ágil focado em ataque.'
    },
    {
        code: 'm_digital_phoenix',
        name: 'Fênix Digital',
        type: 'monster',
        rarity: 'rare',
        level: 2,
        atk: 1900,
        def: 1300,
        element: 'fire',
        icon: '🔥',
        image_url: '/img/cards/m_digital_phoenix.jpg',
        description: 'Asas de energia solar concentrada.'
    },
    {
        code: 'm_plasma_knight',
        name: 'Cavaleiro de Plasma',
        type: 'monster',
        rarity: 'common',
        level: 1,
        atk: 1800,
        def: 1400,
        element: 'electric',
        icon: '⚔️',
        image_url: '/img/cards/m_plasma_knight.jpg',
        description: 'Guerreiro equilibrado de linha de frente.'
    },
    {
        code: 'm_shadow_blade',
        name: 'Lâmina Sombria',
        type: 'monster',
        rarity: 'common',
        level: 1,
        atk: 1700,
        def: 1100,
        element: 'shadow',
        icon: '🗡️',
        image_url: '/img/cards/m_shadow_blade.jpg',
        description: 'Ataques rápidos e precisos.'
    },
    {
        code: 'm_photon_mage',
        name: 'Mago de Fótons',
        type: 'monster',
        rarity: 'common',
        level: 1,
        atk: 1600,
        def: 1500,
        element: 'light',
        icon: '✨',
        image_url: '/img/cards/m_photon_mage.jpg',
        description: 'Equilíbrio entre ataque e defesa.'
    },
    {
        code: 'm_optic_sentinel',
        name: 'Sentinela Óptica',
        type: 'monster',
        rarity: 'common',
        level: 1,
        atk: 1400,
        def: 1800,
        element: 'neutral',
        icon: '👁️',
        image_url: '/img/cards/m_optic_sentinel.jpg',
        description: 'Unidade tática de contenção.'
    },
    {
        code: 'm_swift_drone',
        name: 'Drone Veloz',
        type: 'monster',
        rarity: 'common',
        level: 1,
        atk: 1300,
        def: 900,
        element: 'air',
        icon: '🛸',
        image_url: '/img/cards/m_swift_drone.jpg',
        description: 'Unidade leve de reconhecimento.'
    },
    {
        code: 'm_titanium_golem',
        name: 'Golem de Titânio',
        type: 'monster',
        rarity: 'common',
        level: 1,
        atk: 1200,
        def: 2200,
        element: 'neutral',
        icon: '🛡️',
        image_url: '/img/cards/m_titanium_golem.jpg',
        description: 'Blindagem pesada de alta defesa.'
    },
    {
        code: 'm_neon_guardian',
        name: 'Guardião Neon',
        type: 'monster',
        rarity: 'common',
        level: 1,
        atk: 1000,
        def: 2000,
        element: 'water',
        icon: '💠',
        image_url: '/img/cards/m_neon_guardian.jpg',
        description: 'Barreira viva da arena.'
    },
    {
        code: 'm_quantum_titan',
        name: 'Titã Quântico',
        type: 'monster',
        rarity: 'epic',
        level: 3,
        atk: 2400,
        def: 1900,
        element: 'electric',
        icon: '⚡',
        image_url: '/img/cards/m_quantum_titan.jpg',
        description: 'Colosso de núcleo instável e força brutal.'
    },
    {
        code: 'm_omega_dragon',
        name: 'Dragão Ômega',
        type: 'monster',
        rarity: 'epic',
        level: 3,
        atk: 2500,
        def: 2000,
        element: 'fire',
        icon: '🐲',
        image_url: '/img/cards/m_omega_dragon.jpg',
        description: 'Predador supremo da arena digital.'
    },
    {
        code: 'm_voltaic_specter',
        name: 'Espectro Voltaico',
        type: 'monster',
        rarity: 'rare',
        level: 2,
        atk: 2200,
        def: 1500,
        element: 'electric',
        icon: '👾',
        image_url: '/img/cards/m_voltaic_specter.jpg',
        description: 'Entidade elétrica de ataques fulminantes.'
    },
    {
        code: 'm_crystal_colossus',
        name: 'Colosso de Cristal',
        type: 'monster',
        rarity: 'rare',
        level: 2,
        atk: 1500,
        def: 2400,
        element: 'ice',
        icon: '💎',
        image_url: '/img/cards/m_crystal_colossus.jpg',
        description: 'Muralha prismática quase impenetrável.'
    },

    // 5 Magias
    {
        code: 's_overload',
        name: 'Sobrecarga',
        type: 'equip',
        rarity: 'common',
        effect_type: 'buff_atk',
        effect_value: 500,
        needs_target: 'ally_monster',
        icon: '⚡',
        image_url: '/img/cards/s_overload.jpg',
        description: 'Equipa 1 monstro aliado: +500 ATK enquanto ativa no campo.'
    },
    {
        code: 's_heal_pulse',
        name: 'Pulso Curativo',
        type: 'spell',
        rarity: 'common',
        effect_type: 'heal_lp',
        effect_value: 800,
        needs_target: null,
        icon: '💚',
        image_url: '/img/cards/s_heal_pulse.jpg',
        description: 'Recupera 800 PV.'
    },
    {
        code: 's_plasma_bolt',
        name: 'Raio de Plasma',
        type: 'spell',
        rarity: 'common',
        effect_type: 'damage_lp',
        effect_value: 600,
        needs_target: null,
        icon: '☄️',
        image_url: '/img/cards/s_plasma_bolt.jpg',
        description: 'Causa 600 de dano direto nos PV inimigos.'
    },
    {
        code: 's_short_circuit',
        name: 'Curto-Circuito',
        type: 'spell',
        rarity: 'rare',
        effect_type: 'destroy_monster',
        effect_value: 0,
        needs_target: 'enemy_monster',
        icon: '💥',
        image_url: '/img/cards/s_short_circuit.jpg',
        description: 'Destrói 1 monstro inimigo no campo.'
    },
    {
        code: 's_max_overload',
        name: 'Sobrecarga Máxima',
        type: 'equip',
        rarity: 'epic',
        effect_type: 'buff_atk',
        effect_value: 800,
        needs_target: 'ally_monster',
        icon: '🌟',
        image_url: '/img/cards/s_max_overload.jpg',
        description: 'Equipa 1 monstro aliado: +800 ATK enquanto ativa no campo.'
    },

    // 5 Armadilhas
    {
        code: 't_mirror_shield',
        name: 'Escudo Espelhado',
        type: 'trap',
        rarity: 'rare',
        effect_type: 'negate_and_destroy',
        effect_value: 0,
        trigger_type: 'on_opponent_attack',
        icon: '🪞',
        image_url: '/img/cards/t_mirror_shield.jpg',
        description: 'Anula o ataque e destrói o atacante.'
    },
    {
        code: 't_static_barrier',
        name: 'Barreira Estática',
        type: 'trap',
        rarity: 'common',
        effect_type: 'negate_attack',
        effect_value: 0,
        trigger_type: 'on_opponent_attack',
        icon: '🚧',
        image_url: '/img/cards/t_static_barrier.jpg',
        description: 'Anula o ataque inimigo.'
    },
    {
        code: 't_counter_shock',
        name: 'Contra-Choque',
        type: 'trap',
        rarity: 'common',
        effect_type: 'reflect_damage',
        effect_value: 600,
        trigger_type: 'on_opponent_attack',
        icon: '⚡',
        image_url: '/img/cards/t_counter_shock.jpg',
        description: 'Anula o ataque e causa 600 de dano nos PV do atacante.'
    },
    {
        code: 't_gravity_field',
        name: 'Campo Gravitacional',
        type: 'trap',
        rarity: 'common',
        effect_type: 'debuff_attacker',
        effect_value: 600,
        trigger_type: 'on_opponent_attack',
        icon: '🌀',
        description: 'Reduz o ATK do atacante em 600 no combate.'
    },
    {
        code: 't_reflect_pulse',
        name: 'Pulso Refletor',
        type: 'trap',
        rarity: 'epic',
        effect_type: 'reflect_damage',
        effect_value: 900,
        trigger_type: 'on_opponent_attack',
        icon: '🔮',
        description: 'Anula o ataque e causa 900 de dano nos PV do atacante.'
    },

    // 6 Novas Cartas Temáticas (Nv. 2 e Nv. 3)
    {
        code: 'm_prism_valkyrie',
        name: 'Valquíria Prisma',
        type: 'monster',
        rarity: 'rare',
        level: 2,
        atk: 1800,
        def: 2300,
        element: 'ice',
        icon: '💠',
        image_url: '/img/cards/m_prism_valkyrie.jpg',
        description: 'Guardiã tática capaz de conter e contra-atacar.'
    },
    {
        code: 'm_aegis_sentinel',
        name: 'Guardião Égide',
        type: 'monster',
        rarity: 'epic',
        level: 3,
        atk: 1600,
        def: 2600,
        element: 'water',
        icon: '🛡️',
        image_url: '/img/cards/m_aegis_sentinel.jpg',
        description: 'Fortaleza cibernética quase indestrutível.'
    },
    {
        code: 'm_nova_emperor',
        name: 'Imperador Nova',
        type: 'monster',
        rarity: 'epic',
        level: 3,
        atk: 2600,
        def: 1800,
        element: 'light',
        icon: '👑',
        image_url: '/img/cards/m_nova_emperor.jpg',
        description: 'Soberano estelar de poder ofensivo avassalador.'
    },
    {
        code: 's_nano_repair',
        name: 'Nano-Reparo',
        type: 'spell',
        rarity: 'rare',
        effect_type: 'heal_lp',
        effect_value: 1200,
        needs_target: null,
        icon: '🧪',
        image_url: '/img/cards/s_nano_repair.jpg',
        description: 'Recupera 1200 PV.'
    },
    {
        code: 's_solar_flare',
        name: 'Explosão Solar',
        type: 'spell',
        rarity: 'rare',
        effect_type: 'damage_lp',
        effect_value: 900,
        needs_target: null,
        icon: '☀️',
        image_url: '/img/cards/s_solar_flare.jpg',
        description: 'Causa 900 de dano direto nos PV inimigos.'
    },
    {
        code: 't_emp_collapse',
        name: 'Colapso EMP',
        type: 'trap',
        rarity: 'epic',
        effect_type: 'debuff_attacker',
        effect_value: 1000,
        trigger_type: 'on_opponent_attack',
        icon: '🌩️',
        description: 'Reduz o ATK do atacante em 1000 no combate.'
    },

    // 8 Magias de Campo (1 por elemento) + 1 Magia de Remoção de Campo
    {
        code: 'f_volcanic_caldera',
        name: 'Caldeira Vulcânica',
        type: 'field',
        rarity: 'rare',
        element: 'fire',
        effect_type: 'field_elemental',
        effect_value: 300,
        needs_target: null,
        icon: '🌋',
        image_url: '/img/cards/f_volcanic_caldera.jpg',
        description: 'Campo 🔥: +300 ATK/DEF em Fogo e -200 ATK/DEF em Gelo.'
    },
    {
        code: 'f_ocean_abyss',
        name: 'Abismo Oceânico',
        type: 'field',
        rarity: 'rare',
        element: 'water',
        effect_type: 'field_elemental',
        effect_value: 300,
        needs_target: null,
        icon: '🌊',
        image_url: '/img/cards/f_ocean_abyss.jpg',
        description: 'Campo 💧: +300 ATK/DEF em Água e -200 ATK/DEF em Fogo.'
    },
    {
        code: 'f_cryo_tundra',
        name: 'Tundra Criogênica',
        type: 'field',
        rarity: 'rare',
        element: 'ice',
        effect_type: 'field_elemental',
        effect_value: 300,
        needs_target: null,
        icon: '🏔️',
        image_url: '/img/cards/f_cryo_tundra.jpg',
        description: 'Campo ❄️: +300 ATK/DEF em Gelo e -200 ATK/DEF em Ar.'
    },
    {
        code: 'f_strato_cyclone',
        name: 'Ciclone Estratosférico',
        type: 'field',
        rarity: 'rare',
        element: 'air',
        effect_type: 'field_elemental',
        effect_value: 300,
        needs_target: null,
        icon: '🌪️',
        image_url: '/img/cards/f_strato_cyclone.jpg',
        description: 'Campo 🌪️: +300 ATK/DEF em Ar e -200 ATK/DEF em Eletricidade.'
    },
    {
        code: 'f_voltaic_storm',
        name: 'Tempestade Voltaica',
        type: 'field',
        rarity: 'rare',
        element: 'electric',
        effect_type: 'field_elemental',
        effect_value: 300,
        needs_target: null,
        icon: '⛈️',
        image_url: '/img/cards/f_voltaic_storm.jpg',
        description: 'Campo ⚡: +300 ATK/DEF em Eletricidade e -200 ATK/DEF em Água.'
    },
    {
        code: 'f_photon_sanctuary',
        name: 'Santuário Fotônico',
        type: 'field',
        rarity: 'rare',
        element: 'light',
        effect_type: 'field_elemental',
        effect_value: 300,
        needs_target: null,
        icon: '🏛️',
        image_url: '/img/cards/f_photon_sanctuary.jpg',
        description: 'Campo ✨: +300 ATK/DEF em Luz e -200 ATK/DEF em Sombra.'
    },
    {
        code: 'f_umbral_domain',
        name: 'Domínio Umbral',
        type: 'field',
        rarity: 'rare',
        element: 'shadow',
        effect_type: 'field_elemental',
        effect_value: 300,
        needs_target: null,
        icon: '🌘',
        image_url: '/img/cards/f_umbral_domain.jpg',
        description: 'Campo 🌑: +300 ATK/DEF em Sombra e -200 ATK/DEF em Luz.'
    },
    {
        code: 'f_titanium_coliseum',
        name: 'Coliseu de Titânio',
        type: 'field',
        rarity: 'rare',
        element: 'neutral',
        effect_type: 'field_elemental',
        effect_value: 200,
        needs_target: null,
        icon: '🏟️',
        image_url: '/img/cards/f_titanium_coliseum.jpg',
        description: 'Campo ⚪: +200 ATK/DEF em monstros Neutros (sem penalidades).'
    },
    {
        code: 's_field_dispeller',
        name: 'Dissipador de Campo',
        type: 'spell',
        rarity: 'common',
        effect_type: 'destroy_field',
        effect_value: 0,
        needs_target: null,
        icon: '🌀',
        description: 'Destrói a Magia de Campo ativa na arena.'
    }
];

export const FIELD_EXPANSION_CODES = [
    'f_volcanic_caldera',
    'f_ocean_abyss',
    'f_cryo_tundra',
    'f_strato_cyclone',
    'f_voltaic_storm',
    'f_photon_sanctuary',
    'f_umbral_domain',
    'f_titanium_coliseum',
    's_field_dispeller'
];

export const SEED_CARD_CODES = SEED_CARDS.map(c => c.code);

// 17 cartas para o deck do NPC Nv. 1 (10 monstros, 4 magias, 1 campo, 2 armadilhas)
const NPC_DECK_RECIPE = [
    { code: 'm_cyber_dragon', qty: 1 },
    { code: 'm_alpha_predator', qty: 1 },
    { code: 'm_plasma_knight', qty: 2 },
    { code: 'm_shadow_blade', qty: 2 },
    { code: 'm_photon_mage', qty: 1 },
    { code: 'm_optic_sentinel', qty: 1 },
    { code: 'm_swift_drone', qty: 1 },
    { code: 'm_titanium_golem', qty: 1 },
    { code: 's_overload', qty: 1 },
    { code: 's_heal_pulse', qty: 1 },
    { code: 's_plasma_bolt', qty: 1 },
    { code: 's_field_dispeller', qty: 1 },
    { code: 'f_volcanic_caldera', qty: 1 },
    { code: 't_static_barrier', qty: 1 },
    { code: 't_gravity_field', qty: 1 }
];

// 20 cartas para o deck do NPC Nv. 2 (10 monstros: 5 Nv.1 + 4 Nv.2 + 1 Nv.3, 5 magias, 1 campo, 4 armadilhas)
const NPC_PRISM_DECK_RECIPE = [
    { code: 'm_aegis_sentinel', qty: 1 },
    { code: 'm_crystal_colossus', qty: 1 },
    { code: 'm_prism_valkyrie', qty: 2 },
    { code: 'm_cyber_dragon', qty: 1 },
    { code: 'm_neon_guardian', qty: 2 },
    { code: 'm_titanium_golem', qty: 1 },
    { code: 'm_optic_sentinel', qty: 1 },
    { code: 'm_photon_mage', qty: 1 },
    { code: 's_nano_repair', qty: 2 },
    { code: 's_short_circuit', qty: 1 },
    { code: 's_overload', qty: 1 },
    { code: 's_field_dispeller', qty: 1 },
    { code: 'f_cryo_tundra', qty: 1 },
    { code: 't_mirror_shield', qty: 1 },
    { code: 't_emp_collapse', qty: 1 },
    { code: 't_counter_shock', qty: 1 },
    { code: 't_gravity_field', qty: 1 }
];

// 20 cartas para o deck do NPC Nv. 3 (11 monstros: 5 Nv.1 + 3 Nv.2 + 3 Nv.3, 5 magias, 1 campo, 3 armadilhas)
const NPC_OMEGA_DECK_RECIPE = [
    { code: 'm_nova_emperor', qty: 1 },
    { code: 'm_omega_dragon', qty: 1 },
    { code: 'm_quantum_titan', qty: 1 },
    { code: 'm_voltaic_specter', qty: 1 },
    { code: 'm_cyber_dragon', qty: 1 },
    { code: 'm_alpha_predator', qty: 1 },
    { code: 'm_plasma_knight', qty: 2 },
    { code: 'm_photon_mage', qty: 1 },
    { code: 'm_titanium_golem', qty: 1 },
    { code: 'm_optic_sentinel', qty: 1 },
    { code: 's_max_overload', qty: 2 },
    { code: 's_short_circuit', qty: 1 },
    { code: 's_solar_flare', qty: 1 },
    { code: 's_field_dispeller', qty: 1 },
    { code: 'f_voltaic_storm', qty: 1 },
    { code: 't_mirror_shield', qty: 1 },
    { code: 't_reflect_pulse', qty: 1 },
    { code: 't_emp_collapse', qty: 1 }
];

export const SEED_NPCS = [
    {
        code: 'npc_virtual_1',
        name: 'Duelista Virtual',
        title: 'Equilibrado • Nv. 1',
        avatar: '🤖',
        starting_lp: 4000,
        level: 1,
        ai_profile: 'balanced',
        deckRecipe: NPC_DECK_RECIPE
    },
    {
        code: 'npc_prism_2',
        name: 'Estrategista Prisma',
        title: 'Controle & Defesa • Nv. 2',
        avatar: '🧙',
        starting_lp: 4000,
        level: 2,
        ai_profile: 'tactical',
        deckRecipe: NPC_PRISM_DECK_RECIPE
    },
    {
        code: 'npc_omega_3',
        name: 'Soberano Ômega',
        title: 'Chefe Agressivo • Nv. 3',
        avatar: '👑',
        starting_lp: 4000,
        level: 3,
        ai_profile: 'aggressive',
        deckRecipe: NPC_OMEGA_DECK_RECIPE
    }
];

export const SEED_NPC = SEED_NPCS[0];

// 24 cartas iniciais no inventário (20 vão direto para o deck inicial + 4 extras para edição)
const STARTER_INVENTORY_RECIPE = [
    { code: 'm_plasma_knight', qty: 3 },
    { code: 'm_shadow_blade', qty: 2 },
    { code: 'm_photon_mage', qty: 2 },
    { code: 'm_optic_sentinel', qty: 2 },
    { code: 'm_swift_drone', qty: 2 },
    { code: 'm_titanium_golem', qty: 2 },
    { code: 'm_neon_guardian', qty: 2 },
    { code: 's_overload', qty: 2 },
    { code: 's_heal_pulse', qty: 2 },
    { code: 's_plasma_bolt', qty: 2 },
    { code: 't_static_barrier', qty: 1 },
    { code: 't_counter_shock', qty: 1 },
    { code: 't_gravity_field', qty: 1 }
];

// 20 cartas selecionadas automaticamente no deck inicial (12 monstros, 4 magias/equip, 1 campo, 3 armadilhas)
const STARTER_DECK_RECIPE = [
    { code: 'm_plasma_knight', qty: 2 },
    { code: 'm_shadow_blade', qty: 2 },
    { code: 'm_photon_mage', qty: 2 },
    { code: 'm_optic_sentinel', qty: 2 },
    { code: 'm_swift_drone', qty: 2 },
    { code: 'm_titanium_golem', qty: 1 },
    { code: 'm_neon_guardian', qty: 1 },
    { code: 's_overload', qty: 2 },
    { code: 's_heal_pulse', qty: 1 },
    { code: 's_plasma_bolt', qty: 1 },
    { code: 'f_titanium_coliseum', qty: 1 },
    { code: 't_static_barrier', qty: 1 },
    { code: 't_counter_shock', qty: 1 },
    { code: 't_gravity_field', qty: 1 }
];

async function getCardMapByCode(tx) {
    const rows = await tx.card.findMany({
        select: { id: true, code: true }
    });
    return new Map(rows.map(row => [row.code, row.id]));
}

export async function seedDatabase(prisma) {
    const existingAdmin = await prisma.user.findUnique({
        where: { username: DEFAULT_ADMIN_CONFIG.username },
        select: { id: true }
    });
    const adminPasswordHash = existingAdmin
        ? null
        : await bcrypt.hash(DEFAULT_ADMIN_CONFIG.password, 10);

    await prisma.$transaction(async (tx) => {
        for (const r of SEED_ROLES) {
            await tx.role.upsert({
                where: { code: r.code },
                create: r,
                update: { name: r.name, description: r.description }
            });
        }

        const existingCards = await tx.card.findMany({
            select: { id: true, code: true, type: true, level: true, effectType: true, imageUrl: true, element: true }
        });
        const existingCardMap = new Map(existingCards.map(row => [row.code, row]));
        const missingCards = [];
        const backfillUpdates = [];

        for (const c of SEED_CARDS) {
            const defaultImageUrl = c.image_url || null;
            const supportsElement = c.type === 'monster' || c.type === 'field';
            const defaultElement = supportsElement ? (c.element || 'neutral') : null;
            const defaultLevel = c.type === 'monster' ? (c.level || 1) : null;
            const existing = existingCardMap.get(c.code);

            if (!existing) {
                missingCards.push({
                    code: c.code,
                    name: c.name,
                    type: c.type,
                    rarity: c.rarity || 'common',
                    level: defaultLevel,
                    atk: c.atk || 0,
                    def: c.def || 0,
                    element: defaultElement,
                    effectType: c.effect_type || null,
                    effectValue: c.effect_value || 0,
                    needsTarget: c.needs_target || null,
                    triggerType: c.trigger_type || null,
                    specialEffect: c.specialEffect ? JSON.stringify(c.specialEffect) : null,
                    icon: c.icon || '✦',
                    imageUrl: defaultImageUrl,
                    description: c.description
                });
                continue;
            }

            const patch = {};
            if (defaultImageUrl && (!existing.imageUrl || !String(existing.imageUrl).trim())) {
                patch.imageUrl = defaultImageUrl;
            }
            if (supportsElement && (existing.element === null || existing.element === undefined)) {
                patch.element = defaultElement;
            }
            if (c.type === 'monster' && (existing.level === null || existing.level === undefined)) {
                patch.level = defaultLevel;
            }
            if (c.type === 'equip' && existing.type === 'spell' && existing.effectType === c.effect_type) {
                patch.type = 'equip';
            }
            if (Object.keys(patch).length > 0) {
                backfillUpdates.push({ id: existing.id, data: patch });
            }
        }

        if (missingCards.length > 0) {
            await tx.card.createMany({ data: missingCards, skipDuplicates: true });
        }
        for (const update of backfillUpdates) {
            await tx.card.update({
                where: { id: update.id },
                data: update.data
            });
        }

        const cardMap = await getCardMapByCode(tx);

        for (const npcCfg of SEED_NPCS) {
            const npcData = {
                name: npcCfg.name,
                title: npcCfg.title,
                avatar: npcCfg.avatar,
                startingLp: npcCfg.starting_lp,
                level: npcCfg.level,
                aiProfile: npcCfg.ai_profile
            };

            const npc = await tx.npc.upsert({
                where: { code: npcCfg.code },
                create: {
                    code: npcCfg.code,
                    ...npcData
                },
                update: npcData
            });

            const existingNpcDeckCount = await tx.npcDeckCard.count({
                where: { npcId: npc.id }
            });

            if (existingNpcDeckCount === 0) {
                const npcDeckItems = npcCfg.deckRecipe
                    .map(item => ({
                        npcId: npc.id,
                        cardId: cardMap.get(item.code),
                        quantity: item.qty
                    }))
                    .filter(item => item.cardId !== undefined);

                if (npcDeckItems.length > 0) {
                    await tx.npcDeckCard.createMany({ data: npcDeckItems });
                }
            } else {
                // Reequilibra de forma idempotente decks de NPCs Nv. 2 e Nv. 3 que ainda não têm monstros Nível 1 suficientes
                if (npcCfg.code === 'npc_prism_2' || npcCfg.code === 'npc_omega_3') {
                    const lvl1Agg = await tx.npcDeckCard.aggregate({
                        where: {
                            npcId: npc.id,
                            card: { type: 'monster', level: 1 }
                        },
                        _sum: { quantity: true }
                    });
                    const lvl1Count = lvl1Agg._sum?.quantity || 0;
                    if (lvl1Count < 4) {
                        const npcDeckItems = npcCfg.deckRecipe
                            .map(item => ({
                                npcId: npc.id,
                                cardId: cardMap.get(item.code),
                                quantity: item.qty
                            }))
                            .filter(item => item.cardId !== undefined);
                        if (npcDeckItems.length > 0) {
                            await tx.npcDeckCard.deleteMany({ where: { npcId: npc.id } });
                            await tx.npcDeckCard.createMany({ data: npcDeckItems });
                        }
                    }
                }

                // Sincroniza de forma idempotente Magia de Campo + Dissipador em NPCs pré-existentes
                const npcHasFieldCard = await tx.npcDeckCard.count({
                    where: {
                        npcId: npc.id,
                        card: { type: 'field' }
                    }
                });
                if (npcHasFieldCard === 0) {
                    const desiredMap = new Map(npcCfg.deckRecipe.map(item => [cardMap.get(item.code), item.qty]));
                    if (npcCfg.code === 'npc_omega_3') {
                        for (const reduceCode of ['s_solar_flare', 't_reflect_pulse']) {
                            const rcId = cardMap.get(reduceCode);
                            if (rcId) {
                                await tx.npcDeckCard.updateMany({
                                    where: { npcId: npc.id, cardId: rcId, quantity: { gte: 2 } },
                                    data: { quantity: desiredMap.get(rcId) || 1 }
                                });
                            }
                        }
                    }
                    for (const item of npcCfg.deckRecipe) {
                        if (!item.code.startsWith('f_') && item.code !== 's_field_dispeller') continue;
                        const cId = cardMap.get(item.code);
                        if (!cId) continue;
                        await tx.npcDeckCard.upsert({
                            where: { npcId_cardId: { npcId: npc.id, cardId: cId } },
                            create: { npcId: npc.id, cardId: cId, quantity: item.qty },
                            update: {}
                        });
                    }
                }
            }
        }

        // Concede 1 cópia das 9 novas cartas (Magias de Campo + Dissipador) aos usuários existentes
        const existingUsers = await tx.user.findMany({ select: { id: true } });
        const expansionRows = [];
        for (const u of existingUsers) {
            for (const expCode of FIELD_EXPANSION_CODES) {
                const expCardId = cardMap.get(expCode);
                if (!expCardId) continue;
                expansionRows.push({ userId: u.id, cardId: expCardId, quantity: 1 });
            }
        }
        if (expansionRows.length > 0) {
            await tx.playerCard.createMany({ data: expansionRows, skipDuplicates: true });
        }

        if (adminPasswordHash) {
            const doubleCheckAdmin = await tx.user.findUnique({
                where: { username: DEFAULT_ADMIN_CONFIG.username },
                select: { id: true }
            });
            if (!doubleCheckAdmin) {
                const createdAdmin = await tx.user.create({
                    data: {
                        username: DEFAULT_ADMIN_CONFIG.username,
                        displayName: DEFAULT_ADMIN_CONFIG.displayName,
                        passwordHash: adminPasswordHash,
                        role: DEFAULT_ADMIN_CONFIG.role,
                        isActive: true,
                        mustChangePassword: false
                    }
                });
                await grantStarterPack(tx, createdAdmin.id);
            }
        }
    }, { maxWait: 10000, timeout: 60000 });
}

export async function grantStarterPack(tx, userId) {
    const cardMap = await getCardMapByCode(tx);
    const [existingOwnedCount, existingDeckCount] = await Promise.all([
        tx.playerCard.count({ where: { userId } }),
        tx.playerDeckCard.count({ where: { userId } })
    ]);

    const starterInventoryRows = STARTER_INVENTORY_RECIPE
        .map(item => {
            const cardId = cardMap.get(item.code);
            return cardId ? { userId, cardId, quantity: item.qty } : null;
        })
        .filter(Boolean);

    if (existingOwnedCount === 0) {
        if (starterInventoryRows.length > 0) {
            await tx.playerCard.createMany({ data: starterInventoryRows, skipDuplicates: true });
        }
    } else {
        for (const row of starterInventoryRows) {
            await tx.playerCard.upsert({
                where: { userId_cardId: { userId, cardId: row.cardId } },
                create: row,
                update: { quantity: { increment: row.quantity } }
            });
        }
    }

    const starterDeckRows = STARTER_DECK_RECIPE
        .map(item => {
            const cardId = cardMap.get(item.code);
            return cardId ? { userId, cardId, quantity: item.qty } : null;
        })
        .filter(Boolean);

    if (existingDeckCount === 0) {
        if (starterDeckRows.length > 0) {
            await tx.playerDeckCard.createMany({ data: starterDeckRows, skipDuplicates: true });
        }
    } else {
        for (const row of starterDeckRows) {
            await tx.playerDeckCard.upsert({
                where: { userId_cardId: { userId, cardId: row.cardId } },
                create: row,
                update: { quantity: row.quantity }
            });
        }
    }

    if (tx.playerDeck && tx.playerDeckEntry) {
        const existingNamedDecks = await tx.playerDeck.count({ where: { userId } });
        if (existingNamedDecks === 0) {
            const primaryDeck = await tx.playerDeck.create({
                data: {
                    userId,
                    name: 'Deck Principal',
                    isActive: true
                }
            });
            if (starterDeckRows.length > 0) {
                await tx.playerDeckEntry.createMany({
                    data: starterDeckRows.map(r => ({
                        deckId: primaryDeck.id,
                        cardId: r.cardId,
                        quantity: r.quantity
                    })),
                    skipDuplicates: true
                });
            }
        }
    }

    const customCards = await tx.card.findMany({
        where: { code: { notIn: SEED_CARD_CODES } },
        select: { id: true }
    });

    const extraCards = [];
    for (const expCode of FIELD_EXPANSION_CODES) {
        const cardId = cardMap.get(expCode);
        if (cardId) extraCards.push({ userId, cardId, quantity: 1 });
    }
    for (const custom of customCards) {
        extraCards.push({ userId, cardId: custom.id, quantity: 1 });
    }
    if (extraCards.length > 0) {
        await tx.playerCard.createMany({ data: extraCards, skipDuplicates: true });
    }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const prisma = createPrismaClient();
    try {
        await seedDatabase(prisma);
        const [cardCount, npcCount] = await Promise.all([
            prisma.card.count(),
            prisma.npc.count()
        ]);
        console.log(`Seed concluido: ${cardCount} cartas e ${npcCount} NPC(s).`);
    } finally {
        await prisma.$disconnect();
    }
}
