import crypto from 'node:crypto';
import { Router } from 'express';
import { createRequireAuth, requireAdmin } from '../middleware/auth.js';
import { mapCard } from '../db/database.js';

const CODE_REGEX = /^[a-z0-9_]{3,40}$/;

function parseId(raw) {
    const id = Number(raw);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function slugifyPackName(name) {
    return String(name || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 32);
}

async function generateUniquePackCode(prisma, name) {
    const baseCode = `pack_${slugifyPackName(name) || 'booster'}`.slice(0, 40);
    let candidate = baseCode;
    let suffix = 2;
    while (await prisma.cardPack.findUnique({ where: { code: candidate }, select: { id: true } })) {
        const tag = `_${suffix++}`;
        candidate = baseCode.slice(0, 40 - tag.length) + tag;
    }
    return candidate;
}

export function formatPack(packRow) {
    const rawItems = Array.isArray(packRow.items) ? packRow.items : [];
    const sorted = [...rawItems].sort((a, b) => b.weight - a.weight || (a.card?.name || '').localeCompare(b.card?.name || ''));
    const totalWeight = sorted.reduce((sum, item) => sum + Math.max(0, Number(item.weight) || 0), 0);

    return {
        id: packRow.id,
        code: packRow.code,
        name: packRow.name,
        description: packRow.description,
        icon: packRow.icon || '📦',
        cardsPerPack: packRow.cardsPerPack,
        isActive: packRow.isActive !== false,
        totalWeight,
        items: sorted.map(item => {
            const weight = Math.max(0, Number(item.weight) || 0);
            const chancePct = totalWeight > 0 ? Number(((weight / totalWeight) * 100).toFixed(2)) : 0;
            return {
                cardId: item.cardId,
                weight,
                chancePct,
                card: item.card ? mapCard(item.card) : null
            };
        })
    };
}

function rollWeightedItem(items) {
    const valid = (items || []).filter(item => item.weight > 0 && item.card);
    if (valid.length === 0) return null;
    const totalWeight = valid.reduce((sum, item) => sum + item.weight, 0);
    let roll = crypto.randomInt(totalWeight);
    for (const item of valid) {
        if (roll < item.weight) return item;
        roll -= item.weight;
    }
    return valid[valid.length - 1];
}

function validatePackPayload(body) {
    const name = String(body?.name || '').trim();
    if (name.length < 2 || name.length > 50) {
        return { ok: false, error: 'O nome do pacote deve ter entre 2 e 50 caracteres.' };
    }

    const description = String(body?.description || '').trim();
    if (description.length < 2 || description.length > 180) {
        return { ok: false, error: 'A descrição do pacote deve ter entre 2 e 180 caracteres.' };
    }

    const icon = String(body?.icon || '📦').trim() || '📦';
    if (icon.length > 8) {
        return { ok: false, error: 'O ícone deve ter no máximo 8 caracteres.' };
    }

    const cardsPerPack = Number(body?.cardsPerPack ?? 3);
    if (!Number.isInteger(cardsPerPack) || cardsPerPack < 1 || cardsPerPack > 10) {
        return { ok: false, error: 'A quantidade de cartas por pacote deve ser um inteiro entre 1 e 10.' };
    }

    const isActive = body?.isActive === undefined ? true : Boolean(body.isActive);

    let code = null;
    if (body?.code !== undefined && body?.code !== null && String(body.code).trim() !== '') {
        code = String(body.code).trim().toLowerCase();
        if (!CODE_REGEX.test(code)) {
            return {
                ok: false,
                error: 'O código do pacote deve ter de 3 a 40 caracteres (letras minúsculas, números ou _).'
            };
        }
    }

    const rawItems = body?.items;
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
        return { ok: false, error: 'Adicione pelo menos 1 carta ao pacote.' };
    }

    const merged = new Map();
    for (const item of rawItems) {
        const cardId = parseId(item?.cardId);
        const weight = Number(item?.weight);
        if (!cardId || !Number.isInteger(weight) || weight < 1 || weight > 10000) {
            return {
                ok: false,
                error: 'Cada item do pacote precisa de uma carta válida e peso inteiro entre 1 e 10000.'
            };
        }
        merged.set(cardId, weight);
    }

    return {
        ok: true,
        code,
        data: { name, description, icon, cardsPerPack, isActive },
        items: Array.from(merged.entries()).map(([cardId, weight]) => ({ cardId, weight }))
    };
}

const PACK_INCLUDE = {
    items: {
        include: { card: true }
    }
};

export function createPacksRouter(prisma) {
    const router = Router();
    const requireAuth = createRequireAuth(prisma);

    // ===== ADMIN =====
    router.get('/admin/packs', requireAuth, requireAdmin, async (_req, res) => {
        const rows = await prisma.cardPack.findMany({
            include: PACK_INCLUDE,
            orderBy: { id: 'desc' }
        });
        return res.json({ packs: rows.map(formatPack) });
    });

    router.post('/admin/packs', requireAuth, requireAdmin, async (req, res) => {
        const check = validatePackPayload(req.body);
        if (!check.ok) {
            return res.status(400).json({ error: check.error });
        }

        const cardIds = check.items.map(i => i.cardId);
        const existingCards = await prisma.card.findMany({
            where: { id: { in: cardIds } },
            select: { id: true }
        });
        if (existingCards.length !== cardIds.length) {
            return res.status(400).json({ error: 'Uma ou mais cartas do pacote não existem no catálogo.' });
        }

        const code = check.code || await generateUniquePackCode(prisma, check.data.name);

        try {
            const created = await prisma.$transaction(async tx => {
                const pack = await tx.cardPack.create({
                    data: { code, ...check.data }
                });
                await tx.cardPackItem.createMany({
                    data: check.items.map(i => ({
                        packId: pack.id,
                        cardId: i.cardId,
                        weight: i.weight
                    }))
                });
                return tx.cardPack.findUnique({
                    where: { id: pack.id },
                    include: PACK_INCLUDE
                });
            });
            return res.status(201).json({ pack: formatPack(created) });
        } catch (err) {
            if (err?.code === 'P2002') {
                return res.status(409).json({ error: 'Já existe um pacote com este código.' });
            }
            throw err;
        }
    });

    router.put('/admin/packs/:id', requireAuth, requireAdmin, async (req, res) => {
        const packId = parseId(req.params.id);
        if (!packId) {
            return res.status(400).json({ error: 'ID de pacote inválido.' });
        }

        const existing = await prisma.cardPack.findUnique({
            where: { id: packId },
            select: { id: true, code: true }
        });
        if (!existing) {
            return res.status(404).json({ error: 'Pacote não encontrado.' });
        }

        const check = validatePackPayload(req.body);
        if (!check.ok) {
            return res.status(400).json({ error: check.error });
        }

        const cardIds = check.items.map(i => i.cardId);
        const existingCards = await prisma.card.findMany({
            where: { id: { in: cardIds } },
            select: { id: true }
        });
        if (existingCards.length !== cardIds.length) {
            return res.status(400).json({ error: 'Uma ou mais cartas do pacote não existem no catálogo.' });
        }

        try {
            const updated = await prisma.$transaction(async tx => {
                await tx.cardPack.update({
                    where: { id: packId },
                    data: { code: check.code || existing.code, ...check.data }
                });
                await tx.cardPackItem.deleteMany({ where: { packId } });
                await tx.cardPackItem.createMany({
                    data: check.items.map(i => ({
                        packId,
                        cardId: i.cardId,
                        weight: i.weight
                    }))
                });
                return tx.cardPack.findUnique({
                    where: { id: packId },
                    include: PACK_INCLUDE
                });
            });
            return res.json({ pack: formatPack(updated) });
        } catch (err) {
            if (err?.code === 'P2002') {
                return res.status(409).json({ error: 'Já existe outro pacote com este código.' });
            }
            throw err;
        }
    });

    router.delete('/admin/packs/:id', requireAuth, requireAdmin, async (req, res) => {
        const packId = parseId(req.params.id);
        if (!packId) {
            return res.status(400).json({ error: 'ID de pacote inválido.' });
        }

        const existing = await prisma.cardPack.findUnique({
            where: { id: packId },
            select: { id: true }
        });
        if (!existing) {
            return res.status(404).json({ error: 'Pacote não encontrado.' });
        }

        await prisma.cardPack.delete({ where: { id: packId } });
        return res.json({ deletedId: packId });
    });

    router.post('/admin/packs/:id/grant', requireAuth, requireAdmin, async (req, res) => {
        const packId = parseId(req.params.id);
        if (!packId) {
            return res.status(400).json({ error: 'ID de pacote inválido.' });
        }

        const quantity = Number(req.body?.quantity ?? 1);
        if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
            return res.status(400).json({ error: 'A quantidade deve ser um inteiro entre 1 e 50.' });
        }

        const pack = await prisma.cardPack.findUnique({
            where: { id: packId },
            select: { id: true, name: true }
        });
        if (!pack) {
            return res.status(404).json({ error: 'Pacote não encontrado.' });
        }

        const grantToAll = Boolean(req.body?.grantToAll);
        let targetUserIds = [];

        if (grantToAll) {
            const activeUsers = await prisma.user.findMany({
                where: { isActive: true },
                select: { id: true }
            });
            targetUserIds = activeUsers.map(u => u.id);
        } else {
            const userId = parseId(req.body?.userId);
            if (!userId) {
                return res.status(400).json({ error: 'Selecione um jogador válido ou marque todos os jogadores.' });
            }
            const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
            if (!user) {
                return res.status(404).json({ error: 'Jogador não encontrado.' });
            }
            targetUserIds = [userId];
        }

        await prisma.$transaction(async tx => {
            for (const userId of targetUserIds) {
                await tx.playerPack.upsert({
                    where: { userId_packId: { userId, packId } },
                    create: { userId, packId, quantity },
                    update: { quantity: { increment: quantity } }
                });
            }
        });

        return res.json({
            packId,
            quantity,
            grantedUsersCount: targetUserIds.length
        });
    });

    // ===== JOGADOR =====
    router.get('/me/packs', requireAuth, async (req, res) => {
        const rows = await prisma.playerPack.findMany({
            where: { userId: req.userId, quantity: { gt: 0 } },
            include: {
                pack: {
                    include: PACK_INCLUDE
                }
            }
        });

        const packs = rows
            .filter(row => row.pack && row.pack.isActive !== false)
            .map(row => ({
                pack: formatPack(row.pack),
                quantity: row.quantity
            }));

        return res.json({ packs });
    });

    router.post('/me/packs/:packId/open', requireAuth, async (req, res) => {
        const packId = parseId(req.params.packId);
        if (!packId) {
            return res.status(400).json({ error: 'ID de pacote inválido.' });
        }

        try {
            const result = await prisma.$transaction(async tx => {
                const owned = await tx.playerPack.findUnique({
                    where: { userId_packId: { userId: req.userId, packId } },
                    include: {
                        pack: {
                            include: PACK_INCLUDE
                        }
                    }
                });

                if (!owned || owned.quantity < 1) {
                    throw Object.assign(new Error('Você não possui este pacote disponível.'), { httpStatus: 404 });
                }

                if (!owned.pack || owned.pack.isActive === false) {
                    throw Object.assign(new Error('Este pacote está indisponível no momento.'), { httpStatus: 400 });
                }

                const items = (owned.pack.items || []).filter(i => i.weight > 0 && i.card);
                if (items.length === 0) {
                    throw Object.assign(new Error('Este pacote não possui cartas configuradas.'), { httpStatus: 400 });
                }

                const pulledCards = [];
                const pullCounts = new Map();
                for (let i = 0; i < owned.pack.cardsPerPack; i++) {
                    const picked = rollWeightedItem(items);
                    if (!picked) break;
                    pulledCards.push(mapCard(picked.card));
                    pullCounts.set(picked.cardId, (pullCounts.get(picked.cardId) || 0) + 1);
                }

                for (const [cardId, inc] of pullCounts.entries()) {
                    await tx.playerCard.upsert({
                        where: { userId_cardId: { userId: req.userId, cardId } },
                        create: { userId: req.userId, cardId, quantity: inc },
                        update: { quantity: { increment: inc } }
                    });
                }

                const remainingQuantity = owned.quantity - 1;
                if (remainingQuantity <= 0) {
                    await tx.playerPack.delete({
                        where: { userId_packId: { userId: req.userId, packId } }
                    });
                } else {
                    await tx.playerPack.update({
                        where: { userId_packId: { userId: req.userId, packId } },
                        data: { quantity: remainingQuantity }
                    });
                }

                return {
                    pack: formatPack(owned.pack),
                    remainingQuantity,
                    pulledCards
                };
            });

            return res.json(result);
        } catch (err) {
            if (err?.httpStatus) {
                return res.status(err.httpStatus).json({ error: err.message });
            }
            throw err;
        }
    });

    return router;
}
