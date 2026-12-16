import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PRISMA_DIR = path.resolve(__dirname, '../../prisma');

const TYPE_ORDER = {
    monster: 1,
    spell: 2,
    trap: 3
};

function ensureSqliteDirectory(url) {
    if (!url || !url.startsWith('file:')) return;
    const rawPath = url.slice(5).split('?')[0];
    if (!rawPath || rawPath === ':memory:') return;
    const resolved = path.isAbsolute(rawPath)
        ? rawPath
        : path.resolve(PRISMA_DIR, rawPath);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
}

export function createPrismaClient(databaseUrl) {
    if (databaseUrl) {
        if (databaseUrl === ':memory:') {
            return new PrismaClient({
                datasources: { db: { url: 'file::memory:?cache=shared' } }
            });
        }
        const normalizedUrl = databaseUrl.startsWith('file:')
            ? databaseUrl
            : `file:${path.resolve(databaseUrl)}`;
        ensureSqliteDirectory(normalizedUrl);
        return new PrismaClient({
            datasources: { db: { url: normalizedUrl } }
        });
    }

    if (!process.env.DATABASE_URL) {
        const fallbackUrl = `file:${path.resolve('./data/card_duel.db')}`;
        ensureSqliteDirectory(fallbackUrl);
        return new PrismaClient({
            datasources: { db: { url: fallbackUrl } }
        });
    }

    ensureSqliteDirectory(process.env.DATABASE_URL);
    return new PrismaClient();
}

export function sanitizeUser(user) {
    if (!user) return null;
    return {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        wins: user.wins,
        losses: user.losses,
        createdAt: user.createdAt
    };
}

export function mapCard(card) {
    if (!card) return null;
    return {
        id: card.id,
        code: card.code,
        name: card.name,
        type: card.type,
        rarity: card.rarity,
        atk: card.atk,
        def: card.def,
        effectType: card.effectType,
        value: card.effectValue,
        needsTarget: card.needsTarget,
        trigger: card.triggerType,
        icon: card.icon,
        imageUrl: card.imageUrl,
        desc: card.description
    };
}

export const mapCardRow = mapCard;

export function sortCards(a, b) {
    const typeDiff = (TYPE_ORDER[a.type] ?? 3) - (TYPE_ORDER[b.type] ?? 3);
    if (typeDiff !== 0) return typeDiff;
    if (b.atk !== a.atk) return b.atk - a.atk;
    return a.name.localeCompare(b.name);
}
