/* A tome of the Library, edited in the whole window: the book itself on the left, its settings on the right.

   ATH.bookStudio(app) -> { render(rec), redraw(delay, path), place(kind, i), took(path), shelf(tomes) }
     app: what this file needs of dashboard.js (record, sectionsOf, fieldsGrid, edited, thumbUrl…)
     render(rec)          the bar, the book and the settings; called again, only the settings are drawn anew
     redraw(delay, path)  the book again, open where the field at `path` shows
     place(kind, i)       puts an image or a circle in the text: at the cursor, or where the book is clicked
     took(path)           what to do with a picture uploaded for the field at `path`
     shelf(tomes)         every cover, when no tome is open

   The tabs are the sections of the schema, in the order of a book; `part` cuts one in two or three.
   The cover shows under Details and Cover, the open book under the others. The text and the book follow
   each other: a click in the book puts the cursor there, the cursor turns the book to its page.
   Look: book-studio.css. The pickers: book-fields.js. The pages: scripts/book-pages.js. */
window.Athenaeum = window.Athenaeum || {};
(function (ATH) {
const BOOK = { w: 1056, h: 664 }, SCROLL = { w: 800, h: 664 };   // the sizes they are laid out at, then scaled
const MARKS = [
    ['title', 'A chapter, on a new page', { line: '# ' }], ['format_size', 'A section', { line: '## ' }], ['horizontal_rule', 'An ornament', { block: '---' }], null,
    ['format_bold', 'Bold', { around: ['**', '**'] }], ['format_italic', 'Italic', { around: ['*', '*'] }], ['format_underlined', 'Underlined by a reader', { around: ['==', '=='] }], ['strikethrough_s', 'Crossed out', { around: ['~~', '~~'] }], null,
    ['edit_note', 'A reader’s note, in the margin', { around: ['[note red: ', ']'] }], ['superscript', 'A footnote', { around: ['[^: ', ']'] }],
];
const HELP = [
    ['# Title', 'a chapter, on a new page'], ['## Title · ### Title', 'a section, a smaller one'], ['---', 'an ornament'], ['**bold** · *italic*', ''], ['==words== · ==red: words==', 'underlined, in a colour'], ['~~words~~', 'crossed out'],
    ['[note green: words]', 'a note in the margin: red, green, blue, violet, pencil'], ['[^: words]', 'a footnote'], ['[image: Name] · [circle: Name]', 'on a line of its own'], ['| a | b |', 'a table, with |---|---| under its head'], ['(1) words', 'a glossed example: the gloss on the next line, then the translation in quotes'],
];
const LETTER = /[\p{L}\p{N}]/u;

ATH.bookStudio = function (app) {
    const { $, $$, esc, record, setAt, edited, sectionsOf, fieldsGrid, thumbUrl, toast, openMenu } = app;
    const BP = ATH.bookPages, Covers = ATH.bookCovers;
    let tab = '', parts = {}, view = 'cover', placing = null;     // what is open; kept from one tome to the next
    let caret = { id: null, at: null };                           // the cursor in the text, kept when the tab changes
    let turnOf = 0, stale = true, timer, shown = null, leafed = false;   // the book on show; leafed: a page was turned by hand
    const box = () => $('#book-studio'), text = () => $('#studio-text');

    /* ---------- The settings ---------- */
    // The parts of a tab that have something to show for this tome: [[title, html]]
    function partsOf(sec, rec) {
        const by = new Map();
        for (const [k, f] of sec.fields) { const p = f.part || ''; if (!by.has(p)) by.set(p, {}); by.get(p)[k] = f; }
        return [...by].sort(([a], [b]) => (b === 'Images') - (a === 'Images')).map(([title, fields], i) => [title, sec.title === 'Text' ? textHtml(rec) : fieldsGrid(fields, rec, [], sec.first && !i ? app.baseFields(rec) : [])]).filter(([, html]) => html.trim());
    }
    function renderSide(rec) {
        const tabs = sectionsOf().map(sec => [sec.title, partsOf(sec, rec)]).filter(([, list]) => list.length);
        if (!tabs.some(([t]) => t === tab)) tab = tabs[0][0];
        const list = tabs.find(([t]) => t === tab)[1], [part, html] = list.find(([p]) => p === parts[tab]) || list[0], side = $('.studio-side', box()), old = $('.studio-fields', side);
        const same = side.dataset.at === `${rec.id}|${tab}|${part}`, top = same && old ? old.scrollTop : 0, ta = text(), typed = ta && [ta.scrollTop, document.activeElement === ta];
        if (ta) keepCaret();
        side.dataset.at = `${rec.id}|${tab}|${part}`; parts[tab] = part;
        const seg = (of, on) => of.map(t => `<button type="button" data-${on === tab ? 'tab' : 'part'}="${esc(t)}" class="${t === on ? 'on' : ''}" aria-pressed="${t === on}">${esc(t)}${t === 'Details' && app.problems(rec) ? '<i class="studio-bad" title="Something to fix"></i>' : ''}</button>`).join('');
        side.innerHTML = `<div class="seg studio-tabs" role="group" aria-label="Settings">${seg(tabs.map(([t]) => t), tab)}</div>
            ${list.length > 1 ? `<div class="seg studio-parts" role="group" aria-label="${esc(tab)}">${seg(list.map(([p]) => p), part)}</div>` : ''}
            <div class="studio-fields ${tab === 'Text' ? 'studio-fields--text' : ''}">${tab === 'Details' ? `${app.hiddenNote(rec)}<div class="ed-wrap"><div class="form"><div class="grid">${html}</div></div><aside class="side" id="side"></aside></div>` : tab === 'Text' ? html : `<div class="grid">${html}</div>`}</div>`;
        $('.studio-fields', side).scrollTop = top;
        const now = text();
        if (now && (caret.id !== rec.id || caret.at === null)) { now.setSelectionRange(0, 0); now.scrollTop = 0; }
        else if (now) { now.setSelectionRange(caret.at, caret.at); if (same && typed) { now.scrollTop = typed[0]; if (typed[1]) now.focus({ preventScroll: true }); } else reveal(now, caret.at); }
        app.filled();
    }
    const chaptersOf = body => [...body.matchAll(/^(#{1,2}) +(.+)$/gm)].map(m => [m.index, m[1].length, m[2].replace(/[*_=~]/g, '')]);
    function textHtml(rec) {
        return `<div class="studio-marks"><select id="studio-goto" aria-label="Go to a chapter" title="Go to a chapter">${chapterOptions(rec)}</select>
                <button type="button" class="btn" data-insert="image" aria-haspopup="menu">Picture</button><button type="button" class="btn" data-insert="circle" aria-haspopup="menu">Circle</button></div>
            <div class="studio-marks">${MARKS.map((m, i) => (m ? `<button type="button" class="btn icon" data-mark="${i}" title="${esc(m[1])}" aria-label="${esc(m[1])}"><span class="material-symbols-outlined">${m[0]}</span></button>` : '<i></i>')).join('')}</div>
            <textarea id="studio-text" class="md" data-path="${esc('["body"]')}" data-kind="markdown" aria-label="Text" placeholder="As long as you like. A blank line starts a new paragraph.">${esc(rec.body || '')}</textarea>
            <details class="studio-help"><summary>All the marks</summary><dl>${HELP.map(([a, b]) => `<dt><code>${esc(a)}</code></dt><dd>${esc(b)}</dd>`).join('')}</dl></details>`;
    }
    const chapterOptions = rec => { const list = chaptersOf(rec.body || ''); return `<option value="">${list.length ? 'Go to…' : 'No chapter yet'}</option>${list.map(([at, deep, t]) => `<option value="${at}">${deep > 1 ? '\u2003' : ''}${esc(t)}</option>`).join('')}`; };

    /* ---------- The window ---------- */
    function render(rec) {
        if (!box() || box().dataset.id !== rec.id) {
            turnOf = 0; stale = true; shown = null; stopPlacing();
            $('#editor').innerHTML = `<div class="studio" id="book-studio" data-id="${esc(rec.id)}">
                <header class="studio-bar">
                    <button class="btn" data-action="close-sel" title="Back to the dashboard and the list of tomes">← Tomes</button>
                    <h2 id="ed-title"></h2><span class="dot" id="ed-dirty" hidden title="Unsaved changes"></span>
                    <span class="grow"></span>
                    <button class="btn icon" data-action="undo" title="Undo (Ctrl Z)" aria-label="Undo"><span class="material-symbols-outlined">undo</span></button>
                    <button class="btn icon" data-action="redo" title="Redo (Ctrl Shift Z)" aria-label="Redo"><span class="material-symbols-outlined">redo</span></button>
                    <span class="seg big" role="group" aria-label="What is shown"><button type="button" data-view="cover">Cover</button><button type="button" data-view="inside">Inside</button></span>
                    <button class="btn icon" data-studio-tools title="Put the settings away, or bring them back" aria-label="Show the settings" aria-pressed="true"><span class="material-symbols-outlined">right_panel_open</span></button>
                    <span class="grow"></span>
                    <span id="studio-site"></span>
                    <button class="btn icon" data-action="more" title="Rename id, duplicate, delete…" aria-label="More actions"><span class="material-symbols-outlined">more_horiz</span></button>
                    <button class="btn studio-save" data-action="save" title="Ctrl S">Save</button>
                </header>
                <div class="studio-stage">
                    <div class="studio-cover"><div data-cover="preview"></div></div>
                    <div class="studio-book"><div data-book-prev></div></div>
                    <p class="studio-ask" hidden></p>
                    <div class="studio-turn">${arrow(-1, 'Previous pages', 'm15 5-7 7 7 7')}<span data-book-count aria-live="polite"></span>${arrow(1, 'Next pages', 'm9 5 7 7-7 7')}</div>
                </div>
                <section class="studio-side" aria-label="Settings of the book"></section></div>`;
            $('.studio-side').before(ATH.divider(box()));
            new ResizeObserver(fit).observe($('.studio-book'));
        }
        $('#studio-site').innerHTML = app.siteButtons(rec);
        renderSide(rec);
        show(tab === 'Details' || tab === 'Cover' ? 'cover' : 'inside');
    }
    const arrow = (way, label, d) => `<button type="button" data-book-turn="${way}" title="${label}" aria-label="${label}" disabled><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="${d}"/></svg></button>`;
    function show(v) {
        view = v; box().dataset.view = v;
        $$('[data-view]', $('.studio-bar')).forEach(b => { b.classList.toggle('on', b.dataset.view === v); b.setAttribute('aria-pressed', String(b.dataset.view === v)); });
        if (v === 'inside' && stale) { clearTimeout(timer); drawBook(); }
    }
    function open(t, part) {
        const was = tab; tab = t; if (part) parts[t] = part;
        renderSide(record());
        show(t === 'Details' || t === 'Cover' ? 'cover' : 'inside');
        if (t === 'Front matter') goTo(0);
        else if (t === 'Pages' && was !== t && turnOf === 0) goTo(BP.hasEnd(record()) ? 1 : 0);
        else if (t === 'Text') catchUp();
    }

    /* ---------- The open book ---------- */
    const size = () => (record()?.kind === 'Scroll' ? SCROLL : BOOK);
    function fit() {   // as large as its place allows; a scroll shows as much of its length as fits
        const place = $('.studio-book'), stage = $('[data-book-prev]'); if (!stage || !place.clientWidth) return;
        const { w, h } = size(), scroll = record()?.kind === 'Scroll', k = scroll ? Math.min(1.3, place.clientWidth / w) : Math.min(place.clientWidth / w, place.clientHeight / h), high = scroll ? Math.max(360, place.clientHeight / k) : h;
        stage.style.cssText = `--k:${k};--bw:${w}px;--bh:${Math.round(high)}px;width:${w * k}px;height:${high * k}px`;
    }
    async function drawBook() {
        const stage = $('[data-book-prev]'), rec = record();
        if (!stage || !rec) return;
        stale = false; fit();
        const mine = stage.latest = Symbol('book'), page = document.createElement('div'), next = document.createElement('div');
        page.className = 'studio-page is-waiting'; page.append(next); stage.append(page);
        const book = BP.open(next, JSON.parse(JSON.stringify(rec)), {
            text: t => app.text(BP.withImages(t)) || '<p>The pages of this copy are blank.</p>', url: thumbUrl, keepAt: turnOf, missing: true,
            onpage: (n, of) => {
                if (stage.latest !== mine) return;
                turnOf = n; $('[data-book-count]').textContent = rec.kind === 'Scroll' ? 'As it unrolls: scroll to read on' : `Double page ${n + 1} of ${of}`;
                $('[data-book-turn="-1"]').disabled = !n; $('[data-book-turn="1"]').disabled = n >= of - 1;
                if (leafed) { leafed = false; catchUp(); }
            },
        });
        await book.ready;
        if (stage.latest !== mine) { page.remove(); return; }
        const roll = $('.open-scroll__text', shown?.page)?.scrollTop;
        shown = { ...book, page };
        [...stage.children].forEach(c => c !== page && c.remove());
        page.classList.remove('is-waiting');
        if (roll) $('.open-scroll__text', page).scrollTop = roll;
        if (tab === 'Text') { if (caret.id === rec.id && caret.at !== null) follow(); else catchUp(); }
    }
    const leaf = way => { leafed = true; shown?.turn(way); };
    const goTo = n => { turnOf = n; shown?.go(n); };
    function redraw(delay = 0, path = []) {
        if (!box()) return;
        const rec = record(), key = String(path[0]);
        if (/^(title|exlibris|end)/.test(key)) turnOf = 0;
        if (/^page(Caps|Initial|CapColour)/.test(key)) turnOf = BP.hasEnd(rec) ? 1 : 0;
        if (key === 'stamps') turnOf = { first: 1, last: 1e4 }[(rec.stamps?.[path[1]] || {}).place] || 0;
        if (key === 'body') { const s = $('#studio-goto'); if (s) s.innerHTML = chapterOptions(rec); }
        stale = true; clearTimeout(timer);
        if (view === 'inside') timer = setTimeout(drawBook, delay);
    }

    /* ---------- The text and the book, side by side ----------
       A place is found by the letters around it: they are the same in the text and on the page, whatever the marks,
       the hyphens and the spaces. When they come more than once, the nearest is meant (`share`: how far in). */
    function lettersOf(body) {   // the letters that will be on the page, and where each stands in the text
        const at = []; let s = '';
        const skip = /\[(?:image|circle):[^\]]*\]|\[note[^:\]]*:|\[\^:|\]\([^)]*\)|==\w+:\s/gy;
        for (let i = 0; i < body.length;) {
            skip.lastIndex = i; const m = skip.exec(body); if (m) { i += m[0].length; continue; }
            const c = String.fromCodePoint(body.codePointAt(i)); if (LETTER.test(c)) for (const x of c.toLowerCase()) { s += x; for (let n = 0; n < x.length; n++) at.push(i); }
            i += c.length;
        }
        return { s, at };
    }
    const bare = t => [...t.toLowerCase()].filter(c => LETTER.test(c)).join('');
    function nearest(hay, needle, share) {
        let best = -1;
        for (let i = hay.indexOf(needle); i >= 0; i = hay.indexOf(needle, i + 1)) if (best < 0 || Math.abs(i / hay.length - share) < Math.abs(best / hay.length - share)) best = i;
        return best;
    }
    // before, after: the letters on each side of the place -> its index in hay, or -1
    function find(hay, before, after, share) {
        for (const n of [28, 14, 8]) {
            if (after.length >= Math.min(n, 8)) { const i = nearest(hay, after.slice(0, n), share); if (i >= 0) return i; }
            if (before.length >= Math.min(n, 8)) { const b = before.slice(-n), i = nearest(hay, b, share); if (i >= 0) return i + b.length; }
        }
        return -1;
    }
    const keepCaret = () => { const ta = text(); if (ta && box()) caret = { id: box().dataset.id, at: ta.selectionStart }; };
    // The book turns to the page of the cursor
    let following;
    function follow() {
        clearTimeout(following);
        following = setTimeout(() => {
            const ta = text(), page = shown?.page; if (!ta || !page || view !== 'inside') return;
            const { s, at } = lettersOf(ta.value), here = at.findIndex(i => i >= ta.selectionStart), i = here < 0 ? s.length : here;
            const leaves = $$('.bp--text', page).filter(p => !$('.bk-contents', p)), roll = $('.open-scroll__text', page), blocks = roll ? [...roll.children] : leaves, words = blocks.map(p => bare(p.textContent));
            let k = find(words.join(''), s.slice(Math.max(0, i - 28), i), s.slice(i, i + 28), i / (s.length || 1)); if (k < 0) return;
            const n = words.findIndex(w => (k -= w.length) < 0); if (n < 0) return;
            if (roll) { const top = blocks[n].offsetTop - roll.offsetTop; if (top < roll.scrollTop || top > roll.scrollTop + roll.clientHeight * .7) roll.scrollTo({ top: top - roll.clientHeight * .25 }); }
            else { const to = [...blocks[n].parentElement.children].indexOf(blocks[n]) >> 1; if (to !== turnOf) goTo(to); }
        }, 180);
    }
    // The cursor goes to the pages on show (unless it is there already)
    function catchUp() {
        const ta = text(), page = shown?.page; if (!ta || !page || view !== 'inside') return;
        const leaves = $$('.bp', page), on = leaves.slice(turnOf * 2, turnOf * 2 + 2).filter(p => p.matches('.bp--text') && !$('.bk-contents', p)); if (!on.length) return;
        const { s, at } = lettersOf(ta.value), words = on.map(p => bare($('.bp__text', p).textContent)).join(''), i = find(s, '', words.slice(0, 28), turnOf * 2 / leaves.length), here = at.findIndex(n => n >= ta.selectionStart);
        if (i < 0 || (here >= i && here < i + words.length)) return;
        caret = { id: record().id, at: at[i] }; ta.setSelectionRange(at[i], at[i]); reveal(ta, at[i]);
    }
    // Where in the text the book was clicked; null: not on its text
    function placeOf(e) {
        const p = document.caretPositionFromPoint?.(e.clientX, e.clientY), r = p ? null : document.caretRangeFromPoint?.(e.clientX, e.clientY), node = p?.offsetNode || r?.startContainer, off = p?.offset ?? r?.startOffset;
        const root = e.target.closest('.bp__text, .bk-margin, .open-scroll__text'); if (!root || !node || !root.contains(node)) return null;
        const side = (from, to) => { const g = document.createRange(); g.selectNodeContents(root); if (from) g.setStart(node, off); if (to) g.setEnd(node, off); return bare(g.toString()); };
        const { s, at } = lettersOf(record().body || ''), all = [...shown.page.querySelectorAll('.bp--text, .open-scroll__text')], share = (all.indexOf(e.target.closest('.bp--text, .open-scroll__text')) + .5) / all.length;
        const i = find(s, side(false, true), side(true, false), share);
        return i < 0 ? null : at[i] ?? (record().body || '').length;
    }
    // Brings the cursor of the text into view (a copy of the box, as tall as the text before it)
    function reveal(ta, at) {
        const twin = ta.cloneNode(); twin.removeAttribute('id'); twin.removeAttribute('data-path');
        twin.style.cssText = `position:absolute;visibility:hidden;flex:none;min-height:0;height:0;width:${ta.offsetWidth}px`; twin.value = ta.value.slice(0, at); ta.after(twin);
        ta.scrollTop = twin.scrollHeight - ta.clientHeight * .4; twin.remove();
    }
    function cursorTo(at) {
        caret = { id: record().id, at };
        if (tab !== 'Text') { tab = 'Text'; renderSide(record()); }
        const ta = text(); ta.focus({ preventScroll: true }); ta.setSelectionRange(at, at); reveal(ta, at);
    }

    /* ---------- Marks, pictures and circles in the text ---------- */
    function write(ta, from, to, words, select) {   // as if typed, so that Ctrl Z takes it back
        ta.focus({ preventScroll: true }); ta.setSelectionRange(from, to);
        if (!document.execCommand('insertText', false, words)) { ta.setRangeText(words, from, to, 'end'); ta.dispatchEvent(new Event('input', { bubbles: true })); }
        if (select) ta.setSelectionRange(...select);
    }
    function mark({ line, block, around }) {
        const ta = text(), v = ta.value, a = ta.selectionStart, b = ta.selectionEnd;
        if (around) { const [x, y] = around, on = v.slice(a - x.length, a) === x && v.slice(b, b + y.length) === y; if (on) write(ta, a - x.length, b + y.length, v.slice(a, b), [a - x.length, b - x.length]); else write(ta, a, b, x + v.slice(a, b) + y, [a + x.length, b + x.length]); return; }
        const start = v.lastIndexOf('\n', a - 1) + 1, end = (v.indexOf('\n', a) + v.length + 1) % (v.length + 1), was = v.slice(start, end);
        if (line) { const words = was.replace(/^#{1,3} +/, ''), next = was.startsWith(line) ? words : line + words; write(ta, start, end, next); return; }
        write(ta, end, end, `${was.trim() ? '\n\n' : ''}${block}\n\n`);
    }
    const PLURAL = { image: 'images', circle: 'circles' };
    // On a line of its own, before the paragraph the place is in; one already in the text moves there
    function put(kind, i, at) {
        const rec = record(), name = rec[PLURAL[kind]][i].name.trim(), body = rec.body || '', cut = at >= body.length ? body.length : Math.max(0, body.lastIndexOf('\n\n', at));
        const out = s => s.split('\n').filter(l => !Covers.placed({ body: l }, name, kind)).join('\n'), a = out(body.slice(0, cut)).trimEnd(), b = out(body.slice(cut)).trim();
        rec.body = `${a}${a ? '\n\n' : ''}[${kind}: ${name}]${b ? `\n\n${b}` : ''}`.replace(/\n{3,}/g, '\n\n');
        caret = { id: rec.id, at: a.length + 2 };
        edited(true); redraw(0, ['body']);
    }
    function place(kind, i) {
        const rec = record(), p = rec[PLURAL[kind]][i], name = (p.name || '').trim();
        if (!name) { toast('Give it a name first.'); return; }
        if (!(rec.body || '').trim()) { put(kind, i, 0); return; }
        placing = { kind, i }; show('inside');
        const ask = $('.studio-ask'); ask.hidden = false; box().classList.add('is-placing');
        ask.innerHTML = `Click the paragraph “${esc(name)}” goes before <button type="button" class="btn sm" data-place-end>At the end</button><button type="button" class="btn sm" data-place-stop>Cancel</button>`;
    }
    function stopPlacing() { placing = null; box()?.classList.remove('is-placing'); const ask = $('.studio-ask'); if (ask) ask.hidden = true; }
    const freeName = (list, name) => { let n = name, k = 2; while (list.some(x => x.name === n)) n = `${name} ${k++}`; return n; };
    // An image without a name takes its file's
    const took = path => (path[0] !== 'images' ? undefined : (src, file) => { const list = record().images; list[path[1]].src = src; list[path[1]].name ||= freeName(list, file); });
    function insertMenu(kind, btn) {
        const rec = record(), list = rec[PLURAL[kind]] || []; keepCaret();
        const at = caret.at ?? (rec.body || '').length;
        const items = list.map((p, i) => [p, i]).filter(([p]) => (p.name || '').trim()).map(([p, i]) => ({ action: 'studio-put', data: { kind, i, at }, icon: kind === 'image' ? 'image' : 'trip_origin', label: `${p.name}${Covers.placed(rec, p.name, kind) ? ' (move it here)' : ''}` }));
        openMenu(btn, [{ head: 'Before this paragraph' }, ...items, ...(items.length ? [null] : []), kind === 'image' ? { action: 'studio-upload', data: { at }, icon: 'upload', label: 'A picture from this computer…' } : { action: 'studio-circles', icon: 'add', label: 'Add a circle…' }]);
    }
    const actions = {
        'studio-put': d => put(d.kind, +d.i, +d.at),
        'studio-upload': d => app.uploadPicture(null, 'images/books', (src, file) => { const rec = record(); rec.images = rec.images || []; rec.images.push({ name: freeName(rec.images, file), src }); put('image', rec.images.length - 1, +d.at); }),
        'studio-circles': () => open('Pictures', 'Circles'),
    };

    /* ---------- Clicks ---------- */
    // In the book: to the setting of what was clicked, or to that place of the text
    function clicked(e) {
        const on = s => e.target.closest(s);
        if (on('.studio-cover')) { open('Cover'); return; }
        if (on('.open-book__contents a')) return;   // (they turn the page)
        if (on('a')) e.preventDefault();
        if (placing) { const at = placeOf(e); if (at === null) return; const { kind, i } = placing; stopPlacing(); put(kind, i, at); return; }
        if (on('.bk-stamped')) open('Front matter', 'Stamps');
        else if (on('.bk-exl')) open('Front matter', 'Ex-libris');
        else if (on('.bp--end')) open('Front matter', 'Endpaper');
        else if (on('.bp--title')) open('Front matter', 'Title page');
        else if (on('figure[data-image]')) open('Pictures', 'Images');
        else if (on('.book-circle')) open('Pictures', 'Circles');
        else { const at = placeOf(e); if (at !== null) cursorTo(at); }
    }
    document.addEventListener('click', e => {
        const act = e.target.closest('[data-action^="studio-"]'); if (act) { actions[act.dataset.action]?.(act.dataset); return; }
        if (!box()?.contains(e.target)) return;
        const b = e.target.closest('button'), d = b?.dataset || {};
        if (d.tab) open(d.tab); else if (d.part) open(tab, d.part); else if (d.view) show(d.view);
        else if (d.bookTurn) leaf(+d.bookTurn);
        else if (d.mark) mark(MARKS[d.mark][2]); else if (d.insert) insertMenu(d.insert, b);
        else if ('placeStop' in d) stopPlacing(); else if ('placeEnd' in d) { const { kind, i } = placing; stopPlacing(); put(kind, i, Infinity); }
        else if ('studioTools' in d) b.setAttribute('aria-pressed', String(!box().classList.toggle('no-side')));
        else if (e.target.closest('.studio-stage')) clicked(e);
        else if (e.target === text()) { keepCaret(); follow(); }
    });
    document.addEventListener('keyup', e => { if (e.target === text()) { keepCaret(); if (/^(Arrow|Page|Home|End)/.test(e.key)) follow(); } });
    document.addEventListener('change', e => { if (e.target.id === 'studio-goto' && e.target.value) { cursorTo(+e.target.value); e.target.value = ''; follow(); } });
    document.addEventListener('keydown', e => {
        if (!box() || e.target.closest?.('input, textarea, select, #modal, #menu')) return;
        if (e.key === 'Escape' && placing) { e.stopPropagation(); stopPlacing(); return; }
        const way = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (way && !e.altKey && !e.ctrlKey && view === 'inside') { e.preventDefault(); leaf(way); }
    });

    /* ---------- No tome open: the shelf ---------- */
    function shelf(tomes) {
        const of = kind => tomes.filter(t => (t.kind === 'Scroll') === (kind === 'Scroll'));
        const row = (title, list) => (list.length ? `<h3>${title}</h3><div class="studio-shelf">${list.map(t => `<button type="button" data-select="${esc(t.id)}"><span>${Covers.html(t, { picture: src => `data-thumb="${esc(src)}"`, thumb: true })}</span><b>${esc(t.name || '(no name)')}</b><small>${esc([t.draft ? 'Draft' : '', t.category].filter(Boolean).join(' · '))}</small></button>`).join('')}</div>` : '');
        $('#editor').innerHTML = `<div class="studio-shelves">${row('Books', of('Book'))}${row('Scrolls', of('Scroll'))}</div>`;
        Covers.prepare(tomes).then(() => { const at = $('.studio-shelves'); if (at) { app.loadThumbs(at); Covers.paint(at, { url: thumbUrl }); } });
    }
    return { render, redraw, place, took, shelf };
};
})(window.Athenaeum);
