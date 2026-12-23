import { PrismaClient } from '@prisma/client';

const TYPE_ORDER = {
    monster: 1,
    spell: 2,
    equip: 3,
    field: 4,
    trap: 5
};

function validatePostgresUrl(url) {
    const value = typeof url === 'string' ? url.trim() : '';
    if (!value) {
        throw new Error('DATABASE_URL não configurada. Defina uma URL PostgreSQL (postgresql://...).');
    }
    if (!value.startsWith('postgresql://') && !value.startsWith('postgres://')) {
        throw new Error('DATABASE_URL inválida para PostgreSQL. Use o formato postgresql://usuario:senha@host:5432/banco.');
    }
    return value;
}

export function createPrismaClient(databaseUrl) {
    if (databaseUrl !== undefined) {
        const normalizedUrl = validatePostgresUrl(databaseUrl);
        return new PrismaClient({
            datasources: { db: { url: normalizedUrl } }
        });
    }

    validatePostgresUrl(process.env.DATABASE_URL);
    return new PrismaClient();
}

export function sanitizeUser(user) {
    if (!user) return null;
    return {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        role: user.role || 'player',
        isActive: user.isActive !== false,
        mustChangePassword: Boolean(user.mustChangePassword),
        wins: user.wins,
        losses: user.losses,
        createdAt: user.createdAt
    };
}

export function parseSpecialEffect(raw) {
    if (!raw) return null;
    let parsed = raw;
    if (typeof raw === 'string') {
        try {
            parsed = JSON.parse(raw);
        } catch {
            return null;
        }
    }
    if (!parsed || typeof parsed !== 'object') return null;
    const trigger = typeof parsed.trigger === 'string' ? parsed.trigger.trim() : '';
    const action = typeof parsed.action === 'string' ? parsed.action.trim() : '';
    if (!trigger || !action) return null;
    return {
        trigger,
        action,
        value: Number.isFinite(Number(parsed.value)) ? Number(parsed.value) : 0
    };
}

function normalizeMonsterLevel(rawLevel) {
    const num = Number(rawLevel);
    if (num === 2 || num === 3) return num;
    return 1;
}

export function mapCard(card) {
    if (!card) return null;
    return {
        id: card.id,
        code: card.code,
        name: card.name,
        type: card.type,
        rarity: card.rarity,
        level: card.type === 'monster' ? normalizeMonsterLevel(card.level) : null,
        atk: card.atk,
        def: card.def,
        element: (card.type === 'monster' || card.type === 'field') ? (card.element || 'neutral') : null,
        effectType: card.effectType,
        value: card.effectValue,
        needsTarget: card.needsTarget,
        trigger: card.triggerType,
        specialEffect: parseSpecialEffect(card.specialEffect),
        vfxPreset: card.vfxPreset || null,
        icon: card.icon,
        imageUrl: card.imageUrl,
        desc: card.description,
        rewardEnabled: card.rewardEnabled !== false,
        rewardWeight: Number.isFinite(Number(card.rewardWeight)) ? Number(card.rewardWeight) : 100
    };
}

export const mapCardRow = mapCard;

export function sortCards(a, b) {
    const typeDiff = (TYPE_ORDER[a.type] ?? 5) - (TYPE_ORDER[b.type] ?? 5);
    if (typeDiff !== 0) return typeDiff;
    if (b.atk !== a.atk) return b.atk - a.atk;
    return a.name.localeCompare(b.name);
}
