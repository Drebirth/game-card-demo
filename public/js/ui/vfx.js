(function () {
    'use strict';

    const root = typeof window !== 'undefined' ? window : globalThis;
    root.CardDuel = root.CardDuel || {};

    const SPEED_KEY = 'card_duel_vfx_speed';
    let speedMultiplier = readSpeedPref();

    const VARIANT_COLORS = {
        attack: '#fbbf24',
        direct: '#ef4444',
        epic: '#38bdf8',
        spell: '#22d3ee',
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
            ctx.lineWidth = 2.6;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            ctx.moveTo(b.points[0].x, b.points[0].y);
            for (let k = 1; k < b.points.length; k++) {
                ctx.lineTo(b.points[k].x, b.points[k].y);
            }
            ctx.stroke();

            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1;
            ctx.stroke();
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

            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vx *= p.drag;
            p.vy = p.vy * p.drag + p.gravity * dt;
            p.rot += p.vRot * dt;

            const alpha = Math.max(0, p.life / p.maxLife);
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.fillStyle = p.color;
            ctx.shadowColor = p.color;
            ctx.shadowBlur = p.shard ? 10 : 8;
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);

            if (p.shard) {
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
            'vfx-slot-buff'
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
        setTimeout(() => ghost.remove(), scaleMs(470));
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

    async function playSpellBefore(casterKey, spellCard, targetSlot, isStale) {
        const staleCheck = isStale || function () { return false; };
        if (!spellCard || !hasDom()) return;

        const sfx = getSfx();
        if (sfx) sfx.playSpell();

        playBanner(spellCard, 'MAGIA ATIVADA!', 'spell', 620);
        await wait(560);
        if (staleCheck()) return;

        const oppKey = getOpponentKey(casterKey);
        const casterPos = getCenter(getHudEl(casterKey));

        if (spellCard.effectType === 'damage_lp') {
            const targetPos = getCenter(getLpEl(oppKey) || getHudEl(oppKey));
            spawnBeam(casterPos.x, casterPos.y, targetPos.x, targetPos.y, 'spell', 320);
            await wait(320);
        } else if (spellCard.effectType === 'destroy_monster' && targetSlot !== null) {
            const targetPos = getCenter(getMonsterSlotEl(oppKey, targetSlot));
            spawnBeam(casterPos.x, casterPos.y, targetPos.x, targetPos.y, 'spell', 320);
            await wait(320);
        }
    }

    function playSpellAfter(casterKey, spellCard, targetSlot) {
        if (!spellCard || !hasDom()) return;
        const oppKey = getOpponentKey(casterKey);
        const sfx = getSfx();

        if (spellCard.effectType === 'buff_atk' && targetSlot !== null) {
            const slotEl = getMonsterSlotEl(casterKey, targetSlot);
            pulseClass(slotEl, 'vfx-slot-buff', 650);
            const pos = getCenter(slotEl);
            spawnImpactBurst(pos.x, pos.y, 'spell');
            spawnFloatingText(pos.x, pos.y - 16, `+${spellCard.value} ATK`, 'buff');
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
            if (sfx) sfx.playShatter();
            const pos = getCenter(getMonsterSlotEl(oppKey, targetSlot));
            spawnCanvasShatter(pos.x, pos.y, 'destroy', 20);
            spawnImpactBurst(pos.x, pos.y, 'destroy');
            spawnFloatingText(pos.x, pos.y - 14, 'DESTRUÍDO!', 'destroy');
            shakeArena();
        }
    }

    function captureCardVisual(slotEl) {
        if (!slotEl || typeof slotEl.getBoundingClientRect !== 'function') return null;
        const cardNode = slotEl.querySelector('.card');
        if (!cardNode) {
            return { rect: slotEl.getBoundingClientRect(), className: 'card card-monster', html: '' };
        }
        return {
            rect: cardNode.getBoundingClientRect(),
            className: cardNode.className,
            html: cardNode.innerHTML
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

    async function playAttackBefore(attackerKey, attackerSlot, targetSlot, trapCard, trapSlot, isStale, state) {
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
        const attackerCard = state ? state.players[attackerKey].monsterZone[attackerSlot] : null;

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
        let dashClone = null;

        try {
            if (layer && attackerVis) {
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
                    if (sfx) sfx.playShatter();
                    spawnCanvasShatter(p1.x, p1.y, 'trap', 22);
                    spawnImpactBurst(p1.x, p1.y, 'trap');
                    spawnFloatingText(p1.x, p1.y - 14, 'DESTRUÍDO!', 'trap');
                    shakeArena();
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

            // Fase 4: Flip 3D em Defesa Oculta (se ataque não foi anulado)
            if (!attackNegated && targetCard && targetCard.faceDown && targetVis) {
                await playFlipReveal3D(targetVis.rect, targetCard);
                if (staleCheck()) return;
            }

            // Fase 5: Hitstop curto no ponto de choque + retorno do atacante
            if (dashClone) {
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
            if (attackerDomCard) attackerDomCard.classList.remove('vfx-card-hidden');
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
            if (targetDestroyed) {
                if (sfx) sfx.playShatter();
                if (cached && cached.targetVis) {
                    spawnShatterGhost(cached.targetVis);
                } else {
                    spawnCanvasShatter(p2.x, p2.y, 'destroy', 22);
                }
                spawnFloatingText(p2.x, p2.y - 16, 'DESTRUÍDO!', 'destroy');
                shakeArena();
            }

            if (attackerDestroyed) {
                if (sfx) sfx.playShatter();
                if (cached && cached.attackerVis) {
                    spawnShatterGhost(cached.attackerVis);
                } else {
                    spawnCanvasShatter(p1.x, p1.y, 'destroy', 22);
                }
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
            const pos = getCenter(getMonsterSlotEl(effectData.destroyedOwner, effectData.destroyedSlot));
            spawnCanvasShatter(pos.x, pos.y, 'destroy', 22);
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
                    const pos = getCenter(getMonsterSlotEl(ev.targetOwnerKey, ev.targetSlot));
                    spawnBeam(originPos.x, originPos.y, pos.x, pos.y, 'destroy', 260);
                    if (sfx) sfx.playShatter();
                    spawnCanvasShatter(pos.x, pos.y, 'destroy', 18);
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

    root.CardDuel.VFX = {
        getSpeedMultiplier,
        toggleSpeed,
        scaleMs,
        wait,
        clearAll,
        playSummonEffect,
        playSetEffect,
        playSpellBefore,
        playSpellAfter,
        playAttackBefore,
        playAttackAfter,
        playDrawAnimation,
        playOpeningDeal,
        playBanner,
        playTwistEffect,
        playSpecialEvents,
        spawnBeam,
        spawnImpactBurst,
        spawnFloatingText
    };
})();
