/* The inside of a book or a scroll: an open tome (tomes.html), its preview in the dashboard, and the
   choices that the folio editor shares (admin_tools/folio-page.js paints them on its own pages).
   Look: styles/book-pages.css. Drawings: scripts/page-art.js, page-plates.js.

   A tome's fields (data/schema.js, cards Pages and Text):
     pagePaper, pageFont, pageSize, pageWear, pageCaps, pageCapColour, pageBorder, pageOrnament,
     pageColumns, pageAlign       empty = what suits its cover design (STYLES)
     pageInitial                  a style of scripts/initials.js for the illuminated drop caps
     titleStyle, titlePublisher, titleDate, titleEpigraph, titlePicture
     endPattern, endpaper (its dye), exlibris, stamps, ribbon
     images                       [{name, src, caption, size, spot}], placed by [image: Name] in the text

   ATH.bookPages:
     open(el, tome, opts)   fills el with the open book, or the unrolled scroll; returns { turn(way), go(to), resize(), ready }
                            opts: text(tome) -> HTML, vault (HTML, title page), close (HTML), url(src) -> promise,
                            keepAt (the page to open at), onpage(n, of), missing (say so where a picture has no name)
     figures(root, tome, url)   the pictures and notes of a text without pages
     styleOf(tome)          its settings, the empty ones filled in
     tile(kind, id, tome)   a small drawing of one choice (the dashboard, the folio editor)
     PAPERS, FONTS, CAPS, BORDERS, ORNAMENTS, ENDPAPERS, DYES, TITLES   the choices: id -> [label, …]

   The text is cut into real pages (pour): each page is filled block by block, and a block that
   runs over is split at the end of a line. A picture with a spot leaves a hole in the text (a float
   under a spacer); meeting one starts its page again, with the hole. */
window.Athenaeum = window.Athenaeum || {};
(function (ATH) {
const Art = ATH.pageArt, Covers = ATH.bookCovers, { rng } = ATH.bookArt.kit;
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const el = (tag, cls, html = '') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
const key = s => String(s || '').trim().toLowerCase();

/* ---------- The choices ---------- */
// label, family, Google Fonts name, size against the Book font
const FONTS = {
    book: ['Book', "'Newsreader', serif", 'Newsreader:ital,wght@0,400;0,600;1,400', 1], scholar: ['Scholar', "'EB Garamond', serif", 'EB+Garamond:ital,wght@0,400;0,600;1,400', 1.05],
    print: ['Old print', "'IM Fell English', serif", 'IM+Fell+English:ital@0;1', 1.05], uncial: ['Uncial', "'Uncial Antiqua', serif", 'Uncial+Antiqua', .9],
    hand: ['Notebook hand', "'Caveat', cursive", 'Caveat:wght@500;700', 1.3], letter: ['Letter hand', "'La Belle Aurore', cursive", 'La+Belle+Aurore', 1.22],
    type: ['Typewriter', "'Special Elite', monospace", 'Special+Elite', .9], carved: ['Inscription', "'Cinzel', serif", 'Cinzel:wght@500;700', .88],
};
const CAPS = { none: ['None'], plain: ['Plain'], uncial: ['Uncial'], illuminated: ['Illuminated'] };
const BORDERS = { none: ['None'], corners: ['Corners'], rule: ['Thin rule'], double: ['Double'], ornate: ['Ornate'] };
const TONES = { red: ['#a8352b', '#e08a7c', 'Reenie+Beanie', "'Reenie Beanie', cursive", 1.32], green: ['#2d6a4a', '#8fc7a4', 'La+Belle+Aurore', "'La Belle Aurore', cursive", 1.06], blue: ['#2b4f8a', '#93b3e0', 'Caveat:wght@500;700', "'Caveat', cursive", 1.12], violet: ['#5b3470', '#c2a0d8', 'Homemade+Apple', "'Homemade Apple', cursive", .78], pencil: ['#5c5a58', '#b5b0a8', 'Reenie+Beanie', "'Reenie Beanie', cursive", 1.32] };
// What suits each cover design; a book without one keeps cream paper and the Book font
const BASIC = { pagePaper: 'cream', pageFont: 'book', pageSize: 'medium', pageCaps: 'plain', pageCapColour: '#9c3b2b', pageBorder: 'none', pageOrnament: 'leaf', pageColumns: 'one', pageAlign: 'left', titleStyle: 'classic', ribbon: '#8e2f26' };
const look = (pagePaper, pageFont, pageCaps, pageBorder, pageOrnament, more) => ({ pagePaper, pageFont, pageCaps, pageBorder, pageOrnament, ...more });
const STYLES = {
    raven: look('cream', 'scholar', 'plain', 'none', 'rule'), bands: look('cream', 'book', 'plain', 'none', 'rule'), runebridge: look('white', 'scholar', 'plain', 'none', 'rule', { pageAlign: 'justify' }),
    athenaeum: look('white', 'scholar', 'none', 'none', 'rule', { pageAlign: 'justify' }), gilt: look('cream', 'print', 'illuminated', 'double', 'vine', { titleStyle: 'ornate' }), novel: look('yellowed', 'book', 'plain', 'none', 'wave'),
    pulp: look('pulp', 'book', 'none', 'none', 'stars'), chapbook: look('yellowed', 'print', 'plain', 'rule', 'stars'), grimoire: look('vellum', 'print', 'illuminated', 'ornate', 'moons', { titleStyle: 'ornate', pageCapColour: '#d9b566', ribbon: '#8a6a2c' }),
    cloth: look('cream', 'scholar', 'plain', 'none', 'vine'), notebook: look('squared', 'hand', 'none', 'none', 'wave', { titleStyle: 'hand', ribbon: '#2f5d8a' }), plain: look('white', 'book', 'none', 'none', 'rule'),
    geometric: look('white', 'book', 'none', 'none', 'rule'), illuminated: look('cream', 'print', 'illuminated', 'ornate', 'vine', { titleStyle: 'ornate' }), clasped: look('yellowed', 'print', 'uncial', 'double', 'moons'),
    field: look('ruled', 'hand', 'none', 'none', 'wave', { titleStyle: 'hand' }), brightend: look('cream', 'book', 'plain', 'none', 'stars'), botanical: look('cream', 'scholar', 'plain', 'rule', 'vine', { pageCapColour: '#2d6a4a' }), cantoris: look('cream', 'scholar', 'plain', 'none', 'rule', { pageAlign: 'justify' }),
};
// A folio (kind Folio) has no cover to take after; a scroll has the letters and the ornament of its text, no pages
const FOLIO = look('parchment', 'print', 'illuminated', 'corners', 'rule'), SCROLL = { pageCaps: 'none' };
function styleOf(t) {
    const own = Object.fromEntries(Object.keys(BASIC).filter(k => t[k]).map(k => [k, t[k]])), s = { ...BASIC, ...(t.kind === 'Folio' ? FOLIO : t.kind === 'Scroll' ? SCROLL : STYLES[Covers.designOf(t)]), ...own };
    if (!Art.PAPERS[s.pagePaper]) s.pagePaper = 'cream';
    if (!FONTS[s.pageFont]) s.pageFont = 'book';
    if (Art.isDark(s.pagePaper) && !t.pageCapColour) s.pageCapColour = '#d9b566';
    return { ...s, wear: t.pageWear || t.coverWear || 'none', dark: Art.isDark(s.pagePaper) };
}
// The inks of a page: writing, second colour, accent
const inks = s => { const [, , ink, second] = Art.PAPERS[s.pagePaper]; return { ink, second, accent: s.dark ? '#c0504a' : '#9c3b2b', line: s.dark ? '#b8924a' : '#8a6a3a' }; };

/* ---------- The pictures of the text ---------- */
const SIZES = { small: .4, medium: .52, wide: 1 };
const bySpot = f => { const [y, x] = (/^(top|middle|bottom|passage)-(left|centre|right)$/.exec(f.dataset.spot) || [, 'passage', 'centre']).slice(1); return { y, x }; };
const sized = src => new Promise(done => { const i = new Image(); i.onload = () => done(i.naturalWidth / i.naturalHeight || 1); i.onerror = () => done(0); i.src = src; });
// Every <figure data-image> gets its picture; one that names none goes, or says so
async function pictures(root, t, url, missing) {
    await Promise.all([...root.querySelectorAll('figure[data-image]')].map(async f => {
        const p = (t.images || []).find(x => key(x.name) === key(f.dataset.image)), src = p?.src && await url(p.src), ratio = src ? await sized(src) : 0;
        if (!ratio && !missing) { f.remove(); return; }
        f.dataset.size = SIZES[p?.size] || p?.size === 'page' ? p.size : 'medium';
        f.dataset.spot = p?.spot || 'middle-right'; f.dataset.ratio = ratio || 1.4;
        f.innerHTML = ratio ? `<img src="${esc(src)}" alt="${esc(p.caption || p.name)}">${p.caption ? `<figcaption>${esc(p.caption)}</figcaption>` : ''}`
            : `<div class="bk-missing">${p ? 'No picture yet' : 'No picture has this name'}:<br>${esc(f.dataset.image)}</div>`;
    }));
    // a picture written as HTML in the text
    await Promise.all([...root.querySelectorAll('img:not(figure[data-image] img)')].map(async i => { const src = await url(i.getAttribute('src')); if (src) { i.src = src; i.style.aspectRatio = await sized(src) || 'auto'; } }));
}
const withImages = t => [Covers.withCircles(t), ...(t.images || []).filter(p => p.name && p.src && !Covers.placed(t, p.name, 'image')).map(p => `[image: ${p.name}]`)].filter(Boolean).join('\n\n');

/* ---------- The notes ---------- */
const PEN = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 14l1-4 8-8 3 3-8 8z" fill="none" stroke="currentColor" stroke-width="1.500" stroke-linejoin="round"/></svg>';
// Footnotes are numbered; a reader's note leaves a mark. Both texts are kept aside
function takeNotes(root) {
    const foot = [], margin = [];
    root.querySelectorAll('.bk-fn').forEach(s => { foot.push(s.innerHTML); const r = el('sup', 'bk-ref', String(foot.length)); r.dataset.fn = foot.length - 1; s.replaceWith(r); });
    root.querySelectorAll('.bk-note').forEach(s => {
        const b = el('button', 'bk-mark', PEN); b.type = 'button'; b.dataset.note = margin.length; b.dataset.tone = s.dataset.tone; b.setAttribute('aria-label', 'A reader’s note');
        margin.push({ html: s.innerHTML, tone: s.dataset.tone }); s.replaceWith('\u2060', b);   // (never alone at the start of a line)
    });
    return { foot, margin };
}
const toneOf = (tone, dark) => { const t = TONES[tone] || TONES.red; return `color:${t[dark ? 1 : 0]};font-family:${t[3].replace(/"/g, "'")};font-size:${t[4]}em`; };
function paintTones(root, dark) { root.querySelectorAll('.bk-under,.bk-mark').forEach(u => { const t = TONES[u.dataset.tone]; if (t || u.matches('.bk-mark')) u.style.setProperty('--tone', (t || TONES.red)[dark ? 1 : 0]); }); }
// A mark opens its note (a phone has no margin for it, nor a scroll)
function bubbles(root, margin, dark) {
    root.addEventListener('click', e => {
        const b = e.target.closest('.bk-mark'), was = root.querySelector('.bk-bubble');
        if (was && !e.target.closest('.bk-bubble')) was.remove();
        if (!b || was?.dataset.note === b.dataset.note) return;
        const n = margin[b.dataset.note], box = el('div', 'bk-bubble', `<div style="${toneOf(n.tone, dark)}">${n.html}</div>`);
        box.dataset.note = b.dataset.note; box.setAttribute('role', 'note');
        const page = b.closest('.bp') || root, P = page.getBoundingClientRect(), r = b.getBoundingClientRect(), low = r.top - P.top > P.height * .6;
        box.style[low ? 'bottom' : 'top'] = `${low ? P.bottom - r.top + 6 : r.bottom - P.top + 6 + (page === root ? root.scrollTop : 0)}px`;
        page.append(box);
    });
}

/* ---------- Cutting the text into pages ---------- */
const centre = r => r.top + r.height / 2;
// Splits a block at the last line that ends above `limit`; returns what is left over, or null when nothing fits
function split(block, limit, lh, force) {
    const items = block.matches('ul,ol') ? [...block.children] : [];
    let node = null, off = 0;
    const over = items.findIndex(li => li.getBoundingClientRect().bottom > limit + 1);
    if (over > 0) { node = block; off = over; }
    else {
        if (!block.matches('p,ul,ol,blockquote')) return null;
        const walk = document.createTreeWalker(block, NodeFilter.SHOW_TEXT), nodes = [];
        while (walk.nextNode()) if (!walk.currentNode.parentElement.closest('.drop-cap,sup,button')) nodes.push(walk.currentNode);
        const ends = []; let total = 0; for (const n of nodes) ends.push(total += n.data.length);
        const range = document.createRange(), at = i => { const k = ends.findIndex(e => i < e); return [nodes[k], i - (k ? ends[k - 1] : 0)]; };
        // the middle of the line character i is on (spaces at a line's end have no box: the next one tells)
        const line = i => { for (; i < total; i++) { const [n, o] = at(i); range.setStart(n, o); range.setEnd(n, o + 1); const r = [...range.getClientRects()].reverse().find(x => x.width > 0); if (r) return centre(r); } return Infinity; };
        const cut = max => { let a = 0, b = total; while (a < b) { const m = (a + b) >> 1; if (line(m) > max) b = m; else a = m + 1; } return a; };
        const max = limit - lh * .35, first = line(0), count = (a, b) => Math.round((b - a) / lh) + 1;
        let i = cut(max);
        if (i <= 0 || i >= total) return null;
        let last = total - 1; while (last > i && line(last) === Infinity) last--;
        const before = i => count(first, line(Math.max(0, i - 1 - (/\s/.test(at(i - 1)[0].data[at(i - 1)[1]]) ? 1 : 0))));
        // no line alone at the bottom of a page, nor at the top of the next
        if (!force && before(i) < 2) return null;
        if (count(line(i), line(last)) < 2 && before(i) > 2) i = cut(line(i) - lh * 1.4);
        if (i <= 0) return null;
        [node, off] = at(i);
        const [n, o] = at(i - 1), word = /[\p{L}\u00AD]/u;
        const inWord = word.test(n.data[o]) && word.test(node.data[off] || '');
        block.dataset.hyphen = inWord ? 1 : '';
    }
    const range = document.createRange(), rest = block.cloneNode(false);
    range.setStart(node, off); range.setEnd(block, block.childNodes.length);
    rest.append(range.extractContents());
    if (block.dataset.hyphen) { let e = block; while (e.lastChild && e.lastChild.nodeType === 1 && e.lastChild.textContent) e = e.lastChild; e.append('-'); }
    delete block.dataset.hyphen; delete rest.dataset.hyphen;
    rest.classList.remove('has-drop-cap', 'is-next'); rest.classList.add('is-cont'); if (over <= 0) block.classList.add('is-cut');
    if (items.length && over <= 0) rest.firstElementChild?.classList.add('is-cont');
    if (block.matches('ol')) rest.start = (block.start || 1) + block.children.length - (over > 0 ? 0 : 1);
    return rest;
}

/* geo: { cols, colW, gap, H, lh, k (the text's scale), host }. Returns the pages:
   [{ cols: [element], pins, foot: [n], whole (a figure that fills it), from (blocks used before it) }] */
function pour(blocks, geo, foot) {
    const { cols: n, colW, gap, lh, host } = geo, pages = [], seen = new Set(), textW = n * colW + (n - 1) * gap;
    const full = f => f.matches('.book-circle--full') || f.dataset.size === 'page';
    let rest = blocks.map((node, i) => ({ node, i })), carry = [], wholes = [];

    // The hole of a picture: which columns, how wide, how tall
    function pinOf(f, H) {
        const { y, x } = bySpot(f), circle = f.matches('.book-circle'), size = circle ? 'small' : f.dataset.size, ratio = circle ? 1 : +f.dataset.ratio;
        const share = n > 1 && size !== 'wide' ? 1 : circle ? .46 : SIZES[size], across = n > 1 && size === 'wide' ? textW : colW;
        const w = Math.min(across * share, H * (size === 'wide' ? .6 : .62) * ratio), fig = f.cloneNode(true);
        fig.classList.add('is-placed'); fig.style.width = `${w}px`; host.append(fig);
        const h = Math.min(H, Math.ceil((fig.offsetHeight + lh * .5) / lh) * lh); fig.remove();
        const side = size === 'wide' || n > 1 || x === 'centre' ? 'full' : x;
        const col = n < 2 ? 0 : size === 'wide' || (x === 'centre' && y !== 'passage') ? -1 : y === 'passage' ? null : x === 'left' ? 0 : 1;
        return { fig, w, h, side, col, at: y, x, hole: side === 'full' ? colW : w + lh * .75 };
    }
    // Finds a free height near the one asked for; false when the page has no room left
    function pin(p, pins, H, col, y) {
        if (p.col === null) p.col = col;
        const want = Math.max(0, Math.min(H - p.h, p.at === 'top' ? 0 : p.at === 'bottom' ? H - p.h : p.at === 'middle' ? Math.round((H - p.h) / 2 / lh) * lh : Math.ceil(y / lh - .1) * lh));
        const inWay = pins.filter(q => q.col === p.col || q.col < 0 || p.col < 0), free = y => y >= -.5 && y + p.h <= H + .5 && inWay.every(q => y + p.h <= q.y + .5 || y >= q.y + q.h - .5);
        if (inWay.reduce((s, q) => s + q.h, p.h) > H * .8 && inWay.length) return false;
        for (let d = 0; d <= H; d += lh) for (const y of [want + d, want - d]) if (free(y)) { p.y = y; pins.push(p); return true; }
        return false;
    }
    // The floats that keep the text out of the holes of a column; base = where they start from
    function holes(pins, base, prev = { left: 0, right: 0, top: 0 }) {
        const f = document.createDocumentFragment(), make = (side, clear, w, h) => { const s = el('span', 'bk-hole'); s.style.cssText = `float:${side};clear:${clear};width:${w}px;height:${h}px`; f.append(s); };
        for (const p of pins) {
            const both = p.side === 'full', side = both ? 'left' : p.side, clear = both ? 'both' : side, start = Math.max(base, prev.top, both ? Math.max(prev.left, prev.right) : prev[side]);
            if (p.y - start > .5) make(side, clear, 0, p.y - start);
            make(side, clear, p.hole, p.h);
            prev[side] = p.y + p.h; if (both) prev.right = prev.left; prev.top = p.y;
        }
        return f;
    }
    function fill(items, pins, H) {
        const out = [], queue = items.filter(q => !seen.has(q.node)); let meets = null;
        const chapter = q => q && q.node.matches('h2');
        columns: for (let c = 0; c < n; c++) {
            const col = el('div', 'bp__col'); col.style.width = `${colW}px`; col.style.height = `${H}px`; host.append(col); out.push(col);
            const top = col.getBoundingClientRect().top, limit = top + H;
            const mine = pins.filter(p => p.col === c || p.col < 0).sort((a, b) => a.y - b.y);
            // A drop cap comes before the holes below it: a float never sits higher than an earlier one
            const cap = queue.slice(0, 2).find(q => q.node.matches('.has-drop-cap')), later = cap ? mine.filter(p => p.y >= lh * ((cap === queue[0] ? 0 : 4) + (p.side === 'right' ? 1 : 3))) : [], early = mine.filter(p => !later.includes(p));
            const prev = { left: 0, right: 0, top: 0 }; let waiting = later.length > 0;
            col.append(holes(early, 0, prev));
            const placed = [];
            while (queue.length) {
                const q = queue[0], f = q.node;
                if (chapter(q) && (placed.length || out.length > 1)) break columns;
                const last = placed.length ? col.lastElementChild.getBoundingClientRect().bottom - top : 0;
                if (f.matches('figure') && (full(f) || f.matches('[data-image],.book-circle--small'))) { meets = { f, col: c, y: last }; break columns; }
                const b = f.cloneNode(true); col.append(b);
                if (waiting && f.matches('.has-drop-cap')) { waiting = false; b.querySelector('.drop-cap').after(holes(later, b.getBoundingClientRect().top - top, prev)); }
                // What isn't running text ends on a line of the page: facing pages keep their lines level
                if (!f.matches('p')) { const r = b.getBoundingClientRect(), m = parseFloat(getComputedStyle(b).marginBottom) || 0, end = r.bottom + m - top, up = Math.ceil(end / lh - .05) * lh - end; if (up > .5) b.style.marginBottom = `${m + up}px`; }
                if (b.getBoundingClientRect().bottom <= limit + 1) { queue.shift(); placed.push(q); continue; }
                const alone = !placed.length, tail = split(b, limit, lh, alone);
                if (tail) { queue[0] = { node: tail, i: q.i + .5 }; placed.push(q); break; }
                if (alone && !mine.length) { queue.shift(); placed.push(q); break; }   // taller than a page: cut off there
                b.remove();
                // a heading stays with what it announces
                while (placed.length > 1 && placed[placed.length - 1].node.matches('h3,h4')) { queue.unshift(placed.pop()); col.lastElementChild.remove(); }
                break;
            }
        }
        return { cols: out, rest: queue, meets };
    }
    const footnotes = cols => cols.flatMap(c => [...c.querySelectorAll('.bk-ref')].map(s => +s.dataset.fn));
    const footBox = list => { const b = el('div', 'bp__foot', list.map(i => `<p><sup>${i + 1}</sup> ${foot[i]}</p>`).join('')); b.style.width = `${textW}px`; return b; };

    while (rest.length || carry.length || wholes.length) {
        if (wholes.length) { pages.push({ whole: wholes.shift(), cols: [], pins: [], foot: null, from: rest[0]?.i ?? Infinity }); continue; }
        if (pages.length > 1500) break;   // (never: a guard against a text that cannot be laid out)
        const figs = carry, from = rest[0]?.i ?? Infinity; carry = [];
        let H = geo.H, asked = figs.map(f => ({ f, col: 0, y: 0 })), got, pins;
        for (let tries = 0; ; tries++) {
            pins = []; const kept = [];
            for (const a of asked) { if (pin(pinOf(a.f, H), pins, H, a.col, a.y)) kept.push(a); else carry.push(a.f); }
            asked = kept;
            got?.cols.forEach(c => c.remove());
            got = fill(rest, pins, H);
            if (got.meets) {
                const { f } = got.meets; seen.add(f);
                if (full(f)) wholes.push(f); else asked.push(got.meets);
                if (tries < 400) continue;
            }
            const list = footnotes(got.cols);
            if (list.length && tries < 400) {
                const box = footBox(list); host.append(box); const need = Math.ceil((box.offsetHeight + lh * .4) / lh) * lh; box.remove();
                if (need > geo.H - H && geo.H - need > lh * 4) { H = geo.H - need; continue; }
            }
            break;
        }
        got.cols.forEach(c => c.remove());
        const list = footnotes(got.cols), empty = !pins.length && got.cols.every(c => !c.querySelector(':scope > :not(.bk-hole)'));
        if (!empty) pages.push({ cols: got.cols, pins, foot: list.length ? footBox(list) : null, from });
        else if (got.rest.length === rest.length && !wholes.length && !carry.length) got.rest.shift();
        rest = got.rest.filter(q => !seen.has(q.node));
    }
    return pages;
}

/* ---------- The open book ---------- */
const CSS_FONTS = new Map();
const font = name => { if (!CSS_FONTS.has(name)) CSS_FONTS.set(name, Covers.fonts(name)); return CSS_FONTS.get(name); };
function fontsFor(t, s, html) {
    const names = new Set([FONTS[s.pageFont][2], 'Cinzel:wght@500;700']);
    if (s.pageCaps === 'uncial' || s.pageCaps === 'illuminated') names.add(FONTS.uncial[2]);
    if (/bk-note/.test(html)) { names.add('Reenie+Beanie'); for (const [k, x] of Object.entries(TONES)) if (html.includes(`data-tone="${k}"`)) names.add(x[2]); }
    if (t.exlibris) { names.add((FONTS[t.exlibris.hand] || FONTS.letter)[2]); names.add(FONTS.print[2]); }
    if (TITLES[s.titleStyle]?.[1]) names.add(TITLES[s.titleStyle][1]);
    if (s.titleStyle === 'hand') names.add((HANDS.includes(s.pageFont) ? FONTS[s.pageFont] : FONTS.hand)[2]);
    return Promise.all([...names].map(font));
}
const HANDS = ['hand', 'letter'];
const HEX = /^#[0-9a-f]{6}$/i;

// Title pages: id -> label, the fonts it needs
const TITLES = {
    classic: ['Classic'], ornate: ['Ornate'], portico: ['Portico', 'IM+Fell+English:ital@0;1'], cartouche: ['Cartouche'], incunable: ['Incunable', 'UnifrakturCook:wght@700'], broadside: ['Broadside', 'Playfair+Display+SC:wght@700;900'],
    celestial: ['Celestial', 'IM+Fell+English+SC'], modern: ['Modern'], typescript: ['Typescript', 'Special+Elite'], hand: ['By hand'], none: ['None'],
};
// The largest size at which a title keeps to `lines` lines of `room` px (wide: a letter's mean width)
function fitted(name, room, max, lines, wide = .66) {
    const words = String(name || '').split(/\s+/);
    for (let size = max; size > 14; size--) {
        let n = 1, at = 0;
        for (const w of words) { const l = w.length * size * wide; if (l > room) { n = 99; break; } if (at && at + l + size * .3 > room) { n++; at = 0; } at += l + size * .3; }
        if (n <= lines) return size;
    }
    return 14;
}
// A poster's title: each great word as wide as the page lets it be, the little ones between two of them. A long title fills whole lines
function poster(name, room, high) {
    const little = /^(the|of|and|an?|in|on|to|or|for|by|with|from|at|as|its?|de|la|le|les|du|des|et|un|une)$/i;
    let lines = [];
    for (const most of [9, 16, 22, 30]) {
        lines = [];
        for (const w of name.split(/\s+/)) { const small = most === 9 && little.test(w), last = lines[lines.length - 1]; if (last && last.small === small && last.text.length + w.length < most) last.text += ` ${w}`; else lines.push({ small, text: w }); }
        if (lines.length < 7) break;
    }
    const size = l => (l.small ? 20 : Math.min(room * .22, room / (l.text.length * .74))), k = Math.min(1, high / lines.reduce((sum, l) => sum + size(l) * 1.12, 0));
    return lines.map(l => `<span class="${l.small ? 'is-little' : ''}" style="font-size:${Math.round(size(l) * k)}px">${esc(l.text)}</span>`).join(' ');
}
function titlePage(t, s, vault, picture, w, h) {
    const c = inks(s), style = TITLES[s.titleStyle] ? s.titleStyle : 'classic', hand = style === 'hand', small = w < 420, name = String(t.name || ''), paper = Art.PAPERS[s.pagePaper][1];
    const colours = { line: c.line, accent: c.accent, paper }, orn = Art.ornament(s.pageOrnament === 'leaf' ? 'vine' : s.pageOrnament, c.line, c.accent), rule = Art.titleRule(c.line, c.accent);
    const press = [t.titlePublisher, t.titleDate].filter(Boolean).map(esc).join(' · '), room = w - (small ? 70 : 120), author = esc(t.author || 'An unknown hand');
    const p = (cls, html) => (html ? `<p class="open-book__${cls}">${html}</p>` : ''), h2 = (size, html = esc(name)) => `<h2 id="tome-modal-title"${size ? ` style="font-size:${size}px"` : ''}>${html}</h2>`;
    const img = picture ? `<img src="${esc(picture)}" alt="">` : '', kind = p('kind', esc(t.category || t.kind)), by = p('author', author), epigraph = p('epigraph', esc(t.titleEpigraph || '').replace(/\n/g, '<br>')), foot = p('press', press), end = vault || '';
    const field = (label, v) => (v ? `<div><dt>${label}</dt><dd>${v}</dd></div>` : '');
    const inside = {
        portico: () => `${kind}${h2(fitted(name, w - (small ? 150 : 200), small ? 26 : 34, 5, .52))}${by}${img || orn}${epigraph}${end}${foot}`,
        cartouche: () => `<div class="title-frame">${['', 'scale(-1, 1)', 'scale(1, -1)', 'scale(-1, -1)'].map(k => `<svg aria-hidden="true" viewBox="0 0 60 60" style="transform:${k || 'none'}"><g fill="none" stroke="${c.line}" stroke-linecap="round"><path d="M60 8H38C30 8 27 14 30 19s11 4 11-2-8-6-9-1M8 60V38c0-8 6-11 11-8s4 11-2 11-6-8-1-9M30 19C28 27 27 28 19 30" stroke-width="2"/><path d="M60 12H46M12 60V46" stroke-width="2"/><path d="M18 18C12 18 6 13 5 5c8 1 13 7 13 13z" fill="${c.accent}"/></g></svg>`).join('')}${kind}${h2(fitted(name, w - (small ? 130 : 210), small ? 26 : 34, 5))}${by}</div>${img || orn}${epigraph}${end}${foot}`,
        incunable: () => `${kind}${h2(fitted(name, room, small ? 38 : 54, 4, .5), esc(name).replace(/^./, x => `<b>${x}</b>`))}${by}${img || Art.device(esc((/\p{L}/u.exec(t.author || name) || ['A'])[0].toUpperCase()), c.line, c.accent)}${epigraph}${end}${foot}`,
        broadside: () => `${kind}${rule}${h2(0, poster(name, room + 10, h * (t.titleEpigraph || picture ? .34 : .46)))}${rule}${by}${img}${epigraph}${end}${foot}`,
        celestial: () => { const { r, y } = Art.wheel(w, h), low = small && author.length > 24; return `<div class="title-wheel" style="top:${y - r}px;height:${2 * r}px;--r:${r}px">${img}${kind}${h2(fitted(name, r * 1.25, small ? 24 : 32, 5, .6))}${low ? '' : by}</div><div class="title-under" style="top:${Math.min(h - 96, y + r + 58)}px">${low ? by : ''}${epigraph}${foot}${end}</div>`; },
        modern: () => `${by}${h2(fitted(name, room, small ? 42 : 58, 6, .52))}${kind}${img}${epigraph}${end}${foot}`,
        typescript: () => `${h2(fitted(name, room - 20, small ? 22 : 27, 6, .62))}<dl>${field('Subject', esc(t.category || t.kind))}${field('Author', author)}${field('Issued by', esc(t.titlePublisher))}${field('Date', esc(t.titleDate))}</dl>${img}${epigraph}${end}`,
    }[style] || (() => `${kind}${h2(name.length > 45 && fitted(name, room, small ? 25 : 31, 5))}${by}${img || (hand ? '' : orn)}${epigraph}${foot}${end}`);
    return `${Art.plate(style, w, h, colours)}<section class="open-book__title open-book__title--${style}${foot ? ' has-press' : ''}" style="--line:${c.line}${hand ? `;font-family:${esc((HANDS.includes(s.pageFont) ? FONTS[s.pageFont] : FONTS.hand)[1])}` : ''}">${inside()}</section>`;
}
// A tome's endpaper: its pattern and its dye. ('plain' was once among the dyes; a plain one without a dye is of the pages' paper)
const endOf = t => { const plain = t.endpaper === 'plain', pattern = Art.ENDPAPERS[t.endPattern] ? t.endPattern : plain ? 'plain' : 'comb'; return { pattern, dye: pattern === 'plain' && !Art.DYES[t.endpaper] ? '' : Art.dyeOf(t.endpaper, t.id) }; };
const hasEnd = t => !!(t.exlibris || t.endpaper || t.endPattern);
function endpaper(t, w, h, picture) {
    const x = t.exlibris, paper = HEX.test(x?.paper) ? x.paper : '#efe5cb', ink = HEX.test(x?.ink) ? x.ink : '#33261a', { pattern, dye } = endOf(t);
    const back = pattern === 'plain' && !dye ? '' : `background:${['comb', 'stone', 'peacock', 'paste', 'silk'].includes(pattern) ? '' : 'var(--tile) 0 0/300px, '}${Art.endpaper(pattern, dye, Math.round(w * .8), Math.round(h * .8), t.id || 'book')};background-blend-mode:multiply,normal`;
    let art = '';
    if (x) art = picture ? `<img src="${esc(picture)}" alt="">` : x.sigil ? '<span class="bk-exl__sigil"></span>' : Covers.emblem(Covers.EMBLEMS.includes(x.emblem) ? x.emblem : 'book', ink);
    return `<div class="bp__marble" style="${esc(back)}"></div>${x ? `<div class="bk-exl" style="background-color:${paper};color:${ink}">${Art.border('double', 208, 278, ink, ink).replace('bp__border', 'bk-exl__border')}
        <b>${esc(x.heading || 'Ex Libris')}</b><div class="bk-exl__art">${art}</div><div><i style="font-family:${(FONTS[x.hand] || FONTS.letter)[1]}">${esc(x.owner)}</i>${x.motto ? `<p>${esc(x.motto)}</p>` : ''}</div></div>` : ''}`;
}

// The first letter of a text, dressed: plain, uncial, or an illuminated initial
const INITIAL = ['#253a6b', '#8e2f3a', '#d9b566', '#140f1a'];
function dressCaps(box, tome, s) {
    box.querySelectorAll('.drop-cap').forEach(d => {
        const p = d.closest('p');
        if (s.pageCaps === 'none') { d.replaceWith(d.textContent); p.classList.remove('has-drop-cap'); p.normalize(); return; }
        const letter = d.textContent;
        d.classList.add(`drop-cap--${s.pageCaps}`);
        if (s.pageCaps === 'illuminated') { d.innerHTML = Art.initial(esc(letter), INITIAL, 'Uncial Antiqua'); p.classList.add('has-initial'); const l = tome.pageInitial && ATH.initials.letterOf(letter); if (l) d.dataset.initial = l; }
    });
}
// The initials of Initialis (scripts/initials.js), in place of the built-in one, which stays if they can't be drawn
function drawInitials(box, tome, lh, page) {
    box.querySelectorAll('[data-initial]').forEach(async d => {
        const picture = await ATH.initials.draw(tome.pageInitial, d.dataset.initial, Math.ceil(3.7 * lh / 32) * 64, page).catch(() => '');
        if (picture) d.innerHTML = `<img class="bk-ini" src="${picture}" alt="${esc(d.dataset.initial)}">`;
        delete d.dataset.initial;
    });
}

/* ---------- An unrolled scroll: one long sheet between its rollers, in the colours of its cover ---------- */
const still = { turn() { }, go() { }, resize() { } };
function openScroll(root, tome, { text, vault = '', close = '', url = async s => s, onpage = () => { }, missing = false } = {}) {
    const s = styleOf(tome), F = FONTS[s.pageFont], html = text(tome), k = { small: .88, large: 1.16 }[s.pageSize] || 1;
    root.className = 'open-scroll'; root.style.cssText = ''; root.innerHTML = '';
    const ready = (async () => {
        await Promise.race([Promise.all([Covers.prepare([tome]), fontsFor(tome, s, html)]), new Promise(r => setTimeout(r, 4000))]);
        const look = Covers.reader(tome), hue = e => `#${getComputedStyle(e).color.match(/[\d.]+/g).slice(0, 3).map(v => Math.round(+v).toString(16).padStart(2, '0')).join('')}`;
        root.innerHTML = `${look.roller}
            <div class="open-scroll__sheet">${close}
                <div class="open-scroll__text custom-scrollbar${s.pageAlign === 'justify' ? ' is-justified' : ''}" tabindex="0">
                    <div class="open-scroll__emblem">${look.emblem}</div>
                    <h2 id="tome-modal-title" style="${esc(look.titleStyle)}">${esc(tome.name)}</h2>
                    <p class="open-scroll__author">${esc(tome.author || 'An unknown hand')}</p>
                    ${html}
                    ${vault}
                </div>
            </div>${look.roller}`;
        const style = { ...look.style, '--text': F[1], '--cap': HEX.test(tome.pageCapColour) ? tome.pageCapColour : look.style['--second'], '--k': k * F[3] };
        for (const [name, v] of Object.entries(style)) root.style.setProperty(name, v);
        root.classList.toggle('is-light', look.light);
        // on coloured paper a circle takes the inks of the writing: its own might not show
        const box = root.querySelector('.open-scroll__text'), ink = hue(box), second = hue(root.querySelector('.open-scroll__author')), bright = Art.isLight(ink);
        dressCaps(box, tome, s);
        if (tome.pageOrnament) box.querySelectorAll('hr').forEach(h => h.replaceWith(el('div', 'bk-hr', Art.ornament(s.pageOrnament, look.style['--gold'], look.style['--second']))));
        await figures(box, tome, url, bright);
        Covers.circles(root, tome, { missing, ...(look.light ? {} : { dark: bright, inks: { primary: ink, gilt: second, ink } }) });
        drawInitials(box, tome, 32, { dark: !look.light, paper: look.style['--sheet'] });
        root.classList.add('is-ready'); onpage(0, 1);
    })();
    return { ...still, ready };
}

function open(root, tome, opts = {}) { return (tome.kind === 'Scroll' ? openScroll : openBook)(root, tome, opts); }
function openBook(root, tome, { text, vault = '', close = '', url = async s => s, keepAt = 0, onpage = () => { }, missing = false } = {}) {
    const s = styleOf(tome), c = inks(s), F = FONTS[s.pageFont], html = text(tome);
    root.className = `open-book${s.dark ? ' is-dark' : ''}`;
    root.style.cssText = `--tile:url(${ATH.bookArt.sheet('paper')});--paper:${Art.PAPERS[s.pagePaper][1]};--ink:${c.ink};--second:${c.second};--accent:${c.accent};--cap:${HEX.test(s.pageCapColour) ? s.pageCapColour : '#9c3b2b'};--ribbon:${HEX.test(s.ribbon) ? s.ribbon : '#8e2f26'};--text:${F[1]}`;
    Covers.board(tome, url).then(b => b && root.style.setProperty('--board', b));
    root.innerHTML = `<div class="open-book__block"><div class="open-book__window"><div class="open-book__pages"></div></div>
            <span class="open-book__gutter"></span><span class="open-book__leaf"></span>
            <button class="open-book__turn open-book__turn--back" aria-label="Previous page"><span class="material-symbols-outlined">chevron_left</span></button>
            <button class="open-book__turn open-book__turn--contents" aria-label="Contents" title="Contents" hidden><span class="material-symbols-outlined">toc</span></button>
            <button class="open-book__turn open-book__turn--on" aria-label="Next page"><span class="material-symbols-outlined">chevron_right</span></button>
        </div>${close}`;
    const $ = q => root.querySelector(q), block = $('.open-book__block'), strip = $('.open-book__pages'), frame = $('.open-book__window'), leaf = $('.open-book__leaf'), toContents = $('.open-book__turn--contents');
    let at = 0, busy = false, one = false, source = null, notes = null, art = {}, done = '', froms = [];

    // The text once and for all: pictures, notes, initials, headings
    async function prepare() {
        const box = el('div', '', html);
        await pictures(box, tome, url, missing);
        [art.title, art.exlibris] = await Promise.all([tome.titlePicture, tome.exlibris?.picture].map(async p => { const src = p && await url(p); return src && await sized(src) ? src : ''; }));
        Covers.circles(box, tome, { missing });   // (their frames, for the measures; drawn once in place)
        box.querySelectorAll('.book-circle--small').forEach(f => { f.dataset.spot = 'passage-right'; });
        notes = takeNotes(box); paintTones(box, s.dark);
        box.querySelectorAll('hr').forEach(h => { h.replaceWith(el('div', 'bk-hr', Art.ornament(s.pageOrnament, c.line, c.accent))); });
        [...box.childNodes].forEach(n => { if (n.nodeType === 3) { if (n.data.trim()) { const p = el('p', ''); n.replaceWith(p); p.append(n); } else n.remove(); } else if (n.nodeType !== 1) n.remove(); });
        // Each chapter has its drop cap, like the opening of the book
        const heads = [...box.children].filter(e => e.matches('h2,h3')), list = heads.filter(h => h.matches('h2'));
        list.forEach(h => {
            let p = h.nextElementSibling; if (p?.matches('h4')) p = p.nextElementSibling;   // (after the name of the chapter's author)
            if (!p || !p.matches('p') || p.querySelector('.drop-cap')) return;
            const first = document.createTreeWalker(p, NodeFilter.SHOW_TEXT).nextNode();
            if (!first || !/^\p{L}/u.test(first.data)) return;
            const rest = first.splitText(1), cap = el('span', 'drop-cap'); cap.textContent = first.data; first.remove(); rest.before(cap); p.classList.add('has-drop-cap');
        });
        dressCaps(box, tome, s);
        box.querySelectorAll('p').forEach(p => { let b = p.previousElementSibling; while (b?.matches('[data-image],.book-circle--small,.book-circle--full')) b = b.previousElementSibling; p.classList.toggle('is-next', !!b?.matches('p') && !p.matches('.has-drop-cap')); });
        heads.forEach((h, i) => { h.id = `tome-part-${i}`; });
        const contents = list.length < 2 ? [] : [el('h2', 'bk-contents', 'Contents'), el('ol', 'open-book__contents', heads.map(h => `<li class="is-${h.matches('h2') ? 'chapter' : 'section'}"><a href="#${h.id}"><span>${esc(h.textContent)}</span><i></i><b>000</b></a></li>`).join(''))];
        return { blocks: [...box.children], contents, heads: heads.map(h => [h.id, h.matches('h2'), h.textContent]) };
    }

    function layout() {
        const bw = block.clientWidth, h = block.clientHeight; if (!source || !bw || !h) return;
        const sign = `${bw}x${h}`; if (sign === done) return; done = sign;
        one = bw < 620; root.classList.toggle('is-single', one);
        const R = parseFloat(getComputedStyle(document.documentElement).fontSize), w = one ? bw : bw / 2, k = { small: .88, large: 1.16 }[s.pageSize] || 1, n = s.pageColumns === 'two' && !one ? 2 : 1;
        const border = BORDERS[s.pageBorder] ? s.pageBorder : 'none', ornate = border === 'ornate', wide = notes.margin.length > 0 && !one;
        root.classList.toggle('has-margin', wide);
        const size = Math.round((one ? 1.125 : n > 1 ? 1.08 : 1.1875) * k * F[3] * R * 10) / 10, lh = Math.round((one ? 1.8 : n > 1 ? 1.6 : 1.9) * k * R);
        const pad = border === 'none' ? { t: 3.25, b: 4, s: one ? 1.5 : n > 1 ? 2.6 : 3.25 } : { t: ornate ? one ? 5.3 : 5.2 : 3.6, b: ornate ? one ? 7 : 6.6 : 5.3, s: one ? ornate ? 2.2 : 2 : ornate ? 4.9 : 3.9 };
        const inner = pad.s * R, outer = wide ? Math.max(pad.s, 7.7) * R : inner, top = Math.round(pad.t * R), gap = 1.5 * R, textW = Math.floor(w - inner - outer), colW = n > 1 ? (textW - gap) / 2 : textW, H = Math.floor((h - top - pad.b * R) / lh) * lh;
        const vars = `--w:${w}px;--h:${h}px;--size:${size}px;--lh:${lh}px`;
        const host = el('div', `${root.className} bk-host`); host.style.cssText = `${root.style.cssText};${vars};width:${textW}px`; document.body.append(host);
        const inside = el('div', 'bp__text'); inside.classList.toggle('is-justified', s.pageAlign === 'justify'); host.append(inside);
        const geo = { cols: n, colW, gap, H, lh, host: inside }, sheets = [];
        sheets.push(...pour(source.contents, { ...geo, cols: 1, colW: textW }, []), ...pour(source.blocks, geo, notes.foot));
        host.remove();

        strip.replaceChildren(); strip.style.cssText = vars;
        const ruled = Art.PAPERS[s.pagePaper][4], drawBorder = Art.border(border, Math.round(w - (one ? 1.6 : 3.75) * R), Math.round(h - (one ? 4.6 : 5.1) * R), c.line, c.accent);
        const add = (cls, from) => { const p = el('section', `bp ${cls}`), i = strip.children.length; p.dataset.side = one || i % 2 ? 'right' : 'left'; p.dataset.from = from; strip.append(p); return p; };
        const lead = hasEnd(tome);
        if (lead) add('bp--end', -2).innerHTML = endpaper(tome, w, h, art.exlibris);
        if (s.titleStyle === 'none') root.insertAdjacentHTML('beforeend', $('#tome-modal-title') ? '' : `<h2 id="tome-modal-title" class="bk-hidden">${esc(tome.name)}</h2>`);
        else { const p = add('bp--title', -1); p.innerHTML = `${s.titleStyle === 'ornate' && border === 'none' ? Art.border('ornate', Math.round(w - (one ? 1.6 : 3.75) * R), Math.round(h - (one ? 4.6 : 5.1) * R), c.line, c.accent) : Art.plate(s.titleStyle, w, h, {}) ? '' : drawBorder}${titlePage(tome, s, vault, art.title, w, h)}`; }
        for (const sheet of sheets) {
            const p = add('bp--text', sheet.from), left = p.dataset.side === 'left', x = left ? outer : inner;
            if (ruled) p.style.setProperty('--rulings', Art.rulings(ruled, lh, top % lh - Math.round(lh * .2)));
            p.classList.toggle('has-rulings', !!ruled);
            p.innerHTML = drawBorder;
            const box = el('div', `bp__text${s.pageAlign === 'justify' ? ' is-justified' : ''}`); box.style.cssText = `left:${x}px;top:${top}px;width:${textW}px;height:${H}px`; p.append(box);
            if (sheet.whole) { const f = sheet.whole.cloneNode(true); f.classList.add('is-whole'); box.append(f); continue; }
            sheet.cols.forEach((col, i) => { col.style.left = `${i * (colW + gap)}px`; box.append(col); });
            if (sheet.cols.length > 1 && sheet.cols[1].querySelector(':scope > :not(.bk-hole)')) {   // a thin line between the columns, around the bands
                const bands = sheet.pins.filter(q => q.col < 0).sort((a, b) => a.y - b.y), end = parseFloat(sheet.cols[0].style.height); let y = 0;
                for (const q of [...bands, { y: end, h: 0 }]) { if (q.y - y > lh) box.insertAdjacentHTML('beforeend', `<span class="bp__rule" style="top:${y + lh * .2}px;height:${q.y - y - lh * .4}px"></span>`); y = q.y + q.h; }
            }
            for (const q of sheet.pins) {
                const from = q.col > 0 ? colW + gap : 0, room = q.col < 0 ? textW : colW;
                q.fig.style.left = `${from + (q.side === 'full' ? (room - q.w) / 2 : q.side === 'left' ? 0 : room - q.w)}px`;
                q.fig.style.top = `${q.y + (q.at === 'bottom' ? lh * .4 : lh * .22)}px`; box.append(q.fig);
            }
            if (sheet.foot) box.append(sheet.foot);
        }
        if (!sheets.length && s.titleStyle === 'none') add('bp--text', 0);
        const all = [...strip.children], first = lead ? 1 : 0;
        if (vault && s.titleStyle === 'none') all[all.length - 1].insertAdjacentHTML('beforeend', `<p class="bk-vault" style="bottom:${pad.b - 1.6}rem">${vault}</p>`);
        // Page numbers and running heads: the book on the left, the chapter on the right
        let chapter = '';
        all.forEach((p, i) => {
            if (!p.matches('.bp--text')) return;
            const starts = [...p.querySelectorAll('h2[id^="tome-part"]')].map(h => h.textContent);
            const say = starts.length || p.querySelector('.bk-contents') ? '' : one || p.dataset.side === 'right' ? chapter : chapter && tome.name;
            if (say && border === 'none') p.insertAdjacentHTML('beforeend', `<span class="open-book__head">${esc(say)}</span>`);
            if (starts.length) chapter = starts[starts.length - 1];
            p.insertAdjacentHTML('beforeend', `<span class="open-book__folio">${i + 1 - first}</span>`);
        });
        strip.querySelectorAll('.open-book__contents a').forEach(a => { const h = strip.querySelector(`[id="${a.hash.slice(1)}"]`); a.querySelector('b').textContent = h ? all.indexOf(h.closest('.bp')) + 1 - first : ''; });
        // An odd number of pages leaves the last one blank
        if (!one && all.length % 2) add('bp--blank', Infinity);

        if (wide) marginNotes(outer, lh, R);
        stampPages(all);
        drawInitials(strip, tome, lh, { dark: s.dark, paper: Art.PAPERS[s.pagePaper][1] });
        damage(w, h);
        Covers.circles(strip, tome, { dark: s.dark, missing });
        if (tome.exlibris?.sigil && $('.bk-exl__sigil')) Covers.inkSigil($('.bk-exl__sigil'), tome.exlibris.sigil, HEX.test(tome.exlibris.ink) ? tome.exlibris.ink : '#33261a');
        froms = [...strip.children].map(p => +p.dataset.from);
    }
    // Readers' notes, each beside its line, below the one before it
    function marginNotes(outer, lh, R) {
        strip.querySelectorAll('.bp--text').forEach(p => {
            const P = p.getBoundingClientRect(), scale = P.height / p.offsetHeight || 1, r = rng(`${tome.id}${p.dataset.from}`); let low = 0; const boxes = [];
            p.querySelectorAll('.bk-mark').forEach(m => {
                const note = notes.margin[m.dataset.note], y = (m.getBoundingClientRect().top - P.top) / scale, box = el('div', 'bk-margin', `<div style="${toneOf(note.tone, s.dark)}">${note.html}</div>`);
                box.style.cssText = `${p.dataset.side}:${.75 * R}px;width:${outer - 1.5 * R}px;transform:rotate(${((r() - .5) * 7).toFixed(1)}deg)`;
                p.append(box); box.y = Math.max(low, y - lh * .5); low = box.y + box.offsetHeight + 8; boxes.push(box); m.replaceWith(el('i', 'bk-anchor'));
            });
            const over = Math.max(0, low - p.offsetHeight + 2 * R); boxes.forEach(b => { b.style.top = `${Math.max(R, b.y - over)}px`; });
        });
    }
    function stampPages(all) {
        const count = new Map(), texts = all.filter(p => p.matches('.bp--text'));
        (tome.stamps || []).filter(x => x && (x.top || x.bottom || x.line1 || x.line2)).forEach((x, i) => {
            const p = (x.place === 'last' ? texts[texts.length - 1] : x.place === 'first' ? texts[0] : null) || strip.querySelector('.bp--title') || all[all.length - 1]; if (!p) return;
            const n = count.get(p) || 0, r = rng(`${tome.id}stamp${i}`); count.set(p, n + 1);
            const d = el('div', 'bk-stamped', Art.stamp(x)); d.style.cssText = `${n % 2 ? 'left' : 'right'}:${9 + r() * 5}%;bottom:${9 + (n >> 1) * 24 + r() * 3}%;transform:rotate(${((r() < .5 ? -1 : 1) * (5 + r() * 12)).toFixed(1)}deg)`; p.append(d);
        });
    }
    // The stains are painted after the pages are shown
    function damage(w, h) {
        if (s.wear === 'none' || !ATH.bookArt.WEAR[s.wear]) return;
        const mark = done, list = [...strip.children];
        setTimeout(() => {
            if (mark !== done || !strip.isConnected) return;
            list.forEach((p, i) => { const left = p.dataset.side === 'left'; p.insertAdjacentHTML('beforeend', `<img class="bp__wear" alt="" src="${Art.wear(s.wear, Math.round(w), Math.round(h), `${tome.id}${left}${(i >> 1) % 2}`, Art.PAPERS[s.pagePaper][1], left)}">`); });
        }, 60);
    }

    const shown = () => (one ? 1 : 2), pageOf = e => [...strip.children].indexOf(e.closest('.bp'));
    function show() {
        const count = strip.children.length, views = Math.max(1, Math.ceil(count / shown()));
        at = Math.max(0, Math.min(at, views - 1));
        strip.style.transform = `translateX(${-at * 100}%)`;
        $('.open-book__turn--back').disabled = !at;
        $('.open-book__turn--on').disabled = at >= views - 1;
        const contents = strip.querySelector('.open-book__contents');
        toContents.hidden = !at || !contents || Math.floor(pageOf(contents) / shown()) === at;
        // what is on another page is out of reach of the keyboard
        [...strip.children].forEach((p, i) => { p.inert = Math.floor(i / shown()) !== at; });
        onpage(at, views);
        return views;
    }
    const turn = way => go(at + way);
    function go(to) {
        const views = Math.ceil(strip.children.length / shown()), way = to - at;
        if (busy || !way || to < 0 || to >= views) return;
        const move = () => { at = to; show(); };
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { move(); return; }
        busy = true;
        leaf.className = `open-book__leaf is-turning${way < 0 ? ' is-back' : ''}${one ? ' is-single' : ''}`;
        setTimeout(move, one ? 160 : 230);   // the leaf stands on its edge
        setTimeout(() => { leaf.className = 'open-book__leaf'; busy = false; }, one ? 330 : 470);
    }
    const goTo = e => e && go(Math.floor(pageOf(e) / shown()));
    $('.open-book__turn--back').onclick = () => turn(-1);
    $('.open-book__turn--on').onclick = () => turn(1);
    toContents.onclick = () => goTo(strip.querySelector('.open-book__contents'));
    strip.addEventListener('click', e => { const a = e.target.closest('.open-book__contents a'); if (a) { e.preventDefault(); goTo(strip.querySelector(`[id="${a.hash.slice(1)}"]`)); } });
    frame.addEventListener('scroll', () => { frame.scrollTop = 0; frame.scrollLeft = 0; });
    let x0 = null;   // a swipe turns the page
    block.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    block.addEventListener('touchend', e => { const d = e.changedTouches[0].clientX - x0; if (Math.abs(d) > 45) turn(d < 0 ? 1 : -1); });

    // A new size cuts the text again; the reader stays at the same passage
    function resize() {
        const here = froms[at * shown()] ?? 0, before = done; layout();
        if (done !== before && before) { const i = froms.findLastIndex(f => f <= here); at = Math.floor(Math.max(0, i) / shown()); }
        show();
    }
    const ready = (async () => {
        const fonts = fontsFor(tome, s, html);
        source = await prepare();
        bubbles(strip, notes.margin, s.dark);
        let late = true; await Promise.race([fonts.then(() => { late = false; }), new Promise(r => setTimeout(r, 2500))]);
        if (!root.contains(strip)) return;
        layout(); at = keepAt; show(); root.classList.add('is-ready');
        // a font that comes late changes the lines
        if (late) fonts.then(() => { if (root.contains(strip)) { done = ''; resize(); } });
    })();
    return { turn, go, resize, ready };
}

/* ---------- A text without pages: pictures float and notes open from their mark ---------- */
async function figures(root, t, url = async s => s, dark = false) {
    const { foot, margin } = takeNotes(root); paintTones(root, dark);
    if (foot.length) { const last = root.querySelector('.tome-vault'), box = el('div', 'bp__foot', foot.map((f, i) => `<p><sup>${i + 1}</sup> ${f}</p>`).join('')); if (last) last.before(box); else root.append(box); }
    if (margin.length) { bubbles(root, margin, dark); margin.forEach(n => font((TONES[n.tone] || TONES.red)[2])); }
    await pictures(root, t, url);
    root.querySelectorAll('figure[data-image]').forEach(f => { const { x } = bySpot(f); f.classList.add('is-loose', `is-${f.dataset.size}`, `is-${x}`); });
}

/* ---------- The tiles of the dashboard ---------- */
const row = (y, c, l = 14, r = 14) => `<i style="top:${y}%;left:${l}%;right:${r}%;background:${c}"></i>`;
function tile(kind, id, t) {
    const s = styleOf(t), P = Art.PAPERS[kind === 'paper' ? id : s.pagePaper], c = inks(kind === 'paper' ? { ...s, pagePaper: id, dark: Art.isDark(id) } : s);
    const lines = (from = 0) => Array.from({ length: 8 - from }, (_, i) => row(14 + (i + from) * 10, c.ink, 14, (i + from) % 4 === 3 ? 42 : 14)).join('');
    const page = (html, bg = '') => `<span class="page-tile" style="background:${bg}${P[1]}">${html}</span>`;
    const flat = (html, style = '') => `<span class="page-tile page-tile--flat" style="background:${P[1]};color:${c.ink};${style}">${html}</span>`;
    if (kind === 'paper') return page(lines(), P[4] ? `${Art.rulings(P[4], P[4] === 'ruled' ? 9 : 14)}, ` : '');
    if (kind === 'wear') { const w = id || t.coverWear || 'none'; return page(`${lines()}${w === 'none' ? '' : `<img alt="" src="${Art.wear(w, 300, 366, 'tile', P[1], false)}">`}`); }
    if (kind === 'font') return flat('Eraldom', `font-family:${FONTS[id][1].replace(/"/g, "'")};font-size:${Math.round(17 * FONTS[id][3])}px`);
    if (kind === 'caps') return page(id === 'none' ? lines().replace(/(<i.*?<\/i>){3}$/, '') : `<b class="page-tile__cap" style="color:${s.pageCapColour};font-family:${id === 'uncial' ? FONTS.uncial[1] : FONTS[s.pageFont][1]}">${id === 'illuminated' ? Art.initial('M', INITIAL, 'Uncial Antiqua') : 'M'}</b>${[14, 26, 38].map(y => row(y, c.ink, 62)).join('')}${[52, 64, 76].map(y => row(y, c.ink)).join('')}`);
    if (kind === 'border') return page(Art.border(id, id === 'ornate' ? 330 : 100, id === 'ornate' ? 410 : 124, c.line, c.accent));
    if (kind === 'face' && !id) return flat('Eraldom', "font:17px 'MedievalSharp'");
    if (kind === 'face') { const [, , css, , big] = Covers.FONTS[id]; return flat('Eraldom', `font:${css.replace('$', Math.round(17 * big)).replace(/"/g, "'")}`); }
    if (kind === 'ornament') return flat(Art.ornament(id, c.line, c.accent));
    const end = (pattern, dye) => `<span class="page-tile page-tile--flat" style="background:${esc(pattern === 'plain' && !dye ? P[1] : Art.endpaper(pattern, dye, 180, 90, 'tile', .5))}"></span>`;
    if (kind === 'end') return end(id, id === 'plain' && !Art.DYES[t.endpaper] ? '' : endOf(t).dye || Art.dyeOf(t.endpaper, t.id));
    if (kind === 'dye') return end(endOf(t).pattern, id || endOf({ ...t, endPattern: endOf(t).pattern, endpaper: '' }).dye);
    if (kind === 'title') {   // the page itself, made small
        const W = 512, H = 624, look = { ...s, titleStyle: id }, c = inks(s), sample = { ...t, titleEpigraph: '', titlePicture: '' };
        return page(id === 'none' ? lines() : `<span class="title-small${s.dark ? ' is-dark' : ''}" style="--w:${W}px;--h:${H}px;--paper:${P[1]};--ink:${c.ink};--second:${c.second};--accent:${c.accent};--cap:${s.pageCapColour};--text:${esc(FONTS[s.pageFont][1])}">${id === 'ornate' ? Art.border('ornate', 452, 542, c.line, c.accent) : ''}${titlePage(sample, look, '', '', W, H).replace(' id="tome-modal-title"', '')}</span>`);
    }
    return '';
}

ATH.bookPages = { open, hasEnd, endOf, figures, styleOf, tile, withImages, allFonts: () => Promise.all([...Object.values(Covers.FONTS).map(f => f[1]), ...Object.values(FONTS).map(f => f[2]), ...Object.values(TITLES).map(x => x[1]).filter(Boolean)].map(font)), PAPERS: Art.PAPERS, FONTS, CAPS, BORDERS, ORNAMENTS: Art.ORNAMENTS, ENDPAPERS: Art.ENDPAPERS, DYES: Art.DYES, TITLES };
})(window.Athenaeum);
