(function () {
    'use strict';

    const root = typeof window !== 'undefined' ? window : globalThis;
    root.CardDuel = root.CardDuel || {};

    const CSS_VARS = [
        '--field-border',
        '--field-glow-outer',
        '--field-glow-inner',
        '--field-glow-outer-peak',
        '--field-glow-inner-peak',
        '--field-edge-gradient'
    ];

    function scaledCount(base, density) {
        return Math.max(6, Math.round(base * (Number.isFinite(density) ? density : 1)));
    }

    function randomBetween(min, max) {
        return min + Math.random() * (max - min);
    }

    function buildArcPoints(x1, y1, x2, y2, segments) {
        const pts = [{ x: x1, y: y1 }];
        const dx = x2 - x1;
        const dy = y2 - y1;
        const dist = Math.hypot(dx, dy) || 1;
        const nx = -dy / dist;
        const ny = dx / dist;
        const count = segments || 5;
        for (let i = 1; i < count; i++) {
            const p = i / count;
            const jitter = (Math.random() - 0.5) * Math.min(20, dist * 0.22);
            pts.push({
                x: x1 + dx * p + nx * jitter,
                y: y1 + dy * p + ny * jitter
            });
        }
        pts.push({ x: x2, y: y2 });
        return pts;
    }

    function spawnElectricArc(w, h) {
        const side = Math.random();
        let x1, y1, x2, y2;
        if (side < 0.5) {
            const left = Math.random() < 0.5;
            x1 = left ? randomBetween(2, 16) : randomBetween(w - 16, w - 2);
            y1 = randomBetween(h * 0.08, h * 0.72);
            x2 = left ? randomBetween(18, Math.min(92, w * 0.22)) : randomBetween(Math.max(w - 92, w * 0.78), w - 18);
            y2 = y1 + randomBetween(-64, 64);
        } else {
            const top = Math.random() < 0.35;
            x1 = randomBetween(w * 0.1, w * 0.9);
            y1 = top ? randomBetween(2, 14) : randomBetween(h - 14, h - 2);
            x2 = x1 + randomBetween(-85, 85);
            y2 = top ? randomBetween(20, Math.min(72, h * 0.2)) : randomBetween(Math.max(h - 72, h * 0.8), h - 20);
        }
        const life = randomBetween(0.16, 0.28);
        return {
            points: buildArcPoints(x1, y1, x2, y2, 6),
            life,
            maxLife: life,
            color: Math.random() > 0.35 ? '250, 204, 21' : '56, 189, 248'
        };
    }

    /**
     * Tabela declarativa (OCP) dos cenários ambientais de Magia de Campo.
     * Novas cartas de campo criadas no Card Studio herdam automaticamente o cenário pelo `element`.
     */
    const ELEMENT_SCENES = {
        fire: {
            border: 'rgba(245, 158, 11, 0.72)',
            glowOuter: 'rgba(245, 158, 11, 0.30)',
            glowInner: 'rgba(239, 68, 68, 0.22)',
            glowOuterPeak: 'rgba(239, 68, 68, 0.46)',
            glowInnerPeak: 'rgba(245, 158, 11, 0.32)',
            edgeGradient: 'linear-gradient(to top, rgba(239, 68, 68, 0.30) 0%, rgba(245, 158, 11, 0.12) 45%, transparent 100%)',
            init(w, h, density) {
                const count = scaledCount(46, density);
                return {
                    embers: Array.from({ length: count }, () => ({
                        x: Math.random() * w,
                        y: h - Math.random() * h * 0.9,
                        r: randomBetween(1.1, 2.6),
                        vy: randomBetween(36, 86),
                        vx: randomBetween(-18, 18),
                        alpha: randomBetween(0.35, 0.9),
                        phase: Math.random() * Math.PI * 2,
                        rgb: Math.random() > 0.35 ? '245, 158, 11' : '239, 68, 68'
                    }))
                };
            },
            draw(ctx, w, h, t, dt, state) {
                const embers = state.embers || [];
                ctx.globalCompositeOperation = 'lighter';

                // Línguas de fogo suaves pulsando na borda inferior (fiel ao protótipo Stitch)
                const flames = w < 500 ? 7 : 9;
                for (let i = 0; i < flames; i++) {
                    const fx = (w / (flames - 1)) * i + Math.sin(t * 2.2 + i) * 10;
                    const flameH = (w < 500 ? 44 : 58) + Math.sin(t * 3.1 + i * 1.7) * 16;
                    const radiusX = w < 500 ? 34 : 54;
                    const grad = ctx.createRadialGradient(fx, h, 4, fx, h - flameH * 0.45, flameH);
                    grad.addColorStop(0, 'rgba(251, 191, 36, 0.34)');
                    grad.addColorStop(0.45, 'rgba(239, 68, 68, 0.22)');
                    grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
                    ctx.fillStyle = grad;
                    ctx.beginPath();
                    ctx.ellipse(fx, h - 4, radiusX, flameH, 0, 0, Math.PI * 2);
                    ctx.fill();
                }

                // Brasas incandescentes subindo pela arena
                for (let i = 0; i < embers.length; i++) {
                    const p = embers[i];
                    p.y -= p.vy * dt;
                    p.x += (p.vx + Math.sin(t * 2.1 + p.phase + p.y * 0.025) * 18) * dt;
                    if (p.y < -8) {
                        p.y = h + 6;
                        p.x = Math.random() * w;
                    }
                    if (p.x < -8) p.x = w + 6;
                    if (p.x > w + 8) p.x = -6;
                    ctx.fillStyle = `rgba(${p.rgb}, ${p.alpha})`;
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                    ctx.fill();
                }

                ctx.globalCompositeOperation = 'source-over';
            }
        },

        water: {
            border: 'rgba(14, 165, 233, 0.72)',
            glowOuter: 'rgba(14, 165, 233, 0.28)',
            glowInner: 'rgba(56, 189, 248, 0.20)',
            glowOuterPeak: 'rgba(56, 189, 248, 0.44)',
            glowInnerPeak: 'rgba(14, 165, 233, 0.30)',
            edgeGradient: 'linear-gradient(to top, rgba(14, 165, 233, 0.28) 0%, rgba(56, 189, 248, 0.10) 45%, transparent 100%)',
            init(w, h, density) {
                const count = scaledCount(34, density);
                return {
                    bubbles: Array.from({ length: count }, () => ({
                        x: Math.random() * w,
                        y: Math.random() * h,
                        r: randomBetween(2.2, 6.2),
                        vy: randomBetween(20, 46),
                        alpha: randomBetween(0.24, 0.58),
                        phase: Math.random() * Math.PI * 2,
                        sway: randomBetween(8, 22)
                    }))
                };
            },
            draw(ctx, w, h, t, dt, state) {
                const bubbles = state.bubbles || [];
                ctx.globalCompositeOperation = 'lighter';

                // Reflexos/ondulações cáusticas sutis na base
                for (let band = 0; band < 3; band++) {
                    const baseY = h - 18 - band * 22;
                    ctx.beginPath();
                    ctx.moveTo(0, h);
                    for (let x = 0; x <= w; x += 28) {
                        const y = baseY + Math.sin(x * 0.018 + t * (1.2 + band * 0.35) + band) * 7;
                        ctx.lineTo(x, y);
                    }
                    ctx.lineTo(w, h);
                    ctx.closePath();
                    ctx.fillStyle = `rgba(14, 165, 233, ${0.10 - band * 0.025})`;
                    ctx.fill();
                }

                // Bolhas translúcidas ascendentes
                for (let i = 0; i < bubbles.length; i++) {
                    const b = bubbles[i];
                    b.y -= b.vy * dt;
                    b.x += Math.sin(t * 1.4 + b.phase + b.y * 0.018) * b.sway * dt;
                    if (b.y < -12) {
                        b.y = h + 10;
                        b.x = Math.random() * w;
                    }
                    ctx.strokeStyle = `rgba(125, 211, 252, ${b.alpha})`;
                    ctx.lineWidth = 1.1;
                    ctx.beginPath();
                    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
                    ctx.stroke();

                    ctx.fillStyle = `rgba(224, 242, 254, ${b.alpha * 0.65})`;
                    ctx.beginPath();
                    ctx.arc(b.x - b.r * 0.32, b.y - b.r * 0.32, Math.max(0.7, b.r * 0.24), 0, Math.PI * 2);
                    ctx.fill();
                }

                ctx.globalCompositeOperation = 'source-over';
            }
        },

        ice: {
            border: 'rgba(103, 232, 249, 0.72)',
            glowOuter: 'rgba(103, 232, 249, 0.28)',
            glowInner: 'rgba(186, 230, 253, 0.20)',
            glowOuterPeak: 'rgba(186, 230, 253, 0.44)',
            glowInnerPeak: 'rgba(103, 232, 249, 0.30)',
            edgeGradient: 'radial-gradient(ellipse at center, transparent 42%, rgba(103, 232, 249, 0.18) 100%)',
            init(w, h, density) {
                const count = scaledCount(42, density);
                return {
                    flakes: Array.from({ length: count }, () => ({
                        x: Math.random() * w,
                        y: Math.random() * h,
                        r: randomBetween(1.4, 3.8),
                        vy: randomBetween(18, 44),
                        vx: randomBetween(-10, 10),
                        rot: Math.random() * Math.PI * 2,
                        vRot: randomBetween(-1.2, 1.2),
                        alpha: randomBetween(0.32, 0.82),
                        phase: Math.random() * Math.PI * 2,
                        crystal: Math.random() > 0.55
                    }))
                };
            },
            draw(ctx, w, h, t, dt, state) {
                const flakes = state.flakes || [];
                // Aura gelada sutil nas bordas superior e inferior
                const topGrad = ctx.createLinearGradient(0, 0, 0, 48);
                topGrad.addColorStop(0, 'rgba(103, 232, 249, 0.18)');
                topGrad.addColorStop(1, 'rgba(103, 232, 249, 0)');
                ctx.fillStyle = topGrad;
                ctx.fillRect(0, 0, w, 48);

                const botGrad = ctx.createLinearGradient(0, h, 0, h - 48);
                botGrad.addColorStop(0, 'rgba(186, 230, 253, 0.16)');
                botGrad.addColorStop(1, 'rgba(103, 232, 249, 0)');
                ctx.fillStyle = botGrad;
                ctx.fillRect(0, h - 48, w, 48);

                ctx.globalCompositeOperation = 'lighter';
                for (let i = 0; i < flakes.length; i++) {
                    const f = flakes[i];
                    f.y += f.vy * dt;
                    f.x += (f.vx + Math.sin(t * 1.3 + f.phase) * 14) * dt;
                    f.rot += f.vRot * dt;
                    if (f.y > h + 10) {
                        f.y = -8;
                        f.x = Math.random() * w;
                    }
                    if (f.x < -10) f.x = w + 8;
                    if (f.x > w + 10) f.x = -8;

                    if (f.crystal) {
                        ctx.save();
                        ctx.translate(f.x, f.y);
                        ctx.rotate(f.rot);
                        ctx.strokeStyle = `rgba(224, 242, 254, ${f.alpha})`;
                        ctx.lineWidth = 1;
                        ctx.beginPath();
                        ctx.moveTo(-f.r, 0);
                        ctx.lineTo(f.r, 0);
                        ctx.moveTo(0, -f.r);
                        ctx.lineTo(0, f.r);
                        ctx.stroke();
                        ctx.restore();
                    } else {
                        ctx.fillStyle = `rgba(103, 232, 249, ${f.alpha * 0.85})`;
                        ctx.beginPath();
                        ctx.arc(f.x, f.y, f.r * 0.65, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }
                ctx.globalCompositeOperation = 'source-over';
            }
        },

        air: {
            border: 'rgba(52, 211, 153, 0.72)',
            glowOuter: 'rgba(52, 211, 153, 0.28)',
            glowInner: 'rgba(74, 222, 128, 0.18)',
            glowOuterPeak: 'rgba(74, 222, 128, 0.44)',
            glowInnerPeak: 'rgba(52, 211, 153, 0.28)',
            edgeGradient: 'linear-gradient(125deg, rgba(52, 211, 153, 0.18) 0%, transparent 45%, rgba(74, 222, 128, 0.16) 100%)',
            init(w, h, density) {
                const gustCount = scaledCount(14, density);
                const moteCount = scaledCount(24, density);
                return {
                    gusts: Array.from({ length: gustCount }, () => ({
                        x: Math.random() * w,
                        y: Math.random() * h,
                        len: randomBetween(46, 120),
                        vx: randomBetween(110, 220),
                        vy: randomBetween(-38, -14),
                        alpha: randomBetween(0.16, 0.42),
                        width: randomBetween(1, 2.1),
                        phase: Math.random() * Math.PI * 2
                    })),
                    motes: Array.from({ length: moteCount }, () => ({
                        x: Math.random() * w,
                        y: Math.random() * h,
                        r: randomBetween(1, 2.2),
                        vx: randomBetween(50, 110),
                        vy: randomBetween(-26, -8),
                        alpha: randomBetween(0.25, 0.65)
                    }))
                };
            },
            draw(ctx, w, h, t, dt, state) {
                const gusts = state.gusts || [];
                const motes = state.motes || [];
                ctx.globalCompositeOperation = 'lighter';
                ctx.lineCap = 'round';

                for (let i = 0; i < gusts.length; i++) {
                    const g = gusts[i];
                    g.x += g.vx * dt;
                    g.y += (g.vy + Math.sin(t * 2 + g.phase) * 14) * dt;
                    if (g.x - g.len > w + 20 || g.y < -30) {
                        g.x = -g.len - Math.random() * 60;
                        g.y = randomBetween(h * 0.15, h + 20);
                    }
                    const grad = ctx.createLinearGradient(g.x - g.len, g.y + g.len * 0.2, g.x, g.y);
                    grad.addColorStop(0, 'rgba(52, 211, 153, 0)');
                    grad.addColorStop(0.55, `rgba(110, 231, 183, ${g.alpha})`);
                    grad.addColorStop(1, 'rgba(52, 211, 153, 0)');
                    ctx.strokeStyle = grad;
                    ctx.lineWidth = g.width;
                    ctx.beginPath();
                    ctx.moveTo(g.x - g.len, g.y + g.len * 0.2);
                    ctx.quadraticCurveTo(
                        g.x - g.len * 0.5,
                        g.y + g.len * 0.1 + Math.sin(t * 3 + g.phase) * 10,
                        g.x,
                        g.y
                    );
                    ctx.stroke();
                }

                for (let i = 0; i < motes.length; i++) {
                    const m = motes[i];
                    m.x += m.vx * dt;
                    m.y += m.vy * dt;
                    if (m.x > w + 10 || m.y < -10) {
                        m.x = -10;
                        m.y = randomBetween(h * 0.2, h);
                    }
                    ctx.fillStyle = `rgba(167, 243, 208, ${m.alpha})`;
                    ctx.beginPath();
                    ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
                    ctx.fill();
                }

                ctx.globalCompositeOperation = 'source-over';
            }
        },

        electric: {
            border: 'rgba(250, 204, 21, 0.72)',
            glowOuter: 'rgba(250, 204, 21, 0.28)',
            glowInner: 'rgba(56, 189, 248, 0.20)',
            glowOuterPeak: 'rgba(250, 204, 21, 0.48)',
            glowInnerPeak: 'rgba(56, 189, 248, 0.34)',
            edgeGradient: 'linear-gradient(to top, rgba(250, 204, 21, 0.18) 0%, transparent 45%, rgba(56, 189, 248, 0.16) 100%)',
            init(w, h, density) {
                const count = scaledCount(32, density);
                return {
                    sparks: Array.from({ length: count }, () => ({
                        x: Math.random() * w,
                        y: Math.random() * h,
                        vx: randomBetween(-38, 38),
                        vy: randomBetween(-38, 38),
                        r: randomBetween(1, 2.2),
                        alpha: randomBetween(0.3, 0.85),
                        phase: Math.random() * Math.PI * 2,
                        rgb: Math.random() > 0.3 ? '250, 204, 21' : '56, 189, 248'
                    })),
                    arcs: [],
                    nextArcIn: randomBetween(0.4, 0.9)
                };
            },
            draw(ctx, w, h, t, dt, state) {
                const sparks = state.sparks || [];
                const arcs = state.arcs || [];
                ctx.globalCompositeOperation = 'lighter';

                for (let i = 0; i < sparks.length; i++) {
                    const s = sparks[i];
                    s.x += s.vx * dt;
                    s.y += s.vy * dt;
                    if (s.x < 0 || s.x > w) s.vx *= -1;
                    if (s.y < 0 || s.y > h) s.vy *= -1;
                    const flicker = 0.45 + 0.55 * Math.abs(Math.sin(t * 7 + s.phase));
                    ctx.fillStyle = `rgba(${s.rgb}, ${s.alpha * flicker})`;
                    ctx.beginPath();
                    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
                    ctx.fill();
                }

                // Micro-arcos elétricos curtos nas bordas (intervalo ~0.8-1.6s)
                state.nextArcIn = (state.nextArcIn ?? 0.9) - dt;
                if (state.nextArcIn <= 0) {
                    arcs.push(spawnElectricArc(w, h));
                    state.nextArcIn = randomBetween(0.8, 1.6);
                }

                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                for (let i = arcs.length - 1; i >= 0; i--) {
                    const a = arcs[i];
                    a.life -= dt;
                    if (a.life <= 0) {
                        arcs.splice(i, 1);
                        continue;
                    }
                    const alpha = Math.max(0, a.life / a.maxLife);
                    ctx.strokeStyle = `rgba(${a.color}, ${alpha * 0.85})`;
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.moveTo(a.points[0].x, a.points[0].y);
                    for (let k = 1; k < a.points.length; k++) {
                        ctx.lineTo(a.points[k].x, a.points[k].y);
                    }
                    ctx.stroke();

                    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.65})`;
                    ctx.lineWidth = 0.8;
                    ctx.stroke();
                }

                ctx.globalCompositeOperation = 'source-over';
            }
        },

        light: {
            border: 'rgba(253, 230, 138, 0.76)',
            glowOuter: 'rgba(251, 191, 36, 0.28)',
            glowInner: 'rgba(255, 255, 255, 0.16)',
            glowOuterPeak: 'rgba(253, 230, 138, 0.48)',
            glowInnerPeak: 'rgba(254, 243, 199, 0.26)',
            edgeGradient: 'linear-gradient(180deg, rgba(253, 230, 138, 0.22) 0%, transparent 48%, rgba(251, 191, 36, 0.12) 100%)',
            init(w, h, density) {
                const count = scaledCount(36, density);
                return {
                    motes: Array.from({ length: count }, () => ({
                        x: Math.random() * w,
                        y: Math.random() * h,
                        r: randomBetween(1.2, 3),
                        vy: randomBetween(12, 32),
                        vx: randomBetween(-6, 6),
                        alpha: randomBetween(0.3, 0.85),
                        phase: Math.random() * Math.PI * 2
                    }))
                };
            },
            draw(ctx, w, h, t, dt, state) {
                const motes = state.motes || [];
                ctx.globalCompositeOperation = 'lighter';

                // Fachos diagonais suaves de luz vindos do topo
                for (let i = 0; i < 3; i++) {
                    const cx = w * (0.2 + i * 0.3) + Math.sin(t * 0.55 + i * 1.4) * 24;
                    const rayGrad = ctx.createLinearGradient(cx, 0, cx + 60, h * 0.85);
                    rayGrad.addColorStop(0, `rgba(253, 230, 138, ${0.12 + Math.sin(t * 1.1 + i) * 0.03})`);
                    rayGrad.addColorStop(1, 'rgba(253, 230, 138, 0)');
                    ctx.fillStyle = rayGrad;
                    ctx.beginPath();
                    ctx.moveTo(cx - 28, 0);
                    ctx.lineTo(cx + 28, 0);
                    ctx.lineTo(cx + 110, h);
                    ctx.lineTo(cx + 10, h);
                    ctx.closePath();
                    ctx.fill();
                }

                // Partículas douradas cintilantes subindo lentamente
                for (let i = 0; i < motes.length; i++) {
                    const m = motes[i];
                    m.y -= m.vy * dt;
                    m.x += m.vx * dt;
                    if (m.y < -8) {
                        m.y = h + 6;
                        m.x = Math.random() * w;
                    }
                    const pulse = 0.45 + 0.55 * Math.sin(t * 2.8 + m.phase);
                    ctx.fillStyle = `rgba(254, 243, 199, ${m.alpha * pulse})`;
                    ctx.beginPath();
                    ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
                    ctx.fill();
                }

                ctx.globalCompositeOperation = 'source-over';
            }
        },

        shadow: {
            border: 'rgba(168, 85, 247, 0.74)',
            glowOuter: 'rgba(168, 85, 247, 0.30)',
            glowInner: 'rgba(88, 28, 135, 0.34)',
            glowOuterPeak: 'rgba(192, 132, 252, 0.46)',
            glowInnerPeak: 'rgba(107, 33, 168, 0.42)',
            edgeGradient: 'radial-gradient(ellipse at center, transparent 36%, rgba(88, 28, 135, 0.34) 100%)',
            init(w, h, density) {
                const orbCount = scaledCount(26, density);
                const wispCount = w < 500 ? 4 : 6;
                return {
                    orbs: Array.from({ length: orbCount }, () => ({
                        x: Math.random() * w,
                        y: Math.random() * h,
                        r: randomBetween(1.8, 4.4),
                        vx: randomBetween(-14, 14),
                        vy: randomBetween(-20, -6),
                        alpha: randomBetween(0.26, 0.68),
                        phase: Math.random() * Math.PI * 2
                    })),
                    wisps: Array.from({ length: wispCount }, (_, idx) => ({
                        x: (w / Math.max(1, wispCount - 1)) * idx,
                        y: idx % 2 === 0 ? h * 0.92 : h * 0.08,
                        rx: randomBetween(62, 110),
                        ry: randomBetween(28, 52),
                        phase: Math.random() * Math.PI * 2
                    }))
                };
            },
            draw(ctx, w, h, t, dt, state) {
                const wisps = state.wisps || [];
                const orbs = state.orbs || [];

                // Névoa / auras escuras pulsando nas bordas
                for (let i = 0; i < wisps.length; i++) {
                    const ws = wisps[i];
                    const pulse = 0.85 + Math.sin(t * 1.1 + ws.phase) * 0.18;
                    const grad = ctx.createRadialGradient(ws.x, ws.y, 4, ws.x, ws.y, ws.rx * pulse);
                    grad.addColorStop(0, 'rgba(88, 28, 135, 0.34)');
                    grad.addColorStop(0.55, 'rgba(168, 85, 247, 0.16)');
                    grad.addColorStop(1, 'rgba(88, 28, 135, 0)');
                    ctx.fillStyle = grad;
                    ctx.beginPath();
                    ctx.ellipse(ws.x + Math.sin(t * 0.7 + ws.phase) * 14, ws.y, ws.rx * pulse, ws.ry * pulse, 0, 0, Math.PI * 2);
                    ctx.fill();
                }

                // Orbes violetas suaves derivando lentamente
                ctx.globalCompositeOperation = 'lighter';
                for (let i = 0; i < orbs.length; i++) {
                    const o = orbs[i];
                    o.y += o.vy * dt;
                    o.x += (o.vx + Math.sin(t * 1.2 + o.phase) * 10) * dt;
                    if (o.y < -12) {
                        o.y = h + 10;
                        o.x = Math.random() * w;
                    }
                    if (o.x < -12) o.x = w + 10;
                    if (o.x > w + 12) o.x = -10;
                    const glow = ctx.createRadialGradient(o.x, o.y, 0.5, o.x, o.y, o.r * 2.2);
                    glow.addColorStop(0, `rgba(216, 180, 254, ${o.alpha})`);
                    glow.addColorStop(0.5, `rgba(168, 85, 247, ${o.alpha * 0.45})`);
                    glow.addColorStop(1, 'rgba(168, 85, 247, 0)');
                    ctx.fillStyle = glow;
                    ctx.beginPath();
                    ctx.arc(o.x, o.y, o.r * 2.2, 0, Math.PI * 2);
                    ctx.fill();
                }

                ctx.globalCompositeOperation = 'source-over';
            }
        },

        neutral: {
            border: 'rgba(148, 163, 184, 0.68)',
            glowOuter: 'rgba(148, 163, 184, 0.22)',
            glowInner: 'rgba(56, 189, 248, 0.14)',
            glowOuterPeak: 'rgba(56, 189, 248, 0.34)',
            glowInnerPeak: 'rgba(148, 163, 184, 0.24)',
            edgeGradient: 'radial-gradient(ellipse at center, transparent 48%, rgba(56, 189, 248, 0.12) 100%)',
            init(w, h, density) {
                const count = scaledCount(28, density);
                return {
                    particles: Array.from({ length: count }, () => ({
                        x: Math.random() * w,
                        y: Math.random() * h,
                        s: randomBetween(2, 4.2),
                        vy: randomBetween(10, 24),
                        vx: randomBetween(-8, 8),
                        rot: Math.random() * Math.PI,
                        vRot: randomBetween(-0.8, 0.8),
                        alpha: randomBetween(0.22, 0.56),
                        rgb: Math.random() > 0.45 ? '148, 163, 184' : '56, 189, 248'
                    }))
                };
            },
            draw(ctx, w, h, t, dt, state) {
                const particles = state.particles || [];
                ctx.globalCompositeOperation = 'lighter';
                for (let i = 0; i < particles.length; i++) {
                    const p = particles[i];
                    p.y -= p.vy * dt;
                    p.x += p.vx * dt;
                    p.rot += p.vRot * dt;
                    if (p.y < -10) {
                        p.y = h + 8;
                        p.x = Math.random() * w;
                    }
                    if (p.x < -10) p.x = w + 8;
                    if (p.x > w + 10) p.x = -8;

                    ctx.save();
                    ctx.translate(p.x, p.y);
                    ctx.rotate(p.rot);
                    ctx.fillStyle = `rgba(${p.rgb}, ${p.alpha})`;
                    ctx.fillRect(-p.s * 0.5, -p.s * 0.5, p.s, p.s);
                    ctx.restore();
                }
                ctx.globalCompositeOperation = 'source-over';
            }
        }
    };

    let rafId = null;
    let lastFrameMs = 0;
    let elapsedSec = 0;
    let activeSignature = '';
    let activeElement = null;
    let activeImageUrl = '';
    let activeScene = null;
    let sceneState = null;
    let canvasSize = { w: 0, h: 0 };
    let resizeObserver = null;
    let resizeBound = false;
    let visibilityBound = false;
    let resizeRafId = null;

    function hasDom() {
        return typeof document !== 'undefined';
    }

    function isReducedMotionPreferred() {
        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
            return false;
        }
        try {
            return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        } catch {
            return false;
        }
    }

    function getSpeedFactor() {
        const vfx = root.CardDuel.VFX;
        const speed = vfx && typeof vfx.getSpeedMultiplier === 'function' ? vfx.getSpeedMultiplier() : 1;
        return speed > 1 ? 1.35 : 1;
    }

    function getBoardEl() {
        if (!hasDom()) return null;
        return document.querySelector('.arena-board-surface');
    }

    function ensureLayer(boardEl) {
        if (!boardEl || !hasDom()) return null;
        let layer = boardEl.querySelector('#field-backdrop-layer') || boardEl.querySelector('.field-backdrop-layer');
        if (!layer) {
            layer = document.createElement('div');
            layer.id = 'field-backdrop-layer';
            layer.className = 'field-backdrop-layer';
            layer.setAttribute('aria-hidden', 'true');

            if (typeof boardEl.insertBefore === 'function' && boardEl.firstChild) {
                boardEl.insertBefore(layer, boardEl.firstChild);
            } else if (typeof boardEl.appendChild === 'function') {
                boardEl.appendChild(layer);
            }
        }

        let img = layer.querySelector('.field-backdrop-img');
        if (!img) {
            img = document.createElement('img');
            img.id = 'field-backdrop-img';
            img.className = 'field-backdrop-img';
            img.alt = '';
            layer.appendChild(img);
        }

        let scrim = layer.querySelector('.field-backdrop-scrim');
        if (!scrim) {
            scrim = document.createElement('div');
            scrim.className = 'field-backdrop-scrim';
            layer.appendChild(scrim);
        }

        let edge = layer.querySelector('.field-backdrop-edge');
        if (!edge) {
            edge = document.createElement('div');
            edge.className = 'field-backdrop-edge';
            layer.appendChild(edge);
        }

        let canvas = layer.querySelector('.field-backdrop-canvas');
        if (!canvas) {
            canvas = document.createElement('canvas');
            canvas.id = 'field-backdrop-canvas';
            canvas.className = 'field-backdrop-canvas';
            layer.appendChild(canvas);
        }

        return { layer, img, scrim, edge, canvas };
    }

    function resizeCanvas(boardEl, canvas) {
        if (!boardEl || !canvas) return null;
        const w = Math.max(120, Math.round(boardEl.clientWidth || 370));
        const h = Math.max(120, Math.round(boardEl.clientHeight || 390));
        const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;

        if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
            canvas.width = Math.floor(w * dpr);
            canvas.height = Math.floor(h * dpr);
            if (canvas.style) {
                canvas.style.width = w + 'px';
                canvas.style.height = h + 'px';
            }
        }

        const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
        if (ctx && typeof ctx.setTransform === 'function') {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }

        const sizeChanged = Math.abs(canvasSize.w - w) > 24 || Math.abs(canvasSize.h - h) > 24;
        canvasSize = { w, h };

        if (activeScene && (sizeChanged || !sceneState)) {
            const density = w < 500 ? 0.72 : 1;
            sceneState = activeScene.init(w, h, density);
        }
        return ctx;
    }

    function renderStaticFrame() {
        const boardEl = getBoardEl();
        if (!boardEl || !activeScene) return;
        const els = ensureLayer(boardEl);
        if (!els) return;
        const ctx = resizeCanvas(boardEl, els.canvas);
        if (!ctx) return;
        ctx.clearRect(0, 0, canvasSize.w, canvasSize.h);
        activeScene.draw(ctx, canvasSize.w, canvasSize.h, elapsedSec, 0, sceneState || {});
        if (ctx.globalCompositeOperation !== 'source-over') {
            ctx.globalCompositeOperation = 'source-over';
        }
    }

    function stopLoop() {
        if (rafId !== null && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(rafId);
        }
        rafId = null;
    }

    function stepFrame(now) {
        if (!activeScene || !hasDom() || (document.hidden === true)) {
            rafId = null;
            return;
        }
        const boardEl = getBoardEl();
        if (!boardEl || !boardEl.classList || !boardEl.classList.contains('has-active-field')) {
            rafId = null;
            return;
        }
        const els = ensureLayer(boardEl);
        if (!els) {
            rafId = null;
            return;
        }
        const ctx = resizeCanvas(boardEl, els.canvas);
        if (!ctx) {
            rafId = null;
            return;
        }

        const nowMs = Number.isFinite(now) ? now : (typeof performance !== 'undefined' ? performance.now() : Date.now());
        const rawDt = lastFrameMs ? (nowMs - lastFrameMs) / 1000 : 0.016;
        lastFrameMs = nowMs;
        const dt = Math.min(0.05, Math.max(0.008, rawDt)) * getSpeedFactor();
        elapsedSec += dt;

        ctx.clearRect(0, 0, canvasSize.w, canvasSize.h);
        activeScene.draw(ctx, canvasSize.w, canvasSize.h, elapsedSec, dt, sceneState || {});
        ctx.globalCompositeOperation = 'source-over';

        if (typeof requestAnimationFrame === 'function') {
            rafId = requestAnimationFrame(stepFrame);
        } else {
            rafId = null;
        }
    }

    function startLoop() {
        if (isReducedMotionPreferred()) {
            stopLoop();
            renderStaticFrame();
            return;
        }
        if (hasDom() && document.hidden === true) {
            stopLoop();
            return;
        }
        if (rafId !== null || typeof requestAnimationFrame !== 'function') return;
        lastFrameMs = 0;
        rafId = requestAnimationFrame(stepFrame);
    }

    function scheduleResize() {
        if (!activeScene) return;
        if (resizeRafId !== null || typeof requestAnimationFrame !== 'function') return;
        resizeRafId = requestAnimationFrame(() => {
            resizeRafId = null;
            if (!activeScene) return;
            renderStaticFrame();
        });
    }

    function bindLifecycleListeners(boardEl) {
        if (!hasDom()) return;
        if (!resizeBound && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
            resizeBound = true;
            window.addEventListener('resize', scheduleResize);
        }
        if (!resizeObserver && typeof ResizeObserver === 'function' && boardEl) {
            try {
                resizeObserver = new ResizeObserver(scheduleResize);
                resizeObserver.observe(boardEl);
            } catch {
                resizeObserver = null;
            }
        }
        if (!visibilityBound && typeof document.addEventListener === 'function') {
            visibilityBound = true;
            document.addEventListener('visibilitychange', () => {
                if (document.hidden) {
                    stopLoop();
                } else if (activeScene) {
                    startLoop();
                }
            });
        }
    }

    function applyThemeVars(boardEl, scene) {
        if (!boardEl || !boardEl.style || typeof boardEl.style.setProperty !== 'function') return;
        boardEl.style.setProperty('--field-border', scene.border);
        boardEl.style.setProperty('--field-glow-outer', scene.glowOuter);
        boardEl.style.setProperty('--field-glow-inner', scene.glowInner);
        boardEl.style.setProperty('--field-glow-outer-peak', scene.glowOuterPeak);
        boardEl.style.setProperty('--field-glow-inner-peak', scene.glowInnerPeak);
        boardEl.style.setProperty('--field-edge-gradient', scene.edgeGradient);
    }

    function clearThemeVars(boardEl) {
        if (!boardEl || !boardEl.style || typeof boardEl.style.removeProperty !== 'function') return;
        for (let i = 0; i < CSS_VARS.length; i++) {
            boardEl.style.removeProperty(CSS_VARS[i]);
        }
    }

    function updateBackdropImage(imgEl, imageUrl) {
        if (!imgEl) return;
        if (!imageUrl) {
            if (imgEl.classList) imgEl.classList.remove('is-loaded');
            imgEl.onload = null;
            imgEl.onerror = null;
            if (typeof imgEl.removeAttribute === 'function') {
                imgEl.removeAttribute('src');
            } else {
                imgEl.src = '';
            }
            return;
        }

        if (imgEl.classList) imgEl.classList.remove('is-loaded');
        imgEl.onload = () => {
            if (activeImageUrl === imageUrl && imgEl.classList) {
                imgEl.classList.add('is-loaded');
            }
        };
        imgEl.onerror = () => {
            if (imgEl.classList) imgEl.classList.remove('is-loaded');
            if (typeof imgEl.removeAttribute === 'function') {
                imgEl.removeAttribute('src');
            } else {
                imgEl.src = '';
            }
        };
        imgEl.src = imageUrl;

        if (imgEl.complete && imgEl.naturalWidth > 0 && imgEl.classList) {
            imgEl.classList.add('is-loaded');
        }
    }

    function clear() {
        stopLoop();
        if (resizeRafId !== null && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(resizeRafId);
            resizeRafId = null;
        }
        activeSignature = '';
        activeElement = null;
        activeImageUrl = '';
        activeScene = null;
        sceneState = null;

        if (!hasDom()) return;
        const boardEl = getBoardEl();
        if (!boardEl) return;

        if (boardEl.classList) {
            boardEl.classList.remove('has-active-field');
        }
        clearThemeVars(boardEl);

        const layer = boardEl.querySelector('#field-backdrop-layer') || boardEl.querySelector('.field-backdrop-layer');
        if (!layer) return;

        const img = layer.querySelector('.field-backdrop-img');
        updateBackdropImage(img, '');

        const canvas = layer.querySelector('.field-backdrop-canvas');
        if (canvas && typeof canvas.getContext === 'function') {
            const ctx = canvas.getContext('2d');
            if (ctx && typeof ctx.clearRect === 'function') {
                ctx.clearRect(0, 0, canvasSize.w || canvas.width || 0, canvasSize.h || canvas.height || 0);
            }
        }
    }

    function sync(state) {
        if (!hasDom()) return;

        const arenaView = document.getElementById('view-arena');
        if (arenaView && arenaView.classList && arenaView.classList.contains('hidden')) {
            clear();
            return;
        }

        const active = state && state.activeField && state.activeField.card ? state.activeField : null;
        if (!active) {
            clear();
            return;
        }

        const boardEl = getBoardEl();
        if (!boardEl) return;

        const card = active.card;
        const rawElement = String(card.element || 'neutral').toLowerCase();
        const element = Object.prototype.hasOwnProperty.call(ELEMENT_SCENES, rawElement) ? rawElement : 'neutral';
        const scene = ELEMENT_SCENES[element];
        const imageUrl = (card.imageUrl && String(card.imageUrl).trim()) || '';
        const signature = `${element}|${imageUrl}`;

        const els = ensureLayer(boardEl);
        if (!els) return;
        bindLifecycleListeners(boardEl);

        if (signature === activeSignature && activeScene) {
            if (boardEl.classList) boardEl.classList.add('has-active-field');
            applyThemeVars(boardEl, scene);
            if (!isReducedMotionPreferred() && rafId === null) {
                startLoop();
            }
            return;
        }

        activeSignature = signature;
        activeElement = element;
        activeImageUrl = imageUrl;
        activeScene = scene;
        elapsedSec = 0;

        if (boardEl.classList) {
            boardEl.classList.add('has-active-field');
        }
        applyThemeVars(boardEl, scene);
        updateBackdropImage(els.img, imageUrl);

        const w = Math.max(120, Math.round(boardEl.clientWidth || 370));
        const h = Math.max(120, Math.round(boardEl.clientHeight || 390));
        canvasSize = { w, h };
        sceneState = scene.init(w, h, w < 500 ? 0.72 : 1);

        resizeCanvas(boardEl, els.canvas);
        startLoop();
    }

    function getSupportedElements() {
        return Object.keys(ELEMENT_SCENES);
    }

    function getActiveScene() {
        return activeElement
            ? { element: activeElement, imageUrl: activeImageUrl, signature: activeSignature }
            : null;
    }

    root.CardDuel.FieldBackdrop = {
        ELEMENT_SCENES,
        getSupportedElements,
        sync,
        clear,
        getActiveScene
    };
})();
