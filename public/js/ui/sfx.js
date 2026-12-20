(function () {
    'use strict';

    const root = typeof window !== 'undefined' ? window : globalThis;
    root.CardDuel = root.CardDuel || {};

    const MUTE_KEY = 'card_duel_sfx_muted';
    let audioCtx = null;
    let muted = readMutePref();

    function readMutePref() {
        try {
            if (typeof localStorage !== 'undefined') {
                return localStorage.getItem(MUTE_KEY) === '1';
            }
        } catch {
            // Ignora indisponibilidade de storage
        }
        return false;
    }

    function saveMutePref(value) {
        try {
            if (typeof localStorage !== 'undefined') {
                localStorage.setItem(MUTE_KEY, value ? '1' : '0');
            }
        } catch {
            // Ignora indisponibilidade de storage
        }
    }

    function getContext() {
        if (muted || typeof window === 'undefined') return null;
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtor) return null;

        try {
            if (!audioCtx) {
                audioCtx = new AudioCtor();
            }
            if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
                audioCtx.resume().catch(() => {});
            }
            return audioCtx;
        } catch {
            return null;
        }
    }

    function createNoiseBuffer(ctx, durationSec) {
        const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
        const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
            data[i] = Math.random() * 2 - 1;
        }
        return buffer;
    }

    function scheduleTone(ctx, { type = 'sine', fromFreq, toFreq, start = 0, duration = 0.14, gain = 0.08 }) {
        const t0 = ctx.currentTime + start;
        const osc = ctx.createOscillator();
        const amp = ctx.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(Math.max(20, fromFreq), t0);
        if (toFreq && toFreq !== fromFreq) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(20, toFreq), t0 + duration);
        }

        amp.gain.setValueAtTime(0.0001, t0);
        amp.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.015, duration * 0.25));
        amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

        osc.connect(amp);
        amp.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + duration + 0.02);
    }

    function scheduleNoise(ctx, { filterType = 'bandpass', freq = 1000, q = 1.2, start = 0, duration = 0.12, gain = 0.06 }) {
        const t0 = ctx.currentTime + start;
        const src = ctx.createBufferSource();
        src.buffer = createNoiseBuffer(ctx, duration);

        const filter = ctx.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.setValueAtTime(freq, t0);
        filter.Q.setValueAtTime(q, t0);

        const amp = ctx.createGain();
        amp.gain.setValueAtTime(gain, t0);
        amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

        src.connect(filter);
        filter.connect(amp);
        amp.connect(ctx.destination);
        src.start(t0);
        src.stop(t0 + duration + 0.02);
    }

    function playDash() {
        const ctx = getContext();
        if (!ctx) return;
        scheduleNoise(ctx, { filterType: 'bandpass', freq: 1400, q: 1.5, duration: 0.14, gain: 0.07 });
        scheduleTone(ctx, { type: 'triangle', fromFreq: 420, toFreq: 170, duration: 0.12, gain: 0.045 });
    }

    function playImpact(heavy = false) {
        const ctx = getContext();
        if (!ctx) return;
        scheduleTone(ctx, {
            type: 'sine',
            fromFreq: heavy ? 170 : 145,
            toFreq: 38,
            duration: heavy ? 0.24 : 0.17,
            gain: heavy ? 0.14 : 0.1
        });
        scheduleNoise(ctx, {
            filterType: 'lowpass',
            freq: heavy ? 1600 : 1100,
            q: 0.9,
            duration: heavy ? 0.11 : 0.08,
            gain: heavy ? 0.09 : 0.065
        });
    }

    function playDirectHit() {
        const ctx = getContext();
        if (!ctx) return;
        scheduleTone(ctx, { type: 'sawtooth', fromFreq: 210, toFreq: 42, duration: 0.28, gain: 0.09 });
        scheduleTone(ctx, { type: 'sine', fromFreq: 130, toFreq: 34, start: 0.02, duration: 0.28, gain: 0.13 });
        scheduleNoise(ctx, { filterType: 'bandpass', freq: 2200, q: 1.1, duration: 0.14, gain: 0.08 });
    }

    function playShieldBlock() {
        const ctx = getContext();
        if (!ctx) return;
        scheduleTone(ctx, { type: 'triangle', fromFreq: 880, toFreq: 660, duration: 0.18, gain: 0.075 });
        scheduleTone(ctx, { type: 'sine', fromFreq: 1320, toFreq: 990, start: 0.02, duration: 0.2, gain: 0.055 });
    }

    function playShatter() {
        const ctx = getContext();
        if (!ctx) return;
        scheduleNoise(ctx, { filterType: 'highpass', freq: 2000, q: 0.7, duration: 0.18, gain: 0.08 });
        scheduleTone(ctx, { type: 'triangle', fromFreq: 1200, toFreq: 260, duration: 0.16, gain: 0.05 });
        scheduleTone(ctx, { type: 'sine', fromFreq: 900, toFreq: 190, start: 0.05, duration: 0.14, gain: 0.045 });
    }

    function playFlip() {
        const ctx = getContext();
        if (!ctx) return;
        scheduleNoise(ctx, { filterType: 'highpass', freq: 1800, q: 1.2, duration: 0.07, gain: 0.05 });
        scheduleTone(ctx, { type: 'sine', fromFreq: 380, toFreq: 680, duration: 0.11, gain: 0.045 });
    }

    function playTrapAlert() {
        const ctx = getContext();
        if (!ctx) return;
        scheduleTone(ctx, { type: 'sawtooth', fromFreq: 520, toFreq: 620, duration: 0.09, gain: 0.055 });
        scheduleTone(ctx, { type: 'sawtooth', fromFreq: 740, toFreq: 860, start: 0.09, duration: 0.13, gain: 0.065 });
    }

    function playSpell() {
        const ctx = getContext();
        if (!ctx) return;
        scheduleTone(ctx, { type: 'sine', fromFreq: 540, toFreq: 980, duration: 0.16, gain: 0.06 });
        scheduleTone(ctx, { type: 'triangle', fromFreq: 810, toFreq: 1220, start: 0.05, duration: 0.15, gain: 0.04 });
    }

    function playHeal() {
        const ctx = getContext();
        if (!ctx) return;
        scheduleTone(ctx, { type: 'sine', fromFreq: 523, toFreq: 523, duration: 0.1, gain: 0.055 });
        scheduleTone(ctx, { type: 'sine', fromFreq: 659, toFreq: 659, start: 0.07, duration: 0.12, gain: 0.055 });
        scheduleTone(ctx, { type: 'sine', fromFreq: 784, toFreq: 784, start: 0.14, duration: 0.18, gain: 0.06 });
    }

    function playSpecialEffect() {
        const ctx = getContext();
        if (!ctx) return;
        scheduleTone(ctx, { type: 'triangle', fromFreq: 587, toFreq: 740, duration: 0.1, gain: 0.055 });
        scheduleTone(ctx, { type: 'sine', fromFreq: 880, toFreq: 1175, start: 0.06, duration: 0.16, gain: 0.06 });
        scheduleTone(ctx, { type: 'sine', fromFreq: 1175, toFreq: 1480, start: 0.12, duration: 0.18, gain: 0.045 });
    }

    function playCardDraw() {
        const ctx = getContext();
        if (!ctx) return;
        scheduleNoise(ctx, { filterType: 'bandpass', freq: 2400, q: 1.4, duration: 0.095, gain: 0.05 });
        scheduleTone(ctx, { type: 'triangle', fromFreq: 480, toFreq: 760, duration: 0.075, gain: 0.025 });
    }

    function playTimerTick() {
        const ctx = getContext();
        if (!ctx) return;
        scheduleTone(ctx, { type: 'sine', fromFreq: 880, toFreq: 760, duration: 0.06, gain: 0.035 });
    }

    function playTurnTimeout() {
        const ctx = getContext();
        if (!ctx) return;
        scheduleTone(ctx, { type: 'sawtooth', fromFreq: 440, toFreq: 310, start: 0, duration: 0.14, gain: 0.055 });
        scheduleTone(ctx, { type: 'sawtooth', fromFreq: 310, toFreq: 190, start: 0.15, duration: 0.22, gain: 0.06 });
    }

    function isMuted() {
        return muted;
    }

    function setMuted(nextMuted) {
        muted = Boolean(nextMuted);
        saveMutePref(muted);
        return muted;
    }

    function toggleMute() {
        return setMuted(!muted);
    }

    root.CardDuel.SFX = {
        isMuted,
        setMuted,
        toggleMute,
        playDash,
        playImpact,
        playDirectHit,
        playShieldBlock,
        playShatter,
        playFlip,
        playTrapAlert,
        playSpell,
        playHeal,
        playSpecialEffect,
        playCardDraw,
        playTimerTick,
        playTurnTimeout
    };
})();
