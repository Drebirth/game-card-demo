import { Router } from 'express';
import { createRequireAuth } from '../middleware/auth.js';
import { mapCard, sanitizeUser, sortCards } from '../db/database.js';
import {
    DECK_RULES,
    ensureUserDecks,
    formatPlayerDeck,
    syncLegacyActiveDeck,
    validateDeckComposition
} from '../services/deckRules.js';

export { DECK_RULES };

function parseDeckId(rawId) {
    const id = Number(rawId);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function normalizeDeckName(rawName) {
    const name = String(rawName || '').trim();
    if (name.length < 2 || name.length > 32) {
        return { ok: false, error: 'O nome do deck deve ter entre 2 e 32 caracteres.' };
    }
    return { ok: true, name };
}

async function getUserCollectionAndDecks(prisma, userId) {
    const [userRow, collectionRows, deckRows] = await Promise.all([
        prisma.user.findUnique({ where: { id: userId } }),
        prisma.playerCard.findMany({
            where: { userId, quantity: { gt: 0 } },
            include: { card: true }
        }),
        ensureUserDecks(prisma, userId)
    ]);

    collectionRows.sort((a, b) => sortCards(a.card, b.card));
    const decks = deckRows.map(formatPlayerDeck);
    const activeDeck = decks.find(d => d.isActive) || decks[0] || null;

    return {
        user: sanitizeUser(userRow),
        collection: collectionRows.map(row => ({
            card: mapCard(row.card),
            quantity: row.quantity
        })),
        deck: activeDeck ? activeDeck.cards : [],
        decks,
        activeDeckId: activeDeck ? activeDeck.id : null
    };
}

async function saveDeckEntries(prisma, userId, targetDeckId, rawItems) {
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
        return { ok: false, status: 400, error: 'Envie uma lista válida de cartas para o deck.' };
    }

    const merged = new Map();
    for (const item of rawItems) {
        const cardId = Number(item?.cardId);
        const qty = Number(item?.quantity);
        if (!Number.isInteger(cardId) || cardId <= 0 || !Number.isInteger(qty) || qty < 1) {
            return { ok: false, status: 400, error: 'Carta ou quantidade inválida no deck.' };
        }
        merged.set(cardId, (merged.get(cardId) || 0) + qty);
    }

    const cardIds = Array.from(merged.keys());
    const [ownedRows, cardRows] = await Promise.all([
        prisma.playerCard.findMany({
            where: { userId },
            select: { cardId: true, quantity: true }
        }),
        prisma.card.findMany({
            where: { id: { in: cardIds } }
        })
    ]);

    const ownedMap = new Map(ownedRows.map(r => [r.cardId, r.quantity]));
    const cardMap = new Map(cardRows.map(c => [c.id, c]));

    const entriesToValidate = [];
    for (const [cardId, quantity] of merged.entries()) {
        const card = cardMap.get(cardId);
        if (!card) {
            return { ok: false, status: 400, error: 'Uma das cartas enviadas não existe no catálogo.' };
        }
        entriesToValidate.push({ cardId, card, quantity });
    }

    const validation = validateDeckComposition(entriesToValidate, ownedMap);
    if (!validation.ok) {
        return { ok: false, status: 400, error: validation.error, errors: validation.errors };
    }

    const dbEntries = entriesToValidate.map(({ cardId, quantity }) => ({
        deckId: targetDeckId,
        cardId,
        quantity
    }));

    await prisma.$transaction(async tx => {
        const deckRow = await tx.playerDeck.findUnique({
            where: { id: targetDeckId },
            select: { id: true, userId: true, isActive: true }
        });
        if (!deckRow || deckRow.userId !== userId) {
            throw Object.assign(new Error('Deck não encontrado.'), { httpStatus: 404 });
        }

        await tx.playerDeckEntry.deleteMany({ where: { deckId: targetDeckId } });
        await tx.playerDeckEntry.createMany({ data: dbEntries });

        if (deckRow.isActive) {
            await syncLegacyActiveDeck(
                tx,
                userId,
                entriesToValidate.map(({ cardId, quantity }) => ({ cardId, quantity }))
            );
        }
    });

    const updated = await getUserCollectionAndDecks(prisma, userId);
    const savedDeck = updated.decks.find(d => d.id === targetDeckId) || null;
    return {
        ok: true,
        deck: savedDeck ? savedDeck.cards : [],
        savedDeck,
        decks: updated.decks,
        activeDeckId: updated.activeDeckId,
        totalCards: validation.summary.total
    };
}

export function createDeckRouter(prisma) {
    const router = Router();
    const requireAuth = createRequireAuth(prisma);

    router.get('/me/collection', requireAuth, async (req, res) => {
        const data = await getUserCollectionAndDecks(prisma, req.userId);
        if (!data.user) {
            return res.status(401).json({ error: 'Usuário não encontrado.' });
        }
        return res.json({
            ...data,
            rules: DECK_RULES
        });
    });

    router.post('/me/decks', requireAuth, async (req, res) => {
        const nameCheck = normalizeDeckName(req.body?.name);
        if (!nameCheck.ok) {
            return res.status(400).json({ error: nameCheck.error });
        }

        const existingDecks = await ensureUserDecks(prisma, req.userId);
        if (existingDecks.length >= DECK_RULES.maxDecksPerUser) {
            return res.status(400).json({
                error: `Limite máximo de ${DECK_RULES.maxDecksPerUser} decks por jogador atingido.`
            });
        }

        const cloneFromDeckId = parseDeckId(req.body?.cloneFromDeckId);
        const cloneSource = cloneFromDeckId
            ? existingDecks.find(d => d.id === cloneFromDeckId) || null
            : null;
        if (req.body?.cloneFromDeckId !== undefined && req.body?.cloneFromDeckId !== null && !cloneSource) {
            return res.status(404).json({ error: 'Deck de origem para cópia não encontrado.' });
        }

        const created = await prisma.$transaction(async tx => {
            const deck = await tx.playerDeck.create({
                data: {
                    userId: req.userId,
                    name: nameCheck.name,
                    isActive: existingDecks.length === 0
                }
            });

            if (cloneSource && Array.isArray(cloneSource.entries) && cloneSource.entries.length > 0) {
                await tx.playerDeckEntry.createMany({
                    data: cloneSource.entries.map(e => ({
                        deckId: deck.id,
                        cardId: e.cardId,
                        quantity: e.quantity
                    }))
                });
            }

            return deck;
        });

        const updated = await getUserCollectionAndDecks(prisma, req.userId);
        const createdDeck = updated.decks.find(d => d.id === created.id) || null;
        return res.status(201).json({
            deck: createdDeck,
            decks: updated.decks,
            activeDeckId: updated.activeDeckId
        });
    });

    router.patch('/me/decks/:deckId', requireAuth, async (req, res) => {
        const deckId = parseDeckId(req.params.deckId);
        if (!deckId) {
            return res.status(400).json({ error: 'ID de deck inválido.' });
        }

        const nameCheck = normalizeDeckName(req.body?.name);
        if (!nameCheck.ok) {
            return res.status(400).json({ error: nameCheck.error });
        }

        const existing = await prisma.playerDeck.findUnique({ where: { id: deckId } });
        if (!existing || existing.userId !== req.userId) {
            return res.status(404).json({ error: 'Deck não encontrado.' });
        }

        await prisma.playerDeck.update({
            where: { id: deckId },
            data: { name: nameCheck.name }
        });

        const updated = await getUserCollectionAndDecks(prisma, req.userId);
        const renamedDeck = updated.decks.find(d => d.id === deckId) || null;
        return res.json({
            deck: renamedDeck,
            decks: updated.decks,
            activeDeckId: updated.activeDeckId
        });
    });

    router.post('/me/decks/:deckId/activate', requireAuth, async (req, res) => {
        const deckId = parseDeckId(req.params.deckId);
        if (!deckId) {
            return res.status(400).json({ error: 'ID de deck inválido.' });
        }

        const target = await prisma.playerDeck.findUnique({
            where: { id: deckId },
            include: { entries: true }
        });
        if (!target || target.userId !== req.userId) {
            return res.status(404).json({ error: 'Deck não encontrado.' });
        }

        await prisma.$transaction(async tx => {
            await tx.playerDeck.updateMany({
                where: { userId: req.userId, isActive: true },
                data: { isActive: false }
            });
            await tx.playerDeck.update({
                where: { id: deckId },
                data: { isActive: true }
            });
            await syncLegacyActiveDeck(tx, req.userId, target.entries || []);
        });

        const updated = await getUserCollectionAndDecks(prisma, req.userId);
        const activeDeck = updated.decks.find(d => d.id === deckId) || null;
        return res.json({
            activeDeckId: updated.activeDeckId,
            deck: activeDeck,
            decks: updated.decks
        });
    });

    router.put('/me/decks/:deckId/cards', requireAuth, async (req, res) => {
        const deckId = parseDeckId(req.params.deckId);
        if (!deckId) {
            return res.status(400).json({ error: 'ID de deck inválido.' });
        }

        const target = await prisma.playerDeck.findUnique({
            where: { id: deckId },
            select: { id: true, userId: true }
        });
        if (!target || target.userId !== req.userId) {
            return res.status(404).json({ error: 'Deck não encontrado.' });
        }

        try {
            const result = await saveDeckEntries(prisma, req.userId, deckId, req.body?.items);
            if (!result.ok) {
                return res.status(result.status || 400).json({
                    error: result.error,
                    errors: result.errors
                });
            }
            return res.json({
                deck: result.deck,
                savedDeck: result.savedDeck,
                decks: result.decks,
                activeDeckId: result.activeDeckId,
                totalCards: result.totalCards
            });
        } catch (err) {
            if (err?.httpStatus === 404) {
                return res.status(404).json({ error: err.message });
            }
            throw err;
        }
    });

    router.delete('/me/decks/:deckId', requireAuth, async (req, res) => {
        const deckId = parseDeckId(req.params.deckId);
        if (!deckId) {
            return res.status(400).json({ error: 'ID de deck inválido.' });
        }

        const decks = await ensureUserDecks(prisma, req.userId);
        const target = decks.find(d => d.id === deckId);
        if (!target) {
            return res.status(404).json({ error: 'Deck não encontrado.' });
        }
        if (decks.length <= 1) {
            return res.status(400).json({ error: 'Você precisa manter pelo menos 1 deck.' });
        }

        const remaining = decks.filter(d => d.id !== deckId);
        await prisma.$transaction(async tx => {
            await tx.playerDeck.delete({ where: { id: deckId } });
            if (target.isActive && remaining.length > 0) {
                const promote = remaining[0];
                await tx.playerDeck.update({
                    where: { id: promote.id },
                    data: { isActive: true }
                });
                await syncLegacyActiveDeck(tx, req.userId, promote.entries || []);
            }
        });

        const updated = await getUserCollectionAndDecks(prisma, req.userId);
        return res.json({
            deletedId: deckId,
            activeDeckId: updated.activeDeckId,
            decks: updated.decks
        });
    });

    // Alias legado: salva diretamente no deck ativo
    router.put('/me/deck', requireAuth, async (req, res) => {
        const decks = await ensureUserDecks(prisma, req.userId);
        const activeDeck = decks.find(d => d.isActive) || decks[0];
        if (!activeDeck) {
            return res.status(404).json({ error: 'Nenhum deck ativo encontrado.' });
        }

        const result = await saveDeckEntries(prisma, req.userId, activeDeck.id, req.body?.items);
        if (!result.ok) {
            return res.status(result.status || 400).json({
                error: result.error,
                errors: result.errors
            });
        }
        return res.json({
            deck: result.deck,
            decks: result.decks,
            activeDeckId: result.activeDeckId,
            totalCards: result.totalCards
        });
    });

    return router;
}
