import crypto from 'node:crypto';
import { Router } from 'express';
import { createRequireAuth } from '../middleware/auth.js';
import { mapCard, sanitizeUser } from '../db/database.js';
import {
    getMaxCopiesForCard,
    loadActiveDeckRows,
    validateDeckComposition
} from '../services/deckRules.js';

function expandDeckRows(rows) {
    const list = [];
    for (const row of rows) {
        const template = mapCard(row.card);
        for (let i = 0; i < row.quantity; i++) {
            list.push({ ...template });
        }
    }
    return list;
}

async function pickRewardCard(tx, userId, npcLevel = 1) {
    const candidates = await tx.card.findMany({
        include: {
            playerCards: {
                where: { userId },
                select: { quantity: true }
            }
        }
    });

    const eligible = candidates.filter(card => {
        if (card.rewardEnabled === false) return false;
        const w = card.rewardWeight === undefined || card.rewardWeight === null ? 100 : Number(card.rewardWeight);
        return Number.isFinite(w) && w > 0;
    });

    if (eligible.length === 0) return null;

    const withOwned = eligible.map(card => ({
        card,
        ownedQty: card.playerCards[0]?.quantity ?? 0,
        maxCopies: getMaxCopiesForCard(card)
    }));

    const nonMaxed = withOwned.filter(item => item.ownedQty < item.maxCopies);
    let pool = nonMaxed.length > 0 ? nonMaxed : withOwned;

    let rarityWeights = {
        common: 2,
        rare: 4,
        epic: 3
    };

    if (npcLevel === 2) {
        rarityWeights = { common: 1, rare: 5, epic: 4 };
    } else if (npcLevel >= 3) {
        const highRarityPool = pool.filter(item => item.card.rarity === 'rare' || item.card.rarity === 'epic');
        if (highRarityPool.length > 0) {
            pool = highRarityPool;
            rarityWeights = { rare: 4, epic: 6 };
        }
    }

    const weightedItems = pool.map(({ card, ownedQty }) => {
        const rarityW = rarityWeights[card.rarity] || 2;
        const customW = card.rewardWeight === undefined || card.rewardWeight === null ? 100 : Math.max(1, Number(card.rewardWeight));
        const newCardBonus = ownedQty === 0 ? 2 : 1;
        return {
            card,
            weight: Math.max(1, Math.round(rarityW * customW * newCardBonus))
        };
    });

    const totalWeight = weightedItems.reduce((sum, item) => sum + item.weight, 0);
    if (totalWeight <= 0) return weightedItems[0].card;

    let roll = crypto.randomInt(totalWeight);
    for (const item of weightedItems) {
        if (roll < item.weight) return item.card;
        roll -= item.weight;
    }
    return weightedItems[weightedItems.length - 1].card;
}

async function getNpcProgressionForUser(prisma, userId) {
    const [npcs, playerWins] = await Promise.all([
        prisma.npc.findMany({
            include: {
                deckCards: {
                    select: { quantity: true }
                }
            },
            orderBy: [
                { level: 'asc' },
                { id: 'asc' }
            ]
        }),
        prisma.duelHistory.findMany({
            where: { userId, outcome: 'player' },
            select: { npcId: true }
        })
    ]);

    const winsByNpcId = new Map();
    for (const w of playerWins) {
        winsByNpcId.set(w.npcId, (winsByNpcId.get(w.npcId) || 0) + 1);
    }

    const winsByLevel = new Map();
    const npcByLevel = new Map();
    for (const npc of npcs) {
        if (!npcByLevel.has(npc.level)) {
            npcByLevel.set(npc.level, npc);
        }
        const cnt = winsByNpcId.get(npc.id) || 0;
        winsByLevel.set(npc.level, (winsByLevel.get(npc.level) || 0) + cnt);
    }

    return npcs.map(n => {
        const unlocked = n.level <= 1 || (winsByLevel.get(n.level - 1) || 0) >= 1;
        const prevNpc = npcByLevel.get(n.level - 1);
        const unlockRequirement = unlocked
            ? null
            : prevNpc
                ? `Vença ${prevNpc.name} (Nv. ${prevNpc.level}) para desbloquear.`
                : `Vença o duelista de Nível ${n.level - 1} para desbloquear.`;

        return {
            id: n.id,
            code: n.code,
            name: n.name,
            title: n.title,
            avatar: n.avatar,
            level: n.level,
            aiProfile: n.aiProfile,
            startingLp: n.startingLp,
            deckCount: n.deckCards.reduce((sum, dc) => sum + dc.quantity, 0),
            winsAgainst: winsByNpcId.get(n.id) || 0,
            unlocked,
            unlockRequirement
        };
    });
}

export function createDuelsRouter(prisma) {
    const router = Router();
    const requireAuth = createRequireAuth(prisma);

    router.get('/npcs', requireAuth, async (req, res) => {
        const npcs = await getNpcProgressionForUser(prisma, req.userId);
        return res.json({ npcs });
    });

    router.get('/duels/setup/:npcId', requireAuth, async (req, res) => {
        const npcId = Number(req.params.npcId);
        if (!Number.isInteger(npcId) || npcId <= 0) {
            return res.status(400).json({ error: 'ID de NPC inválido.' });
        }

        const [userRow, npcRow, activeDeckResult] = await Promise.all([
            prisma.user.findUnique({
                where: { id: req.userId },
                select: { id: true, displayName: true }
            }),
            prisma.npc.findUnique({
                where: { id: npcId },
                include: {
                    deckCards: {
                        include: { card: true }
                    }
                }
            }),
            loadActiveDeckRows(prisma, req.userId)
        ]);

        if (!userRow) {
            return res.status(401).json({ error: 'Usuário não encontrado.' });
        }
        if (!npcRow) {
            return res.status(404).json({ error: 'NPC não encontrado.' });
        }

        if (npcRow.level > 1) {
            const prevWins = await prisma.duelHistory.count({
                where: {
                    userId: req.userId,
                    outcome: 'player',
                    npc: { level: npcRow.level - 1 }
                }
            });
            if (prevWins === 0) {
                return res.status(403).json({
                    error: `Vença o duelista de Nível ${npcRow.level - 1} para desbloquear este oponente.`
                });
            }
        }

        const playerDeckRows = activeDeckResult.entries || [];
        const deckValidation = validateDeckComposition(playerDeckRows);
        if (!deckValidation.ok) {
            return res.status(400).json({
                error: `Seu deck ativo está inválido para duelar: ${deckValidation.error}`
            });
        }
        const playerDeck = expandDeckRows(playerDeckRows);

        const npcDeck = expandDeckRows(npcRow.deckCards);
        if (npcDeck.length === 0) {
            return res.status(400).json({ error: 'O NPC selecionado não possui cartas configuradas.' });
        }

        return res.json({
            player: {
                displayName: userRow.displayName,
                deck: playerDeck
            },
            npc: {
                id: npcRow.id,
                code: npcRow.code,
                name: npcRow.name,
                title: npcRow.title,
                avatar: npcRow.avatar,
                level: npcRow.level,
                aiProfile: npcRow.aiProfile,
                startingLp: npcRow.startingLp,
                deck: npcDeck
            }
        });
    });

    router.post('/duels/result', requireAuth, async (req, res) => {
        const npcId = Number(req.body?.npcId);
        const outcome = String(req.body?.outcome || '');
        const turns = Math.max(1, Number(req.body?.turns) || 1);
        const playerLp = Math.max(0, Number(req.body?.playerLp) || 0);
        const npcLp = Math.max(0, Number(req.body?.npcLp) || 0);

        if (!Number.isInteger(npcId) || npcId <= 0) {
            return res.status(400).json({ error: 'NPC inválido.' });
        }
        if (!['player', 'npc', 'draw'].includes(outcome)) {
            return res.status(400).json({ error: 'Resultado de duelo inválido.' });
        }

        const npcRow = await prisma.npc.findUnique({
            where: { id: npcId },
            select: { id: true, level: true, name: true }
        });
        if (!npcRow) {
            return res.status(404).json({ error: 'NPC não encontrado.' });
        }

        const payload = await prisma.$transaction(async (tx) => {
            const prevWinsAtLevel = outcome === 'player'
                ? await tx.duelHistory.count({
                    where: {
                        userId: req.userId,
                        outcome: 'player',
                        npc: { level: npcRow.level }
                    }
                })
                : 0;

            let userRow;
            if (outcome === 'player') {
                userRow = await tx.user.update({
                    where: { id: req.userId },
                    data: { wins: { increment: 1 } }
                });
            } else if (outcome === 'npc') {
                userRow = await tx.user.update({
                    where: { id: req.userId },
                    data: { losses: { increment: 1 } }
                });
            } else {
                userRow = await tx.user.findUnique({
                    where: { id: req.userId }
                });
            }

            let rewardCard = null;
            if (outcome === 'player') {
                const picked = await pickRewardCard(tx, req.userId, npcRow.level);
                if (picked) {
                    await tx.playerCard.upsert({
                        where: { userId_cardId: { userId: req.userId, cardId: picked.id } },
                        create: { userId: req.userId, cardId: picked.id, quantity: 1 },
                        update: { quantity: { increment: 1 } }
                    });
                    rewardCard = mapCard(picked);
                }
            }

            await tx.duelHistory.create({
                data: {
                    userId: req.userId,
                    npcId,
                    outcome,
                    turns,
                    playerLp,
                    npcLp,
                    rewardCardId: rewardCard ? rewardCard.id : null
                }
            });

            let unlockedNpc = null;
            if (outcome === 'player' && prevWinsAtLevel === 0) {
                unlockedNpc = await tx.npc.findFirst({
                    where: { level: npcRow.level + 1 },
                    select: {
                        id: true,
                        code: true,
                        name: true,
                        title: true,
                        avatar: true,
                        level: true
                    }
                });
            }

            return {
                user: sanitizeUser(userRow),
                rewardCard,
                unlockedNpc
            };
        });

        return res.status(201).json(payload);
    });

    return router;
}
