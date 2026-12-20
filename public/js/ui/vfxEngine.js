(function () {
    'use strict';

    const root = typeof window !== 'undefined' ? window : globalThis;
    root.CardDuel = root.CardDuel || {};

    const MAX_STEPS = 24;
    const MIN_DURATION_MS = 20;
    const MAX_DURATION_MS = 5000;
    const MAX_PARTICLES = 120;
    const SAFE_COLOR_RE = /^(#[0-9a-fA-F]{3,8}|rgba?\(\s*[\d.,\s%]+\)|var\(--[a-zA-Z0-9-_]+\))$/;

    const ELEMENT_COLORS = {
        fire: '#f97316',
        water: '#0ea5e9',
        ice: '#67e8f9',
        air: '#34d399',
        electric: '#facc15',
        light: '#fde68a',
        shadow: '#a855f7',
        neutral: '#38bdf8'
    };

    const ELEMENT_ATTACK_PRESETS = {
        fire: 'fire_slash',
        water: 'water_surge',
        ice: 'ice_shatter',
        air: 'air_gust',
        electric: 'electric_strike',
        light: 'light_radiance',
        shadow: 'shadow_eclipse',
        neutral: 'attack_slash'
    };

    const activeNodes = new Set();
    const activeTimers = new Set();
    const activeAnimations = new Set();
    const primitiveRegistry = new Map();
    const presetRegistry = new Map();

    function hasDom() {
        return typeof document !== 'undefined';
    }

    function prefersReducedMotion() {
        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
            return false;
        }
        try {
            return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        } catch {
            return false;
        }
    }

    function clampNumber(val, min, max, fallback) {
        const num = Number(val);
        if (!Number.isFinite(num)) return fallback;
        return Math.max(min, Math.min(max, num));
    }

    function sanitizeColor(color, fallback = '#38bdf8') {
        if (typeof color === 'string' && SAFE_COLOR_RE.test(color.trim())) {
            return color.trim();
        }
        return fallback;
    }

    function waitMs(ms) {
        return new Promise(resolve => {
            const id = setTimeout(() => {
                activeTimers.delete(id);
                resolve();
            }, ms);
            activeTimers.add(id);
        });
    }

    function trackNode(node) {
        if (node) activeNodes.add(node);
        return node;
    }

    function removeTrackedNode(node) {
        if (!node) return;
        activeNodes.delete(node);
        if (typeof node.remove === 'function') {
            node.remove();
        }
    }

    function getLayer(ctx) {
        if (ctx && ctx.layer) return ctx.layer;
        if (!hasDom()) return null;
        return document.getElementById('vfx-layer');
    }

    function getCenterFromRect(rect) {
        if (!rect) return null;
        return {
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2
        };
    }

    function resolveAnchorPoint(ctx, targetMode) {
        const useSource = targetMode === 'source' || targetMode === 'attacker';
        if (useSource) {
            if (ctx.fromRect) return getCenterFromRect(ctx.fromRect);
            if (ctx.sourceEl && typeof ctx.sourceEl.getBoundingClientRect === 'function') {
                return getCenterFromRect(ctx.sourceEl.getBoundingClientRect());
            }
            if (ctx.point) return ctx.point;
        } else {
            if (ctx.toRect) return getCenterFromRect(ctx.toRect);
            if (ctx.targetEl && typeof ctx.targetEl.getBoundingClientRect === 'function') {
                return getCenterFromRect(ctx.targetEl.getBoundingClientRect());
            }
            if (ctx.fromRect) return getCenterFromRect(ctx.fromRect);
            if (ctx.sourceEl && typeof ctx.sourceEl.getBoundingClientRect === 'function') {
                return getCenterFromRect(ctx.sourceEl.getBoundingClientRect());
            }
            if (ctx.point) return ctx.point;
        }
        return null;
    }

    function resolveTargetElement(ctx, targetMode) {
        if (targetMode === 'source' || targetMode === 'attacker') {
            return ctx.sourceEl || ctx.targetEl || null;
        }
        return ctx.targetEl || ctx.sourceEl || null;
    }

    function getScaledDuration(ctx, rawDuration, fallback = 240) {
        const base = clampNumber(rawDuration, MIN_DURATION_MS, MAX_DURATION_MS, fallback);
        if (ctx && typeof ctx.scaleMs === 'function') {
            return clampNumber(ctx.scaleMs(base), MIN_DURATION_MS, MAX_DURATION_MS, base);
        }
        return base;
    }

    function runWaapi(el, keyframes, options) {
        if (!el || typeof el.animate !== 'function') {
            return Promise.resolve();
        }
        const anim = el.animate(keyframes, options);
        activeAnimations.add(anim);
        return anim.finished
            .catch(() => {
                // Cancelada via clearAll ou elemento removido
            })
            .finally(() => {
                activeAnimations.delete(anim);
            });
    }

    /* ==================== PRIMITIVAS ATÔMICAS ==================== */

    async function primRing(ctx, step) {
        const layer = getLayer(ctx);
        const point = resolveAnchorPoint(ctx, step.params.target || 'target');
        if (!layer || !point) return;

        const duration = getScaledDuration(ctx, step.duration, 420);
        const size = clampNumber(step.params.size, 24, 360, 88);
        const scale = clampNumber(step.params.scale, 1.1, 6, 2.2);
        const color = sanitizeColor(step.params.color || ctx.color);

        const el = trackNode(document.createElement('div'));
        el.className = 'vfx-prim-ring';
        el.style.left = `${point.x}px`;
        el.style.top = `${point.y}px`;
        el.style.width = `${size}px`;
        el.style.height = `${size}px`;
        el.style.borderColor = color;
        el.style.boxShadow = `0 0 18px ${color}, inset 0 0 12px ${color}`;
        layer.appendChild(el);

        try {
            if (ctx.reducedMotion) {
                await runWaapi(el, [
                    { opacity: 0.75, transform: 'translate(-50%, -50%) scale(0.9)' },
                    { opacity: 0, transform: 'translate(-50%, -50%) scale(1.15)' }
                ], { duration: Math.min(duration, 240), easing: 'ease-out', fill: 'forwards' });
            } else {
                await runWaapi(el, [
                    { opacity: 0.95, transform: 'translate(-50%, -50%) scale(0.35)' },
                    { opacity: 0, transform: `translate(-50%, -50%) scale(${scale})` }
                ], { duration, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' });
            }
        } finally {
            removeTrackedNode(el);
        }
    }

    async function primFlash(ctx, step) {
        const layer = getLayer(ctx);
        const point = resolveAnchorPoint(ctx, step.params.target || 'target');
        if (!layer || !point) return;

        const duration = getScaledDuration(ctx, step.duration, 220);
        const size = clampNumber(step.params.size, 32, 320, 128);
        const color = sanitizeColor(step.params.color || ctx.color);

        const el = trackNode(document.createElement('div'));
        el.className = 'vfx-prim-flash';
        el.style.left = `${point.x}px`;
        el.style.top = `${point.y}px`;
        el.style.width = `${size}px`;
        el.style.height = `${size}px`;
        el.style.background = `radial-gradient(circle, #ffffff 0%, ${color} 45%, transparent 74%)`;
        layer.appendChild(el);

        try {
            await runWaapi(el, [
                { opacity: 0, transform: 'translate(-50%, -50%) scale(0.4)' },
                { opacity: 0.9, transform: 'translate(-50%, -50%) scale(1.05)', offset: 0.35 },
                { opacity: 0, transform: 'translate(-50%, -50%) scale(1.35)' }
            ], { duration, easing: 'ease-out', fill: 'forwards' });
        } finally {
            removeTrackedNode(el);
        }
    }

    async function primSlash(ctx, step) {
        const layer = getLayer(ctx);
        const point = resolveAnchorPoint(ctx, step.params.target || 'target');
        if (!layer || !point) return;

        const duration = getScaledDuration(ctx, step.duration, 260);
        const angle = clampNumber(step.params.angle, -180, 180, -32);
        const length = clampNumber(step.params.length, 48, 280, 150);
        const color = sanitizeColor(step.params.color || ctx.color);

        const el = trackNode(document.createElement('div'));
        el.className = 'vfx-prim-slash';
        el.style.left = `${point.x}px`;
        el.style.top = `${point.y}px`;
        el.style.width = `${length}px`;
        el.style.background = `linear-gradient(90deg, transparent 0%, ${color} 28%, #ffffff 52%, ${color} 76%, transparent 100%)`;
        el.style.boxShadow = `0 0 18px ${color}`;
        layer.appendChild(el);

        try {
            await runWaapi(el, [
                { opacity: 0, transform: `translate(-50%, -50%) rotate(${angle}deg) scaleX(0.15)` },
                { opacity: 1, transform: `translate(-50%, -50%) rotate(${angle}deg) scaleX(1.05)`, offset: 0.38 },
                { opacity: 0, transform: `translate(-50%, -50%) rotate(${angle}deg) scaleX(1.35)` }
            ], { duration, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' });
        } finally {
            removeTrackedNode(el);
        }
    }

    async function primShake(ctx, step) {
        if (ctx.reducedMotion) return;
        const el = resolveTargetElement(ctx, step.params.target || 'target');
        if (!el) return;

        const duration = getScaledDuration(ctx, step.duration, 220);
        const power = clampNumber(step.params.power, 1, 24, 6);

        await runWaapi(el, [
            { transform: 'translate3d(0, 0, 0)' },
            { transform: `translate3d(${power}px, ${-Math.round(power * 0.4)}px, 0)` },
            { transform: `translate3d(${-power}px, ${Math.round(power * 0.3)}px, 0)` },
            { transform: `translate3d(${Math.round(power * 0.6)}px, ${-Math.round(power * 0.2)}px, 0)` },
            { transform: 'translate3d(0, 0, 0)' }
        ], { duration, easing: 'ease-in-out' });
    }

    async function primScalePulse(ctx, step) {
        const el = resolveTargetElement(ctx, step.params.target || 'source');
        if (!el) return;

        const duration = getScaledDuration(ctx, step.duration, 280);
        const scale = ctx.reducedMotion ? 1.03 : clampNumber(step.params.scale, 0.7, 1.5, 1.12);

        await runWaapi(el, [
            { transform: 'scale(1)' },
            { transform: `scale(${scale})`, offset: 0.4 },
            { transform: 'scale(1)' }
        ], { duration, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
    }

    async function primFlight(ctx, step) {
        const layer = getLayer(ctx);
        const sourceEl = ctx.sourceEl || null;
        const fromRect = ctx.fromRect || (sourceEl && typeof sourceEl.getBoundingClientRect === 'function' ? sourceEl.getBoundingClientRect() : null);
        const toRect = ctx.toRect || (ctx.targetEl && typeof ctx.targetEl.getBoundingClientRect === 'function' ? ctx.targetEl.getBoundingClientRect() : null);
        if (!layer || !fromRect || !toRect) return;

        const style = step.params.style || 'arc';
        const duration = getScaledDuration(ctx, step.duration, style === 'direct' ? 240 : style === 'slam' ? 460 : 380);
        const color = sanitizeColor(step.params.color || ctx.color);

        const ghost = trackNode(document.createElement('div'));
        ghost.className = 'vfx-prim-flight';
        ghost.style.left = `${fromRect.left}px`;
        ghost.style.top = `${fromRect.top}px`;
        ghost.style.width = `${fromRect.width}px`;
        ghost.style.height = `${fromRect.height}px`;
        ghost.style.boxShadow = `0 0 22px ${color}`;
        if (sourceEl && typeof sourceEl.innerHTML === 'string' && step.params.cloneHtml !== false) {
            ghost.innerHTML = sourceEl.innerHTML;
            ghost.className += ` ${sourceEl.className || ''}`;
            ghost.style.position = 'fixed';
            ghost.style.margin = '0';
            ghost.style.transformOrigin = 'top left';
            ghost.style.pointerEvents = 'none';
            ghost.style.zIndex = '999';
        }
        layer.appendChild(ghost);

        const dx = toRect.left - fromRect.left;
        const dy = toRect.top - fromRect.top;
        const scaleX = fromRect.width > 0 ? toRect.width / fromRect.width : 1;
        const scaleY = fromRect.height > 0 ? toRect.height / fromRect.height : 1;

        let keyframes;
        if (ctx.reducedMotion || style === 'direct') {
            keyframes = [
                { transform: 'translate3d(0, 0, 0) scale(1)', offset: 0 },
                { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${scaleX}, ${scaleY})`, offset: 1 }
            ];
        } else if (style === 'slam') {
            keyframes = [
                { transform: 'translate3d(0, 0, 0) scale(1)', offset: 0 },
                { transform: `translate3d(${dx * 0.55}px, ${dy * 0.65 - 24}px, 0) scale(1.2) rotate(-4deg)`, offset: 0.45 },
                { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${scaleX * 1.12}, ${scaleY * 1.12}) rotate(0deg)`, offset: 0.85 },
                { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${scaleX}, ${scaleY}) rotate(0deg)`, offset: 1 }
            ];
        } else {
            keyframes = [
                { transform: 'translate3d(0, 0, 0) scale(1) rotate(0deg)', offset: 0 },
                { transform: `translate3d(${dx * 0.5}px, ${dy * 0.5 - 20}px, 0) scale(1.08) rotate(-6deg)`, offset: 0.5 },
                { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${scaleX}, ${scaleY}) rotate(0deg)`, offset: 1 }
            ];
        }

        const prevVisibility = sourceEl && step.params.hideSource ? sourceEl.style.visibility : null;
        if (sourceEl && step.params.hideSource) {
            sourceEl.style.visibility = 'hidden';
        }

        try {
            await runWaapi(ghost, keyframes, {
                duration,
                easing: style === 'slam' ? 'cubic-bezier(0.2, 0.9, 0.25, 1)' : 'cubic-bezier(0.22, 1, 0.36, 1)',
                fill: 'forwards'
            });
        } finally {
            if (sourceEl && step.params.hideSource) {
                sourceEl.style.visibility = prevVisibility || '';
            }
            removeTrackedNode(ghost);
        }
    }

    async function primParticles(ctx, step) {
        if (typeof ctx.spawnParticles !== 'function') return;
        const point = resolveAnchorPoint(ctx, step.params.target || 'target');
        if (!point) return;

        const baseCount = clampNumber(step.params.count, 1, MAX_PARTICLES, 18);
        const count = ctx.reducedMotion ? Math.min(6, baseCount) : Math.round(baseCount);
        const color = sanitizeColor(step.params.color || ctx.color);
        const spread = clampNumber(step.params.spread, 0.3, 3, 1);
        const duration = getScaledDuration(ctx, step.duration, 420);

        const particles = [];
        for (let i = 0; i < count; i++) {
            const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
            const speed = (1.6 + Math.random() * 2.8) * spread;
            const maxLife = Math.max(120, Math.round(duration * (0.65 + Math.random() * 0.5)));
            particles.push({
                x: point.x,
                y: point.y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                size: 2 + Math.random() * 2.4,
                rot: Math.random() * Math.PI,
                vRot: (Math.random() - 0.5) * 0.2,
                life: maxLife,
                maxLife,
                color,
                shard: Boolean(step.params.shard)
            });
        }

        ctx.spawnParticles(particles);
    }

    async function primWait(ctx, step) {
        const duration = getScaledDuration(ctx, step.duration, 120);
        await waitMs(duration);
    }

    function registerPrimitive(name, fn) {
        if (typeof name !== 'string' || !name.trim() || typeof fn !== 'function') {
            return false;
        }
        primitiveRegistry.set(name.trim(), fn);
        return true;
    }

    registerPrimitive('ring', primRing);
    registerPrimitive('flash', primFlash);
    registerPrimitive('slash', primSlash);
    registerPrimitive('shake', primShake);
    registerPrimitive('scalePulse', primScalePulse);
    registerPrimitive('flight', primFlight);
    registerPrimitive('particles', primParticles);
    registerPrimitive('wait', primWait);

    /* ==================== VALIDAÇÃO E RECEITAS ==================== */

    function validatePreset(preset) {
        if (!preset || typeof preset !== 'object') {
            return { ok: false, error: 'Preset inválido: objeto esperado.' };
        }
        if (typeof preset.id !== 'string' || !preset.id.trim()) {
            return { ok: false, error: 'Preset inválido: campo "id" obrigatório.' };
        }
        if (!Array.isArray(preset.steps) || preset.steps.length === 0) {
            return { ok: false, error: 'Preset inválido: "steps" deve ser um array não vazio.' };
        }
        if (preset.steps.length > MAX_STEPS) {
            return { ok: false, error: `Preset inválido: máximo de ${MAX_STEPS} etapas permitidas.` };
        }

        const sanitizedSteps = [];
        for (let i = 0; i < preset.steps.length; i++) {
            const rawStep = preset.steps[i];
            if (!rawStep || typeof rawStep !== 'object' || typeof rawStep.fx !== 'string') {
                return { ok: false, error: `Etapa ${i} inválida: campo "fx" obrigatório.` };
            }
            const fx = rawStep.fx.trim();
            if (!primitiveRegistry.has(fx)) {
                return { ok: false, error: `Etapa ${i} inválida: primitiva "${fx}" não está na whitelist.` };
            }
            const duration = clampNumber(rawStep.duration, MIN_DURATION_MS, MAX_DURATION_MS, 240);
            const params = rawStep.params && typeof rawStep.params === 'object' && !Array.isArray(rawStep.params)
                ? { ...rawStep.params }
                : {};
            if (params.color !== undefined) {
                params.color = sanitizeColor(params.color, '#38bdf8');
            }
            sanitizedSteps.push({
                fx,
                duration,
                parallel: Boolean(rawStep.parallel),
                params
            });
        }

        return {
            ok: true,
            preset: {
                id: preset.id.trim(),
                label: typeof preset.label === 'string' && preset.label.trim() ? preset.label.trim() : preset.id.trim(),
                color: sanitizeColor(preset.color, '#38bdf8'),
                steps: sanitizedSteps
            }
        };
    }

    function registerPreset(preset) {
        const result = validatePreset(preset);
        if (!result.ok) {
            return result;
        }
        presetRegistry.set(result.preset.id, result.preset);
        return result;
    }

    const DEFAULT_PRESETS = [
        {
            id: 'summon_neon',
            label: 'Invocação Neon',
            color: '#38bdf8',
            steps: [
                { fx: 'scalePulse', duration: 240, params: { target: 'source', scale: 1.12 } },
                { fx: 'ring', parallel: true, duration: 380, params: { target: 'source', size: 84, scale: 2.1 } },
                { fx: 'particles', parallel: true, duration: 380, params: { target: 'source', count: 16, spread: 0.9 } }
            ]
        },
        {
            id: 'set_stealth',
            label: 'Posicionamento Oculto',
            color: '#a855f7',
            steps: [
                { fx: 'scalePulse', duration: 200, params: { target: 'source', scale: 1.06 } },
                { fx: 'ring', parallel: true, duration: 300, params: { target: 'source', size: 70, scale: 1.7 } }
            ]
        },
        {
            id: 'attack_slash',
            label: 'Corte Neon',
            color: '#fbbf24',
            steps: [
                { fx: 'flash', duration: 180, params: { target: 'target', size: 112 } },
                { fx: 'slash', parallel: true, duration: 240, params: { target: 'target', angle: -30, length: 150 } },
                { fx: 'particles', parallel: true, duration: 340, params: { target: 'target', count: 20, spread: 1.1 } },
                { fx: 'shake', parallel: true, duration: 200, params: { target: 'target', power: 6 } }
            ]
        },
        {
            id: 'field_surge',
            label: 'Expansão de Campo',
            color: '#22d3ee',
            steps: [
                { fx: 'ring', duration: 540, params: { target: 'target', size: 96, scale: 4.2 } },
                { fx: 'flash', parallel: true, duration: 320, params: { target: 'target', size: 180 } },
                { fx: 'particles', parallel: true, duration: 480, params: { target: 'target', count: 28, spread: 1.5 } }
            ]
        },
        {
            id: 'fire_slash',
            label: 'Corte Ígneo',
            color: '#f97316',
            steps: [
                { fx: 'flash', duration: 180, params: { target: 'target', size: 130 } },
                { fx: 'slash', parallel: true, duration: 240, params: { target: 'target', angle: -28, length: 165 } },
                { fx: 'particles', parallel: true, duration: 380, params: { target: 'target', count: 26, spread: 1.25 } },
                { fx: 'shake', parallel: true, duration: 220, params: { target: 'target', power: 7 } }
            ]
        },
        {
            id: 'water_surge',
            label: 'Pulso Abissal',
            color: '#0ea5e9',
            steps: [
                { fx: 'ring', duration: 360, params: { target: 'target', size: 80, scale: 2.5 } },
                { fx: 'particles', parallel: true, duration: 400, params: { target: 'target', count: 22, spread: 1.15 } },
                { fx: 'shake', parallel: true, duration: 180, params: { target: 'target', power: 5 } }
            ]
        },
        {
            id: 'ice_shatter',
            label: 'Estilhaço Glacial',
            color: '#67e8f9',
            steps: [
                { fx: 'flash', duration: 160, params: { target: 'target', size: 120 } },
                { fx: 'particles', parallel: true, duration: 420, params: { target: 'target', count: 24, spread: 1.3, shard: true } },
                { fx: 'shake', parallel: true, duration: 200, params: { target: 'target', power: 6 } }
            ]
        },
        {
            id: 'air_gust',
            label: 'Rajada Cortante',
            color: '#34d399',
            steps: [
                { fx: 'slash', duration: 210, params: { target: 'target', angle: -18, length: 170 } },
                { fx: 'ring', parallel: true, duration: 320, params: { target: 'target', size: 74, scale: 2.2 } },
                { fx: 'particles', parallel: true, duration: 320, params: { target: 'target', count: 16, spread: 1.2 } }
            ]
        },
        {
            id: 'electric_strike',
            label: 'Descarga Voltaica',
            color: '#facc15',
            steps: [
                { fx: 'flash', duration: 150, params: { target: 'target', size: 140 } },
                { fx: 'slash', parallel: true, duration: 190, params: { target: 'target', angle: 34, length: 160 } },
                { fx: 'particles', parallel: true, duration: 340, params: { target: 'target', count: 24, spread: 1.4 } },
                { fx: 'shake', parallel: true, duration: 220, params: { target: 'target', power: 8 } }
            ]
        },
        {
            id: 'light_radiance',
            label: 'Clarão Fotônico',
            color: '#fde68a',
            steps: [
                { fx: 'flash', duration: 240, params: { target: 'target', size: 160 } },
                { fx: 'ring', parallel: true, duration: 400, params: { target: 'target', size: 90, scale: 2.4 } },
                { fx: 'particles', parallel: true, duration: 380, params: { target: 'target', count: 20, spread: 1.0 } }
            ]
        },
        {
            id: 'shadow_eclipse',
            label: 'Eclipse Umbral',
            color: '#a855f7',
            steps: [
                { fx: 'ring', duration: 360, params: { target: 'target', size: 92, scale: 2.3 } },
                { fx: 'slash', parallel: true, duration: 240, params: { target: 'target', angle: -42, length: 155 } },
                { fx: 'particles', parallel: true, duration: 400, params: { target: 'target', count: 24, spread: 1.2, shard: true } },
                { fx: 'shake', parallel: true, duration: 220, params: { target: 'target', power: 6 } }
            ]
        }
    ];

    for (let i = 0; i < DEFAULT_PRESETS.length; i++) {
        registerPreset(DEFAULT_PRESETS[i]);
    }

    function getPreset(id) {
        if (typeof id !== 'string') return null;
        const found = presetRegistry.get(id.trim());
        return found ? { ...found, steps: found.steps.map(s => ({ ...s, params: { ...s.params } })) } : null;
    }

    function listPresets() {
        return Array.from(presetRegistry.values()).map(p => ({
            id: p.id,
            label: p.label,
            color: p.color,
            stepCount: p.steps.length
        }));
    }

    function resolvePreset(presetOrId, card, trigger = 'attack') {
        if (presetOrId && typeof presetOrId === 'object') {
            const validated = validatePreset(presetOrId);
            return validated.ok ? validated.preset : null;
        }
        if (typeof presetOrId === 'string' && presetRegistry.has(presetOrId.trim())) {
            return presetRegistry.get(presetOrId.trim());
        }
        if (card && typeof card.vfxPreset === 'string' && presetRegistry.has(card.vfxPreset)) {
            return presetRegistry.get(card.vfxPreset);
        }
        const element = card && typeof card.element === 'string' ? card.element.trim().toLowerCase() : 'neutral';
        if (trigger === 'summon') return presetRegistry.get('summon_neon') || null;
        if (trigger === 'set') return presetRegistry.get('set_stealth') || null;
        if (trigger === 'field') return presetRegistry.get('field_surge') || null;
        const mapped = ELEMENT_ATTACK_PRESETS[element] || 'attack_slash';
        return presetRegistry.get(mapped) || presetRegistry.get('attack_slash') || null;
    }

    /* ==================== EXECUTOR DE TIMELINE ==================== */

    function groupSteps(steps) {
        const groups = [];
        for (let i = 0; i < steps.length; i++) {
            const step = steps[i];
            if (step.parallel && groups.length > 0) {
                groups[groups.length - 1].push(step);
            } else {
                groups.push([step]);
            }
        }
        return groups;
    }

    async function play(presetOrId, rawCtx = {}) {
        const ctx = rawCtx && typeof rawCtx === 'object' ? rawCtx : {};
        const staleCheck = typeof ctx.isStale === 'function' ? ctx.isStale : function () { return false; };
        const preset = resolvePreset(presetOrId, ctx.card, ctx.trigger);
        if (!preset) {
            return { ok: false, executedSteps: 0, reason: 'preset_not_found' };
        }
        if (!hasDom()) {
            return { ok: true, presetId: preset.id, executedSteps: 0, headless: true };
        }
        if (staleCheck()) {
            return { ok: true, presetId: preset.id, executedSteps: 0, cancelled: true };
        }

        const element = ctx.card && typeof ctx.card.element === 'string'
            ? ctx.card.element.trim().toLowerCase()
            : null;
        const resolvedColor = sanitizeColor(
            ctx.color || (element && ELEMENT_COLORS[element]) || preset.color,
            preset.color
        );

        const execCtx = {
            ...ctx,
            color: resolvedColor,
            reducedMotion: ctx.reducedMotion !== undefined ? Boolean(ctx.reducedMotion) : prefersReducedMotion()
        };

        const groups = groupSteps(preset.steps);
        let executedSteps = 0;

        for (let g = 0; g < groups.length; g++) {
            if (staleCheck()) {
                return { ok: true, presetId: preset.id, executedSteps, cancelled: true };
            }
            const group = groups[g];
            const promises = [];
            for (let s = 0; s < group.length; s++) {
                const step = group[s];
                const fn = primitiveRegistry.get(step.fx);
                if (!fn) continue;
                executedSteps++;
                promises.push(Promise.resolve(fn(execCtx, step)));
            }
            await Promise.all(promises);
        }

        return { ok: true, presetId: preset.id, executedSteps, cancelled: false };
    }

    function clearAll() {
        activeTimers.forEach(id => clearTimeout(id));
        activeTimers.clear();
        activeAnimations.forEach(anim => {
            try {
                if (anim && typeof anim.cancel === 'function') anim.cancel();
            } catch {
                // Ignora animação já finalizada
            }
        });
        activeAnimations.clear();
        activeNodes.forEach(node => {
            if (node && typeof node.remove === 'function') {
                node.remove();
            }
        });
        activeNodes.clear();
    }

    root.CardDuel.VFXEngine = {
        ELEMENT_COLORS,
        registerPrimitive,
        validatePreset,
        registerPreset,
        getPreset,
        listPresets,
        resolvePreset,
        play,
        clearAll
    };
})();
