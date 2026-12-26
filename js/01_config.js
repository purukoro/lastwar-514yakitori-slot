'use strict';

window.YSlot = window.YSlot || {};

const CONFIG = window.YSlot.CONFIG = {
    APP_MODE: 'PROD', // 公開時は 'PROD' に変更するとDEVツールバー・強制パネル・診断を自動非表示

    LAYOUT: {
        // 液晶（ケースの奥）
        lcd:       { top: 27.0, left: 13.5, width: 73.0, height: 21.3 },
        // リール（上端が金枠に隠れないよう少し下げて高さを調整）
        reels:     { top: 49.3, left: 12.2, width: 75.6, height: 15.6 },
        // クレジット・ペイアウトLED
        ledCr:     { top: 67.3, left: 13.8, width: 21.4, height: 3.4 },
        ledPay:    { top: 67.3, left: 65.2, width: 21.4, height: 3.4 },
        // BET（枠内に収まるよう一回り縮小）・PUSH・BONUS告知ランプ
        btnBet:    { top: 73.0, left: 15.6, width: 17.4, height: 3.0 },
        btnPush:   { top: 68.0, left: 40.5, width: 19.5, height: 8.0 },
        bonusLamp: { top: 72.6, left: 67.6, width: 16.6, height: 3.8 },
        // レバー・ストップボタン3つ（右側の隙間を埋めるよう少し右へ補正）
        lever:     { top: 79.55, left: 13.95, width: 12.5, height: 7.0 },
        stops: [
            { top: 79.1, left: 32.75, width: 14.0, height: 7.8 },
            { top: 79.1, left: 51.25, width: 14.0, height: 7.8 },
            { top: 79.1, left: 70.1, width: 14.0, height: 7.8 }
        ]
    },


    REEL_SPEED_CPS: 21.5,
    MAX_SLIP: 4,
    SYMBOLS: ['BLUE7', 'WHITE7', 'RED7', 'REPLAY', 'BELL', 'WATERMELON', 'CHERRY'],

    // 青7目印 新21コマ配列（左:白→赤＆青単体 / 中右:赤→白＆青単体 / 左8:🍒→9:🍉→10:🔵）
    REEL_STRIPS: [
        ['WHITE7','RED7','BELL','REPLAY','WATERMELON','BELL','REPLAY','WATERMELON','CHERRY','WATERMELON','BLUE7','BELL','REPLAY','WATERMELON','BELL','REPLAY','WATERMELON','BELL','REPLAY','WATERMELON','BELL'],
        ['WATERMELON','REPLAY','BELL','RED7','WHITE7','WATERMELON','REPLAY','BELL','WATERMELON','REPLAY','BELL','WATERMELON','REPLAY','BELL','BLUE7','WATERMELON','REPLAY','BELL','WATERMELON','REPLAY','BELL'],
        ['REPLAY','WATERMELON','BELL','REPLAY','WATERMELON','BELL','RED7','WHITE7','REPLAY','WATERMELON','BELL','REPLAY','WATERMELON','BELL','REPLAY','WATERMELON','BELL','BLUE7','REPLAY','WATERMELON','BELL']
    ],

    PAYLINES: [
        { name: '中段', rows: [1,1,1] },
        { name: '上段', rows: [0,0,0] },
        { name: '下段', rows: [2,2,2] },
        { name: '右下がり', rows: [0,1,2] },
        { name: '右上がり', rows: [2,1,0] }
    ],

    BONUSES: {
        PBIG: {
            type: 'PBIG', name: '任侠BONUS (青7)', short: '任侠BONUS',
            maxPayout: 893, payoutPerGame: 12, isReg: false, has514Door: false,
            voicePreset: 'char2', voiceLabel: '男性',
            getSlot: 'get_bonus_pbig', bgSlot: 'bg_bonus_pbig', endSlot: 'end_bonus_pbig',
            mockCls: 'pbig', border: '#60a5fa', text: '#bfdbfe',
            bg: 'radial-gradient(circle at 50% 42%,#1d4ed8 0%,#1e3a8a 45%,#020617 86%)'
        },
        SBIG: {
            type: 'SBIG', name: 'プリズムマジック (白7)', short: 'プリズムマジック',
            maxPayout: 514, payoutPerGame: 12, isReg: false, has514Door: true,
            voicePreset: 'char1', voiceLabel: '茶髪ショート',
            getSlot: 'get_bonus_sbig', bgSlot: 'bg_bonus_sbig', endSlot: 'end_bonus_sbig',
            mockCls: 'sbig', border: '#fde047', text: '#fef08a',
            bg: 'radial-gradient(circle at 50% 42%,#7c3aed 0%,#c026d3 36%,#1e1b4b 82%)'
        },
        BIG: {
            type: 'BIG', name: 'BIG BONUS (赤7)', short: 'BIG BONUS',
            maxPayout: 333, payoutPerGame: 12, isReg: false, has514Door: true,
            voicePreset: 'char3', voiceLabel: '紫ロング',
            getSlot: 'get_bonus_big', bgSlot: 'bg_bonus_big', endSlot: 'end_bonus_big',
            mockCls: 'big', border: '#f87171', text: '#fecaca',
            bg: 'radial-gradient(circle at 50% 42%,#dc2626 0%,#991b1b 46%,#290909 86%)'
        },
        REG: {
            type: 'REG', name: 'REG (異色 赤-赤-白)', short: '異色REG',
            maxPayout: 88, payoutPerGame: 15, isReg: true, has514Door: false,
            voicePreset: null, voiceLabel: '音声なし',
            getSlot: 'get_bonus_reg', bgSlot: 'bg_bonus_reg', endSlot: 'end_bonus_reg',
            mockCls: 'reg', border: '#fbbf24', text: '#fde68a',
            bg: 'radial-gradient(circle at 50% 42%,#b45309 0%,#78350f 48%,#1c1917 86%)'
        }
    },

    BONUS_FLOW: {
        GET_LOCK_MS: 1000,
        END_LOCK_MS: 1000,
        REG_NAVI_PROB: 0.35,
        BIG_CHERRY_PROB: 0.05,
        BIG_WATERMELON_PROB: 0.05,
        BIG_NAVI_PROB: 0.30,
        RARE_DOOR_PROB: 0.35,
        CZ_PROB_PUSH: 0.22,
        CZ_PROB_SECRET: 0.015
    },

    TIMING: {
        WAIT_MS_DEFAULT: 2800,
        ACCEL_LOCK_MS: 450,
        STOP_INTERVAL_MS: 250
    },
    VOLUME_DEFAULTS: {
        bgm: 0.05,
        movie: 0.20,
        voice: 0.15,
        se: 0.45
    },

    VOICE_PRESETS: {
        char3: { label: '紫ロング (0:08〜)',     right: { start: 8.00, dur: 0.90 }, left: { start: 8.95, dur: 0.90 }, center: { start: 9.85, dur: 0.90 }, win: { start: 10.75, dur: 1.25 } },
        char1: { label: '茶髪ショート (0:00〜)', right: { start: 0.05, dur: 0.90 }, left: { start: 1.00, dur: 0.95 }, center: { start: 2.00, dur: 0.95 }, win: { start: 2.95, dur: 1.05 } },
        char2: { label: '男性 (0:04〜)',         right: { start: 4.05, dur: 0.85 }, left: { start: 5.00, dur: 0.90 }, center: { start: 5.95, dur: 0.90 }, win: { start: 6.85, dur: 1.15 } }
    },
    REEL_VOICE_KEYS: ['left', 'center', 'right'],

    PBIG_PREMIER_PROB: 1 / 800,
    NAVI_ORDERS: [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]],
    NORMAL_STAGES: ['SUBURBS', 'DESERT', 'SNOW'],

    STAGES: {
        SUBURBS:  { label: '🌲 郊外ステージ（通常）',       cls: 'text-emerald-300', isNormal: true,  bgSlot: 'bg_suburbs',  bg: 'radial-gradient(circle at 50% 45%, #065f46 0%, #0f172a 78%)', bonusBoost: 1.0 },
        DESERT:   { label: '🏜️ 砂漠ステージ（通常）',       cls: 'text-amber-300',   isNormal: true,  bgSlot: 'bg_desert',   bg: 'radial-gradient(circle at 50% 45%, #b45309 0%, #1c1917 78%)', bonusBoost: 1.05 },
        SNOW:     { label: '❄️ 雪国ステージ（通常）',       cls: 'text-sky-200',     isNormal: true,  bgSlot: 'bg_snow',     bg: 'radial-gradient(circle at 50% 45%, #0369a1 0%, #0f172a 78%)', bonusBoost: 1.1 },
        TRAINING: { label: '🔥 稽古ステージ（白花田部屋）', cls: 'text-yellow-300',  isNormal: false, bgSlot: 'bg_training', bg: 'radial-gradient(circle at 50% 45%, #9a3412 0%, #2b0f06 78%)', bonusBoost: 1.35, maxGames: 20 },
        CZ:       { label: '✨ 覚醒アリサゾーン（CZ）',     cls: 'text-fuchsia-300', isNormal: false, bgSlot: 'bg_cz',       bg: 'radial-gradient(circle at 50% 45%, #86198f 0%, #2e1065 78%)', bonusBoost: 2.5, guaranteeGames: 20, fallReplayProb: 0.28, loopStartSec: 8.0 },
        ART:      { label: '👑 HAMER RUSH（ART）',          cls: 'text-yellow-200',  isNormal: false, bgSlot: 'bg_art',      bg: 'radial-gradient(circle at 50% 45%, #a16207 0%, #7f1d1d 78%)', bonusBoost: 1.2 }
    },

    DOOR: { CLOSE_MS: 360, OPEN_MS: 460, FAKE_TEASE_PROB: 0.32 },

    ART: {
        INIT_GAMES: 30,
        BELL_PROB: 0.38,
        BELL_PAYOUT: 12,
        ADD_RULES: {
            WATERMELON: { prob: 0.60, options: [10,10,20,30] },
            CHERRY:     { prob: 0.70, options: [10,20,20,30] },
            CHANCE:     { prob: 1.00, options: [20,30,30,50] }
        }
    },

    SETTINGS: {
        1: { sbig: 1/750, big: 1/380, reg: 1/420, bell: 1/8.8, replay: 1/7.3, cherry: 1/30, watermelon: 1/36, chance: 1/68, wmTraining: 0.22, trainToCz: 0.14, bonusToCz: 0.10 },
        2: { sbig: 1/690, big: 1/355, reg: 1/390, bell: 1/8.6, replay: 1/7.3, cherry: 1/29, watermelon: 1/35, chance: 1/65, wmTraining: 0.24, trainToCz: 0.15, bonusToCz: 0.12 },
        3: { sbig: 1/630, big: 1/330, reg: 1/360, bell: 1/8.4, replay: 1/7.3, cherry: 1/28, watermelon: 1/34, chance: 1/63, wmTraining: 0.26, trainToCz: 0.16, bonusToCz: 0.14 },
        4: { sbig: 1/580, big: 1/305, reg: 1/330, bell: 1/8.2, replay: 1/7.3, cherry: 1/27, watermelon: 1/32, chance: 1/60, wmTraining: 0.28, trainToCz: 0.18, bonusToCz: 0.18 },
        5: { sbig: 1/530, big: 1/280, reg: 1/305, bell: 1/8.0, replay: 1/7.3, cherry: 1/26, watermelon: 1/31, chance: 1/58, wmTraining: 0.30, trainToCz: 0.20, bonusToCz: 0.20 },
        6: { sbig: 1/480, big: 1/260, reg: 1/280, bell: 1/7.8, replay: 1/7.3, cherry: 1/25, watermelon: 1/30, chance: 1/55, wmTraining: 0.34, trainToCz: 0.22, bonusToCz: 0.24 }
    },

    FLAG_LABELS: {
        NONE: 'ハズレ', REPLAY: 'リプレイ', BELL: 'ベル',
        WATERMELON: 'スイカ', CHERRY: 'チェリー', CHANCE: 'チャンス目',
        REACH: 'リーチ目', REG: '異色REG', BIG: '赤7 BIG', SBIG: '白7 SBIG', PBIG: '青7 PBIG'
    },

    SUPPLY_COLORS: [
        { col: 0, key: 'WHITE',  name: '白', flag: 'NONE',       fill: '#e2e8f0', stroke: '#64748b', para: '#f8fafc' },
        { col: 1, key: 'BLUE',   name: '青', flag: 'REPLAY',     fill: '#2563eb', stroke: '#1e3a8a', para: '#38bdf8' },
        { col: 2, key: 'YELLOW', name: '黄', flag: 'BELL',       fill: '#eab308', stroke: '#854d0e', para: '#fde047' },
        { col: 3, key: 'GREEN',  name: '緑', flag: 'WATERMELON', fill: '#16a34a', stroke: '#14532d', para: '#4ade80' },
        { col: 4, key: 'RED',    name: '赤', flag: 'CHERRY',     fill: '#dc2626', stroke: '#7f1d1d', para: '#f87171' }
    ],

    MEDIA_SLOTS: [
        { id: 'sym_blue7',        label: '青7図柄',      match: /^(sym|symbol|reel)[_-]?(blue7|pbig|blue)/i },
        { id: 'sym_white7',       label: '白7図柄',      match: /^(sym|symbol|reel)[_-]?(white7|sbig|white)/i },
        { id: 'sym_red7',         label: '赤7図柄',      match: /^(sym|symbol|reel)[_-]?(red7|big|red)/i },
        { id: 'sym_replay',       label: 'リプ図柄',     match: /^(sym|symbol|reel)[_-]?(replay|rep)/i },
        { id: 'sym_bell',         label: 'ベル図柄',     match: /^(sym|symbol|reel)[_-]?bell/i },
        { id: 'sym_watermelon',   label: 'スイカ図柄',   match: /^(sym|symbol|reel)[_-]?(watermelon|suika|wm)/i },
        { id: 'sym_cherry',       label: 'チェリー図柄', match: /^(sym|symbol|reel)[_-]?cherry/i },
        { id: 'btn_push_514',     label: '514丸PUSH',    match: /^(btn[_-]?)?push[_-]?514$|^514[_-]?push$/i },
        { id: 'push_btn',         label: '筐体PUSH',     match: /^(hw[_-]?)?push[_-]?(btn|button)?$/i },
        { id: 'stop_buttons',     label: '3連ストップ',  match: /^stop[_-]?(buttons?|btns?)$/i },
        { id: 'lever_btn',        label: '筐体レバー',   match: /^(hw[_-]?)?lever([_-]?(btn|button))?$/i },
        { id: 'bet_btn',          label: '筐体BET',      match: /^(hw[_-]?)?bet([_-]?(btn|button))?$/i },
        { id: 'bonus_lamp',       label: 'BONUSランプ',  match: /^(bonus[_-]?lamp|lamp[_-]?bonus|gogo[_-]?lamp|kokuchi[_-]?lamp)$/i },
        { id: 'cabinet_skin',     label: '筐体スキン',   match: /^(cabinet|frame|skin)([_-]?(skin|bg|frame))?$/i },
        { id: 'bg_suburbs',       label: '郊外BG',       match: /^bg[_-]?(suburbs|normal)/i },
        { id: 'bg_desert',        label: '砂漠BG',       match: /^bg[_-]?desert/i },
        { id: 'bg_snow',          label: '雪国BG',       match: /^bg[_-]?snow/i },
        { id: 'bg_training',      label: '稽古BG',       match: /^bg[_-]?train/i },
        { id: 'bg_cz',            label: 'R6/覚醒BG',    match: /^bg[_-]?(cz|r6|arisa|alisa)/i },
        { id: 'intro_cz',         label: 'CZ突入動画',   match: /^intro[_-]?(cz|r6|arisa|alisa)/i },
        { id: 'bg_art',           label: 'ART BG',       match: /^bg[_-]?(art|rush|hamer)/i },
        { id: 'hamer_rush_voice', label: 'ART突入ボイス', match: /^(hamer[_-]?rush[_-]?voice|art[_-]?voice)/i },
        { id: 'hero_train',       label: '腕立て豚',     match: /^hero[_-]?train/i },
        { id: 'hero',             label: '並走豚',       match: /^(hero|pig|buta)$/i },
        { id: 'pet_hint',         label: 'チワワ示唆',   match: /^pet[_-]?hint/i },
        { id: 'pet',              label: '並走チワワ',   match: /^(pet|chihuahua|dog)$/i },
        { id: 'supply_boxes',     label: '補給物資',     match: /^supply/i },
        { id: 'oyakata_train',    label: '見守り親方',   match: /^oyakata[_-]?train/i },
        { id: 'oyakata_hint',     label: '親方示唆',     match: /^oyakata[_-]?(hint|ask|start|normal)/i },
        { id: 'oyakata_win',      label: '親方成功',     match: /^oyakata[_-]?(win|ok|success)/i },
        { id: 'oyakata_fail',     label: '親方失敗',     match: /^oyakata[_-]?(fail|miss|sad)/i },
        { id: 'oyakata',          label: '親方シート',   match: /^oyakata$/i },
        { id: 'talk_icons',       label: '会話アイコン', match: /^talk[_-]?icon/i },
        { id: 'chan_icon',        label: 'チャン顔',     match: /^chan/i },
        { id: 'ema_icon',         label: 'えま顔',       match: /^ema/i },
        { id: 'sumo_start',       label: 'ぶつかり開始', match: /^sumo[_-]?start/i },
        { id: 'sumo_continue',    label: 'ぶつかり継続', match: /^sumo[_-]?cont/i },
        { id: 'sumo_fail',        label: 'ぶつかり失敗', match: /^sumo[_-]?fail/i },
        { id: 'sumo_success',     label: 'ぶつかり達成', match: /^sumo[_-]?(success|win)/i },
        { id: 'door_vs',          label: 'VS扉',         match: /^(door|shutter|vs[_-]?door)/i },
        { id: 'thumb_r6',         label: 'R6サムネ',     match: /^(thumb[_-]?)?(r6|cz)([_-]?(thumb|zone))?$/i },
        { id: 'navi_voice',       label: 'ナビ音声動画', match: /^(navi[_-]?voice|voice[_-]?navi|bell[_-]?voice)/i },
        { id: 'voice_left',       label: '左ボイス',     match: /^voice[_-]?(left|hidari)$/i },
        { id: 'voice_center',     label: '中ボイス',     match: /^voice[_-]?(center|mid|naka)$/i },
        { id: 'voice_right',      label: '右ボイス',     match: /^voice[_-]?(right|migi)$/i },
        { id: 'voice_win',        label: '成功ボイス',   match: /^voice[_-]?(win|ok|get)$/i },
        { id: 'navi_1',           label: 'ナビ①',        match: /^(navi|nav)[_-]?1$/i },
        { id: 'navi_2',           label: 'ナビ②',        match: /^(navi|nav)[_-]?2$/i },
        { id: 'navi_3',           label: 'ナビ③',        match: /^(navi|nav)[_-]?3$/i },
        { id: 'cutin_excl1',      label: '「！」ﾁｪﾘｰ',    match: /^(cutin[_-]?)?(excl|mark)[_-]?1$|^(aim|cutin)[_-]?cherry$/i },
        { id: 'cutin_excl2',      label: '「！！」ｽｲｶ',   match: /^(cutin[_-]?)?(excl|mark)[_-]?2$|^(aim|cutin)[_-]?(watermelon|suika)$/i },
        { id: 'intro_bonus_pbig', label: '青7プレミア',  match: /^(intro|premier|freeze)[_-]?(bonus[_-]?)?(pbig|blue7|ninkyo)$/i },
        { id: 'get_bonus_reg',    label: 'REG入賞',      match: /^(get|kakutei|start)[_-]?(bonus[_-]?)?reg$/i },
        { id: 'end_bonus_reg',    label: 'REG終了',      match: /^(end|finish|result)[_-]?(bonus[_-]?)?reg$/i },
        { id: 'get_bonus_big',    label: '赤7入賞',      match: /^(get|kakutei|start)[_-]?(bonus[_-]?)?(big|red7|red)$/i },
        { id: 'end_bonus_big',    label: '赤7終了',      match: /^(end|finish|result)[_-]?(bonus[_-]?)?(big|red7|red)$/i },
        { id: 'get_bonus_sbig',   label: '白7入賞',      match: /^(get|kakutei|start)[_-]?(bonus[_-]?)?(sbig|white7|prism)$/i },
        { id: 'end_bonus_sbig',   label: '白7終了',      match: /^(end|finish|result)[_-]?(bonus[_-]?)?(sbig|white7|prism)$/i },
        { id: 'get_bonus_pbig',   label: '青7入賞',      match: /^(get|kakutei|start)[_-]?(bonus[_-]?)?(pbig|blue7|ninkyo)$/i },
        { id: 'end_bonus_pbig',   label: '青7終了',      match: /^(end|finish|result)[_-]?(bonus[_-]?)?(pbig|blue7|ninkyo)$/i },
        { id: 'bg_bonus_reg',     label: 'REG背景',      match: /^(bg[_-]?)?(bonus[_-]?)?reg$/i },
        { id: 'bg_bonus_big',     label: '赤7背景',      match: /^(bg[_-]?)?(bonus[_-]?)?(big|red7|red)$/i },
        { id: 'bg_bonus_sbig',    label: '白7背景',      match: /^(bg[_-]?)?(bonus[_-]?)?(sbig|prism|white7)$/i },
        { id: 'bg_bonus_pbig',    label: '青7背景',      match: /^(bg[_-]?)?(bonus[_-]?)?(pbig|ninkyo|blue7)$/i },
        { id: 'bg_bonus',         label: '共通ボナBG',   match: /^(bg[_-]?bonus|bonus[_-]?bg)$/i }
    ]
};