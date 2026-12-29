/* =====================================================================
   FACTION CRESTS — drawn from the faction's own fields, set in the dashboard
   (Cast › Factions › Crest):
     crestShape   the outline (SHAPES; 'none' = no outline)
     crestSymbol  a drawn emblem (SYMBOLS), used when there is no picture
     crestColor   the colour of the field
     crestPattern how a second colour divides the field (PATTERNS); empty = one colour
     crestColor2  that second colour
     crest        a picture of your own, set inside the shape
   With no picture and no symbol, the crest shows the faction's initials.
   With no shape: a shield, or the picture alone when there is one.
   The ids are listed in data/schema.js (crestShape, crestSymbol, crestPattern):
   a new one is added in both files.

   Athenaeum.crest.html(faction, { shape, symbol, pattern, picture }) -> HTML that fills its
   container (keep it 6:7). picture: src => the <img> attribute (the dashboard
   passes data-thumb).
   ===================================================================== */
(function (root) {
    const ATH = root.Athenaeum = root.Athenaeum || {};

    // Outlines, in a 48 × 56 box
    const SHAPES = {
        shield: '<path d="M4 4h40v24c0 13-8 20-20 25C12 48 4 41 4 28z"/>',
        round: '<circle cx="24" cy="28" r="21"/>',
        banner: '<path d="M6 4h36v48L24 42 6 52z"/>',
        lozenge: '<path d="M24 3l21 25-21 25L3 28z"/>',
        hexagon: '<path d="M24 5l20 11.500v23L24 51 4 39.500v-23z"/>',
        square: '<rect x="4" y="8" width="40" height="40" rx="6"/>',
        none: '',
    };
    // Two-colour fields: the parts painted in the second colour (48 × 56, cut to the shape)
    const stripes = (n, one) => Array.from({ length: n }, (_, i) => one(i)).join('');
    const PATTERNS = {
        halves: '<path d="M24 0h24v56H24z"/>',
        topBottom: '<path d="M0 27h48v29H0z"/>',
        diagonal: '<path d="M0 0v56h48z"/>',
        diagonalLeft: '<path d="M48 0v56H0z"/>',
        quarters: '<path d="M24 0h24v27H24zM0 27h24v29H0z"/>',
        cross: '<path d="M0 0l24 27L48 0zM0 56l24-29 24 29z"/>',
        chevron: '<path d="M0 56V44l24-22 24 22v12z"/>',
        stripes: stripes(3, i => `<path d="M${8 + i * 16} 0h8v56h-8z"/>`),
        bars: stripes(4, i => `<path d="M0 ${8 + i * 14}h48v7H0z"/>`),
        diagonalStripes: stripes(5, i => `<path d="M${-48 + i * 22} 0h11l56 56h-11z"/>`),
        chequered: stripes(42, i => { const x = i % 6, y = Math.floor(i / 6); return (x + y) % 2 ? `<path d="M${x * 8} ${y * 8}h8v8h-8z"/>` : ''; }),
        diamonds: stripes(20, i => { const x = (i % 4) * 16, y = Math.floor(i / 4) * 14; return `<path d="M${x} ${y - 7}l8 7-8 7-8-7z"/>`; }),
        band: '<path d="M-6 0H10L54 50v14H46L-6 6z"/>',
        pillar: '<path d="M14 0h20v56H14z"/>',
        top: '<path d="M0 0h48v17H0z"/>',
        bordered: '',     // a rim that follows the shape: drawn in html()
    };
    let uid = 0;          // each cut-out needs its own id in the page

    // How far down the middle of the shape sits, and how large the emblem is in it
    const FIT = { shield: [26, 1], round: [28, 1], banner: [24, 1], lozenge: [28, 0.78], hexagon: [28, 1], square: [28, 1.05], none: [28, 1.5] };

    // Emblems, drawn in line around 0,0 (about 24 across)
    const SYMBOLS = {
        tower: '<path d="M-8 12V-4h-2v-7h5v3h3v-3h4v3h3v-3h5v7H8v16z"/><path d="M-3 12V6a3 3 0 0 1 6 0v6"/>',
        bridge: '<path d="M-13-5h26M-13 0h26M-13 0v10h4a5 5 0 0 1 9 0 5 5 0 0 1 9 0h4V0M-9-5v5M-3-5v5M3-5v5M9-5v5"/>',
        waves: '<path d="M-12-6c4-4 8-4 12 0s8 4 12 0M-12 1c4-4 8-4 12 0s8 4 12 0M-12 8c4-4 8-4 12 0s8 4 12 0"/>',
        book: '<path d="M0-6c-4-3-8-3-12-2V9c4-1 8-1 12 2 4-3 8-3 12-2V-8c-4-1-8-1-12 2zM0-6v17"/>',
        crown: '<path d="M-11 8h22M-11 4l-1-12 6 6 6-9 6 9 6-6-1 12z"/>',
        sword: '<path d="M0-13l3 4V5h-6V-9zM-7 5H7M0 5v7M-2 12h4"/>',
        scales: '<path d="M0-11v22M-6 11H6M-10-7h20M-10-7l-4 9h8zM10-7L6 2h8z"/>',
        key: '<circle cx="0" cy="-7" r="5"/><path d="M0-2v14M0 7h5M0 12h5"/>',
        eye: '<path d="M-13 0c7-9 19-9 26 0-7 9-19 9-26 0z"/><circle r="3.500"/>',
        flame: '<path d="M1-13c2 6 8 8 8 16a9 9 0 0 1-18 0c0-4 2-6 4-8 0 3 1 4 3 5 0-5 0-9 3-13z"/>',
        tree: '<path d="M0 12V-2M0 5l5-4M0 3l-5-4"/><path d="M-6 3a6 6 0 0 1-3-10A7 7 0 0 1 0-12a7 7 0 0 1 9 5A6 6 0 0 1 6 3"/>',
        star: '<path d="M0-13l3.500 9.500L13 0 3.500 3.500 0 13l-3.500-9.500L-13 0l9.500-3.500z"/>',
        moon: '<path d="M5-11a11 11 0 1 0 6 15A9 9 0 0 1 5-11z"/>',
        anchor: '<circle cx="0" cy="-9" r="3"/><path d="M0-6v18M-5-2H5M-11 3c1 6 5 9 11 9s10-3 11-9"/>',
        hammer: '<path d="M-9-11H7l3 4-3 4H-9zM-2-3v15M2-3v15M-2 12h4"/>',
        skull: '<path d="M-6 6c-3-1-5-4-5-8a11 10 0 0 1 22 0c0 4-2 7-5 8v5H-6zM-2 11V8M2 11V8"/><circle cx="-4.500" cy="-1" r="2"/><circle cx="4.500" cy="-1" r="2"/>',
    };

    const DEFAULT_COLOUR = '#33443a', DEFAULT_SECOND = '#b08d4f';
    const hex = (v, otherwise) => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : otherwise);
    const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const initials = name => String(name || '?').replace(/^the\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
    const shapeOf = f => (f.crestShape in SHAPES ? f.crestShape : f.crest && !f.crestPattern ? 'none' : 'shield');

    // Light line on a dark field, dark line on a light one (two colours: on their average)
    const LIGHT = '#eee4cd', DARK = '#1d1a14';
    function brightness(colour) {
        const n = parseInt(colour.slice(1), 16);
        return 0.3 * (n >> 16) + 0.59 * (n >> 8 & 255) + 0.11 * (n & 255);
    }
    const ink = (...colours) => (colours.reduce((sum, c) => sum + brightness(c), 0) / colours.length > 140 ? DARK : LIGHT);

    function html(f, { shape = shapeOf(f), symbol = f.crestSymbol, pattern = f.crestPattern, picture = src => `src="${esc(src)}"` } = {}) {
        const colour = hex(f.crestColor, DEFAULT_COLOUR), second = hex(f.crestColor2, DEFAULT_SECOND);
        const two = pattern in PATTERNS && shape !== 'none', rim = pattern === 'bordered';
        const [y, size] = FIT[shape], line = shape === 'none' ? LIGHT : two && !rim ? ink(colour, second) : ink(colour);
        // On two colours the emblem gets an edge, so it reads on both
        const edge = two && !rim ? (line === LIGHT ? DARK : LIGHT) : '';
        const drawn = (stroke, width) => `<g stroke="${stroke}" stroke-width="${width}">${SYMBOLS[symbol]}</g>`;
        const emblem = f.crest ? ''
            : SYMBOLS[symbol] ? `<g transform="translate(24 ${y}) scale(${size})" fill="none" stroke-linecap="round" stroke-linejoin="round">${edge ? drawn(edge, 5) : ''}${drawn(line, 2.2)}</g>`
                : `<text x="24" y="${y + 6 * size}" text-anchor="middle" font-family="Noto Serif, serif" font-weight="600" font-size="${17 * size}" fill="${line}"${edge ? ` stroke="${edge}" stroke-width="3" stroke-linejoin="round" paint-order="stroke"` : ''}>${esc(initials(f.name))}</text>`;
        const w = shape === 'none' ? 100 : 62 * size;
        const id = `crest-cut-${++uid}`;
        const field = two ? `<clipPath id="${id}">${SHAPES[shape]}</clipPath><g clip-path="url(#${id})"><path d="M0 0h48v56H0z" fill="${colour}"/>${rim ? `<g fill="none" stroke="${second}" stroke-width="11">${SHAPES[shape]}</g>` : `<g fill="${second}">${PATTERNS[pattern]}</g>`}</g>` : '';
        const img = f.crest ? `<img ${picture(f.crest)} alt="" style="position:absolute;left:50%;top:${y / 56 * 100}%;width:${w}%;height:${w * 48 / 56}%;transform:translate(-50%,-50%);object-fit:contain">` : '';
        return `<span class="crest" style="position:relative;display:block;width:100%;height:100%" aria-hidden="true"><svg viewBox="0 0 48 56" style="display:block;width:100%;height:100%">${field}<g fill="${two ? 'none' : colour}" stroke="#c9a565" stroke-width="2" stroke-linejoin="round">${SHAPES[shape]}</g>${emblem}</svg>${img}</span>`;
    }

    ATH.crest = { SHAPES: Object.keys(SHAPES), SYMBOLS: Object.keys(SYMBOLS), PATTERNS: Object.keys(PATTERNS), shapeOf, html };
})(typeof window !== 'undefined' ? window : globalThis);
