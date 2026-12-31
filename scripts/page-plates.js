/* The endpapers of a book, and what is drawn on its title page. Adds to ATH.pageArt (page-art.js):
     ENDPAPERS   id -> [label]: a pattern, in any of the DYES (id -> [label, six colours])
     endpaper(pattern, dye, w, h, seed, k)   a CSS background; k = the size of its motifs (1 = life size)
     dyeOf(id, seed)      the dye asked for, or one drawn by lot
     plate(style, w, h, colours)   the drawing of a title page, w x h ('' for a style that has none); wheel(w, h): where the title goes in “celestial”
     device(letter, c, c2), titleRule(c, c2)       a printer's device, an ornamental rule (SVG) */
window.Athenaeum = window.Athenaeum || {};
(function (ATH) {
const Art = ATH.pageArt, { rng, H, F, hex, mix, S } = ATH.bookArt.kit;
const f1 = v => +v.toFixed(1), TAU = Math.PI * 2;

/* ---------- Endpapers ---------- */
// ground, light, second, dark, third, accent (then the two inks of the printed patterns, where they aren't light and second)
const DYES = {
    red: ['Red and blue', ['#6f2b27', '#24404f', '#b8965a', '#33282a', '#8d4a38', '#3f5a55', '#cbb485'], ['#cbb485', '#8d4a38']], blue: ['Blue', ['#1f3350', '#c9bfa0', '#2f5674', '#16202f', '#7d93a0', '#8a6a3a']],
    green: ['Green', ['#24402f', '#c8b98a', '#4b6a4a', '#17241d', '#8a7a3e', '#6f2f2a']], brown: ['Brown', ['#4a2f20', '#c9ab78', '#7a5232', '#241710', '#96653c', '#d8c69c']],
    violet: ['Violet', ['#3a2550', '#c2a86a', '#5d3f78', '#1a1224', '#8a6f9c', '#2f4460']], black: ['Black and gold', ['#17151a', '#a98a4a', '#2c2830', '#0c0b0e', '#5b4a2a', '#3a3440']],
    wine: ['Wine', ['#5a1a2a', '#d3b27c', '#7d2c3c', '#2c0d16', '#a3564f', '#e0cda4']], teal: ['Teal', ['#1d4a4c', '#d6c08c', '#2f6c6a', '#0f2a2e', '#7aa39a', '#a4552f']],
    rose: ['Old rose', ['#b98078', '#f0e0c4', '#94575a', '#5b343c', '#d8ab98', '#6d7f78']], ivory: ['Ivory', ['#d9caa4', '#8a6a3a', '#c8b58a', '#5e4526', '#eadfc2', '#a5814c']],
};
const dyeOf = (id, seed) => (DYES[id] ? id : Object.keys(DYES)[Math.floor(rng(`${seed}dye`)() * 7)]);

// Painted point by point: (a, b) a point of the sheet, s a seed, P the dye -> a colour
const band = (v, P) => { const q = ((v % P.length) + P.length) % P.length, k = Math.floor(q), t = q - k; return [mix(P[(k + P.length - 1) % P.length], P[k], S(0, .07, t)), t]; };
const vein = (c, t) => mix(c, [255, 246, 220], t > .05 && t < .09 ? .35 : 0);
const PAINTED = {
    comb: (a, b, s, P) => vein(...band(b / 13 + Math.abs(((a / 21 + .18 * F(a / 40, b / 40, s, 2)) % 1) - .5) * 4.2 + F(a / 80, b / 80, s + 3, 3) * 4 + F(a / 14, b / 14, s + 6, 2) * .5, P)),
    // the drops of colour, pressed against each other
    stone: (a, b, s, P) => {
        const x = a + (F(a / 30, b / 30, s, 3) - .5) * 26, y = b + (F(a / 30, b / 30, s + 9, 3) - .5) * 26;
        let best = null, near = 1e9, next = 1e9;
        for (const [G, off] of [[46, 0], [23, 7]]) { const u = Math.floor(x / G), v = Math.floor(y / G); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) {
            const h = H(u + i, v + j, s + off), D = Math.hypot((u + i + H(u + i, v + j, s + off + 1)) * G - x, (v + j + H(u + i, v + j, s + off + 2)) * G - y) / (G * (.55 + h * .5));
            if (D < near) { next = near; near = D; best = h; } else if (D < next) next = D; } }
        const c = P[1 + Math.floor(best * 97) % (P.length - 1)], e = next - near;
        return e < .1 ? mix(P[3], P[1], S(.1, .03, e) * .9) : mix(c, P[3], .28 * S(.35, 1, near));
    },
    // the curls drawn with a comb of wide teeth
    peacock: (a, b, s, P) => {
        const W = 58, R = 30, w = a + (F(a / 60, b / 60, s, 2) - .5) * 12, v = b + (F(a / 60, b / 60, s + 4, 2) - .5) * 12;
        const row = Math.floor(v / R);
        for (let r = row + 2; r >= row - 1; r--) { const u = w + (r & 1 ? W / 2 : 0), x = u - (Math.floor(u / W) + .5) * W, y = r * R + 8 - v, D = Math.hypot(x, y * .92);
            if (y > -6 && D < W * .56) return vein(...band(D / 5.2 + Math.abs(((Math.atan2(x, y + 7) * 4.4 + 20) % 1) - .5) * 1.5 + r * 2 + F(a / 12, b / 12, s, 2) * .6, P)); }
        return P[3];
    },
    // coloured paste, drawn through with a comb
    paste: (a, b, s, P) => {
        const col = Math.floor(b / 74), t = (b / 74) % 1, w = Math.sin(a / 27 + (col & 1 ? Math.PI : 0)) * 17, l = Math.sin((b + w + (F(a / 50, b / 50, s, 2) - .5) * 9) * .92), n = F(a / 90, b / 5, s + 2, 3);
        return t < .05 ? P[3] : mix(mix(P[0], P[3], .25 * n), mix(P[1], P[4], .45), S(.05, .95, l) * (.45 + n * .5));
    },
    // watered silk
    silk: (a, b, s, P) => {
        const n = F(a / 120, b / 34, s, 4) * 30 + F(a / 30, b / 14, s + 3, 2) * 4, l = .5 + .5 * Math.sin(b * .22 + n), t = .5 + .5 * Math.sin(b * 2.4 + n * .6);
        return mix(mix(P[0], P[3], .5 - .5 * l), P[4], .32 * l * l + .1 * t);
    },
};
function painted(kind, w, h, seed, P) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'), im = x.createImageData(w, h), d = im.data, s = rng(seed)() * 999 | 0, dye = P.map(hex);
    for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) {
        const col = PAINTED[kind](a, b, s, dye), g = (H(a, b, s) - .5) * 12, i = (b * w + a) * 4;
        for (let z = 0; z < 3; z++) d[i + z] = col[z] + g; d[i + 3] = 255;
    }
    x.putImageData(im, 0, 0); return c.toDataURL('image/webp', .9);
}

// Printed from blocks, in gold and a second colour: a tile that repeats, [width, height, drawing(g, c)]
const spray = (x, y, a, g, c) => `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M0 26C1 12-2 4 0-8M0 16c-8 0-13-5-14-12 8 0 13 4 14 12zM0 10c8 0 13-5 14-12-8 0-13 4-14 12z" fill="${c}" stroke="${g}" stroke-width="1.1"/>${[0, 72, 144, 216, 288].map(r => `<path d="M0-12C-5-17-4-23 0-25 4-23 5-17 0-12z" transform="rotate(${r} 0 -12)" fill="${g}"/>`).join('')}<circle cy="-12" r="2.600" fill="${c}"/></g>`;
const star = (x, y, r, g, n = 4) => `<path transform="translate(${x} ${y})" fill="${g}" d="M${Array.from({ length: n * 2 }, (_, i) => { const a = i * Math.PI / n - Math.PI / 2, R = i & 1 ? r * .28 : r; return `${f1(Math.cos(a) * R)} ${f1(Math.sin(a) * R)}`; }).join('L')}z"/>`;
const moon = (x, y, r, g) => `<path transform="translate(${x} ${y})" fill="${g}" d="M${f1(r * .3)} ${-r}A${r} ${r} 0 1 0 ${f1(r * .3)} ${r} ${f1(r * 1.25)} ${f1(r * 1.25)} 0 0 1 ${f1(r * .3)} ${-r}z"/>`;
const PRINTED = {
    sprigs: [96, 112, (g, c) => spray(24, 30, -14, g, c) + spray(72, 86, 14, g, c) + star(72, 28, 5, g) + star(24, 84, 5, g)],
    fans: [64, 64, (g, c) => [[32, 0], [0, 32], [64, 32], [32, 64], [0, 96], [64, 96]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="32" fill="var(--g)" stroke="${g}" stroke-width="1.6"/><circle cx="${x}" cy="${y}" r="25" fill="none" stroke="${c}" stroke-width="3.500"/><circle cx="${x}" cy="${y}" r="18" fill="none" stroke="${g}" stroke-width="1.2"/><circle cx="${x}" cy="${y}" r="10" fill="${c}" stroke="${g}"/>`).join('')],
    damask: [100, 140, (g, c) => [[50, 70], [0, 0], [100, 0], [0, 140], [100, 140]].map(([x, y]) => `<g transform="translate(${x} ${y})">${[1, -1].map(k => `<g transform="scale(${k} 1)"><path d="M0-62C10-48 31-42 31-20 31-4 17 0 9-9c8-1 11-9 5-14C7-28 0-20 0-8z" fill="${c}" stroke="${g}" stroke-width="1.3"/><path d="M0 58C6 42 26 40 30 22 33 8 20 1 11 8c7 3 8 11 2 14C6 25 0 18 0 8z" fill="${c}" stroke="${g}" stroke-width="1.3"/><path d="M34-2c9-4 12-13 9-22-8 4-12 12-9 22z" fill="${g}"/></g>`).join('')}<path d="M0-30c6 8 6 16 0 24-6-8-6-16 0-24z" fill="${g}"/><circle cy="20" r="3" fill="${g}"/></g>`).join('')],
    heavens: [180, 180, (g, c) => `<g fill="none" stroke="${c}" stroke-width="1"><path d="M22 34L58 20 88 44 70 82 34 74zM88 44L126 30M112 118L146 104 164 138 130 156 112 118 84 134" /></g>${[[22, 34, 5], [58, 20, 7], [88, 44, 5], [70, 82, 8], [34, 74, 5], [126, 30, 6], [112, 118, 7], [146, 104, 5], [164, 138, 6], [130, 156, 5], [84, 134, 5]].map(([x, y, r]) => star(x, y, r, g)).join('')}${moon(150, 64, 14, g)}${moon(38, 138, 9, g)}<g fill="${g}">${[[14, 100], [100, 12], [104, 84], [170, 22], [60, 112], [16, 166], [92, 170], [150, 172], [172, 96], [54, 50]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.3"/>`).join('')}</g>`],
    arcane: [120, 120, (g, c) => { const seal = (x, y, k) => `<g transform="translate(${x} ${y})" fill="none" stroke="${g}" stroke-width="1.2"><circle r="36"/><circle r="31" stroke="${c}" stroke-width="2.500"/>${k ? '<path d="M0-26L22.500 13H-22.500zM0 26L22.500-13H-22.500z"/><circle r="8"/><circle r="1.800"/>' : `<path d="M0-26L15.300 21-24.700-8H24.700L-15.300 21z"/><circle r="26"/><circle r="6"/>`}${Array.from({ length: 24 }, (_, i) => `<path d="M0-36V-40" transform="rotate(${i * 15})"/>`).join('')}</g>`; return seal(60, 60, 1) + [[0, 0], [120, 0], [0, 120], [120, 120]].map(([x, y]) => seal(x, y, 0)).join('') + [[60, 0], [0, 60], [120, 60], [60, 120]].map(([x, y]) => star(x, y, 9, g)).join(''); }],
};
const ENDPAPERS = {
    plain: ['Plain'], comb: ['Combed'], stone: ['Pebbled'], peacock: ['Peacock'], paste: ['Paste paper'], silk: ['Watered silk'],
    sprigs: ['Sprigs'], damask: ['Damask'], fans: ['Scales'], heavens: ['Night sky'], arcane: ['Seals'],
};
function endpaper(pattern, dye, w, h, seed, k = 1) {
    const [, P, inks = [P[1], P[2]]] = DYES[dye], print = PRINTED[pattern];
    if (pattern === 'plain') return P[0];
    if (!print) { const kind = PAINTED[pattern] ? pattern : 'comb'; return `url(${Art.kept(['e', kind, dye, w, h, seed].join(), () => painted(kind, w, h, seed, P))}) 0 0/100% 100%`; }
    const [a, b, draw] = print, svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${a}" height="${b}" viewBox="0 0 ${a} ${b}">${draw(...inks).replace(/var\(--g\)/g, P[0])}</svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}") center/${f1(a * k)}px ${f1(b * k)}px, ${P[0]}`;
}

/* ---------- The plates of the title pages ---------- */
const svg = (w, h, inner) => `<svg class="bp__plate" aria-hidden="true" viewBox="0 0 ${w} ${h}">${inner}</svg>`;
const both = (w, half) => half + `<g transform="translate(${w} 0) scale(-1 1)">${half}</g>`;
const PLATES = {
    // A portico with twisted columns, engraved
    portico(w, h, { line: c, accent: c2, paper }) {
        const small = w < 420, m = small ? 16 : 30, W = small ? 20 : 30, x = m + 9 + W / 2, top = small ? 132 : 142, foot = h - (small ? 142 : 134), L = foot - top, n = Math.round(L / 34), step = L / n, base = h - 60;
        const line = (d, sw = 1.2, fill = 'none') => `<path d="${d}" stroke="${c}" stroke-width="${sw}" fill="${fill}"/>`, y = i => f1(top + i * step), l = f1(x - W * .36), r = f1(x + W * .36);
        const side = dir => `M${dir < 0 ? l : r} ${top}` + Array.from({ length: n }, (_, i) => `q${f1(dir * W * .2)} ${f1(step / 2)} 0 ${f1(step)}`).join('');
        const twist = Array.from({ length: n }, (_, i) => line(`M${l} ${y(i + 1)}C${f1(x - 4)} ${f1(top + (i + 1) * step - 3)} ${f1(x + 5)} ${f1(top + i * step + 5)} ${r} ${y(i)}`, 1.2) + [.28, .46, .64].map(t => line(`M${f1(x + W * (.1 + t * .3))} ${f1(top + (i + t) * step + 2)}l${f1(W * .2)}-3`, .6)).join('')
            + (i % 2 ? `<path d="M${x} ${f1(top + (i + .5) * step)}c-6-1-8-5-7-10 6 1 8 5 7 10z" fill="${c2}"/>` : '')).join('');
        const slab = (a, b, dy, hh) => `<rect x="${a}" y="${dy}" width="${f1(b - a)}" height="${hh}" fill="${paper}" stroke="${c}" stroke-width="1.2"/>`;
        const cap = `${slab(x - W / 2 - 4, x + W / 2 + 4, top - 7, 7)}${line(`M${x - W * .36} ${top - 7}c-10-2-12-12-4-13 5 0 5 7 0 6M${x + W * .36} ${top - 7}c10-2 12-12 4-13-5 0-5 7 0 6M${x} ${top - 7}v-12M${x - 5} ${top - 7}q0-8-5-12M${x + 5} ${top - 7}q0-8 5-12`, 1)}`;
        const plinth = `${slab(x - W / 2 - 3, x + W / 2 + 3, foot, 6)}${slab(x - W / 2 - 7, x + W / 2 + 7, foot + 6, base - foot - 6)}${line(`M${x} ${foot + 18}l${W * .3} ${f1((base - foot - 6) / 2 - 12)}-${W * .3} ${f1((base - foot - 6) / 2 - 12)}-${W * .3}-${f1((base - foot - 6) / 2 - 12)}z`, .9)}`;
        const beam = top - 27, a = m, z = w - m, R = (z - a) / 2, rise = small ? 62 : 74, mid = w / 2;
        const hatch = Array.from({ length: Math.floor((z - a - 16) / 7) }, (_, i) => `M${f1(a + 11 + i * 7)} ${beam - 5}v-6`).join('');
        const arch = `${line(`M${a} ${beam - 16}Q${mid} ${beam - 16 - rise * 2 + 14} ${z} ${beam - 16}z`, 1.6, paper)}${line(`M${a + 26} ${beam - 21}Q${mid} ${beam - 16 - rise * 2 + 40} ${z - 26} ${beam - 21}z`, .9)}`;
        const sun = `<g transform="translate(${mid} ${beam - 27})">${Array.from({ length: 13 }, (_, i) => `<path d="M0-13V-${i % 2 ? 20 : 26}" transform="rotate(${-78 + i * 13})" stroke="${c}" stroke-width="1.2"/>`).join('')}<path d="M-10 5a10 10 0 1 1 20 0z" fill="${c2}" stroke="${c}"/></g>`;
        return svg(w, h, `${both(w, `${line(side(-1), 1.4)}${line(side(1), 1.4)}${twist}${cap}${plinth}<path d="M${a + 8} ${beam - 19}v-12M${a + 3} ${beam - 31}h10l-2-9h-6z" stroke="${c}" fill="${paper}"/><circle cx="${a + 8}" cy="${beam - 45}" r="5" fill="${c2}" stroke="${c}"/>`)}
            ${arch}${sun}${slab(a, z, beam, 8)}${slab(a - 5, z + 5, beam - 16, 5)}${slab(a, z, beam - 11, 11)}<path d="${hatch}" stroke="${c}" stroke-width=".8"/>
            ${slab(x + W / 2 + 7, w - x - W / 2 - 7, foot + 14, base - foot - 14)}${line(`M${x + W / 2 + 13} ${foot + 20}H${w - x - W / 2 - 13}V${base - 6}H${x + W / 2 + 13}z`, .7)}${slab(a - 5, z + 5, base, 5)}`);
    },
    // The wheel of the heavens round the title, the moon's faces under it
    celestial(w, h, { line: c, accent: c2, paper }) {
        const { r, y } = wheel(w, h), x = w / 2;
        const turn = (n, f, a0 = 0) => Array.from({ length: n }, (_, i) => `<g transform="rotate(${f1(a0 + i * 360 / n)})">${f(i)}</g>`).join('');
        const faces = [-2, -1, 0, 1, 2].map(i => { const X = x + i * 34, Y = y + r + 40, R = i ? 8 : 11; return i === 0 ? `<circle cx="${X}" cy="${Y}" r="${R}" fill="${c2}" stroke="${c}"/>` : `<circle cx="${X}" cy="${Y}" r="${R}" fill="none" stroke="${c}"/><path d="M${X} ${Y - R}A${R} ${R} 0 0 ${i < 0 ? 0 : 1} ${X} ${Y + R} ${Math.abs(i) === 2 ? R * 1.3 : R * 9} ${Math.abs(i) === 2 ? R * 1.3 : R * 9} 0 0 ${i < 0 ? 1 : 0} ${X} ${Y - R}z" fill="${c}"/>`; }).join('');
        return svg(w, h, `<g transform="translate(${x} ${y})" fill="none" stroke="${c}"><circle r="${r}" stroke-width="1.6"/><circle r="${f1(r - 5)}" stroke-width=".7"/><circle r="${f1(r - 27)}" stroke-width=".7"/><circle r="${f1(r - 31)}" stroke-width="1.4"/>
            ${turn(72, i => `<path d="M0-${f1(r - 5)}v${i % 6 ? 4 : 22}" stroke-width="${i % 6 ? .7 : 1}"/>`)}
            ${turn(12, i => (i % 2 ? moon(0, -(r - 16.5), 5.5, c) : star(0, -(r - 16.5), 7.5, i % 4 ? c : c2, 4)), 15)}
            ${turn(16, i => `<path d="M${i % 2 ? -2.500 : -4} -${f1(r + 3)}L0-${f1(r + (i % 2 ? 11 : 19))} ${i % 2 ? 2.500 : 4}-${f1(r + 3)}z" fill="${i % 2 ? 'none' : c2}" stroke-width=".9"/>`)}</g>${faces}
            ${[[.1, .07], [.9, .07], [.09, .84], [.91, .84]].map(([a, b]) => star(w * a, h * b, 9, c)).join('')}`);
    },
};
// The room of the wheel, for the title in it
const wheel = (w, h) => { const r = Math.min(w / 2 - 26, h * .33); return { r, y: Math.max(r + 24, h * .3) }; };
const plate = (style, w, h, colours) => (PLATES[style] ? PLATES[style](Math.round(w), Math.round(h), colours) : '');
// The mark of a printer: an orb and its cross, with the initial of the author
const device = (letter, c, c2) => `<svg class="title-device" aria-hidden="true" viewBox="-50 -84 100 132" fill="none" stroke="${c}" stroke-width="2.200"><rect x="-47" y="-81" width="94" height="126"/><rect x="-43" y="-77" width="86" height="118" stroke-width=".8"/><circle r="31"/><path d="M-31 0H31M0-31V-68M-13-55H13M-9-42H9"/><text y="21" text-anchor="middle" font-family="UnifrakturCook" font-size="24" fill="${c2}" stroke="none">${letter}</text><path d="M-36-70c8 0 12 5 12 12-8 0-12-5-12-12zM36-70c-8 0-12 5-12 12 8 0 12-5 12-12z" fill="${c}" stroke="none"/><path d="M-24-58c4 8 8 18 9 27M24-58c-4 8-8 18-9 27" stroke-width="1.1"/></svg>`;
const titleRule = (c, c2) => `<svg class="title-rule" aria-hidden="true" viewBox="0 0 200 12"><path d="M0 6H82M118 6H200" stroke="${c}" stroke-width="1.4"/><path d="M0 9.500H70M130 9.500H200" stroke="${c}" stroke-width=".7"/><path d="M100 0l6 6-6 6-6-6z" fill="${c2}"/><circle cx="87" cy="6" r="1.800" fill="${c}"/><circle cx="113" cy="6" r="1.800" fill="${c}"/></svg>`;

Object.assign(Art, { DYES, ENDPAPERS, dyeOf, endpaper, plate, wheel, device, titleRule });
})(window.Athenaeum);
