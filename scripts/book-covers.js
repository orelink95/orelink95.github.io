/* Drawn book covers: the designs a book can wear on the Library's shelf (tomes.html, the
   dashboard). Look: styles/book-covers.css. Paintings: scripts/book-art.js.

   A tome's fields (data/schema.js, card Look):
     coverDesign   the design; empty = the tome's own picture (cover), or a design drawn by lot
     coverColour   one of the design's colour schemes (empty = the first)
     coverArt      the painting, pattern or gold tooling, for the designs that have some; "own" = the tome's picture
     coverFilter   Brightend Library, over your own picture: etched (empty), twotone or none
     coverEmblem, coverSymbols, coverWord, coverSigil, coverSubtitle, coverSeries, coverCentred, coverWear
     coverFont, coverFade   scrolls only
   A tome of the kind Scroll takes one of the five shapes of scripts/scroll-shapes.js instead.

   ATH.bookCovers:
     prepare(tomes)       a promise: the fonts (and the Sigil Maker's engine) their covers need
     html(tome, {picture, thumb})   the cover. Sizes follow its width. picture(src) = the attribute
                          that shows a picture (default src="…"); thumb = the same paintings for every book
     paint(root, {url, keep, now})  draws the paintings in root, one at a time, as they come into view;
                                    now = all of them, and a promise for the last one (printing)
     DESIGNS, EMBLEMS, WEAR, artOf(tome), designOf(tome), colourOf(tome)

   To add a design: an entry in P (colours, draw(t, colours)), its line in ABOUT, its fonts in
   FONTS, its CSS, and its id in the enum bookDesign of data/schema.js. */
window.Athenaeum = window.Athenaeum || {};
(function (ATH) {
const Art = ATH.bookArt, { hex } = Art.kit;
const BASE = new URL('../', document.currentScript.src).href, PRESS = BASE + 'images/bookcovers/presses/';
const f1 = v => +v.toFixed(1);
// A painting: drawn later, by paint(); one already drawn shows at once
const done = new Map();
const paint = (...job) => { const key = JSON.stringify(job); return `data-cover-art="${esc(key)}"${done.has(key) ? ` data-painted src="${done.get(key)}"` : ''}`; };
const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const rng = s => { let a = hash(s); return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const SYM = {
 waves:'<path d="M-12-6c4-4 8-4 12 0s8 4 12 0M-12 1c4-4 8-4 12 0s8 4 12 0M-12 8c4-4 8-4 12 0s8 4 12 0"/>',
 book:'<path d="M0-6c-4-3-8-3-12-2V9c4-1 8-1 12 2 4-3 8-3 12-2V-8c-4-1-8-1-12 2zM0-6v17"/>',
 key:'<circle cx="0" cy="-7" r="5"/><path d="M0-2v14M0 7h5M0 12h5"/>',
 eye:'<path d="M-13 0c7-9 19-9 26 0-7 9-19 9-26 0z"/><circle r="3.5"/>',
 flame:'<path d="M1-13c2 6 8 8 8 16a9 9 0 0 1-18 0c0-4 2-6 4-8 0 3 1 4 3 5 0-5 0-9 3-13z"/>',
 star:'<path d="M0-13l3.5 9.500L13 0 3.500 3.500 0 13l-3.500-9.500L-13 0l9.500-3.500z"/>',
 moon:'<path d="M5-11a11 11 0 1 0 6 15A9 9 0 0 1 5-11z"/>',
 anchor:'<circle cx="0" cy="-9" r="3"/><path d="M0-6v18M-5-2H5M-11 3c1 6 5 9 11 9s10-3 11-9"/>',
 tree:'<path d="M0 12V-2M0 5l5-4M0 3l-5-4"/><path d="M-6 3a6 6 0 0 1-3-10A7 7 0 0 1 0-12a7 7 0 0 1 9 5A6 6 0 0 1 6 3"/>',
 sun:'<circle r="5"/><path d="M0-8v-5M0 8v5M-8 0h-5M8 0h5M-5.700-5.700l-3.500-3.500M5.700 5.700l3.500 3.500M5.700-5.700l3.500-3.500M-5.700 5.700l-3.500 3.500"/>',
 raven:'<path d="M-12-6l6-2c1-4 7-5 9-1 1 2 1 4 3 6 3 3 5 6 6 11l-7-3c-2 2-5 3-8 2-5-1-7-5-6-10l1-3zM-3-6h.1M-1 7l-1 5M3 7l1 5M-5 12h4M2 12h4M0-1c1 4 4 6 8 6"/>',
 potion:'<path d="M-4-13H4M-3-13v8L-9 6c-2 4 0 6 3 6H6c3 0 5-2 3-6L3-5v-8M-7 3c4-3 9 3 14 0"/><circle cx="-1" cy="8" r="1"/>',
 hourglass:'<path d="M-8-12H8M-8 12H8M-6-12c0 7 5 8 5 12s-5 5-5 12M6-12c0 7-5 8-5 12s5 5 5 12M-3 10c1-3 5-3 6 0M-3-7H3"/>',
 quill:'<path d="M-10 12C-6 2 2-9 11-12c1 8-4 15-13 16M-7 5l7-7M2 1L9-5M-12 13h8"/>',
 mushroom:'<path d="M-12 0C-12-7-6-12 0-12S12-7 12 0zM-4 0c1 4 0 8-2 11H6C4 8 3 4 4 0"/><circle cx="-5" cy="-5" r="1.700"/><circle cx="3" cy="-7" r="1.700"/><circle cx="7" cy="-3" r="1"/>',
 serpent:'<path d="M7-9c-4-5-13-3-12 2 1 6 14 4 14 10 0 5-9 6-15 3M7-9l5-1-3 4zM12-10l2-1M-6 6c-3 0-5 2-6 5"/>',
 rose:'<path d="M0-3a3 3 0 1 1 3-3M0 0a6 6 0 1 1 6-6M6-6c0 5-3 7-6 7s-8-3-7-9M0 1v12M0 8c3-5 7-5 9-4-1 4-5 6-9 4M0 11c-3-5-7-5-9-4 1 4 5 6 9 4"/>',
 hand:'<path d="M-6 12V5l-4-6c-1-2 1-3 3-1l2 3v-10c0-2 3-2 3 0v-3c0-2 3-2 3 0v3c0-2 3-2 3 0v2c0-2 3-2 3 0V5L5 9v3zM-2-9v6M1-9v6M4-7v4"/><circle cx="0" cy="3" r="2"/>',
 candle:'<path d="M-4-2h8v13h-8zM0-2v-3M0-13c3 3 3 7 0 8-3-1-3-5 0-8zM-9 12H9M-4 2c2 0 2 4 4 4s0-3 4-3"/>',
 mountain:'<path d="M-13 10L-4-8l5 9 3-5 9 14zM-7-2l3 2 2-2 1 1M-9 13H9"/>',
 spiral:'<path d="M0 0c0-2 3-2 3 1s-5 4-7 0 2-9 7-8 9 8 5 13-14 5-17-2 1-17 10-17"/>',
 web:'<path d="M0-13V13M-13 0H13M-9-9L9 9M9-9L-9 9M0-6l4 2 2 4-2 4-4 2-4-2-2-4 2-4zM0-11l8 3 3 8-3 8-8 3-8-3-3-8 3-8z"/>',
 dice:'<path d="M0-13L11.500-6.500V6.500L0 13-11.500 6.500V-6.500zM0-7.500L7 4.500H-7zM0-13v5.500M11.500-6.500L0-7.500-11.500-6.500L-7 4.500-11.500 6.500M11.500-6.500L7 4.500 11.500 6.500M-7 4.500L0 13 7 4.500"/>',
 tower:'<path d="M-8 12V-4h-2v-7h5v3h3v-3h4v3h3v-3h5v7H8v16z"/><path d="M-3 12V6a3 3 0 0 1 6 0v6"/>',
 bridge:'<path d="M-13-5h26M-13 0h26M-13 0v10h4a5 5 0 0 1 9 0 5 5 0 0 1 9 0h4V0M-9-5v5M-3-5v5M3-5v5M9-5v5"/>',
 crown:'<path d="M-11 8h22M-11 4l-1-12 6 6 6-9 6 9 6-6-1 12z"/>',
 sword:'<path d="M0-13l3 4V5h-6V-9zM-7 5H7M0 5v7M-2 12h4"/>',
 scales:'<path d="M0-11v22M-6 11H6M-10-7h20M-10-7l-4 9h8zM10-7L6 2h8z"/>',
 hammer:'<path d="M-9-11H7l3 4-3 4H-9zM-2-3v15M2-3v15M-2 12h4"/>',
 skull:'<path d="M-6 6c-3-1-5-4-5-8a11 10 0 0 1 22 0c0 4-2 7-5 8v5H-6zM-2 11V8M2 11V8"/><circle cx="-4.500" cy="-1" r="2"/><circle cx="4.500" cy="-1" r="2"/>',
 lizard:'<path d="M0-13c2 0 3 2 3 4l-1 3c2 2 2 6 0 9-1 3 1 5 3 5s3-2 2-3M0-13c-2 0-3 2-3 4l1 3c-2 2-2 6 0 9 1 4 3 8 7 8 5 0 6-6 3-8M3-4l5-2 1-4M-3-4l-5-2-1-4M2 4l5 1 2 4M-2 4l-5 1-2 4"/>',
};
const sym = (n, x, y, s, c, w = 1.4, f = 'none') => `<g transform="translate(${x} ${y}) scale(${s})" fill="${f}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${SYM[n] || SYM.book}</g>`;
// A sigil of the Sigil Maker (its recipe) in the inks of the cover
const sigil = (rec, x, y, R, inks, weight, paper) => {
    const S = ATH.sigil, was = S.PAPER.light, st = { ...rec, wash: false, weight, inkOverride: { primary: inks[0], gilt: inks[1], ink: inks[2] } };
    S.PAPER.light = paper;   // the engine clears a band of “paper” behind the inscriptions
    try { return S.sceneSVG(st, { mode: 'light', bg: 'none', thumb: true }).replace('<svg ', `<svg x="${x - R}" y="${y - R}" width="${2 * R}" height="${2 * R}" `); }
    catch (e) { return ''; }   // (a circle in an alphabet of one's own, which this page doesn't have)
    finally { S.PAPER.light = was; }
};
const emb = (t, x, y, s, c, w, paper, lines = 2.4) => t.sigil && ATH.sigil ? sigil(t.sigil, x, y, 15.5 * s, [c, c, c], lines, paper) : sym(t.emblem, x, y, s, c, w);
// Symbols of the Sigil Maker: n signs of a set, drawn by lot, or the letters of a word
const signs = (set, n, r, word) => { const S = ATH.sigil, G = S.SETS_RAW[set].glyphs, w = word && S.SETS_RAW[set].alphabet ? S.translitSeq(word + ' ', set).concat(S.SETS_RAW[set].sep) : null; return Array.from({ length: n }, (_, i) => w && w.length > 1 ? w[i % w.length] : S.glyphChar(set, Math.floor(r() * G.length))); };
const setFont = set => esc(ATH.sigil.SETS_RAW[set].font).replace(/"/g, "'");
const mix2 = (a, b) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * .65 + parseInt(b.slice(i, i + 2), 16) * .35).toString(16).padStart(2, '0')).join('');
const dark = h => (parseInt(h.slice(1, 3), 16) * .3 + parseInt(h.slice(3, 5), 16) * .59 + parseInt(h.slice(5, 7), 16) * .11) < 140;
const svg = (b, cls = '', vb = '0 0 200 300') => `<svg class="${cls}" viewBox="${vb}" preserveAspectRatio="xMidYMid slice">${b}</svg>`;
const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
// Largest size (cqw) at which the title fits a w × h box
const fit = (name, w, h, max, cw = .54, lh = 1.12) => { const long = Math.max(...name.split(/[\s-]+/).map(x => x.length + .6)); let s = Math.min(max, w / (long * cw)); for (; s > 4; s -= .25) { let lines = 1, x = 0; for (const wd of name.split(/\s+/)) { const l = wd.length * cw * s; if (x && x + l > w) { lines++; x = 0; } x += l + .3 * s; } if (lines * s * lh <= h) break; } return `font-size:${s.toFixed(2)}cqw`; };
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');

const P = {};
// Raven Press: painted hills, white band, black foot
P.raven = { label: 'Raven Press', colours: {
  autumn: ['#f5edc4','#7f9d85','#e3c390','#f6b13c','#ee6f1e','#e8261a','#4a1636','#060a12','#1fb3a0','#2a9c50','#fb6a10'], lagoon: ['#e4f1e6','#7fb0b8','#cfd9b8','#f3d06a','#3fb8a8','#1487a0','#1b3560','#050d1c','#38c6c0','#2f8f7a','#35c9bd'],
  heather: ['#f6e3da','#a99ac0','#ecc3b4','#f3a58a','#c9609a','#9a2f86','#3a1a5c','#0c0718','#8f7ad8','#5a53a8','#d58cff'], harvest: ['#f7efcf','#b9b07a','#ead9a0','#f2c53d','#d99a1f','#b5601a','#4b2a14','#120b06','#a8b85a','#6f8a2c','#f0b72c'],
  winter: ['#eef2f4','#9fb3c2','#d5dee4','#bcd3e0','#7ea3bd','#4a7597','#23405f','#070d16','#a6cfe0','#5f86a0','#8fc6ea'], ember: ['#f3d7b0','#8d6a5f','#e0a878','#f59a2c','#e0481c','#b3121a','#3a0d18','#0d0506','#c4552f','#7a2a20','#ff5330'],
  spring: ['#f6f3d8','#a5c8a0','#e9d8b8','#f7d25c','#f2a0a8','#e2607e','#4c3a5e','#0c1410','#7cc98f','#4fae4a','#ff8fa6'], night: ['#26335c','#33507a','#4a5c94','#8fa0d8','#5a64b4','#7a3f9a','#231a48','#04050f','#2f8fa8','#1d5a6e','#9fb0ff'] },
 draw(t, c) { const art = t.picture ? t.picture : t.art === 'ink' ? paint('ink', t.seed, c[4] === '#ee6f1e' ? ['#8fe6f5', '#3fb0e6', '#1d49d0', '#5b7a78', '#0c0f14', '#fb9a08'] : [mix2(c[8], '#ffffff'), c[4], c[6], c[1], c[7], c[10]]) : paint('hills', t.seed, c.slice(0, 10));
  return `<img class="rv-art" ${art} alt=""><img class="rv-band" src="${PRESS}raven-band.png" alt=""><div class="rv-foot">${t.author ? `<p style="color:${c[10]}">${esc(t.author).replace(/ &amp; /, ' &amp;<br>')}</p>` : ''}<h3 style="${fit(t.name, 80, 17, 5.5, .47, 1.15)}">${esc(t.name)}</h3></div>`; } };
// Raven Classics: three bands
P.bands = { label: 'Raven Classics', colours: { orange: ['#e2702a', '#f6efdf', '#1c1a17'], green: ['#2f6b4a', '#f6efdf', '#1c1a17'], blue: ['#2b5d8c', '#f6efdf', '#1c1a17'], cerise: ['#a93257', '#f6efdf', '#1c1a17'], purple: ['#5b3a86', '#f6efdf', '#1c1a17'], yellow: ['#e8b92c', '#f9f4e4', '#1c1a17'], grey: ['#5c646b', '#f4f1e8', '#1c1a17'], black: ['#1b1b1d', '#efe6cf', '#1b1b1d'] },
 draw: (t, c) => `<div class="bd" style="--a:${c[0]};--p:${c[1]};--i:${c[2]}"><div class="bd-top"><span>Raven<br>Classics</span></div><div class="bd-mid"><h3 style="${fit(t.name, 82, 44, 12.5, .56)}">${esc(t.name)}</h3><i></i><p class="au">${esc(t.author)}</p></div><div class="bd-low">${svg(`<ellipse rx="15" ry="19" fill="${c[1]}"/>` + emb(t, 0, 0, .8, c[2], 1.6, c[1]), 'bd-em', '-16 -20 32 40')}<span>${esc(t.category)}</span></div></div>` };
// Runebridge: scholarly companion with an engraved plate
P.runebridge = { label: 'Runebridge', colours: { oxblood: ['#5f2324', '#e0b35a'], navy: ['#1d3356', '#8ec5e8'], pine: ['#1f4a3c', '#d9c266'], slate: ['#3b3f4a', '#f0a368'], violet: ['#43285e', '#d9b0f0'], teal: ['#0f4c56', '#f0c06a'], umber: ['#4d3420', '#e8c48a'], black: ['#17171a', '#e06a50'] },
 draw(t, c) { const r = rng(t.id), k = '#17130f'; let b = `<rect width="200" height="150" fill="#f4f1e6"/>`; b += range(72, i => { const a = i * 5 * Math.PI / 180, l = i % 2 ? 120 : 160; return `<path d="M${100 + 47 * Math.cos(a)} ${75 + 47 * Math.sin(a)}L${100 + l * Math.cos(a)} ${75 + l * Math.sin(a)}" stroke="${k}" stroke-width="${i % 2 ? .5 : 1}"/>`; });
  b += `<path d="M0 124q25-14 50-4t50-2 50 4 50-6v34H0z" fill="#f4f1e6" stroke="${k}" stroke-width="1.200"/>` + range(5, i => `<path d="M${-10 + i * 6} ${130 + i * 4}q30-9 60-2t60-2 60 3 60-5" fill="none" stroke="${k}" stroke-width=".7"/>`);
  b += `<circle cx="100" cy="75" r="44" fill="#f4f1e6" stroke="${k}" stroke-width="2"/><circle cx="100" cy="75" r="39" fill="none" stroke="${k}" stroke-width=".6"/>` + range(60, i => { const a = i * 6 * Math.PI / 180; return `<path d="M${100 + 39 * Math.cos(a)} ${75 + 39 * Math.sin(a)}L${100 + 44 * Math.cos(a)} ${75 + 44 * Math.sin(a)}" stroke="${k}" stroke-width=".7"/>`; }) + emb(t, 100, 75, 2.1, k, 1.1, '#f4f1e6') + `<rect x="1.500" y="1.500" width="197" height="147" fill="none" stroke="${k}" stroke-width="2"/>`;
  return `<div class="rbk" style="background:${c[0]};--a:${c[1]}"><div class="rbk-head"><small>Runebridge</small><h3 style="${fit(t.name, 84, 33, 12, .55)}">${esc(t.name)}</h3></div><div class="rbk-plate">${svg(b, '', '0 0 200 150')}</div><div class="rbk-foot"><b>${esc(t.category)}</b><p class="au">${esc(t.author)}</p></div></div>`; } };
// Athenæum Press: huge letterforms, ruled title block
P.athenaeum = { label: 'Athenæum Press', colours: { olive: ['#69622d', '#ac6a2c', '#c6a032', '#614319', '#9d976f'], teal: ['#17555a', '#d98f36', '#e0c070', '#0b3034', '#6fa09c'], plum: ['#54294f', '#d0705a', '#e0a860', '#2e122c', '#a37f9c'], ink: ['#262b3f', '#7f98cc', '#b8a468', '#10131f', '#66708e'], brick: ['#7e3322', '#e0a04a', '#eac27a', '#451509', '#b98472'], moss: ['#33502f', '#a9b850', '#d6cc7a', '#172a15', '#7f9a78'], umber: ['#4a3626', '#c8915a', '#d8b878', '#24170d', '#94806a'], cobalt: ['#1f3f8a', '#e8b83e', '#f0d888', '#0e2150', '#7f98cc'] },
 draw(t, c) { const r = rng(t.id + 'g'), W = 1041, HH = 1465, words = (t.body || t.name + ' ' + (t.author || '') + ' ' + t.category).replace(/[^\p{L} ]/gu, '').split(/\s+/).filter(w => w.length > 2), titleW = t.name.replace(/[^\p{L}\s-]/gu, '').split(/[\s-]+/).filter(w => w.length > 3).sort((a, b) => b.length - a.length);
  let b = `<rect width="${W}" height="${HH}" fill="${c[0]}"/><g font-family="Nothing You Could Do" font-size="27" fill="${c[2]}">`, k = Math.floor(r() * words.length); const next = () => words[k++ % words.length];
  for (const [x0, w, n] of [[0, 372, 14], [404, 372, 14], [802, 236, 9]]) for (let y = 24, i = 0; y < 1080; y += 37.4, i++) { let s = ''; while (s.length < n - 5) s += (w => w[0].toUpperCase() + w.slice(1))(next()); s = s.slice(0, n + 4); b += s.split('').map((ch, q) => `<text x="${(x0 + q * w / (s.length - 1 || 1)).toFixed(0)}" y="${(y + (r() - .5) * 5).toFixed(0)}">${ch}</text>`).join(''); }
  b += '</g>';
  // two words of the title in a chancery hand, running down the page
  const cal = (w, x, y, len, col, max) => { const fs = Math.min(max, len / (w.length * .43)); return `<g transform="translate(${x} ${y}) rotate(90)"><text font-family="Italianno" font-size="${fs.toFixed(0)}" fill="${col}" stroke="${col}" stroke-width="7" stroke-linejoin="round" textLength="${Math.min(len, w.length * fs * .5).toFixed(0)}" lengthAdjust="spacingAndGlyphs">${esc(w)}</text></g>`; };
  const cap = w => w[0].toUpperCase() + w.slice(1), orn = (x, y, q, a) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${q})" fill="${c[4]}"><path d="M0 0C8 -8 10 -22 4 -34 -4 -36 -8 -22 0 0zM0 0C12 -4 24 -14 26 -26 18 -30 6 -16 0 0zM0 0C12 2 26 -2 32 -10 28 -18 10 -10 0 0z"/></g>`;
  b += cal(cap(titleW[1] || t.category || 'Liber'), 905, 262, 800, c[4], 330) + orn(880, 1010, 1.5, -100) + orn(905, 760, 1.3, -80) + cal(cap(titleW[0] || 'Liber'), 678, 36, 1030, c[3], 430);
  if (t.symbols && ATH.sigil) { const ff = setFont(t.symbols), fs = { ogham: 380, zodiac: 270, glagolitic: 290, uncial: 300, planets: 330, blackletter: 330 }[t.symbols] || 345; b += `<filter id="at-rough" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="3" seed="4"/><feDisplacementMap in="SourceGraphic" scale="9"/></filter><g filter="url(#at-rough)" font-family="${ff}" fill="${c[1]}" stroke="${c[1]}" stroke-width="13" text-anchor="middle" font-size="${fs}">` + signs(t.symbols, 6, r, t.word).map((g, i) => `<text x="${i % 2 ? 462 : 128}" y="${262 + Math.floor(i / 2) * 392}">${g}</text>`).join('') + '</g>'; }
  b += `<rect y="1082" width="${W}" height="${HH - 1082}" fill="${c[0]}"/><rect x="908" width="110" height="238" fill="${c[1]}"/>`;
  // title: lines of equal width, light / bold / regular, a rule under the first
  const m = document.createElement('canvas').getContext('2d'), wid = (s, wt) => { m.font = `${wt} 100px "Nunito Sans"`; return m.measureText(s).width / 100; }, T = t.name.toUpperCase().replace(/ AND /g, ' & ').replace(/^RUNEBRIDGE COMPANION: /, 'COMPANION TO ').split(' '), n = Math.min(T.length > 4 || T.join(' ').length > 25 ? 3 : 2, T.length);
  let best, bad = 1e9; const cut = (i, left, acc) => { if (left === 1) { const L = [...acc, T.slice(i).join(' ')], l = L.map(s => s.length), e = Math.max(...l) - Math.min(...l) + (L.slice(0, -1).some(s => /(^| )(OF THE|THE|&|OF)$/.test(s) && !/^\S+ (OF|THE|OF THE)$/.test(s)) ? 4 : 0); if (e < bad) { bad = e; best = L; } return; } for (let j = i + 1; j <= T.length - left + 1; j++) cut(j, left - 1, [...acc, T.slice(i, j).join(' ')]); }; cut(0, n, []);
  const wts = n === 3 ? [300, 800, 400] : n === 2 ? [300, 800] : [800], bw = 622, cap3 = n === 3 ? [72, 88, 70] : [100, 140], sz = best.map((s, i) => Math.min(cap3[i] || 100, bw / wid(s, wts[i]) * .97)), gap = 34, tot = sz.reduce((a, s) => a + s * .72, 0) + gap * (n - 1) + (n > 1 ? 22 : 0); let y = 1274 - tot / 2; b += `<g fill="#fff" font-family="Nunito Sans">`;
  best.forEach((s, i) => { y += sz[i] * .72; b += `<text x="60" y="${y.toFixed(0)}" font-size="${sz[i].toFixed(1)}" font-weight="${wts[i]}" textLength="${Math.min(bw, sz[i] * (wid(s, wts[i]) + .3 * s.length)).toFixed(0)}" lengthAdjust="spacing">${esc(s)}</text>`; y += gap; if (i === 0 && n > 1) { b += `<rect x="58" y="${(y - 6).toFixed(0)}" width="626" height="2.500"/>`; y += 22; } });
  const col = (s, y, wt, fs = 32, sp = 0) => { const q = Math.min(fs, 230 / (wid(s, wt) + sp * s.length)); return `<text x="986" y="${y}" text-anchor="end" font-size="${q.toFixed(1)}" font-weight="${wt}" letter-spacing="${sp}em">${esc(s)}</text>`; };
  const A = (t.author || '').toUpperCase().split(/ & +/), au = A.length > 1 ? [A[0], '& ' + A[1].trim()] : (() => { const w = (A[0] || '').split(' '), h = Math.ceil(w.length / 2); return w.length > 1 ? [w.slice(0, h).join(' '), w.slice(h).join(' ')] : [A[0]]; })();
  b += `<rect x="718" y="1127" width="2.500" height="294"/>` + col((t.category || '').toUpperCase(), 1166, 800) + col('SERIES', 1212, 800, 32, .16) + (t.spineText && t.spineText.length < 12 ? col(t.spineText.toUpperCase(), 1258, 300, 32, .1) : '') + `<rect x="752" y="1295" width="236" height="2.500"/>` + au.map((s, i) => col(s, 1354 + i * 48, i ? 400 : 700)).join('') + '</g>';
  return svg(b, 'bg', `0 0 ${W} ${HH}`) + (t.symbols && ATH.sigil ? '' : `<div class="at-signs" style="background:${c[1]}"></div>`) + `<img class="at-tab" src="${PRESS}athenaeum-tab.png" alt="">`; } };
// Gilt leather: a choice of gold tooling (coverArt). Each linework frames the title (above) and
// the emblem's place, a circle of 31 around EX, EY. g = the gold, k = the leather
const EX = 104.7, EY = 205;
const corners4 = p => `<g transform="translate(9.500 0) scale(.952 1)">${p}<g transform="translate(200 0) scale(-1 1)">${p}</g><g transform="translate(0 300) scale(1 -1)">${p}</g><g transform="translate(200 300) scale(-1 -1)">${p}</g></g>`;
const mirror = p => p + `<g transform="translate(${2 * EX} 0) scale(-1 1)">${p}</g>`;
const frame = (d, w, r = 0) => `<rect x="${9.5 + d}" y="${d}" width="${190.4 - 2 * d}" height="${300 - 2 * d}" rx="${r}" stroke-width="${w}"/>`;
const pol = (a, r, x = EX, y = EY) => `${(x + r * Math.sin(a * Math.PI / 180)).toFixed(1)} ${(y - r * Math.cos(a * Math.PI / 180)).toFixed(1)}`;
const starP = (n, R, r) => range(2 * n, i => `${i ? 'L' : 'M'}${pol(i * 180 / n, i % 2 ? r : R, 0, 0)}`) + 'z';
const TOOLING = {
 corners: ['Corner pieces', g => frame(12, 2.2) + frame(17, .7) + corners4(`<path d="M18 52c17 0 34-17 34-34M18 42c12 0 24-12 24-24M18 52c0 6 5 9 9 6s1-9-3-7M52 18c6 0 9 5 6 9s-9 1-7-3"/><circle cx="40" cy="40" r="2.200" fill="${g}"/>`)
   + `<g transform="translate(${EX} ${EY})"><circle r="31"/><circle r="27.500" stroke-width=".6"/>${range(16, i => `<path transform="rotate(${i * 22.5})" d="M0-31c-5-5-3-9 0-12 3 3 5 7 0 12z"/>`)}</g>`],
 // sixteenth century: ribbons that pass over and under each other
 strapwork: ['Strapwork', (g, k) => { const band = d => `<path d="${d}" stroke="${g}" stroke-width="6.400"/><path d="${d}" stroke="${k}" stroke-width="4.200"/>`;
   const box = 'M36 32H173.400V146H36z', loz = `M${EX} 139L${EX + 64} ${EY} ${EX} 271 ${EX - 64} ${EY}z`, ring = `M${EX - 44} ${EY}a44 44 0 1 0 88 0a44 44 0 1 0-88 0z`;
   const side = `M36 ${EY}H26V166H50V146`, foot = `M36 ${EY}H26V276H${EX - 30}L${EX} 254`;
   const over = (d, pts) => pts.map(([x, y], i) => `<clipPath id="gs${d.length}${i}"><circle cx="${x}" cy="${y}" r="7"/></clipPath><g clip-path="url(#gs${d.length}${i})">${band(d)}</g>`).join('');
   const cusp = `<path d="M26 44V24H46M36 24v8M26 34h10" stroke-width="1"/><path d="M30 178c8 0 12 5 12 11M30 254c8 0 12-5 12-11" stroke-width="1"/><circle cx="33" cy="${EY}" r="0"/>`;
   return frame(9, 1.6) + frame(12.5, .6) + mirror(band(side) + band(foot)) + band(loz) + band(ring) + band(box) + over(loz, [[EX + 30.500, 173], [EX - 30.500, 237]]) + mirror(cusp + `<path d="M60 162c-6 4-8 10-7 16 5-3 8-8 7-16zM60 248c-6-4-8-10-7-16 5 3 8 8 7 16z" fill="${g}" stroke="none"/>`) + `<circle cx="${EX}" cy="${EY}" r="34" stroke-width=".7"/>`; }],
 // eighteenth century: a rolled border and a lozenge built of small tools
 lozenge: ['Rolled border', g => { const roll = (n, f) => range(n, f); let b = frame(9, 1.4) + frame(23, 1) + frame(25.5, .5);
   b += roll(24, i => `<g transform="translate(${28 + i * 6.67} 16)"><path d="M-3 4q3-9 6 0" /><circle cy="-3.500" r=".9" fill="${g}" stroke="none"/></g><g transform="translate(${28 + i * 6.67} 284) scale(1 -1)"><path d="M-3 4q3-9 6 0"/><circle cy="-3.500" r=".9" fill="${g}" stroke="none"/></g>`);
   b += roll(38, i => `<g transform="translate(25.500 ${27 + i * 6.65}) rotate(-90)"><path d="M-3 4q3-9 6 0"/><circle cy="-3.500" r=".9" fill="${g}" stroke="none"/></g><g transform="translate(183.900 ${27 + i * 6.65}) rotate(90)"><path d="M-3 4q3-9 6 0"/><circle cy="-3.500" r=".9" fill="${g}" stroke="none"/></g>`);
   const spray = `<path d="M0-31V-58M0-40c-7-1-10-6-9-12 6 1 9 6 9 12zM0-40c7-1 10-6 9-12-6 1-9 6-9 12z"/><path d="M0-58c-4-4-3-8 0-12 3 4 4 8 0 12z" fill="${g}"/><path d="M-9-34c-5 0-9-3-10-8M9-34c5 0 9-3 10-8"/><circle cx="-19" cy="-44" r="1.700" fill="${g}"/><circle cx="19" cy="-44" r="1.700" fill="${g}"/>`;
   b += `<g transform="translate(${EX} ${EY})"><circle r="31"/><circle r="28.500" stroke-width=".5"/><g transform="scale(.95 .86)">${spray}<g transform="scale(1 -1)">${spray}</g></g>${[90, 270].map(a => `<g transform="rotate(${a}) scale(.86 1)">${spray}</g>`).join('')}${range(4, q => { const s = [[1, 1], [1, -1], [-1, 1], [-1, -1]][q]; return range(5, i => `<circle cx="${s[0] * (12 + i * 11)}" cy="${s[1] * (62 - i * 12.4)}" r="${i % 2 ? 1 : 1.7}" fill="${g}" stroke="none"/>`); })}</g>`;
   return b + mirror(`<g transform="translate(44 34)"><path d="M0 16C0 6 6 0 16 0M4 4c5 1 8 4 9 9-5-1-8-4-9-9z"/><circle cx="16" cy="0" r="1.500" fill="${g}"/><circle cy="16" r="1.500" fill="${g}"/></g>`); }],
 // Art Deco: rays and stepped corners
 sunburst: ['Sunburst', g => { let b = `<clipPath id="gd"><path d="M31 26H178.400V146H188V274H21.400V146H31z"/></clipPath><g clip-path="url(#gd)">${range(48, i => `<path d="M${pol(i * 7.5, i % 2 ? 44 : 38)}L${pol(i * 7.5, 190)}" stroke-width="${i % 2 ? .5 : 1.5}"/>`)}</g>`;
   b += `<path d="M31 27H178.400V145H31z" fill="var(--k)" stroke-width="1.800"/><path d="M35 31H174.400V141H35z" stroke-width=".6"/>`;
   b += frame(9, 2.4) + corners4(range(4, i => `<path d="M12 ${36 - i * 6}H${18 + i * 6}V12" stroke-width="${i ? .8 : 1.6}"/>`)) + `<circle cx="${EX}" cy="${EY}" r="38" fill="var(--k)" stroke-width="1.800"/><circle cx="${EX}" cy="${EY}" r="34" stroke-width=".7"/><circle cx="${EX}" cy="${EY}" r="31.500" stroke-width=".7"/>`;
   return b + range(3, i => `<path d="M${EX - 30 + i * 6} ${282 - i * 4}H${EX + 30 - i * 6}" stroke-width="1.400"/>`); }],
 // Art Nouveau: long whiplash stems
 whiplash: ['Whiplash', g => { const lily = (x, y, a, s) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})"><path d="M0 0C-9-4-13-14-10-24-5-21-2-17 0-11 2-17 5-21 10-24 13-14 9-4 0 0z"/><path d="M0-11C-4-18-3-26 0-32 3-26 4-18 0-11z"/><path d="M0-1V-9" stroke-width=".7"/><circle cx="-4" cy="-28" r=".9" fill="${g}"/><circle cx="4" cy="-28" r=".9" fill="${g}"/></g>`, leaf = (x, y, a, s) => `<path transform="translate(${x} ${y}) rotate(${a}) scale(${s})" d="M0 0C-7-8-7-20 0-32 7-20 7-8 0 0z" fill="${g}" stroke="none"/>`;
   return frame(9, 1.8, 7) + frame(12.5, .6, 5) + mirror(`<path d="M${EX} 280C${EX - 34} 283 40 268 33 238 25 204 52 186 45 156 40 134 22 122 23 92 24 58 38 36 62 30 80 26 92 34 89 43 86 50 76 47 78 40" stroke-width="1.700"/><path d="M${EX} 272C76 274 54 262 47 240 41 220 54 206 60 190 67 170 62 158 78 153 92 149 100 156 ${EX} 162" stroke-width="1"/><path d="M33 238C24 226 22 208 25 190M45 156C38 160 30 158 26 150M23 92C28 84 30 74 28 62" stroke-width=".9"/>`
     + lily(26, 190, -4, .62) + lily(28, 62, -8, .5) + leaf(36, 250, -52, .5) + leaf(46, 172, 40, .55) + leaf(58, 266, -70, .5) + leaf(27, 122, 24, .5)) + lily(EX, 172, 0, .5) + `<circle cx="${EX}" cy="${EY}" r="30" stroke-width="1.300"/><circle cx="${EX}" cy="${EY}" r="27" stroke-width=".5"/>` + mirror(leaf(EX - 3, 247, -58, .6)) + lily(EX, 262, 0, .55); }],
 // the night sky: orbits, phases of the moon, stars
 firmament: ['Firmament', (g, k, r) => { let b = frame(9, 2) + frame(13, .6); const st = (x, y, n, R, q, f = g) => `<path transform="translate(${x} ${y})" d="${starP(n, R, q)}" fill="${f}" stroke-width=".6"/>`;
   b += [31, 42, 53, 64].map((q, i) => `<circle cx="${EX}" cy="${EY}" r="${q}" stroke-width="${[1.4, .6, .9, .5][i]}" ${i === 1 ? 'stroke-dasharray="1 3"' : ''}/>`).join('') + range(72, i => `<path d="M${pol(i * 5, 64)}L${pol(i * 5, i % 6 ? 66 : 68)}" stroke-width=".6"/>`);
   b += [[42, 0], [53, 1], [53, 2], [64, 3], [42, 4]].map(([q, i]) => { const a = r() * 360, [x, y] = pol(a, q).split(' '); return `<circle cx="${x}" cy="${y}" r="${[2.6, 4.2, 2.2, 3.4, 1.8][i]}" fill="${i % 2 ? k : g}"/>` + (i === 3 ? `<ellipse cx="${x}" cy="${y}" rx="7" ry="2" transform="rotate(-20 ${x} ${y})" stroke-width=".8"/>` : ''); }).join('');
   const ph = (x, i) => `<circle cx="${x}" cy="28" r="6" fill="${k}" stroke-width=".9"/>` + ['', `<path d="M${x} 22a6 6 0 0 1 0 12a8.500 8.500 0 0 0 0-12z" fill="${g}" stroke="none"/>`, `<path d="M${x} 22a6 6 0 0 1 0 12z" fill="${g}" stroke="none"/>`, `<circle cx="${x}" cy="28" r="6" fill="${g}"/>`, `<path d="M${x} 22a6 6 0 0 0 0 12z" fill="${g}" stroke="none"/>`, `<path d="M${x} 22a6 6 0 0 0 0 12a8.500 8.500 0 0 1 0-12z" fill="${g}" stroke="none"/>`][i];
   b += range(5, i => ph(EX - 40 + i * 20, i + 1)) + `<path d="M${EX - 74} 28h20M${EX + 54} 28h20" stroke-width=".7"/>`;
   for (let i = 0; i < 46; i++) { const a = r() < .5, x = a ? 26 + r() * 11 : 172 + r() * 11, y = 44 + r() * 236; b += r() < .3 ? st(x.toFixed(1), y.toFixed(1), 4, 2.8, .7) : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(.4 + r() * .7).toFixed(1)}" fill="${g}" stroke="none"/>`; }
   return b + st(33, 146, 4, 6, 1.3) + st(176, 146, 4, 6, 1.3) + st(32, 270, 8, 6, 2) + st(177, 270, 8, 6, 2); }],
 // interlace border with knots at the corners
 knotwork: ['Knotwork', (g, k) => { const rib = d => `<path d="${d}" stroke="${g}" stroke-width="4.200"/><path d="${d}" stroke="${k}" stroke-width="2.300"/>`;
   const plait = (x, y, len, n, rot) => { const h = len / n, A = 5; let o = ''; const seg = (i, s) => { const X = i * h, z = i % 2 ? -s : s; return `M${(X - h / 2).toFixed(1)} ${(-z * A).toFixed(1)}C${(X - h * .2).toFixed(1)} ${(-z * A).toFixed(1)} ${(X + h * .2).toFixed(1)} ${(z * A).toFixed(1)} ${(X + h / 2).toFixed(1)} ${(z * A).toFixed(1)}`; };
     for (let i = 0; i < n; i++) o += rib(seg(i, i % 2 ? 1 : -1)) + rib(seg(i, i % 2 ? -1 : 1)); return `<g transform="translate(${x} ${y}) rotate(${rot}) translate(${h / 2} 0)">${o}</g>`; };
   const knot = (x, y) => `<g transform="translate(${x} ${y})">${rib('M-10 0C-10-9 10-9 10 0S-10 9-10 0z')}${rib('M0-10C9-10 9 10 0 10S-9-10 0-10z')}<path d="M-10 0C-10-6-2-7.400 2-6.700" stroke="${g}" stroke-width="4.200"/><path d="M-10 0C-10-6-2-7.400 2.500-6.600" stroke="${k}" stroke-width="2.300"/><path d="M10 0C10 6 2 7.400-2 6.700" stroke="${g}" stroke-width="4.200"/><path d="M10 0C10 6 2 7.400-2.500 6.600" stroke="${k}" stroke-width="2.300"/><rect x="-10" y="-10" width="20" height="20" rx="4" transform="rotate(45) scale(.55)" stroke-width="1"/></g>`;
   const x0 = 27, x1 = 182.4, y0 = 18, y1 = 282; let b = frame(5.5, 1.2) + frame(30.5, 1.2) + plait(x0 + 12, y0, x1 - x0 - 24, 12, 0) + plait(x0 + 12, y1, x1 - x0 - 24, 12, 0) + plait(x0 - 4, y0 + 12, y1 - y0 - 24, 22, 90) + plait(x1 + 4, y0 + 12, y1 - y0 - 24, 22, 90);
   b += [[x0 - 3, y0], [x1 + 3, y0], [x0 - 3, y1], [x1 + 3, y1]].map(p => knot(...p)).join('');
   const ring = range(20, i => { const s = i % 2 ? 1 : -1, a = i * 18, f = q => `M${pol(a - 9, 36 - q * 4)}Q${pol(a - 2, 36 - q * 4)} ${pol(a, 36)}T${pol(a + 9, 36 + q * 4)}`; return rib(f(s)) + rib(f(-s)); });
   return b + ring + `<circle cx="${EX}" cy="${EY}" r="28.500" stroke-width="1"/><circle cx="${EX}" cy="${EY}" r="43.500" stroke-width="1"/>`; }],
 // a field powdered with small stars and lilies
 seme: ['Powdered', (g, k) => { const fleur = 'M0 5V-1M-3 2H3M0-1C-3-3-2-7 0-9 2-7 3-3 0-1zM0-1C-2-5-6-6-7-3-7 0-4 0-3-1M0-1C2-5 6-6 7-3 7 0 4 0 3-1'; let b = `<clipPath id="gp"><path d="M23 14H186.400V286H23z"/></clipPath><g clip-path="url(#gp)">` + range(19, y => range(10, x => { const X = 23 + x * 18.2 + (y % 2 ? 9.1 : 0), Y = 14 + y * 15.2; return (y % 2) ? `<path transform="translate(${X} ${Y})" d="${starP(6, 3, 1.1)}" fill="${g}" stroke="none"/>` : `<path transform="translate(${X} ${Y + 1}) scale(.72)" d="${fleur}" stroke-width="1.200"/>`; })) + '</g>';
   return b + frame(9, 2) + frame(12.5, .6) + `<rect x="31" y="34" width="147.400" height="114" rx="3" fill="${k}" stroke-width="1.800"/><rect x="34.500" y="37.500" width="140.400" height="107" rx="1.500" stroke-width=".6"/><circle cx="${EX}" cy="${EY}" r="40" fill="${k}" stroke-width="1.800"/><circle cx="${EX}" cy="${EY}" r="36.500" stroke-width=".6"/>${range(32, i => `<circle cx="${pol(i * 11.25, 33).split(' ')[0]}" cy="${pol(i * 11.25, 33).split(' ')[1]}" r=".9" fill="${g}" stroke="none"/>`)}`; }],
};
P.gilt = { label: 'Gilt leather', colours: { green: ['#12372a', '#e6c57e'], red: ['#5b1620', '#ecca85'], blue: ['#162d52', '#e3cb92'], black: ['#1b1a1c', '#dcb869'], purple: ['#38204f', '#e6c98f'], brown: ['#4a2c1a', '#e8c283'], ivory: ['#ece3cc', '#7a5414'], silver: ['#232a33', '#cfd8e0'] },
 draw(t, c) { const id = TOOLING[t.art] ? t.art : 'corners';
  return svg(`<rect width="200" height="300" fill="${c[0]}"/><g fill="none" stroke="${c[1]}" stroke-width="1.100" style="--k:${c[0]}">${TOOLING[id][1](c[1], c[0], rng(t.id + 'g'))}</g>` + emb(t, EX, EY, 1.35, c[1], 1.3, c[0]), 'bg') + `<div class="gl gl-${id}" style="color:${c[1]}"><h3 style="${fit(t.name.toUpperCase(), ['corners', 'whiplash', 'firmament'].includes(id) ? 62 : 56, 32, 12, .69, 1.15)}">${esc(t.name)}</h3><p class="au">${esc(t.author)}</p></div>`; } };
// Penny novel
P.novel = { label: 'Penny novel', colours: { sunset: ['#f7c95c', '#ee8a3c', '#c8323a', '#1f3f63', '#fff3d2', '#4b1030'], moonlit: ['#8fb4d9', '#5b83bd', '#2d3f7f', '#111f45', '#fff6d6', '#0d1738'], rose: ['#ffd9c4', '#f4a6a0', '#c74a72', '#54224f', '#fff4e6', '#4a1740'], jungle: ['#f3e27c', '#a8c95a', '#3e8c55', '#103d3a', '#fdf6d0', '#0d3330'], scarlet: ['#f0573f', '#cf2f2f', '#8a1224', '#2a0a18', '#ffe9c9', '#2a0a18'], lilac: ['#d9c8f0', '#b397dc', '#7a4fb0', '#2f1c55', '#fff3e0', '#2f1c55'], sea: ['#c4ebdd', '#7fcdbd', '#e8694a', '#14505c', '#fff6e0', '#0e3a44'], sepia: ['#ecd7ae', '#d3b27c', '#8a5a34', '#3c2517', '#fff5dd', '#3c2517'] },
 draw(t, c) { let b = `<rect width="200" height="300" fill="${c[0]}"/>` + range(18, i => `<path d="M100 190L${100 + 400 * Math.cos((i * 20) * Math.PI / 180)} ${190 + 400 * Math.sin((i * 20) * Math.PI / 180)}L${100 + 400 * Math.cos((i * 20 + 10) * Math.PI / 180)} ${190 + 400 * Math.sin((i * 20 + 10) * Math.PI / 180)}z" fill="${c[1]}"/>`) + `<circle cx="100" cy="190" r="52" fill="${c[4]}"/>` + emb(t, 100, 176, 2.4, c[2], 1.9, c[4]);
  [[218, c[2]], [234, c[3]]].forEach(([y, f], k) => b += `<path d="M${-20 - k * 14} ${y}` + range(8, () => 'c8-14 22-14 24 0 2 5 8 5 10 0') + `V300H-40z" fill="${f}" stroke="${c[4]}" stroke-width="1.600"/>`);
  return svg(b, 'bg') + `<div class="nv" style="--p:${c[4]};--s:${c[5]}"><h3 style="${fit(t.name, 86, 42, 15, .53, 1.02)}">${esc(t.name)}</h3><p class="au">${esc(t.author)}</p></div>`; } };
// Pulp novel: cheap fiction of any kind (the emblem sets the genre). colours: ground, light, title, band, ink, paper
const PULP = {
 spotlight: ['Spotlight', c => `<path d="M-30 0H70L176 300H52z" fill="${c[1]}" opacity=".38"/><path d="M232 0H150L22 300H140z" fill="${c[1]}" opacity=".32"/>`],
 starburst: ['Starburst', c => range(20, i => `<path d="M100 172L${pol(i * 18, 330, 100, 172)}L${pol(i * 18 + 9, 330, 100, 172)}z" fill="${c[1]}" opacity=".45"/>`)],
 rooftops: ['Rooftops', (c, r) => { let b = `<circle cx="162" cy="140" r="25" fill="${c[1]}" opacity=".85"/>`; for (const [y, o] of [[196, .45], [226, 1]]) { let d = `M-4 304V${y}`, x = -4; while (x < 204) { const w = 16 + r() * 20, h = y - r() * 34, k = r(); d += k < .45 ? `V${h}L${x + w / 2} ${h - 15}L${x + w} ${h}` : k < .7 ? `V${h}H${x + w * .3}V${h - 9}h5v9H${x + w}` : `V${h}H${x + w}`; x += w; } b += `<path d="${d}V304z" fill="${c[4]}" opacity="${o}"/>`; if (o === 1) for (let i = 0; i < 16; i++) b += `<path d="M${(6 + r() * 186).toFixed(0)} ${(234 + r() * 30).toFixed(0)}h3.500v5h-3.500z" fill="${c[1]}"/>`; } return b; }],
};
P.pulp = { label: 'Pulp novel', colours: { crimson: ['#b3202a', '#f2a33a', '#ffe08a', '#1b1420', '#1b1420', '#f6ead0'], teal: ['#0f5f6b', '#7ecdb8', '#ffe27a', '#d8432f', '#0b2a33', '#f4ecd6'], midnight: ['#1e2a58', '#7f8fe0', '#ffd34d', '#d13f57', '#0b1026', '#f1ead8'], mustard: ['#e0a21f', '#fbe08a', '#fff6da', '#a52a22', '#2b1710', '#f8eed2'], violet: ['#4b2370', '#d07fd0', '#ffe07a', '#e0503f', '#1c0b2c', '#f5e9dc'], jade: ['#1c6b46', '#a8d86a', '#fff0a0', '#c8372f', '#0b2a1c', '#f3eed4'], tangerine: ['#df5a26', '#ffc65c', '#fff3cf', '#1d3f5e', '#2a1210', '#f8ecd2'], noir: ['#2a2a2e', '#b9b4a8', '#ffd23f', '#b3202a', '#0d0d0f', '#efe8d8'] },
 draw(t, c) { const id = PULP[t.art] ? t.art : 'spotlight', r = rng(t.id + 'p');
  let b = `<rect width="200" height="300" fill="${c[0]}"/>${PULP[id][1](c, r)}`;
  // printed dots, larger towards the foot
  b += `<g fill="${c[4]}" opacity=".55">${range(16, y => range(23, x => { const q = .3 + y * .19; return `<circle cx="${x * 9 + (y % 2 ? 4.5 : 0)}" cy="${170 + y * 8}" r="${q.toFixed(2)}"/>`; }))}</g>`;
  b += `<circle cx="104" cy="196" r="47" fill="${c[4]}"/><circle cx="101" cy="193" r="47" fill="${c[5]}" stroke="${c[4]}" stroke-width="2.200"/><circle cx="101" cy="193" r="42" fill="none" stroke="${c[3]}" stroke-width="1.600"/>` + emb(t, 101, 193, 2.25, c[4], 1.9, c[5]);
  b += `<rect width="200" height="25" fill="${c[5]}"/><path d="M0 25H200" stroke="${c[4]}" stroke-width="1.600"/><rect y="264" width="200" height="36" fill="${c[4]}"/>`;
  b += `<g transform="translate(172 240) rotate(12)"><path d="${starP(16, 23, 18.5)}" fill="${c[2]}" stroke="${c[4]}" stroke-width="1.400"/><text text-anchor="middle" y="2" font-family="Bowlby One" font-size="17" fill="${c[4]}">2</text><text text-anchor="middle" y="11" font-family="Barlow Condensed" font-weight="700" font-size="6.800" letter-spacing=".3" fill="${c[4]}">COPPERS</text></g>`;
  return svg(b, 'bg') + `<div class="pp" style="--t:${c[2]};--b:${c[3]};--i:${c[4]};--p:${c[5]}"><p class="pp-top">${esc(t.series || 'The Copper Library')}</p><div class="pp-ti"><h3 style="${fit(t.name.toUpperCase(), 78, 41, 15, .92, 1.02)}">${esc(t.name)}</h3></div>${t.subtitle ? `<p class="pp-sub">${esc(t.subtitle)}</p>` : ''}<p class="pp-au${t.author.length > 22 ? ' long' : ''}">${esc(t.author)}</p></div>`; } };
// Chapbook: two-ink woodcut
P.chapbook = { label: 'Chapbook', colours: { red: ['#efe6cf', '#1b1714', '#a92a1f'], blue: ['#e9e6d8', '#161a22', '#23538a'], green: ['#ece8cd', '#171b15', '#3c6b2c'], reversed: ['#1b1917', '#efe6cf', '#e2a23c'], rosepaper: ['#eccfc4', '#2a1218', '#9a1f45'], bluepaper: ['#c9d8df', '#14202c', '#8a2a1c'], ochre: ['#dcb765', '#21160a', '#7a2212'], bone: ['#241a2c', '#ecdff0', '#d99cf0'] },
 draw(t, c) { let b = `<rect width="200" height="300" fill="${c[0]}"/><rect x="18" y="10" width="172" height="280" fill="none" stroke="${c[1]}" stroke-width="5"/><rect x="24" y="16" width="160" height="268" fill="none" stroke="${c[1]}" stroke-width="1"/><g transform="translate(104 200)"><rect x="-68" y="-46" width="136" height="92" fill="${c[1]}"/>${range(15, i => `<path d="M${-62} ${-40 + i * 5.7}l${22 + 9 * Math.sin(i * 2.1)} 1.200M62 ${-40 + i * 5.7}l${-22 - 9 * Math.cos(i * 1.7)} 1.200" stroke="${c[0]}" stroke-width="1.500"/>`)}</g>` + emb(t, 104, 200, 2.55, c[0], 2, c[1]);
  return svg(b, 'bg') + `<div class="cb" style="color:${c[1]};--a:${c[2]}"><h3 style="${fit(t.name, 76, 52, 18, .44, .95)}">${esc(t.name)}</h3><p class="au">${esc(t.author)}</p></div>`; } };
// Grimoire: a circle of its own per book
P.grimoire = { label: 'Grimoire', colours: { violet: ['#150c26', '#c9a6ff', '#f0e6ff'], ember: ['#1d0b0a', '#ff9268', '#ffe9dc'], frost: ['#08161f', '#86d9ee', '#e4f8ff'], gold: ['#14110a', '#e9c176', '#fff3d6'], blood: ['#2a0509', '#ff6b6b', '#ffe3dc'], fey: ['#07190f', '#7fe0a0', '#e6ffec'], bone: ['#1a1a1c', '#cfc8b8', '#f7f2e6'], vellum: ['#e9dfc6', '#6a1f1a', '#2a1710'] },
 draw(t, c) { const r = rng(t.id + 'c'), n = 5 + Math.floor(r() * 5), s = n > 6 ? 3 : 2, pt = (i, R, m = n) => `${(R * Math.sin(i * 2 * Math.PI / m)).toFixed(1)} ${(-R * Math.cos(i * 2 * Math.PI / m)).toFixed(1)}`;
  const set = t.symbols || 'runic', ring = signs(set, 24, r, t.word);
  let b = `<rect width="200" height="300" fill="${c[0]}"/><g transform="translate(100 105)" fill="none" stroke="${c[1]}"><circle r="82" stroke-width="1.800"/><circle r="78" stroke-width=".6"/><circle r="63" stroke-width="1"/>` + range(24, i => `<text transform="rotate(${i * 15}) translate(0 -66.500)" text-anchor="middle" font-size="10" font-family="${setFont(set)}" fill="${c[1]}" stroke="none">${ring[i]}</text>`) + range(n, i => `<path d="M${pt(i, 63)}L${pt(i + s, 63)}" stroke-width="1.200"/><circle cx="${pt(i, 63).split(' ')[0]}" cy="${pt(i, 63).split(' ')[1]}" r="4.500" fill="${c[0]}" stroke-width="1"/>`) + `<circle r="26" fill="${c[0]}" stroke-width="1.400"/><circle r="23" stroke-width=".5"/></g>` + sym(t.emblem, 100, 105, 1.15, c[2], 1.4);
  if (t.sigil && ATH.sigil) b = `<rect width="200" height="300" fill="${c[0]}"/>` + sigil(t.sigil, 100, 103, 88, [c[1], c[2], c[1]], 1.5, c[0]);
  return svg(b, 'bg') + `<div class="gm" style="color:${c[2]};--a:${c[1]}"><h3 style="${fit(t.name, 82, 29, 12, .56, 1.08)}">${esc(t.name)}</h3><p class="au">${esc(t.author)}</p></div>`; } };
// Stamped cloth
P.cloth = { label: 'Stamped cloth', colours: { fern: ['#35593c', '#a9c98b', '#f3ecd0'], rust: ['#8a3b22', '#e9a55f', '#fff0d6'], indigo: ['#2a3568', '#8fa5e0', '#f2ecd8'], mustard: ['#c9973a', '#5a3710', '#2c1a08'], wine: ['#5e1f33', '#d98a9a', '#fbe9dc'], teal: ['#14535a', '#6fc3bd', '#f0f3df'], charcoal: ['#2c2e33', '#8d929c', '#f0ebe0'], blush: ['#e2b8a6', '#a85a4a', '#4a1c1c'] },
 draw(t, c) { let b = `<rect width="200" height="300" fill="${c[0]}"/><g fill="none" stroke="${c[1]}" stroke-width="1.300">` + range(15, y => range(8, x => { const X = x * 28.6 + (y % 2 ? 14.3 : 0), Y = y * 21; return `<path d="M${X - 14.3} ${Y}a14.300 17 0 0 0 28.600 0M${X - 8} ${Y + 2}a8 10 0 0 0 16 0M${X} ${Y - 1}v8"/>`; })) + '</g>';
  b += `<rect x="24" y="34" width="152" height="112" rx="4" fill="${c[0]}" stroke="${c[2]}" stroke-width="2.400"/><rect x="29" y="39" width="142" height="102" rx="2" fill="none" stroke="${c[2]}" stroke-width=".8"/><circle cx="100" cy="222" r="37" fill="${c[0]}" stroke="${c[2]}" stroke-width="2.400"/><circle cx="100" cy="222" r="32.500" fill="none" stroke="${c[2]}" stroke-width=".8"/>` + emb(t, 100, 222, 1.75, c[2], 1.5, c[0]);
  return svg(b, 'bg') + `<div class="cl" style="color:${c[2]}"><h3 style="${fit(t.name, 64, 32, 12, .54, 1.1)}">${esc(t.name)}</h3><p class="au">${esc(t.author)}</p></div>`; } };
// Notebook: combed marbling, label written by hand
P.notebook = { label: 'Marbled', colours: { bluered: ['#1f4470', '#c8483a', '#eadfc4', '#5a1f1c'], green: ['#24584a', '#d9a13b', '#e9e4cc', '#17342c'], plum: ['#5a2c5c', '#e08a6a', '#efdfd5', '#33183a'], grey: ['#3c4650', '#9fb0b8', '#eceae0', '#1f262c'], tan: ['#7a4a26', '#d99a52', '#f0e2c4', '#3c2212'], rose: ['#8c2f4c', '#e8a0a8', '#f6e4de', '#4a1428'], peacock: ['#0f5a70', '#38b0a0', '#e6efd8', '#0c2f44'], ochre: ['#a8741c', '#4a2c14', '#f2e2b4', '#2c1a0c'] },
 draw(t, c) { const cols = [c[0], c[2], c[1], c[0], c[2], c[0], c[1]]; let b = `<rect width="200" height="300" fill="${c[0]}"/>` + range(46, i => { const y = i * 9 - 40; return `<path d="M0 ${y}` + range(10, () => `q5 26 10 0t10 0`) + `V${y + 7}` + `H0z" fill="${cols[i % 7]}" /><path d="M0 ${y + 3}` + range(10, () => `q5 26 10 0t10 0`) + `" fill="none" stroke="${cols[(i + 3) % 7]}" stroke-width="1.200"/>`; }) + `<rect width="34" height="300" fill="${c[3]}"/><path d="M200 0v44L156 0zM200 300v-44l-44 44z" fill="${c[3]}"/><rect x="54" y="62" width="126" height="106" rx="2" fill="#f7f1df" stroke="${c[3]}" stroke-width="1.500"/><rect x="58" y="66" width="118" height="98" fill="none" stroke="${c[1]}" stroke-width="1"/>`;
  return svg(b, 'bg') + `<div class="nb"><h3 style="${fit(t.name, 53, 32, 12, .45, .98)}">${esc(t.name)}</h3><p class="au">${esc(t.author)}</p></div>`; } };
// The plain series
P.plain = { label: 'Plain series', colours: { cream: ['#f5eed9', '#b3201f', '#1b1a18'], blue: ['#dbe5ea', '#173f73', '#14191f'], yellow: ['#f2cf3f', '#1a1712', '#1a1712'], night: ['#1c1d26', '#f0c987', '#ece7da'], green: ['#dfe6d2', '#24583a', '#161a14'], rose: ['#f0dcd6', '#8c2148', '#241418'], red: ['#8c1c1c', '#ffe6b8', '#ffeeda'], grey: ['#c9c8c2', '#1f1f22', '#1f1f22'] },
 draw: (t, c) => svg(`<rect width="200" height="300" fill="${c[0]}"/><g fill="none"><rect x="20" y="12" width="168" height="276" stroke="${c[2]}" stroke-width="1"/><rect x="24" y="16" width="160" height="268" stroke="${c[1]}" stroke-width=".8"/><rect x="26.500" y="18.500" width="155" height="263" stroke="${c[1]}" stroke-width=".8"/></g>` + emb(t, 104, 226, .95, c[2], 1.3, c[0]), 'bg') + `<div class="pl" style="color:${c[2]}"><p class="au">${esc(t.author)}</p><h3 style="color:${c[1]};${fit(t.name, 72, 48, 14.5, .56, 1.1)}">${esc(t.name)}</h3><b>${esc(t.category)}</b></div>` };
// Geometric paperback
P.geometric = { label: 'Geometric', colours: { signal: ['#efe9da', '#e0402a', '#1c2a4a', '#f0b429', '#171717'], mint: ['#e4efe6', '#0f7b6c', '#13323b', '#f58f5b', '#10201f'], night: ['#15161c', '#e8c25a', '#5b6ee1', '#e5584f', '#f6f1e4'], pink: ['#f6dfe0', '#d5336b', '#3a2152', '#f3a33c', '#2a1230'], earth: ['#ecdfc6', '#a8502a', '#3c2a1c', '#c99a3c', '#2a1c12'], sea: ['#dcebf2', '#1f6fb0', '#0f2c4c', '#5cc0c4', '#0f2036'], mono: ['#eeeeea', '#1c1c1e', '#77777c', '#c4c4c0', '#141416'], forest: ['#14251c', '#7fb069', '#e6aa3c', '#d8573c', '#f2f0dc'] },
 draw(t, c) { const r = rng(t.id + 'q'), a = [c[1], c[2], c[3]]; let b = `<rect width="200" height="300" fill="${c[0]}"/>`;
  for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) { const X = x * 50, Y = 150 + y * 50, k = Math.floor(r() * 5), f = a[Math.floor(r() * 3)], g = a.filter(z => z !== f)[Math.floor(r() * 2)]; b += `<g transform="translate(${X + 25} ${Y + 25}) rotate(${90 * Math.floor(r() * 4)})"><rect x="-25.200" y="-25.200" width="50.400" height="50.400" fill="${f}"/>` + [`<path d="M-25-25H25A50 50 0 0 1-25 25z" fill="${g}"/><path d="M-25-25H0A25 25 0 0 1-25 0z" fill="${c[0]}"/>`, `<circle r="25" fill="${g}"/><circle r="11" fill="${c[0]}"/>`, `<path d="M-25-25L25 25H-25z" fill="${g}"/>`, `<path d="M-25-25A25 25 0 0 1-25 25zM0-25A25 25 0 0 1 0 25z" fill="${g}"/>`, range(4, i => `<rect x="-25" y="${-25 + i * 12.5}" width="50" height="6.250" fill="${g}"/>`)][k] + '</g>'; }
  return svg(b, 'bg') + `<div class="ge" style="color:${c[4]}"><p class="au">${esc(t.author)}</p><h3 style="${fit(t.name, 84, 52, 16, .57, 1)}">${esc(t.name)}</h3></div>`; } };

// Illuminated: a great initial and a vine
P.illuminated = { label: 'Illuminated', colours: { lapis: ['#efe5cb', '#1f3f8a', '#b02a24', '#c1912f', '#1d1712'], madder: ['#f1e4d0', '#a32a2a', '#23506e', '#c1912f', '#1f1512'], verdigris: ['#ebe8d0', '#1f6a58', '#b0402a', '#b98d2c', '#151c17'], purple: ['#efe4dc', '#5a2a72', '#2f6a4c', '#c1912f', '#1d1420'], night: ['#141a2e', '#3c5cb8', '#c8483a', '#e2b85c', '#f3ead2'], black: ['#17140f', '#8a2020', '#2f6a5a', '#e2b85c', '#f3ead2'], saffron: ['#f3dfa4', '#8a3a12', '#1f5a5a', '#a8741c', '#25170a'], sage: ['#dfe5d4', '#3a5a86', '#8a3a5a', '#a8802c', '#171c18'] },
 draw(t, c) { const L = (t.name.replace(/^(the|a|an)\s+/i, '')[0] || 'A').toUpperCase(); const curl = (x, y, k, f, a) => `<g transform="translate(${x} ${y}) scale(${k} 1) rotate(${a})"><path d="M0 0c14-2 20-14 12-20-6-4-13 2-9 7" fill="none" stroke="${c[3]}" stroke-width="1.800"/><path d="M7-2c5 4 11 3 13-1-4-4-9-3-13 1zM14-17c5-5 9-4 11 0-4 3-8 3-11 0z" fill="${f}"/><circle cx="3.500" cy="-13" r="2.400" fill="${f}"/></g>`;
  let b = `<rect width="200" height="300" fill="${c[0]}"/><path d="M30 20C22 70 38 110 30 150S38 240 30 280H184" fill="none" stroke="${c[3]}" stroke-width="2.600"/>` + range(5, i => curl(30, 170 + i * 25 - (i % 2) * 4, i % 2 ? -.62 : .95, i % 2 ? c[1] : c[2], 0)) + range(5, i => curl(31, 48 + i * 25, i % 2 ? -.62 : -.5, i % 2 ? c[1] : c[2], 0)) + range(4, i => curl(78 + i * 28, 280, 1, i % 2 ? c[2] : c[1], -20));
  b += `<rect x="42" y="18" width="136" height="136" fill="${c[3]}"/><rect x="46" y="22" width="128" height="128" fill="${c[1]}"/><g fill="none" stroke="${c[3]}" stroke-width="1.500" opacity=".85">` + [[66, 42, 1, 1], [154, 42, -1, 1], [66, 130, 1, -1], [154, 130, -1, -1]].map(([x, y, p, q]) => `<g transform="translate(${x} ${y}) scale(${p} ${q})"><path d="M-14-14c22 0 34 10 30 24-3 10-18 10-18 0 0-6 8-8 10-3M-14-14c0 22 6 32 0 42M-6 26c-4-6 0-12 6-10"/><circle cx="25" cy="-9" r="3" fill="${c[2]}"/><circle cx="-8" cy="8" r="2.400" fill="${c[2]}"/></g>`).join('') + `</g><rect x="50" y="26" width="120" height="120" fill="none" stroke="${c[3]}" stroke-width="1"/><text x="110" y="122" text-anchor="middle" font-family="Uncial Antiqua" font-size="104" fill="${c[0] < '#4' ? c[4] : c[0]}" stroke="${c[3]}" stroke-width="1.500">${L}</text>`;
  return svg(b, 'bg') + `<div class="il" style="color:${c[4]};--a:${c[0] < '#4' ? c[3] : c[2]}"><h3 style="${fit(t.name, 60, 36, 12.5, .47, 1.04)}">${esc(t.name)}</h3><p class="au">${esc(t.author)}</p></div>`; } };
// Clasped tome: metal corners, straps, a boss
P.clasped = { label: 'Clasped tome', colours: { oak: ['#4e2f1c', '#c9973f', '#2c190d', '#f6dfa8'], iron: ['#2b2d31', '#9aa3ab', '#17181b', '#eef1f2'], blood: ['#5a1518', '#c9a14a', '#300a0c', '#fbe2b0'], midnight: ['#1a2547', '#b9c3d6', '#0d1429', '#eef2fb'], swamp: ['#33431f', '#b08a45', '#1b2410', '#f0e6bc'], royal: ['#3f1f5a', '#d6ab4e', '#220f33', '#fae6bd'], bone: ['#d8cbae', '#6a4a2c', '#a5946f', '#2c1a0e'], verdigris: ['#143f3d', '#cf8a55', '#09211f', '#fbe3cc'] },
 draw(t, c) { const m = c[1], dk = c[2]; const riv = (x, y, k = 2.6) => `<circle cx="${x}" cy="${y}" r="${k}" fill="${m}" stroke="${dk}" stroke-width="1"/><circle cx="${x - .7}" cy="${y - .7}" r="${k * .3}" fill="#fff" opacity=".7"/>`;
  const cor = `<path d="M0 0H50c-2 9-10 10-15 9 1 10-8 11-12 9-3 5-3 10-5 14 2 5 1 12-9 15 1 5-3 8-9 9z" fill="${m}" stroke="${dk}" stroke-width="1.500"/><path d="M5 5H36M5 5V44M9 9l12 12" stroke="${dk}" stroke-width="1" fill="none" opacity=".6"/>` + riv(9, 9) + riv(38, 5, 2) + riv(5, 44, 2);
  const strap = y => `<rect x="0" y="${y}" width="200" height="17" fill="${dk}"/><path d="M0 ${y + 2.5}H200M0 ${y + 14.5}H200" stroke="${m}" stroke-width=".8" stroke-dasharray="4 3"/><path d="M200 ${y - 5}H164l-10 13.500 10 13.500H200z" fill="${m}" stroke="${dk}" stroke-width="1.500"/><rect x="172" y="${y + 2}" width="20" height="13" rx="2" fill="none" stroke="${dk}" stroke-width="1.600"/>` + riv(165, y + 8.5, 2.2) + riv(24, y + 8.5, 2.4) + riv(60, y + 8.5, 2.4);
  let b = `<rect width="200" height="300" fill="${c[0]}"/><rect x="24" y="16" width="160" height="268" fill="none" stroke="${dk}" stroke-width="2.500"/><rect x="24" y="17.500" width="160" height="268" fill="none" stroke="${m}" stroke-width=".5" opacity=".6"/>` + strap(142) + strap(231) + `<g transform="translate(14 0)">${cor}</g><g transform="translate(200 0) scale(-1 1)">${cor}</g><g transform="translate(14 300) scale(1 -1)">${cor}</g><g transform="translate(200 300) scale(-1 -1)">${cor}</g>`;
  b += `<g transform="translate(104 195) scale(.93)">${range(8, i => `<path transform="rotate(${i * 45})" d="M-7-24L0-37 7-24z" fill="${m}" stroke="${dk}" stroke-width="1.200"/>`)}<circle r="29" fill="${m}" stroke="${dk}" stroke-width="1.500"/><circle r="23.500" fill="${dk}"/></g>` + emb(t, 104, 195, 1.15, c[0] === '#d8cbae' ? '#2c1a0e' : m, 1.5, c[2]);
  return svg(b, 'bg') + `<div class="cp" style="color:${c[3]}"><h3 style="${fit(t.name, 72, 34, 12.5, .56, 1.08)}">${esc(t.name)}</h3><p class="au">${esc(t.author)}</p></div>`; } };
// Field guide: a specimen and its figures
P.field = { label: 'Field guide', colours: { moss: ['#3c5a34', '#f3eedb', '#22301c', '#c8862c'], sky: ['#2f6d8c', '#f1f0e4', '#18303c', '#d0552f'], clay: ['#a4482c', '#f5ecd8', '#3a1a10', '#2f6a5c'], ochre: ['#d8a62f', '#f7f0da', '#2c2008', '#9a3a1c'], plum: ['#5c3458', '#f4ebe4', '#2a1428', '#b0702a'], slate: ['#46525c', '#eef0ec', '#1c2226', '#c0562c'], teal: ['#176058', '#eff2e2', '#0f2a26', '#c98a1c'], night: ['#1c2233', '#e7e2d0', '#141826', '#a8452c'] },
 draw(t, c) { const r = rng(t.id + 'f'), all = Object.keys(SYM).filter(k => k !== t.emblem), side = Array.from({ length: 4 }, () => all.splice(Math.floor(r() * all.length), 1)[0]);
  let b = `<rect width="200" height="300" fill="${c[1]}"/><rect width="200" height="118" fill="${c[0]}"/><rect x="0" y="118" width="200" height="4" fill="${c[3]}"/><ellipse cx="104" cy="183" rx="46" ry="48" fill="#fff" opacity=".45"/>` + emb(t, 104, 183, 2.9, c[2], 1.1, c[1]) + `<g stroke="${c[3]}" stroke-width="1" fill="none"><path d="M118 160L158 146M88 176L46 164M116 208L160 216"/><circle cx="118" cy="160" r="1.600" fill="${c[3]}"/><circle cx="88" cy="176" r="1.600" fill="${c[3]}"/><circle cx="116" cy="208" r="1.600" fill="${c[3]}"/></g><g font-family="EB Garamond" font-style="italic" font-size="11" fill="${c[2]}"><text x="161" y="149">a</text><text x="38" y="167">b</text><text x="163" y="219">c</text></g><path d="M22 238H186" stroke="${c[2]}" stroke-width=".7"/>`;
  b += side.map((k, i) => sym(k, 44 + i * 40, 258, .8, c[2], 1.5) + `<text x="${44 + i * 40}" y="284" text-anchor="middle" font-family="EB Garamond" font-style="italic" font-size="9" fill="${c[2]}">Fig. ${i + 2}</text>`).join('');
  const inkOn = c[0] === '#d8a62f' ? c[2] : '#fffaf0'; return svg(b, 'bg') + `<div class="fg" style="color:${inkOn}"><h3 style="${fit(t.name, 80, 33, 11.5, .52, 1.08)}">${esc(t.name)}</h3><p class="au">${esc(t.author)}</p></div>`; } };

// Brightend Library: one ink on black
P.brightend = { label: 'Brightend Library', colours: { green: ['#1b1b1e', '#4fc46e'], copper: ['#1b1b1e', '#d98d5f'], violet: ['#1b1b1e', '#a98be0'], blood: ['#1b1b1e', '#dc5a4e'], ice: ['#1b1b1e', '#7fc4e0'], gold: ['#1b1b1e', '#dcb24a'], bone: ['#1b1b1e', '#d8d2c0'], rose: ['#1b1b1e', '#e07fa8'] },
 draw(t, c) { const src = t.picture ? (t.filter === 'none' ? t.picture : paint('mono', t.cover, c[1], t.filter === 'twotone')) : paint('scene', t.art || 'stacks', t.seed, c[1]); return `<div style="position:absolute;inset:0;background:${c[0]}"></div><img class="wd-art" ${src} alt="" style="${t.picture ? '' : 'top:3.5%;'}-webkit-mask-image:linear-gradient(#000 82%,transparent);mask-image:linear-gradient(#000 82%,transparent)"><div class="wd-sh"></div><div class="wd ${t.centred ? 'mid' : ''}"><div class="wd-top"><h3 style="${fit(t.name, 78, 24, 9, .62, 1.12)}">${esc(t.name)}</h3>${t.subtitle ? `<p class="sub">${esc(t.subtitle)}</p>` : ''}<p class="au">${t.author ? 'By<br>' + esc(t.author) : ''}</p></div><p class="wd-foot">Brightend Library<br>${esc(t.series || 'Tales of the Weird')}</p></div>`; } };

// Botanical. colours: ground, petal, petal light, leaf, leaf 2, leaf 3, dots, foil
const T = (x, y, s, r, b, fx = 1) => `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(r)}) scale(${(s * fx).toFixed(3)} ${s.toFixed(3)})">${b}</g>`;
const dots = (p, c, q = 1) => p.map(([x, y]) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${q}" fill="${c}"/>`).join('');
const arr = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const I = {
 // leaf along -y, 40 long, base at 0,0
 leaf(c, a = c[5], b = c[4]) { const e = t => 13.5 * Math.pow(Math.sin(Math.PI * Math.pow(t, .8)), .9); const side = s => Array.from({ length: 9 }, (_, i) => { const t = i / 8; return `${f1(s * e(t))} ${f1(-t * 40)}`; }).join('L'); return `<path d="M0 0L${side(-1)}L0 -40z" fill="${a}"/><path d="M0 0L${side(1)}L0 -40z" fill="${b}"/><g fill="none" stroke-linecap="round"><path d="${arr(5, i => { const t = .16 + i * .15, y = -t * 40, w = e(t + .1) * .78; return `M0 ${f1(y)}Q${f1(w * .5)} ${f1(y - 2)} ${f1(w)} ${f1(y - 6)}M0 ${f1(y)}Q${f1(-w * .5)} ${f1(y - 2)} ${f1(-w)} ${f1(y - 6)}`; })}" stroke="${c[3]}" stroke-width=".8" opacity=".75"/><path d="M0 3V-39" stroke="${c[2]}" stroke-width="1.300"/></g>` + dots(Array.from({ length: 12 }, (_, i) => { const t = .12 + (i % 6) * .145; return [(i < 6 ? -1 : 1) * e(t) * .82, -t * 40]; }), c[6], .75); },
 // lobed leaf (acanthus), 46 long
 lobed(c, a = c[3], b = c[4]) { const half = s => { let d = ''; for (let i = 0; i < 5; i++) { const t = i / 5, y = -4 - t * 38, w = 16 * Math.sin(Math.PI * (t * .72 + .2)); d += `Q${f1(s * w * .55)} ${f1(y + 1)} ${f1(s * w)} ${f1(y - 6)}Q${f1(s * w * .85)} ${f1(y - 7.5)} ${f1(s * w * .34)} ${f1(y - 7)}`; } return d; }; return `<path d="M0 0${half(-1)}L0 -48z" fill="${a}"/><path d="M0 0${half(1)}L0 -48z" fill="${b}"/><g fill="none" stroke-linecap="round"><path d="${arr(5, i => { const t = i / 5, y = -4 - t * 38, w = 13 * Math.sin(Math.PI * (t * .72 + .2)); return `M0 ${f1(y + 3)}Q${f1(w * .5)} ${f1(y)} ${f1(w)} ${f1(y - 5)}M0 ${f1(y + 3)}Q${f1(-w * .5)} ${f1(y)} ${f1(-w)} ${f1(y - 5)}`; })}" stroke="${c[2]}" stroke-width=".7" opacity=".8"/><path d="M0 4V-46" stroke="${c[7]}" stroke-width="1.100"/></g>`; },
 fern(c) { return `<path d="M0 0Q3 -30 -2 -62" fill="none" stroke="${c[2]}" stroke-width="1.200"/>` + arr(13, i => { const t = i / 13, y = -5 - t * 54, l = 17 * Math.pow(1 - t, .75) + 2, x = 3 * Math.sin(t * 3.1); return [-1, 1].map(s => `<path d="M${f1(x)} ${f1(y)}q${f1(s * l * .45)} ${f1(-5 - l * .1)} ${f1(s * l)} ${f1(-l * .42)}q${f1(-s * l * .4)} ${f1(l * .38)} ${f1(-s * l)} ${f1(l * .42)}z" fill="${s < 0 ? c[3] : c[4]}"/>`).join('') + dots([[x + l * .72, y - l * .36], [x - l * .72, y - l * .36]], c[6], .6); }); },
 berry(c, big = 1) { return `<g>${arr(5, i => `<path transform="rotate(${-64 + i * 32})" d="M0 1C-3.500 -4 -2.500 -9 0 -13 2.500 -9 3.500 -4 0 1z" fill="${i % 2 ? c[4] : c[3]}"/>`)}</g><circle cy="7" r="${7.5 * big}" fill="${c[1]}"/><path d="M-5.500 ${7 + 4}A7 7 0 0 0 6.500 9" fill="none" stroke="${c[2]}" stroke-width="2.200" stroke-linecap="round" opacity=".55"/>` + dots([[-4, 6], [-2.5, 9.5], [.5, 11], [3.4, 9.6], [-1, 6.5], [2, 7]], c[6], .7) + arr(3, i => `<path transform="rotate(${-40 + i * 40})" d="M0 -1C-2 2 -1.500 5 0 7 1.500 5 2 2 0 -1z" fill="${c[4]}"/>`); },
 bell(c) { return `<path d="M-11 10C-16 14 -17 19 -20 23 -12 21 -9 26 -5 21 -2 27 3 27 5 21 9 26 13 21 20 23 16 18 16 14 11 10z" fill="${c[2]}"/><path d="M-9 12C-7 17 -4 20 0 20S7 17 9 12z" fill="${c[1]}"/><path d="M-3 14l-4 14M1 14l0 16M4 14l5 13" stroke="${c[3]}" stroke-width="1"/>` + dots([[-7, 28], [1, 30], [9, 27]], c[7], 1.4) + `<path d="M0 -12C-10 -11 -12 -2 -13 11 -9 8 -7 13 -4 10 -2 14 2 14 4 10 7 13 9 8 13 11 12 -2 10 -11 0 -12z" fill="${c[1]}"/><g fill="none" stroke="${c[6]}" stroke-width=".9" stroke-linecap="round"><path d="M-3 -9Q-7 -3 -8 5M-1 -9.500Q-3 -3 -3 6M1 -9.500Q3 -3 3 6M3 -9Q7 -3 8 5"/></g><path d="M0 -10C-5 -13 -8 -12 -10 -9 -6 -8 -3 -9 0 -10 3 -9 6 -8 10 -9 8 -12 5 -13 0 -10z" fill="${c[4]}"/>`; },
 poppy(c) { const pet = (a, s) => `<g transform="rotate(${a}) scale(${s})"><path d="M0 0C-16 -6 -25 -20 -20 -31 -17 -35 -14 -32 -11 -36 -7 -39 -4 -35 0 -38 4 -35 8 -39 12 -35 15 -32 18 -34 21 -30 25 -19 15 -6 0 0z" fill="${c[1]}"/><path d="M0 -9C-9 -12 -17 -20 -16 -29 -10 -33 -5 -31 0 -34 5 -31 11 -33 16 -28 17 -20 9 -12 0 -9z" fill="${c[2]}"/><g stroke="${c[1]}" stroke-width=".9" fill="none">${arr(9, i => `<path d="M${f1((i - 4) * 1)} -12Q${f1((i - 4) * 2.6)} -21 ${f1((i - 4) * 3.5)} -31"/>`)}</g><path d="M0 0C-8 -4 -10 -10 -7 -16 -3 -13 3 -13 7 -16 10 -10 8 -4 0 0z" fill="${c[0]}"/></g>`; return [0, 72, 144, 216, 288].map((a, i) => pet(a + 10, i % 2 ? .96 : 1.04)).join('') + `<circle r="8.500" fill="${c[4]}"/><circle r="6.500" fill="${c[3]}"/>${arr(10, i => `<path transform="rotate(${i * 36})" d="M0 -1.500V-6" stroke="${c[5]}" stroke-width="1.100"/>`)}<circle r="1.800" fill="${c[7]}"/>` + dots(Array.from({ length: 18 }, (_, i) => [Math.cos(i * .349) * 11.500, Math.sin(i * .349) * 11.500]), c[6], .75); },
 rose(c) { return arr(5, i => `<path transform="rotate(${i * 72 + 36})" d="M0 0C-4 -14 -3 -26 0 -34 3 -26 4 -14 0 0z" fill="${c[4]}"/>`) + arr(6, i => `<path transform="rotate(${i * 60})" d="M0 0C-17 -4 -20 -20 -9 -27 -4 -29 4 -29 9 -27 20 -20 17 -4 0 0z" fill="${i % 2 ? c[1] : c[2]}" stroke="${c[0]}" stroke-width=".8"/>`) + arr(5, i => `<path transform="rotate(${i * 72 + 20}) scale(.68)" d="M0 0C-17 -4 -20 -20 -9 -27 -4 -29 4 -29 9 -27 20 -20 17 -4 0 0z" fill="${i % 2 ? c[2] : c[1]}" stroke="${c[0]}" stroke-width="1"/>`) + `<circle r="9.500" fill="${c[1]}"/><path d="M0 0c1-3 5-1 4 2s-8 3-8-2 8-8 11-2-4 11-10 8-7-12 0-15" fill="none" stroke="${c[6]}" stroke-width="1.200" stroke-linecap="round"/>` + dots(Array.from({ length: 12 }, (_, i) => [Math.cos(i * .524 + .2) * 21, Math.sin(i * .524 + .2) * 21]), c[6], .8); },
 lily(c) { return arr(6, i => `<g transform="rotate(${i * 60})"><path d="M0 0C-9 -10 -10 -22 0 -38 10 -22 9 -10 0 0z" fill="${i % 2 ? c[1] : c[2]}"/><path d="M0 -6V-32" stroke="${i % 2 ? c[2] : c[1]}" stroke-width="1.300"/>${dots([[-3, -14], [3, -17], [-3, -21], [2.5, -11]], c[6], .75)}</g>`) + arr(6, i => `<g transform="rotate(${i * 60 + 30})"><path d="M0 0Q2 -9 0 -16" stroke="${c[3]}" stroke-width="1.100" fill="none"/><ellipse cy="-17" rx="2.600" ry="1.300" fill="${c[7]}"/></g>`) + `<circle r="3.500" fill="${c[3]}"/>`; },
 blossom(c) { return arr(5, i => `<g transform="rotate(${i * 72})"><path d="M0 0C-10 -5 -11 -17 -3 -20L0 -17 3 -20C11 -17 10 -5 0 0z" fill="${c[2]}"/><path d="M0 -3C-4 -7 -4 -12 0 -15 4 -12 4 -7 0 -3z" fill="${c[1]}"/></g>`) + arr(10, i => `<path transform="rotate(${i * 36})" d="M0 0V-8" stroke="${c[6]}" stroke-width=".7"/>`) + dots(Array.from({ length: 10 }, (_, i) => [Math.sin(i * .628) * 8, -Math.cos(i * .628) * 8]), c[7], 1) + `<circle r="2.600" fill="${c[3]}"/>`; },
 fruit(c) { return `<circle cy="16" r="16" fill="${c[1]}"/><path d="M-11 25A15 15 0 0 0 15 19" fill="none" stroke="${c[2]}" stroke-width="4" stroke-linecap="round" opacity=".6"/><g fill="none" stroke="${c[2]}" stroke-width=".9" opacity=".8"><path d="M-3 3Q-12 14 -7 27M0 3V30M4 3Q12 14 8 27"/></g>` + dots([[-10, 13], [-9, 18], [-6, 10], [-2, 24], [3, 26], [9, 22], [11, 16]], c[6], .9) + arr(3, i => `<path transform="rotate(${-50 + i * 50})" d="M0 3C-3 -1 -2 -5 0 -8 2 -5 3 -1 0 3z" fill="${c[4]}"/>`); },
 umbel(c) { return arr(9, i => { const a = -68 + i * 17, l = 40 - Math.abs(i - 4) * 1.6, x = Math.sin(a * Math.PI / 180) * l, y = -Math.cos(a * Math.PI / 180) * l; return `<path d="M0 0Q${f1(x * .25)} ${f1(y * .7)} ${f1(x)} ${f1(y)}" fill="none" stroke="${c[4]}" stroke-width="1.500"/><g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(a * .6)})">${arr(6, k => `<g transform="rotate(${-62 + k * 25})"><path d="M0 0V-7" stroke="${c[3]}" stroke-width=".8"/><ellipse cy="-9" rx="1.700" ry="3" fill="${k % 2 ? c[1] : c[2]}"/><circle cy="-6.600" r=".7" fill="${c[6]}"/></g>`)}</g>`; }) + arr(7, i => `<path transform="rotate(${100 + i * 26})" d="M0 0C-2 -4 -1 -9 0 -13 1 -9 2 -4 0 0z" fill="${c[5]}"/>`); },
 mushroom(c) { return `<path d="M-4 0C-3 -10 -4 -16 -3 -22H4C4 -14 4 -8 6 0z" fill="${c[6]}"/><path d="M-3 -14q4 4 8 0l1 4q-5 4 -10 0z" fill="${c[2]}"/><path d="M-17 -20C-16 -36 -6 -42 1 -42S17 -35 18 -20C8 -16 -8 -16 -17 -20z" fill="${c[1]}"/><path d="M-17 -20C-8 -16 8 -16 18 -20 10 -23 -9 -23 -17 -20z" fill="${c[2]}"/>` + arr(9, i => `<path d="M${-12 + i * 3} -21.500l.3 3" stroke="${c[1]}" stroke-width=".7"/>`) + dots([[-9, -29], [0, -36], [8, -31], [-2, -27], [12, -25]], c[6], 2) + dots([[4, -25], [-13, -25], [5, -39], [-6, -36]], c[6], 1.1); },
 moth(c) { const w = s => `<g transform="scale(${s} 1)"><path d="M2 -4C10 -18 26 -20 33 -14 30 -4 18 4 3 3z" fill="${c[1]}"/><path d="M3 2C12 2 20 7 20 16 12 20 5 14 2 7z" fill="${c[2]}"/><path d="M4 -4Q16 -12 29 -13M4 -1Q16 -4 26 -7M4 5Q11 8 17 14" stroke="${c[6]}" stroke-width=".8" fill="none"/><circle cx="20" cy="-9" r="3" fill="${c[3]}"/><circle cx="20" cy="-9" r="1.300" fill="${c[0]}"/>${dots([[28, -11], [25, -6], [12, 12], [16, 15], [19, 12]], c[6], .9)}<path d="M1 -9Q5 -16 9 -17" stroke="${c[2]}" fill="none" stroke-width=".9"/></g>`; return w(1) + w(-1) + `<ellipse cy="3" rx="3.600" ry="11" fill="${c[4]}"/><path d="M-3 0H3M-3.300 4H3.300M-3 8H3" stroke="${c[7]}" stroke-width="1.300"/><circle cy="-8.500" r="3" fill="${c[3]}"/>`; },
 beetle(c) { return `<g fill="none" stroke="${c[5]}" stroke-width="1.200" stroke-linecap="round">${[-1, 1].map(s => `<path d="M${s * 6} -4l${s * 7} -5l2 -4M${s * 8} 2h${s * 8}l3 3M${s * 6} 8l${s * 7} 5l0 4M${s * 2} -13q${s * 4} -5 ${s * 9} -5"/>`).join('')}</g><ellipse cy="2" rx="9" ry="13" fill="${c[1]}"/><path d="M-7.500 -5Q0 -10 7.500 -5Q5 -14 0 -14T-7.500 -5z" fill="${c[4]}"/><path d="M0 -8V15" stroke="${c[0]}" stroke-width="1.200"/><path d="M-3 -4V10M3 -4V10" stroke="${c[7]}" stroke-width="1.200"/><path d="M-6 -2V6M6 -2V6" stroke="${c[2]}" stroke-width="1.300"/>` + dots([[-4, -10], [4, -10]], c[6], 1); },
 dragonfly(c) { return [-1, 1].map(s => `<path d="M${s} -5C${s * 12} -14 ${s * 28} -14 ${s * 33} -9 ${s * 26} -4 ${s * 12} -2 ${s} -3zM${s} -1C${s * 12} -1 ${s * 24} 3 ${s * 29} 9 ${s * 20} 10 ${s * 10} 6 ${s} 2z" fill="${c[2]}" opacity=".9"/><path d="M${s} -4Q${s * 16} -9 ${s * 31} -9M${s} 0Q${s * 14} 2 ${s * 26} 8" stroke="${c[1]}" stroke-width=".9" fill="none"/>`).join('') + `<path d="M0 -6V28" stroke="${c[3]}" stroke-width="3" stroke-linecap="round"/><path d="M0 4V28" stroke="${c[7]}" stroke-width="3" stroke-dasharray="1.500 3"/><circle cy="-9" r="3.600" fill="${c[4]}"/>` + dots([[-2, -10], [2, -10]], c[6], 1); },
 spike(c, item, n = 7) { let o = `<path d="M0 0C6 -30 -8 -60 2 -98" fill="none" stroke="${c[3]}" stroke-width="1.700"/>`; for (let i = 0; i < n; i++) { const t = i / n, y = -26 - t * 70, s = .82 - t * .5, k = i % 2 ? 1 : -1, x = Math.sin(-y / 16) * 3; o += `<path d="M${f1(x)} ${f1(y + 6)}q${f1(k * 6)} -6 ${f1(k * 13 * (s + .2))} -4" fill="none" stroke="${c[3]}" stroke-width="1.100"/>` + T(x + k * 14 * (s + .2), y + 5, s * .72, k * -14, item); } return o + T(2, -99, .3, 0, item); },
};
const vine = (pts, c, items, w = 2) => { const n = pts.length - 1, at = t => { const k = Math.min(n - 1, Math.floor(t * n)), u = t * n - k, q = i => pts[Math.max(0, Math.min(n, i))], [a, b, d, e] = [q(k - 1), q(k), q(k + 1), q(k + 2)]; return [0, 1].map(j => .5 * (2 * b[j] + (d[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * d[j] - e[j]) * u * u + (3 * b[j] - a[j] - 3 * d[j] + e[j]) * u ** 3)); }; const line = Array.from({ length: 41 }, (_, i) => at(i / 40).map(f1).join(' ')).join('L'); let s = `<path d="M${line}" fill="none" stroke="${c[3]}" stroke-width="${w}" stroke-linecap="round"/>`; for (const [t, side, len, sc, item, turn = 0] of items) { const [x, y] = at(t), [p, q] = at(Math.min(1, t + .02)), a = Math.atan2(q - y, p - x) + side * 1.05, X = x + Math.cos(a) * len, Y = y + Math.sin(a) * len; s += `<path d="M${f1(x)} ${f1(y)}Q${f1(x + Math.cos(a - side * .6) * len * .6)} ${f1(y + Math.sin(a - side * .6) * len * .6)} ${f1(X)} ${f1(Y)}" fill="none" stroke="${c[3]}" stroke-width="${w * .75}"/>` + T(X, Y, sc, a * 180 / Math.PI + 90 + turn, item); } return s; };
// What each pattern puts in the ten places round the frame
const PATTERNS = {
 poison: ['Poison garden', c => ({ small: I.berry(c), smallTurn: 180, big: I.poppy(c), leafA: I.leaf(c), leafB: I.lobed(c), tall: I.umbel(c), hang: I.bell(c), spike: I.bell(c), base: I.lobed(c), bug: I.moth(c), bug2: I.beetle(c) })],
 briar: ['Rose briar', c => ({ small: I.berry(c), smallTurn: 180, big: I.rose(c), leafA: I.leaf(c), leafB: I.leaf(c, c[3], c[4]), tall: T(0, -14, .8, 0, I.rose(c)), hang: T(0, 10, .55, 0, I.rose(c)), spike: T(0, 0, .55, 0, I.rose(c)), base: I.leaf(c, c[4], c[3]), bug: I.moth(c), bug2: I.beetle(c) })],
 wildwood: ['Wildwood', c => ({ small: T(0, 0, .5, 180, I.mushroom(c)), smallTurn: 180, big: T(0, 26, 1.25, 0, I.mushroom(c)), leafA: T(0, 0, .8, 0, I.fern(c)), leafB: T(0, 0, .9, 0, I.fern(c)), tall: I.umbel(c), hang: I.berry(c, 1.15), spike: I.berry(c), base: I.fern(c), bug: I.moth(c), bug2: I.beetle(c) })],
 moon: ['Moon garden', c => ({ small: T(0, 4, .42, 0, I.blossom(c)), smallTurn: 0, big: I.lily(c), leafA: I.leaf(c), leafB: I.leaf(c, c[3], c[5]), tall: T(0, -12, .85, 0, I.lily(c)), hang: I.bell(c), spike: T(0, 0, .62, 0, I.lily(c)), base: T(0, 0, 1.1, 0, I.leaf(c, c[5], c[3])), bug: I.moth(c), bug2: I.dragonfly(c) })],
 orchard: ['Orchard', c => ({ small: T(0, 0, .85, 0, I.blossom(c)), smallTurn: 0, big: T(0, -18, 1.45, 0, I.fruit(c)), leafA: I.leaf(c), leafB: I.leaf(c, c[4], c[3]), tall: T(0, -10, 1.5, 0, I.blossom(c)), hang: T(0, 0, .85, 0, I.fruit(c)), spike: I.blossom(c), base: I.leaf(c, c[3], c[4]), bug: I.dragonfly(c), bug2: I.beetle(c) })],
};
const garden = (id, seed, c) => { const k = PATTERNS[id][1](c), r = rng(seed + id), st = k.smallTurn, j = a => (r() - .5) * a, ball = id === 'poison' || id === 'wildwood' || id === 'orchard';
 let b = '';
 b += vine([[16, 158], [30, 128], [22, 96], [30, 62], [46, 34], [66, 20], [92, 16]], c, [[.10, -1, 11, .66, k.leafA], [.2, 1, 9, .78, k.small, st], [.31, -1, 10, .86, k.leafA], [.40, 1, 9, .72, k.small, st], [.5, -1, 8, .95, k.leafA, -8], [.62, 1, 9, .74, k.small, st], [.7, -1, 7, .5, k.leafB], [.82, -1, 6, .62, k.small, st], [.9, 1, 9, .72, k.hang, 180]]);
 b += `<path d="M187 142C194 112 176 84 164 58" fill="none" stroke="${c[4]}" stroke-width="2.200"/>` + T(163, 57, id === 'briar' || id === 'moon' || id === 'orchard' ? .92 : .98, -8 + j(8), k.tall) + T(181, 92, .74, 62, k.leafB) + T(181, 104, .7, -62 + j(10), k.leafB) + T(188, 122, .6, 40, k.leafB) + T(172, 74, .62, 75, k.leafB);
 b += T(115, 38, .62, 30 + j(20), k.bug2);
 b += `<path d="M36 196C24 226 34 252 30 300" fill="none" stroke="${c[4]}" stroke-width="2.800"/>` + T(30, 236, .95, 52 + j(8), k.leafB) + T(30, 252, .6, -48, k.leafA) + T(39, 184, .92, -12 + j(16), k.big);
 b += T(100, 296, 1, -4 + j(6), I.spike(c, k.spike, ball ? 7 : 6)) + [-66, -38, 34, 62, -8].map((a, i) => T(100, 300, i === 4 ? .62 : .98, a + j(8), k.base)).join('');
 b += vine([[160, 304], [176, 274], [170, 244], [184, 216], [178, 188], [186, 160]], c, [[.08, -1, 9, .78, k.small, st], [.16, 1, 7, .95, k.leafA], [.3, -1, 9, .98, k.leafA], [.4, 1, 7, .78, k.small, st], [.5, -1, 15, .82, k.hang, 150], [.58, 1, 5, .62, k.leafA], [.7, -1, 10, .92, k.leafA], [.8, 1, 5, .62, k.small, st], [.9, -1, 9, .74, k.small, st], [1, 1, 3, .5, k.leafA]], 2.2);
 b += T(62, 276, .62, -24 + j(12), k.bug); return b; };
P.botanical = { label: 'Botanical', colours: { nightshade: ['#241f38', '#7d4fa6', '#c3a0dc', '#57b544', '#5c7f2c', '#17606a', '#f3ead2', '#e4cfa0'], poppyred: ['#14272c', '#c23a30', '#f08a6a', '#6aa84a', '#3f7040', '#1d5a58', '#fbeed2', '#e8c878'], bluebell: ['#f1ead8', '#3a5fae', '#8fb2e0', '#5f9a4c', '#3a7048', '#22606a', '#fffdf5', '#9a7428'], blush: ['#43182c', '#e0708c', '#f8c0c0', '#8fb06a', '#55804e', '#2c6a62', '#fff2e2', '#eccf96'], marigold: ['#17301f', '#e08a1e', '#f8cc58', '#7fb04a', '#4a7a34', '#1f6a50', '#fff6d8', '#f0d080'], frost: ['#1a2b46', '#7fb4dc', '#e2f0f8', '#7aa8a0', '#4a7c86', '#33597c', '#ffffff', '#d4dce4'], ivory: ['#ece2cc', '#a8324a', '#e07f88', '#6a9048', '#48703c', '#2f6458', '#fffaf0', '#8c6a24'], ink: ['#17171a', '#d8d2c4', '#f4f0e6', '#a8a496', '#7c786c', '#5a5850', '#c8a24a', '#d8b45c'] },
 draw(t, c) { const light = c[0] > '#c'; return svg(`<rect width="200" height="300" fill="${c[0]}"/>` + garden(PATTERNS[t.art] ? t.art : 'poison', t.id, c) + `<path d="M104 46L171 112 104 178 37 112z" fill="${c[0]}"/><path d="M104 50L167 112 104 174 41 112z" fill="none" stroke="${c[7]}" stroke-width="1.400"/>`, 'bg') + `<div class="fl ${light ? 'lt' : ''}" style="--f:${light ? '#2a2118' : c[7]}"><h3 style="${(t.author || '').length > 20 ? fit(t.name, 32, 12, 6, .71, 1.14) : fit(t.name, 35, 20, 7.2, .71, 1.14)}">${esc(t.name)}</h3><p class="au"${(t.author || '').length > 20 ? ' style="font-size:max(2.9cqw,var(--min,5.6px));max-width:32cqw"' : ''}>${esc(t.author)}</p></div>`; } };

// Cantoris Press: a picture under grey veils
P.cantoris = { label: 'Cantoris Press', colours: { sage: ['#a9aca2', '#7f9490', '#cdbb8a', '#a3ad82', '#23231f', '#c98f6a', '#f3e6a8'], sepia: ['#c9b48a', '#8fa8a8', '#e2d2a6', '#c2a86c', '#3a2a1c', '#a8452c', '#fbe9b4'], steel: ['#9fb0b8', '#6f8790', '#c8c08a', '#7a8a5a', '#1c262c', '#e0b060', '#ffe3a0'], rust: ['#b89a86', '#7f8c8a', '#e0c49a', '#b0744a', '#301a14', '#9a3420', '#ffd9a0'], night: ['#5a6a8c', '#27365a', '#d8c08a', '#7a8a6a', '#0e1424', '#c89a4a', '#f4dc98'], plum: ['#a898ac', '#6a6488', '#d8c4b0', '#94789a', '#241828', '#b8506a', '#fbdcc8'], moss: ['#a6b08c', '#5f8078', '#d6cc94', '#7c9450', '#1c2616', '#c07a34', '#f0ecb0'], slate: ['#b4b6b8', '#84898e', '#d2d0ca', '#9a9c9a', '#1e2022', '#c8503c', '#ffffff'] },
 draw(t, c) { const rgb = hex(c[4]).map(v => Math.round(v * .8 + 14)).join(','); const src = t.picture || paint('view', t.art || 'roots', t.seed, c.slice(0, 6)); const small = s => s.replace(/(^|\s)(of|the|and|on|as|in|a|to)(?=\s|$)/gi, (m, a, w) => `${a}<i>${w}</i>`); return `<img class="ca-art" ${src} alt=""><div class="ca" style="--t:${c[6]};--v1:rgba(${rgb},.46);--v2:rgba(${rgb},.72);--v3:rgba(${rgb},.88)"><div class="top">${esc(t.author)}</div><div class="mid"><h3 style="${fit(t.name, 69, 46, 17, .52, 1)}">${small(esc(t.name))}</h3></div>${t.subtitle || t.category ? `<div class="sub">${esc(t.subtitle || t.category)}</div>` : ''}<div class="pr">Cantoris Press</div></div>`; } };

// The scrolls: scripts/scroll-shapes.js draws them; the writing on them is their own text, in one of the
// Sigil Maker's alphabets (by lot when none is chosen)
const Scrolls = ATH.scrollShapes, HANDS = ['glagolitic', 'phoenician', 'olditalic', 'gothic', 'runic'];
for (const [id, s] of Object.entries(Scrolls.SHAPES)) P[id] = { label: s.label, scroll: true, wide: s.wide, colours: Scrolls.COLOURS, draw: (t, c) => s.draw(scrollRecord(t, id), c, { emb, paint, rng }) };
function scrollRecord(t, id) {
    const set = t.symbols || HANDS[hash(t.id) % HANDS.length], words = s => String(s || '').normalize('NFD').replace(/[^A-Za-z ]+/g, '').replace(/\s+/g, ' ').trim();
    const write = (n, s) => ATH.sigil ? signs(set, n, rng(t.seed + n), words(s)).filter(g => String(g).trim()) : [];
    return { ...t, shape: id, face: Scrolls.FONTS[t.font] ? t.font : Scrolls.SHAPES[id].font, signs: write(700, t.word || String(t.body || '').replace(/^\s*\[circle:[^\]\n]*\]\s*$/gim, '').replace(/\{[^}]*\}|\([^)]*\)/g, '').slice(0, 1500) || t.name), nameSigns: write(60, t.word || t.name), signFont: ATH.sigil ? setFont(set) : '' };
}

/* ---------- What each design can show ----------
   uses: emblem (or a sigil in its place), symbols (an alphabet or signs of the Sigil Maker),
   sigil, subtitle, series, centred. art: its paintings or patterns; own: it takes your picture. */
const names = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v[0]]));
const ABOUT = {
    raven: { art: { hills: 'Hills', ink: 'Poured ink' }, own: true },
    bands: { uses: ['emblem'] }, runebridge: { uses: ['emblem'] }, gilt: { art: names(TOOLING), uses: ['emblem'] }, novel: { uses: ['emblem'] },
    pulp: { art: names(PULP), uses: ['emblem', 'subtitle', 'series'] },
    chapbook: { uses: ['emblem'] }, cloth: { uses: ['emblem'] }, plain: { uses: ['emblem'] }, clasped: { uses: ['emblem'] }, field: { uses: ['emblem'] },
    athenaeum: { uses: ['symbols'] },
    grimoire: { uses: ['emblem', 'symbols'] },
    brightend: { art: names(Art.SCENES), own: true, uses: ['subtitle', 'series', 'centred'] },
    botanical: { art: names(PATTERNS) },
    cantoris: { art: names(Art.VIEWS), own: true, uses: ['subtitle'] },
};
for (const id in Scrolls.SHAPES) ABOUT[id] = { scroll: true, wide: Scrolls.SHAPES[id].wide, font: Scrolls.SHAPES[id].font, uses: ['emblem', 'symbols', 'font', 'fade'], ...(Scrolls.SHAPES[id].art ? { art: names(Art.WASHES), own: true } : {}) };
const FONTS = {
    raven: 'Jost:wght@400;500&family=Crimson+Text:ital@1', bands: 'EB+Garamond:wght@500&family=Josefin+Sans:wght@400;600;700', runebridge: 'Questrial',
    athenaeum: 'Nothing+You+Could+Do&family=Italianno&family=Nunito+Sans:wght@300;400;700;800', gilt: 'Cinzel:wght@700&family=EB+Garamond:ital@1',
    novel: 'Berkshire+Swash', pulp: 'Bowlby+One&family=Barlow+Condensed:wght@600;700', chapbook: 'Grenze+Gotisch:wght@700&family=Grenze:wght@500', grimoire: 'Metamorphous&family=EB+Garamond:ital@1', cloth: 'Federo',
    notebook: 'Caveat:wght@600;700', plain: 'Old+Standard+TT', geometric: 'Space+Grotesk:wght@500;700', illuminated: 'Almendra:wght@700&family=Uncial+Antiqua',
    clasped: 'Metamorphous&family=EB+Garamond:ital@1', field: 'Crimson+Text:ital,wght@0,700;1,400&family=EB+Garamond:ital@1', brightend: 'Marcellus',
    botanical: 'Cinzel:wght@600&family=Jost:wght@500', cantoris: 'Sorts+Mill+Goudy:ital@0;1&family=EB+Garamond:wght@600',
};
const DESIGNS = Object.fromEntries(Object.keys(P).map(id => [id, { label: P[id].label, colours: P[id].colours, uses: [], ...ABOUT[id] }]));

/* ---------- The record behind a cover ---------- */
// No design and no picture: one of the plainer designs, always the same for that book
const BY_LOT = ['gilt', 'cloth', 'plain', 'chapbook', 'clasped', 'notebook', 'bands'];
const designOf = t => t.kind === 'Scroll' ? (P[t.coverDesign]?.scroll ? t.coverDesign : 'sealed') : P[t.coverDesign] && !P[t.coverDesign].scroll ? t.coverDesign : t.cover ? '' : BY_LOT[hash(t.id || '') % BY_LOT.length];
function colourOf(t) {
    const all = Object.keys(P[designOf(t)].colours);
    return all.includes(t.coverColour) ? t.coverColour : t.coverDesign ? all[0] : all[hash(`${t.id}c`) % all.length];
}
function artOf(t) {
    const d = DESIGNS[designOf(t)];
    if (!d || !d.art) return '';
    return (t.coverArt === 'own' && d.own && t.cover) ? 'own' : d.art[t.coverArt] ? t.coverArt : Object.keys(d.art)[0];
}
const usesSigil = t => !!t.coverSigil && DESIGNS[designOf(t)]?.uses.includes('emblem');

// What the drawings read
function recordOf(t, seed, picture) {
    const art = artOf(t), S = ATH.sigil;
    return {
        id: t.id || 'book', seed, name: t.name || 'Untitled', author: t.author || 'An unknown hand', category: t.category, body: t.body, spineText: t.spineText,
        cover: t.cover, picture: art === 'own' ? picture(t.cover) : '', art, filter: t.coverFilter,
        emblem: SYM[t.coverEmblem] ? t.coverEmblem : 'book', symbols: S && S.SETS_RAW[t.coverSymbols] ? t.coverSymbols : '', word: t.coverWord,
        sigil: usesSigil(t) && S && S.validState(t.coverSigil) ? S.normalise(JSON.parse(JSON.stringify(t.coverSigil))) : null,
        subtitle: t.coverSubtitle, series: t.coverSeries, centred: t.coverCentred, font: t.coverFont, fade: t.coverFade, wear: t.coverWear,
    };
}
function html(t, { picture = src => `src="${esc(src)}"`, thumb = false } = {}) {
    const id = designOf(t), seed = thumb ? 'thumb' : t.id || 'book';
    const scroll = !!P[id]?.scroll, wear = !scroll && Art.WEAR[t.coverWear] && t.coverWear !== 'none'
        ? `<img class="wr wr-m" ${paint('wear', seed, t.coverWear, 0)} alt=""><img class="wr" ${paint('wear', seed, t.coverWear, 1)} alt="">` : '';
    if (!id) return `<div class="bk bk-img"><img ${picture(t.cover)} alt="">${wear}<span class="hinge"></span></div>`;
    const rec = recordOf(t, seed, picture);
    if (scroll) return `<div class="sc sc-${id}">${P[id].draw(rec, P[id].colours[colourOf(t)])}</div>`;
    return `<div class="bk bk-${id}">${P[id].draw(rec, P[id].colours[colourOf(t)])}${wear}<span class="hinge"></span></div>`;
}

/* ---------- Fonts and the Sigil Maker's engine, fetched only for the designs on show ---------- */
const asked = new Map(), once = (key, job) => { if (!asked.has(key)) asked.set(key, job()); return asked.get(key); };
const load = (tag, props) => new Promise(done => { const el = Object.assign(document.createElement(tag), props); el.onload = el.onerror = done; document.head.append(el); });
const needsEngine = t => { const id = designOf(t); return P[id]?.scroll || id === 'grimoire' || (id === 'athenaeum' && t.coverSymbols) || (id === 'cantoris' && artOf(t) === 'palimpsest') || usesSigil(t); };
async function fontsOf(family) {
    await load('link', { rel: 'stylesheet', href: `https://fonts.googleapis.com/css2?family=${family}&display=swap` });
    // each face, so that measured titles and painted letters have it
    await Promise.all(family.split('&family=').flatMap(f => {
        const [name, spec = ''] = f.split(':'), css = `"${name.replace(/\+/g, ' ')}"`, list = (spec.split('@')[1] || '400').split(';');
        return list.map(v => { const p = v.split(','), it = /ital/.test(spec), wght = /wght/.test(spec) ? p[p.length - 1] : 400; return document.fonts.load(`${it && p[0] === '1' ? 'italic ' : ''}${wght} 20px ${css}`); });
    }).map(p => p.catch(() => { })));
}
async function engine() {
    if (!ATH.sigil) await load('script', { src: BASE + 'scripts/sigil-engine.js' });
    if (!ATH.sigil) return;
    await load('link', { rel: 'stylesheet', href: ATH.sigil.FONT_CSS_URL.replace(/&amp;/g, '&') });
    await Promise.all(Object.values(ATH.sigil.SETS_RAW).map(s => document.fonts.load(`20px ${s.font}`, s.glyphs[0].c).catch(() => { })));
}
/* ---------- Magic circles in the text of a tome ----------
   `circles` of the tome: [{name, size, caption, draws, recipe}]. The text places one with a line
   [circle: Name] (core/markdown.js makes a <figure> of it); those it does not name come at its end.
   dark: on dark paper. inks: {primary, gilt, ink} in place of its own. missing: say so where a name fits no circle (the dashboard), else the figure goes. */
let circleN = 0;
const placed = (t, name, kind = 'circle') => new RegExp(`^\\s*\\[${kind}:\\s*${String(name || '').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\]\\s*$`, 'im').test(t.body || '');
const withCircles = t => [t.body || '', ...(t.circles || []).filter(c => c.recipe && !placed(t, c.name)).map(c => `[circle: ${c.name}]`)].filter(Boolean).join('\n\n');
function circles(root, t, { dark = false, inks = null, missing = false } = {}) {
    const key = s => String(s || '').trim().toLowerCase(), figures = [];
    root.querySelectorAll('.book-circle[data-circle]').forEach(fig => {
        const c = (t.circles || []).find(x => key(x.name) === key(fig.dataset.circle));
        if (!c || !c.recipe) { if (missing) fig.innerHTML = `<figcaption>${c ? 'This circle is still empty' : 'No circle has this name'}: ${esc(fig.dataset.circle)}</figcaption>`; else fig.remove(); return; }
        fig.classList.add(`book-circle--${['full', 'small'].includes(c.size) ? c.size : 'text'}`);
        fig.innerHTML = `<div role="img" aria-label="${esc(c.caption || 'A magic circle')}"></div>${c.caption ? `<figcaption>${esc(c.caption)}</figcaption>` : ''}`;
        figures.push([fig, c]);
    });
    if (!figures.length) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    once('engine', engine).then(() => {
        const S = ATH.sigil; if (!S) return;
        const seen = new IntersectionObserver(list => list.forEach(e => {
            if (!e.isIntersecting) return; seen.unobserve(e.target);
            const c = figures.find(([f]) => f === e.target)[1], rec = JSON.parse(JSON.stringify(c.recipe));
            if (!S.validState(rec)) return;
            S.normalise(rec); if (inks) rec.inkOverride = inks;
            e.target.firstElementChild.innerHTML = S.sceneSVG(rec, { mode: dark ? 'dark' : 'light', bg: 'transparent', key: `b${++circleN}`, trace: c.draws && !still ? S.traceTime(rec) : 0 });
        }), { threshold: .35 });
        figures.forEach(([f]) => seen.observe(f));
    });
}
// One circle in one ink, in an element (the ex-libris of a book)
async function inkSigil(el, recipe, ink) {
    await once('engine', engine);
    const S = ATH.sigil, rec = S && S.validState(recipe) && S.normalise(JSON.parse(JSON.stringify(recipe)));
    if (rec) el.innerHTML = S.sceneSVG({ ...rec, wash: false, inkOverride: { primary: ink, gilt: ink, ink } }, { mode: 'light', bg: 'transparent', key: `b${++circleN}` });
}
function prepare(tomes) {
    const jobs = [];
    for (const id of new Set(tomes.map(designOf))) if (FONTS[id]) jobs.push(once(id, () => fontsOf(FONTS[id])));
    const scrolls = tomes.filter(t => P[designOf(t)]?.scroll);
    if (scrolls.length) jobs.push(once('italic', () => fontsOf('EB+Garamond:ital@0;1')));
    for (const face of new Set(scrolls.map(t => Scrolls.FONTS[t.coverFont] ? t.coverFont : Scrolls.SHAPES[designOf(t)].font))) jobs.push(once(`face-${face}`, () => fontsOf(Scrolls.FONTS[face][1])));
    if (tomes.some(needsEngine)) jobs.push(once('engine', engine));
    // (offline, or a slow font: the covers come with what is there)
    return Promise.race([Promise.all(jobs), new Promise(done => setTimeout(done, 4000))]);
}

/* ---------- Painting ----------
   keep: the finished pictures stay in the browser (Cache storage), so a second visit draws nothing. */
const STORE = 'book-art-1';
const picture = src => new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = src; });
async function draw([kind, ...a], url) {
    if (kind === 'mono') return Art.mono(await picture(await url(a[0])), a[1], { plain: a[2] });
    return kind === 'wear' ? Art.wear(a[0], a[1])[a[2]] : Art[kind](...a);
}
async function pictureOf(key, url, keep) {
    const job = JSON.parse(key), at = `${BASE}${STORE}/${encodeURIComponent(key)}`;
    const store = keep && job[0] !== 'mono' && window.caches ? await caches.open(STORE).catch(() => null) : null;
    const kept = store && await store.match(at).catch(() => null);
    if (kept) return URL.createObjectURL(await kept.blob());
    const data = await draw(job, url);
    if (store) store.put(at, new Response(await (await fetch(data)).blob())).catch(() => { });
    return data;
}
let queue = Promise.resolve();
function fill(img, url, keep) {
    const key = img.dataset.coverArt;
    queue = queue.then(async () => {
        if (!img.isConnected || img.dataset.coverArt !== key) return;
        try {
            if (!done.has(key)) { await new Promise(r => setTimeout(r)); done.set(key, await pictureOf(key, url, keep)); }
            img.src = done.get(key);
        } catch (e) {
            // A picture on a site that doesn't let this page read it: tinted by the browser instead
            const [kind, src, ink] = JSON.parse(key);
            if (kind === 'mono') { img.src = await url(src); img.classList.add('is-tinted'); img.insertAdjacentHTML('afterend', `<span class="wd-tint" style="background:${esc(ink)}"></span>`); }
        }
        img.dataset.painted = '';
    });
}
function paintAll(root = document, { url = src => src, keep = false, now = false } = {}) {
    if (now) { root.querySelectorAll('img[data-cover-art]:not([data-painted])').forEach(img => fill(img, url, keep)); return queue; }
    const seen = new IntersectionObserver(list => list.forEach(e => { if (e.isIntersecting) { seen.unobserve(e.target); fill(e.target, url, keep); } }), { rootMargin: '400px' });
    root.querySelectorAll('img[data-cover-art]:not([data-painted])').forEach(img => seen.observe(img));
}

// The pop-up of a scroll, dressed like it (scripts/tomes-scripts.js)
const reader = t => { const id = designOf(t); return Scrolls.reader({ ...scrollRecord(recordOf(t, t.id, () => ''), id) }, Scrolls.faded(P[id].colours[colourOf(t)], t.coverFade), id, { emb, rng }); };

// The boards of an open book: the colour of its cover (a picture's average, once it has loaded)
async function board(t, url = src => src) {
    const id = designOf(t);
    if (id) { const c = P[id].colours[colourOf(t)]; return c.find(x => { const v = hex(x); return v[0] * .3 + v[1] * .59 + v[2] * .11 < 120; }) || c[0]; }
    try { const i = await picture(await url(t.cover)), c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d'); x.drawImage(i, 0, 0, 1, 1); const v = x.getImageData(0, 0, 1, 1).data, k = Math.min(.8, 90 / Math.max(v[0], v[1], v[2], 1)); return `rgb(${[0, 1, 2].map(j => Math.round(v[j] * k)).join(',')})`; }
    catch (e) { return ''; }   // (a picture this page may not read)
}

ATH.bookCovers = { circles, withCircles, placed, inkSigil, board, fonts: family => once(`font-${family}`, () => fontsOf(family)), ornament: (a, b) => svg(Scrolls.fleuron(0, 0, 1, a, b), '', '-46 -10 92 20'), FONTS: Scrolls.FONTS, FADES: Scrolls.FADES, reader, DESIGNS, EMBLEMS: Object.keys(SYM), WEAR: Art.WEAR, emblem: (id, colour) => svg(sym(id, 0, 0, 1, colour, 1.5), '', '-19 -19 38 38'), html, prepare, paint: paintAll, designOf, colourOf, artOf };
})(window.Athenaeum);
