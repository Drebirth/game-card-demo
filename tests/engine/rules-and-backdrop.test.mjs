import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function loadInto(ctx, filePath) {
    vm.runInContext(fs.readFileSync(filePath, 'utf8'), ctx, { filename: filePath });
}

function makeGrad() {
    return { addColorStop() {} };
}

function makeMockCanvasCtx() {
    return {
        globalCompositeOperation: 'source-over',
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        lineCap: 'butt',
        lineJoin: 'miter',
        clearRect() {},
        fillRect() {},
        beginPath() {},
        closePath() {},
        moveTo() {},
        lineTo() {},
        quadraticCurveTo() {},
        arc() {},
        ellipse() {},
        fill() {},
        stroke() {},
        save() {},
        restore() {},
        translate() {},
        rotate() {},
        setTransform() {},
        createRadialGradient: makeGrad,
        createLinearGradient: makeGrad
    };
}

function makeClassList() {
    const s = new Set();
    return {
        add(...xs) { xs.forEach(x => s.add(x)); },
        remove(...xs) { xs.forEach(x => s.delete(x)); },
        contains(x) { return s.has(x); },
        toggle(x, force) {
            if (force === undefined) {
                if (s.has(x)) { s.delete(x); return false; }
                s.add(x); return true;
            }
            if (force) s.add(x); else s.delete(x);
            return Boolean(force);
        }
    };
}

function makeEl(tag) {
    const attrs = new Map();
    const styles = new Map();
    const el = {
        tagName: tag.toUpperCase(),
        id: '',
        className: '',
        classList: makeClassList(),
        children: [],
        dataset: {},
        clientWidth: 640,
        clientHeight: 360,
        width: 0,
        height: 0,
        innerHTML: '',
        textContent: '',
        complete: false,
        naturalWidth: 0,
        src: '',
        style: {
            setProperty(k, v) { styles.set(k, v); },
            getPropertyValue(k) { return styles.get(k) || ''; },
            removeProperty(k) { styles.delete(k); }
        },
        setAttribute(k, v) { attrs.set(k, String(v)); },
        getAttribute(k) { return attrs.get(k) || null; },
        removeAttribute(k) { attrs.delete(k); if (k === 'src') el.src = ''; },
        appendChild(c) { el.children.push(c); return c; },
        insertBefore(c) { el.children.unshift(c); return c; },
        remove() {},
        getBoundingClientRect() { return { left: 10, top: 10, width: 90, height: 110, right: 100, bottom: 120 }; },
        getContext() { return makeMockCanvasCtx(); },
        querySelector(sel) {
            for (const c of el.children) {
                if (sel.startsWith('#') && c.id === sel.slice(1)) return c;
                if (sel.startsWith('.') && (c.className.split(/\s+/).includes(sel.slice(1)) || c.classList.contains(sel.slice(1)))) return c;
                const found = c.querySelector ? c.querySelector(sel) : null;
                if (found) return found;
            }
            return null;
        },
        querySelectorAll(sel) {
            const out = [];
            const visit = (n) => {
                for (const c of (n.children || [])) {
                    const match = sel.split(',').some(part => {
                        const p = part.trim();
                        return p.startsWith('.') && (c.className.split(/\s+/).includes(p.slice(1)) || c.classList.contains(p.slice(1)));
                    });
                    if (match) out.push(c);
                    visit(c);
                }
            };
            visit(el);
            return out;
        }
    };
    return el;
}

function createHeadlessEngineContext() {
    const ctx = vm.createContext({
        console, Math, Date, Object, Array, Number, String, Boolean, JSON, Map, Set, Promise, setTimeout, clearTimeout
    });
    ctx.globalThis = ctx;
    for (const file of [
        'public/js/data/cards.js',
        'public/js/engine/gameState.js',
        'public/js/engine/rules.js',
        'public/js/engine/npcAI.js',
        'public/js/ui/fieldBackdrop.js'
    ]) {
        loadInto(ctx, file);
    }
    return ctx;
}

function createMockDomEngineContext() {
    const arenaView = makeEl('div'); arenaView.id = 'view-arena';
    const boardEl = makeEl('div'); boardEl.className = 'arena-board-surface';
    const layerEl = makeEl('div'); layerEl.id = 'field-backdrop-layer'; layerEl.className = 'field-backdrop-layer';
    const imgEl = makeEl('img'); imgEl.id = 'field-backdrop-img'; imgEl.className = 'field-backdrop-img';
    const scrimEl = makeEl('div'); scrimEl.className = 'field-backdrop-scrim';
    const edgeEl = makeEl('div'); edgeEl.className = 'field-backdrop-edge';
    const canvasEl = makeEl('canvas'); canvasEl.id = 'field-backdrop-canvas'; canvasEl.className = 'field-backdrop-canvas';
    layerEl.appendChild(imgEl);
    layerEl.appendChild(scrimEl);
    layerEl.appendChild(edgeEl);
    layerEl.appendChild(canvasEl);
    boardEl.appendChild(layerEl);

    const slotEl = makeEl('div'); slotEl.className = 'zone-slot'; slotEl.dataset.index = '0';
    const vfxLayer = makeEl('div'); vfxLayer.id = 'vfx-layer';

    let nextRaf = 1;
    const activeRafs = new Set();

    const ctx = vm.createContext({
        console, Math, Date, Object, Array, Number, String, Boolean, JSON, Map, Set, Promise,
        setTimeout, clearTimeout,
        performance: { now: () => 100 },
        requestAnimationFrame() { const id = nextRaf++; activeRafs.add(id); return id; },
        cancelAnimationFrame(id) { activeRafs.delete(id); },
        window: null,
        document: {
            hidden: false,
            createElement: makeEl,
            addEventListener() {},
            getElementById(id) {
                if (id === 'view-arena') return arenaView;
                if (id === 'vfx-layer') return vfxLayer;
                if (id === 'field-backdrop-layer') return layerEl;
                if (id === 'field-backdrop-img') return imgEl;
                if (id === 'field-backdrop-canvas') return canvasEl;
                return null;
            },
            querySelector(sel) {
                if (sel === '.arena-board-surface') return boardEl;
                if (sel === '#player-monster-zone .zone-slot[data-index="0"]') return slotEl;
                return null;
            },
            querySelectorAll(sel) {
                if (sel === '.vfx-field-holo-layer') return boardEl.querySelectorAll('.vfx-field-holo-layer');
                return [];
            }
        }
    });
    ctx.window = ctx;
    ctx.globalThis = ctx;
    ctx.addEventListener = () => {};
    ctx.matchMedia = () => ({ matches: false });
    ctx.innerWidth = 1280;
    ctx.innerHeight = 800;
    ctx.devicePixelRatio = 1;

    for (const file of [
        'public/js/data/cards.js',
        'public/js/engine/gameState.js',
        'public/js/engine/rules.js',
        'public/js/engine/npcAI.js',
        'public/js/ui/fieldBackdrop.js',
        'public/js/ui/vfx.js'
    ]) {
        loadInto(ctx, file);
    }

    return { ctx, boardEl, imgEl, activeRafs };
}

test('FieldBackdrop opera em modo headless sem document', () => {
    const ctx = createHeadlessEngineContext();
    const FB = ctx.CardDuel.FieldBackdrop;
    assert.ok(FB, 'FieldBackdrop deve existir no namespace CardDuel');
    FB.sync({ activeField: { card: { element: 'fire', imageUrl: '/img/cards/f_volcanic_caldera.jpg' }, ownerKey: 'player' } });
    FB.clear();
    assert.strictEqual(FB.getActiveScene(), null);
});

test('FieldBackdrop suporta os 8 elementos e restaura globalCompositeOperation', () => {
    const ctx = createHeadlessEngineContext();
    const FB = ctx.CardDuel.FieldBackdrop;
    const expectedElems = ['fire', 'water', 'ice', 'air', 'electric', 'light', 'shadow', 'neutral'];
    assert.deepStrictEqual(FB.getSupportedElements().sort(), expectedElems.slice().sort());

    for (const el of expectedElems) {
        const scene = FB.ELEMENT_SCENES[el];
        const st = scene.init(400, 360, 1);
        const mockCtx = makeMockCanvasCtx();
        scene.draw(mockCtx, 400, 360, 1.5, 0.016, st);
        assert.strictEqual(mockCtx.globalCompositeOperation, 'source-over', `globalCompositeOperation nao restaurado em ${el}`);

        const stMob = scene.init(340, 300, 0.72);
        scene.draw(mockCtx, 340, 300, 2.0, 0.016, stMob);
        assert.strictEqual(mockCtx.globalCompositeOperation, 'source-over', `globalCompositeOperation mobile nao restaurado em ${el}`);
    }
});

test('FieldBackdrop e VFX gerenciam ciclo de vida do DOM sem .vfx-holo-emitter', () => {
    const { ctx, boardEl, imgEl, activeRafs } = createMockDomEngineContext();
    const FB = ctx.CardDuel.FieldBackdrop;
    const VFX = ctx.CardDuel.VFX;

    FB.sync({ activeField: { card: { name: 'Caldeira Vulcânica', element: 'fire', imageUrl: '/img/cards/f_volcanic_caldera.jpg' }, ownerKey: 'player' } });
    assert.ok(boardEl.classList.contains('has-active-field'));
    assert.strictEqual(boardEl.style.getPropertyValue('--field-border'), FB.ELEMENT_SCENES.fire.border);
    assert.strictEqual(imgEl.src, '/img/cards/f_volcanic_caldera.jpg');
    assert.ok(activeRafs.size >= 1);

    FB.sync({ activeField: { card: { name: 'Campo Custom', element: 'water', imageUrl: '' }, ownerKey: 'npc' } });
    assert.strictEqual(FB.getActiveScene().element, 'water');
    assert.strictEqual(boardEl.style.getPropertyValue('--field-border'), FB.ELEMENT_SCENES.water.border);
    assert.strictEqual(imgEl.src, '');

    FB.sync({ activeField: null });
    assert.ok(!boardEl.classList.contains('has-active-field'));
    assert.strictEqual(boardEl.style.getPropertyValue('--field-border'), '');
    assert.strictEqual(activeRafs.size, 0);

    const state = ctx.CardDuel.State.createInitialState();
    state.players.player.monsterZone[0] = {
        id: 'm1', name: 'Dragao', type: 'monster', atk: 2100, def: 1600,
        element: 'fire', position: 'ATK', faceDown: false
    };
    VFX.syncFieldHolograms(state);
    assert.strictEqual(boardEl.querySelectorAll('.vfx-holo-emitter').length, 0);
    assert.strictEqual(boardEl.querySelectorAll('.vfx-holo-stage').length, 1);

    let clearCalls = 0;
    const origClear = FB.clear;
    FB.clear = () => { clearCalls++; return origClear(); };
    VFX.clearAll();
    assert.strictEqual(clearCalls, 1);
});

test('Regras de Magia de Campo: ativar, substituir e dissipar', () => {
    const ctx = createHeadlessEngineContext();
    const { State, Rules } = ctx.CardDuel;
    const rState = State.createInitialState();
    const field1 = { id: 'f1', code: 'f_volcanic_caldera', name: 'Caldeira Vulcânica', type: 'field', element: 'fire', effectType: 'field_elemental', effectValue: 300 };
    const field2 = { id: 'f2', code: 'f_ocean_abyss', name: 'Abismo Oceânico', type: 'field', element: 'water', effectType: 'field_elemental', effectValue: 300 };
    const dispeller = { id: 'd1', code: 's_field_dispeller', name: 'Dissipador de Campo', type: 'spell', effectType: 'destroy_field', effectValue: 0 };

    rState.players.player.hand = [field1, dispeller];
    rState.players.npc.hand = [field2];

    const res1 = Rules.activateFieldSpell(rState, 'player', 0);
    assert.strictEqual(res1.ok, true);
    assert.strictEqual(rState.activeField.card.code, 'f_volcanic_caldera');

    rState.activePlayer = 'npc';
    const res2 = Rules.activateFieldSpell(rState, 'npc', 0);
    assert.strictEqual(res2.ok, true);
    assert.strictEqual(rState.activeField.card.code, 'f_ocean_abyss');
    assert.strictEqual(rState.players.player.graveyard.some(c => c.code === 'f_volcanic_caldera'), true);

    rState.activePlayer = 'player';
    const res3 = Rules.activateSpell(rState, 'player', 'hand', 0, null);
    assert.strictEqual(res3.ok, true);
    assert.strictEqual(rState.activeField, null);
    assert.strictEqual(rState.players.npc.graveyard.some(c => c.code === 'f_ocean_abyss'), true);
});

test('Regras de desistência: bloqueia fora do turno e encerra duelo corretamente', () => {
    const ctx = createHeadlessEngineContext();
    const { State, Rules } = ctx.CardDuel;

    assert.strictEqual(Rules.canConcedeDuel(null, 'player').ok, false);
    assert.strictEqual(Rules.concedeDuel(null, 'player').ok, false);

    const state = State.createInitialState();
    state.activePlayer = 'npc';
    assert.strictEqual(Rules.canConcedeDuel(state, 'player').ok, false);
    assert.strictEqual(Rules.concedeDuel(state, 'player').ok, false);
    assert.strictEqual(state.winner, null);

    state.activePlayer = 'player';
    state.selectedAttackerSlot = 2;
    state.pendingSpellAction = { source: 'hand', index: 0 };
    assert.strictEqual(Rules.canConcedeDuel(state, 'player').ok, true);

    const res = Rules.concedeDuel(state, 'player');
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.winner, 'npc');
    assert.strictEqual(state.winner, 'npc');
    assert.strictEqual(state.selectedAttackerSlot, null);
    assert.strictEqual(state.pendingSpellAction, null);
    assert.match(state.winReason, /desistiu/i);
    assert.strictEqual(state.logs[state.logs.length - 1].category, 'gameover');

    assert.strictEqual(Rules.canConcedeDuel(state, 'player').ok, false);
    assert.strictEqual(Rules.concedeDuel(state, 'player').ok, false);
});

test('IA justa (npcAI) não lê atributos ocultos de monstros faceDown nem mão oculta', async () => {
    const ctx = createHeadlessEngineContext();
    const { State, NpcAI } = ctx.CardDuel;
    const state = State.createInitialState();
    state.activePlayer = 'npc';
    state.turnNumber = 2;
    state.phase = 'MAIN';

    const violations = [];
    const wrapHiddenCard = (card, label) => new Proxy(card, {
        get(target, prop, receiver) {
            if (target.faceDown !== false && (prop === 'atk' || prop === 'def' || prop === 'name')) {
                violations.push(`${label}.${String(prop)}`);
            }
            return Reflect.get(target, prop, receiver);
        }
    });

    // Coloca monstro oculto em defesa no campo do jogador e mão oculta
    state.players.player.monsterZone[0] = wrapHiddenCard({
        id: 'p_hidden_def',
        code: 'm_titanium_golem',
        name: 'Golem de Titânio',
        type: 'monster',
        atk: 1200,
        def: 2600,
        element: 'neutral',
        position: 'DEF',
        faceDown: true
    }, 'field[0]');

    state.players.player.hand = [wrapHiddenCard({
        id: 'p_hand_secret',
        code: 'm_cyber_dragon',
        name: 'Dragão Cibernético',
        type: 'monster',
        atk: 2100,
        def: 1600,
        element: 'fire',
        faceDown: true
    }, 'hand[0]')];

    // NPC tem 1 monstro em ATK para testar decisão de alvo (sem disparar combate real que vira faceDown)
    state.players.npc.monsterZone[0] = {
        id: 'n_atk',
        code: 'm_swift_drone',
        name: 'Drone Veloz',
        type: 'monster',
        atk: 1500,
        def: 900,
        element: 'air',
        position: 'ATK',
        faceDown: false,
        canAttack: true,
        hasAttacked: false
    };
    state.players.npc.hand = [];
    state.players.npc.deck = [{
        id: 'n_d1', code: 'm_swift_drone', name: 'Drone', type: 'monster', atk: 1000, def: 800, element: 'air'
    }];

    // Em modo headless NpcAI executa o turno e retorna sem erro;
    // validamos antes de qualquer ataque via onBeforeAttack (quando faceDown ainda é true)
    await NpcAI.runNpcTurn(state, {
        onBeforeAttack: () => {
            assert.deepStrictEqual(violations, [], `IA leu propriedades ocultas antes do combate: ${violations.join(', ')}`);
        }
    });
    assert.deepStrictEqual(violations.filter(v => v.startsWith('hand[')), [], `IA leu mão oculta: ${violations.join(', ')}`);
});
