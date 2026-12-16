import { Router } from 'express';
import { createRequireAuth } from '../middleware/auth.js';
import { mapCard, sanitizeUser, sortCards } from '../db/database.js';

export const DECK_RULES = {
    minDeckSize: 15,
    maxDeckSize: 20,
    maxCopies: 3
};

async function getUserCollectionAndDeck(prisma, userId) {
    const [userRow, collectionRows, deckRows] = await Promise.all([
        prisma.user.findUnique({ where: { id: userId } }),
        prisma.playerCard.findMany({
            where: { userId, quantity: { gt: 0 } },
            include: { card: true }
        }),
        prisma.playerDeckCard.findMany({
            where: { userId },
            include: { card: true }
        })
    ]);

    collectionRows.sort((a, b) => sortCards(a.card, b.card));
    deckRows.sort((a, b) => sortCards(a.card, b.card));

    return {
        user: sanitizeUser(userRow),
        collection: collectionRows.map(row => ({
            card: mapCard(row.card),
            quantity: row.quantity
        })),
        deck: deckRows.map(row => ({
            card: mapCard(row.card),
            quantity: row.quantity
        }))
    };
}

export function createDeckRouter(prisma) {
    const router = Router();
    const requireAuth = createRequireAuth(prisma);

    router.get('/me/collection', requireAuth, async (req, res) => {
        const data = await getUserCollectionAndDeck(prisma, req.userId);
        if (!data.user) {
            return res.status(401).json({ error: 'Usuário não encontrado.' });
        }
        return res.json({
            ...data,
            rules: DECK_RULES
        });
    });

    router.put('/me/deck', requireAuth, async (req, res) => {
        const rawItems = req.body?.items;
        if (!Array.isArray(rawItems) || rawItems.length === 0) {
            return res.status(400).json({ error: 'Envie uma lista válida de cartas para o deck.' });
        }

        // Mescla eventuais cardIds duplicados e valida inteiros positivos
        const merged = new Map();
        for (const item of rawItems) {
            const cardId = Number(item?.cardId);
            const qty = Number(item?.quantity);
            if (!Number.isInteger(cardId) || cardId <= 0 || !Number.isInteger(qty) || qty < 1) {
                return res.status(400).json({ error: 'Carta ou quantidade inválida no deck.' });
            }
            merged.set(cardId, (merged.get(cardId) || 0) + qty);
        }

        let totalCards = 0;
        for (const qty of merged.values()) {
            if (qty > DECK_RULES.maxCopies) {
                return res.status(400).json({
                    error: `Máximo de ${DECK_RULES.maxCopies} cópias por carta permitido no deck.`
                });
            }
            totalCards += qty;
        }

        if (totalCards < DECK_RULES.minDeckSize || totalCards > DECK_RULES.maxDeckSize) {
            return res.status(400).json({
                error: `O deck deve ter entre ${DECK_RULES.minDeckSize} e ${DECK_RULES.maxDeckSize} cartas (atual: ${totalCards}).`
            });
        }

        const ownedRows = await prisma.playerCard.findMany({
            where: { userId: req.userId },
            select: { cardId: true, quantity: true }
        });
        const ownedMap = new Map(ownedRows.map(r => [r.cardId, r.quantity]));

        for (const [cardId, qty] of merged.entries()) {
            const owned = ownedMap.get(cardId) || 0;
            if (qty > owned) {
                return res.status(400).json({
                    error: 'Você tentou incluir mais cópias do que possui no inventário.'
                });
            }
        }

        const deckData = Array.from(merged.entries()).map(([cardId, quantity]) => ({
            userId: req.userId,
            cardId,
            quantity
        }));

        await prisma.$transaction(async (tx) => {
            await tx.playerDeckCard.deleteMany({
                where: { userId: req.userId }
            });
            await tx.playerDeckCard.createMany({
                data: deckData
            });
        });

        const updated = await getUserCollectionAndDeck(prisma, req.userId);
        return res.json({
            deck: updated.deck,
            totalCards
        });
    });

    return router;
}
