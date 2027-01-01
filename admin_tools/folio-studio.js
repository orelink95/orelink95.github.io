/* The folio editor of the dashboard (Tables > Generators > Folios).
   sigil-maker.html loads this file only when the dashboard shows it in a frame, at
   “#folio”. It is the same Sigil Maker, laid out as the folio beside one panel of tabs, plus the
   DM's own words (Text), its shape, papers and letters (Look: the choices of a Library book,
   book-fields.js), a second hand's notes, stamps and the damage (Marks, folio-marks.js) and a
   players' copy with parts missing (Puzzle).
   The folio shown here is painted by the same code as the PDF, the PNG and the handout
   (folio-page.js), so a tear hides exactly what is seen hidden.
   The dashboard owns the record (renderFolio in dashboard.js):
     here -> dashboard   sigil-ready · sigil-change {folio} · sigil-save · sigil-find · sigil-press {button, at} · sigil-borrow {id, ring}
     dashboard -> here   sigil-bar {name, dirty, unsaved} · sigil-saved {msg}  (for the buttons at the ends of the bar)
                         sigil-edit {folio}  (at the start, and after an undo there) · sigil-picture (answered with {blob, players, title}) · sigil-text (answered with {full, players}: {circle, title, caption, body})
                         sigil-folios {list} (the other folios, by name) · sigil-circle {ring, recipe}  (the one borrowed, for an inner circle)
   It shares the page's globals: state, circle, commit, renderLore, loreOf, icon… */
const $new = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

/* Each word field: key of the record, label, and what the book shows when it is empty */
const WORD_FIELDS = {
    name: { label: 'Name in your list' },
    title: { label: 'Title', on: 'title-la', gen: L => L.titleLa },
    subtitle: { label: 'Subtitle', on: 'title-en', gen: L => L.titleEn },
    body: { label: 'Text', on: 'lore-body', rows: 10, gen: L => markup(L), hint: 'A blank line starts a paragraph · *italic* · **small capitals**' },
    rubricLabel: { label: 'Rubric heading', gen: L => L.rubricLabel },
    rubric: { label: 'Rubric', on: 'rubric', rows: 3, gen: L => L.rubricText },
    folioLeft: { label: 'Folio, left', on: 'folio-v', gen: L => L.folioV },
    chapter: { label: 'Running head', on: 'chapter', gen: L => L.chapter },
    marginal: { label: 'Margin note', on: 'marginal', gen: L => L.marginal },
    plateNumber: { label: 'Plate heading', on: 'tabula', gen: L => L.tabula },
    folioRight: { label: 'Folio, right', on: 'folio-r', gen: L => L.folioR },
    caption: { label: 'Caption', on: 'cap-la', gen: L => L.capTitle },
    captionNote: { label: 'Caption note', on: 'cap-meta', gen: L => L.capMeta },
    note: { label: 'DM note', rows: 3, hint: 'For you: never printed.' },
};
const TABS = [['words', 'Text'], ['look', 'Look'], ['rings', 'Circle'], ['page', 'Marks'], ['puzzle', 'Puzzle'], ['export', 'Export']];
const FIELDS = Athenaeum.schema.types.folio.fields, LOOK = Object.keys(FIELDS).filter(k => FIELDS[k].section === 'Look' && k !== 'noInitial');

function wordsOf(rec) {
    const w = { table: (Array.isArray(rec.table) ? rec.table : []).map(r => ({ label: r.label || '', value: r.value || '' })), noInitial: false, hideTable: !!rec.hideTable, wideMargin: !!rec.wideMargin };
    w.marks = JSON.parse(JSON.stringify(rec.marks || [])); w.damage = JSON.parse(JSON.stringify(rec.damage || []));
    w.gaps = { look: (rec.gaps || {}).look || 'dots', rings: { ...(rec.gaps || {}).rings } };
    for (const k in WORD_FIELDS) w[k] = String(rec[k] ?? '');
    for (const k of LOOK) w[k] = rec[k] || '';
    if (rec.noInitial && !w.pageCaps) w.pageCaps = 'none';     // (older folios)
    return w;
}
let words = wordsOf({});        // the word fields, table, hideTable, wideMargin, marks, damage, gaps, and the fields of the Look tab
let folioId = '', sent = '';

/* ---------- to and from the dashboard ---------- */
const tell = m => parent.postMessage(m, location.protocol === 'file:' ? '*' : location.origin);
const folioNow = () => ({ ...words, gaps: gapsNow(), recipe: recipe(state), flavour: state.flavour, school: state.school, coverColour: state.book.cover, initialColour: state.book.initial });
function send() {
    const folio = folioNow(), s = JSON.stringify(folio);
    if (folioId && s !== sent) { sent = s; tell({ type: 'sigil-change', folio }); }
}

async function openFolio(rec) {
    words = wordsOf(rec);
    let o = rec.recipe && JSON.parse(JSON.stringify(rec.recipe));
    // a ring that can't be read is left out, never the whole circle with it
    let lost = 0;
    if (o && typeof o.seed === 'string' && Array.isArray(o.rings)) {
        const read = o.rings.filter(r => r && TYPES[r.type] && r.p);
        lost = o.rings.length - read.length; o.rings = read;
        read.forEach(r => { if (typeof r.id !== 'string') r.id = uid(); });
    }
    if (validState(o)) for (const f of Array.isArray(o.fonts) ? o.fonts : []) { try { await registerFont(f); } catch (e) { } }
    else {   // no circle yet: one drawn from the folio's id, the same at each opening until it is changed
        const seed = `${SEED_WORDS[hashStr(rec.id) % SEED_WORDS.length]}-${hashStr(rec.id + '|folio').toString(16).toUpperCase().padStart(4, '0').slice(0, 4)}`;
        o = { seed, arch: 'verdant', purpose: 'summoning', rings: generate(seed, 'verdant', 'summoning') };
    }
    // the record's own flavour, school and colours win over the recipe's
    o.flavour = rec.flavour || o.flavour; o.school = rec.school || o.school;
    o.book = { cover: rec.coverColour || (o.book || {}).cover, initial: rec.initialColour || (o.book || {}).initial };
    state = normalise(o);
    if (!state.rings.some(r => r.id === selected)) selected = (state.rings.find(r => r.type === 'star') || {}).id || null;
    sent = JSON.stringify(folioNow());      // opening changes nothing
    if (folioId) commit(); else { hist.past = []; hist.future = []; lastSnap = snap(); }
    if (folioId !== rec.id) { players = false; picked = null; }
    folioId = rec.id;
    renderCodex(); renderAll(); renderWords();
    document.body.style.visibility = '';
    if (lost) toast(`${lost} ring${lost === 1 ? '' : 's'} of this circle could not be read and ${lost === 1 ? 'is' : 'are'} left out.`);
}

// The open book as a picture, for a handout
async function bookPicture() {
    try {
        const picture = async st => { const cv = await renderBook(st, 1, { cover: true, text: words }); return new Promise(res => cv.toBlob(res, 'image/webp', .9)); };
        tell({ type: 'sigil-picture', blob: await picture(state), players: gapsNow() ? await picture(playersCopy(state, words.gaps)) : null, title: loreOf(state, words).titleLa });
    } catch (e) { tell({ type: 'sigil-picture', blob: null }); }
}

// The folio as the text of a tome (folioLibrary in dashboard.js), from the copy that knows no seed
function tomeText(st) {
    const L = loreOf(st, words), rubric = [L.rubricLabel && `**${L.rubricLabel}**`, L.rubricText && `*${L.rubricText}*`].filter(Boolean).join(' ');
    // (no ring keeps its name: they are those of the folio)
    const { full, ...drawn } = JSON.parse(JSON.stringify(st)); drawn.rings.forEach(r => { r.id = uid(); });
    return { circle: drawn, title: L.titleLa, caption: L.titleEn, body: ['[circle: Circle 1]', markup(L), rubric, L.props.map(([k, v]) => `- **${k}** ${v}`).join('\n')].filter(Boolean).join('\n\n') };
}
const tellText = () => tell({ type: 'sigil-text', full: tomeText(playersCopy(state, null)), players: gapsNow() ? tomeText(playersCopy(state, words.gaps)) : null });

/* ---------- what the Sigil Maker does differently here ---------- */
snap = () => JSON.stringify({ ...circle(), words });
bookText = () => words;
shown = () => (players ? playersCopy(state, words.gaps) : state);
persist = send;                 // the player's circle of this browser is left alone
{
    const makerRestore = restore, makerLore = renderLore, makerSelect = select, makerBinding = renderBinding;
    restore = s => { words = JSON.parse(s).words; makerRestore(s); renderWords(); };
    renderLore = () => { makerLore(); if (folioId) { renderPlaceholders(); paint(); } };
    renderBinding = () => { makerBinding(); if (words.shape && words.shape !== 'book') document.querySelector('#binding [data-book="cover"]').closest('.swatch-group').querySelector('.label').textContent = 'Back of the scroll'; };
    renderPlate = () => {
        const plate = $('plate'), old = plate.querySelector('svg'), t = old && old.getCurrentTime ? old.getCurrentTime() : 0;
        // the signs stand still while they are picked, and what is missing shows faintly
        plate.innerHTML = sceneSVG({ ...shown(), sheet: Folio.paperOf(words) }, { mode: Folio.dark(words) ? 'dark' : 'light', bg: 'none', anim: ui.animate && tab !== 'puzzle', selected: tab === 'rings' ? selected : null, hit: true });
        const svg = plate.querySelector('svg'); if (t && svg.setCurrentTime) svg.setCurrentTime(t);
        if (tab === 'puzzle' && !players) for (const [id, v] of Object.entries(words.gaps.rings)) if (v === true) svg.querySelectorAll(`[data-ring="${CSS.escape(id)}"]`).forEach(g => g.setAttribute('opacity', '.13'));
        if (folioId) { paint(); renderPuzzle(); }
    };
    select = id => { makerSelect(id); showTab('rings'); showSub('rings'); document.getElementById('editor').scrollIntoView({ block: 'nearest' }); };
}

/* ---------- the Words tab ---------- */
// the generated text, written the way the Text field reads it
const markup = L => L.fullParas.map(p => p.map(r => r.sc ? `**${r.t}**` : r.it ? `*${r.t}*` : r.t).join('')).join('\n\n');
const generated = () => loreOf(state, words.title.trim() ? { title: words.title } : {});
const wordField = k => {
    const f = WORD_FIELDS[k];
    return `<div class="field"><label class="label" for="w-${k}">${f.label}</label>${f.rows
        ? `<textarea id="w-${k}" data-word="${k}" rows="${f.rows}"></textarea>` : `<input type="text" id="w-${k}" data-word="${k}">`}${f.hint ? `<p class="hint">${f.hint}</p>` : ''}</div>`;
};
const wordCheck = (k, label) => `<label class="field toggle" for="w-${k}"><input type="checkbox" id="w-${k}" data-word="${k}"><span class="label">${label}</span></label>`;
const wordsHTML = () => `<div class="fields">
    <p class="hint">An empty field keeps the generated text, shown in grey. A single “-” leaves that part blank. Click a text on the book to go to its field.</p>
    ${wordField('name')}
    <h3>Text</h3>
    ${wordField('title')}${wordField('subtitle')}${wordField('body')}
    <button type="button" class="btn small" id="w-start">Start from the generated text</button>
    <p class="warn" id="w-over" hidden>This text is too long for its page: the end runs off. Shorten it, or make the folio a scroll (Look), which grows with its text.</p>
    ${wordField('rubricLabel')}${wordField('rubric')}
    <div class="field"><span class="label">Table</span><div id="w-table"></div></div>
    ${wordCheck('hideTable', 'No table')}
    <div class="split only-book">${wordField('folioLeft')}${wordField('chapter')}</div><div class="not-upright">${wordField('marginal')}</div>
    <h3>Circle</h3>
    <div class="split only-book">${wordField('plateNumber')}${wordField('folioRight')}</div>${wordField('caption')}${wordField('captionNote')}
    <h3>For you</h3>
    ${wordField('note')}</div>`;
function renderWords() {
    for (const el of document.querySelectorAll('[data-word]')) {
        const v = words[el.dataset.word];
        if (el.type === 'checkbox') el.checked = v; else if (el.value !== v) el.value = v;
    }
    renderTable(); renderPlaceholders(); renderLook(); renderPage(); renderPuzzle();
}
function renderPlaceholders() {
    const L = generated();
    for (const k in WORD_FIELDS) if (WORD_FIELDS[k].gen) document.getElementById(`w-${k}`).placeholder = WORD_FIELDS[k].gen(L) || '';
    document.getElementById('w-start').hidden = !!words.body.trim();
}
function renderTable() {
    const input = (i, k, v) => `<input type="text" data-row="${i}" data-cell="${k}" value="${esc(v)}" aria-label="Row ${i + 1}, ${k}">`;
    document.getElementById('w-table').innerHTML = words.table.map((r, i) => `<div class="w-row">${input(i, 'label', r.label)}${input(i, 'value', r.value)}
        <button type="button" class="icon-btn sm" data-table="up" data-i="${i}"${i ? '' : ' disabled'} aria-label="Move row ${i + 1} up" title="Move up">${icon('up')}</button>
        <button type="button" class="icon-btn sm" data-table="del" data-i="${i}" aria-label="Remove row ${i + 1}" title="Remove">${icon('trash')}</button></div>`).join('')
        + `<button type="button" class="btn small" data-table="${words.table.length ? 'add' : 'own'}">${words.table.length ? 'Add a row' : 'Edit the generated table'}</button>`;
}
// show the part of the book a field writes
const PART_OF = { rubricLabel: 'rubric', hideTable: 'props' };
function showPart(k) { const id = PART_OF[k] || (WORD_FIELDS[k] || {}).on; if (id) document.querySelector(`[data-part="${id}"]`)?.scrollIntoView({ block: 'nearest' }); }

function bindWords(box) {
    box.addEventListener('input', e => {
        const el = e.target, k = el.dataset.word;
        if (k) words[k] = el.type === 'checkbox' ? el.checked : el.value;
        else if (el.dataset.cell) words.table[+el.dataset.row][el.dataset.cell] = el.value;
        renderLore(); send();
    });
    box.addEventListener('change', commit);     // one undo step per field
    box.addEventListener('focusin', e => showPart(e.target.dataset.cell ? 'hideTable' : e.target.dataset.word));
    box.addEventListener('click', e => {
        const b = e.target.closest('#w-start, [data-table]'); if (!b) return;
        const i = +b.dataset.i, t = words.table, act = b.dataset.table;
        if (!act) words.body = markup(generated());
        else if (act === 'own') { words.table = generated().props.map(([label, value]) => ({ label, value })); words.hideTable = false; }
        else if (act === 'add') t.push({ label: '', value: '' });
        else if (act === 'up') t.splice(i - 1, 0, t.splice(i, 1)[0]);
        else t.splice(i, 1);
        commit(); renderLore(); renderWords();
        if (!act) document.getElementById('w-body').focus();
        else (box.querySelector(act === 'up' ? `[data-row="${i - 1}"]` : '.w-row:last-of-type input') || box.querySelector('[data-table]')).focus();
    });
}

/* ---------- the painted folio ----------
   On top of each other: a canvas with the binding (or a scroll's shadow); on the sheet, a canvas (paper and
   text), the live circle, a canvas with the notes and the damage, and an SVG of handles; the rods of a scroll.
   Units: the sheet of folio-page.js. */
let tab = 'words', players = false;     // players: the players' copy is on show, and in the exports
let picked = null;                      // the note, mark or damage open in the Marks tab: its id
let pageWords = [], now = null, paintQueued = false, painting = false;   // now: the plan on show, and the part of it that is shown (v)
const Folio = Athenaeum.sigil.folio, { HANDS, INKS, MARKS, DAMAGE, STAMP_SHAPES, STAMP_DYES, linesOf, noteBox, bare, placed, unplace } = Athenaeum.sigil.marks;
const VIEWS = { both: 'spread', text: 'verso', circle: 'recto' };
function startPainted() {
    const box = $new('<div class="painted" role="group" aria-label="The folio"><canvas class="mount"></canvas><div class="sheet"><canvas class="paper"></canvas><canvas class="over"></canvas><svg class="tools"></svg></div><canvas class="rods"></canvas></div>');
    document.querySelector('.book').after(box);
    box.querySelector('.paper').after($('plate'));
    let resized; new ResizeObserver(() => { clearTimeout(resized); resized = setTimeout(paint, now ? 120 : 0); }).observe(box);   // (while the divider moves, the page is only stretched)
    document.fonts.addEventListener?.('loadingdone', paint);
    bindSheet(box);
}
function paint() {
    if (paintQueued || !folioId) return; paintQueued = true;
    requestAnimationFrame(async () => {
        if (painting) { paintQueued = false; setTimeout(paint, 30); return; }
        paintQueued = false; painting = true;
        try { await paintNow(); } finally { painting = false; }
    });
}
async function paintNow() {
    const view = document.body.dataset.pages, p = await Folio.plan(shown(), words);
    // a book fits in the window; an upright scroll is read from top to bottom, and one half alone is larger
    const v = Folio.stand(document.querySelector('.painted'), p, VIEWS[view], { behind: getComputedStyle(document.body).backgroundColor, widest: (W, H) => (view !== 'both' ? '1000px' : p.g.stacked ? '800px' : `calc((100vh - 112px) * ${(W / H).toFixed(4)})`) });
    if (!v) return;
    now = { ...p, v }; pageWords = p.L.words; $('w-over').hidden = !p.L.over; renderHandles();
}
// The texts of the page that can be clicked: the field each belongs to, and where it stands
function partsOf({ g, L }) {
    const field = { title: 'title', subtitle: 'subtitle', body: 'body', rubric: 'rubric', table: 'hideTable' }, out = [];
    for (const k in field) { const b = pageWords.filter(w => w.part === k); if (!b.length) continue;
        const x = Math.min(...b.map(w => w.x)), y = Math.min(...b.map(w => w.y - w.s * .8)); out.push([field[k], x - 6, y - 4, Math.max(...b.map(w => w.x + w.w)) - x + 12, Math.max(...b.map(w => w.y + w.s * .3)) - y + 8]); }
    const low = g.plate.y + g.plate.size, x = g.plate.x + 103, m = words.wideMargin ? 150 : 0;
    if (g.shape === 'book') out.push(['folioLeft', 96, 78, 230, 40], ['chapter', 480, 78, 424, 40], ['plateNumber', 1096, 78, 330, 40], ['folioRight', 1674, 78, 230, 40]);
    if (!g.stacked) out.push(['marginal', 88 + m, 440, 34, 534], ['caption', x, low + 34, 600, 60], ['captionNote', x, low + 98, 600, 36]);
    else if (L.capTitle === L.titleLa) out.push(['captionNote', x, low + 12, 600, 40]);
    else out.push(['caption', x, low + 20, 600, 66], ['captionNote', x, low + 90, 600, 36]);
    return out;
}
const at = v => Math.round(v);
function renderHandles() {
    const { g, v } = now, grips = [], gaps = [];
    if (tab === 'page') {
        words.damage.map(d => placed(g, d)).forEach(d => { const c = d.id === picked ? ' on' : '', round = ['hole', 'water', 'blot'].includes(d.kind); grips.push(`<circle class="grip${c}" data-grip="${esc(d.id)}" cx="${d.x}" cy="${d.y}" r="${round ? Math.max(24, d.size) : 26}"><title>${DAMAGE[d.kind]}: drag it</title></circle>`); });
        words.marks.filter(m => m.kind === 'note' || m.kind === 'stamp').map(m => placed(g, m)).forEach(m => {
            const b = noteBox(m), c = m.id === picked ? ' on' : '';
            grips.push(`<rect class="grip${c}" data-grip="${esc(m.id)}" x="${at(b.x - b.w / 2 - 8)}" y="${at(b.y - b.h / 2 - 5)}" width="${at(b.w + 16)}" height="${at(b.h + 10)}" transform="rotate(${m.rot} ${at(b.x)} ${at(b.y)})"><title>Drag the ${m.kind}</title></rect>`);
            if (m.kind === 'note' && m.end !== 'none' && c) grips.push(`<circle class="knob" data-tip="${esc(m.id)}" cx="${m.tx}" cy="${m.ty}" r="15"><title>What it points at: drag it</title></circle>`);
        });
    }
    if (tab === 'puzzle' && !players) state.rings.filter(r => r.visible && words.gaps.rings[r.id] !== true).forEach(r => {
        const { x, y, size } = g.plate, k = size / (2 * halfWidth(state)), out = new Set(words.gaps.rings[r.id] || []);
        signSpots(r).forEach(q => gaps.push(`<circle class="gap${out.has(q.i) ? ' on' : ''}" data-gap="${esc(r.id)}" data-sign="${q.i}" cx="${f2(x + size / 2 + q.x * k)}" cy="${f2(y + size / 2 + q.y * k)}" r="${f2(q.r * k + 4)}"/>`));
    });
    const svg = document.querySelector('.painted .tools'); svg.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`);
    svg.innerHTML = partsOf(now).map(([k, x, y, w, h]) => `<rect class="part" data-part="${PART_OF[k] || WORD_FIELDS[k].on}" data-field="${k}" x="${at(x)}" y="${at(y)}" width="${at(w)}" height="${at(h)}" rx="4"/>`).join('') + grips.join('') + gaps.join('');
}
/* Pointer on the pages: drag a handle; drag over words to mark them; click a text to go to its field */
function bindSheet(box) {
    let d = null;
    const place = e => { const r = box.querySelector('.sheet').getBoundingClientRect(), { v } = now; return [v.x + (e.clientX - r.left) / r.width * v.w, v.y + (e.clientY - r.top) / r.height * v.h]; };   // in the units of the sheet
    const wordAt = ([x, y], loose) => { let best = -1, far = loose ? 1e9 : 14; pageWords.forEach((w, i) => { const dx = Math.max(w.x - x, 0, x - w.x - w.w), dy = Math.max(w.y - w.s * .8 - y, 0, y - w.y - w.s * .3), f = Math.hypot(dx, dy * 3); if (f < far) { far = f; best = i; } }); return best; };
    const mark = () => { box.querySelectorAll('.words-on').forEach(n => n.remove()); if (!d || d.to < 0) return;
        const svg = box.querySelector('.tools'), [a, b] = [Math.min(d.word, d.to), Math.max(d.word, d.to)];
        pageWords.slice(a, b + 1).forEach(w => { const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect'); for (const [k, v] of Object.entries({ class: 'words-on', x: w.x - 4, y: w.y - w.s * .82, width: w.w + 8, height: w.s * 1.12 })) r.setAttribute(k, v); svg.append(r); }); };
    box.addEventListener('pointerdown', e => {
        if (e.button || !now) return; closeWordTools();
        const grip = e.target.closest('[data-grip], [data-tip]'), q = place(e);
        if (grip) {
            const id = grip.dataset.grip || grip.dataset.tip, it = thing(id), tip = !!grip.dataset.tip; pick(id);
            d = { it, keys: tip ? ['tx', 'ty'] : ['x', 'y'], q, moved: false }; const from = placed(now.g, it); d.from = d.keys.map(k => from[k]);
        } else if (e.target.closest('[data-gap]')) return;
        else { const w = wordAt(q); if (w < 0) return; d = { word: w, to: -1, q }; }
        box.setPointerCapture(e.pointerId); e.preventDefault();
    });
    box.addEventListener('pointermove', e => {
        if (!d) return; const q = place(e);
        if (d.it) { d.moved = true; const { g } = now, [x, y] = unplace(g, ...[g.W - 1, g.H].map((most, i) => Math.max(0, Math.min(most, d.from[i] + q[i] - d.q[i])))); d.it[d.keys[0]] = x; d.it[d.keys[1]] = y; paint(); return; }
        if (d.to < 0 && Math.hypot(q[0] - d.q[0], q[1] - d.q[1]) < 12) return;
        d.to = wordAt(q, true); mark();
    });
    const end = e => {
        if (!d) return; const was = d; d = null;
        if (was.it) { if (was.moved) { commit(); renderPage(); } return; }
        if (was.to >= 0 && e.type === 'pointerup') { wordTools(Math.min(was.word, was.to), Math.max(was.word, was.to), e); return; }
        if (e.type === 'pointerup') toField(document.elementsFromPoint(e.clientX, e.clientY).find(n => n.dataset && n.dataset.field));
    };
    box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
    box.addEventListener('click', e => {
        const g = e.target.closest('[data-gap]'); if (g) { toggleSign(g.dataset.gap, +g.dataset.sign); return; }
        if (e.target.dataset.field && wordAt(place(e)) < 0) toField(e.target);   // running heads, captions
    });
}
function toField(el) {
    if (!el) return; const k = el.dataset.field; showTab('words');
    (k === 'hideTable' ? document.querySelector('#w-table input, #w-table button') : document.getElementById(`w-${k}`)).focus();
}

/* ---------- marks on words ---------- */
function closeWordTools() { document.querySelector('.word-tools')?.remove(); document.querySelectorAll('.words-on').forEach(n => n.remove()); }
function wordTools(a, b, e) {
    const text = pageWords.slice(a, b + 1).map(w => w.t).join(' '), one = text.split(/\s+/).map(bare).filter(Boolean); if (!one.length) { closeWordTools(); return; }
    // which of the places where these words stand together
    const all = [], from = []; pageWords.forEach((w, i) => w.t.split(/\s+/).forEach(t => { if (bare(t)) { all.push(bare(t)); from.push(i); } }));
    let nth = 0; for (let i = 0; i < all.length && from[i] < a; i++) if (one.every((w, j) => all[i + j] === w)) nth++;
    const box = $new(`<div class="word-tools" role="toolbar" aria-label="Mark these words">${[...Object.entries(MARKS), ['note', 'Note']].map(([k, l]) => `<button type="button" class="btn small" data-mark="${k}">${({ underline: 'Underline', double: 'Twice', strike: 'Cross out', loop: 'Ring' })[k] || l}</button>`).join('')}</div>`);
    document.body.append(box);
    box.style.left = `${Math.max(6, Math.min(innerWidth - box.offsetWidth - 6, e.clientX - box.offsetWidth / 2))}px`; box.style.top = `${Math.max(6, e.clientY - box.offsetHeight - 18)}px`;
    box.onclick = async ev => {
        const k = ev.target.closest('[data-mark]')?.dataset.mark; if (!k) return; closeWordTools();
        if (k === 'note') { // the words underlined, and the note in the margin with an arrow to their line
            words.marks.push({ id: uid(), kind: 'underline', words: text, nth, above: '', ...lastHand() });
            if (!words.wideMargin) { words.wideMargin = true; await paintNow(); }
            const w = pageWords[a] || {}, x = Math.min(...pageWords.filter(q => q.part === w.part).map(q => q.x)), [tx, ty] = unplace(now.g, x - 10, w.y - w.s * .3);
            addNote({ x: tx < 1000 ? 78 : 1078, y: Math.max(20, ty - 60), end: 'arrow', tx, ty }); return; }
        const m = { id: uid(), kind: k, words: text, nth, above: '', ...lastHand() }; words.marks.push(m); picked = m.id; commit(); showTab('page'); paint();
    };
    setTimeout(() => addEventListener('pointerdown', function off(x) { if (!x.target.closest('.word-tools')) closeWordTools(); removeEventListener('pointerdown', off, true); }, true));
}

/* ---------- the Marks tab: a second hand, stamps, and damage ---------- */
const thing = id => [...words.marks, ...words.damage].find(x => x.id === id);
const lastHand = () => { const m = words.marks.filter(x => x.hand).pop(); return { hand: m ? m.hand : 'scholar', ink: m ? m.ink : Folio.dark(words) ? 'chalk' : 'sepia' }; };
function addNote(o = {}) {
    if (!words.marks.some(m => m.kind === 'note' && m.x < 1000)) words.wideMargin = true;     // room for the first one
    const n = words.marks.filter(m => m.kind === 'note').length, m = { id: uid(), kind: 'note', text: '', x: 78, y: 330 + n * 150 % 700, w: 190, size: 34, rot: -2, ...lastHand(), end: 'none', tx: 420, ty: 700, rx: 60, ry: 60, ...o };
    words.marks.push(m); picked = m.id; commit(); showTab('page'); paint(); document.getElementById('p-text').focus();
}
const DAMAGE_START = { stamp: { x: 1790, y: 1230 },  corner: { x: 1860, y: 1290 }, edge: { x: 1900, y: 420, size: 760 }, strip: { x: 500, y: 760, size: 70, rot: -4 }, hole: { x: 1330, y: 480, size: 60 }, water: { x: 620, y: 1080, size: 190 }, blot: { x: 700, y: 560, size: 60 } };
// a scroll has other edges than a book, and a text as long as it needs
const startOf = kind => { const low = now.g.leaves[0].h; return { ...DAMAGE_START[kind], ...(now.g.stacked ? { corner: { x: 880, y: low - 120 }, edge: { x: 900, y: 300, size: 620 }, strip: { x: 500, y: 330 }, water: { x: 640, y: low - 260 }, stamp: { x: 800, y: low - 130 } } : now.g.shape === 'long' ? { edge: { x: 1500, y: 1335 } } : {})[kind] }; };
function pick(id) { if (picked === id) return; picked = id; renderPage(); paint(); }
const PAGE_FIELDS = {
    note: () => [['text', 'What it says', 'area'], ['hand', 'Hand', HANDS], ['ink', 'Ink', INKS], ['size', 'Size', 16, 90], ['w', 'Longest line', 60, 900], ['rot', 'Tilt', -90, 90, '°'], ['end', 'Points with', { none: 'Nothing', arrow: 'An arrow', ring: 'A ring drawn round it' }]],
    mark: () => [['kind', 'Mark', MARKS], ['above', 'Written above instead', 'text'], ['hand', 'Hand', HANDS], ['ink', 'Ink', INKS]],
    corner: () => [], edge: () => [['size', 'Length', 160, 1700]], strip: () => [['size', 'Width', 16, 420], ['rot', 'Tilt', -90, 90, '°']],
    stamp: () => [['top', 'Around it, above', 'text'], ['line1', 'In the middle', 'text'], ['line2', 'Second line', 'text'], ['bottom', 'Around it, below', 'text'], ['shape', 'Shape', STAMP_SHAPES], ['dye', 'Ink', STAMP_DYES], ['size', 'Size', 90, 520], ['rot', 'Tilt', -90, 90, '°']],
    hole: () => [['size', 'Size', 16, 400]], water: () => [['size', 'Size', 40, 700], ['force', 'Ink washed away', 20, 100, '%']], blot: () => [['size', 'Size', 10, 300]],
};
const TIPS = { corner: 'Drag its handle: the tear passes through it.', edge: 'Drag its handle: the fire comes from the nearest edge, as far as the handle.', strip: 'Drag its handle to move the tear.' };
const pageHTML = () => `<div class="fields">
    <h3 style="border:0;padding-top:0">A second hand</h3>
    <p class="hint">Drag over words on the page to underline them, cross them out, ring them or write a note.</p>
    <div class="btn-pair"><button type="button" class="btn small" data-page="note">${icon('plus')}Add a note</button>
    <button type="button" class="btn small" data-page="stamp">${icon('plus')}Add a stamp</button></div>
    <ul class="things" id="p-marks"></ul>
    ${wordCheck('wideMargin', 'Wide margin for the notes')}
    <h3>Damage</h3>
    <p class="hint">What it covers is gone from every picture, PDF and handout.</p>
    <div class="adders">${Object.entries(DAMAGE).map(([k, l]) => `<button type="button" class="btn small" data-damage="${k}">${l}</button>`).join('')}</div>
    <ul class="things" id="p-damage"></ul></div>`;
function pageFields(it) {
    const list = PAGE_FIELDS[it.kind] || PAGE_FIELDS.mark, fs = list();
    if (it.kind === 'note' && it.end === 'ring') fs.push(['rx', 'Ring, width', 14, 460], ['ry', 'Ring, height', 14, 460]);
    return `<div class="thing-fields fields">${TIPS[it.kind] ? `<p class="hint">${TIPS[it.kind]}</p>` : ''}${fs.map(([k, l, a, max, unit = '']) => {
        const id = `p-${k}`, v = it[k];
        if (a === 'area') return `<div class="field"><label class="label" for="${id}">${l}</label><textarea id="${id}" data-thing="${k}" rows="3">${esc(v)}</textarea></div>`;
        if (a === 'text') return `<div class="field"><label class="label" for="${id}">${l}</label><input type="text" id="${id}" data-thing="${k}" value="${esc(v || '')}"></div>`;
        if (typeof a === 'object') return `<div class="field"><label class="label" for="${id}">${l}</label><select id="${id}" data-thing="${k}">${Object.entries(a).map(([o, x]) => `<option value="${o}"${o === v ? ' selected' : ''}>${esc(x.label || (Array.isArray(x) ? x[0] : x))}</option>`).join('')}</select></div>`;
        return `<div class="field"><div class="field-top"><label class="label" for="${id}">${l}</label><span class="field-val" id="${id}-v">${v}${unit}</span></div><input type="range" id="${id}" data-thing="${k}" data-unit="${unit}" min="${a}" max="${max}" value="${v}"></div>`; }).join('')}
        ${DAMAGE[it.kind] ? `<button type="button" class="btn small" data-page="again" style="justify-self:start">${icon('dice')}Another shape</button>` : ''}</div>`;
}
let renderPage = () => {
    $('w-wideMargin').checked = words.wideMargin;
    const row = (it, label, sum, lost) => `<li><div class="thing${it.id === picked ? ' on' : ''}" data-id="${esc(it.id)}"><button type="button" data-page="pick" aria-expanded="${it.id === picked}">${label} <small${lost ? ' class="lost"' : ''}>${esc(sum)}</small></button><button type="button" class="icon-btn sm" data-page="del" aria-label="Remove" title="Remove">${icon('trash')}</button></div>${it.id === picked ? pageFields(it) : ''}</li>`;
    $('p-marks').innerHTML = words.marks.map(m => { if (m.kind === 'note') return row(m, 'Note', m.text.replace(/\s+/g, ' ') || (m.end === 'none' ? 'empty' : 'no words')); if (m.kind === 'stamp') return row(m, 'Stamp', [m.top, m.line1, m.line2, m.bottom].filter(Boolean).join(' · ') || 'empty'); const lost = pageWords.length && !linesOf(m, pageWords); return row(m, MARKS[m.kind], lost ? `“${m.words}” is not on the page any more` : `“${m.words}”`, lost); }).join('');
    $('p-damage').innerHTML = words.damage.map(d => row(d, DAMAGE[d.kind], `by the ${d.x < 1000 ? 'text' : 'circle'}${d.kind === 'strip' || d.kind === 'edge' || d.kind === 'corner' ? '' : ` · size ${d.size}`}`)).join('');
};
renderPage = keepFocusIn(renderPage);
// a redrawn list: the keyboard stays on the same control
function keepFocusIn(fn) { return () => { const a = document.activeElement, id = a && a.closest('.studio-tab') ? a.id : '', at = id && a.selectionStart; fn(); const b = id && document.getElementById(id); if (b && b !== document.activeElement) { b.focus({ preventScroll: true }); try { if (at != null) b.setSelectionRange(at, at); } catch (e) { } } }; }
function bindPage(box) {
    box.addEventListener('click', e => {
        const dmg = e.target.closest('[data-damage]')?.dataset.damage, act = e.target.closest('[data-page]')?.dataset.page, id = e.target.closest('[data-id]')?.dataset.id;
        if (dmg) { const d = { id: uid(), kind: dmg, size: 60, rot: 0, force: 90, seed: randomSeed(), ...startOf(dmg) }; words.damage.push(d); picked = d.id; }
        else if (act === 'note') { addNote(); return; }
        else if (act === 'stamp') { const m = { id: uid(), kind: 'stamp', top: 'ATHENÆUM', line1: 'LIBRARY', line2: '', bottom: 'RUNEBRIDGE', shape: 'round', dye: Folio.dark(words) ? 'white' : 'violet', size: 210, rot: -12, ...startOf('stamp') }; words.marks.push(m); picked = m.id; }
        else if (act === 'pick') { picked = picked === id ? null : id; renderPage(); paint(); return; }
        else if (act === 'del') { words.marks = words.marks.filter(m => m.id !== id); words.damage = words.damage.filter(d => d.id !== id); }
        else if (act === 'again') thing(picked).seed = randomSeed();
        else return;
        commit(); renderPage(); paint();
    });
    box.addEventListener('input', e => {
        const el = e.target; if (el.dataset.word) { words[el.dataset.word] = el.checked; paint(); send(); return; }
        const k = el.dataset.thing, it = k && thing(picked); if (!it) return;
        it[k] = el.type === 'range' ? +el.value : el.value; if (el.type === 'range') $(`${el.id}-v`).textContent = el.value + el.dataset.unit;
        if (el.tagName === 'SELECT') renderPage(); else if (k === 'text') box.querySelector('.thing.on small').textContent = el.value.replace(/\s+/g, ' ');
        paint(); send();
    });
    box.addEventListener('change', commit);
}

/* ---------- the Puzzle tab: what the players' copy leaves out ---------- */
// what is really missing: only of rings that are still there; null when nothing is
function gapsNow() {
    const rings = {}; for (const r of state.rings) { const v = words.gaps.rings[r.id]; if (!r.visible || !v) continue;
        if (v === true) rings[r.id] = true; else { const ok = new Set(signsOf(r).map(q => q.i)), list = v.filter(i => ok.has(i)); if (list.length) rings[r.id] = list; } }
    return Object.keys(rings).length ? { look: words.gaps.look, rings } : null;
}
const puzzleHTML = () => `<div class="fields">
    <p class="hint">Click signs and letters on the circle to take them out of the players’ copy, or tick a whole ring below. This folio keeps everything: it is your solution.</p>
    <label class="field toggle" for="z-players"><input type="checkbox" id="z-players" data-players><span class="label">See the players’ copy, and export it</span></label>
    <div class="field"><label class="label" for="z-look">In place of a missing sign</label><select id="z-look">${BLANKS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></div>
    <div class="adders"><button type="button" class="btn small" data-puzzle="lot">${icon('dice')}Three by lot</button><button type="button" class="btn small" data-puzzle="none">Put all back</button></div>
    <h3>Rings</h3><div id="z-rings"></div>
    <h3>What is missing</h3><div id="z-answers"></div></div>`;
function toggleSign(id, i) {
    const list = new Set(words.gaps.rings[id] === true ? [] : words.gaps.rings[id] || []); list.has(i) ? list.delete(i) : list.add(i);
    if (list.size) words.gaps.rings[id] = [...list].sort((a, b) => a - b); else delete words.gaps.rings[id];
    commit(); renderPlate();
}
// The names of what is missing, ring by ring. An inscription also gives its words
function answers() {
    const g = gapsNow(); if (!g) return [];
    return state.rings.filter(r => g.rings[r.id]).map(r => {
        const all = signsOf(r), v = g.rings[r.id], gone = v === true ? all : all.filter(q => v.includes(q.i)), insc = r.type === 'inscription';
        return { label: TYPES[r.type].label, whole: v === true, names: insc ? [r.p.text] : [...new Set(gone.map(q => q.name))], letters: insc && v !== true ? gone.map(q => q.name).join(' ') : '' };
    });
}
function renderPuzzle() {
    if (!$('z-rings')) return;
    document.querySelectorAll('[data-players]').forEach(el => { el.checked = players; el.disabled = !players && !gapsNow(); });
    $('z-look').value = words.gaps.look;
    const a = document.activeElement?.id;
    $('z-rings').innerHTML = state.rings.filter(r => r.visible && r.type !== 'wear').map(r => { const v = words.gaps.rings[r.id], n = signsOf(r).length, some = Array.isArray(v) && v.length;
        return `<div class="gap-row"><span><span class="ring-name">${esc(TYPES[r.type].label)}</span><span class="ring-sum">${esc(TYPES[r.type].sum(r.p))}</span></span>
            ${n > 1 ? `<label for="z-s-${r.id}"><input type="checkbox" id="z-s-${r.id}" data-signs="${r.id}" ${v === true ? 'disabled' : ''} ${some && v.length >= n ? 'checked' : ''}>All signs</label>` : '<span></span>'}
            <label for="z-w-${r.id}"><input type="checkbox" id="z-w-${r.id}" data-whole="${r.id}" ${v === true ? 'checked' : ''}>Whole</label></div>`; }).join('');
    if (a && a.startsWith('z-')) document.getElementById(a)?.focus({ preventScroll: true });
    const list = answers();
    // the DM's own words are printed as they are: do they give it away?
    const said = ` ${['title', 'subtitle', 'body', 'rubric', 'rubricLabel', 'caption', 'captionNote', 'marginal', 'chapter', 'plateNumber'].map(k => words[k]).concat(words.hideTable ? [] : words.table.map(r => `${r.label} ${r.value}`), words.marks.map(m => ['text', 'above', 'top', 'line1', 'line2', 'bottom'].map(k => m[k] || '').join(' '))).join(' ').split(/\s+/).map(bare).join(' ')} `;
    const told = [...new Set(list.flatMap(x => x.names))].filter(n => { const t = n.split(/\s+/).map(bare).filter(Boolean).join(' '); return t.length > 2 && said.includes(` ${t} `); });
    const seed = state.seed && list.length && said.includes(` ${bare(state.seed)} `);
    $('z-answers').innerHTML = list.length ? `${told.length ? `<p class="warn">Your own text names ${told.map(n => `“${esc(n)}”`).join(', ')}: players will read it. The generated text leaves out what is missing.</p>` : ''}${seed ? '<p class="warn">Your own text gives the seed: with it, anyone can draw the whole circle again.</p>' : ''}
        <ul class="things">${list.map(x => `<li class="thing"><span>${esc(x.label)}${x.whole ? ', the whole ring' : ''}: <small>${esc(x.names.join(', '))}${x.letters ? ` (${esc(x.letters)})` : ''}</small></span></li>`).join('')}</ul>` : '<p class="hint">Nothing yet.</p>';
}
function bindPuzzle(side) {
    side.addEventListener('change', e => {
        const el = e.target, g = words.gaps.rings;
        if ('players' in el.dataset) { players = el.checked; renderPlate(); renderLore(); renderStates(); return; }
        if (el.id === 'z-look') words.gaps.look = el.value;
        else if (el.dataset.whole) { if (el.checked) g[el.dataset.whole] = true; else delete g[el.dataset.whole]; }
        else if (el.dataset.signs) { const r = state.rings.find(x => x.id === el.dataset.signs); if (el.checked) g[r.id] = signsOf(r).map(q => q.i); else delete g[r.id]; }
        else return;
        commit(); renderPlate(); renderLore();
    });
    side.addEventListener('click', e => {
        const act = e.target.closest('[data-puzzle]')?.dataset.puzzle; if (!act) return;
        words.gaps.rings = {};
        if (act === 'lot') { const all = state.rings.filter(r => r.visible).flatMap(r => signsOf(r).map(q => [r.id, q.i])); for (let n = 0; n < 3 && all.length; n++) { const [[id, i]] = all.splice(Math.floor(Math.random() * all.length), 1); (words.gaps.rings[id] = words.gaps.rings[id] || []).push(i); } }
        else players = false;
        commit(); renderPlate(); renderLore();
    });
}

/* ---------- the Look tab: the choices of a Library book (book-fields.js) ---------- */
const lookFields = Athenaeum.bookFields({
    $: (s, box = document) => box.querySelector(s), $$: (s, box = document) => [...box.querySelectorAll(s)], esc, toast: m => toast(m), loadThumbs() { }, thumbUrl: async src => src, text: x => x,
    record: () => (folioId ? { ...words, kind: 'Folio', id: folioId, body: words.body.trim() && words.body.trim() !== '-' ? words.body : markup(generated()) } : null),
    getAt: (o, path) => path.reduce((a, k) => a?.[k], o), setAt: (o, [k], v) => { words[k] = v ?? ''; }, pathAttr: path => esc(JSON.stringify(path)),
    fieldAt: ([k]) => FIELDS[k], enumOpts: f => Athenaeum.schema.enums[f.enum],
    edited: () => { commit(); renderPlate(); renderLore(); renderBinding(); renderLook(); },
});
const lookHTML = () => `<div class="fields">${LOOK.map(k => `<div class="field" id="l-${k}"><span class="label">${FIELDS[k].label}</span>${lookFields.html(FIELDS[k], [k])}${FIELDS[k].help ? `<p class="hint">${FIELDS[k].help}</p>` : ''}</div>`).join('')}</div>`;
function renderLook() {
    if (tab === 'look') lookFields.fill();   // (its letters are drawn by the graphics card: not before they are looked at)
    const shape = words.shape || 'book'; document.body.dataset.shape = shape;
    $('l-pageInitial').hidden = Athenaeum.bookPages.styleOf({ ...words, kind: 'Folio' }).pageCaps !== 'illuminated';
}

/* ---------- layout: the folio, and one panel of tabs beside it ---------- */
function saidSaved(msg) {
    const b = $('dash-save'); b.textContent = 'Saved'; b.title = msg;
    clearTimeout(saidSaved.t); saidSaved.t = setTimeout(() => { b.textContent = 'Save'; b.title = 'Ctrl S'; }, 1800);
}
function showSub(id) { document.body.dataset.sub = id; document.querySelectorAll('[data-sub]').forEach(b => b.tagName === 'BUTTON' && b.setAttribute('aria-pressed', String(b.dataset.sub === id))); }
function sideShown(on) { document.body.classList.toggle('no-side', !on); const b = $('btn-side'); b.querySelector('span').textContent = on ? 'Hide tools' : 'Show tools'; b.setAttribute('aria-label', on ? 'Hide the tools' : 'Show the tools'); b.setAttribute('aria-pressed', String(!on)); }
function showTab(id) {
    if (folioId) sideShown(true);
    tab = id; document.body.dataset.tab = id; if (id === 'look' && folioId) renderLook();
    for (const [t] of TABS) {
        document.getElementById(`tab-${t}`).hidden = t !== id;
        document.querySelector(`.studio-side [data-tab="${t}"]`).setAttribute('aria-pressed', String(t === id));
    }
    if (folioId) { renderPlate(); if (id === 'page') renderPage(); }
}
function startStudio() {
    document.body.style.visibility = 'hidden';      // until the folio arrives
    document.body.classList.replace('has-site-chrome', 'studio');
    document.head.append($new(`<style>
        .studio .site-header,.studio #header-placeholder,.studio #footer-placeholder,.studio #mobile-orb-menu,.studio .sigil-note,.studio .brand{display:none}
        .studio .topbar{position:sticky;top:0;height:50px;padding:0 12px;gap:10px;justify-content:space-between;flex-wrap:nowrap}
        .dash{display:flex;align-items:center;gap:8px;flex:none;font:600 14px Manrope,sans-serif;color:var(--text)}
        .dash button{height:34px;padding:0 13px;border:1px solid transparent;border-radius:4px;background:#37443c;color:inherit;font:inherit;white-space:nowrap;cursor:pointer}
        .dash button:hover{background:#425148}
        .dash #dash-more{width:34px;padding:0;letter-spacing:1px}
        .dash #dash-save{width:72px;padding:0}   /* the same with “Saved” */
        .dash #dash-save.on{background:#e9c176;color:#1d1604}
        .dash b{max-width:22vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:17px}
        .dash i{width:7px;height:7px;border-radius:50%;background:#e9c176;visibility:hidden}
        .dash i.on{visibility:visible}
        .studio .topbar :is(.btn,.seg button){white-space:nowrap}
        .studio .topbar .btn{padding:8px 10px;letter-spacing:.06em}
        .studio .topbar>*{order:0}
        .studio .topbar .seedbox{width:auto;flex-wrap:nowrap;min-width:0}
        .studio .topbar .seedbox input#seed{width:11em;flex:0 1 auto;min-width:5em;padding:6px 8px}
        .studio .topbar .tools>.seg{margin:0 4px}
        .studio .topbar .tools>.seg button{padding:7px 10px}
        .studio .workspace{grid-template-columns:minmax(0,1fr) 14px var(--side,clamp(334px,29vw,474px));gap:0 4px;padding:12px 0 12px 14px}
        .studio .divider{position:sticky;top:62px;height:calc(100vh - 74px)}
        .studio.no-side .workspace{grid-template-columns:minmax(0,1fr);padding-right:14px}
        .studio.no-side :is(.studio-side,.divider){display:none}
        .studio .book-cover{padding:0;background:none;box-shadow:none}
        .studio .book-cover::before{display:none}
        .studio .bookcol{grid-column:auto;order:0}
        .studio .below{padding-bottom:16px}
        .studio .lower{grid-template-columns:1fr}
        .studio-side{position:sticky;top:62px;height:calc(100vh - 74px);margin-right:14px;display:flex;flex-direction:column}
        .studio-side>.seg{flex:none;margin-bottom:14px}
        .studio-tab{flex:1;min-height:0;overflow-y:auto;margin-right:-10px;padding:2px 10px 2px 2px;scrollbar-width:thin;scrollbar-color:var(--line) transparent}
        .studio-tab .panel{background:none;border:0;box-shadow:none;padding:0}
        .studio-tab .panel+.panel{margin-top:22px}
        .studio-tab h3{font-family:var(--f-title);font-weight:400;font-size:19px;color:var(--gold-bright);padding-top:12px;border-top:1px solid var(--line)}
        .studio-tab .hint{margin:0;font-size:14px;color:var(--muted)}
        .studio-tab textarea{resize:vertical;line-height:1.4}
        .studio-tab ::placeholder{color:var(--faint);opacity:1}
        .studio-tab .ring-list{max-height:270px;overflow-y:auto;scrollbar-width:thin;scrollbar-color:var(--line) transparent}
        .studio-tab .arch-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
        .studio-tab .arch .thumb{width:100%}
        .studio-tab .binding{background:none;border-width:1px 0 0;border-radius:0;padding:16px 0 0;margin-top:16px}
        .studio-tab .swatch-group{grid-template-columns:1fr}
        .studio-tab .swatch-group .seg{width:100%}
        .studio-tab .swatch-group .seg button{padding:8px 6px;font-size:11px;letter-spacing:.03em;white-space:normal}
        .studio-tab .school-pick{margin:4px 0 0;width:100%}
        .studio-tab .school-pick select{flex:1;min-width:0}
        .studio{--ink:var(--text);--ink-dim:#cfcab4;--field:#0f1813;--line-2:#41584a;--btn:#263a2d;--r:4px;--fs-s:13.5px}
        #tab-look .fields{gap:20px}
        #tab-look .muted{color:var(--muted)}
        #tab-look .book-field .btn{padding:7px 10px;letter-spacing:.03em;text-transform:none}
        #tab-look .seg .on{background:rgba(63,158,106,.2);color:var(--green-bright)}
        #tab-look .initial-tools{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
        #tab-look .initial-tools input{flex:1 1 200px;min-width:0;padding:7px 9px;border:1px solid var(--line);border-radius:4px;background:var(--field)}
        .studio-tab [hidden],body:not([data-shape="book"]) .only-book,body[data-shape="scroll"] .not-upright{display:none!important}
        body:not([data-sub="rings"]) .sub-rings,body:not([data-sub="style"]) .sub-style{display:none}
        .sub-seg{margin-bottom:16px}
        #w-start,#w-table>.btn{justify-self:start}
        #w-start[hidden]{display:none}
        #w-table{display:grid;gap:6px}
        .w-row{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr) auto auto;gap:4px;align-items:center}
        .studio .book{display:none}
        .studio .studio-side>.seg button{padding:8px 2px;font-size:11px;letter-spacing:.03em}
        .sheet svg.tools{pointer-events:none}
        .sheet svg.tools>*{pointer-events:all}
        .part{fill:transparent;stroke:transparent;stroke-width:2;stroke-dasharray:6 5;cursor:text}
        .part:hover{stroke:rgba(138,106,38,.7)}
        .words-on{fill:rgba(63,158,106,.28);pointer-events:none!important}
        .grip{fill:rgba(201,162,74,.10);stroke:#8a6a26;stroke-width:2.5;stroke-dasharray:9 7;cursor:grab}
        .grip.on{stroke:#1d7a4a;fill:rgba(63,158,106,.16)}
        .knob{fill:#f8efd9;stroke:#1d7a4a;stroke-width:5;cursor:grab}
        .gap{fill:transparent;stroke:rgba(154,43,29,0);stroke-width:3;cursor:pointer}
        .gap:hover{stroke:rgba(154,43,29,.75)}
        .gap.on{fill:rgba(239,226,192,.82);stroke:#9a2b1d;stroke-dasharray:5 5}
        body:not([data-tab="page"]) .grip,body:not([data-tab="page"]) .knob,body:not([data-tab="puzzle"]) .gap{display:none}
        body[data-tab="page"] .plate,body[data-tab="puzzle"] .plate{pointer-events:none}
        .word-tools{position:fixed;z-index:30;display:flex;gap:2px;padding:4px;border-radius:5px;background:#1a281f;border:1px solid var(--gold);box-shadow:0 8px 24px rgba(0,0,0,.5)}
        .word-tools .btn{border-color:transparent;letter-spacing:.03em;text-transform:none;white-space:nowrap}
        .adders{display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:6px}
        .adders .btn{letter-spacing:.03em;padding:7px 4px;text-transform:none}
        .things{list-style:none;margin:0;padding:0;display:grid;gap:4px}
        .thing{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;align-items:center;padding:4px 4px 4px 10px;border-radius:4px;background:rgba(255,255,255,.02);border-left:3px solid transparent}
        .thing.on{border-left-color:var(--gold);background:rgba(201,162,74,.09)}
        .thing>button:first-child{all:unset;cursor:pointer;min-width:0;padding:4px 0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .thing>button:first-child:focus-visible{outline:2px solid var(--gold-bright);outline-offset:2px}
        .thing small{color:var(--muted);font-size:14px}
        .thing .lost{color:#e8897a}
        .thing-fields{padding:8px 4px 12px 12px;border-left:3px solid var(--gold)}
        .studio-tab .warn{margin:0;padding:8px 10px;border-radius:4px;border:1px solid #a5563f;background:rgba(165,86,63,.14);font-size:15px}
        .gap-row{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:4px 12px;align-items:center;padding:5px 0;border-bottom:1px solid var(--line)}
        .gap-row label{display:flex;align-items:center;gap:6px;font-size:15px;cursor:pointer;white-space:nowrap}
        .gap-row .ring-sum{white-space:normal}
        @media (max-width:1040px){.studio .topbar #seed{display:none}}
        @media (max-width:1360px){.studio .topbar :is(.seedbox label,#btn-side span){display:none}}
        @media (max-width:1120px){.studio .topbar .btn{font-size:0;gap:0} .studio .topbar{gap:6px} .studio .topbar #btn-anim{display:none} .studio .topbar .tools>.seg button{padding:7px 7px}}
    </style>`));

    const [stack, editor] = document.querySelectorAll('.workspace > .panel');
    const [style, , exporter] = document.querySelectorAll('.below .panel');
    const side = $new(`<section class="panel studio-side" aria-label="Folio tools">
        <div class="seg" role="group" aria-label="Tools">${TABS.map(([t, l]) => `<button type="button" data-tab="${t}">${l}</button>`).join('')}</div>
        ${TABS.map(([t]) => `<div class="studio-tab" id="tab-${t}"></div>`).join('')}</section>`);
    const space = document.querySelector('.workspace'); space.append(Athenaeum.divider(space), side);
    // the bar: which pages are shown, and the panel away for a larger book
    document.body.dataset.pages = 'both';
    const tools = document.querySelector('.topbar .tools');
    const start = $new('<div class="dash"><button type="button" data-press="back" title="Back to the dashboard and the list of folios">← Folios</button><b id="dash-name"></b><i id="dash-dot" title="Unsaved changes"></i></div>');
    const end = $new('<div class="dash"><button type="button" data-press="share" title="Give it to players: a handout, or a copy in the Library">Share</button><button type="button" id="dash-more" data-press="more" title="Rename id, duplicate, delete…" aria-label="More actions">•••</button><button type="button" id="dash-save" title="Ctrl S">Save</button></div>');
    document.querySelector('.topbar').prepend(start); document.querySelector('.topbar').append(end);
    for (const d of [start, end]) d.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.id === 'dash-save') { tell({ type: 'sigil-save' }); return; }
        const r = b.getBoundingClientRect(); tell({ type: 'sigil-press', button: b.dataset.press, at: { x: r.x, y: r.y, w: r.width, h: r.height } });
    });
    tools.append($new(`<div class="seg" role="group" aria-label="Pages shown">${[['both', 'Whole'], ['text', 'Text'], ['circle', 'Circle']].map(([v, l]) => `<button type="button" data-pages="${v}" aria-pressed="${v === 'both'}" title="${v === 'both' ? 'The whole folio' : `The ${v} alone, larger`}">${l}</button>`).join('')}</div>`),
        $new('<button type="button" class="btn small" id="btn-side" aria-pressed="false" title="Put the tools away, or bring them back"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M15 5v14"/></svg><span>Hide tools</span></button>'));
    tools.addEventListener('click', e => {
        const v = e.target.closest('[data-pages]')?.dataset.pages;
        if (v) { document.body.dataset.pages = v; paint(); tools.querySelectorAll('[data-pages]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pages === v))); }
        if (e.target.closest('#btn-side')) sideShown(document.body.classList.contains('no-side'));
    });
    side.querySelector('#tab-words').innerHTML = wordsHTML();
    side.querySelector('#tab-look').innerHTML = lookHTML();
    side.querySelector('#tab-page').innerHTML = pageHTML();
    side.querySelector('#tab-puzzle').innerHTML = puzzleHTML();
    const circleTab = side.querySelector('#tab-rings'), sub = (id, ...els) => { const d = $new(`<div class="sub-${id}"></div>`); d.append(...els); return d; };
    circleTab.append($new('<div class="seg sub-seg" role="group" aria-label="The circle"><button type="button" data-sub="rings">Rings</button><button type="button" data-sub="style">Style and inks</button></div>'), sub('rings', stack, editor), sub('style', style));
    circleTab.addEventListener('click', e => { const id = e.target.closest('button[data-sub]')?.dataset.sub; if (id) showSub(id); });
    showSub('rings');
    side.querySelector('#tab-look').append(document.getElementById('binding'));
    side.querySelector('#tab-export').append(exporter);
    side.querySelector('.seg').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab); });
    exporter.querySelector('.export-grid').prepend($new('<label class="field toggle" for="x-players"><input type="checkbox" id="x-players" data-players><span class="label">Players’ copy, with the parts missing</span></label>'));
    bindWords(side.querySelector('#tab-words'));
    startPainted();
    bindPage(side.querySelector('#tab-page'));
    bindPuzzle(side);
    showTab('words');

    pickFolio = id => tell({ type: 'sigil-borrow', id, ring: selected });
    addEventListener('message', e => {
        if (e.source === parent && (location.protocol === 'file:' || e.origin === location.origin) && e.data) {
            if (e.data.type === 'sigil-edit') openFolio(e.data.folio);
            else if (e.data.type === 'sigil-bar') { $('dash-name').textContent = e.data.name; $('dash-dot').classList.toggle('on', e.data.dirty); $('dash-save').classList.toggle('on', e.data.unsaved); }
            else if (e.data.type === 'sigil-saved') saidSaved(e.data.msg);
            else if (e.data.type === 'sigil-picture') bookPicture();
            else if (e.data.type === 'sigil-text') tellText();
            else if (e.data.type === 'sigil-folios') ownFolios = e.data.list;
            else if (e.data.type === 'sigil-circle') takeInner(e.data.recipe, e.data.ring).catch(() => toast('That folio’s circle could not be read.'));
        }
    });
    addEventListener('keydown', e => {              // the dashboard's own shortcuts
        const k = e.key.toLowerCase(); if (!(e.ctrlKey || e.metaKey) || (k !== 's' && k !== 'k')) return;
        e.preventDefault(); tell({ type: k === 's' ? 'sigil-save' : 'sigil-find' });
    });
    tell({ type: 'sigil-ready' });
}
