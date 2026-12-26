'use strict';

window.YSlot = window.YSlot || {};

window.YSlot.UI = (() => {
    const CONFIG = window.YSlot.CONFIG;
    const AudioEngine = window.YSlot.AudioEngine;
    const MediaManager = window.YSlot.MediaManager;
    const SlotEngine = window.YSlot.SlotEngine;
    const DoorController = window.YSlot.DoorController;
    const EventController = window.YSlot.EventController;
    const SelfTest = window.YSlot.SelfTest;

    const $ = (id) => document.getElementById(id);
    const els = {};

    let symbolHeight = 32;
    let autoPlay = false;
    let lastTimestamp = 0;
    let toastTimer = null;
    let autoDoorTimer = null;

    let waitMs = CONFIG.TIMING.WAIT_MS_DEFAULT;
    let lastSpinStartMs = 0;
    let isWaitPending = false;
    let waitTimer = null;
    let waitTick = null;
    let stopsLocked = false;
    let stopLockTimer = null;
    let moviePhase = 'NONE';
    let pendingForcedNormalEv = null;
    let pendingForcedBonusEv = null;
    let pendingForcedSumo = false;

    function showToast(msg) {
        els.toast.textContent = msg;
        els.toast.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2200);
    }

    function lockStops(ms) {
        clearTimeout(stopLockTimer);
        stopsLocked = true;
        refreshStopButtons();
        stopLockTimer = setTimeout(() => {
            stopsLocked = false;
            refreshStopButtons();
        }, ms);
    }

    function refreshStopButtons() {
        const st = SlotEngine.state;
        const canStop = st.isSpinning && !stopsLocked && !st.pbigFreeze && !DoorController.isBlockingSpin() && moviePhase === 'NONE';
        els.stopBtns.forEach((b, i) => {
            const reel = st.reels[i];
            const enable = canStop && reel.spinning && !reel.stopping;
            b.disabled = !enable;
            b.classList.toggle('active-glow', enable);
        });
    }

    function renderNaviUI() {
        const navi = SlotEngine.state.activeNavi;
        if (!navi) {
            els.lcdNavi.classList.add('hidden');
            els.lcdNavi.innerHTML = '';
            els.stopBtns.forEach(b => { b.removeAttribute('data-navi'); b.classList.remove('navi-next'); });
            return;
        }
        els.lcdNavi.classList.remove('hidden');
        els.lcdNavi.innerHTML = '';
        const next = (!navi.missed && navi.step < 3) ? navi.order[navi.step] : -1;
        [0, 1, 2].forEach(r => {
            const num = navi.order.indexOf(r) + 1;
            const done = navi.pressed[r];
            const isNext = r === next;
            if (!done && !navi.missed) els.stopBtns[r].setAttribute('data-navi', String(num));
            else els.stopBtns[r].removeAttribute('data-navi');
            els.stopBtns[r].classList.toggle('navi-next', isNext);

            const cls = navi.missed ? (done ? 'navi-done' : 'navi-miss') : (done ? 'navi-done' : (isNext ? 'navi-current' : 'navi-wait'));
            const slot = document.createElement('div');
            slot.className = `navi-slot ${cls}`;
            const pad = document.createElement('div');
            pad.className = 'navi-pad';
            const imgEl = MediaManager.createMediaEl(`navi_${num}`, { className: 'navi-img' });
            if (imgEl) pad.appendChild(imgEl);
            else { const b = document.createElement('div'); b.className = 'navi-badge'; b.textContent = String(num); pad.appendChild(b); }
            slot.appendChild(pad);
            els.lcdNavi.appendChild(slot);
        });
    }

    function updateHUD() {
        const st = SlotEngine.state;
        const cfg = CONFIG.STAGES[st.stage] || CONFIG.STAGES.SUBURBS;
        els.dispBig.textContent = st.bigCount;
        els.dispReg.textContent = st.regCount;
        els.dispGames.textContent = st.games;
        els.dispMedals.textContent = st.medals;
        els.dispPayout.textContent = st.lastPayout;
        els.ledCr.textContent = `CR ${String(Math.min(999, st.medals)).padStart(3, '0')}`;
        els.ledPay.textContent = `PAY ${String(st.lastPayout).padStart(2, '0')}`;
        els.stageLamp.className = `text-[10px] font-black shrink-0 ${cfg.cls}`;

        if (moviePhase !== 'NONE') {
            els.lcdHud.innerHTML = '';
        } else if (st.inBonus) {
            const b = CONFIG.BONUSES[st.inBonus.type];
            els.stageLamp.textContent = `🔥 ${b.short} GET ${st.inBonus.totalPayout}`;
            els.lcdHud.innerHTML = `<div class="counter-box bonus" style="border-color:${b.border}"><div class="text-[9px] font-black" style="color:${b.text}">${b.short}</div><div class="seg-val text-base font-black text-yellow-200 leading-tight">GET ${st.inBonus.totalPayout}</div></div>`;
        } else if (st.stage === 'ART') {
            els.stageLamp.textContent = `👑 HAMER RUSH（残${st.artRemainG}G）`;
            els.lcdHud.innerHTML = `<div class="counter-box"><div class="text-[9px] font-black text-amber-300 tracking-wider">HAMER RUSH</div><div class="seg-val text-2xl font-black text-yellow-200 leading-none">${st.artRemainG}<span class="text-xs ml-0.5">G</span></div>${st.artTotalAddG > 0 ? `<div class="text-[9px] font-black text-emerald-300">上乗せ計 +${st.artTotalAddG}G</div>` : ''}</div>`;
        } else if (st.stage === 'CZ') {
            const rem = Math.max(0, CONFIG.STAGES.CZ.guaranteeGames - st.stageGames);
            els.stageLamp.textContent = rem > 0 ? `✨ 覚醒アリサ（保証${rem}G）` : '✨ 覚醒アリサ（転落抽選中）';
            els.lcdHud.innerHTML = '';
        } else if (st.stage === 'TRAINING') {
            els.stageLamp.textContent = `🔥 稽古ステージ（残${Math.max(0, CONFIG.STAGES.TRAINING.maxGames - st.stageGames)}G）`;
            els.lcdHud.innerHTML = '';
        } else {
            els.stageLamp.textContent = cfg.label;
            els.lcdHud.innerHTML = '';
        }

        els.btnPush.classList.toggle('push-ready', DoorController.isWaitingPush());
        if (els.bonusLamp) els.bonusLamp.classList.toggle('is-lit', Boolean(st.carriedBonus) && !st.pbigFreeze);
        els.btnLever.classList.toggle('lever-ready', DoorController.isWaitingLever() || moviePhase === 'GET_READY' || moviePhase === 'END_READY');
        renderNaviUI();
        refreshStopButtons();
    }

    function refreshStageVisuals() {
        const st = SlotEngine.state;
        EventController.renderBackground(st.stage, st.inBonus);
        EventController.renderResidents(st.stage, st.inBonus);
    }

    function renderReelStrips() {
        for (let r = 0; r < 3; r++) {
            els.reelStrips[r].innerHTML = [...CONFIG.REEL_STRIPS[r], ...CONFIG.REEL_STRIPS[r]]
                .map(s => `<div class="reel-cell">${MediaManager.getSymbolMarkup(s)}</div>`).join('');
        }
        syncReelCellHeights();
    }

    function runDoorStageChange(plan) {
        clearTimeout(autoDoorTimer);
        const isCzOpenStart = Boolean(plan.willSwitch && plan.targetStage === 'CZ');
        DoorController.transition({
            mode: plan.mode === 'PUSH' ? 'PUSH' : 'LEVER',
            willSwitch: plan.willSwitch,
            onMidpoint: () => {
                EventController.clearNormalEvent();
                EventController.clearSumo();
                if (plan.targetStage === 'ART') SlotEngine.setStage('ART', { artGames: plan.artGames, keepTotalAdd: true });
                else if (plan.targetStage) SlotEngine.setStage(plan.targetStage);
                if (!isCzOpenStart) refreshStageVisuals();
                updateHUD();
            },
            onWaitAction: (job) => {
                if (job.mode === 'PUSH') {
                    els.statusMsg.textContent = '🚪 シャッター閉鎖!! PUSH（Enter / タップ）で開放!!';
                    if (autoPlay) autoDoorTimer = setTimeout(() => { if (DoorController.isWaitingPush()) DoorController.handlePush(); }, 650);
                } else {
                    els.statusMsg.textContent = '🚪 シャッター閉鎖！次ゲームのレバーONで開放';
                }
                updateHUD();
            },
            onOpening: () => {
                els.statusMsg.textContent = plan.reason;
                showToast(plan.reason);
                if (isCzOpenStart) {
                    refreshStageVisuals(); // ← PUSHで扉が開く瞬間に bg_cz.mp4 を0秒から再生開始！
                    updateHUD();
                }
            },
            onDone: () => updateHUD()
        });
    }

    function runBonus514Door() {
        DoorController.transition({
            mode: 'PUSH_514',
            willSwitch: true,
            onWaitAction: () => {
                els.statusMsg.textContent = '🟡 514丸PUSH出現!! 中央の丸ボタン（またはPUSH / Enter）を押せ!!';
                updateHUD();
                if (autoPlay) autoDoorTimer = setTimeout(() => { if (DoorController.isWaitingPush()) DoorController.handlePush(); }, 600);
            },
            onOpening: () => {
                const won = SlotEngine.resolveBonus514Door();
                if (won) {
                    EventController.showR6Thumb();
                    els.statusMsg.textContent = '✨ 扉開放 → R6ゾーン サムネイル出現!!（以降514扉なし）';
                    showToast('✨ R6ゾーン 突入確定!!');
                } else {
                    EventController.hideR6Thumb();
                    els.statusMsg.textContent = '💨 扉開放 → ハズレ（第3停止まで消化）';
                }
                return won;
            },
            onDone: () => {
                lockStops(CONFIG.TIMING.STOP_INTERVAL_MS);
                updateHUD();
            }
        });
    }

    function runArt514Door(plan) {
        DoorController.transition({
            mode: 'PUSH_514',
            willSwitch: true,
            onWaitAction: () => {
                els.statusMsg.textContent = '🟡 ART上乗せチャンス!! 514丸PUSHを押せ!!';
                updateHUD();
                if (autoPlay) autoDoorTimer = setTimeout(() => { if (DoorController.isWaitingPush()) DoorController.handlePush(); }, 600);
            },
            onOpening: () => {
                if (plan.addG > 0) {
                    SlotEngine.addArtGames(plan.addG);
                    AudioEngine.play('addG');
                    EventController.showArtAddPopup(els.lcdArea, plan.addG);
                    els.statusMsg.textContent = `🔥 HAMER RUSH 上乗せ +${plan.addG}G!!`;
                    showToast(`🔥 ART上乗せ +${plan.addG}G!!`);
                    updateHUD();
                    return true;
                }
                els.statusMsg.textContent = '💨 扉開放 → 上乗せならず…';
                return false;
            },
            onDone: () => updateHUD()
        });
    }

    function startBonusGetMovie(bonusCfg) {
        moviePhase = 'GET_LOCK';
        EventController.clearPbigPremier(els.lcdPremier);
        els.reelsArea.classList.remove('pbig-blackout');
        EventController.clearNormalEvent();
        EventController.clearSumo();
        EventController.clearNotice(els.lcdNotice);
        EventController.hideR6Thumb();
        updateHUD();
        EventController.playBonusMovie({
            slotId: bonusCfg.getSlot,
            bonusCfg,
            kind: 'GET',
            lockMs: CONFIG.BONUS_FLOW.GET_LOCK_MS,
            onStatus: (msg) => { els.statusMsg.textContent = msg; },
            onReady: () => {
                moviePhase = 'GET_READY';
                els.statusMsg.textContent = `🕹️ レバーON可能!! レバーON（Space）で ${bonusCfg.short} 消化開始!!`;
                updateHUD();
            }
        });
    }

    function startBonusEndMovie(compRes) {
        const bonusCfg = CONFIG.BONUSES[compRes.type] || CONFIG.BONUSES.BIG;
        moviePhase = 'END_LOCK';
        EventController.clearBonusEvent();
        EventController.hideR6Thumb();
        updateHUD();
        EventController.playBonusMovie({
            slotId: bonusCfg.endSlot,
            bonusCfg,
            kind: 'END',
            lockMs: CONFIG.BONUS_FLOW.END_LOCK_MS,
            onStatus: (msg) => { els.statusMsg.textContent = msg; },
            onReady: () => {
                moviePhase = 'END_READY';
                const nextName = compRes.nextStage === 'ART'
                    ? `👑 HAMER RUSH（ART ${compRes.resumeArtG}G）`
                    : (compRes.nextStage === 'CZ' ? '✨ R6ゾーン（覚醒アリサ）' : '🌲 通常ステージ');
                els.statusMsg.textContent = `🕹️ レバーON可能!! レバーONで ${nextName} へ移行`;
                updateHUD();
            }
        });
    }

    function executeSpinNow() {
        const st = SlotEngine.state;
        EventController.clearReelFlash(els.flashOverlay);
        EventController.clearBonusEvent();
        EventController.hideR6Thumb();
        if (!st.inBonus && !(st.stage === 'ART' && st.carriedBonus)) EventController.clearNotice(els.lcdNotice);

        const forcedBonusEv = pendingForcedBonusEv; pendingForcedBonusEv = null;
        const forcedNormalEv = pendingForcedNormalEv; pendingForcedNormalEv = null;
        const forcedSumo = pendingForcedSumo; pendingForcedSumo = false;

        const res = SlotEngine.startSpin({ forceBonusEvent: forcedBonusEv, forceSumo: forcedSumo });
        if (!res.ok) return;
        lastSpinStartMs = performance.now();

        els.forceBadge.textContent = '予約なし';
        if ($('forceBtnBar')) $('forceBtnBar').querySelectorAll('button').forEach(b => b.classList.remove('ring-2', 'ring-white'));

        if (res.pbigPremierTriggered) {
            st.pbigFreeze = true;
            els.reelsArea.classList.add('pbig-blackout');
            els.statusMsg.textContent = '⚡ ブラックアウト!! 任侠BONUS プレミア発生!!';
            updateHUD();
            EventController.triggerPbigPremier(els.lcdPremier, () => {
                st.pbigFreeze = false;
                els.statusMsg.textContent = '🔵 青7を狙え!!（このままの画面で青7を止めろ！）';
                lockStops(CONFIG.TIMING.ACCEL_LOCK_MS);
                updateHUD();
            });
            return;
        }

        AudioEngine.play('lever');

        if (st.inBonus) {
            const bCfg = CONFIG.BONUSES[st.inBonus.type] || CONFIG.BONUSES.BIG;
            if (res.bonusEvent === 'DOOR_514') {
                runBonus514Door();
            } else if (res.bonusEvent === 'EXCL1') {
                EventController.showExclCutin('CHERRY');
                els.statusMsg.textContent = '❗ 「！」カットイン!!（チェリーを狙え）';
                lockStops(CONFIG.TIMING.ACCEL_LOCK_MS);
            } else if (res.bonusEvent === 'EXCL2') {
                EventController.showExclCutin('WATERMELON');
                els.statusMsg.textContent = '‼️ 「！！」カットイン!!（スイカを狙え）';
                lockStops(CONFIG.TIMING.ACCEL_LOCK_MS);
            } else if (res.bonusEvent === 'NAVI' && res.navi) {
                const voiced = bCfg.voicePreset ? AudioEngine.playNaviVoice(CONFIG.REEL_VOICE_KEYS[res.navi.order[0]], bCfg.voicePreset) : false;
                if (!voiced) AudioEngine.play('navi');
                els.statusMsg.textContent = `🔔 押し順ナビ（1→2→3）通りに停止せよ！`;
                lockStops(CONFIG.TIMING.ACCEL_LOCK_MS);
            } else {
                const pre = st.inBonus.doorPrecursorG > 0 ? ` [前兆中：あと${st.inBonus.doorPrecursorG}G]` : '';
                els.statusMsg.textContent = `🎰 ${bCfg.short} 消化中…${pre}`;
                lockStops(CONFIG.TIMING.ACCEL_LOCK_MS);
            }
            updateHUD();
            return;
        }

        if (res.navi) AudioEngine.play('navi');
        if (res.artBonusAim && res.carriedBonus) {
            EventController.showArtAimBanner(els.lcdNotice, res.carriedBonus);
            AudioEngine.play('bonus');
            els.statusMsg.textContent = `🔥 ART中ボーナス確定!! ${CONFIG.BONUSES[res.carriedBonus].name}を狙え!!`;
        } else if (res.carriedBonus) {
            els.statusMsg.textContent = `🔥 ${CONFIG.BONUSES[res.carriedBonus].name} 成立中！7を狙え！`;
        } else if (res.navi) {
            els.statusMsg.textContent = '🔔 押し順ナビ（1→2→3）通りに停止せよ！';
        } else if (st.stage === 'ART' && res.flag === 'CHERRY') {
            EventController.showExclCutin('CHERRY');
            els.statusMsg.textContent = '❗ 「！」カットイン!!（ART中チェリーを狙え！）';
        } else if (st.stage === 'ART' && (res.flag === 'WATERMELON' || res.flag === 'CHANCE')) {
            EventController.showExclCutin('WATERMELON');
            els.statusMsg.textContent = '‼️ 「！！」カットイン!!（ART中スイカを狙え！）';
        } else if (st.stage === 'CZ' && res.flag === 'CHERRY') {
            EventController.showExclCutin('CHERRY');
            els.statusMsg.textContent = '❗ 「！」カットイン!!（CZ中チェリーを狙え！）';
        } else if (st.stage === 'CZ' && res.flag === 'WATERMELON') {
            EventController.showExclCutin('WATERMELON');
            els.statusMsg.textContent = '‼️ 「！！」カットイン!!（CZ中スイカを狙え！）';
        } else if (st.stage === 'TRAINING') {
            if (res.sumoStart) {
                EventController.renderSumo('START');
                els.statusMsg.textContent = '🤼 ぶつかり稽古 開始!!（第3停止で判定!!）';
            } else {
                EventController.clearSumo();
                EventController.renderResidents(st.stage, null); // 失敗後は常駐（腕立て豚＆親方）に戻る
                els.statusMsg.textContent = '🔥 稽古ステージ消化中…（レア役でぶつかり稽古！）';
            }
        } else {
            const evMsg = EventController.onNormalSpinStart(st.stage, res.flag, forcedNormalEv);
            els.statusMsg.textContent = evMsg || 'リール回転中…（Z / X / C で停止）';
        }

        lockStops(CONFIG.TIMING.ACCEL_LOCK_MS);
        updateHUD();
    }

    function onLever() {
        const st = SlotEngine.state;
        if (isWaitPending || DoorController.isBlockingSpin() || st.isSpinning || st.pbigFreeze) return;
        if (moviePhase === 'GET_LOCK' || moviePhase === 'END_LOCK' || moviePhase === 'CZ_INTRO') return;

        if (moviePhase === 'GET_READY') {
            moviePhase = 'NONE';
            EventController.clearMovie();
            refreshStageVisuals();
            executeSpinNow();
            return;
        }

        if (moviePhase === 'END_READY') {
            moviePhase = 'NONE';
            EventController.clearMovie();
            const isCzNext = SlotEngine.state.bonusResult && SlotEngine.state.bonusResult.nextStage === 'CZ';
            const res = SlotEngine.closeBonusResult(isCzNext);
            if (isCzNext) {
                runDoorStageChange({ mode: 'PUSH', willSwitch: true, targetStage: 'CZ', reason: '✨ 覚醒アリサゾーン突入!!' });
                return;
            }
            refreshStageVisuals();
            if (res && res.nextStage === 'ART') {
                AudioEngine.play('doorOpenWin');
                const artVoice = MediaManager.get('hamer_rush_voice');
                if (artVoice && artVoice.url && !AudioEngine.isMuted()) {
                    const av = new Audio(artVoice.url);
                    av.volume = Math.min(1, Number((document.getElementById('volVoiceRange')?.value || 15)) / 100 * 1.5);
                    av.play().catch(() => {});
                }
                showToast(`👑 HAMER RUSH ${res.resumeArtG}G 突入!!`);
            }
            executeSpinNow();
            return;
        }

        if (DoorController.isWaitingLever()) DoorController.handleLever();

        const elapsed = performance.now() - lastSpinStartMs;
        const remain = (waitMs > 0 && lastSpinStartMs > 0) ? Math.max(0, waitMs - elapsed) : 0;
        if (remain > 40) {
            isWaitPending = true;
            AudioEngine.play('lever');
            els.waitLamp.classList.remove('hidden');
            const startedAt = performance.now();
            const updateWait = () => {
                const remSec = Math.ceil(Math.max(0, remain - (performance.now() - startedAt)) / 100) / 10;
                els.waitLamp.textContent = `⏱️ WAIT ${remSec.toFixed(1)}s`;
            };
            updateWait();
            waitTick = setInterval(updateWait, 100);
            waitTimer = setTimeout(() => {
                clearInterval(waitTick);
                isWaitPending = false;
                els.waitLamp.classList.add('hidden');
                executeSpinNow();
            }, remain);
            return;
        }
        executeSpinNow();
    }

    function onStop(r) {
        if (stopsLocked || DoorController.isBlockingSpin() || moviePhase !== 'NONE') return;
        const st = SlotEngine.state;
        const res = SlotEngine.requestStop(r);
        if (!res.ok) return;

        AudioEngine.play(res.naviMissed ? 'naviMiss' : 'stop');
        if (res.naviMissed) showToast('⚠️ 押し順ミス！ナビ通りに止めよう！');

        if (st.inBonus && st.activeNavi && !st.activeNavi.missed && st.activeNavi.step < 3) {
            const bCfg = CONFIG.BONUSES[st.inBonus.type];
            if (bCfg && bCfg.voicePreset) {
                AudioEngine.playNaviVoice(CONFIG.REEL_VOICE_KEYS[st.activeNavi.order[st.activeNavi.step]], bCfg.voicePreset);
            }
        }

        if (!st.inBonus && res.stopOrder === 2) EventController.onNormalStop2();

        if (res.stopOrder < 3) lockStops(CONFIG.TIMING.STOP_INTERVAL_MS);
        renderNaviUI();
        refreshStopButtons();
    }

    function handleSpinFinalized(res) {
        const st = SlotEngine.state;
        EventController.clearBonusEvent();
        EventController.hideR6Thumb();

        if (res.startedBonus) { startBonusGetMovie(res.startedBonus); return; }
        if (res.completedBonus) { startBonusEndMovie(res.completedBonus); return; }

        if (st.inBonus) {
            const bCfg = CONFIG.BONUSES[st.inBonus.type] || CONFIG.BONUSES.BIG;
            if (!res.naviMissed && res.payout > 0) {
                const playedWin = (res.bonusEvent === 'NAVI' && bCfg.voicePreset) ? AudioEngine.playNaviVoice('win', bCfg.voicePreset) : false;
                if (!playedWin) AudioEngine.play('winBell');
                els.statusMsg.textContent = `✨ +${res.payout}枚（GET ${st.inBonus.totalPayout}）${res.bonusExtra || ''}`;
            } else {
                els.statusMsg.textContent = '💦 取りこぼし（0枚・規定枚数まで稼げるので損なし！）';
            }
            updateHUD();
            return;
        }

        EventController.onNormalSpinEnd(res.type);
        if (res.sumoEvent) EventController.renderSumo(res.sumoEvent);

        if (res.type === 'REACH') {
            AudioEngine.play('reach');
            EventController.triggerReelFlash(els.flashOverlay, 'REACH');
            els.statusMsg.textContent = '🌈 トリコロール リーチ目出現!!';
        } else if (res.type === 'CHANCE') {
            AudioEngine.play('chance');
            EventController.triggerReelFlash(els.flashOverlay, 'CHANCE');
            els.statusMsg.textContent = '⚡ チャンス目出現!!';
        } else if (res.type === 'REPLAY') {
            AudioEngine.play('win');
            els.statusMsg.textContent = '🔁 REPLAY! 次ゲーム無料回転';
        } else if (res.payout > 0) {
            AudioEngine.play('win');
            els.statusMsg.textContent = `✨ ${CONFIG.FLAG_LABELS[res.type] || res.type} 入賞！ +${res.payout}枚`;
        } else {
            els.statusMsg.textContent = res.naviMissed ? '💦 押し順ミスで取りこぼし…' : 'ハズレ… 次のレバーONへ！';
        }

        if (res.artDoorPlan) {
            setTimeout(() => runArt514Door(res.artDoorPlan), 220);
        } else if (res.doorPlan) {
            const delay = res.sumoEvent === 'SUCCESS' ? 650 : (res.type === 'CHANCE' ? 420 : 220);
            setTimeout(() => runDoorStageChange(res.doorPlan), delay);
        }
        updateHUD();
    }

    function applyLayout() {
        const setR = (el, r) => Object.assign(el.style, { top: r.top + '%', left: r.left + '%', width: r.width + '%', height: r.height + '%' });
        const L = CONFIG.LAYOUT;
        setR(els.lcdArea, L.lcd); setR(els.reelsArea, L.reels); setR(els.ledCr, L.ledCr); setR(els.ledPay, L.ledPay);
        setR(els.btnBet, L.btnBet); setR(els.btnPush, L.btnPush); setR(els.bonusLamp, L.bonusLamp); setR(els.btnLever, L.lever);
        L.stops.forEach((r, i) => setR(els.stopBtns[i], r));
        syncReelCellHeights();
    }

    function syncReelCellHeights() {
        symbolHeight = (els.reelWins[0].clientHeight || 96) / 3;
        for (let r = 0; r < 3; r++) for (const cell of els.reelStrips[r].children) cell.style.height = symbolHeight + 'px';
        renderReels();
    }

    function renderReels() {
        const len = CONFIG.REEL_STRIPS[0].length;
        for (let r = 0; r < 3; r++) {
            const reel = SlotEngine.state.reels[r];
            const pos = ((reel.pos % len) + len) % len;
            const bounce = reel.bounceTimer > 0 ? Math.sin((1 - reel.bounceTimer / 0.095) * Math.PI) * 2.2 : 0;
            els.reelStrips[r].style.transform = `translate3d(0, ${-(pos * symbolHeight) + bounce}px, 0)`;
            els.reelWins[r].classList.toggle('is-fast-spin', reel.spinning && reel.speed > 12);
        }
    }

    function updateLoadedList() {
        const list = MediaManager.listLoaded();
        els.loadedList.innerHTML = list.length
            ? list.map(it => `<span class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-800 border border-amber-400/50 text-amber-200 font-bold">${it.isAudio ? '🔊' : (it.isVideo ? '🎬' : '🖼️')}${it.label}</span>`).join(' ')
            : '未読込（📁フォルダ読込 または 液晶へフォルダD&amp;D）';
    }

    async function handleIncomingFiles(files) {
        if (!files || !files.length) return;
        const { matched, unmatched } = await MediaManager.loadFiles(files);
        updateLoadedList();
        renderReelStrips();
        MediaManager.applyHardwareAssets(els);
        requestAnimationFrame(syncReelCellHeights); // ← この1行を追加（図柄を3コマフルサイズに再計算）
        MediaManager.renderDoorArtwork(els.doorLeft, els.doorRight);
        refreshStageVisuals();
        if (matched.length) showToast(`✅ ${matched.length}件読込：${matched.slice(0, 4).join(' / ')}${matched.length > 4 ? '…' : ''}`);
        else showToast(`⚠️ 一致するファイル名がありません（${unmatched[0] || ''}）`);
    }

    function renderDiagReport(rep) {
        els.diagBtn.textContent = rep.allPassed ? '✅ 診断10/10' : '❌ 診断FAIL';
        els.diagBtn.className = rep.allPassed
            ? 'px-2 py-1 rounded-lg bg-emerald-900/90 border border-emerald-400/70 text-[10px] font-black text-emerald-200'
            : 'px-2 py-1 rounded-lg bg-rose-900/90 border border-rose-400/80 text-[10px] font-black text-rose-100';
        els.diagList.innerHTML = rep.results.map(r => `<div class="p-2 rounded-lg border ${r.ok ? 'bg-emerald-950/50 border-emerald-500/40' : 'bg-rose-950/60 border-rose-500/60'}"><div class="font-black ${r.ok ? 'text-emerald-300' : 'text-rose-300'}">${r.ok ? '✅' : '❌'} ${r.name}</div><div class="text-[11px] text-slate-300 mt-0.5">${r.detail}</div></div>`).join('');
    }

    function buildDevControls() {
        const mk = (parent, items, onClick) => {
            parent.innerHTML = items.map((it, i) => `<button type="button" data-idx="${i}" class="py-1.5 rounded-lg border ${it.cls}">${it.label}</button>`).join('');
            parent.querySelectorAll('button').forEach(b => b.addEventListener('click', () => onClick(items[b.dataset.idx], b)));
        };
        const busyCheck = () => {
            if (SlotEngine.state.isSpinning || DoorController.isBusy() || moviePhase !== 'NONE') {
                showToast('⚠️ 停止中・待機中に押してください'); return true;
            }
            return false;
        };

        mk($('doorTestBar'), [
            { label: '🚪 通常切替(ﾚﾊﾞｰ開)', mode: 'LEVER', willSwitch: true,  cls: 'bg-sky-900/90 hover:bg-sky-800 border-sky-400/70 text-sky-100' },
            { label: '🟡 PUSH昇格',        mode: 'PUSH',  willSwitch: true,  cls: 'bg-amber-700 hover:bg-amber-600 border-yellow-300 text-white' },
            { label: '💨 PUSHガセ',        mode: 'PUSH',  willSwitch: false, cls: 'bg-slate-700 hover:bg-slate-600 border-slate-400 text-slate-100' }
        ], (it) => {
            if (busyCheck() || SlotEngine.state.inBonus) return;
            if (it.mode === 'LEVER') {
                const next = CONFIG.NORMAL_STAGES.find(s => s !== SlotEngine.state.stage) || 'DESERT';
                runDoorStageChange({ mode: 'LEVER', willSwitch: true, targetStage: next, reason: `🚪 レバーON開放 → ${CONFIG.STAGES[next].label}` });
            } else if (it.willSwitch) {
                const next = SlotEngine.state.stage === 'TRAINING' ? 'CZ' : 'TRAINING';
                runDoorStageChange({ mode: 'PUSH', willSwitch: true, targetStage: next, reason: `✨ PUSH昇格成功 → ${CONFIG.STAGES[next].label}` });
            } else {
                runDoorStageChange({ mode: 'PUSH', willSwitch: false, targetStage: null, reason: '💨 ガセ扉：元のステージのまま' });
            }
        });

        mk($('stageBtnBar'), [
            { label: '🌲 郊外',    stage: 'SUBURBS',  cls: 'bg-emerald-900/90 hover:bg-emerald-800 border-emerald-500/60 text-emerald-100' },
            { label: '🏜️ 砂漠',    stage: 'DESERT',   cls: 'bg-amber-900/90 hover:bg-amber-800 border-amber-500/60 text-amber-100' },
            { label: '❄️ 雪国',    stage: 'SNOW',     cls: 'bg-sky-900/90 hover:bg-sky-800 border-sky-400/60 text-sky-100' },
            { label: '🔥 稽古',    stage: 'TRAINING', cls: 'bg-red-900/90 hover:bg-red-800 border-yellow-400/70 text-yellow-200' },
            { label: '✨ 覚醒ｱﾘｻ', stage: 'CZ',       cls: 'bg-fuchsia-900/90 hover:bg-fuchsia-800 border-fuchsia-400/80 text-fuchsia-100' },
            { label: '👑 ART30G',  stage: 'ART',      cls: 'bg-gradient-to-r from-amber-600 to-rose-600 border-yellow-300 text-white' }
        ], (it) => {
            if (busyCheck() || SlotEngine.state.inBonus) return;
            EventController.clearPbigPremier(els.lcdPremier);
            els.reelsArea.classList.remove('pbig-blackout');
            EventController.clearNormalEvent(); EventController.clearSumo(); EventController.clearNotice(els.lcdNotice);
            SlotEngine.state.carriedBonus = null;
            SlotEngine.setStage(it.stage); AudioEngine.play('stageUp');
            refreshStageVisuals();
            els.statusMsg.textContent = `🗺️ ${CONFIG.STAGES[it.stage].label} へ強制切替`;
            updateHUD();
        });

        mk($('forceBtnBar'), [
            { label: '🔵 青7', flag: 'PBIG', cls: 'bg-blue-800 hover:bg-blue-700 border-blue-400/70 text-yellow-200' },
            { label: '⚪ 白7', flag: 'SBIG', cls: 'bg-slate-100 hover:bg-white border-amber-400 text-slate-900' },
            { label: '🔴 赤7', flag: 'BIG',  cls: 'bg-red-800 hover:bg-red-700 border-red-400/70 text-yellow-100' },
            { label: '🔴🔴⚪ 異色', flag: 'REG', cls: 'bg-amber-800 hover:bg-amber-700 border-amber-400/80 text-white' },
            { label: '🌈 リーチ', flag: 'REACH', cls: 'bg-gradient-to-r from-red-700 via-amber-600 to-blue-700 border-yellow-300 text-white' },
            { label: '⚡ チャンス', flag: 'CHANCE', cls: 'bg-purple-800 hover:bg-purple-700 border-purple-400 text-yellow-200' },
            { label: '🍉 スイカ', flag: 'WATERMELON', cls: 'bg-emerald-800 hover:bg-emerald-700 border-emerald-400/60 text-emerald-100' },
            { label: '🍒 チェリー', flag: 'CHERRY', cls: 'bg-rose-800 hover:bg-rose-700 border-rose-400/60 text-rose-100' },
            { label: '🔔 ベル', flag: 'BELL', cls: 'bg-yellow-800 hover:bg-yellow-700 border-yellow-400/60 text-yellow-100' },
            { label: '🔁 リプ', flag: 'REPLAY', cls: 'bg-sky-800 hover:bg-sky-700 border-sky-400/60 text-sky-100' },
            { label: '❌ ハズレ', flag: 'NONE', cls: 'bg-slate-700 hover:bg-slate-600 border-slate-500 text-slate-200' },
            { label: '解除', flag: null, cls: 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-300' }
        ], (it, btn) => {
            SlotEngine.state.forceFlag = it.flag;
            $('forceBtnBar').querySelectorAll('button').forEach(b => b.classList.remove('ring-2', 'ring-white'));
            if (it.flag) { btn.classList.add('ring-2', 'ring-white'); els.forceBadge.textContent = `次G予約：${it.label}`; showToast(`🎯 次G「${it.label}」予約`); }
            else els.forceBadge.textContent = '予約なし';
        });

        mk($('directBonusBar'), [
            { label: '🔵 893枚', btype: 'PBIG', cls: 'bg-blue-700 hover:bg-blue-600 border-yellow-300 text-yellow-100' },
            { label: '⚪ 514枚', btype: 'SBIG', cls: 'bg-slate-100 hover:bg-white border-amber-400 text-slate-900' },
            { label: '🔴 333枚', btype: 'BIG',  cls: 'bg-red-800 hover:bg-red-700 border-red-400 text-yellow-100' },
            { label: '異色88枚', btype: 'REG',  cls: 'bg-amber-700 hover:bg-amber-600 border-amber-300 text-white' },
            { label: '🏁 残1G',  btype: 'NEAR', cls: 'bg-emerald-700 hover:bg-emerald-600 border-emerald-300 text-white' }
        ], (it) => {
            if (it.btype === 'NEAR') {
                if (!SlotEngine.state.inBonus || busyCheck()) { showToast('⚠️ ボーナス消化中の停止時に押してください'); return; }
                const b = SlotEngine.state.inBonus;
                b.totalPayout = Math.floor((b.maxPayout - 1) / (b.payoutPerGame || 12)) * (b.payoutPerGame || 12);
                els.statusMsg.textContent = `🏁 残り1Gへセット（GET ${b.totalPayout} / ${b.maxPayout}枚）`;
                updateHUD(); return;
            }
            if (busyCheck() || SlotEngine.state.inBonus) return;
            const cfg = SlotEngine.beginBonus(it.btype);
            startBonusGetMovie(cfg);
        });

        mk($('devEventTestBar'), [
            { label: '📦 補給物資', act: 'SUPPLY',  cls: 'bg-emerald-900 hover:bg-emerald-800 border-emerald-400 text-emerald-100' },
            { label: '💬 虹会話',   act: 'TALK',    cls: 'bg-fuchsia-900 hover:bg-fuchsia-800 border-yellow-300 text-yellow-100' },
            { label: '🟡 514扉',    act: 'DOOR514', cls: 'bg-amber-700 hover:bg-amber-600 border-yellow-200 text-white' },
            { label: '🤼 ぶつかり', act: 'SUMO',    cls: 'bg-orange-800 hover:bg-orange-700 border-orange-300 text-orange-100' }
        ], (it) => {
            if (busyCheck()) return;
            if (it.act === 'DOOR514') {
                if (SlotEngine.state.inBonus) { pendingForcedBonusEv = 'DOOR_514'; showToast('🟡 次G 514扉PUSH予約！'); }
                else if (SlotEngine.state.stage === 'ART') { runArt514Door({ addG: 20, sourceFlag: 'CHANCE' }); }
                else showToast('⚠️ ボーナス中またはART中に押してください');
            } else if (it.act === 'SUMO') {
                if (SlotEngine.state.stage !== 'TRAINING') { SlotEngine.setStage('TRAINING'); refreshStageVisuals(); }
                pendingForcedSumo = true;
                showToast('🤼 次G ぶつかり稽古予約！（レバーONで開始）');
                updateHUD();
            } else if (it.act === 'SUPPLY') {
                pendingForcedNormalEv = { type: 'SUPPLY', supplyCol: 3 }; showToast('📦 次G 補給物資(緑箱)予約！');
            } else if (it.act === 'TALK') {
                pendingForcedNormalEv = { type: 'TALK', c1: 'W', c2: 'N' }; showToast('💬 次G 虹会話予約！');
            }
        });
    }

    function bindEvents() {
        els.btnLever.addEventListener('click', onLever);
        els.btnBet.addEventListener('click', () => { AudioEngine.play('bet'); onLever(); });
        els.stopBtns.forEach((b, i) => b.addEventListener('click', () => onStop(i)));
        els.btnPush.addEventListener('click', () => {
            if (DoorController.isWaitingPush()) { DoorController.handlePush(); return; }
            AudioEngine.play('push');
        });
        els.lcdDoor.addEventListener('click', () => {
            if (DoorController.isWaitingPush()) DoorController.handlePush();
            else if (DoorController.isWaitingLever()) onLever();
        });

        [['volBgmRange', 'volBgmVal'], ['volVoiceRange', 'volVoiceVal'], ['volSeRange', 'volSeVal']].forEach(([rid, vid]) => {
            $(rid).addEventListener('input', (e) => {
                $(vid).textContent = `${e.target.value}%`;
                AudioEngine.setVolume(e.target.dataset.vol, Number(e.target.value) / 100);
            });
        });
        els.duckingCheck.addEventListener('change', (e) => AudioEngine.setDuckingEnabled(e.target.checked));
        els.waitModeSelect.addEventListener('change', (e) => {
            waitMs = Math.max(0, Number(e.target.value) || 0);
            showToast(waitMs ? `⏱️ ウェイト：${(waitMs / 1000).toFixed(1)}秒` : '⏱️ ウェイトなし');
        });

        els.folderInput.addEventListener('change', (e) => { handleIncomingFiles(e.target.files); e.target.value = ''; });
        els.batchInput.addEventListener('change', (e) => { handleIncomingFiles(e.target.files); e.target.value = ''; });
        els.clearMediaBtn.addEventListener('click', () => {
            MediaManager.clearAll();
            updateLoadedList();
            renderReelStrips();
            MediaManager.applyHardwareAssets(els);
            MediaManager.renderDoorArtwork(els.doorLeft, els.doorRight);
            refreshStageVisuals();
            showToast('素材をすべて解除しました');
        });
        els.skinInput.addEventListener('change', (e) => {
            if (e.target.files[0]) { MediaManager.setCabinetSkin(e.target.files[0], els.skinImg, els.cabinet, els.clearSkinBtn); showToast('🖼️ 筐体画像を反映'); e.target.value = ''; }
        });
        els.clearSkinBtn.addEventListener('click', () => { MediaManager.clearCabinetSkin(els.skinImg, els.cabinet, els.clearSkinBtn); showToast('筐体画像を解除'); });

        ['dragenter', 'dragover'].forEach(ev => els.lcdArea.addEventListener(ev, (e) => { e.preventDefault(); els.lcdArea.classList.add('drag-over'); }));
        ['dragleave', 'drop'].forEach(ev => els.lcdArea.addEventListener(ev, (e) => { e.preventDefault(); els.lcdArea.classList.remove('drag-over'); }));
        els.lcdArea.addEventListener('drop', async (e) => {
            if (e.dataTransfer) handleIncomingFiles(await MediaManager.extractDroppedFiles(e.dataTransfer));
        });

        els.settingSelect.addEventListener('change', (e) => { SlotEngine.state.setting = Number(e.target.value) || 6; showToast(`🎰 設定${SlotEngine.state.setting}`); });
        els.autoBtn.addEventListener('click', () => {
            autoPlay = !autoPlay;
            els.autoBtn.textContent = autoPlay ? '⚡ AUTO:ON' : '⚡ AUTO';
            els.autoBtn.classList.toggle('bg-amber-600', autoPlay);
            els.autoBtn.classList.toggle('text-slate-950', autoPlay);
        });
        els.muteBtn.addEventListener('click', () => { els.muteBtn.textContent = AudioEngine.toggleMute() ? '🔇' : '🔊'; });
        els.diagBtn.addEventListener('click', () => els.diagModal.classList.remove('hidden'));
        els.closeDiagBtn.addEventListener('click', () => els.diagModal.classList.add('hidden'));
        els.rerunDiagBtn.addEventListener('click', () => { const r = SelfTest.runAll(); renderDiagReport(r); showToast(r.allPassed ? '✅ 全10項目 PASS！' : '❌ 異常検知'); });

        window.addEventListener('keydown', (e) => {
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
            if (e.code === 'Space') { e.preventDefault(); onLever(); }
            else if (e.code === 'KeyZ' || e.code === 'ArrowLeft') onStop(0);
            else if (e.code === 'KeyX' || e.code === 'ArrowDown') onStop(1);
            else if (e.code === 'KeyC' || e.code === 'ArrowRight') onStop(2);
            else if (e.code === 'Enter') els.btnPush.click();
        });
        window.addEventListener('resize', syncReelCellHeights);

        setInterval(() => {
            if (!autoPlay || isWaitPending || SlotEngine.state.pbigFreeze || DoorController.isBlockingSpin() || moviePhase === 'GET_LOCK' || moviePhase === 'END_LOCK' || moviePhase === 'CZ_INTRO') return;
            if (!SlotEngine.state.isSpinning) onLever();
            else if (!stopsLocked) {
                const navi = SlotEngine.state.activeNavi;
                if (navi && !navi.missed && navi.step < 3) {
                    const n = navi.order[navi.step];
                    if (SlotEngine.state.reels[n].spinning && !SlotEngine.state.reels[n].stopping) { onStop(n); return; }
                }
                const idx = SlotEngine.state.reels.findIndex(r => r.spinning && !r.stopping);
                if (idx >= 0) onStop(idx);
            }
        }, 360);
    }

    function init() {
        Object.assign(els, {
            devToolbar: $('devToolbar'), devForceBar: $('devForceBar'), cabinet: $('cabinetWrapper'),
            skinImg: $('cabinetSkinImg'), skinInput: $('skinFileInput'), clearSkinBtn: $('clearSkinBtn'),
            folderInput: $('folderFileInput'), batchInput: $('batchFileInput'), clearMediaBtn: $('clearMediaBtn'),
            lcdArea: $('lcdArea'), lcdBg: $('lcdBgLayer'), lcdResident: $('lcdResidentLayer'),
            lcdThumb: $('lcdThumbLayer'), lcdBonusEvent: $('lcdBonusEventLayer'), lcdEvent: $('lcdEventLayer'),
            lcdMovie: $('lcdMovieLayer'), lcdNavi: $('lcdNaviLayer'), lcdHud: $('lcdHudLayer'),
            lcdNotice: $('lcdNoticeLayer'), lcdPremier: $('lcdPremierLayer'),
            lcdDoor: $('lcdDoorLayer'), doorLeft: $('doorLeft'), doorRight: $('doorRight'),
            doorLightning: $('doorLightning'), doorShock: $('doorShockwave'), doorFlash: $('doorImpactFlash'),
            doorPrompt: $('doorPushPrompt'), push514Wrap: $('push514Wrap'),
            reelsArea: $('reelsArea'), flashOverlay: $('reelFlashOverlay'),
            reelWins: [$('reelWin0'), $('reelWin1'), $('reelWin2')],
            reelStrips: [$('reelStrip0'), $('reelStrip1'), $('reelStrip2')],
            ledCr: $('ledCredit'), ledPay: $('ledPayout'), btnBet: $('btnBet'), btnPush: $('btnPush'), bonusLamp: $('bonusLamp'), btnLever: $('btnLever'),
            stopBtns: [$('btnStop0'), $('btnStop1'), $('btnStop2')],
            dispBig: $('dispBig'), dispReg: $('dispReg'), dispGames: $('dispGames'), dispMedals: $('dispMedals'), dispPayout: $('dispPayout'),
            stageLamp: $('stageLamp'), waitLamp: $('waitLamp'), statusMsg: $('statusMsg'),
            settingSelect: $('settingSelect'), autoBtn: $('autoBtn'), muteBtn: $('muteBtn'), forceBadge: $('forceBadge'),
            duckingCheck: $('duckingCheck'), waitModeSelect: $('waitModeSelect'), loadedList: $('loadedList'),
            diagBtn: $('diagBtn'), diagModal: $('diagModal'), diagList: $('diagList'), closeDiagBtn: $('closeDiagBtn'), rerunDiagBtn: $('rerunDiagBtn'),
            toast: $('toast')
        });

        if (CONFIG.APP_MODE === 'PROD') {
            els.devToolbar.remove();
            els.devForceBar.remove();
            els.diagModal.remove();
            if ($('statusBar')) $('statusBar').classList.add('hidden');
        } else {
            buildDevControls();
        }

        renderReelStrips();
        MediaManager.renderDoorArtwork(els.doorLeft, els.doorRight);
        DoorController.bindDOM({
            lcdArea: els.lcdArea, doorLayer: els.lcdDoor, lightning: els.doorLightning,
            shock: els.doorShock, flash: els.doorFlash, promptEl: els.doorPrompt,
            push514Wrap: els.push514Wrap, pushBtn: els.btnPush, leverBtn: els.btnLever
        });
        EventController.bindDOM({
            lcdArea: els.lcdArea, bgLayer: els.lcdBg, residentLayer: els.lcdResident,
            thumbLayer: els.lcdThumb, bonusEventLayer: els.lcdBonusEvent,
            eventLayer: els.lcdEvent, movieLayer: els.lcdMovie
        });
        AudioEngine.setVolumeListener(() => EventController.syncVideoVolume());

        applyLayout();
        refreshStageVisuals();
        updateHUD();
        // assets/ フォルダの素材を起動時に自動読込（GitHub Pages公開用）
        if (Array.isArray(window.ASSET_FILES) && window.ASSET_FILES.length) {
            Promise.all(window.ASSET_FILES.map(async (path) => {
                try {
                    const res = await fetch(path);
                    if (!res.ok) return null;
                    const blob = await res.blob();
                    return new File([blob], path.split('/').pop(), { type: blob.type });
                } catch (_) { return null; }
            })).then(files => handleIncomingFiles(files.filter(Boolean)));
        }

        updateLoadedList();
        bindEvents();

        if (CONFIG.APP_MODE === 'DEV') renderDiagReport(SelfTest.runAll());

        const loop = (ts) => {
            if (!lastTimestamp) lastTimestamp = ts;
            const dt = Math.min(0.05, (ts - lastTimestamp) / 1000);
            lastTimestamp = ts;
            SlotEngine.tick(dt, handleSpinFinalized);
            renderReels();
            requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
    }

    return { init };
})();

window.addEventListener('DOMContentLoaded', () => window.YSlot.UI.init());
