/* The fields of a tome's cards Pages and Text that are chosen by looking (schema: pagePick, chips), and the
   open book above them. The drawings come from scripts/book-pages.js, page-art.js, page-plates.js and initials.js.

   ATH.bookFields(app) -> { html(f, path), chips(f, id), colourOf(path), preview, redraw(delay, path) }
     app: what this file needs of dashboard.js (record, getAt, setAt, edited, thumbUrl, toast…)
   Each control is a <div data-book-field>, filled by redraw() from the record: its buttons only change the
   record. pagePick:
     seg                                             a row of words
     paper wear font hand caps border ornament title end dye   a tile per choice, drawn as the book will look
     spot                                            a little page: where an image goes
     initial                                         the styles of Initialis */
window.Athenaeum = window.Athenaeum || {};
(function (ATH) {
const CHIPS = {
    ink: ['#9c3b2b', '#23305e', '#2d6a4a', '#5b3470', '#8a6a2c', '#33261a'],
    ribbon: ['#8e2f26', '#2f5d8a', '#2d6a4a', '#5b3470', '#8a6a2c', '#26221f'],
    label: ['#efe5cb', '#f4f2ea', '#d8e0e4', '#dfe3cf', '#e6cfc0', '#c9b48a'],
    stamp: ['#3f3a86', '#23457a', '#8e2f26', '#2d6a4a', '#26221f'],
};
const DEFAULT = { size: 'medium', shape: 'round', place: 'title', hand: 'letter', spot: 'middle-right' };
const BOOK_W = 1056;   // the preview is laid out at this width, then made smaller

ATH.bookFields = function (app) {
    const { $, $$, esc, record, getAt, setAt, edited, enumOpts, fieldAt, pathAttr, thumbUrl, toast } = app;
    const BP = ATH.bookPages, last = path => path[path.length - 1];

    const html = (f, path) => `<div class="book-field book-field--${esc(f.pagePick)}" data-book-field="${esc(f.pagePick)}" data-field-path="${pathAttr(path)}" role="group" aria-label="${esc(f.label)}"></div>`;
    const chips = (f, id) => `<span class="ink-chips">${CHIPS[f.chips].map(c => `<button type="button" data-ink="${c}" data-ink-for="${id}" style="background:${c}" title="${c}" aria-label="${c}"></button>`).join('')}</span>`;
    // The colour a book has where its field is empty
    const colourOf = path => (path[0] === 'exlibris' ? { paper: '#efe5cb', ink: '#33261a' }[path[1]] : path[0] === 'stamps' ? '#3f3a86' : BP.styleOf(record())[path[0]]);
    const button = (value, on, inner, more = '') => `<button type="button" data-set="${esc(value)}" class="${on ? 'on' : ''}" aria-pressed="${on}" ${more}>${inner}</button>`;

    /* ---------- One control each ---------- */
    const draw = {
        seg: (rec, path, f, value) => {
            const on = value || (path.length === 1 ? BP.styleOf(rec)[path[0]] : DEFAULT[last(path)]);
            return `<span class="seg">${enumOpts(f).map(o => button(o.id, o.id === on, esc(o.label))).join('')}</span>`;
        },
        tiles: (rec, path, f, value) => {
            const kind = f.pagePick, own = { end: rec.exlibris ? 'Drawn by lot' : 'None', dye: BP.endOf(rec).pattern === 'plain' ? 'As the pages' : 'Drawn by lot', hand: '' }[kind] ?? 'As the cover', auto = kind === 'wear' ? '' : BP.styleOf({ ...rec, [path[0]]: '' })[path[0]];
            const owner = getAt(rec, [...path.slice(0, -1), 'owner']) || 'Owner', on = value || (kind === 'hand' ? DEFAULT.hand : kind === 'end' && BP.hasEnd(rec) && !rec.exlibris ? BP.endOf(rec).pattern : '');
            const tile = id => (kind === 'end' && !id ? '<span class="page-tile page-tile--flat page-tile--none"></span>' : kind === 'hand' ? `<span class="page-tile page-tile--flat" style="background:#efe5cb;color:#33261a;font-family:${BP.FONTS[id][1].replace(/"/g, "'")};font-size:${Math.round(Math.min(17, 175 / owner.length) * BP.FONTS[id][3])}px">${esc(owner)}</span>` : BP.tile(kind, id || auto, rec));
            return [...(own ? [{ id: '', label: own }] : []), ...enumOpts(f)].map(o => button(o.id, o.id === on, `${tile(o.id)}<span>${esc(o.label)}</span>`)).join('');
        },
        spot: (rec, path, f, value) => {
            const p = getAt(rec, path.slice(0, -1)) || {}, size = p.size || DEFAULT.size, [y, x] = (value || DEFAULT.spot).split('-'), beside = y === 'passage';
            const seg = list => `<span class="seg">${list.map(([v, on, label]) => button(v, on, label)).join('')}</span>`;
            const inText = ATH.bookCovers.placed(rec, p.name, 'image');
            return `${littlePage(p, size, y, x)}<div class="spot-side">
                ${size === 'page' ? '<p class="muted">It has a page to itself, after the one where the text places it.</p>' : `${seg([[beside ? `middle-${x}` : `${y}-${x}`, !beside, 'A spot on the page'], [`passage-${x}`, beside, 'Beside its passage']])}
                ${!beside ? '<p class="muted">Click a dot on the little page to move the picture there.</p>' : size === 'wide' ? '<p class="muted">Between two paragraphs, where the text places it.</p>' : seg(['left', 'centre', 'right'].map(v => [`passage-${v}`, v === x, v[0].toUpperCase() + v.slice(1)]))}`}
                <button type="button" class="btn" data-action="mark-insert" data-kind="image" data-index="${path[1]}">${inText ? 'Move it to the cursor' : 'Put it in the text'}</button></div>`;
        },
        initial: (rec, path, f, value) => {
            const style = value ? JSON.stringify(value) : '', list = [...(value && !initials.list.some(x => JSON.stringify(x) === style) ? [value] : []), ...initials.list];
            const s = BP.styleOf(rec), letter = letterOf(rec), page = { dark: s.dark, paper: BP.PAPERS[s.pagePaper][1] };
            fillInitials(list, letter, page);
            return `<div class="initial-grid" style="--page:${page.paper}">${button('', !value, ATH.pageArt.initial(letter, ['#253a6b', '#8e2f3a', '#d9b566', '#140f1a'], 'Uncial Antiqua'), 'title="The site’s own"')}${list.map((x, i) => {
                const src = initials.drawn.get(keyOf(x, letter, page));
                return button(JSON.stringify(x), JSON.stringify(x) === style, src ? `<img alt="Style ${i + 1}" src="${src}">` : src === '' ? '✕' : '');
            }).join('')}</div>
            <div class="row initial-tools"><button type="button" class="btn" data-initials="others">Show me others</button>
                <button type="button" class="btn" data-initials="kin" ${value ? '' : 'disabled'}>More like this one</button>
                ${initials.seed ? '<button type="button" class="btn" data-initials="first">Back to the first ones</button>' : ''}
                <input data-initial-link placeholder="or paste the link of an initial" aria-label="A link from initialis.azlen.me" autocomplete="off">
                <a class="btn" href="https://initialis.azlen.me" target="_blank" rel="noopener">Initialis</a></div>${initials.error ? `<p class="warn">${esc(initials.error)}</p>` : ''}`;
        },
    };

    /* ---------- The little page of an image ---------- */
    const ratios = new Map();
    function littlePage(p, size, y, x) {
        if (p.src && !ratios.has(p.src)) {
            ratios.set(p.src, 1);
            thumbUrl(p.src).then(url => { const i = new Image(); i.onload = () => { ratios.set(p.src, i.naturalWidth / i.naturalHeight || 1); fill(); }; i.src = url; });
        }
        const W = 168, H = 226, ratio = ratios.get(p.src) || 1, whole = size === 'page', wide = size === 'wide' || whole;
        let w = whole ? W : { small: 60, medium: 82, wide: W }[size], h = w / ratio; const most = whole ? H : 130;
        if (h > most) { h = most; w = h * ratio; }
        const left = wide || x === 'centre' ? (W - w) / 2 : x === 'left' ? 0 : W - w;
        const top = whole ? (H - h) / 2 : { top: 0, middle: (H - h) / 2, bottom: H - h, passage: 60 }[y];
        const lines = whole ? '' : Array.from({ length: 23 }, (_, i) => {
            const at = i * 10, end = i % 8 === 7 ? 60 : W, start = i % 8 === 0 && i ? 10 : 0, beside = at > top - 7 && at < top + h + 5;
            if (!beside) return `<i style="top:${at}px;left:${start}px;width:${end - start}px"></i>`;
            if (wide || x === 'centre') return '';
            const from = x === 'left' ? w + 10 : start, to = x === 'left' ? Math.max(end, w + 50) : Math.min(end, W - w - 10);
            return to - from > 8 ? `<i style="top:${at}px;left:${from}px;width:${to - from}px"></i>` : '';
        }).join('');
        const dots = whole || y === 'passage' ? '' : ['top', 'middle', 'bottom'].flatMap((r, j) => (wide ? ['centre'] : ['left', 'centre', 'right']).map(c => {
            if (r === y && (wide || c === x)) return '';
            return button(`${r}-${c}`, false, '', `style="left:${{ left: 8, centre: W / 2, right: W - 8 }[c]}px;top:${[8, H / 2, H - 8][j]}px" title="${r}, ${c}" aria-label="${r}, ${c}"`);
        })).join('');
        return `<div class="little-page"><div>${lines}<span style="left:${left}px;top:${top}px;width:${w}px;height:${h}px">${p.src ? `<img data-thumb="${esc(p.src)}" alt="">` : ''}</span>${dots}</div></div>`;
    }

    /* ---------- The initials ---------- */
    const initials = { list: [], drawn: new Map(), seed: 0, error: '', busy: false };
    const keyOf = (x, letter, page) => JSON.stringify([x, letter, page.paper]);
    const letterOf = rec => ATH.initials.letterOf((rec.body || '').replace(/^(#.*|\[.*|\s*)$/gm, '')) || ATH.initials.letterOf(rec.name) || 'A';
    async function showInitials(get) {
        initials.error = '';
        try { initials.list = await get(); } catch (e) { initials.error = 'The initials could not be drawn here: this browser may be too old.'; }
        fill();
    }
    function fillInitials(list, letter, page) {
        if (!initials.list.length && !initials.busy) { initials.busy = true; showInitials(ATH.initials.curated); }
        list.forEach(x => {
            const key = keyOf(x, letter, page);
            if (initials.drawn.has(key)) return;
            initials.drawn.set(key, undefined);
            ATH.initials.draw(x, letter, 160, page).catch(() => '').then(src => { initials.drawn.set(key, src); clearTimeout(initials.timer); initials.timer = setTimeout(fill, 60); });
        });
    }
    const tools = {
        first: () => { initials.seed = 0; showInitials(ATH.initials.curated); },
        others: () => showInitials(() => ATH.initials.others(++initials.seed)),
        kin: () => showInitials(() => ATH.initials.kin(record().pageInitial, ++initials.seed)),
    };

    /* ---------- Filling, and the open book ---------- */
    function fill() {
        const rec = record();
        if (!rec) return;
        $$('[data-book-field]').forEach(box => {
            const path = JSON.parse(box.dataset.fieldPath), kind = box.dataset.bookField, now = (draw[kind] || draw.tiles)(rec, path, fieldAt(path), getAt(rec, path));
            if (box.now === now) return;
            const link = $('[data-initial-link]', box);
            if (link && document.activeElement === link) return;   // (being typed in)
            const focus = box.contains(document.activeElement) && document.activeElement.dataset.set, scroll = $('.initial-grid', box)?.scrollTop;
            box.innerHTML = box.now = now;
            if (focus !== false && focus !== undefined) [...box.querySelectorAll('[data-set]')].find(b => b.dataset.set === focus)?.focus({ preventScroll: true });
            if (scroll) $('.initial-grid', box).scrollTop = scroll;
        });
        app.loadThumbs($('#editor'));
    }
    const arrow = (way, label, d) => `<button type="button" data-book-turn="${way}" title="${label}" aria-label="${label}" disabled><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="${d}"/></svg></button>`;
    const preview = `<div class="book-prev">${arrow(-1, 'Previous pages', 'm15 5-7 7 7 7')}<div data-book-prev></div>${arrow(1, 'Next pages', 'm9 5 7 7-7 7')}<p data-book-count aria-live="polite"></p></div>`;
    let timer, turnOf = 0, shownId = null;
    async function drawBook() {
        const stage = $('[data-book-prev]'), rec = record();
        if (!stage || !rec) return;
        if (shownId !== rec.id) { shownId = rec.id; turnOf = 0; }
        const mine = stage.latest = Symbol('book'), next = document.createElement('div'), box = document.createElement('div');
        box.className = 'book-prev__page is-waiting'; box.append(next); stage.append(box);
        const size = () => { box.style.setProperty('--k', stage.clientWidth / BOOK_W); };
        size();
        const book = BP.open(next, JSON.parse(JSON.stringify(rec)), {
            text: t => app.text(BP.withImages(t)) || '<p>The pages of this copy are blank.</p>', url: thumbUrl, keepAt: turnOf, onpage: (n, of) => {
                if (stage.latest !== mine) return;
                turnOf = n; $('[data-book-count]').textContent = `Double page ${n + 1} of ${of}`;
                $('[data-book-turn="-1"]').disabled = !n; $('[data-book-turn="1"]').disabled = n >= of - 1;
            }, missing: true,
        });
        await book.ready;
        if (stage.latest !== mine) { box.remove(); return; }
        stage.turn = book.turn;
        [...stage.children].forEach(c => c !== box && c.remove());
        box.classList.remove('is-waiting');
        stage.watch?.disconnect(); stage.watch = new ResizeObserver(size); stage.watch.observe(stage);
    }
    // path: what changed; the book opens where it shows
    function redraw(delay = 0, path = []) {
        if (!$('[data-book-field],[data-book-prev]')) return;
        if (/^(title|exlibris|end)/.test(path[0])) turnOf = 0;
        if (/^page(Caps|Initial|CapColour)/.test(path[0])) turnOf = BP.hasEnd(record()) ? 1 : 0;
        if (path[0] === 'stamps') turnOf = { first: 1, last: 1e4 }[getAt(record(), [...path.slice(0, 2), 'place'])] || 0;
        fill();
        clearTimeout(timer); timer = setTimeout(drawBook, delay);
    }

    document.addEventListener('click', e => {
        const b = e.target.closest('[data-book-field] [data-set]'), ink = e.target.closest('[data-ink]'), tool = e.target.closest('[data-initials]'), leaf = e.target.closest('[data-book-turn]');
        if (leaf) { $('[data-book-prev]').turn?.(+leaf.dataset.bookTurn); return; }
        if (ink) { const t = document.getElementById(ink.dataset.inkFor); t.value = ink.dataset.ink; t.dispatchEvent(new Event('input', { bubbles: true })); return; }
        if (tool) { tools[tool.dataset.initials](); return; }
        if (!b) return;
        const box = b.closest('[data-book-field]'), path = JSON.parse(box.dataset.fieldPath), v = b.dataset.set;
        setAt(record(), path, !v ? undefined : box.dataset.bookField === 'initial' ? JSON.parse(v) : v);
        if (path[0] === 'endPattern' && !v) setAt(record(), ['endpaper'], undefined);
        edited(/^(pageCaps|endPattern)$/.test(path[0]));   // (the initials show only with illuminated caps, the colours with an endpaper)
        redraw(150, path);
    });
    document.addEventListener('change', async e => {
        if (!e.target.matches('[data-initial-link]') || !e.target.value.trim()) return;
        const text = e.target.value; e.target.value = ''; e.target.blur();
        try { setAt(record(), ['pageInitial'], await ATH.initials.fromLink(text)); edited(false); redraw(); } catch (err) { toast('That link holds no initial. On the Initialis site: open one, then copy its link.'); }
    });
    BP.fontsFor();
    return { html, chips, colourOf, preview, redraw };
};
})(window.Athenaeum);
