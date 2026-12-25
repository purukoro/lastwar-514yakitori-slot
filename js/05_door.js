'use strict';

window.YSlot = window.YSlot || {};

window.YSlot.DoorController = (() => {
    const CONFIG = window.YSlot.CONFIG;
    const AudioEngine = window.YSlot.AudioEngine;
    const MediaManager = window.YSlot.MediaManager;

    let phase = 'IDLE'; // 'IDLE' | 'CLOSING' | 'WAIT_PUSH' | 'WAIT_LEVER' | 'OPENING'
    let currentJob = null;
    let timer = null;
    let els = null;

    function bindDOM(domRefs) {
        els = domRefs;
    }

    function renderPush514() {
        if (!els || !els.push514Wrap) return;
        const imgEl = MediaManager.createMediaEl('btn_push_514');
        const mock = `<div class="push514-mock"><div class="text-[9px] font-black tracking-widest text-yellow-200">514</div><div class="text-base font-black text-white drop-shadow leading-none my-0.5">PUSH</div><div class="text-[7px] font-black text-amber-200">GO IN FOR</div></div>`;
        els.push514Wrap.innerHTML = `<div class="push514-stage"><div class="push514-aura"></div><div class="push514-ring"></div><div class="push514-btn-visual" id="push514Vis">${imgEl ? '' : mock}</div></div>`;
        if (imgEl) {
            const box = document.getElementById('push514Vis');
            if (box) box.appendChild(imgEl);
        }
    }

    function fireImpactFX() {
        if (els) {
            els.lcdArea.classList.remove('is-shaking'); void els.lcdArea.offsetWidth; els.lcdArea.classList.add('is-shaking');
            els.flash.classList.remove('fire'); void els.flash.offsetWidth; els.flash.classList.add('fire');
            els.shock.classList.remove('fire'); void els.shock.offsetWidth; els.shock.classList.add('fire');
            els.lightning.classList.add('active');
        }
        AudioEngine.play('doorImpact');
    }

    function openNow() {
        if (phase !== 'WAIT_PUSH' && phase !== 'WAIT_LEVER' && phase !== 'CLOSING') return false;
        clearTimeout(timer);
        phase = 'OPENING';
        const job = currentJob;
        if (els) {
            els.doorLayer.classList.remove('is-closing', 'is-closed', 'wait-action');
            els.doorLayer.classList.add('is-opening');
            els.promptEl.classList.add('hidden');
            if (els.push514Wrap) els.push514Wrap.classList.add('hidden');
            els.lightning.classList.remove('active');
            els.pushBtn.classList.remove('push-ready');
            els.leverBtn.classList.remove('lever-ready');
        }
        if (job) {
            let outcomeWin = job.willSwitch;
            if (typeof job.onOpening === 'function') {
                const res = job.onOpening(job);
                if (typeof res === 'boolean') outcomeWin = res;
            }
            if (job.mode === 'LEVER') AudioEngine.play('doorOpenAuto');
            else AudioEngine.play(outcomeWin ? 'doorOpenWin' : (job.mode === 'PUSH_514' ? 'doorOpenMiss' : 'doorFake'));
        }
        timer = setTimeout(() => {
            phase = 'IDLE';
            if (els) {
                els.doorLayer.classList.add('hidden');
                els.doorLayer.classList.remove('is-opening');
            }
            currentJob = null;
            if (job && typeof job.onDone === 'function') job.onDone(job);
        }, CONFIG.DOOR.OPEN_MS);
        return true;
    }

    function transition(opts) {
        if (phase !== 'IDLE') return false;
        const mode = opts.mode === 'PUSH_514' ? 'PUSH_514' : (opts.mode === 'PUSH' ? 'PUSH' : 'LEVER');
        const job = {
            mode,
            willSwitch: opts.willSwitch !== false,
            onMidpoint: opts.onMidpoint,
            onWaitAction: opts.onWaitAction,
            onOpening: opts.onOpening,
            onDone: opts.onDone
        };
        currentJob = job;
        phase = 'CLOSING';
        AudioEngine.play('doorSlide');

        if (els) {
            els.doorLayer.classList.remove('hidden', 'is-closed', 'is-opening', 'wait-action');
            els.doorLayer.classList.add('is-closing');
            els.promptEl.classList.add('hidden');
            if (els.push514Wrap) els.push514Wrap.classList.add('hidden');
            els.lightning.classList.remove('active');
            els.pushBtn.classList.remove('push-ready');
            els.leverBtn.classList.remove('lever-ready');
            void els.doorLayer.offsetWidth;
            els.doorLayer.classList.add('is-closed');
        }

        timer = setTimeout(() => {
            fireImpactFX();
            if (job.willSwitch && typeof job.onMidpoint === 'function') job.onMidpoint(job);
            if (job.mode === 'PUSH' || job.mode === 'PUSH_514') {
                phase = 'WAIT_PUSH';
                if (els) {
                    if (els.push514Wrap) {
                        renderPush514();
                        els.push514Wrap.classList.remove('hidden');
                    } else {
                        els.promptEl.classList.remove('hidden');
                    }
                    els.doorLayer.classList.add('wait-action');
                    els.pushBtn.classList.add('push-ready');
                }
            } else {
                phase = 'WAIT_LEVER';
                if (els) {
                    els.promptEl.classList.add('hidden');
                    els.doorLayer.classList.add('wait-action');
                    els.leverBtn.classList.add('lever-ready');
                }
            }
            if (typeof job.onWaitAction === 'function') job.onWaitAction(job);
        }, CONFIG.DOOR.CLOSE_MS);
        return true;
    }

    function handlePush() {
        if (phase !== 'WAIT_PUSH') return false;
        AudioEngine.play('push');
        return openNow();
    }

    function handleLever() {
        if (phase !== 'WAIT_LEVER') return false;
        return openNow();
    }

    function resetImmediate() {
        clearTimeout(timer);
        phase = 'IDLE';
        currentJob = null;
        if (els) {
            els.doorLayer.classList.add('hidden');
            els.doorLayer.classList.remove('is-closing', 'is-closed', 'is-opening', 'wait-action');
            els.promptEl.classList.add('hidden');
            if (els.push514Wrap) els.push514Wrap.classList.add('hidden');
            els.lightning.classList.remove('active');
            els.pushBtn.classList.remove('push-ready');
            els.leverBtn.classList.remove('lever-ready');
        }
    }

    return {
        bindDOM, transition, handlePush, handleLever, resetImmediate,
        isBusy: () => phase !== 'IDLE',
        isBlockingSpin: () => phase === 'CLOSING' || phase === 'WAIT_PUSH',
        isWaitingPush: () => phase === 'WAIT_PUSH',
        isWaitingLever: () => phase === 'WAIT_LEVER',
        getPhase: () => phase
    };
})();