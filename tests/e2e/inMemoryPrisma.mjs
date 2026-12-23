import { SEED_CARDS, SEED_NPCS } from '../../src/db/seed.js';

export function createInMemoryPrisma() {
    let nextUserId = 1;
    let nextDuelId = 1;
    let nextCardId = 1;
    let nextNpcId = 1;
    let nextDeckId = 1;
    let nextPackId = 1;

    const users = [];
    const cards = SEED_CARDS.map(c => ({
        id: nextCardId++,
        code: c.code,
        name: c.name,
        type: c.type,
        rarity: c.rarity || 'common',
        level: c.type === 'monster' ? (c.level || 1) : null,
        atk: c.atk || 0,
        def: c.def || 0,
        element: (c.type === 'monster' || c.type === 'field') ? (c.element || 'neutral') : null,
        effectType: c.effect_type || null,
        effectValue: c.effect_value || 0,
        needsTarget: c.needs_target || null,
        triggerType: c.trigger_type || null,
        specialEffect: c.specialEffect ? JSON.stringify(c.specialEffect) : null,
        vfxPreset: c.vfxPreset || null,
        icon: c.icon || '✦',
        imageUrl: c.image_url || null,
        description: c.description,
        rewardEnabled: true,
        rewardWeight: 100
    }));
    const cardById = new Map(cards.map(c => [c.id, c]));
    const cardByCode = new Map(cards.map(c => [c.code, c]));

    const npcs = SEED_NPCS.map(n => ({
        id: nextNpcId++,
        code: n.code,
        name: n.name,
        title: n.title,
        avatar: n.avatar,
        startingLp: n.starting_lp ?? 4000,
        level: n.level ?? 1,
        aiProfile: n.ai_profile || 'balanced'
    }));
    const npcById = new Map(npcs.map(n => [n.id, n]));

    const npcDeckCards = [];
    for (let i = 0; i < SEED_NPCS.length; i++) {
        const seedNpc = SEED_NPCS[i];
        const npcId = npcs[i].id;
        for (const item of seedNpc.deckRecipe || []) {
            const card = cardByCode.get(item.code);
            if (!card) continue;
            npcDeckCards.push({ npcId, cardId: card.id, quantity: item.qty });
        }
    }

    const playerCards = [];
    const playerDeckCards = [];
    const playerDecks = [];
    const playerDeckEntries = [];
    const cardPacks = [];
    const cardPackItems = [];
    const playerPacks = [];
    const duelHistories = [];

    function pickFields(obj, select) {
        if (!select) return { ...obj };
        const out = {};
        for (const [key, val] of Object.entries(select)) {
            if (val === true) out[key] = obj[key];
        }
        return out;
    }

    function applyNumericUpdate(current, val) {
        if (val && typeof val === 'object' && typeof val.increment === 'number') {
            return (current || 0) + val.increment;
        }
        return val;
    }

    function hydrateCard(cardId) {
        const c = cardById.get(cardId);
        return c ? { ...c } : null;
    }

    function hydratePack(pack, include) {
        const out = { ...pack };
        if (include?.items) {
            out.items = cardPackItems
                .filter(item => item.packId === pack.id)
                .map(item => ({
                    ...item,
                    ...(include.items.include?.card ? { card: hydrateCard(item.cardId) } : {})
                }));
        }
        return out;
    }

    function hydrateDeck(deck, include) {
        const out = { ...deck };
        if (include?.entries) {
            out.entries = playerDeckEntries
                .filter(e => e.deckId === deck.id)
                .map(e => ({
                    ...e,
                    ...(include.entries.include?.card ? { card: hydrateCard(e.cardId) } : {})
                }));
        }
        return out;
    }

    const prisma = {
        user: {
            async findUnique({ where, select }) {
                const row = users.find(u =>
                    (where.id !== undefined && u.id === where.id) ||
                    (where.username !== undefined && u.username === where.username)
                );
                return row ? pickFields(row, select) : null;
            },
            async findMany({ where, select } = {}) {
                return users
                    .filter(u => where?.isActive === undefined || u.isActive === where.isActive)
                    .map(u => pickFields(u, select));
            },
            async create({ data }) {
                const row = {
                    id: nextUserId++,
                    username: data.username,
                    displayName: data.displayName,
                    passwordHash: data.passwordHash,
                    role: data.role || 'player',
                    isActive: data.isActive !== false,
                    mustChangePassword: Boolean(data.mustChangePassword),
                    tokenVersion: data.tokenVersion ?? 0,
                    wins: data.wins ?? 0,
                    losses: data.losses ?? 0,
                    createdAt: new Date()
                };
                users.push(row);
                return { ...row };
            },
            async update({ where, data }) {
                const row = users.find(u => u.id === where.id);
                if (!row) throw new Error('User not found');
                for (const [k, v] of Object.entries(data)) {
                    row[k] = applyNumericUpdate(row[k], v);
                }
                return { ...row };
            }
        },

        card: {
            async findMany({ where, select, include } = {}) {
                let rows = cards;
                if (where?.code?.notIn) {
                    const excluded = new Set(where.code.notIn);
                    rows = rows.filter(c => !excluded.has(c.code));
                }
                if (where?.id?.in) {
                    const allowed = new Set(where.id.in);
                    rows = rows.filter(c => allowed.has(c.id));
                }
                return rows.map(c => {
                    const out = pickFields(c, select);
                    if (include?.playerCards) {
                        const targetUserId = include.playerCards.where?.userId;
                        out.playerCards = playerCards
                            .filter(pc => pc.cardId === c.id && (targetUserId === undefined || pc.userId === targetUserId))
                            .map(pc => pickFields(pc, include.playerCards.select));
                    }
                    if (include?.npcDeckCards) {
                        out.npcDeckCards = npcDeckCards
                            .filter(dc => dc.cardId === c.id)
                            .map(dc => ({
                                ...dc,
                                npc: { ...npcById.get(dc.npcId) }
                            }));
                    }
                    if (include?._count) {
                        out._count = {
                            playerCards: playerCards.filter(pc => pc.cardId === c.id).length,
                            playerDeckCards: playerDeckCards.filter(dc => dc.cardId === c.id).length
                        };
                    }
                    return out;
                });
            },
            async findUnique({ where, select, include }) {
                const row = cards.find(c =>
                    (where.id !== undefined && c.id === where.id) ||
                    (where.code !== undefined && c.code === where.code)
                );
                if (!row) return null;
                const out = pickFields(row, select);
                if (include?.npcDeckCards) {
                    out.npcDeckCards = npcDeckCards
                        .filter(dc => dc.cardId === row.id)
                        .map(dc => ({
                            ...dc,
                            npc: { ...npcById.get(dc.npcId) }
                        }));
                }
                if (include?._count) {
                    out._count = {
                        playerCards: playerCards.filter(pc => pc.cardId === row.id).length,
                        playerDeckCards: playerDeckCards.filter(dc => dc.cardId === row.id).length
                    };
                }
                return out;
            },
            async create({ data }) {
                const row = {
                    id: nextCardId++,
                    rewardEnabled: true,
                    rewardWeight: 100,
                    ...data
                };
                cards.push(row);
                cardById.set(row.id, row);
                cardByCode.set(row.code, row);
                return { ...row };
            },
            async update({ where, data, include }) {
                const row = cardById.get(where.id);
                if (!row) throw new Error('Card not found');
                const oldCode = row.code;
                Object.assign(row, data);
                if (oldCode !== row.code) {
                    cardByCode.delete(oldCode);
                    cardByCode.set(row.code, row);
                }
                const out = { ...row };
                if (include?.npcDeckCards) {
                    out.npcDeckCards = npcDeckCards
                        .filter(dc => dc.cardId === row.id)
                        .map(dc => ({
                            ...dc,
                            npc: { ...npcById.get(dc.npcId) }
                        }));
                }
                if (include?._count) {
                    out._count = {
                        playerCards: playerCards.filter(pc => pc.cardId === row.id).length,
                        playerDeckCards: playerDeckCards.filter(dc => dc.cardId === row.id).length
                    };
                }
                return out;
            },
            async delete({ where }) {
                const idx = cards.findIndex(c => c.id === where.id);
                if (idx >= 0) {
                    const [removed] = cards.splice(idx, 1);
                    cardById.delete(removed.id);
                    cardByCode.delete(removed.code);
                    return removed;
                }
                return null;
            },
            async count() {
                return cards.length;
            }
        },

        playerCard: {
            async findMany({ where, select, include } = {}) {
                const rows = playerCards.filter(pc => {
                    if (where?.userId !== undefined && pc.userId !== where.userId) return false;
                    if (where?.quantity?.gt !== undefined && !(pc.quantity > where.quantity.gt)) return false;
                    return true;
                });
                return rows.map(pc => {
                    const out = pickFields(pc, select);
                    if (include?.card) out.card = hydrateCard(pc.cardId);
                    return out;
                });
            },
            async count({ where } = {}) {
                return playerCards.filter(pc => where?.userId === undefined || pc.userId === where.userId).length;
            },
            async createMany({ data, skipDuplicates }) {
                let count = 0;
                for (const item of data) {
                    const exists = playerCards.find(pc => pc.userId === item.userId && pc.cardId === item.cardId);
                    if (exists) {
                        if (skipDuplicates) continue;
                        throw new Error('Duplicate playerCard');
                    }
                    playerCards.push({ userId: item.userId, cardId: item.cardId, quantity: item.quantity });
                    count++;
                }
                return { count };
            },
            async upsert({ where, create, update }) {
                const { userId, cardId } = where.userId_cardId;
                let row = playerCards.find(pc => pc.userId === userId && pc.cardId === cardId);
                if (row) {
                    row.quantity = applyNumericUpdate(row.quantity, update.quantity);
                } else {
                    row = { userId, cardId, quantity: create.quantity };
                    playerCards.push(row);
                }
                return { ...row };
            }
        },

        playerDeckCard: {
            async findMany({ where, include } = {}) {
                return playerDeckCards
                    .filter(dc => where?.userId === undefined || dc.userId === where.userId)
                    .map(dc => {
                        const out = { ...dc };
                        if (include?.card) out.card = hydrateCard(dc.cardId);
                        return out;
                    });
            },
            async count({ where } = {}) {
                return playerDeckCards.filter(dc => where?.userId === undefined || dc.userId === where.userId).length;
            },
            async deleteMany({ where }) {
                let count = 0;
                for (let i = playerDeckCards.length - 1; i >= 0; i--) {
                    if (where?.userId === undefined || playerDeckCards[i].userId === where.userId) {
                        playerDeckCards.splice(i, 1);
                        count++;
                    }
                }
                return { count };
            },
            async createMany({ data, skipDuplicates }) {
                let count = 0;
                for (const item of data) {
                    const exists = playerDeckCards.find(dc => dc.userId === item.userId && dc.cardId === item.cardId);
                    if (exists) {
                        if (skipDuplicates) continue;
                        throw new Error('Duplicate playerDeckCard');
                    }
                    playerDeckCards.push({ userId: item.userId, cardId: item.cardId, quantity: item.quantity });
                    count++;
                }
                return { count };
            },
            async upsert({ where, create, update }) {
                const { userId, cardId } = where.userId_cardId;
                let row = playerDeckCards.find(dc => dc.userId === userId && dc.cardId === cardId);
                if (row) {
                    row.quantity = applyNumericUpdate(row.quantity, update.quantity);
                } else {
                    row = { userId, cardId, quantity: create.quantity };
                    playerDeckCards.push(row);
                }
                return { ...row };
            }
        },

        playerDeck: {
            async findMany({ where, include } = {}) {
                return playerDecks
                    .filter(d => where?.userId === undefined || d.userId === where.userId)
                    .sort((a, b) => a.id - b.id)
                    .map(d => hydrateDeck(d, include));
            },
            async findUnique({ where, select, include }) {
                const row = playerDecks.find(d => d.id === where.id);
                if (!row) return null;
                if (select) return pickFields(row, select);
                return hydrateDeck(row, include);
            },
            async count({ where } = {}) {
                return playerDecks.filter(d => where?.userId === undefined || d.userId === where.userId).length;
            },
            async create({ data }) {
                const row = {
                    id: nextDeckId++,
                    userId: data.userId,
                    name: data.name,
                    isActive: Boolean(data.isActive),
                    createdAt: new Date(),
                    updatedAt: new Date()
                };
                playerDecks.push(row);
                return { ...row };
            },
            async update({ where, data }) {
                const row = playerDecks.find(d => d.id === where.id);
                if (!row) throw new Error('PlayerDeck not found');
                Object.assign(row, data, { updatedAt: new Date() });
                return { ...row };
            },
            async updateMany({ where, data }) {
                let count = 0;
                for (const row of playerDecks) {
                    if (where?.userId !== undefined && row.userId !== where.userId) continue;
                    if (where?.isActive !== undefined && row.isActive !== where.isActive) continue;
                    Object.assign(row, data, { updatedAt: new Date() });
                    count++;
                }
                return { count };
            },
            async delete({ where }) {
                const idx = playerDecks.findIndex(d => d.id === where.id);
                if (idx >= 0) {
                    const [removed] = playerDecks.splice(idx, 1);
                    for (let i = playerDeckEntries.length - 1; i >= 0; i--) {
                        if (playerDeckEntries[i].deckId === removed.id) playerDeckEntries.splice(i, 1);
                    }
                    return removed;
                }
                return null;
            }
        },

        playerDeckEntry: {
            async deleteMany({ where }) {
                let count = 0;
                for (let i = playerDeckEntries.length - 1; i >= 0; i--) {
                    if (where?.deckId === undefined || playerDeckEntries[i].deckId === where.deckId) {
                        playerDeckEntries.splice(i, 1);
                        count++;
                    }
                }
                return { count };
            },
            async createMany({ data, skipDuplicates }) {
                let count = 0;
                for (const item of data) {
                    const exists = playerDeckEntries.find(e => e.deckId === item.deckId && e.cardId === item.cardId);
                    if (exists) {
                        if (skipDuplicates) continue;
                        throw new Error('Duplicate playerDeckEntry');
                    }
                    playerDeckEntries.push({ deckId: item.deckId, cardId: item.cardId, quantity: item.quantity });
                    count++;
                }
                return { count };
            }
        },

        cardPack: {
            async findMany({ include } = {}) {
                return [...cardPacks]
                    .sort((a, b) => b.id - a.id)
                    .map(p => hydratePack(p, include));
            },
            async findUnique({ where, select, include }) {
                const row = cardPacks.find(p =>
                    (where.id !== undefined && p.id === where.id) ||
                    (where.code !== undefined && p.code === where.code)
                );
                if (!row) return null;
                if (select) return pickFields(row, select);
                return hydratePack(row, include);
            },
            async create({ data }) {
                const row = {
                    id: nextPackId++,
                    ...data,
                    createdAt: new Date(),
                    updatedAt: new Date()
                };
                cardPacks.push(row);
                return { ...row };
            },
            async update({ where, data }) {
                const row = cardPacks.find(p => p.id === where.id);
                if (!row) throw new Error('CardPack not found');
                Object.assign(row, data, { updatedAt: new Date() });
                return { ...row };
            },
            async delete({ where }) {
                const idx = cardPacks.findIndex(p => p.id === where.id);
                if (idx >= 0) {
                    const [removed] = cardPacks.splice(idx, 1);
                    for (let i = cardPackItems.length - 1; i >= 0; i--) {
                        if (cardPackItems[i].packId === removed.id) cardPackItems.splice(i, 1);
                    }
                    for (let i = playerPacks.length - 1; i >= 0; i--) {
                        if (playerPacks[i].packId === removed.id) playerPacks.splice(i, 1);
                    }
                    return removed;
                }
                return null;
            }
        },

        cardPackItem: {
            async deleteMany({ where }) {
                let count = 0;
                for (let i = cardPackItems.length - 1; i >= 0; i--) {
                    if (where?.packId === undefined || cardPackItems[i].packId === where.packId) {
                        cardPackItems.splice(i, 1);
                        count++;
                    }
                }
                return { count };
            },
            async createMany({ data }) {
                for (const item of data) {
                    cardPackItems.push({ packId: item.packId, cardId: item.cardId, weight: item.weight });
                }
                return { count: data.length };
            }
        },

        playerPack: {
            async findMany({ where, include } = {}) {
                return playerPacks
                    .filter(pp => {
                        if (where?.userId !== undefined && pp.userId !== where.userId) return false;
                        if (where?.quantity?.gt !== undefined && !(pp.quantity > where.quantity.gt)) return false;
                        return true;
                    })
                    .map(pp => {
                        const out = { ...pp };
                        if (include?.pack) {
                            const pack = cardPacks.find(p => p.id === pp.packId);
                            out.pack = pack ? hydratePack(pack, include.pack.include) : null;
                        }
                        return out;
                    });
            },
            async findUnique({ where, include }) {
                const { userId, packId } = where.userId_packId;
                const row = playerPacks.find(pp => pp.userId === userId && pp.packId === packId);
                if (!row) return null;
                const out = { ...row };
                if (include?.pack) {
                    const pack = cardPacks.find(p => p.id === row.packId);
                    out.pack = pack ? hydratePack(pack, include.pack.include) : null;
                }
                return out;
            },
            async upsert({ where, create, update }) {
                const { userId, packId } = where.userId_packId;
                let row = playerPacks.find(pp => pp.userId === userId && pp.packId === packId);
                if (row) {
                    row.quantity = applyNumericUpdate(row.quantity, update.quantity);
                } else {
                    row = { userId, packId, quantity: create.quantity };
                    playerPacks.push(row);
                }
                return { ...row };
            },
            async update({ where, data }) {
                const { userId, packId } = where.userId_packId;
                const row = playerPacks.find(pp => pp.userId === userId && pp.packId === packId);
                if (!row) throw new Error('PlayerPack not found');
                Object.assign(row, data);
                return { ...row };
            },
            async delete({ where }) {
                const { userId, packId } = where.userId_packId;
                const idx = playerPacks.findIndex(pp => pp.userId === userId && pp.packId === packId);
                if (idx >= 0) return playerPacks.splice(idx, 1)[0];
                return null;
            }
        },

        npc: {
            async findMany({ include } = {}) {
                return [...npcs]
                    .sort((a, b) => a.level - b.level || a.id - b.id)
                    .map(n => {
                        const out = { ...n };
                        if (include?.deckCards) {
                            out.deckCards = npcDeckCards
                                .filter(dc => dc.npcId === n.id)
                                .map(dc => pickFields(dc, include.deckCards.select));
                        }
                        return out;
                    });
            },
            async findUnique({ where, select, include }) {
                const row = npcById.get(where.id);
                if (!row) return null;
                const out = pickFields(row, select);
                if (include?.deckCards) {
                    out.deckCards = npcDeckCards
                        .filter(dc => dc.npcId === row.id)
                        .map(dc => ({
                            ...dc,
                            ...(include.deckCards.include?.card ? { card: hydrateCard(dc.cardId) } : {})
                        }));
                }
                return out;
            },
            async findFirst({ where, select }) {
                const row = npcs.find(n => where?.level === undefined || n.level === where.level);
                return row ? pickFields(row, select) : null;
            }
        },

        duelHistory: {
            async findMany({ where, select } = {}) {
                return duelHistories
                    .filter(dh => {
                        if (where?.userId !== undefined && dh.userId !== where.userId) return false;
                        if (where?.outcome !== undefined && dh.outcome !== where.outcome) return false;
                        return true;
                    })
                    .map(dh => pickFields(dh, select));
            },
            async count({ where } = {}) {
                return duelHistories.filter(dh => {
                    if (where?.userId !== undefined && dh.userId !== where.userId) return false;
                    if (where?.outcome !== undefined && dh.outcome !== where.outcome) return false;
                    if (where?.npc?.level !== undefined) {
                        const npc = npcById.get(dh.npcId);
                        if (!npc || npc.level !== where.npc.level) return false;
                    }
                    return true;
                }).length;
            },
            async create({ data }) {
                const row = { id: nextDuelId++, ...data, createdAt: new Date() };
                duelHistories.push(row);
                return { ...row };
            }
        },

        async $transaction(fn) {
            return fn(prisma);
        },

        async $queryRawUnsafe() {
            return [{ '?column?': 1 }];
        },

        async $disconnect() {}
    };

    return prisma;
}
