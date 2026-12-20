import { mapCard, sortCards } from '../db/database.js';

export const DECK_RULES = {
    minDeckSize: 20,
    maxDeckSize: 30,
    maxDecksPerUser: 3,
    maxCopies: 3,
    maxCopiesByRarity: {
        common: 3,
        rare: 2,
        epic: 1
    },
    minMonsters: 8,
    maxFieldSpells: 2
};

const RARITY_LABELS = {
    common: 'Comum',
    rare: 'Rara',
    epic: 'Épica'
};

export function getMaxCopiesForCard(card) {
    const rarity = card?.rarity || 'common';
    return DECK_RULES.maxCopiesByRarity[rarity] ?? DECK_RULES.maxCopies;
}

export function summarizeDeckEntries(entries) {
    const summary = {
        total: 0,
        monsters: 0,
        spells: 0,
        equips: 0,
        fields: 0,
        traps: 0
    };

    for (const entry of entries || []) {
        const qty = Number(entry?.quantity) || 0;
        const type = entry?.card?.type;
        if (qty <= 0 || !type) continue;
        summary.total += qty;
        if (type === 'monster') summary.monsters += qty;
        else if (type === 'spell') summary.spells += qty;
        else if (type === 'equip') summary.equips += qty;
        else if (type === 'field') summary.fields += qty;
        else if (type === 'trap') summary.traps += qty;
    }

    return summary;
}

export function validateDeckComposition(entries, ownedMap = null) {
    const list = Array.isArray(entries) ? entries : [];
    const errors = [];
    const summary = summarizeDeckEntries(list);
    let copiesExceeded = false;

    for (const entry of list) {
        const card = entry?.card;
        const qty = Number(entry?.quantity);
        if (!card) {
            errors.push('Carta inválida encontrada no deck.');
            continue;
        }
        if (!Number.isInteger(qty) || qty < 1) {
            errors.push(`Quantidade inválida para "${card.name}".`);
            continue;
        }

        const maxAllowed = getMaxCopiesForCard(card);
        if (qty > maxAllowed) {
            copiesExceeded = true;
            const rarityLabel = RARITY_LABELS[card.rarity] || card.rarity || 'Comum';
            errors.push(
                `"${card.name}" (${rarityLabel}) excede o limite de ${maxAllowed} cópia(s) por deck (atual: ${qty}).`
            );
        }

        if (ownedMap) {
            const owned = ownedMap.get(card.id) || 0;
            if (qty > owned) {
                errors.push(`Você possui apenas ${owned} cópia(s) de "${card.name}" no inventário.`);
            }
        }
    }

    if (summary.total < DECK_RULES.minDeckSize || summary.total > DECK_RULES.maxDeckSize) {
        errors.push(
            `O deck deve ter entre ${DECK_RULES.minDeckSize} e ${DECK_RULES.maxDeckSize} cartas (atual: ${summary.total}).`
        );
    }

    if (summary.monsters < DECK_RULES.minMonsters) {
        errors.push(
            `O deck precisa de no mínimo ${DECK_RULES.minMonsters} monstros (atual: ${summary.monsters}).`
        );
    }

    if (summary.fields > DECK_RULES.maxFieldSpells) {
        errors.push(
            `Máximo de ${DECK_RULES.maxFieldSpells} Magias de Campo permitido por deck (atual: ${summary.fields}).`
        );
    }

    return {
        ok: errors.length === 0,
        errors,
        error: errors[0] || null,
        copiesExceeded,
        summary
    };
}

export function formatPlayerDeck(deckRow) {
    const entries = [...(deckRow.entries || [])]
        .filter(e => e.card && e.quantity > 0)
        .sort((a, b) => sortCards(a.card, b.card));
    const validation = validateDeckComposition(entries);
    return {
        id: deckRow.id,
        name: deckRow.name,
        isActive: Boolean(deckRow.isActive),
        totalCards: validation.summary.total,
        validation: {
            ok: validation.ok,
            errors: validation.errors,
            summary: validation.summary
        },
        cards: entries.map(e => ({
            card: mapCard(e.card),
            quantity: e.quantity
        }))
    };
}

export async function syncLegacyActiveDeck(tx, userId, entries) {
    await tx.playerDeckCard.deleteMany({
        where: { userId }
    });
    const rows = (entries || [])
        .filter(e => e.cardId && e.quantity > 0)
        .map(e => ({
            userId,
            cardId: e.cardId,
            quantity: e.quantity
        }));
    if (rows.length > 0) {
        await tx.playerDeckCard.createMany({ data: rows });
    }
}

export async function ensureUserDecks(prisma, userId) {
    let decks = await prisma.playerDeck.findMany({
        where: { userId },
        include: {
            entries: {
                include: { card: true }
            }
        },
        orderBy: { id: 'asc' }
    });

    if (decks.length === 0) {
        const legacyRows = await prisma.playerDeckCard.findMany({
            where: { userId },
            include: { card: true }
        });

        await prisma.$transaction(async tx => {
            const countNow = await tx.playerDeck.count({ where: { userId } });
            if (countNow > 0) return;

            const created = await tx.playerDeck.create({
                data: {
                    userId,
                    name: 'Deck Principal',
                    isActive: true
                }
            });

            if (legacyRows.length > 0) {
                await tx.playerDeckEntry.createMany({
                    data: legacyRows.map(r => ({
                        deckId: created.id,
                        cardId: r.cardId,
                        quantity: r.quantity
                    }))
                });
            }
        });

        decks = await prisma.playerDeck.findMany({
            where: { userId },
            include: {
                entries: {
                    include: { card: true }
                }
            },
            orderBy: { id: 'asc' }
        });
    }

    if (decks.length > 0 && !decks.some(d => d.isActive)) {
        const firstId = decks[0].id;
        await prisma.playerDeck.update({
            where: { id: firstId },
            data: { isActive: true }
        });
        decks = decks.map(d => ({ ...d, isActive: d.id === firstId }));
    }

    return decks;
}

export async function loadActiveDeckRows(prisma, userId) {
    const decks = await ensureUserDecks(prisma, userId);
    const activeDeck = decks.find(d => d.isActive) || decks[0] || null;
    if (!activeDeck) {
        return { deck: null, entries: [] };
    }
    const entries = [...(activeDeck.entries || [])]
        .filter(e => e.card && e.quantity > 0)
        .sort((a, b) => sortCards(a.card, b.card));
    return { deck: activeDeck, entries };
}
