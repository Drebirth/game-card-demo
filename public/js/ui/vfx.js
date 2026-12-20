(function () {
    'use strict';

    const root = typeof window !== 'undefined' ? window : globalThis;
    root.CardDuel = root.CardDuel || {};

    const SPEED_KEY = 'card_duel_vfx_speed';
    let speedMultiplier = readSpeedPref();

    const ELEMENT_COLORS = {
        fire: '#f97316',
        water: '#0ea5e9',
        ice: '#67e8f9',
        air: '#34d399',
        electric: '#facc15',
        light: '#fde68a',
        shadow: '#a855f7',
        neutral: '#94a3b8'
    };

    const VARIANT_COLORS = {
        attack: '#fbbf24',
        direct: '#ef4444',
        epic: '#38bdf8',
        spell: '#22d3ee',
        equip: '#14b8a6',
        field: '#38bdf8',
        trap: '#e879f9',
        heal: '#4ade80',
        damage: '#f87171',
        destroy: '#fb7185',
        shield: '#60a5fa',
        special: '#f59e0b'
    };

    let canvasEl = null;
    let canvasCtx = null;
    let rafId = null;
    let lastFrameTime = 0;
    const canvasParticles = [];
    const canvasBolts = [];
    const lpAnimFrames = { player: null, npc: null };
    const pendingAttackCache = new Map();
    const pendingSpellDestroyCache = new Map();
    const pendingSlotDestroyCache = new Map();
    const persistentHolos = new Map();
    const suppressedFieldHoloKeys = new Set();
    let fieldHoloLayerEl = null;
    let fieldHoloResizeBound = false;
    let fieldHoloResizeRaf = null;
    const activeTimers = new Set();

    function registerTimer(fn, ms) {
        const id = setTimeout(() => {
            activeTimers.delete(id);
            fn();
        }, ms);
        activeTimers.add(id);
        return id;
    }

    function readSpeedPref() {
        try {
            if (typeof localStorage !== 'undefined' && localStorage.getItem(SPEED_KEY) === '2') {
                return 2;
            }
        } catch {
            // Ignora indisponibilidade de storage
        }
        return 1;
    }

    function saveSpeedPref(val) {
        try {
            if (typeof localStorage !== 'undefined') {
                localStorage.setItem(SPEED_KEY, String(val));
            }
        } catch {
            // Ignora indisponibilidade de storage
        }
    }

    function getSpeedMultiplier() {
        return speedMultiplier;
    }

    function toggleSpeed() {
        speedMultiplier = speedMultiplier === 2 ? 1 : 2;
        saveSpeedPref(speedMultiplier);
        return speedMultiplier;
    }

    function scaleMs(ms) {
        return Math.max(20, Math.round(ms / speedMultiplier));
    }

    function wait(ms) {
        return new Promise(resolve => setTimeout(resolve, scaleMs(ms)));
    }

    function getSfx() {
        return root.CardDuel.SFX || null;
    }

    function hasDom() {
        return typeof document !== 'undefined';
    }

    function getLayer() {
        if (!hasDom()) return null;
        return document.getElementById('vfx-layer');
    }

    function getOpponentKey(key) {
        return key === 'player' ? 'npc' : 'player';
    }

    function getMonsterSlotEl(ownerKey, slot) {
        if (!hasDom() || slot === null || slot === undefined) return null;
        return document.querySelector(`#${ownerKey}-monster-zone .zone-slot[data-index="${slot}"]`);
    }

    function getSpellSlotEl(ownerKey, slot) {
        if (!hasDom() || slot === null || slot === undefined) return null;
        return document.querySelector(`#${ownerKey}-spell-zone .zone-slot[data-index="${slot}"]`);
    }

    function getFieldSlotEl() {
        if (!hasDom()) return null;
        return document.getElementById('arena-field-slot');
    }

    function getHudEl(ownerKey) {
        if (!hasDom()) return null;
        return document.querySelector(`.hud-${ownerKey}`);
    }

    function getLpEl(ownerKey) {
        if (!hasDom()) return null;
        return document.getElementById(`${ownerKey}-lp-value`);
    }

    function getDeckPileEl(ownerKey) {
        if (!hasDom()) return null;
        return document.getElementById(`${ownerKey}-deck-pile`) || getHudEl(ownerKey);
    }

    function getRectCenter(rect) {
        return {
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2
        };
    }

    function getCenter(el) {
        if (!el || typeof el.getBoundingClientRect !== 'function') {
            const w = typeof window !== 'undefined' ? window.innerWidth : 800;
            const h = typeof window !== 'undefined' ? window.innerHeight : 600;
            return { x: w / 2, y: h / 2 };
        }
        return getRectCenter(el.getBoundingClientRect());
    }

    function ensureCanvas() {
        if (!hasDom() || typeof window === 'undefined') return null;
        const layer = getLayer();
        if (!layer) return null;

        if (!canvasEl || !layer.contains(canvasEl)) {
            canvasEl = document.createElement('canvas');
            canvasEl.className = 'vfx-canvas';
            layer.appendChild(canvasEl);
            canvasCtx = canvasEl.getContext('2d');
        }

        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = window.innerWidth || 800;
        const h = window.innerHeight || 600;
        if (canvasEl.width !== Math.floor(w * dpr) || canvasEl.height !== Math.floor(h * dpr)) {
            canvasEl.width = Math.floor(w * dpr);
            canvasEl.height = Math.floor(h * dpr);
            canvasEl.style.width = w + 'px';
            canvasEl.style.height = h + 'px';
            if (canvasCtx) {
                canvasCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
            }
        }
        return canvasCtx;
    }

    function ensureCanvasLoop() {
        if (rafId !== null || typeof requestAnimationFrame !== 'function') return;
        lastFrameTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
        rafId = requestAnimationFrame(stepCanvas);
    }

    function buildBoltPoints(x1, y1, x2, y2) {
        const pts = [{ x: x1, y: y1 }];
        const dx = x2 - x1;
        const dy = y2 - y1;
        const dist = Math.hypot(dx, dy) || 1;
        const nx = -dy / dist;
        const ny = dx / dist;
        const segments = 7;

        for (let i = 1; i < segments; i++) {
            const t = i / segments;
            const jitter = (Math.random() - 0.5) * Math.min(28, dist * 0.14);
            pts.push({
                x: x1 + dx * t + nx * jitter,
                y: y1 + dy * t + ny * jitter
            });
        }
        pts.push({ x: x2, y: y2 });
        return pts;
    }

    function stepCanvas(now) {
        const ctx = ensureCanvas();
        if (!ctx) {
            rafId = null;
            return;
        }

        const dt = Math.min(0.05, Math.max(0.008, (now - lastFrameTime) / 1000)) * speedMultiplier;
        lastFrameTime = now;

        const w = window.innerWidth || 800;
        const h = window.innerHeight || 600;
        ctx.clearRect(0, 0, w, h);

        // Desenha raios elétricos
        for (let i = canvasBolts.length - 1; i >= 0; i--) {
            const b = canvasBolts[i];
            b.elapsed += dt * 1000;
            const alpha = Math.max(0, 1 - b.elapsed / b.duration);
            if (alpha <= 0) {
                canvasBolts.splice(i, 1);
                continue;
            }
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.strokeStyle = b.color;
            ctx.shadowColor = b.color;
            ctx.shadowBlur = 14;
            ctx.lineWidth = b.lineWidth || 2.6;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            ctx.moveTo(b.points[0].x, b.points[0].y);
            for (let k = 1; k < b.points.length; k++) {
                ctx.lineTo(b.points[k].x, b.points[k].y);
            }
            ctx.stroke();

            if (!b.noCore) {
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 1;
                ctx.stroke();
            }
            ctx.restore();
        }

        // Atualiza e desenha partículas / estilhaços
        for (let i = canvasParticles.length - 1; i >= 0; i--) {
            const p = canvasParticles[i];
            p.life -= dt;
            if (p.life <= 0) {
                canvasParticles.splice(i, 1);
                continue;
            }

            if (p.swirl) {
                p.angle += (p.angularVel || 4) * dt;
                p.radius = Math.max(2, (p.radius || 12) - (p.radialShrink || 16) * dt);
                p.y += p.vy * dt;
                p.x = (p.swirlCx || p.x) + Math.cos(p.angle) * p.radius;
            } else if (p.sway) {
                p.age = (p.age || 0) + dt;
                p.x += (p.vx + Math.sin(p.age * (p.swayFreq || 6) + (p.phase || 0)) * (p.swayAmp || 20)) * dt;
                p.y += p.vy * dt;
            } else if (p.pullTo) {
                const strength = p.pullTo.strength || 16;
                p.vx += (p.pullTo.x - p.x) * strength * dt;
                p.vy += (p.pullTo.y - p.y) * strength * dt;
                p.vx *= 0.92;
                p.vy *= 0.92;
                p.x += p.vx * dt;
                p.y += p.vy * dt;
            } else {
                p.x += p.vx * dt;
                p.y += p.vy * dt;
                p.vx *= p.drag;
                p.vy = p.vy * p.drag + p.gravity * dt;
            }
            p.rot += (p.vRot || 0) * dt;

            const alpha = Math.max(0, p.life / p.maxLife);
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.fillStyle = p.color;
            ctx.shadowColor = p.color;
            ctx.shadowBlur = p.shard ? 10 : 8;
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot || 0);

            if (p.shape === 'bubble') {
                ctx.strokeStyle = p.color;
                ctx.lineWidth = 1.4;
                ctx.fillStyle = 'rgba(186, 230, 253, 0.22)';
                ctx.beginPath();
                ctx.arc(0, 0, p.size, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(-p.size * 0.3, -p.size * 0.3, p.size * 0.26, 0, Math.PI * 2);
                ctx.fill();
            } else if (p.shape === 'star') {
                const r = p.size;
                ctx.beginPath();
                ctx.moveTo(0, -r);
                ctx.lineTo(r * 0.28, -r * 0.28);
                ctx.lineTo(r, 0);
                ctx.lineTo(r * 0.28, r * 0.28);
                ctx.lineTo(0, r);
                ctx.lineTo(-r * 0.28, r * 0.28);
                ctx.lineTo(-r, 0);
                ctx.lineTo(-r * 0.28, -r * 0.28);
                ctx.closePath();
                ctx.fill();
            } else if (p.shape === 'diamond') {
                const r = p.size;
                ctx.beginPath();
                ctx.moveTo(0, -r);
                ctx.lineTo(r * 0.72, 0);
                ctx.lineTo(0, r);
                ctx.lineTo(-r * 0.72, 0);
                ctx.closePath();
                ctx.fill();
            } else if (p.shape === 'streak') {
                ctx.fillRect(-p.size * 0.5, -1, p.size, 2);
            } else if (p.shard) {
                ctx.beginPath();
                ctx.moveTo(-p.size, -p.size * 0.5);
                ctx.lineTo(p.size * 0.8, -p.size * 0.7);
                ctx.lineTo(p.size * 0.4, p.size * 0.8);
                ctx.closePath();
                ctx.fill();
            } else {
                ctx.beginPath();
                ctx.arc(0, 0, p.size, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        }

        if (canvasParticles.length > 0 || canvasBolts.length > 0) {
            rafId = requestAnimationFrame(stepCanvas);
        } else {
            ctx.clearRect(0, 0, w, h);
            rafId = null;
        }
    }

    function spawnCanvasBurst(x, y, variant, count = 26) {
        if (!hasDom() || typeof requestAnimationFrame !== 'function') return;
        ensureCanvas();
        const color = VARIANT_COLORS[variant] || VARIANT_COLORS.attack;
        for (let i = 0; i < count; i++) {
            const angle = (Math.PI * 2 * i) / count + (Math.random() * 0.4 - 0.2);
            const speed = 130 + Math.random() * 240;
            const maxLife = 0.28 + Math.random() * 0.24;
            canvasParticles.push({
                x,
                y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                drag: 0.92,
                gravity: 140,
                size: 2.2 + Math.random() * 2.6,
                rot: 0,
                vRot: 0,
                life: maxLife,
                maxLife,
                color,
                shard: false
            });
        }
        ensureCanvasLoop();
    }

    function spawnCanvasBolt(x1, y1, x2, y2, variant, durationMs = 260) {
        if (!hasDom() || typeof requestAnimationFrame !== 'function') return;
        ensureCanvas();
        const color = VARIANT_COLORS[variant] || VARIANT_COLORS.attack;
        canvasBolts.push({
            points: buildBoltPoints(x1, y1, x2, y2),
            color,
            elapsed: 0,
            duration: durationMs
        });
        ensureCanvasLoop();
    }

    function addCanvasParticles(list) {
        if (!hasDom() || typeof requestAnimationFrame !== 'function' || !Array.isArray(list) || list.length === 0) {
            return;
        }
        ensureCanvas();
        for (let i = 0; i < list.length; i++) {
            canvasParticles.push(list[i]);
        }
        ensureCanvasLoop();
    }

    function addCanvasBolts(list) {
        if (!hasDom() || typeof requestAnimationFrame !== 'function' || !Array.isArray(list) || list.length === 0) {
            return;
        }
        ensureCanvas();
        for (let i = 0; i < list.length; i++) {
            canvasBolts.push(list[i]);
        }
        ensureCanvasLoop();
    }

    function spawnCanvasShatter(x, y, variant = 'destroy', count = 22) {
        if (!hasDom() || typeof requestAnimationFrame !== 'function') return;
        ensureCanvas();
        const primary = VARIANT_COLORS[variant] || VARIANT_COLORS.destroy;
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 110 + Math.random() * 260;
            const maxLife = 0.36 + Math.random() * 0.26;
            canvasParticles.push({
                x: x + (Math.random() - 0.5) * 32,
                y: y + (Math.random() - 0.5) * 42,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 40,
                drag: 0.94,
                gravity: 260,
                size: 4 + Math.random() * 5,
                rot: Math.random() * Math.PI,
                vRot: (Math.random() - 0.5) * 14,
                life: maxLife,
                maxLife,
                color: i % 3 === 0 ? '#e2e8f0' : primary,
                shard: true
            });
        }
        ensureCanvasLoop();
    }

    function restoreHiddenCards() {
        if (!hasDom()) return;
        document.querySelectorAll('.vfx-card-hidden').forEach(node => {
            node.classList.remove('vfx-card-hidden');
        });
        document.querySelectorAll('.vfx-card-landed').forEach(node => {
            node.classList.remove('vfx-card-landed');
        });
    }

    function clearAll() {
        pendingAttackCache.clear();
        pendingSpellDestroyCache.clear();
        pendingSlotDestroyCache.clear();
        clearFieldHolograms();
        if (root.CardDuel.VFXEngine && typeof root.CardDuel.VFXEngine.clearAll === 'function') {
            root.CardDuel.VFXEngine.clearAll();
        }
        activeTimers.forEach(id => clearTimeout(id));
        activeTimers.clear();
        canvasParticles.length = 0;
        canvasBolts.length = 0;

        if (rafId !== null && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
        ['player', 'npc'].forEach(side => {
            if (lpAnimFrames[side] !== null && typeof cancelAnimationFrame === 'function') {
                cancelAnimationFrame(lpAnimFrames[side]);
                lpAnimFrames[side] = null;
            }
        });

        if (!hasDom()) return;
        restoreHiddenCards();

        const layer = getLayer();
        if (layer) {
            layer.innerHTML = '';
        }
        canvasEl = null;
        canvasCtx = null;

        const arena = document.querySelector('.arena-column');
        if (arena) {
            arena.classList.remove('vfx-arena-shake');
        }

        const transientClasses = [
            'vfx-hud-damage',
            'vfx-hud-heal',
            'vfx-lunge-up',
            'vfx-lunge-down',
            'vfx-slot-summon',
            'vfx-slot-set',
            'vfx-slot-trap-flash',
            'vfx-slot-buff',
            'vfx-holo-source-active'
        ];
        document.querySelectorAll(transientClasses.map(c => '.' + c).join(',')).forEach(node => {
            node.classList.remove(...transientClasses);
        });
    }

    function pulseClass(el, className, durationMs) {
        if (!el || !hasDom()) return;
        el.classList.remove(className);
        void el.offsetWidth;
        el.classList.add(className);
        setTimeout(() => {
            el.classList.remove(className);
        }, scaleMs(durationMs || 600));
    }

    function shakeArena() {
        if (!hasDom()) return;
        pulseClass(document.querySelector('.arena-column'), 'vfx-arena-shake', 380);
    }

    function flashScreen(variant = 'direct') {
        const layer = getLayer();
        if (!layer) return;
        const flash = document.createElement('div');
        flash.className = `vfx-screen-flash vfx-flash-${variant}`;
        flash.style.animationDuration = `${scaleMs(320)}ms`;
        layer.appendChild(flash);
        setTimeout(() => flash.remove(), scaleMs(360));
    }

    function spawnFloatingText(x, y, text, variant) {
        const layer = getLayer();
        if (!layer) return;

        const el = document.createElement('div');
        el.className = `vfx-float-text vfx-float-${variant || 'damage'}`;
        el.textContent = text;
        el.style.left = `${x}px`;
        el.style.top = `${y}px`;
        el.style.animationDuration = `${scaleMs(950)}ms`;
        layer.appendChild(el);

        setTimeout(() => el.remove(), scaleMs(980));
    }

    function spawnImpactBurst(x, y, variant) {
        const layer = getLayer();
        if (!layer) return;

        const colorClass = `vfx-color-${variant || 'attack'}`;
        const ring = document.createElement('div');
        ring.className = `vfx-impact-ring ${colorClass}`;
        ring.style.left = `${x}px`;
        ring.style.top = `${y}px`;
        ring.style.animationDuration = `${scaleMs(480)}ms`;
        layer.appendChild(ring);
        setTimeout(() => ring.remove(), scaleMs(520));

        spawnCanvasBurst(x, y, variant, 24);
    }

    function spawnSlash(x, y, variant = 'attack') {
        const layer = getLayer();
        if (!layer) return;

        const slash = document.createElement('div');
        slash.className = `vfx-slash vfx-slash-${variant}`;
        slash.style.left = `${x}px`;
        slash.style.top = `${y}px`;
        slash.style.animationDuration = `${scaleMs(340)}ms`;
        slash.innerHTML =
            '<svg viewBox="0 0 140 140" width="140" height="140" aria-hidden="true">' +
            '<path d="M18 118 Q68 58 122 20" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" />' +
            '<path d="M26 112 Q70 60 116 26" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" />' +
            '</svg>';
        layer.appendChild(slash);
        setTimeout(() => slash.remove(), scaleMs(380));
    }

    function spawnShieldBarrier(x, y) {
        const layer = getLayer();
        if (!layer) return;
        const shield = document.createElement('div');
        shield.className = 'vfx-shield-barrier';
        shield.style.left = `${x}px`;
        shield.style.top = `${y}px`;
        shield.style.animationDuration = `${scaleMs(480)}ms`;
        shield.textContent = '🛡️';
        layer.appendChild(shield);
        setTimeout(() => shield.remove(), scaleMs(520));
    }

    function spawnShatterGhost(snapshot) {
        const layer = getLayer();
        if (!layer || !snapshot || !snapshot.rect) return;

        const ghost = document.createElement('div');
        ghost.className = 'vfx-shatter-ghost ' + (snapshot.className || 'card card-monster');
        ghost.style.left = `${snapshot.rect.left}px`;
        ghost.style.top = `${snapshot.rect.top}px`;
        ghost.style.width = `${snapshot.rect.width}px`;
        ghost.style.height = `${snapshot.rect.height}px`;
        ghost.style.animationDuration = `${scaleMs(440)}ms`;
        ghost.innerHTML = snapshot.html || '';
        layer.appendChild(ghost);

        const c = getRectCenter(snapshot.rect);
        spawnCanvasShatter(c.x, c.y, 'destroy', 24);
        registerTimer(() => ghost.remove(), scaleMs(470));
    }

    function detectElementFromSlot(slotEl) {
        if (!slotEl || typeof slotEl.querySelector !== 'function') return null;
        const badge = slotEl.querySelector('.card-element-badge');
        if (!badge || !badge.className) return null;
        const match = badge.className.match(/element-([a-z]+)/i);
        return match ? match[1].toLowerCase() : null;
    }

    function buildCardVisualFromData(rect, card) {
        if (!rect || !card) return null;
        const cardsApi = root.CardDuel.Cards;
        const elemMeta = cardsApi && cardsApi.getElementMeta
            ? cardsApi.getElementMeta(card.element)
            : { code: card.element || 'neutral', icon: '⚪' };

        if (!hasDom()) {
            return {
                rect,
                className: 'card card-monster',
                html: '',
                element: elemMeta.code
            };
        }

        const wrap = document.createElement('div');
        const header = document.createElement('div');
        header.className = 'card-header';
        const dot = document.createElement('span');
        dot.className = 'card-type-dot';
        dot.textContent = 'Monstro';
        const badges = document.createElement('span');
        badges.className = 'card-header-badges';
        const elemBadge = document.createElement('span');
        elemBadge.className = `card-element-badge element-${elemMeta.code}`;
        elemBadge.textContent = elemMeta.icon || '⚪';
        badges.appendChild(elemBadge);
        header.appendChild(dot);
        header.appendChild(badges);
        wrap.appendChild(header);

        if (card.imageUrl) {
            const img = document.createElement('img');
            img.className = 'card-art';
            img.src = card.imageUrl;
            img.alt = card.name || '';
            wrap.appendChild(img);
        } else {
            const icon = document.createElement('div');
            icon.className = 'card-icon';
            icon.textContent = card.icon || '✦';
            wrap.appendChild(icon);
        }

        const name = document.createElement('div');
        name.className = 'card-name';
        name.textContent = card.name || '';
        wrap.appendChild(name);

        const stats = document.createElement('div');
        stats.className = 'card-stats';
        const atk = document.createElement('span');
        atk.className = 'stat-atk';
        atk.textContent = `ATK ${card.atk ?? 0}`;
        const def = document.createElement('span');
        def.className = 'stat-def';
        def.textContent = `DEF ${card.def ?? 0}`;
        stats.appendChild(atk);
        stats.appendChild(def);
        wrap.appendChild(stats);

        return {
            rect,
            className: 'card card-monster',
            html: wrap.innerHTML,
            element: elemMeta.code
        };
    }

    function cacheDestroySnapshot(ownerKey, slot, card = null) {
        if (!hasDom() || !ownerKey || slot === null || slot === undefined) return null;
        const slotEl = getMonsterSlotEl(ownerKey, slot);
        if (!slotEl) return null;
        const captured = captureCardVisual(slotEl);
        const vis = captured && captured.html
            ? { ...captured, element: (card && card.element) || captured.element || 'neutral' }
            : (card ? buildCardVisualFromData(slotEl.getBoundingClientRect(), card) : captured);
        pendingSlotDestroyCache.set(`${ownerKey}:${slot}`, {
            vis,
            card: card ? { ...card } : null
        });
        return vis;
    }

    function consumeCachedDestroySnapshot(ownerKey, slot, fallbackCard = null) {
        const key = `${ownerKey}:${slot}`;
        const cached = pendingSlotDestroyCache.get(key);
        pendingSlotDestroyCache.delete(key);
        if (cached && cached.vis) {
            return cached.vis;
        }
        const slotEl = getMonsterSlotEl(ownerKey, slot);
        if (!slotEl || typeof slotEl.getBoundingClientRect !== 'function') return null;
        if (fallbackCard) {
            return buildCardVisualFromData(slotEl.getBoundingClientRect(), fallbackCard);
        }
        return captureCardVisual(slotEl);
    }

    function playElementalDestroy(snapshot, element, fallbackPoint) {
        if (!hasDom()) return null;
        const layer = getLayer();
        const elementalVfx = root.CardDuel.ElementalDestroyVFX;
        const resolvedElement = element || (snapshot && snapshot.element) || 'neutral';

        if (elementalVfx && elementalVfx.play && layer && snapshot && snapshot.rect) {
            return elementalVfx.play({
                layer,
                snapshot,
                element: resolvedElement,
                scaleMs,
                addParticles: addCanvasParticles,
                addBolts: addCanvasBolts,
                registerTimer
            });
        }

        if (snapshot && snapshot.rect) {
            spawnShatterGhost(snapshot);
            return null;
        }

        if (fallbackPoint) {
            spawnCanvasShatter(fallbackPoint.x, fallbackPoint.y, 'destroy', 22);
        }
        return null;
    }

    function spawnBeam(x1, y1, x2, y2, variant, durationMs = 340) {
        const layer = getLayer();
        if (!layer) return;

        const dur = scaleMs(durationMs);
        spawnCanvasBolt(x1, y1, x2, y2, variant, dur);

        const dx = x2 - x1;
        const dy = y2 - y1;
        const length = Math.max(20, Math.hypot(dx, dy));
        const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
        const type = variant || 'attack';

        const beam = document.createElement('div');
        beam.className = `vfx-beam vfx-beam-${type}`;
        beam.style.left = `${x1}px`;
        beam.style.top = `${y1}px`;
        beam.style.width = `${length}px`;
        beam.style.transform = `translateY(-50%) rotate(${angle}deg)`;
        beam.style.animationDuration = `${dur}ms`;
        layer.appendChild(beam);

        const orb = document.createElement('div');
        orb.className = `vfx-orb vfx-beam-${type}`;
        orb.style.left = `${x1}px`;
        orb.style.top = `${y1}px`;
        orb.style.setProperty('--tx', `${dx}px`);
        orb.style.setProperty('--ty', `${dy}px`);
        orb.style.animationDuration = `${dur}ms`;
        layer.appendChild(orb);

        setTimeout(() => {
            beam.remove();
            orb.remove();
        }, dur + 80);
    }

    function animateLpChange(side, fromLp, toLp) {
        if (!hasDom()) return;
        const el = getLpEl(side);
        if (!el) return;

        if (lpAnimFrames[side] !== null && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(lpAnimFrames[side]);
            lpAnimFrames[side] = null;
        }

        if (typeof requestAnimationFrame !== 'function' || fromLp === toLp) {
            el.textContent = String(toLp);
            return;
        }

        const duration = scaleMs(360);
        const start = typeof performance !== 'undefined' ? performance.now() : Date.now();

        const tick = now => {
            const progress = Math.min(1, (now - start) / duration);
            const eased = 1 - Math.pow(1 - progress, 3);
            el.textContent = String(Math.round(fromLp + (toLp - fromLp) * eased));
            if (progress < 1) {
                lpAnimFrames[side] = requestAnimationFrame(tick);
            } else {
                el.textContent = String(toLp);
                lpAnimFrames[side] = null;
            }
        };

        el.textContent = String(fromLp);
        lpAnimFrames[side] = requestAnimationFrame(tick);
    }

    function playBanner(card, headingText, variant, durationMs = 680) {
        const layer = getLayer();
        if (!layer || !card) return;

        const dur = scaleMs(durationMs);
        const banner = document.createElement('div');
        banner.className = `vfx-banner vfx-banner-${variant || 'spell'}`;
        banner.style.animationDuration = `${dur}ms`;

        const heading = document.createElement('div');
        heading.className = 'vfx-banner-heading';
        heading.textContent = headingText;

        const body = document.createElement('div');
        body.className = 'vfx-banner-body';

        const icon = document.createElement('div');
        icon.className = 'vfx-banner-icon';
        icon.textContent = card.icon || '✦';

        const info = document.createElement('div');
        info.className = 'vfx-banner-info';

        const name = document.createElement('div');
        name.className = 'vfx-banner-name';
        name.textContent = card.name;

        const desc = document.createElement('div');
        desc.className = 'vfx-banner-desc';
        desc.textContent = card.desc || '';

        info.appendChild(name);
        info.appendChild(desc);
        body.appendChild(icon);
        body.appendChild(info);

        banner.appendChild(heading);
        banner.appendChild(body);
        layer.appendChild(banner);

        setTimeout(() => banner.remove(), dur + 60);
    }

    function playSummonEffect(ownerKey, slot) {
        const slotEl = getMonsterSlotEl(ownerKey, slot);
        if (!slotEl) return;
        pulseClass(slotEl, 'vfx-slot-summon', 520);
        const pos = getCenter(slotEl);
        spawnImpactBurst(pos.x, pos.y, 'attack');
    }

    function playSetEffect(ownerKey, slot) {
        const slotEl = getSpellSlotEl(ownerKey, slot);
        if (!slotEl) return;
        pulseClass(slotEl, 'vfx-slot-set', 480);
    }

    function playFieldActivate(casterKey, fieldCard, replacedField) {
        if (!hasDom() || !fieldCard) return;
        const sfx = getSfx();
        if (sfx) sfx.playSpell();

        const elem = (fieldCard.element || 'neutral').toLowerCase();
        const color = ELEMENT_COLORS[elem] || ELEMENT_COLORS.neutral;
        const slotEl = getFieldSlotEl();
        const boardEl = document.querySelector('.arena-board-surface');
        const layer = getLayer();

        playBanner(fieldCard, replacedField ? 'CAMPO SUBSTITUÍDO!' : 'MAGIA DE CAMPO!', 'spell', 680);
        if (slotEl) {
            pulseClass(slotEl, 'vfx-slot-summon', 620);
        }

        const pos = getCenter(slotEl || boardEl || getHudEl(casterKey));
        spawnImpactBurst(pos.x, pos.y, 'spell');
        if (!isReducedMotionPreferred()) {
            spawnHologramBaseParticles(pos.x, pos.y, color);
        }

        if (boardEl && layer && typeof boardEl.getBoundingClientRect === 'function') {
            const bRect = boardEl.getBoundingClientRect();
            const wave = document.createElement('div');
            wave.className = `vfx-field-wave element-${elem}`;
            wave.style.left = `${bRect.left}px`;
            wave.style.top = `${bRect.top}px`;
            wave.style.width = `${bRect.width}px`;
            wave.style.height = `${bRect.height}px`;
            wave.style.animationDuration = `${scaleMs(620)}ms`;
            layer.appendChild(wave);
            registerTimer(() => wave.remove(), scaleMs(660));
        }

        if (typeof requestAnimationFrame === 'function') {
            const burst = [];
            for (let i = 0; i < 24; i++) {
                const ang = (Math.PI * 2 * i) / 24 + (Math.random() - 0.5) * 0.25;
                const spd = 120 + Math.random() * 200;
                const maxLife = 0.36 + Math.random() * 0.24;
                burst.push({
                    x: pos.x,
                    y: pos.y,
                    vx: Math.cos(ang) * spd,
                    vy: Math.sin(ang) * spd,
                    drag: 0.93,
                    gravity: 0,
                    size: 2.2 + Math.random() * 2.4,
                    rot: 0,
                    vRot: 0,
                    life: maxLife,
                    maxLife,
                    color,
                    shard: false
                });
            }
            addCanvasParticles(burst);
        }

        spawnFloatingText(pos.x, pos.y - 14, `${fieldCard.icon || '🌐'} ${fieldCard.name}`, 'spell');
    }

    async function playSpellBefore(casterKey, spellCard, targetSlot, isStale, state, sourceSlot = null) {
        const staleCheck = isStale || function () { return false; };
        if (!spellCard || !hasDom()) return;

        const oppKey = getOpponentKey(casterKey);
        if (spellCard.effectType === 'destroy_monster' && targetSlot !== null) {
            const targetSlotEl = getMonsterSlotEl(oppKey, targetSlot);
            const targetCard = state && state.players && state.players[oppKey]
                ? state.players[oppKey].monsterZone[targetSlot]
                : null;
            const targetVis = captureCardVisual(targetSlotEl);
            pendingSpellDestroyCache.set(`${casterKey}:${targetSlot}`, {
                vis: targetVis,
                card: targetCard ? { ...targetCard } : null,
                element: (targetCard && targetCard.element) || detectElementFromSlot(targetSlotEl) || 'neutral'
            });
        } else if (spellCard.effectType === 'destroy_field') {
            const fieldSlotEl = getFieldSlotEl();
            const fieldCard = state && state.activeField && state.activeField.card ? state.activeField.card : null;
            const rect = fieldSlotEl && typeof fieldSlotEl.getBoundingClientRect === 'function'
                ? fieldSlotEl.getBoundingClientRect()
                : null;
            const fieldVis = fieldSlotEl
                ? {
                    rect,
                    className: 'arena-field-slot-ghost',
                    html: fieldSlotEl.innerHTML,
                    element: (fieldCard && fieldCard.element) || 'neutral'
                }
                : null;
            pendingSpellDestroyCache.set(`${casterKey}:field`, {
                vis: fieldVis,
                card: fieldCard ? { ...fieldCard } : null,
                element: (fieldCard && fieldCard.element) || 'neutral'
            });
        }

        const sfx = getSfx();
        if (sfx) sfx.playSpell();

        let holo = null;
        try {
            holo = mountSpellCastHologram(casterKey, spellCard, sourceSlot, state);
            const heading = spellCard.type === 'equip' ? 'EQUIPAMENTO ATIVADO!' : 'MAGIA ATIVADA!';
            playBanner(spellCard, heading, 'spell', 620);
            await wait(560);
            if (staleCheck()) return;

            const casterPos = getCenter(getHudEl(casterKey));

            if (spellCard.effectType === 'damage_lp') {
                const targetPos = getCenter(getLpEl(oppKey) || getHudEl(oppKey));
                spawnBeam(casterPos.x, casterPos.y, targetPos.x, targetPos.y, 'spell', 320);
                await wait(320);
            } else if (spellCard.effectType === 'destroy_monster' && targetSlot !== null) {
                const targetPos = getCenter(getMonsterSlotEl(oppKey, targetSlot));
                spawnBeam(casterPos.x, casterPos.y, targetPos.x, targetPos.y, 'spell', 320);
                await wait(320);
            } else if (spellCard.effectType === 'destroy_field') {
                const targetPos = getCenter(getFieldSlotEl() || document.querySelector('.arena-board-surface'));
                spawnBeam(casterPos.x, casterPos.y, targetPos.x, targetPos.y, 'spell', 320);
                await wait(320);
            }

            if (!staleCheck() && holo) {
                applyHoloDissipate(holo, 140);
                await wait(140);
            }
        } finally {
            if (holo && holo.stage) holo.stage.remove();
        }
    }

    function playSpellAfter(casterKey, spellCard, targetSlot, state, extra = {}) {
        if (!spellCard || !hasDom()) return;
        const oppKey = getOpponentKey(casterKey);
        const sfx = getSfx();

        if (spellCard.effectType === 'buff_atk' && targetSlot !== null) {
            const slotEl = getMonsterSlotEl(casterKey, targetSlot);
            pulseClass(slotEl, 'vfx-slot-buff', 650);
            const pos = getCenter(slotEl);
            spawnImpactBurst(pos.x, pos.y, 'spell');
            spawnFloatingText(pos.x, pos.y - 16, `+${spellCard.value} ATK`, 'buff');
        } else if (spellCard.effectType === 'buff_def' && targetSlot !== null) {
            const slotEl = getMonsterSlotEl(casterKey, targetSlot);
            pulseClass(slotEl, 'vfx-slot-buff', 650);
            const pos = getCenter(slotEl);
            spawnImpactBurst(pos.x, pos.y, 'shield');
            spawnFloatingText(pos.x, pos.y - 16, `+${spellCard.value} DEF`, 'buff');
        } else if (spellCard.effectType === 'extra_attack' && targetSlot !== null) {
            const slotEl = getMonsterSlotEl(casterKey, targetSlot);
            pulseClass(slotEl, 'vfx-slot-special', 650);
            const pos = getCenter(slotEl);
            spawnImpactBurst(pos.x, pos.y, 'special');
            const label = Number(spellCard.value) > 1 ? `+${spellCard.value} ATAQUES!` : `+${spellCard.value} ATAQUE!`;
            spawnFloatingText(pos.x, pos.y - 16, label, 'special');
        } else if (spellCard.effectType === 'heal_lp') {
            if (sfx) sfx.playHeal();
            const hudEl = getHudEl(casterKey);
            pulseClass(hudEl, 'vfx-hud-heal', 620);
            const pos = getCenter(getLpEl(casterKey) || hudEl);
            spawnImpactBurst(pos.x, pos.y, 'heal');
            spawnFloatingText(pos.x, pos.y - 12, `+${spellCard.value} PV`, 'heal');
        } else if (spellCard.effectType === 'damage_lp') {
            if (sfx) sfx.playImpact(false);
            const hudEl = getHudEl(oppKey);
            pulseClass(hudEl, 'vfx-hud-damage', 560);
            const pos = getCenter(getLpEl(oppKey) || hudEl);
            spawnImpactBurst(pos.x, pos.y, 'damage');
            spawnFloatingText(pos.x, pos.y - 12, `-${spellCard.value} PV`, 'damage');
            shakeArena();
        } else if (spellCard.effectType === 'destroy_monster' && targetSlot !== null) {
            const cacheKey = `${casterKey}:${targetSlot}`;
            const cached = pendingSpellDestroyCache.get(cacheKey);
            pendingSpellDestroyCache.delete(cacheKey);

            const stillOnField = Boolean(
                state &&
                state.players &&
                state.players[oppKey] &&
                state.players[oppKey].monsterZone[targetSlot]
            );
            if (stillOnField) {
                return;
            }

            if (sfx) sfx.playShatter();
            const targetSlotEl = getMonsterSlotEl(oppKey, targetSlot);
            const pos = cached && cached.vis && cached.vis.rect
                ? getRectCenter(cached.vis.rect)
                : getCenter(targetSlotEl);
            const destroyVis = cached && cached.vis && cached.vis.html
                ? cached.vis
                : (cached && cached.card && targetSlotEl
                    ? buildCardVisualFromData(targetSlotEl.getBoundingClientRect(), cached.card)
                    : (cached && cached.vis ? cached.vis : null));
            const elem = (cached && cached.card && cached.card.element) || (cached && cached.element) || 'neutral';
            playElementalDestroy(destroyVis, elem, pos);
            spawnImpactBurst(pos.x, pos.y, 'destroy');
            spawnFloatingText(pos.x, pos.y - 14, 'DESTRUÍDO!', 'destroy');
            shakeArena();
        } else if (spellCard.effectType === 'destroy_field') {
            const cacheKey = `${casterKey}:field`;
            const cached = pendingSpellDestroyCache.get(cacheKey);
            pendingSpellDestroyCache.delete(cacheKey);

            if (sfx) sfx.playShatter();
            const fieldSlotEl = getFieldSlotEl();
            const pos = cached && cached.vis && cached.vis.rect
                ? getRectCenter(cached.vis.rect)
                : getCenter(fieldSlotEl);
            const destroyedCard = (extra && extra.destroyedField && extra.destroyedField.card) || (cached && cached.card) || null;
            const elem = (destroyedCard && destroyedCard.element) || (cached && cached.element) || 'neutral';
            const destroyVis = cached && cached.vis && cached.vis.rect ? cached.vis : null;
            playElementalDestroy(destroyVis, elem, pos);
            spawnImpactBurst(pos.x, pos.y, 'destroy');
            spawnFloatingText(pos.x, pos.y - 14, 'CAMPO DESTRUÍDO!', 'destroy');
            shakeArena();
        }
    }

    function captureCardVisual(slotEl) {
        if (!slotEl || typeof slotEl.getBoundingClientRect !== 'function') return null;
        const cardNode = slotEl.querySelector('.card');
        if (!cardNode) {
            return { rect: slotEl.getBoundingClientRect(), className: 'card card-monster', html: '', element: null };
        }
        return {
            rect: cardNode.getBoundingClientRect(),
            className: cardNode.className,
            html: cardNode.innerHTML,
            element: detectElementFromSlot(slotEl)
        };
    }

    async function playFlipReveal3D(targetRect, targetCard) {
        const layer = getLayer();
        if (!layer || !targetRect || !targetCard) return;

        const sfx = getSfx();
        if (sfx) sfx.playFlip();

        const flipWrap = document.createElement('div');
        flipWrap.className = 'vfx-flip-reveal';
        flipWrap.style.left = `${targetRect.left}px`;
        flipWrap.style.top = `${targetRect.top}px`;
        flipWrap.style.width = `${targetRect.width}px`;
        flipWrap.style.height = `${targetRect.height}px`;
        flipWrap.style.animationDuration = `${scaleMs(260)}ms`;

        const inner = document.createElement('div');
        inner.className = 'card card-monster vfx-flip-face';
        inner.innerHTML =
            `<div class="card-header"><span class="card-type-dot">Defesa</span></div>` +
            `<div class="card-icon">${targetCard.icon || '🛡️'}</div>` +
            `<div class="card-name">${targetCard.name}</div>` +
            `<div class="card-stats"><span class="stat-def">DEF ${targetCard.def}</span></div>`;

        flipWrap.appendChild(inner);
        layer.appendChild(flipWrap);
        await wait(270);
        flipWrap.remove();
    }

    function hexToRgbString(hex) {
        if (typeof hex !== 'string') return '148, 163, 184';
        const clean = hex.replace('#', '').trim();
        const full = clean.length === 3
            ? clean.split('').map(ch => ch + ch).join('')
            : clean;
        if (!/^[0-9a-fA-F]{6}$/.test(full)) return '148, 163, 184';
        const r = parseInt(full.slice(0, 2), 16);
        const g = parseInt(full.slice(2, 4), 16);
        const b = parseInt(full.slice(4, 6), 16);
        return `${r}, ${g}, ${b}`;
    }

    function resolveElementPalette(element) {
        const raw = typeof element === 'string' ? element.trim().toLowerCase() : '';
        const code = Object.prototype.hasOwnProperty.call(ELEMENT_COLORS, raw) ? raw : 'neutral';
        const hex = ELEMENT_COLORS[code];
        return {
            code,
            hex,
            rgb: hexToRgbString(hex)
        };
    }

    function isReducedMotionPreferred() {
        try {
            if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
                return Boolean(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
            }
        } catch {
            // Ignora indisponibilidade de matchMedia
        }
        return false;
    }

    function shouldProjectFieldHologram(card) {
        if (!card || Boolean(card.faceDown)) return false;
        return card.type === 'monster' || card.type === 'spell' || card.type === 'equip' || card.type === 'field';
    }

    function resolveHologramPalette(card) {
        if (card && card.type === 'equip') {
            const hex = VARIANT_COLORS.equip;
            return {
                code: 'equip',
                hex,
                rgb: hexToRgbString(hex)
            };
        }
        if (card && card.type === 'spell') {
            const hex = VARIANT_COLORS.spell;
            return {
                code: 'spell',
                hex,
                rgb: hexToRgbString(hex)
            };
        }
        return resolveElementPalette(card && card.element);
    }

    function resolveEffectiveStats(state, card) {
        const baseAtk = card && typeof card.atk === 'number' && Number.isFinite(card.atk) ? card.atk : 0;
        const baseDef = card && typeof card.def === 'number' && Number.isFinite(card.def) ? card.def : 0;
        if (!card) return { atk: 0, def: 0, atkDelta: 0, defDelta: 0 };

        const rulesApi = root.CardDuel.Rules;
        const onField = Boolean(
            state &&
            rulesApi &&
            (typeof rulesApi.getMonsterSlotInfo !== 'function' || rulesApi.getMonsterSlotInfo(state, card))
        );

        if (onField && rulesApi && typeof rulesApi.getEffectiveMonsterStats === 'function') {
            try {
                const eff = rulesApi.getEffectiveMonsterStats(state, card);
                if (eff) {
                    const atk = typeof eff.atk === 'number' && Number.isFinite(eff.atk) ? eff.atk : baseAtk;
                    const def = typeof eff.def === 'number' && Number.isFinite(eff.def) ? eff.def : baseDef;
                    const mod = eff.totalMod || eff.fieldMod || null;
                    return {
                        atk,
                        def,
                        atkDelta: mod && typeof mod.atkDelta === 'number' ? mod.atkDelta : (atk - baseAtk),
                        defDelta: mod && typeof mod.defDelta === 'number' ? mod.defDelta : (def - baseDef)
                    };
                }
            } catch {
                // Usa fallback para stats base/snapshot
            }
        }

        if (typeof card.effectiveAtk === 'number' && Number.isFinite(card.effectiveAtk)) {
            const effDef = typeof card.effectiveDef === 'number' && Number.isFinite(card.effectiveDef)
                ? card.effectiveDef
                : baseDef;
            return {
                atk: card.effectiveAtk,
                def: effDef,
                atkDelta: card.effectiveAtk - baseAtk,
                defDelta: effDef - baseDef
            };
        }

        return { atk: baseAtk, def: baseDef, atkDelta: 0, defDelta: 0 };
    }

    function resolveEffectiveAtk(state, card) {
        return resolveEffectiveStats(state, card).atk;
    }

    function resolveHologramBadgeInfo(card, state, combatAtkDelta = 0) {
        if (!card) return { text: '', modStatus: 'neutral' };
        if (card.type === 'monster' || (!card.type && typeof card.atk === 'number')) {
            const stats = resolveEffectiveStats(state, card);
            if (card.position === 'DEF') {
                return {
                    text: `🛡️ DEF ${stats.def}`,
                    modStatus: stats.defDelta > 0 ? 'buff' : (stats.defDelta < 0 ? 'debuff' : 'neutral')
                };
            }
            const delta = typeof combatAtkDelta === 'number' && Number.isFinite(combatAtkDelta) ? combatAtkDelta : 0;
            const finalAtk = Math.max(0, stats.atk + delta);
            const netDelta = stats.atkDelta + delta;
            return {
                text: `ATK ${finalAtk}`,
                modStatus: netDelta > 0 ? 'buff' : (netDelta < 0 ? 'debuff' : 'neutral')
            };
        }
        if (card.type === 'field') return { text: '🌐 CAMPO', modStatus: 'neutral' };
        if (card.type === 'equip') return { text: '🔗 EQUIP', modStatus: 'neutral' };
        if (card.type === 'spell') return { text: '✨ MAGIA', modStatus: 'neutral' };
        return { text: '', modStatus: 'neutral' };
    }

    function resolveHologramBadge(card, state, combatAtkDelta = 0) {
        return resolveHologramBadgeInfo(card, state, combatAtkDelta).text;
    }

    function updateHologramBadge(badgeEl, card, state, combatAtkDelta = 0) {
        if (!badgeEl) return;
        const info = resolveHologramBadgeInfo(card, state, combatAtkDelta);
        badgeEl.textContent = info.text;
        if (badgeEl.classList && typeof badgeEl.classList.toggle === 'function') {
            badgeEl.classList.toggle('is-buffed-badge', info.modStatus === 'buff');
            badgeEl.classList.toggle('is-debuffed-badge', info.modStatus === 'debuff');
        }
    }

    function computeHoloStageBox(rect, card, persistent, boardRect) {
        const rw = rect.width || (persistent ? 88 : 92);
        const rh = rect.height || (persistent ? 92 : 110);
        let holoW;
        let holoH;

        if (persistent) {
            if (card && card.type === 'field' && rect.width > rect.height * 1.8) {
                holoW = Math.max(42, Math.min(64, Math.round((rect.height || 44) * 1.15)));
                holoH = Math.round(holoW * 0.96);
            } else {
                holoW = Math.max(46, Math.min(110, Math.round(rw * 0.88)));
                holoH = Math.round(holoW * 0.94);
            }
        } else {
            holoW = Math.max(96, Math.min(148, Math.round(rw * 1.25)));
            holoH = Math.round(holoW * 1.12);
        }

        const offsetLeft = persistent && boardRect ? boardRect.left : 0;
        const offsetTop = persistent && boardRect ? boardRect.top : 0;
        const cx = (rect.left - offsetLeft) + rw / 2;
        const cy = (rect.top - offsetTop) + rh / 2;
        const stageLeft = Math.round(cx - holoW / 2);
        const stageTop = Math.round(cy - holoH * (persistent ? 0.62 : 0.72));

        return { left: stageLeft, top: stageTop, width: holoW, height: holoH };
    }

    function applyStageGeometry(stage, rect, card, persistent, boardRect) {
        if (!stage || !rect) return;
        const box = computeHoloStageBox(rect, card, persistent, boardRect);
        stage.style.left = `${box.left}px`;
        stage.style.top = `${box.top}px`;
        stage.style.width = `${box.width}px`;
        stage.style.height = `${box.height}px`;
    }

    function mountHologramStage(ownerKey, attackerSlot, attackerVis, card, state, options = {}) {
        const opts = options || {};
        const container = opts.container || getLayer();
        if (!container || !attackerVis || !attackerVis.rect || !card) return null;

        const persistent = Boolean(opts.persistent);
        const rect = attackerVis.rect;
        const palette = resolveHologramPalette(card);
        const reducedMotion = isReducedMotionPreferred();
        const badgeText = resolveHologramBadge(card, state);

        const stageClasses = ['vfx-holo-stage', `element-${palette.code}`];
        if (persistent) stageClasses.push('is-persistent');
        if (card.type === 'monster' && card.position === 'DEF') stageClasses.push('is-defense-holo');
        if (card.type === 'field') stageClasses.push('is-field-holo');
        if (card.type === 'equip') stageClasses.push('is-equip-holo');
        if (card.type === 'spell') stageClasses.push('is-spell-holo');
        if (opts.variantClass) stageClasses.push(opts.variantClass);
        if (reducedMotion) stageClasses.push('is-reduced-motion');

        const stage = document.createElement('div');
        stage.className = stageClasses.join(' ');
        stage.dataset.holoOwner = ownerKey || '';
        stage.dataset.holoSlot = String(attackerSlot !== null && attackerSlot !== undefined ? attackerSlot : '');
        applyStageGeometry(stage, rect, card, persistent, opts.boardRect || null);
        stage.style.setProperty('--holo-color', palette.hex);
        stage.style.setProperty('--holo-rgb', palette.rgb);
        stage.style.setProperty('--holo-boot-dur', `${scaleMs(160)}ms`);

        const emitter = document.createElement('div');
        emitter.className = 'vfx-holo-emitter';
        stage.appendChild(emitter);

        const beam = document.createElement('div');
        beam.className = 'vfx-holo-beam';
        stage.appendChild(beam);

        const projector = document.createElement('div');
        projector.className = 'vfx-holo-projector';

        const aura = document.createElement('div');
        aura.className = 'vfx-holo-aura';
        projector.appendChild(aura);

        const artLayer = document.createElement('div');
        artLayer.className = 'vfx-holo-art-layer';

        const defaultIcon = card.type === 'field'
            ? '🌐'
            : (card.type === 'equip'
                ? '🔗'
                : (card.type === 'spell' ? '✨' : (card.position === 'DEF' ? '🛡️' : '⚔️')));
        const appendFallbackIcon = () => {
            artLayer.innerHTML = '';
            const fallback = document.createElement('div');
            fallback.className = 'vfx-holo-fallback-icon';
            fallback.textContent = card.icon || defaultIcon;
            artLayer.appendChild(fallback);
        };

        if (card.imageUrl) {
            const img = document.createElement('img');
            img.className = 'vfx-holo-img';
            img.src = card.imageUrl;
            img.alt = card.name || 'Holograma';
            img.onerror = appendFallbackIcon;
            artLayer.appendChild(img);
        } else {
            appendFallbackIcon();
        }
        projector.appendChild(artLayer);

        const scanlines = document.createElement('div');
        scanlines.className = 'vfx-holo-scanlines';
        projector.appendChild(scanlines);

        const badgeClasses = ['vfx-holo-atk-badge'];
        if (card.type === 'monster' && card.position === 'DEF') badgeClasses.push('is-def-badge');
        if (card.type === 'field') badgeClasses.push('is-field-badge');
        if (card.type === 'equip') badgeClasses.push('is-equip-badge');
        if (card.type === 'spell') badgeClasses.push('is-spell-badge');

        const badgeEl = document.createElement('div');
        badgeEl.className = badgeClasses.join(' ');
        updateHologramBadge(badgeEl, card, state, opts.combatAtkDelta || 0);
        projector.appendChild(badgeEl);

        stage.appendChild(projector);
        container.appendChild(stage);

        return { stage, emitter, beam, projector, badgeEl, palette, reducedMotion };
    }

    function ensureFieldHoloLayer() {
        if (!hasDom()) return null;
        const boardEl = document.querySelector('.arena-board-surface');
        if (!boardEl) return null;
        const existing = boardEl.querySelector('.vfx-field-holo-layer');
        if (existing) {
            fieldHoloLayerEl = existing;
            return existing;
        }
        const layer = document.createElement('div');
        layer.className = 'vfx-field-holo-layer';
        layer.setAttribute('aria-hidden', 'true');
        boardEl.appendChild(layer);
        fieldHoloLayerEl = layer;
        return layer;
    }

    function computePersistentHoloAnchorRect(key, anchorEl, card) {
        if (!anchorEl || typeof anchorEl.getBoundingClientRect !== 'function') return null;
        const baseRect = anchorEl.getBoundingClientRect();
        if (!baseRect || !baseRect.width || !baseRect.height) return null;

        if (key === 'field:active' && card && card.type === 'field' && baseRect.width > baseRect.height * 1.8) {
            const innerIcon = typeof anchorEl.querySelector === 'function'
                ? anchorEl.querySelector('.field-slot-art, .field-slot-icon')
                : null;
            if (innerIcon && typeof innerIcon.getBoundingClientRect === 'function') {
                const iconRect = innerIcon.getBoundingClientRect();
                if (iconRect && iconRect.width > 0 && iconRect.height > 0) {
                    return iconRect;
                }
            }
        }
        return baseRect;
    }

    function repositionFieldHolograms() {
        if (!hasDom() || persistentHolos.size === 0) return;
        const boardEl = document.querySelector('.arena-board-surface');
        if (!boardEl || typeof boardEl.getBoundingClientRect !== 'function') return;
        const boardRect = boardEl.getBoundingClientRect();

        persistentHolos.forEach((entry, key) => {
            if (!entry || !entry.holo || !entry.holo.stage || !entry.anchorEl) return;
            if (entry.anchorEl.isConnected === false) return;
            const rect = computePersistentHoloAnchorRect(key, entry.anchorEl, entry.card);
            if (!rect) return;
            applyStageGeometry(entry.holo.stage, rect, entry.card, true, boardRect);
        });
    }

    function bindFieldHoloResizeListener() {
        if (fieldHoloResizeBound || typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
            return;
        }
        fieldHoloResizeBound = true;
        window.addEventListener('resize', () => {
            if (fieldHoloResizeRaf !== null) return;
            const run = () => {
                fieldHoloResizeRaf = null;
                repositionFieldHolograms();
            };
            if (typeof requestAnimationFrame === 'function') {
                fieldHoloResizeRaf = requestAnimationFrame(run);
            } else {
                run();
            }
        });
    }

    function setPersistentHoloSuppressed(key, suppressed) {
        if (!key) return;
        if (suppressed) {
            suppressedFieldHoloKeys.add(key);
        } else {
            suppressedFieldHoloKeys.delete(key);
        }
        const entry = persistentHolos.get(key);
        if (entry && entry.holo && entry.holo.stage && entry.holo.stage.classList) {
            entry.holo.stage.classList.toggle('is-suppressed', Boolean(suppressed));
        }
    }

    function clearFieldHolograms() {
        persistentHolos.forEach(entry => {
            if (entry && entry.holo && entry.holo.stage && typeof entry.holo.stage.remove === 'function') {
                entry.holo.stage.remove();
            }
        });
        persistentHolos.clear();
        suppressedFieldHoloKeys.clear();

        if (!hasDom()) {
            fieldHoloLayerEl = null;
            return;
        }
        if (fieldHoloLayerEl) {
            fieldHoloLayerEl.innerHTML = '';
        }
        document.querySelectorAll('.vfx-field-holo-layer').forEach(layer => {
            layer.innerHTML = '';
        });
    }

    function syncFieldHolograms(state) {
        if (!hasDom()) return;
        const arenaView = document.getElementById('view-arena');
        if (!arenaView || (arenaView.classList && arenaView.classList.contains('hidden')) || !state || !state.players) {
            clearFieldHolograms();
            return;
        }

        const boardEl = document.querySelector('.arena-board-surface');
        const layer = ensureFieldHoloLayer();
        if (!boardEl || !layer || typeof boardEl.getBoundingClientRect !== 'function') return;

        bindFieldHoloResizeListener();
        const boardRect = boardEl.getBoundingClientRect();
        const desired = new Map();

        ['player', 'npc'].forEach(ownerKey => {
            const p = state.players[ownerKey];
            if (!p) return;

            const monsters = Array.isArray(p.monsterZone) ? p.monsterZone : [];
            for (let i = 0; i < monsters.length; i++) {
                const card = monsters[i];
                if (shouldProjectFieldHologram(card)) {
                    const anchorEl = getMonsterSlotEl(ownerKey, i);
                    if (anchorEl) {
                        desired.set(`monster:${ownerKey}:${i}`, { ownerKey, slotKey: i, card, anchorEl });
                    }
                }
            }

            const spells = Array.isArray(p.spellTrapZone) ? p.spellTrapZone : [];
            for (let i = 0; i < spells.length; i++) {
                const card = spells[i];
                if (shouldProjectFieldHologram(card)) {
                    const anchorEl = getSpellSlotEl(ownerKey, i);
                    if (anchorEl) {
                        desired.set(`spell:${ownerKey}:${i}`, { ownerKey, slotKey: i, card, anchorEl });
                    }
                }
            }
        });

        const activeField = state.activeField;
        if (activeField && activeField.card && shouldProjectFieldHologram(activeField.card)) {
            const fieldEl = getFieldSlotEl();
            if (fieldEl) {
                desired.set('field:active', {
                    ownerKey: activeField.ownerKey || 'player',
                    slotKey: 'field',
                    card: activeField.card,
                    anchorEl: fieldEl
                });
            }
        }

        persistentHolos.forEach((entry, key) => {
            if (!desired.has(key)) {
                if (entry && entry.holo && entry.holo.stage && typeof entry.holo.stage.remove === 'function') {
                    entry.holo.stage.remove();
                }
                persistentHolos.delete(key);
            }
        });

        desired.forEach((item, key) => {
            const { ownerKey, slotKey, card, anchorEl } = item;
            const anchorRect = computePersistentHoloAnchorRect(key, anchorEl, card);
            if (!anchorRect) return;

            const signature = `${card.id || card.code || card.name}|${card.type}|${card.position || ''}|${card.element || ''}|${card.imageUrl || ''}`;
            const existing = persistentHolos.get(key);
            const isSuppressed = suppressedFieldHoloKeys.has(key);

            if (existing && existing.signature === signature && existing.holo && existing.holo.stage) {
                existing.anchorEl = anchorEl;
                existing.card = card;
                applyStageGeometry(existing.holo.stage, anchorRect, card, true, boardRect);
                if (existing.holo.badgeEl) {
                    updateHologramBadge(existing.holo.badgeEl, card, state, 0);
                }
                if (existing.holo.stage.classList) {
                    existing.holo.stage.classList.toggle('is-suppressed', isSuppressed);
                }
                return;
            }

            if (existing && existing.holo && existing.holo.stage && typeof existing.holo.stage.remove === 'function') {
                existing.holo.stage.remove();
            }

            const holo = mountHologramStage(ownerKey, slotKey, { rect: anchorRect }, card, state, {
                container: layer,
                persistent: true,
                boardRect
            });
            if (!holo) return;
            if (isSuppressed && holo.stage && holo.stage.classList) {
                holo.stage.classList.add('is-suppressed');
            }
            persistentHolos.set(key, { signature, holo, anchorEl, card });
        });
    }

    function mountSpellCastHologram(casterKey, spellCard, sourceSlot, state) {
        if (!hasDom() || !spellCard || (spellCard.type !== 'spell' && spellCard.type !== 'equip' && spellCard.type !== 'field')) {
            return null;
        }
        const anchorEl = (sourceSlot !== null && sourceSlot !== undefined ? getSpellSlotEl(casterKey, sourceSlot) : null)
            || document.getElementById(`${casterKey}-spell-zone`)
            || getHudEl(casterKey);
        if (!anchorEl || typeof anchorEl.getBoundingClientRect !== 'function') return null;

        const rawRect = anchorEl.getBoundingClientRect();
        if (!rawRect) return null;

        let anchorRect = rawRect;
        if ((rawRect.width || 0) > 180) {
            const cx = rawRect.left + rawRect.width / 2;
            const cy = rawRect.top + (rawRect.height || 0) / 2;
            const w = 92;
            const h = 110;
            anchorRect = {
                left: cx - w / 2,
                top: cy - h / 2,
                width: w,
                height: h
            };
        }

        const holo = mountHologramStage(casterKey, sourceSlot, { rect: anchorRect }, spellCard, state, {
            persistent: false,
            variantClass: 'is-spell-cast'
        });
        if (holo && !holo.reducedMotion) {
            const p = getRectCenter(anchorRect);
            spawnHologramBaseParticles(p.x, p.y, holo.palette.hex);
        }
        return holo;
    }

    async function playHologramSpell(casterKey, spellCard, sourceSlot, isStale, state) {
        const staleCheck = isStale || function () { return false; };
        if (!hasDom() || !spellCard || (spellCard.type !== 'spell' && spellCard.type !== 'equip' && spellCard.type !== 'field')) return;

        let holo = null;
        try {
            holo = mountSpellCastHologram(casterKey, spellCard, sourceSlot, state);
            if (!holo) return;
            await wait(520);
            if (staleCheck()) return;
            applyHoloDissipate(holo, 160);
            await wait(160);
        } finally {
            if (holo && holo.stage) holo.stage.remove();
        }
    }

    function spawnHologramBaseParticles(x, y, hexColor) {
        if (typeof requestAnimationFrame !== 'function') return;
        const particles = [];
        for (let i = 0; i < 12; i++) {
            const ang = (Math.PI * 2 * i) / 12 + (Math.random() - 0.5) * 0.3;
            const spd = 45 + Math.random() * 65;
            const maxLife = 0.28 + Math.random() * 0.18;
            particles.push({
                x,
                y,
                vx: Math.cos(ang) * spd,
                vy: -Math.abs(Math.sin(ang) * spd) - 30,
                drag: 0.94,
                gravity: -40,
                size: 1.8 + Math.random() * 1.8,
                rot: 0,
                vRot: 0,
                life: maxLife,
                maxLife,
                color: hexColor,
                shard: false
            });
        }
        addCanvasParticles(particles);
    }

    function applyHoloDissipate(holo, durationMs) {
        if (!holo) return;
        const dur = scaleMs(durationMs);
        holo.projector.style.transition = `transform ${dur}ms ease-in, opacity ${dur}ms ease-in`;
        holo.projector.style.transform = 'translate3d(0px, 0px, 0px) scaleY(0.08)';
        holo.projector.style.opacity = '0';
        holo.beam.style.transition = `opacity ${dur}ms ease-in`;
        holo.beam.style.opacity = '0';
        holo.emitter.style.transition = `transform ${dur}ms ease-in, opacity ${dur}ms ease-in`;
        holo.emitter.style.opacity = '0';
        holo.emitter.style.transform = 'translate(-50%, 50%) rotateX(72deg) scale(0.5)';
    }

    async function playHologramAttack(ownerKey, attackerSlot, targetSlot, card, isStale, state) {
        const staleCheck = isStale || function () { return false; };
        if (!hasDom() || !card || card.faceDown) return;

        const layer = getLayer();
        const sfx = getSfx();
        const defenderKey = getOpponentKey(ownerKey);
        const attackerSlotEl = getMonsterSlotEl(ownerKey, attackerSlot);
        const targetEl = targetSlot !== null
            ? getMonsterSlotEl(defenderKey, targetSlot)
            : (getLpEl(defenderKey) || getHudEl(defenderKey));
        const attackerVis = captureCardVisual(attackerSlotEl);
        const targetVis = targetSlot !== null ? captureCardVisual(targetEl) : null;
        if (!layer || !attackerVis) return;

        const p1 = getRectCenter(attackerVis.rect);
        const p2 = targetVis ? getRectCenter(targetVis.rect) : getCenter(targetEl);
        const attackerDomCard = attackerSlotEl ? attackerSlotEl.querySelector('.card') : null;
        const holoKey = `monster:${ownerKey}:${attackerSlot}`;
        let holo = null;

        try {
            setPersistentHoloSuppressed(holoKey, true);
            const targetCard = state && targetSlot !== null && state.players && state.players[defenderKey]
                ? state.players[defenderKey].monsterZone[targetSlot]
                : null;
            const rulesApi = root.CardDuel.Rules;
            const combatAtkDelta = (targetCard && !targetCard.faceDown && rulesApi && rulesApi.getElementMatchup)
                ? (rulesApi.getElementMatchup(card.element, targetCard.element).atkDelta || 0)
                : 0;
            holo = mountHologramStage(ownerKey, attackerSlot, attackerVis, card, state, { combatAtkDelta });
            if (!holo) return;

            if (attackerDomCard) attackerDomCard.classList.add('vfx-holo-source-active');
            if (!holo.reducedMotion) {
                spawnHologramBaseParticles(p1.x, p1.y, holo.palette.hex);
            }

            // 1. Ignição (~160ms)
            await wait(160);
            if (staleCheck()) return;

            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const dist = Math.hypot(dx, dy) || 1;
            const ux = dx / dist;
            const uy = dy / dist;
            const tiltY = Math.max(-14, Math.min(14, Math.round(ux * -14)));
            const tiltX = Math.max(-10, Math.min(10, Math.round(uy * 10)));

            // 2. Recuo (~110ms)
            holo.projector.style.transition = `transform ${scaleMs(110)}ms ease-out`;
            holo.projector.style.transform = `translate3d(${Math.round(-ux * 16)}px, ${Math.round(-uy * 12)}px, 0px) rotateY(${tiltY}deg) rotateX(${tiltX}deg) scale(0.95)`;
            await wait(110);
            if (staleCheck()) return;

            // 3. Avanço (~190ms)
            if (sfx) sfx.playDash();
            const travelRatio = targetSlot === null ? 0.68 : 0.72;
            const moveX = Math.round(dx * travelRatio);
            const moveY = Math.round(dy * travelRatio);

            spawnCanvasBolt(p1.x, p1.y, p2.x, p2.y, targetSlot === null ? 'direct' : 'attack', scaleMs(240));
            holo.beam.style.opacity = '0.35';
            holo.projector.style.transition = `transform ${scaleMs(190)}ms cubic-bezier(0.2, 0.9, 0.25, 1)`;
            holo.projector.style.transform = `translate3d(${moveX}px, ${moveY}px, 28px) rotateY(${-tiltY * 0.5}deg) rotateX(${-tiltX * 0.4}deg) scale(1.18)`;
            await wait(190);
            if (staleCheck()) return;

            // 4. Dissipação (~160ms)
            applyHoloDissipate(holo, 160);
            await wait(160);
        } finally {
            if (holo && holo.stage) holo.stage.remove();
            if (attackerDomCard) attackerDomCard.classList.remove('vfx-holo-source-active');
            setPersistentHoloSuppressed(holoKey, false);
        }
    }

    async function playAttackBefore(attackerKey, attackerSlot, targetSlot, trapCard, trapSlot, isStale, state, attackerCardOverride = null) {
        const staleCheck = isStale || function () { return false; };
        if (!hasDom()) return;

        const layer = getLayer();
        const sfx = getSfx();
        const defenderKey = getOpponentKey(attackerKey);
        const attackerSlotEl = getMonsterSlotEl(attackerKey, attackerSlot);
        const targetEl = targetSlot !== null
            ? getMonsterSlotEl(defenderKey, targetSlot)
            : (getLpEl(defenderKey) || getHudEl(defenderKey));

        const attackerVis = captureCardVisual(attackerSlotEl);
        const targetVis = targetSlot !== null ? captureCardVisual(targetEl) : null;
        const targetCard = state && targetSlot !== null ? state.players[defenderKey].monsterZone[targetSlot] : null;
        const attackerCard = (state && state.players[attackerKey].monsterZone[attackerSlot]) || attackerCardOverride || null;

        pendingAttackCache.set(`${attackerKey}:${attackerSlot}`, {
            attackerVis,
            targetVis,
            attackerCard: attackerCard ? { ...attackerCard } : null,
            targetCard: targetCard ? { ...targetCard } : null,
            targetWasFaceDown: Boolean(targetCard && targetCard.faceDown)
        });

        const p1 = attackerVis ? getRectCenter(attackerVis.rect) : getCenter(attackerSlotEl);
        const p2 = targetVis ? getRectCenter(targetVis.rect) : getCenter(targetEl);

        const attackerDomCard = attackerSlotEl ? attackerSlotEl.querySelector('.card') : null;
        const useHologram = Boolean(layer && attackerVis && attackerCard && !attackerCard.faceDown);
        const holoKey = `monster:${attackerKey}:${attackerSlot}`;
        let dashClone = null;
        let holo = null;

        try {
            if (useHologram) {
                setPersistentHoloSuppressed(holoKey, true);
                const rulesApi = root.CardDuel.Rules;
                const combatAtkDelta = (targetCard && !targetCard.faceDown && rulesApi && rulesApi.getElementMatchup)
                    ? (rulesApi.getElementMatchup(attackerCard.element, targetCard.element).atkDelta || 0)
                    : 0;
                holo = mountHologramStage(attackerKey, attackerSlot, attackerVis, attackerCard, state, { combatAtkDelta });
                if (holo) {
                    if (attackerDomCard) attackerDomCard.classList.add('vfx-holo-source-active');
                    if (!holo.reducedMotion) {
                        spawnHologramBaseParticles(p1.x, p1.y, holo.palette.hex);
                    }

                    // Etapa 1: Ignição (~160ms)
                    await wait(160);
                    if (staleCheck()) return;

                    const dx = p2.x - p1.x;
                    const dy = p2.y - p1.y;
                    const dist = Math.hypot(dx, dy) || 1;
                    const ux = dx / dist;
                    const uy = dy / dist;
                    const tiltY = Math.max(-14, Math.min(14, Math.round(ux * -14)));
                    const tiltX = Math.max(-10, Math.min(10, Math.round(uy * 10)));

                    // Etapa 2: Recuo (~110ms)
                    holo.projector.style.transition = `transform ${scaleMs(110)}ms ease-out`;
                    holo.projector.style.transform = `translate3d(${Math.round(-ux * 16)}px, ${Math.round(-uy * 12)}px, 0px) rotateY(${tiltY}deg) rotateX(${tiltX}deg) scale(0.95)`;
                    await wait(110);
                    if (staleCheck()) return;

                    // Etapa 3: Avanço (~190ms) até próximo ao alvo + raio elétrico
                    if (sfx) sfx.playDash();
                    const travelRatio = targetSlot === null ? 0.68 : 0.72;
                    const moveX = Math.round(dx * travelRatio);
                    const moveY = Math.round(dy * travelRatio);

                    spawnCanvasBolt(p1.x, p1.y, p2.x, p2.y, targetSlot === null ? 'direct' : 'attack', scaleMs(240));
                    holo.beam.style.opacity = '0.35';
                    holo.projector.style.transition = `transform ${scaleMs(190)}ms cubic-bezier(0.2, 0.9, 0.25, 1)`;
                    holo.projector.style.transform = `translate3d(${moveX}px, ${moveY}px, 28px) rotateY(${-tiltY * 0.5}deg) rotateX(${-tiltX * 0.4}deg) scale(1.18)`;
                    await wait(190);
                    if (staleCheck()) return;
                }
            } else if (layer && attackerVis) {
                dashClone = document.createElement('div');
                dashClone.className = 'vfx-dash-clone ' + (attackerVis.className || 'card card-monster');
                dashClone.style.left = `${attackerVis.rect.left}px`;
                dashClone.style.top = `${attackerVis.rect.top}px`;
                dashClone.style.width = `${attackerVis.rect.width}px`;
                dashClone.style.height = `${attackerVis.rect.height}px`;
                dashClone.innerHTML = attackerVis.html;
                layer.appendChild(dashClone);

                if (attackerDomCard) attackerDomCard.classList.add('vfx-card-hidden');

                // Fase 1: Antecipação (recuo)
                const dx = p2.x - p1.x;
                const dy = p2.y - p1.y;
                const dist = Math.hypot(dx, dy) || 1;
                const ux = dx / dist;
                const uy = dy / dist;

                dashClone.style.transition = `transform ${scaleMs(80)}ms ease-out`;
                dashClone.style.transform = `translate(${Math.round(-ux * 14)}px, ${Math.round(-uy * 14)}px) scale(1.06)`;
                await wait(85);
                if (staleCheck()) return;

                // Fase 2: Avanço (Dash) até próximo ao alvo + raio elétrico
                if (sfx) sfx.playDash();
                const travelRatio = targetSlot === null ? 0.68 : 0.72;
                const moveX = Math.round(dx * travelRatio);
                const moveY = Math.round(dy * travelRatio);

                spawnCanvasBolt(p1.x, p1.y, p2.x, p2.y, targetSlot === null ? 'direct' : 'attack', scaleMs(240));
                dashClone.style.transition = `transform ${scaleMs(185)}ms cubic-bezier(0.2, 0.9, 0.25, 1)`;
                dashClone.style.transform = `translate(${moveX}px, ${moveY}px) scale(1.12)`;
                await wait(190);
                if (staleCheck()) return;
            }

            // Fase 3: Armadilha (se houver)
            let attackNegated = false;
            if (trapCard) {
                if (sfx) sfx.playTrapAlert();
                const trapEl = getSpellSlotEl(defenderKey, trapSlot);
                const trapPos = getCenter(trapEl || getHudEl(defenderKey));
                pulseClass(trapEl, 'vfx-slot-trap-flash', 620);
                playBanner(trapCard, 'ARMADILHA ATIVADA!', 'trap', 640);
                await wait(580);
                if (staleCheck()) return;

                if (trapCard.effectType === 'negate_and_destroy') {
                    attackNegated = true;
                    spawnBeam(trapPos.x, trapPos.y, p2.x, p2.y, 'trap', 260);
                    await wait(250);
                    if (staleCheck()) return;
                    const rulesApi = root.CardDuel.Rules;
                    const attackerShielded = Boolean(
                        rulesApi && rulesApi.hasActiveShield && rulesApi.hasActiveShield(attackerCard)
                    );
                    if (!attackerShielded) {
                        if (dashClone) dashClone.style.opacity = '0';
                        if (holo && holo.stage) holo.stage.style.opacity = '0';
                        if (sfx) sfx.playShatter();
                        playElementalDestroy(attackerVis, attackerCard && attackerCard.element, p1);
                        spawnImpactBurst(p1.x, p1.y, 'trap');
                        spawnFloatingText(p1.x, p1.y - 14, 'DESTRUÍDO!', 'trap');
                        shakeArena();
                    }
                } else if (trapCard.effectType === 'negate_attack') {
                    attackNegated = true;
                    if (sfx) sfx.playShieldBlock();
                    spawnImpactBurst(p2.x, p2.y, 'trap');
                    spawnFloatingText(p2.x, p2.y - 16, 'ATAQUE ANULADO!', 'trap');
                } else if (trapCard.effectType === 'reflect_damage') {
                    attackNegated = true;
                    const attackerLpPos = getCenter(getLpEl(attackerKey) || getHudEl(attackerKey));
                    spawnBeam(p2.x, p2.y, attackerLpPos.x, attackerLpPos.y, 'trap', 280);
                    await wait(270);
                    if (staleCheck()) return;
                    if (sfx) sfx.playImpact(true);
                    pulseClass(getHudEl(attackerKey), 'vfx-hud-damage', 540);
                    spawnImpactBurst(attackerLpPos.x, attackerLpPos.y, 'trap');
                    spawnFloatingText(attackerLpPos.x, attackerLpPos.y - 12, `-${trapCard.value} PV`, 'damage');
                    shakeArena();
                } else if (trapCard.effectType === 'debuff_attacker') {
                    if (sfx) sfx.playShieldBlock();
                    spawnImpactBurst(p1.x, p1.y, 'trap');
                    spawnFloatingText(p1.x, p1.y - 14, `-${trapCard.value} ATK`, 'debuff');
                    await wait(240);
                    if (staleCheck()) return;
                }
            }

            // Fase 4: Flip 3D em Defesa Oculta (se ataque não foi anulado) — nunca projeta holograma do defensor
            if (!attackNegated && targetCard && targetCard.faceDown && targetVis) {
                await playFlipReveal3D(targetVis.rect, targetCard);
                if (staleCheck()) return;
            }

            // Fase 5: Hitstop curto no ponto de choque + dissipação/retorno
            if (holo) {
                if (!attackNegated) {
                    await wait(75);
                    if (staleCheck()) return;
                }
                applyHoloDissipate(holo, 160);
                await wait(160);
            } else if (dashClone) {
                if (!attackNegated) {
                    await wait(75);
                    if (staleCheck()) return;
                }
                dashClone.style.transition = `transform ${scaleMs(130)}ms ease-in, opacity ${scaleMs(130)}ms ease-in`;
                dashClone.style.transform = 'translate(0px, 0px) scale(1)';
                dashClone.style.opacity = attackNegated ? '0' : '1';
                await wait(130);
            }
        } finally {
            if (dashClone) dashClone.remove();
            if (holo && holo.stage) holo.stage.remove();
            if (attackerDomCard) {
                attackerDomCard.classList.remove('vfx-card-hidden');
                attackerDomCard.classList.remove('vfx-holo-source-active');
            }
            if (useHologram) {
                setPersistentHoloSuppressed(holoKey, false);
            }
        }
    }

    async function playAttackAfter(attackerKey, attackerSlot, targetSlot, preSnapshot, result, state) {
        const cacheKey = `${attackerKey}:${attackerSlot}`;
        const cached = pendingAttackCache.get(cacheKey);
        pendingAttackCache.delete(cacheKey);

        if (!hasDom()) return;
        const sfx = getSfx();

        if (result && result.negated) {
            await wait(180);
            return;
        }

        const defenderKey = getOpponentKey(attackerKey);
        const attackerEl = getMonsterSlotEl(attackerKey, attackerSlot);
        const targetEl = targetSlot !== null
            ? getMonsterSlotEl(defenderKey, targetSlot)
            : (getLpEl(defenderKey) || getHudEl(defenderKey));

        const p1 = cached && cached.attackerVis ? getRectCenter(cached.attackerVis.rect) : getCenter(attackerEl);
        const p2 = cached && cached.targetVis ? getRectCenter(cached.targetVis.rect) : getCenter(targetEl);

        const attackerCard = (preSnapshot && preSnapshot.attackerCard) || (cached && cached.attackerCard) || null;
        const isDirect = targetSlot === null;
        const isEpicHit = Boolean(attackerCard && attackerCard.atk >= 2400);

        const postTarget = targetSlot !== null && state
            ? state.players[defenderKey].monsterZone[targetSlot]
            : null;
        const postAttacker = state ? state.players[attackerKey].monsterZone[attackerSlot] : null;

        const targetDestroyed = Boolean(preSnapshot && preSnapshot.targetExisted && !postTarget);
        const attackerDestroyed = Boolean(preSnapshot && preSnapshot.attackerExisted && !postAttacker);
        const attackerLpLoss = preSnapshot && state
            ? (preSnapshot.lp[attackerKey] || 0) - state.players[attackerKey].lp
            : 0;
        const isRecoilBlock = result && typeof result.defenseRecoil === 'number'
            ? result.defenseRecoil > 0
            : (!isDirect && !targetDestroyed && !attackerDestroyed && attackerLpLoss > 0);

        if (result && result.elemental) {
            if (result.elemental.status === 'advantage') {
                spawnFloatingText(p1.x, p1.y - 26, '▲ VANTAGEM +300!', 'buff');
            } else if (result.elemental.status === 'disadvantage') {
                spawnFloatingText(p1.x, p1.y - 26, '▼ FRAQUEZA -300! (-300 PV)', 'destroy');
                spawnImpactBurst(p1.x, p1.y, 'destroy');
            }
        }

        if (isRecoilBlock) {
            if (sfx) sfx.playShieldBlock();
            spawnShieldBarrier(p2.x, p2.y);
            spawnCanvasBurst(p2.x, p2.y, 'shield', 26);
            spawnCanvasBolt(p2.x, p2.y, p1.x, p1.y, 'shield', scaleMs(260));
            spawnFloatingText(p2.x, p2.y - 18, 'DEFESA IMPENETRÁVEL!', 'buff');
        } else {
            if (sfx) {
                if (isDirect) sfx.playDirectHit();
                else sfx.playImpact(isEpicHit || targetDestroyed);
            }
            spawnSlash(p2.x, p2.y, isDirect ? 'direct' : (isEpicHit ? 'epic' : 'attack'));
            spawnImpactBurst(p2.x, p2.y, isDirect ? 'direct' : (isEpicHit ? 'epic' : 'attack'));
            if (isDirect || isEpicHit) {
                spawnCanvasBurst(p2.x, p2.y, isDirect ? 'direct' : 'epic', 36);
            }
        }

        if (state && state.players && preSnapshot) {
            const targetCard = (preSnapshot && preSnapshot.targetCard) || (cached && cached.targetCard) || null;
            if (targetDestroyed) {
                if (sfx) sfx.playShatter();
                let targetDestroyVis = cached && cached.targetVis ? cached.targetVis : null;
                if (cached && cached.targetWasFaceDown && targetCard && targetDestroyVis && targetDestroyVis.rect) {
                    targetDestroyVis = buildCardVisualFromData(targetDestroyVis.rect, targetCard);
                }
                playElementalDestroy(targetDestroyVis, targetCard && targetCard.element, p2);
                spawnFloatingText(p2.x, p2.y - 16, 'DESTRUÍDO!', 'destroy');
                shakeArena();
            }

            if (attackerDestroyed) {
                if (sfx) sfx.playShatter();
                playElementalDestroy(
                    cached && cached.attackerVis ? cached.attackerVis : null,
                    attackerCard && attackerCard.element,
                    p1
                );
                spawnFloatingText(p1.x, p1.y - 16, 'DESTRUÍDO!', 'destroy');
                shakeArena();
            }

            let maxLoss = 0;
            const sides = ['player', 'npc'];
            for (let i = 0; i < sides.length; i++) {
                const side = sides[i];
                const preLp = preSnapshot.lp[side] || 0;
                const postLp = state.players[side].lp;
                const loss = preLp - postLp;
                if (loss > 0) {
                    maxLoss = Math.max(maxLoss, loss);
                    const hudEl = getHudEl(side);
                    pulseClass(hudEl, 'vfx-hud-damage', 560);
                    animateLpChange(side, preLp, postLp);
                    const lpPos = getCenter(getLpEl(side) || hudEl);
                    spawnImpactBurst(lpPos.x, lpPos.y, 'damage');
                    spawnFloatingText(lpPos.x, lpPos.y - 12, `-${loss} PV`, 'damage');
                    if (loss >= 800) {
                        shakeArena();
                    }
                }
            }

            if (isDirect || maxLoss >= 1000 || isEpicHit) {
                flashScreen(isDirect ? 'direct' : 'epic');
            }
        }
    }

    function playTwistEffect(result) {
        if (!hasDom() || !result || !result.ok || result.outcome === 'cancelled' || !result.beneficiary) {
            return;
        }

        const sfx = getSfx();
        const beneficiary = result.beneficiary;
        const oppKey = getOpponentKey(beneficiary);
        const optionId = result.option && result.option.id;
        const effectData = result.effectData || {};

        if (optionId === 'heal_1000') {
            if (sfx) sfx.playHeal();
            const hudEl = getHudEl(beneficiary);
            pulseClass(hudEl, 'vfx-hud-heal', 620);
            const pos = getCenter(getLpEl(beneficiary) || hudEl);
            spawnImpactBurst(pos.x, pos.y, 'heal');
            spawnFloatingText(pos.x, pos.y - 12, '+1000 PV', 'heal');
        } else if (optionId === 'destroy_strongest' && effectData.destroyedSlot !== null && effectData.destroyedOwner) {
            if (sfx) sfx.playShatter();
            const slotEl = getMonsterSlotEl(effectData.destroyedOwner, effectData.destroyedSlot);
            const pos = getCenter(slotEl);
            const destroyVis = consumeCachedDestroySnapshot(
                effectData.destroyedOwner,
                effectData.destroyedSlot,
                effectData.destroyedCard
            );
            const elem = effectData.destroyedCard && effectData.destroyedCard.element;
            playElementalDestroy(destroyVis, elem, pos);
            spawnImpactBurst(pos.x, pos.y, 'destroy');
            spawnFloatingText(pos.x, pos.y - 16, 'DESTRUÍDO!', 'destroy');
            shakeArena();
        } else if (optionId === 'draw_3') {
            if (sfx) sfx.playSpell();
            const hudEl = getHudEl(beneficiary);
            const pos = getCenter(hudEl);
            spawnImpactBurst(pos.x, pos.y, 'spell');
            if (effectData.drawnCount > 0) {
                spawnFloatingText(pos.x, pos.y - 12, `+${effectData.drawnCount} CARTAS`, 'buff');
            }
        } else if (optionId === 'recover_graveyard') {
            if (sfx) sfx.playSpell();
            const hudEl = getHudEl(beneficiary);
            const pos = getCenter(hudEl);
            spawnImpactBurst(pos.x, pos.y, 'spell');
            spawnFloatingText(pos.x, pos.y - 12, 'RESGATADA!', 'buff');
        } else if (optionId === 'reveal_hand') {
            if (sfx) sfx.playSpell();
            const targetEl = oppKey === 'npc' ? document.getElementById('npc-hand') : document.getElementById('player-hand');
            const pos = getCenter(targetEl || getHudEl(oppKey));
            spawnImpactBurst(pos.x, pos.y, 'spell');
            spawnFloatingText(pos.x, pos.y - 12, 'MÃO REVELADA!', 'spell');
        }
    }

    function animateSingleDrawFlight(ownerKey, targetEl, durationMs, isStale) {
        const staleCheck = isStale || function () { return false; };
        const layer = getLayer();
        if (!layer || !targetEl || typeof targetEl.getBoundingClientRect !== 'function') {
            return Promise.resolve();
        }

        const deckEl = getDeckPileEl(ownerKey);
        const startRect = deckEl && typeof deckEl.getBoundingClientRect === 'function'
            ? deckEl.getBoundingClientRect()
            : { left: 40, top: 40, width: 84, height: 118 };
        const endRect = targetEl.getBoundingClientRect();

        if (!endRect.width || !endRect.height) {
            targetEl.classList.remove('vfx-card-hidden');
            return Promise.resolve();
        }

        const sfx = getSfx();
        if (sfx && sfx.playCardDraw) {
            sfx.playCardDraw();
        }

        const shouldFlip = ownerKey === 'player' || targetEl.classList.contains('npc-revealed-card');
        const flyWrap = document.createElement('div');
        flyWrap.className = 'vfx-draw-card';
        flyWrap.style.left = '0px';
        flyWrap.style.top = '0px';

        const inner = document.createElement('div');
        inner.className = 'vfx-draw-inner';

        const backFace = document.createElement('div');
        backFace.className = `vfx-draw-face vfx-draw-back deck-card-back deck-back-${ownerKey}`;
        backFace.innerHTML = `<span class="deck-emblem">${ownerKey === 'player' ? '⚡' : '✦'}</span>`;
        inner.appendChild(backFace);

        if (shouldFlip) {
            const frontFace = document.createElement('div');
            const cleanClasses = targetEl.className
                .replace(/\bvfx-card-hidden\b/g, '')
                .replace(/\bvfx-card-landed\b/g, '')
                .trim();
            frontFace.className = `vfx-draw-face vfx-draw-front ${cleanClasses}`;
            frontFace.innerHTML = targetEl.innerHTML;
            inner.appendChild(frontFace);
        }

        flyWrap.appendChild(inner);
        layer.appendChild(flyWrap);

        const startW = startRect.width || 84;
        const startH = startRect.height || 118;
        const endW = endRect.width;
        const endH = endRect.height;

        const ctrlX = (startRect.left + endRect.left) / 2 + (ownerKey === 'player' ? -55 : 55);
        const ctrlY = Math.min(startRect.top, endRect.top) + (ownerKey === 'player' ? -65 : 48);

        const totalMs = scaleMs(durationMs || 360);
        const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();

        return new Promise(resolve => {
            const cleanup = () => {
                flyWrap.remove();
                targetEl.classList.remove('vfx-card-hidden');
                if (!staleCheck()) {
                    pulseClass(targetEl, 'vfx-card-landed', 260);
                }
                resolve();
            };

            const step = now => {
                if (staleCheck()) {
                    cleanup();
                    return;
                }
                const rawT = Math.min(1, (now - startTime) / totalMs);
                const ease = 1 - Math.pow(1 - rawT, 3);
                const inv = 1 - ease;

                const curX = inv * inv * startRect.left + 2 * inv * ease * ctrlX + ease * ease * endRect.left;
                const curY = inv * inv * startRect.top + 2 * inv * ease * ctrlY + ease * ease * endRect.top;
                const curW = startW + (endW - startW) * ease;
                const curH = startH + (endH - startH) * ease;

                flyWrap.style.transform = `translate3d(${curX.toFixed(1)}px, ${curY.toFixed(1)}px, 0)`;
                flyWrap.style.width = `${curW.toFixed(1)}px`;
                flyWrap.style.height = `${curH.toFixed(1)}px`;

                if (shouldFlip) {
                    const flipT = Math.max(0, Math.min(1, (rawT - 0.2) / 0.72));
                    const deg = Math.round(flipT * 180);
                    inner.style.transform = `rotateY(${deg}deg)`;
                }

                if (rawT < 1) {
                    requestAnimationFrame(step);
                } else {
                    cleanup();
                }
            };

            if (typeof requestAnimationFrame === 'function') {
                requestAnimationFrame(step);
            } else {
                cleanup();
            }
        });
    }

    async function playDrawAnimation(ownerKey, count = 1, isStale) {
        const staleCheck = isStale || function () { return false; };
        if (!hasDom() || count <= 0) return;

        const handEl = document.getElementById(`${ownerKey}-hand`);
        if (!handEl || !handEl.children || handEl.children.length === 0) return;

        const children = Array.from(handEl.children);
        const targets = children.slice(-Math.min(count, children.length));
        for (let i = 0; i < targets.length; i++) {
            targets[i].classList.add('vfx-card-hidden');
        }

        try {
            const flights = [];
            for (let i = 0; i < targets.length; i++) {
                if (staleCheck()) break;
                flights.push(animateSingleDrawFlight(ownerKey, targets[i], 360, staleCheck));
                if (i < targets.length - 1) {
                    await wait(115);
                }
            }
            await Promise.all(flights);
        } finally {
            for (let i = 0; i < targets.length; i++) {
                targets[i].classList.remove('vfx-card-hidden');
            }
        }
    }

    async function playOpeningDeal(isStale) {
        const staleCheck = isStale || function () { return false; };
        if (!hasDom()) return;

        const playerHand = document.getElementById('player-hand');
        const npcHand = document.getElementById('npc-hand');
        const playerCards = playerHand ? Array.from(playerHand.children) : [];
        const npcCards = npcHand ? Array.from(npcHand.children) : [];

        const allCards = playerCards.concat(npcCards);
        if (allCards.length === 0) return;

        for (let i = 0; i < allCards.length; i++) {
            allCards[i].classList.add('vfx-card-hidden');
        }

        try {
            const maxLen = Math.max(playerCards.length, npcCards.length);
            const flights = [];
            for (let i = 0; i < maxLen; i++) {
                if (staleCheck()) break;
                if (playerCards[i]) {
                    flights.push(animateSingleDrawFlight('player', playerCards[i], 340, staleCheck));
                }
                if (npcCards[i]) {
                    flights.push(animateSingleDrawFlight('npc', npcCards[i], 340, staleCheck));
                }
                if (i < maxLen - 1) {
                    await wait(90);
                }
            }
            await Promise.all(flights);
        } finally {
            for (let i = 0; i < allCards.length; i++) {
                allCards[i].classList.remove('vfx-card-hidden');
            }
        }
    }

    async function playSpecialEvents(events, _state, isStale) {
        const staleCheck = isStale || function () { return false; };
        if (!Array.isArray(events) || events.length === 0 || !hasDom()) return;

        const sfx = getSfx();
        const cardsApi = root.CardDuel.Cards;

        for (let i = 0; i < events.length; i++) {
            if (staleCheck()) return;
            const ev = events[i];
            if (!ev) continue;

            if (ev.kind === 'shield_block') {
                if (sfx) sfx.playShieldBlock();
                const slotEl = getMonsterSlotEl(ev.ownerKey, ev.slot);
                pulseClass(slotEl, 'vfx-slot-shield', 620);
                const pos = getCenter(slotEl);
                spawnShieldBarrier(pos.x, pos.y);
                spawnImpactBurst(pos.x, pos.y, 'shield');
                spawnFloatingText(pos.x, pos.y - 18, '🛡️ ESCUDO!', 'shield');
                playBanner(
                    { ...ev.card, desc: 'Escudo Único absorveu a destruição!' },
                    'ESCUDO ATIVADO!',
                    'special',
                    560
                );
                await wait(340);
                continue;
            }

            if (ev.kind === 'piercing') {
                if (sfx) sfx.playImpact(true);
                const targetHud = getHudEl(ev.targetOwnerKey);
                pulseClass(targetHud, 'vfx-hud-damage', 540);
                const pos = getCenter(getLpEl(ev.targetOwnerKey) || targetHud);
                spawnImpactBurst(pos.x, pos.y, 'damage');
                spawnFloatingText(pos.x, pos.y - 14, `⚡ -${ev.value} PERFURANTE`, 'damage');
                await wait(240);
                continue;
            }

            if (ev.kind === 'special_effect') {
                if (ev.action === 'heal_lp') {
                    if (sfx) sfx.playHeal();
                } else if (sfx) {
                    if (sfx.playSpecialEffect) sfx.playSpecialEffect();
                    else sfx.playSpell();
                }

                const summary =
                    (cardsApi && cardsApi.formatSpecialEffect && ev.card && cardsApi.formatSpecialEffect(ev.card.specialEffect)) ||
                    (ev.card && ev.card.desc) ||
                    '';
                playBanner({ ...ev.card, desc: summary }, 'EFEITO ESPECIAL!', 'special', 640);

                const slotEl = getMonsterSlotEl(ev.ownerKey, ev.slot);
                if (slotEl) {
                    pulseClass(slotEl, 'vfx-slot-special', 620);
                }
                const originPos = getCenter(slotEl || getHudEl(ev.ownerKey));

                if (ev.action === 'heal_lp') {
                    const hudEl = getHudEl(ev.ownerKey);
                    pulseClass(hudEl, 'vfx-hud-heal', 600);
                    const pos = getCenter(getLpEl(ev.ownerKey) || hudEl);
                    spawnImpactBurst(pos.x, pos.y, 'heal');
                    spawnFloatingText(pos.x, pos.y - 12, `+${ev.value} PV`, 'heal');
                } else if (ev.action === 'damage_lp') {
                    const targetHud = getHudEl(ev.targetOwnerKey);
                    const pos = getCenter(getLpEl(ev.targetOwnerKey) || targetHud);
                    spawnBeam(originPos.x, originPos.y, pos.x, pos.y, 'special', 280);
                    pulseClass(targetHud, 'vfx-hud-damage', 560);
                    spawnImpactBurst(pos.x, pos.y, 'damage');
                    spawnFloatingText(pos.x, pos.y - 12, `-${ev.value} PV`, 'damage');
                    shakeArena();
                } else if (ev.action === 'buff_all_allies_atk') {
                    const slots = ev.affectedSlots || [];
                    for (let s = 0; s < slots.length; s++) {
                        const allyEl = getMonsterSlotEl(ev.ownerKey, slots[s]);
                        pulseClass(allyEl, 'vfx-slot-buff', 620);
                        const pos = getCenter(allyEl);
                        spawnImpactBurst(pos.x, pos.y, 'special');
                        spawnFloatingText(pos.x, pos.y - 14, `+${ev.value} ATK`, 'buff');
                    }
                } else if (ev.action === 'debuff_strongest_enemy_atk' && ev.targetSlot !== null && ev.targetSlot !== undefined) {
                    const tSlotEl = getMonsterSlotEl(ev.targetOwnerKey, ev.targetSlot);
                    const pos = getCenter(tSlotEl);
                    spawnBeam(originPos.x, originPos.y, pos.x, pos.y, 'trap', 260);
                    spawnImpactBurst(pos.x, pos.y, 'trap');
                    spawnFloatingText(pos.x, pos.y - 14, `-${ev.value} ATK`, 'damage');
                } else if (ev.action === 'destroy_strongest_enemy' && ev.targetSlot !== null && ev.targetSlot !== undefined && ev.destroyed) {
                    const targetEl = getMonsterSlotEl(ev.targetOwnerKey, ev.targetSlot);
                    const pos = getCenter(targetEl);
                    spawnBeam(originPos.x, originPos.y, pos.x, pos.y, 'destroy', 260);
                    if (sfx) sfx.playShatter();
                    const destroyVis = consumeCachedDestroySnapshot(ev.targetOwnerKey, ev.targetSlot, ev.targetCard);
                    playElementalDestroy(destroyVis, ev.targetCard && ev.targetCard.element, pos);
                    spawnImpactBurst(pos.x, pos.y, 'destroy');
                    spawnFloatingText(pos.x, pos.y - 14, 'DESTRUÍDO!', 'destroy');
                    shakeArena();
                } else if (ev.action === 'draw_cards' && ev.drawnCount > 0) {
                    await playDrawAnimation(ev.ownerKey, ev.drawnCount, staleCheck);
                }

                await wait(ev.action === 'draw_cards' ? 180 : 380);
            }
        }
    }

    async function playPreset(presetOrId, options = {}) {
        const engine = root.CardDuel.VFXEngine;
        if (!engine || typeof engine.play !== 'function') {
            return { ok: false, executedSteps: 0, reason: 'engine_unavailable' };
        }
        const ctx = {
            ...options,
            layer: options.layer || getLayer(),
            scaleMs,
            spawnParticles: options.spawnParticles || addCanvasParticles
        };
        return engine.play(presetOrId, ctx);
    }

    root.CardDuel.VFX = {
        getSpeedMultiplier,
        toggleSpeed,
        scaleMs,
        wait,
        clearAll,
        playPreset,
        playSummonEffect,
        playSetEffect,
        playFieldActivate,
        playSpellBefore,
        playSpellAfter,
        playAttackBefore,
        playAttackAfter,
        playHologramAttack,
        playHologramSpell,
        shouldProjectFieldHologram,
        syncFieldHolograms,
        clearFieldHolograms,
        playDrawAnimation,
        playOpeningDeal,
        playBanner,
        playTwistEffect,
        playSpecialEvents,
        cacheDestroySnapshot,
        playElementalDestroy,
        spawnBeam,
        spawnImpactBurst,
        spawnFloatingText
    };
})();
