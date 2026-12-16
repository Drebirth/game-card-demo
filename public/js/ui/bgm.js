(function () {
    'use strict';

    const root = typeof window !== 'undefined' ? window : globalThis;
    root.CardDuel = root.CardDuel || {};

    const MUTE_KEY = 'card_duel_bgm_muted';
    const VOLUME_KEY = 'card_duel_bgm_volume';
    const DEFAULT_VOLUME = 0.35;

    // Notas em Hz para as progressões Synthwave Neon por nível
    const NOTE = {
        A1: 55.0, Bb1: 58.27, B1: 61.74, C2: 65.41, D2: 73.42, E2: 82.41, F2: 87.31, G2: 98.0,
        A2: 110.0, C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, Bb3: 233.08, B3: 246.94,
        C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, Fs4: 369.99, G4: 392.0, A4: 440.0, Bb4: 466.16, B4: 493.88,
        C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0
    };

    // Tabela declarativa de trilhas (OCP)
    const BGM_THEMES = {
        1: {
            bpm: 116,
            bass: [
                NOTE.A2, 0, NOTE.A2, NOTE.A2, NOTE.A2, 0, NOTE.A2, 0,
                NOTE.F2, 0, NOTE.F2, NOTE.F2, NOTE.G2, 0, NOTE.G2, 0
            ],
            arp: [
                NOTE.A4, NOTE.C5, NOTE.E5, NOTE.A4, NOTE.C5, NOTE.E5, NOTE.G4, NOTE.E5,
                NOTE.F4, NOTE.A4, NOTE.C5, NOTE.F4, NOTE.G4, NOTE.B4, NOTE.D5, NOTE.B4
            ],
            pad: [NOTE.A3, NOTE.C4, NOTE.E4]
        },
        2: {
            bpm: 122,
            bass: [
                NOTE.D2, 0, NOTE.D2, 0, NOTE.Bb1, 0, NOTE.Bb1, NOTE.Bb1,
                NOTE.C2, 0, NOTE.C2, 0, NOTE.A1, 0, NOTE.E2, 0
            ],
            arp: [
                NOTE.D4, NOTE.F4, NOTE.A4, NOTE.D5, NOTE.Bb4, NOTE.F4, NOTE.D4, NOTE.F4,
                NOTE.C4, NOTE.E4, NOTE.G4, NOTE.C5, NOTE.A4, NOTE.E4, NOTE.C4, NOTE.E4
            ],
            pad: [NOTE.D3, NOTE.F3, NOTE.A3]
        },
        3: {
            bpm: 132,
            bass: [
                NOTE.E2, NOTE.E2, 0, NOTE.E2, NOTE.C2, NOTE.C2, 0, NOTE.C2,
                NOTE.D2, NOTE.D2, 0, NOTE.D2, NOTE.B1, NOTE.B1, NOTE.D2, NOTE.B1
            ],
            arp: [
                NOTE.E4, NOTE.G4, NOTE.B4, NOTE.E5, NOTE.B4, NOTE.G4, NOTE.E4, NOTE.B4,
                NOTE.C4, NOTE.E4, NOTE.G4, NOTE.D5, NOTE.B4, NOTE.Fs4, NOTE.D4, NOTE.B4
            ],
            pad: [NOTE.E3, NOTE.G3, NOTE.B3]
        }
    };

    const customUrlCache = new Map();
    let muted = readMutePref();
    let volume = readVolumePref();

    let audioCtx = null;
    let masterGain = null;
    let noiseBuffer = null;
    let schedulerId = null;
    let fadeTimerId = null;
    let nextNoteTime = 0;
    let currentStep = 0;

    let htmlAudio = null;
    let pendingAudioPlay = false;

    let isPlaying = false;
    let activeLevel = 1;
    let criticalMode = false;
    let activeMode = 'none'; // 'none' | 'synth' | 'file'
    let sessionToken = 0;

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

    function saveMutePref(val) {
        try {
            if (typeof localStorage !== 'undefined') {
                localStorage.setItem(MUTE_KEY, val ? '1' : '0');
            }
        } catch {
            // Ignora indisponibilidade de storage
        }
    }

    function clampVolume(val) {
        const num = Number(val);
        if (!Number.isFinite(num)) return DEFAULT_VOLUME;
        return Math.max(0, Math.min(1, num));
    }

    function readVolumePref() {
        try {
            if (typeof localStorage !== 'undefined') {
                const raw = localStorage.getItem(VOLUME_KEY);
                if (raw !== null) {
                    return clampVolume(raw);
                }
            }
        } catch {
            // Ignora indisponibilidade de storage
        }
        return DEFAULT_VOLUME;
    }

    function saveVolumePref(val) {
        try {
            if (typeof localStorage !== 'undefined') {
                localStorage.setItem(VOLUME_KEY, String(val));
            }
        } catch {
            // Ignora indisponibilidade de storage
        }
    }

    function ensureAudioContext() {
        if (typeof window === 'undefined') return null;
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtor) return null;

        try {
            if (!audioCtx) {
                audioCtx = new AudioCtor();
                masterGain = audioCtx.createGain();
                masterGain.gain.setValueAtTime(0.0001, audioCtx.currentTime);
                masterGain.connect(audioCtx.destination);

                const len = Math.floor(audioCtx.sampleRate * 0.25);
                noiseBuffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
                const ch = noiseBuffer.getChannelData(0);
                for (let i = 0; i < len; i++) {
                    ch[i] = Math.random() * 2 - 1;
                }
            }
            return audioCtx;
        } catch {
            return null;
        }
    }

    function getEffectiveGain() {
        return muted ? 0 : volume;
    }

    function applyMasterVolume(fadeSec = 0.08) {
        const target = getEffectiveGain();

        if (htmlAudio) {
            htmlAudio.volume = target;
            htmlAudio.muted = muted;
        }

        if (audioCtx && masterGain) {
            const now = audioCtx.currentTime;
            masterGain.gain.cancelScheduledValues(now);
            masterGain.gain.setValueAtTime(masterGain.gain.value, now);
            masterGain.gain.linearRampToValueAtTime(Math.max(0.0001, target), now + fadeSec);
        }
    }

    async function resolveCustomAudioUrl(level) {
        const lvl = Number(level) || 1;
        if (customUrlCache.has(lvl)) {
            return customUrlCache.get(lvl);
        }

        if (typeof fetch !== 'function') {
            customUrlCache.set(lvl, null);
            return null;
        }

        const candidates = [
            `audio/battle_lv${lvl}.mp3`,
            `audio/battle_lv${lvl}.ogg`,
            'audio/battle.mp3',
            'audio/battle.ogg'
        ];

        for (let i = 0; i < candidates.length; i++) {
            const url = candidates[i];
            try {
                const res = await fetch(url, { method: 'HEAD' });
                const contentType = (res.headers && res.headers.get('content-type')) || '';
                if (res.ok && contentType.toLowerCase().startsWith('audio/')) {
                    customUrlCache.set(lvl, url);
                    return url;
                }
            } catch {
                // Ignora erro de rede / ausência de arquivo local
            }
        }

        customUrlCache.set(lvl, null);
        return null;
    }

    function getTheme(level) {
        return BGM_THEMES[level] || BGM_THEMES[1];
    }

    function triggerKick(ctx, time) {
        const osc = ctx.createOscillator();
        const amp = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(128, time);
        osc.frequency.exponentialRampToValueAtTime(38, time + 0.14);

        amp.gain.setValueAtTime(0.32, time);
        amp.gain.exponentialRampToValueAtTime(0.001, time + 0.16);

        osc.connect(amp);
        amp.connect(masterGain);
        osc.start(time);
        osc.stop(time + 0.18);
    }

    function triggerNoiseDrum(ctx, time, { filterType, freq, duration, gain }) {
        if (!noiseBuffer) return;
        const src = ctx.createBufferSource();
        src.buffer = noiseBuffer;

        const filter = ctx.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.setValueAtTime(freq, time);

        const amp = ctx.createGain();
        amp.gain.setValueAtTime(gain, time);
        amp.gain.exponentialRampToValueAtTime(0.001, time + duration);

        src.connect(filter);
        filter.connect(amp);
        amp.connect(masterGain);
        src.start(time);
        src.stop(time + duration + 0.02);
    }

    function triggerBass(ctx, time, freq, stepSec) {
        if (!freq) return;
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const amp = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, time);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(420, time);
        filter.frequency.exponentialRampToValueAtTime(170, time + stepSec * 0.9);

        amp.gain.setValueAtTime(0.001, time);
        amp.gain.linearRampToValueAtTime(0.22, time + 0.012);
        amp.gain.exponentialRampToValueAtTime(0.001, time + stepSec * 0.95);

        osc.connect(filter);
        filter.connect(amp);
        amp.connect(masterGain);
        osc.start(time);
        osc.stop(time + stepSec);
    }

    function triggerArp(ctx, time, freq, stepSec) {
        if (!freq) return;
        const osc = ctx.createOscillator();
        const amp = ctx.createGain();

        osc.type = activeLevel >= 3 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freq, time);

        amp.gain.setValueAtTime(0.001, time);
        amp.gain.linearRampToValueAtTime(0.09, time + 0.01);
        amp.gain.exponentialRampToValueAtTime(0.001, time + stepSec * 0.85);

        osc.connect(amp);
        amp.connect(masterGain);
        osc.start(time);
        osc.stop(time + stepSec);
    }

    function triggerPad(ctx, time, notes, barSec) {
        for (let i = 0; i < notes.length; i++) {
            const osc = ctx.createOscillator();
            const amp = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(notes[i], time);

            amp.gain.setValueAtTime(0.001, time);
            amp.gain.linearRampToValueAtTime(0.04, time + barSec * 0.18);
            amp.gain.exponentialRampToValueAtTime(0.001, time + barSec * 0.95);

            osc.connect(amp);
            amp.connect(masterGain);
            osc.start(time);
            osc.stop(time + barSec);
        }
    }

    function scheduleStep(ctx, theme, stepIndex, time, stepSec) {
        const s = stepIndex % 16;

        // Batida eletrônica leve (kick nos tempos 0,4,8,12; snare em 4,12; hat nos contratempo)
        if (s % 4 === 0) {
            triggerKick(ctx, time);
        }
        if (s === 4 || s === 12) {
            triggerNoiseDrum(ctx, time, { filterType: 'bandpass', freq: 1400, duration: 0.11, gain: 0.1 });
        }
        if (s % 2 === 1 || (criticalMode && s % 2 === 0)) {
            triggerNoiseDrum(ctx, time, {
                filterType: 'highpass',
                freq: 5200,
                duration: 0.045,
                gain: criticalMode ? 0.048 : 0.032
            });
        }

        triggerBass(ctx, time, theme.bass[s], stepSec);
        triggerArp(ctx, time, theme.arp[s], stepSec);

        if (s === 0) {
            triggerPad(ctx, time, theme.pad, stepSec * 16);
        }
    }

    function startSynthLoop(level) {
        const ctx = ensureAudioContext();
        if (!ctx) return false;

        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
            ctx.resume().catch(() => {});
        }

        activeMode = 'synth';
        currentStep = 0;
        nextNoteTime = ctx.currentTime + 0.05;
        applyMasterVolume(0.45);

        const tick = () => {
            if (!isPlaying || activeMode !== 'synth' || !audioCtx) return;
            const theme = getTheme(activeLevel);
            const bpm = criticalMode ? theme.bpm * 1.1 : theme.bpm;
            const stepSec = 60 / bpm / 4;

            // Evita agendamento acumulado se a aba ficar inativa
            if (nextNoteTime < audioCtx.currentTime - 0.35) {
                nextNoteTime = audioCtx.currentTime + 0.05;
            }

            while (nextNoteTime < audioCtx.currentTime + 0.16) {
                scheduleStep(audioCtx, theme, currentStep, nextNoteTime, stepSec);
                nextNoteTime += stepSec;
                currentStep = (currentStep + 1) % 16;
            }
        };

        schedulerId = setInterval(tick, 55);
        return true;
    }

    function stopImmediate() {
        if (fadeTimerId) {
            clearTimeout(fadeTimerId);
            fadeTimerId = null;
        }
        if (schedulerId) {
            clearInterval(schedulerId);
            schedulerId = null;
        }
        if (htmlAudio) {
            try {
                htmlAudio.pause();
                htmlAudio.currentTime = 0;
            } catch {
                // Ignora
            }
            htmlAudio = null;
        }
        pendingAudioPlay = false;
        isPlaying = false;
        activeMode = 'none';
    }

    function stop(fadeOut = true) {
        sessionToken += 1;
        if (!isPlaying && !htmlAudio && !schedulerId) {
            return;
        }

        if (!fadeOut || muted) {
            stopImmediate();
            return;
        }

        if (audioCtx && masterGain && activeMode === 'synth') {
            const now = audioCtx.currentTime;
            masterGain.gain.cancelScheduledValues(now);
            masterGain.gain.setValueAtTime(masterGain.gain.value, now);
            masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.32);
        } else if (htmlAudio) {
            htmlAudio.volume = Math.max(0, htmlAudio.volume * 0.35);
        }

        if (fadeTimerId) clearTimeout(fadeTimerId);
        fadeTimerId = setTimeout(() => {
            stopImmediate();
        }, 340);
    }

    async function startBattle(opts = {}) {
        const level = Number(opts.level) || 1;
        const critical = Boolean(opts.critical);

        stopImmediate();
        sessionToken += 1;
        const myToken = sessionToken;

        activeLevel = level;
        criticalMode = critical;
        isPlaying = true;

        const customUrl = await resolveCustomAudioUrl(level);
        if (myToken !== sessionToken || !isPlaying) return;

        if (customUrl && typeof Audio !== 'undefined') {
            try {
                htmlAudio = new Audio(customUrl);
                htmlAudio.loop = true;
                htmlAudio.volume = getEffectiveGain();
                htmlAudio.muted = muted;
                htmlAudio.playbackRate = criticalMode ? 1.06 : 1.0;
                activeMode = 'file';

                const playPromise = htmlAudio.play();
                if (playPromise && typeof playPromise.catch === 'function') {
                    playPromise.catch(() => {
                        pendingAudioPlay = true;
                    });
                }
                return;
            } catch {
                htmlAudio = null;
            }
        }

        startSynthLoop(level);
    }

    function setCritical(isCritical) {
        const next = Boolean(isCritical);
        if (criticalMode === next) return;
        criticalMode = next;
        if (htmlAudio) {
            htmlAudio.playbackRate = criticalMode ? 1.06 : 1.0;
        }
    }

    function playOutcomeStinger(outcome) {
        stop(true);
        if (muted) return;

        const ctx = ensureAudioContext();
        if (!ctx) return;

        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
            ctx.resume().catch(() => {});
        }

        const now = ctx.currentTime + 0.04;
        const sequences = {
            player: [NOTE.A4, NOTE.C5, NOTE.E5, NOTE.A5],
            npc: [NOTE.E4, NOTE.D4, NOTE.C4, NOTE.A3],
            draw: [NOTE.A4, NOTE.E4, NOTE.A4]
        };
        const notes = sequences[outcome] || sequences.draw;
        const stingerGain = Math.max(0.08, getEffectiveGain() * 0.35);

        for (let i = 0; i < notes.length; i++) {
            const osc = ctx.createOscillator();
            const amp = ctx.createGain();
            const t0 = now + i * 0.13;
            const dur = i === notes.length - 1 ? 0.42 : 0.15;

            osc.type = outcome === 'npc' ? 'sawtooth' : 'triangle';
            osc.frequency.setValueAtTime(notes[i], t0);

            amp.gain.setValueAtTime(0.001, t0);
            amp.gain.linearRampToValueAtTime(stingerGain, t0 + 0.02);
            amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

            osc.connect(amp);
            amp.connect(ctx.destination);
            osc.start(t0);
            osc.stop(t0 + dur + 0.02);
        }
    }

    function unlock() {
        if (audioCtx && audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
            audioCtx.resume().catch(() => {});
        }
        if (pendingAudioPlay && htmlAudio) {
            pendingAudioPlay = false;
            htmlAudio.play().catch(() => {
                pendingAudioPlay = true;
            });
        }
    }

    function isMuted() {
        return muted;
    }

    function setMuted(nextMuted) {
        muted = Boolean(nextMuted);
        saveMutePref(muted);
        applyMasterVolume(0.08);
        return muted;
    }

    function toggleMute() {
        return setMuted(!muted);
    }

    function getVolume() {
        return volume;
    }

    function setVolume(nextVolume) {
        volume = clampVolume(nextVolume);
        saveVolumePref(volume);
        applyMasterVolume(0.06);
        return volume;
    }

    function getState() {
        return {
            playing: isPlaying,
            level: activeLevel,
            critical: criticalMode,
            mode: activeMode,
            muted,
            volume
        };
    }

    root.CardDuel.BGM = {
        startBattle,
        setCritical,
        stop,
        playOutcomeStinger,
        unlock,
        isMuted,
        setMuted,
        toggleMute,
        getVolume,
        setVolume,
        getState,
        resolveCustomAudioUrl
    };
})();
