import { Router } from 'express';
import { createRequireAuth, requireAdmin } from '../middleware/auth.js';
import { mapCard, sortCards } from '../db/database.js';

export const CARD_LIMITS = {
    minStat: 0,
    maxStat: 5000,
    minEffectValue: 0,
    maxEffectValue: 3000,
    minRewardWeight: 0,
    maxRewardWeight: 1000
};

export const CARD_EFFECT_SPECS = {
    spell: {
        heal_lp: { needsTarget: null, requiresValue: true },
        damage_lp: { needsTarget: null, requiresValue: true },
        destroy_monster: { needsTarget: 'enemy_monster', requiresValue: false },
        destroy_field: { needsTarget: null, requiresValue: false }
    },
    equip: {
        buff_atk: { needsTarget: 'ally_monster', requiresValue: true, minValue: 50, maxValue: 3000 },
        buff_def: { needsTarget: 'ally_monster', requiresValue: true, minValue: 50, maxValue: 3000 },
        extra_attack: { needsTarget: 'ally_monster', requiresValue: true, minValue: 1, maxValue: 2 }
    },
    field: {
        field_elemental: { needsTarget: null, requiresValue: true }
    },
    trap: {
        negate_and_destroy: { triggerType: 'on_opponent_attack', requiresValue: false },
        negate_attack: { triggerType: 'on_opponent_attack', requiresValue: false },
        reflect_damage: { triggerType: 'on_opponent_attack', requiresValue: true },
        debuff_attacker: { triggerType: 'on_opponent_attack', requiresValue: true }
    }
};

export const MONSTER_SPECIAL_EFFECT_SPECS = {
    triggers: {
        on_summon: ['draw_cards', 'heal_lp', 'damage_lp', 'buff_all_allies_atk', 'debuff_strongest_enemy_atk', 'destroy_strongest_enemy'],
        on_destroy: ['draw_cards', 'heal_lp', 'damage_lp', 'buff_all_allies_atk', 'debuff_strongest_enemy_atk', 'destroy_strongest_enemy'],
        on_battle_win: ['draw_cards', 'heal_lp', 'damage_lp', 'buff_all_allies_atk', 'debuff_strongest_enemy_atk', 'destroy_strongest_enemy'],
        passive: ['piercing', 'shield_once']
    },
    actions: {
        draw_cards: { requiresValue: true, min: 1, max: 3 },
        heal_lp: { requiresValue: true, min: 100, max: 2000 },
        damage_lp: { requiresValue: true, min: 100, max: 2000 },
        buff_all_allies_atk: { requiresValue: true, min: 100, max: 1500 },
        debuff_strongest_enemy_atk: { requiresValue: true, min: 100, max: 1500 },
        destroy_strongest_enemy: { requiresValue: false, min: 0, max: 0 },
        piercing: { requiresValue: false, min: 0, max: 0 },
        shield_once: { requiresValue: false, min: 0, max: 0 }
    }
};

const VALID_TYPES = new Set(['monster', 'spell', 'equip', 'field', 'trap']);
const VALID_RARITIES = new Set(['common', 'rare', 'epic']);
const VALID_MONSTER_LEVELS = new Set([1, 2, 3]);
export const VALID_ELEMENTS = new Set(['fire', 'water', 'ice', 'air', 'electric', 'light', 'shadow', 'neutral']);
export const VALID_VFX_PRESETS = new Set([
    'summon_neon',
    'set_stealth',
    'attack_slash',
    'field_surge',
    'fire_slash',
    'water_surge',
    'ice_shatter',
    'air_gust',
    'electric_strike',
    'light_radiance',
    'shadow_eclipse'
]);
const CODE_REGEX = /^[a-z0-9_]{3,40}$/;

function parseCardId(rawId) {
    const id = Number(rawId);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function slugifyCardName(name) {
    return String(name || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 32);
}

async function generateUniqueCardCode(prisma, type, name) {
    const prefixMap = { monster: 'm_', spell: 's_', equip: 'e_', field: 'f_', trap: 't_' };
    const prefix = prefixMap[type] || 'c_';
    const baseSlug = slugifyCardName(name) || 'custom_card';
    const baseCode = (prefix + baseSlug).slice(0, 40);

    let candidate = baseCode;
    let suffix = 2;
    while (await prisma.card.findUnique({ where: { code: candidate }, select: { id: true } })) {
        const tag = '_' + suffix++;
        candidate = baseCode.slice(0, 40 - tag.length) + tag;
    }
    return candidate;
}

function validateVfxPreset(rawPreset) {
    if (rawPreset === undefined || rawPreset === null) return { ok: true, value: null };
    const trimmed = String(rawPreset).trim();
    if (!trimmed) return { ok: true, value: null };
    if (!VALID_VFX_PRESETS.has(trimmed)) {
        return { ok: false, error: 'Preset de VFX inválido. Selecione um preset suportado.' };
    }
    return { ok: true, value: trimmed };
}

function validateImageUrl(rawUrl) {
    if (rawUrl === undefined || rawUrl === null) return { ok: true, value: null };
    const trimmed = String(rawUrl).trim();
    if (!trimmed) return { ok: true, value: null };
    if (trimmed.length > 300) {
        return { ok: false, error: 'A URL da imagem deve ter no máximo 300 caracteres.' };
    }
    const isSafe =
        trimmed.startsWith('https://') ||
        trimmed.startsWith('http://') ||
        (trimmed.startsWith('/') && !trimmed.startsWith('//'));
    if (!isSafe) {
        return { ok: false, error: 'URL da imagem inválida (use http://, https:// ou caminho relativo /).' };
    }
    return { ok: true, value: trimmed };
}

export function validateMonsterSpecialEffect(rawSpecial) {
    if (rawSpecial === undefined || rawSpecial === null || rawSpecial === '') {
        return { ok: true, value: null };
    }

    let parsed = rawSpecial;
    if (typeof rawSpecial === 'string') {
        const trimmed = rawSpecial.trim();
        if (!trimmed) return { ok: true, value: null };
        try {
            parsed = JSON.parse(trimmed);
        } catch {
            return { ok: false, error: 'Formato inválido para o efeito especial.' };
        }
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false, error: 'Efeito especial inválido.' };
    }

    const trigger = String(parsed.trigger || '').trim();
    if (!trigger) {
        return { ok: true, value: null };
    }

    const allowedActions = MONSTER_SPECIAL_EFFECT_SPECS.triggers[trigger];
    if (!allowedActions) {
        return { ok: false, error: 'Gatilho de efeito especial inválido.' };
    }

    const action = String(parsed.action || '').trim();
    if (!allowedActions.includes(action)) {
        return { ok: false, error: 'Ação de efeito especial não suportada para este gatilho.' };
    }

    const actionSpec = MONSTER_SPECIAL_EFFECT_SPECS.actions[action];
    let value = 0;
    if (actionSpec.requiresValue) {
        const num = Number(parsed.value);
        if (!Number.isInteger(num) || num < actionSpec.min || num > actionSpec.max) {
            return {
                ok: false,
                error: `O valor do efeito especial deve ser um inteiro entre ${actionSpec.min} e ${actionSpec.max}.`
            };
        }
        value = num;
    }

    return { ok: true, value: JSON.stringify({ trigger, action, value }) };
}

export function validateCardPayload(body) {
    const name = String(body?.name || '').trim();
    if (name.length < 2 || name.length > 40) {
        return { ok: false, error: 'O nome da carta deve ter entre 2 e 40 caracteres.' };
    }

    const type = String(body?.type || '').trim();
    if (!VALID_TYPES.has(type)) {
        return { ok: false, error: 'Tipo inválido. Escolha Monstro, Magia, Magia de Campo ou Armadilha.' };
    }

    const rarity = String(body?.rarity || 'common').trim();
    if (!VALID_RARITIES.has(rarity)) {
        return { ok: false, error: 'Raridade inválida (Comum, Rara ou Épica).' };
    }

    const icon = String(body?.icon || '✦').trim() || '✦';
    if (icon.length > 8) {
        return { ok: false, error: 'O ícone deve ter no máximo 8 caracteres.' };
    }

    const description = String(body?.description ?? body?.desc ?? '').trim();
    if (description.length < 2 || description.length > 180) {
        return { ok: false, error: 'A descrição deve ter entre 2 e 180 caracteres.' };
    }

    const imgCheck = validateImageUrl(body?.imageUrl);
    if (!imgCheck.ok) return imgCheck;

    const vfxCheck = validateVfxPreset(body?.vfxPreset);
    if (!vfxCheck.ok) return vfxCheck;

    const rewardEnabled = body?.rewardEnabled === undefined ? true : Boolean(body.rewardEnabled);
    const rawRewardWeight = body?.rewardWeight;
    let rewardWeight = 100;
    if (rawRewardWeight !== undefined && rawRewardWeight !== null && rawRewardWeight !== '') {
        rewardWeight = Number(rawRewardWeight);
        if (
            !Number.isInteger(rewardWeight) ||
            rewardWeight < CARD_LIMITS.minRewardWeight ||
            rewardWeight > CARD_LIMITS.maxRewardWeight
        ) {
            return {
                ok: false,
                error: `O peso de drop PvE deve ser um inteiro entre ${CARD_LIMITS.minRewardWeight} e ${CARD_LIMITS.maxRewardWeight}.`
            };
        }
    }

    let code = null;
    if (body?.code !== undefined && body?.code !== null && String(body.code).trim() !== '') {
        code = String(body.code).trim().toLowerCase();
        if (!CODE_REGEX.test(code)) {
            return {
                ok: false,
                error: 'O código deve ter de 3 a 40 caracteres (apenas letras minúsculas, números ou _).'
            };
        }
    }

    const data = {
        name,
        type,
        rarity,
        level: null,
        atk: 0,
        def: 0,
        element: null,
        effectType: null,
        effectValue: 0,
        needsTarget: null,
        triggerType: null,
        specialEffect: null,
        vfxPreset: vfxCheck.value,
        icon,
        imageUrl: imgCheck.value,
        description,
        rewardEnabled,
        rewardWeight
    };

    if (type === 'monster') {
        const atk = Number(body?.atk);
        const def = Number(body?.def);
        if (
            !Number.isInteger(atk) ||
            !Number.isInteger(def) ||
            atk < CARD_LIMITS.minStat ||
            atk > CARD_LIMITS.maxStat ||
            def < CARD_LIMITS.minStat ||
            def > CARD_LIMITS.maxStat
        ) {
            return {
                ok: false,
                error: `ATK e DEF devem ser inteiros entre ${CARD_LIMITS.minStat} e ${CARD_LIMITS.maxStat}.`
            };
        }
        data.atk = atk;
        data.def = def;

        const rawLevel =
            body?.level === undefined || body?.level === null || String(body.level).trim() === ''
                ? 1
                : Number(body.level);
        if (!Number.isInteger(rawLevel) || !VALID_MONSTER_LEVELS.has(rawLevel)) {
            return { ok: false, error: 'Nível inválido para Monstro (use 1, 2 ou 3).' };
        }
        data.level = rawLevel;

        const rawElement =
            body?.element === undefined || body?.element === null || String(body.element).trim() === ''
                ? 'neutral'
                : String(body.element).trim().toLowerCase();
        if (!VALID_ELEMENTS.has(rawElement)) {
            return { ok: false, error: 'Elemento inválido para Monstro.' };
        }
        data.element = rawElement;

        const specialCheck = validateMonsterSpecialEffect(body?.specialEffect);
        if (!specialCheck.ok) return specialCheck;
        data.specialEffect = specialCheck.value;
    } else if (type === 'field') {
        const hasLevelPayload =
            body?.level !== undefined &&
            body?.level !== null &&
            String(body.level).trim() !== '';
        if (hasLevelPayload) {
            return {
                ok: false,
                error: 'Nível está disponível apenas para cartas do tipo Monstro.'
            };
        }

        const rawElement =
            body?.element === undefined || body?.element === null || String(body.element).trim() === ''
                ? 'neutral'
                : String(body.element).trim().toLowerCase();
        if (!VALID_ELEMENTS.has(rawElement)) {
            return { ok: false, error: 'Elemento inválido para Magia de Campo.' };
        }
        data.element = rawElement;

        const hasSpecialPayload =
            body?.specialEffect !== undefined &&
            body?.specialEffect !== null &&
            body?.specialEffect !== '' &&
            !(typeof body.specialEffect === 'object' && !body.specialEffect.trigger);
        if (hasSpecialPayload) {
            return {
                ok: false,
                error: 'Efeitos especiais estão disponíveis apenas para cartas do tipo Monstro.'
            };
        }

        const effectType = String(body?.effectType || 'field_elemental').trim() || 'field_elemental';
        if (!CARD_EFFECT_SPECS.field[effectType]) {
            return { ok: false, error: 'Selecione um efeito suportado para Magia de Campo.' };
        }
        data.effectType = effectType;
        data.needsTarget = null;
        data.triggerType = null;

        const rawVal = body?.effectValue ?? body?.value;
        const effectValue =
            rawVal === undefined || rawVal === null || rawVal === ''
                ? (rawElement === 'neutral' ? 200 : 300)
                : Number(rawVal);
        if (!Number.isInteger(effectValue) || effectValue < 50 || effectValue > 1500) {
            return {
                ok: false,
                error: 'O bônus da Magia de Campo deve ser um inteiro entre 50 e 1500.'
            };
        }
        data.effectValue = effectValue;
    } else {
        const hasLevelPayload =
            body?.level !== undefined &&
            body?.level !== null &&
            String(body.level).trim() !== '';
        if (hasLevelPayload) {
            return {
                ok: false,
                error: 'Nível está disponível apenas para cartas do tipo Monstro.'
            };
        }

        const hasElementPayload =
            body?.element !== undefined &&
            body?.element !== null &&
            String(body.element).trim() !== '';
        if (hasElementPayload) {
            return {
                ok: false,
                error: 'Elementos estão disponíveis apenas para Monstros e Magias de Campo.'
            };
        }

        const hasSpecialPayload =
            body?.specialEffect !== undefined &&
            body?.specialEffect !== null &&
            body?.specialEffect !== '' &&
            !(typeof body.specialEffect === 'object' && !body.specialEffect.trigger);
        if (hasSpecialPayload) {
            return {
                ok: false,
                error: 'Efeitos especiais estão disponíveis apenas para cartas do tipo Monstro.'
            };
        }

        const effectType = String(body?.effectType || '').trim();
        const spec = CARD_EFFECT_SPECS[type][effectType];
        if (!spec) {
            return { ok: false, error: 'Selecione um efeito suportado para este tipo de carta.' };
        }

        data.effectType = effectType;
        data.needsTarget = spec.needsTarget || null;
        data.triggerType = spec.triggerType || null;

        if (spec.requiresValue) {
            const rawVal = body?.effectValue ?? body?.value;
            const effectValue = Number(rawVal);
            const minVal = Number.isInteger(spec.minValue) ? spec.minValue : 1;
            const maxVal = Number.isInteger(spec.maxValue) ? spec.maxValue : CARD_LIMITS.maxEffectValue;
            if (
                !Number.isInteger(effectValue) ||
                effectValue < minVal ||
                effectValue > maxVal
            ) {
                return {
                    ok: false,
                    error: `O valor do efeito deve ser um inteiro entre ${minVal} e ${maxVal}.`
                };
            }
            data.effectValue = effectValue;
        }
    }

    return { ok: true, code, data };
}

function attachUsage(cardRow) {
    const mapped = mapCard(cardRow);
    if (!cardRow.npcDeckCards && !cardRow._count) {
        return mapped;
    }

    const npcNames = (cardRow.npcDeckCards || []).map(
        entry => `${entry.npc.name} (Nv. ${entry.npc.level})`
    );
    mapped.usage = {
        npcNames,
        playerOwnersCount: cardRow._count?.playerCards ?? 0,
        playerDecksCount: cardRow._count?.playerDeckCards ?? 0
    };
    return mapped;
}

const USAGE_INCLUDE = {
    npcDeckCards: {
        include: {
            npc: {
                select: { name: true, level: true }
            }
        }
    },
    _count: {
        select: {
            playerCards: true,
            playerDeckCards: true
        }
    }
};

export function createCardsRouter(prisma) {
    const router = Router();
    const requireAuth = createRequireAuth(prisma);

    router.get('/cards', async (req, res) => {
        const includeUsage = req.query.includeUsage === '1';
        const rows = await prisma.card.findMany({
            include: includeUsage ? USAGE_INCLUDE : undefined
        });
        rows.sort(sortCards);
        return res.json({ cards: rows.map(attachUsage) });
    });

    router.get('/cards/:id', async (req, res) => {
        const cardId = parseCardId(req.params.id);
        if (!cardId) {
            return res.status(400).json({ error: 'ID de carta inválido.' });
        }

        const row = await prisma.card.findUnique({
            where: { id: cardId },
            include: USAGE_INCLUDE
        });
        if (!row) {
            return res.status(404).json({ error: 'Carta não encontrada.' });
        }

        return res.json({ card: attachUsage(row) });
    });

    router.post('/cards', requireAuth, requireAdmin, async (req, res) => {
        const check = validateCardPayload(req.body);
        if (!check.ok) {
            return res.status(400).json({ error: check.error });
        }

        const grantToAllUsers = req.body?.grantToAllUsers !== false;
        const code = check.code || await generateUniqueCardCode(prisma, check.data.type, check.data.name);

        try {
            const result = await prisma.$transaction(async (tx) => {
                const created = await tx.card.create({
                    data: {
                        code,
                        ...check.data
                    }
                });

                let grantedUsersCount = 0;
                if (grantToAllUsers) {
                    const users = await tx.user.findMany({
                        select: { id: true }
                    });
                    grantedUsersCount = users.length;
                    if (users.length > 0) {
                        await tx.playerCard.createMany({
                            data: users.map(u => ({
                                userId: u.id,
                                cardId: created.id,
                                quantity: 1
                            }))
                        });
                    }
                }

                const createdWithUsage = await tx.card.findUnique({
                    where: { id: created.id },
                    include: USAGE_INCLUDE
                });

                return {
                    card: createdWithUsage,
                    grantedUsersCount
                };
            });

            return res.status(201).json({
                card: attachUsage(result.card),
                grantedQuantity: grantToAllUsers ? 1 : 0,
                grantedUsersCount: result.grantedUsersCount
            });
        } catch (err) {
            if (err?.code === 'P2002') {
                return res.status(409).json({ error: 'Já existe uma carta com este código.' });
            }
            throw err;
        }
    });

    router.put('/cards/:id', requireAuth, requireAdmin, async (req, res) => {
        const cardId = parseCardId(req.params.id);
        if (!cardId) {
            return res.status(400).json({ error: 'ID de carta inválido.' });
        }

        const existing = await prisma.card.findUnique({
            where: { id: cardId },
            select: { id: true, code: true }
        });
        if (!existing) {
            return res.status(404).json({ error: 'Carta não encontrada.' });
        }

        const check = validateCardPayload(req.body);
        if (!check.ok) {
            return res.status(400).json({ error: check.error });
        }

        try {
            const updated = await prisma.card.update({
                where: { id: cardId },
                data: {
                    code: check.code || existing.code,
                    ...check.data
                },
                include: USAGE_INCLUDE
            });
            return res.json({ card: attachUsage(updated) });
        } catch (err) {
            if (err?.code === 'P2002') {
                return res.status(409).json({ error: 'Já existe outra carta com este código.' });
            }
            throw err;
        }
    });

    router.delete('/cards/:id', requireAuth, requireAdmin, async (req, res) => {
        const cardId = parseCardId(req.params.id);
        if (!cardId) {
            return res.status(400).json({ error: 'ID de carta inválido.' });
        }

        const existing = await prisma.card.findUnique({
            where: { id: cardId },
            select: { id: true, name: true }
        });
        if (!existing) {
            return res.status(404).json({ error: 'Carta não encontrada.' });
        }

        const npcUsages = await prisma.npcDeckCard.findMany({
            where: { cardId },
            include: {
                npc: {
                    select: { name: true, level: true }
                }
            }
        });

        if (npcUsages.length > 0) {
            const list = npcUsages.map(u => `${u.npc.name} (Nv. ${u.npc.level})`).join(', ');
            return res.status(409).json({
                error: `Não é possível excluir "${existing.name}" porque está em uso no deck de: ${list}.`
            });
        }

        await prisma.card.delete({ where: { id: cardId } });
        return res.json({ deletedId: cardId });
    });

    return router;
}
