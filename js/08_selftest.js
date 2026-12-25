'use strict';

window.YSlot = window.YSlot || {};

window.YSlot.SelfTest = (() => {
    const CONFIG = window.YSlot.CONFIG;
    const SlotEngine = window.YSlot.SlotEngine;
    const DoorController = window.YSlot.DoorController;

    function simStop(starts, flag) {
        const fixed = [null, null, null];
        for (let r = 0; r < 3; r++) {
            fixed[r] = SlotEngine.getWindowSymbols(r, SlotEngine.computeStopTarget(r, starts[r], fixed, flag));
        }
        return fixed;
    }

    function runAll() {
        const results = [];
        const push = (name, ok, detail) => results.push({ name, ok, detail });

        const valid = new Set(CONFIG.SYMBOLS);
        const t1 = CONFIG.REEL_STRIPS.length === 3 && CONFIG.REEL_STRIPS.every(s => s.length === 21 && s.every(x => valid.has(x)));
        push('1. 21コマ配列整合性（全7図柄・BARなし）', t1, t1 ? '3リール×21コマ・全7図柄OK' : '配列不正');

        const misses = [];
        for (const flag of ['BELL', 'REPLAY', 'WATERMELON']) {
            for (let p = 0; p < 21; p++) {
                if (SlotEngine.evaluateGrid(simStop([p, (p + 5) % 21, (p + 10) % 21], flag), flag).type !== flag) misses.push(`${flag}@${p}`);
            }
        }
        push('2. 小役3種 全63通り 4コマ引き込みチェック', misses.length === 0, misses.length === 0 ? '63/63 全通過（取りこぼし0）' : `取りこぼし ${misses.length}件`);

        const gReg = simStop([0, 2, 6], 'REG');
        const regOk = SlotEngine.evaluateGrid(gReg, 'REG').type === 'REG' && !CONFIG.PAYLINES.some(l => SlotEngine.isTricolorReachLine([0, 1, 2].map(r => gReg[r][l.rows[r]])));
        push('3. 異色7 REG（赤-赤-白固定）＆リーチ目非衝突', regOk, regOk ? '赤7-赤7-白7 入賞OK / 非衝突OK' : '異色7異常');

        const gReach = simStop([0, 3, 16], 'REACH');
        const reachOk = SlotEngine.evaluateGrid(gReach, 'REACH').type === 'REACH' && !CONFIG.PAYLINES.some(l => SlotEngine.isRegLine([0, 1, 2].map(r => gReach[r][l.rows[r]])));
        push('4. トリコロールリーチ目（赤・白・青）＆REG非衝突', reachOk, reachOk ? '3色7リーチ目停止OK / 非衝突OK' : 'リーチ目異常');

        let bad = 0;
        for (let p = 0; p < 21; p++) for (let d = 0; d < 5; d++) {
            const g = simStop([p, (p + d + 3) % 21, (p + (d + 3) * 2) % 21], 'NONE');
            if (g[0][0] === 'CHERRY' || g[0][1] === 'CHERRY' || g[0][2] === 'CHERRY') bad++;
            for (const l of CONFIG.PAYLINES) {
                const s = [0, 1, 2].map(r => g[r][l.rows[r]]);
                if ((s[0] === s[1] && s[1] === s[2]) || SlotEngine.isRegLine(s) || SlotEngine.isTricolorReachLine(s)) bad++;
            }
        }
        push('5. ハズレ105通り 誤入賞・枠内チェリーゼロ', bad === 0, bad === 0 ? '105/105 誤入賞ゼロ' : `誤入賞 ${bad}件`);

        const c = { PBIG: 0, SBIG: 0, BIG: 0, REG: 0, BELL: 0, REPLAY: 0 };
        for (let i = 0; i < 10000; i++) { const f = SlotEngine.rollFlag(6, null, 'SUBURBS', null); if (f in c) c[f]++; }
        push('6. 10,000G 設定6 抽選チェック', c.BELL > 800 && c.REPLAY > 800 && (c.BIG + c.SBIG + c.REG) > 10, `青7:${c.PBIG} 白7:${c.SBIG} 赤7:${c.BIG} 異色:${c.REG} ベル:${c.BELL}`);

        let czP = 0, artP = 0;
        for (let i = 0; i < 5000; i++) {
            if (SlotEngine.rollFlag(6, null, 'CZ', null) === 'PBIG') czP++;
            if (SlotEngine.rollFlag(6, null, 'ART', null) === 'PBIG') artP++;
        }
        push('7. 青7プレミア抽選ガード（CZ/ART禁止）', czP === 0 && artP === 0, `CZ(5000G)=${czP} / ART(5000G)=${artP}`);

        const snap = { ...SlotEngine.state, inBonus: null, bonusResult: null };
        SlotEngine.setStage('ART', { artGames: 17 });
        SlotEngine.beginBonus('BIG');
        const savedOk = SlotEngine.state.artSavedRemainG === 17;
        SlotEngine.state.inBonus.totalPayout = 333;
        const comp = SlotEngine.resolveBonusCompletion();
        SlotEngine.closeBonusResult();
        const t8 = savedOk && comp && comp.nextStage === 'ART' && comp.resumeArtG === 17 && SlotEngine.state.stage === 'ART' && SlotEngine.state.artRemainG === 17;
        Object.assign(SlotEngine.state, snap);
        push('8. ART残G温存→BIG333枚→復帰チェック', t8, t8 ? '残17G温存→BIG333枚→ART残17G復帰 OK' : '復帰ロジック異常');

        const cz = CONFIG.STAGES.CZ;
        push('9. 覚醒アリサゾーン 20G保証＆リプ転落設定', cz.guaranteeGames === 20 && cz.fallReplayProb > 0, `保証${cz.guaranteeGames}G ＋ 21G以降リプ${Math.round(cz.fallReplayProb * 100)}%転落`);

        DoorController.resetImmediate();
        const started1 = DoorController.transition({ mode: 'PUSH', willSwitch: false });
        const blocked2 = !DoorController.transition({ mode: 'LEVER', willSwitch: true });
        const busyOk = DoorController.isBusy();
        DoorController.resetImmediate();
        const idleOk = !DoorController.isBusy();
        push('10. VSシャッター扉 多重起動ガード＆ガセ非切替', started1 && blocked2 && busyOk && idleOk, (started1 && blocked2 && busyOk && idleOk) ? '起動中ブロック・IDLE復帰 OK' : '扉ステート異常');

        return { allPassed: results.every(r => r.ok), results };
    }

    return { runAll };
})();