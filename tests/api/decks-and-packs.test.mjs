import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { createApp } from '../../src/app.js';
import { grantStarterPack } from '../../src/db/seed.js';
import { signToken } from '../../src/middleware/auth.js';
import { DECK_RULES, validateDeckComposition } from '../../src/services/deckRules.js';
import { createInMemoryPrisma } from '../e2e/inMemoryPrisma.mjs';

let server;
let baseUrl;
let prisma;
let adminToken;
let playerToken;
let playerUser;

before(async () => {
    prisma = createInMemoryPrisma();
    const adminHash = await bcrypt.hash('admin123', 4);
    const adminUser = await prisma.user.create({
        data: {
            username: 'admin_test',
            displayName: 'Admin Teste',
            passwordHash: adminHash,
            role: 'admin',
            isActive: true
        }
    });
    await grantStarterPack(prisma, adminUser.id);
    adminToken = signToken(adminUser);

    const playerHash = await bcrypt.hash('player123', 4);
    playerUser = await prisma.user.create({
        data: {
            username: 'player_test',
            displayName: 'Player Teste',
            passwordHash: playerHash,
            role: 'player',
            isActive: true
        }
    });
    await grantStarterPack(prisma, playerUser.id);
    playerToken = signToken(playerUser);

    const app = createApp(prisma);
    server = await new Promise(resolve => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
    if (server) {
        server.closeAllConnections?.();
        await new Promise(resolve => server.close(resolve));
    }
});

async function apiJson(path, opts = {}) {
    const res = await fetch(`${baseUrl}${path}`, {
        ...opts,
        headers: {
            'Content-Type': 'application/json',
            ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
            ...(opts.headers || {})
        }
    });
    const body = await res.json();
    return { status: res.status, body };
}

test('Regras de deck: 20-30 cartas, cópias por raridade, mín. 8 monstros e máx. 2 campos', () => {
    assert.strictEqual(DECK_RULES.minDeckSize, 20);
    assert.strictEqual(DECK_RULES.maxDeckSize, 30);
    assert.strictEqual(DECK_RULES.minMonsters, 8);
    assert.strictEqual(DECK_RULES.maxFieldSpells, 2);
    assert.deepStrictEqual(DECK_RULES.maxCopiesByRarity, { common: 3, rare: 2, epic: 1 });

    // Deck válido de 20 cartas
    const valid = [
        { card: { id: 1, name: 'M1', type: 'monster', rarity: 'common' }, quantity: 3 },
        { card: { id: 2, name: 'M2', type: 'monster', rarity: 'common' }, quantity: 3 },
        { card: { id: 3, name: 'M3', type: 'monster', rarity: 'rare' }, quantity: 2 },
        { card: { id: 4, name: 'M4', type: 'monster', rarity: 'epic' }, quantity: 1 },
        { card: { id: 5, name: 'S1', type: 'spell', rarity: 'common' }, quantity: 3 },
        { card: { id: 6, name: 'S2', type: 'spell', rarity: 'common' }, quantity: 3 },
        { card: { id: 7, name: 'T1', type: 'trap', rarity: 'common' }, quantity: 3 },
        { card: { id: 8, name: 'F1', type: 'field', rarity: 'rare' }, quantity: 2 }
    ];
    assert.strictEqual(validateDeckComposition(valid).ok, true);

    // Violação: Épica com 2 cópias
    const badEpic = valid.map(e => (e.card.id === 4 ? { ...e, quantity: 2 } : e));
    assert.strictEqual(validateDeckComposition(badEpic).ok, false);

    // Violação: 3 Magias de Campo
    const badField = valid.map(e => (e.card.id === 8 ? { ...e, quantity: 3 } : e));
    assert.strictEqual(validateDeckComposition(badField).ok, false);

    // Violação: menos de 8 monstros
    const badMonsters = [
        { card: { id: 1, name: 'M1', type: 'monster', rarity: 'common' }, quantity: 3 },
        { card: { id: 2, name: 'M2', type: 'monster', rarity: 'common' }, quantity: 3 },
        { card: { id: 5, name: 'S1', type: 'spell', rarity: 'common' }, quantity: 3 },
        { card: { id: 6, name: 'S2', type: 'spell', rarity: 'common' }, quantity: 3 },
        { card: { id: 7, name: 'S3', type: 'spell', rarity: 'common' }, quantity: 3 },
        { card: { id: 8, name: 'S4', type: 'spell', rarity: 'common' }, quantity: 3 },
        { card: { id: 9, name: 'T1', type: 'trap', rarity: 'common' }, quantity: 2 }
    ];
    assert.strictEqual(validateDeckComposition(badMonsters).ok, false);
});

test('Múltiplos slots de deck: criar até 3, bloquear 4º, renomear, ativar e excluir', async () => {
    const col1 = await apiJson('/api/me/collection', { token: playerToken });
    assert.strictEqual(col1.status, 200);
    assert.strictEqual(col1.body.decks.length, 1);
    assert.strictEqual(col1.body.decks[0].totalCards, 20);
    assert.strictEqual(col1.body.decks[0].validation.ok, true);
    const primaryId = col1.body.activeDeckId;

    // Criar deck 2 (clonando deck principal)
    const create2 = await apiJson('/api/me/decks', {
        method: 'POST',
        token: playerToken,
        body: JSON.stringify({ name: 'Deck Controle', cloneFromDeckId: primaryId })
    });
    assert.strictEqual(create2.status, 201);
    const deck2Id = create2.body.deck.id;
    assert.strictEqual(create2.body.decks.length, 2);

    // Criar deck 3
    const create3 = await apiJson('/api/me/decks', {
        method: 'POST',
        token: playerToken,
        body: JSON.stringify({ name: 'Deck Agressivo' })
    });
    assert.strictEqual(create3.status, 201);
    assert.strictEqual(create3.body.decks.length, 3);

    // Bloquear 4º deck
    const create4 = await apiJson('/api/me/decks', {
        method: 'POST',
        token: playerToken,
        body: JSON.stringify({ name: 'Deck Extra' })
    });
    assert.strictEqual(create4.status, 400);

    // Renomear deck 2
    const rename = await apiJson(`/api/me/decks/${deck2Id}`, {
        method: 'PATCH',
        token: playerToken,
        body: JSON.stringify({ name: 'Deck Prisma' })
    });
    assert.strictEqual(rename.status, 200);
    assert.strictEqual(rename.body.deck.name, 'Deck Prisma');

    // Ativar deck 2
    const act = await apiJson(`/api/me/decks/${deck2Id}/activate`, {
        method: 'POST',
        token: playerToken
    });
    assert.strictEqual(act.status, 200);
    assert.strictEqual(act.body.activeDeckId, deck2Id);

    // Excluir deck 2 (ativo) deve promover outro automaticamente
    const del = await apiJson(`/api/me/decks/${deck2Id}`, {
        method: 'DELETE',
        token: playerToken
    });
    assert.strictEqual(del.status, 200);
    assert.strictEqual(del.body.decks.length, 2);
    assert.ok(del.body.activeDeckId !== deck2Id);
});

test('Migração automática de usuário legado com apenas player_deck_cards', async () => {
    const legacyHash = await bcrypt.hash('leg123', 4);
    const legacyUser = await prisma.user.create({
        data: {
            username: 'legacy_u',
            displayName: 'Legado',
            passwordHash: legacyHash,
            role: 'player',
            isActive: true
        }
    });
    const allCards = await prisma.card.findMany();
    await prisma.playerCard.upsert({
        where: { userId_cardId: { userId: legacyUser.id, cardId: allCards[0].id } },
        create: { userId: legacyUser.id, cardId: allCards[0].id, quantity: 1 },
        update: { quantity: 1 }
    });
    await prisma.playerDeckCard.upsert({
        where: { userId_cardId: { userId: legacyUser.id, cardId: allCards[0].id } },
        create: { userId: legacyUser.id, cardId: allCards[0].id, quantity: 1 },
        update: { quantity: 1 }
    });
    const legacyToken = signToken(legacyUser);
    const col = await apiJson('/api/me/collection', { token: legacyToken });
    assert.strictEqual(col.status, 200);
    assert.strictEqual(col.body.decks.length, 1);
    assert.strictEqual(col.body.decks[0].name, 'Deck Principal');
    assert.strictEqual(col.body.decks[0].isActive, true);
    assert.strictEqual(col.body.decks[0].totalCards, 1);
    assert.strictEqual(col.body.decks[0].validation.ok, false);
});

test('Admin configura probabilidade PvE de carta e cria/concede/abre pacotes', async () => {
    // Cria carta exclusiva (sem conceder automaticamente para todos) e fora do drop PvE
    const createCard = await apiJson('/api/cards', {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
            name: 'Fera Exclusiva',
            type: 'monster',
            rarity: 'epic',
            atk: 2400,
            def: 1900,
            element: 'shadow',
            icon: '🐺',
            description: 'Carta exclusiva de booster.',
            rewardEnabled: false,
            rewardWeight: 0,
            grantToAllUsers: false
        })
    });
    assert.strictEqual(createCard.status, 201);
    assert.strictEqual(createCard.body.grantedUsersCount, 0);
    assert.strictEqual(createCard.body.card.rewardEnabled, false);
    assert.strictEqual(createCard.body.card.rewardWeight, 0);
    const exclusiveCardId = createCard.body.card.id;

    // Jogador comum não pode acessar admin/packs
    const forbidden = await apiJson('/api/admin/packs', { token: playerToken });
    assert.strictEqual(forbidden.status, 403);

    // Admin cria pacote com 2 cartas (peso 75 e 25 -> 75% / 25%)
    const cardsList = await apiJson('/api/cards');
    const secondCardId = cardsList.body.cards.find(c => c.id !== exclusiveCardId).id;

    const createPack = await apiJson('/api/admin/packs', {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
            name: 'Pacote Sombrio',
            icon: '🌑',
            description: 'Booster especial de teste.',
            cardsPerPack: 3,
            isActive: true,
            items: [
                { cardId: secondCardId, weight: 75 },
                { cardId: exclusiveCardId, weight: 25 }
            ]
        })
    });
    assert.strictEqual(createPack.status, 201);
    const pack = createPack.body.pack;
    assert.strictEqual(pack.totalWeight, 100);
    assert.strictEqual(pack.items[0].chancePct, 75);
    assert.strictEqual(pack.items[1].chancePct, 25);

    // Admin concede 2 pacotes ao playerUser
    const grant = await apiJson(`/api/admin/packs/${pack.id}/grant`, {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ userId: playerUser.id, quantity: 2 })
    });
    assert.strictEqual(grant.status, 200);
    assert.strictEqual(grant.body.grantedUsersCount, 1);

    // Jogador vê os 2 pacotes e abre 1
    const myPacks = await apiJson('/api/me/packs', { token: playerToken });
    assert.strictEqual(myPacks.status, 200);
    assert.strictEqual(myPacks.body.packs.length, 1);
    assert.strictEqual(myPacks.body.packs[0].quantity, 2);

    const openRes = await apiJson(`/api/me/packs/${pack.id}/open`, {
        method: 'POST',
        token: playerToken
    });
    assert.strictEqual(openRes.status, 200);
    assert.strictEqual(openRes.body.remainingQuantity, 1);
    assert.strictEqual(openRes.body.pulledCards.length, 3);
    assert.ok(openRes.body.pulledCards.every(c => c.id === secondCardId || c.id === exclusiveCardId));
});
