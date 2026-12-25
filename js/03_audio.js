'use strict';

window.YSlot = window.YSlot || {};

window.YSlot.AudioEngine = (() => {
    const CONFIG = window.YSlot.CONFIG;
    let ctx = null, seGain = null, muted = false;
    let voiceBuf = null, voiceFbUrl = null, voiceFbEl = null, voiceFbTimer = null, activeSrc = null;
    const singleBufs = {};
    const vols = { ...CONFIG.VOLUME_DEFAULTS };
    let duckOn = true, duckFactor = 1.0, duckTimer = null, onVol = () => {};
    const timings = JSON.parse(JSON.stringify(CONFIG.VOICE_PRESETS));
    let activePreset = 'char3';

    function getCtx(allowWhenMuted = false) {
        if (muted && !allowWhenMuted) return null;
        try {
            if (!ctx) {
                const AC = window.AudioContext || window.webkitAudioContext;
                if (AC) {
                    ctx = new AC();
                    seGain = ctx.createGain();
                    seGain.gain.value = vols.se * 1.45;
                    seGain.connect(ctx.destination);
                }
            }
            if (!allowWhenMuted && ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
            return ctx;
        } catch (_) {
            return null;
        }
    }

    function stopVoice() {
        if (activeSrc) { try { activeSrc.stop(); } catch (_) {} activeSrc = null; }
        clearTimeout(voiceFbTimer); voiceFbTimer = null;
        if (voiceFbEl) { try { voiceFbEl.pause(); } catch (_) {} }
    }

    function triggerDuck(sec) {
        if (!duckOn) return;
        clearTimeout(duckTimer);
        duckFactor = 0.52;
        onVol();
        duckTimer = setTimeout(() => {
            duckFactor = 1.0;
            onVol();
        }, Math.max(300, Math.round((sec + 0.12) * 1000)));
    }

    function tone(f, d = 0.1, type = 'triangle', v = 0.08, delay = 0, fEnd = null) {
        const c = getCtx();
        if (!c || !seGain) return;
        const t = c.currentTime + delay;
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = type;
        o.frequency.setValueAtTime(f, t);
        if (fEnd !== null) o.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), t + d);
        g.gain.setValueAtTime(v, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g); g.connect(seGain);
        o.start(t); o.stop(t + d + 0.02);
    }

    function noise(d, v = 0.1, delay = 0, freq = 1400) {
        const c = getCtx();
        if (!c || !seGain) return;
        const t = c.currentTime + delay;
        const len = Math.floor(c.sampleRate * d);
        const buf = c.createBuffer(1, len, c.sampleRate);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
        const src = c.createBufferSource(); src.buffer = buf;
        const flt = c.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.setValueAtTime(freq, t);
        const g = c.createGain(); g.gain.setValueAtTime(v, t);
        src.connect(flt); flt.connect(g); g.connect(seGain);
        src.start(t);
    }

    const seq = (arr, d, type, v, step) => arr.forEach((n, i) => tone(n, d, type, v, i * step));

    const SE_MAP = {
        // 基本操作・リール
        bet:          () => tone(520, 0.05, 'triangle', 0.06),
        lever:        () => { tone(190, 0.07, 'sawtooth', 0.07); tone(280, 0.07, 'triangle', 0.06, 0.04); },
        stop:         () => tone(440, 0.055, 'square', 0.06),
        push:         () => { tone(880, 0.08, 'square', 0.09); tone(1320, 0.13, 'sawtooth', 0.08, 0.04); },
        win:          () => seq([587, 784, 987], 0.09, 'triangle', 0.08, 0.05),
        winBell:      () => seq([659, 880, 1046], 0.07, 'triangle', 0.07, 0.035),
        chance:       () => seq([659, 880, 1175, 1568], 0.11, 'triangle', 0.09, 0.045),
        reach:        () => seq([523, 659, 784, 1046, 1568, 2093], 0.14, 'sawtooth', 0.09, 0.05),
        navi:         () => seq([880, 1175, 1568], 0.065, 'triangle', 0.075, 0.032),
        naviMiss:     () => { tone(190, 0.14, 'sawtooth', 0.09); tone(145, 0.18, 'sawtooth', 0.09, 0.08); },
        // ボーナス・ART・プレミア
        bonus:        () => seq([523, 659, 784, 1046, 784, 1046, 1318], 0.14, 'sawtooth', 0.09, 0.075),
        bonusGet:     () => seq([523, 659, 784, 1046, 784, 1046, 1318], 0.14, 'sawtooth', 0.09, 0.075),
        bonusEnd:     () => seq([587, 784, 987, 1175, 1568], 0.15, 'triangle', 0.09, 0.07),
        pbig:         () => seq([392, 523, 659, 784, 1046, 1318, 1568, 2093], 0.17, 'sawtooth', 0.10, 0.068),
        pbigGet:      () => seq([392, 523, 659, 784, 1046, 1318, 1568, 2093], 0.17, 'sawtooth', 0.10, 0.068),
        puchun:       () => { tone(1480, 0.07, 'sine', 0.11, 0); tone(210, 0.16, 'sawtooth', 0.10, 0.05); tone(58, 0.45, 'triangle', 0.13, 0.12); },
        addG:         () => seq([587, 784, 1046, 1318, 1568], 0.12, 'sawtooth', 0.09, 0.05),
        stageUp:      () => seq([440, 554, 659, 880], 0.12, 'triangle', 0.09, 0.06),
        excl1:        () => { tone(880, 0.09, 'sawtooth', 0.09); tone(1320, 0.12, 'triangle', 0.08, 0.05); },
        excl2:        () => seq([784, 1046, 1568], 0.09, 'sawtooth', 0.09, 0.045),
        aimFail:      () => { tone(260, 0.12, 'sawtooth', 0.07); tone(170, 0.18, 'sawtooth', 0.07, 0.08); },
        // VSシャッター扉・514扉
        doorSlide:    () => { noise(0.20, 0.07, 0, 2200); tone(300, 0.16, 'triangle', 0.05, 0, 120); },
        doorImpact:   () => { noise(0.30, 0.16, 0, 1400); tone(130, 0.30, 'sawtooth', 0.13, 0, 38); tone(68, 0.38, 'triangle', 0.15, 0.01, 28); tone(1760, 0.08, 'square', 0.05, 0.02, 880); },
        doorOpenAuto: () => { noise(0.16, 0.06, 0, 2000); tone(320, 0.12, 'triangle', 0.07, 0, 500); },
        doorOpenWin:  () => { noise(0.18, 0.07, 0, 2400); seq([523, 659, 784, 1046, 1318, 1568], 0.14, 'sawtooth', 0.09, 0.05); },
        doorOpenMiss: () => { noise(0.14, 0.05, 0, 1400); tone(330, 0.12, 'triangle', 0.07, 0, 210); tone(210, 0.18, 'triangle', 0.07, 0.09, 150); },
        doorFake:     () => { noise(0.14, 0.05, 0, 1400); tone(330, 0.12, 'triangle', 0.08, 0, 220); tone(220, 0.20, 'triangle', 0.08, 0.09, 150); },
        // STEP 4 通常・稽古演出
        bark:         () => { tone(580, 0.06, 'triangle', 0.09, 0, 820); tone(660, 0.08, 'triangle', 0.09, 0.08, 920); },
        fail:         () => { tone(330, 0.12, 'triangle', 0.07, 0, 220); tone(220, 0.20, 'triangle', 0.07, 0.10, 150); },
        drop:         () => tone(680, 0.26, 'sine', 0.07, 0, 260),
        land:         () => { tone(140, 0.12, 'sawtooth', 0.09, 0, 70); tone(240, 0.08, 'triangle', 0.06, 0.03); },
        crateOpen:    () => { tone(420, 0.07, 'triangle', 0.08, 0, 660); tone(780, 0.11, 'triangle', 0.08, 0.05, 1040); },
        talk:         () => tone(520, 0.06, 'sine', 0.07, 0, 680),
        talkRed:      () => seq([587, 880], 0.09, 'sawtooth', 0.07, 0.05),
        rainbow:      () => seq([523, 659, 784, 1046, 1318, 1568, 2093], 0.14, 'sawtooth', 0.09, 0.055),
        sumoHit:      () => { tone(120, 0.22, 'sawtooth', 0.12, 0, 48); tone(180, 0.15, 'square', 0.07, 0.04, 80); },
        sumoWin:      () => seq([440, 554, 659, 880, 1108], 0.14, 'sawtooth', 0.09, 0.06)
    };

    return {
        isMuted: () => muted,
        toggleMute: () => {
            muted = !muted;
            if (muted) stopVoice();
            onVol();
            return muted;
        },
        setVolume: (k, v) => {
            if (!(k in vols)) return;
            vols[k] = Math.max(0, Math.min(1.5, Number(v) || 0));
            if (k === 'bgm') vols.movie = Math.min(1.0, vols.bgm + 0.15);
            if (seGain && ctx) seGain.gain.setTargetAtTime(vols.se * 1.45, ctx.currentTime, 0.02);
            onVol();
        },
        setDuckingEnabled: (f) => {
            duckOn = Boolean(f);
            if (!duckOn) { clearTimeout(duckTimer); duckFactor = 1.0; onVol(); }
        },
        setVolumeListener: (fn) => { onVol = typeof fn === 'function' ? fn : () => {}; },
        getBgmVol: () => Math.max(0, Math.min(1, vols.bgm * duckFactor)),
        getMovieVol: () => Math.max(0, Math.min(1, vols.movie)),
        setVoicePreset: (p) => { if (timings[p]) activePreset = p; },
        hasNaviVoice: () => Boolean(voiceBuf || voiceFbUrl || Object.keys(singleBufs).length),

        loadNaviVoiceFile: async (file, url) => {
            stopVoice(); voiceBuf = null; voiceFbUrl = url;
            if (!voiceFbEl) {
                voiceFbEl = document.createElement('video');
                voiceFbEl.playsInline = true;
                voiceFbEl.preload = 'auto';
            }
            voiceFbEl.src = url;
            const c = getCtx(true);
            if (!c || !file) return;
            try { voiceBuf = await c.decodeAudioData((await file.arrayBuffer()).slice(0)); }
            catch (_) { voiceBuf = null; }
        },
        loadSingleVoiceFile: async (key, file) => {
            const c = getCtx(true);
            if (!c || !file) return;
            try { singleBufs[key] = await c.decodeAudioData((await file.arrayBuffer()).slice(0)); }
            catch (_) {}
        },
        clearNaviVoices: () => {
            stopVoice(); voiceBuf = null; voiceFbUrl = null;
            if (voiceFbEl) { voiceFbEl.removeAttribute('src'); voiceFbEl.load(); }
            Object.keys(singleBufs).forEach(k => delete singleBufs[k]);
        },
        playNaviVoice: (key, presetKey = activePreset) => {
            if (muted || !presetKey) return false;
            stopVoice();
            const c = getCtx();
            const vGain = Math.max(0, vols.voice * 1.15);
            if (c && singleBufs[key]) {
                const s = c.createBufferSource(), g = c.createGain();
                s.buffer = singleBufs[key]; g.gain.value = vGain;
                s.connect(g); g.connect(c.destination); s.start(0);
                activeSrc = s;
                triggerDuck(singleBufs[key].duration || 0.9);
                return true;
            }
            const seg = timings[presetKey] && timings[presetKey][key];
            if (!seg) return false;
            if (c && voiceBuf) {
                const st = Math.max(0, Math.min(voiceBuf.duration - 0.05, Number(seg.start) || 0));
                const dur = Math.max(0.15, Math.min(voiceBuf.duration - st, Number(seg.dur) || 0.9));
                const s = c.createBufferSource(), g = c.createGain(), now = c.currentTime;
                s.buffer = voiceBuf;
                g.gain.setValueAtTime(0.001, now);
                g.gain.linearRampToValueAtTime(vGain, now + 0.02);
                g.gain.setValueAtTime(vGain, now + Math.max(0.03, dur - 0.04));
                g.gain.linearRampToValueAtTime(0.001, now + dur);
                s.connect(g); g.connect(c.destination);
                s.start(now, st, dur);
                activeSrc = s;
                triggerDuck(dur);
                return true;
            }
            if (voiceFbEl && voiceFbUrl) {
                const st = Math.max(0, Number(seg.start) || 0);
                const dur = Math.max(0.15, Number(seg.dur) || 0.9);
                voiceFbEl.muted = false;
                voiceFbEl.volume = Math.min(1, vols.voice);
                voiceFbEl.currentTime = st;
                voiceFbEl.play().catch(() => {});
                triggerDuck(dur);
                voiceFbTimer = setTimeout(() => voiceFbEl.pause(), dur * 1000);
                return true;
            }
            return false;
        },
        play: (name) => {
            if (!muted && SE_MAP[name]) SE_MAP[name]();
        }
    };
})();