/* What a folio's pages have been through: the notes of a second hand and the damage.
   Drawn over the finished pages by scripts/sigil-engine.js (renderBook calls sigil.drawOver),
   so the picture in the folio editor, the PDF, the PNG and a handout are all the same.
   Loaded by folio-studio.js only: the players' Sigil Maker has neither.

   Units: the open book is 2000 × 1414, a page 1000 wide. In the folio (data/folios.json):
     marks:  {id, kind: 'note', text, x, y, w, size, rot, hand, ink, end: 'none'|'arrow'|'ring', tx, ty, rx, ry}
             {id, kind: 'underline'|'double'|'strike'|'loop', words, nth, above, hand, ink}   found by their words, wherever the page puts them
     damage: {id, kind: 'corner'|'edge'|'strip'|'hole'|'water'|'blot', x, y, size, rot, force, seed}
     wideMargin: room for the notes beside the text */
(function () {
'use strict';
const S = Athenaeum.sigil, { makeRng, rad, polar, PG } = S, W = PG.w * 2, H = PG.h;

// scale: the hands are not of one size at the same font size
const HANDS = {
    scholar: { label: 'A scholar’s hand', font: 'Homemade Apple', scale: .7, lead: 1.75 },
    quill: { label: 'A fine quill', font: 'Mr De Haviland', scale: 1.4, lead: .95 },
    court: { label: 'A court clerk', font: 'Jim Nightshade', scale: 1.05, lead: 1.1 },
    hurried: { label: 'In a hurry', font: 'Reenie Beanie', scale: 1.2, lead: .95 },
    plain: { label: 'A plain hand', font: 'Caveat', scale: 1.05, lead: 1 },
    frantic: { label: 'Out of their mind', font: 'Rock Salt', scale: .62, lead: 1.75 },
};
const INKS = { sepia: ['Sepia', '#5b3716'], black: ['Black', '#1f1a1b'], red: ['Red', '#9d2417'], blue: ['Blue', '#28407c'], green: ['Green', '#2b5a39'], pencil: ['Pencil', '#6d6a64'] };
const MARKS = { underline: 'Underlined', double: 'Underlined twice', strike: 'Crossed out', loop: 'Ringed' };
const DAMAGE = { corner: 'Torn corner', edge: 'Burnt edge', strip: 'Missing strip', hole: 'Burn hole', water: 'Water stain', blot: 'Spilt ink' };
const hand = m => HANDS[m.hand] || HANDS.scholar, ink = m => (INKS[m.ink] || INKS.sepia)[1];

const link = document.createElement('link');
link.rel = 'stylesheet';
link.href = `https://fonts.googleapis.com/css2?${Object.values(HANDS).map(h => `family=${h.font.replace(/ /g, '+')}`).join('&')}&display=swap`;
const styled = new Promise(res => { link.onload = link.onerror = res; setTimeout(res, 4000); });
document.head.append(link);
async function ready(text) {
    const used = new Map((text.marks || []).filter(m => m.text || m.above).map(m => [hand(m).font, m.text || m.above]));
    if (!used.size) return;
    await styled;
    await Promise.all([...used].map(([f, t]) => document.fonts.load(`40px "${f}"`, t + 'ABCabc').catch(() => { })));
}

/* ---------- strokes of a pen ---------- */
const between = (a, b, t) => a + (b - a) * t;
// a line that wavers a little, thicker in its middle: drawn as short pieces
function pen(c, pts, w, R) {
    c.lineCap = 'round'; c.lineJoin = 'round';
    const f = R.next() * 9;
    for (let i = 1; i < pts.length; i++) {
        c.lineWidth = w * (.78 + .3 * Math.sin(f + i * .55)) * (i < 3 || i > pts.length - 3 ? .75 : 1);
        c.beginPath(); c.moveTo(...pts[i - 1]); c.lineTo(...pts[i]); c.stroke();
    }
}
function wavy(a, b, amp, R, bend = 0) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = Math.max(6, Math.round(L / 14)), nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L;
    const p = R.next() * 7, q = R.next() * 7;
    return [...Array(n + 1)].map((_, i) => { const t = i / n, o = amp * (Math.sin(p + t * 5) * .7 + Math.sin(q + t * 13) * .3) + bend * Math.sin(Math.PI * t); return [between(a[0], b[0], t) + nx * o, between(a[1], b[1], t) + ny * o]; });
}
// round something, the ends of the stroke passing each other
function loop(x, y, rx, ry, R) {
    const from = -130 + R.next() * 50, turn = 385 + R.next() * 25, drift = .07 + R.next() * .06, k = R.next() * 7;
    return [...Array(49)].map((_, i) => { const t = i / 48, a = rad(from + turn * t), z = 1 + drift * (t - .5) + .015 * Math.sin(k + t * 9); return [x + Math.cos(a) * rx * z, y + Math.sin(a) * ry * z]; });
}

/* ---------- where the words of the page are ---------- */
const bare = t => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
const tokens = words => { const out = []; words.forEach(b => b.t.split(/\s+/).forEach(t => { if (bare(t)) out.push({ t: bare(t), b }); })); return out; };
// The boxes of a mark's words, one per line; null: these words are not on the page (any more)
function linesOf(m, words) {
    const all = tokens(words), want = String(m.words || '').split(/\s+/).map(bare).filter(Boolean); if (!want.length) return null;
    let n = Math.max(0, +m.nth || 0), at = -1, last = -1;
    for (let i = 0; i + want.length <= all.length; i++) if (want.every((w, j) => all[i + j].t === w)) { last = i; if (!n--) { at = i; break; } }
    if (at < 0) at = last; if (at < 0) return null;
    const lines = [];
    new Set(all.slice(at, at + want.length).map(x => x.b)).forEach(b => {
        const l = lines[lines.length - 1];
        if (l && Math.abs(l.y - b.y) < 2 && b.x >= l.x) l.w = b.x + b.w - l.x; else lines.push({ x: b.x, y: b.y, w: b.w, s: b.s });
    });
    return lines;
}

/* ---------- a note ---------- */
const measure = document.createElement('canvas').getContext('2d');
// Its lines, about its top left corner: {lines: [{y, words: [{t, x}]}], w, h, size}
function noteLayout(m) {
    const h = hand(m), size = m.size * h.scale, lead = size * h.lead, c = measure; c.font = `${size}px "${h.font}", cursive`;
    const gap = c.measureText(' ').width || size * .3, lines = []; let wide = 0;
    String(m.text || '').split('\n').forEach(row => {
        let cur = [], x = 0;
        row.split(/\s+/).filter(Boolean).forEach(t => { const w = c.measureText(t).width; if (cur.length && x + w > m.w) { lines.push(cur); cur = []; x = 0; } cur.push({ t, x }); x += w; wide = Math.max(wide, x); x += gap; });
        lines.push(cur);
    });
    return { lines: lines.map((words, i) => ({ y: size * .95 + i * lead, words })), w: Math.max(wide, size), h: size * 1.25 + (lines.length - 1) * lead, size, font: c.font };
}
// The middle, the size and the tilt of what a note covers on the page
function noteBox(m) { const l = noteLayout(m), t = rad(m.rot || 0), cx = l.w / 2, cy = l.h / 2; return { x: m.x + cx * Math.cos(t) - cy * Math.sin(t), y: m.y + cx * Math.sin(t) + cy * Math.cos(t), w: l.w, h: l.h, rot: m.rot || 0 }; }
function drawNote(c, m) {
    const R = makeRng(`${m.id}|note`), has = String(m.text || '').trim(), l = noteLayout(m);
    c.save(); c.fillStyle = c.strokeStyle = ink(m); c.globalAlpha = m.ink === 'pencil' ? .7 : .88;
    if (has) {
        c.save(); c.translate(m.x, m.y); c.rotate(rad(m.rot || 0)); c.font = l.font; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
        l.lines.forEach(({ y, words }) => words.forEach(w => { c.save(); c.translate(w.x, y + (R.next() - .5) * l.size * .09); c.rotate((R.next() - .5) * .025); c.fillText(w.t, 0, 0); c.restore(); }));
        c.restore();
    }
    if (m.end === 'arrow' || m.end === 'ring') {
        const w = Math.max(2, m.size * .075), rx = m.rx || 60, ry = m.ry || 60;
        let tip = [m.tx, m.ty];
        if (m.end === 'ring') pen(c, loop(m.tx, m.ty, rx, ry, R), w, R);
        // from the side of the note that faces it
        const b = noteBox(m), t = rad(b.rot), ux = Math.cos(t), uy = Math.sin(t), dx = m.tx - b.x, dy = m.ty - b.y, u = dx * ux + dy * uy, v = -dx * uy + dy * ux;
        const k = has ? Math.min((b.w / 2 + 14) / Math.max(1, Math.abs(u)), (b.h / 2 + 10) / Math.max(1, Math.abs(v))) : 0;
        if (k < 1) {
            const from = [b.x + dx * k, b.y + dy * k];
            if (m.end === 'ring') { const a = Math.atan2((from[1] - m.ty) / ry, (from[0] - m.tx) / rx); tip = [m.tx + Math.cos(a) * rx * 1.05, m.ty + Math.sin(a) * ry * 1.05]; }
            const L = Math.hypot(tip[0] - from[0], tip[1] - from[1]);
            if (L > 12) {
                const pts = wavy(from, tip, Math.min(4, L * .02), R, L * .1 * (dx * dy > 0 ? 1 : -1)); pen(c, pts, w, R);
                if (m.end === 'arrow') { const p = pts[pts.length - 4] || pts[0], a = Math.atan2(tip[1] - p[1], tip[0] - p[0]), s = Math.max(16, m.size * .55);
                    [-.5, .42].forEach(q => pen(c, wavy(tip, [tip[0] - Math.cos(a + q) * s, tip[1] - Math.sin(a + q) * s], 1, R), w, R)); }
            }
        }
    }
    c.restore();
}

/* ---------- a mark on words ---------- */
function drawMark(c, m, words) {
    const lines = linesOf(m, words); if (!lines) return;
    const R = makeRng(`${m.id}|mark`); c.save(); c.strokeStyle = c.fillStyle = ink(m); c.globalAlpha = m.ink === 'pencil' ? .7 : .85;
    lines.forEach(l => {
        const w = Math.max(1.8, l.s * .075), low = l.y + l.s * .2, mid = l.y - l.s * .24;
        if (m.kind === 'underline' || m.kind === 'double') { pen(c, wavy([l.x - 4, low], [l.x + l.w + 5, low + (R.next() - .5) * 6], 1.8, R), w, R); if (m.kind === 'double') pen(c, wavy([l.x + 3, low + l.s * .16], [l.x + l.w - 2, low + l.s * .17], 1.6, R), w, R); }
        else if (m.kind === 'strike') { pen(c, wavy([l.x - 6, mid + 3], [l.x + l.w + 7, mid - 3], 2, R), w * 1.15, R); pen(c, wavy([l.x + l.w + 4, mid + 4], [l.x - 2, mid + 1], 2.4, R), w, R); }
        else pen(c, loop(l.x + l.w / 2, l.y - l.s * .28, l.w / 2 + l.s * .5, l.s * .72, R), w, R);
    });
    if (String(m.above || '').trim()) { // what the second hand writes instead, above the first line
        const l = lines[0], h = hand(m), size = l.s * h.scale * .95; c.font = `${size}px "${h.font}", cursive`; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
        c.globalAlpha = .92; c.translate(l.x + l.w / 2, l.y - l.s * .74); c.rotate(-.02); c.fillText(m.above.trim(), 0, 0);
    }
    c.restore();
}

/* ---------- damage ---------- */
// A line broken again and again, each time by less
function ragged(pts, amp, R, min = 5) {
    let a = pts;
    for (let k = 0; k < 9; k++) {
        const b = [a[0]]; let more = false;
        for (let i = 1; i < a.length; i++) { const [x1, y1] = a[i - 1], [x2, y2] = a[i], L = Math.hypot(x2 - x1, y2 - y1);
            if (L > min) { const o = (R.next() - .5) * Math.min(L * .42, amp); b.push([(x1 + x2) / 2 - (y2 - y1) / L * o, (y1 + y2) / 2 + (x2 - x1) / L * o]); more = true; }
            b.push(a[i]); }
        a = b; if (!more) break;
    }
    return a;
}
const blob = (x, y, r, R, waves) => { const w = waves.map(([k, h]) => [k, h, R.next() * 360]); return [...Array(140)].map((_, i) => { const a = i * 360 / 140, z = r * w.reduce((t, [k, h, o]) => t + h * Math.sin(rad(k * a + o)), 1), p = polar(z, a); return [x + p[0], y + p[1]]; }); };
const shape = pts => { const p = new Path2D(); pts.forEach((q, i) => (i ? p.lineTo(...q) : p.moveTo(...q))); p.closePath(); return p; };
const line = pts => { const p = new Path2D(); pts.forEach((q, i) => (i ? p.lineTo(...q) : p.moveTo(...q))); return p; };
const pageOf = d => (d.x < PG.w ? 0 : 1);
// the page underneath, once per book
let under = null, underSeed = null;
function beneath(seed) {
    if (underSeed === seed) return under;
    under = document.createElement('canvas'); under.width = W / 2; under.height = H / 2;
    const c = under.getContext('2d'); c.scale(.5, .5); S.pageBackground(c, 0, 'verso', seed + '|under'); S.pageBackground(c, PG.w, 'recto', seed + '|under');
    c.fillStyle = 'rgba(96,66,28,.30)'; c.fillRect(0, 0, W, H); underSeed = seed; return under;
}
/* A piece that is gone: `out` its outline (it runs off the page where it meets the page's edge), `torn` the lines where the paper gave way */
function gone(c, d, out, torn, seed) {
    const p = pageOf(d) * PG.w, R = makeRng(`${d.seed}|rim`), burnt = d.kind === 'edge' || d.kind === 'hole', hole = shape(out);
    c.save(); c.beginPath(); c.rect(p, 0, PG.w, H); c.clip(); c.lineJoin = c.lineCap = 'round';
    torn.forEach(t => { const l = line(t);
        if (burnt) for (let w = 124; w > 12; w -= 7) { const t = w / 124; c.lineWidth = w; c.strokeStyle = `rgba(${Math.round(24 + 96 * t)},${Math.round(10 + 58 * t)},${Math.round(3 + 18 * t)},${.035 + .3 * (1 - t) ** 2.6})`; c.stroke(l); }
        else { // the pale heart of the paper shows along a tear
            c.lineWidth = 15; c.strokeStyle = 'rgba(110,78,34,.22)'; c.stroke(l);
            t.forEach((q, i) => { if (i % 2) return; c.fillStyle = i % 4 ? '#f8efd9' : '#f1e5c8'; c.beginPath(); c.arc(q[0] + (R.next() - .5) * 5, q[1] + (R.next() - .5) * 5, 3 + R.next() * 5.5, 0, 7); c.fill(); }); }
    });
    c.clip(hole); c.drawImage(beneath(seed), 0, 0, W, H);
    for (let w = 84; w > 3; w -= 5) { c.lineWidth = w; c.strokeStyle = `rgba(38,22,6,${.018 + .075 * (1 - w / 84) ** 2})`; torn.forEach(t => c.stroke(line(t))); }   // it lies a little lower
    if (burnt) torn.forEach(t => { c.lineWidth = 5; c.strokeStyle = '#0b0502'; c.stroke(line(t)); });
    c.restore();
}
function drawDamage(c, d, seed) {
    const R = makeRng(`${d.seed}|${d.kind}`), p = pageOf(d) * PG.w, x = d.x - p, y = d.y, rnd = (a, b) => a + (b - a) * R.next(), at = pts => pts.map(q => [q[0] + p, q[1]]);
    const force = Math.max(.1, Math.min(1, (d.force || 80) / 100));
    if (d.kind === 'corner') { // the tear passes through the point, between the two edges it is nearest to
        const right = x > PG.w / 2, down = y > H / 2, a = Math.max(20, right ? PG.w - x : x) * 2, b = Math.max(20, down ? H - y : y) * 2, X = v => (right ? PG.w - v : v), Y = v => (down ? H - v : v);
        const tear = ragged([[a * 1.06, -30], [a, 0], [a * rnd(.42, .56), b * rnd(.44, .58)], [0, b], [-30, b * 1.04]].map(([u, v]) => [X(u), Y(v)]), 90, R);
        return gone(c, d, at([...tear, [X(-60), Y(-60)]]), [at(tear)], seed);
    }
    if (d.kind === 'edge') { // the fire came in from the nearest edge, never from the fold
        const outer = p ? PG.w - x : x, near = Math.min(outer, y, H - y), side = near === outer ? 'outer' : near === y ? 'top' : 'bottom', long = Math.max(160, d.size), mid = side === 'outer' ? y : x;
        const deep = Math.max(24, near), n = Math.max(6, Math.round(long / 70)), put = (u, v) => (side === 'outer' ? [p ? PG.w - v : v, u] : side === 'top' ? [u, v] : [u, H - v]);
        const pts = [...Array(n + 1)].map((_, i) => { const t = i / n, z = Math.sin(Math.PI * t) ** .55; return put(mid + (t - .5) * long, i && i < n ? Math.max(6, deep * z * rnd(.72, 1.22)) : -40); });
        const tear = ragged(pts, 46, R);
        return gone(c, d, at([...tear, put(mid + long / 2, -90), put(mid - long / 2, -90)]), [at(tear)], seed);
    }
    if (d.kind === 'strip') { // from one side of the page to the other
        const t = rad(d.rot || 0), ux = Math.cos(t), uy = Math.sin(t), far = 1900, h = d.size / 2, side = k => [-far, -far / 2, 0, far / 2, far].map(u => { const v = k * h * rnd(.86, 1.14); return [x + ux * u - uy * v, y + uy * u + ux * v]; });
        const a = ragged(side(-1), 60, R), b = ragged(side(1), 60, R);
        return gone(c, d, at([...a, ...b.slice().reverse()]), [at(a), at(b)], seed);
    }
    if (d.kind === 'hole') { const rim = ragged([...blob(x, y, d.size, R, [[2, .14], [3, .1], [5, .06], [11, .025]])], 14, R); rim.push(rim[0]); return gone(c, d, at(rim), [at(rim)], seed); }
    c.save(); c.beginPath(); c.rect(0, 0, W, H); c.clip();
    if (d.kind === 'water') { // the ink is washed out; the dirt it carried dried along the rim
        const waves = [[2, .1], [3, .08], [5, .05], [8, .025], [13, .012]], rims = [1, .8, .57].map((k, i) => shape(at(blob(x + (i ? rnd(-.1, .1) * d.size : 0), y + (i ? rnd(-.1, .1) * d.size : 0), d.size * k, R, waves))));
        c.save(); c.clip(rims[0]);
        const g = c.createRadialGradient(d.x, d.y, 0, d.x, d.y, d.size * 1.15); g.addColorStop(0, `rgba(236,221,184,${force})`); g.addColorStop(.7, `rgba(232,214,172,${force * .97})`); g.addColorStop(1, `rgba(219,195,146,${force * .8})`); c.fillStyle = g; c.fill(rims[0]);
        for (let i = 0; i < 22; i++) { const [bx, by] = polar(d.size * Math.sqrt(R.next()) * .9, rnd(0, 360)), r = d.size * rnd(.1, .32), q = c.createRadialGradient(d.x + bx, d.y + by, 0, d.x + bx, d.y + by, r); q.addColorStop(0, `rgba(96,72,52,${rnd(.03, .11) * force})`); q.addColorStop(1, 'rgba(96,72,52,0)'); c.fillStyle = q; c.fillRect(d.x + bx - r, d.y + by - r, 2 * r, 2 * r); }
        for (let w = 34; w > 1; w -= 3) { c.lineWidth = w; c.strokeStyle = `rgba(122,80,30,${w < 5 ? .3 : .018 + .02 * (1 - w / 34)})`; c.stroke(rims[0]); }
        c.lineWidth = 1.4; c.strokeStyle = 'rgba(122,80,30,.16)'; c.setLineDash([d.size * .9, d.size * .3, d.size * .4, d.size * .5]); c.stroke(rims[1]); c.stroke(rims[2]); c.setLineDash([]);
        c.restore();
    } else { // spilt ink
        c.fillStyle = '#191214'; const runs = [...Array(5)].map(() => [rnd(0, 360), rnd(.12, .42), rnd(5, 10)]);
        c.fill(shape(at(blob(x, y, d.size, R, [[2, .1], [3, .08], [7, .03]]).map(q => { const a = Math.atan2(q[0] - x, y - q[1]) * 180 / Math.PI, z = 1 + runs.reduce((t, [o, h, w]) => { const e = ((a - o + 540) % 360 + 360) % 360 - 180; return t + h * Math.exp(-e * e / (2 * w * w)); }, 0); return [x + (q[0] - x) * z, y + (q[1] - y) * z]; }))));
        for (let i = 0; i < 18; i++) { const o = runs[i % 5][0] + rnd(-22, 22), q = polar(d.size * rnd(1.25, 2.3), o), r = d.size * .09 * R.next() ** 2 + 2; c.beginPath(); c.arc(d.x + q[0], d.y + q[1], r, 0, 7); c.fill(); }
        const g = c.createRadialGradient(d.x - d.size * .3, d.y - d.size * .35, 0, d.x, d.y, d.size); g.addColorStop(0, 'rgba(255,245,235,.10)'); g.addColorStop(.5, 'rgba(255,245,235,0)'); c.fillStyle = g; c.beginPath(); c.arc(d.x, d.y, d.size * .8, 0, 7); c.fill();
    }
    c.restore();
}

/* c: a canvas in the units of the open book, 0,0 being the top left of the left page. The damage came last: it takes the notes too. */
function drawOver(c, text, words, seed) {
    (text.marks || []).forEach(m => (m.kind === 'note' ? drawNote(c, m) : drawMark(c, m, words)));
    (text.damage || []).forEach(d => drawDamage(c, d, seed));
}
drawOver.ready = ready;
S.drawOver = drawOver;
S.marks = { HANDS, INKS, MARKS, DAMAGE, linesOf, noteBox, bare, W, H };
})();
