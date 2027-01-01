/* The pages of a folio: an open book, an upright scroll or a long scroll, in the look chosen in the Look tab.
   Painted here for the folio editor, for the scroll of the players' Sigil Maker, and through renderBook (scripts/sigil-engine.js) for its PDF, PNG and
   handout. A folio that has chosen nothing is painted exactly like the Sigil Maker's own book.

   ATH.sigil.folio:
     plan(st, text)   what there is to paint: { g, L, seed, … }. L.words: where each word stands, once written
     paper(c, p)      the paper, its border and the text       over(c, p, behind)    the stains, the second hand, the damage; behind: the colour seen through a hole
     under(c, p)      the binding, or the shadow of a scroll   rods(c, p)    the rods of a scroll
     viewOf(g, which) the part of the sheet that is shown: 'spread' | 'verso' (the text) | 'recto' (the circle)
     render(st, scale, { which, cover, text, ground })   all of it, on a canvas
     stand(box, p, which, { behind, widest })            all of it, on the screen, around the live circle; returns the part shown.
                      box holds .mount, .sheet (.paper, the circle: .plate, .over) and .rods. widest(W, H): its max-width

   g, the sheet, in units of 1/1000 of a page's width:
     shape; stacked (the circle above the text); W, H; leaves [text, circle]: {x, y, h}; plate {x, y, size};
     room: what the binding or the rods take around it; look {paper, shade, corners, washed} */
(function () {
'use strict';
const ATH = window.Athenaeum, S = ATH.sigil, Art = ATH.pageArt, BP = ATH.bookPages, { PG, PLATE, BOOKF, BINK } = S, { picture, ready, drawOver } = S.marks, { hex, mix } = ATH.bookArt.kit;
const rgb = v => v.map(Math.round).join();
const EDGE = 34;                                            // from the edge of the sheet to its border
const ROD = { upright: { top: 78, low: 98, out: 26 }, long: { top: 92, low: 92, out: 20 } };   // how thick, and how far past the sheet
const knobOf = thick => thick / 22;                         // the size of its finials, 27.5 long

/* ---------- The look: papers, inks, letters ---------- */
function lookOf(text) {
    const s = BP.styleOf({ ...text, kind: 'Folio' }), [, paper, ink, second, ruled] = Art.PAPERS[s.pagePaper], own = s.pagePaper === 'parchment', F = BP.FONTS[s.pageFont], face = ATH.scrollShapes.FONTS[text.titleFont], k = F[3] / BP.FONTS.print[3];
    const tones = own ? {} : { head: ink, ink, sub: second, run: second, faint: second, meta: second, line: `rgba(${rgb(hex(second))},.45)`, dots: `rgba(${rgb(hex(second))},.6)`, ...(s.dark && { rubric: '#e0897a' }) };
    return {
        ...S.BOOK_LOOK, ...tones, s, paper, ruled, dark: s.dark, gold: s.dark ? '#b8924a' : BINK.gold, accent: s.dark ? '#c0504a' : BINK.rubric,
        ...(s.pageFont !== 'print' && { text: (z, r = {}) => `${r.it ? 'italic ' : ''}${r.sc ? 'small-caps ' : ''}${Math.round(z * k)}px ${F[1]}` }),
        ...(face && { title: z => face[2].replace('$', Math.round(z * face[4])) }),
        size: { small: .86, large: 1.16, phone: 1.6 }[s.pageSize] || 1,   // (phone: the players' scroll, on a small screen only)
        shade: own ? '150,110,50' : s.dark ? '0,0,0' : '120,100,70', corners: own && s.pageBorder === 'corners',
        ...(!own && { washed: s.dark ? [.12, .16, .24].map(v => rgb(mix(hex(paper), [214, 196, 160], v))) : [.05, .12, .24].map(v => rgb(mix(hex(paper), [170, 130, 70], v))) }),
    };
}
// The first letter: the initial of the grimoire, one drawn by Initialis, or a letter in its colour
async function initialOf(L, k, text) {
    const letter = L.initial, s = k.s; if (!letter || !L.dropCap) return null;
    if (s.pageCaps === 'illuminated') {
        const az = text.pageInitial && ATH.initials.letterOf(letter); if (!az) return null;
        const src = await ATH.initials.draw(text.pageInitial, az, 512, { dark: k.dark, paper: k.paper }).catch(() => ''); if (!src) return null;
        const i = new Image(); i.src = src; await i.decode().catch(() => { });
        return (c, l, x, y, box) => i.naturalWidth && (c.drawImage(i, x, y, box, box), true);
    }
    const font = s.pageCaps === 'uncial' ? BP.FONTS.uncial[1] : null, face = z => (font ? `${z}px ${font}` : k.title(z));
    return (c, l, x, y, box) => {   // as tall as its square, whatever the font
        const z = box * .9; c.font = face(z); const m = c.measureText(l), tall = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, wide = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, f = Math.min(box * .86 / tall, box * .94 / wide);
        c.font = face(z * f); const n = c.measureText(l); c.fillStyle = k.dark ? L.capColour.letter : L.capColour.cap[0]; c.textAlign = 'left';
        c.fillText(l, x + n.actualBoundingBoxLeft + (box * .94 - n.actualBoundingBoxLeft - n.actualBoundingBoxRight) / 2, y + box * .06 + n.actualBoundingBoxAscent); return true;
    };
}

/* ---------- The sheet ---------- */
const scratch = document.createElement('canvas').getContext('2d');
const MARGIN = 112;                                         // of the text of an upright scroll
function columnOf(text) { const room = text.wideMargin ? 170 : 0; return [MARGIN + room, PG.w - 2 * MARGIN - room]; }
const untitled = L => ({ ...L, titleLa: '', titleEn: '' });   // (its title stands above the circle)
function geometry(L, k, text) {
    const shape = text.shape || 'book', look = { paper: k.paper, shade: k.shade, corners: k.corners, washed: k.washed }, stacked = shape === 'scroll';
    if (!stacked) {
        const long = shape === 'long', r = ROD.long;
        return { shape, stacked, look, W: 2 * PG.w, H: PG.h, leaves: [{ x: 0, y: 0, h: PG.h }, { x: PG.w, y: 0, h: PG.h }], plate: { x: PG.w + PLATE.x, y: PLATE.y - (long ? 14 : 0), size: PLATE.size },
            room: long ? { x: r.top + 16, y: r.out + 27.5 * knobOf(r.top) + 6, low: r.out + 27.5 * knobOf(r.top) + 22 } : { x: 70, y: 70, low: 86 } };
    }
    // the title, the circle and its note; then the text, as long as it needs
    const r = ROD.upright, y = heading(scratch, L, k) + 26, plate = { x: PLATE.x, y, size: PLATE.size }, top = y + PLATE.size + (L.capTitle && L.capTitle !== L.titleLa ? 96 : 46) + (L.capMeta ? 34 : 0);
    const [x, w] = columnOf(text), low = S.layoutVerso(scratch, { ...untitled(L), words: null }, x, w, top, Math.round(31 * k.size), false), H = Math.round(low + (k.s.pageBorder === 'ornate' ? 124 : 78));
    return { shape, stacked, look, W: PG.w, H, leaves: [{ x: 0, y: top, h: H - top }, { x: 0, y: 0, h: top }], plate, room: { x: r.out + 27.5 * knobOf(r.low) + 14, y: r.top + 14, low: r.low + 14 } };
}
// The title of an upright scroll, in its middle; returns where it ends
function heading(c, L, k, words) {
    const W = PG.w - 2 * MARGIN; let y = k.s.pageBorder === 'ornate' ? 104 : 78; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    for (const [part, t, z, font, colour] of [['title', L.titleLa, 74 * Math.sqrt(k.size), k.title, k.head], ['subtitle', L.titleEn, 34 * k.size, z => k.text(z, { it: true }), k.sub]]) {
        if (!t) continue; const lay = S.layoutRuns(c, [{ t }], () => W, () => font(z)), lh = z * 1.08; y += part === 'title' ? z * .9 : z * 1.3;
        lay.lines.forEach((line, i) => {
            c.font = font(z); const gap = c.measureText(' ').width, wide = line.reduce((n, w) => n + w.w, gap * (line.length - 1)); let x = (PG.w - wide) / 2;
            if (words) for (const w of line) { c.fillStyle = colour; c.fillText(w.t, x, y + i * lh); words.push({ part, t: w.t, x, y: y + i * lh, w: w.w, s: z }); x += w.w + gap; }
        });
        y += (lay.lines.length - 1) * lh;
    }
    return y;
}
const viewOf = (g, which) => { const l = g.leaves[which === 'recto' ? 1 : 0]; return which === 'spread' ? { x: 0, y: 0, w: g.W, h: g.H } : { x: l.x, y: l.y, w: PG.w, h: l.h }; };

/* ---------- All that is painted ---------- */
async function plan(st, text) {
    const k = lookOf(text), L = S.loreOf(st, text), bk = S.bookColours(st, text), face = ATH.scrollShapes.FONTS[text.titleFont]; Object.assign(L, { capColour: bk.initial, look: k, wideMargin: text.wideMargin });
    const styles = [BP.FONTS[k.s.pageFont][2], BP.FONTS.uncial[2], face && face[1]].filter(Boolean).map(ATH.bookCovers.fonts), chars = `Aa${L.initial || ''}${L.titleLa}${L.titleEn}${L.fullParas.flat().map(r => r.t).join('')}`, used = [k.text(40), k.text(40, { it: true }), k.title(40), `40px ${BP.FONTS.uncial[1]}`];
    // (their files too: a family that two style sheets name has two, and a canvas does not wait for either)
    await Promise.race([Promise.all([S.ensureBookFonts(st), Promise.all(styles).then(() => Promise.all(used.map(f => document.fonts.load(f, chars))))]).catch(() => { }), new Promise(r => setTimeout(r, 6000))]);
    const g = geometry(L, k, text), s = k.s, gold = `rgb(${rgb(hex(k.gold))})`;
    const seed = (st.full || st).seed, wear = async (w, h, flip, key) => { const i = new Image(); i.src = Art.wear(s.wear, Math.round(w * .85), Math.round(h * .85), `${seed}${key}`, k.paper, flip); await i.decode().catch(() => { }); return i; };
    // the border of a page is drawn for a page half this size
    const border = (w, h) => (s.pageBorder === 'none' || k.corners && g.shape === 'book' ? null : picture(Art.border(s.pageBorder, w / 2, h / 2, gold, k.accent), w, h));
    const orn = Art.ornament(s.pageOrnament, gold, k.accent).match(/<svg.*<\/svg>/);
    const [first, frame, sign, worn] = await Promise.all([initialOf(L, k, text), g.shape === 'book' ? border(PG.w - 2 * EDGE, PG.h - 2 * EDGE) : border(g.W - 2 * EDGE, g.H - 2 * EDGE), orn && picture(orn[0], 460, 100),
        s.wear === 'none' ? [] : g.shape === 'book' ? Promise.all([wear(PG.w, PG.h, true, 0), wear(PG.w, PG.h, false, 1)]) : wear(g.W, Math.ceil(g.H / 300) * 300, false, 2).then(i => [i]), ready(text)]);
    if (first) k.initial = first;
    if (g.stacked || s.pageOrnament !== 'rule') k.ornament = (c, x, y, W) => {   // on its own, in the middle of a scroll
        const mid = g.stacked ? x + W / 2 : x + 101; y += 13;
        if (sign) c.drawImage(sign, mid - 101, y - 22, 202, 44); else { c.save(); c.fillStyle = k.accent; c.textAlign = 'center'; c.font = `46px ${BOOKF.book}`; c.fillText('❧', g.stacked ? mid : x + 20, y + 15); c.restore(); }
    };
    return { g, L, k, text, seed, frame, worn, colours: bk.cover };
}
// The uneven edge of a scroll, along the two sides that no rod holds
function outline(p) {
    const { g, seed } = p, R = S.makeRng(`${seed}|edge`), a = [], b = [], long = g.stacked ? g.H : g.W, side = () => { const out = []; let v = 3; for (let u = 0; u <= long; u += 26) { v += (R.next() - .5) * 2.6; v = Math.max(0, Math.min(7, v)); out.push([u, R.next() < .02 ? v + 5 : v]); } out.push([long, v]); return out; };
    side().forEach(([u, v]) => a.push(g.stacked ? [v, u] : [u, v])); side().forEach(([u, v]) => b.push(g.stacked ? [g.W - v, u] : [u, g.H - v]));
    const path = new Path2D(); [...a, ...b.reverse()].forEach((q, i) => (i ? path.lineTo(...q) : path.moveTo(...q))); path.closePath(); return path;
}
const onSheet = (c, p) => { if (p.g.shape !== 'book') c.clip(p.edge || (p.edge = outline(p))); };

function paper(c, p) {
    const { g, L, k, seed, frame } = p, book = g.shape === 'book', ornate = k.s.pageBorder === 'ornate', inset = ornate ? 62 : 0;
    c.save(); onSheet(c, p); L.words = []; k.ruled = null;
    if (book) {
        S.pageBackground(c, 0, 'verso', seed, g.look); S.pageBackground(c, PG.w, 'recto', seed, g.look);
        if (frame) for (const x of [0, PG.w]) c.drawImage(frame, x + EDGE, EDGE, PG.w - 2 * EDGE, PG.h - 2 * EDGE);
        k.ruled = Art.PAPERS[k.s.pagePaper][4];
        S.writeVerso(c, 0, L, S.runHead(c, 0, L.folioV, L.chapter, true, k, inset) + 46, ornate ? { low: PG.h - PG.pad - 42 } : {});
        S.runHead(c, PG.w, L.tabula, L.folioR, false, k, inset);
        S.drawCaption(c, PG.w * 1.5, PLATE.y + PLATE.size, L);
    } else {
        c.fillStyle = k.paper; c.fillRect(0, 0, g.W, g.H);
        for (let x = 0; x < g.W; x += PG.w) S.pageBackground(c, x, 'sheet', seed + x, { ...g.look, h: g.H });
        // darker towards its edges, handled for years
        for (const [a, b] of g.stacked ? [[[0, 0], [90, 0]], [[g.W, 0], [g.W - 90, 0]]] : [[[0, 0], [0, 90]], [[0, g.H], [0, g.H - 90]]]) { const s = c.createLinearGradient(...a, ...b); s.addColorStop(0, `rgba(${k.shade},.34)`); s.addColorStop(1, `rgba(${k.shade},0)`); c.fillStyle = s; c.fillRect(0, 0, g.W, g.H); }
        if (frame) c.drawImage(frame, EDGE, EDGE, g.W - 2 * EDGE, g.H - 2 * EDGE);
        k.ruled = Art.PAPERS[k.s.pagePaper][4];
        if (g.stacked) {
            heading(c, L, k, L.words);
            const [x, w] = columnOf(p.text), y = g.leaves[0].y, plain = L.capTitle === L.titleLa;
            S.drawCaption(c, PG.w / 2, g.plate.y + PLATE.size - (plain ? 84 : 8), plain ? { ...L, capTitle: '' } : L);
            const T = untitled(L); S.layoutVerso(c, T, x, w, y, Math.round(31 * k.size), true); L.lines = T.lines; L.over = false;
        } else {
            S.writeVerso(c, 0, L, 132, { low: PG.h - (ornate ? 150 : 104) });
            S.drawCaption(c, PG.w * 1.5, g.plate.y + PLATE.size, L);
        }
    }
    if (k.ruled) rulings(c, p);
    c.restore();
}
// The lines of a ruled or squared sheet, under the writing: the text keeps to them (layoutVerso)
function rulings(c, { g, L, k }) {
    const { y, step, fs } = L.lines, gap = k.ruled === 'squared' ? step / 2 : step, from = y + fs * .24;
    c.save(); c.globalCompositeOperation = 'multiply'; c.strokeStyle = `rgba(70,105,150,${k.ruled === 'squared' ? .26 : .34})`; c.lineWidth = 1.6; c.beginPath();
    for (let v = from - Math.floor(from / gap) * gap; v < g.H; v += gap) { c.moveTo(0, v); c.lineTo(g.W, v); }
    if (k.ruled === 'squared') for (let u = gap / 2; u < g.W; u += gap) { c.moveTo(u, 0); c.lineTo(u, g.H); }
    c.stroke(); c.restore();
}
function over(c, p, behind = '') {
    const { g, L, text, seed, worn } = p; c.save(); onSheet(c, p);
    if (g.shape === 'book') worn.forEach((i, n) => c.drawImage(i, n * PG.w, 0, PG.w, PG.h)); else worn.forEach(i => c.drawImage(i, 0, 0, g.W, g.H));
    const holes = []; drawOver(c, text, L.words, seed, { ...g, holes }); c.restore();
    // through a scroll: the colour behind it, or nothing at all
    c.save(); if (behind) c.fillStyle = behind; else c.globalCompositeOperation = 'destination-out'; holes.forEach(h => c.fill(h)); c.restore();
}

/* ---------- Around the sheet: 0,0 is its top left corner ---------- */
function under(c, p) {
    const { g } = p, { x, y, low } = g.room;
    if (g.shape === 'book') { c.save(); c.translate(-x, -y); S.drawCover(c, g.W + 2 * x, g.H + y + low, { cover: p.colours }); c.restore(); return; }
    // the shadow alone, thrown by a sheet that is out of sight
    onceShadow(c, 34, 16, .55, () => c.fill(p.edge || (p.edge = outline(p))));
}
function onceShadow(c, blur, dy, a, draw) {
    const m = c.getTransform(), k = Math.hypot(m.a, m.b), far = 1e4; c.save(); c.translate(-far, 0);
    c.shadowColor = `rgba(0,0,0,${a})`; c.shadowBlur = blur * k; c.shadowOffsetX = far * m.a; c.shadowOffsetY = far * m.b + dy * k; c.fillStyle = '#000'; draw(); c.restore();
}
function rods(c, p) {
    const { g, colours } = p; if (g.shape === 'book') return;
    const { top, low, out } = ROD[g.stacked ? 'upright' : 'long'];
    // both lie along the x axis of their own space (turned for a long scroll), lit from the same side; cast: where the sheet is
    const place = (y, thick, cast) => { c.save(); if (!g.stacked) c.transform(0, 1, 1, 0, 0, 0); rod(c, -out, y, (g.stacked ? g.W : g.H) + 2 * out, thick, colours.cover, `${p.seed}${cast}`, cast); c.restore(); };
    place(6 - top, top, 1); place((g.stacked ? g.H : g.W) - 6, low, -1);
}
const [KNOB, TURNS] = ATH.scrollShapes.FINIAL.map(d => new Path2D(d));
function rod(c, x, y, w, h, [light, , dark], seed, cast) {
    const R = S.makeRng(seed + '|rod'), cyl = (stops, y0 = y, y1 = y + h) => { const s = c.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, col]) => s.addColorStop(o, col)); return s; };
    // what the rolled sheet throws on the flat one
    const near = cast > 0 ? y + h : y, reach = cast > 0 ? 62 : 34, inner = cast > 0 ? near : near - reach;
    c.fillStyle = cyl([[0, 'rgba(20,10,0,.5)'], [.35, 'rgba(20,10,0,.2)'], [1, 'rgba(20,10,0,0)']], near, near + cast * reach); c.fillRect(x + 26, inner, w - 52, reach);
    // its ends, of turned brass
    const z = knobOf(h), brass = cyl([[0, '#f0d9a0'], [.3, '#fff0c4'], [.55, '#b98a3c'], [1, '#4e3512']], -7.5, 7.5);
    for (const side of [-1, 1]) {
        c.save(); c.translate(side < 0 ? x + 4 : x + w - 4, y + h / 2); c.scale(side * z, z);
        c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 10; c.shadowOffsetY = 6; c.fillStyle = brass; c.fill(KNOB); c.shadowColor = 'transparent';
        c.strokeStyle = '#4a3312'; c.lineWidth = .5; c.stroke(KNOB); c.globalAlpha = .7; c.stroke(TURNS); c.restore();
    }
    // the sheet wound on the rod, its back dyed in the colour of the binding
    c.save(); c.beginPath(); c.roundRect(x, y, w, h, h * .07); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 16; c.shadowOffsetY = 8; c.fillStyle = light; c.fill(); c.shadowColor = 'transparent'; c.clip();
    for (let i = 0; i < w * h / 34; i++) { c.fillStyle = R.chance(.5) ? 'rgba(255,240,210,.07)' : 'rgba(0,0,0,.10)'; const s = 1 + R.next() * 3; c.fillRect(x + R.next() * w, y + R.next() * h, s * 3, 1 + R.next()); }
    // gilt bands, and lozenges between them
    c.strokeStyle = c.fillStyle = '#d6b15a'; c.globalAlpha = .85;
    for (const u of [46, 58, w - 58, w - 46]) { c.lineWidth = u === 46 || u === w - 46 ? 5 : 2; c.beginPath(); c.moveTo(x + u, y); c.lineTo(x + u, y + h); c.stroke(); }
    c.lineWidth = 1.8; c.globalAlpha = .55; const n = Math.round((w - 150) / 62), step = (w - 150) / n, q = h * .17;
    for (let i = 0; i < n; i++) { const u = x + 75 + step * (i + .5), v = y + h * .44; c.beginPath(); c.moveTo(u - step / 2 + 4, v); c.lineTo(u, v - q); c.lineTo(u + step / 2 - 4, v); c.lineTo(u, v + q); c.closePath(); c.stroke(); c.beginPath(); c.arc(u, v, 3.4, 0, 7); c.fill(); }
    c.globalAlpha = 1;
    c.fillStyle = cyl([[0, 'rgba(0,0,0,.45)'], [.12, 'rgba(0,0,0,.16)'], [.28, 'rgba(255,255,255,.12)'], [.36, 'rgba(255,255,255,.3)'], [.45, 'rgba(255,255,255,.08)'], [.62, 'rgba(0,0,0,.08)'], [.88, 'rgba(0,0,0,.5)'], [1, 'rgba(0,0,0,.72)']]); c.fillRect(x, y, w, h);
    // the turns of the sheet, seen at both ends
    c.strokeStyle = dark; c.lineWidth = 1.6; for (let i = 1; i < 4; i++) for (const u of [x + i * 5, x + w - i * 5]) { c.beginPath(); c.moveTo(u, y + 2); c.lineTo(u, y + h - 2); c.stroke(); }
    c.restore();
}

async function render(st, scale, { which = 'spread', cover = false, text, ground = '' }) {
    const p = await plan(st, text), { g, k } = p, v = viewOf(g, which), room = cover ? g.room : { x: 0, y: 0, low: 0 };
    const canvas = (w, h) => { const cv = document.createElement('canvas'); cv.width = Math.round(w * scale); cv.height = Math.round(h * scale); return [cv, cv.getContext('2d')]; };
    // the sheet by itself: what is missing from a scroll is cut out of it
    const [sheet, c] = canvas(v.w, v.h); c.scale(scale, scale); c.translate(-v.x, -v.y);
    paper(c, p);
    if (which !== 'verso') c.drawImage(S.drawCanvas({ ...st, sheet: k.paper }, Math.min(4096, Math.max(256, Math.round(g.plate.size * scale * 1.05))), { mode: k.dark ? 'dark' : 'light', bg: 'none' }), g.plate.x, g.plate.y, g.plate.size, g.plate.size);
    over(c, p);
    const [out, o] = canvas(v.w + 2 * room.x, v.h + room.y + room.low), x = Math.round(room.x * scale), y = Math.round(room.y * scale), around = f => { if (!cover) return; o.save(); o.translate(x, y); o.scale(scale, scale); f(o, p); o.restore(); };
    if (ground) { o.fillStyle = ground; o.fillRect(0, 0, out.width, out.height); }
    around(under); o.drawImage(sheet, x, y); around(rods);
    return out;
}
function stand(box, p, which, { behind, widest }) {
    const { g } = p, v = viewOf(g, which), whole = which === 'spread', room = whole ? g.room : { x: 0, y: 0, low: 0 }, W = v.w + 2 * room.x, H = v.h + room.y + room.low;
    const $c = n => box.querySelector(`.${n}`), part = (el, x, y, w, h, W, H) => Object.assign(el.style, { left: `${x / W * 100}%`, top: `${y / H * 100}%`, width: `${w / W * 100}%`, height: `${h / H * 100}%` });
    box.style.aspectRatio = `${W} / ${H}`; box.style.maxWidth = widest(W, H);
    part($c('sheet'), room.x, room.y, v.w, v.h, W, H); part($c('plate'), g.plate.x - v.x, g.plate.y - v.y, g.plate.size, g.plate.size, v.w, v.h);
    const wide = box.clientWidth; if (!wide) return null;
    const k = wide / W * Math.min(2, devicePixelRatio || 1), size = (cv, w, h) => { cv.width = Math.round(w * k); cv.height = Math.round(h * k); const c = cv.getContext('2d'); c.scale(k, k); return c; };
    // drawn aside, then shown at once: the page does not flicker
    const page = document.createElement('canvas'), c = size(page, v.w, v.h); c.translate(-v.x, -v.y); paper(c, p);
    size($c('paper'), v.w, v.h); const s = $c('paper').getContext('2d'); s.setTransform(1, 0, 0, 1, 0, 0); s.drawImage(page, 0, 0);
    const o = size($c('over'), v.w, v.h); o.translate(-v.x, -v.y); over(o, p, behind);
    // the binding and the rods only when they change, not at each letter
    const is = JSON.stringify([k, W, H, whole, g.shape, p.colours.cover.id, p.seed]);
    if (is !== box.dataset.around) { box.dataset.around = is; for (const [n, draw] of [['mount', under], ['rods', rods]]) { const c = size($c(n), W, H); if (whole) { c.translate(room.x, room.y); draw(c, p); } } }
    return v;
}
S.folio = { plan, stand, paper, over, under, rods, viewOf, render, dark: text => lookOf(text).dark, paperOf: text => lookOf(text).paper };
})();
