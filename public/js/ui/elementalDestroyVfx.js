(function () {
    'use strict';

    const root = typeof window !== 'undefined' ? window : globalThis;
    root.CardDuel = root.CardDuel || {};

    const SUPPORTED_ELEMENTS = [
        'fire',
        'water',
        'ice',
        'air',
        'electric',
        'light',
        'shadow',
        'neutral'
    ];

    function normalizeElement(element) {
        const normalized = typeof element === 'string' ? element.trim().toLowerCase() : '';
        return SUPPORTED_ELEMENTS.includes(normalized) ? normalized : 'neutral';
    }

    function buildJaggedPoints(x1, y1, x2, y2, segments, spread) {
        const pts = [{ x: x1, y: y1 }];
        for (let i = 1; i < segments; i++) {
            const t = i / segments;
            pts.push({
                x: x1 + (x2 - x1) * t + (Math.random() - 0.5) * spread,
                y: y1 + (y2 - y1) * t + (Math.random() - 0.5) * spread
            });
        }
        pts.push({ x: x2, y: y2 });
        return pts;
    }

    function appendDiv(parent, className) {
        const node = document.createElement('div');
        node.className = className;
        parent.appendChild(node);
        return node;
    }

    function appendCardClones(overlayEl, snapshot, baseClass, variants) {
        for (let i = 0; i < variants.length; i++) {
            const clone = document.createElement('div');
            clone.className = `${snapshot.className || 'card card-monster'} ${baseClass} ${variants[i]}`;
            clone.innerHTML = snapshot.html || '';
            overlayEl.appendChild(clone);
        }
    }

    const ELEMENT_DESTROY_EFFECTS = {
        fire: {
            id: 'fire_vortex',
            label: 'Vórtice de Chamas & Evaporação',
            durationMs: 840,
            play({ ghostEl, overlayEl, rect, cx, cy, addParticles }) {
                ghostEl.classList.add('vfx-destroy-fire');
                appendDiv(overlayEl, 'vfx-el-fire-pillar');

                const w = rect.width || 90;
                const h = rect.height || 126;
                const particles = [];
                for (let i = 0; i < 34; i++) {
                    const maxLife = 0.55 + Math.random() * 0.35;
                    particles.push({
                        swirl: true,
                        swirlCx: cx,
                        x: cx,
                        y: cy + h * 0.38 - Math.random() * (h * 0.55),
                        angle: Math.random() * Math.PI * 2,
                        radius: (w * 0.1) + Math.random() * (w * 0.42),
                        angularVel: (i % 2 === 0 ? 1 : -1) * (4.2 + Math.random() * 3.8),
                        radialShrink: 16 + Math.random() * 14,
                        vx: 0,
                        vy: -(95 + Math.random() * 125),
                        drag: 1,
                        gravity: 0,
                        size: 2.0 + Math.random() * 2.8,
                        rot: 0,
                        vRot: 0,
                        life: maxLife,
                        maxLife,
                        color: i % 3 === 0 ? '#fef08a' : (i % 2 === 0 ? '#fb923c' : '#ef4444'),
                        shard: false
                    });
                }
                addParticles(particles);
            }
        },
        water: {
            id: 'water_bubbles',
            label: 'Dissolução em Bolhas',
            durationMs: 860,
            play({ ghostEl, overlayEl, rect, cx, cy, addParticles }) {
                ghostEl.classList.add('vfx-destroy-water');
                appendDiv(overlayEl, 'vfx-el-water-aura');

                const w = rect.width || 90;
                const h = rect.height || 126;
                const particles = [];
                for (let i = 0; i < 30; i++) {
                    const maxLife = 0.62 + Math.random() * 0.36;
                    particles.push({
                        sway: true,
                        swayAmp: 18 + Math.random() * 22,
                        swayFreq: 5 + Math.random() * 4,
                        phase: Math.random() * Math.PI * 2,
                        age: 0,
                        x: cx + (Math.random() - 0.5) * (w * 0.85),
                        y: cy + h * 0.4 - Math.random() * (h * 0.72),
                        vx: (Math.random() - 0.5) * 26,
                        vy: -(75 + Math.random() * 115),
                        drag: 1,
                        gravity: 0,
                        size: 2.8 + Math.random() * 4.4,
                        rot: 0,
                        vRot: 0,
                        life: maxLife,
                        maxLife,
                        color: i % 2 === 0 ? '#bae6fd' : '#38bdf8',
                        shape: 'bubble',
                        shard: false
                    });
                }
                addParticles(particles);
            }
        },
        ice: {
            id: 'ice_blizzard',
            label: 'Nevasca Glacial',
            durationMs: 800,
            play({ ghostEl, overlayEl, rect, cx, cy, addParticles }) {
                ghostEl.classList.add('vfx-destroy-ice');
                appendDiv(overlayEl, 'vfx-el-ice-beam');

                const w = rect.width || 90;
                const h = rect.height || 126;
                const particles = [];
                for (let i = 0; i < 34; i++) {
                    const maxLife = 0.5 + Math.random() * 0.34;
                    particles.push({
                        x: cx - w * 0.46 + Math.random() * (w * 0.55),
                        y: cy + (Math.random() - 0.5) * (h * 0.92),
                        vx: 140 + Math.random() * 210,
                        vy: (Math.random() - 0.5) * 65,
                        drag: 0.96,
                        gravity: 24,
                        size: i % 3 === 0 ? 3.2 + Math.random() * 2.8 : 1.6 + Math.random() * 2.1,
                        rot: Math.random() * Math.PI,
                        vRot: (Math.random() - 0.5) * 8,
                        life: maxLife,
                        maxLife,
                        color: i % 3 === 0 ? '#ffffff' : (i % 2 === 0 ? '#bae6fd' : '#67e8f9'),
                        shape: i % 3 === 0 ? 'diamond' : 'circle',
                        shard: false
                    });
                }
                addParticles(particles);
            }
        },
        air: {
            id: 'air_wind_slash',
            label: 'Rajada Cortante',
            durationMs: 740,
            play({ ghostEl, overlayEl, snapshot, rect, cx, cy, addParticles }) {
                ghostEl.classList.add('vfx-el-ghost-hidden');
                appendCardClones(overlayEl, snapshot, 'vfx-el-air-strip', ['s1', 's2', 's3']);
                appendDiv(overlayEl, 'vfx-el-air-cut c1');
                appendDiv(overlayEl, 'vfx-el-air-cut c2');

                const w = rect.width || 90;
                const h = rect.height || 126;
                const particles = [];
                for (let i = 0; i < 24; i++) {
                    const maxLife = 0.42 + Math.random() * 0.28;
                    const dir = i % 2 === 0 ? 1 : -1;
                    particles.push({
                        x: cx + (Math.random() - 0.5) * (w * 0.4),
                        y: cy + (Math.random() - 0.5) * (h * 0.8),
                        vx: dir * (190 + Math.random() * 230),
                        vy: (Math.random() - 0.5) * 65,
                        drag: 0.96,
                        gravity: 0,
                        size: 16 + Math.random() * 18,
                        rot: 0,
                        vRot: 0,
                        life: maxLife,
                        maxLife,
                        color: i % 2 === 0 ? '#bbf7d0' : '#4ade80',
                        shape: 'streak',
                        shard: false
                    });
                }
                addParticles(particles);
            }
        },
        electric: {
            id: 'electric_lightning',
            label: 'Relâmpago Fulminante',
            durationMs: 740,
            play({ ghostEl, overlayEl, rect, cx, cy, scaleMs, addParticles, addBolts }) {
                ghostEl.classList.add('vfx-destroy-electric');
                appendDiv(overlayEl, 'vfx-el-electric-shock');
                appendDiv(overlayEl, 'vfx-el-electric-bolt');

                const w = rect.width || 90;
                const h = rect.height || 126;
                const bolts = [
                    {
                        points: buildJaggedPoints(cx, cy - h * 0.72, cx + (Math.random() - 0.5) * 14, cy + h * 0.14, 8, 16),
                        color: '#ffffff',
                        duration: scaleMs(320),
                        elapsed: 0,
                        lineWidth: 2.8
                    }
                ];
                const reach = Math.max(w, h) * 0.68;
                for (let i = 0; i < 4; i++) {
                    const ang = (Math.PI * 2 * i) / 4 + Math.random() * 0.55;
                    bolts.push({
                        points: buildJaggedPoints(cx, cy, cx + Math.cos(ang) * reach, cy + Math.sin(ang) * reach, 5, 12),
                        color: i % 2 === 0 ? '#facc15' : '#38bdf8',
                        duration: scaleMs(300),
                        elapsed: 0,
                        lineWidth: 1.8
                    });
                }
                addBolts(bolts);

                const particles = [];
                for (let i = 0; i < 30; i++) {
                    const ang = Math.random() * Math.PI * 2;
                    const spd = 120 + Math.random() * 220;
                    const maxLife = 0.42 + Math.random() * 0.28;
                    particles.push({
                        x: cx + (Math.random() - 0.5) * (w * 0.28),
                        y: cy + (Math.random() - 0.5) * (h * 0.28),
                        vx: Math.cos(ang) * spd,
                        vy: Math.sin(ang) * spd,
                        drag: 0.94,
                        gravity: 90,
                        size: 1.6 + Math.random() * 2.4,
                        rot: 0,
                        vRot: 0,
                        life: maxLife,
                        maxLife,
                        color: i % 3 === 0 ? '#38bdf8' : (i % 2 === 0 ? '#fef08a' : '#facc15'),
                        shard: false
                    });
                }
                addParticles(particles);
            }
        },
        light: {
            id: 'light_prism',
            label: 'Prisma Radiante',
            durationMs: 780,
            play({ ghostEl, overlayEl, snapshot, rect, cx, cy, scaleMs, addParticles, addBolts }) {
                ghostEl.classList.add('vfx-el-ghost-hidden');
                appendCardClones(overlayEl, snapshot, 'vfx-el-prism-echo', ['p-left', 'p-right', 'p-center']);

                const w = rect.width || 90;
                const h = rect.height || 126;
                const prismColors = ['#fde68a', '#67e8f9', '#f0abfc', '#ffffff'];
                const bolts = [];
                for (let i = 0; i < 6; i++) {
                    const offset = (i - 2.5) * (h * 0.16);
                    bolts.push({
                        points: [
                            { x: cx - w * 0.52, y: cy + h * 0.34 + offset * 0.35 },
                            { x: cx + w * 0.58, y: cy - h * 0.34 + offset * 0.35 }
                        ],
                        color: prismColors[i % prismColors.length],
                        duration: scaleMs(380),
                        elapsed: 0,
                        lineWidth: 2,
                        noCore: true
                    });
                }
                addBolts(bolts);

                const particles = [];
                for (let i = 0; i < 28; i++) {
                    const ang = Math.random() * Math.PI * 2;
                    const spd = 75 + Math.random() * 175;
                    const maxLife = 0.52 + Math.random() * 0.3;
                    particles.push({
                        x: cx + (Math.random() - 0.5) * (w * 0.28),
                        y: cy + (Math.random() - 0.5) * (h * 0.28),
                        vx: Math.cos(ang) * spd,
                        vy: Math.sin(ang) * spd,
                        drag: 0.96,
                        gravity: 0,
                        size: 3.4 + Math.random() * 2.8,
                        rot: 0,
                        vRot: 0,
                        life: maxLife,
                        maxLife,
                        color: prismColors[i % prismColors.length],
                        shape: 'star',
                        shard: false
                    });
                }
                addParticles(particles);
            }
        },
        shadow: {
            id: 'shadow_abyss_rift',
            label: 'Fenda do Abismo',
            durationMs: 840,
            play({ ghostEl, overlayEl, rect, cx, cy, addParticles }) {
                ghostEl.classList.add('vfx-destroy-shadow');
                appendDiv(overlayEl, 'vfx-el-shadow-portal');
                appendDiv(overlayEl, 'vfx-el-shadow-ring');

                const radiusBase = Math.max(rect.width || 90, rect.height || 126) * 0.44;
                const particles = [];
                for (let i = 0; i < 32; i++) {
                    const ang = Math.random() * Math.PI * 2;
                    const dist = radiusBase * (0.65 + Math.random() * 0.75);
                    const maxLife = 0.54 + Math.random() * 0.34;
                    particles.push({
                        x: cx + Math.cos(ang) * dist,
                        y: cy + Math.sin(ang) * dist,
                        vx: -Math.sin(ang) * 95,
                        vy: Math.cos(ang) * 95,
                        pullTo: { x: cx, y: cy, strength: 18 },
                        drag: 0.93,
                        gravity: 0,
                        size: 2.0 + Math.random() * 2.8,
                        rot: 0,
                        vRot: 0,
                        life: maxLife,
                        maxLife,
                        color: i % 3 === 0 ? '#581c87' : (i % 2 === 0 ? '#c084fc' : '#a855f7'),
                        shard: false
                    });
                }
                addParticles(particles);
            }
        },
        neutral: {
            id: 'neutral_holo_collapse',
            label: 'Colapso Holográfico',
            durationMs: 740,
            play({ ghostEl, overlayEl, rect, cx, cy, scaleMs, addParticles, registerTimer }) {
                ghostEl.classList.add('vfx-destroy-neutral');
                appendDiv(overlayEl, 'vfx-el-neutral-beam');

                const w = rect.width || 90;
                const emitBurst = () => {
                    const particles = [];
                    for (let i = 0; i < 28; i++) {
                        const side = i % 2 === 0 ? -1 : 1;
                        const maxLife = 0.46 + Math.random() * 0.28;
                        particles.push({
                            x: cx + (Math.random() - 0.5) * (w * 0.35),
                            y: cy + (Math.random() - 0.5) * 10,
                            vx: side * (95 + Math.random() * 230),
                            vy: (Math.random() - 0.5) * 70,
                            drag: 0.95,
                            gravity: 0,
                            size: 1.6 + Math.random() * 2.4,
                            rot: 0,
                            vRot: 0,
                            life: maxLife,
                            maxLife,
                            color: i % 2 === 0 ? '#38bdf8' : '#ffffff',
                            shard: false
                        });
                    }
                    addParticles(particles);
                };

                if (typeof registerTimer === 'function') {
                    registerTimer(emitBurst, scaleMs(280));
                } else {
                    setTimeout(emitBurst, scaleMs(280));
                }
            }
        }
    };

    function getEffectMeta(element) {
        const key = normalizeElement(element);
        return ELEMENT_DESTROY_EFFECTS[key];
    }

    function play(options) {
        if (!options || !options.layer || !options.snapshot || !options.snapshot.rect) {
            return null;
        }
        const {
            layer,
            snapshot,
            element,
            scaleMs = ms => ms,
            addParticles = () => {},
            addBolts = () => {},
            registerTimer = (fn, ms) => setTimeout(fn, ms)
        } = options;

        const key = normalizeElement(element || snapshot.element);
        const spec = ELEMENT_DESTROY_EFFECTS[key] || ELEMENT_DESTROY_EFFECTS.neutral;
        const durMs = scaleMs(spec.durationMs);
        const rect = snapshot.rect;

        const stage = document.createElement('div');
        stage.className = `vfx-el-stage vfx-el-stage-${key}`;
        stage.style.left = `${rect.left}px`;
        stage.style.top = `${rect.top}px`;
        stage.style.width = `${rect.width}px`;
        stage.style.height = `${rect.height}px`;
        stage.style.setProperty('--vfx-dur', `${durMs}ms`);

        const ghostEl = document.createElement('div');
        ghostEl.className = `${snapshot.className || 'card card-monster'} vfx-el-ghost`;
        ghostEl.innerHTML = snapshot.html || '';

        const overlayEl = document.createElement('div');
        overlayEl.className = 'vfx-el-overlay';

        stage.appendChild(ghostEl);
        stage.appendChild(overlayEl);
        layer.appendChild(stage);

        const cx = (rect.left || 0) + (rect.width || 0) / 2;
        const cy = (rect.top || 0) + (rect.height || 0) / 2;

        spec.play({
            stage,
            ghostEl,
            overlayEl,
            snapshot,
            rect,
            cx,
            cy,
            scaleMs,
            addParticles,
            addBolts,
            registerTimer
        });

        registerTimer(() => {
            if (stage.parentNode) {
                stage.remove();
            }
        }, durMs + 140);

        return {
            element: key,
            effectId: spec.id,
            durationMs: durMs
        };
    }

    root.CardDuel.ElementalDestroyVFX = {
        SUPPORTED_ELEMENTS,
        ELEMENT_DESTROY_EFFECTS,
        normalizeElement,
        getEffectMeta,
        play
    };
})();
