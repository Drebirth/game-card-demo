import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function loadEngine() {
    const windowObj = { CardDuel: {} };
    const ctx = vm.createContext({
        window: windowObj,
        globalThis: null,
        console,
        Math,
        Date,
        setTimeout,
        clearTimeout
    });
    ctx.globalThis = ctx;

    const files = [
        'public/js/data/cards.js',
        'public/js/engine/gameState.js',
        'public/js/engine/rules.js',
        'public/js/engine/npcAI.js'
    ];
    for (const file of files) {
        const code = fs.readFileSync(file, 'utf8');
        vm.runInContext(code, ctx, { filename: file });
    }
    return windowObj.CardDuel;
}

function makeMonster(overrides = {}) {
    return {
        id: overrides.code || overrides.id || 'm_test',
        code: overrides.code || overrides.id || 'm_test',
        name: overrides.name || 'Monstro Teste',
        type: 'monster',
        rarity: overrides.rarity || 'common',
        level: overrides.level ?? 1,
        atk: overrides.atk ?? 1500,
        def: overrides.def ?? 1200,
        element: overrides.element || 'neutral',
        specialEffect: overrides.specialEffect || null,
        icon: '⚔️',
        desc: 'Monstro de teste.'
    };
}

function makeDeck(extra = []) {
    const base = Array.from({ length: 12 }, (_, idx) =>
        makeMonster({ code: `m_base_${idx}`, name: `Base ${idx}`, level: 1, atk: 1200, def: 1000, element: 'neutral' })
    );
    return [...extra, ...base];
}

function createDuel({ playerHand = [], playerField = [], npcHand = [], npcField = [], aiProfile = 'balanced' } = {}) {
    const { State, Cards } = loadEngine();
    const state = State.createInitialState({
        playerName: 'Jogador',
        playerDeck: makeDeck(),
        npcProfile: { id: 1, name: 'NPC', title: 'Teste', level: 2, aiProfile, startingLp: 4000 },
        npcDeck: makeDeck()
    });
    state.players.player.hand = playerHand.map(c => Cards.createCardInstance(c));
    state.players.player.monsterZone = [null, null, null, null, null];
    for (let i = 0; i < playerField.length; i++) {
        if (!playerField[i]) continue;
        const inst = Cards.createCardInstance(playerField[i]);
        inst.position = playerField[i].position || 'ATK';
        inst.faceDown = Boolean(playerField[i].faceDown ?? (inst.position === 'DEF'));
        inst.summonedTurn = 0;
        inst.positionChangedTurn = 0;
        state.players.player.monsterZone[i] = inst;
    }

    state.players.npc.hand = npcHand.map(c => Cards.createCardInstance(c));
    state.players.npc.monsterZone = [null, null, null, null, null];
    for (let i = 0; i < npcField.length; i++) {
        if (!npcField[i]) continue;
        const inst = Cards.createCardInstance(npcField[i]);
        inst.position = npcField[i].position || 'ATK';
        inst.faceDown = Boolean(npcField[i].faceDown ?? (inst.position === 'DEF'));
        inst.summonedTurn = 0;
        inst.positionChangedTurn = 0;
        state.players.npc.monsterZone[i] = inst;
    }

    state.turnNumber = 2;
    state.activePlayer = 'player';
    state.phase = 'MAIN';
    return { state, engine: loadEngine() };
}

test('Nível 1: invoca livremente em ATK ou DEF sem exigir sacrifício', () => {
    const m1 = makeMonster({ code: 'm1', name: 'Soldado', level: 1, atk: 1500, def: 1200, element: 'fire' });
    const { state, engine } = createDuel({ playerHand: [m1] });

    const check = engine.Rules.canSummonMonster(state, 'player', 0);
    assert.equal(check.ok, true);
    assert.equal(check.requiredTributes, 0);

    const res = engine.Rules.summonMonster(state, 'player', 0, 'ATK');
    assert.equal(res.ok, true);
    assert.equal(state.players.player.monsterZone[res.slot].name, 'Soldado');
    assert.equal(state.players.player.hasSummonedThisTurn, true);
});

test('Nível 2: exige 1 sacrifício (ATK ou DEF Oculta), libera campo 5/5, destrói equipamento e não ativa on_destroy', () => {
    const engine = loadEngine();
    const m2 = makeMonster({ code: 'm2', name: 'Dragão Raro', level: 2, atk: 2100, def: 1600, element: 'fire' });

    // Sem monstro em campo: bloqueado
    const emptyCtx = createDuel({ playerHand: [m2] });
    const blocked = emptyCtx.engine.Rules.canSummonMonster(emptyCtx.state, 'player', 0);
    assert.equal(blocked.ok, false);
    assert.equal(blocked.requiredTributes, 1);
    assert.match(blocked.error, /1 monstro aliado/i);

    // Campo cheio (5/5) + monstro DEF oculta com equipamento e efeito on_destroy
    const fullField = [
        makeMonster({
            code: 'f0',
            name: 'Bomba Oculta',
            level: 1,
            element: 'water',
            position: 'DEF',
            faceDown: true,
            specialEffect: { trigger: 'on_destroy', action: 'damage_lp', value: 1000 }
        }),
        makeMonster({ code: 'f1', name: 'Aliado 1', level: 1, element: 'air' }),
        makeMonster({ code: 'f2', name: 'Aliado 2', level: 1, element: 'ice' }),
        makeMonster({ code: 'f3', name: 'Aliado 3', level: 1, element: 'light' }),
        makeMonster({ code: 'f4', name: 'Aliado 4', level: 1, element: 'shadow' })
    ];
    const fullCtx = createDuel({ playerHand: [m2], playerField: fullField });
    const equipCard = {
        instanceId: 'eq_1',
        id: 's_overload',
        code: 's_overload',
        name: 'Sobrecarga',
        type: 'equip',
        effectType: 'buff_atk',
        value: 500,
        faceDown: false,
        equippedTo: {
            ownerKey: 'player',
            slot: 0,
            instanceId: fullCtx.state.players.player.monsterZone[0].instanceId
        }
    };
    fullCtx.state.players.player.spellTrapZone[0] = equipCard;

    const npcLpBefore = fullCtx.state.players.npc.lp;
    const canWithTribute = fullCtx.engine.Rules.canSummonMonster(fullCtx.state, 'player', 0, [0]);
    assert.equal(canWithTribute.ok, true);
    assert.equal(canWithTribute.slot, 0);

    const res = fullCtx.engine.Rules.summonMonster(fullCtx.state, 'player', 0, 'DEF', [0]);
    assert.equal(res.ok, true);
    assert.equal(res.slot, 0);
    assert.equal(fullCtx.state.players.player.monsterZone[0].name, 'Dragão Raro');
    assert.equal(fullCtx.state.players.player.monsterZone[0].position, 'DEF');
    assert.equal(fullCtx.state.players.player.monsterZone[0].faceDown, true);
    // Sacrificado + Equipamento no cemitério
    assert.equal(fullCtx.state.players.player.spellTrapZone[0], null);
    const graveCodes = fullCtx.state.players.player.graveyard.map(c => c.code);
    assert.ok(graveCodes.includes('f0'));
    assert.ok(graveCodes.includes('s_overload'));
    // on_destroy NÃO foi disparado pelo sacrifício
    assert.equal(fullCtx.state.players.npc.lp, npcLpBefore);
    assert.ok(engine.Rules.getRequiredTributes(m2) === 1);
});

test('Nível 3: exige 2 sacrifícios elementais (mesmo elemento ou Neutro coringa)', () => {
    const fireL3 = makeMonster({ code: 'm3_fire', name: 'Dragão Ômega', level: 3, atk: 2500, def: 2000, element: 'fire' });
    const fireA = makeMonster({ code: 'fa', name: 'Fogo A', level: 1, element: 'fire' });
    const fireB = makeMonster({ code: 'fb', name: 'Fogo B', level: 1, element: 'fire' });
    const water = makeMonster({ code: 'wa', name: 'Água', level: 1, element: 'water' });
    const neutralA = makeMonster({ code: 'na', name: 'Neutro A', level: 1, element: 'neutral' });
    const neutralB = makeMonster({ code: 'nb', name: 'Neutro B', level: 1, element: 'neutral' });

    // Fogo + Água: insuficiente
    const badCtx = createDuel({ playerHand: [fireL3], playerField: [fireA, water] });
    const badCheck = badCtx.engine.Rules.canSummonMonster(badCtx.state, 'player', 0);
    assert.equal(badCheck.ok, false);
    assert.deepEqual(Array.from(badCheck.eligibleSlots), [0]);

    // Fogo + Fogo: válido
    const ffCtx = createDuel({ playerHand: [fireL3], playerField: [fireA, fireB] });
    assert.equal(ffCtx.engine.Rules.summonMonster(ffCtx.state, 'player', 0, 'ATK', [0, 0]).ok, false);
    assert.equal(ffCtx.engine.Rules.summonMonster(ffCtx.state, 'player', 0, 'ATK', [0]).ok, false);
    const ffRes = ffCtx.engine.Rules.summonMonster(ffCtx.state, 'player', 0, 'ATK', [0, 1]);
    assert.equal(ffRes.ok, true);
    assert.equal(ffCtx.state.players.player.graveyard.length, 2);

    // Fogo + Neutro: válido
    const fnCtx = createDuel({ playerHand: [fireL3], playerField: [fireA, neutralA] });
    assert.equal(fnCtx.engine.Rules.summonMonster(fnCtx.state, 'player', 0, 'ATK', [0, 1]).ok, true);

    // Neutro + Neutro: válido
    const nnCtx = createDuel({ playerHand: [fireL3], playerField: [neutralA, neutralB] });
    assert.equal(nnCtx.engine.Rules.summonMonster(nnCtx.state, 'player', 0, 'ATK', [0, 1]).ok, true);

    // Campo com Fogo + Água + Neutro: rejeita Água, aceita Fogo + Neutro
    const mixCtx = createDuel({ playerHand: [fireL3], playerField: [fireA, water, neutralA] });
    assert.equal(mixCtx.engine.Rules.summonMonster(mixCtx.state, 'player', 0, 'ATK', [0, 1]).ok, false);
    assert.equal(mixCtx.engine.Rules.summonMonster(mixCtx.state, 'player', 0, 'ATK', [0, 2]).ok, true);
});

test('IA (npcAI): sacrifica para Nível 2/3 quando vantajoso e evita sacrifício desvantajoso', async () => {
    // Caso 1: NPC tem 1 monstro fraco (1000/1000) e 1 Nível 2 (2100/1600) na mão -> sacrifica e invoca
    const goodCtx = createDuel({
        npcHand: [makeMonster({ code: 'n2', name: 'Dragão NPC', level: 2, atk: 2100, def: 1600, element: 'fire' })],
        npcField: [makeMonster({ code: 'weak', name: 'Fraco', level: 1, atk: 1000, def: 1000, element: 'neutral' })],
        aiProfile: 'aggressive'
    });
    goodCtx.state.activePlayer = 'npc';
    await goodCtx.engine.NpcAI.runNpcTurn(goodCtx.state, {
        onUpdate: () => {},
        onAskPlayerTrap: async () => null,
        onAfterSummon: () => {},
        onAfterSet: () => {},
        onBeforeSpell: async () => {},
        onAfterSpell: () => {},
        onAfterField: () => {},
        onBeforeAttack: async () => {},
        onAfterAttack: async () => {},
        delay: async () => {},
        isStale: () => false
    });
    assert.ok(goodCtx.state.players.npc.monsterZone.some(c => c && c.code === 'n2'));
    assert.ok(goodCtx.state.players.npc.graveyard.some(c => c.code === 'weak'));

    // Caso 2: NPC tem 2 monstros fortes (1800/1400 cada) e 1 Nível 3 (2400/1900) -> não desperdiça sacrifício
    const badCtx = createDuel({
        npcHand: [makeMonster({ code: 'n3', name: 'Titã NPC', level: 3, atk: 2400, def: 1900, element: 'electric' })],
        npcField: [
            makeMonster({ code: 's1', name: 'Forte 1', level: 1, atk: 1800, def: 1400, element: 'electric' }),
            makeMonster({ code: 's2', name: 'Forte 2', level: 1, atk: 1800, def: 1400, element: 'electric' })
        ],
        aiProfile: 'balanced'
    });
    badCtx.state.activePlayer = 'npc';
    await badCtx.engine.NpcAI.runNpcTurn(badCtx.state, {
        onUpdate: () => {},
        onAskPlayerTrap: async () => null,
        onAfterSummon: () => {},
        onAfterSet: () => {},
        onBeforeSpell: async () => {},
        onAfterSpell: () => {},
        onAfterField: () => {},
        onBeforeAttack: async () => {},
        onAfterAttack: async () => {},
        delay: async () => {},
        isStale: () => false
    });
    assert.equal(badCtx.state.players.npc.monsterZone.some(c => c && c.code === 'n3'), false);
});
