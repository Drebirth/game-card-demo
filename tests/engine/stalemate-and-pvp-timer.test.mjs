import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createDuelEngine } from '../../src/ws/engineHost.js';
import { createPvpSession } from '../../src/ws/pvpSession.js';

function createHeadlessEngineContext() {
    const ctx = vm.createContext({
        console, Math, Date, Object, Array, Number, String, Boolean, JSON, Map, Set, Promise, setTimeout, clearTimeout
    });
    ctx.globalThis = ctx;
    for (const file of [
        'public/js/data/cards.js',
        'public/js/engine/gameState.js',
        'public/js/engine/rules.js',
        'public/js/engine/npcAI.js'
    ]) {
        vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });
    }
    return ctx;
}

function makeMonster(id, atk, def, opts = {}) {
    return {
        id,
        instanceId: `inst_${id}`,
        code: id,
        name: opts.name || `Monstro ${id}`,
        type: 'monster',
        atk,
        def,
        element: opts.element || 'neutral',
        position: opts.position || 'DEF',
        faceDown: Boolean(opts.faceDown),
        hasAttacked: false,
        attacksUsedThisTurn: 0,
        summonedTurn: 1,
        positionChangedTurn: 1
    };
}

function makeLockedState(ctx, opts = {}) {
    const { State } = ctx.CardDuel;
    const state = State.createInitialState({
        mode: opts.mode || 'pve',
        playerName: 'Jogador',
        playerDeck: [],
        npcProfile: { id: 1, name: 'NPC Teste', startingLp: 4000, level: 1 },
        npcDeck: []
    });
    state.turnNumber = opts.turnNumber ?? 2;
    state.activePlayer = opts.activePlayer || 'player';
    state.phase = 'MAIN';
    state.players.player.deck = [];
    state.players.npc.deck = [];
    state.players.player.hand = [];
    state.players.npc.hand = [];
    state.players.player.lp = opts.playerLp ?? 4000;
    state.players.npc.lp = opts.npcLp ?? 4000;
    state.twist.available = Boolean(opts.twistAvailable);
    return state;
}

test('Empate técnico: ATK == DEF e ATK < DEF decidem por maior PV ou empate', () => {
    const ctx = createHeadlessEngineContext();
    const { Rules } = ctx.CardDuel;

    const s1 = makeLockedState(ctx, { playerLp: 2500, npcLp: 1800 });
    s1.players.player.monsterZone[0] = makeMonster('p1', 1500, 1500, { position: 'DEF' });
    s1.players.npc.monsterZone[0] = makeMonster('n1', 1500, 1500, { position: 'DEF' });
    assert.strictEqual(Rules.isTechnicalStalemate(s1), true);
    assert.strictEqual(Rules.checkGameOver(s1), 'player');
    assert.match(s1.winReason, /empate técnico/i);

    const s2 = makeLockedState(ctx, { playerLp: 1200, npcLp: 3000 });
    s2.players.player.monsterZone[0] = makeMonster('p2', 1000, 2000, { position: 'DEF' });
    s2.players.npc.monsterZone[0] = makeMonster('n2', 1400, 1800, { position: 'DEF' });
    assert.strictEqual(Rules.isTechnicalStalemate(s2), true);
    assert.strictEqual(Rules.checkGameOver(s2), 'npc');
    assert.match(s2.winReason, /empate técnico/i);

    const s3 = makeLockedState(ctx, { playerLp: 2000, npcLp: 2000 });
    s3.players.player.monsterZone[0] = makeMonster('p3', 1500, 1500, { position: 'DEF' });
    s3.players.npc.monsterZone[0] = makeMonster('n3', 1500, 1500, { position: 'DEF' });
    assert.strictEqual(Rules.checkGameOver(s3), 'draw');
    assert.match(s3.winReason, /empatados/i);
});

test('Empate técnico respeita vantagem elemental (+300), equipamento e campo', () => {
    const ctx = createHeadlessEngineContext();
    const { Rules } = ctx.CardDuel;

    // Fogo vs Gelo: +300 transforma 1500 vs 1600 em 1800 > 1600
    const sElem = makeLockedState(ctx);
    sElem.players.player.monsterZone[0] = makeMonster('p_fire', 1500, 1500, { element: 'fire', position: 'DEF' });
    sElem.players.npc.monsterZone[0] = makeMonster('n_ice', 1200, 1600, { element: 'ice', position: 'DEF' });
    assert.strictEqual(Rules.isTechnicalStalemate(sElem), false);

    // Magia de campo Fogo concede +300 ao monstro de Fogo
    const sField = makeLockedState(ctx);
    sField.players.player.monsterZone[0] = makeMonster('pf', 1500, 1500, { element: 'fire', position: 'DEF' });
    sField.players.npc.monsterZone[0] = makeMonster('nn', 1200, 1600, { element: 'neutral', position: 'DEF' });
    assert.strictEqual(Rules.isTechnicalStalemate(sField), true);
    sField.activeField = {
        ownerKey: 'player',
        card: { id: 'f1', type: 'field', element: 'fire', value: 300 }
    };
    assert.strictEqual(Rules.isTechnicalStalemate(sField), false);

    // Equipamento concede +400 ATK e quebra a trava
    const sEquip = makeLockedState(ctx);
    const pMon = makeMonster('pe', 1300, 1500, { position: 'ATK' });
    sEquip.players.player.monsterZone[0] = pMon;
    sEquip.players.player.spellTrapZone[0] = {
        id: 'eq1',
        type: 'equip',
        effectType: 'buff_atk',
        value: 400,
        faceDown: false,
        equippedTo: { ownerKey: 'player', slot: 0, cardId: pMon.instanceId }
    };
    sEquip.players.npc.monsterZone[0] = makeMonster('ne', 1200, 1600, { position: 'DEF' });
    assert.strictEqual(Rules.isTechnicalStalemate(sEquip), false);
});

test('Empate técnico verifica posição ATK, campo unilateral, magia baixada e troca para DEF', () => {
    const ctx = createHeadlessEngineContext();
    const { Rules } = ctx.CardDuel;

    // Monstro inimigo em ATK pode ser destruído (1800 > 1400), mesmo que sua DEF (2200) seja alta
    const sAtk = makeLockedState(ctx, { playerLp: 3000, npcLp: 2000 });
    sAtk.players.player.monsterZone[0] = makeMonster('pa', 1800, 1500, { position: 'ATK' });
    sAtk.players.npc.monsterZone[0] = makeMonster('na', 1400, 2200, { position: 'ATK' });
    assert.strictEqual(Rules.isTechnicalStalemate(sAtk), false);

    // Ao mudar o monstro do NPC para DEF, o campo trava imediatamente e encerra o duelo
    sAtk.activePlayer = 'npc';
    const chg = Rules.changeMonsterPosition(sAtk, 'npc', 0);
    assert.strictEqual(chg.ok, true);
    assert.strictEqual(sAtk.winner, 'player');
    assert.match(sAtk.winReason, /empate técnico/i);

    // Apenas um lado com monstro (pode atacar direto)
    const sOne = makeLockedState(ctx);
    sOne.players.player.monsterZone[0] = makeMonster('po', 1000, 1000, { position: 'ATK' });
    assert.strictEqual(Rules.isTechnicalStalemate(sOne), false);

    // Magia baixada utilizável impede empate técnico
    const sSpell = makeLockedState(ctx);
    sSpell.players.player.monsterZone[0] = makeMonster('ps', 1500, 1500, { position: 'DEF' });
    sSpell.players.npc.monsterZone[0] = makeMonster('ns', 1500, 1500, { position: 'DEF' });
    sSpell.players.player.spellTrapZone[0] = {
        id: 'sp1',
        type: 'spell',
        effectType: 'damage_lp',
        value: 500,
        faceDown: true
    };
    assert.strictEqual(Rules.isTechnicalStalemate(sSpell), false);
});

test('Empate técnico não interrompe Turno 5 de Reviravolta e avalia após pular ou resolver', () => {
    const ctx = createHeadlessEngineContext();
    const { Rules } = ctx.CardDuel;

    const s = makeLockedState(ctx, { turnNumber: 4, activePlayer: 'npc', playerLp: 2000, npcLp: 2500 });
    s.useDeckRules = true;
    // Deixa 1 carta no baralho do player apenas para avançar do turno 4 -> 5 com trava pós-compra ou sem baralho
    s.players.player.monsterZone[0] = makeMonster('pt5', 1500, 1500, { position: 'DEF' });
    s.players.npc.monsterZone[0] = makeMonster('nt5', 1500, 1500, { position: 'DEF' });
    // Para testar endTurn(4 -> 5) sem disparo antes de turnNumber === 5, deixamos magia/twist ou carta
    s.players.player.spellTrapZone[0] = { id: 'sp_temp', type: 'spell', faceDown: true };
    const endRes = Rules.endTurn(s);
    assert.strictEqual(endRes.ok, true);
    assert.strictEqual(s.turnNumber, 5);
    assert.strictEqual(s.twist.available, true);
    assert.strictEqual(s.winner, null);

    // Agora remove a magia e testa que enquanto twist.available === true não encerra
    s.players.player.spellTrapZone[0] = null;
    assert.strictEqual(Rules.isTechnicalStalemate(s), false);
    assert.strictEqual(Rules.checkGameOver(s), null);

    // Resolve Reviravolta de cura (+1000 PV para o jogador) — agora player fica com 3000 > 2500 e duelo encerra!
    const tRes = Rules.resolveTwist(s, 'player', 'heal_1000', { fixedRoll: 8 });
    assert.strictEqual(tRes.ok, true);
    assert.strictEqual(s.players.player.lp, 3000);
    assert.strictEqual(s.winner, 'player');
    assert.match(s.winReason, /empate técnico/i);

    // Também testa skipTwist no Turno 5
    const sSkip = makeLockedState(ctx, { turnNumber: 5, activePlayer: 'player', playerLp: 1000, npcLp: 1800, twistAvailable: true });
    sSkip.players.player.monsterZone[0] = makeMonster('ps5', 1500, 1500, { position: 'DEF' });
    sSkip.players.npc.monsterZone[0] = makeMonster('ns5', 1500, 1500, { position: 'DEF' });
    assert.strictEqual(Rules.checkGameOver(sSkip), null);
    const sk = Rules.skipTwist(sSkip, 'player');
    assert.strictEqual(sk.ok, true);
    assert.strictEqual(sSkip.winner, 'npc');
});

function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function makeSimpleDeck(count = 15) {
    const deck = [];
    for (let i = 0; i < count; i++) {
        deck.push({
            id: 100 + i,
            code: `m_${i}`,
            name: `Guerreiro ${i}`,
            type: 'monster',
            rarity: 'common',
            atk: 1500,
            def: 1500,
            element: 'neutral',
            icon: '⚔️',
            desc: 'Monstro de teste.'
        });
    }
    return deck;
}

function createTestSession(t, overrides = {}) {
    const engine = createDuelEngine();
    const sent = { player: [], npc: [] };
    const session = createPvpSession({
        roomCode: 'TST123',
        seatA: { user: { id: 1, username: 'alice', displayName: 'Alice' }, deck: makeSimpleDeck() },
        seatB: { user: { id: 2, username: 'bob', displayName: 'Bob' }, deck: makeSimpleDeck() },
        engine,
        turnTimeoutMs: overrides.turnTimeoutMs ?? 120,
        trapTimeoutMs: overrides.trapTimeoutMs ?? 120,
        graveyardTimeoutMs: overrides.graveyardTimeoutMs ?? 100,
        maxConsecutiveTimeouts: overrides.maxConsecutiveTimeouts ?? 3,
        reconnectTimeoutMs: 5000,
        onSend: (seatKey, payload) => {
            sent[seatKey].push(payload);
        }
    });
    t.after(() => session.destroy());
    return { session, sent, engine };
}

test('PvP Timer: envia turnTimer no MATCH_START, passa a vez e reseta ao expirar', async t => {
    const { session, sent } = createTestSession(t, { turnTimeoutMs: 120 });
    session.startMatch('player');

    const startMsg = sent.player.find(m => m.type === 'MATCH_START');
    assert.ok(startMsg?.state?.pvp?.turnTimer);
    assert.strictEqual(startMsg.state.pvp.turnTimer.durationMs, 120);
    assert.strictEqual(startMsg.state.pvp.turnTimer.paused, false);
    assert.strictEqual(session.getState().activePlayer, 'player');

    await wait(165);
    assert.strictEqual(session.getState().activePlayer, 'npc');
    assert.strictEqual(session.getState().turnNumber, 2);
    const timeoutEvents = sent.player.filter(m => m.type === 'TURN_TIMEOUT');
    assert.strictEqual(timeoutEvents.length, 1);
    assert.strictEqual(timeoutEvents[0].seat, 'player');
    assert.strictEqual(timeoutEvents[0].forfeit, false);
    assert.strictEqual(timeoutEvents[0].consecutiveTimeouts, 1);
});

test('PvP Timer: 3 timeouts consecutivos dão W.O. e ação manual zera o contador', async t => {
    const { session, sent } = createTestSession(t, { turnTimeoutMs: 70, maxConsecutiveTimeouts: 3 });
    session.startMatch('player');

    // Player timeout 1 (T1 -> T2)
    await wait(95);
    assert.strictEqual(session.getState().activePlayer, 'npc');
    // Bob faz ação manual rápida para passar logo e testar Alice
    session.handleAction('npc', { type: 'END_TURN' });
    assert.strictEqual(session.getState().activePlayer, 'player');

    // Alice faz uma invocação manual -> deve zerar seu contador de timeouts consecutivos
    session.handleAction('player', { type: 'SUMMON', handIndex: 0, position: 'ATK' });
    let lastSync = [...sent.player].reverse().find(m => m.type === 'STATE_SYNC');
    assert.strictEqual(lastSync.state.pvp.turnTimer.consecutiveTimeouts.player, 0);

    // Agora deixa Alice estourar 3 vezes seguidas (com Bob encerrando manualmente entre elas)
    await wait(95); // Alice 1/3
    assert.strictEqual(session.getState().activePlayer, 'npc');
    session.handleAction('npc', { type: 'END_TURN' });

    await wait(95); // Alice 2/3
    assert.strictEqual(session.getState().activePlayer, 'npc');
    session.handleAction('npc', { type: 'END_TURN' });

    await wait(95); // Alice 3/3 -> W.O.
    assert.strictEqual(session.getState().winner, 'npc');
    assert.match(session.getState().winReason, /W\.O\./);
    const woEvent = [...sent.player].reverse().find(m => m.type === 'TURN_TIMEOUT');
    assert.strictEqual(woEvent.forfeit, true);
});

test('PvP Timer: pausa durante Armadilha e Cemitério e retoma automaticamente', async t => {
    const { session, sent } = createTestSession(t, {
        turnTimeoutMs: 160,
        trapTimeoutMs: 140,
        graveyardTimeoutMs: 80
    });
    session.startMatch('player');

    // Prepara cenário de ataque com Armadilha pronta no Bob
    const st = session.getState();
    st.turnNumber = 2;
    st.phase = 'BATTLE';
    st.players.player.monsterZone[0] = makeMonster('atk_p', 1600, 1000, { position: 'ATK' });
    st.players.npc.monsterZone[0] = makeMonster('def_n', 1000, 1200, { position: 'DEF' });
    st.players.npc.spellTrapZone[0] = {
        id: 't1',
        code: 't_block',
        name: 'Escudo',
        type: 'trap',
        effectType: 'negate_attack',
        faceDown: true,
        setTurn: 1
    };

    session.handleAction('player', { type: 'DECLARE_ATTACK', attackerSlot: 0, targetSlot: 0 });
    const trapSync = [...sent.player].reverse().find(m => m.type === 'STATE_SYNC');
    assert.strictEqual(trapSync.state.pvp.turnTimer.paused, true);
    assert.strictEqual(trapSync.state.pvp.turnTimer.pauseReason, 'trap');

    // Responde armadilha -> retoma timer
    session.handleAction('npc', { type: 'TRAP_DECISION', slot: null });
    const resumeSync = [...sent.player].reverse().find(m => m.type === 'STATE_SYNC');
    assert.strictEqual(resumeSync.state.pvp.turnTimer.paused, false);
    assert.strictEqual(resumeSync.state.pvp.turnTimer.pauseReason, null);

    // Prepara cenário de Cemitério na Reviravolta e valida pausa + auto-resgate após graveyardTimeoutMs
    st.turnNumber = 5;
    st.phase = 'MAIN';
    st.twist.available = true;
    st.players.player.graveyard = [makeMonster('gy1', 1800, 1200)];
    st.players.npc.graveyard = [makeMonster('gy2', 1700, 1100)];
    const gyHandBefore = st.players.player.hand.length;
    const npcGyHandBefore = st.players.npc.hand.length;

    session.handleAction('player', { type: 'TWIST_SELECT', optionId: 'recover_graveyard' });
    const gySync = [...sent.player].reverse().find(m => m.type === 'STATE_SYNC');
    // Roll 5 anula (sem pendingGraveyard), senão pausa com 'graveyard'
    if (gySync.state.pvp.awaitingGraveyard) {
        assert.strictEqual(gySync.state.pvp.turnTimer.paused, true);
        assert.strictEqual(gySync.state.pvp.turnTimer.pauseReason, 'graveyard');
        await wait(120);
        const afterGySync = [...sent.player].reverse().find(m => m.type === 'STATE_SYNC');
        assert.strictEqual(afterGySync.state.pvp.awaitingGraveyard, false);
        assert.strictEqual(afterGySync.state.pvp.turnTimer.paused, false);
        assert.ok(
            st.players.player.hand.length === gyHandBefore + 1 ||
            st.players.npc.hand.length === npcGyHandBefore + 1
        );
    }
});
