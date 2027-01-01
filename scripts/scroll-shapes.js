/* The scrolls of the Library: five shapes, drawn in SVG for scripts/book-covers.js, which adds
   them to its designs (a tome of the kind Scroll). Look: styles/book-covers.css, “Scrolls”.

   Each: { label, sheet (its material, book-art.js), font, art, draw(t, c, kit) }. t is the record
   made by book-covers.js; the script on a scroll is its own text, in an alphabet of the Sigil Maker.
   A colour scheme: sheet, shade, light, writing, gold, metal, wax, second ink. */
window.Athenaeum = window.Athenaeum || {};
(function (ATH) {
const COLOURS = {
    indigo: ['#1f2f66', '#101a40', '#4562ab', '#f3e2b6', '#dcae5a', '#c79a4e', '#a8322b', '#8fb0e6'],
    purple: ['#4b2152', '#29102f', '#7b4684', '#f0e2c8', '#d8b36c', '#b9bfca', '#b97f26', '#d3a5dc'],
    oxblood: ['#74222a', '#421016', '#a94a52', '#f6e4bf', '#e0b263', '#c79a4e', '#2b3448', '#f0a994'],
    moss: ['#23493a', '#112a20', '#47795f', '#f0e6c4', '#d3aa5c', '#b57a45', '#a8322b', '#9fcca6'],
    lagoon: ['#1b5560', '#0c2d34', '#43909a', '#f3ead0', '#deb669', '#c79a4e', '#b3452d', '#98d6d0'],
    saffron: ['#cf942b', '#85550f', '#f0c566', '#36170f', '#7c2a18', '#6d3b22', '#7c2a18', '#8f2f1a'],
    bone: ['#e6dcc5', '#a8977a', '#fbf6ea', '#33231d', '#a97a2a', '#8a5a34', '#9c2b26', '#a5352a'],
    soot: ['#26272d', '#0d0e11', '#4b4d57', '#e6e8ee', '#aeb7c8', '#9aa3b2', '#66429f', '#a897e2'],
};
const f = v => +v.toFixed(2), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const line = (pts, close) => pts.map((p, i) => `${i ? 'L' : 'M'}${f(p[0])} ${f(p[1])}`).join('') + (close ? 'z' : '');
let uid = 0;

/* ---------- Letters ---------- */
const cx = document.createElement('canvas').getContext('2d');
const width = (s, font, z, ls = 0) => { cx.font = font.replace('$', z); return cx.measureText(s).width + ls * z * s.length; };
// The faces a title can be written in: [label, Google Fonts name and weight, css, line height, size]
const FONTS = {
    roman: ['Roman capitals', 'Cinzel:wght@700', "700 $px Cinzel", 1.12, 1, true],
    decorated: ['Decorated capitals', 'Cinzel+Decorative:wght@700', "700 $px 'Cinzel Decorative'", 1.12, 1],
    uncial: ['Uncial', 'Uncial+Antiqua', "400 $px 'Uncial Antiqua'", 1.15, 1],
    gothic: ['Gothic', 'Grenze+Gotisch:wght@600', "600 $px 'Grenze Gotisch'", .95, 1.25],
    blackletter: ['Blackletter', 'UnifrakturCook:wght@700', "700 $px UnifrakturCook", 1, 1.2],
    chancery: ['Chancery', 'Fondamento', "400 $px Fondamento", 1.05, 1.08],
    quill: ['Quill', 'Almendra:wght@700', "700 $px Almendra", 1.05, 1.12],
    cursive: ['Cursive', 'Tangerine:wght@700', "700 $px Tangerine", .92, 1.6],
    print: ['Old print', 'IM+Fell+English+SC', "400 $px 'IM Fell English SC'", 1.08, 1.05],
    arcane: ['Arcane', 'Metamorphous', "400 $px Metamorphous", 1.15, .95],
    carved: ['Carved', 'New+Rocker', "400 $px 'New Rocker'", 1.05, 1.08],
    pirate: ['Broad pen', 'Pirata+One', "400 $px 'Pirata One'", 1, 1.25],
};
const ITALIC = "italic 400 $px 'EB Garamond'";
// The title, as large as its room allows
function title(s, x, y, w, h, face, fill, { max = 30, ls = 0, left = false } = {}) {
    const [, , font, lh, big, up] = FONTS[face]; max *= big;
    if (up) s = s.toUpperCase();
    for (let z = max; z >= 5; z -= .5) {
        const L = []; let l = '';
        for (const k of s.split(' ')) { const t = l ? `${l} ${k}` : k; if (l && width(t, font, z, ls) > w) { L.push(l); l = k; } else l = t; }
        L.push(l);
        // (a last word alone on its line takes one from the line above when it can)
        if (L.length > 1 && !L[L.length - 1].includes(' ')) { const a = L[L.length - 2].split(' '), t = `${a[a.length - 1]} ${L[L.length - 1]}`; if (a.length > 2 && width(t, font, z, ls) <= w) { L[L.length - 1] = t; L[L.length - 2] = a.slice(0, -1).join(' '); } }
        if (z > 5 && (L.length * z * lh > h || L.some(l => width(l, font, z, ls) > w))) continue;
        const y0 = y - (L.length - 1) * z * lh / 2 + z * .35;
        return { h: L.length * z * lh, svg: `<text text-anchor="${left ? 'start' : 'middle'}" fill="${fill}" style="font:${font.replace('$', z)};letter-spacing:${ls}em">${L.map((l, i) => `<tspan x="${f(x)}" y="${f(y0 + i * z * lh)}">${esc(l)}</tspan>`).join('')}</text>` };
    }
}
const by = (s, x, y, w, z, fill, left) => { while (z > 6 && width(s, ITALIC, z) > w) z -= .5; return `<text x="${f(x)}" y="${f(y)}" text-anchor="${left ? 'start' : 'middle'}" fill="${fill}" style="font:${ITALIC.replace('$', z)}">${esc(s)}</text>`; };

/* ---------- Ornament ---------- */
const stroke = (d, c, w = 1, more = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
const leaf = (x, y, s, a, c) => `<path transform="translate(${f(x)} ${f(y)}) rotate(${f(a)}) scale(${s})" d="M0 0C2-3 7-3 10 0 7 3 2 3 0 0z" fill="${c}"/>`;
// A running vine of n waves, along x from 0 (turn it with a transform)
function vine(n, step, h, c, c2) {
    let d = 'M0 0', o = '';
    for (let i = 0; i < n; i++) {
        const x = i * step, s = i % 2 ? -1 : 1;
        d += `C${f(x + step * .3)} ${f(-s * h * 1.3)} ${f(x + step * .7)} ${f(-s * h * 1.3)} ${f(x + step)} 0`;
        d += `M${f(x + step * .12)} ${f(-s * h * .45)}C${f(x + step * .35)} ${f(s * h * .9)} ${f(x + step * .85)} ${f(s * h * .6)} ${f(x + step * .68)} ${f(-s * h * .1)}C${f(x + step * .58)} ${f(-s * h * .5)} ${f(x + step * .36)} ${f(-s * h * .15)} ${f(x + step * .5)} ${f(s * h * .1)}M${f(x + step)} 0`;
        o += leaf(x + step * .5, -s * h * .98, h * .085, s > 0 ? -40 : 40, c) + leaf(x + step * .3, s * h * .35, h * .07, s > 0 ? 100 : -100, c) + `<circle cx="${f(x + step * .5)}" cy="${f(s * h * .12)}" r="${f(h * .17)}" fill="${c2}"/><circle cx="${f(x + step * .84)}" cy="${f(s * h * .72)}" r="${f(h * .1)}" fill="${c}"/>`;
    }
    return stroke(d, c, f(Math.max(.55, h * .13))) + o;
}
const key = (x, y, n, s) => { let d = `M${f(x)} ${f(y + s)}`; for (let i = 0; i < n; i++) d += `v${-s}h${f(s * 1.25)}v${f(s * .7)}h${f(-s * .7)}v${f(-s * .35)}m${f(s * .7)} ${f(s * .35)}v${f(s * .3)}h${f(s * .35)}`; return d; };   // a key pattern
const beads = (x, y, w, n, r, c) => Array.from({ length: n }, (_, i) => `<circle cx="${f(x + w * (i + .5) / n)}" cy="${y}" r="${r}" fill="${c}"/>`).join('');
const fleuron = (x, y, s, c, c2) => `<g transform="translate(${x} ${y}) scale(${s})">${[0, 180].map(a => `<g transform="rotate(${a})">${stroke('M5 0C12-7 20-5 22 0S30 5 38 0', c, 1)}${leaf(11, -4, .8, -30, c)}${leaf(24, 1, .7, 40, c)}<circle cx="41" cy="0" r="1.2" fill="${c}"/></g>`).join('')}<path d="M0-5L4 0 0 5-4 0z" fill="${c2}"/><path d="M0-5L4 0 0 5-4 0z" fill="none" stroke="${c}" stroke-width=".8"/></g>`;
// The emblem in a roundel: rings, petals, rays
function roundel(t, x, y, r, c, g, kit, paper) {
    let ray = '', pet = '', dots = '';
    for (let i = 0; i < 48; i++) { const a = i / 48 * 6.2832, k = i % 4 === 0 ? 1.62 : i % 2 ? 1.36 : 1.46; ray += `M${f(x + r * 1.24 * Math.cos(a))} ${f(y + r * 1.24 * Math.sin(a))}L${f(x + r * k * Math.cos(a))} ${f(y + r * k * Math.sin(a))}`; if (i % 4 === 2) dots += `<circle cx="${f(x + r * 1.58 * Math.cos(a))}" cy="${f(y + r * 1.58 * Math.sin(a))}" r="${f(r * .035)}" fill="${g}"/>`; }
    for (let i = 0; i < 24; i++) pet += `<path transform="translate(${x} ${y}) rotate(${i * 15})" d="M${f(r * .98)} ${f(-r * .1)}Q${f(r * 1.2)} 0 ${f(r * .98)} ${f(r * .1)}" fill="none" stroke="${g}" stroke-width="${f(r * .03)}"/>`;
    return `<circle cx="${x}" cy="${y}" r="${f(r * .96)}" fill="${c[1]}" fill-opacity=".42"/>${stroke(ray, g, f(r * .035))}${dots}${pet}<circle cx="${x}" cy="${y}" r="${f(r * .96)}" fill="none" stroke="${g}" stroke-width="${f(r * .06)}"/><circle cx="${x}" cy="${y}" r="${f(r * .86)}" fill="none" stroke="${g}" stroke-width="${f(r * .02)}"/>${kit.emb(t, x, y, r * .05, c[3], 1.35, paper)}`;
}
// Lines of the scroll's own words, ruled, with their capitals in the second ink
function script(t, x, y, w, n, lh, z, c, kit, { short = 1, skip = 0, from = 0 } = {}) {
    if (!t.signs.length) return '';
    cx.font = `${z}px ${t.signFont.replace(/&quot;|'/g, '"')}`;
    let i = from, o = '', rules = '';
    for (let r = 0; r < n; r++) {
        const a = r < skip ? z * 2.9 : 0, W = (r === n - 1 ? w * short : w) - a, L = [];
        for (let k = 0; ;) { const g = t.signs[i % t.signs.length], gw = cx.measureText(g).width + z * .14; if (k + gw > W) break; L.push(g); k += gw; i++; }
        const cap = (r * 7 + 3) % 5 === 0 && L.length > 3 ? Math.floor(L.length * .4) : -1;
        rules += `M${f(x)} ${f(y + r * lh + z * .22)}h${f(w)}`;
        o += `<text x="${f(x + a)}" y="${f(y + r * lh)}" textLength="${f(W)}" fill="${c[3]}" fill-opacity="${f(.86 + .12 * Math.sin(r * 2.3))}" style="font:${z}px ${t.signFont}">${L.map((g, j) => j === cap ? `<tspan fill="${c[7]}">${esc(g)}</tspan>` : esc(g)).join('')}</text>`;
    }
    if (skip) o += `<rect x="${f(x)}" y="${f(y - z * .95)}" width="${f(z * 2.5)}" height="${f(z * 2.5)}" fill="${c[1]}" stroke="${c[4]}" stroke-width=".8"/><text x="${f(x + z * 1.25)}" y="${f(y + z * .95)}" text-anchor="middle" fill="${c[7]}" style="font:${f(z * 1.9)}px ${t.signFont}">${esc(t.signs[from % t.signs.length])}</text>`;
    return stroke(rules, c[3], .3, 'stroke-opacity=".28"') + o;
}

/* ---------- Matter ---------- */
// The definitions of a drawing: gold that catches the light, the tile of its material, its shades
function defs(id, c, tile, r) {
    const S = (o, col, a = 1) => `<stop offset="${o}" stop-color="${col}" stop-opacity="${a}"/>`, dx = Math.round(r() * 180), dy = Math.round(r() * 180);
    const round = (n, v) => `<linearGradient id="${id}${n}" ${v ? 'x1="0" y1="0" x2="1" y2="0"' : 'x1="0" y1="0" x2="0" y2="1"'}>${S(0, '#000', .62)}${S(.1, '#000', .3)}${S(.27, '#fff', .07)}${S(.34, '#fff', .3)}${S(.42, '#fff', .07)}${S(.6, '#000', .06)}${S(.88, '#000', .48)}${S(1, '#000', .68)}</linearGradient>`;
    return `<defs><linearGradient id="${id}g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="37" y2="52" spreadMethod="reflect">${S(0, c[4])}${S(.35, c[4])}${S(.55, mixed(c[4], '#ffffff', .42))}${S(.72, c[4])}${S(1, mixed(c[4], '#000000', .22))}</linearGradient>
<pattern id="${id}t" width="180" height="180" x="${dx}" y="${dy}" patternUnits="userSpaceOnUse"><image href="${tile}" width="180" height="180" opacity="${lum(c[0]) > .5 ? .62 : 1}"/></pattern>
<linearGradient id="${id}m" x1="0" y1="0" x2="0" y2="1">${S(0, mixed(c[5], '#ffffff', .25))}${S(.35, mixed(c[5], '#ffffff', .62))}${S(.55, c[5])}${S(1, mixed(c[5], '#000000', .55))}</linearGradient>${round('h')}${round('v', true)}</defs>`;
}
const mixed = (a, b, k) => { const { hex, mix } = ATH.bookArt.kit; return `#${mix(hex(a), hex(b), k).map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`; };
// An uneven edge, from a to b
function edge(a, b, r, amp = .8, step = 5) {
    const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)), nx = -(b[1] - a[1]), ny = b[0] - a[0], l = Math.hypot(nx, ny), P = [a];
    for (let i = 1; i < n; i++) { const k = i / n, o = (r() - .5) * amp * 2 * (r() < .06 ? 2.6 : 1); P.push([a[0] + (b[0] - a[0]) * k + nx / l * o, a[1] + (b[1] - a[1]) * k + ny / l * o]); }
    return [...P, b];
}
// A sheet: its colour, its material, an edge that is lighter where it is cut
const sheet = (d, c, id, more = '') => `<path d="${d}" fill="${c[0]}"/><path d="${d}" fill="url(#${id}t)"/>${more}<path d="${d}" fill="none" stroke="${c[2]}" stroke-width=".7" stroke-opacity=".75"/>`;
const crease = (d, k = 1) => stroke(d, '#000', 1.1, `stroke-opacity="${.24 * k}"`) + stroke(d, '#fff', .5, `stroke-opacity="${.26 * k}" transform="translate(.7 .7)"`);
const fade = (x, y, w, h, id, n, from, to) => `<linearGradient id="${id}${n}" x1="0" y1="${from}" x2="0" y2="${to}"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${id}${n})"/>`;
// Sheet wound on a rod: the turns show at both ends
function roll(x, y, w, h, c, id, v, pattern = '') {
    const d = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${f(Math.min(w, h) * .1)}"`; let turns = '';
    for (let i = 1; i < 4; i++) turns += v ? `M${x + 1} ${f(y + i * 1.7)}h${w - 2}M${x + 1} ${f(y + h - i * 1.7)}h${w - 2}` : `M${f(x + i * 1.7)} ${y + 1}v${h - 2}M${f(x + w - i * 1.7)} ${y + 1}v${h - 2}`;
    return `${d} fill="${c[0]}"/>${pattern}${d} fill="url(#${id}t)"/>${d} fill="url(#${id}${v ? 'v' : 'h'})"/>${stroke(turns, c[1], .7, 'stroke-opacity=".8"')}${d} fill="none" stroke="${c[1]}" stroke-width=".6"/>`;
}
// A turned finial; it points to the right. FINIAL: its outline, and the lines round it
const FINIAL = ['M-2-4H4V-7.500H7.500V-4.500H9C10-8.500 17-8.500 19-3.600L21-3.200V-2C24-3.500 27-2 27.500 0 27 2 24 3.500 21 2V3.200L19 3.600C17 8.500 10 8.500 9 4.500H7.500V7.500H4V4H-2z', 'M4-7V7M7.500-7V7M9-4.500V4.500M19-3.600V3.600M21-3V3M12.500-7V7M15.500-7V7'];
const finial = (x, y, a, s, id, c) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})"><path d="${FINIAL[0]}" fill="url(#${id}m)" stroke="${mixed(c[5], '#000000', .6)}" stroke-width=".6"/>${stroke(FINIAL[1], mixed(c[5], '#000000', .6), .5, 'stroke-opacity=".7"')}</g>`;
const tassel = (x, y, s, c, dark = mixed(c, '#000000', .45)) => `<g transform="translate(${f(x)} ${f(y)}) scale(${s})"><path d="M-3.500 4C-5 12-5 18-5.500 25L-3 24-1.500 26 0 24.500 2 26 3.500 24 5.500 25C5 18 5 12 3.500 4z" fill="${c}"/>${stroke('M-2.500 6L-3.500 23M-.8 6L-1 24M1 6L1.200 24M2.600 6L3.600 23', dark, .6)}<circle cx="0" cy="1" r="3.600" fill="${c}"/><path d="M-3.700 4.200H3.700V6.200H-3.700z" fill="${dark}"/><circle cx="-1" cy="-.2" r="1" fill="#fff" fill-opacity=".35"/></g>`;
// A cord of two twisted threads
const cord = (d, a, b, w = 2) => stroke(d, mixed(a, '#000000', .5), w + .8) + stroke(d, a, w) + `<path d="${d}" fill="none" stroke="${b}" stroke-width="${w}" stroke-dasharray="${f(w * .8)} ${f(w * 1.1)}"/>`;
// Wax, poured and struck: painted by book-art.js (a plain round until it is there). A sigil fills the matrix; an emblem has a legend around it
function seal(t, x, y, r, c, kit) {
    const Art = ATH.bookArt, full = !!t.sigil, spec = { colour: c[6], seed: t.seed, full, signs: full ? [] : t.nameSigns, font: t.signFont.replace(/&quot;|'/g, '"'), wear: t.wear || '', mark: kit.emb(t, 0, 0, full ? 1.55 : 1.24, '#fff', 2.5, '#000', 4.5) };
    const name = Art.kit.hash(JSON.stringify(spec)).toString(36), k = r * 460 / 160;
    Art.waxes.set(name, spec);
    return [`<circle cx="${x}" cy="${y}" r="${f(r * .86)}" fill="${c[6]}"/><image class="sc-paint" x="${f(x - k / 2)}" y="${f(y - k / 2)}" width="${f(k)}" height="${f(k)}"/>`, fetches(kit.paint('wax', name))];
}
// The hidden picture that brings a painting into the drawing
const fetches = attrs => `<img class="sc-art" onload="this.parentNode.querySelector('.sc-paint').setAttribute('href', this.src)" ${attrs} alt="">`;
const ribbon = (d, c, k = 0) => `<path d="${d}" fill="${mixed(c[6], '#000000', k)}"/>`;
const svg = (w, h, body) => `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true">${body}</svg>`;
const start = (t, c, shape, kit) => { const id = `sc${++uid}`, r = kit.rng(t.seed + shape); return [id, r, defs(id, c, ATH.bookArt.sheet(SHAPES[shape].sheet), r), `url(#${id}g)`]; };

/* ---------- Time ---------- */
// Colours that fade: [label, what becomes of each]
const FADES = {
    none: ['Fresh', c => c],
    faded: ['Faded', c => c.map((x, i) => i === 3 ? mixed(x, '#cbbfa6', .18) : mixed(grey(x, .3), '#94897a', [.26, .16, .28, 0, .3, .18, .2, .3][i]))],
    bleached: ['Sun-bleached', c => c.map((x, i) => i === 3 ? x : grey(x, .22))],
    darkened: ['Darkened', c => c.map((x, i) => i === 3 && lum(c[0]) < .5 ? mixed(x, '#a8875a', .3) : mixed(grey(x, .12), '#2a1c10', [.38, .46, .36, .1, .28, .32, .32, .32][i]))],
};
const lum = x => { const [a, b, d] = ATH.bookArt.kit.hex(x); return (a * .3 + b * .59 + d * .11) / 255; };
const grey = (x, k) => { const v = Math.round(lum(x) * 255).toString(16).padStart(2, '0'); return mixed(x, `#${v}${v}${v}`, k); };
const faded = (c, fade) => (FADES[fade] || FADES.none)[1](c);
// An uneven line, broken again and again in its middle
function rough(a, b, r, amp, deep = 5) { if (!deep) return [a]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]), o = (r() - .5) * amp * l, m = [(a[0] + b[0]) / 2 - (b[1] - a[1]) / l * o, (a[1] + b[1]) / 2 + (b[0] - a[0]) / l * o]; return [...rough(a, m, r, amp, deep - 1), ...rough(m, b, r, amp, deep - 1)]; }
const ragged = (P, r, amp = .5, deep = 4) => line(P.flatMap((p, i) => rough(p, P[(i + 1) % P.length], r, amp, deep)), true);
const blob = (x, y, a, b, r, k = 9) => ragged(Array.from({ length: k }, (_, i) => { const q = i / k * 6.2832, s = .78 + r() * .4; return [x + a * s * Math.cos(q), y + b * s * Math.sin(q)]; }), r, .5, 3);
// What a sheet went through. body: what is drawn on it; [x, y, w, h]: where it is; keep: the height of the
// title, left whole; under: the colour seen through a hole (none: the night behind)
function aged(body, t, c, id, [x, y, w, h], keep, kit, under) {
    const r = kit.rng(`${t.seed}${t.wear}${t.shape}`), k = t.wear, X = x + w, Y = y + h, side = () => r() < .5, holes = [], marks = [], P = [];
    const free = () => { let v; do v = y + h * (.06 + r() * .88); while (v > keep[0] - 6 && v < keep[1] + 6); return v; };
    const nick = (v, d, s) => { const l = side(), e = l ? x - 3 : X + 3, q = l ? 1 : -1; holes.push(ragged([[e, v - s], [e + q * (d + 3), v + (r() - .5) * s], [e, v + s]], r, .55, 3)); };
    const flake = (n, s, col, o) => { let d = ''; for (let i = 0; i < n; i++) { const u = x + r() * w, v = y + r() * h; if (t.art && t.shape === 'hanging' && v > 82 && v < 230 && u > 43 && u < 157) continue; const in_ = v > keep[0] && v < keep[1], q = s * (.25 + r() * r()) * (in_ ? .4 : 1); d += blob(u, v, q * (1 + r()), q, r, 6); } marks.push(`<path d="${d}" fill="${col}" fill-opacity="${o}"/>`); };
    const scratch = (n, l) => { let d = ''; for (let i = 0; i < n; i++) { const u = x + r() * w, v = free(), a = r() * 6.3, q = l * (.3 + r()); d += `M${f(u)} ${f(v)}q${f(Math.cos(a) * q / 2 + 2)} ${f(Math.sin(a) * q / 2)} ${f(Math.cos(a) * q)} ${f(Math.sin(a) * q)}`; } marks.push(stroke(d, '#fff', .5, 'stroke-opacity=".3"') + stroke(d, '#000', .5, 'stroke-opacity=".3" transform="translate(.6 .6)"')); };
    const fold = v => crease(`M${x} ${f(v)}C${f(x + w * .3)} ${f(v + (r() - .5) * 12)} ${f(x + w * .7)} ${f(v + (r() - .5) * 12)} ${X} ${f(v + (r() - .5) * 10)}`, 1.3);
    const tide = (u, v, a, b) => { const d = blob(u, v, a, b, r, 11); marks.push(`<path d="${d}" fill="#3a2508" fill-opacity=".2"/><path d="${d}" fill="none" stroke="#1d1204" stroke-opacity=".5" stroke-width="1.200"/><path d="${d}" fill="none" stroke="#1d1204" stroke-opacity=".17" stroke-width="5"/>`); };
    const tan = h > w ? 1 : h / w;
    if (k === 'worn') { flake(150, 1.7, c[0], .8); flake(16, 5, c[2], .13); scratch(16, 22); for (let i = 0; i < 9; i++) nick(y + r() * h, 1.500 + r() * 2, 2 + r() * 2); }
    if (k === 'battered') { flake(230, 2.200, c[0], .85); flake(22, 6, c[2], .14); scratch(26, 34); for (let i = 0; i < 4; i++) marks.push(fold(free())); tide(x + w * (.15 + r() * .7), Y - h * .1, w * .2, h * .08);
        for (let i = 0; i < 5; i++) nick(free(), 9 + r() * 13, 2.500 + r() * 4); for (let i = 0; i < 9; i++) nick(y + r() * h, 2 + r() * 3, 2 + r() * 3); for (let i = 0; i < 3; i++) holes.push(blob(x + w * (.15 + r() * .7), free(), 2.500 + r() * 4, 2 + r() * 3, r)); }
    if (k === 'water') { const l = side(); tide(l ? x + w * .1 : X - w * .1, Y - h * .16, w * .52 * (.6 + .4 * tan), h * .27); tide(l ? x + w * .2 : X - w * .2, Y - h * .06, w * .4 * (.6 + .4 * tan), h * .16); tide(l ? X : x, y + h * .05, w * .3 * tan, h * .12); tide(x + w * r(), free(), 6, 5); flake(90, 2, c[0], .75); }
    if (k === 'scorched') { const l = side(), e = l ? x - 16 : X + 16, q = l ? 1 : -1, W = Math.min(w, 150) + 24, burn = [];
        burn.push(ragged([[e, Y - Math.min(h * .4, 78)], [e + q * W * .16, Y - Math.min(h * .3, 60)], [e + q * W * .24, Y - Math.min(h * .16, 34)], [e + q * W * .5, Y - 9], [e + q * W * .58, Y + 16], [e, Y + 16]], r, .5, 5));
        burn.push(ragged([[l ? X + 4 : x - 4, y + h * .1], [(l ? X : x) - q * W * .09, y + h * .15], [l ? X + 4 : x - 4, y + h * .24]], r, .6, 4)); for (let i = 0; i < 3; i++) burn.push(blob(e + q * W * (.3 + r() * .5), Y - h * (.13 + r() * .16), 3 + r() * 4, 3 + r() * 3, r));
        for (const [n, o, col] of [[34, .1, '#120a05'], [22, .16, '#120a05'], [13, .3, '#0d0704'], [6, .75, '#080503'], [1.300, .7, '#7a4a22']]) marks.push(`<path d="${burn.join('')}" fill="none" stroke="${col}" stroke-opacity="${o}" stroke-width="${n}" stroke-linejoin="round"/>`); holes.push(...burn); }
    if (k === 'clawed') { const [u, v, L, lean] = t.claw; flake(60, 1.500, c[0], .7);
        for (let i = 0; i < 4; i++) { const a = u - i * 13, s = v + Math.abs(i - 1.300) * 9, e = L * (1 - Math.abs(i - 1.500) * .14), n = 14, A = [], B = []; for (let j = 0; j <= n; j++) { const q = j / n, wd = 3.600 * Math.pow(Math.sin(Math.PI * Math.min(1, q * .92 + .06)), .7) * (.8 + r() * .4), mx = a - lean * e * q - 5 * Math.sin(q * 3), my = s + e * q; A.push([mx - wd, my]); B.unshift([mx + wd * .8, my + 1]); } holes.push(line([...A, ...B], true)); } }
    if (t.fade === 'bleached') { const l = side(); P.push(`<linearGradient id="${id}sun" x1="${l ? 0 : 1}" y1="0" x2="${l ? 1 : 0}" y2=".35"><stop offset="0" stop-color="#efe6d2" stop-opacity=".62"/><stop offset=".3" stop-color="#efe6d2" stop-opacity=".25"/><stop offset=".62" stop-color="#efe6d2" stop-opacity=".07"/><stop offset="1" stop-color="#efe6d2" stop-opacity="0"/></linearGradient>`); marks.unshift(`<rect x="${x - 4}" y="${y - 20}" width="${w + 8}" height="${h + 40}" fill="url(#${id}sun)"/>`); }
    if (t.fade === 'faded') flake(70, 1.600, c[0], .6);
    if (t.fade === 'darkened') { P.push(`<radialGradient id="${id}sun" r=".78"><stop offset=".45" stop-color="#150c04" stop-opacity="0"/><stop offset="1" stop-color="#150c04" stop-opacity=".72"/></radialGradient>`); marks.push(`<rect x="${x - 4}" y="${y - 20}" width="${w + 8}" height="${h + 40}" fill="url(#${id}sun)"/>`); }
    if (!marks.length && !holes.length) return body;
    const gone = holes.join(''), rim = gone && k !== 'scorched' ? stroke(gone, mixed(c[2], '#ffffff', .25), 1.500, 'stroke-opacity=".8"') : '';
    return `${P.join('')}<clipPath id="${id}out"><path d="${t.outline}"/></clipPath>${under || !gone ? '' : `<mask id="${id}hole" maskUnits="userSpaceOnUse" x="${x - 30}" y="${y - 40}" width="${w + 60}" height="${h + 80}"><rect x="${x - 30}" y="${y - 40}" width="${w + 60}" height="${h + 80}" fill="#fff"/><path d="${gone}" fill="#000"/></mask>`}<g${under || !gone ? '' : ` mask="url(#${id}hole)"`}>${body}<g clip-path="url(#${id}out)">${marks.join('')}${rim}${under && gone ? `<path d="${gone}" fill="${k === 'scorched' ? '#0a0604' : under}"/><path d="${gone}" fill="none" stroke="#000" stroke-opacity=".5" stroke-width=".8" transform="translate(.7 1)"/>` : ''}</g></g>`;
}

/* ---------- The five shapes ---------- */
const SHAPES = {
/* Rolled, tied and sealed. Its ornament is laid on a cylinder: at(angle, height) */
sealed: { label: 'Sealed roll', sheet: 'vellum', font: 'roman', draw(t, c, kit) {
    c = faded(c, t.fade);
    const [id, r, D, g] = start(t, c, 'sealed', kit), m = 100, R = 62, top = 46, low = 306, bend = 15, [wax, art] = seal(t, m, 236, 28, c, kit);
    const at = (a, y) => [m + R * Math.sin(a), y + bend * Math.cos(a)], arc = (y, a = -1.5708, b = 1.5708, k = 30) => Array.from({ length: k + 1 }, (_, i) => at(a + (b - a) * i / k, y));
    const body = `M${m - R} ${top}V${low}${line(arc(low)).replace('M', 'L')}V${top}z`;
    // borders: a key pattern and a row of lozenges between rules
    const run = (n, y, pts) => { let d = ''; for (let i = 0; i < n; i++) d += line(pts.map(([u, v]) => at(-1.5708 + (i + u) / n * 3.1416, y + v))); return d; };
    const KEY = [[0, 8], [0, 0], [.72, 0], [.72, 6], [.3, 6], [.3, 3]], KEY2 = [[.72, 8], [1, 8]], band = (y, up) => stroke(run(17, y, KEY) + run(17, y, KEY2), g, 1) + [-3.500, 11.500].map(v => stroke(line(arc(y + v)), g, 1.2)).join('') + [-5.500, 13.500].map(v => stroke(line(arc(y + v)), g, .45)).join('') + stroke(run(17, up ? y + 17 : y - 9.500, [[.5, -2], [.8, 0], [.5, 2], [.2, 0], [.5, -2]]), g, .6);
    // a powder of lozenges and dots over the rest of the roll
    let net = '', dots = ''; for (let j = 0; j < 19; j++) for (let i = 0; i < 12; i++) { const a = -1.5 + (i + (j % 2) / 2) * .273, y = top + 30 + j * 11.500; if (a > 1.5) continue; net += line([at(a, y - 5.750), at(Math.min(1.57, a + .136), y), at(a, y + 5.750), at(Math.max(-1.57, a - .136), y)], true); const [X, Y] = at(a, y); dots += `<ellipse cx="${f(X)}" cy="${f(Y)}" rx="${f(1.05 * Math.cos(a) + .1)}" ry="1.05"/>`; }
    const py = 76, ph = 98, pa = .99, panel = d => line([...arc(py + d, -pa + d * .012, pa - d * .012, 16), ...arc(py + ph - d, -pa + d * .012, pa - d * .012, 16).reverse()], true);
    const T = title(t.name, m, 132, 88, 66, t.face, c[3], { max: 19, ls: .02 });
    const cut = edge(at(1.18, top - 2), at(1.18, low + 1), r, .5, 7), rib = 212, rh = 15, tail = (x, k, l) => `M${x - 6} ${rib + 12}C${x - 8 + k * .4} ${rib + 30} ${x - 9 + k} ${rib + 40} ${x - 9 + k * 1.3} ${rib + l}L${x - 1 + k * 1.2} ${rib + l - 8} ${x + 6 + k * 1.3} ${rib + l + 2}C${x + 7 + k} ${rib + 40} ${x + 8 + k * .3} ${rib + 28} ${x + 6} ${rib + 12}z`;
    let turns = ''; for (let a = 0; a <= 6.2832 * 5.6; a += .14) { const k = 1 - a / (6.2832 * 5.6) * .84; turns += `${a ? 'L' : 'M'}${f(m + (R - 1.500) * k * Math.cos(a + .35))} ${f(top + (bend - .6) * k * Math.sin(a + .35))}`; }
    return svg(200, 344, `${D}${finial(m, low + 13, 90, .82, id, c)}${aged(`<path d="${body}" fill="${c[0]}"/><path d="${body}" fill="url(#${id}t)"/>
${stroke(net, g, .45, 'stroke-opacity=".5"')}<g fill="${c[4]}" fill-opacity=".75">${dots}</g>${band(top + 9, true)}${band(low - 17)}
<path d="${panel(0)}" fill="${c[0]}"/><path d="${panel(0)}" fill="url(#${id}t)"/><path d="${panel(0)}" fill="${c[1]}" fill-opacity=".4"/>${stroke(panel(0), g, 1.6)}${stroke(panel(4), g, .5)}
${[[-pa + .13, py + 9, 0], [pa - .13, py + 9, 90], [pa - .13, py + ph - 9, 180], [-pa + .13, py + ph - 9, 270]].map(([a, y, k]) => { const [X, Y] = at(a, y); return `<g transform="translate(${f(X)} ${f(Y)}) rotate(${k})">${leaf(0, 0, .8, 45, c[4])}${leaf(0, 0, .6, 8, c[4])}${leaf(0, 0, .6, 82, c[4])}</g>`; }).join('')}
<path d="${body}" fill="url(#${id}v)"/>
${stroke(line(cut), '#000', 2.600, 'stroke-opacity=".5" transform="translate(1.6 0)"')}${stroke(line(cut), c[2], 1.100)}
${T.svg}${by(t.author, m, 132 + T.h / 2 + 12.500, 76, 11.500, c[3])}`, { ...t, outline: body, claw: [m + 44, 186, 122, .5] }, c, id, [m - R, top + 10, 2 * R, low - top], [96, 176], kit, c[1])}
<ellipse cx="${m}" cy="${top}" rx="${R}" ry="${bend}" fill="${c[1]}"/>${stroke(turns, c[2], 1.700)}${stroke(turns, '#000', .5, 'stroke-opacity=".5" transform="translate(0 .9)"')}<ellipse cx="${m}" cy="${top}" rx="8" ry="2.300" fill="#000" fill-opacity=".6"/>${finial(m, top - 1, -90, .9, id, c)}
<path d="${line([...arc(rib + 3), ...arc(rib + rh + 4).reverse()], true)}" fill="#000" fill-opacity=".34"/><path d="${line([...arc(rib), ...arc(rib + rh).reverse()], true)}" fill="${c[6]}"/>${[2, rh - 2].map(v => stroke(line(arc(rib + v)), mixed(c[6], '#ffffff', .45), .8)).join('')}${stroke(run(46, rib + 4, [[.2, 0], [.8, rh - 8]]), mixed(c[6], '#ffffff', .3), .5, 'stroke-opacity=".7"')}<path d="${line([...arc(rib), ...arc(rib + rh).reverse()], true)}" fill="url(#${id}v)"/>
<g transform="translate(1.500 3)" opacity=".34">${ribbon(tail(m - 8, -10, 74), c, 1)}${ribbon(tail(m + 9, 9, 64), c, 1)}</g>
${[[m - 8, -10, 74, .12], [m + 9, 9, 64, .3]].map(([x, k, l, s]) => ribbon(tail(x, k, l), c, s) + stroke(`M${x - 4} ${rib + 14}C${x - 6 + k * .4} ${rib + 30} ${x - 7 + k} ${rib + 40} ${x - 7 + k * 1.3} ${rib + l - 4}M${x + 4} ${rib + 14}C${x + 6 + k * .3} ${rib + 28} ${x + 5 + k} ${rib + 40} ${x + 4 + k * 1.3} ${rib + l - 1}`, mixed(c[6], '#ffffff', .4), .7)).join('')}
${wax}`) + art; } },

/* Open between two rollers */
open: { label: 'Open scroll', sheet: 'papyrus', font: 'uncial', draw(t, c, kit) {
    c = faded(c, t.fade);
    const [id, r, D, g] = start(t, c, 'open', kit), L = 27, X = 173, a = 30, b = 306;
    const d = line([...edge([L, a], [L, b], r), ...edge([X, b], [X, a], r)], true), T = title(t.name, 100, 139, 104, 36, t.face, c[3], { max: 18 });
    const seam = 248; let st = ''; for (let i = 0; i < 24; i++) st += `M${f(L + 3 + i * 6.1)} ${f(seam - 2 + r())}l2.600 ${f(3.600 + r())}`;
    return svg(200, 344, `${D}${aged(`${sheet(d, c, id, `<rect x="${L}" y="${seam}" width="${X - L}" height="${b - seam}" fill="#000" fill-opacity=".07"/>`)}
${stroke(`M46 ${a}V${b}M154 ${a}V${b}M30.500 ${a}V${b}M169.500 ${a}V${b}`, g, 1)}${stroke(`M48.500 ${a}V${b}M151.500 ${a}V${b}`, g, .4)}
<g transform="translate(38.200 42) rotate(90)">${vine(16, 16.500, 6, g, c[7])}</g><g transform="translate(161.800 42) rotate(90) scale(1 -1)">${vine(16, 16.500, 6, g, c[7])}</g>
${roundel(t, 100, 83, 21, c, g, kit, mixed(c[0], c[1], .42))}
${T.svg}${by(t.author, 100, 139 + T.h / 2 + 12, 100, 11.500, c[3])}${fleuron(100, 183.500, .92, g, c[7])}
${script(t, 53, 202, 94, 7, 14.200, 10, c, kit, { skip: 2 })}
${crease(`M${L} ${seam}H${X}`, 1.2)}${stroke(st, c[2], .9)}${crease(`M${L} 126C70 124.500 130 127 ${X} 125.500`, .7)}${crease(`M${L} 172C60 173.500 120 171 ${X} 172.500`, .6)}
<path d="M${X + 1} 214l-7 2.500 5 1.500-3.500 2.500 5.500 1z" fill="#0b0b14"/><path d="M${L - 1} 98l5 1.500-3 1.500 4 2-6 1z" fill="#0b0b14"/>`, { ...t, outline: d, claw: [152, 188, 96, .55] }, c, id, [L, 40, X - L, 250], [118, 178], kit)}
${fade(L, 40, X - L, 24, id, 'a', 0, 1)}${fade(L, 268, X - L, 22, id, 'b', 1, 0)}
${finial(X + 6, 28, 0, .84, id, c)}${finial(L - 6, 28, 180, .84, id, c)}${roll(L - 5, 13, X - L + 10, 30, c, id)}
${finial(X + 9, 309, 0, .96, id, c)}${finial(L - 9, 309, 180, .96, id, c)}${roll(L - 8, 287, X - L + 16, 44, c, id)}
${stroke(`M${L - 7} 294H${X + 7}`, c[2], .8, 'stroke-opacity=".6"')}`); } },

/* Lying open sideways: the width of two books */
hand: { label: 'Handscroll', sheet: 'paper', wide: true, font: 'decorated', draw(t, c, kit) {
    c = faded(c, t.fade);
    const [id, r, D, g] = start(t, c, 'hand', kit), a = 26, b = 218, d = line([...edge([34, a], [406, a], r, .6), ...edge([406, b], [34, b], r, .6)], true);
    const T = title(t.name, 220, 137, 132, 54, t.face, c[3], { max: 22, ls: .01 });
    const net = (x, y, w, h) => { let n = ''; for (let j = 0; j * 9 < h + 9; j++) for (let i = 0; i * 9 < w + 9; i++) { const X = x + i * 9 + (j % 2) * 4.500, Y = y + j * 9; if (X < x + 4 || X > x + w - 4 || Y > y + h - 4 || Y < y + 4) continue; n += `M${f(X)} ${f(Y - 3.600)}l2.800 3.600-2.800 3.600-2.800-3.600zM${f(X)} ${f(Y - .6)}v1.200`; } return stroke(n, g, .55, 'stroke-opacity=".8"'); };
    const end = (x, w) => `${finial(x + w / 2, 19, -90, .84, id, c)}${finial(x + w / 2, 225, 90, .84, id, c)}${roll(x, 12, w, 220, c, id, true, net(x, 18, w, 208))}${stroke(`M${x} 22.500h${w}M${x} 221.500h${w}`, g, .9)}`;
    const arch = `M152 196V84C152 70 164 66 172 60 190 48 206 47 220 38 234 47 250 48 268 60 276 66 288 70 288 84V196z`;
    return svg(440, 250, `${D}${aged(`${sheet(d, c, id)}${crease(`M118 ${a}C116.500 80 119 160 117.500 ${b}`, .8)}${crease(`M334 ${a}C335.500 90 333 150 334.500 ${b}`, .8)}
${stroke('M40 32H400M40 46H400M40 198H400M40 212H400', g, .9)}${stroke(key(56, 34.500, 0, 8), g, .8)}
<g transform="translate(58 39)">${vine(20, 16.200, 5, g, c[7])}</g><g transform="translate(58 205)">${vine(20, 16.200, 5, g, c[7])}</g>
${script(t, 62, 64, 80, 9, 14.600, 10.500, c, kit, { skip: 2 })}${script(t, 298, 64, 74, 9, 14.600, 10.500, c, kit, { from: 120 })}
<path d="${arch}" fill="${c[0]}"/><path d="${arch}" fill="url(#${id}t)"/><path d="${arch}" fill="${c[1]}" fill-opacity=".34"/>${stroke(arch, g, 1.8)}<g transform="translate(220 122) scale(.955 .955) translate(-220 -122)">${stroke(arch, g, .5)}</g>
${leaf(153, 60, 1.100, -35, c[4])}${leaf(150, 64, .9, -100, c[4])}${leaf(287, 60, 1.100, 215, c[4])}${leaf(290, 64, .9, -80, c[4])}
${roundel(t, 220, 82, 16.500, c, g, kit, mixed(c[0], c[1], .55))}${T.svg}${by(t.author, 220, 137 + T.h / 2 + 13, 128, 13, c[3])}${T.h < 34 ? fleuron(220, 184, .8, g, c[7]) : ''}
<path d="M232 219l3-6.500 2.500 4 2-2.500 2.500 6z" fill="#0b0b14"/>`, { ...t, outline: d, claw: [146, 40, 166, .28] }, c, id, [52, a, 336, b - a], [100, 170], kit)}
<linearGradient id="${id}a"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient><rect x="52" y="${a}" width="22" height="${b - a}" fill="url(#${id}a)"/><rect x="-388" y="${a}" width="20" height="${b - a}" fill="url(#${id}a)" transform="scale(-1 1)"/>
${end(12, 44)}${end(386, 38)}
${cord('M34 7C22 2 10 8 9 22 8 40 10 62 8 84', c[6], g, 1.8)}${tassel(8, 86, .95, c[6])}`); } },

/* An indented charter, folded and unfolded, its seal hanging by a braid */
charter: { label: 'Charter', sheet: 'vellum', font: 'gothic', draw(t, c, kit) {
    c = faded(c, t.fade);
    const [id, r, D, g] = start(t, c, 'charter', kit), L = 13, X = 187, b = 238, [wax, art] = seal(t, 100, 288, 34, c, kit);
    // the wavy cut, through a word: the other half is on the other copy
    let top = [[L, 16]]; const n = 6, amp = () => 6 + r() * 3; for (let i = 0; i < n; i++) { const A = amp(), w = (X - L) / n; for (let k = 1; k <= 10; k++) top.push([L + w * (i + k / 10), 14 - A * Math.sin(k / 10 * 6.2832) * (i % 2 ? .8 : 1)]); }
    const d = line([...top, ...edge([X, 14], [X, b], r, .7), ...edge([L, b], [L, 16], r, .7)], true);
    const first = (t.name.match(/[\p{L}\p{N}]/u) || ['A'])[0].toUpperCase(), T = title(t.name, 72, 69, 104, 44, t.face, c[3], { max: 26, left: true });
    const cutWord = Array.from({ length: 9 }, (_, i) => t.nameSigns[i % (t.nameSigns.length || 1)] || '').join('');
    let pricks = ''; for (let i = 0; i < 8; i++) pricks += `<circle cx="18.500" cy="${f(124 + i * 11.500)}" r=".7"/><circle cx="181.500" cy="${f(124 + i * 11.500)}" r=".7"/>`;
    const braid = (x1, y1, x2, y2) => { let o = stroke(`M${x1} ${y1}L${x2} ${y2}`, mixed(c[6], '#000000', .55), 6); const k = 16; for (let i = 0; i < k; i++) { const x = x1 + (x2 - x1) * (i + .5) / k, y = y1 + (y2 - y1) * (i + .5) / k; o += stroke(`M${f(x - 2.200)} ${f(y - 1.600)}L${f(x)} ${f(y + .8)}L${f(x + 2.200)} ${f(y - 1.600)}`, i % 2 ? c[4] : mixed(c[6], '#ffffff', .18), 1.7); } return o; };
    return svg(200, 344, `${D}${tassel(93, 316, .85, c[6])}${tassel(107, 318, .78, c[6])}
<clipPath id="${id}c"><path d="${d}"/></clipPath>${aged(`${sheet(d, c, id)}<g clip-path="url(#${id}c)"><text x="100" y="28" text-anchor="middle" textLength="158" fill="${c[7]}" style="font:22px ${t.signFont}">${esc(cutWord)}</text></g>
${stroke('M22 38H178', g, 1.200)}${stroke('M22 40.500H178', g, .4)}
<rect x="22" y="47" width="44" height="44" fill="${c[1]}" fill-opacity=".62"/><g opacity=".85"><g transform="translate(26 58)">${vine(3, 12.300, 5, g, c[7])}</g><g transform="translate(26 81)">${vine(3, 12.300, 5, g, c[7])}</g></g><rect x="22" y="47" width="44" height="44" fill="none" stroke="${g}" stroke-width="1.800"/><rect x="25" y="50" width="38" height="38" fill="none" stroke="${g}" stroke-width=".5"/>
<text x="44" y="83.500" text-anchor="middle" fill="${c[3]}" stroke="${c[1]}" stroke-width="3" paint-order="stroke" style="font:${FONTS[t.face][2].replace('$', f(34 * FONTS[t.face][4]))}">${esc(first)}</text>
<g transform="translate(28 98) rotate(90) scale(.8)">${vine(9, 14, 4.500, g, c[7])}</g>
${T.svg}${by(t.author, 72, 69 + T.h / 2 + 12.500, 104, 12, c[3], true)}
<g fill="#000" fill-opacity=".55">${pricks}</g>
${script(t, 40, 126, 136, 6, 13.200, 10, c, kit, { short: .5 })}${stroke('M112 192C122 184 126 200 134 191S146 184 150 192 160 198 172 186M118 197H168', c[3], .9)}
${[72, 130].map(x => crease(`M${x} 8C${x + 1} 80 ${x - 1} 150 ${x} ${b}`, .9)).join('')}${[110, 164].map(y => crease(`M${L} ${y}C70 ${y + 1} 130 ${y - 1} ${X} ${y}`, .9)).join('')}
${[72, 130].flatMap(x => [110, 164].map(y => `<path d="M${x - 2} ${y}l2-1.500 2.500 1-1.500 1.800z" fill="#000" fill-opacity=".45"/>`)).join('')}
<path d="M${L - .5} 209H${X + .5}V${b}H${L - .5}z" fill="#000" fill-opacity=".3" transform="translate(0 -3)"/>${sheet(line([...edge([L - 1, 210], [X + 1, 210], r, .6), ...edge([X + 1, b], [L - 1, b], r, .4)], true), c, id, `<path d="M${L} 210H${X}V${b}H${L}z" fill="${c[2]}" fill-opacity=".34"/><path d="M${L} 232H${X}V${b}H${L}z" fill="#000" fill-opacity=".2"/>`)}
${stroke('M18 214.500H182', g, .5)}<g transform="translate(22 224)">${vine(4, 14, 4.200, g, c[7])}</g><g transform="translate(178 224) scale(-1 1)">${vine(4, 14, 4.200, g, c[7])}</g>`, { ...t, claw: [156, 122, 116, .5], outline: `${d}M${L - 2} 209H${X + 2}V${b + 1}H${L - 2}z` }, c, id, [L, 16, X - L, b - 16], [44, 100], kit)}
<path d="M85 220h12v2.500H85zM103 220h12v2.500h-12z" fill="#0b0b14" fill-opacity=".85"/>${braid(91, 222, 97, 272)}${braid(109, 222, 103, 272)}
${wax}`) + art; } },

/* A painting mounted on silk */
hanging: { label: 'Hanging scroll', sheet: 'silk', font: 'chancery', art: true, draw(t, c, kit) {
    c = faded(c, t.fade);
    const [id, r, D, g] = start(t, c, 'hanging', kit), L = 33, X = 167, a = 42, b = 346, T = title(t.name, 100, 269, 92, 28, t.face, c[3], { max: 20 });
    const d = line([...edge([L, a], [L, b], r, .35), ...edge([X, b], [X, a], r, .35)], true);
    // the silk: flowers in lozenges; the bands beside the painting: gold on the wax colour
    const silk = `<pattern id="${id}s" width="20" height="24" patternUnits="userSpaceOnUse" x="100" y="6"><g fill="none" stroke="${c[2]}" stroke-width=".8"><path d="M10 0L20 12 10 24 0 12z"/><path d="M10 3L17.500 12 10 21 2.500 12z" stroke-width=".4"/></g><g fill="${c[4]}" fill-opacity=".62">${[0, 72, 144, 216, 288].map(k => `<ellipse cx="10" cy="9.200" rx="1.300" ry="2" transform="rotate(${k} 10 12)"/>`).join('')}<circle cx="0" cy="0" r="1.200"/><circle cx="20" cy="0" r="1.200"/><circle cx="0" cy="24" r="1.200"/><circle cx="20" cy="24" r="1.200"/></g></pattern><pattern id="${id}k" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 8C0 3 8 3 8 8M2 8C2 5 6 5 6 8M-4 4C-4-1 4-1 4 4M4 4C4-1 12-1 12 4" fill="none" stroke="${c[4]}" stroke-width=".7"/></pattern>`;
    const strip = (y, h) => `<rect x="43" y="${y}" width="114" height="${h}" fill="${mixed(c[6], '#000000', .28)}"/><rect x="43" y="${y}" width="114" height="${h}" fill="url(#${id}k)"/><path d="M43 ${y}h114M43 ${y + h}h114" stroke="${g}" stroke-width=".7"/>`;
    const futai = x => `<g><rect x="${x - 4.500}" y="${a}" width="9" height="33" fill="#000" fill-opacity=".35" transform="translate(1.200 1.500)"/><rect x="${x - 4.500}" y="${a}" width="9" height="33" fill="${mixed(c[6], '#000000', .15)}"/><rect x="${x - 4.500}" y="${a}" width="9" height="33" fill="url(#${id}k)"/>${stroke(`M${x - 4.500} ${a}v33h9v-33`, g, .6)}${tassel(x - 3.500, a + 34, .24, c[4])}${tassel(x + 3.500, a + 34, .24, c[4])}</g>`;
    const px = 47, py = 85, pw = 106, ph = 142;
    return `${svg(200, 372, `${D}${silk}${aged(`<path d="${d}" fill="${c[0]}"/><path d="${d}" fill="url(#${id}s)" fill-opacity=".9"/>${sheet(d, ['none', c[1], c[2]], id)}
${cord('M56 37C70 26 88 14 100 11C112 14 130 26 144 37', c[6], g, 2)}<circle cx="100" cy="9" r="4.200" fill="url(#${id}m)" stroke="#000" stroke-opacity=".5" stroke-width=".5"/><circle cx="100" cy="8.500" r="1.300" fill="#000" fill-opacity=".5"/>
<rect x="43" y="72" width="114" height="222" fill="${c[1]}"/><rect x="43" y="72" width="114" height="222" fill="url(#${id}t)"/>${strip(72, 11)}${strip(229, 9)}
<image class="sc-paint" x="${px}" y="${py}" width="${pw}" height="${ph}" preserveAspectRatio="xMidYMid slice"/><rect x="${px}" y="${py}" width="${pw}" height="${ph}" fill="url(#${id}t)" opacity=".55"/><rect x="${px}" y="${py}" width="${pw}" height="${ph}" fill="none" stroke="${g}" stroke-width="1.200"/><g transform="translate(140 214)"><rect x="-9" y="-9" width="18" height="18" rx="1.500" fill="${mixed(c[6], '#000000', .1)}"/><rect x="-7.500" y="-7.500" width="15" height="15" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width=".6"/>${kit.emb(t, 0, 0, .42, '#fff', 2, c[6])}</g>
<rect x="47" y="241" width="106" height="50" fill="none" stroke="${g}" stroke-width="1"/><rect x="49.500" y="243.500" width="101" height="45" fill="none" stroke="${g}" stroke-width=".35"/>
${T.svg.replace(/ y="([\d.]+)"/g, (m, y) => ` y="${f(y - 9)}"`)}${by(t.author, 100, 260 + T.h / 2 + 10, 92, 10.500, c[3])}
<rect x="43" y="72" width="114" height="222" fill="none" stroke="${g}" stroke-width=".9"/>${futai(66)}${futai(134)}
${crease(`M${L} 306C80 307.500 120 304.500 ${X} 306`, .9)}${crease(`M${L} 60C80 58.500 120 61.500 ${X} 60`, .6)}${fade(L, 326, X - L, 18, id, 'b', 1, 0)}`, { ...t, outline: d, claw: [146, 84, 150, .42] }, c, id, [L, a, X - L, b - a], [238, 296], kit)}
<path d="M${L - 4} 36h${X - L + 8}v5q0 4-4 4H${L}q-4 0-4-4z" fill="url(#${id}m)" stroke="#000" stroke-opacity=".5" stroke-width=".6"/>${[56, 144].map(x => `<circle cx="${x}" cy="37.500" r="2.400" fill="none" stroke="url(#${id}m)" stroke-width="1.500"/>`).join('')}
${finial(X + 3, 349, 0, .9, id, c)}${finial(L - 3, 349, 180, .9, id, c)}${roll(L - 3, 338, X - L + 6, 23, c, id, false, `<rect x="${L - 3}" y="338" width="${X - L + 6}" height="23" fill="url(#${id}s)"/>`)}`)}
${fetches(t.picture || kit.paint('wash', t.art || 'peaks', t.seed, ['#eadfc6', mixed(c[1], '#000000', .25), c[6]]))}`; } },
};

// What the pop-up needs to look like the open scroll: its colours, its material, its rollers
function reader(t, colours, shape, kit) {
    const c = colours, id = `sc${++uid}`, D = defs(id, c, ATH.bookArt.sheet(SHAPES[shape].sheet), kit.rng('reader')), knob = side => `<svg class="sc-knob sc-knob--${side}" viewBox="-3 -10 32 20" aria-hidden="true">${D}${finial(0, 0, 0, 1, id, c)}</svg>`;
    const F = FONTS[t.face];
    return {
        light: lum(c[0]) > .5,
        titleStyle: `font:${F[2].replace('$px', `${f(2.3 * F[4])}rem`)};line-height:${F[3]}${F[5] ? ';text-transform:uppercase' : ''}`,
        style: { '--sheet': c[0], '--shade': c[1], '--light': c[2], '--writing': c[3], '--gold': c[4], '--second': c[7], '--tile': `url(${ATH.bookArt.sheet(SHAPES[shape].sheet)})` },
        roller: `<div class="sc-roller">${knob('left')}<span></span>${knob('right')}</div>`,
        emblem: `<svg viewBox="-36 -36 72 72" aria-hidden="true">${roundel(t, 0, 0, 21, c, c[4], kit, mixed(c[0], c[1], .42))}</svg>`,
    };
}
ATH.scrollShapes = { fleuron, FINIAL, SHAPES, COLOURS, FONTS, FADES: Object.fromEntries(Object.entries(FADES).map(([k, v]) => [k, v[0]])), faded, reader };
})(window.Athenaeum);
