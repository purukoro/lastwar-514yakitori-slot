'use strict';

window.YSlot = window.YSlot || {};

window.YSlot.SlotEngine = (() => {
    const CONFIG = window.YSlot.CONFIG;
    const LEN = 21;
    const mod = (n) => ((n % LEN) + LEN) % LEN;
    const isSeven = (s) => s === 'RED7' || s === 'WHITE7' || s === 'BLUE7';
    const isRegLine = (s) => s[0] === 'RED7' && s[1] === 'RED7' && s[2] === 'WHITE7';
    const isTricolorReachLine = (s) => isSeven(s[0]) && isSeven(s[1]) && isSeven(s[2]) && s[0] !== s[1] && s[1] !== s[2] && s[0] !== s[2];
    const bonusToSym = { PBIG: 'BLUE7', SBIG: 'WHITE7', BIG: 'RED7' };

    const state = {
        setting: 6,
        stage: 'SUBURBS',
        stageGames: 0,
        games: 0,
        medals: 300,
        lastPayout: 0,
        bigCount: 0,
        regCount: 0,
        freeSpin: false,
        forceFlag: null,
        isSpinning: false,
        currentFlag: 'NONE',
        carriedBonus: null,
        inBonus: null,
        bonusResult: null,
        bonusIntroLock: false,
        pbigFreeze: false,
        artRemainG: 0,
        artSavedRemainG: 0,
        artTotalAddG: 0,
        activeNavi: null,
        sumoBattle: { active: false, round: 0, maxRounds: 4, willWin: false },
        reels: [0, 1, 2].map(() => ({ pos: 0, speed: 0, spinning: false, stopping: false, targetPos: 0, bounceTimer: 0 }))
    };

    function getWindowSymbols(r, topPos) {
        const strip = CONFIG.REEL_STRIPS[r];
        const p = mod(Math.floor(topPos));
        return [strip[p], strip[mod(p + 1)], strip[mod(p + 2)]];
    }

    function evaluateGrid(grid, targetFlag) {
        const lineMatches = (pred) => CONFIG.PAYLINES.some(l => pred([0, 1, 2].map(r => grid[r][l.rows[r]])));
        const hasPbig = lineMatches(s => s[0] === 'BLUE7' && s[1] === 'BLUE7' && s[2] === 'BLUE7');
        const hasSbig = lineMatches(s => s[0] === 'WHITE7' && s[1] === 'WHITE7' && s[2] === 'WHITE7');
        const hasBig  = lineMatches(s => s[0] === 'RED7' && s[1] === 'RED7' && s[2] === 'RED7');
        const hasReg  = lineMatches(isRegLine);

        // 成立中のボーナスが同時揃い（赤7＋白7等）したときは成立中フラグを最優先で入賞判定
        if (targetFlag === 'PBIG' && hasPbig) return { type: 'PBIG', payout: 0 };
        if (targetFlag === 'SBIG' && hasSbig) return { type: 'SBIG', payout: 0 };
        if (targetFlag === 'BIG'  && hasBig)  return { type: 'BIG',  payout: 0 };
        if (targetFlag === 'REG'  && hasReg)  return { type: 'REG',  payout: 0 };

        if (hasPbig) return { type: 'PBIG', payout: 0 };
        if (hasSbig) return { type: 'SBIG', payout: 0 };
        if (hasBig)  return { type: 'BIG',  payout: 0 };
        if (hasReg)  return { type: 'REG',  payout: 0 };
        if (lineMatches(isTricolorReachLine)) return { type: 'REACH', payout: 0 };
        if (lineMatches(s => s[0] === 'WATERMELON' && s[1] === 'WATERMELON' && s[2] === 'WATERMELON')) return { type: 'WATERMELON', payout: 5 };
        if (lineMatches(s => s[0] === 'BELL' && s[1] === 'BELL' && s[2] === 'BELL')) return { type: 'BELL', payout: 9 };
        if (lineMatches(s => s[0] === 'REPLAY' && s[1] === 'REPLAY' && s[2] === 'REPLAY')) return { type: 'REPLAY', payout: 0 };
        // 左リールの 上段・中段・下段 どこでもチェリー成立
        if (grid[0][0] === 'CHERRY' || grid[0][1] === 'CHERRY' || grid[0][2] === 'CHERRY') return { type: 'CHERRY', payout: 2 };
        if (targetFlag === 'CHANCE') return { type: 'CHANCE', payout: 0 };
        return { type: 'NONE', payout: 0 };
    }

    function scoreCandidate(reelIdx, win, fixedWindows, flag) {
        let score = 0;
        const testGrid = [fixedWindows[0], fixedWindows[1], fixedWindows[2]];
        testGrid[reelIdx] = win;
        const fixedCount = testGrid.filter(Boolean).length;
        const hasCherry = (reelIdx === 0 && (win[0] === 'CHERRY' || win[1] === 'CHERRY' || win[2] === 'CHERRY'));
        const isSmall = flag === 'BELL' || flag === 'REPLAY' || flag === 'WATERMELON';
        const isBonusFlag = flag === 'PBIG' || flag === 'SBIG' || flag === 'BIG' || flag === 'REG';
        const targetSym = isSmall ? flag : (bonusToSym[flag] || null);

        if (flag === 'CHERRY') {
            if (reelIdx === 0) score += hasCherry ? 50000 : -10000;
        } else if (hasCherry) {
            score -= 60000;
        }

        if (fixedCount === 1) {
            const need = targetSym || (flag === 'REG' ? (reelIdx === 2 ? 'WHITE7' : 'RED7') : null);
            const hit = (sym) => flag === 'REACH' ? isSeven(sym) : (need !== null && sym === need);
            if (hit(win[1])) score += 12000;
            else if (hit(win[0]) || hit(win[2])) score += 10000;
            return score;
        }

        if (fixedCount === 2) {
            const otherIdx = [0, 1, 2].find(r => r !== reelIdx && testGrid[r]);
            let hasTargetTenpai = false, badTenpai = 0;
            for (const l of CONFIG.PAYLINES) {
                const a = testGrid[reelIdx][l.rows[reelIdx]];
                const b = testGrid[otherIdx][l.rows[otherIdx]];
                const pair = [null, null, null];
                pair[reelIdx] = a; pair[otherIdx] = b;
                if (targetSym) {
                    if (a === targetSym && b === targetSym) hasTargetTenpai = true;
                    else if (a === b) badTenpai++;
                } else if (flag === 'REG') {
                    if ((!pair[0] || pair[0] === 'RED7') && (!pair[1] || pair[1] === 'RED7') && (!pair[2] || pair[2] === 'WHITE7')) hasTargetTenpai = true;
                    else if (a === b) badTenpai++;
                } else if (flag === 'REACH') {
                    if (isSeven(a) && isSeven(b) && a !== b) hasTargetTenpai = true;
                    else if (a === b) badTenpai++;
                } else if (a === b || (isSeven(a) && isSeven(b))) {
                    badTenpai++;
                }
            }
            // ボーナス狙い時は同時テンパイ（赤7＋白7等）を許容し、単独テンパイを軽く優遇
            const badPenalty = (isBonusFlag && hasTargetTenpai) ? 1500 : 8000;
            return score + (hasTargetTenpai ? 25000 : 0) - badTenpai * badPenalty;
        }

        // 3リール確定時（全5ライン評価）
        let targetHit = false, badHit = false;
        for (const l of CONFIG.PAYLINES) {
            const s = [0, 1, 2].map(r => testGrid[r][l.rows[r]]);
            const same3 = s[0] === s[1] && s[1] === s[2];
            const reg3 = isRegLine(s);
            const reach3 = isTricolorReachLine(s);
            const isWanted = targetSym ? (same3 && s[0] === targetSym) : (flag === 'REG' ? reg3 : (flag === 'REACH' ? reach3 : false));
            if (isWanted) targetHit = true;
            else if (same3 || reg3 || reach3) badHit = true;
        }
        // ボーナス狙い時は、赤7と白7が隣接同時揃いしても狙いのボーナス入賞を最優先にする
        if (isBonusFlag && targetHit) {
            return score + 150000 - (badHit ? 5000 : 0);
        }
        return score + (targetHit ? 50000 : 0) - (badHit ? 100000 : 0);
    }

    function computeStopTarget(reelIdx, startPos, fixedWindows, flag) {
        let bestPos = mod(Math.floor(startPos)), bestScore = -Infinity;
        for (let slip = 0; slip <= CONFIG.MAX_SLIP; slip++) {
            const cand = mod(Math.floor(startPos) - slip);
            const win = getWindowSymbols(reelIdx, cand);
            const sc = scoreCandidate(reelIdx, win, fixedWindows, flag) - slip;
            if (sc > bestScore) { bestScore = sc; bestPos = cand; }
        }
        return bestPos;
    }

    function rollFlag(setting, forceFlag, stage, carriedBonus) {
        if (forceFlag) return forceFlag;
        if (carriedBonus) return carriedBonus;
        if (stage !== 'CZ' && stage !== 'ART' && Math.random() < CONFIG.PBIG_PREMIER_PROB) return 'PBIG';
        const st = CONFIG.SETTINGS[setting] || CONFIG.SETTINGS[6];
        const boost = (CONFIG.STAGES[stage] && CONFIG.STAGES[stage].bonusBoost) || 1.0;
        const bellProb = stage === 'ART' ? CONFIG.ART.BELL_PROB : st.bell;
        let r = Math.random();
        if ((r -= st.sbig * boost) < 0) return 'SBIG';
        if ((r -= st.big * boost) < 0) return 'BIG';
        if ((r -= st.reg * boost) < 0) return 'REG';
        if ((r -= bellProb) < 0) return 'BELL';
        if ((r -= st.replay) < 0) return 'REPLAY';
        if ((r -= st.cherry) < 0) return 'CHERRY';
        if ((r -= st.watermelon) < 0) return 'WATERMELON';
        if ((r -= st.chance) < 0) return 'CHANCE';
        return 'NONE';
    }

    function setStage(stage, opts = {}) {
        state.stage = stage;
        state.stageGames = 0;
        state.sumoBattle = { active: false, round: 0, maxRounds: 4, willWin: false };
        if (stage === 'ART') {
            state.artRemainG = typeof opts.artGames === 'number' ? opts.artGames : CONFIG.ART.INIT_GAMES;
            if (!opts.keepTotalAdd) state.artTotalAddG = 0;
        } else {
            state.artRemainG = 0;
            if (!opts.keepSaved) state.artSavedRemainG = 0;
        }
    }

    function addArtGames(n) {
        state.artRemainG += n;
        state.artTotalAddG += n;
    }

    function beginBonus(type) {
        const cfg = CONFIG.BONUSES[type] || CONFIG.BONUSES.BIG;
        if (state.stage === 'ART' && state.artRemainG > 0) state.artSavedRemainG = state.artRemainG;
        state.carriedBonus = null;
        state.sumoBattle = { active: false, round: 0, maxRounds: 4, willWin: false };
        state.inBonus = {
            type: cfg.type,
            maxPayout: cfg.maxPayout,
            payoutPerGame: cfg.payoutPerGame || 12,
            totalPayout: 0,
            czWon: false,
            doorPrecursorG: 0,
            currentEvent: 'FREE'
        };
        if (cfg.isReg) state.regCount++; else state.bigCount++;
        return cfg;
    }

    function scheduleBonusDoorPrecursor() {
        if (!state.inBonus) return 0;
        const b = state.inBonus;
        const remainG = Math.max(1, Math.ceil((b.maxPayout - b.totalPayout) / (b.payoutPerGame || 12)));
        const r = Math.random();
        const rawG = r < 0.30 ? 1 : (r < 0.70 ? 2 : 3);
        b.doorPrecursorG = Math.min(rawG, remainG);
        return b.doorPrecursorG;
    }

    function resolveBonus514Door(forceWin = null) {
        if (!state.inBonus) return false;
        const won = forceWin !== null ? forceWin : (Math.random() < CONFIG.BONUS_FLOW.CZ_PROB_PUSH);
        if (won) {
            state.inBonus.czWon = true;
            state.inBonus.doorPrecursorG = 0;
        }
        return won;
    }

    function resolveBonusCompletion() {
        if (!state.inBonus) return null;
        const b = state.inBonus;
        let nextStage = CONFIG.NORMAL_STAGES[Math.floor(Math.random() * CONFIG.NORMAL_STAGES.length)];
        let resumeArtG = 0;
        if (b.type === 'PBIG') {
            nextStage = 'ART';
            resumeArtG = CONFIG.ART.INIT_GAMES;
        } else if (state.artSavedRemainG > 0) {
            nextStage = 'ART';
            resumeArtG = state.artSavedRemainG;
        } else if (b.czWon) {
            nextStage = 'CZ';
        }
        state.inBonus = null;
        state.bonusResult = { type: b.type, totalPayout: b.totalPayout, czWon: b.czWon, nextStage, resumeArtG };
        return state.bonusResult;
    }

    function closeBonusResult(deferStageChange = false) {
        if (!state.bonusResult) return null;
        const res = state.bonusResult;
        state.bonusResult = null;
        state.artSavedRemainG = 0;
        if (!deferStageChange) {
            if (res.nextStage === 'ART') setStage('ART', { artGames: res.resumeArtG, keepTotalAdd: res.type !== 'PBIG' });
            else setStage(res.nextStage);
        }
        return res;
    }

    function startSpin(opts = {}) {
        if (state.isSpinning) return { ok: false };
        if (!state.freeSpin) state.medals = Math.max(0, state.medals - 3);
        state.freeSpin = false;
        state.lastPayout = 0;
        state.isSpinning = true;
        state.activeNavi = null;
        if (!state.inBonus) { state.games++; state.stageGames++; }

        let pbigPremierTriggered = false;
        let artBonusAim = false;
        let bonusEvent = null;
        let sumoStart = false;

        if (state.inBonus) {
            const b = state.inBonus;
            const cfg = CONFIG.BONUSES[b.type] || CONFIG.BONUSES.BIG;
            const bf = CONFIG.BONUS_FLOW;

            if (opts.forceBonusEvent) {
                bonusEvent = opts.forceBonusEvent;
            } else if (b.type === 'REG') {
                bonusEvent = Math.random() < bf.REG_NAVI_PROB ? 'NAVI' : 'FREE';
            } else {
                if (b.doorPrecursorG > 0) {
                    if (!cfg.has514Door || b.czWon) {
                        b.doorPrecursorG = 0;
                    } else {
                        b.doorPrecursorG--;
                        if (b.doorPrecursorG === 0) bonusEvent = 'DOOR_514';
                    }
                }
                if (!bonusEvent) {
                    const r = Math.random();
                    if (r < bf.BIG_CHERRY_PROB) bonusEvent = 'EXCL1';
                    else if (r < bf.BIG_CHERRY_PROB + bf.BIG_WATERMELON_PROB) bonusEvent = 'EXCL2';
                    else if (r < bf.BIG_CHERRY_PROB + bf.BIG_WATERMELON_PROB + bf.BIG_NAVI_PROB) bonusEvent = 'NAVI';
                    else bonusEvent = 'FREE';
                }
            }

            b.currentEvent = bonusEvent;
            if (bonusEvent === 'EXCL1') state.currentFlag = 'CHERRY';
            else if (bonusEvent === 'EXCL2') state.currentFlag = 'WATERMELON';
            else state.currentFlag = 'BELL';

            if (bonusEvent === 'NAVI') {
                const order = CONFIG.NAVI_ORDERS[Math.floor(Math.random() * CONFIG.NAVI_ORDERS.length)];
                state.activeNavi = { order, step: 0, pressed: [false, false, false], missed: false };
            }
        } else {
            const forced = state.forceFlag;
            state.forceFlag = null;
            const flag = rollFlag(state.setting, forced, state.stage, state.carriedBonus);
            state.currentFlag = flag;
            if (flag === 'PBIG' && !state.carriedBonus) {
                state.carriedBonus = 'PBIG';
                pbigPremierTriggered = true;
            } else if ((flag === 'SBIG' || flag === 'BIG' || flag === 'REG') && !state.carriedBonus) {
                state.carriedBonus = flag;
                if (state.stage === 'ART') artBonusAim = true;
            } else if (flag === 'REACH' && !state.carriedBonus) {
                state.carriedBonus = 'BIG';
            }
            if (state.stage === 'ART' && flag === 'BELL' && !state.carriedBonus) {
                const order = CONFIG.NAVI_ORDERS[Math.floor(Math.random() * CONFIG.NAVI_ORDERS.length)];
                state.activeNavi = { order, step: 0, pressed: [false, false, false], missed: false };
            }
        }
            if (state.stage === 'TRAINING' && !state.carriedBonus) {
                if (state.sumoBattle.active) {
                    sumoStart = true; // 継続中：次GレバーONで再び sumo_start
                } else if (opts.forceSumo || state.currentFlag === 'CHANCE' || state.currentFlag === 'WATERMELON' || state.currentFlag === 'CHERRY') {
                    const stCfg = CONFIG.SETTINGS[state.setting] || CONFIG.SETTINGS[6];
                    const win = Math.random() < Math.min(0.65, stCfg.trainToCz * 2.2);
                    state.sumoBattle = { active: true, round: 0, maxRounds: 4, willWin: win };
                    sumoStart = true; // レア役成立：レバーONで sumo_start 開始
                }
            }
        for (let r = 0; r < 3; r++) {
            state.reels[r].spinning = true;
            state.reels[r].stopping = false;
            state.reels[r].speed = 4;
            state.reels[r].bounceTimer = 0;
        }
        return {
            ok: true,
            flag: state.currentFlag,
            bonusEvent,
            sumoStart,
            pbigPremierTriggered,
            artBonusAim,
            carriedBonus: state.carriedBonus,
            navi: state.activeNavi
        };
    }

    function requestStop(r) {
        const reel = state.reels[r];
        if (!state.isSpinning || !reel.spinning || reel.stopping) return { ok: false };
        let naviMissed = false;
        if (state.activeNavi && !state.activeNavi.pressed[r]) {
            state.activeNavi.pressed[r] = true;
            if (!state.activeNavi.missed && state.activeNavi.order[state.activeNavi.step] === r) state.activeNavi.step++;
            else { state.activeNavi.missed = true; naviMissed = true; }
        }
        const fixed = [0, 1, 2].map(i => (state.reels[i].spinning && !state.reels[i].stopping) ? null : getWindowSymbols(i, state.reels[i].targetPos));
        const effFlag = (state.activeNavi && state.activeNavi.missed) ? 'NONE' : state.currentFlag;
        reel.targetPos = computeStopTarget(r, reel.pos, fixed, effFlag);
        reel.stopping = true;
        const stopOrder = state.reels.filter(x => !x.spinning || x.stopping).length;
        return { ok: true, naviMissed, stopOrder };
    }

    function finalizeSpin() {
        state.isSpinning = false;
        const grid = [0, 1, 2].map(r => getWindowSymbols(r, state.reels[r].pos));
        const naviMissed = Boolean(state.activeNavi && state.activeNavi.missed);
        const effFlag = naviMissed ? 'NONE' : state.currentFlag;
        const ev = evaluateGrid(grid, effFlag);
        let payout = ev.payout;
        let startedBonus = null;
        let completedBonus = null;
        let artAddG = 0;
        let artDoorPlan = null;
        let doorPlan = null;
        let sumoEvent = null;
        let bonusExtra = '';

        if (state.inBonus) {
            const b = state.inBonus;
            const cfg = CONFIG.BONUSES[b.type] || CONFIG.BONUSES.BIG;
            const gain = naviMissed ? 0 : Math.min(b.payoutPerGame || 12, Math.max(0, b.maxPayout - b.totalPayout));
            payout = gain;
            state.medals += gain;
            state.lastPayout = gain;
            b.totalPayout += gain;

            if (!naviMissed && (b.currentEvent === 'EXCL1' || b.currentEvent === 'EXCL2') && cfg.has514Door && !b.czWon && b.totalPayout < b.maxPayout) {
                if (b.doorPrecursorG === 0 && Math.random() < CONFIG.BONUS_FLOW.RARE_DOOR_PROB) {
                    const g = scheduleBonusDoorPrecursor();
                    bonusExtra = ` 🔥[前兆予約：${g}G後に514扉!]`;
                } else if (Math.random() < CONFIG.BONUS_FLOW.CZ_PROB_SECRET) {
                    b.czWon = true;
                    b.doorPrecursorG = 0;
                    bonusExtra = ' ✨[裏R6直撃!]';
                }
            }

            if (b.totalPayout >= b.maxPayout) completedBonus = resolveBonusCompletion();
            const evKind = b.currentEvent;
            state.activeNavi = null;
            return { type: gain > 0 ? ev.type : 'NONE', payout: gain, naviMissed, startedBonus, completedBonus, artAddG, artDoorPlan, doorPlan, sumoEvent, bonusEvent: evKind, bonusExtra };
        }

        if (ev.type === 'PBIG' || ev.type === 'SBIG' || ev.type === 'BIG' || ev.type === 'REG') {
            startedBonus = beginBonus(ev.type);
            state.activeNavi = null;
            return { type: ev.type, payout: 0, naviMissed, startedBonus, completedBonus, artAddG, artDoorPlan, doorPlan, sumoEvent, bonusEvent: null, bonusExtra };
        }

        if (ev.type === 'BELL' && state.stage === 'ART' && !naviMissed) payout = CONFIG.ART.BELL_PAYOUT;
        if (ev.type === 'REPLAY') state.freeSpin = true;
        state.medals += payout;
        state.lastPayout = payout;

        const stCfg = CONFIG.SETTINGS[state.setting] || CONFIG.SETTINGS[6];
        if (state.stage === 'ART') {
            const addRule = CONFIG.ART.ADD_RULES[ev.type];
            if (addRule) {
                const hit = Math.random() < addRule.prob;
                const g = hit ? addRule.options[Math.floor(Math.random() * addRule.options.length)] : 0;
                if (hit || Math.random() < 0.45) {
                    artDoorPlan = { addG: g, sourceFlag: ev.type };
                }
            }
            if (!state.carriedBonus) {
                state.artRemainG = Math.max(0, state.artRemainG - 1);
                if (state.artRemainG === 0 && (!artDoorPlan || artDoorPlan.addG === 0)) {
                    const next = CONFIG.NORMAL_STAGES[Math.floor(Math.random() * CONFIG.NORMAL_STAGES.length)];
                    doorPlan = { mode: 'LEVER', willSwitch: true, targetStage: next, reason: `👑 HAMER RUSH終了 → ${CONFIG.STAGES[next].label}` };
                }
            }
        } else if (!state.carriedBonus) {
            if (state.stage === 'CZ') {
                if (state.stageGames > CONFIG.STAGES.CZ.guaranteeGames && ev.type === 'REPLAY' && Math.random() < CONFIG.STAGES.CZ.fallReplayProb) {
                    const next = CONFIG.NORMAL_STAGES[Math.floor(Math.random() * CONFIG.NORMAL_STAGES.length)];
                    doorPlan = { mode: 'LEVER', willSwitch: true, targetStage: next, reason: `🌲 覚醒アリサゾーン終了 → ${CONFIG.STAGES[next].label}` };
                }
            } else if (state.stage === 'TRAINING') {
                if (state.sumoBattle.active) {
                    state.sumoBattle.round++;
                    const isFinal = state.sumoBattle.round >= state.sumoBattle.maxRounds;
                    if (isFinal) {
                        const won = state.sumoBattle.willWin;
                        state.sumoBattle.active = false;
                        sumoEvent = won ? 'SUCCESS' : 'FAIL';
                        if (won) doorPlan = { mode: 'PUSH', willSwitch: true, targetStage: 'CZ', reason: '🏆 ぶつかり稽古達成!! 覚醒アリサゾーン突入!!' };
                    } else if (state.sumoBattle.round >= 2 && !state.sumoBattle.willWin && Math.random() < 0.45) {
                        state.sumoBattle.active = false;
                        sumoEvent = 'FAIL';
                    } else {
                        sumoEvent = 'CONTINUE';
                    }
                } else if (state.stageGames >= CONFIG.STAGES.TRAINING.maxGames) {
                    const next = CONFIG.NORMAL_STAGES[Math.floor(Math.random() * CONFIG.NORMAL_STAGES.length)];
                    doorPlan = { mode: 'LEVER', willSwitch: true, targetStage: next, reason: `🌲 稽古終了 → ${CONFIG.STAGES[next].label}` };
                }
            } else {
                if ((ev.type === 'WATERMELON' || ev.type === 'CHANCE') && Math.random() < stCfg.wmTraining) {
                    doorPlan = { mode: 'PUSH', willSwitch: true, targetStage: 'TRAINING', reason: '🔥 稽古ステージ（白花田部屋）突入!!' };
                } else if ((ev.type === 'CHERRY' || ev.type === 'CHANCE') && Math.random() < CONFIG.DOOR.FAKE_TEASE_PROB) {
                    doorPlan = { mode: 'PUSH', willSwitch: false, targetStage: null, reason: '💨 ガセ扉：元のステージのまま' };
                } else if (state.stageGames >= 18 && Math.random() < 0.25) {
                    const others = CONFIG.NORMAL_STAGES.filter(s => s !== state.stage);
                    const next = others[Math.floor(Math.random() * others.length)];
                    doorPlan = { mode: 'LEVER', willSwitch: true, targetStage: next, reason: `🚪 ステージ移動 → ${CONFIG.STAGES[next].label}` };
                }
            }
        }

        state.activeNavi = null;
        return { type: ev.type, payout, naviMissed, startedBonus, completedBonus, artAddG, artDoorPlan, doorPlan, sumoEvent, bonusEvent: null, bonusExtra };
    }

    function tick(dt, onSpinFinalized) {
        let anySpin = false;
        for (let r = 0; r < 3; r++) {
            const reel = state.reels[r];
            if (reel.bounceTimer > 0) reel.bounceTimer = Math.max(0, reel.bounceTimer - dt);
            if (!reel.spinning) continue;
            anySpin = true;
            reel.speed = Math.min(CONFIG.REEL_SPEED_CPS, reel.speed + (CONFIG.REEL_SPEED_CPS / 0.15) * dt);
            const step = reel.speed * dt;
            if (reel.stopping) {
                const dist = mod(reel.pos - reel.targetPos);
                if (dist <= step || dist > LEN - 0.5) {
                    reel.pos = reel.targetPos;
                    reel.spinning = false;
                    reel.stopping = false;
                    reel.speed = 0;
                    reel.bounceTimer = 0.095;
                } else {
                    reel.pos = mod(reel.pos - step);
                }
            } else {
                reel.pos = mod(reel.pos - step);
            }
        }
        if (state.isSpinning && !anySpin && typeof onSpinFinalized === 'function') {
            onSpinFinalized(finalizeSpin());
        }
    }

    return {
        state,
        getWindowSymbols, isRegLine, isTricolorReachLine, computeStopTarget, evaluateGrid,
        rollFlag, setStage, addArtGames, beginBonus, resolveBonus514Door,
        resolveBonusCompletion, closeBonusResult, startSpin, requestStop, tick
    };
})();