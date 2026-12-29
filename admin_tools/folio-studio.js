/* The folio editor of the dashboard (Tables > Generators > Folios).
   sigil-maker.html loads this file only when the dashboard shows it in a frame, at
   “#folio”. It is the same Sigil Maker, laid out as the book beside one panel of tabs,
   plus a Words tab: the DM's own words, live on the book and in every export.
   The dashboard owns the record (renderFolio in dashboard.js):
     here -> dashboard   sigil-ready · sigil-change {folio} · sigil-save · sigil-find
     dashboard -> here   sigil-edit {folio}  (at the start, and after an undo there)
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
const TABS = [['words', 'Words'], ['rings', 'Rings'], ['style', 'Style'], ['export', 'Export']];

function wordsOf(rec) {
    const w = { table: (Array.isArray(rec.table) ? rec.table : []).map(r => ({ label: r.label || '', value: r.value || '' })), noInitial: !!rec.noInitial, hideTable: !!rec.hideTable };
    for (const k in WORD_FIELDS) w[k] = String(rec[k] ?? '');
    return w;
}
let words = wordsOf({});        // the word fields, table, noInitial, hideTable
let folioId = '', sent = '';

/* ---------- to and from the dashboard ---------- */
const tell = m => parent.postMessage(m, location.protocol === 'file:' ? '*' : location.origin);
const folioNow = () => ({ ...words, recipe: recipe(), flavour: state.flavour, school: state.school, coverColour: state.book.cover, initialColour: state.book.initial });
function send() {
    const folio = folioNow(), s = JSON.stringify(folio);
    if (folioId && s !== sent) { sent = s; tell({ type: 'sigil-change', folio }); }
}

async function openFolio(rec) {
    words = wordsOf(rec);
    let o = rec.recipe && JSON.parse(JSON.stringify(rec.recipe));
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
    folioId = rec.id;
    renderCodex(); renderAll(); renderWords();
    document.body.style.visibility = '';
}

/* ---------- what the Sigil Maker does differently here ---------- */
snap = () => JSON.stringify({ ...circle(), words });
bookText = () => words;
persist = send;                 // the player's circle of this browser is left alone
{
    const makerRestore = restore, makerLore = renderLore, makerSelect = select;
    restore = s => { words = JSON.parse(s).words; makerRestore(s); renderWords(); };
    renderLore = () => { makerLore(); if (folioId) renderPlaceholders(); };
    select = id => { makerSelect(id); showTab('rings'); document.getElementById('editor').scrollIntoView({ block: 'nearest' }); };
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
    <h3>Left page</h3>
    ${wordField('title')}${wordField('subtitle')}${wordField('body')}
    <button type="button" class="btn small" id="w-start">Start from the generated text</button>
    ${wordCheck('noInitial', 'No illuminated initial')}
    ${wordField('rubricLabel')}${wordField('rubric')}
    <div class="field"><span class="label">Table</span><div id="w-table"></div></div>
    ${wordCheck('hideTable', 'No table')}
    <div class="split">${wordField('folioLeft')}${wordField('chapter')}</div>${wordField('marginal')}
    <h3>Right page</h3>
    <div class="split">${wordField('plateNumber')}${wordField('folioRight')}</div>${wordField('caption')}${wordField('captionNote')}
    <h3>For you</h3>
    ${wordField('note')}</div>`;
function renderWords() {
    for (const el of document.querySelectorAll('[data-word]')) {
        const v = words[el.dataset.word];
        if (el.type === 'checkbox') el.checked = v; else if (el.value !== v) el.value = v;
    }
    renderTable(); renderPlaceholders();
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
const PART_OF = { rubricLabel: 'rubric', noInitial: 'lore-body', hideTable: 'props' };
function showPart(k) { const id = PART_OF[k] || (WORD_FIELDS[k] || {}).on; if (id) document.getElementById(id).scrollIntoView({ block: 'nearest' }); }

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

/* ---------- layout: the book, and one panel of tabs beside it ---------- */
function showTab(id) {
    for (const [t] of TABS) {
        document.getElementById(`tab-${t}`).hidden = t !== id;
        document.querySelector(`[data-tab="${t}"]`).setAttribute('aria-pressed', String(t === id));
    }
}
function startStudio() {
    document.body.style.visibility = 'hidden';      // until the folio arrives
    document.body.classList.replace('has-site-chrome', 'studio');
    document.head.append($new(`<style>
        .studio .site-header,.studio #header-placeholder,.studio #footer-placeholder,.studio #mobile-orb-menu,.studio .sigil-note,.studio .brand{display:none}
        .studio .topbar{top:0;padding-block:9px;justify-content:space-between;flex-wrap:nowrap}
        .studio .workspace{grid-template-columns:minmax(0,1fr) clamp(320px,29vw,400px);padding-block:16px}
        .studio .bookcol{grid-column:auto;order:0}
        .studio .below{padding-bottom:16px}
        .studio .lower{grid-template-columns:1fr}
        .studio-side{position:sticky;top:72px;height:calc(100vh - 88px);display:flex;flex-direction:column}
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
        #w-start,#w-table>.btn{justify-self:start}
        #w-start[hidden]{display:none}
        #w-table{display:grid;gap:6px}
        .w-row{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr) auto auto;gap:4px;align-items:center}
        .studio :is(#title-la,#title-en,#chapter,#folio-v,#folio-r,#tabula,#marginal,#lore-body,#rubric,#props,#cap-la,#cap-meta){cursor:text}
        .studio :is(#title-la,#title-en,#chapter,#folio-v,#folio-r,#tabula,#marginal,#lore-body,#rubric,#props,#cap-la,#cap-meta):hover{outline:1px dashed rgba(138,106,38,.6);outline-offset:3px}
        .studio :is(.lore-gloss,.rubric,.props):empty{display:none}
        @media (max-width:1000px){   /* a small window: one page under the other, the text first */
            .studio .book{grid-template-columns:1fr}
            .studio .page.recto{border-radius:0 0 3px 3px}
            .studio .page.verso{border-radius:3px 3px 0 0}
            .studio .page{--gutter:transparent;--gutter-2:transparent}
        }
    </style>`));

    const [stack, editor] = document.querySelectorAll('.workspace > .panel');
    const [style, , exporter] = document.querySelectorAll('.below .panel');
    const side = $new(`<section class="panel studio-side" aria-label="Folio tools">
        <div class="seg" role="group" aria-label="Tools">${TABS.map(([t, l]) => `<button type="button" data-tab="${t}">${l}</button>`).join('')}</div>
        ${TABS.map(([t]) => `<div class="studio-tab" id="tab-${t}"></div>`).join('')}</section>`);
    document.querySelector('.workspace').append(side);
    side.querySelector('#tab-words').innerHTML = wordsHTML();
    side.querySelector('#tab-rings').append(stack, editor);
    side.querySelector('#tab-style').append(style, document.getElementById('binding'));
    side.querySelector('#tab-export').append(exporter);
    side.querySelector('.seg').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab); });
    bindWords(side.querySelector('#tab-words'));
    document.querySelector('.book').addEventListener('click', e => {
        if (e.target.closest('#props')) { showTab('words'); document.querySelector('#w-table input, #w-table button').focus(); return; }
        const k = Object.keys(WORD_FIELDS).find(x => WORD_FIELDS[x].on && e.target.closest(`#${WORD_FIELDS[x].on}`));
        if (k) { showTab('words'); document.getElementById(`w-${k}`).focus(); }
    });
    showTab('words');

    addEventListener('message', e => {
        if (e.source === parent && (location.protocol === 'file:' || e.origin === location.origin) && e.data && e.data.type === 'sigil-edit') openFolio(e.data.folio);
    });
    addEventListener('keydown', e => {              // the dashboard's own shortcuts
        const k = e.key.toLowerCase(); if (!(e.ctrlKey || e.metaKey) || (k !== 's' && k !== 'k')) return;
        e.preventDefault(); tell({ type: k === 's' ? 'sigil-save' : 'sigil-find' });
    });
    tell({ type: 'sigil-ready' });
}
