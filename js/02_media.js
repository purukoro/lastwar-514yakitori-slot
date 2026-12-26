'use strict';

window.YSlot = window.YSlot || {};

window.YSlot.MediaManager = (() => {
    const CONFIG = window.YSlot.CONFIG;
    const AudioEngine = window.YSlot.AudioEngine;

    const SVG_MAP = {
        BLUE7:      `<svg viewBox="0 0 80 60"><text x="40" y="48" text-anchor="middle" font-size="48" font-weight="900" font-style="italic" fill="#2563eb" stroke="#facc15" stroke-width="3.2">7</text><circle cx="56" cy="14" r="3" fill="#93c5fd"/></svg>`,
        WHITE7:     `<svg viewBox="0 0 80 60"><text x="40" y="48" text-anchor="middle" font-size="48" font-weight="900" font-style="italic" fill="#f8fafc" stroke="#b45309" stroke-width="3.2">7</text><circle cx="56" cy="14" r="3" fill="#fde047"/></svg>`,
        RED7:       `<svg viewBox="0 0 80 60"><text x="40" y="48" text-anchor="middle" font-size="48" font-weight="900" font-style="italic" fill="#ef4444" stroke="#450a0a" stroke-width="3">7</text></svg>`,
        REPLAY:     `<svg viewBox="0 0 80 60"><circle cx="40" cy="30" r="21" fill="#0284c7" stroke="#0c4a6e" stroke-width="3"/><text x="40" y="36" text-anchor="middle" font-size="15" font-weight="900" fill="#e0f2fe">REP</text></svg>`,
        BELL:       `<svg viewBox="0 0 80 60"><path d="M40 8 C24 8 18 22 16 40 L64 40 C62 22 56 8 40 8 Z" fill="#facc15" stroke="#854d0e" stroke-width="3"/><circle cx="40" cy="46" r="6" fill="#ca8a04"/></svg>`,
        WATERMELON: `<svg viewBox="0 0 80 60"><circle cx="40" cy="30" r="21" fill="#16a34a" stroke="#14532d" stroke-width="3"/><path d="M30 11 Q24 30 30 49 M40 9 V51 M50 11 Q56 30 50 49" stroke="#052e16" stroke-width="3" fill="none"/></svg>`,
        CHERRY:     `<svg viewBox="0 0 80 60"><path d="M28 34 Q38 12 46 10 Q48 22 52 34" fill="none" stroke="#15803d" stroke-width="3"/><circle cx="28" cy="40" r="11.5" fill="#e11d48" stroke="#881337" stroke-width="2.5"/><circle cx="52" cy="40" r="11.5" fill="#e11d48" stroke="#881337" stroke-width="2.5"/></svg>`,
        CHANCE:     `<svg viewBox="0 0 80 60"><polygon points="40,5 49,23 69,25 54,38 58,57 40,47 22,57 26,38 11,25 31,23" fill="#a855f7" stroke="#facc15" stroke-width="3"/><text x="40" y="36" text-anchor="middle" font-size="11" font-weight="900" fill="#fef08a">CH!</text></svg>`,
        BIG:        `<svg viewBox="0 0 80 60"><text x="40" y="48" text-anchor="middle" font-size="48" font-weight="900" font-style="italic" fill="#ef4444" stroke="#facc15" stroke-width="3">7</text></svg>`
    };

    const SYM_SLOT_MAP = {
        BLUE7: 'sym_blue7', WHITE7: 'sym_white7', RED7: 'sym_red7',
        REPLAY: 'sym_replay', BELL: 'sym_bell', WATERMELON: 'sym_watermelon',
        CHERRY: 'sym_cherry', BIG: 'sym_red7', SBIG: 'sym_white7', PBIG: 'sym_blue7'
    };

    const DEFAULT_DOOR_SVG = `<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" class="door-media"><defs><linearGradient id="dRed" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#991b1b"/><stop offset="50%" stop-color="#b91c1c"/><stop offset="100%" stop-color="#450a0a"/></linearGradient><linearGradient id="dBlue" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1e3a8a"/><stop offset="50%" stop-color="#1d4ed8"/><stop offset="100%" stop-color="#0f172a"/></linearGradient><linearGradient id="dGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fef9c3"/><stop offset="45%" stop-color="#facc15"/><stop offset="100%" stop-color="#a16207"/></linearGradient></defs><polygon points="0,0 912,0 688,900 0,900" fill="url(#dRed)"/><polygon points="912,0 1600,0 1600,900 688,900" fill="url(#dBlue)"/><rect x="24" y="24" width="1552" height="852" rx="18" fill="none" stroke="#475569" stroke-width="34"/><rect x="74" y="74" width="1452" height="752" rx="14" fill="none" stroke="url(#dGold)" stroke-width="10" opacity="0.85"/><line x1="912" y1="0" x2="688" y2="900" stroke="#e0f2fe" stroke-width="12"/><circle cx="400" cy="450" r="155" fill="#450a0a" stroke="url(#dGold)" stroke-width="16"/><text x="400" y="490" text-anchor="middle" font-size="135">🤠</text><circle cx="1200" cy="450" r="155" fill="#0f172a" stroke="url(#dGold)" stroke-width="16"/><text x="1200" y="490" text-anchor="middle" font-size="135">🐺</text><text x="800" y="535" text-anchor="middle" font-family="Inter,sans-serif" font-size="250" font-weight="900" font-style="italic" fill="url(#dGold)" stroke="#451a03" stroke-width="16" paint-order="stroke">VS</text></svg>`;

    const store = {};
    let skinUrl = null;

    function matchSlot(fileName) {
        const stem = fileName.replace(/\.[^.]+$/, '');
        return CONFIG.MEDIA_SLOTS.find(s => s.match.test(stem)) || null;
    }

    function buildSupplyBoxCrops(slotId, img) {
        const w = img.naturalWidth, h = img.naturalHeight;
        const src = document.createElement('canvas');
        src.width = w; src.height = h;
        const sctx = src.getContext('2d', { willReadFrequently: true });
        sctx.drawImage(img, 0, 0);
        const data = sctx.getImageData(0, 0, w, h).data;

        const isAlphaBg = [0, (w - 1) * 4, (h - 1) * w * 4, ((h - 1) * w + w - 1) * 4].some(i => data[i + 3] < 40);
        const isFg = (x, y) => {
            const i = (y * w + x) * 4;
            return data[i + 3] > 28 && (isAlphaBg || !(data[i] > 245 && data[i + 1] > 245 && data[i + 2] > 245));
        };
        const scanBounds = (x0, x1, y0, y1) => {
            let minX = x1, maxX = x0, minY = y1, maxY = y0, found = false;
            for (let y = y0; y <= y1; y++) {
                for (let x = x0; x <= x1; x++) {
                    if (!isFg(x, y)) continue;
                    if (x < minX) minX = x; if (x > maxX) maxX = x;
                    if (y < minY) minY = y; if (y > maxY) maxY = y;
                    found = true;
                }
            }
            return { found, minX, maxX, minY, maxY };
        };

        let bands = [], inBand = false, bandStart = 0;
        const xStep = Math.max(1, Math.floor(w / 400));
        for (let y = 0; y < h; y++) {
            let hasFg = false;
            for (let x = 0; x < w; x += xStep) { if (isFg(x, y)) { hasFg = true; break; } }
            if (hasFg && !inBand) { inBand = true; bandStart = y; }
            else if (!hasFg && inBand) { inBand = false; if (y - bandStart >= h * 0.06) bands.push([bandStart, y - 1]); }
        }
        if (inBand && h - bandStart >= h * 0.06) bands.push([bandStart, h - 1]);
        if (bands.length !== 2 && bands.length !== 3) {
            bands = h / w > 0.65
                ? [[0, Math.round(h * 0.47) - 1], [Math.round(h * 0.47), Math.round(h * 0.736) - 1], [Math.round(h * 0.736), h - 1]]
                : [[0, Math.round(h * 0.625) - 1], [Math.round(h * 0.625), h - 1]];
        }

        const numRows = bands.length, colW = w / 5;
        const measureRanges = numRows === 3 ? [[0.10, 0.26], [0.22, 0.58], [0.16, 0.40]] : [[0.10, 0.26], [0.22, 0.58]];
        const metrics = bands.map(([by0, by1], r) => {
            const [lowR, highR] = measureRanges[r];
            return Array.from({ length: 5 }, (_, c) => {
                const x0 = Math.floor(colW * c), x1 = Math.min(w - 1, Math.floor(colW * (c + 1)) - 1);
                const b = scanBounds(x0, x1, by0, by1);
                if (!b.found) return { sx: x0, sy: by0, sw: x1 - x0 + 1, sh: by1 - by0 + 1, boxW: colW * 0.75, anchorX: (x1 - x0) / 2 };
                const sw = b.maxX - b.minX + 1, sh = b.maxY - b.minY + 1;
                let boxW = 0;
                for (let y = Math.max(b.minY, Math.floor(b.maxY - sh * highR)); y <= Math.min(b.maxY, Math.ceil(b.maxY - sh * lowR)); y++) {
                    let lx = -1, rx = -1;
                    for (let x = b.minX; x <= b.maxX; x++) { if (isFg(x, y)) { if (lx < 0) lx = x; rx = x; } }
                    if (lx >= 0) boxW = Math.max(boxW, rx - lx + 1);
                }
                const bot = scanBounds(b.minX, b.maxX, Math.max(b.minY, b.maxY - Math.max(3, Math.round(sh * 0.025))), b.maxY);
                return {
                    sx: b.minX, sy: b.minY, sw, sh,
                    boxW: boxW < sw * 0.45 ? sw : boxW,
                    anchorX: bot.found ? ((bot.minX + bot.maxX) / 2 - b.minX) : sw / 2
                };
            });
        });

        const median = (arr) => [...arr].sort((a, b) => a - b)[Math.floor(arr.length / 2)];
        const rowScales = metrics.map(row => 240 / Math.max(1, median(row.map(m => m.boxW))));
        let maxHalf = 190;
        metrics.forEach((row, r) => row.forEach(m => {
            maxHalf = Math.max(maxHalf, m.anchorX * rowScales[r] + 8, (m.sw - m.anchorX) * rowScales[r] + 8);
        }));

        const outW = Math.ceil(maxHalf * 2), centerX = outW / 2, crops = {};
        const out = document.createElement('canvas'), octx = out.getContext('2d');
        metrics.forEach((row, r) => row.forEach((m, c) => {
            const sc = rowScales[r], drawW = m.sw * sc, drawH = m.sh * sc;
            out.width = outW; out.height = Math.max(1, Math.ceil(drawH) + 4);
            octx.clearRect(0, 0, out.width, out.height);
            octx.drawImage(img, m.sx, m.sy, m.sw, m.sh, centerX - m.anchorX * sc, out.height - drawH, drawW, drawH);
            crops[`${c}_${r}`] = out.toDataURL('image/png');
        }));
        if (store[slotId]) { store[slotId].crops = crops; store[slotId].rows = numRows; }
    }

    function buildSpriteCrops(slotId, url) {
        const colsMap = { pet_hint: 3, oyakata: 3, talk_icons: 2, stop_buttons: 3 };
        if (slotId !== 'supply_boxes' && !colsMap[slotId]) return Promise.resolve();
        return new Promise((resolve) => {
            const img = new Image();
            img.onload = () => {
                try {
                    if (slotId === 'supply_boxes') {
                        buildSupplyBoxCrops(slotId, img);
                    } else {
                        const cols = colsMap[slotId], sw = img.naturalWidth / cols, sh = img.naturalHeight;
                        const crops = {}, canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
                        canvas.width = Math.max(1, Math.floor(sw)); canvas.height = Math.max(1, Math.floor(sh));
                        for (let c = 0; c < cols; c++) {
                            ctx.clearRect(0, 0, canvas.width, canvas.height);
                            ctx.drawImage(img, sw * c, 0, sw, sh, 0, 0, canvas.width, canvas.height);
                            crops[`${c}_0`] = canvas.toDataURL('image/png');
                        }
                        if (store[slotId]) store[slotId].crops = crops;
                    }
                } catch (_) {}
                resolve();
            };
            img.onerror = () => resolve();
            img.src = url;
        });
    }

    async function extractDroppedFiles(dataTransfer) {
        const files = [];
        const items = dataTransfer && dataTransfer.items ? Array.from(dataTransfer.items) : [];
        const entries = items.map(it => (typeof it.webkitGetAsEntry === 'function' ? it.webkitGetAsEntry() : null)).filter(Boolean);
        if (!entries.length) return dataTransfer && dataTransfer.files ? Array.from(dataTransfer.files) : [];
        async function walk(entry) {
            if (entry.isFile) {
                const f = await new Promise(res => entry.file(res, () => res(null)));
                if (f) files.push(f);
            } else if (entry.isDirectory) {
                const reader = entry.createReader();
                while (true) {
                    const batch = await new Promise(res => reader.readEntries(res, () => res([])));
                    if (!batch || !batch.length) break;
                    for (const child of batch) await walk(child);
                }
            }
        }
        for (const e of entries) await walk(e);
        return files;
    }

    async function loadFiles(fileList, forceSlotId = null) {
        const matched = [], unmatched = [], tasks = [];
        for (const file of Array.from(fileList)) {
            if (!file || !file.name || file.name.startsWith('.')) continue;
            const slot = forceSlotId ? CONFIG.MEDIA_SLOTS.find(s => s.id === forceSlotId) : matchSlot(file.name);
            if (!slot) { unmatched.push(file.name); continue; }
            if (store[slot.id] && store[slot.id].url) URL.revokeObjectURL(store[slot.id].url);
            const url = URL.createObjectURL(file);
            const isVideo = file.type.startsWith('video/');
            const isAudio = file.type.startsWith('audio/');
            store[slot.id] = { url, isVideo, isAudio, name: file.name, label: slot.label, crops: null };
            if (slot.id === 'navi_voice') tasks.push(AudioEngine.loadNaviVoiceFile(file, url));
            else if (slot.id.startsWith('voice_')) tasks.push(AudioEngine.loadSingleVoiceFile(slot.id.replace('voice_', ''), file));
            else if (!isVideo && !isAudio) tasks.push(buildSpriteCrops(slot.id, url));
            matched.push(slot.label);
        }
        await Promise.all(tasks);
        return { matched, unmatched };
    }

    function clearAll() {
        Object.keys(store).forEach(k => {
            if (store[k] && store[k].url) URL.revokeObjectURL(store[k].url);
            delete store[k];
        });
        AudioEngine.clearNaviVoices();
    }

    function get(slotId) { return store[slotId] || null; }

    function getSpriteUrl(slotId, col = 0, row = 0) {
        const item = store[slotId];
        if (!item || item.isVideo || item.isAudio) return null;
        if (item.crops && item.crops[`${col}_${row}`]) return item.crops[`${col}_${row}`];
        return item.url;
    }

    function getSymbolMarkup(id) {
        const slotId = SYM_SLOT_MAP[id];
        if (slotId && store[slotId] && !store[slotId].isVideo && !store[slotId].isAudio) {
            return `<img src="${store[slotId].url}" alt="${id}">`;
        }
        return SVG_MAP[id] || SVG_MAP.CHERRY;
    }

    function createMediaEl(slotId, opts = {}) {
        const item = store[slotId];
        if (!item || item.isAudio) return null;
        if (item.isVideo) {
            const v = document.createElement('video');
            v.src = item.url;
            v.muted = opts.withAudio ? AudioEngine.isMuted() : true;
            v.volume = opts.isMovie ? AudioEngine.getMovieVol() : AudioEngine.getBgmVol();
            v.playsInline = true;
            v.preload = 'auto';
            v.autoplay = true;
            v.loop = opts.loop !== false;
            if (opts.withAudio) {
                v.dataset.withAudio = '1';
                v.dataset.audioRole = opts.isMovie ? 'movie' : 'bgm';
            }
            if (opts.className) v.className = opts.className;
            v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
            return v;
        }
        const img = document.createElement('img');
        img.src = item.url;
        img.alt = item.label || slotId;
        if (opts.className) img.className = opts.className;
        return img;
    }

    function setBtnImage(btn, url, fallbackText) {
        if (!btn) return;
        if (url) {
            btn.classList.add('has-custom-img');
            btn.innerHTML = `<img src="${url}" class="custom-btn-img" alt="${fallbackText}">`;
        } else {
            btn.classList.remove('has-custom-img');
            btn.textContent = fallbackText;
        }
    }

    function applyHardwareAssets(els) {
        if (!els) return;
        setBtnImage(els.btnPush, store.push_btn ? store.push_btn.url : null, 'PUSH');
        setBtnImage(els.btnLever, store.lever_btn ? store.lever_btn.url : null, 'LEVER');
        setBtnImage(els.btnBet, store.bet_btn ? store.bet_btn.url : null, 'BET');

        if (els.bonusLamp) {
            const lampUrl = store.bonus_lamp && !store.bonus_lamp.isVideo && !store.bonus_lamp.isAudio ? store.bonus_lamp.url : null;
            if (lampUrl) {
                els.bonusLamp.classList.add('has-custom-img');
                els.bonusLamp.innerHTML = `<img src="${lampUrl}" class="custom-lamp-img" alt="BONUS">`;
            } else {
                els.bonusLamp.classList.remove('has-custom-img');
                els.bonusLamp.textContent = 'BONUS';
            }
        }

        const stopLabels = ['左', '中', '右'];
        els.stopBtns.forEach((btn, i) => {
            const url = getSpriteUrl('stop_buttons', i, 0);
            setBtnImage(btn, url, stopLabels[i]);
        });

        if (store.cabinet_skin && !store.cabinet_skin.isVideo && !store.cabinet_skin.isAudio) {
            els.skinImg.src = store.cabinet_skin.url;
            els.skinImg.classList.remove('hidden');
            els.cabinet.classList.add('has-skin');
            els.clearSkinBtn.classList.remove('hidden');
        }
    }

    function renderDoorArtwork(leftEl, rightEl) {
        const hasDoor = Boolean(store.door_vs);
        [leftEl, rightEl].forEach(panel => {
            panel.innerHTML = '';
            if (hasDoor) {
                const el = createMediaEl('door_vs', { className: 'door-media', loop: true });
                if (el) panel.appendChild(el);
            } else {
                panel.innerHTML = DEFAULT_DOOR_SVG;
            }
        });
    }

    function setCabinetSkin(file, img, wrap, btn) {
        if (skinUrl) URL.revokeObjectURL(skinUrl);
        skinUrl = URL.createObjectURL(file);
        img.src = skinUrl;
        img.classList.remove('hidden');
        wrap.classList.add('has-skin');
        btn.classList.remove('hidden');
    }

    function clearCabinetSkin(img, wrap, btn) {
        if (skinUrl) { URL.revokeObjectURL(skinUrl); skinUrl = null; }
        img.src = '';
        img.classList.add('hidden');
        wrap.classList.remove('has-skin');
        btn.classList.add('hidden');
    }

    function listLoaded() {
        return Object.entries(store).map(([id, item]) => ({
            id, label: item.label, isVideo: item.isVideo, isAudio: item.isAudio
        }));
    }

    return {
        getSymbolMarkup, applyHardwareAssets,
        extractDroppedFiles, loadFiles, clearAll, get, getSpriteUrl, createMediaEl,
        renderDoorArtwork, setCabinetSkin, clearCabinetSkin, listLoaded
    };
})();