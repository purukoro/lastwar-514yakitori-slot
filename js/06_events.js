'use strict';

window.YSlot = window.YSlot || {};

window.YSlot.EventController = (() => {
    const CONFIG = window.YSlot.CONFIG;
    const TALK_DATA = window.YSlot.TALK_DATA;
    const AudioEngine = window.YSlot.AudioEngine;
    const MediaManager = window.YSlot.MediaManager;

    let els = null;
    let activeNormalEv = null;
    let activeSumo = null;
    let supplyTimer = null;
    let flashTimer = null;
    let premierTimer = null;
    let movieTimers = [];

    const HINT_DEF = {
        PET:     { posCls: 'pet-slot-pos', sheet: 'pet_hint', single: null,      alt: 'チワワ示唆', fbCls: 'pet', fb: [['🐶', 'ワンッ!'], ['🥰', 'ニコッ!'], ['😢', 'しょぼん']] },
        OYAKATA: { posCls: 'oya-slot-pos', sheet: 'oyakata',  single: 'oyakata', alt: '白花田親方', fbCls: 'oya', fb: [['🏋️', '親方'], ['🔥', '成功!!'], ['😓', 'ガックリ']] }
    };

    function bindDOM(domRefs) {
        els = domRefs;
    }

    function clearSupplyTimer() {
        if (supplyTimer) { clearTimeout(supplyTimer); supplyTimer = null; }
    }

    function clearMovieTimers() {
        movieTimers.forEach(id => { clearTimeout(id); clearInterval(id); });
        movieTimers = [];
    }

    function makeFallbackBox(emoji, label, extraCls = '') {
        const d = document.createElement('div');
        d.className = `char-fallback ${extraCls}`;
        d.innerHTML = `<div class="text-xl leading-none">${emoji}</div><div class="text-[9px] font-black text-slate-100 mt-0.5">${label}</div>`;
        return d;
    }

    function syncVideoVolume() {
        if (!els || !els.lcdArea) return;
        els.lcdArea.querySelectorAll('video[data-with-audio="1"]').forEach(v => {
            v.muted = AudioEngine.isMuted();
            v.volume = v.dataset.audioRole === 'movie' ? AudioEngine.getMovieVol() : AudioEngine.getBgmVol();
        });
    }

    function stopBgVideo() {
        if (!els) return;
        els.bgLayer.querySelectorAll('video').forEach(v => { v.pause(); v.muted = true; });
        els.bgLayer.innerHTML = '';
    }

    function renderBackground(stage, inBonus) {
        if (!els) return;
        stopBgVideo();
        if (inBonus) {
            const cfg = CONFIG.BONUSES[inBonus.type] || CONFIG.BONUSES.BIG;
            els.bgLayer.style.background = cfg.bg;
            const media = MediaManager.createMediaEl(cfg.bgSlot, { className: 'bg-media', loop: true, withAudio: true })
                || MediaManager.createMediaEl('bg_bonus', { className: 'bg-media', loop: true, withAudio: true });
            if (media) els.bgLayer.appendChild(media);
            return;
        }
        const stCfg = CONFIG.STAGES[stage] || CONFIG.STAGES.SUBURBS;
        els.bgLayer.style.background = stCfg.bg;
        const loopStart = (stage === 'CZ' && stCfg.loopStartSec > 0) ? stCfg.loopStartSec : 0;
        const media = MediaManager.createMediaEl(stCfg.bgSlot, {
            className: 'bg-media',
            loop: loopStart === 0,
            withAudio: true
        }) || (stage === 'CZ' ? MediaManager.createMediaEl('thumb_r6', { className: 'bg-media', loop: true }) : null);

        if (media) {
            if (loopStart > 0 && media.tagName === 'VIDEO') {
                media.loop = false;
                media.addEventListener('ended', () => {
                    media.currentTime = Math.min(loopStart, Math.max(0, (media.duration || loopStart) - 0.1));
                    media.play().catch(() => {});
                });
            }
            els.bgLayer.appendChild(media);
        } else if (stage === 'TRAINING') {
            const d = document.createElement('div');
            d.className = 'mock-dohyo';
            els.bgLayer.appendChild(d);
        }
    }

    function renderResidents(stage, inBonus) {
        if (!els) return;
        els.residentLayer.innerHTML = '';
        if (inBonus || stage === 'CZ' || stage === 'ART') return;

        if (stage === 'TRAINING') {
            if (activeSumo) return;
            const group = document.createElement('div');
            group.className = 'dohyo-group';

            const pig = document.createElement('div');
            pig.className = 'dohyo-char pushup';
            pig.style.width = '17%'; pig.style.height = '22%';
            pig.appendChild(MediaManager.createMediaEl('hero_train') || makeFallbackBox('🐷', '腕立て豚'));

            const oya = document.createElement('div');
            oya.className = 'dohyo-char';
            oya.style.width = '17%'; oya.style.height = '39%';
            oya.appendChild(MediaManager.createMediaEl('oyakata_train') || makeFallbackBox('🏋️', '見守り親方', 'oya'));

            group.appendChild(pig);
            group.appendChild(oya);
            els.residentLayer.appendChild(group);
            return;
        }

        const stCfg = CONFIG.STAGES[stage];
        if (stCfg && stCfg.isNormal) {
            const hidePet = activeNormalEv && activeNormalEv.type === 'PET';
            if (!hidePet) {
                const pet = document.createElement('div');
                pet.className = 'resident-char walk-delay pet-slot-pos';
                pet.appendChild(MediaManager.createMediaEl('pet') || makeFallbackBox('🐶', 'チワワ', 'pet'));
                els.residentLayer.appendChild(pet);
            }
            const pig = document.createElement('div');
            pig.className = 'resident-char walk';
            pig.style.left = '27%'; pig.style.bottom = '8%';
            pig.style.width = '18%'; pig.style.height = '34%';
            pig.appendChild(MediaManager.createMediaEl('hero') || makeFallbackBox('🐷', '豚さん'));
            els.residentLayer.appendChild(pig);
        }
    }

    function buildSupplySvg(colorObj, state) {
        if (state === 'FALL') {
            return `<svg viewBox="0 0 160 156"><path d="M36 46 Q80 -2 124 46 Z" fill="${colorObj.para}" stroke="${colorObj.stroke}" stroke-width="3.5"/><line x1="46" y1="46" x2="62" y2="92" stroke="#cbd5e1" stroke-width="2.2"/><line x1="80" y1="46" x2="80" y2="92" stroke="#cbd5e1" stroke-width="2.2"/><line x1="114" y1="46" x2="98" y2="92" stroke="#cbd5e1" stroke-width="2.2"/><rect x="48" y="92" width="64" height="58" rx="8" fill="${colorObj.fill}" stroke="${colorObj.stroke}" stroke-width="4"/><line x1="48" y1="121" x2="112" y2="121" stroke="${colorObj.stroke}" stroke-width="3"/><line x1="80" y1="92" x2="80" y2="150" stroke="${colorObj.stroke}" stroke-width="3"/></svg>`;
        }
        if (state === 'OPEN') {
            return `<svg viewBox="0 0 160 112"><polygon points="62,8 118,16 112,50 56,42" fill="${colorObj.para}" stroke="${colorObj.stroke}" stroke-width="3.5"/><rect x="48" y="48" width="64" height="58" rx="8" fill="${colorObj.fill}" stroke="${colorObj.stroke}" stroke-width="4"/><rect x="54" y="54" width="52" height="14" rx="4" fill="#0f172a" opacity="0.55"/><line x1="80" y1="68" x2="80" y2="106" stroke="${colorObj.stroke}" stroke-width="3"/></svg>`;
        }
        return `<svg viewBox="0 0 160 70"><rect x="48" y="6" width="64" height="58" rx="8" fill="${colorObj.fill}" stroke="${colorObj.stroke}" stroke-width="4"/><line x1="48" y1="35" x2="112" y2="35" stroke="${colorObj.stroke}" stroke-width="3"/><line x1="80" y1="6" x2="80" y2="64" stroke="${colorObj.stroke}" stroke-width="3"/></svg>`;
    }

    function renderHintChar(kind, phase, hintFlag) {
        if (!els) return;
        const def = HINT_DEF[kind];
        const col = phase === 'HINT' ? 0 : (phase === 'WIN' ? 1 : 2);
        const suffix = phase === 'HINT' ? 'hint' : (phase === 'WIN' ? 'win' : 'fail');
        els.eventLayer.innerHTML = '';

        const wrap = document.createElement('div');
        wrap.className = `hint-char-wrap ${def.posCls}`;
        if (phase === 'HINT') {
            const b = document.createElement('div');
            b.className = 'icon-bubble';
            if (hintFlag && hintFlag !== 'NONE') b.innerHTML = MediaManager.getSymbolMarkup(hintFlag);
            else { b.classList.add('miss'); b.textContent = '？'; }
            wrap.appendChild(b);
        }

        const mediaBox = document.createElement('div');
        mediaBox.className = 'hint-char-media';
        const singleEl = def.single ? MediaManager.createMediaEl(`${def.single}_${suffix}`) : null;
        const spriteUrl = MediaManager.getSpriteUrl(def.sheet, col, 0);
        if (singleEl) mediaBox.appendChild(singleEl);
        else if (spriteUrl) { const img = document.createElement('img'); img.src = spriteUrl; img.alt = def.alt; mediaBox.appendChild(img); }
        else { const [emoji, label] = def.fb[col]; mediaBox.appendChild(makeFallbackBox(emoji, label, def.fbCls)); }

        wrap.appendChild(mediaBox);
        els.eventLayer.appendChild(wrap);
    }

    function renderSupply(colorObj, state, revealOpts = null) {
        if (!els) return;
        els.eventLayer.innerHTML = '';
        const wrap = document.createElement('div');
        wrap.className = `supply-wrap ${state === 'FALL' ? 'is-falling' : (state === 'OPEN' ? 'is-opened' : 'is-landed')}`;
        const row = state === 'FALL' ? 0 : (state === 'OPEN' ? 2 : 1);
        const spriteUrl = MediaManager.getSpriteUrl('supply_boxes', colorObj.col, row)
            || (row === 2 ? MediaManager.getSpriteUrl('supply_boxes', colorObj.col, 1) : null);

        if (spriteUrl) {
            const img = document.createElement('img');
            img.src = spriteUrl; img.alt = `補給物資(${colorObj.name})`;
            wrap.appendChild(img);
        } else {
            wrap.innerHTML = buildSupplySvg(colorObj, state);
        }

        if (state === 'OPEN' && revealOpts) {
            const pop = document.createElement('div');
            pop.className = 'supply-pop-item';
            if (revealOpts.isContradiction) pop.classList.add('is-rainbow');
            if (revealOpts.actualFlag && revealOpts.actualFlag !== 'NONE') {
                pop.innerHTML = MediaManager.getSymbolMarkup(revealOpts.actualFlag);
            } else {
                pop.classList.add('is-miss');
                pop.textContent = '💨';
            }
            wrap.appendChild(pop);
        }
        els.eventLayer.appendChild(wrap);
    }

    function appendTalkBox(posCls, speakerKey, colorCode, text) {
        if (!els) return;
        const isChan = speakerKey === 'CHAN';
        const name = isChan ? 'チャン' : 'えま';
        const meta = TALK_DATA.COLOR_META[colorCode] || TALK_DATA.COLOR_META.W;

        const box = document.createElement('div');
        box.className = `talk-box ${posCls} ${meta.cls}`;
        const av = document.createElement('div');
        av.className = 'talk-avatar';
        const indEl = MediaManager.createMediaEl(isChan ? 'chan_icon' : 'ema_icon');
        const sheetUrl = MediaManager.getSpriteUrl('talk_icons', isChan ? 0 : 1, 0);
        if (indEl) av.appendChild(indEl);
        else if (sheetUrl) { const img = document.createElement('img'); img.src = sheetUrl; img.alt = name; av.appendChild(img); }
        else av.textContent = isChan ? '😎' : '👩';

        const body = document.createElement('div');
        body.className = 'flex-1 min-w-0';
        body.innerHTML = `<div class="text-[9px] font-black opacity-85">${name}</div><div class="text-[11px] font-black leading-snug break-words">${text}</div>`;

        box.appendChild(av);
        box.appendChild(body);
        els.eventLayer.appendChild(box);
    }

    function clearNormalEvent() {
        clearSupplyTimer();
        activeNormalEv = null;
        if (els) els.eventLayer.innerHTML = '';
    }

    function clearSumo() {
        activeSumo = null;
        if (els) els.eventLayer.innerHTML = '';
    }

    function renderSumo(kind) {
        if (!els) return;
        clearSupplyTimer();
        activeNormalEv = null;
        activeSumo = kind;
        els.residentLayer.innerHTML = '';
        els.eventLayer.innerHTML = '';

        const slotMap = { START: 'sumo_start', CONTINUE: 'sumo_continue', FAIL: 'sumo_fail', SUCCESS: 'sumo_success' };
        const labelMap = { START: '🤼 ぶつかり開始', CONTINUE: '🔥 継続押し合い', FAIL: '💨 失敗…', SUCCESS: '🏆 達成!!' };
        const slotId = slotMap[kind] || 'sumo_start';
        const media = MediaManager.get(slotId);
        const el = MediaManager.createMediaEl(slotId, { loop: kind === 'START' || kind === 'CONTINUE' });

        if (media && media.isVideo) {
            const full = document.createElement('div');
            full.className = 'sumo-full';
            full.appendChild(el);
            els.eventLayer.appendChild(full);
        } else {
            const wrap = document.createElement('div');
            wrap.className = 'sumo-stage-wrap';
            const box = document.createElement('div');
            box.className = `sumo-dohyo-box is-${kind.toLowerCase()}`;
            box.appendChild(el || makeFallbackBox('🤼', labelMap[kind] || 'ぶつかり', 'sumo-fb'));
            wrap.appendChild(box);
            els.eventLayer.appendChild(wrap);
        }
        if (kind === 'SUCCESS') AudioEngine.play('sumoWin');
        else if (kind === 'FAIL') AudioEngine.play('fail');
        else AudioEngine.play('sumoHit');
    }

    function rollNormalEvent(stage, flag, forcedEv = null) {
        if (forcedEv) return forcedEv;
        const stCfg = CONFIG.STAGES[stage];
        if (!stCfg || !stCfg.isNormal) return null;

        const isBonus = flag === 'BIG' || flag === 'SBIG' || flag === 'REG' || flag === 'REACH';
        const isRare = flag === 'WATERMELON' || flag === 'CHERRY' || flag === 'CHANCE';

        const r = Math.random();
        if (isBonus) {
            if (r < 0.35) return { type: 'TALK', c1: Math.random() < 0.4 ? 'R' : 'W', c2: 'N' };
            if (r < 0.65) return { type: 'SUPPLY', supplyCol: 4 };
            return { type: 'OYAKATA', hintFlag: 'WATERMELON' };
        }
        if (isRare) {
            if (r < 0.45) return { type: 'OYAKATA', hintFlag: flag };
            if (r < 0.58) {
                const colObj = CONFIG.SUPPLY_COLORS.find(c => c.flag === flag) || CONFIG.SUPPLY_COLORS[3];
                return { type: 'SUPPLY', supplyCol: colObj.col };
            }
            if (r < 0.80) return { type: 'TALK', c1: Math.random() < 0.5 ? 'W' : 'R', c2: 'R' };
            return { type: 'PET', hintFlag: flag };
        }
        if (flag === 'BELL' || flag === 'REPLAY') {
            if (r < 0.24) return { type: 'PET', hintFlag: flag };
            if (r < 0.42) {
                const colObj = CONFIG.SUPPLY_COLORS.find(c => c.flag === flag);
                if (colObj) return { type: 'SUPPLY', supplyCol: colObj.col };
            }
            if (r < 0.54) return { type: 'TALK', c1: 'W', c2: 'W' };
            return null;
        }
        if (r < 0.08) return { type: 'SUPPLY', supplyCol: 0 };
        if (r < 0.16) return { type: 'TALK', c1: 'W', c2: 'W' };
        return null;
    }

    function onNormalSpinStart(stage, flag, forcedEv = null) {
        clearNormalEvent();
        const ev = rollNormalEvent(stage, flag, forcedEv);
        if (!ev) { renderResidents(stage, null); return null; }

        if (ev.type === 'PET') {
            activeNormalEv = { type: 'PET', flag, hintFlag: ev.hintFlag || 'BELL' };
            renderResidents(stage, null);
            renderHintChar('PET', 'HINT', activeNormalEv.hintFlag);
            AudioEngine.play('bark');
            return '🐶 チワワ子役示唆!!';
        }
        if (ev.type === 'OYAKATA') {
            activeNormalEv = { type: 'OYAKATA', flag, hintFlag: ev.hintFlag || 'WATERMELON' };
            renderResidents(stage, null);
            renderHintChar('OYAKATA', 'HINT', activeNormalEv.hintFlag);
            return '🏋️ 白花田親方登場!!';
        }
        if (ev.type === 'SUPPLY') {
            const colorObj = CONFIG.SUPPLY_COLORS[ev.supplyCol != null ? ev.supplyCol : 0];
            activeNormalEv = { type: 'SUPPLY', flag, colorObj, opened: false };
            renderResidents(stage, null);
            renderSupply(colorObj, 'FALL');
            AudioEngine.play('drop');
            supplyTimer = setTimeout(() => {
                supplyTimer = null;
                if (activeNormalEv && activeNormalEv.type === 'SUPPLY' && !activeNormalEv.opened) {
                    renderSupply(colorObj, 'CLOSED');
                    AudioEngine.play('land');
                }
            }, 520);
            return `📦 補給物資（${colorObj.name}箱）落下!!`;
        }
        if (ev.type === 'TALK') {
            const c1 = ev.c1 || 'W', c2 = ev.c2 || 'W';
            const isReverse = Math.random() < 0.5;
            const bank = TALK_DATA.SCRIPTS[isReverse ? 'REVERSE' : 'NORMAL'][c1];
            const item = bank[Math.floor(Math.random() * bank.length)];
            const firstSp = isReverse ? 'EMA' : 'CHAN';
            const secondSp = isReverse ? 'CHAN' : 'EMA';
            const replyOnStop2 = (c1 === 'W' && c2 === 'W') || (c1 === 'R' && c2 === 'R');
            activeNormalEv = {
                type: 'TALK', c1, c2, firstSp, secondSp,
                replyText: item.replies[c2] || item.replies.N || item.replies.R || item.replies.W,
                replyOnStop2, replied: false
            };
            renderResidents(stage, null);
            appendTalkBox('top', firstSp, c1, item.first);
            if (c1 === 'N') AudioEngine.play('rainbow');
            else if (c1 === 'R') AudioEngine.play('talkRed');
            else AudioEngine.play('talk');
            return '💬 チャン＆えま会話予告!!';
        }
        return null;
    }

    function onNormalStop2() {
        if (!activeNormalEv || activeNormalEv.type !== 'TALK') return;
        if (activeNormalEv.replyOnStop2 && !activeNormalEv.replied) {
            activeNormalEv.replied = true;
            appendTalkBox('bottom', activeNormalEv.secondSp, activeNormalEv.c2, activeNormalEv.replyText);
            AudioEngine.play(activeNormalEv.c2 === 'R' ? 'talkRed' : 'talk');
        }
    }

    function onNormalSpinEnd(actualFlag) {
        clearSupplyTimer();
        if (!activeNormalEv) return;
        const ev = activeNormalEv;

        if (ev.type === 'PET') {
            const win = actualFlag !== 'NONE' && (actualFlag === ev.hintFlag || actualFlag === 'BIG' || actualFlag === 'SBIG' || actualFlag === 'REG');
            renderHintChar('PET', win ? 'WIN' : 'FAIL', ev.hintFlag);
            if (!win) AudioEngine.play('fail');
        } else if (ev.type === 'OYAKATA') {
            const win = actualFlag !== 'NONE';
            renderHintChar('OYAKATA', win ? 'WIN' : 'FAIL', ev.hintFlag);
            if (win) AudioEngine.play('sumoWin'); else AudioEngine.play('fail');
        } else if (ev.type === 'SUPPLY') {
            ev.opened = true;
            const exp = ev.colorObj.flag;
            const isContradiction = (exp !== 'NONE' && actualFlag !== exp) || (exp === 'NONE' && (actualFlag === 'BIG' || actualFlag === 'SBIG' || actualFlag === 'REG'));
            renderSupply(ev.colorObj, 'OPEN', { actualFlag, isContradiction });
            if (isContradiction) AudioEngine.play('rainbow');
            else AudioEngine.play(actualFlag === 'NONE' ? 'fail' : 'crateOpen');
        } else if (ev.type === 'TALK' && !ev.replied) {
            ev.replied = true;
            appendTalkBox('bottom', ev.secondSp, ev.c2, ev.replyText);
            if (ev.c2 === 'N') AudioEngine.play('rainbow');
            else if (ev.c2 === 'R') AudioEngine.play('talkRed');
            else AudioEngine.play('talk');
        }
    }

    function showR6Thumb() {
        if (!els) return;
        els.thumbLayer.innerHTML = '';
        const media = MediaManager.createMediaEl('thumb_r6', { loop: true });
        if (media) els.thumbLayer.appendChild(media);
        else els.thumbLayer.innerHTML = `<div class="r6-thumb-mock"><div class="text-[10px] font-black tracking-widest text-yellow-200">SPECIAL ZONE</div><div class="text-2xl font-black text-white drop-shadow mt-0.5">✨ R6ゾーン ✨</div><div class="mt-1 px-3 py-0.5 rounded-full bg-black/60 border border-yellow-300 text-[10px] font-black text-yellow-200">覚醒アリサゾーン 確定!!</div></div>`;
        els.thumbLayer.classList.remove('hidden', 'is-active');
        void els.thumbLayer.offsetWidth;
        els.thumbLayer.classList.add('is-active');
    }

    function hideR6Thumb() {
        if (!els) return;
        els.thumbLayer.classList.add('hidden');
        els.thumbLayer.classList.remove('is-active');
        els.thumbLayer.innerHTML = '';
    }

    function showExclCutin(sym) {
        if (!els) return;
        const isWm = sym === 'WATERMELON';
        const media = MediaManager.createMediaEl(isWm ? 'cutin_excl2' : 'cutin_excl1', { loop: true });
        els.bonusEventLayer.innerHTML = '';
        const w = document.createElement('div');
        w.className = 'excl-cutin';
        if (media) w.appendChild(media);
        else w.innerHTML = `<div class="excl-mock ${isWm ? 'two' : 'one'}">${isWm ? '!!' : '!'}</div>`;
        els.bonusEventLayer.appendChild(w);
        AudioEngine.play(isWm ? 'excl2' : 'excl1');
    }

    function clearBonusEvent() {
        if (els) els.bonusEventLayer.innerHTML = '';
    }

    function clearMovie() {
        clearMovieTimers();
        if (!els) return;
        els.movieLayer.querySelectorAll('video').forEach(v => { v.pause(); v.muted = true; });
        els.movieLayer.classList.add('hidden');
        els.movieLayer.innerHTML = '';
    }

    function playBonusMovie({ slotId, bonusCfg, kind, lockMs, onStatus, onReady }) {
        if (!els) return;
        clearMovie();
        stopBgVideo();
        els.movieLayer.classList.remove('hidden');

        const lockSec = Math.ceil(lockMs / 1000);
        const beginLock = () => {
            if (typeof onStatus === 'function') onStatus(`⏸️ ${bonusCfg.short} 静止中… レバー解放まであと ${lockSec}秒`);
            const t0 = performance.now();
            const iv = setInterval(() => {
                const rem = Math.max(0, Math.ceil((lockMs - (performance.now() - t0)) / 1000));
                if (rem > 0 && typeof onStatus === 'function') onStatus(`⏸️ ${bonusCfg.short} 静止中… レバー解放まであと ${rem}秒`);
            }, 150);
            movieTimers.push(iv);
            movieTimers.push(setTimeout(() => {
                clearInterval(iv);
                if (typeof onReady === 'function') onReady();
            }, lockMs));
        };

        const item = MediaManager.get(slotId);
        if (item && item.isVideo) {
            const v = document.createElement('video');
            v.src = item.url;
            v.muted = AudioEngine.isMuted();
            v.volume = AudioEngine.getMovieVol();
            v.dataset.withAudio = '1';
            v.dataset.audioRole = 'movie';
            v.playsInline = true; v.preload = 'auto'; v.autoplay = true; v.loop = false;
            v.addEventListener('ended', () => { v.pause(); beginLock(); }, { once: true });
            els.movieLayer.appendChild(v);
            v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
            if (typeof onStatus === 'function') onStatus(`🎬 ${bonusCfg.short} 動画再生中…（終了後1秒ロック）`);
        } else if (item && !item.isVideo) {
            const img = document.createElement('img');
            img.src = item.url; img.alt = bonusCfg.short;
            els.movieLayer.appendChild(img);
            AudioEngine.play(kind === 'END' ? 'bonusEnd' : (bonusCfg.type === 'PBIG' ? 'pbigGet' : 'bonusGet'));
            beginLock();
        } else {
            els.movieLayer.innerHTML = kind === 'END'
                ? `<div class="movie-mock ${bonusCfg.mockCls}"><div class="text-[11px] font-black text-amber-200 mb-1">🎊 ${bonusCfg.short} COMPLETE!! 🎊</div><div class="end-get-text">${bonusCfg.maxPayout}枚GET!!</div></div>`
                : `<div class="movie-mock ${bonusCfg.mockCls}"><div class="text-[10px] font-black tracking-widest text-yellow-200">${bonusCfg.name}</div><div class="text-3xl font-black text-white mt-1 drop-shadow">ボーナス!!</div><div class="mt-2 px-3 py-0.5 rounded-full bg-black/70 border border-yellow-300 text-xs font-black text-yellow-200">規定 ${bonusCfg.maxPayout}枚</div></div>`;
            AudioEngine.play(kind === 'END' ? 'bonusEnd' : (bonusCfg.type === 'PBIG' ? 'pbigGet' : 'bonusGet'));
            if (typeof onStatus === 'function') onStatus(`🎬 ${bonusCfg.short} 演出再生中…`);
            movieTimers.push(setTimeout(beginLock, 1200));
        }
    }

    function playCzIntro(onDone) {
        if (!els) { if (typeof onDone === 'function') onDone(); return; }
        const item = MediaManager.get('intro_cz');
        if (!item || !item.isVideo) {
            if (typeof onDone === 'function') onDone();
            return;
        }
        clearMovie();
        stopBgVideo();
        els.movieLayer.classList.remove('hidden');

        const v = document.createElement('video');
        v.src = item.url;
        v.muted = AudioEngine.isMuted();
        v.volume = AudioEngine.getMovieVol();
        v.dataset.withAudio = '1';
        v.dataset.audioRole = 'movie';
        v.playsInline = true; v.preload = 'auto'; v.autoplay = true; v.loop = false;
        const finish = () => {
            clearMovie(); // ← 手前の intro_cz を消すだけ（裏の bg_cz がそのまま見える！）
            if (typeof onDone === 'function') onDone();
        };
        v.addEventListener('ended', finish, { once: true });
        els.movieLayer.appendChild(v);
        v.play().catch(() => { v.muted = true; v.play().catch(finish); });
    }

    function triggerReelFlash(el, type) {
        clearTimeout(flashTimer);
        el.className = '';
        el.innerHTML = '';
        void el.offsetWidth;
        el.className = type === 'REACH' ? 'type-reach' : 'type-chance';
        flashTimer = setTimeout(() => { el.className = 'hidden'; el.innerHTML = ''; }, type === 'REACH' ? 1200 : 950);
    }

    function clearReelFlash(el) {
        clearTimeout(flashTimer);
        el.className = 'hidden'; el.innerHTML = '';
    }

    function showArtAddPopup(lcd, addG) {
        const p = document.createElement('div');
        p.className = 'art-add-popup';
        p.textContent = `+${addG}G!!`;
        lcd.appendChild(p);
        setTimeout(() => p.remove(), 1300);
    }

    function showArtAimBanner(el, bType) {
        const cfg = CONFIG.BONUSES[bType] || CONFIG.BONUSES.BIG;
        el.className = '';
        el.innerHTML = `<div class="art-aim-banner"><div class="text-xl font-black text-yellow-200 drop-shadow">🔥 7を狙え!! 🔥</div><div class="text-[10px] font-black text-white mt-0.5">${cfg.name} 確定!!（ART残G温存）</div></div>`;
    }

    function clearNotice(el) {
        el.className = 'hidden'; el.innerHTML = '';
    }

    function clearPbigPremier(el) {
        clearTimeout(premierTimer);
        if (!el) return;
        el.querySelectorAll('video').forEach(v => { v.pause(); v.muted = true; });
        el.className = 'hidden';
        el.innerHTML = '';
    }

    // 青7プレミア演出：動画の最後で自動停止してそのまま画面キープし、青7を止めさせる
    function triggerPbigPremier(el, onReadyToStop) {
        clearTimeout(premierTimer);
        el.className = '';
        el.innerHTML = '';
        AudioEngine.play('puchun');

        const introItem = MediaManager.get('intro_bonus_pbig');
        const unlockReels = () => {
            if (typeof onReadyToStop === 'function') onReadyToStop();
        };

        premierTimer = setTimeout(() => {
            if (introItem && introItem.isVideo) {
                const v = document.createElement('video');
                v.src = introItem.url;
                v.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;';
                v.muted = AudioEngine.isMuted();
                v.volume = AudioEngine.getMovieVol();
                v.dataset.withAudio = '1';
                v.dataset.audioRole = 'movie';
                v.playsInline = true; v.preload = 'auto'; v.autoplay = true; v.loop = false;
                v.addEventListener('ended', () => {
                    v.pause(); // 最終フレーム静止のままキープ！
                    unlockReels();
                }, { once: true });
                el.appendChild(v);
                v.play().catch(() => { v.muted = true; v.play().catch(() => unlockReels()); });
            } else if (introItem && !introItem.isVideo) {
                const img = document.createElement('img');
                img.src = introItem.url;
                img.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;';
                el.appendChild(img);
                AudioEngine.play('pbig');
                premierTimer = setTimeout(unlockReels, 1200);
            } else {
                el.className = 'phase-reveal';
                el.innerHTML = `<div class="text-xl font-black text-yellow-200 drop-shadow">⚡ 任侠BONUS 確定!! ⚡</div><div class="mt-1 px-3 py-0.5 rounded-full bg-slate-950/80 border border-yellow-300 text-[10px] font-black text-sky-200">🔵 青7を狙え!!（893枚＋ART確定）</div>`;
                AudioEngine.play('pbig');
                premierTimer = setTimeout(unlockReels, 1000);
            }
        }, 580);
    }

    return {
        bindDOM, syncVideoVolume, renderBackground, renderResidents,
        clearNormalEvent, clearSumo, renderSumo,
        onNormalSpinStart, onNormalStop2, onNormalSpinEnd,
        showR6Thumb, hideR6Thumb, showExclCutin, clearBonusEvent,
        playBonusMovie, playCzIntro, clearMovie,
        triggerReelFlash, clearReelFlash, showArtAddPopup, showArtAimBanner, clearNotice,
        triggerPbigPremier, clearPbigPremier
    };
})();