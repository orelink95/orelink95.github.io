/* =====================================================================
   ATHENAEUM DASHBOARD
   ---------------------------------------------------------------------
   Everything on screen is generated from data/schema.js: the workspaces,
   the lists and the forms. Add a type or a field to the schema and it
   shows up here with no change to this file. Where a type sits is its
   `workspace` (Atlas, Cast, Chronicle, Codex, Tables, Site); how a field
   looks is said there too: section, width, help, showIf… (see its header).

   Layout: a rail of workspaces · the list of the workspace (a tree of
   every place for the Atlas, the pools for Tables) · the main area: the
   form of a record, the home page, or a board (the grid of a table, the
   gallery of the map icons) with the open record beside it.

   Files are read and written through the linked project folder (File
   System Access API), so the page also works opened straight from disk.
   ?test reads the served repo over HTTP and keeps writes in memory.
   ?app is the app on the PC (admin_tools/app/athenaeum.js): that small
   program serves the site, does the reading and writing, and publishes.
   ===================================================================== */
(() => {
    'use strict';
    const ATH = window.Athenaeum;
    const schema = ATH.schema;
    const TYPES = schema.types;
    const SINGLES = schema.singletons || {};
    const PRIVATE_FILE = 'data/private.json';
    const BASE_KEYS = ['id', 'name', 'aliases', 'parent', 'hidden'];
    const TEST = new URLSearchParams(location.search).has('test');
    const APP = !TEST && new URLSearchParams(location.search).has('app');

    const $ = (sel, root = document) => root.querySelector(sel);
    const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
    const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const slug = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/æ/g, 'ae')
        .replace(/['’]/g, '').replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const ID_RE = /^[a-z0-9][a-z0-9_-]*$/;
    const MD_HELP = 'Markdown: a blank line starts a new paragraph · **bold** · *italic* · [text](url) · > quote, with > — Name on its last line';

    /* =================================================================
       FILES
       ================================================================= */
    let rootHandle = null;
    const BACKUPS = 'data/backups', BACKUPS_KEPT = 20;   // dated copies of the DM-only files (see backUp)
    async function dirOf(path, create) {
        let dir = rootHandle;
        for (const part of path.split('/').slice(0, -1)) dir = await dir.getDirectoryHandle(part, { create });
        return dir;
    }
    const folderIO = {
        async read(path) {
            try {
                const fh = await (await dirOf(path, false)).getFileHandle(path.split('/').pop());
                return await (await fh.getFile()).text();
            } catch (e) {
                if (e.name === 'NotFoundError' || e.name === 'TypeError') return null;
                throw e;
            }
        },
        async write(path, text) {
            const fh = await (await dirOf(path, true)).getFileHandle(path.split('/').pop(), { create: true });
            const w = await fh.createWritable();
            await w.write(text);
            await w.close();
        },
        async remove(path) {
            try { await (await dirOf(path, false)).removeEntry(path.split('/').pop()); }
            catch (e) { if (e.name !== 'NotFoundError') throw e; }
        },
        async url(path) {
            const fh = await (await dirOf(path, false)).getFileHandle(path.split('/').pop());
            return URL.createObjectURL(await fh.getFile());
        },
        async list(dirPath) {
            let dir = rootHandle;
            for (const part of dirPath.split('/')) dir = await dir.getDirectoryHandle(part);
            const names = [];
            for await (const [name, h] of dir.entries()) if (h.kind === 'file') names.push(name);
            return names.sort();
        },
        // Path of a picked file relative to the project root (null if outside).
        async pick(accept) {
            const [fh] = await window.showOpenFilePicker({ startIn: rootHandle, types: accept ? [{ description: 'Images', accept }] : undefined });
            const parts = await rootHandle.resolve(fh);
            return parts ? parts.join('/') : null;
        },
        name: () => rootHandle.name,
    };
    const testIO = {
        writes: {},
        async read(path) {
            if (path in this.writes) return this.writes[path];
            const res = await fetch('../' + path, { cache: 'no-cache' });
            return res.ok ? res.text() : null;
        },
        async write(path, text) { this.writes[path] = text; },
        async remove(path) { this.writes[path] = null; },
        async url(path) {
            if (this.writes[path] instanceof Blob) return URL.createObjectURL(this.writes[path]);
            if (typeof this.writes[path] === 'string') return URL.createObjectURL(new Blob([this.writes[path]], { type: path.endsWith('.svg') ? 'image/svg+xml' : 'text/plain' }));
            return '../' + path;
        },
        async list(dir) { return dir === BACKUPS ? Object.keys(this.writes).filter(p => p.startsWith(dir + '/') && this.writes[p] !== null).map(p => p.split('/').pop()).sort() : null; },
        async pick() { return null; },
        name: () => 'test mode (writes kept in memory)',
    };
    // The app on the PC. An error it reports: {title, message, detail}
    async function appCall(method, what, body) {
        let res;
        try { res = await fetch(`/api/${what}`, { method, body, headers: { 'X-Athenaeum': '1' } }); }
        catch (e) { throw new Error('The app no longer answers. Start it again from its desktop shortcut, then try again here: this window keeps your edits.'); }
        const out = await res.json().catch(() => ({}));
        if (!res.ok) throw Object.assign(new Error(out.message || `Error ${res.status}`), out);
        return out;
    }
    const sitePath = path => '../' + path.split('/').map(encodeURIComponent).join('/');
    const appIO = {
        async read(path) {
            const res = await fetch(sitePath(path), { cache: 'no-store' });
            if (res.status === 404) return null;
            if (!res.ok) throw new Error(`${path} could not be read (${res.status})`);
            return res.text();
        },
        write: (path, text) => appCall('PUT', `file?path=${encodeURIComponent(path)}`, text),
        remove: path => appCall('DELETE', `file?path=${encodeURIComponent(path)}`),
        url: async path => `${sitePath(path)}?v=${Date.now()}`,   // a replaced picture shows at once
        list: dir => appCall('GET', `list?dir=${encodeURIComponent(dir)}`),
        // The browser doesn't say where a picked file is: the app finds it in the site by name and content
        async pick(accept) {
            const file = await new Promise((resolve, reject) => {
                const inp = document.createElement('input');
                inp.type = 'file';
                if (accept) inp.accept = Object.values(accept).flat().join(',');
                inp.onchange = () => resolve(inp.files[0]);
                inp.oncancel = () => reject(new DOMException('', 'AbortError'));
                inp.click();
            });
            return (await appCall('POST', `locate?name=${encodeURIComponent(file.name)}`, file)).path;
        },
        name: () => 'app on this PC',
    };
    let io = TEST ? testIO : APP ? appIO : folderIO;

    // The linked folder and the layout are remembered between visits (IndexedDB).
    const kv = {
        db: null,
        async open() {
            if (this.db) return this.db;
            this.db = await new Promise((res, rej) => {
                const r = indexedDB.open('athenaeum-dashboard', 1);
                r.onupgradeneeded = () => r.result.createObjectStore('kv');
                r.onsuccess = () => res(r.result);
                r.onerror = () => rej(r.error);
            });
            return this.db;
        },
        async get(key) {
            try {
                const db = await this.open();
                return await new Promise(res => {
                    const q = db.transaction('kv').objectStore('kv').get(key);
                    q.onsuccess = () => res(q.result); q.onerror = () => res(undefined);
                });
            } catch (e) { return undefined; }
        },
        async set(key, value) {
            try {
                const db = await this.open();
                await new Promise(res => {
                    const t = db.transaction('kv', 'readwrite');
                    t.objectStore('kv').put(value, key);
                    t.oncomplete = res; t.onerror = res;
                });
            } catch (e) { /* not fatal: the folder is just asked for again next time */ }
        },
    };

    // Comes back on the workspace, tool and record last used, unless they no longer exist.
    // "Show help": every field's help under it, instead of in its ⓘ (remembered on this computer)
    function setShowHelp(on) {
        $('#app').classList.toggle('show-help', on);
        const b = $('#help-btn'); if (b) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
        try { localStorage.setItem('athenaeum.dashboard.help', on ? '1' : '0'); } catch (e) { /* private mode */ }
    }
    function rememberUI() {
        if (TEST) return;
        kv.set('ui', {
            view: S.view, sel: S.sel, page: S.page, listCollapsed: $('#app').classList.contains('list-collapsed'),
            wsLast: S.wsLast, lastSel: S.lastSel, open: [...S.open], camp: S.camp, recent: S.recent,
        });
    }
    async function restoreUI() {
        const ui = TEST ? null : await kv.get('ui');
        if (!ui) return;
        $('#app').classList.toggle('list-collapsed', !!ui.listCollapsed);
        const known = v => v && (v.kind === 'single' ? SINGLES[v.key] : TYPES[v.key]);
        S.wsLast = {};
        for (const [ws, last] of Object.entries(ui.wsLast || {})) if (known(last && last.view)) S.wsLast[ws] = last;
        S.lastSel = ui.lastSel || {};
        S.open = new Set(ui.open || []);
        if (ui.camp) S.camp = ui.camp;
        S.recent = Array.isArray(ui.recent) ? ui.recent : [];
        if (!known(ui.view)) return;
        S.view = { kind: ui.view.kind, key: ui.view.key };
        S.sel = ui.view.kind === 'type' ? (S.data[ui.view.key].some(r => r.id === ui.sel) ? ui.sel : null) : (ui.sel || null);
        S.page = ui.page === 'home' ? 'home' : null;
    }

    /* =================================================================
       STATE
       ================================================================= */
    const firstType = Object.keys(TYPES)[0];
    const S = {
        data: {},        // type -> working records (private fields merged in)
        singles: {},     // name -> working object
        base: {},        // file path -> serialized text as last loaded / saved
        recBase: new Map(), // "type:id" -> the record as last loaded / saved (unsaved dots)
        store: null,     // rebuilt from the working data
        issues: { errors: [], warnings: [] },
        view: { kind: 'type', key: firstType },
        sel: null,         // the open record (for the map icons: the open icon's id)
        page: 'home',      // 'home', or null when a tool is open
        wsLast: {},        // workspace -> {view, sel} last open there
        lastSel: {},       // "type:key" -> the record last open in that tool
        open: new Set(),   // Atlas tree: the places shown open
        camp: null,        // the campaign the lists show (null: settings.currentCampaign, 'all': every one)
        recent: [],        // [{type, id}] last opened, newest first (home page)
        gridQ: {},         // table -> the grid's filter
        gridF: {},         // table -> {column: the only value shown}
        gridOpen: {},      // table -> Set of the groups shown unfolded
        gridSort: {},      // table -> {key, dir}
        assets: {},        // path -> text of a file to write on save (map icon pictures)
        removals: new Set(), // paths of files to delete on save
        scrollTo: null,    // id of a section to bring into view after the next render
        boardShown: null,  // "kind:key" of the board on screen (kept as it is when only the selection changes)
        iconQ: '',         // the map icons' filter
        loadedIcons: new Set(), // map icons whose picture is in the folder (as loaded / saved)
        search: '',
        collapsed: new Set(),
        cards: new Map(),  // cards of the lists of objects: cardKey(path) -> folded? (a list's own key: how its cards start)
        linksAll: null,    // the record whose links are all shown in the strip under its title
        previews: new Set(),
        icons: null,
        thumbs: new Map(),
        thumbUrls: new Map(), // picture -> its address, once known: a list drawn again doesn't blink
        menuCode: null,
        sealed: new Map(), // "type:id:key" -> the {text, password} its encrypted copy was made from
        cardSide: 'front', // item, spell and deity previews: 'front', 'sheet', 'back' or 'sealed'
        sample: { deck: '', n: 0 }, // a spread's sample reading: the deck it draws from, and the draw
        side: { wide: true, narrow: false, board: false }, // is the previews panel shown: wide window, narrow one, beside a grid
        refocus: null,     // data-path of the tag / link input to focus again after a re-render
        print: { on: false, picked: { item: new Set(), spell: new Set() }, groups: [] }, // cards ticked for printing
        bulk: { on: false, type: null, ids: new Set() }, // records ticked for a bulk change
    };
    if (TEST) { window.__dash = S; window.__dashboardIO = io; } // inspected by the headless tests

    /* =================================================================
       SERIALIZATION  (key order = schema order; empty values dropped;
       keys the schema doesn't know are kept, never thrown away)
       ================================================================= */
    const isEmpty = v => v === undefined || v === null || v === '' || v === false ||
        (Array.isArray(v) && v.length === 0) ||
        (typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0);

    function tidy(fields, obj, base = [], skipPrivate = false, keepEmptyText = false) {
        const out = {};
        const order = [...base, ...Object.keys(fields)];
        for (const k of order) {
            const f = fields[k];
            if (f && f.private && skipPrivate) continue;
            let v = obj[k];
            if (f && f.kind === 'object' && v && typeof v === 'object') v = tidy(f.fields, v);
            else if (f && f.kind === 'objects' && Array.isArray(v)) v = v.map(o => tidy(f.fields, o)).filter(o => !isEmpty(o));
            else if (f && f.kind === 'map' && v && typeof v === 'object') v = tidy({ x: {}, y: {}, icon: {}, layer: {}, on: {} }, v);
            else if (f && f.kind === 'mapImage' && v && typeof v === 'object') v = tidy({ src: {}, width: {}, height: {} }, v);
            else if (f && f.kind === 'worlddate' && v && typeof v === 'object') { v = tidy({ year: {}, month: {}, day: {}, approx: {} }, v); if (!v.approx) delete v.approx; }
            else if ((k === 'aliases' || (f && (f.kind === 'list' || f.kind === 'refs'))) && Array.isArray(v)) v = v.map(s => String(s).trim()).filter(Boolean);
            else if (typeof v === 'string' && f && f.kind !== 'markdown') v = v.trim();
            if (!isEmpty(v) || (keepEmptyText && v === '' && k in obj)) out[k] = v;
        }
        for (const k of Object.keys(obj)) if (!order.includes(k) && !isEmpty(obj[k])) out[k] = obj[k];
        return out;
    }
    const publicRecords = type => S.data[type].map(r => tidy(TYPES[type].fields, r, BASE_KEYS, true));
    function privateOverlay() {
        const out = {};
        for (const [type, def] of Object.entries(TYPES)) {
            const keys = Object.entries(def.fields).filter(([, f]) => f.private).map(([k]) => k);
            if (!keys.length) continue;
            for (const r of S.data[type]) {
                const fields = {};
                for (const k of keys) if (!isEmpty(r[k])) fields[k] = r[k];
                if (Object.keys(fields).length) (out[type] = out[type] || {})[r.id] = fields;
            }
        }
        return out;
    }
    function serializeAll() {
        const files = {};
        for (const [type, def] of Object.entries(TYPES)) files[def.file] = JSON.stringify(publicRecords(type), null, 2) + '\n';
        for (const [name, def] of Object.entries(SINGLES)) files[def.file] = JSON.stringify(tidy(def.fields, S.singles[name] || {}, [], false, true), null, 2) + '\n';
        files[PRIVATE_FILE] = JSON.stringify(privateOverlay(), null, 2) + '\n';
        for (const [p, t] of Object.entries(S.assets)) {
            // (a picture uploaded for a book, then taken off it: not written)
            if (t instanceof Blob && !S.data.tome.some(r => r.cover === p) && !S.data.handout.some(r => r.file === p || r.thumbnail === p)) continue;
            files[p] = t;
        }
        return files;
    }
    // [path, text] to write, and [path, null] to delete
    const dirtyFiles = () => [
        ...Object.entries(serializeAll()).filter(([p, t]) => S.base[p] !== t),
        ...[...S.removals].filter(p => !(p in S.assets)).map(p => [p, null]),
    ];

    // One record as it would be saved (private fields included): spots unsaved records
    const recSnap = (type, r) => JSON.stringify(tidy(TYPES[type].fields, r, BASE_KEYS));
    const recKey = (type, r) => `${type}:${r.id}`;
    function snapshotRecords(types = Object.keys(TYPES)) {
        for (const k of [...S.recBase.keys()]) if (types.includes(k.split(':')[0])) S.recBase.delete(k);
        for (const type of types) for (const r of S.data[type]) S.recBase.set(recKey(type, r), recSnap(type, r));
    }
    const isDirtyRec = (type, r) => S.recBase.get(recKey(type, r)) !== recSnap(type, r);

    /* ---------- undo / redo, and the local draft ----------
       The whole state as text, one string per list ("t:<type>") and per one-object file
       ("s:<name>"), taken after each change (a pause in typing makes one step). Strings
       that did not change are shared with the step before, so a step costs only what
       changed. Undo puts back the lists that differ, and returns to where the change was.
       H.disk: the same strings as on disk (at load, after each save); what differs from it
       is copied to the browser's storage (the draft), so a crash loses nothing. */
    const H = { stack: [], at: -1, timer: null, mute: false, disk: {}, draftTimer: null };
    const DRAFT_KEY = TEST ? 'draft-test' : 'draft';
    function snapState() {
        const o = {};
        for (const t of Object.keys(TYPES)) o[`t:${t}`] = JSON.stringify(S.data[t]);
        for (const n of Object.keys(SINGLES)) o[`s:${n}`] = JSON.stringify(S.singles[n] || {});
        return o;
    }
    function histReset() {
        clearTimeout(H.timer);
        const st = snapState();
        H.stack = [{ state: st, view: null }]; H.at = 0; H.disk = { ...st };
        histButtons();
    }
    function histSchedule(ms) { if (H.mute || !H.stack.length) return; clearTimeout(H.timer); H.timer = setTimeout(histCommit, ms); }
    function histCommit() {
        clearTimeout(H.timer); H.timer = null;
        if (H.mute || !H.stack.length) return;
        const st = snapState(), cur = H.stack[H.at].state;
        let changed = false;
        for (const k of Object.keys(st)) { if (st[k] === cur[k]) st[k] = cur[k]; else changed = true; }
        if (!changed) return;
        H.stack.splice(H.at + 1);
        H.stack.push({ state: st, view: S.page === 'home' ? null : { view: { ...S.view }, sel: S.sel } });
        if (H.stack.length > 200) H.stack.shift();
        H.at = H.stack.length - 1;
        histButtons();
        draftSchedule();
    }
    // Puts back the state of step `to`; `where`: the step whose place to return to
    function histGo(to) {
        if (H.timer) histCommit();
        if (to < 0 || to >= H.stack.length || to === H.at) return;
        const where = H.stack[to > H.at ? to : H.at].view;
        const st = H.stack[to].state, cur = snapState();
        const what = [];
        for (const k of Object.keys(st)) {
            if (st[k] === cur[k]) continue;
            const [kind, name] = [k.slice(0, 1), k.slice(2)];
            if (kind === 't') { S.data[name] = JSON.parse(st[k]); what.push(TYPES[name].plural || TYPES[name].label); }
            else { S.singles[name] = JSON.parse(st[k]); what.push(SINGLES[name].label); }
        }
        const back = to < H.at;
        H.at = to;
        H.mute = true;
        try {
            rebuild();
            if (where && where.view && (where.view.kind === 'single' || (TYPES[where.view.key] && (!where.sel || S.data[where.view.key].some(r => r.id === where.sel))))) select(where.view, where.sel);
            else { if (S.view.kind === 'type' && S.sel && !S.data[S.view.key].some(r => r.id === S.sel)) S.sel = null; renderAll(); }
            if (isBoard() && S.page !== 'home') renderBoard(true);
        } finally { H.mute = false; }
        histButtons();
        draftSchedule();
        toast(`${back ? 'Undone' : 'Redone'}${what.length ? ` (${what.slice(0, 3).join(', ')})` : ''} — Ctrl ${back ? 'Shift Z redoes' : 'Z undoes'}`);
    }
    const histStep = d => { if (H.timer) histCommit(); histGo(H.at + d); };   // an edit still waiting is a step of its own
    const undo = () => histStep(-1), redo = () => histStep(1);
    function histButtons() {
        $$('#undo-btn, [data-action="undo"]').forEach(b => { b.disabled = H.at <= 0; });
        $$('#redo-btn, [data-action="redo"]').forEach(b => { b.disabled = H.at >= H.stack.length - 1; });
    }
    // A short fingerprint of a text (to tell whether a file changed on disk since the draft)
    const hashOf = t => { let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return `${t.length}:${h}`; };
    function draftSchedule() { clearTimeout(H.draftTimer); H.draftTimer = setTimeout(draftWrite, 1200); }
    async function draftWrite() {
        const st = H.stack[H.at] && H.stack[H.at].state;
        if (!st) return;
        const entries = {};
        for (const [k, v] of Object.entries(st)) if (v !== H.disk[k]) entries[k] = { text: v, base: hashOf(H.disk[k] || '') };
        await kv.set(DRAFT_KEY, Object.keys(entries).length ? { at: Date.now(), folder: io.name(), entries } : null);
    }
    const draftLabel = k => (k[0] === 't' ? (TYPES[k.slice(2)] || {}).plural || (TYPES[k.slice(2)] || {}).label : (SINGLES[k.slice(2)] || {}).label) || k.slice(2);
    // On opening: unsaved changes kept from last time (a crash, a closed tab) are offered back
    async function draftOffer() {
        const d = await kv.get(DRAFT_KEY);
        if (!d || !d.entries || !Object.keys(d.entries).length || d.folder !== io.name()) return;
        const keys = Object.keys(d.entries).filter(k => H.disk[k] !== undefined && d.entries[k].text !== H.disk[k]);
        if (!keys.length) { kv.set(DRAFT_KEY, null); return; }
        const when = new Date(d.at).toLocaleString(undefined, { weekday: 'long', hour: '2-digit', minute: '2-digit' });
        const lines = keys.map(k => {
            const moved = d.entries[k].base !== hashOf(H.disk[k]);
            return `<li><b>${esc(draftLabel(k))}</b>${moved ? ' <span class="warn">— the file changed on disk since: restoring puts back the whole list as it was in the dashboard</span>' : ''}</li>`;
        }).join('');
        const dlg = modal(`<h3>Unsaved changes found</h3>
            <p>The dashboard was closed (${esc(when)}) with changes that were never saved, in:</p><ul class="draft-list">${lines}</ul>
            <p class="muted">Restore them to go on where you left off (nothing is written until you save), or discard them.</p>
            <div class="foot"><button class="btn danger" id="dr-no">Discard</button><button class="btn primary" id="dr-ok">Restore</button></div>`);
        $('#dr-no', dlg).addEventListener('click', () => { kv.set(DRAFT_KEY, null); closeModal(); });
        $('#dr-ok', dlg).addEventListener('click', () => {
            for (const k of keys) {
                const name = k.slice(2);
                if (k[0] === 't' && TYPES[name]) S.data[name] = JSON.parse(d.entries[k].text);
                else if (SINGLES[name]) S.singles[name] = JSON.parse(d.entries[k].text);
            }
            closeModal();
            if (S.view.kind === 'type' && S.sel && !S.data[S.view.key].some(r => r.id === S.sel)) S.sel = null;
            rebuild(); histCommit(); renderAll();
            toast(`Restored: ${keys.map(draftLabel).join(', ')} — not saved yet`);
        });
        $('#dr-ok', dlg).focus();
    }
    const isDirtySingle = name => {
        const def = SINGLES[name];
        return S.base[def.file] !== JSON.stringify(tidy(def.fields, S.singles[name] || {}, [], false, true), null, 2) + '\n';
    };

    /* =================================================================
       LOAD / REBUILD / SAVE
       ================================================================= */
    const onDisk = {};   // file path -> its text as last read or written here (see writeFiles)
    async function readJSON(path, fallback) {
        const text = onDisk[path] = await io.read(path);
        if (text === null) return fallback;
        try { return JSON.parse(text); }
        catch (e) { throw new Error(`${path} is not valid JSON: ${e.message}`); }
    }
    async function loadAll() {
        S.data = {};
        for (const [type, def] of Object.entries(TYPES)) S.data[type] = await readJSON(def.file, []);
        for (const [name, def] of Object.entries(SINGLES)) S.singles[name] = await readJSON(def.file, {});
        const priv = await readJSON(PRIVATE_FILE, {});
        for (const [type, entries] of Object.entries(priv)) {
            for (const [id, fields] of Object.entries(entries || {})) {
                const rec = (S.data[type] || []).find(r => r.id === id);
                if (rec) Object.assign(rec, fields);
            }
        }
        S.base = serializeAll(); // normalised: an unchanged file never counts as edited
        snapshotRecords();
        await checkSealed();
        H.stack = [];
        rebuild();
        histReset();
    }

    /* Sealed fields (hero secrets): the public file holds an encrypted copy of a
       private text, made with a private password. On load we note which copies
       still match; on save only changed ones are re-encrypted, so unchanged
       secrets never show up as edited files. */
    const sealedFields = () => Object.entries(TYPES).flatMap(([type, def]) =>
        Object.entries(def.fields).filter(([, f]) => f.kind === 'sealed').map(([key, f]) => ({ type, key, f })));
    const sealKey = (type, id, key) => `${type}:${id}:${key}`;
    async function checkSealed() {
        S.sealed.clear();
        if (!ATH.unseal) return;
        for (const { type, key, f } of sealedFields()) {
            for (const r of S.data[type]) {
                const text = r[f.from], pw = r[f.password];
                if (!r[key] || !text || !pw) continue;
                if (await ATH.unseal(r[key], pw) === text) S.sealed.set(sealKey(type, r.id, key), JSON.stringify([text, pw]));
            }
        }
    }
    async function updateSealed() {
        for (const { type, key, f } of sealedFields()) {
            for (const r of S.data[type]) {
                const text = r[f.from], pw = r[f.password], k = sealKey(type, r.id, key);
                if (!text || !pw) {
                    // No secret, or no password: nothing to publish. Keep an existing copy only
                    // while the private file is missing (another computer), never otherwise.
                    if (!text && !pw) continue;
                    delete r[key]; S.sealed.delete(k); continue;
                }
                const sig = JSON.stringify([text, pw]);
                if (r[key] && S.sealed.get(k) === sig) continue;
                r[key] = await ATH.seal(text, pw);
                S.sealed.set(k, sig);
            }
        }
    }
    function sealedStatus(f, rec, key) {
        const text = rec[f.from], pw = rec[f.password];
        if (!text) return rec[key] ? 'An encrypted copy is published; its text is not on this computer (data/private.json).' : 'No secret.';
        if (!pw) return '⚠ No password: the secret will not be published.';
        return rec[key] && S.sealed.get(sealKey(S.view.key, rec.id, key)) === JSON.stringify([text, pw])
            ? '✓ Encrypted and up to date.' : 'Will be encrypted when you save.';
    }
    function rebuild() {
        const datasets = {};
        for (const type of Object.keys(TYPES)) datasets[type] = publicRecords(type);
        const singles = {};
        for (const [name, def] of Object.entries(SINGLES)) singles[name] = tidy(def.fields, S.singles[name] || {});
        S.store = ATH.createStore(schema, datasets, privateOverlay(), singles);
        S.issues = S.store.validate();
        histSchedule(0);   // a step of the undo history (typing: see scheduleRefresh)
    }
    // The file an issue is about ("[npc] lordwhite.avatar: …"), or null when it can't be told
    function issueFile(e) {
        const m = e.match(/^\[([a-zA-Z]+)\]/);
        if (!m) return null;
        if (m[1] === 'private') return PRIVATE_FILE;
        return TYPES[m[1]] ? TYPES[m[1]].file : SINGLES[m[1]] ? SINGLES[m[1]].file : null;
    }
    // Files that can't be saved now: those with a problem, and those that link to a new record of one of them
    function heldFiles(files) {
        const errs = S.issues.errors;
        if (!errs.length) return { held: new Set(), all: false };
        const held = new Set(errs.map(issueFile));
        if (held.has(null)) return { held: new Set(files.map(([p]) => p)), all: true };
        const typeOfFile = Object.fromEntries(Object.entries(TYPES).map(([t, d]) => [d.file, t]));
        let grew = true;
        while (grew) {
            grew = false;
            const newIds = [...held].flatMap(f => typeOfFile[f] ? S.data[typeOfFile[f]].filter(r => !S.recBase.has(recKey(typeOfFile[f], r))).map(r => r.id) : []);
            for (const [p, t] of files) {
                if (held.has(p) || t === null || !newIds.length) continue;
                if (newIds.some(id => t.includes(`"${id}"`))) { held.add(p); grew = true; }
            }
        }
        return { held, all: false };
    }
    // What changed since the last save, record by record: [{type, id, name, kind: added|changed|deleted, fields}]
    function changesSinceSave() {
        const out = [];
        for (const [type, def] of Object.entries(TYPES)) {
            const ids = new Set();
            for (const r of S.data[type]) {
                ids.add(r.id);
                const base = S.recBase.get(recKey(type, r));
                if (base === undefined) { out.push({ type, id: r.id, name: r.name, kind: 'added' }); continue; }
                const now = recSnap(type, r);
                if (base === now) continue;
                const a = JSON.parse(base), b = JSON.parse(now);
                const fields = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]))
                    .map(k => k === 'name' ? 'name' : k === 'aliases' ? 'other names' : k === 'parent' ? 'sits in' : (def.fields[k] && def.fields[k].label) || k);
                out.push({ type, id: r.id, name: r.name, kind: 'changed', fields });
            }
            for (const [k, snap] of S.recBase) {
                if (!k.startsWith(`${type}:`)) continue;
                const id = k.slice(type.length + 1);
                if (!ids.has(id)) out.push({ type, id, name: (JSON.parse(snap) || {}).name || id, kind: 'deleted' });
            }
        }
        for (const name of Object.keys(SINGLES)) if (isDirtySingle(name)) out.push({ single: name, name: SINGLES[name].label, kind: 'changed', fields: [] });
        return out;
    }
    // Puts one record (or one-object file) back as it was at the last save
    function revertChange(c) {
        if (c.single) { S.singles[c.single] = JSON.parse(S.base[SINGLES[c.single].file]); return; }
        const list = S.data[c.type], i = list.findIndex(r => r.id === c.id);
        if (c.kind === 'added') { if (i >= 0) list.splice(i, 1); return; }
        const rec = JSON.parse(S.recBase.get(`${c.type}:${c.id}`));
        if (c.kind === 'changed') { list[i] = rec; return; }
        // deleted: back where it was in the saved file
        const order = JSON.parse(H.disk[`t:${c.type}`] || '[]').map(r => r && r.id), at = order.indexOf(c.id);
        const before = order.slice(at + 1).map(id => list.findIndex(r => r.id === id)).find(j => j >= 0);
        list.splice(before === undefined ? list.length : before, 0, rec);
    }
    // Save (Ctrl S): first a review of what changed, each with its Revert; Enter saves. Folios alone are saved at
    // once: only you see them, and each save keeps a dated copy (showBackups)
    async function save() {
        try { await updateSealed(); }
        catch (e) { alertBox('Could not encrypt the secrets', `<p>${esc(e.message)}</p>`); return; }
        rebuild();
        histCommit();
        const files = dirtyFiles();
        if (!files.length) { saySaved('Nothing to save'); return; }
        const { held, all } = heldFiles(files);
        if (!all && !held.size && files.every(([p]) => p === TYPES.folio.file)) { writeFiles(files); return; }
        const changes = changesSinceSave();
        const fileOf = c => (c.single ? SINGLES[c.single].file : TYPES[c.type].file);
        const KIND = { added: ['add_circle', 'New'], changed: ['edit', 'Changed'], deleted: ['delete', 'Deleted'] };
        const groups = new Map();
        changes.forEach((c, i) => { const f = fileOf(c); if (!groups.has(f)) groups.set(f, []); groups.get(f).push([c, i]); });
        const others = files.filter(([p]) => ![...groups.keys()].includes(p) && p !== PRIVATE_FILE);
        const errsOf = f => S.issues.errors.filter(e => issueFile(e) === f);
        const toSave = files.filter(([p]) => !held.has(p));
        const html = [...groups.entries()].map(([f, list]) => {
            const h = held.has(f), errs = errsOf(f);
            return `<section class="rv-file ${h ? 'rv-held' : ''}"><h4><code>${esc(f)}</code>${h ? `<span class="rv-tag">held back</span>` : ''}</h4>
                ${h ? (errs.length ? `<ul class="issues">${errs.slice(0, 6).map(issueLine).join('')}${errs.length > 6 ? `<li class="muted">…and ${errs.length - 6} more</li>` : ''}</ul>` : '<p class="warn small">Links to a new record of a file held back: saved with it.</p>') : ''}
                ${list.map(([c, i]) => `<div class="rv-row"><span class="material-symbols-outlined rv-k rv-${c.kind}" title="${KIND[c.kind][1]}">${KIND[c.kind][0]}</span>
                    <span class="rv-t">${c.kind === 'deleted' || c.single ? `<b>${esc(c.name || c.id)}</b>` : `<a href="#" data-jump="${esc(c.id)}"><b>${esc(c.name || c.id)}</b></a>`}
                    <small>${c.single ? 'settings' : esc(TYPES[c.type].label)}${c.kind === 'changed' && c.fields.length ? ` · ${esc(c.fields.slice(0, 6).join(', '))}${c.fields.length > 6 ? '…' : ''}` : c.kind !== 'changed' ? ` · ${KIND[c.kind][1].toLowerCase()}` : ''}</small></span>
                    <button class="btn sm" data-revert="${i}" title="Put it back as it was at the last save">Revert</button></div>`).join('')}</section>`;
        }).join('') + (others.length ? `<section class="rv-file"><h4>Other files</h4><p class="small muted">${others.map(([p, t]) => esc(t === null ? `delete ${p}` : p)).join(' · ')}</p></section>` : '');
        const dlg = modal(`<h3>Save ${toSave.length} file${toSave.length === 1 ? '' : 's'}?</h3>
            ${all ? '<p class="err">A problem can’t be traced to one file: nothing can be saved until it is fixed.</p>'
                : held.size ? `<p class="warn">${held.size} file${held.size === 1 ? ' has' : 's have'} a problem and ${held.size === 1 ? 'is' : 'are'} held back; the rest can be saved now.</p>` : ''}
            <div class="rv-list">${html || '<p class="muted">Only files with no record of their own.</p>'}</div>
            <div class="foot"><span class="muted small grow">Revert puts one record back as it was · Ctrl Z undoes too</span>
                <button class="btn" data-action="close-modal">Cancel</button>
                <button class="btn primary" id="rv-ok" ${toSave.length ? '' : 'disabled'}>${held.size && toSave.length ? `Save the other ${toSave.length}` : 'Save'}</button></div>`, 'wide');
        dlg.addEventListener('click', e => {
            const b = e.target.closest('[data-revert]');
            if (!b) return;
            revertChange(changes[Number(b.dataset.revert)]);
            closeModal(); edited(true); histCommit();
            save();
        });
        const ok = $('#rv-ok', dlg);
        ok.addEventListener('click', () => { closeModal(); writeFiles(toSave); });
        dlg.addEventListener('keydown', e => { if ((e.key === 'Enter' && !e.target.closest('a, button:not(#rv-ok)')) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's')) { e.preventDefault(); e.stopPropagation(); if (!ok.disabled) ok.click(); } });
        if (!ok.disabled) ok.focus();
    }
    /* A DM-only file is on no other computer: each save also keeps a dated copy of it in
       data/backups/ (git-ignored too). What was on disk is copied first, if no copy holds it yet. */
    const backupName = path => path.split('/').pop().replace(/\.json$/, '');
    async function backupList(path) {
        let names = null;
        try { names = await io.list(BACKUPS); } catch (e) { /* no folder yet */ }
        return (names || []).filter(n => new RegExp(`^${backupName(path)}-\\d{4}-\\d\\d-\\d\\d-\\d{6}(-before)?\\.json$`).test(n)).sort();
    }
    async function backUp(path, text, before = false) {
        if (!text || !text.trim() || text.trim() === '[]') return;
        const old = await backupList(path);
        if (old.length && await io.read(`${BACKUPS}/${old[old.length - 1]}`) === text) return;
        const d = new Date(), two = n => String(n).padStart(2, '0');
        const stamp = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;
        await io.write(`${BACKUPS}/${backupName(path)}-${stamp}${before ? '-before' : ''}.json`, text);
        for (const n of old.slice(0, Math.max(0, old.length + 1 - BACKUPS_KEPT))) await io.remove(`${BACKUPS}/${n}`);
    }
    // The dated copies of a DM-only list, and what each one holds
    async function showBackups(type = S.view.key) {
        const def = TYPES[type], names = (await backupList(def.file)).reverse();
        if (!names.length) { alertBox('No backup yet', `<p>A dated copy of your ${lc(esc(def.plural))} is kept on this PC each time you save them, in <code>${BACKUPS}</code>. The last ${BACKUPS_KEPT} are kept.</p>`); return; }
        const when = n => { const m = /(\d{4})-(\d\d)-(\d\d)-(\d\d)(\d\d)(\d\d)/.exec(n); return new Date(m[1], m[2] - 1, m[3], m[4], m[5], m[6]).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) + (n.includes('-before') ? ' (before that save)' : ''); };
        const dlg = modal(`<h3>Backups of your ${lc(esc(def.plural))}</h3>
            <p>One copy per save, on this PC only. Bringing one back changes nothing on disk until you save, and Ctrl Z undoes it.</p>
            <div class="fld"><label for="bk-pick">Copy of</label><select id="bk-pick">${names.map(n => `<option value="${esc(n)}">${esc(when(n))}</option>`).join('')}</select></div>
            <div class="rv-list" id="bk-list"></div>
            <div class="foot"><button class="btn" data-action="close-modal">Close</button></div>`, 'wide');
        let recs = [];
        const draw = () => {
            $('#bk-list', dlg).innerHTML = recs.map((r, i) => {
                const now = S.data[type].find(x => x.id === r.id), same = now && recSnap(type, now) === recSnap(type, r);
                return `<div class="rv-row"><span class="rv-t"><b>${esc(r.name || r.id)}</b><small>${same ? 'the same as now' : now ? 'changed since' : 'no longer in your list'}</small></span>
                    ${same ? '' : `<button class="btn sm" data-bk="${i}">${now ? 'Put this version back' : 'Bring back'}</button>`}</div>`;
            }).join('') || '<p class="muted">Empty.</p>';
        };
        const load = async () => {
            try { recs = JSON.parse(await io.read(`${BACKUPS}/${$('#bk-pick', dlg).value}`)) || []; }
            catch (e) { recs = []; toast('That copy could not be read.'); }
            draw();
        };
        $('#bk-pick', dlg).addEventListener('change', load);
        $('#bk-list', dlg).addEventListener('click', e => {
            const b = e.target.closest('[data-bk]'); if (!b) return;
            const r = JSON.parse(JSON.stringify(recs[+b.dataset.bk])), i = S.data[type].findIndex(x => x.id === r.id);
            if (i >= 0) S.data[type][i] = r; else S.data[type].push(r);
            edited(true); histCommit(); draw();
            toast(`“${r.name || r.id}” is back. Save to keep it.`);
        });
        await load();
    }
    async function writeFiles(files, force = false) {
        // Changed since this window read it (another dashboard window, a pull): saving would wipe that out
        if (!force) {
            try {
                const moved = [];
                for (const [p] of files) if (p in onDisk && await io.read(p) !== onDisk[p]) moved.push(p);
                if (moved.length) {
                    const dlg = modal(`<h3>Changed outside this window</h3>
                        <p>Since you opened or last saved here, something else changed ${moved.map(p => `<code>${esc(p)}</code>`).join(', ')}: another dashboard window, or an update of the site’s files.</p>
                        <p>Saving now replaces ${moved.length === 1 ? 'that file' : 'those files'} with what this window holds, and what was added elsewhere is lost. To keep it, cancel, then use “Reload from disk” (your unsaved changes here are then lost).</p>
                        <div class="foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn danger" id="mv-ok">Replace anyway</button></div>`);
                    $('#mv-ok', dlg).addEventListener('click', () => { closeModal(); writeFiles(files, true); });
                    $('[data-action="close-modal"]', dlg).focus();
                    return;
                }
            } catch (e) { alertBox('Saving failed', `<p>${esc(e.message)}</p><p>Nothing was written.</p>`); return; }
        }
        const typeOfFile = Object.fromEntries(Object.entries(TYPES).map(([t, d]) => [d.file, t]));
        const singleOfFile = Object.fromEntries(Object.entries(SINGLES).map(([n, d]) => [d.file, n]));
        let noCopy = '';
        try {
            for (const [path, text] of files) {
                const icon = path.match(/^images\/atlas_icons\/(.+)\.svg$/);
                if (text === null) { await io.remove(path); S.removals.delete(path); delete S.base[path]; if (icon) S.loadedIcons.delete(icon[1]); continue; }
                const mine = TYPES[typeOfFile[path]] && TYPES[typeOfFile[path]].dmOnly;
                if (mine) try { await backUp(path, await io.read(path), true); } catch (e) { noCopy = e.message; }
                await io.write(path, text); S.base[path] = text;
                if (mine) try { await backUp(path, text); } catch (e) { noCopy = e.message; } if (path in onDisk) onDisk[path] = text;
                if (icon) S.loadedIcons.add(icon[1]);
                // what is on disk now, for the undo history's draft
                const cur = H.stack[H.at] && H.stack[H.at].state;
                if (cur && typeOfFile[path]) H.disk[`t:${typeOfFile[path]}`] = cur[`t:${typeOfFile[path]}`];
                if (cur && singleOfFile[path]) H.disk[`s:${singleOfFile[path]}`] = cur[`s:${singleOfFile[path]}`];
            }
            snapshotRecords(files.map(([p]) => typeOfFile[p]).filter(Boolean));
            draftWrite();
            await listIcons();
            publishCount();
            saySaved(`Saved ${files.map(([p, t]) => (t === null ? 'deleted ' : '') + p.split('/').pop()).join(', ')}`);
            if (noCopy) alertBox('Saved, but without a backup', `<p>Your files are saved. The dated copy of the DM-only file could not be made:</p><p>${esc(noCopy)}</p>${APP ? '<p>If you just updated the dashboard, close it and start it again from its shortcut.</p>' : ''}`);
        } catch (e) {
            alertBox('Saving failed', `<p>${esc(e.message)}</p><p>Files written before the error are saved; the rest are not.</p>`);
        }
        renderNav(); renderList(); refreshChrome(); updateHeader(); if (S.page === 'home') renderHome(); else if (isBoard()) syncBoard();
    }

    /* ---------- publish (the app on the PC only) ----------
       Lists the files that differ from the last commit. Content (what the dashboard
       writes) and the pictures it shows are ticked, the rest is not; only ticked files go out. The app does the
       Git work and stops, changing nothing, at the first doubt. */
    let publishing = false;
    const isContent = path => /^images\/atlas_icons\//.test(path) || [...Object.values(TYPES), ...Object.values(SINGLES)].some(d => d.file === path);
    const contentName = path => { const d = [...Object.values(TYPES), ...Object.values(SINGLES)].find(x => x.file === path); return d ? d.plural || d.label : 'Map icon'; };
    async function publishCount() {
        if (!APP) return;
        const b = $('#publish-btn');
        b.hidden = false;
        try {
            const st = await appCall('GET', 'status'), n = st.files.length;
            b.textContent = n || st.ahead ? `Publish · ${n || st.ahead}` : 'Publish';
            b.title = n ? `${n} file${n === 1 ? ' differs' : 's differ'} from what is published` : st.ahead ? 'Committed on this PC, not sent yet' : 'Everything is published';
        } catch (e) { b.textContent = 'Publish'; b.title = e.message; }
    }
    function publishError(e) {
        modal(`<h3>${esc(e.title || 'Not published')}</h3><p>${esc(e.message)}</p>
            ${e.detail ? `<pre class="pub-detail">${esc(e.detail.trim())}</pre>` : ''}
            <div class="foot"><button class="btn primary" data-action="close-modal">OK</button></div>`);
    }
    async function publish() {
        if (publishing) return;
        let st;
        try { st = await appCall('GET', 'status'); } catch (e) { publishError(e); return; }
        const unsaved = dirtyFiles().length;
        const KIND = { added: ['add_circle', 'New'], changed: ['edit', 'Changed'], deleted: ['delete', 'Deleted'] };
        const row = (f, on) => `<label class="rv-row pub-row"><input type="checkbox" data-pub="${esc(f.path)}" ${on ? 'checked' : ''}>
            <span class="material-symbols-outlined rv-k rv-${f.kind}" title="${KIND[f.kind][1]}">${KIND[f.kind][0]}</span>
            <span class="rv-t">${isContent(f.path) ? `<b>${esc(contentName(f.path))}</b><small>${esc(f.path)}</small>` : esc(f.path)}</span></label>`;
        // a new picture your public content shows goes with it
        const text = Object.entries(serializeAll()).filter(([p]) => p !== PRIVATE_FILE && !Object.values(TYPES).some(d => d.dmOnly && d.file === p)).map(([, t]) => t).join('');
        const used = f => f.path.startsWith('images/') && f.kind !== 'deleted' && text.includes(f.path);
        const group = (title, note, files, on) => files.length ? `<section class="rv-file"><h4><label class="pub-all"><input type="checkbox" ${on ? 'checked' : ''}>${title} (${files.length})</label><span class="muted">${note}</span></h4>${files.map(f => row(f, on || used(f))).join('')}</section>` : '';
        const content = st.files.filter(f => isContent(f.path)), rest = st.files.filter(f => !isContent(f.path));
        const dlg = modal(`<h3>Publish to the site</h3>
            ${unsaved ? `<p class="pub-note">${unsaved} file${unsaved === 1 ? ' has' : 's have'} edits you have not saved: they are not part of this. <button class="btn sm" id="pub-save">Save first</button></p>` : ''}
            ${st.branch && st.branch !== 'main' ? `<p class="pub-note">The folder is on the branch “${esc(st.branch)}”: this goes there, not to the live site (main).</p>` : ''}
            ${st.ahead ? `<p class="pub-note">Also sent: ${st.ahead} commit${st.ahead === 1 ? '' : 's'} already made on this PC (${st.commits.map(c => `“${esc(c)}”`).join(', ')}).</p>` : ''}
            <div class="rv-list">${group('Content', 'what you edit here', content, true)}${group('Other files', 'pages, scripts, pictures… changed in the folder outside the dashboard', rest, false)}
                ${st.files.length ? '' : `<p class="muted">${st.ahead ? 'No other change.' : 'Everything is published.'}</p>`}</div>
            ${st.files.length ? '<label class="pub-msg">Note for the history <input id="pub-msg" type="text" autocomplete="off"></label>' : ''}
            <div class="foot"><span class="muted small grow" id="pub-sum"></span>
                <button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" id="pub-ok">Publish</button></div>`, 'wide');
        const ok = $('#pub-ok', dlg), msg = $('#pub-msg', dlg), boxes = $$('[data-pub]', dlg);
        let typed = false;
        const picked = () => boxes.filter(b => b.checked).map(b => b.dataset.pub);
        const refresh = () => {
            const p = picked();
            ok.disabled = !p.length && !st.ahead;
            $('#pub-sum', dlg).textContent = p.length ? `${p.length} of ${boxes.length} files go public` : '';
            if (msg && !typed) { const names = p.map(x => (isContent(x) ? contentName(x) : x.split('/').pop())); const u = [...new Set(names)]; msg.value = p.length ? `Update ${u.slice(0, 4).join(', ')}${u.length > 4 ? '…' : ''}` : ''; }
            $$('.pub-all input', dlg).forEach(a => { const own = $$('[data-pub]', a.closest('section')), n = own.filter(b => b.checked).length; a.checked = n === own.length; a.indeterminate = n > 0 && n < own.length; });
        };
        dlg.addEventListener('change', e => {
            if (e.target.closest('.pub-all')) $$('[data-pub]', e.target.closest('section')).forEach(b => { b.checked = e.target.checked; });
            refresh();
        });
        if (msg) msg.addEventListener('input', () => { typed = true; });
        if (unsaved) $('#pub-save', dlg).addEventListener('click', () => { closeModal(); save(); });
        ok.addEventListener('click', async () => {
            const paths = picked();
            publishing = true;
            modal('<h3>Publishing…</h3><p class="muted">If a GitHub sign-in window opens, complete it there.</p>');
            let out, err;
            try { out = await appCall('POST', 'publish', JSON.stringify({ paths, message: msg ? msg.value : '', unsaved: !!dirtyFiles().length })); }
            catch (e) { err = e; }
            publishing = false;
            closeModal();
            // GitHub's newer changes are now in the folder: show them, or the next save would undo them
            const merged = (out || err).merged || [];
            if (merged.length) await reloadDisk().catch(e => { err = err || e; });
            if (err) publishError(err);
            else modal(`<h3>Published</h3><p>${out.branch === 'main' ? 'The site updates in a minute or two.' : `Sent to the branch “${esc(out.branch)}”.`}</p>
                ${merged.length ? `<p>Newer changes from GitHub were brought into your folder:</p><pre class="pub-detail">${esc(merged.join('\n'))}</pre>` : ''}
                <div class="foot"><button class="btn primary" data-action="close-modal">OK</button></div>`);
            const b = $('#modal .foot .btn'); if (b) b.focus();
            publishCount();
        });
        refresh();
        if (!ok.disabled) ok.focus();
    }
    // Nothing may change under a publish
    document.addEventListener('keydown', e => { if (publishing) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);

    /* =================================================================
       HELPERS
       ================================================================= */
    const isSingle = () => S.view.kind === 'single';
    const curDef = () => (isSingle() ? SINGLES[S.view.key] : TYPES[S.view.key]);
    const curRecord = () => (isSingle() ? S.singles[S.view.key] : (S.data[S.view.key] || []).find(r => r.id === S.sel) || null);
    const typeOfId = id => Object.keys(TYPES).find(t => S.data[t].some(r => r.id === id)) || null;
    const allIds = () => new Set(Object.values(S.data).flat().map(r => r.id));
    const ofRecord = (list, type, id) => list.filter(e => e.startsWith(`[${type}] ${id}.`) || e.startsWith(`[${type}] ${id}:`) || e.startsWith(`[private] ${id}.`) || e.startsWith(`[private] ${type} "${id}"`));
    const recordErrors = (type, id) => ofRecord(S.issues.errors, type, id);
    const recordWarnings = (type, id) => ofRecord(S.issues.warnings, type, id);
    const singleIssues = (list, name) => list.filter(e => e.startsWith(`[${name}]`));
    // A path may start with "@<id>": it then reaches into that record, not the open one
    // (a hero's form edits the hero's sheets, which live in the campaigns: ['@<campaign>', 'sheets', 0, …])
    const recById = id => { for (const list of Object.values(S.data)) { const r = list.find(x => x.id === id); if (r) return r; } return null; };
    const isRooted = path => typeof path[0] === 'string' && path[0][0] === '@';
    const rooted = (obj, path) => (isRooted(path) ? [recById(path[0].slice(1)), path.slice(1)] : [obj, path]);
    function getAt(obj, path) { [obj, path] = rooted(obj, path); return path.reduce((o, k) => (o == null ? undefined : o[k]), obj); }
    function setAt(obj, path, value) {
        [obj, path] = rooted(obj, path);
        if (!obj) return;
        let o = obj;
        for (let i = 0; i < path.length - 1; i++) {
            if (o[path[i]] == null || typeof o[path[i]] !== 'object') o[path[i]] = typeof path[i + 1] === 'number' ? [] : {};
            o = o[path[i]];
        }
        const last = path[path.length - 1];
        if (value === undefined) delete o[last]; else o[last] = value;
    }
    const pathAttr = path => esc(JSON.stringify(path));
    const fid = path => 'f_' + path.join('_').replace(/[^a-zA-Z0-9_]/g, '-');
    const nameOf = id => { const r = S.store && S.store.get(id); if (r) return r.name; const v = planePlace(id); return v ? v.name : id; };
    // A place of a plane (plane.places[]), picked in a refs field with planePlaces: "<plane>~<place>"
    const planePlace = id => { const v = S.store && S.store.planePart ? S.store.planePart(id) : null; return v && v.part === 'place' ? v : null; };
    /* Hidden from players (record.hidden, data/schema.js header): the record, and what
       follows it (places inside, NPCs living there, sessions of a hidden campaign…),
       never reaches the site. hiddenWhy: 'own', 'campaigns', or the id it follows. */
    const isHiddenId = id => !!(S.store && S.store.hidden && S.store.hidden.has(id));
    const hiddenWhy = id => (isHiddenId(id) ? ATH.hiddenBecause(schema, S.data, id, S.store.hidden) : null);
    const hiddenTag = id => {
        if (!isHiddenId(id)) return '';
        const why = hiddenWhy(id);
        const tip = why === 'own' ? 'Hidden from players' : why === 'campaigns' ? 'Hidden from players: only in hidden campaigns' : `Hidden from players, with ${nameOf(why)}`;
        return `<span class="hid material-symbols-outlined ${why === 'own' ? 'own' : ''}" title="${esc(tip)}">visibility_off</span>`;
    };
    function setHidden(rec, on) {
        if (on) rec.hidden = true; else delete rec.hidden;
        edited(true);
        toast(on ? `“${rec.name || rec.id}” is hidden from players` : `“${rec.name || rec.id}” will be on the site once saved`);
    }
    const enumOpts = f => (f.enum ? S.store.enumOptions(f.enum) : (f.options || []).map(o => ({ id: o, label: o })));
    const enumLabel = (name, id) => (S.store.enumOptions(name).find(o => o.id === id) || {}).label || id || '';
    const typeLabel = t => (TYPES[t] ? TYPES[t].label : t);

    /* ---------- colour: only where it says something (the .k-- and .v-- classes of dashboard.html) ---------- */
    // The kind of a linked record, in the colours of the site's own links (.kw-* in styles/main-style.css)
    const KIND = { npc: 'person', hero: 'person', faction: 'faction', creature: 'monster', item: 'object', spell: 'spell', deity: 'deity', plane: 'plane', lore: 'lore' };
    const kindOf = (type, rec) => (TYPES[type] && TYPES[type].place ? 'place' : type === 'lore' && rec && rec.kind ? rec.kind : KIND[type]);
    const kindCls = (type, rec) => { const k = kindOf(type, rec); return k ? `k--${k}` : ''; };
    const recCls = id => { const rec = S.store.get(id); return rec ? kindCls(S.store.typeOf(rec), rec) : ''; };
    // The value of a choice: good to bad, rarity, school. A list that isn't here stays plain.
    const SAME = v => slug(v);
    const threatTint = v => ({ harmless: 'good', friendly: 'good', low: 'low', moderate: 'mid', high: 'high', severe: 'high', lethal: 'bad', omega: 'bad' })[slug(v)];
    const standingTint = v => (/all(y|ied)|friendly/i.test(v) ? 'good' : /hostile|enemy|displeased/i.test(v) ? 'bad' : 'dim');   // as in scripts/personae.js
    const TINTS = {
        relation: standingTint, factionStatus: standingTint,
        sentiment: v => ({ like: 'good', dislike: 'bad' })[v],
        creatureThreat: threatTint, threatLevel: threatTint,
        rumourTruth: v => ({ true: 'good', partly: 'warn', false: 'bad' })[v],
        noticeStatus: v => ({ open: 'good', taken: 'mid', done: 'dim' })[v],
        sessionStatus: v => ({ tentative: 'tbd', postponed: 'warn', cancelled: 'bad' })[v],
        reactionKind: v => ({ boon: 'good', bane: 'bad' })[v],
        readingTone: v => ({ bright: 'warn', dark: 'tbd' })[v],
        itemRarity: SAME, potionRarity: SAME, spellSchool: SAME,
    };
    const tintCls = (name, v) => { const t = v && TINTS[name] && TINTS[name](v); return t ? `v--${t}` : ''; };
    // The line under a name in a list: its coloured words
    const LIST_TINTS = { faction: 'factionStatus', creature: 'creatureThreat', spell: 'spellSchool', item: 'itemRarity', rumour: 'rumourTruth', notice: 'noticeStatus' };
    function subHtml(type, r, parts) {
        const name = LIST_TINTS[type], key = { faction: 'status', creature: 'threat', spell: 'school', item: 'rarity', rumour: 'truth', notice: 'status' }[type];
        const v = type === 'faction' ? S.store.standing(r.id) : type === 'notice' ? r.status || 'open' : r[key];
        const word = name && v ? String(enumLabel(name, v)).split(' (')[0] : '';
        return parts.map(p => { const c = word && p === word ? tintCls(name, v) : ''; return c ? `<b class="${c}">${esc(p)}</b>` : esc(p); }).join(' · ');
    }
    // A price in coins, each in its metal
    const coinHtml = text => esc(text).replace(/([\d.,]+)\s*(pp|gp|ep|sp|cp)\b/g, '<span class="coin--$2">$1 $2</span>');
    // lowercase, except names that start with an acronym (NPC, POI)
    const lc = s => (/^[A-Z]{2}/.test(String(s || '')) ? String(s) : String(s || '').toLowerCase());

    // The picture in front of a row (Cast) and of the party on Home: a face, a faction's crest, else the initial
    const PIC_TYPES = new Set(['npc', 'hero', 'deity', 'faction']);
    function rowPic(type, r) {
        if (!PIC_TYPES.has(type)) return '';
        const attr = src => { const url = S.thumbUrls.get(src); return url ? `src="${esc(url)}"` : `data-thumb="${esc(src)}"`; };
        if (type === 'faction' && ATH.crest) return `<span class="pic pic--crest">${ATH.crest.html(r, { picture: attr })}</span>`;
        const src = r.avatar || r.portrait || r.image;
        return `<span class="pic">${esc(String(r.name || '?').replace(/^The /, '')[0] || '?')}${src ? `<img ${attr(src)} alt="" draggable="false">` : ''}</span>`;
    }
    // The line under the title of a form: who or what the record is
    function leadLine(type, r) {
        const def = TYPES[type], sub = subtitle(type, r), the = s => String(s).replace(/^The /, 'the ');
        if (type === 'npc') return [r.role, r.home ? `found at ${the(nameOf(r.home))}` : ''].filter(Boolean).join(', ') || def.label;
        if (def.place) return r.parent ? `${def.label} in ${the(nameOf(r.parent))}` : def.label;
        if (type === 'session') return [r.number != null ? `Session ${r.number}` : def.label, r.campaign ? nameOf(r.campaign) : ''].filter(Boolean).join(' of ');
        if (type === 'hero') return sub.replace(/^Lv /, 'Level ').split(' · ').join(', ') || def.label;
        if (wsOfDef(def) === 'cast' || type === 'spell' || type === 'item' || type === 'creature') return [def.label, ...sub.split(' · ')].filter(Boolean).join(', ');
        return def.label;
    }
    // Second line of a record in the list
    function subtitle(type, r) {
        const def = TYPES[type];
        const nb = n => (n === 0 ? 'Cantrip' : n != null ? `Level ${n}` : '');
        if (def.place && r.parent) return nameOf(r.parent);
        if (def.place) return r.subtitle || '';
        switch (type) {
            case 'npc': return r.role || r.whereabouts || '';
            case 'folio': return r.recipe && r.recipe.seed ? `Seed ${r.recipe.seed}` : 'No circle yet';
            case 'faction': return r.stub ? 'Stub' : S.store.standing(r.id);
            case 'lore': return r.kind || '';
            case 'tome': return [r.draft ? 'Draft' : '', r.kind, r.category].filter(Boolean).join(' · ');
            case 'handout': return [r.draft ? 'Draft' : '', r.category, r.campaign ? nameOf(r.campaign) : ''].filter(Boolean).join(' · ');
            case 'creature': return [r.threat, r.phylogeny || r.realm].filter(Boolean).join(' · ');
            case 'spell': return [nb(r.level), r.school].filter(Boolean).join(' · ');
            case 'item': return [r.rarity, r.type].filter(Boolean).join(' · ');
            case 'campaign': return [r.partyName, (r.party || []).length ? `${r.party.length} heroes` : ''].filter(Boolean).join(' · ');
            case 'session': return [r.number != null ? `#${r.number}` : '', r.date && S.store.calendar ? S.store.calendar.format(r.date, { weekday: false, era: false }) : '', r.arc || ''].filter(Boolean).join(' · ');
            case 'festival': return [r.on && r.on.month ? `${r.on.day || '?'} ${r.on.month}${Number(r.days) > 1 ? ` · ${r.days} days` : ''}` : 'No date', r.kind && r.kind !== 'festival' ? enumLabel('festivalKind', r.kind) : ''].filter(Boolean).join(' · ');
            case 'plane': return [r.sealed ? 'Sealed' : '', r.kind === 'circle' ? `circle ${r.circle || '?'}` : '', r.kind === 'demiplane' && r.anchor ? `in ${nameOf(r.anchor)}` : ''].filter(Boolean).join(' · ');
            case 'event': return [r.sealed ? 'Hidden' : '', eventWhen(r), r.kind && r.kind !== 'event' ? enumLabel('eventKind', r.kind).split(' (')[0] : ''].filter(Boolean).join(' · ');
            case 'hero': {
                const c = (S.data.campaign || []).find(x => x.id === curCampaign()), sh = c && (c.sheets || []).find(b => b && b.hero === r.id);
                return [sh && sh.level ? `Lv ${sh.level}` : '', (sh && sh.classLine) || r.raceClass].filter(Boolean).join(' · ');
            }
            case 'feature': return [enumLabel('featureKind', r.kind), r.source].filter(Boolean).join(' · ');
            case 'menuItem': return `${r.basePrice ?? '?'} cp · ${enumLabel('tavernTier', r.minTier)}–${enumLabel('tavernTier', r.maxTier)}`;
            case 'service': return [`${r.basePrice ?? '?'} cp`, r.unit].filter(Boolean).join(' · ');
            case 'shopGood': return `${r.basePrice ?? '?'} cp${r.unit ? ' · ' + r.unit : ''}${r.tags && r.tags.includes('illicit') ? ' · illicit' : ''}`;
            case 'templeService': return [`${r.basePrice ?? '?'} cp`, r.unit].filter(Boolean).join(' · ');
            case 'blessing': return (r.deities || []).length ? r.deities.map(nameOf).join(', ') : 'Any temple';
            case 'deity': return r.epithet || (r.domains || []).join(', ');
            case 'rumour': return [r.truth ? enumLabel('rumourTruth', r.truth) : 'Truth not set', r.source].filter(Boolean).join(' · ');
            case 'notice': return [enumLabel('noticeKind', r.kind), enumLabel('noticeStatus', r.status || 'open').split(' (')[0]].filter(Boolean).join(' · ');
            case 'practice': return [r.method === 'omen' ? 'Omens' : r.method === 'cast' ? (r.pieceSet ? `Cast · ${nameOf(r.pieceSet)}` : 'Cast, no set') : r.deck ? nameOf(r.deck) : 'Cards, no deck', typeof r.basePrice === 'number' ? `${r.basePrice} cp` : 'Donation'].join(' · ');
            case 'pieceSet': { const n = S.data.castPiece.filter(c => c.pieceSet === r.id).length; return `${n} piece${n === 1 ? '' : 's'} · ${enumLabel('pieceLook', r.look || 'stones')}`; }
            case 'castPiece': return [r.number, (r.keywords || []).join(', '), r.symmetric ? 'no merkstave' : ''].filter(x => x !== '' && x != null).join(' · ');
            case 'deck': { const n = S.data.fortuneCard.filter(c => c.deck === r.id).length; return `${n} card${n === 1 ? '' : 's'}${r.noReversals ? ' · upright only' : ''}`; }
            case 'fortuneCard': return [ATH.fortuneCard ? ATH.fortuneCard.roman(r.number) : r.number, r.image ? '' : 'no picture'].filter(Boolean).join(' · ');
            case 'spread': { const n = (r.positions || []).length; return `${n} card${n === 1 ? '' : 's'}${r.layout === 'cross' ? ' · cross' : ''}`; }
            case 'omen': return r.meaning || '';
            case 'prophecy': return [(r.campaigns || []).map(nameOf).join(', ') || 'No campaign', r.practice ? nameOf(r.practice) : ''].filter(Boolean).join(' · ');
            case 'readingRule': return [enumLabel('readingPattern', r.when).replace(/ \(.*\)$/, ''),
            (r.cards || []).length ? r.cards.map(nameOf).join(' + ') : r.deck ? nameOf(r.deck) : 'Every deck',
            (r.spreads || []).length ? r.spreads.map(nameOf).join(', ') : ''].filter(Boolean).join(' · ');
        }
        return r.subtitle || '';
    }
    // When an event happens, in short: "1341 – 1381 LF", "c. 993 LF", "Old Days"
    function eventWhen(r) {
        const cal = S.store.calendar;
        if (r.oldDays) return `${cal ? cal.before : 'The Old Days'}${r.order != null ? ' · #' + r.order : ''}`;
        if (!cal || !r.date || r.date.year == null) return 'No date';
        const end = r.end && r.end.year != null ? ' – ' + cal.format(r.end, { weekday: false }) : '';
        return cal.format(r.date, { weekday: false, era: !end }) + end;
    }
    // Heading a record is grouped under in the list ({key, label, rank}), or null
    function listGroup(type, r) {
        const byEnum = (name, id, none) => {
            const opts = S.store.enumOptions(name), i = opts.findIndex(o => o.id === id);
            return i < 0 ? { key: '~', label: none, rank: 999 } : { key: id, label: opts[i].label, rank: i };
        };
        const up = (t) => { const p = S.store.ancestors(r.id).find(a => S.store.typeOf(a) === t); return p ? { key: p.id, label: p.name } : null; };
        switch (type) {
            case 'country': case 'settlement': case 'district':
                return r.parent ? { key: r.parent, label: nameOf(r.parent) } : { key: '~', label: 'Nowhere', rank: 999 };
            case 'poi': return up('settlement') || up('country') || { key: '~', label: 'Elsewhere', rank: 999 };
            case 'session': return r.campaign ? { key: r.campaign, label: nameOf(r.campaign) } : { key: '~', label: 'No campaign', rank: 999 };
            case 'handout': return r.campaign ? { key: r.campaign, label: nameOf(r.campaign) } : { key: '~', label: 'No campaign', rank: 999 };
            case 'spell': return typeof r.level === 'number' ? { key: 'l' + r.level, label: r.level === 0 ? 'Cantrips' : `Level ${r.level}`, rank: r.level } : { key: '~', label: 'No level', rank: 99 };
            case 'item': return byEnum('itemRarity', r.rarity, 'No rarity');
            case 'feature': return byEnum('featureKind', r.kind, 'No kind');
            case 'deity': return byEnum('deityTier', r.tier, 'No tier');
            case 'plane': { const g = byEnum('planeKind', r.kind, 'No kind'); return { ...g, label: g.label.split(' (')[0] }; }
            case 'menuItem': return byEnum('menuCategory', r.category, 'No category');
            case 'shopGood': return byEnum('shopCategory', r.category, 'No shelf');
            case 'templeService': return byEnum('templeCategory', r.category, 'No kind');
            case 'lore': return byEnum('loreKind', r.kind, 'No kind');
            case 'tome': return byEnum('tomeKind', r.kind, 'No kind');
            case 'rumour': case 'notice': case 'prophecy': return r.where ? { key: r.where, label: nameOf(r.where) } : { key: '~', label: 'Nowhere', rank: 999 };
            case 'fortuneCard': return r.deck ? { key: r.deck, label: nameOf(r.deck) } : { key: '~', label: 'No deck', rank: 999 };
            case 'castPiece': return r.pieceSet ? { key: r.pieceSet, label: nameOf(r.pieceSet) } : { key: '~', label: 'No set', rank: 999 };
            case 'omen': return r.practice ? { key: r.practice, label: nameOf(r.practice) } : { key: '~', label: 'No practice', rank: 999 };
            // Festivals, by month, in the order of the year
            case 'festival': {
                const cal = S.store.calendar;
                const i = cal && r.on ? cal.months.findIndex(m => m.name === r.on.month) : -1;
                return i < 0 ? { key: '~', label: 'No date', rank: 999 } : { key: 'm' + i, label: cal.months[i].name, rank: i };
            }
            // The timeline, oldest first: the Old Days, then by century
            case 'event': {
                if (r.oldDays) return { key: 'old', label: S.store.calendar ? S.store.calendar.before : 'The Old Days', rank: -1e9 };
                const y = r.date && Number(r.date.year);
                if (!y && y !== 0) return { key: '~', label: 'No date', rank: 1e9 };
                const c = Math.floor(y / 100) * 100;
                const era = S.store.calendar ? S.store.calendar.era : '';
                return { key: 'c' + c, label: (c ? `${c}s ${era}` : `Years 1–99 ${era}`).trim(), rank: c };
            }
        }
        return null;
    }
    // The records of the current type as the list shows them (search aside): grouped, sorted
    function orderedRecords(type) {
        const recs = [...S.data[type]];
        if (TYPES[type].order) recs.sort(ATH.comparator(TYPES[type].order));
        // Festivals: in the order of the year
        if (type === 'festival') recs.sort((a, b) => ((a.on && a.on.day) || 99) - ((b.on && b.on.day) || 99));
        // Events: in the order of the timeline (oldest first)
        if (type === 'event' && S.store.calendar) {
            const cal = S.store.calendar;
            recs.sort((a, b) => (a.oldDays && b.oldDays ? (a.order ?? 1e9) - (b.order ?? 1e9) : 0)
                || (!a.oldDays && !b.oldDays && cal.isDate(a.date) && cal.isDate(b.date) ? cal.compare(a.date, b.date) : 0));
        }
        const groups = new Map();
        recs.forEach((r, i) => {
            const g = listGroup(type, r);
            const key = g ? g.key : '';
            if (!groups.has(key)) groups.set(key, { ...(g || { label: '' }), first: i, recs: [] });
            groups.get(key).recs.push(r);
        });
        // POIs: a place inside another POI comes right under it (and its own places under
        // it in turn), wherever it sits in the file. The list indents it (renderList).
        if (type === 'poi') groups.forEach(g => {
            const here = new Set(g.recs.map(r => r.id));
            const kids = new Map();
            g.recs.forEach(r => { if (here.has(r.parent)) kids.set(r.parent, [...(kids.get(r.parent) || []), r]); });
            const out = [], seen = new Set();
            const walk = r => { if (seen.has(r.id)) return; seen.add(r.id); out.push(r); (kids.get(r.id) || []).forEach(walk); };
            g.recs.filter(r => !here.has(r.parent)).forEach(walk);
            g.recs.forEach(walk);       // a loop of parents (flagged by the checks) still shows
            g.recs = out;
        });
        return [...groups.values()].sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0) || a.first - b.first);
    }
    function toast(msg) {
        const t = $('#toast');
        t.textContent = msg; t.classList.add('show');
        clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600);
    }

    // In the whole window of a folio or a tome, the Save button says it. (A message fading in and out over a folio
    // can turn the screen black for an instant, twice, with some graphics cards.)
    function saySaved(msg) {
        const b = $('.studio-save');
        if (!b) { if (folioFrame()) folioTell({ type: 'sigil-saved', msg }); else toast(msg); return; }
        b.textContent = 'Saved'; b.title = msg;
        clearTimeout(saySaved.t); saySaved.t = setTimeout(() => { b.textContent = 'Save'; b.title = 'Ctrl S'; }, 1800);
    }

    /* =================================================================
       MODAL, MENU, TOOLTIP
       ================================================================= */
    function modal(html, cls = '') {
        const m = $('#modal');
        m.className = cls === 'top' ? 'top' : '';
        m.innerHTML = `<div class="dlg ${cls}">${html}</div>`;
        m.hidden = false;
        return m.firstElementChild;
    }
    function closeModal() { $('#modal').hidden = true; $('#modal').innerHTML = ''; }
    function alertBox(title, body) {
        modal(`<h3>${esc(title)}</h3>${body}<div class="foot"><button class="btn primary" data-action="close-modal">OK</button></div>`);
    }
    // "[plane] plane-of-water.revealedIn: message" -> the record's name, the field's label and the message, ids as names
    function plainIssue(e) {
        const m = /^\[([a-zA-Z]+)\] ([^.:\s"]+)([^:\s]*): (.+)$/s.exec(e), def = m && (TYPES[m[1]] || SINGLES[m[1]]);
        if (!def) return { text: e.replace(/^\[[^\]]+\] /, '') };
        const one = !TYPES[m[1]], rec = one ? null : S.data[m[1]].find(r => r.id === m[2]);
        if (!one && !rec) return { text: e.replace(/^\[[^\]]+\] /, '') };
        const labels = [];
        let fields = def.fields;
        for (const k of ((one ? m[2] : '') + m[3]).replace(/\[\d+\]/g, '').split('.').filter(Boolean)) {
            const f = fields && fields[k];
            if (!f) break;
            labels.push(f.label || k); fields = f.fields;
        }
        const sealed = /^sealed and (learned|met) in no campaign yet$/.exec(m[4]);
        const text = sealed ? `sealed, and not yet ${sealed[1]} in any campaign` : m[4].replace(/"([^"]+)"/g, (all, id) => (S.store.get(id) ? `“${nameOf(id)}”` : all));
        return { type: m[1], id: one ? '' : rec.id, single: one ? m[1] : '', name: one ? def.label : rec.name || rec.id, text: labels.length && !sealed ? `${text} (${labels[labels.length - 1]})` : text };
    }
    function issueLine(e) {
        const m = e.match(/^\[([a-zA-Z]+)\] ([^.:\s"]+)/);
        const target = m && TYPES[m[1]] ? `data-jump="${esc(m[2])}"` : m && SINGLES[m[1]] ? `data-jump-single="${esc(m[1])}"` : '';
        const p = plainIssue(e);
        return `<li><a href="#" ${target} title="${esc(e)}">${p.name ? `<b>${esc(p.name)}</b>: ` : ''}${esc(p.text)}</a></li>`;
    }
    function showIssues(fromSave) {
        const { errors, warnings } = S.issues;
        const title = errors.length
            ? `${errors.length} problem${errors.length === 1 ? '' : 's'} to fix${fromSave ? ' before saving' : ''}`
            : `${warnings.length} warning${warnings.length === 1 ? '' : 's'}`;
        modal(`<h3>${title}</h3>
            ${fromSave ? '<p class="muted">Nothing was saved. Click a line to open the record.</p>' : '<p class="muted">Click a line to open the record.</p>'}
            ${errors.length ? `<ul class="issues">${errors.map(issueLine).join('')}</ul>` : ''}
            ${warnings.length ? `<h4 class="issues-h">Warnings <span class="muted">(saving is still allowed)</span></h4><ul class="issues issues--warn">${warnings.map(issueLine).join('')}</ul>` : ''}
            <div class="foot"><button class="btn" data-action="close-modal">Close</button></div>`, 'wide');
    }
    function openMenu(btn, items) {
        closeMenu();
        const m = document.createElement('div');
        m.className = 'menu'; m.id = 'menu';
        m.setAttribute('role', 'menu');
        // an item: {action, icon, label, dir, data: {k: v}, danger, disabled, on} · {head} · {note} · null (a rule)
        m.innerHTML = items.map(i => !i ? '<hr>' : i.head ? `<div class="menu-h">${esc(i.head)}</div>` : i.note ? `<div class="menu-note">${esc(i.note)}</div>`
            : `<button role="menuitem" data-action="${i.action}" ${i.dir ? `data-dir="${i.dir}"` : ''} ${Object.entries(i.data || {}).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')}
                class="${i.danger ? 'danger' : ''} ${i.on ? 'on' : ''}" ${i.disabled ? 'disabled' : ''}>
            <span class="material-symbols-outlined">${i.icon}</span>${esc(i.label)}</button>`).join('');
        document.body.appendChild(m);
        const r = btn.getBoundingClientRect();
        m.style.top = `${r.bottom + 6}px`;
        m.style.left = `${Math.max(8, Math.min(window.innerWidth - m.offsetWidth - 8, btn.dataset.menuLeft ? r.left : r.right - m.offsetWidth))}px`;
        const first = $('button:not(:disabled)', m); if (first) first.focus({ preventScroll: true });
    }
    function closeMenu() { const m = $('#menu'); if (m) m.remove(); }
    // Labels of the icon rail, and other [data-tip] elements
    function showTip(el) {
        const tip = $('#tip');
        tip.textContent = el.dataset.tip;
        tip.hidden = false;
        const r = el.getBoundingClientRect();
        tip.style.top = `${r.top + r.height / 2 - tip.offsetHeight / 2}px`;
        tip.style.left = `${r.right + 8}px`;
    }

    /* =================================================================
       WORKSPACES
       ================================================================= */
    // The rail. Each type and one-object file says its workspace in the schema (`workspace`);
    // one that says none (or an unknown one) lands in Tables, under its `group`.
    const WS = [
        { id: 'home', label: 'Home', icon: 'home' },
        { id: 'atlas', label: 'Atlas', icon: 'travel_explore', blurb: 'Every place in one tree: continents, countries, settlements, districts, points of interest and the places inside them.' },
        { id: 'cast', label: 'Cast', icon: 'groups', blurb: 'NPCs, factions, heroes and the Pantheon.' },
        { id: 'chronicle', label: 'Chronicle', icon: 'history_edu', blurb: 'Campaigns, sessions, the Book of Days (timeline and festivals), rumours and notice boards, filtered by the campaign in the top bar.' },
        { id: 'codex', label: 'Codex', icon: 'menu_book', blurb: 'Glossary, tomes, handouts, bestiary, spellbook, items and the planes of existence.' },
        { id: 'tables', label: 'Tables', icon: 'table_view', blurb: 'The pools the site draws from, each one a grid: markets, faith, divination, alchemy, folios.' },
        { id: 'site', label: 'Site', icon: 'settings', bottom: true, blurb: 'World map, settings, the homepage, upcoming sessions and the map icons.' },
    ];
    const WS_BY = Object.fromEntries(WS.map(w => [w.id, w]));
    const wsOfDef = d => (d && d.workspace && WS_BY[d.workspace] && d.workspace !== 'home' ? d.workspace : 'tables');
    const curWs = () => (S.page === 'home' ? 'home' : wsOfDef(curDef()));
    const ALL_ENTRIES = [
        ...Object.entries(TYPES).map(([key, d]) => ({ kind: 'type', key, d })),
        ...Object.entries(SINGLES).map(([key, d]) => ({ kind: 'single', key, d })),
    ];
    const wsEntries = ws => ALL_ENTRIES.filter(e => wsOfDef(e.d) === ws);
    const entryDirty = e => (e.kind === 'type' ? S.data[e.key].some(r => isDirtyRec(e.key, r)) : isDirtySingle(e.key));
    const entryLabel = e => e.d.navLabel || e.d.plural || e.d.label;
    // A table (and the map icons) opens as a board: a grid / gallery, the open record beside it
    const isBoard = () => S.page !== 'home' && ((S.view.kind === 'type' && curWs() === 'tables') || (S.view.kind === 'single' && S.view.key === 'mapIcons'));
    const PLACE_TYPES = Object.keys(TYPES).filter(t => TYPES[t].place);

    /* ---------- the campaign the lists show ---------- */
    const campOf = () => (S.camp && S.camp !== 'all' && S.data.campaign.some(c => c.id === S.camp) ? S.camp : null);
    const curCampaign = () => campOf() || S.store.settings.currentCampaign || '';
    const CAMP_TYPES = new Set(['npc', 'hero', 'faction', 'session', 'handout', 'rumour', 'notice', 'prophecy']);
    function inCampaign(type, r, camp) {
        const c = S.data.campaign.find(x => x.id === camp) || {};
        switch (type) {
            case 'npc': return !(r.campaigns || []).length || r.campaigns.some(x => x && x.campaign === camp);
            case 'session': case 'handout': return !r.campaign || r.campaign === camp;
            case 'rumour': case 'notice': case 'prophecy': return !(r.campaigns || []).length || r.campaigns.includes(camp);
            case 'hero': return !S.data.campaign.some(x => (x.party || []).includes(r.id)) || (c.party || []).includes(r.id);
            case 'faction': {
                const listed = x => (x.standings || []).some(s => s && s.faction === r.id);
                return !S.data.campaign.some(listed) || listed(c);
            }
        }
        return true;
    }
    const campFilter = type => { const camp = campOf(); return camp && CAMP_TYPES.has(type) ? r => inCampaign(type, r, camp) : null; };
    function renderCampBtn() {
        const b = $('#camp-btn'), camp = campOf();
        b.className = 'camp-btn' + (camp ? '' : ' all');
        b.innerHTML = `<span class="t">${esc(camp ? nameOf(camp) : 'All campaigns')}</span><span class="material-symbols-outlined">expand_more</span>`;
    }
    function campMenu(btn) {
        const camp = campOf() || 'all';
        openMenu(btn, [
            { head: 'Lists show' },
            ...S.data.campaign.map(c => ({ action: 'camp', data: { camp: c.id }, icon: c.id === camp ? 'radio_button_checked' : 'radio_button_unchecked', label: c.name || c.id, on: c.id === camp })),
            { action: 'camp', data: { camp: 'all' }, icon: camp === 'all' ? 'radio_button_checked' : 'radio_button_unchecked', label: 'All campaigns', on: camp === 'all' },
            { note: 'Filters NPCs, heroes, factions, sessions, handouts, rumours and notices. New sessions, rumours and notices go in this campaign. The site’s default is in Site › Settings.' },
        ]);
    }

    /* ---------- rail and breadcrumbs ---------- */
    // Cast, Chronicle, Codex: their lists are named in the rail (Tables and Site name theirs in the list column)
    const RAIL_TOOLS = new Set(['cast', 'chronicle', 'codex']);
    function railTools(ws) {
        return wsEntries(ws).map(e => {
            const f = e.kind === 'type' && campFilter(e.key), on = S.view.kind === e.kind && S.view.key === e.key;
            const n = e.kind !== 'type' ? '' : f ? S.data[e.key].filter(f).length : S.data[e.key].length;
            return `<button class="rs ${on ? 'on' : ''}" ${on ? 'aria-current="page"' : ''} data-nav="${e.kind}:${e.key}">${esc(entryLabel(e))}${entryDirty(e) ? '<span class="dot" title="Unsaved changes"></span>' : ''}<small>${n}</small></button>`;
        }).join('');
    }
    function renderNav() {
        const ws = curWs();
        const btn = w => {
            const dirty = w.id !== 'home' && wsEntries(w.id).some(entryDirty);
            const tools = ws === w.id && RAIL_TOOLS.has(w.id) ? railTools(w.id) : '';
            return `<button class="rb ${ws !== w.id ? '' : tools ? 'open' : 'active'}" data-ws="${w.id}" ${ws === w.id && !tools ? 'aria-current="page"' : ''} title="${esc(w.blurb || w.label)}">
                ${esc(w.label)}${dirty ? '<span class="dot" title="Unsaved changes"></span>' : ''}</button>${tools}`;
        };
        $('#nav-items').innerHTML = WS.filter(w => !w.bottom).map(btn).join('');
        $('#nav-bottom').innerHTML = WS.filter(w => w.bottom).map(btn).join('');
        renderCrumbs();
    }
    function renderCrumbs() {
        const ws = curWs(), w = WS_BY[ws];
        const sep = '<span class="material-symbols-outlined sep">chevron_right</span>';
        // nothing to add where the rail already says it
        if (ws === 'home' || RAIL_TOOLS.has(ws)) { $('#crumbs').innerHTML = ''; return; }
        const parts = [`<a href="#" class="ws" data-ws="${ws}">${esc(w.label)}</a>`];
        const def = curDef();
        if (ws === 'tables' && def.group) parts.push(`<span class="cur" style="font-weight:500;color:var(--ink-faint)">${esc(def.group)}</span>`);
        const rec = isSingle() ? null : curRecord();
        if (S.view.kind === 'single' && S.view.key === 'mapIcons' && S.sel) {
            const ic = iconList().find(i => i.id === S.sel);
            parts.push(`<a href="#" data-nav="single:mapIcons">${esc(def.label)}</a>`, `<span class="cur">${esc(ic ? ic.label || ic.id : S.sel)}</span>`);
        } else if (!rec) { if (ws !== 'atlas') parts.push(`<span class="cur">${esc(entryLabel({ d: def }))}</span>`); }
        else {
            if (ws !== 'atlas') parts.push(`<a href="#" data-nav="type:${S.view.key}">${esc(entryLabel({ d: def }))}</a>`);
            else {
                // the places above it: the nearest three, the rest behind “…”
                const up = S.store.ancestors(rec.id);
                if (up.length > 3) parts.push(`<span class="more" title="${esc(up.slice(0, -3).map(x => x.name).join(' › '))}">…</span>`);
                up.slice(-3).forEach(a => parts.push(`<a href="#" data-jump="${esc(a.id)}">${esc(a.name)}</a>`));
            }
        }
        $('#crumbs').innerHTML = parts.join(sep);
    }

    /* ---------- going places ---------- */
    function goWs(ws) {
        S.search = ''; $('#search').value = '';
        if (ws === 'home') { S.page = 'home'; renderAll(); rememberUI(); return; }
        const entries = wsEntries(ws);
        if (!entries.length) return;
        const last = S.wsLast[ws];
        const has = v => v && entries.some(e => e.kind === v.kind && e.key === v.key);
        if (has(last && last.view)) { select(last.view, last.sel); autoOpen(); return; }
        const e = entries[0];
        select({ kind: e.kind, key: e.key }, S.lastSel[`${e.kind}:${e.key}`] ?? null);
        autoOpen();
    }
    // A tool of the current workspace (a sub-tab, a table): back on its last record, except the boards
    function openTool(kind, key) {
        S.search = ''; $('#search').value = '';
        const view = { kind, key };
        const board = (kind === 'type' && wsOfDef(TYPES[key]) === 'tables') || (kind === 'single' && key === 'mapIcons');
        const last = S.lastSel[`${kind}:${key}`];
        select(view, !board && kind === 'type' && last && S.data[key].some(r => r.id === last) ? last : null);
        autoOpen();
    }

    /* ---------- the list column ---------- */
    function listHead({ title, count = '', newLabel = '', newTitle = '', more = false, search = true, placeholder = 'Filter this list…' }) {
        $('#list-title').innerHTML = `${esc(title)} <span class="${S.search.trim() ? 'hit' : ''}">${esc(count)}</span>`;
        const nb = $('#new-btn');
        $('#new-wrap').hidden = !newLabel;
        $('#new-wrap').classList.toggle('split', !!more);
        nb.textContent = newLabel; nb.title = newTitle || newLabel.replace(/^\+\s*/, 'New ');
        $('#new-more').hidden = !more;
        $('#search-wrap').hidden = !search;
        $('#search').placeholder = placeholder;
    }
    function listFoot(html) { const f = $('#list-foot'); f.hidden = !html; f.innerHTML = html || ''; }
    function renderList() {
        const ws = curWs();
        $('#app').classList.toggle('no-list', ws === 'home');
        $('#app').classList.toggle('tables-mode', ws === 'tables');
        if (ws === 'home') return;
        listFoot('');
        $('#print-btn').hidden = true; $('#print-bar').hidden = true;   // (shown again by the item and spell lists)
        if (S.bulk.on && (S.bulk.type !== S.view.key || S.view.kind !== 'type')) { S.bulk.on = false; S.bulk.ids.clear(); }
        $('#bulk-btn').hidden = !['cast', 'chronicle', 'codex'].includes(ws) || S.view.kind !== 'type';
        if (ws === 'atlas') renderTree();
        else if (ws === 'tables' || ws === 'site') renderToolList(ws);
        else renderRecordList(ws);
        bulkBar();
    }
    // Tables and Site: the tools themselves (Tables by group)
    function renderToolList(ws) {
        const entries = wsEntries(ws);
        listHead({ title: WS_BY[ws].label, count: entries.length, search: false });
        const groups = ws === 'tables' ? [...new Set(entries.map(e => e.d.group || 'Other'))] : [''];
        const item = e => {
            const on = S.view.kind === e.kind && S.view.key === e.key;
            const n = e.kind === 'type' ? S.data[e.key].length : e.key === 'mapIcons' ? iconList().length : '';
            return `<button class="li tbl-i ${on ? 'active' : ''}" data-nav="${e.kind}:${e.key}">
                <span class="material-symbols-outlined">${esc(e.d.icon || 'description')}</span><span class="t">${esc(entryLabel(e))}</span>
                ${entryDirty(e) ? '<span class="dot" title="Unsaved changes"></span>' : ''}<span class="n">${n}</span></button>`;
        };
        $('#list-items').innerHTML = groups.map(g => `${g ? `<div class="lg"><span>${esc(g)}</span></div>` : ''}
            ${entries.filter(e => !g || (e.d.group || 'Other') === g).map(item).join('')}`).join('');
    }
    // Cast, Chronicle, Codex: the records of the type picked in the rail
    function renderRecordList(ws) {
        if (isSingle()) { renderToolList(ws); return; }
        const type = S.view.key, def = TYPES[type];
        const q = S.search.trim().toLowerCase();
        const inCamp = campFilter(type);
        const match = r => !q || [r.id, r.name, ...(r.aliases || []), subtitle(type, r)].some(v => String(v || '').toLowerCase().includes(q));
        const groups = orderedRecords(type).map(g => ({ ...g, recs: g.recs.filter(r => match(r) && (!inCamp || inCamp(r))) })).filter(g => g.recs.length);
        const total = inCamp ? S.data[type].filter(inCamp).length : S.data[type].length;
        const shown = groups.reduce((n, g) => n + g.recs.length, 0);
        listHead({ title: def.navLabel || def.plural || def.label, count: q ? `${shown} / ${total}` : '', newLabel: '+ New', newTitle: `New ${lc(def.label)}`, placeholder: `Filter ${lc(def.plural || def.label)}…` });
        // Item and spell lists: a tick on each row while choosing cards to print
        const printing = S.print.on && PRINTABLE[type];
        const picked = printing && S.print.picked[type];
        $('#print-btn').hidden = !PRINTABLE[type];
        $('#print-btn').classList.toggle('on', !!printing);
        const pick = r => printing ? `<span class="pick${picked.has(r.id) ? ' on' : ''}" data-print-pick="${esc(r.id)}" role="checkbox" aria-checked="${picked.has(r.id)}" title="Print this card"><span class="material-symbols-outlined">${picked.has(r.id) ? 'check_box' : 'check_box_outline_blank'}</span></span>` : '';
        const item = (r, group) => {
            const parts = subtitle(type, r).split(' · ').filter(x => x && x.toLowerCase() !== String(group || '').toLowerCase());
            let sub = subHtml(type, r, parts);
            // an NPC: what they are to the party of the campaign on screen
            if (type === 'npc') {
                const rel = S.store.standing(r.id, campOf());
                if (rel && rel !== 'Unknown' && rel !== 'Neutral') sub += `${sub ? ' · ' : ''}<b class="${tintCls('relation', rel)}">${esc(rel)}</b>`;
            }
            const bad = recordErrors(type, r.id).length, pic = rowPic(type, r);
            return `<button class="li ${pic ? 'has-pic' : ''} ${r.id === S.sel ? 'active' : ''} ${printing || (S.bulk.on && S.bulk.type === type) ? 'picking' : ''} ${isHiddenId(r.id) ? 'is-hidden' : ''}" data-select="${esc(r.id)}" ${def.order ? '' : 'draggable="true" title="Drag to change the order on the site"'}>
                ${pick(r)}${bulkTick(r.id)}${pic}<span class="t">${esc(r.name || '(no name)')}</span>
                ${hiddenTag(r.id)}${isDirtyRec(type, r) ? '<span class="dot" title="Unsaved changes"></span>' : ''}
                ${bad ? `<span class="bad" title="${bad} problem${bad === 1 ? '' : 's'}">${bad}</span>` : ''}
                ${sub ? `<span class="s">${sub}</span>` : ''}
            </button>`;
        };
        S.print.groups = groups.map(g => g.recs.map(r => r.id));
        const groupPick = i => printing ? `<button class="lg-pick" data-print-group="${i}" title="Tick or untick the whole group">${S.print.groups[i].every(id => picked.has(id)) ? 'None' : 'All'}</button>` : '';
        $('#list-items').innerHTML = groups.map((g, i) => `
            ${g.label ? `<div class="lg"><span class="${type === 'item' ? tintCls('itemRarity', g.key === '~' ? '' : g.key) : type === 'lore' ? `k--${esc(g.key)}` : ''}">${esc(g.label)}</span>${groupPick(i)}<small>${g.recs.length}</small></div>` : ''}
            ${g.recs.map(r => item(r, g.label)).join('')}`).join('')
            || `<p class="empty">${q ? 'No match.' : 'Nothing yet: click <b>+ New</b>.'}</p>`;
        loadThumbs($('#list-items'));
        const bar = $('#print-bar');
        bar.hidden = !printing;
        if (printing) {
            const n = [...picked].filter(id => S.data[type].some(r => r.id === id)).length;
            bar.innerHTML = `<div class="pb-row"><b>${n}</b> card${n === 1 ? '' : 's'} ticked
                    <span class="grow"></span>
                    <button class="btn sm" data-action="print-all" title="Tick every card shown">All</button>
                    <button class="btn sm" data-action="print-none" ${n ? '' : 'disabled'}>None</button></div>
                <div class="pb-row"><button class="btn sm" data-action="print-mode">Done</button>
                    <button class="btn sm primary grow" data-action="print-open" ${n ? '' : 'disabled'}>Print…</button></div>`;
        }
        const hidden = inCamp ? S.data[type].length - total : 0;
        listFoot(hidden ? `${hidden} more in other campaigns · <button data-action="camp" data-camp="all">Show every campaign</button>` : '');
    }

    /* ---------- the Atlas: every place in one tree ---------- */
    const TREE_CHILD = { continent: 'country', country: 'settlement', settlement: 'district', district: 'poi' };
    const placeLabel = t => (t === 'poi' ? 'POI' : TYPES[t].label);
    function placeTree() {
        const ids = new Set(PLACE_TYPES.flatMap(t => S.data[t].map(r => r.id)));
        const kids = new Map(), roots = [], loose = [];
        for (const t of PLACE_TYPES) for (const r of S.data[t]) {
            if (!TYPES[t].parent.length) roots.push(r);
            else if (r.parent && ids.has(r.parent) && r.parent !== r.id) { if (!kids.has(r.parent)) kids.set(r.parent, []); kids.get(r.parent).push(r); }
            else loose.push(r);
        }
        return { kids, roots, loose };
    }
    // The roles of a POI (its optional blocks: tavern, shop…), as icons
    const roleIcons = (type, r) => Object.entries(TYPES[type].fields)
        .filter(([k, f]) => f.kind === 'object' && f.optional && f.section !== 'Look' && r[k])
        .map(([, f]) => `<span class="material-symbols-outlined" title="${esc(f.label)}">${esc(SECTION_ICONS[f.section] || 'label')}</span>`).join('');
    // What "+ New" adds in the Atlas: a child of the open place (or a POI beside a POI)
    function atlasAdd() {
        const rec = !isSingle() && TYPES[S.view.key].place ? curRecord() : null;
        if (!rec) return { type: 'continent', parent: '', label: '+ Continent' };
        const t = S.view.key;
        if (t === 'poi') return rec.institution ? { type: 'poi', parent: rec.id, label: '+ Place inside', title: `New place inside ${rec.name}` } : { type: 'poi', parent: rec.parent || '', label: '+ POI beside', title: `New POI in ${nameOf(rec.parent)}` };
        const c = TREE_CHILD[t];
        return { type: c, parent: rec.id, label: `+ ${placeLabel(c)} here`, title: `New ${lc(TYPES[c].label)} in ${rec.name}` };
    }
    function atlasAddMenu(btn) {
        const rec = !isSingle() && TYPES[S.view.key].place ? curRecord() : null;
        const chain = rec ? [rec, ...S.store.ancestors(rec.id).reverse()] : [];
        openMenu(btn, [{ head: 'New place' }, ...PLACE_TYPES.map(t => {
            const host = chain.find(p => TYPES[t].parent.includes(typeOfId(p.id)) && (t !== 'poi' || typeOfId(p.id) !== 'poi' || p.institution));
            return { action: 'new-place', data: { type: t, parent: host ? host.id : '' }, icon: TYPES[t].icon, label: `${TYPES[t].label}${host ? ` in ${host.name}` : ''}` };
        })]);
    }
    function renderTree() {
        const { kids, roots, loose } = placeTree();
        const q = S.search.trim().toLowerCase();
        const total = PLACE_TYPES.reduce((n, t) => n + S.data[t].length, 0);
        const add = atlasAdd();
        const hit = r => !q || [r.id, r.name, ...(r.aliases || []), r.subtitle].some(v => String(v || '').toLowerCase().includes(q));
        // with a filter: the matches and the places above them, all open
        const keep = new Map();
        const scan = (r, seen) => {
            if (seen.has(r.id)) return false;
            seen.add(r.id);
            let k = hit(r);
            for (const c of kids.get(r.id) || []) if (scan(c, seen)) k = true;
            keep.set(r.id, k);
            return k;
        };
        const seen0 = new Set();
        [...roots, ...loose].forEach(r => scan(r, seen0));
        const shown = q ? [...keep.entries()].filter(([id, k]) => k && hit(S.store.get(id) || {})).length : total;
        listHead({ title: 'Atlas', count: q ? `${shown} / ${total}` : `${total} places`, newLabel: add.label, newTitle: add.title || `New ${lc(TYPES[add.type].label)}`, more: true, placeholder: 'Filter places…' });
        let html = '';
        const seen = new Set();
        const row = (r, depth) => {
            if (seen.has(r.id) || (q && !keep.get(r.id))) return;
            seen.add(r.id);
            const type = typeOfId(r.id), def = TYPES[type];
            const ch = (kids.get(r.id) || []).filter(c => !q || keep.get(c.id));
            const open = q ? true : S.open.has(r.id);
            const bad = recordErrors(type, r.id).length;
            html += `<div class="li tn ${r.id === S.sel ? 'active' : ''} ${ch.length && !open ? 'closed' : ''} ${q && hit(r) ? 'match' : ''} ${isHiddenId(r.id) ? 'is-hidden' : ''}" style="--depth:${depth}" data-depth="${Math.min(depth, 2)}"
                    data-select="${esc(r.id)}" tabindex="0" role="treeitem" ${ch.length ? `aria-expanded="${open}"` : ''} ${q ? '' : 'draggable="true"'} title="${esc(def.label)}${r.subtitle ? ' · ' + esc(r.subtitle) : ''}">
                <button class="car ${ch.length ? '' : 'none'}" data-action="tree-toggle" data-id="${esc(r.id)}" tabindex="-1" aria-label="${open ? 'Close' : 'Open'}"><span class="material-symbols-outlined">expand_more</span></button>
                <span class="ti material-symbols-outlined ${r.danger ? 'v--bad' : r.safe ? 'v--good' : ''}"${r.danger ? ' title="Dangerous place"' : r.safe ? ' title="Safe haven"' : ''}>${esc(def.icon)}</span>
                <span class="t">${esc(r.name || '(no name)')}</span>
                ${type === 'poi' ? `<span class="roles">${roleIcons(type, r)}</span>` : ''}
                ${hiddenTag(r.id)}${isDirtyRec(type, r) ? '<span class="dot" title="Unsaved changes"></span>' : ''}
                ${bad ? `<span class="bad" title="${bad} problem${bad === 1 ? '' : 's'}">${bad}</span>` : ''}
                ${ch.length && !open ? `<span class="n">${ch.length}</span>` : ''}
            </div>`;
            if (open) ch.forEach(c => row(c, depth + 1));
        };
        roots.forEach(r => row(r, 0));
        if (loose.some(r => !q || keep.get(r.id))) {
            html += `<div class="lg"><span>Not placed anywhere</span></div>`;
            loose.forEach(r => row(r, 0));
        }
        $('#list-items').innerHTML = html || `<p class="empty">${q ? 'No match.' : 'No place yet: click <b>+ Continent</b>.'}</p>`;
        $('#list-items').setAttribute('role', 'tree');
    }
    function toggleTree(id, open) {
        if (open === undefined) open = !S.open.has(id);
        if (open) S.open.add(id); else S.open.delete(id);
        renderTree(); rememberUI();
        const el = $(`#list-items [data-select="${CSS.escape(id)}"]`); if (el) el.focus();
    }

    /* ---------- chrome ---------- */
    function refreshChrome() {
        const dirty = dirtyFiles();
        const pill = $('#save-pill');
        pill.textContent = dirty.length ? `${dirty.length} file${dirty.length === 1 ? '' : 's'} unsaved` : 'All saved';
        pill.className = 'pill ' + (dirty.length ? 'dirty' : 'ok');
        $('#save-btn').classList.toggle('primary', !!dirty.length);
        pill.title = dirty.map(([p, t]) => (t === null ? 'delete ' : '') + p).join('\n');
        const n = S.issues.errors.length, w = S.issues.warnings.length;
        const ip = $('#issues-pill');
        ip.hidden = !n && !w;
        ip.className = 'pill ' + (n ? 'bad' : 'warn');
        ip.textContent = n ? `${n} problem${n === 1 ? '' : 's'}${w ? ` · ${w} warning${w === 1 ? '' : 's'}` : ''}` : `${w} warning${w === 1 ? '' : 's'}`;
        ip.title = 'Show them';
        renderCampBtn();
    }
    let refreshTimer = null;
    function scheduleRefresh() {
        clearTimeout(refreshTimer);
        refreshTimer = setTimeout(() => { rebuild(); histSchedule(700); renderNav(); renderList(); renderSide(); refreshChrome(); updateHeader(); if (isBoard()) syncBoard(); }, 250);
    }
    // Everything, after a change of workspace or tool
    function renderAll() {
        renderNav(); renderList(); renderMain(); refreshChrome();
    }
    function renderMain() {
        const home = S.page === 'home', board = !home && isBoard();
        const app = $('#app');
        app.classList.toggle('board-mode', board);
        app.classList.toggle('no-sel', board && !S.sel);
        $('#home').hidden = !home;
        $('#board').hidden = !board;
        $('#editor').hidden = home;
        if (home) { app.classList.remove('studio-open'); applySide(); renderHome(); rememberUI(); return; }
        if (board) renderBoard();
        renderEditor();
        applySide();
    }

    /* =================================================================
       FORM FIELDS
       ================================================================= */
    const SECTION_ICONS = {
        Essentials: 'badge', Details: 'tune', Lore: 'auto_stories', Map: 'map', 'On the page': 'web', Institution: 'account_balance', Tavern: 'sports_bar', 'Gaming table': 'casino', 'Fighting pit': 'sports_mma', Shop: 'storefront', Temple: 'brightness_7', Alchemist: 'science',
        Identity: 'person', 'Where & ties': 'pin_drop', Campaigns: 'flag', Biography: 'history_edu', 'DM only': 'lock', Dossier: 'folder_open', Relations: 'handshake',
        Intelligence: 'visibility', 'Field evidence': 'folder_supervised', Look: 'palette', Pages: 'menu_book', Text: 'subject', 'Picture & file': 'image', Stats: 'monitoring', 'Field notes': 'edit_note',
        Card: 'style', Description: 'subject', Story: 'auto_stories', Quests: 'flag', Party: 'groups', Allegiances: 'handshake', Spellbooks: 'webhook', Overview: 'summarize',
        Transcript: 'history_edu', 'People & places': 'diversity_3', 'Loot & leads': 'explore', Backstory: 'menu_book', Statistics: 'monitoring', Secret: 'key', Artifact: 'diamond',
        Rumour: 'record_voice_over', Notice: 'push_pin', 'The Loom of Fate': 'event_upcoming', Settings: 'tune',
        Divination: 'visibility', Meanings: 'menu_book', Prophecy: 'auto_awesome', 'The reading': 'style',
        Circle: 'radio_button_checked', 'Left page': 'article', 'Right page': 'image', Book: 'menu_book',
        Reagent: 'science', Senses: 'air', Potion: 'science', Bottle: 'palette', Properties: 'label', Forms: 'category', Oddities: 'auto_awesome',
    };
    // Lists of tags whose suggestions come from a pool's tags rather than from the same field
    const TAG_SOURCES = {
        'poi.tavern.includeTags': ['menuItem', 'tags'], 'poi.tavern.excludeTags': ['menuItem', 'tags'],
        'poi.shop.includeTags': ['shopGood', 'tags'], 'poi.shop.excludeTags': ['shopGood', 'tags'],
    };
    // Fields that other fields' showIf (or the map pin) depend on: changing one redraws the form
    const CONTROLLERS = new Set(['parent']);
    (function collect(fieldsList) {
        for (const fields of fieldsList) for (const f of Object.values(fields)) {
            if (f.showIf) CONTROLLERS.add(f.showIf.key);
            if (f.fields) collect([f.fields]);
        }
    })([...Object.values(TYPES), ...Object.values(SINGLES)].map(d => d.fields));

    function shown(f, holder) {
        if (f.auto) return false;
        const c = f.showIf;
        if (!c) return true;
        if (c.or && shown({ showIf: c.or }, holder)) return true;
        const v = holder ? holder[c.key] : undefined;
        if (c.is) return c.is.includes(v);
        if (c.set) return !isEmpty(v);
        if (c.empty) return isEmpty(v);
        return true;
    }
    function widthOf(f) {
        const W = { quarter: 3, third: 4, half: 6, full: 12 };
        if (f.width && W[f.width]) return W[f.width];
        switch (f.kind) {
            case 'number': return f.range ? 6 : 3;
            case 'date': case 'time': return 3;
            case 'worlddate': return 6;
            case 'enum': return Math.max(0, ...enumOpts(f).map(o => String(o.label).length)) > 18 ? 6 : 3;
            case 'ref': return 6;
            case 'text': return f.long ? 12 : 6;
            case 'image': return 6;
            case 'list': return f.lines ? 12 : 6;
            default: return 12;
        }
    }
    // A field left alone on half a row shares it with the next one in the same case
    // (parts: [{ html, fixed }] in order; fixed: stays where it is)
    const partW = p => +(/^<div class="fld w-(\d+)/.exec(p.html) || [0, 12])[1];
    function packRows(parts) {
        const rows = [];
        for (const p of parts) {
            const w = partW(p), last = rows[rows.length - 1];
            if (last && last.w + w <= 12) { last.w += w; last.parts.push(p); } else rows.push({ w, parts: [p] });
        }
        const lone = r => r.w <= 6;
        for (let i = 0; i < rows.length; i++) {
            if (!lone(rows[i])) continue;
            const j = rows.findIndex((r, n) => n > i && lone(r) && !r.parts.some(p => p.fixed));
            if (j > 0) rows[i].parts.push(...rows.splice(j, 1)[0].parts);
        }
        // a quarter opening a half that has room to spare takes the half: its field lines up with the ones above
        for (const r of rows) {
            let col = 0, spare = 12 - r.parts.reduce((n, p) => n + partW(p), 0);
            for (const p of r.parts) {
                const w = partW(p);
                if (w === 3 && col % 6 === 0 && spare >= 3) { p.html = p.html.replace('w-3', 'w-6'); spare -= 3; }
                col += partW(p);
            }
        }
        return rows.flatMap(r => r.parts.map(p => p.html)).join('');
    }
    // Title of a card in a list of objects: its itemLabel field (or several,
    // joined with ·); a link (ref) shows the name it points to, not the id
    // ("Nimo", not "nimo"), an enum its label, a number reads "#3", a date in full
    function cardLabel(f, item) {
        const keys = Array.isArray(f.itemLabel) ? f.itemLabel : [f.itemLabel];
        return keys.map(k => {
            const v = item && item[k];
            const lf = f.fields && f.fields[k];
            if (v === undefined || v === null || v === '' || !lf) return v;
            if (lf.kind === 'ref') return nameOf(v);
            if (lf.kind === 'enum') return (enumOpts(lf).find(o => o.id === v) || {}).label || v;
            if (lf.kind === 'number') return '#' + v;
            if (lf.kind === 'date' && ATH.upcoming) return ATH.upcoming.formatDate(v) || v;
            if (lf.kind === 'worlddate') return lf.yearly ? [v.day, v.month].filter(Boolean).join(' ') : S.store.calendar ? S.store.calendar.format(v, { weekday: false }) : '';
            return v;
        }).filter(v => v !== undefined && v !== null && v !== '').join(' · ');
    }
    // The help of a field: under it when "Show help" is on (#app.show-help), else in an ⓘ beside its label
    const labelHtml = (f, key, id) => `<label ${id ? `for="${id}"` : ''}>${esc(f.label || key)}${f.required ? '<i class="req" title="Required">*</i>' : ''}${f.private ? ' <span class="lock material-symbols-outlined" title="DM only: saved to data/private.json, never published">lock</span>' : ''}${f.help ? ` <span class="help-i material-symbols-outlined" title="${esc(f.help)}">info</span>` : ''}</label>`;
    const helpHtml = f => (f.help ? `<p class="help">${esc(f.help)}</p>` : '');
    const wrap = (f, inner, extra = '') => `<div class="fld w-${widthOf(f)} ${extra} ${f.private ? 'dm' : ''}">${inner}</div>`;

    // A faction's crest: a swatch per shape, pattern or symbol, each drawn as the crest will look (scripts/crest.js)
    const crestSwatch = (rec, pick, id) => ATH.crest.html(rec, { [pick]: id, picture: src => `data-thumb="${esc(src)}"` });
    function crestPick(f, value, p) {
        const rec = curRecord() || {}, on = f.crestPick === 'shape' ? ATH.crest.shapeOf(rec) : value || '';
        const none = { symbol: 'None', pattern: 'Plain' }[f.crestPick];
        const opts = none ? [{ id: '', label: none }, ...enumOpts(f)] : enumOpts(f);
        return `<div class="crest-pick" role="radiogroup" aria-label="${esc(f.label)}">${opts.map(o => `<label>
            <input type="radio" name="${esc(f.crestPick)}-pick" data-path="${p}" data-kind="enum" value="${esc(o.id)}" ${o.id === on ? 'checked' : ''}>
            <span class="crest-pick__pic" data-crest="${esc(f.crestPick)}" data-crest-id="${esc(o.id)}">${crestSwatch(rec, f.crestPick, o.id)}</span>${esc(o.label)}</label>`).join('')}</div>`;
    }
    function redrawCrests(rec) {
        $$('[data-crest]').forEach(el => { el.innerHTML = crestSwatch(rec, el.dataset.crest, el.dataset.crestId); });
        clearTimeout(S.tt); S.tt = setTimeout(loadThumbs, 400);
    }

    // A tome's cover or scroll (scripts/book-covers.js): a tile per design, artwork or condition, each drawn as
    // the tome will look, chips for the colours, and the emblems. The tiles are filled by redrawCovers
    const COVERS = ATH.bookCovers;
    function coverPick(f, value, p) {
        const rec = curRecord() || {}, scroll = rec.kind === 'Scroll', d = COVERS.DESIGNS[COVERS.designOf(rec)] || { colours: {} }, cap = s => s[0].toUpperCase() + s.slice(1);
        const list = {
            design: () => [...(scroll ? [] : [['', rec.cover ? 'Your picture' : 'Drawn by lot']]), ...Object.entries(COVERS.DESIGNS).filter(([, x]) => !!x.scroll === scroll).map(([id, x]) => [id, x.label])],
            colour: () => Object.keys(d.colours).map(id => [id, cap(id)]),
            art: () => [...Object.entries(d.art || {}), ...(d.own && rec.cover ? [['own', 'Your picture']] : [])],
            emblem: () => COVERS.EMBLEMS.map(id => [id, cap(id)]),
            font: () => Object.entries(COVERS.FONTS).map(([id, x]) => [id, x[0]]),
            fade: () => Object.entries(COVERS.FADES).map(([id, l]) => [id === 'none' ? '' : id, l]),
            wear: () => Object.entries(COVERS.WEAR).map(([id, l]) => [id === 'none' ? '' : id, l]),
        }[f.coverPick]();
        const on = f.coverPick === 'colour' ? COVERS.colourOf(rec) : f.coverPick === 'art' ? COVERS.artOf(rec) : f.coverPick === 'design' ? value || (scroll ? 'sealed' : '') : f.coverPick === 'font' ? value || d.font : value || (f.coverPick === 'emblem' ? 'book' : '');
        const pic = id => {
            if (f.coverPick === 'emblem') return COVERS.emblem(id, 'currentColor');
            if (f.coverPick === 'font') { const x = COVERS.FONTS[id]; return `<b style="font:${esc(x[2].replace('$px', `${Math.round(19 * x[4])}px`))};line-height:1.1${x[5] ? ';text-transform:uppercase' : ''}">${esc(rec.name || 'Untitled')}</b>`; }
            if (f.coverPick !== 'colour') return '';
            const c = d.colours[id], few = c.length > 8 ? [c[0], c[3], c[5], c[8]] : c.slice(0, 4);
            return `<i style="background:linear-gradient(90deg,${few.map((x, i) => `${x} ${i * 100 / few.length}% ${(i + 1) * 100 / few.length}%`).join(',')})"></i>`;
        };
        return `<div class="crest-pick cover-pick cover-pick--${esc(f.coverPick)}" role="radiogroup" aria-label="${esc(f.label)}">${list.map(([id, label]) => `<label title="${esc(label)}">
            <input type="radio" name="${p}" data-path="${p}" data-kind="enum" value="${esc(id)}" aria-label="${esc(label)}" ${id === on ? 'checked' : ''}>
            <span class="cover-pick__pic" ${['design', 'art', 'wear', 'fade'].includes(f.coverPick) ? `data-cover="${esc(f.coverPick)}" data-cover-id="${esc(id)}"` : ''}>${pic(id)}</span>${['emblem', 'colour'].includes(f.coverPick) ? '' : `<span>${esc(label)}</span>`}</label>`).join('')}</div>`;
    }
    // The sigil: copied from a folio, a recipe file or a shared circle. A folio with parts taken out
    // (its Puzzle tab) also offers its players' copy, named first
    const inText = path => path[0] === 'circles', inBook = path => inText(path) || path[0] === 'exlibris';
    function sigilPick(value, path) {
        const folios = (S.data.folio || []).filter(r => r.recipe && r.recipe.rings).flatMap(r => [...(r.gaps ? [[`${r.id}|players`, `${r.name || r.id}, players’ copy`]] : []), [r.id, `${r.name || r.id}${r.gaps ? ', nothing missing' : ''}`]]);
        return `<div class="row sigil-pick" data-sigil="${pathAttr(path)}">
            ${value ? `<span class="sigil-pick__pic" data-cover="sigil"></span>${inText(path) ? `<button class="btn" data-action="mark-insert" data-kind="circle" data-index="${path[1]}">${COVERS.placed(curRecord(), curRecord().circles[path[1]].name) ? 'Move it in the text…' : 'Put it in the text…'}</button>` : ''}<button class="btn" data-action="sigil-clear">Remove</button>` : ''}
            ${folios.length ? `<select data-sigil-folio aria-label="From a folio"><option value="">From a folio…</option>${folios.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select>` : ''}
            <button class="btn" data-action="sigil-file">Load a recipe…</button>
            <input data-sigil-link placeholder="or paste a circle’s link" aria-label="A circle’s link" autocomplete="off">
            <a class="btn" href="../sigil-maker.html" target="_blank" rel="noopener" title="Draw a circle there, then “Copy link”">Sigil Maker</a></div>`;
    }
    const sigilPath = el => JSON.parse(el.closest('[data-sigil]').dataset.sigil);
    function takeSigil(o, path) {
        const G = ATH.sigil, rec = curRecord();
        o = o && JSON.parse(JSON.stringify(o));
        if (o && Array.isArray(o.rings) && G) o.rings.forEach(r => { if (r) r.id = r.id || G.uid(); });
        if (!rec || !G || !G.validState(o)) { toast('That is not a circle of the Sigil Maker.'); return; }
        const fonts = (o.fonts || []).length;
        delete o.fonts;   // (a font of one's own would weigh more than the site)
        o = G.normalise(o);
        const own = fonts || G.allRings(o.rings).some(r => /^font-/.test(r.p.script || r.p.set || ''));
        if (inBook(path)) {   // players can read data/tomes.json: only what is drawn goes in it
            const { full, ...only } = G.playersCopy(o, null); o = only;
            o.rings.forEach(r => { r.id = G.uid(); });
        }
        setAt(rec, path, o);
        edited(true);
        if (own) toast('This circle uses an alphabet of your own, which the site does not have: it is drawn in Roman capitals.');
    }
    function sigilFromFolio(value, path) {
        const [id, players] = value.split('|'), r = S.data.folio.find(x => x.id === id);
        if (!r) return;
        if (!players) { takeSigil(r.recipe, path); return; }
        const { full, ...o } = ATH.sigil.playersCopy(ATH.sigil.normalise(JSON.parse(JSON.stringify(r.recipe))), r.gaps);
        takeSigil(o, path);
    }
    async function sigilFromLink(text, path) {
        const m = /#circle=([\w-]+)/.exec(text);
        let o = null;
        try {
            const bytes = ATH.sigil.b64ToAb(m[1].replace(/-/g, '+').replace(/_/g, '/'));
            o = JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text());
        } catch (e) { toast('That link holds no circle. In the Sigil Maker: Copy link.'); return; }
        takeSigil(o, path);
    }
    function sigilFile(path) {
        const input = document.createElement('input');
        input.type = 'file'; input.accept = '.json,application/json';
        input.onchange = async () => {
            let o = null;
            try { o = JSON.parse(await input.files[0].text()); } catch (e) { /* said by takeSigil */ }
            takeSigil(o, path);
        };
        input.click();
    }
    // Every tile and the preview, once the fonts and the Sigil Maker's engine are here
    function redrawCovers() {
        if (S.view.key !== 'tome' || !COVERS) return;
        S.coversReady = S.coversReady || COVERS.prepare([...Object.entries(COVERS.DESIGNS).map(([id, x]) => ({ kind: x.scroll ? 'Scroll' : 'Book', coverDesign: id })), ...Object.keys(COVERS.FONTS).map(id => ({ kind: 'Scroll', coverFont: id }))]);
        S.coversReady.then(() => {
            const rec = curRecord();
            if (!rec || S.view.key !== 'tome') return;
            const picture = src => `data-thumb="${esc(src)}"`;
            const variant = {
                design: id => ({ ...rec, coverWear: '', coverDesign: id, ...(id === (rec.coverDesign || '') ? {} : { coverArt: '', ...(rec.kind === 'Scroll' ? {} : { coverColour: '' }) }) }),   // (the scrolls share their colours)
                art: id => ({ ...rec, coverWear: '', coverArt: id }),
                wear: id => ({ ...rec, coverWear: id }),
                fade: id => ({ ...rec, coverWear: '', coverFade: id }),
            };
            $$('[data-cover]').forEach(el => {
                const pick = el.dataset.cover, G = ATH.sigil;
                if (pick === 'sigil') el.innerHTML = G ? G.sceneSVG(G.normalise(JSON.parse(JSON.stringify(getAt(rec, sigilPath(el))))), { mode: 'light', bg: 'none', thumb: true }) : '';
                else if (pick === 'preview') el.innerHTML = COVERS.html(rec, { picture });
                else el.innerHTML = COVERS.html(variant[pick](el.dataset.coverId), { picture, thumb: true });
            });
            loadThumbs($('#editor'));
            COVERS.paint($('#editor'), { url: thumbUrl });
        });
    }
    // A picture from the computer: a copy goes into the site's folder, written on save
    function uploadPicture(path, dir, put = src => setAt(curRecord(), path, src)) {   // put(src, the file's name): what to do with it
        const input = document.createElement('input');
        input.type = 'file'; input.accept = 'image/*';
        input.onchange = async () => {
            const file = input.files[0]; if (!file) return;
            const src = URL.createObjectURL(file);
            try {
                const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('That picture could not be opened.')); i.src = src; });
                const k = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
                c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
                c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
                const blob = await new Promise(res => c.toBlob(res, 'image/webp', .88));
                const taken = new Set([...(await io.list(dir).catch(() => null) || []), ...Object.keys(S.assets).map(p => p.split('/').pop())]);
                const ext = blob.type === 'image/webp' ? 'webp' : 'png', base = slug(file.name.replace(/\.[^.]+$/, '')) || curRecord().id;
                let name = `${base}.${ext}`;
                for (let n = 2; taken.has(name); n++) name = `${base}-${n}.${ext}`;
                S.assets[`${dir}/${name}`] = blob; S.thumbs.delete(`${dir}/${name}`);
                put(`${dir}/${name}`, file.name.replace(/\.[^.]+$/, ''));
                edited(true);
                toast('Picture added. It is copied into the site when you save.');
            } catch (e) { toast(e.message); }
            finally { URL.revokeObjectURL(src); }
        };
        input.click();
    }

    // The bare control of a simple field (also used in the cells of a table)
    function controlHtml(f, value, path, id) {
        const p = pathAttr(path), idA = id ? `id="${id}"` : '';
        if (f.coverPick && COVERS) return coverPick(f, value, p);
        if (f.pagePick) return bookFields.html(f, path);
        switch (f.kind) {
            case 'text':
            case 'url': {
                if (f.long) return `<textarea ${idA} rows="2" class="auto" data-path="${p}" data-kind="text">${esc(value)}</textarea>`;
                if (f.color) {
                    // What an empty field stands for, where it is known
                    const usual = f.chips ? bookFields.colourOf(path) : f.usual ? usualOf(f, curRecord(), path[path.length - 1]) : '';
                    return `<div class="row"><input type="color" class="swatch" data-color-for="${id}" value="${/^#[0-9a-f]{6}$/i.test(value || '') ? esc(value) : usual || '#000000'}" title="Pick a colour">
                    <input ${idA} data-path="${p}" data-kind="text" value="${esc(value)}" placeholder="${usual || '#e9c176'}">${f.chips ? bookFields.chips(f, id) : ''}</div>`;
                }
                if (f.focus) {
                    const m = /^\s*(-?[\d.]+)%\s+(-?[\d.]+)%\s*$/.exec(value || '');
                    const [x, y] = m ? [m[1], m[2]] : [50, 30];
                    return `${f.onPicture ? picturePins(path, [{ x, y }]) : ''}<div class="focus-ctl" data-focus-for="${id}">
                        <span class="mini" title="Left → right">↔</span><input type="range" min="0" max="100" data-fx value="${x}" aria-label="Horizontal">
                        <span class="mini" title="Top → bottom">↕</span><input type="range" min="0" max="100" data-fy value="${y}" aria-label="Vertical">
                        <input ${idA} class="num-m" data-path="${p}" data-kind="text" value="${esc(value)}" placeholder="50% 30%"></div>`;
                }
                if (f.icon) return `<div class="row"><span class="icon-prev material-symbols-outlined" data-icon-prev>${esc(value || 'help')}</span>
                    <input ${idA} data-path="${p}" data-kind="text" value="${esc(value)}" placeholder="icon name"></div>`;
                if (f.kind === 'url' && io === folderIO) return `<div class="row"><input ${idA} data-path="${p}" data-kind="text" value="${esc(value)}">
                    <button class="btn" data-action="pick-image" data-path="${p}">Choose…</button></div>`;
                if (f.suggest && !isSingle()) {
                    // the values already used in this field, offered as you type
                    const key = path[path.length - 1], seen = [...new Set((S.data[S.view.key] || []).map(r => r[key]).filter(v => typeof v === 'string' && v.trim()))].sort();
                    return `<input ${idA} data-path="${p}" data-kind="text" value="${esc(value)}" list="dl-${esc(key)}" autocomplete="off">
                        <datalist id="dl-${esc(key)}">${seen.map(v => `<option value="${esc(v)}"></option>`).join('')}</datalist>`;
                }
                return `<input ${idA} data-path="${p}" data-kind="text" value="${esc(value)}" ${f.usual ? `placeholder="${esc(usualOf(f, curRecord(), path[path.length - 1]))}"` : ''}>`;
            }
            case 'number':
                if (f.choices) return `<select ${idA} data-path="${p}" data-kind="number-choice"><option value="">—</option>
                    ${f.choices.map(([v, l]) => `<option value="${v}" ${v === value ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
                // An empty field puts the handle where empty means: f.emptyAt, else 0 when the range spans it
                if (f.range) return `<div class="row"><input type="range" min="${f.range[0]}" max="${f.range[1]}" data-range-for="${id}" value="${value ?? f.emptyAt ?? (f.range[0] < 0 && f.range[1] > 0 ? 0 : f.range[0])}">
                    <input ${idA} class="num-s" type="number" data-path="${p}" data-kind="number" value="${value ?? ''}"></div>`;
                return `<input ${idA} type="number" data-path="${p}" data-kind="number" value="${value ?? ''}">`;
            case 'date':
            case 'time':
                return `<input ${idA} type="${f.kind}" data-path="${p}" data-kind="text" value="${esc(value)}">`;
            case 'boolean':
                return `<input ${idA} type="checkbox" data-path="${p}" data-kind="boolean" ${value ? 'checked' : ''}>`;
            case 'worlddate': {
                // A date of the world's calendar (data/calendar.json): day, month, year, “about”;
                // the weekday is worked out and shown beside it
                const d = value && typeof value === 'object' ? value : {};
                const cal = S.store.calendar;
                const months = cal ? cal.months.map(m => m.name) : [];
                const sub = k => pathAttr([...path, k]);
                return `<div class="row wdate">
                    <input ${idA} class="num-s" type="number" min="1" data-path="${sub('day')}" data-kind="number" value="${d.day ?? ''}" placeholder="Day" aria-label="Day">
                    <select data-path="${sub('month')}" data-kind="enum" aria-label="Month"><option value="">— month —</option>
                        ${months.map(m => `<option value="${esc(m)}" ${m === d.month ? 'selected' : ''}>${esc(m)}</option>`).join('')}
                        ${d.month && !months.includes(d.month) ? `<option value="${esc(d.month)}" selected>${esc(d.month)} (not a month)</option>` : ''}</select>
                    ${f.yearly ? '<span class="mini">every year</span>' : `<input class="num-m" type="number" data-path="${sub('year')}" data-kind="number" value="${d.year ?? ''}" placeholder="Year" aria-label="Year">
                    <span class="mini">${esc(cal ? cal.era : '')}</span>
                    <label class="mini wdate__about"><input type="checkbox" data-path="${sub('approx')}" data-kind="boolean" ${d.approx ? 'checked' : ''}> about</label>
                    <span class="mini wdate__day" data-weekday>${esc(cal ? cal.weekday(d) : '')}</span>`}
                </div>`;
            }
            case 'enum':
                if (f.crestPick && ATH.crest) return crestPick(f, value, p);
                return `<select ${idA} data-path="${p}" data-kind="enum" ${TINTS[f.enum] ? `data-tint="${esc(f.enum)}" class="${tintCls(f.enum, value)}"` : ''}><option value="">—</option>
                    ${enumOpts(f).map(o => `<option value="${esc(o.id)}" ${o.id === value ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
                    ${value && !enumOpts(f).some(o => o.id === value) ? `<option value="${esc(value)}" selected>${esc(value)} (not in the list)</option>` : ''}
                </select>`;
            case 'ref':
                return `<div class="row">${refSelect(f.to, value, `${idA} data-path="${p}" data-kind="ref"`)}
                    ${value && allIds().has(value) ? `<button class="btn icon" data-jump="${esc(value)}" title="Open ${esc(nameOf(value))}"><span class="material-symbols-outlined">arrow_forward</span></button>` : ''}
                    ${f.create && !value ? `<button class="btn" data-action="ref-new" data-type="${esc(f.to[0])}" data-path="${p}" title="Write a new ${esc(lc(TYPES[f.to[0]].label))} and link it here">New</button>` : ''}</div>`;
        }
        return '';
    }
    const TABLE_KINDS = ['text', 'number', 'enum', 'ref', 'boolean', 'date', 'time'];
    const tableable = f => {
        const subs = Object.values(f.fields || {});
        return subs.length <= 5 && subs.every(sf => TABLE_KINDS.includes(sf.kind) && !sf.long && !sf.showIf && !sf.range);
    };
    // (small minimums: a row of five fields and its buttons fits a narrow form without spilling out)
    const colOf = (key, sf) => sf.kind === 'number' ? 'minmax(56px,.55fr)'
        : /^(name|title|label)$/.test(key) ? 'minmax(100px,1.4fr)'
            : sf.kind === 'boolean' ? '56px'
                : /desc|description|text|notes|value/.test(key) && sf.kind === 'text' ? 'minmax(110px,2fr)'
                    : 'minmax(72px,1fr)';

    function fieldHtml(f, key, value, path, holder) {
        if (!shown(f, holder)) return '';
        const id = fid(path);
        const help = helpHtml(f);
        switch (f.kind) {
            case 'text': case 'url': case 'number': case 'date': case 'time': case 'enum': case 'ref': case 'worlddate':
                return wrap(f, `${labelHtml(f, key, id)}${controlHtml(f, value, path, id)}${help}`);
            case 'boolean':
                return `<label class="chk" for="${id}" ${f.help ? `title="${esc(f.help)}"` : ''}>${controlHtml(f, value, path, id)}<span><b>${esc(f.label || key)}${f.help ? ` <span class="help-i material-symbols-outlined">info</span>` : ''}</b>${f.help ? `<small class="help">${esc(f.help)}</small>` : ''}</span></label>`;
            case 'markdown': {
                const ck = JSON.stringify(path), open = S.previews.has(ck);
                return wrap(f, `<div class="md-head">${labelHtml(f, key, id)}
                        <span class="md-tools"><span class="hint-i material-symbols-outlined" title="${esc(MD_HELP)}">help</span>
                        <button class="btn sm ${open ? 'on' : ''}" data-action="md-preview" data-key="${esc(ck)}">${open ? 'Hide preview' : 'Preview'}</button></span></div>
                    <div class="${open ? 'md-split' : ''}">
                        <textarea ${`id="${id}"`} class="auto md" rows="6" data-path="${pathAttr(path)}" data-kind="markdown">${esc(value)}</textarea>
                        ${open ? `<div class="md-preview" data-preview="${esc(ck)}">${renderMd(value)}</div>` : ''}
                    </div>${help}`);
            }
            case 'image':
                return wrap(f, `${labelHtml(f, key, id)}<div class="row img-row">
                    <img class="thumb" data-thumb="${esc(value)}" alt="">
                    <input id="${id}" data-path="${pathAttr(path)}" data-kind="text" value="${esc(value)}" placeholder="${f.upload ? 'images/… or https://…' : 'images/…'}">
                    ${io === folderIO ? `<button class="btn" data-action="pick-image" data-path="${pathAttr(path)}">Choose…</button>` : ''}
                    ${f.upload ? `<button class="btn" data-action="upload-image" data-path="${pathAttr(path)}" data-dir="${esc(f.upload)}">Upload…</button>` : ''}
                </div>${help}`);
            case 'list': {
                const arr = Array.isArray(value) ? value : [];
                // A list with `enum` (tavern games, shop shelves): one checkbox per option
                if (f.enum) return wrap(f, `${labelHtml(f, key)}<div class="enum-set" data-set>
                    ${enumOpts(f).map(o => `<label class="enum-set__opt"><input type="checkbox" data-path="${pathAttr(path)}" data-kind="enum-set" value="${esc(o.id)}" ${arr.includes(o.id) ? 'checked' : ''}> ${esc(o.label)}</label>`).join('')}
                    ${arr.filter(v => !enumOpts(f).some(o => o.id === v)).map(v => `<span class="warn">${esc(v)} (not in the list)</span>`).join('')}
                </div>${help}`);
                if (f.lines) return wrap(f, `${labelHtml(f, key, id)}<textarea id="${id}" class="auto lines" rows="3" data-path="${pathAttr(path)}" data-kind="lines" placeholder="One per line">${esc(arr.join('\n'))}</textarea>${help}`);
                return wrap(f, `${labelHtml(f, key, id)}${chipsHtml(arr, path, id, null)}${help}`);
            }
            case 'refs': {
                const arr = Array.isArray(value) ? value : [];
                return wrap(f, `${labelHtml(f, key, id)}${chipsHtml(arr, path, id, f.to, !!f.planePlaces)}${help}`);
            }
            case 'map': return wrap(f, mapHtml(f, key, value, path), 'fld-box');
            case 'mapImage': {
                const m = value || {};
                return wrap(f, `${labelHtml(f, key)}<div class="row img-row">
                        <img class="thumb" data-thumb="${esc(m.src)}" alt="">
                        <input data-path="${pathAttr([...path, 'src'])}" data-kind="text" value="${esc(m.src)}" placeholder="images/…" aria-label="Image">
                        ${io === folderIO ? `<button class="btn" data-action="pick-image" data-path="${pathAttr([...path, 'src'])}">Choose…</button>` : ''}
                    </div>
                    <div class="row" style="margin-top:8px">
                        <span class="mini">Width</span><input class="num-s" type="number" data-path="${pathAttr([...path, 'width'])}" data-kind="number" value="${m.width ?? ''}" aria-label="Width (px)">
                        <span class="mini">Height</span><input class="num-s" type="number" data-path="${pathAttr([...path, 'height'])}" data-kind="number" value="${m.height ?? ''}" aria-label="Height (px)">
                        <span class="mini">px</span>
                        <button class="btn" data-action="read-size" data-path="${pathAttr(path)}">Read from the image</button>
                    </div>${help}`, 'fld-box');
            }
            case 'object': {
                if (f.optional && (value === undefined || value === null)) {
                    return wrap({ width: 'full' }, `<div class="add-block"><button class="btn ghost" data-action="obj-add" data-path="${pathAttr(path)}">+ ${esc(f.label || key)}</button>${help}</div>`);
                }
                return wrap({ width: 'full' }, `<div class="sub">
                    <div class="sub-head">${labelHtml(f, key)}${f.optional ? `<button class="btn sm danger" data-action="remove" data-path="${pathAttr(path)}">Remove</button>` : ''}</div>${help}
                    <div class="grid">${fieldsGrid(f.fields, value || {}, path)}</div></div>`);
            }
            case 'objects': return f.leads ? leadFields.html(f, key, value, path) : wrap({ width: 'full' }, objectsHtml(f, key, value, path));
            case 'sealed': {
                const rec = curRecord();
                return wrap({ width: 'full' }, `${labelHtml(f, key)}<p class="sealed-status">${esc(rec ? sealedStatus(f, rec, key) : '')}</p>
                    <p class="help">Written on save from “${esc((curDef().fields[f.from] || {}).label || f.from)}” and “${esc((curDef().fields[f.password] || {}).label || f.password)}”. Players see the secret only after typing the password.</p>`);
            }
            case 'json':
                if ((f.coverPick || f.circlePick) && COVERS) return wrap({ width: 'full' }, `${labelHtml(f, key)}${sigilPick(value, path)}${help}`);
                if (f.pagePick) return ATH.bookPages.styleOf(curRecord()).pageCaps === 'illuminated' ? wrap({ width: 'full' }, `${labelHtml(f, key)}${bookFields.html(f, path)}${help}`) : '';
                return wrap({ width: 'full' }, `${labelHtml(f, key, id)}<textarea id="${id}" class="mono auto" rows="8" data-path="${pathAttr(path)}" data-kind="json">${esc(JSON.stringify(value ?? [], null, 2))}</textarea>${help}`);
            default:
                return wrap({ width: 'full' }, `${labelHtml(f, key)}<em>Unknown field kind "${esc(f.kind)}"</em>`);
        }
    }
    // Fields of a record or object: checkboxes in a row of their own, the rest on the grid
    // (all the checkboxes of a card in one row, where the first one is)
    // lead: the HTML of the fields that come before (name, other names…)
    function fieldsGrid(fields, holder, path, lead = []) {
        const parts = lead.filter(Boolean).map(html => ({ html })), checks = [];
        for (const [k, f] of Object.entries(fields)) {
            const html = fieldHtml(f, k, holder[k], [...path, k], holder);
            if (!html) continue;
            if (f.kind === 'boolean') { if (!checks.length) parts.push({ checks }); checks.push(html); continue; }
            parts.push({ html, fixed: !!f.showIf });
        }
        return packRows(parts.map(p => (p.checks ? { html: `<div class="chk-row">${checks.join('')}</div>` } : p)));
    }
    // A record written on the spot from a link box, with just its name (its form fills in the rest).
    // Not for places, which need to sit somewhere.
    const canCreate = type => !!TYPES[type] && !TYPES[type].place;
    function quickCreate(type, name, msg) {
        const def = TYPES[type], base = slug(name) || type;
        let id = base, n = 2;
        while (allIds().has(id)) id = `${base}-${n++}`;
        const rec = { id, name, ...emptyFor(def) };
        if (def.fields.campaigns && def.fields.campaigns.kind === 'refs' && curCampaign() && ['rumour', 'notice', 'prophecy', 'npc', 'handout'].includes(type)) rec.campaigns = [curCampaign()];
        if (type === 'notice') { rec.kind = 'job'; rec.status = 'open'; }
        if (type === 'npc' && curCampaign()) rec.campaigns = [{ campaign: curCampaign() }];
        S.data[type].push(rec);
        toast(msg || `${def.label} “${name}” written and linked. Its name opens it, for the rest.`);
        return id;
    }
    // A list of objects led by a link, with a few short fields (an NPC met + how it went, a faction + its
    // standing…): one line each, the link as a name, the rest inline; a search box adds a line
    const compactable = f => {
        const e = Object.entries(f.fields || {});
        return e.length >= 2 && e.length <= 3 && e[0][1].kind === 'ref'
            && e.slice(1).every(([, sf]) => ['text', 'enum', 'number', 'boolean'].includes(sf.kind) && !sf.long && !sf.showIf && !sf.range);
    };
    function compactObjectsHtml(f, key, arr, path) {
        const [[lk, lf], ...rest] = Object.entries(f.fields);
        const rows = arr.map((item, i) => {
            const v = (item || {})[lk], r = v ? S.store.get(v) : null;
            const name = r ? `<a href="#" class="${recCls(r.id)}" data-jump="${esc(r.id)}" title="Open">${esc(r.name)}</a>${lf.to.length > 1 ? `<small>${esc(typeLabel(S.store.typeOf(r)))}</small>` : ''}`
                : `<span class="warn">⚠ ${esc(v || 'nothing linked')}</span>`;
            const ctl = rest.map(([k, sf]) => `<span class="hs-ctl hs-ctl--${sf.kind}" title="${esc(sf.label || k)}">${sf.kind === 'boolean' ? `<label class="mini">${controlHtml(sf, (item || {})[k], [...path, i, k], fid([...path, i, k]))} ${esc(sf.label || k)}</label>` : controlHtml(sf, (item || {})[k], [...path, i, k], fid([...path, i, k]))}</span>`).join('');
            return `<div class="hs-row"><div class="hs-name">${name}</div>${ctl}${rowActs(path, i, arr.length)}</div>`;
        }).join('');
        const creatable = lf.to.filter(canCreate)[0];
        return `<div class="sub">
            <div class="sub-head">${labelHtml(f, key)}<span class="muted">${arr.length || ''}</span></div>${helpHtml(f)}
            ${rows ? `<div class="hs-list">${rows}</div>` : ''}
            ${adderHtml(path, lf.to, { wrap: lk, create: creatable, placeholder: `Add: type a name${creatable ? ` (Enter on a new one writes the ${lc(TYPES[creatable].label)})` : ''}` })}</div>`;
    }
    // Cards of a list of objects: a list of more than 3 starts folded, one line per entry.
    // The state is kept per record and place in the list; it follows the entries (shiftCards)
    const cardKey = path => `${S.view.key}:${S.sel}|${JSON.stringify(path)}`;
    function isFolded(path, n) {
        const own = S.cards.get(cardKey(path));
        if (own !== undefined) return own;
        const list = cardKey(path.slice(0, -1));
        if (!S.cards.has(list)) S.cards.set(list, n > 3);
        return S.cards.get(list);
    }
    // to(i): the new place of the entry i of a list, null when it is gone
    function shiftCards(listPath, to) {
        const pre = `${cardKey(listPath).slice(0, -1)},`, moved = [];
        for (const [k, v] of [...S.cards]) {
            const m = k.startsWith(pre) && /^(\d+)(.*)$/s.exec(k.slice(pre.length));
            if (!m) continue;
            S.cards.delete(k);
            const j = to(+m[1]);
            if (j !== null) moved.push([`${pre}${j}${m[2]}`, v]);
        }
        moved.forEach(([k, v]) => S.cards.set(k, v));
    }
    // The schema field at a path of the open record
    function fieldAt(path) {
        let fields = isRooted(path) ? TYPES[typeOfId(path[0].slice(1))].fields : curDef().fields, f = null;
        for (const k of isRooted(path) ? path.slice(1) : path) if (typeof k === 'string') { f = fields[k]; fields = f.fields || {}; }
        return f;
    }
    // The line of a card: its title and, when folded, its opening words (or how many entries it holds)
    function cardTitle(f, item, i) {
        const inTitle = [].concat(f.itemLabel || []), subs = Object.entries(f.fields || {}).filter(([k]) => !inTitle.includes(k));
        const text = subs.filter(([k, sf]) => ['text', 'markdown'].includes(sf.kind) && !sf.auto && !sf.icon && !sf.color && item && item[k]).sort((a, b) => (b[1].long || b[1].kind === 'markdown' ? 1 : 0) - (a[1].long || a[1].kind === 'markdown' ? 1 : 0))[0];
        const words = text ? String(item[text[0]]).replace(/[*_#>`]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 180)
            : subs.filter(([k, sf]) => sf.kind === 'objects' && item && (item[k] || []).length).map(([k, sf]) => `${item[k].length} ${lc(sf.label || k)}`).join(' · ');
        return `<span class="material-symbols-outlined chev">expand_more</span><span class="card-t">${esc(cardLabel(f, item) || `Entry ${i + 1}`)}</span>${words ? `<span class="card-x">${esc(words)}</span>` : ''}`;
    }
    /* ---------- marks on the record's picture (schema: onPicture) ---------- */
    // A framing (one point, a text field "x% y%") or a list of { x, y, name }. Click = set or add, drag = move.
    function picturePins(path, pins, numbered) {
        const src = curRecord().image;
        if (!src) return '<p class="muted">Choose the picture of the place first (Essentials).</p>';
        // The form is redrawn at each change: the picture keeps its size until it is loaded again, so the page doesn't jump
        const shown = $$('.pic-pins').filter(el => el.dataset.pins === JSON.stringify(path)).map(el => $('img', el)).find(img => img.dataset.thumb === src && img.naturalWidth > 1 && img.offsetWidth);
        const size = shown ? `style="width:${shown.offsetWidth}px;aspect-ratio:${shown.naturalWidth}/${shown.naturalHeight}"` : '';
        return `<div class="pic-pins ${numbered ? 'pic-pins--numbered' : ''}" data-pins="${pathAttr(path)}"><img data-thumb="${esc(src)}" alt="" draggable="false" ${size}>
            ${pins.map((p, i) => `<b data-i="${i}" class="${p.x > 70 ? 'is-right' : ''}" style="left:${Number(p.x) || 0}%;top:${Number(p.y) || 0}%">${numbered ? i + 1 : ''}${p.label ? `<span>${esc(p.label)}</span>` : ''}</b>`).join('')}</div>`;
    }
    // The people of a tavern: points on its picture, each free or kept for one teller of the rumours heard there
    function tellersHtml(f, key, arr, path) {
        const norm = s => String(s || '').trim().toLowerCase();
        const sources = new Map(ATH.market.rumoursHeard(S.store, curRecord(), 'all').filter(r => norm(r.source)).map(r => [norm(r.source), r.source.trim()]));
        const names = [...sources.values()].sort((a, b) => a.localeCompare(b));
        const rows = arr.map((p, i) => {
            const own = sources.get(norm(p.name));
            return `<div class="teller-row"><b>${i + 1}</b>
                <select data-path="${pathAttr([...path, i, 'name'])}" data-kind="enum" aria-label="Who speaks from point ${i + 1}">
                    <option value="">Anyone</option>
                    ${names.map(n => `<option value="${esc(n)}" ${n === own ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
                <button class="btn icon" data-action="remove" data-path="${pathAttr([...path, i])}" title="Remove" aria-label="Remove point ${i + 1}"><span class="material-symbols-outlined">close</span></button></div>`;
        }).join('');
        return `<div class="sub"><div class="sub-head">${labelHtml(f, key)}<span class="muted">${arr.length || ''}</span></div>${helpHtml(f)}
            ${picturePins(path, arr.map(p => ({ ...p, label: sources.get(norm(p.name)) })), true)}
            ${rows ? `<div class="teller-rows">${rows}</div>` : ''}</div>`;
    }
    document.addEventListener('pointerdown', e => {
        const box = e.target.closest('.pic-pins');
        if (!box || e.button) return;
        e.preventDefault();
        const path = JSON.parse(box.dataset.pins), rec = curRecord(), r = box.getBoundingClientRect();
        const list = Array.isArray(getAt(rec, path)) || path[path.length - 1] !== 'imageFocus';
        const at = ev => [[ev.clientX - r.left, r.width], [ev.clientY - r.top, r.height]].map(([v, size]) => Math.round(Math.min(100, Math.max(0, v / size * 100))));
        const held = e.target.closest('b') || (list ? null : $('b', box));
        let to = at(e);
        const move = ev => { to = at(ev); if (held) { held.style.left = `${to[0]}%`; held.style.top = `${to[1]}%`; } };
        if (held) held.classList.add('is-held');
        if (!list) move(e);
        const up = () => {
            document.removeEventListener('pointermove', move);
            document.removeEventListener('pointercancel', up);
            const [x, y] = to;
            if (!list) setAt(rec, path, `${x}% ${y}%`);
            else if (held) { setAt(rec, [...path, +held.dataset.i, 'x'], x); setAt(rec, [...path, +held.dataset.i, 'y'], y); }
            else setAt(rec, path, [...(getAt(rec, path) || []), { x, y }]);
            edited(true);
        };
        document.addEventListener('pointermove', move);
        document.addEventListener('pointerup', up, { once: true });
        document.addEventListener('pointercancel', up, { once: true });
    });

    function objectsHtml(f, key, value, path) {
        const arr = Array.isArray(value) ? value : [];
        if (f.onPicture) return tellersHtml(f, key, arr, path);
        if (compactable(f)) return compactObjectsHtml(f, key, arr, path);
        const headOf = (extra = '') => `<div class="sub-head">${labelHtml(f, key)}<span class="muted">${arr.length || ''}</span>${extra}</div>${helpHtml(f)}`;
        const add = `<button class="btn ghost" data-action="list-add" data-path="${pathAttr(path)}" data-object="1">+ Add</button>`;
        const acts = (i) => `<span class="acts">
            <button class="btn icon" data-action="move" data-dir="-1" data-path="${pathAttr([...path, i])}" title="Move up" ${i === 0 ? 'disabled' : ''}><span class="material-symbols-outlined">arrow_upward</span></button>
            <button class="btn icon" data-action="move" data-dir="1" data-path="${pathAttr([...path, i])}" title="Move down" ${i === arr.length - 1 ? 'disabled' : ''}><span class="material-symbols-outlined">arrow_downward</span></button>
            <button class="btn icon" data-action="remove" data-path="${pathAttr([...path, i])}" title="Remove"><span class="material-symbols-outlined">close</span></button></span>`;
        if (tableable(f)) {
            const subs = Object.entries(f.fields), label = (k, sf) => `${esc(sf.label || k)}${sf.required ? '<i class="req">*</i>' : ''}`;
            const long = ([k, sf]) => sf.kind === 'text' && /desc|text|notes|value/.test(k);
            // texts wrap: nothing is cut
            const ctl = (sf, v, p) => (sf.kind === 'text' && !sf.icon && !sf.color && !sf.focus && !sf.suggest
                ? controlHtml({ ...sf, long: true }, v, p, fid(p)).replace('<textarea', '<textarea data-oneline').replace('rows="2"', 'rows="1"') : controlHtml(sf, v, p, fid(p)));
            const cols = `--cols:${subs.map(([k, sf]) => colOf(k, sf)).join(' ')} 92px`;
            return `<div class="sub">${headOf()}
                ${arr.length ? `<div class="otable ${subs.length > 3 ? 'otable--many' : ''}" style="${cols}">
                    <div class="oth-row">${subs.map(([k, sf]) => `<div class="oth">${label(k, sf)}</div>`).join('')}</div>
                    ${arr.map((item, i) => `<div class="otr">${subs.map(([k, sf]) => `<div class="otd ${long([k, sf]) ? 'otd--long' : ['enum', 'ref'].includes(sf.kind) || k === 'name' ? 'otd--main' : ''}"><label class="otl" for="${fid([...path, i, k])}">${label(k, sf)}</label>${ctl(sf, (item || {})[k], [...path, i, k])}</div>`).join('')}${acts(i)}</div>`).join('')}
                </div>` : ''}
                ${add}</div>`;
        }
        const folded = arr.map((_, i) => isFolded([...path, i], arr.length)), some = folded.includes(true);
        const foldAll = arr.length > 1 ? `<button class="btn sm fold-all" data-action="fold-all" data-path="${pathAttr(path)}" data-fold="${some ? '' : 1}">${some ? 'Unfold all' : 'Fold all'}</button>` : '';
        return `<div class="sub">${headOf(foldAll)}
            ${arr.map((item, i) => {
            const ic = folded[i];
            return `<div class="card ${ic ? 'collapsed' : ''}">
                    <div class="card-head" data-action="fold" data-path="${pathAttr([...path, i])}">
                        <b class="card-fold" tabindex="0" role="button" aria-expanded="${!ic}">${cardTitle(f, item, i)}</b>${acts(i)}
                    </div>
                    <div class="grid card-body">${fieldsGrid(f.fields, item || {}, [...path, i])}</div>
                </div>`;
        }).join('')}
            ${add}</div>`;
    }
    // Links (refs) and tags (list): chips, an input with suggestions, drag to reorder
    function chipsHtml(arr, path, id, to, parts) {
        const chips = arr.map((v, i) => {
            const part = parts && !allIds().has(v) ? planePlace(v) : null;
            const exists = to ? allIds().has(v) || !!part : true;
            const sub = to ? (part ? `Place · ${part.plane.name}` : exists ? (to.length > 1 ? typeLabel(S.store.typeOf(v)) : '') : 'missing') : '';
            const target = part ? part.plane.id : v;   // a plane's place opens its plane
            return `<span class="tok ${exists ? '' : 'tok--bad'}" draggable="true" data-i="${i}">
                ${to && exists ? `<a href="#" class="${part ? 'k--place' : recCls(v)}" data-jump="${esc(target)}" title="Open">${esc(nameOf(v))}</a>` : `<span>${esc(to && !exists ? '⚠ ' + v : v)}</span>`}
                ${sub ? `<small>${esc(sub)}</small>` : ''}
                <button data-action="remove" data-path="${pathAttr([...path, i])}" title="Remove" aria-label="Remove"><span class="material-symbols-outlined">close</span></button></span>`;
        }).join('');
        return `<div class="chips" data-chips data-path="${pathAttr(path)}" ${to ? `data-to="${esc(JSON.stringify(to))}"` : ''} ${parts ? 'data-parts' : ''}>
            ${chips}<input id="${id}" class="chip-in" data-chip-in autocomplete="off" placeholder="${to ? (arr.length ? 'Add…' : 'Type to search…') : (arr.length ? 'Add…' : 'Type, then Enter')}">
            <div class="suggest" hidden></div></div>`;
    }
    function mapHtml(f, key, value, path) {
        const m = value || {};
        const rec = curRecord(), def = curDef();
        const hostType = def.parent && def.parent.length ? typeOfId(rec && rec.parent) : null;
        // A place of a plane (plane.places[].pin) is pinned on one of the plane's own maps
        const planeMaps = S.view.key === 'plane' ? ((rec && rec.maps) || []).filter(x => x && x.id) : null;
        // A place inside an institution (its parent is a POI) is pinned on one of the institution's maps
        const hostMaps = planeMaps || (hostType === 'poi' ? (((S.store.get(rec.parent) || {}).institution || {}).maps || []).filter(x => x && x.id) : null);
        const noMap = planeMaps ? !planeMaps.length : hostType && (hostMaps ? !hostMaps.length : !TYPES[hostType].fields.mapImage);
        const head = `<div class="sub-head">${labelHtml(f, key)}${value ? `<button class="btn sm" data-action="remove" data-path="${pathAttr(path)}">Remove the pin</button>` : ''}</div>`;
        if (noMap) return `${head}<p class="help">${esc(planeMaps ? 'The plane has no map yet: add one under Maps above, then pin the place on it.' : hostMaps ? 'The place it sits in has no map yet: add one in that place’s Institution card, then pin this one on it.' : (f.noPin || 'The parent has no map of its own.'))}</p>`;
        return `${head}<div class="row map-row">
            <span class="mini">X</span><input class="num-s" type="number" data-path="${pathAttr([...path, 'x'])}" data-kind="number" value="${m.x ?? ''}" aria-label="X">
            <span class="mini">Y</span><input class="num-s" type="number" data-path="${pathAttr([...path, 'y'])}" data-kind="number" value="${m.y ?? ''}" aria-label="Y">
            <span class="mini">Icon</span>${iconInput(m.icon, pathAttr([...path, 'icon']))}
            ${f.layers ? `<span class="mini">Layer</span><select data-path="${pathAttr([...path, 'layer'])}" data-kind="enum" aria-label="Layer"><option value="">—</option>
                ${S.store.enumOptions('mapLayer').map(o => `<option ${o.id === m.layer ? 'selected' : ''}>${esc(o.id)}</option>`).join('')}</select>` : ''}
            ${hostMaps ? `<span class="mini">Map</span><select data-path="${pathAttr([...path, 'on'])}" data-kind="enum" aria-label="Map">
                <option value="">${esc(hostMaps[0].name || hostMaps[0].id)} (the first)</option>
                ${hostMaps.slice(1).map(x => `<option value="${esc(x.id)}" ${x.id === m.on ? 'selected' : ''}>${esc(x.name || x.id)}</option>`).join('')}
                ${m.on && !hostMaps.some(x => x.id === m.on) ? `<option value="${esc(m.on)}" selected>⚠ ${esc(m.on)} (no such map)</option>` : ''}</select>` : ''}
            <button class="btn" data-action="place" data-path="${pathAttr(path)}">Place on the map</button>
        </div>${helpHtml(f)}`;
    }
    function refSelect(to, value, attrs) {
        const groups = to.map(t => {
            const recs = S.data[t] || [];
            return `<optgroup label="${esc(TYPES[t].plural || t)}">${recs.map(r =>
                `<option value="${esc(r.id)}" ${r.id === value ? 'selected' : ''}>${esc(r.name)}${to.length > 1 || r.parent ? ` — ${esc(r.parent ? nameOf(r.parent) : TYPES[t].label)}` : ''}</option>`).join('')}</optgroup>`;
        }).join('');
        const missing = value && !allIds().has(value) ? `<option value="${esc(value)}" selected>⚠ ${esc(value)} (does not exist)</option>` : '';
        return `<select ${attrs}><option value="">— none —</option>${missing}${groups}</select>`;
    }
    // The picture of a map pin: a button showing it, which opens the icon picker
    function iconInput(value, p) {
        const bad = value && !iconIds().includes(value);
        return `<button type="button" class="icon-pick ${bad ? 'bad' : ''}" data-action="icon-pick" data-path="${p}" aria-label="Pin icon: ${esc(value ? iconName(value) : 'none')}. Change it">
            <span class="pinp sm ${value ? '' : 'missing'}"><img data-thumb="${value ? esc(iconSrc(value)) : ''}" alt=""></span>
            <span class="t ${value ? '' : 'none'}">${value ? esc(iconName(value)) + (bad ? ' — no such icon' : '') : 'Choose an icon…'}</span>
            <span class="material-symbols-outlined">expand_more</span></button>`;
    }
    const leadFields = ATH.leadFields({ $, esc, data: () => S.data, record: () => curRecord(), nameOf, recById, setAt, enumOpts, pathAttr, controlHtml, labelHtml, helpHtml, wrap, fid, modal, closeModal, edited: s => edited(s) });
    const bookFields = ATH.bookPages && ATH.bookFields({
        $, $$, esc, getAt, setAt, enumOpts, fieldAt, pathAttr, thumbUrl, toast, loadThumbs, edited: s => edited(s),
        record: () => (S.view.key === 'tome' ? curRecord() : null), changed: path => bookStudio.redraw(150, path),
    });
    const bookStudio = bookFields && ATH.bookStudio({
        $, $$, esc, setAt, thumbUrl, toast, loadThumbs, openMenu, uploadPicture, fieldsGrid, edited: s => edited(s), record: () => curRecord(),
        sectionsOf: () => sectionsOf(curDef()), baseFields: rec => baseFields(rec), siteButtons: rec => siteButtons(rec), hiddenNote: rec => hiddenNote(rec),
        problems: rec => recordErrors('tome', rec.id).length + recordWarnings('tome', rec.id).length,
        text: md => S.store.autolink(S.store.md(md, { dropCap: true, book: true }), { exclude: S.sel }),
        filled: () => { renderSide(); updateHeader(); histButtons(); autosizeAll(); redrawCovers(); bookFields.fill(); },
    });
    function renderMd(text) {
        const id = isSingle() ? null : S.sel;
        return S.store.autolink(S.store.md(text || '', { dropCap: true }), { exclude: id }) || `<em class="muted">Nothing yet.</em><p class="muted small">${esc(MD_HELP)}</p>`;
    }

    // Suggestions of a tag / link input
    function suggestions(box, q) {
        const path = JSON.parse(box.dataset.path);
        const wrap = box.dataset.wrap;
        const current = (getAt(curRecord(), path) || []).map(x => (wrap ? x && x[wrap] : x));
        const raw = q.trim();
        q = raw.toLowerCase();
        if (box.dataset.to && wrap) {
            const to = JSON.parse(box.dataset.to);
            const opts = to.flatMap(t => (S.data[t] || []).map(r => ({ id: r.id, label: r.name, sub: subtitle(t, r), hay: [r.name, r.id, ...(r.aliases || [])].join(' ').toLowerCase() })))
                .filter(o => !current.includes(o.id) && (!q || o.hay.includes(q)))
                .sort((a, b) => (q ? (b.label.toLowerCase().startsWith(q) - a.label.toLowerCase().startsWith(q)) : 0))
                .slice(0, 40);
            // (a name already used, even by one already in the list, is never written twice)
            const exact = to.some(t => (S.data[t] || []).some(r => String(r.name || '').toLowerCase() === q));
            if (raw && !exact && box.dataset.create) opts.push({ id: raw, type: box.dataset.create, label: `New ${lc(TYPES[box.dataset.create].label)} “${raw}”`, sub: 'write it now', create: true });
            if (raw && !exact && box.dataset.free) opts.push({ id: raw, label: `“${raw}”`, sub: 'plain text', raw: true });
            // typed text no name starts with: Enter takes the new / plain line, not a loose match
            const last = opts[opts.length - 1];
            if (last && (last.create || last.raw) && !opts.some(o => !o.create && !o.raw && o.label.toLowerCase().startsWith(q))) opts.unshift(opts.pop());
            return opts;
        }
        if (box.dataset.to) {
            const to = JSON.parse(box.dataset.to);
            const opts = to.flatMap(t => (S.data[t] || []).map(r => ({ id: r.id, label: r.name, sub: r.parent ? nameOf(r.parent) : (to.length > 1 ? TYPES[t].label : subtitle(t, r)), hay: [r.name, r.id, ...(r.aliases || [])].join(' ').toLowerCase() })));
            // The places of each plane, right after the planes
            if (box.dataset.parts !== undefined && S.store.planeParts) (S.data.plane || []).forEach(pl => S.store.planeParts(pl.id, 'place').forEach(v =>
                opts.push({ id: v.id, label: v.name, sub: `Place · ${pl.name}`, hay: [v.name, v.id, pl.name, ...v.aliases].join(' ').toLowerCase() })));
            const list = opts
                .filter(o => !current.includes(o.id) && (!q || o.hay.includes(q)))
                .sort((a, b) => (q ? (b.label.toLowerCase().startsWith(q) - a.label.toLowerCase().startsWith(q)) : 0))
                .slice(0, 60);
            // a name that is nowhere yet: write the record now (first, when no name starts with it)
            if (raw && !to.some(t => (S.data[t] || []).some(r => String(r.name || '').toLowerCase() === q))) {
                const news = to.filter(canCreate).slice(0, 3).map(t => ({ id: raw, type: t, label: `New ${lc(TYPES[t].label)} “${raw}”`, sub: 'write it now', create: true }));
                if (list.some(o => o.label.toLowerCase().startsWith(q))) list.push(...news); else list.unshift(...news);
            }
            return list;
        }
        // tags: values used in the same field elsewhere (or in the pool it filters)
        const generic = path.filter(k => typeof k === 'string');
        if (generic.join('.') === 'aliases') return raw ? [{ id: raw, label: `Add “${raw}”`, sub: 'new', raw: true }] : [];
        const src = TAG_SOURCES[[S.view.key, ...generic].join('.')];
        const [type, gpath] = src ? [src[0], [src[1]]] : [S.view.key, generic];
        const seen = new Map();
        const walk = (o, ks) => {
            if (o == null) return;
            if (!ks.length) { if (Array.isArray(o)) o.forEach(v => typeof v === 'string' && v && seen.set(v, (seen.get(v) || 0) + 1)); return; }
            if (Array.isArray(o)) { o.forEach(x => walk(x, ks)); return; }
            walk(o[ks[0]], ks.slice(1));
        };
        (isSingle() ? [S.singles[S.view.key]] : S.data[type] || []).forEach(r => walk(r, gpath));
        const list = [...seen.entries()].filter(([v]) => !current.includes(v) && (!q || v.toLowerCase().includes(q))).sort((a, b) => b[1] - a[1]).slice(0, 40)
            .map(([v, n]) => ({ id: v, label: v, sub: `${n}×` }));
        if (raw && !list.some(o => o.id.toLowerCase() === q)) list.push({ id: raw, label: `Add “${raw}”`, sub: 'new', raw: true });
        return list;
    }
    function showSuggest(input) {
        const box = input.closest('[data-chips]'), sug = $('.suggest', box);
        const list = suggestions(box, input.value);
        sug._list = list; sug._i = 0;
        sug.innerHTML = list.map((o, i) => `<div class="sg ${i === 0 ? 'on' : ''}" data-i="${i}"><span>${esc(o.label)}</span><small>${esc(o.sub || '')}</small></div>`).join('')
            || `<div class="sg none">${input.value.trim() && box.dataset.to ? `No other match: “${esc(input.value.trim())}” may be in the list already` : 'No match'}</div>`;
        sug.hidden = false;
    }
    function moveSuggest(input, d) {
        const sug = $('.suggest', input.closest('[data-chips]'));
        if (sug.hidden || !sug._list || !sug._list.length) return;
        sug._i = (sug._i + d + sug._list.length) % sug._list.length;
        $$('.sg', sug).forEach((el, i) => el.classList.toggle('on', i === sug._i));
        const on = $('.sg.on', sug); if (on) on.scrollIntoView({ block: 'nearest' });
    }
    function addChip(input, value) {
        const box = input.closest('[data-chips]');
        const path = JSON.parse(box.dataset.path);
        let pick = value && typeof value === 'object' ? value : null;
        if (value === undefined) {
            const sug = $('.suggest', box);
            pick = !sug.hidden && sug._list && sug._list[sug._i];
            value = pick ? pick.id : (!box.dataset.to ? input.value.trim() : '');
        } else if (pick) value = pick.id;
        if (!value) return;
        // A list of objects (a hero's features, what they carry): one line per pick
        if (box.dataset.wrap) {
            let line;
            if (pick && pick.create) line = { [box.dataset.wrap]: quickCreate(pick.type || box.dataset.create, value) };
            else line = pick && pick.raw ? { [box.dataset.free]: value } : { [box.dataset.wrap]: value };
            const arr = getAt(curRecord(), path);
            if (Array.isArray(arr)) arr.push(line); else setAt(curRecord(), path, [line]);
            S.refocus = box.dataset.path;
            edited(true);
            return;
        }
        if (pick && pick.create) value = quickCreate(pick.type, value);
        // A plane's place with no id of its own: fix the one made from its name,
        // so that renaming the place does not break the link
        const part = box.dataset.parts !== undefined ? planePlace(value) : null;
        if (part && !part.item.id) {
            const pl = (S.data.plane || []).find(r => r.id === part.plane.id);
            const item = pl && (pl.places || []).find(x => x && !x.id && x.name === part.item.name);
            if (item) item.id = part.key;
        }
        const rec = curRecord(), arr = getAt(rec, path);
        if (Array.isArray(arr)) { if (!arr.includes(value)) arr.push(value); } else setAt(rec, path, [value]);
        S.refocus = box.dataset.path;
        edited(true);
    }

    /* =================================================================
       EDITOR
       ================================================================= */
    // The record's cards: [{title, fields: [[key, f]]}] — base keys in the first
    function sectionsOf(def) {
        const names = [...(def.sections || [])];
        const fields = Object.entries(def.fields);
        for (const [, f] of fields) if (f.section && !names.includes(f.section)) names.push(f.section);
        if (!names.length) names.push(isSingle() ? 'Settings' : 'Details');
        return names.map((title, i) => ({ title, fields: fields.filter(([, f]) => (f.section || names[0]) === title), first: i === 0 }));
    }
    const secId = t => 'sec-' + slug(t);

    // Sections that hold one optional block (a POI's Tavern, Shop… or its Look): shown only once added.
    // The block may have top-level companions in its section (the pit's private pitFixes): they come and go with it.
    const optionalBlock = sec => {
        const blocks = sec.fields.filter(([, f]) => f.kind === 'object' && f.optional);
        return blocks.length === 1 && sec.fields[0] === blocks[0] ? blocks[0] : null;
    };
    const companionsOf = sec => sec.fields.slice(1);
    const baseFields = rec => {
        const def = curDef();
        return [
            fieldHtml({ kind: 'text', label: 'Name', required: true }, 'name', rec.name, ['name'], rec),
            def.place && def.parent.length ? fieldHtml({ kind: 'ref', to: def.parent, label: 'Sits in', required: true }, 'parent', rec.parent, ['parent'], rec) : '',
            fieldHtml({ kind: 'list', label: 'Other names', help: 'Aliases: they become links too.' }, 'aliases', rec.aliases, ['aliases'], rec),
        ];
    };
    // Hidden from players: the switch (with the link to the page), and a line saying why when it follows another record
    function siteButtons(rec) {
        const board = isBoard(), why = isSingle() ? null : hiddenWhy(rec.id), url = !isSingle() && S.store.url(rec.id), siteUrl = url && why ? url + (url.includes('?') ? '&' : '?') + 'drafts=1' : url;
        const hide = isSingle() ? '' : rec.hidden
            ? `<button class="btn hide-btn on ${board ? 'icon' : ''}" data-action="toggle-hidden" title="Hidden from players: click to reveal it on the site">${board ? '<span class="material-symbols-outlined">visibility_off</span>' : 'Hidden'}</button>`
            : `<button class="btn hide-btn ${board ? 'icon' : ''}" data-action="toggle-hidden" title="Hide from players: kept off the site until you reveal it">${board ? '<span class="material-symbols-outlined">visibility</span>' : 'Visible'}</button>`;
        return `${hide} ${url ? `<a class="btn ${board ? 'icon' : ''}" href="../${esc(siteUrl)}" target="_blank" rel="noopener" title="${why ? 'View on site (DM preview: hidden content shown on your copy only)' : 'View on site'}">${board ? '<span class="material-symbols-outlined">open_in_new</span>' : 'View on site'}</a>` : ''}`;
    }
    function hiddenNote(rec) {
        const why = isSingle() ? null : hiddenWhy(rec.id);
        return !why ? '' : why === 'own'
            ? `<p class="hidden-note"><span class="material-symbols-outlined">visibility_off</span><span><b>Hidden from players.</b> No page, card, pin or link on the site${TYPES[S.view.key].place ? ', and nothing inside it either' : ''}. Save, then click <b>Hidden</b> again when they meet it.</span></p>`
            : why === 'campaigns'
                ? `<p class="hidden-note"><span class="material-symbols-outlined">visibility_off</span><span><b>Hidden from players:</b> every campaign it is in is hidden.</span></p>`
                : `<p class="hidden-note"><span class="material-symbols-outlined">visibility_off</span><span><b>Hidden from players</b> with <button class="lnk" data-jump="${esc(why)}">${esc(nameOf(why))}</button>, which is hidden.</span></p>`;
    }
    function renderEditor() {
        rememberUI(); // every change of tool or record ends up here
        closeMenu();
        const ed = $('#editor');
        const def = curDef();
        if (S.view.kind === 'single' && S.view.key === 'mapIcons') { renderIconDetail(); return; }
        const rec = curRecord();
        // A folio or a tome takes the whole window
        const studio = !!rec && S.view.kind === 'type' && { folio: renderFolio, tome: bookStudio && bookStudio.render }[S.view.key];
        $('#app').classList.toggle('studio-open', !!studio);
        if (studio) { studio(rec); return; }
        if (!rec && S.view.key === 'tome' && bookStudio && S.data.tome.length) { bookStudio.shelf(S.data.tome); return; }
        if (!rec) {
            const atlas = curWs() === 'atlas';
            ed.innerHTML = isBoard() ? '' : `<div class="empty big"><span class="material-symbols-outlined">${esc(atlas ? 'travel_explore' : def.icon || 'description')}</span>
                <p>${atlas ? 'Pick a place in the tree, or add one.' : `Pick ${esc(lc(def.label || ''))} in the list, or create one.`}</p>
                <button class="btn primary" data-action="new">${atlas ? esc(atlasAdd().label) : `+ New ${esc(lc(def.label || ''))}`}</button>
                <p class="muted small">Ctrl K: find any record · Alt ↑ ↓: previous / next</p></div>`;
            return;
        }
        const allSecs = sectionsOf(def);
        // absent optional blocks: no card, offered in the "+ Add" menu of the section index
        const secs = allSecs.filter(sec => { const o = optionalBlock(sec); return !o || rec[o[0]] != null; });
        const empty = new Set();   // (the cards that have nothing to show for this record)
        const addable = allSecs.filter(sec => { const o = optionalBlock(sec); return o && rec[o[0]] == null; });
        const base = isSingle() ? [] : baseFields(rec);
        const cards = secs.map(sec => {
            const k = `sec:${S.view.key}:${sec.title}`, collapsed = S.collapsed.has(k);
            // A card holding a single object (Tavern, Shop, Temple, Statistics): its fields straight on the card
            const only = optionalBlock(sec) || (sec.fields.length === 1 && sec.fields[0][1].kind === 'object' ? sec.fields[0] : null);
            let body, extra = '';
            if (S.view.key === 'campaign' && sec.fields.length === 1 && sec.fields[0][0] === 'sheets') body = sheetRoster(rec);
            else if (only) {
                const [key, f] = only, v = rec[key];
                if (f.optional) extra = `<button class="btn sm danger" data-action="remove-block" data-key="${esc(key)}">Remove ${esc((f.label || key).toLowerCase())}</button>`;
                const comp = companionsOf(sec);
                body = `${helpHtml(f)}<div class="grid">${fieldsGrid(f.fields, v || {}, [key])}${comp.length ? fieldsGrid(Object.fromEntries(comp), rec, []) : ''}</div>`;
            } else {
                const inner = fieldsGrid(Object.fromEntries(sec.fields), rec, [], sec.first ? base : []);
                if (!inner.trim()) { empty.add(sec); return ''; }
                body = `<div class="grid">${inner}</div>`;
            }
            return `<section class="sec ${collapsed ? 'collapsed' : ''}" id="${secId(sec.title)}">
                <header class="sec-head" data-action="collapse" data-key="${esc(k)}">
                    <h3>${esc(sec.title)}</h3>${extra}<span class="material-symbols-outlined chev">expand_more</span>
                </header>
                <div class="sec-body">${body}</div>
            </section>`;
        }).filter(Boolean);
        // A hero: its sheets (one per campaign) right after Identity
        const idxTitles = secs.filter(s => !empty.has(s)).map(s => ({ title: s.title, role: !!optionalBlock(s) }));
        if (S.view.key === 'hero') {
            const sheets = heroSheetCards(rec);
            cards.splice(1, 0, ...sheets.map(x => x.html));
            idxTitles.splice(1, 0, ...sheets.map(x => ({ title: x.title })));
        }
        const roles = addable.filter(s => s.title !== 'Look');
        const addBtn = addable.length ? `<button class="sec-add" data-action="sec-add" data-menu-left="1" aria-haspopup="menu" title="${esc(addable.map(s => s.title).join(', '))}">
                <span class="material-symbols-outlined">add</span>${roles.length && S.view.key === 'poi' ? 'Role' : 'Add'}</button>` : '';
        const index = idxTitles.length > 1 || addBtn ? `<nav class="sec-index">${idxTitles.map(s =>
            `<a href="#${secId(s.title)}" data-sec="${secId(s.title)}" class="${s.role ? 'role' : ''}">${esc(s.title)}</a>`).join('')}${addBtn}</nav>` : '';
        const board = isBoard();
        ed.innerHTML = `
            <div class="ed-head">
                <div class="ed-top">
                    <div class="ed-title">
                        <h2><span id="ed-title">${esc(isSingle() ? def.label : rec.name || '(no name)')}</span><span class="dot" id="ed-dirty" hidden title="Unsaved changes"></span></h2>
                        ${isSingle() ? '' : `<p class="lead" id="ed-lead">${esc(leadLine(S.view.key, rec))}</p>`}
                    </div>
                    <div class="ed-actions">
                        ${siteButtons(rec)}
                        <button class="btn icon" data-action="toggle-side" title="Previews and links" aria-label="Previews and links" id="side-btn"><span class="material-symbols-outlined">right_panel_open</span></button>
                        ${isSingle() ? '' : `<button class="btn icon" data-action="more" title="Rename id, move, delete…" aria-label="More actions"><span class="material-symbols-outlined">more_horiz</span></button>`}
                        ${board ? `<button class="btn icon" data-action="close-sel" title="Close (Esc)" aria-label="Close the form"><span class="material-symbols-outlined">close</span></button>` : ''}
                    </div>
                </div>
                ${hiddenNote(rec)}
                ${index}
            </div>
            <div class="ed-wrap">
                <div class="form">${cards.join('')}</div>
                <aside class="side" id="side"></aside>
            </div>`;
        fitHead(); new ResizeObserver(fitHead).observe($('.ed-head', ed));   // (the title can wrap as it changes)
        renderSide();
        loadThumbs();
        autosizeAll();
        updateHeader();
        watchSections();
        if (S.refocus) {
            const box = $(`[data-chips][data-path="${CSS.escape(S.refocus)}"]`);
            S.refocus = null;
            if (box) { const i = $('.chip-in', box); i.focus(); showSuggest(i); }
        }
        if (S.scrollTo) {
            const el = document.getElementById(S.scrollTo);
            S.scrollTo = null;
            if (el) { el.scrollIntoView({ block: 'start' }); const f = $('input, select, textarea', el); if (f) f.focus({ preventScroll: true }); }
        }
    }
    // "+ Role / + Add" of the section index: the optional blocks this record doesn't have yet
    function secAddMenu(btn) {
        const rec = curRecord(), def = curDef();
        const add = sectionsOf(def).map(optionalBlock).filter(o => o && rec[o[0]] == null);
        const roles = add.filter(([, f]) => f.section !== 'Look'), page = add.filter(([, f]) => f.section === 'Look');
        const item = ([key, f]) => ({ action: 'obj-add-block', data: { key }, icon: SECTION_ICONS[f.section] || 'add', label: f.label || key });
        openMenu(btn, [
            ...(roles.length ? [{ head: S.view.key === 'poi' ? 'What else this place is' : 'Add' }, ...roles.map(item)] : []),
            ...(page.length ? [...(roles.length ? [null] : []), { head: 'This page' }, ...page.map(item)] : []),
            ...(S.view.key === 'poi' && roles.length ? [{ note: 'A role adds its section here and its tab on the POI page.' }] : []),
        ]);
    }
    function removeBlock(key) {
        const def = curDef(), f = def.fields[key], rec = curRecord();
        const sec = sectionsOf(def).find(s => { const o = optionalBlock(s); return o && o[0] === key; });
        const comp = sec ? companionsOf(sec).filter(([k]) => rec[k] != null) : [];
        const also = comp.length ? ` So does ${comp.map(([k, cf]) => `<b>${esc(cf.label || k)}</b>`).join(', ')}.` : '';
        modal(`<h3>Remove ${esc((f.label || key).toLowerCase())}?</h3><p>Everything set in it on “${esc(rec.name || '')}” goes too.${also} Nothing is written until you save (Reload drops the change).</p>
            <div class="foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn danger" id="rb-ok">Remove</button></div>`);
        $('#rb-ok').addEventListener('click', () => { delete rec[key]; comp.forEach(([k]) => delete rec[k]); closeModal(); edited(true); });
    }
    function updateHeader() {
        const t = $('#ed-title'), rec = curRecord();
        if (rec && folioFrame()) { folioBar(rec); return; }
        if (!t || !rec) return;
        if (S.view.kind === 'single' && S.view.key === 'mapIcons') { const ic = iconList().find(i => i.id === S.sel); if (ic) t.textContent = ic.label || ic.id; }
        else if (!isSingle()) { t.textContent = rec.name || '(no name)'; const l = $('#ed-lead'); if (l) l.textContent = leadLine(S.view.key, rec); }
        const d = $('#ed-dirty');
        if (d) d.hidden = isSingle() ? !isDirtySingle(S.view.key) : !isDirtyRec(S.view.key, rec);
        const b = $('.studio-save'); if (b) b.classList.toggle('primary', !!dirtyFiles().length);
    }
    // The section index follows the scroll: the last section whose top has passed under the header
    let secObserver = null;
    function watchSections() {
        if (secObserver) secObserver.disconnect();
        const ed = $('#editor');
        const links = $$('.sec-index a');
        if (!links.length) { ed.onscroll = null; return; }
        const update = () => {
            const head = $('.ed-head', ed);
            const limit = (head ? head.getBoundingClientRect().bottom : 0) + 48;
            const secs = $$('.sec', ed);
            let cur = secs[0];
            for (const sec of secs) if (sec.getBoundingClientRect().top <= limit) cur = sec;
            if (ed.scrollTop > 0 && ed.scrollTop + ed.clientHeight >= ed.scrollHeight - 4) cur = secs[secs.length - 1];
            links.forEach(a => a.classList.toggle('on', !!cur && a.dataset.sec === cur.id));
        };
        ed.onscroll = update;
        update();
    }
    function autosize(el) {
        if (!el.classList.contains('auto')) return;
        const max = el.classList.contains('md') ? window.innerHeight * 0.7 : window.innerHeight * 0.4;
        el.style.height = 'auto';
        el.style.height = `${Math.min(el.scrollHeight + 2, max)}px`;
    }
    const autosizeAll = () => $$('#editor textarea.auto').forEach(autosize);

    function chips(list) {
        return list.map(r => `<span class="chip ${recCls(r.id)}" data-jump="${esc(r.id)}">${esc(r.name)} <small>${esc(TYPES[S.store.typeOf(r)].label)}</small></span>`).join('');
    }
    // In the strip (.side-light), only the first links show until “more” is clicked
    const linkBox = (title, list, count) => `<div class="box"><h4>${title}${count ? ` <span>${list.length}</span>` : ''}</h4><div class="lk ${list.length > 8 ? 'lk--long' : ''}">${chips(list)}${list.length > 8 ? `<button class="lnk lk-more" data-action="links-more">${list.length - 8} more</button>` : ''}</div></div>`;
    // The previews panel sits beside the form. In a narrow window it is closed at first, and opening it
    // folds the list to make room (below 900 px, and beside a grid, it is a drawer over the form)
    const narrowMq = window.matchMedia('(max-width: 1360px)'), drawerMq = window.matchMedia('(max-width: 900px)');
    const sideMode = () => (S.page !== 'home' && isBoard() ? 'board' : narrowMq.matches ? 'narrow' : 'wide');
    function applySide() {
        const w = $('#editor .ed-wrap'), app = $('#app'), mode = sideMode(), on = S.side[mode];
        const panel = !!w && S.page !== 'home' && !w.classList.contains('no-side') && !w.classList.contains('side-light');
        if (w) w.classList.toggle('side-off', !on);
        const b = $('#side-btn'); if (b) { b.hidden = !panel; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
        const pair = panel && on && mode === 'narrow' && !drawerMq.matches;
        if (app.classList.contains('side-pair') !== pair) app.classList.toggle('side-pair', pair);
    }
    function renderSide() {
        const side = $('#side');
        if (!side) return;
        const rec = curRecord();
        if (!rec) { side.innerHTML = ''; return; }
        const parts = [], light = [];   // light: links and notes only, shown in a strip under the title when there is nothing else
        const errs = isSingle() ? singleIssues(S.issues.errors, S.view.key) : recordErrors(S.view.key, rec.id);
        const warns = isSingle() ? singleIssues(S.issues.warnings, S.view.key) : recordWarnings(S.view.key, rec.id);
        const clean = e => { const t = plainIssue(e).text; return esc(t.charAt(0).toUpperCase() + t.slice(1)); };
        if (errs.length || warns.length) light.push(`<div class="box box--issues"><h4>To fix</h4><ul class="issues">${errs.map(e => `<li>${clean(e)}</li>`).join('')}${warns.map(e => `<li class="w">${clean(e)}</li>`).join('')}</ul></div>`);
        if (isSingle() && S.view.key === 'schedule' && ATH.upcoming) parts.push(schedulePreview(rec));
        if (isSingle() && S.view.key === 'alchemy') parts.push(alchemyPanel());
        if (isSingle() && S.view.key === 'homepage' && ATH.latest) parts.push(homepagePreview(rec));
        if (!isSingle()) {
            const crumbs = S.store.ancestors(rec.id);
            if (crumbs.length) light.push(linkBox('Sits in', crumbs));
            const kids = S.store.children(rec.id);
            if (kids.length) light.push(linkBox('Contains', kids, true));
            const users = S.store.backrefs(rec.id);
            // (a spell's campaigns are shown in "Known by", with the hero)
            if (users.length && !['spell', 'feature', 'hero'].includes(S.view.key)) light.push(linkBox('Used by', users.map(r => S.store.get(r.id)).filter(Boolean), true));
            // (a plain place has only its notice board there)
            if (S.view.key === 'poi' && ATH.market) { const m = marketPreview(rec); (m.length > 1 ? parts : light).push(...m); }
            if (S.view.key === 'settlement' && ATH.market) parts.push(...townPreview(rec));
            if (S.view.key === 'rumour' && ATH.market) parts.unshift(rumourPlaces(rec));
            if (S.view.key === 'notice' && ATH.noticeBoard) parts.unshift(noticePreview(rec));
            if (S.view.key === 'item' && ATH.lootCard) parts.unshift(cardPreview(rec), potionPanel(rec), foundIn(rec));
            if (['solvent', 'principle', 'catalyst', 'vessel'].includes(S.view.key)) parts.unshift(reagentPanel(rec, S.view.key));
            if (S.view.key === 'spell' && ATH.spellCard) parts.unshift(spellPreview(rec), knownBy(rec));
            if (S.view.key === 'feature') light.unshift(givenTo(rec));
            if (S.view.key === 'hero') light.unshift(heroSheets(rec));
            if (S.view.key === 'deity' && ATH.deityCard) parts.unshift(deityPreview(rec), sealStatus(rec));
            if (S.view.key === 'plane') parts.unshift(planePreview(rec), planeSeal(rec));
            if (S.view.key === 'item' && ATH.deityCard) parts.unshift(artifactOf(rec));
            if (ATH.fortuneCard && ATH.divination) parts.unshift(...divinationPreview(rec));
            if (['poi', 'creature', 'plane'].includes(S.view.key) && ATH.look && lookOf(rec).look) parts.unshift(lookPreview(rec));
            if (S.view.key === 'creature' && rec.image) parts.unshift(beastFramePreview(rec));
        }
        const heavy = parts.filter(Boolean);
        // “To fix” first, then the previews, then the links
        const fix = light.filter(x => x.includes('box--issues')), links = light.filter(x => !fix.includes(x));
        const html = [...fix, ...heavy, ...links].join('');
        side.innerHTML = html ? `<div class="side-head"><span>Previews & links</span><button class="btn icon" data-action="toggle-side" title="Close"><span class="material-symbols-outlined">close</span></button></div>${html}` : '';
        const wrapEl = $('.ed-wrap');
        wrapEl.classList.toggle('no-side', !html);
        wrapEl.classList.toggle('side-light', !!html && !heavy.length);
        wrapEl.classList.toggle('links-all', S.linksAll === S.sel);
        applySide();
        if (['item', 'deity', 'creature', 'fortuneCard', 'deck', 'prophecy', 'spread', 'omen', 'plane', 'practice', 'pieceSet', 'castPiece'].includes(S.view.key)) loadThumbs();
        if (S.view.key === 'spell') loadSymbols();
        // The item of a book shows that book
        if (S.view.key === 'item' && ATH.lootCard) ATH.lootCard.drawBooks(side, S.store, { picture: src => `data-thumb="${esc(src)}"`, url: thumbUrl }).then(() => { if ($('.item-book', side)) loadThumbs(side); });
        redrawCovers();
        if ((isSingle() && S.view.key === 'homepage') || (S.view.key === 'poi' && rec && rec.divination)) loadThumbs();
        if (S.view.key === 'poi' || S.view.key === 'creature') applyLookPreview(rec);
        drawGamingTable(rec);
        drawAltar(rec);
        drawUsual(rec);
        drawMenu(rec);
    }

    /* ---------- page look (POIs, creatures): a small mock of the page ---------- */
    // Drawn with the site's styles/looks.css and scripts/core/look.js, so what it shows
    // is what the page gets. Redrawn after each change, like the other previews.
    // A creature's picture as the bestiary's window shows it (same rule as bestiary-scripts.js)
    function beastFramePreview(rec) {
        const at = rec.imageFocus || '50% 30%';
        const zoom = typeof rec.imageZoom === 'number' && rec.imageZoom > 100 ? rec.imageZoom / 100 : 1;
        return `<div class="box"><div class="box-head"><h4>Bestiary window</h4></div>
            <div class="frame-prev"><img data-thumb="${esc(rec.image)}" alt="" style="object-position:${esc(at)};transform-origin:${esc(at)};${zoom > 1 ? `transform:scale(${zoom})` : ''}"></div>
            <p class="hint">The left half of the bestiary’s pop-up, on a computer. On a phone it is a wide band, cut from the same point.</p></div>`;
    }
    // The record's own look (as edited), else the one a place above it passes down
    function lookOf(rec) {
        if (!ATH.look.isEmpty(rec.look)) return { look: rec.look, from: null };
        const r = ATH.look.resolve(S.store, S.store.get(rec.id) || rec);
        return r.from && r.from.id !== rec.id ? r : { look: null, from: null };
    }
    function lookPreview(rec) {
        const type = S.view.key;
        const plain = s => String(s || '').replace(/[#*_>\[\]()`]/g, '').replace(/\s+/g, ' ').trim();
        const lore = plain(rec.body || rec.shortDesc || rec.summary) || 'The lore of the place reads like this, with a keyword now and then.';
        const words = lore.split(' ');
        const text = esc(words.slice(0, 26).join(' ')) + (words.length > 26 ? '…' : '');
        const eyebrow = type === 'poi'
            ? [rec.institution && 'Institution', rec.tavern && 'Tavern & Lodging', rec.pit && 'Fighting Pit', !rec.tavern && rec.gaming && 'Gambling Den', rec.shop && 'Shop', rec.temple && 'Temple'].filter(Boolean).join(' · ') || String(rec.typeLabel || '').trim() || (rec.danger ? 'Danger Zone' : rec.featured ? 'Featured Landmark' : '')
            : type === 'plane' ? (rec.kind === 'demiplane' ? 'Demiplane' : 'Plane of existence')
                : (rec.arcana || 'Specimen');
        const extra = type === 'plane'
            ? `<div class="look-prev__box"><p class="look-prev__eyebrow">${esc(((rec.traits || [])[0] || {}).label || 'Trait')}</p><p class="look-prev__text">${esc(((rec.traits || [])[0] || {}).value || 'A short fact about the plane')}</p></div>`
            : type === 'poi'
                ? `<div class="look-prev__box look-prev__box--card"><p class="look-prev__eyebrow">Today at the Bar</p><h5 class="look-prev__heading">Bill of Fare</h5>
                <div class="look-prev__rule"></div><div class="look-prev__item"><span>Spiced ale</span><i></i><b>4 cp</b></div></div>`
                : `<div class="look-prev__box"><p class="look-prev__eyebrow">Threat Assessment</p>
                ${(rec.stats && rec.stats.length ? rec.stats.slice(0, 2) : [{ label: 'Strength', value: 70 }, { label: 'Cunning', value: 45 }])
                    .map(st => `<div class="look-prev__stat"><span>${esc(st.label)}</span><span>${esc(st.value ?? 0)}</span></div><div class="look-prev__bar"><span style="width:${Math.max(0, Math.min(100, +st.value || 0))}%"></span></div>`).join('')}</div>`;
        return `<div class="box"><div class="box-head"><h4>Look preview</h4></div>
            <div class="look-prev" data-type="${type}" id="look-prev">
                <p class="look-prev__crumbs">${esc(rec.name || 'Name')}</p>
                <div class="look-prev__box"><p class="look-prev__eyebrow">${esc(eyebrow)}</p><h3 class="look-prev__title">${esc(rec.name || 'Name')}</h3>${rec.subtitle || rec.epithet ? `<p class="look-prev__sub">${esc(rec.subtitle || rec.epithet)}</p>` : ''}
                    ${type === 'creature' ? `<div class="look-prev__tags">${(rec.tags && rec.tags.length ? rec.tags.slice(0, 3) : ['Tag', 'Tag']).map(t => `<span class="look-prev__tag">${esc(t)}</span>`).join('')}</div>` : ''}</div>
                <div class="look-prev__box"><p class="look-prev__label">${type === 'poi' ? 'Archive Entry' : type === 'plane' ? 'The plane' : esc(rec.loreTitle || 'Archival Record')}</p><p class="look-prev__text">${text} <b>keyword</b></p></div>
                ${extra}
            </div>
            ${lookOf(rec).from ? `<p class="hint">Taken from <span class="chip" data-jump="${esc(lookOf(rec).from.id)}">${esc(lookOf(rec).from.name)}</span> (“Also for the places inside”). Give this place a look of its own to replace it.</p>`
                : rec.look && rec.look.inherit ? `<p class="hint">Also used by the places inside this one that have no look of their own.</p>` : ''}
            <p class="hint">A sketch of the page: on the site, every box of the page follows the same look${type === 'plane' ? ', and the theme draws its own decoration around it (canopy, shards…)' : ''}.</p></div>`;
    }
    async function applyLookPreview(rec) {
        const el = document.getElementById('look-prev');
        if (!el || !ATH.look) return;
        const look = lookOf(rec).look || {};
        // images come from the linked folder: load them before drawing
        const paths = [look.banner, look.texture === 'image' && look.textureImage].filter(Boolean);
        const urls = new Map(await Promise.all(paths.map(async p => [p, await thumbUrl(p)])));
        if (!el.isConnected) return;
        ATH.look.apply(el, look, S.view.key, { url: p => urls.get(p) || '' });
    }

    /* ---------- folios (DM only): the Sigil Maker itself, as the editor ----------
       A folio opens as sigil-maker.html#folio in a frame that takes the whole width:
       every tool of the Sigil Maker, plus the DM's own words, on the live book
       (admin_tools/folio-studio.js). The frame asks for the record, then sends each
       change back at once; undo, save and the unsaved marks are the dashboard's own.
       The frame is kept while its folio is open. Its bar holds our own buttons too (Folios, Share, More, Save):
       nothing of the dashboard lies over the frame, where each redraw could make the whole of it flash. */
    let folioKnown = '';   // the record as the frame has it
    const folioFrame = () => $('#folio-frame');
    const folioTell = m => folioFrame().contentWindow.postMessage(m, location.protocol === 'file:' ? '*' : location.origin);
    function folioSend(rec) {
        folioTell({ type: 'sigil-folios', list: S.data.folio.filter(r => r !== rec && r.recipe).map(r => ({ id: r.id, name: r.name || r.id })) });
        folioKnown = JSON.stringify(rec); folioTell({ type: 'sigil-edit', folio: JSON.parse(folioKnown) });
    }
    // The name and the unsaved marks in its bar, when they change
    let folioBarNow = '';
    function folioBar(rec) {
        const bar = { type: 'sigil-bar', name: rec.name || '(no name)', dirty: isDirtyRec('folio', rec), unsaved: !!dirtyFiles().length }, is = JSON.stringify(bar);
        if (folioKnown && is !== folioBarNow) { folioBarNow = is; folioTell(bar); }
    }
    function renderFolio(rec) {
        const frame = folioFrame();
        if (!frame || frame.dataset.id !== rec.id) {
            folioKnown = folioBarNow = '';
            $('#editor').innerHTML = `<iframe id="folio-frame" data-id="${esc(rec.id)}" src="../sigil-maker.html#folio" title="Folio editor"></iframe>
                <button class="btn" id="folio-wait" data-action="close-sel">← Folios</button><i id="folio-anchor"></i>`;
        } else if (folioKnown && folioKnown !== JSON.stringify(rec)) folioSend(rec);   // undone, or changed elsewhere
        updateHeader();
    }
    window.addEventListener('message', e => {
        const frame = folioFrame(), m = e.data;
        if (!frame || e.source !== frame.contentWindow || !m) return;
        const rec = (S.data.folio || []).find(r => r.id === frame.dataset.id);
        if (!rec) return;
        if (m.type === 'sigil-ready') { folioSend(rec); folioBar(rec); $('#folio-wait').hidden = true; }
        else if (m.type === 'sigil-change') {
            for (const [k, v] of Object.entries(m.folio)) {
                if (k !== 'name' && !(k in TYPES.folio.fields)) continue;
                if (k !== 'name' && (!v || (Array.isArray(v) && !v.length))) delete rec[k]; else rec[k] = v;
            }
            folioKnown = JSON.stringify(rec);
            edited(false);
        }
        else if (m.type === 'sigil-picture' || m.type === 'sigil-text') { if (folioAnswer) folioAnswer(m); }
        else if (m.type === 'sigil-borrow') { const r = S.data.folio.find(x => x.id === m.id); if (r) folioTell({ type: 'sigil-circle', ring: m.ring, recipe: JSON.parse(JSON.stringify(r.recipe)) }); }
        else if (m.type === 'sigil-save') save();
        else if (m.type === 'sigil-press') {   // a button of its bar; a menu opens under it
            const at = $('#folio-anchor'), act = { back: closeSel, share: () => folioShare(at), more: () => moreMenu(at) }[m.button];
            Object.assign(at.style, { left: `${+m.at.x}px`, top: `${+m.at.y}px`, width: `${+m.at.w}px`, height: `${+m.at.h}px` }); if (act) act();
        }
        else if (m.type === 'sigil-find') { window.focus(); quickOpen(); }
    });
    /* A folio as a handout: the open book, as the editor shows it, becomes a picture in
       images/handouts/, and a handout opens it. The folio remembers which one: doing it again updates it. */
    let folioAnswer = null;    // waiting for the frame: called with what it sends back
    async function folioAsk(type) {
        const m = await new Promise(res => { folioAnswer = res; folioTell({ type }); setTimeout(() => res({}), 20000); });
        folioAnswer = null; return m;
    }
    function folioShare(btn) {
        const rec = curRecord(), h = S.data.handout.some(x => x.id === rec.handout), t = S.data.tome.some(x => x.id === rec.tome);
        openMenu(btn, [{ action: 'folio-handout', icon: 'image', label: h ? 'Update the handout…' : 'Make a handout…' }, { note: 'Its picture, on the Handouts page.' },
            { action: 'folio-library', icon: 'menu_book', label: t ? 'Update the Library copy…' : 'Put a copy in the Library…' }, { note: 'A book or a scroll that players open and read.' }]);
    }
    async function folioHandout() {
        const rec = curRecord(); if (!rec || !folioFrame() || folioAnswer) return;
        toast('Painting the folio…');
        const m = await folioAsk('sigil-picture');
        if (!m.blob) { toast('The picture of the folio could not be made.'); return; }
        if (curRecord() !== rec) return;
        const old = S.data.handout.find(h => h.id === rec.handout), h = old || { name: m.title || rec.name, category: 'Folio', campaign: curCampaign() || '' };
        let pic0 = m.players || m.blob;   // with parts missing in the Puzzle tab, players get that copy unless told otherwise
        const url = URL.createObjectURL(pic0);
        const field = (k, label, v, extra = '') => `<div class="fld w-12"><label for="fh-${k}">${label}</label><input id="fh-${k}" value="${esc(v || '')}" ${extra}></div>`;
        const dlg = modal(`<h3>${old ? 'Update the handout' : 'Make a handout'}</h3>
            <p>${old ? 'Its picture is replaced by the folio as it is now.' : 'Players see the folio on the Handouts page once you save and publish.'} Your DM note is not in the picture.</p>
            ${m.players ? `<div class="fld"><label for="fh-copy">Which copy</label><select id="fh-copy"><option value="players">Players’ copy, with the parts missing</option><option value="blob">The full page, with nothing missing</option></select></div>` : ''}
            <img src="${url}" id="fh-pic" alt="The folio" style="display:block;width:100%;max-height:34vh;object-fit:contain;margin:0 0 12px">
            <div class="grid">
                ${field('name', 'Name', h.name)}
                <div class="fld w-12"><label for="fh-campaign">Campaign</label>${refSelect(['campaign'], h.campaign || '', 'id="fh-campaign"')}</div>
                ${field('category', 'Category', h.category, 'list="fh-cats"')}<datalist id="fh-cats">${[...new Set(S.data.handout.map(x => x.category).filter(Boolean))].sort().map(c => `<option value="${esc(c)}">`).join('')}</datalist>
                ${field('foundAt', 'Where it was found', h.foundAt)}
                <div class="fld w-12"><label for="fh-description">Description</label><textarea id="fh-description" rows="3">${esc(h.description || '')}</textarea></div>
                <label class="chk w-12" for="fh-draft"><input id="fh-draft" type="checkbox" ${h.draft ? 'checked' : ''}><span><b>Draft</b><small>Not shown on the site yet.</small></span></label>
                <p id="fh-err" class="err w-12"></p>
            </div>
            <div class="foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" id="fh-ok">${old ? 'Update' : 'Make the handout'}</button></div>`);
        const copy = $('#fh-copy', dlg); if (copy) copy.addEventListener('change', () => { pic0 = m[copy.value]; $('#fh-pic', dlg).src = URL.createObjectURL(pic0); });
        $('#fh-ok', dlg).addEventListener('click', () => {
            const val = k => $(`#fh-${k}`, dlg).value.trim();
            if (!val('name')) { $('#fh-err', dlg).textContent = 'Give it a name.'; return; }
            let out = old;
            if (!out) {
                const base = slug(val('name')) || 'folio'; let id = base, n = 2;
                while (allIds().has(id)) id = `${base}-${n++}`;
                out = { id, icon: 'auto_stories' };
                S.data.handout.push(out);
            }
            for (const k of ['name', 'campaign', 'category', 'foundAt', 'description']) { if (val(k)) out[k] = val(k); else delete out[k]; }
            if ($('#fh-draft', dlg).checked) out.draft = true; else delete out.draft;
            const ext = pic0.type === 'image/webp' ? 'webp' : 'png', was = out.file, pic = `images/handouts/${out.id}.${ext}`;
            if (!out.thumbnail || out.thumbnail === was) out.thumbnail = pic;   // a card image of your own stays
            out.file = pic;
            S.assets[pic] = pic0; S.thumbs.delete(pic); S.thumbUrls.delete(pic);
            rec.handout = out.id; folioKnown = JSON.stringify(rec);
            closeModal(); edited(true);
            toast(`${old ? 'Handout updated' : 'Handout made'}. Save, then publish, to put it on the site.`);
        });
    }
    /* A folio as a tome of the Library: its words as the text, its circle in it, its look as the tome's. Players can
       read data/tomes.json: the circle goes in without its seed, nor what the Puzzle tab hides. Doing it again
       replaces the text, the circle and the look, and leaves the rest of the tome as it is. */
    const GRIMOIRE_OF = { verdigris: 'fey', oxblood: 'blood', lapis: 'frost', sable: 'gold', tyrian: 'violet', indigo: 'violet', teal: 'frost', slate: 'bone', umber: 'gold', vermilion: 'ember', saffron: 'gold', vellum: 'vellum' };
    async function folioLibrary() {
        const rec = curRecord(); if (!rec || !folioFrame() || folioAnswer) return;
        const m = await folioAsk('sigil-text');
        if (!m.full || curRecord() !== rec) return;
        const old = S.data.tome.find(t => t.id === rec.tome), scroll = old ? old.kind === 'Scroll' : (rec.shape || 'book') !== 'book';
        const dlg = modal(`<h3>${old ? 'Update the Library copy' : 'Put a copy in the Library'}</h3>
            <p>${old ? `The text, the circle and the look of “${esc(old.name)}” are replaced by those of this folio.` : 'Players open and read it once you save and publish.'} Your DM note, the notes in the margins, the stamps and the damage stay here.</p>
            <div class="grid">
                <div class="fld w-12"><label for="fl-name">Name</label><input id="fl-name" value="${esc(old ? old.name : m.full.title || rec.name)}"></div>
                <div class="fld w-12"><label for="fl-author">Author</label><input id="fl-author" value="${esc(old?.author || '')}"></div>
                <div class="fld w-12"><label for="fl-kind">As</label><select id="fl-kind"><option>Book</option><option ${scroll ? 'selected' : ''}>Scroll</option></select></div>
                ${m.players ? '<div class="fld w-12"><label for="fl-copy">Which copy</label><select id="fl-copy"><option value="players">Players’ copy, with the parts missing</option><option value="full">The full circle, with nothing missing</option></select></div>' : ''}
                <label class="chk w-12" for="fl-draft"><input id="fl-draft" type="checkbox" ${!old || old.draft ? 'checked' : ''}><span><b>Draft</b><small>Not shown on the site yet.</small></span></label>
                <p id="fl-err" class="err w-12"></p>
            </div>
            <div class="foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" id="fl-ok">${old ? 'Update' : 'Put it in the Library'}</button></div>`);
        $('#fl-ok', dlg).addEventListener('click', () => {
            const val = k => $(`#fl-${k}`, dlg).value.trim();
            if (!val('name')) { $('#fl-err', dlg).textContent = 'Give it a name.'; return; }
            const words = $('#fl-copy', dlg)?.value === 'players' ? m.players : m.full;
            let t = old;
            if (!t) {
                const base = slug(val('name')) || 'folio'; let id = base, n = 2;
                while (allIds().has(id)) id = `${base}-${n++}`;
                t = { id, name: '', category: 'Arcana' }; S.data.tome.push(t);
            }
            const s = ATH.bookPages.styleOf({ ...rec, kind: 'Folio' }), isScroll = val('kind') === 'Scroll', copy = () => JSON.parse(JSON.stringify(words.circle));
            const look = {
                ...Object.fromEntries(['pageFont', 'pageSize', 'pageCaps', 'pageOrnament'].map(k => [k, s[k]])), pageInitial: rec.pageInitial, coverWear: s.wear === 'none' ? '' : s.wear, coverSigil: copy(),
                ...(isScroll ? { coverDesign: rec.shape === 'long' ? 'hand' : 'open', coverColour: s.dark ? 'purple' : 'bone', coverFont: rec.titleFont, pagePaper: '', pageBorder: '', pageWear: '' }
                    : { coverDesign: 'grimoire', coverColour: GRIMOIRE_OF[rec.coverColour] || 'fey', coverFont: '', pagePaper: s.pagePaper, pageBorder: s.pageBorder, pageWear: s.wear }),
            };
            Object.assign(t, { name: val('name'), author: val('author'), kind: val('kind'), draft: $('#fl-draft', dlg).checked, body: words.body, circles: [{ ...(t.circles || [])[0], name: 'Circle 1', size: isScroll ? 'text' : 'full', caption: words.caption, recipe: copy() }], ...look });
            for (const k of Object.keys(t)) if (t[k] === '' || t[k] === undefined || t[k] === false) delete t[k];
            rec.tome = t.id; folioKnown = JSON.stringify(rec);
            closeModal(); edited(true);
            toast(`${old ? 'Library copy updated' : `“${t.name}” is in the Library`}${t.draft ? ', as a draft' : ''}. Save to keep it.`);
        });
    }
    // A click inside the frame is not seen here: an open menu closes all the same
    window.addEventListener('blur', () => { if (document.activeElement === folioFrame()) closeMenu(); });

    /* ---------- potions (the Apothecary's Crucible, DM side) ----------
       scripts/alchemy-engine.js brews and draws; the reagents are records like any
       others (Solvents, Active principles, Catalysts, Vessels, Reactions). Players
       never see what a potion does on the site: this
       is where the DM reads them, and turns a potion into a card of the Vault.
       (Players meet potions in shops, poi.shop.potions, and at an alchemist's Workbench,
       poi.alchemist: see scripts/market.js.)
       The card keeps only the recipe (item.potion = {seed, recipe, studio, words, backdrop}); its
       bottle is drawn from it wherever the card is shown. `words` holds the texts the
       DM rewrote in the potion maker (ALC.potionTexts gives every text, theirs first). */
    const ALC = window.Alchemy;
    const alcDb = () => (ALC ? ALC.dbFromStore(S.store) : null);
    const POTION_TEXT = ['name', 'type', 'rarity', 'cost', 'weight', 'summary', 'body'];
    // What stands behind the bottle on its card (item.potion.backdrop)
    const POTION_BACKDROPS = [['', 'Plain dark'], ['circle', 'Circle and star'], ['none', 'Transparent']];
    const onBackdrop = (record, backdrop) => (backdrop ? { ...record, backdrop } : record);
    const KIND_WORD = { boon: 'Synergy', bane: 'Adverse reaction', quirk: 'Oddity' };
    const cap = s => String(s).charAt(0).toUpperCase() + String(s).slice(1);

    // The potion of a card: {potion, studio}, {missing: [...]} or null (no potion)
    function potionOf(rec) {
        const r = rec && rec.potion, db = alcDb();
        if (!r || typeof r !== 'object' || !db) return null;
        const potion = ALC.brew(db, r.recipe, typeof r.seed === 'string' && r.seed ? r.seed : undefined, r.words);
        return potion ? { potion, studio: r.studio } : { missing: ALC.resolveRecipe(db, r.recipe).missing };
    }
    const potionArt = (potion, studio, uid, h) => `<span class="potion-art">${ALC.renderSVG(potion, studio, { uid, width: Math.round(h / 1.3), height: h })}</span>`;
    const reactionList = potion => {
        const T = ALC.potionTexts(potion);
        return T.reactions.length
            ? T.reactions.map(r => `<span class="rx rx--${r.kind}"><b>${ALC.rich(r.name)}</b><small>${KIND_WORD[r.kind]}</small><br>${ALC.rich(r.effect || 'No effect written yet.')}</span>`).join('')
            : T.stableName || T.stableText ? `<span class="rx"><b>${ALC.rich(T.stableName)}</b><br>${ALC.rich(T.stableText)}</span>` : '';
    };
    // price = said instead of its value (a shop's price)
    const potionLine = (p, price) => {
        const T = ALC.potionTexts(p);
        return [[T.type, ALC.rarityLabel(T.rarity)].filter(Boolean).join(', '), price || T.value, T.dc && `craft DC ${T.dc}${T.kit ? ` (${T.kit})` : ''}`].filter(Boolean).map(esc).join(' · ');
    };
    const recipeChips = p => chips([p.vessel, p.solvent, p.active, p.catalyst].map(x => S.store.get(x.id)).filter(Boolean));
    // Item cards whose potion uses this reagent or vessel
    const potionCardsUsing = id => S.data.item.filter(i => i.potion && i.potion.recipe && Object.values(i.potion.recipe).includes(id));

    // Side panel of an item: its potion, or the way to give it one
    function potionPanel(rec) {
        if (!ALC) return '';
        const got = potionOf(rec);
        const brewBtn = (label, primary) => `<button class="btn${primary ? ' primary' : ''}" data-action="potion-brew">${label}</button>`;
        const importBtn = `<button class="btn" data-action="potion-import">Import a recipe…</button>`;
        if (!rec.potion) {
            return `<div class="box"><h4>Potion</h4>
                <p class="muted">No potion: the card shows its picture.</p>
                <div class="row wrap">${brewBtn('Brew a potion…', !rec.image && !rec.summary)}${importBtn}</div>
                <p class="hint">Brewing fills the card (name, rarity, cost, description) and draws the bottle in place of a picture. “Import” takes a file saved with <b>Save recipe</b> on the potion maker page.</p></div>`;
        }
        if (!got || got.missing) {
            return `<div class="box"><h4>Potion</h4>
                <p class="warn">${got ? `This potion can’t be drawn: ${esc(got.missing.join(', '))} no longer exist${got.missing.length > 1 ? '' : 's'}.` : 'This potion’s recipe can’t be read.'}</p>
                <div class="row wrap">${brewBtn('Brew another…', true)}<button class="btn" data-action="potion-clear">Remove the potion</button></div></div>`;
        }
        const { potion, studio } = got;
        return `<div class="box"><h4>Potion</h4>
            <div class="potion-sum">${potionArt(potion, studio, 'panel', 100)}
                <div><b>${esc(ALC.potionTexts(potion).title)}</b><p>${potionLine(potion)}</p></div></div>
            <div class="potion-parts">${recipeChips(potion)}</div>
            ${reactionList(potion)}
            <div class="row wrap">${brewBtn('Edit the potion…')}${importBtn}
                <button class="btn" data-action="potion-refill" title="Rewrites name, type, rarity, cost, weight and both descriptions from the potion">Rewrite the card’s text</button>
                <button class="btn" data-action="potion-clear">Remove</button></div>
            <p class="hint">The line above is for you: players read only what the card says. Seed <code>${esc(potion.seed)}</code>.</p></div>`;
    }

    // Side panel of a solvent, active principle, catalyst or vessel: a sample bottle and its cards
    function reagentPanel(rec, type) {
        const db = alcDb();
        if (!db) return '';
        const R = db.reagents, first = list => (list[0] || {}).id;
        const recipe = { vessel: first(db.vessels), solvent: first(R.solvents), active: first(R.actives), catalyst: first(R.catalysts) };
        recipe[{ vessel: 'vessel', solvent: 'solvent', principle: 'active', catalyst: 'catalyst' }[type]] = rec.id;
        const potion = ALC.brew(db, recipe);
        const cards = potionCardsUsing(rec.id);
        return `<div class="box"><h4>In a potion</h4>
            ${potion ? `<div class="potion-sum">${potionArt(potion, {}, 'sample', 100)}
                <div><b>${esc(potion.title)}</b><p>A sample with the first ${type === 'vessel' ? 'reagents' : 'vessel and reagents'} of the lists.<br>${potionLine(potion)}</p></div></div>`
                : '<p class="warn">This record can’t be brewed yet: check its required fields.</p>'}
            <div class="row wrap"><button class="btn" data-action="potion-new" data-part="${type}">Brew a card with it…</button></div>
            ${cards.length ? `<h4 style="margin-top:14px">On the cards <span>${cards.length}</span></h4>${chips(cards.map(c => S.store.get(c.id)).filter(Boolean))}
                <p class="hint">Deleting this record leaves these cards without a bottle.</p>` : ''}</div>`;
    }

    // Side panel of the Alchemy settings: every potion card, and a way to make one
    function alchemyPanel() {
        if (!ALC) return '';
        const cards = S.data.item.filter(i => i.potion);
        return `<div class="box"><h4>Potion cards <span>${cards.length}</span></h4>
            ${cards.length ? chips(cards.map(c => S.store.get(c.id)).filter(Boolean)) : '<p class="muted">None yet.</p>'}
            <div class="row wrap"><button class="btn primary" data-action="potion-new">Brew a new potion card…</button></div>
            <p class="hint">Players meet potions in shops (bottle, name, price) and at an alchemist’s Workbench (craft DC, tool, price and a brew mark). Effects show only here, on the potion maker and on the cards you make.</p></div>
            <div class="box"><h4>Potion maker</h4>
            <p class="muted">The full page: seeds, recipes, the bottle’s look, effects, values and DCs, and a shelf kept in this browser.</p>
            <div class="row wrap"><a class="btn" href="potion-maker.html" target="_blank" rel="noopener">Open the potion maker</a></div>
            <p class="hint">It reads the site’s files, so open it through the live server (like the other pages), not from disk. Players reach a version without effects, rarity, values, DCs or brew marks from The Scribe’s Guild in the site’s footer.</p></div>`;
    }

    // The brewer: the potion maker itself in a frame (potion-maker.html#card), with its
    // recipe, bottle and words. It sends the potion back at each change; the card only
    // gets it with the dialog's button. rec = the item to give the potion to, or null to
    // make a new card; preset = {part, id} starts from one reagent or vessel.
    let brewing = null;    // the open dialog: {frame, start (what it opens with), record (the potion now), ok}
    function potionBrewer(rec, preset) {
        const db = alcDb();
        if (!db || !db.vessels.length || !db.reagents.solvents.length || !db.reagents.actives.length || !db.reagents.catalysts.length) {
            alertBox('Nothing to brew with', '<p>A potion needs at least one vessel, one solvent, one active principle and one catalyst (Tables › Alchemy).</p>'); return;
        }
        const had = rec ? potionOf(rec) : null;
        let record;
        if (had && had.potion) record = ALC.potionRecord(had.potion, had.studio);
        else if (preset && preset.recipe && ALC.brew(db, preset.recipe)) record = { recipe: { ...preset.recipe }, seed: preset.seed || '' };
        else {
            const seed = Math.random().toString(36).slice(2, 8).toUpperCase();
            record = { recipe: ALC.recipeFromSeed(db, seed), seed };
            if (preset && preset.id) record = { recipe: { ...record.recipe, [preset.part]: preset.id }, seed: '' };
        }
        // A card whose text still is the potion's own follows it; one written by hand is left alone
        const old = had && had.potion && ALC.cardFields(had.potion, had.studio);
        const follows = !old || POTION_TEXT.every(k => (rec[k] || '') === old[k]);
        const dlg = modal(`<h3>${rec ? 'The potion of this card' : 'Brew a new potion card'}</h3>
            <iframe class="pb-frame" src="potion-maker.html#card" title="Potion maker"></iframe>
            <div class="foot">
                <span class="pb-foot-left">
                    ${rec ? `<label title="Name, type, rarity, cost, weight and both descriptions"><input type="checkbox" id="pb-text"${follows ? ' checked' : ''}> ${follows ? 'Write the card’s text from this potion' : 'Replace the card’s text, which you edited, with this potion’s'}</label>`
                : `<label for="pb-found">Found in</label><select id="pb-found"><option value="">Nowhere yet</option>${foundOptions('', newestSessionOption())}</select>`}
                    <span><label for="pb-backdrop">Background on the card</label><select id="pb-backdrop">${POTION_BACKDROPS.map(([id, label]) => `<option value="${id}"${id === ((rec && rec.potion && rec.potion.backdrop) || '') ? ' selected' : ''}>${label}</option>`).join('')}</select></span>
                </span>
                <button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" id="pb-ok" disabled>${rec ? 'Use this potion' : 'Create the card'}</button>
            </div>`, 'xwide potion');
        const q = sel => $(sel, dlg);
        brewing = {
            frame: q('.pb-frame'), record: null, ok: q('#pb-ok'),
            start: { type: 'potion-edit', db, stocks: ATH.market ? ATH.market.allBenches(S.store) : [], mark: (preset && preset.mark) || '',
                record: { title: '', studio: {}, words: {}, ...record, seed: record.seed || ALC.recipeSeed(record.recipe) } },
        };
        q('#pb-ok').addEventListener('click', () => {
            const r = brewing.record, potion = ALC.brew(db, r.recipe, r.seed, r.words);
            const record = onBackdrop(ALC.potionRecord(potion, r.studio), q('#pb-backdrop').value), fields = ALC.cardFields(potion, r.studio);
            if (rec) {
                rec.potion = record;
                if (q('#pb-text').checked) Object.assign(rec, fields);
                closeModal(); edited(true); toast('Potion set — not saved yet');
                return;
            }
            // A new card: id from the potion's name, numbered if that id is taken
            const ids = allIds(), base = slug(fields.name) || 'potion';
            let id = base;
            for (let n = 2; ids.has(id); n++) id = `${base}-${n}`;
            S.data.item.push({ id, ...fields, potion: record });
            const found = q('#pb-found').value;
            if (found) addFoundIn(id, found);
            closeModal(); rebuild();
            S.search = ''; $('#search').value = '';
            select({ kind: 'type', key: 'item' }, id);
            refreshChrome(); toast(`“${fields.name}” created — not saved yet`);
        });
    }
    window.addEventListener('message', e => {
        if (!brewing || !brewing.frame.isConnected || e.source !== brewing.frame.contentWindow || !e.data) return;
        if (e.data.type === 'potion-ready') e.source.postMessage(brewing.start, location.protocol === 'file:' ? '*' : location.origin);
        else if (e.data.type === 'potion-change') { brewing.record = e.data.record; brewing.ok.disabled = false; }
    });

    // A file saved with “Save recipe” on the potion maker page (or the first potion of a shelf export)
    function potionImport(rec) {
        const input = document.createElement('input');
        input.type = 'file'; input.accept = '.json,application/json';
        input.onchange = async () => {
            const file = input.files[0]; if (!file) return;
            let o;
            try { o = JSON.parse(await file.text()); } catch (e) { toast('That file is not JSON.'); return; }
            if (o && Array.isArray(o.specimens)) o = o.specimens[0];
            const db = alcDb();
            if (!o || typeof o.recipe !== 'object' || !o.recipe) { toast('That file is not a potion recipe.'); return; }
            const potion = ALC.brew(db, o.recipe, typeof o.seed === 'string' && o.seed ? o.seed : undefined, o.words);
            if (!potion) { alertBox('That potion can’t be brewed here', `<p>Missing: ${esc(ALC.resolveRecipe(db, o.recipe).missing.join(', '))}.</p>`); return; }
            const fresh = !rec.potion && !rec.summary && !rec.body;
            // (a file's title that is not the generated one was given by hand)
            if (typeof o.title === 'string' && o.title.trim() && o.title.trim() !== potion.title) potion.words = { ...potion.words, title: o.title.trim().slice(0, 120) };
            rec.potion = onBackdrop(ALC.potionRecord(potion, o.studio), rec.potion && rec.potion.backdrop);
            if (fresh) Object.assign(rec, ALC.cardFields(potion, o.studio));
            edited(true); toast(fresh ? 'Potion imported and card written — not saved yet' : 'Potion imported (the card’s text is unchanged) — not saved yet');
        };
        input.click();
    }
    function potionRefill(rec) {
        const got = potionOf(rec);
        if (!got || !got.potion) return;
        if (POTION_TEXT.some(k => rec[k]) && !confirm('Rewrite the card’s name, type, rarity, cost, weight and descriptions from the potion?')) return;
        Object.assign(rec, ALC.cardFields(got.potion, got.studio));
        edited(true); toast('Card rewritten — not saved yet');
    }

    /* ---------- upcoming sessions (homepage): preview and tools ---------- */
    const STATUS_COLOURS = { next: 'var(--gold)', scheduled: '#4ade80', tbd: '#c084fc', postponed: '#fbbf24', cancelled: '#f87171' };
    function schedulePreview(rec) {
        const list = ATH.upcoming.resolve(rec.sessions || [], { campaigns: S.data.campaign });
        const past = list.filter(s => s.past).length;
        const rows = list.map(s => `
            <li class="${s.past ? 'past' : ''}">
                <span class="up-label" style="color:${s.past ? 'var(--ink-faint)' : STATUS_COLOURS[s.variant]}">${s.past ? 'Hidden: date passed' : esc(s.label)}${s.countdown ? ` · ${esc(s.countdown)}` : ''}</span>
                <b>${esc(s.title)}</b>${s.number !== null ? ` · Session ${s.number}` : ''}<br>
                <span class="muted">${esc(s.dateText)}${s.timeText ? ` · ${esc(s.timeText)}` : ''}${s.where ? ` · ${esc(s.where)}` : ''}</span>
                ${s.notice ? `<br><i class="muted">${esc(s.notice)}</i>` : ''}
            </li>`).join('');
        return `<div class="box"><h4>On the homepage</h4>
            ${list.length ? `<ol class="up-list">${rows}</ol>` : '<p class="muted">No session planned: the homepage says the calendar is empty.</p>'}
            <div class="row wrap">
                <button class="btn" data-action="schedule-add">+ Add a session</button>
                ${list.length > 1 ? '<button class="btn" data-action="schedule-sort">Sort by date</button>' : ''}
                ${past ? `<button class="btn" data-action="schedule-prune">Remove past (${past})</button>` : ''}
            </div>
            <p class="hint">The first confirmed card still to come is “Up Next”, with a countdown; a session not confirmed, or with no date, is “TBD”. Confirmed sessions get an “Add to calendar” button.</p></div>`;
    }
    /* ---------- the homepage's New in the archive (Site › Homepage) ---------- */
    const FEATURABLE = () => ((SINGLES.homepage && SINGLES.homepage.fields.updates.fields.record.to) || []);
    const localToday = () => (ATH.upcoming && ATH.upcoming.todayISO ? ATH.upcoming.todayISO() : new Date().toISOString().slice(0, 10));
    const homeUpdates = () => { const h = S.singles.homepage = S.singles.homepage || {}; return (h.updates = Array.isArray(h.updates) ? h.updates : []); };
    function homepagePreview(rec) {
        const today = localToday();
        const cards = (rec.updates || []).map((c, i) => {
            const r = c && c.record ? S.store.get(c.record) : null;
            const one = c ? ATH.latest.resolve(S.store, { updates: [c] }, today)[0] : null;
            const why = !c ? '' : c.record && !r ? 'links to nothing: left out' : r && isHiddenId(r.id) ? 'hidden from players: left out' : !one ? 'no title: left out' : !one.href ? 'no link' : '';
            return `<li class="hp-card ${why && why.endsWith('left out') ? 'off' : ''}">
                <span class="hp-img"><img data-thumb="${esc(one ? one.image : '')}" alt=""></span>
                <span class="hp-tx"><b>${esc((one && one.title) || c.title || (r && r.name) || '(no title)')}</b>
                    <small>${esc((one && one.caption) || '')}</small>
                    ${why ? `<small class="hp-why">${esc(why)}</small>` : `<small class="muted">${esc(one.href)}</small>`}</span>
                <span class="hp-n">${i + 1}</span></li>`;
        }).join('');
        return `<div class="box"><h4>On the homepage</h4>
            ${cards ? `<ol class="hp-list">${cards}</ol>` : '<p class="muted">No card: the New in the archive section is not shown.</p>'}
            <p class="hint">Four cards fill a row on a computer. To put a record here from its own form: <b>⋯ › Show in New in the archive</b> (it goes first, dated today).</p></div>`;
    }
    function featureRecord(id, on) {
        const list = homeUpdates();
        if (on) list.unshift({ record: id, added: localToday() });
        else S.singles.homepage.updates = list.filter(c => !(c && c.record === id));
        edited(true);
        toast(on ? `“${nameOf(id)}” is the first card of New in the archive` : `“${nameOf(id)}” is out of New in the archive`);
    }
    function scheduleAdd() {
        const rec = S.singles.schedule = S.singles.schedule || {};
        const entries = rec.sessions = Array.isArray(rec.sessions) ? rec.sessions : [];
        const lastCampaign = (entries[entries.length - 1] || {}).campaign || S.store.settings.currentCampaign || '';
        const dlg = modal(`<h3>Add an upcoming session</h3>
            <div class="grid">
                <div class="fld w-12"><label for="up-campaign">Campaign</label>${refSelect(['campaign'], lastCampaign, 'id="up-campaign"')}</div>
                <div class="fld w-4"><label for="up-number">Session number</label><input type="number" id="up-number"></div>
                <div class="fld w-4"><label for="up-date">Date</label><input type="date" id="up-date"></div>
                <div class="fld w-4"><label for="up-time">Time</label><input type="time" id="up-time"></div>
                <div class="chk-row"><label class="chk" for="up-tbd"><input type="checkbox" id="up-tbd"><span><b>Not confirmed yet (TBD)</b></span></label></div>
                <p class="help w-12">Prefilled from the campaign's latest session and its last planned dates. Edit anything afterwards.</p>
            </div>
            <div class="foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" id="up-ok">Add</button></div>`);
        const fill = () => {
            const g = ATH.upcoming.suggest(entries, $('#up-campaign', dlg).value, S.data.session);
            $('#up-number', dlg).value = g.number ?? '';
            $('#up-date', dlg).value = g.date || '';
            $('#up-time', dlg).value = g.time || '';
        };
        $('#up-campaign', dlg).addEventListener('change', fill);
        fill();
        $('#up-ok', dlg).addEventListener('click', () => {
            const num = $('#up-number', dlg).value;
            const entry = {
                campaign: $('#up-campaign', dlg).value || undefined,
                number: num === '' ? undefined : Number(num),
                date: $('#up-date', dlg).value || undefined,
                time: $('#up-time', dlg).value || undefined,
                status: $('#up-tbd', dlg).checked ? 'tentative' : undefined,
            };
            Object.keys(entry).forEach(k => entry[k] === undefined && delete entry[k]);
            entries.push(entry);
            closeModal();
            edited(true);
            toast('Added — not saved yet');
        });
    }
    function scheduleSort() {
        const arr = (S.singles.schedule || {}).sessions || [];
        // Dated sessions first, by date then time; undated ones keep their order at the end
        const key = e => (ATH.upcoming.parseDate(e.date) ? `0${e.date}T${e.time || '99:99'}` : '1');
        const sorted = arr.map((e, i) => [e, i]).sort((a, b) => key(a[0]).localeCompare(key(b[0])) || a[1] - b[1]).map(([e]) => e);
        if (sorted.every((e, i) => e === arr[i])) { toast('Already in date order'); return; }
        arr.splice(0, arr.length, ...sorted);
        S.cards.clear();
        edited(true);
    }
    function schedulePrune() {
        const rec = S.singles.schedule || {};
        const list = ATH.upcoming.resolve(rec.sessions || [], { campaigns: S.data.campaign });
        const n = list.filter(s => s.past).length;
        rec.sessions = (rec.sessions || []).filter((e, i) => !list[i].past);
        S.cards.clear();
        edited(true);
        toast(`Removed ${n} past session${n === 1 ? '' : 's'} — not saved yet`);
    }

    /* ---------- item cards: preview and where the party found them ---------- */
    function cardPreview(rec) {
        const item = S.store.get(rec.id) || rec;
        const sheet = S.cardSide === 'sheet';
        const card = sheet
            ? ATH.lootCard.sheet(item, S.store, { autolink: false })
            : ATH.lootCard.front(item, { tag: 'div', picture: src => `data-thumb="${esc(src)}"`, store: S.store, uid: 'preview' });
        return `<div class="box card-prev">
            <div class="box-head"><h4>Card preview</h4>
                <span class="seg"><button data-action="card-side" data-side="front" class="${sheet ? '' : 'on'}">Front</button><button data-action="card-side" data-side="sheet" class="${sheet ? 'on' : ''}">Opened</button></span></div>
            <div class="card-prev__stage">${card}</div></div>`;
    }

    /* ---------- deity cards: preview, seal, artifact ---------- */
    // The god's card as the Pantheon shows it (an Elder god also as its sealed slot)
    function deityPreview(rec) {
        const d = S.store.get(rec.id) || rec;
        const elder = ATH.deityCard.tierOf(d) === 'elder';
        const sealedSide = elder && S.cardSide === 'sealed';
        const card = sealedSide
            ? ATH.deityCard.sealed()
            : ATH.deityCard.card(d, { tag: 'div', picture: src => `data-thumb="${esc(src)}"` });
        const btn = (key, label) => `<button data-action="card-side" data-side="${key}" class="${(key === 'sealed') === sealedSide ? 'on' : ''}">${label}</button>`;
        const tier = (S.store.enumOptions('deityTier').find(t => t.id === ATH.deityCard.tierOf(d)) || {}).label || '';
        return `<div class="box card-prev">
            <div class="box-head"><h4>Card preview</h4>
                ${elder ? `<span class="seg">${btn('front', 'Revealed')}${btn('sealed', 'Sealed')}</span>` : ''}</div>
            <div class="card-prev__stage card-prev__stage--deity">${card}</div>
            <p class="deity-prev__tier">${esc(tier)}${d.tier ? '' : ' (no tier set)'}</p></div>`;
    }
    // Elder gods: where the party knows of it (revealedIn), campaign by campaign
    function sealStatus(rec) {
        const d = S.store.get(rec.id) || rec;
        if (ATH.deityCard.tierOf(d) !== 'elder') return '';
        const camps = S.store.all('campaign');
        if (!camps.length) return '';
        const lines = camps.map(c => {
            const open = S.store.revealed(d, c.id);
            return `<li class="${open ? 'is-open' : ''}"><span>${open ? '✓ Revealed' : 'Sealed'}</span> ${esc(c.name)}</li>`;
        }).join('');
        return `<div class="box seal-status"><h4>Seal</h4><ul>${lines}</ul>
            <p class="hint">Sealed: a nameless slot in the Pantheon, no page, no keyword link, hidden from its temples. Add the campaigns to “Revealed in” to reveal it.</p></div>`;
    }
    // A plane: its medallion as the orrery draws it (planes.html), large and small, and where
    // it sits. The symbol's size and place (iconScale, iconX, iconY) follow the sliders.
    function planePreview(rec) {
        const p = rec;      // the record being edited, so the preview follows the form
        const raw = String(p.colour || '').trim();
        const c = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%deg]+\))$/i.test(raw) ? raw : '#e9c176';
        const num = (v, d) => (v === undefined || v === null || v === '' || !isFinite(Number(v)) ? d : Number(v));
        const k = Math.min(1.6, Math.max(0.4, num(p.iconScale, 100) / 100));
        const dx = Math.min(30, Math.max(-30, num(p.iconX, 0))), dy = Math.min(30, Math.max(-30, num(p.iconY, 0)));
        function medal(px) {
            const size = Math.round(px * 0.56 * k);
            const st = `${p.glow ? `;filter:drop-shadow(0 0 ${Math.max(3, Math.round(px / 12))}px ${c})` : ''}${dx || dy ? `;translate:${px * dx / 100}px ${px * dy / 100}px` : ''}`;
            const icon = p.iconImage
                ? (/\.svg(\?|#|$)/i.test(p.iconImage)
                    ? `<span class="plane-prev__mask" data-mask="${esc(p.iconImage)}" style="width:${size}px;height:${size}px;background-color:${c}${st}"></span>`
                    : `<img class="plane-prev__img" data-thumb="${esc(p.iconImage)}" alt="" style="width:${size}px;height:${size}px${st}">`)
                : `<span class="material-symbols-outlined plane-prev__ic" style="font-size:${size}px;color:${c}${st}">${esc(p.icon || 'radio_button_unchecked')}</span>`;
            const ring = `0 0 0 3px #050409,0 0 0 4px color-mix(in srgb,${c} 35%,transparent)`;
            return `<span class="plane-prev__medal" data-px="${px}" style="width:${px}px;height:${px}px;border-color:${c};background:radial-gradient(circle,color-mix(in srgb,${c} 20%,transparent) 0%,#0a0910 72%);box-shadow:${ring}${p.glow ? `,0 0 18px color-mix(in srgb,${c} 60%,transparent)` : ''}">${icon}</span>`;
        }
        const kind = (S.store.enumOptions('planeKind').find(o => o.id === p.kind) || {}).label || 'No kind set';
        return `<div class="box plane-prev"><h4>On the orrery</h4>
            <div class="plane-prev__stage"><span class="plane-prev__big">${medal(132)}<span class="plane-prev__guide" aria-hidden="true"></span></span>${medal(44)}</div>
            <p class="hint">${esc(kind)}${p.kind === 'circle' ? ` · circle ${esc(p.circle || '?')}${p.angle !== undefined && p.angle !== '' ? `, at ${esc(p.angle)}°` : ''}` : ''}</p>
            <p class="hint">Size and place of the symbol: Look › Symbol size, left ↔ right, up ↕ down. The faint cross marks the centre.</p></div>`;
    }
    // While a symbol slider moves: resize and move the symbol in the preview at once
    // (the side panel itself is redrawn only once the edits pause)
    function nudgePlanePreview(rec) {
        const num = (v, d) => (v === undefined || v === null || v === '' || !isFinite(Number(v)) ? d : Number(v));
        const k = Math.min(1.6, Math.max(0.4, num(rec.iconScale, 100) / 100));
        const dx = Math.min(30, Math.max(-30, num(rec.iconX, 0))), dy = Math.min(30, Math.max(-30, num(rec.iconY, 0)));
        $$('.plane-prev__medal[data-px]').forEach(m => {
            const px = Number(m.dataset.px), size = Math.round(px * 0.56 * k), ic = m.firstElementChild;
            if (!ic) return;
            if (ic.classList.contains('plane-prev__ic')) ic.style.fontSize = `${size}px`;
            else { ic.style.width = `${size}px`; ic.style.height = `${size}px`; }
            ic.style.translate = dx || dy ? `${px * dx / 100}px ${px * dy / 100}px` : '';
        });
    }

    // A sealed plane: where it is learned, campaign by campaign
    function planeSeal(rec) {
        const p = S.store.get(rec.id) || rec;
        if (!p.sealed) return '';
        const camps = S.store.all('campaign');
        if (!camps.length) return '';
        const lines = camps.map(c => {
            const open = S.store.revealed(p, c.id);
            return `<li class="${open ? 'is-open' : ''}"><span>${open ? '✓ Learned' : 'Sealed'}</span> ${esc(c.name)}</li>`;
        }).join('');
        return `<div class="box seal-status"><h4>Seal</h4><ul>${lines}</ul>
            <p class="hint">Sealed: a locked medallion with no name on a circle or beyond them, a sealed card among the demiplanes, not drawn at all elsewhere. Add the campaigns to “Learned in” to reveal it.</p></div>`;
    }
    // An item that is a god's artifact: a legend on the god's page until a party finds it
    function artifactOf(rec) {
        const gods = S.store.backrefs(rec.id, 'deity', 'artifact');
        if (!gods.length) return '';
        const found = S.store.backrefs(rec.id).some(r => S.store.typeOf(r) !== 'deity');
        return `<div class="box"><h4>Legendary artifact</h4>${chips(gods)}
            <p class="hint">${found
                ? 'Found by a party: its card is in the Vault (and the god’s page still tells the legend).'
                : 'Not found yet: only the god’s page shows it, as a legend. Add it to a session’s loot when the party finds it.'}</p></div>`;
    }

    /* ---------- spell cards: preview and who knows them ---------- */
    function spellPreview(rec) {
        const spell = S.store.get(rec.id) || rec;
        const side = S.cardSide;   // 'front' (the card), 'sheet' (opened) or 'back'
        const open = side === 'sheet';
        // Images (symbols, the back's art): data-symbol, turned into a --symbol
        // style by loadSymbols() (read through the linked folder, like thumbnails)
        const card = ATH.spellCard.card(spell, S.store, {
            open, faceDown: side === 'back', autolink: false,
            symbol: path => `data-symbol="${esc(path)}"`,
        });
        const btn = (key, label) => `<button data-action="card-side" data-side="${key}" class="${side === key || (key === 'front' && !['back', 'sheet'].includes(side)) ? 'on' : ''}">${label}</button>`;
        return `<div class="box card-prev">
            <div class="box-head"><h4>Card preview</h4>
                <span class="seg">${btn('front', 'Card')}${btn('back', 'Back')}${btn('sheet', 'Opened')}</span></div>
            <div class="card-prev__stage">${card}</div></div>`;
    }
    function loadSymbols() {
        document.querySelectorAll('[data-symbol]').forEach(async el => {
            const url = await thumbUrl(el.dataset.symbol);
            if (url) el.style.setProperty('--symbol', `url("${url}")`);
        });
    }
    // Who knows a spell: one line per hero and campaign (campaign.sheets)
    function knownBy(rec) {
        const lines = S.store.all('campaign').flatMap(c => (c.sheets || [])
            .filter(b => b && b.hero && (b.spells || []).includes(rec.id))
            .map(b => `<div><span class="chip" data-jump="${esc(b.hero)}">${esc(nameOf(b.hero))}</span> <small class="muted">in</small> <span class="chip" data-jump="${esc(c.id)}">${esc(c.name)}</span></div>`));
        return `<div class="box"><h4>Known by</h4>
            ${lines.length ? `<div class="stack">${lines.join('')}</div>` : '<p class="warn">No hero knows it yet: no player sees this card.</p>'}
            <p class="hint">Add it to a hero in a campaign's Hero sheets.</p></div>`;
    }
    // Who has a feature: one line per hero and campaign (campaign.sheets[].features)
    function givenTo(rec) {
        const lines = S.store.all('campaign').flatMap(c => (c.sheets || [])
            .filter(b => b && b.hero && (b.features || []).some(f => f && f.feature === rec.id))
            .map(b => `<div><span class="chip" data-jump="${esc(b.hero)}">${esc(nameOf(b.hero))}</span> <small class="muted">in</small> <span class="chip" data-jump="${esc(c.id)}">${esc(c.name)}</span></div>`));
        return `<div class="box"><h4>Given to</h4>
            ${lines.length ? `<div class="stack">${lines.join('')}</div>` : '<p class="warn">No hero has it yet: no player sees it.</p>'}
            <p class="hint">Add it to a hero in a campaign's Hero sheets (Features &amp; feats).</p></div>`;
    }
    // A hero's sheets: one per campaign they play in (campaign.sheets), where level, statistics,
    // spells, features and pack are written
    function heroSheets(rec) {
        const camps = S.store.all('campaign').filter(c => (c.party || []).includes(rec.id));
        const lines = camps.map(c => {
            const sh = (c.sheets || []).find(b => b && b.hero === rec.id);
            const what = sh ? [sh.level ? `level ${sh.level}` : '', (sh.spells || []).length ? `${sh.spells.length} spells` : '', (sh.features || []).length ? `${sh.features.length} features` : '', (sh.inventory || []).length ? `${sh.inventory.length} carried` : ''].filter(Boolean).join(' · ') || 'empty' : 'no sheet yet';
            return `<div><span class="chip" data-jump="${esc(c.id)}">${esc(c.name)}</span> <small class="muted">${esc(what)}</small></div>`;
        });
        return `<div class="box"><h4>Hero sheets</h4>
            ${lines.length ? `<div class="stack">${lines.join('')}</div>` : '<p class="warn">In no party yet: add the hero to a campaign’s Party.</p>'}
            <p class="hint">Level, statistics, spells, features and what the hero carries depend on the campaign: each campaign has its Sheet card in this form.</p></div>`;
    }

    /* ---------- hero sheets, edited on the hero ----------
       A hero's sheet lives in each campaign (campaign.sheets), but it is edited
       here, on the hero's own form: one card per campaign, laid out like a
       character sheet. Its fields write to the campaign through "@<campaign>"
       paths (getAt / setAt). The campaign's own form only lists the sheets. */
    const ABIL = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
    const signedN = n => (n == null || Number.isNaN(n) ? '—' : n >= 0 ? `+${n}` : `−${Math.abs(n)}`);
    const modOf = v => (typeof v === 'number' ? Math.floor((v - 10) / 2) : null);
    const sheetSecTitle = c => `Sheet · ${c.name || c.id}`;
    // The campaigns a hero has a sheet in, or is in the party of: the campaign picked at the top first
    function heroCampaigns(hero) {
        const list = (S.data.campaign || []).filter(c => (c.party || []).includes(hero.id) || (c.sheets || []).some(b => b && b.hero === hero.id));
        const cur = curCampaign();
        return list.sort((a, b) => (b.id === cur) - (a.id === cur));
    }
    function sheetCalc(sh) {
        const st = (sh && sh.stats) || {}, lvl = typeof (sh || {}).level === 'number' ? sh.level : null;
        const prof = lvl ? Math.ceil(lvl / 4) + 1 : null;
        const cm = sh && sh.spellAbility ? modOf(st[sh.spellAbility]) : null;
        return {
            prof, mods: Object.fromEntries(ABIL.map(k => [k, modOf(st[k])])),
            init: typeof st.initiative === 'number' ? st.initiative : modOf(st.dex),
            dc: prof != null && cm != null ? 8 + prof + cm : null, atk: prof != null && cm != null ? prof + cm : null,
        };
    }
    // The worked-out numbers follow the typing
    function refreshSheetCalc(box) {
        const sh = getAt(null, JSON.parse(box.dataset.sheet));
        if (!sh) return;
        const k = sheetCalc(sh);
        ABIL.forEach(a => { const el = $(`[data-calc="${a}"]`, box); if (el) el.textContent = signedN(k.mods[a]); });
        const set = (n, v) => { const el = $(`[data-calc="${n}"]`, box); if (el) el.textContent = v; };
        set('prof', signedN(k.prof)); set('dc', k.dc ?? '—'); set('atk', signedN(k.atk));
        const ini = $('[data-calc-ph="init"]', box); if (ini) ini.placeholder = signedN(modOf(((sh.stats) || {}).dex));
    }
    // A search box that adds a line to a list of objects: {[wrap]: picked id}, or {[free]: typed text},
    // or a new record of type `create`, written now and linked (see suggestions / addChip)
    const adderHtml = (path, to, { wrap, free, create, placeholder }) => `<div class="chips adder" data-chips data-path="${pathAttr(path)}" data-to="${esc(JSON.stringify(to))}" data-wrap="${esc(wrap)}"
            ${free ? `data-free="${esc(free)}"` : ''} ${create ? `data-create="${esc(create)}"` : ''}>
            <span class="material-symbols-outlined adder-i">add</span><input class="chip-in" data-chip-in autocomplete="off" placeholder="${esc(placeholder)}">
            <div class="suggest" hidden></div></div>`;
    const rowActs = (path, i, n) => `<span class="acts">
            <button class="btn icon" data-action="move" data-dir="-1" data-path="${pathAttr([...path, i])}" title="Move up" ${i === 0 ? 'disabled' : ''}><span class="material-symbols-outlined">arrow_upward</span></button>
            <button class="btn icon" data-action="move" data-dir="1" data-path="${pathAttr([...path, i])}" title="Move down" ${i === n - 1 ? 'disabled' : ''}><span class="material-symbols-outlined">arrow_downward</span></button>
            <button class="btn icon" data-action="remove" data-path="${pathAttr([...path, i])}" title="Remove"><span class="material-symbols-outlined">close</span></button></span>`;
    function sheetBody(hero, c, idx) {
        const sh = c.sheets[idx] || {}, P = [`@${c.id}`, 'sheets', idx];
        const SF = TYPES.campaign.fields.sheets.fields, st = sh.stats || {}, k = sheetCalc(sh);
        const num = (key, label, opts = {}) => {
            const path = [...P, 'stats', key];
            return `<div class="hs-box ${opts.cls || ''}"><label for="${fid(path)}">${label}</label>
                <input id="${fid(path)}" type="number" data-path="${pathAttr(path)}" data-kind="number" value="${st[key] ?? ''}" ${opts.ph != null ? `placeholder="${esc(opts.ph)}" data-calc-ph="${key === 'initiative' ? 'init' : ''}"` : ''} ${opts.title ? `title="${esc(opts.title)}"` : ''}>
                ${opts.calc ? `<small data-calc="${key}">${signedN(k.mods[key])}</small>` : ''}</div>`;
        };
        const lvlPath = [...P, 'level'], clsPath = [...P, 'classLine'], abPath = [...P, 'spellAbility'];
        const feats = Array.isArray(sh.features) ? sh.features : [], FP = [...P, 'features'];
        const inv = Array.isArray(sh.inventory) ? sh.inventory : [], IP = [...P, 'inventory'];
        const featRows = feats.map((x, i) => {
            const fr = x && x.feature ? S.store.get(x.feature) : null;
            const name = fr ? `<a href="#" data-jump="${esc(fr.id)}" title="Open the feature">${esc(fr.name)}</a>` : `<span class="warn">⚠ ${esc((x && x.feature) || 'no feature')}</span>`;
            const meta = fr ? [enumLabel('featureKind', fr.kind), fr.source].filter(Boolean).join(' · ') : '';
            return `<div class="hs-row"><div class="hs-name">${name}${meta ? `<small>${esc(meta)}</small>` : ''}</div>
                <input class="hs-uses" data-path="${pathAttr([...FP, i, 'uses'])}" data-kind="text" value="${esc((x || {}).uses)}" placeholder="${esc(fr && fr.uses ? fr.uses : 'Uses')}" title="Uses for this hero. Empty = the feature’s own${fr && fr.uses ? ` (${fr.uses})` : ''}">
                ${rowActs(FP, i, feats.length)}</div>`;
        }).join('');
        const invRows = inv.map((x, i) => {
            const it = x && x.item ? S.store.get(x.item) : null;
            const what = x && x.item
                ? `<div class="hs-name">${it ? `<a href="#" data-jump="${esc(it.id)}" title="Open the item card">${esc(it.name)}</a><small>card${it.rarity ? ' · ' + esc(it.rarity) : ''}</small>` : `<span class="warn">⚠ ${esc(x.item)}</span>`}</div>`
                : `<input class="hs-text" data-path="${pathAttr([...IP, i, 'text'])}" data-kind="text" value="${esc((x || {}).text)}" placeholder="What it is">`;
            return `<div class="hs-row">${what}
                <input class="hs-qty" data-path="${pathAttr([...IP, i, 'qty'])}" data-kind="text" value="${esc((x || {}).qty)}" placeholder="Qty" title="Quantity: ×3, 30 ft…">
                ${rowActs(IP, i, inv.length)}</div>`;
        }).join('');
        return `<div class="hsheet" data-sheet="${pathAttr(P)}">
            <div class="hs-top">
                <div class="fld hs-lvl"><label for="${fid(lvlPath)}">Level</label><input id="${fid(lvlPath)}" type="number" min="1" max="20" data-path="${pathAttr(lvlPath)}" data-kind="number" value="${sh.level ?? ''}"></div>
                <div class="fld hs-cls"><label for="${fid(clsPath)}">Species and class</label><input id="${fid(clsPath)}" data-path="${pathAttr(clsPath)}" data-kind="text" value="${esc(sh.classLine)}" placeholder="${esc(hero.raceClass || 'e.g. Elf Wizard 5')}" title="Empty = the hero’s own (Identity)"></div>
                <div class="fld hs-ab"><label for="${fid(abPath)}">Spellcasting</label>${controlHtml(SF.spellAbility, sh.spellAbility, abPath, fid(abPath))}</div>
            </div>
            <div class="hs-strip">
                ${num('ac', 'AC')}${num('hp', 'HP', { title: 'Hit points (max)' })}${num('speed', 'Speed')}${num('initiative', 'Init.', { ph: signedN(modOf(st.dex)), title: 'Initiative bonus. Empty = the DEX modifier.' })}
                <span class="hs-sep"></span>
                ${ABIL.map(a => num(a, a.toUpperCase(), { calc: true, cls: 'abil' })).join('')}
            </div>
            <p class="hs-calc">Proficiency <b data-calc="prof">${signedN(k.prof)}</b> · Spell save DC <b data-calc="dc">${k.dc ?? '—'}</b> · Spell attack <b data-calc="atk">${signedN(k.atk)}</b> <span class="muted">(worked out from the level and the scores)</span></p>
            <div class="hs-block">${objectsHtml(SF.attacks, 'attacks', sh.attacks, [...P, 'attacks'])}</div>
            <div class="hs-block"><div class="sub-head"><label>Spells known</label><span class="muted">${(sh.spells || []).length || ''}</span></div>${chipsHtml(Array.isArray(sh.spells) ? sh.spells : [], [...P, 'spells'], fid([...P, 'spells']), ['spell'])}</div>
            <div class="hs-cols">
                <div class="hs-block"><div class="sub-head"><label>Features & feats</label><span class="muted">${feats.length || ''}</span></div>
                    <div class="hs-list">${featRows}</div>
                    ${adderHtml(FP, ['feature'], { wrap: 'feature', create: 'feature', placeholder: 'Add a feature: type its name (Enter on a new name writes it)' })}</div>
                <div class="hs-block"><div class="sub-head"><label>Carries</label><span class="muted">${inv.length || ''}</span></div>
                    <div class="hs-list">${invRows}</div>
                    ${adderHtml(IP, ['item'], { wrap: 'item', free: 'text', placeholder: 'Add: an item card, or any text (“Hempen rope”)' })}</div>
            </div>
        </div>`;
    }
    // The cards of a hero's sheets: [{title, html}]
    function heroSheetCards(hero) {
        const camps = heroCampaigns(hero);
        const others = (S.data.campaign || []).filter(c => !camps.includes(c));
        const joinBtns = others.map(c => `<button class="btn sm" data-action="sheet-new" data-camp="${esc(c.id)}">+ ${esc(c.name)}</button>`).join('');
        const cards = camps.map(c => {
            const idx = (c.sheets || []).findIndex(b => b && b.hero === hero.id);
            const title = sheetSecTitle(c), k = `sec:hero:${title}`, collapsed = S.collapsed.has(k);
            const notInParty = !(c.party || []).includes(hero.id);
            const body = idx < 0
                ? `<div class="hs-none"><p>No sheet in ${esc(c.name)} yet.</p><button class="btn primary" data-action="sheet-new" data-camp="${esc(c.id)}">+ Create the sheet</button></div>`
                : `${notInParty ? `<p class="warn">Not in the party of ${esc(c.name)}: the sheet is not shown on the site. <button class="lnk" data-action="sheet-new" data-camp="${esc(c.id)}">Add to the party</button></p>` : ''}${sheetBody(hero, c, idx)}`;
            return { title, html: `<section class="sec ${collapsed ? 'collapsed' : ''}" id="${secId(title)}">
                <header class="sec-head" data-action="collapse" data-key="${esc(k)}">
                    <h3>${esc(title)}</h3>
                    <button class="btn sm" data-jump="${esc(c.id)}" title="Open the campaign">Campaign</button>
                    <span class="material-symbols-outlined chev">expand_more</span>
                </header>
                <div class="sec-body">${body}</div></section>` };
        });
        if (!camps.length || joinBtns) cards.push({ title: camps.length ? 'Other campaigns' : 'Sheet', html: `<section class="sec sec-join" id="${secId(camps.length ? 'Other campaigns' : 'Sheet')}">
            <header class="sec-head"><h3>${camps.length ? 'Other campaigns' : 'Sheet'}</h3></header>
            <div class="sec-body"><p class="muted">${camps.length ? 'Adds the hero to its party, with an empty sheet.' : 'Not in any party yet. Add the hero to a campaign: it gets an empty sheet to fill in here.'}</p>
            <div class="row wrap">${joinBtns || '<span class="muted">No campaign yet.</span>'}</div></div></section>` });
        return cards;
    }
    // Adds the hero to the campaign's party, with an empty sheet (if missing)
    function sheetNew(heroId, campId) {
        const c = (S.data.campaign || []).find(x => x.id === campId);
        if (!c) return;
        if (!(c.party || []).includes(heroId)) c.party = [...(c.party || []), heroId];
        if (!(c.sheets || []).some(b => b && b.hero === heroId)) c.sheets = [...(c.sheets || []), { hero: heroId, stats: {} }];
        const h = S.store.get(heroId);
        S.scrollTo = secId(sheetSecTitle(c));
        edited(true);
        toast(`${h ? h.name : heroId}: sheet in ${c.name} added — not saved yet`);
    }
    // The campaign's Hero sheets card: a roster; each sheet opens on its hero
    function sheetRoster(c) {
        const sheets = Array.isArray(c.sheets) ? c.sheets : [];
        const missing = (c.party || []).filter(h => !sheets.some(b => b && b.hero === h));
        const rows = sheets.map((sh, i) => {
            const h = sh && S.store.get(sh.hero), st = (sh && sh.stats) || {};
            const n = a => (Array.isArray(sh && sh[a]) ? sh[a].length : 0);
            return `<tr>
                <td>${h ? `<b>${esc(h.name)}</b>` : `<span class="warn">⚠ ${esc((sh && sh.hero) || 'no hero')}</span>`}${h && !(c.party || []).includes(h.id) ? ' <small class="warn">not in party</small>' : ''}</td>
                <td class="num">${esc(sh && sh.level != null ? sh.level : '—')}</td>
                <td class="muted">${esc((sh && sh.classLine) || (h && h.raceClass) || '')}</td>
                <td class="num">${esc(st.ac ?? '—')}</td><td class="num">${esc(st.hp ?? '—')}</td>
                <td class="muted small r-more">${[['attacks', 'attack'], ['spells', 'spell'], ['features', 'feature'], ['inventory', 'carried', 'carried']].filter(([a]) => n(a)).map(([a, one, many]) => `${n(a)} ${n(a) === 1 ? one : many || `${one}s`}`).join(' · ') || 'empty'}</td>
                <td class="acts-c">${h ? `<button class="btn sm" data-action="sheet-open" data-hero="${esc(h.id)}" data-camp="${esc(c.id)}">Edit</button>` : ''}
                    <button class="btn icon" data-action="sheet-remove" data-i="${i}" title="Delete this sheet"><span class="material-symbols-outlined">delete</span></button></td></tr>`;
        }).join('');
        return `<p class="help">Each sheet is edited on its hero (Cast › Heroes), laid out like a character sheet. A hero of the party with no sheet shows no statistics on the site.</p>
            ${rows ? `<table class="roster"><thead><tr><th>Hero</th><th class="num">Lv</th><th>Species and class</th><th class="num">AC</th><th class="num">HP</th><th class="r-more">On the sheet</th><th></th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="muted">No sheet yet.</p>'}
            ${missing.length ? `<div class="row wrap" style="margin-top:12px"><span class="muted">No sheet yet:</span>${missing.map(h => `<button class="btn sm" data-action="sheet-new" data-hero="${esc(h)}" data-camp="${esc(c.id)}">+ ${esc(nameOf(h))}</button>`).join('')}</div>` : ''}`;
    }

    /* ---------- printing cards: tick them in the list, print one sheet ----------
       The Print button of the item and spell lists puts a tick on each row and a
       bar under the list. The sheet is drawn by the same code as the previews,
       at the size of the physical cards (tarot, 70 × 120 mm), as many to a page
       as fit (4 on A4). Each page of backs follows its page of fronts, mirrored,
       so that they line up when printed double-sided. */
    const PRINTABLE = { item: true, spell: true };
    const CARD_MM = { w: 70, h: 120 };
    const PAPER = { a4: { w: 210, h: 297, label: 'A4' }, letter: { w: 215.9, h: 279.4, label: 'Letter' } };
    const PRINT_FACES = {
        item: [['sheet', 'Opened', 'The physical card: name, type, rarity, cost, weight and text'],
        ['front', 'Picture', 'The Vault card: picture, name and summary']],
        spell: [['front', 'Card', 'The card: components, time, range, duration and the full description'],
        ['sheet', 'Opened', 'The name and the full description']],
    };
    const PRINT_KEY = 'athenaeum.dashboard.print';
    function printOptions() {
        const d = { item: { faces: ['sheet'], backs: true }, spell: { faces: ['front'], backs: true }, copies: 1, paper: 'a4', flip: 'long', gap: 0, marks: true };
        try { const o = JSON.parse(localStorage.getItem(PRINT_KEY) || '{}'); return { ...d, ...o, item: { ...d.item, ...o.item }, spell: { ...d.spell, ...o.spell } }; }
        catch (e) { return d; }
    }
    function pickedRecords(type) {
        const picked = S.print.picked[type];
        return orderedRecords(type).flatMap(g => g.recs).filter(r => picked.has(r.id)).map(r => S.store.get(r.id) || r);
    }
    function printLayout(o) {
        const P = PAPER[o.paper] || PAPER.a4, g = Number(o.gap) || 0, edge = 6; // printers rarely reach the last 5 mm
        const { w, h } = CARD_MM;
        const cols = Math.max(1, Math.floor((P.w - 2 * edge + g) / (w + g)));
        const rows = Math.max(1, Math.floor((P.h - 2 * edge + g) / (h + g)));
        const gw = cols * w + (cols - 1) * g, gh = rows * h + (rows - 1) * g;
        return { P, g, cols, rows, per: cols * rows, x0: (P.w - gw) / 2, y0: (P.h - gh) / 2 };
    }
    // One side of one card, as the previews draw it
    function printFace(type, r, face, uid) {
        if (type === 'item') {
            if (face === 'back') return '<div class="pr-item-back"></div>';
            if (face === 'sheet') return ATH.lootCard.sheet(r, S.store, { autolink: false });
            // (a brewed potion shows its bottle: each copy needs ids of its own)
            return ATH.lootCard.front(r, { tag: 'div', picture: src => `data-thumb="${esc(src)}"`, store: S.store, uid });
        }
        // The printed card holds the full description (smaller banners make room: see .pr-slot in dashboard.html)
        return ATH.spellCard.card(r, S.store, { open: face === 'sheet', full: true, faceDown: face === 'back', autolink: false, symbol: path => `data-symbol="${esc(path)}"` });
    }
    const mm = v => `${v.toFixed(2)}mm`;
    // Cut marks: short lines in the margins, along every edge of the cards
    function cutMarks(L) {
        const { w, h } = CARD_MM, out = [];
        const xs = new Set(), ys = new Set();
        for (let c = 0; c < L.cols; c++) { xs.add(L.x0 + c * (w + L.g)); xs.add(L.x0 + c * (w + L.g) + w); }
        for (let r = 0; r < L.rows; r++) { ys.add(L.y0 + r * (h + L.g)); ys.add(L.y0 + r * (h + L.g) + h); }
        const lenY = Math.min(6, L.y0 - 2.5), lenX = Math.min(6, L.x0 - 2.5);
        if (lenY > 1) xs.forEach(x => {
            out.push(`<i class="pr-mark" style="left:${mm(x - 0.1)};top:${mm(L.y0 - 1.5 - lenY)};width:0.2mm;height:${mm(lenY)}"></i>`);
            out.push(`<i class="pr-mark" style="left:${mm(x - 0.1)};top:${mm(L.P.h - L.y0 + 1.5)};width:0.2mm;height:${mm(lenY)}"></i>`);
        });
        if (lenX > 1) ys.forEach(y => {
            out.push(`<i class="pr-mark" style="top:${mm(y - 0.1)};left:${mm(L.x0 - 1.5 - lenX)};height:0.2mm;width:${mm(lenX)}"></i>`);
            out.push(`<i class="pr-mark" style="top:${mm(y - 0.1)};left:${mm(L.P.w - L.x0 + 1.5)};height:0.2mm;width:${mm(lenX)}"></i>`);
        });
        return out.join('');
    }
    function printSheet(type, recs, o) {
        const L = printLayout(o), t = o[type];
        const cards = recs.flatMap(r => Array(Math.max(1, Math.min(20, Number(o.copies) || 1))).fill(r));
        const chunks = [];
        for (let i = 0; i < cards.length; i += L.per) chunks.push(cards.slice(i, i + L.per));
        const faces = PRINT_FACES[type].map(f => f[0]).filter(k => t.faces.includes(k));
        // The backs swap left and right (flip on the long edge) or top and bottom (short edge)
        const page = (chunk, face, back) => `<section class="pr-page" style="width:${mm(L.P.w)};height:${mm(L.P.h - 0.4)}">
            ${!back && o.marks ? cutMarks(L) : ''}
            ${chunk.map((r, i) => {
            let c = i % L.cols, row = Math.floor(i / L.cols);
            if (back) { if (o.flip === 'short') row = L.rows - 1 - row; else c = L.cols - 1 - c; }
            return `<div class="pr-slot${back ? ' pr-slot--back' : ''}" data-name="${esc(r.name)}" style="left:${mm(L.x0 + c * (CARD_MM.w + L.g))};top:${mm(L.y0 + row * (CARD_MM.h + L.g))}">${printFace(type, r, back ? 'back' : face, `print-${pages.length}-${i}`)}</div>`;
        }).join('')}</section>`;
        const pages = [];
        for (const face of faces) for (const ch of chunks) { pages.push(page(ch, face, false)); if (t.backs) pages.push(page(ch, face, true)); }
        if (!faces.length && t.backs) chunks.forEach(ch => pages.push(page(ch, null, true)));
        return { html: pages.join(''), pages: pages.length, cards: cards.length, per: L.per };
    }
    // (each image gets 8 s: one that never comes doesn't hold the sheet back)
    const inTime = job => Promise.race([job, new Promise(res => setTimeout(res, 8000))]);
    const preload = url => inTime(new Promise(res => { const i = new Image(); i.onload = i.onerror = () => res(); i.src = url; }));
    // Pictures and symbols (read through the linked folder), then the frames and backs
    // the stylesheets draw: all loaded before the print dialog opens
    async function printImages(root) {
        if (ATH.lootCard) await inTime(ATH.lootCard.drawBooks(root, S.store, { picture: src => `data-thumb="${esc(src)}"`, url: thumbUrl, now: true }));
        await Promise.all([
            ...$$('img[data-thumb]', root).map(async img => {
                const url = await thumbUrl(img.dataset.thumb);
                img.loading = 'eager';      // a lazy picture out of sight would never load
                img.src = url || 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
                img.classList.toggle('none', !url);
                if (url) await inTime(img.decode().catch(() => { }));
            }),
            ...$$('[data-symbol]', root).map(async el => {
                const url = await thumbUrl(el.dataset.symbol);
                if (url) { el.style.setProperty('--symbol', `url("${url}")`); await preload(url); }
            }),
        ]);
        const urls = new Set();
        $$('*', root).forEach(el => {
            const cs = getComputedStyle(el);
            [cs.backgroundImage, cs.maskImage, cs.webkitMaskImage].forEach(v => String(v || '').replace(/url\("?([^")]+)"?\)/g, (_, u) => urls.add(u)));
        });
        await Promise.all([...urls].map(preload));
        await document.fonts.ready;
    }
    // Long texts: the font shrinks (down to 55%) until the text fits its box.
    // Returns the names of the cards whose text is still cut.
    function printFit(root) {
        const cut = new Set();
        $$('.item-sheet__text, .pr-slot:not(.pr-slot--back) .spell-card__details', root).forEach(el => {
            const base = parseFloat(getComputedStyle(el).fontSize);
            let k = 1;
            while (el.scrollHeight > el.clientHeight + 1 && k > 0.56) { k -= 0.04; el.style.fontSize = `${(base * k).toFixed(2)}px`; }
            if (el.scrollHeight > el.clientHeight + 1) cut.add(el.closest('[data-name]').dataset.name);
        });
        return [...cut];
    }
    function printDialog() {
        const type = S.view.key, recs = pickedRecords(type);
        if (!recs.length) { toast('Tick the cards to print first'); return; }
        const o = printOptions(), t = o[type], noun = type === 'item' ? 'item' : 'spell';
        const opt = (v, label, cur) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${label}</option>`;
        const dlg = modal(`<h3>Print ${recs.length} ${noun} card${recs.length === 1 ? '' : 's'}</h3>
            <p class="muted">Tarot size (70 × 120 mm), as many to a page as fit.</p>
            <h4 class="pr-h">Sides</h4>
            <div class="chk-row">
                ${PRINT_FACES[type].map(([k, label, sub]) => `<label class="chk"><input type="checkbox" name="pr-face" value="${k}" ${t.faces.includes(k) ? 'checked' : ''}><span><b>${label}</b><small>${sub}</small></span></label>`).join('')}
                <label class="chk"><input type="checkbox" id="pr-backs" ${t.backs ? 'checked' : ''}><span><b>Backs</b><small>A page of backs after each page, mirrored to line up when printed double-sided</small></span></label>
            </div>
            <h4 class="pr-h">Sheet</h4>
            <div class="pr-opts">
                <label>Copies of each card <input type="number" id="pr-copies" class="num-s" min="1" max="20" value="${o.copies}"></label>
                <label>Paper <select id="pr-paper">${Object.entries(PAPER).map(([k, p]) => opt(k, p.label, o.paper)).join('')}</select></label>
                <label>Double-sided <select id="pr-flip">${opt('long', 'Flip on the long edge', o.flip)}${opt('short', 'Flip on the short edge', o.flip)}</select></label>
                <label>Space between cards <select id="pr-gap">${[0, 2, 4].map(g => opt(g, g ? `${g} mm` : 'None (shared cuts)', o.gap)).join('')}</select></label>
                <label class="pr-inline"><input type="checkbox" id="pr-marks" ${o.marks ? 'checked' : ''}> Cut marks</label>
            </div>
            <p class="pr-sum" id="pr-sum"></p>
            <p class="hint">In the print dialog: Scale “Default” (100%) so the cards keep their size, and two-sided printing if you print the backs. “Save as PDF” keeps a file.</p>
            <div class="foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" id="pr-go">Print…</button></div>`, 'wide');
        const read = () => {
            const n = { ...o, [type]: { faces: $$('[name="pr-face"]:checked', dlg).map(i => i.value), backs: $('#pr-backs', dlg).checked } };
            n.copies = Math.max(1, Math.min(20, parseInt($('#pr-copies', dlg).value, 10) || 1));
            n.paper = $('#pr-paper', dlg).value; n.flip = $('#pr-flip', dlg).value;
            n.gap = Number($('#pr-gap', dlg).value); n.marks = $('#pr-marks', dlg).checked;
            return n;
        };
        const sum = () => {
            const n = read(), L = printLayout(n), cards = recs.length * n.copies, sheets = Math.ceil(cards / L.per);
            const faces = n[type].faces.length, pages = (faces || (n[type].backs ? 1 : 0)) * sheets * (faces && n[type].backs ? 2 : 1);
            $('#pr-sum', dlg).textContent = pages
                ? `${cards} card${cards === 1 ? '' : 's'}, ${L.per} to a page: ${pages} page${pages === 1 ? '' : 's'}${faces && n[type].backs ? ` (${pages / 2} sheet${pages === 2 ? '' : 's'}, front and back)` : ''}.`
                : 'Choose at least one side.';
            $('#pr-go', dlg).disabled = !pages;
            $('#pr-flip', dlg).closest('label').classList.toggle('off', !n[type].backs);
        };
        dlg.addEventListener('input', sum); dlg.addEventListener('change', sum); sum();
        $('#pr-go', dlg).addEventListener('click', () => {
            const n = read();
            try { localStorage.setItem(PRINT_KEY, JSON.stringify(n)); } catch (e) { /* not fatal */ }
            closeModal();
            printCards(type, recs, n);
        });
    }
    async function printCards(type, recs, o) {
        const sheet = printSheet(type, recs, o);
        let root = $('#print-root');
        if (!root) { root = document.createElement('div'); root.id = 'print-root'; document.body.appendChild(root); }
        let page = $('#print-page');
        if (!page) { page = document.createElement('style'); page.id = 'print-page'; document.head.appendChild(page); }
        const P = PAPER[o.paper] || PAPER.a4;
        page.textContent = `@page { size: ${P.w}mm ${P.h}mm; margin: 0; }`;
        root.innerHTML = sheet.html;
        toast(`Preparing ${sheet.pages} page${sheet.pages === 1 ? '' : 's'}…`);
        await printImages(root);
        const cut = printFit(root);
        const go = () => {
            const clear = () => { root.innerHTML = ''; page.textContent = ''; };
            window.addEventListener('afterprint', clear, { once: true });
            window.print();
        };
        if (!cut.length) { go(); return; }
        const dlg = modal(`<h3>Text too long</h3>
            <p>Even in a smaller font, the text is still cut on ${cut.length === 1 ? 'this card' : 'these cards'}:</p>
            <ul class="issues">${cut.map(n => `<li>${esc(n)}</li>`).join('')}</ul>
            <p class="muted">Shorten the text, or print it anyway.</p>
            <div class="foot"><button class="btn" id="pr-cancel">Cancel</button><button class="btn primary" id="pr-anyway">Print anyway</button></div>`);
        $('#pr-cancel', dlg).addEventListener('click', () => { closeModal(); root.innerHTML = ''; });
        $('#pr-anyway', dlg).addEventListener('click', () => { closeModal(); go(); });
    }
    function togglePick(type, ids, on) {
        const set = S.print.picked[type];
        ids.forEach(id => on ? set.add(id) : set.delete(id));
        renderList();
    }

    // Where an item can be found: a session's loot, or a party's own inventory
    function foundOptions(itemId, selected) {
        const has = (list) => (list || []).includes(itemId);
        return S.store.all('campaign').map(c => {
            const sessions = S.store.all('session').filter(s => s.campaign === c.id && !has(s.loot));
            const opts = sessions.map(s => `<option value="session:${esc(s.id)}" ${selected === 'session:' + s.id ? 'selected' : ''}>${esc(s.name)}</option>`);
            if (!has(c.inventory)) opts.push(`<option value="inventory:${esc(c.id)}" ${selected === 'inventory:' + c.id ? 'selected' : ''}>The party's own inventory</option>`);
            return opts.length ? `<optgroup label="${esc(c.name)}">${opts.join('')}</optgroup>` : '';
        }).join('');
    }
    function addFoundIn(itemId, where) {
        const [kind, id] = where.split(':');
        const rec = (S.data[kind === 'session' ? 'session' : 'campaign'] || []).find(r => r.id === id);
        if (!rec) return false;
        const key = kind === 'session' ? 'loot' : 'inventory';
        rec[key] = [...new Set([...(rec[key] || []), itemId])];
        return true;
    }
    // A new session: same campaign as the session on screen (else the current
    // campaign), numbered after that campaign's latest session
    function nextSession() {
        const cur = S.view.key === 'session' ? curRecord() : null;
        const campaign = campOf() || (cur && cur.campaign) || S.store.settings.currentCampaign || (S.store.all('campaign')[0] || {}).id;
        if (!campaign) return {};
        const nums = S.data.session.filter(s => s.campaign === campaign && typeof s.number === 'number').map(s => s.number);
        return { campaign, number: nums.length ? Math.max(...nums) + 1 : 1 };
    }
    function newestSessionOption() {
        const camp = S.store.settings.currentCampaign || (S.store.all('campaign')[0] || {}).id;
        const s = S.store.all('session').find(x => x.campaign === camp);
        return s ? 'session:' + s.id : '';
    }
    function foundIn(rec) {
        const holders = [
            ...S.store.all('session').filter(s => (s.loot || []).includes(rec.id)),
            ...S.store.all('campaign').filter(c => (c.inventory || []).includes(rec.id)
                || (c.sheets || []).some(b => b && (b.inventory || []).some(l => l && l.item === rec.id))),
        ];
        const opts = foundOptions(rec.id);
        return `<div class="box"><h4>Found in</h4>
            ${holders.length ? chips(holders) : '<p class="warn">Not found anywhere yet: no player sees this card.</p>'}
            ${opts ? `<div class="row found-add"><select id="found-add" aria-label="Where it was found"><option value="">Add where it was found…</option>${opts}</select>
                <button class="btn" data-action="found-add">Add</button></div>` : ''}
            <p class="hint">Items from a campaign's newest session lie face down in the Vault until a player turns them over.</p></div>`;
    }
    /* ---------- taverns, shops, temples, rumours, boards (scripts/market.js) ---------- */
    const marketCode = () => S.menuCode ?? (S.store.settings.tavernCode || '');
    const codeInput = () => `<input id="menu-code" placeholder="Try another code (not saved)" value="${esc(S.menuCode ?? '')}" aria-label="Try another market code">`;
    const hint = text => `<p class="hint">${text}</p>`;
    const priceRows = cats => cats.map(c => `<h5>${esc(c.label)}</h5>${c.items.map(i => `<div><span>${i.signature ? '✦ ' : ''}${esc(i.name)}</span><span>${esc(i.priceLabel)}</span></div>`).join('')}`).join('');
    const truthLabel = r => r.truth ? `<span class="truth truth--${esc(r.truth)}">${esc((S.store.enumOptions('rumourTruth').find(o => o.id === r.truth) || {}).label)}</span>` : '<span class="truth">truth not set</span>';
    const addHere = (type, where, label) => `<button class="btn add-here" data-action="add-here" data-type="${type}" data-where="${esc(where)}">+ ${label}</button>`;

    // Rumours in the order this tavern hands them out with the code. ✓ = heard by a player
    // of the current campaign (Settings), who gets the first ones that belong to it.
    function rumourList(poi, code) {
        const list = ATH.market.rumourOrder(S.store, poi, code);
        const limit = ATH.market.drawLimit(poi);
        const cid = S.store.settings.currentCampaign;
        if (!list.length) return '<p class="muted">No rumour is heard here yet.</p>';
        let n = 0;
        return `<ol class="mkt-list">${list.map(r => {
            const heard = ATH.market.inCampaign(r, cid) && n++ < limit;
            return `<li class="${heard ? 'in' : 'out'}" data-jump="${esc(r.id)}" title="${esc(r.text)}">
            <span>${heard ? '✓' : '·'} ${esc(r.name)}</span>${truthLabel(r)}
            <small>${esc(nameOf(r.where))}${(r.campaigns || []).length ? ' · ' + esc(r.campaigns.map(nameOf).join(', ')) : ''}</small></li>`;
        }).join('')}</ol>
            ${hint(`In the order this tavern tells them. A player hears the first ${limit} that belong to their campaign (✓ = ${cid ? esc(nameOf(cid)) : 'any campaign'}).`)}`;
    }
    function noticeList(placeId) {
        const list = ATH.market.notices(S.store, placeId, 'all');
        if (!list.length) return '<p class="muted">Nothing pinned here.</p>';
        return `<ul class="mkt-list">${list.map(n => `<li class="${(n.status || 'open') === 'open' ? 'in' : 'out'}" data-jump="${esc(n.id)}">
            <span>${esc(n.name)}</span><span class="truth">${esc(n.status || 'open')}</span>
            <small>${esc(enumLabel('noticeKind', n.kind))}${(n.campaigns || []).length ? ' · ' + esc(n.campaigns.map(nameOf).join(', ')) : ''}</small></li>`).join('')}</ul>`;
    }

    const altarOf = poi => ATH.altar.look(S.store, poi, ((poi.temple || {}).deities || [])[0]);
    // What an empty field of a gaming table, an altar or a menu stands for (schema: usual)
    const usualOf = (f, rec, key) => {
        const poi = S.store.get(rec.id) || rec;
        if (f.usual === 'altar') return altarOf(poi)[key] || '';
        if (f.usual !== 'menu') return ATH.stage.look(S.store, poi)[key] || '';
        const { tier, card } = poi.tavern || {};
        return ATH.menuCard.look(S.store, { tavern: { tier, card: { material: card && card.material } } })[key] || '';
    };
    // …shown again when the material or the tier changes
    function drawUsual(rec) {
        document.querySelectorAll('#editor [data-path^=\'["tavern","card",\']').forEach(input => {
            if (input.tagName !== 'INPUT') return;
            const usual = usualOf({ usual: 'menu' }, rec, JSON.parse(input.dataset.path)[2]), swatch = input.previousElementSibling;
            input.placeholder = usual;
            if (!input.value && swatch && swatch.type === 'color') swatch.value = usual;
        });
    }
    // The menu of a tavern, as players see it (scripts/menu-card.js)
    function drawMenu(rec) {
        const el = $('#menu-real');
        if (!el) return;
        const poi = S.store.get(rec.id), code = marketCode();
        ATH.menuCard.mount(el, ATH.menuCard.look(S.store, poi), { cats: ATH.tavern.buildMenu(S.store, poi, code), folio: ATH.tavern.folioLabel(code, rec.id), width: 700 });
    }

    // The gaming table in its colours, under their fields (scripts/games/stage.js). The last picture stays until the new one is painted.
    let tablePicture = null;
    function drawGamingTable(rec) {
        const field = c => $(`#editor [data-path='["gaming","${c}"]']`);
        if (!field('metal')) return;
        const look = ATH.stage.look(S.store, S.store.get(rec.id));
        ['cloth', 'wood', 'metal', 'diceColour', 'dotsColour'].forEach(c => {   // an empty colour shows the usual one, which follows the wealth and the set
            const input = field(c);
            if (!input) return;
            input.placeholder = look[c];
            if (!input.value) input.previousElementSibling.value = look[c];
        });
        // Some sets of dice only go with some tables
        const sets = S.store.enumOptions('diceSet'), tables = S.store.enumOptions('tableWealth'), labelOf = (list, id) => (list.find(o => o.id === id) || {}).label;
        for (const option of field('dice').options) {
            const set = sets.find(d => d.id === option.value);
            if (!option.value) option.textContent = `Usual: ${labelOf(sets, tables.find(w => w.id === look.wealth).dice)}`;
            if (!set || !set.tables) continue;
            option.disabled = !set.tables.includes(look.wealth);
            option.textContent = set.label + (option.disabled ? ` (${set.tables.map(t => labelOf(tables, t)).join(', ')} tables only)` : '');
        }
        let el = $('#table-prev');
        if (!el) {
            el = document.createElement('div');
            el.id = 'table-prev';
            (field('dotsColour') || field('dice')).closest('.fld').after(el);
            if (tablePicture && tablePicture.of === rec.id) el.append(...tablePicture.canvases);
        }
        el.dataset.look = JSON.stringify(look);
        Promise.all([ATH.stage.paint(`table-${look.wealth}-wide`, look, 900), ATH.stage.showDice(look)]).then(canvases => {
            if (el.dataset.look !== JSON.stringify(look)) return;   // changed again meanwhile
            tablePicture = { of: rec.id, canvases };
            el.replaceChildren(...canvases);
        }).catch(() => { el.innerHTML = '<p class="muted">The picture of the table is missing (images/games/).</p>'; });
    }

    // The altar of a temple, over its fields and always in sight (scripts/altar.js)
    let altarPicture = null;
    function drawAltar(rec) {
        const field = key => $(`#editor [data-path='["temple","altar","${key}"]']`);
        if (!field('style')) return;
        const A = ATH.altar, poi = S.store.get(rec.id), look = altarOf(poi);
        // What is left empty says what it stands for
        const styles = S.store.enumOptions('altarStyle'), style = styles.find(s => s.id === look.style), fields = ATH.schema.types.poi.fields.temple.fields.altar.fields;
        for (const [key, f] of Object.entries(fields)) {
            const input = field(key);
            if (!input) continue;
            if (f.color) {
                input.placeholder = look[key];
                if (!input.value) input.previousElementSibling.value = look[key];
            } else if (f.kind === 'enum') {
                const usual = key === 'style' ? style : S.store.enumOptions(f.enum).find(o => o.id === (style[key] || 'none'));
                input.options[0].textContent = usual ? `Usual: ${usual.label}` : 'Usual';
            }
        }
        let el = $('#altar-prev');
        if (!el) {
            el = document.createElement('div');
            el.id = 'altar-prev';
            field('style').closest('.fld').before(el);
            if (altarPicture && altarPicture.of === rec.id) el.append(altarPicture.canvas);
        }
        const gifts = A.offerings(S.store, poi).map(o => o.piece), wanted = JSON.stringify([look, gifts]);
        if (el.dataset.look === wanted) return;
        el.dataset.look = wanted;
        A.paint(look, 'wide', { width: 1100, gifts, still: true }).then(canvas => {
            if (el.dataset.look !== wanted) return;   // changed again meanwhile
            altarPicture = { of: rec.id, canvas };
            el.replaceChildren(canvas);
        }).catch(e => { console.warn(e); el.innerHTML = '<p class="muted">The altar cannot be painted here (images/altars/, WebGL 2).</p>'; });
    }

    // POI: one box per role (tavern, shop, temple) and its board
    function marketPreview(rec) {
        const poi = S.store.get(rec.id);
        if (!poi) return [];
        const code = marketCode(), M = ATH.market, out = [];
        const tavern = poi.tavern && poi.tavern.tier, shop = poi.shop && poi.shop.kind, temple = poi.temple;
        // The gaming table (a tavern's or a gambling den's): what each stake costs per seat, what players start with
        const gamingBox = () => {
            if (!ATH.tavern.tableOf(poi)) return;
            const T = ATH.tavern, tier = T.tableTier(S.store, poi);
            out.push(`<div class="box menu-prev"><h4>Gaming stakes · ${esc(tier.label)}</h4>
                ${priceRows([{ label: 'Blind per seat', items: T.stakes(S.store, poi).map(s => ({ name: s.label, priceLabel: T.formatCoin(s.blind) })) }])}
                ${hint(`Base blind × the ${poi.gaming.tier ? 'table’s stakes level' : poi.tavern && poi.tavern.tier ? 'tavern’s tier' : 'Modest level'} (×${tier.mult}). Every seat puts one in the pot each hand; a raise adds one more. Players start with ${esc(T.formatCoin(T.startingPurse(S.store)))} (Settings → Gaming purse).`)}
                ${(house => hint(`House cut: ${house.houseCut ? `${house.houseCut}% of every pot` : 'none'}. Highest stakes: ${house.highTableWins ? `open after ${house.highTableWins} staked win${house.highTableWins === 1 ? '' : 's'} here` : 'open to all'}. A broke player ${house.loanInterest ? `borrows a purse at ${house.loanInterest}% (Settings → House loan interest)` : 'gets a free fresh purse'}.`))(T.gaming(S.store, poi))}</div>`);
        };
        // Institution (or any POI that others sit in): its places and where each is pinned
        const I = ATH.institution, inside = S.store.children(poi, 'poi');
        if (I && (I.block(poi) || inside.length)) {
            const maps = I.maps(poi), folk = I.people(S.store, poi);
            const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
            out.push(`<div class="box mkt-prev"><h4>${I.block(poi) ? esc(I.kind(S.store, poi).label) : 'Places inside'} <span>${inside.length}</span></h4>
                ${inside.length ? `<ul class="mkt-list">${inside.map(p => {
                const on = I.mapOf(poi, p);
                return `<li class="${on ? 'in' : 'out'}" data-jump="${esc(p.id)}"><span>${esc(p.name)}</span><span class="truth">${on ? esc(on.name || on.id) : 'no pin'}</span></li>`;
            }).join('')}</ul>` : '<p class="muted">No place inside it yet.</p>'}
                ${I.block(poi) ? hint(`${plural(maps.length, 'map')} with an image · ${plural(folk.groups.length, 'group')} · ${plural(folk.groups.reduce((n, g) => n + g.members.length, 0) + folk.others.length, 'person').replace('persons', 'people')}. Its places are the POIs whose “Sits in” is this one.`) : ''}
                ${I.block(poi) && !maps.length ? '<p class="warn">No map with an image, width and height: no Map tab.</p>' : ''}
                ${addHere('poi', rec.id, 'Place inside this one')}</div>`);
        }
        if (tavern || shop || poi.pit) out.push(`<div class="box menu-prev"><h4>Market code</h4>${codeInput()}${hint(`Menus, wares and the rumour order below use this code. The live code (${esc(S.store.settings.tavernCode || 'none')}) is in Settings.`)}</div>`);
        if (tavern) {
            out.push(`<div class="box"><h4>Menu, as on a computer</h4>
                <div id="menu-real" class="menu-real"></div></div>`);
            gamingBox();
            out.push(`<div class="box mkt-prev"><h4>Rumours heard here</h4>${rumourList(poi, code)}<div class="stack">${addHere('rumour', rec.id, 'Rumour for this tavern only')}
                ${poi.parent ? addHere('rumour', (S.store.ancestors(poi).find(p => S.store.typeOf(p) === 'settlement') || {}).id || poi.parent, 'Rumour for the whole settlement') : ''}</div></div>`);
        }
        if (!tavern) gamingBox();
        if (poi.pit && ATH.pit) out.push(pitPreview(poi));
        if (shop) {
            const wares = M.buildWares(S.store, poi, code);
            out.push(`<div class="box menu-prev"><h4>Wares · ${esc(M.shopKind(S.store, poi.shop).label)} · ${esc(M.tierFor(S.store, poi, poi.shop).label)}</h4>
                ${wares.length ? priceRows(wares) : '<p class="warn">No goods match: check the shelves, tier and tags.</p>'}
                ${hint('Shelves: ' + esc(M.shelvesOf(S.store, poi.shop).map(c => c.label).join(', ')))}</div>`);
        }
        if (shop && ALC && poi.shop.potions > 0) {
            const potions = M.buildPotions(S.store, poi, code);
            out.push(`<div class="box"><h4>Brewed potions <span>${potions.length}</span></h4>
                ${potions.length ? potions.map(({ potion, priceLabel }, i) => `<div class="potion-row">
                    ${potionArt(potion, {}, `shop-${i}`, 64)}
                    <div><b>${esc(potion.title)}</b><p>${potionLine(potion, `sold at ${priceLabel}`)}</p>
                        <p class="muted">${esc(potion.active.effect || 'No effect written.')}</p>
                        <button class="btn sm" data-action="potion-new" data-recipe="${esc(JSON.stringify(ALC.recipeOf(potion)))}" data-seed="${esc(potion.seed)}">Make it a card…</button></div>
                </div>`).join('') : '<p class="warn">No potion fits: check the rarity and the active principles.</p>'}
                ${hint('Players see the bottle, the name and the price (its value × the shop’s price level). Same market code = same shelf. When they buy one, “Make it a card” turns it into a Vault card.')}</div>`);
        }
        if (poi.alchemist && ALC) {
            const b = M.bench(S.store, poi);
            if (!b) out.push(`<div class="box"><h4>Workbench</h4><p class="warn">Stock at least one solvent, one active principle and one catalyst: no Workbench tab until then.</p></div>`);
            else {
                const combos = b.vessels.length * b.solvents.length * b.actives.length * b.catalysts.length;
                const quotes = [];
                for (const s of b.solvents) for (const a of b.actives) for (const c of b.catalysts) quotes.push(M.quoteBrew(S.store, poi, { vessel: b.vessels[0].id, solvent: s.id, active: a.id, catalyst: c.id }));
                const dcs = quotes.map(q => q.dc), gps = quotes.map(q => q.cp / 100);
                const range = (xs, f) => (Math.min(...xs) === Math.max(...xs) ? f(Math.min(...xs)) : `${f(Math.min(...xs))}–${f(Math.max(...xs))}`);
                out.push(`<div class="box"><h4>Workbench</h4>
                    <p>${b.vessels.length} vessel${b.vessels.length === 1 ? '' : 's'} · ${b.solvents.length} solvent${b.solvents.length === 1 ? '' : 's'} · ${b.actives.length} active principle${b.actives.length === 1 ? '' : 's'} · ${b.catalysts.length} catalyst${b.catalysts.length === 1 ? '' : 's'}: ${combos.toLocaleString('en')} mixes.</p>
                    <p class="muted">Craft DC ${range(dcs, x => x)} · brewing ${range(gps, x => `${x.toLocaleString('en')} gp`)} (${b.fee > 0 ? b.fee : 50}% of the value)</p>
                    <div class="row wrap"><input id="mark-in" placeholder="Brew mark, e.g. LR7-YR9" aria-label="Brew mark" style="flex:1;min-width:0">
                        <button class="btn" data-action="mark-find">Find</button></div>
                    ${hint('Players see the reagents’ names and lore, the craft DC, the tool and the price, and a brew mark to read out to you. Type it here, or in “Brew a potion”, to get the potion.')}</div>`);
            }
        }
        if (temple) {
            const rites = M.buildRites(S.store, poi);
            const blessings = M.blessingsFor(S.store, poi);
            out.push(`<div class="box menu-prev"><h4>Shrine preview</h4>
                ${rites.length ? priceRows(rites) : '<p class="muted">No services listed.</p>'}
                ${temple.noPrayer ? hint('No prayer button.') : blessings.length ? hint(`“Pray” draws one of ${blessings.length} blessing${blessings.length === 1 ? '' : 's'} (once per code, per player).`) : '<p class="warn">No blessing fits these deities: no prayer button.</p>'}</div>`);
        }
        if (poi.divination && ATH.divination) out.push(seerPreview(poi));
        out.push(`<div class="box mkt-prev"><h4>Notice board</h4>${noticeList(rec.id)}${addHere('notice', rec.id, 'Notice on this board')}</div>`);
        return out;
    }
    // Settlement: its town board, and the rumours heard in all its taverns
    function townPreview(rec) {
        const own = S.store.all('rumour').filter(r => r.where === rec.id);
        const taverns = S.store.descendants(rec.id, 'poi').filter(p => p.tavern && p.tavern.tier);
        return [
            `<div class="box mkt-prev"><h4>Town board</h4>${noticeList(rec.id)}${addHere('notice', rec.id, 'Notice on the town board')}</div>`,
            `<div class="box mkt-prev"><h4>Rumours of the whole settlement <span>${own.length}</span></h4>
                ${own.length ? `<ul class="mkt-list">${own.map(r => `<li class="in" data-jump="${esc(r.id)}" title="${esc(r.text)}"><span>${esc(r.name)}</span>${truthLabel(r)}</li>`).join('')}</ul>` : ''}
                ${taverns.length ? hint('Heard in: ' + taverns.map(t => esc(t.name)).join(', ')) : '<p class="warn">No tavern in this settlement: no one hears them.</p>'}
                ${addHere('rumour', rec.id, 'Rumour for the whole settlement')}</div>`,
        ];
    }
    // Rumour: the taverns where it is heard, and whether a player gets it with the code
    function rumourPlaces(rec) {
        const r = S.store.get(rec.id), w = r && S.store.get(r.where);
        if (!w) return '<div class="box"><h4>Heard in</h4><p class="warn">Choose where it is heard.</p></div>';
        const code = marketCode();
        const taverns = (S.store.typeOf(w) === 'poi' ? [w] : S.store.descendants(w, 'poi')).filter(p => p.tavern && p.tavern.tier);
        const rows = taverns.map(t => {
            const cid = S.store.settings.currentCampaign;
            const mine = ATH.market.rumourOrder(S.store, t, code).filter(x => ATH.market.inCampaign(x, cid) || x.id === r.id);
            const i = mine.findIndex(x => x.id === r.id), limit = ATH.market.drawLimit(t);
            return `<li class="${i >= 0 && i < limit ? 'in' : 'out'}" data-jump="${esc(t.id)}"><span>${esc(t.name)}</span>
                <span class="truth">${i < 0 ? '—' : i < limit ? `drawn #${i + 1}` : `#${i + 1}, not drawn`}</span></li>`;
        }).join('');
        return `<div class="box mkt-prev"><h4>Heard in (with this code)</h4>${codeInput()}
            ${taverns.length ? `<ul class="mkt-list">${rows}</ul>` : '<p class="warn">No tavern there: no one hears it.</p>'}
            ${hint(`Each tavern tells rumours in its own seeded order; a player of ${esc(nameOf(S.store.settings.currentCampaign) || 'the campaign')} hears the first few (the tavern’s “Rumours per player”).`)}</div>`;
    }
    function noticePreview(rec) {
        const n = S.store.get(rec.id);
        if (!n) return '';
        return `<div class="box notice-prev"><h4>Preview</h4><div class="notice-board" style="padding:14px 10px">${ATH.noticeBoard.render(S.store, [n])}</div></div>`;
    }
    /* ---------- divination (scripts/divination.js, scripts/fortune-card.js) ---------- */
    const thumb = src => `data-thumb="${esc(src)}"`;
    // A seer (POI): its price list, and the prophecies waiting there, campaign by campaign
    // Fighting pit: tonight's card as the DM sees it (winners and fixed fights), any night on request
    function pitPreview(poi) {
        const P = ATH.pit, cal = S.store.calendar, code = marketCode();
        const asked = S.pitDate && cal ? cal.parse(S.pitDate) : null;
        const date = asked && asked.month && asked.day && !cal.check(asked) ? asked : null;
        const c = P.card(S.store, poi, code, date || undefined), n = c.night;
        const fighters = c.fighters, nights = P.nightsOf(S.store, poi);
        const warn = [];
        if (fighters.length < 2) warn.push('Add two fighters or more: no bout until then.');
        if (!n.date) warn.push('The world has no date yet (Calendar → Today in the world, or a dated session): fight nights are ignored and the card follows the market code alone.');
        if (S.pitDate && !date) warn.push(`“${esc(S.pitDate)}” is not a date of the calendar: showing tonight.`);
        const bouts = c.bouts.map(b => {
            const w = b[b.winner], l = b[b.winner === 'a' ? 'b' : 'a'];
            const last = b.rounds[b.rounds.length - 1];
            return `<li class="in"><span><b>${esc(w.name)}</b> beats ${esc(l.name)}</span><span class="truth">${b.fixed ? 'fixed' : last.n ? `round ${last.n}` : 'on points'}</span>
                <small>${esc(b.label)} · ${esc(b.a.name)} ${esc(b.a.odds)} · ${esc(b.b.name)} ${esc(b.b.odds)}</small></li>`;
        }).join('');
        const roster = fighters.map(f => `<li class="in"${f.rec ? ` data-jump="${esc(f.rec.id)}"` : ''}><span>${esc(f.name)}</span><span class="truth">${esc(f.kindLabel)}</span><small>Strength ${f.strength} · ${esc(f.record)}</small></li>`).join('');
        return `<div class="box mkt-prev"><h4>${date ? 'Fight night' : 'Tonight’s card'} · DM view</h4>
            <p class="hint" style="margin:0 0 6px">${n.label ? esc(cal.format(n.date)) : 'No date'}${nights.length ? ` · fights on ${esc(nights.join(', '))}` : ' · fights every night'}</p>
            ${n.open ? (bouts ? `<ol class="mkt-list">${bouts}</ol>` : '<p class="muted">No bout.</p>') : `<p class="muted">No fights that night.${n.next ? ` Next: ${esc(n.nextLabel)}.` : ''}</p>`}
            <input id="pit-date" placeholder="Preview another night, e.g. 14 Pholawal 1693" value="${esc(S.pitDate ?? '')}" aria-label="Preview another night">
            ${warn.map(t => `<p class="warn">${t}</p>`).join('')}
            ${hint(`Drawn with the market code and the night: players never see a winner before the bout. Odds come from the strengths; the house takes ${esc(String(poi.pit.houseCut ?? 10))}% of what a winning bet earns. Fix a fight under “Fixed fights” (DM only).`)}</div>
            <div class="box mkt-prev"><h4>Fighters <span>${fighters.length}</span></h4>${roster ? `<ul class="mkt-list">${roster}</ul>` : '<p class="muted">None yet.</p>'}
            ${hint('Strength 1–10 sets the odds and the fight; empty = from a creature’s threat, else 5.')}</div>`;
    }
    function seerPreview(poi) {
        const D = ATH.divination, M = ATH.market;
        const prices = D.priceList(S.store, poi);
        const list = D.prophecies(S.store, poi.id);
        const dead = D.practices(S.store, poi).filter(p => !D.ready(S.store, p));
        return `<div class="box menu-prev"><h4>Readings · ${esc(M.tierFor(S.store, poi, poi.divination).label)}</h4>
            ${prices.length ? priceRows(prices) : '<p class="warn">No practice offered: no Readings tab.</p>'}
            ${dead.map(p => `<p class="warn">${esc(p.name)} gives no reading yet (no cards, spread or omen fits).</p>`).join('')}
            ${hint('One reading of each practice per player, per day. A prophecy below takes the place of the next one, in its campaign.')}</div>
            ${seerTable(poi)}
            <div class="box mkt-prev"><h4>Prophecies here <span>${list.length}</span></h4>
            ${list.length ? `<ol class="mkt-list">${list.map(p => `<li data-jump="${esc(p.id)}"><span>${esc(p.name)}</span><span class="truth">${esc(p.practice ? nameOf(p.practice) : '')}</span>
                <small>${esc((p.campaigns || []).map(nameOf).join(', ') || 'No campaign')}</small></li>`).join('')}</ol>
                ${hint('In this order: a player gets the first they have not had yet.')}` : '<p class="muted">None yet: every reading here is drawn at random.</p>'}
            ${addHere('prophecy', poi.id, 'Prophecy read here')}</div>`;
    }
    function divinationPreview(rec) {
        const F = ATH.fortuneCard, D = ATH.divination, type = S.view.key;
        const r = S.store.get(rec.id) || rec;
        if (type === 'fortuneCard') {
            const deck = S.store.get(r.deck) || null;
            const side = ['reversed', 'back'].includes(S.cardSide) ? S.cardSide : 'front';
            const btn = (key, label) => `<button data-action="card-side" data-side="${key}" class="${side === key ? 'on' : ''}">${label}</button>`;
            return [`<div class="box card-prev"><div class="box-head"><h4>Card preview</h4>
                <span class="seg">${btn('front', 'Upright')}${btn('reversed', 'Reversed')}${btn('back', 'Back')}</span></div>
                <div class="card-prev__stage">${F.card(r, deck, { tag: 'div', faceDown: side === 'back', reversed: side === 'reversed', picture: thumb })}</div></div>`,
            cardInReadings(r, side === 'reversed')];
        }
        if (type === 'deck') {
            const cards = S.store.all('fortuneCard').filter(c => c.deck === r.id);
            const used = S.store.all('practice').filter(p => p.deck === r.id);
            return [`<div class="box card-prev"><h4>Back</h4><div class="card-prev__stage">${F.card({ name: '' }, r, { tag: 'div', faceDown: true, picture: thumb })}</div></div>`,
            `<div class="box"><h4>Cards <span>${cards.length}</span></h4>
                ${cards.length ? `<div class="fan-prev">${cards.map(c => `<span data-jump="${esc(c.id)}" title="${esc(c.name)}">${F.card(c, r, { tag: 'div', picture: thumb })}</span>`).join('')}</div>` : '<p class="muted">No card yet.</p>'}
                ${used.length ? '' : '<p class="warn">No practice draws from this deck yet.</p>'}
                <button class="btn add-here" data-action="add-here" data-type="fortuneCard" data-field="deck" data-where="${esc(r.id)}">+ Card in this deck</button></div>`];
        }
        if (type === 'spread') {
            const positions = r.positions || [];
            if (!positions.length) return [];
            const view = {
                practice: { name: r.name }, method: 'cards', spread: r, layout: D.layoutOf(r), turned: new Set(),
                slots: positions.map((pos, i) => ({ position: pos, card: { name: pos.name, number: i + 1 } })),
            };
            return [`<div class="box fortune-prev fortune-prev--laid"><h4>As it is laid</h4>${F.reading(view)}</div>`,
            sampleReading(r)];
        }
        if (type === 'castPiece') {
            const set = S.store.get(r.pieceSet) || null;
            const side = ['reversed', 'back'].includes(S.cardSide) ? S.cardSide : 'front';
            const btn = (key, label) => `<button data-action="card-side" data-side="${key}" class="${side === key ? 'on' : ''}">${label}</button>`;
            return [`<div class="box card-prev"><div class="box-head"><h4>Piece preview</h4>
                ${r.picture ? '' : `<span class="seg">${btn('front', 'Face up')}${r.symmetric || (set && set.noReversals) ? '' : btn('reversed', 'Merkstave')}${btn('back', 'Face down')}</span>`}</div>
                <div class="card-prev__stage piece-prev">${F.piece(r, set, { faceDown: side === 'back', reversed: side === 'reversed' && !r.symmetric, picture: thumb, mask: maskOf })}</div>
                ${hint('Colours and look come from its set.')}</div>`];
        }
        if (type === 'pieceSet') {
            const pieces = D.piecesOf(S.store, r.id);
            const used = S.store.all('practice').filter(p => p.pieceSet === r.id);
            return [`<div class="box"><h4>Pieces <span>${pieces.length}</span></h4>
                ${pieces.length ? `<div class="fan-prev piece-fan">${pieces.map((c, i) => `<span data-jump="${esc(c.id)}" title="${esc(c.name)}">${F.piece(c, r, { shape: i, picture: thumb, mask: maskOf })}</span>`).join('')}</div>` : '<p class="muted">No piece yet.</p>'}
                ${used.length ? '' : '<p class="warn">No practice casts this set yet.</p>'}
                <button class="btn add-here" data-action="add-here" data-type="castPiece" data-field="pieceSet" data-where="${esc(r.id)}">+ Piece in this set</button></div>`];
        }
        if (type === 'practice') return [sampleBox(r, {
            cards: 'Drawn here only. Players turn the cards one by one; the seer speaks once every card is turned.',
            cast: 'Thrown here only. Players throw it themselves, then touch each piece to read it; the seer speaks once all are read.',
            omen: 'A sign drawn at random, and what crosses it. The moons stand as they do on the site’s date (Calendar).',
        }[r.method])];
        if (type === 'omen') return [sampleBox(S.store.get(r.practice), 'What crosses the sign is drawn at random. Its words: Tables › Reading rules.', { omen: r })];
        if (type === 'prophecy') {
            const view = D.view(S.store, D.fromProphecy(S.store, r));
            return [`<div class="box fortune-prev"><h4>The reading, every card turned</h4>
                ${view ? F.reading(view, { tag: 'div', allTurned: true, picture: thumb }) : '<p class="muted">Choose a practice and its cards (or write the omen) to see it.</p>'}
                ${hint('A player of these campaigns gets it at their next reading here, whatever they asked for. Then readings go back to random.')}</div>`];
        }
        return [];
    }
    // A card's sentence in each position of each spread (the first frame of each), as the seer says it
    function cardInReadings(card, reversed) {
        const D = ATH.divination;
        const spreads = S.store.all('spread').filter(sp => (sp.positions || []).length);
        if (!spreads.length) return '';
        const slot = { card, reversed, keywords: [], reading: (reversed ? card.reversed || card.upright : card.upright) || '' };
        const rows = spreads.map(sp => {
            const said = sp.positions.map((pos, i) => {
                const one = { ...sp, positions: [{ ...pos, frames: (pos.frames || []).slice(0, 1) }], openings: [], keyPosition: 1 };
                const i2 = D.interpret(S.store, { method: 'cards', prophecy: false, spread: one, deck: S.store.get(card.deck), slots: [{ ...slot, position: pos }] }, 'x');
                return `<li><b>${esc(pos.name || `Position ${i + 1}`)}</b> ${esc(i2 ? i2.cards[0] : '')}</li>`;
            }).join('');
            return `<p class="muted"><b>${esc(sp.name)}</b></p><ul class="read-lines">${said}</ul>`;
        }).join('');
        const counsel = reversed ? card.reversedCounsel : card.counsel;
        return `<div class="box"><h4>In a reading${reversed ? ' · reversed' : ''}</h4>${rows}
            ${counsel ? `<p class="muted"><b>Its counsel</b> ${esc(counsel)}</p>` : '<p class="warn">No counsel yet: in the key position, the seer gives none.</p>'}
            ${hint('Each position’s first sentence. Switch the preview to Reversed to read it reversed.')}</div>`;
    }
    const maskOf = src => `data-mask="${esc(src)}"`;
    /* A reading of this practice drawn here, every card turned. It is seeded, so it holds still while
       the form is edited (Draw again = another). The form's records stand in for the saved ones.
       more: {spread, omen, where} = the record it must be drawn with */
    function sampleBox(practice, note, more = {}, title = 'A sample reading', tools = '') {
        const D = ATH.divination, F = ATH.fortuneCard;
        if (!practice) return '';
        const own = new Map([practice, ...Object.values(more)].map(r => [r.id, r]));
        const store = {
            calendar: S.store.calendar, typeOf: x => S.store.typeOf(x), get: id => own.get(id) || S.store.get(id),
            all: type => S.store.all(type).map(r => own.get(r.id) || r),
        };
        const box = inside => `<div class="box fortune-prev"><div class="box-head"><h4>${title}</h4>${tools}</div>${inside}</div>`;
        if (!D.ready(store, practice)) return box('<p class="muted">Nothing to draw from yet.</p>');
        const seed = `${practice.id}|${S.sample.n}`;
        const saved = { ...D.deal(store, practice, D.seeded(seed), (more.spread || {}).id), date: seed, thrown: true };
        if (more.omen) saved.omen = more.omen.id;
        if (more.where) saved.where = more.where.id;
        const view = D.view(store, saved);
        return box(`${view ? F.reading(view, { tag: 'div', allTurned: true, picture: thumb, mask: maskOf }) : '<p class="muted">Nothing to read yet.</p>'}
            <button class="btn" data-action="sample-again">Draw again</button>${hint(note)}`);
    }
    // A spread, with a deck of the DM's choice
    function sampleReading(sp) {
        const decks = S.store.all('deck').filter(d => ATH.divination.cardsOf(S.store, d.id).length >= sp.positions.length);
        if (!decks.length) return '';
        const deck = decks.find(d => d.id === S.sample.deck) || decks[0];
        const btn = d => `<button data-action="sample-deck" data-deck="${esc(d.id)}" class="${d.id === deck.id ? 'on' : ''}">${esc(d.name)}</button>`;
        return sampleBox({ id: `${sp.id}|${deck.id}`, name: deck.name, method: 'cards', deck: deck.id, spreads: [sp.id] },
            'Drawn here only. Players get it once every card is turned (never for a prophecy). Rules: Tables › Reading rules.',
            { spread: sp }, 'A sample reading', decks.length > 1 ? `<span class="seg">${decks.map(btn).join('')}</span>` : '');
    }
    // A seer's own cloth, under the first practice that uses one
    function seerTable(poi) {
        const D = ATH.divination, practice = D.practices(S.store, poi).find(p => p.method !== 'omen' && D.ready(S.store, p));
        return practice ? sampleBox(practice, 'The colours of the cloth are set in the Divination card; empty, they are the practice’s.', { where: poi }, 'On this seer’s table') : '';
    }
    async function thumbUrl(src) {
        if (!src) return '';
        if (/^(https?:)?\/\//.test(src) || src.startsWith('data:')) return src;
        const path = src.replace(/^\.?\//, '');
        // a picture made here and not saved yet (a new map icon)
        if (!S.thumbs.has(src) && S.assets[path] instanceof Blob) S.thumbs.set(src, Promise.resolve(URL.createObjectURL(S.assets[path])));
        if (!S.thumbs.has(src) && typeof S.assets[path] === 'string') S.thumbs.set(src, Promise.resolve(URL.createObjectURL(new Blob([S.assets[path]], { type: path.endsWith('.svg') ? 'image/svg+xml' : 'application/octet-stream' }))));
        if (!S.thumbs.has(src)) S.thumbs.set(src, io.url(path).catch(() => ''));
        return S.thumbs.get(src);
    }
    function loadThumbs(root = document) {
        root.querySelectorAll('img[data-thumb]').forEach(async img => {
            const url = await thumbUrl(img.dataset.thumb);
            if (url) S.thumbUrls.set(img.dataset.thumb, url);
            img.src = url || 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
            img.classList.toggle('none', !url);
        });
        // An SVG drawn in a colour (a plane's icon): the picture is the mask
        root.querySelectorAll('[data-mask]').forEach(async el => {
            const url = await thumbUrl(el.dataset.mask);
            el.style.webkitMaskImage = el.style.maskImage = url ? `url("${url}")` : 'none';
        });
        if (ATH.fortuneCard) ATH.fortuneCard.paint(root);   // the cloths, stones and skies of divination
    }

    /* =================================================================
       HOME
       ================================================================= */
    const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    // Problems and warnings as sentences; the records that share one are named together
    function issueParas(list, cls) {
        const groups = new Map();
        for (const e of list) {
            const p = plainIssue(e), key = `${p.type}|${p.text}`;
            if (!groups.has(key)) groups.set(key, { text: p.text, all: [] });
            groups.get(key).all.push({ ...p, raw: e });
        }
        return [...groups.values()].map(({ text, all }) => {
            const names = all.filter(p => p.name).slice(0, 3).map(p => `<button ${p.single ? `data-jump-single="${esc(p.single)}"` : `data-jump="${esc(p.id)}"`} title="${esc(p.raw)}">${esc(p.name)}</button>`);
            const rest = all.length - names.length;
            const more = names.length && rest ? ` and <button data-action="show-issues">${rest} more</button>` : '';
            return `<p class="issue ${cls}">${names.length ? `${names.join(', ')}${more}: ` : ''}${names.length ? esc(text) : `<button data-action="show-issues">${esc(text)}</button>`}</p>`;
        });
    }
    function renderHome() {
        const today = new Date().toISOString().slice(0, 10);
        // Next sessions (Site › Upcoming sessions)
        const sessions = ((S.singles.schedule || {}).sessions || []).filter(x => x && (!x.date || x.date >= today))
            .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999')).slice(0, 3);
        const TAGS = { tentative: ['Not confirmed', 'tbd'], postponed: ['Postponed', ''], cancelled: ['Cancelled', 'off'] };
        const day = (d, weekday) => new Date(`${d}T12:00`).toLocaleDateString('en-GB', { weekday, day: 'numeric', month: 'long' });
        const sessHtml = sessions.map((x, i) => {
            const tag = TAGS[x.status];
            const what = `${x.title || (x.campaign ? nameOf(x.campaign) : 'Session')}${x.number != null ? `, session ${x.number}` : ''}`;
            return `<button class="sess ${i ? '' : 'next'}" data-nav="single:schedule">
                <span class="date">${x.date ? day(x.date, i ? 'short' : 'long') : 'Date to be announced'}</span>
                <span class="what">${esc(what)}</span>
                <small>${esc([x.time, x.where].filter(Boolean).join(' · '))}</small>
                ${tag ? `<span class="tag ${tag[1]}">${tag[0]}</span>` : ''}</button>`;
        }).join('') || '<p class="none">No session planned: add one in Site › Upcoming sessions.</p>';
        // Quick add
        const quick = ['session', 'npc', 'poi', 'notice', 'rumour', 'item', 'creature'].filter(t => TYPES[t]).map(t =>
            `<button class="btn" data-action="quick-new" data-type="${t}">${esc(t === 'poi' ? 'POI' : TYPES[t].label)}</button>`).join('');
        // Unsaved
        const dirty = [];
        for (const [t, d] of Object.entries(TYPES)) for (const r of S.data[t]) if (isDirtyRec(t, r)) dirty.push(`<button class="hl" data-jump="${esc(r.id)}"><span class="t ${kindCls(t, r)}">${esc(r.name || r.id)}</span><small>${esc(d.label)}</small></button>`);
        for (const [k, d] of Object.entries(SINGLES)) if (isDirtySingle(k)) dirty.push(`<button class="hl" data-nav="single:${k}"><span class="t">${esc(d.label)}</span><small>Site page</small></button>`);
        const files = dirtyFiles();
        const pics = files.filter(([p]) => p.startsWith(ICON_DIR + '/')).length;
        if (pics) dirty.push(`<button class="hl" data-nav="single:mapIcons"><span class="t">Map icon pictures</span><small>${pics}</small></button>`);
        // Problems
        const { errors, warnings } = S.issues;
        const paras = [...issueParas(errors, 'err'), ...issueParas(warnings, 'warn')];
        const issues = paras.slice(0, 5).join('') + (paras.length > 5 ? `<button class="lnk" data-action="show-issues">See all ${errors.length + warnings.length}</button>` : '');
        // The campaign of the top bar: how its last session ended, and its party
        const camp = S.data.campaign.find(c => c.id === curCampaign());
        const last = camp && S.data.session.filter(s => s.campaign === camp.id).sort((a, b) => (b.number || 0) - (a.number || 0))[0];
        const said = last ? String(last.summary || '').replace(/[*_]+/g, '').trim().split(/(?<=[.!?…])\s+/) : [];
        let end = said.pop() || '';
        while (said.length && end.length + said[said.length - 1].length < 260) end = `${said.pop()} ${end}`;
        const recap = last ? `<p class="recap"><button data-jump="${esc(last.id)}">${esc(last.name)}</button>${last.number != null ? `, session ${last.number}` : ''}.${end ? ` ${esc(end)}` : ''}</p>` : '';
        const party = camp ? (camp.party || []).map(id => S.data.hero.find(h => h.id === id)).filter(Boolean).map(h => {
            const sh = (camp.sheets || []).find(b => b && b.hero === h.id) || {};
            const what = [sh.level ? `Level ${sh.level}` : '', sh.classLine || h.raceClass].filter(Boolean).join(', ');
            return `<button class="hero-row" data-jump="${esc(h.id)}">${rowPic('hero', h)}<span><b>${esc(h.name)}</b><small>${esc(what)}</small></span></button>`;
        }).join('') : '';
        // Hidden from players: what was ticked, with how much follows it
        const hiddenOwn = [];
        for (const [t, d] of Object.entries(TYPES)) for (const r of S.data[t]) if (r.hidden === true) hiddenOwn.push({ t, d, r });
        // everything hidden along with it, at any depth (a district's POIs, their NPCs…)
        const why = new Map([...S.store.hidden].map(x => [x, hiddenWhy(x)]));
        const followers = id => [...why.keys()].filter(x => {
            for (let w = why.get(x), n = 0; w && w !== 'own' && w !== 'campaigns' && n < 50; w = why.get(w), n++) if (w === id) return true;
            return false;
        }).length;
        const hiddenHtml = hiddenOwn.slice(0, 10).map(({ t, d, r }) => {
            const n = followers(r.id);
            return `<div class="hl-row"><button class="hl" data-jump="${esc(r.id)}"><span class="t ${kindCls(t, r)}">${esc(r.name || r.id)}</span><small>${esc(d.label)}${n ? ` · +${n} with it` : ''}</small></button>
                <button class="btn sm" data-action="reveal" data-id="${esc(r.id)}" title="Show it on the site (once saved)">Reveal</button></div>`;
        }).join('') + (hiddenOwn.length > 10 ? `<p class="none">and ${hiddenOwn.length - 10} more</p>` : '');
        // Recently opened
        const recent = S.recent.map(x => ({ x, r: TYPES[x.type] && S.data[x.type].find(r => r.id === x.id) })).filter(o => o.r).slice(0, 7)
            .map(({ x, r }) => `<button class="hl" data-jump="${esc(r.id)}"><span class="t ${kindCls(x.type, r)}">${esc(r.name || r.id)}</span><small>${esc(TYPES[x.type].label)}</small></button>`).join('');
        const count = (n, word) => (n ? `${n} ${word}${n === 1 ? '' : 's'}` : '');
        // Sections with nothing to say are left out
        const sec = (title, body, note = '') => (body ? `<section><h2>${title}${note ? `<small>${note}</small>` : ''}</h2>${body}</section>` : '');
        $('#home').innerHTML = `<div class="home">
            <div>
                ${sec('Next session', sessHtml)}
                ${sec('Not saved yet', dirty.slice(0, 8).join('') + (dirty.length > 8 ? `<p class="none">and ${dirty.length - 8} more</p>` : ''), count(files.length, 'file'))}
                ${sec(camp ? `Last time in ${esc(camp.name)}` : '', recap)}
                ${sec('To check', issues, [count(errors.length, 'problem'), count(warnings.length, 'warning')].filter(Boolean).join(' · '))}
                ${sec('Hidden from players', hiddenHtml, S.store.hidden.size ? `${count(S.store.hidden.size, 'record')} off the site` : '')}
            </div>
            <div>
                ${sec('Add', `<div class="qa">${quick}</div>`)}
                ${sec(camp ? `<span>${esc(camp.partyName || 'The party')}</span>` : '', party)}
                ${sec('Opened lately', recent)}
            </div>
            <p class="home-foot">${esc(io.name())}</p></div>`;
        loadThumbs($('#home'));
    }

    /* =================================================================
       BOARDS (1): a table as a grid. Its cells are text to read; a click (or
       Tab) turns one into its control, the arrow of a row opens the full form
       beside the grid. The columns share the width of the window.
       ================================================================= */
    // The column that says the same thing as the group headings: left out while they show
    const GROUP_COL = { menuItem: 'category', shopGood: 'category', templeService: 'category', fortuneCard: 'deck', castPiece: 'pieceSet', omen: 'practice', prophecy: 'where' };
    const GRID_KINDS = ['text', 'url', 'number', 'enum', 'ref', 'boolean', 'date', 'time', 'list'];
    const G = { all: [], cols: [], size: {}, width: 0 };   // the grid on screen: its columns, the ones that fit, their widths
    function gridColumns(type) {
        const def = TYPES[type];
        const ok = f => f && GRID_KINDS.includes(f.kind) && !f.long && !f.showIf && !(f.kind === 'list' && (f.enum || f.lines));
        const keys = (def.columns || Object.keys(def.fields).filter(k => ok(def.fields[k])).slice(0, 7)).filter(k => def.fields[k] && !def.fields[k].private);
        return keys.map(k => {
            const f = def.fields[k], coin = f.kind === 'number' && /\(cp\)/.test(f.label || '');
            return {
                k, f, coin, opts: f.kind === 'enum' ? enumOpts(f) : null, label: f.short || (f.label || k).replace(' (cp)', ''),
                // changed in the full form only
                fixed: !!f.drawn || !GRID_KINDS.includes(f.kind) || (f.kind === 'list' && !!(f.enum || f.lines)),
                wide: !f.drawn && (!!f.long || !!f.lines || (f.kind === 'text' && /desc|text|effect|summary|caption/i.test(k))),
                cls: f.kind === 'boolean' ? 'c-chk' : f.kind === 'number' ? 'c-num' : '',
            };
        });
    }
    const NAME_COL = { k: 'name', f: { kind: 'text', label: 'Name' }, label: 'Name', cls: 'c-name' };
    const colByKey = k => (k === 'name' ? NAME_COL : G.all.find(c => c.k === k));
    // What a cell says, for reading, sorting and filtering
    function cellText(c, v) {
        if (v === undefined || v === null || v === '') return '';
        if (c.f.kind === 'enum') return ((c.opts || []).find(o => o.id === v) || {}).label || String(v);
        if (c.f.kind === 'ref') return nameOf(v);
        if (c.f.kind === 'refs') return (Array.isArray(v) ? v : []).map(nameOf).join(', ');
        if (c.f.kind === 'list') return (Array.isArray(v) ? v : []).join(c.f.lines ? ' / ' : ', ');
        if (c.f.kind === 'objects') return v.length ? String(v.length) : '';
        if (c.f.kind === 'boolean') return v ? 'yes' : '';
        if (c.coin) return ATH.tavern.formatCoin(v);
        if (c.f.choices) return v > 0 ? `+${v}` : String(v).replace('-', '−');
        return String(v);
    }
    function cellHtml(c, r) {
        const { k, f } = c, v = r[k];
        if (f.kind === 'boolean') return `<input type="checkbox" data-path="${pathAttr([k])}" data-kind="boolean" ${v ? 'checked' : ''} aria-label="${esc(`${f.label || k}: ${r.name || r.id}`)}">`;
        if (f.showIf && !shown(f, r)) return '';
        const text = cellText(c, v);
        if (!text) return f.required || c === NAME_COL ? '<span class="c-miss">missing</span>' : '';
        if (f.drawn) return `<svg class="c-draw" viewBox="${esc(f.drawn)}" role="img" aria-label="${esc(f.label || k)}"><path d="${esc(v)}"/></svg>`;
        if (f.color) return `<span class="c-sw" style="background:${/^#[0-9a-f]{3,8}$/i.test(v) ? v : 'none'}"></span>${esc(text)}`;
        const gone = (f.kind === 'ref' && !allIds().has(v)) || (f.kind === 'enum' && !c.opts.some(o => o.id === v));
        const tint = gone ? 'c-miss' : f.kind === 'enum' ? tintCls(f.enum, v) : f.kind === 'ref' ? recCls(v) : '';
        return `<div class="c-t ${tint}"${text.length > 90 ? ` title="${esc(text)}"` : ''}>${gone ? '⚠ ' : ''}${c.coin ? coinHtml(text) : esc(text)}</div>`;
    }
    // The control a cell turns into
    function cellControl(c, r) {
        const { k, f } = c, v = r[k], a = `data-path="${pathAttr([k])}" aria-label="${esc(`${f.label || k}: ${r.name || r.id}`)}"`;
        switch (f.kind) {
            case 'enum': return `<select ${a} data-kind="enum"><option value="">—</option>${c.opts.map(o => `<option value="${esc(o.id)}" ${o.id === v ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}${v && !c.opts.some(o => o.id === v) ? `<option value="${esc(v)}" selected>⚠ ${esc(v)}</option>` : ''}</select>`;
            case 'ref': return refSelect(f.to, v, `${a} data-kind="ref"`);
            case 'number':
                if (f.choices) return `<select ${a} data-kind="number-choice"><option value="">—</option>${f.choices.map(([n, l]) => `<option value="${n}" ${n === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
                return `<input type="number" ${a} data-kind="number" value="${v ?? ''}">${c.coin ? '<small>cp</small>' : ''}`;
            case 'date': case 'time': return `<input type="${f.kind}" ${a} data-kind="text" value="${esc(v)}">`;
            case 'list': return `<textarea rows="1" class="auto" data-oneline ${a} data-kind="csv" placeholder="a, b">${esc((Array.isArray(v) ? v : []).join(', '))}</textarea>`;
            default: return `<textarea rows="1" class="auto" ${f.long ? '' : 'data-oneline'} ${a} data-kind="text">${esc(v)}</textarea>`;
        }
    }
    function cellTd(c, r) {
        const locked = c.fixed || c.f.kind === 'boolean' || (c.f.showIf && !shown(c.f, r));
        return `<td class="${c.cls || ''}" ${locked ? '' : `data-cell="${esc(c.k)}" tabindex="0"`}>${cellHtml(c, r)}</td>`;
    }
    let cellMouse = false;
    document.addEventListener('pointerdown', () => { cellMouse = true; }, true);
    document.addEventListener('keydown', () => { cellMouse = false; }, true);
    document.addEventListener('focusin', e => {
        const td = e.target;
        if (!td.matches || !td.matches('#grid-body td[data-cell]')) return;
        const r = holderOf(td), c = colByKey(td.dataset.cell);
        if (!r || !c) return;
        td.tabIndex = -1;
        td.classList.add('c-edit');
        td.innerHTML = cellControl(c, r);
        const ctl = td.firstElementChild;
        ctl._was = r[c.k];
        ctl.focus();
        if (ctl.tagName === 'TEXTAREA') autosize(ctl);
        if (ctl.select) { if (cellMouse && ctl.tagName === 'TEXTAREA') ctl.setSelectionRange(ctl.value.length, ctl.value.length); else ctl.select(); }
    });
    function cellClose(td) {
        const r = holderOf(td), c = colByKey(td.dataset.cell);
        td.classList.remove('c-edit');
        td.tabIndex = 0;
        if (r && c) td.innerHTML = cellHtml(c, r);
    }
    document.addEventListener('focusout', e => {
        const td = e.target.closest && !e.target.matches('td') && e.target.closest('#grid-body td[data-cell]');
        // (later: the focus has moved by then; it stays in the cell when only the window lost it)
        if (td) setTimeout(() => { if (td.isConnected && !td.contains(document.activeElement)) cellClose(td); });
    });
    function cellCancel(td) {
        const r = holderOf(td), k = td.dataset.cell, ctl = $('input, select, textarea', td);
        if (!r || !ctl) return;
        if (ctl._was === undefined) delete r[k]; else r[k] = ctl._was;
        $('.open', td.parentElement).focus();
        edited(false);
        if (r.id === S.sel) renderEditor();
    }
    const flagsHtml = (type, r) => {
        const bad = recordErrors(type, r.id).length;
        return `${hiddenTag(r.id)}${isDirtyRec(type, r) ? '<span class="dot" title="Unsaved changes"></span>' : ''}${bad ? ` <span class="bad" title="${bad} problem${bad === 1 ? '' : 's'}">${bad}</span>` : ''}`;
    };
    function gridRow(type, r, cols) {
        const on = r.id === S.sel;
        return `<tr class="rw ${on ? 'on' : ''} ${isHiddenId(r.id) ? 'is-hidden' : ''}" data-rec="${esc(r.id)}">
            <td class="c-open">${bulkTick(r.id)}<button class="open" data-select="${esc(r.id)}" title="Open or close the full form" aria-label="Full form of ${esc(r.name || r.id)}"><span class="material-symbols-outlined">${on ? 'close' : 'chevron_right'}</span></button></td>
            ${cellTd(NAME_COL, r)}${cols.map(c => cellTd(c, r)).join('')}
            <td class="flags">${flagsHtml(type, r)}</td></tr>`;
    }
    /* The filters: one choice per column of links, choices or tags that has several values */
    const NONE = ' none';
    const cellValues = (c, r) => { const v = r[c.k], a = (Array.isArray(v) ? v : [v]).filter(x => x !== undefined && x !== null && x !== ''); return a.length ? a : [NONE]; };
    function gridFilters(type) {
        const recs = S.data[type];
        if (recs.length < 12) return [];
        return G.all.filter(c => ['enum', 'ref', 'refs'].includes(c.f.kind) || (c.f.kind === 'list' && !c.f.lines && c.k === 'tags')).map(c => {
            const n = new Map();
            recs.forEach(r => cellValues(c, r).forEach(v => n.set(v, (n.get(v) || 0) + 1)));
            const name = v => (v === NONE ? '(none)' : c.f.kind === 'list' ? v : c.f.kind === 'enum' ? cellText(c, v) : nameOf(v));
            const rank = v => (v === NONE ? 1e9 : c.opts ? c.opts.findIndex(o => o.id === v) : 0);
            return { c, opts: [...n].sort((a, b) => rank(a[0]) - rank(b[0]) || name(a[0]).localeCompare(name(b[0]))).map(([v, k]) => ({ v, label: `${name(v)} (${k})` })) };
        }).filter(x => x.opts.length > 1).slice(0, 4);
    }
    const gridActive = type => !!(S.gridSort[type] || (S.gridQ[type] || '').trim() || Object.values(S.gridF[type] || {}).some(Boolean));
    function gridGroups(type, cols) {
        const q = (S.gridQ[type] || '').trim().toLowerCase();
        const only = Object.entries(S.gridF[type] || {}).filter(([k, v]) => v && colByKey(k));
        const match = r => only.every(([k, v]) => cellValues(colByKey(k), r).includes(v))
            && (!q || [r.id, r.name, ...(r.aliases || []), ...cols.map(c => cellText(c, r[c.k])), ...Object.values(r).filter(v => typeof v === 'string')]
                .some(v => String(v || '').toLowerCase().includes(q)));
        const sort = S.gridSort[type];
        const col = sort && colByKey(sort.key);
        if (col) {
            // a choice sorts in the order of its list (Squalid, Poor… ; Common, Uncommon…)
            const val = r => {
                const v = r[col.k];
                if (col.f.kind === 'number' || col.f.kind === 'objects') { const n = col.f.kind === 'number' ? v : (v || []).length; return typeof n === 'number' ? n : null; }
                if (col.opts) { const i = col.opts.findIndex(o => o.id === v); return i < 0 ? null : i; }
                return cellText(col, v).toLowerCase() || null;
            };
            const recs = S.data[type].filter(match).sort((a, b) => {
                const x = val(a), y = val(b);
                if (x === null || y === null) return (x === null) - (y === null);   // empty cells last, either way
                return (typeof x === 'string' ? x.localeCompare(y) : x - y) * sort.dir;
            });
            return recs.length ? [{ label: '', recs }] : [];
        }
        return orderedRecords(type).map(g => ({ ...g, recs: g.recs.filter(match) })).filter(g => g.recs.length);
    }
    /* Widths: each column asks for what its texts need, between its longest word and one line;
       the long texts take what is left, and wrap. With a form open beside, the last columns
       that don't fit are left out (they are in the form); otherwise the grid scrolls. */
    const gridPen = document.createElement('canvas').getContext('2d');
    function gridMeasure(type) {
        const width = (t, bold) => { gridPen.font = `${bold ? 600 : 400} 14px Manrope, system-ui, sans-serif`; return gridPen.measureText(t).width; };
        const word = (t, bold) => Math.max(0, ...t.split(/[\s/]+/).map(w => width(w, bold)));
        G.size = {};
        for (const c of [NAME_COL, ...G.all]) {
            const texts = S.data[type].map(r => cellText(c, r[c.k])).filter(Boolean), bold = c === NAME_COL, pad = 22;
            const head = word(c.label, true) * .86 + pad + 14;
            if (c.f.drawn || c.f.kind === 'boolean') { G.size[c.k] = [head, head]; continue; }
            const lens = texts.map(t => width(t, bold)).sort((a, b) => a - b), one = (lens[Math.floor(lens.length * .95)] || 0) + pad + (c.f.color ? 20 : 0);
            if (c.f.kind === 'number') { const w = Math.max(head, (lens[lens.length - 1] || 0) + pad, c.coin ? 88 : 50); G.size[c.k] = [w, w]; continue; }
            const min = Math.max(head, Math.min(150, Math.max(0, ...texts.map(t => word(t, bold))) + pad));
            G.size[c.k] = c.wide ? [Math.max(min, Math.min(one, 160)), Math.max(min, Math.min(one, 420))] : [Math.max(min, bold ? 124 : 0), Math.max(min, bold ? 124 : 0, Math.min(one, 230))];
        }
    }
    function gridFit() {
        const type = S.view.key, room = $('#board').clientWidth - 12 - (S.bulk.on ? 74 : 46) - 44;
        let cols = G.all.filter(c => S.gridSort[type] || c.k !== GROUP_COL[type]);
        const sum = i => [NAME_COL, ...cols].reduce((n, c) => n + G.size[c.k][i], 0);
        if (S.sel) while (cols.length > 1 && sum(0) > room) cols = cols.slice(0, -1);
        const min = sum(0), nat = sum(1), part = nat <= room ? 1 : Math.max(0, (room - min) / (nat - min || 1));
        // (when it scrolls anyway, the long texts are given a readable width)
        const w = [NAME_COL, ...cols].map(c => (c.wide && min > room ? Math.min(240, G.size[c.k][1]) : G.size[c.k][0]) + (G.size[c.k][1] - G.size[c.k][0]) * part);
        const wide = cols.filter(c => c.wide), spare = Math.max(0, room - nat);
        cols.forEach((c, i) => { if (c.wide) w[i + 1] = Math.min(640, w[i + 1] + spare / wide.length); });
        const same = cols.map(c => c.k).join() === G.cols.map(c => c.k).join();
        G.cols = cols;
        G.widths = w.map(Math.round);
        return same;
    }
    function gridWidths() {
        const open = S.bulk.on ? 74 : 46, need = G.widths.reduce((a, b) => a + b, 0) + open + 44;
        $('#board .grid-t').style.minWidth = `${need}px`;
        $('#grid-cols').innerHTML = `<col style="width:${open}px">${G.widths.map(w => `<col style="width:${w}px">`).join('')}<col>`;
    }
    // The group headings stick under the column headings, which may take two lines
    const gridHeadHeight = () => $('#board .grid-t').style.setProperty('--th-h', `${$('#grid-head').offsetHeight}px`);
    const boardSize = new ResizeObserver(() => {
        const w = $('#board').clientWidth;
        if (!w || w === G.width || !$('#grid-body') || !isBoard() || S.view.kind === 'single') return;
        G.width = w;
        if (gridFit()) { gridWidths(); gridHeadHeight(); return; }
        renderGridHead(); renderGridBody();
        const on = $('#grid-body tr.on'); if (on) on.scrollIntoView({ block: 'nearest' });
    });
    function renderGrid() {
        const type = S.view.key, def = TYPES[type];
        G.all = gridColumns(type);
        gridMeasure(type);
        G.width = $('#board').clientWidth;
        gridFit();
        const f = S.gridF[type] || {}, filters = gridFilters(type);
        const focused = document.activeElement && document.activeElement.id === 'grid-q';
        $('#board').innerHTML = `
            <div class="bd-head">
                <div class="bd-title">
                    <h2 title="${esc(def.file)}">${esc(def.plural || def.label)}</h2>${def.dmOnly ? '<p class="lead">DM only: never on the site</p>' : ''}</div>
                <div class="search"><span class="material-symbols-outlined">search</span><input id="grid-q" value="${esc(S.gridQ[type] || '')}" placeholder="Search the rows…" aria-label="Search the rows" autocomplete="off"></div>
                ${def.dmOnly ? '<button class="btn" data-action="backups" title="The dated copies kept on this PC at each save">Backups</button>' : ''}
                <button class="btn ${S.bulk.on ? 'on' : ''}" data-action="bulk-mode" title="Tick rows to change them all at once">Select</button>
                <button class="btn" data-action="new" title="New ${lc(esc(def.label))}">+ Row</button>
            </div>
            <div class="bd-filters">${filters.map(({ c, opts }) => `<label>${esc(c.f.label)}
                <select data-grid-f="${esc(c.k)}"><option value="">All</option>${opts.map(o => `<option value="${esc(o.v)}" ${f[c.k] === o.v ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select></label>`).join('')}
                <button class="btn sm" id="grid-reset" data-action="grid-reset" title="No search, no filter, no sorting">Show all</button>
                <button class="btn sm" id="grid-foldall" data-action="grid-foldall"></button></div>
            <div class="bd-scroll" id="grid-scroll">
                <table class="grid-t ${S.bulk.on ? 'bulk' : ''}"><colgroup id="grid-cols"></colgroup><thead id="grid-head"></thead><tbody id="grid-body"></tbody></table>
            </div>
            <div class="bd-foot" id="grid-foot"></div>`;
        renderGridHead();
        renderGridBody();
        if (focused) { const i = $('#grid-q'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
    }
    function renderGridHead() {
        const sort = S.gridSort[S.view.key] || {};
        gridWidths();
        $('#grid-head').innerHTML = `<tr><th scope="col" aria-label="Open"></th>${[NAME_COL, ...G.cols].map(c => `<th scope="col" class="${c.cls || ''}" ${sort.key === c.k ? `aria-sort="${sort.dir > 0 ? 'ascending' : 'descending'}"` : ''}><button data-action="grid-sort" data-key="${esc(c.k)}" title="${esc(c.f.label || c.k)} (click to sort)">${esc(c.label)}${sort.key === c.k ? `<span class="material-symbols-outlined">${sort.dir > 0 ? 'arrow_upward' : 'arrow_downward'}</span>` : ''}</button></th>`).join('')}<th scope="col" aria-label="State"></th></tr>`;
        gridHeadHeight();
    }
    /* A long table with groups (decks, shelves…) opens as the list of its headings; a click unfolds
       one. A search or a filter shows what it found, unfolded. */
    const gridFolds = type => S.data[type].length > 30 && !S.gridSort[type] && !!listGroup(type, S.data[type][0]);
    const gridOpen = type => S.gridOpen[type] || (S.gridOpen[type] = new Set());
    const groupKey = (type, r) => (listGroup(type, r) || { key: '' }).key;
    function renderGridBody() {
        const type = S.view.key, cols = G.cols;
        const groups = gridGroups(type, G.all), folds = gridFolds(type) && !gridActive(type), open = gridOpen(type);
        const shut = g => folds && !open.has(g.key);
        const count = groups.reduce((n, g) => n + g.recs.length, 0), total = S.data[type].length;
        const span = cols.length + 3, out = G.all.length - cols.length - (GROUP_COL[type] && !S.gridSort[type] ? 1 : 0);
        $('#grid-body').innerHTML = groups.map(g => `${g.label ? `<tr class="gr"><td colspan="${span}"><span class="gr-l">${folds ? `<button data-action="grid-fold" data-key="${esc(g.key)}" aria-expanded="${!shut(g)}"><span class="material-symbols-outlined">${shut(g) ? 'chevron_right' : 'expand_more'}</span>${esc(g.label)} <small>${g.recs.length}</small></button>` : `${esc(g.label)} <small>${g.recs.length}</small>`}</span></td></tr>` : ''}${shut(g) ? '' : g.recs.map(r => gridRow(type, r, cols)).join('')}`).join('')
            || `<tr><td colspan="${span}" class="empty">${gridActive(type) && total ? 'No row matches.' : 'Nothing yet: click + Row.'}</td></tr>`;
        $('#grid-reset').hidden = !gridActive(type);
        const all = $('#grid-foldall'), some = groups.some(shut);
        all.hidden = !folds; all.textContent = some ? 'Unfold all' : 'Fold all'; all.dataset.open = some ? '1' : '';
        $('.bd-filters').hidden = !$('.bd-filters select') && !gridActive(type) && !folds;
        $$('.bd-filters select').forEach(s => s.classList.toggle('on', !!s.value));
        $('#grid-foot').textContent = `${count === total ? `${total} row${total === 1 ? '' : 's'}` : `${count} of ${total} rows`} · ${out > 0 && S.sel ? `${out} more column${out === 1 ? '' : 's'} when the form is closed` : 'click a cell to change it, the arrow for the full form, a heading to sort'}`;
    }
    // A board already on screen: only the open record changes (the scroll stays)
    function renderBoard(force) {
        const key = `${S.view.kind}:${S.view.key}`;
        if (!force && S.boardShown === key) { boardSelection(); return; }
        const sc = $('#board .bd-scroll'), top = S.boardShown === key && sc ? sc.scrollTop : 0;
        if (S.view.kind === 'single') renderIconBoard(); else renderGrid();
        S.boardShown = key;
        const sc2 = $('#board .bd-scroll'); if (sc2) sc2.scrollTop = top;
        boardSelection();
        if (S.view.kind !== 'single') boardSize.observe($('#board'));
    }
    function boardSelection() {
        // the open record's group is unfolded
        const type = S.view.key, r = S.view.kind === 'type' && S.sel && S.data[type].find(x => x.id === S.sel);
        if (r && $('#grid-body') && gridFolds(type) && !gridOpen(type).has(groupKey(type, r))) { gridOpen(type).add(groupKey(type, r)); renderGridBody(); }
        $$('#board [data-rec]').forEach(tr => {
            const on = tr.dataset.rec === S.sel;
            tr.classList.toggle('on', on);
            const ic = $('.open .material-symbols-outlined', tr); if (ic) ic.textContent = on ? 'close' : 'chevron_right';
        });
        $$('#board [data-icon]').forEach(t => { t.classList.toggle('on', t.dataset.icon === S.sel); t.setAttribute('aria-pressed', t.dataset.icon === S.sel); });
        const on = $('#board [data-rec].on, #board [data-icon].on'); if (on) on.scrollIntoView({ block: 'nearest' });
    }
    // After an edit: the rows' marks, and the open record's row (edited in the form) unless typing in it
    function syncBoard() {
        if (S.view.kind === 'single') { renderIconGallery(); return; }
        const type = S.view.key, cols = G.cols;
        $$('#grid-body tr.rw').forEach(tr => {
            const r = S.data[type].find(x => x.id === tr.dataset.rec);
            if (!r) return;
            if (r.id === S.sel && !tr.contains(document.activeElement)) {
                const t = document.createElement('tbody'); t.innerHTML = gridRow(type, r, cols); tr.replaceWith(t.firstElementChild);
            } else $('.flags', tr).innerHTML = flagsHtml(type, r);
        });
    }

    /* =================================================================
       BOARDS (2): the map icons (Site › Map icons). The pictures are
       images/atlas_icons/<id>.svg; data/map-icons.json lists them with a
       name and the icon of the places' cards. New pictures are kept in
       S.assets and written on save, like everything else.
       ================================================================= */
    const ICON_DIR = 'images/atlas_icons';
    const iconSrc = id => `${ICON_DIR}/${id}.svg`;
    function iconList() {
        if (!S.singles.mapIcons) S.singles.mapIcons = {};
        const m = S.singles.mapIcons;
        if (!Array.isArray(m.icons)) m.icons = [];
        return m.icons;
    }
    const iconIds = () => [...new Set([...iconList().map(i => i && i.id).filter(Boolean), ...(S.icons || [])])].sort();
    const iconName = id => { const ic = iconList().find(i => i && i.id === id); return (ic && ic.label) || id; };
    const humanize = id => String(id || '').replace(/[-_]+/g, ' ').trim().replace(/^./, c => c.toUpperCase());
    const iconUsers = id => PLACE_TYPES.flatMap(t => S.data[t].filter(r => r.map && r.map.icon === id));
    // The pictures in the folder (null when it can't be listed: test mode)
    async function listIcons() {
        S.icons = null;
        if (!io.list) return;
        try {
            const names = await io.list(ICON_DIR);
            S.icons = names ? names.filter(n => n.endsWith('.svg')).map(n => n.slice(0, -4)) : null;
        } catch (e) { S.icons = null; }
    }
    const iconOnDisk = id => (S.icons ? S.icons.includes(id) : S.loadedIcons.has(id));

    function renderIconBoard() {
        $('#board').innerHTML = `
            <div class="bd-head">
                <div class="bd-title">
                    <h2 title="${ICON_DIR}/, data/map-icons.json">Map icons</h2></div>
                <div class="search"><span class="material-symbols-outlined">filter_list</span><input id="icon-q" value="${esc(S.iconQ || '')}" placeholder="Filter icons…" aria-label="Filter icons" autocomplete="off"></div>
                <button class="btn" data-action="icon-new">+ New icon</button>
            </div>
            <div class="bd-scroll" id="icon-drop"><div class="icon-gal" id="icon-gal"></div></div>
            <div class="bd-foot">Drop an SVG or PNG on this page to add it · a pin picks its icon in Atlas › a place › Map · new pictures are written when you save</div>`;
        renderIconGallery();
    }
    function renderIconGallery() {
        const gal = $('#icon-gal');
        if (!gal) return;
        const q = (S.iconQ || '').trim().toLowerCase();
        const all = iconList().filter(i => i && i.id);
        const list = all.filter(i => !q || [i.id, i.label].some(v => String(v || '').toLowerCase().includes(q)));
        const listed = new Set(all.map(i => i.id));
        const stray = (S.icons || []).filter(id => !listed.has(id) && (!q || id.includes(q)));
        const tile = ic => {
            const n = iconUsers(ic.id).length;
            return `<button class="icon-tile ${ic.id === S.sel ? 'on' : ''}" data-icon="${esc(ic.id)}" aria-pressed="${ic.id === S.sel}">
                <span class="pinp"><img data-thumb="${esc(iconSrc(ic.id))}" alt=""></span><b>${esc(ic.label || ic.id)}</b><small>${esc(ic.id)}.svg</small>
                <span class="use ${n ? '' : 'zero'}">${n ? `${n} pin${n === 1 ? '' : 's'}` : 'Not used yet'}</span></button>`;
        };
        gal.innerHTML = `${q ? '' : `<button class="icon-tile new" data-action="icon-new"><span class="material-symbols-outlined">add_photo_alternate</span><b>New icon</b><small>SVG or PNG</small></button>`}
            ${list.map(tile).join('')}
            ${stray.length ? `<p class="gal-h">In the folder but not in the list</p>${stray.map(id => `<button class="icon-tile stray" data-action="icon-adopt" data-id="${esc(id)}" title="Add it to the list">
                <span class="pinp"><img data-thumb="${esc(iconSrc(id))}" alt=""></span><b>${esc(id)}</b><span class="stray-tag">+ Add to the list</span></button>`).join('')}` : ''}
            ${q && !list.length && !stray.length ? '<p class="gal-h">No match.</p>' : ''}`;
        loadThumbs();
    }
    // The open icon, beside the gallery
    function renderIconDetail() {
        const ed = $('#editor');
        const icons = iconList(), i = icons.findIndex(x => x && x.id === S.sel);
        if (i < 0) { ed.innerHTML = ''; S.sel = null; $('#app').classList.toggle('no-sel', true); return; }
        const ic = icons[i], users = iconUsers(ic.id), src = iconSrc(ic.id);
        const pending = typeof S.assets[src] === 'string' && S.base[src] !== S.assets[src];
        const pin = cls => `<span class="pinp ${cls}"><img data-thumb="${esc(src)}" alt=""></span>`;
        ed.innerHTML = `
            <div class="ed-head"><div class="ed-top">
                <div class="ed-title"><h2><span id="ed-title">${esc(ic.label || ic.id)}</span><span class="dot" id="ed-dirty" hidden title="Unsaved changes"></span></h2><code>${esc(src)}${pending ? ' · new picture, written on save' : ''}</code></div>
                <div class="ed-actions"><button class="btn icon" data-action="close-sel" title="Close (Esc)" aria-label="Close"><span class="material-symbols-outlined">close</span></button></div>
            </div></div>
            <div class="ed-wrap no-side"><div class="form">
                <section class="sec"><header class="sec-head"><h3>As the site shows it</h3></header>
                    <div class="sec-body"><div class="pin-row">
                        ${pin('lg')}${pin('lg danger')}<span class="on-map" title="On a map">${pin('sm')}</span>
                        <span class="icon-prev material-symbols-outlined" data-card-prev title="On the back of the places’ cards">${esc(ic.cardIcon || 'location_on')}</span>
                    </div>
                    <p class="help" style="margin-top:10px">Gold pin · red for a dangerous place · on a map · the card icon.</p>
                    <div class="row wrap"><button class="btn" data-action="icon-replace">Replace the picture…</button></div></div></section>
                <section class="sec"><header class="sec-head"><h3>Details</h3></header>
                    <div class="sec-body"><div class="grid">
                        <div class="fld w-6"><label for="ic-label">Name</label><input id="ic-label" data-path="${pathAttr(['icons', i, 'label'])}" data-kind="text" value="${esc(ic.label)}" placeholder="${esc(humanize(ic.id))}"><p class="help">How the icon picker names it.</p></div>
                        <div class="fld w-6"><label for="ic-id">File name</label><div class="row"><input id="ic-id" value="${esc(ic.id)}" readonly><button class="btn" data-action="icon-rename">Rename…</button></div><p class="help">What a pin stores. Renaming updates every pin.</p></div>
                        <div class="fld w-12"><label for="ic-card">Card icon</label>${controlHtml({ kind: 'text', icon: true }, ic.cardIcon, ['icons', i, 'cardIcon'], 'ic-card')}
                            <p class="help">A Material Symbols name (fonts.google.com/icons) for the back of the places’ cards in the Atlas list pages. Empty = location_on.</p></div>
                    </div></div></section>
                <section class="sec"><header class="sec-head"><h3>Pins using it <span class="muted" style="font:500 13px Manrope">${users.length}</span></h3></header>
                    <div class="sec-body">${users.length ? chips(users.map(r => S.store.get(r.id)).filter(Boolean)) : '<p class="help">No pin uses it yet: pick it in a place’s Map section.</p>'}
                    <div class="row wrap"><button class="btn danger" data-action="icon-delete">Delete this icon</button></div></div></section>
            </div></div>`;
        loadThumbs();
        updateHeader();
    }
    // The icon of a map pin, chosen in a grid of the icons
    function iconPicker(path) {
        const rec = curRecord(), cur = getAt(rec, path);
        const dlg = modal(`<h3>Pin icon</h3>
            <div class="search"><span class="material-symbols-outlined">search</span><input id="ip-q" placeholder="Find an icon…" autocomplete="off" aria-label="Find an icon"></div>
            <div class="ip-grid" id="ip-grid"></div>
            <div class="foot"><button class="btn" data-action="go-icons" style="margin-right:auto">Manage the icons</button>
                <button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" id="ip-new">+ New icon…</button></div>`, 'wide');
        const grid = $('#ip-grid', dlg), qIn = $('#ip-q', dlg);
        const draw = () => {
            const q = qIn.value.trim().toLowerCase();
            const ids = iconIds().filter(id => !q || id.includes(q) || iconName(id).toLowerCase().includes(q));
            grid.innerHTML = (q ? '' : `<button class="ip-i none-i ${cur ? '' : 'on'}" data-pick="">No icon</button>`)
                + ids.map(id => `<button class="ip-i ${id === cur ? 'on' : ''}" data-pick="${esc(id)}" title="${esc(id)}.svg"><span class="pinp sm"><img data-thumb="${esc(iconSrc(id))}" alt=""></span><span>${esc(iconName(id))}</span></button>`).join('')
                || '<p class="muted">No match.</p>';
            loadThumbs();
        };
        const pick = id => { setAt(rec, path, id || undefined); closeModal(); edited(true); };
        qIn.addEventListener('input', draw);
        qIn.addEventListener('keydown', e => { if (e.key === 'Enter') { const b = $('[data-pick]', grid); if (b) pick(b.dataset.pick); } });
        grid.addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (b) pick(b.dataset.pick); });
        $('#ip-new', dlg).addEventListener('click', () => { closeModal(); newIconDialog({ onDone: id => { setAt(rec, path, id); edited(true); } }); });
        draw(); qIn.focus();
    }

    /* ---------- pictures: an SVG made safe, or a PNG / WebP wrapped in an SVG ---------- */
    const SVG_NS = 'http://www.w3.org/2000/svg';
    function cleanSvg(text) {
        text = String(text || '').trim().replace(/^<\?xml[^>]*>\s*/i, '').replace(/<!DOCTYPE[^>]*>\s*/i, '');
        if (!/<svg[\s>]/i.test(text)) return { error: 'That is not SVG code: it should start with <svg and end with </svg>.' };
        if (!/xmlns\s*=\s*["']http:\/\/www\.w3\.org\/2000\/svg["']/.test(text)) text = text.replace(/<svg(?=[\s>])/i, `<svg xmlns="${SVG_NS}"`);
        if (/xlink:/.test(text) && !/xmlns:xlink/.test(text)) text = text.replace(/<svg(?=[\s>])/i, '<svg xmlns:xlink="http://www.w3.org/1999/xlink"');
        const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
        const root = doc.documentElement;
        if (!root || doc.getElementsByTagName('parsererror').length || root.localName !== 'svg') return { error: 'That SVG could not be read (is all of it pasted?).' };
        root.querySelectorAll('script, foreignObject, iframe, object, embed, audio, video').forEach(n => n.remove());
        for (const el of [root, ...root.querySelectorAll('*')]) {
            for (const a of [...el.attributes]) {
                const n = a.name.toLowerCase(), v = a.value.trim();
                if (n.startsWith('on')) el.removeAttribute(a.name);
                else if ((n === 'href' || n === 'xlink:href') && !v.startsWith('#') && !/^data:image\/(png|jpe?g|webp|gif);/i.test(v)) el.removeAttribute(a.name);
            }
        }
        let vb = (root.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
        if (vb.length !== 4 || vb.some(n => !isFinite(n)) || vb[2] <= 0 || vb[3] <= 0) {
            const w = parseFloat(root.getAttribute('width')), h = parseFloat(root.getAttribute('height'));
            if (!(w > 0 && h > 0)) return { error: 'The SVG has no size: it needs a viewBox (or a width and a height).' };
            vb = [0, 0, w, h];
            root.setAttribute('viewBox', vb.join(' '));
        }
        root.removeAttribute('style');
        root.setAttribute('width', String(vb[2]));
        root.setAttribute('height', String(vb[3]));
        const out = new XMLSerializer().serializeToString(root);
        if (out.length > 400000) return { error: 'That SVG is very heavy (over 400 KB): simplify it, or pick another.' };
        return { svg: out, note: Math.abs(vb[2] - vb[3]) > Math.max(vb[2], vb[3]) * 0.05 ? 'It is not square: it is fitted inside the pin.' : '' };
    }
    async function rasterSvg(file) {
        const url = URL.createObjectURL(file);
        try {
            const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('That picture could not be opened.')); i.src = url; });
            const k = Math.min(1, 256 / Math.max(img.naturalWidth, img.naturalHeight));
            const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
            const c = document.createElement('canvas'); c.width = w; c.height = h;
            const g = c.getContext('2d'); g.drawImage(img, 0, 0, w, h);
            const px = g.getImageData(0, 0, w, h).data;
            let clear = 0; for (let i = 3; i < px.length; i += 4) if (px[i] < 250) clear++;
            const data = c.toDataURL('image/png');
            return {
                svg: `<svg xmlns="${SVG_NS}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><image width="${w}" height="${h}" href="${data}"/></svg>`,
                note: clear < (w * h) / 50 ? 'It has no transparent background, so the pin shows a filled square: an SVG or a cut-out PNG looks better.' : '',
            };
        } catch (e) { return { error: e.message }; }
        finally { URL.revokeObjectURL(url); }
    }
    // New icon (or a new picture for one: replace = its id)
    function newIconDialog({ replace = null, file = null, onDone = null } = {}) {
        const ic = replace ? iconList().find(i => i.id === replace) : null;
        const dlg = modal(`<h3>${ic ? `New picture for “${esc(ic.label || ic.id)}”` : 'New map icon'}</h3>
            <div class="ni">
                <div class="stack" style="align-items:stretch;gap:12px">
                    <div class="seg big" role="tablist"><button class="on" data-src="file" role="tab" aria-selected="true">Upload a file</button><button data-src="code" role="tab" aria-selected="false">Paste SVG code</button></div>
                    <div id="ni-file"><label class="drop" id="ni-drop" tabindex="0"><input type="file" id="ni-input" accept=".svg,image/svg+xml,.png,image/png,.webp,image/webp" hidden>
                        <span class="material-symbols-outlined">upload_file</span><span><b>Choose a picture</b> or drop it here</span>
                        <small>SVG works best: one shape on a transparent background. A PNG or WebP cut-out works too.</small></label></div>
                    <div id="ni-code" hidden><textarea id="ni-svg" class="mono" rows="6" placeholder="&lt;svg viewBox=&quot;0 0 512 512&quot;&gt;…&lt;/svg&gt;" aria-label="SVG code"></textarea></div>
                    <p class="ni-msg" id="ni-msg"></p>
                    ${ic ? '' : `<div class="grid">
                        <div class="fld w-6"><label for="ni-name">Name</label><input id="ni-name" placeholder="Watchtower" autocomplete="off"></div>
                        <div class="fld w-6"><label for="ni-id">File name</label><input id="ni-id" placeholder="watchtower" autocomplete="off"><p class="help">Lowercase letters, digits, - and _.</p></div>
                        <div class="fld w-12"><label for="ni-card">Card icon <span class="muted">(optional)</span></label><div class="row"><span class="icon-prev material-symbols-outlined" id="ni-card-prev">location_on</span><input id="ni-card" placeholder="location_on" autocomplete="off"></div>
                            <p class="help">A Material Symbols name, for the back of the places’ cards.</p></div>
                    </div>`}
                    <p class="help">Tip: game-icons.net has thousands of free icons in the style of the existing pins (CC BY 3.0: credit the author).</p>
                </div>
                <div class="ni-prev">
                    <span class="pinp lg missing" id="ni-p1"><img alt=""></span>
                    <span class="pinp danger missing" id="ni-p2"><img alt=""></span>
                    <span class="on-map"><span class="pinp sm missing" id="ni-p3"><img alt=""></span></span>
                    <p>As on the site: a gold pin, a red one for a dangerous place, and on a map.</p>
                </div>
            </div>
            <p class="err" id="ni-err"></p>
            <div class="foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" id="ni-ok" disabled>${ic ? 'Use this picture' : 'Add the icon'}</button></div>`, 'wide');
        let svg = null, idTouched = false, url = '';
        const $d = s => $(s, dlg);
        const msg = (t, cls = '') => { $d('#ni-msg').textContent = t; $d('#ni-msg').className = 'ni-msg ' + cls; };
        const show = () => {
            if (url) URL.revokeObjectURL(url);
            url = svg ? URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })) : '';
            ['#ni-p1', '#ni-p2', '#ni-p3'].forEach(s => { const p = $d(s); p.classList.toggle('missing', !svg); $('img', p).src = url || 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'; });
            $d('#ni-ok').disabled = !svg;
        };
        const take = r => { if (r.error) { svg = null; msg(r.error, 'bad'); } else { svg = r.svg; msg(`Ready (${(svg.length / 1024).toFixed(1)} KB).${r.note ? ' ' + r.note : ''}`, r.note ? '' : 'ok'); } show(); };
        const nameFrom = stem => {
            if (ic) return;
            const n = $d('#ni-name');
            if (!n.value.trim()) n.value = humanize(slug(stem) || stem);
            if (!idTouched) $d('#ni-id').value = slug(stem);
        };
        const takeFile = async f => {
            if (!f) return;
            nameFrom(f.name.replace(/\.[^.]+$/, ''));
            if (/\.svg$/i.test(f.name) || f.type === 'image/svg+xml') take(cleanSvg(await f.text()));
            else if (/^image\/(png|webp|jpeg|gif)$/.test(f.type)) take(await rasterSvg(f));
            else msg('Use an SVG, PNG or WebP picture.', 'bad');
        };
        $$('.seg button', dlg).forEach(b => b.addEventListener('click', () => {
            $$('.seg button', dlg).forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); });
            $d('#ni-file').hidden = b.dataset.src !== 'file'; $d('#ni-code').hidden = b.dataset.src !== 'code';
            if (b.dataset.src === 'code') $d('#ni-svg').focus();
        }));
        $d('#ni-input').addEventListener('change', e => takeFile(e.target.files[0]));
        const drop = $d('#ni-drop');
        drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $d('#ni-input').click(); } });
        drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
        drop.addEventListener('dragleave', () => drop.classList.remove('over'));
        drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); takeFile(e.dataTransfer.files[0]); });
        let ct = null;
        $d('#ni-svg').addEventListener('input', e => { clearTimeout(ct); ct = setTimeout(() => (e.target.value.trim() ? take(cleanSvg(e.target.value)) : (svg = null, msg(''), show())), 250); });
        if (!ic) {
            $d('#ni-name').addEventListener('input', e => { if (!idTouched) $d('#ni-id').value = slug(e.target.value); });
            $d('#ni-id').addEventListener('input', () => { idTouched = true; });
            $d('#ni-card').addEventListener('input', e => { $d('#ni-card-prev').textContent = e.target.value.trim() || 'location_on'; });
        }
        $d('#ni-ok').addEventListener('click', () => {
            if (!svg) return;
            const err = t => { $d('#ni-err').textContent = t; };
            let id = replace;
            if (!ic) {
                id = $d('#ni-id').value.trim();
                if (!id) return err('Give it a file name.');
                if (!ID_RE.test(id)) return err('The file name may contain lowercase letters, digits, - and _ only.');
                if (iconIds().includes(id)) return err(`“${id}” is already an icon: choose another file name, or replace that icon’s picture.`);
            }
            const path = iconSrc(id);
            S.assets[path] = svg; S.removals.delete(path); S.thumbs.delete(path);
            if (url) URL.revokeObjectURL(url);
            closeModal();
            if (ic) { edited(true); toast('Picture replaced — not saved yet'); return; }
            const rec = { id, label: $d('#ni-name').value.trim() || humanize(id) };
            const card = $d('#ni-card').value.trim(); if (card) rec.cardIcon = card;
            iconList().push(rec);
            rebuild();
            S.boardShown = null; // the gallery gets its new tile
            if (onDone) onDone(id);
            else select({ kind: 'single', key: 'mapIcons' }, id);
            refreshChrome();
            toast(`Icon “${rec.label}” added — not saved yet`);
        });
        if (file) takeFile(file);
        else setTimeout(() => drop.focus(), 30);
    }
    function renameIcon() {
        const ic = iconList().find(i => i && i.id === S.sel);
        if (!ic) return;
        const dlg = modal(`<h3>Rename “${esc(ic.id)}.svg”</h3><p>The picture gets the new name and every pin using it follows, when you save.</p>
            <div class="fld"><label for="ri-id">New file name</label><input id="ri-id" value="${esc(ic.id)}" autocomplete="off"></div><p id="ri-err" class="err"></p>
            <div class="foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" id="ri-ok">Rename</button></div>`);
        const input = $('#ri-id', dlg);
        input.select();
        const go = async () => {
            const to = input.value.trim(), from = ic.id;
            if (to === from) { closeModal(); return; }
            const err = !ID_RE.test(to) ? 'Lowercase letters, digits, - and _ only.' : iconIds().includes(to) ? `“${to}” is already an icon.` : '';
            if (err) { $('#ri-err', dlg).textContent = err; return; }
            const oldPath = iconSrc(from), newPath = iconSrc(to);
            const text = typeof S.assets[oldPath] === 'string' ? S.assets[oldPath] : await io.read(oldPath);
            if (text === null) { $('#ri-err', dlg).textContent = `${oldPath} could not be read.`; return; }
            S.assets[newPath] = text; S.removals.delete(newPath);
            delete S.assets[oldPath]; S.thumbs.delete(oldPath);
            if (iconOnDisk(from)) S.removals.add(oldPath);
            const users = iconUsers(from);
            users.forEach(r => { r.map.icon = to; });
            ic.id = to; S.sel = to;
            closeModal(); edited(true); renderCrumbs();
            toast(`Renamed; ${users.length} pin${users.length === 1 ? '' : 's'} updated — not saved yet`);
        };
        $('#ri-ok', dlg).addEventListener('click', go);
        input.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    }
    function deleteIcon() {
        const icons = iconList(), i = icons.findIndex(x => x && x.id === S.sel);
        if (i < 0) return;
        const ic = icons[i], users = iconUsers(ic.id);
        if (users.length) { alertBox(`“${ic.label || ic.id}” is still in use`, `<p>Give these pins another icon first, so none loses its picture:</p><div>${chips(users.map(r => S.store.get(r.id)).filter(Boolean))}</div>`); return; }
        modal(`<h3>Delete “${esc(ic.label || ic.id)}”?</h3><p>It leaves the list, and <code>${esc(iconSrc(ic.id))}</code> is deleted from the folder when you save.</p>
            <div class="foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn danger" id="di-ok">Delete</button></div>`);
        $('#di-ok').addEventListener('click', () => {
            const path = iconSrc(ic.id);
            icons.splice(i, 1);
            delete S.assets[path]; S.thumbs.delete(path);
            if (iconOnDisk(ic.id)) S.removals.add(path);
            S.sel = null;
            closeModal(); edited(true);
        });
    }
    function adoptIcon(id) {
        if (iconList().some(i => i && i.id === id)) return;
        iconList().push({ id, label: humanize(id) });
        rebuild();
        S.boardShown = null;
        select({ kind: 'single', key: 'mapIcons' }, id);
        refreshChrome();
    }

    /* =================================================================
       QUICK OPEN (Ctrl K): any record, any tool
       ================================================================= */
    function quickOpen() {
        const dlg = modal(`<div class="qo"><span class="material-symbols-outlined">search</span><input id="qo-in" placeholder="Find a record or a tool… (3 letters or more also search the texts)" autocomplete="off"></div>
            <div id="qo-list" class="qo-list"></div>
            <p class="hint">↑ ↓ to choose · Enter to open · Esc to close</p>`, 'top');
        const input = $('#qo-in', dlg), list = $('#qo-list', dlg);
        // Each entry wears the colour of its workspace (of its group, for the tables)
        const all = [
            ...WS.map(w => ({ ws: w.id, name: w.label, sub: w.blurb || 'Start page', tag: 'Workspace', icon: w.icon })),
            ...Object.entries(TYPES).map(([k, d]) => ({ nav: `type:${k}`, name: d.plural || d.label, sub: `${WS_BY[wsOfDef(d)].label} · ${S.data[k].length} records`, tag: d.group, icon: d.icon })),
            ...Object.entries(SINGLES).map(([k, d]) => ({ nav: `single:${k}`, name: d.label, sub: `${WS_BY[wsOfDef(d)].label} · ${d.file}`, tag: d.group, icon: d.icon })),
            ...Object.entries(TYPES).flatMap(([t, d]) => S.data[t].map(r => ({ id: r.id, name: r.name || r.id, sub: subtitle(t, r), tag: d.label, icon: d.icon, cls: kindCls(t, r), hay: [r.name, r.id, ...(r.aliases || [])].join(' ').toLowerCase() }))),
        ];
        // Full text: every piece of text of every record (descriptions, transcripts, notes…), by field
        const texts = new Map();
        const textsOf = (t, r) => {
            if (!texts.has(r.id)) {
                const out = [];
                const walk = (v, key) => {
                    if (typeof v === 'string') { if (v.length > 2 && !ID_RE.test(v)) out.push([key, v]); }
                    else if (Array.isArray(v)) v.forEach(x => walk(x, key));
                    else if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => walk(x, key || k));
                };
                Object.entries(r).forEach(([k, v]) => { if (!['id', 'name', 'aliases', 'parent'].includes(k)) walk(v, k); });
                texts.set(r.id, out.map(([k, v]) => [(TYPES[t].fields[k] || {}).label || k, v]));
            }
            return texts.get(r.id);
        };
        const snippet = (v, q) => {
            const i = v.toLowerCase().indexOf(q), a = Math.max(0, i - 40), flat = x => x.replace(/\s+/g, ' ');
            return `${a ? '…' : ''}${flat(v.slice(a, i))}<mark>${esc(v.slice(i, i + q.length))}</mark>${flat(v.slice(i + q.length, i + q.length + 60))}…`;
        };
        let items = [], at = 0;
        const draw = () => {
            const q = input.value.trim().toLowerCase();
            const tool = o => !!(o.nav || o.ws);
            items = (q ? all.filter(o => (o.hay || o.name.toLowerCase()).includes(q))
                .sort((a, b) => (b.name.toLowerCase().startsWith(q) - a.name.toLowerCase().startsWith(q)) || (tool(a) - tool(b)) * -1) : all.filter(tool)).slice(0, 60);
            // then the records whose text says it (3 letters or more)
            if (q.length >= 3 && items.length < 60) {
                const named = new Set(items.map(o => o.id).filter(Boolean));
                for (const [t, d] of Object.entries(TYPES)) {
                    for (const r of S.data[t]) {
                        if (items.length >= 60) break;
                        if (named.has(r.id)) continue;
                        const hit = textsOf(t, r).find(([, v]) => v.toLowerCase().includes(q));
                        if (hit) items.push({ id: r.id, name: r.name || r.id, subHtml: `<i>${esc(hit[0])}:</i> ${snippet(hit[1], q)}`, tag: d.label, icon: d.icon, cls: kindCls(t, r) });
                    }
                }
            }
            at = Math.min(at, Math.max(0, items.length - 1));
            list.innerHTML = items.map((o, i) => `<div class="qo-i ${i === at ? 'on' : ''}" data-i="${i}">
                <span class="qo-ic material-symbols-outlined ${o.cls || ''}">${esc(o.icon || 'description')}</span>
                <span class="qo-txt"><b>${esc(o.name)}</b>${o.subHtml ? `<small class="qo-snip">${o.subHtml}</small>` : o.sub ? `<small>${esc(o.sub)}</small>` : ''}</span>
                <span class="qo-tag ${o.cls || ''}">${esc(o.ws ? 'Workspace' : o.nav ? 'Go to' : o.tag)}</span></div>`).join('') || '<p class="muted qo-none">No match.</p>';
            const on = $('.qo-i.on', list); if (on) on.scrollIntoView({ block: 'nearest' });
        };
        const go = i => {
            const o = items[i]; if (!o) return;
            closeModal();
            if (o.ws) goWs(o.ws);
            else if (o.nav) { const [kind, key] = o.nav.split(':'); openTool(kind, key); }
            else jump(o.id);
        };
        input.addEventListener('input', () => { at = 0; draw(); });
        input.addEventListener('keydown', e => {
            if (e.key === 'ArrowDown') { e.preventDefault(); at = Math.min(items.length - 1, at + 1); draw(); }
            if (e.key === 'ArrowUp') { e.preventDefault(); at = Math.max(0, at - 1); draw(); }
            if (e.key === 'Enter') { e.preventDefault(); go(at); }
        });
        list.addEventListener('click', e => { const el = e.target.closest('.qo-i'); if (el) go(Number(el.dataset.i)); });
        draw(); input.focus();
    }

    /* =================================================================
       ACTIONS
       ================================================================= */
    // Opens a tool (a type or a one-object file) and, in it, a record (null: none)
    function select(view, id) {
        const sameTool = S.page !== 'home' && S.view.kind === view.kind && S.view.key === view.key;
        S.page = null;
        S.view = view; S.sel = id ?? null; S.menuCode = null; S.pitDate = null;
        S.lastSel[`${view.kind}:${view.key}`] = S.sel;
        S.wsLast[curWs()] = { view, sel: S.sel };
        if (view.kind === 'type' && S.sel) {
            if (TYPES[view.key].place) S.store.ancestors(S.sel).forEach(a => S.open.add(a.id));
            S.recent = [{ type: view.key, id: S.sel }, ...S.recent.filter(x => !(x.type === view.key && x.id === S.sel))].slice(0, 12);
        }
        if (!sameTool) S.boardShown = null;
        const keepScroll = !!S.scrollTo;   // renderEditor scrolls to a card (S.scrollTo)
        renderAll();
        if (!keepScroll) $('#editor').scrollTop = 0;
        const active = $('#list-items .li.active'); if (active) active.scrollIntoView({ block: 'nearest' });
    }
    function jump(id) {
        const type = typeOfId(id);
        if (type) { S.search = ''; $('#search').value = ''; select({ kind: 'type', key: type }, id); }
        closeModal();
    }
    // Alt ↑ / ↓: the previous / next record of the list (or grid, or gallery) as shown
    function step(dir) {
        if (S.page === 'home') return;
        const ids = isBoard() ? $$('#board [data-rec], #board [data-icon]').map(b => b.dataset.rec || b.dataset.icon)
            : isSingle() ? [] : $$('#list-items [data-select]').map(b => b.dataset.select);
        if (!ids.length) return;
        const i = ids.indexOf(S.sel);
        const j = i < 0 ? 0 : Math.max(0, Math.min(ids.length - 1, i + dir));
        if (ids[j] !== S.sel) select(S.view, ids[j]);
    }
    function edited(structural) {
        if (structural) {
            rebuild();
            if (isBoard()) { renderBoard(true); $('#app').classList.toggle('no-sel', !S.sel); }
            const ed = $('#editor'), top = ed.scrollTop;
            renderEditor();
            ed.scrollTop = top;   // (the form is shorter while it is redrawn)
            renderNav(); renderList(); refreshChrome();
            if (S.page === 'home') renderHome();
        }
        else scheduleRefresh();
    }
    function emptyFor(f) {
        const o = {};
        for (const [k, sf] of Object.entries(f.fields || {})) if (sf.kind === 'object' && !sf.optional) o[k] = emptyFor(sf);
        return o;
    }

    // Fields asked for in the new-record dialog when it is opened from a ref field's
    // “New” button (preset.assign): enough to use the record at once, the rest later
    const QUICK_FIELDS = { feature: ['kind', 'activation', 'source', 'uses', 'summary'] };
    function quickField(f, k) {
        const id = `nr-q-${k}`;
        const control = f.kind === 'enum'
            ? `<select id="${id}"><option value="">—</option>${enumOpts(f).map(o => `<option value="${esc(o.id)}">${esc(o.label)}</option>`).join('')}</select>`
            : f.long ? `<textarea id="${id}" rows="2" class="auto"></textarea>` : `<input id="${id}">`;
        return `<div class="fld ${f.kind === 'enum' || f.width ? 'w-6' : 'w-12'}"><label for="${id}">${esc(f.label || k)}</label>${control}${f.help ? `<p class="help">${esc(f.help)}</p>` : ''}</div>`;
    }

    // The new-record dialog of a type (by default the open one).
    // preset.assign = { rec, path }: made from a ref field's “New” button; the new record's id is
    // written there and the open record stays open.
    function newRecord(preset = {}, type = S.view.key) {
        const def = TYPES[type];
        if (!def) return;
        const current = S.view.key === type ? curRecord() : null;
        // "+ New" beside an open record: a child of it when it can hold one, else its sibling.
        // A POI holds other POIs only when it is an institution (or when asked: preset.parent).
        const holds = current && (def.parent || []).includes(typeOfId(current.id)) && (typeOfId(current.id) !== 'poi' || !!(current.institution && current.institution.kind));
        const guessParent = preset.parent || (current && def.place ? (holds ? current.id : current.parent) : '');
        const dlg = modal(`<h3>New ${lc(esc(def.label))}</h3>
            <div class="grid">
                <div class="fld w-12"><label for="nr-name">Name</label><input id="nr-name" autofocus></div>
                <div class="fld w-12"><label for="nr-id">Id</label><input id="nr-id"><p class="help">Used in links and addresses. Lowercase letters, digits, - and _; it can be changed later with Rename id.</p></div>
                ${def.place && def.parent.length ? `<div class="fld w-12"><label for="nr-parent">Sits in</label>${refSelect(def.parent, guessParent, 'id="nr-parent"')}</div>` : ''}
                ${def.fields.where ? `<div class="fld w-12"><label for="nr-where">${esc(def.fields.where.label)}</label>${refSelect(def.fields.where.to, preset.where || '', 'id="nr-where"')}</div>` : ''}
                ${preset.assign ? (QUICK_FIELDS[type] || []).filter(k => def.fields[k]).map(k => quickField(def.fields[k], k)).join('') : ''}
                ${type === 'item' && !preset.assign ? `<div class="fld w-12"><label for="nr-found">Found in</label><select id="nr-found"><option value="">Nowhere yet</option>${foundOptions('', newestSessionOption())}</select><p class="help">Who can see the card in the Vault.</p></div>` : ''}
                <label class="chk w-12" for="nr-hidden"><input id="nr-hidden" type="checkbox" ${preset.hidden ? 'checked' : ''}><span><b>Hidden from players</b><small>Prepare it out of sight: it stays off the site until you reveal it.</small></span></label>
                <p id="nr-err" class="err w-12"></p>
            </div>
            <div class="foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" id="nr-ok">Create</button></div>`);
        const name = $('#nr-name', dlg), idIn = $('#nr-id', dlg);
        let touched = false;
        name.addEventListener('input', () => { if (!touched) idIn.value = slug(name.value); });
        idIn.addEventListener('input', () => { touched = true; });
        name.focus();
        const create = () => {
            const id = idIn.value.trim(), parent = $('#nr-parent', dlg) ? $('#nr-parent', dlg).value : undefined;
            const err = !name.value.trim() ? 'Give it a name.' : !ID_RE.test(id) ? 'The id may contain lowercase letters, digits, - and _ only.' : allIds().has(id) ? `"${id}" is already used by a ${lc(TYPES[typeOfId(id)].label)}.` : (def.place && def.parent.length && !parent) ? 'Choose where it sits.' : '';
            if (err) { $('#nr-err', dlg).textContent = err; return; }
            const rec = { id, name: name.value.trim(), ...emptyFor(def) };
            if (parent) rec.parent = parent;
            if ($('#nr-hidden', dlg).checked) rec.hidden = true;
            const whereSel = $('#nr-where', dlg);
            if (whereSel && whereSel.value) rec.where = whereSel.value;
            if (type === 'notice') { rec.kind = 'job'; rec.status = 'open'; }
            if (type === 'tome') rec.kind = 'Book';
            if ((type === 'rumour' || type === 'notice' || type === 'prophecy') && curCampaign()) rec.campaigns = [curCampaign()];
            if (type === 'castPiece' && preset.pieceSet) {
                rec.pieceSet = preset.pieceSet;
                const nums = S.data.castPiece.filter(c => c.pieceSet === preset.pieceSet && typeof c.number === 'number').map(c => c.number);
                rec.number = nums.length ? Math.max(...nums) + 1 : 1;
            }
            if (type === 'fortuneCard' && preset.deck) {
                rec.deck = preset.deck;
                const nums = S.data.fortuneCard.filter(c => c.deck === preset.deck && typeof c.number === 'number').map(c => c.number);
                rec.number = nums.length ? Math.max(...nums) + 1 : 0;
            }
            if (type === 'prophecy' && rec.where) {
                const seer = S.store.get(rec.where);
                const first = seer && ((seer.divination || {}).practices || [])[0];
                if (first) rec.practice = first;
            }
            if (type === 'session') Object.assign(rec, nextSession());
            if (preset.assign) {
                (QUICK_FIELDS[type] || []).forEach(k => {
                    const el = $(`#nr-q-${k}`, dlg);
                    const v = el ? el.value.trim() : '';
                    if (v) rec[k] = v;
                });
                S.data[type].push(rec);
                setAt(preset.assign.rec, preset.assign.path, id);
                closeModal();
                edited(true);
                toast(`${def.label} “${rec.name}” written and linked. Its arrow opens it, for the full text.`);
                return;
            }
            S.data[type].push(rec);
            const found = $('#nr-found', dlg);
            if (found && found.value) addFoundIn(id, found.value);
            closeModal();
            rebuild();
            select({ kind: 'type', key: type }, id);
            refreshChrome();
        };
        $('#nr-ok', dlg).addEventListener('click', create);
        dlg.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') create(); });
    }

    // "+ New", "+ Row" and the N key: a new record of what is on screen
    function newHere() {
        if (S.page === 'home') { newAnyKind(); return; }
        if (curWs() === 'atlas') { const ad = atlasAdd(); newRecord({ parent: ad.parent }, ad.type); return; }
        if (S.view.kind === 'single') { newAnyKind(); return; }
        if (isBoard() && !folioFrame()) { gridNewRow(); return; }
        newRecord();
    }
    // Shift N: pick the kind, then its new-record dialog
    function newAnyKind() {
        const groups = WS.filter(w => w.id !== 'home' && w.id !== 'site').map(w => ({ w, types: Object.entries(TYPES).filter(([, d]) => wsOfDef(d) === w.id) })).filter(g => g.types.length);
        const dlg = modal(`<h3>New…</h3>
            <div class="search"><span class="material-symbols-outlined">search</span><input id="nk-q" placeholder="What kind? (NPC, item, rumour…)" autocomplete="off"></div>
            <div class="nk-list" id="nk-list">${groups.map(g => `<div class="nk-group"><h4>${esc(g.w.label)}</h4>
                ${g.types.map(([t, d]) => `<button class="nk-item" data-nk="${esc(t)}" data-hay="${esc([d.label, d.plural, t, d.group].join(' ').toLowerCase())}"><span class="material-symbols-outlined">${esc(d.icon || 'description')}</span>${esc(d.label)}</button>`).join('')}</div>`).join('')}</div>
            <p class="muted small">Type to narrow · Enter takes the first · N alone adds to the list on screen</p>`, 'nk');
        const q = $('#nk-q', dlg);
        const visible = () => $$('[data-nk]', dlg).filter(b => !b.hidden);
        q.addEventListener('input', () => {
            const v = q.value.trim().toLowerCase();
            $$('[data-nk]', dlg).forEach(b => { b.hidden = !!v && !b.dataset.hay.includes(v); });
            $$('.nk-group', dlg).forEach(g => { g.hidden = !$$('[data-nk]', g).some(b => !b.hidden); });
        });
        q.addEventListener('keydown', e => { if (e.key === 'Enter') { const b = visible()[0]; if (b) b.click(); } });
        dlg.addEventListener('click', e => { const b = e.target.closest('[data-nk]'); if (!b) return; closeModal(); newRecord({}, b.dataset.nk); });
        q.focus();
    }
    // "+ Row" of a grid: a line at the top to type the name in; Enter writes the record and moves on to its next cell
    function gridNewRow() {
        const body = $('#grid-body');
        if (!body) return;
        let tr = $('tr.rw-new', body);
        if (!tr) {
            const span = G.cols.length + 3;
            body.insertAdjacentHTML('afterbegin', `<tr class="rw-new"><td><span class="material-symbols-outlined">add</span></td>
                <td class="c-name" colspan="${span - 1}"><input id="grid-new" placeholder="Name of the new ${esc(lc(TYPES[S.view.key].label))}, then Enter (Esc: cancel)" aria-label="Name of the new row"><span class="err" id="grid-new-err"></span></td></tr>`);
            tr = $('tr.rw-new', body);
            const inp = $('#grid-new', tr);
            inp.addEventListener('keydown', e => {
                if (e.key === 'Escape') { e.stopPropagation(); renderGridBody(); return; }
                if (e.key !== 'Enter') return;
                e.preventDefault(); e.stopPropagation();
                const name = inp.value.trim();
                if (!name) { $('#grid-new-err', tr).textContent = 'Type a name.'; return; }
                const id = quickCreate(S.view.key, name, `Row “${name}” added — not saved yet. Fill in its cells.`);
                rebuild();
                S.gridQ[S.view.key] = ''; S.gridF[S.view.key] = {};
                gridOpen(S.view.key).add(groupKey(S.view.key, S.data[S.view.key].find(r => r.id === id)));
                renderBoard(true); refreshChrome(); renderList();
                const row = $(`#grid-body tr.rw[data-rec="${CSS.escape(id)}"]`);
                if (row) { row.scrollIntoView({ block: 'center' }); const c = $$('[data-cell], td.c-chk input', row); (c[1] || c[0]).focus(); }
            });
        }
        $('#grid-scroll').scrollTop = 0;
        $('#grid-new', tr).focus();
    }
    // A workspace or tool opened with nothing picked: the last record, else the first of the list
    // (in the Atlas, a place of the campaign's latest session, so the tree unfolds where the party is)
    function autoOpen() {
        if (S.page === 'home' || S.sel || S.view.kind !== 'type' || isBoard()) return;
        let id = null;
        if (curWs() === 'atlas') {
            const camp = curCampaign();
            for (const ss of S.store.all('session').filter(x => !camp || x.campaign === camp)) {
                id = (ss.places || []).find(p => { const t = typeOfId(p); return t && TYPES[t].place; });
                if (id) break;
            }
        } else {
            const b = $('#list-items [data-select]');
            id = b && b.dataset.select;
        }
        if (id) select(curWs() === 'atlas' ? { kind: 'type', key: typeOfId(id) } : S.view, id);
    }

    // A copy of the open record, beside it: same fields, "(copy)" after the name, an id of its own.
    // (A hero's sheets live in the campaigns and are not copied.)
    function duplicateRecord(rec = curRecord(), type = S.view.key, open = true) {
        if (!rec || !TYPES[type]) return null;
        const copy = JSON.parse(JSON.stringify(rec));
        copy.name = `${rec.name || rec.id} (copy)`;
        const base = slug(copy.name) || `${rec.id}-copy`;
        let id = base, n = 2;
        while (allIds().has(id)) id = `${base}-${n++}`;
        copy.id = id;
        const list = S.data[type];
        list.splice(list.indexOf(rec) + 1, 0, copy);
        if (!open) return id;
        rebuild();
        select({ kind: 'type', key: type }, id);
        refreshChrome();
        const nm = $('#editor [data-path=\'["name"]\']'); if (nm) { nm.focus(); nm.select(); }
        toast(`Copy made — rename it. Ctrl Z takes it back.`);
        return id;
    }

    /* ---------- bulk edit: tick records in the list (or the grid), then change them all ---------- */
    function bulkMode(on) {
        S.bulk.on = on;
        if (!on) S.bulk.ids.clear();
        S.bulk.type = S.view.key;
        renderList(); if (isBoard()) renderBoard(true);
        bulkBar();
    }
    const bulkShownIds = () => (isBoard() ? $$('#grid-body tr.rw').map(tr => tr.dataset.rec) : $$('#list-items [data-select]').map(b => b.dataset.select));
    function bulkPick(ids, on) {
        ids.forEach(id => (on ? S.bulk.ids.add(id) : S.bulk.ids.delete(id)));
        ids.forEach(id => $$(`[data-bulk-pick="${CSS.escape(id)}"]`).forEach(el => {
            el.classList.toggle('on', on); el.setAttribute('aria-checked', on);
            const i = $('.material-symbols-outlined', el); if (i) i.textContent = on ? 'check_box' : 'check_box_outline_blank';
        }));
        bulkBar();
    }
    const bulkRecs = () => (S.data[S.bulk.type] || []).filter(r => S.bulk.ids.has(r.id));
    const bulkTick = id => (S.bulk.on && S.bulk.type === S.view.key
        ? `<span class="pick${S.bulk.ids.has(id) ? ' on' : ''}" data-bulk-pick="${esc(id)}" role="checkbox" aria-checked="${S.bulk.ids.has(id)}" title="Tick for a change to several at once"><span class="material-symbols-outlined">${S.bulk.ids.has(id) ? 'check_box' : 'check_box_outline_blank'}</span></span>` : '');
    function bulkBar() {
        let bar = $('#bulk-bar');
        if (!bar) { bar = document.createElement('div'); bar.id = 'bulk-bar'; $('#app').appendChild(bar); }
        const on = S.bulk.on && S.bulk.type === S.view.key && S.view.kind === 'type' && S.page !== 'home';
        bar.hidden = !on;
        const btn = $('#bulk-btn'); if (btn) btn.classList.toggle('on', on);
        if (!on) return;
        const n = bulkRecs().length, dis = n ? '' : 'disabled';
        bar.innerHTML = `<b>${n}</b> ${esc(lc(n === 1 ? TYPES[S.bulk.type].label : TYPES[S.bulk.type].plural || TYPES[S.bulk.type].label))} ticked
            <button class="btn sm" data-action="bulk-all" title="Tick every one shown (the filter applies)">All shown</button>
            <button class="btn sm" data-action="bulk-none" ${dis}>None</button><span class="sep"></span>
            <button class="btn sm primary" data-action="bulk-edit" ${dis}>Change a field…</button>
            <button class="btn sm" data-action="bulk-dup" ${dis}>Duplicate</button>
            <button class="btn sm" data-action="bulk-hide" data-on="1" ${dis}>Hide</button>
            <button class="btn sm" data-action="bulk-hide" data-on="" ${dis}>Reveal</button><span class="sep"></span>
            <button class="btn sm" data-action="bulk-mode">Done</button>`;
    }
    function bulkHide(on) {
        const recs = bulkRecs();
        recs.forEach(r => { if (on) r.hidden = true; else delete r.hidden; });
        edited(true); bulkBar();
        toast(`${recs.length} ${on ? 'hidden from players' : 'revealed'} — not saved yet`);
    }
    function bulkDuplicate() {
        const recs = bulkRecs();
        recs.forEach(r => duplicateRecord(r, S.bulk.type, false));
        edited(true);
        toast(`${recs.length} cop${recs.length === 1 ? 'y' : 'ies'} made (named “… (copy)”) — not saved yet`);
    }
    // The fields a bulk change can set: short ones (a choice, a tick, a number, a line, a link) and lists of tags or links
    const BULK_KINDS = ['enum', 'boolean', 'number', 'text', 'url', 'ref', 'refs', 'list', 'date', 'time'];
    function bulkDialog() {
        const type = S.bulk.type, def = TYPES[type], recs = bulkRecs();
        const fields = Object.entries(def.fields).filter(([, f]) => BULK_KINDS.includes(f.kind) && !f.long && !f.private && !f.color && !f.focus && !(f.kind === 'list' && f.lines));
        const dlg = modal(`<h3>Change ${recs.length} ${esc(lc(def.plural || def.label))}</h3>
            <div class="grid">
                <div class="fld w-12"><label for="bk-f">Field</label><select id="bk-f">${fields.map(([k, f]) => `<option value="${esc(k)}">${esc(f.label || k)}${f.section ? ` (${esc(f.section)})` : ''}</option>`).join('')}</select></div>
                <div class="fld w-12" id="bk-how"></div>
                <div class="fld w-12" id="bk-v"></div>
            </div>
            <p class="muted small" id="bk-now"></p>
            <div class="foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" id="bk-ok">Apply to ${recs.length}</button></div>`);
        const fsel = $('#bk-f', dlg);
        const draw = () => {
            const k = fsel.value, f = def.fields[k], many = f.kind === 'refs' || f.kind === 'list';
            $('#bk-how', dlg).innerHTML = `<label>What to do</label><div class="row wrap">${(many ? [['add', 'Add'], ['remove', 'Remove'], ['clear', 'Empty the list']] : [['set', 'Set to'], ['clear', 'Empty it']])
                .map(([v, l], i) => `<label class="mini"><input type="radio" name="bk-how" value="${v}" ${i === 0 ? 'checked' : ''}> ${l}</label>`).join('')}</div>`;
            const one = f.kind === 'refs' ? { kind: 'ref', to: f.to } : f.kind === 'list' ? { kind: 'text' } : f;
            $('#bk-v', dlg).innerHTML = `<label for="bk-val">${many ? (f.kind === 'refs' ? 'Which one' : 'Which tag') : 'Value'}</label>${f.kind === 'boolean' ? `<label class="mini"><input type="checkbox" id="bk-val"> ${esc(f.label || k)}</label>` : controlHtml(one, undefined, ['__bulk'], 'bk-val')}`;
            const vals = recs.map(r => cellText({ f, opts: f.kind === 'enum' ? enumOpts(f) : null }, r[k]) || '—');
            const counts = [...vals.reduce((m, v) => m.set(v, (m.get(v) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1]).slice(0, 4);
            $('#bk-now', dlg).textContent = `Now: ${counts.map(([v, n]) => `${v.length > 40 ? v.slice(0, 40) + '…' : v} (${n})`).join(' · ')}`;
        };
        fsel.addEventListener('change', draw);
        draw();
        $('#bk-ok', dlg).addEventListener('click', () => {
            const k = fsel.value, f = def.fields[k], how = ($('input[name=bk-how]:checked', dlg) || {}).value;
            const el = $('#bk-val', dlg), v = f.kind === 'boolean' ? el.checked : readValue(el);
            if (how !== 'clear' && (v === undefined || v === '' || Number.isNaN(v))) { toast('Choose a value first'); return; }
            for (const r of recs) {
                if (how === 'clear') delete r[k];
                else if (how === 'set') { if (f.kind === 'boolean' && !v) delete r[k]; else r[k] = v; }
                else if (how === 'add') { const a = Array.isArray(r[k]) ? r[k] : (r[k] = []); if (!a.includes(v)) a.push(v); }
                else if (how === 'remove' && Array.isArray(r[k])) r[k] = r[k].filter(x => x !== v);
            }
            closeModal(); edited(true); bulkBar();
            toast(`“${f.label || k}” changed on ${recs.length} — not saved yet · Ctrl Z undoes`);
        });
    }

    function deleteRecord() {
        const rec = curRecord(), type = S.view.key;
        const users = [...S.store.children(rec.id), ...S.store.backrefs(rec.id)];
        if (users.length) {
            alertBox(`“${rec.name}” is still in use`, `<p>Change or remove these first, so no link breaks:</p><div>${chips(users.map(r => S.store.get(r.id)).filter(Boolean))}</div>`);
            return;
        }
        modal(`<h3>Delete “${esc(rec.name)}”?</h3><p>It disappears from <code>${esc(TYPES[type].file)}</code> when you save. Nothing else points to it.</p>
            <div class="foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn danger" id="del-ok">Delete</button></div>`);
        $('#del-ok').addEventListener('click', () => {
            S.data[type] = S.data[type].filter(r => r !== rec);
            S.sel = null;
            closeModal(); edited(true);
        });
    }

    // Changes an id and every reference to it, in every file.
    function renameRecord() {
        const rec = curRecord();
        const dlg = modal(`<h3>Rename id “${esc(rec.id)}”</h3>
            <p>Every link to it in the data files is updated when you save. Bookmarks and links typed by hand elsewhere keep the old id.</p>
            <div class="fld"><label for="rn-id">New id</label><input id="rn-id" value="${esc(rec.id)}"></div>
            <p id="rn-err" class="err"></p>
            <div class="foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" id="rn-ok">Rename</button></div>`);
        $('#rn-ok', dlg).addEventListener('click', () => {
            const to = $('#rn-id', dlg).value.trim(), from = rec.id;
            if (to === from) { closeModal(); return; }
            const err = !ID_RE.test(to) ? 'Lowercase letters, digits, - and _ only.' : allIds().has(to) ? `"${to}" is already used.` : '';
            if (err) { $('#rn-err', dlg).textContent = err; return; }
            let count = 0;
            const walk = (fields, obj) => {
                if (!obj || typeof obj !== 'object') return;
                for (const [k, f] of Object.entries(fields)) {
                    const v = obj[k];
                    if (f.kind === 'ref' && v === from) { obj[k] = to; count++; }
                    else if (f.kind === 'refs' && Array.isArray(v)) obj[k] = v.map(x => (x === from ? (count++, to)
                        : f.planePlaces && typeof x === 'string' && x.startsWith(from + '~') ? (count++, to + x.slice(from.length)) : x));
                    else if (f.kind === 'object') walk(f.fields, v);
                    else if (f.kind === 'objects' && Array.isArray(v)) v.forEach(o => walk(f.fields, o));
                }
            };
            for (const [type, def] of Object.entries(TYPES)) {
                for (const r of S.data[type]) {
                    if (r.parent === from) { r.parent = to; count++; }
                    walk(def.fields, r);
                }
            }
            for (const [name, def] of Object.entries(SINGLES)) walk(def.fields, S.singles[name]);
            rec.id = to; S.sel = to;
            closeModal(); edited(true);
            toast(`Renamed; ${count} link${count === 1 ? '' : 's'} updated — not saved yet`);
        });
    }

    // Swaps the record with its neighbour in the list as shown (same group), i.e. in the file
    function moveRecord(dir) {
        const type = S.view.key, list = S.data[type], rec = curRecord();
        const group = TYPES[type].place ? null : orderedRecords(type).find(g => g.recs.includes(rec));
        const recs = TYPES[type].place ? list.filter(r => (r.parent || '') === (rec.parent || '')) : group ? group.recs : list;
        const j = recs.indexOf(rec) + dir;
        if (j < 0 || j >= recs.length) return;
        const a = list.indexOf(rec), b = list.indexOf(recs[j]);
        [list[a], list[b]] = [list[b], list[a]];
        edited(true);
    }
    // Drag and drop in the list: moves the record in its file, so the site shows it there.
    // Only within its group (and, for POIs, among the places that sit in the same one).
    function sameShelf(type, a, b) {
        if (TYPES[type].place) return (a.parent || '') === (b.parent || ''); // the Atlas tree: siblings
        const ga = listGroup(type, a), gb = listGroup(type, b);
        if ((ga ? ga.key : '') !== (gb ? gb.key : '')) return false;
        return type !== 'poi' || (a.parent || '') === (b.parent || '');
    }
    function dropRecord(id, targetId, after) {
        const type = typeOfId(id), list = type && S.data[type];
        if (!list || typeOfId(targetId) !== type) return;
        const rec = list.find(r => r.id === id), target = list.find(r => r.id === targetId);
        if (!rec || !target || rec === target || !sameShelf(type, rec, target)) return;
        list.splice(list.indexOf(rec), 1);
        list.splice(list.indexOf(target) + (after ? 1 : 0), 0, rec);
        edited(true);
    }
    function moreMenu(btn) {
        const def = TYPES[S.view.key];
        const items = [{ action: 'rename', icon: 'edit', label: 'Rename id…' }];
        if (!def.order) {
            items.push(null,
                { action: 'move-record', dir: -1, icon: 'arrow_upward', label: 'Move up (order on the site)' },
                { action: 'move-record', dir: 1, icon: 'arrow_downward', label: 'Move down (order on the site)' });
        }
        if (SINGLES.homepage && FEATURABLE().includes(S.view.key)) {
            const there = ((S.singles.homepage || {}).updates || []).some(c => c && c.record === S.sel);
            items.push(null, there
                ? { action: 'feature', data: { on: '' }, icon: 'remove_from_queue', label: 'Remove from New in the archive (homepage)' }
                : { action: 'feature', data: { on: '1' }, icon: 'newspaper', label: 'Show in New in the archive (homepage)' });
        }
        items.push(null, { action: 'duplicate', icon: 'content_copy', label: `Duplicate this ${lc(def.label)}` });
        items.push(null, { action: 'delete', icon: 'delete', label: `Delete this ${lc(def.label)}…`, danger: true });
        items.push({ note: `Id ${S.sel}, in ${def.file}` });
        openMenu(btn, items);
    }

    async function pickImage(path) {
        try {
            const rel = await io.pick({ 'image/*': ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'] });
            if (rel === null) { toast('Pick a file inside the project folder'); return; }
            setAt(curRecord(), path, rel);
            edited(true);
        } catch (e) { if (e.name !== 'AbortError') toast(e.message); }
    }
    async function readSize(path) {
        const v = getAt(curRecord(), path) || {};
        if (!v.src) { toast('Set the image first'); return; }
        const img = new Image();
        img.onload = () => { setAt(curRecord(), [...path, 'width'], img.naturalWidth); setAt(curRecord(), [...path, 'height'], img.naturalHeight); edited(true); };
        img.onerror = () => toast('Could not open that image');
        img.src = await thumbUrl(v.src);
    }

    // Click-to-place on the parent's map (the world map for continents).
    async function placeOnMap(path) {
        const rec = curRecord(), def = curDef();
        if (typeof L === 'undefined') { alertBox('Map unavailable', '<p>Leaflet could not be loaded (offline?). Type X and Y instead.</p>'); return; }
        if (S.view.key === 'plane') return placeOnPlaneMap(rec, path);
        const host = def.parent && def.parent.length ? S.store.get(rec.parent) : S.store.world;
        const cur = getAt(rec, path) || {};
        let img = host && host.mapImage;
        // Inside an institution: the map chosen in “Map” (else its first one)
        const inInstitution = host && typeOfId(host.id) === 'poi';
        let onMap = null;
        if (inInstitution) {
            const maps = ((host.institution || {}).maps || []).filter(x => x && x.id);
            onMap = cur.on ? maps.find(x => x.id === cur.on) : maps[0];
            img = onMap && onMap.image;
        }
        if (!img || !img.src || !img.width || !img.height) {
            alertBox('No map to place on', `<p>${host ? `“${esc(onMap ? `${host.name} · ${onMap.name || onMap.id}` : host.name)}”` : 'The parent'} has no map image with a width and height yet.</p>`);
            return;
        }
        let pos = cur.x != null && cur.y != null ? [cur.y, cur.x] : [img.height / 2, img.width / 2];
        const dlg = modal(`<h3>Place “${esc(rec.name)}” on ${esc(onMap ? `${host.name} · ${onMap.name || onMap.id}` : (host.name || 'the map'))}</h3>
            <p class="muted" style="margin-top:-6px">Click the map or drag the gold pin. Other pins on this map are shown in white.</p>
            <div id="placer"></div>
            <div class="foot"><span id="placer-pos" class="muted" style="margin-right:auto"></span>
                <button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" id="placer-ok">Use this position</button></div>`, 'xwide');
        const map = L.map($('#placer', dlg), { crs: L.CRS.Simple, minZoom: -3, maxZoom: 2, attributionControl: false });
        const bounds = [[0, 0], [img.height, img.width]];
        L.imageOverlay(await thumbUrl(img.src), bounds).addTo(map);
        map.fitBounds(bounds);
        const sibs = def.parent && def.parent.length
            ? Object.keys(TYPES).flatMap(t => TYPES[t].place ? S.data[t].filter(r => r.parent === rec.parent) : [])
            : S.data[S.view.key];
        const firstMapId = inInstitution ? (((host.institution || {}).maps || []).find(x => x && x.id) || {}).id : null;
        sibs.filter(r => r !== rec && r.map && r.map.x != null && (!inInstitution || (r.map.on || firstMapId) === onMap.id)).forEach(r =>
            L.marker([r.map.y, r.map.x], { icon: L.divIcon({ className: '', html: '<div class="pin-dot"></div>', iconSize: [14, 14], iconAnchor: [7, 7] }) })
                .bindTooltip(r.name).addTo(map));
        const me = L.marker(pos, { draggable: true, icon: L.divIcon({ className: '', html: '<div class="pin-dot me"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }) }).addTo(map);
        const show = () => { $('#placer-pos', dlg).textContent = `X ${Math.round(pos[1])} · Y ${Math.round(pos[0])}`; };
        show();
        map.on('click', e => { pos = [e.latlng.lat, e.latlng.lng]; me.setLatLng(e.latlng); show(); });
        me.on('drag', e => { const ll = e.target.getLatLng(); pos = [ll.lat, ll.lng]; show(); });
        setTimeout(() => map.invalidateSize(), 50);
        $('#placer-ok', dlg).addEventListener('click', () => {
            setAt(rec, [...path, 'x'], Math.round(pos[1]));
            setAt(rec, [...path, 'y'], Math.round(pos[0]));
            closeModal(); edited(true);
        });
    }

    // A place of a plane, on one of the plane's maps (its “Map”, else the first)
    async function placeOnPlaneMap(rec, path) {
        const cur = getAt(rec, path) || {};
        const place = getAt(rec, path.slice(0, -1)) || {};
        const maps = (rec.maps || []).filter(x => x && x.id);
        const onMap = cur.on ? maps.find(x => x.id === cur.on) : maps[0];
        const img = onMap && onMap.image;
        if (!img || !img.src || !img.width || !img.height) {
            alertBox('No map to place on', `<p>${onMap ? `The map “${esc(onMap.name || onMap.id)}” has` : 'The plane has'} no image with a width and height yet (Maps card).</p>`);
            return;
        }
        let pos = cur.x != null && cur.y != null ? [cur.y, cur.x] : [img.height / 2, img.width / 2];
        const dlg = modal(`<h3>Place “${esc(place.name || 'this place')}” on ${esc(rec.name)} · ${esc(onMap.name || onMap.id)}</h3>
            <p class="muted" style="margin-top:-6px">Click the map or drag the gold pin. The other places on this map are shown in white.</p>
            <div id="placer"></div>
            <div class="foot"><span id="placer-pos" class="muted" style="margin-right:auto"></span>
                <button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" id="placer-ok">Use this position</button></div>`, 'xwide');
        const map = L.map($('#placer', dlg), { crs: L.CRS.Simple, minZoom: -3, maxZoom: 2, attributionControl: false });
        const bounds = [[0, 0], [img.height, img.width]];
        L.imageOverlay(await thumbUrl(img.src), bounds).addTo(map);
        map.fitBounds(bounds);
        (rec.places || []).filter(pl => pl && pl !== place && pl.pin && pl.pin.x != null && (pl.pin.on || maps[0].id) === onMap.id).forEach(pl =>
            L.marker([pl.pin.y, pl.pin.x], { icon: L.divIcon({ className: '', html: '<div class="pin-dot"></div>', iconSize: [14, 14], iconAnchor: [7, 7] }) })
                .bindTooltip(pl.name || '').addTo(map));
        const me = L.marker(pos, { draggable: true, icon: L.divIcon({ className: '', html: '<div class="pin-dot me"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }) }).addTo(map);
        const show = () => { $('#placer-pos', dlg).textContent = `X ${Math.round(pos[1])} · Y ${Math.round(pos[0])}`; };
        show();
        map.on('click', e => { pos = [e.latlng.lat, e.latlng.lng]; me.setLatLng(e.latlng); show(); });
        me.on('drag', e => { const ll = e.target.getLatLng(); pos = [ll.lat, ll.lng]; show(); });
        setTimeout(() => map.invalidateSize(), 50);
        $('#placer-ok', dlg).addEventListener('click', () => {
            setAt(rec, [...path, 'x'], Math.round(pos[1]));
            setAt(rec, [...path, 'y'], Math.round(pos[0]));
            closeModal(); edited(true);
        });
    }

    /* =================================================================
       EVENTS
       ================================================================= */
    function readValue(el) {
        const kind = el.dataset.kind;
        if (kind === 'boolean') return el.checked;
        if (kind === 'number') return el.value === '' ? undefined : Number(el.value);
        if (kind === 'number-choice') return el.value === '' ? undefined : Number(el.value);
        if (kind === 'enum' || kind === 'ref') return el.value || undefined;
        if (kind === 'enum-set') return [...el.closest('[data-set]').querySelectorAll('input:checked')].map(i => i.value);
        if (kind === 'lines') return el.value.split('\n');
        if (kind === 'csv') return el.value.split(',').map(v => v.trim()).filter(Boolean);
        if (kind === 'json') {
            if (!el.value.trim()) { el.classList.remove('invalid'); return undefined; }
            try { const v = JSON.parse(el.value); el.classList.remove('invalid'); return v; }
            catch (e) { el.classList.add('invalid'); return Symbol.for('invalid'); }
        }
        return el.value;
    }
    const keyOf = el => { const p = JSON.parse(el.dataset.path); return [...p].reverse().find(k => typeof k === 'string'); };
    // The record an input writes to: a row of the grid, or the record open in the form
    function holderOf(el) {
        const row = el.closest && el.closest('#board [data-rec]');
        if (row) return S.view.kind === 'type' ? S.data[S.view.key].find(r => r.id === row.dataset.rec) || null : null;
        return $('#editor').contains(el) ? curRecord() : null;
    }
    document.addEventListener('input', e => {
        const el = e.target;
        if (el.id === 'search') { S.search = el.value; renderList(); return; }
        if (el.id === 'grid-q') { S.gridQ[S.view.key] = el.value; clearTimeout(S.gq); S.gq = setTimeout(renderGridBody, 120); return; }
        if (el.id === 'icon-q') { S.iconQ = el.value; renderIconGallery(); return; }
        if (el.id === 'pit-date') { S.pitDate = el.value; clearTimeout(S.pt); S.pt = setTimeout(() => { renderSide(); const i = $('#pit-date'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 500); return; }
        if (el.id === 'menu-code') { S.menuCode = el.value; clearTimeout(S.mt); S.mt = setTimeout(() => { renderSide(); const i = $('#menu-code'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 300); return; }
        if (el.matches('[data-chip-in]')) { showSuggest(el); return; }
        if (el.dataset.colorFor) { const t = document.getElementById(el.dataset.colorFor); t.value = el.value; t.dispatchEvent(new Event('input', { bubbles: true })); return; }
        if ('fx' in el.dataset || 'fy' in el.dataset) {
            const box = el.closest('[data-focus-for]'), t = document.getElementById(box.dataset.focusFor);
            t.value = `${$('[data-fx]', box).value}% ${$('[data-fy]', box).value}%`;
            t.dispatchEvent(new Event('input', { bubbles: true })); return;
        }
        if (el.dataset.rangeFor) { const t = document.getElementById(el.dataset.rangeFor); t.value = el.value; t.dispatchEvent(new Event('input', { bubbles: true })); return; }
        if ('oneline' in el.dataset && /[\r\n]/.test(el.value)) el.value = el.value.replace(/\s*[\r\n]+\s*/g, ' ');   // a pasted line break
        if (el.tagName === 'TEXTAREA') autosize(el);
        const holder = holderOf(el);
        if (!el.dataset.path || !holder) return;
        const v = readValue(el);
        if (v === Symbol.for('invalid')) return;
        const path = JSON.parse(el.dataset.path);
        setAt(holder, path, v);
        // A book turned into a scroll, or back: the look of the one doesn't suit the other
        if (S.view.key === 'tome' && path[0] === 'kind') ['coverDesign', 'coverColour', 'coverArt', ...(v === 'Scroll' ? Object.keys(curDef().fields).filter(k => ['Pages', 'Front matter'].includes(curDef().fields[k].section)) : [])].forEach(k => delete holder[k]);
        if (S.view.key === 'plane' && ['iconScale', 'iconX', 'iconY'].includes(path[path.length - 1])) nudgePlanePreview(holder);
        if (S.view.key === 'faction' && /^(name|crest)/.test(path[0])) redrawCrests(holder);
        if (S.view.key === 'tome' && /^(name|author|category|cover|spineText)/.test(path[0])) { clearTimeout(S.ct); S.ct = setTimeout(redrawCovers, 250); }
        if (S.view.key === 'tome') { bookFields.fill(); bookStudio.redraw(500, path); }
        if (path[path.length - 1] === 'cardIcon') { const cp = $('[data-card-prev]'); if (cp) cp.textContent = el.value.trim() || 'location_on'; }
        if (el.dataset.kind === 'markdown') {
            const prev = document.querySelector(`[data-preview="${CSS.escape(JSON.stringify(path))}"]`);
            if (prev) { clearTimeout(S.pt); S.pt = setTimeout(() => { prev.innerHTML = renderMd(el.value); }, 200); }
        }
        const row = el.closest('.row');
        if (row) {
            const img = $('img[data-thumb]', row);
            if (img && el.dataset.kind === 'text') { img.dataset.thumb = el.value; clearTimeout(S.tt); S.tt = setTimeout(loadThumbs, 400); }
            const ip = $('[data-icon-prev]', row); if (ip) ip.textContent = el.value || 'help';
            const sw = $('input[type=color]', row); if (sw && /^#[0-9a-f]{6}$/i.test(el.value)) sw.value = el.value;
            const rg = $('input[type=range]', row); if (rg && rg !== el) rg.value = el.value;
            // A world date: its weekday follows
            const wdd = row.classList.contains('wdate') && $('[data-weekday]', row);
            if (wdd && S.store.calendar) wdd.textContent = S.store.calendar.weekday(getAt(holder, path.slice(0, -1)) || {});
        }
        const hs = el.closest('[data-sheet]');
        if (hs) refreshSheetCalc(hs);
        const fb = el.closest('[data-focus-for]');
        if (fb && !('fx' in el.dataset) && !('fy' in el.dataset)) {
            const m = /^\s*(-?[\d.]+)%\s+(-?[\d.]+)%\s*$/.exec(el.value);
            if (m) { $('[data-fx]', fb).value = m[1]; $('[data-fy]', fb).value = m[2]; }
        }
        edited(false);
    });
    document.addEventListener('change', e => {
        const el = e.target;
        if (el.dataset.tint) el.className = tintCls(el.dataset.tint, el.value);
        if (el.dataset.gridF) { (S.gridF[S.view.key] = S.gridF[S.view.key] || {})[el.dataset.gridF] = el.value; renderGridBody(); $('#grid-scroll').scrollTop = 0; return; }
        if ('sigilFolio' in el.dataset) { sigilFromFolio(el.value, sigilPath(el)); return; }
        if ('sigilLink' in el.dataset) { if (el.value.trim()) sigilFromLink(el.value, sigilPath(el)); return; }
        if (!el.dataset.path || !holderOf(el)) return;
        // a cell of the grid, on the record open beside it: the form follows
        const row = el.closest('#board [data-rec]');
        if (row) { if (row.dataset.rec === S.sel) renderEditor(); if (el.tagName === 'SELECT' || el.type === 'checkbox') edited(false); return; }
        // a field other fields depend on (showIf, the map pin), or the name beside a point of the picture: redraw the form
        if (CONTROLLERS.has(keyOf(el)) || el.closest('.teller-row')) { edited(true); return; }
        if (el.tagName === 'SELECT' || el.type === 'checkbox') edited(false);
    });
    document.addEventListener('keydown', e => {
        const el = e.target;
        if (el.matches && el.matches('[data-chip-in]') && !e.ctrlKey && !e.metaKey && !e.altKey) {   // (Ctrl S, Ctrl K… still work here)
            if (e.key === 'ArrowDown') { e.preventDefault(); moveSuggest(el, 1); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); moveSuggest(el, -1); }
            else if (e.key === 'Enter' || (e.key === ',' && !el.closest('[data-chips]').dataset.to)) { e.preventDefault(); addChip(el); }
            else if (e.key === 'Escape') { $('.suggest', el.closest('[data-chips]')).hidden = true; e.stopPropagation(); }
            else if (e.key === 'Backspace' && !el.value && !el.closest('[data-chips]').dataset.wrap) {
                const box = el.closest('[data-chips]'), arr = getAt(curRecord(), JSON.parse(box.dataset.path));
                if (Array.isArray(arr) && arr.length) { arr.pop(); S.refocus = box.dataset.path; edited(true); }
            }
            return;
        }
        // menus: arrows move between the items
        if (el.closest && el.closest('#menu') && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            const items = $$('#menu button:not(:disabled)'), i = items.indexOf(el);
            const n = items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]; if (n) n.focus();
            return;
        }
        // the Atlas tree: Enter opens, ← → close / open, ↑ ↓ move
        if (el.matches && el.matches('#list-items [data-select][tabindex]') && !e.altKey && !e.ctrlKey) {
            const id = el.dataset.select, rows = $$('#list-items [data-select][tabindex]'), i = rows.indexOf(el);
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select({ kind: 'type', key: typeOfId(id) }, id); return; }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = rows[i + (e.key === 'ArrowDown' ? 1 : -1)]; if (n) n.focus(); return; }
            if (e.key === 'ArrowRight' && el.hasAttribute('aria-expanded')) { e.preventDefault(); if (el.getAttribute('aria-expanded') === 'false') toggleTree(id, true); else if (rows[i + 1]) rows[i + 1].focus(); return; }
            if (e.key === 'ArrowLeft') {
                e.preventDefault();
                if (el.getAttribute('aria-expanded') === 'true') toggleTree(id, false);
                else { const p = (S.store.get(id) || {}).parent, pe = p && $(`#list-items [data-select="${CSS.escape(p)}"]`); if (pe) pe.focus(); }
                return;
            }
        }
        const k = e.key.toLowerCase();
        // the grid: Enter goes to the same cell of the next row (Shift Enter: the one above), Esc takes the change back
        const cell = el.closest && !el.matches('td, select') && el.closest('#grid-body td[data-cell]');
        if (e.key === 'Escape' && el.closest && el.closest('#grid-body td[data-cell]')) { e.preventDefault(); e.stopPropagation(); cellCancel(el.closest('td')); return; }
        if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey && cell) {
            e.preventDefault();
            const tr = cell.parentElement, rows = $$('#grid-body tr.rw'), n = rows[rows.indexOf(tr) + (e.shiftKey ? -1 : 1)];
            const next = n && $(`td[data-cell="${cell.dataset.cell}"]`, n);
            if (next) next.focus(); else el.blur();
            return;
        }
        // a small table of a form: the same
        if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey && el.matches && el.matches('.otr textarea[data-oneline]')) {
            e.preventDefault();
            const td = el.closest('.otd'), tr = td.parentElement, n = e.shiftKey ? tr.previousElementSibling : tr.nextElementSibling;
            const next = n && n.matches('.otr') && $('textarea', n.children[[...tr.children].indexOf(td)]);
            if (next) { next.focus(); next.select(); }
            return;
        }
        // N: a new record of the list on screen · Shift N: of any kind (not while typing)
        const typing = el.closest && el.closest('input, textarea, select, [contenteditable="true"]');
        if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && k === 'n' && $('#modal').hidden && !$('#app').hidden) {
            e.preventDefault();
            if (e.shiftKey) newAnyKind(); else newHere();
            return;
        }
        if ((e.ctrlKey || e.metaKey) && k === 's') { e.preventDefault(); save(); return; }
        // Ctrl Z / Ctrl Shift Z (Ctrl Y): the dashboard's undo; in a text box, the box's own first
        if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y') && $('#modal').hidden && !$('#app').hidden) {
            const textBox = el.matches && el.matches('textarea, input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([data-chip-in])');
            if (textBox) return;
            e.preventDefault();
            if (k === 'y' || e.shiftKey) redo(); else undo();
            return;
        }
        if ((e.ctrlKey || e.metaKey) && k === 'k') { e.preventDefault(); quickOpen(); return; }
        if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); step(e.key === 'ArrowUp' ? -1 : 1); return; }
        if (e.key === 'Escape') {
            const menu = $('#menu');
            if (menu) { closeMenu(); return; }
            if (brewing && brewing.frame.isConnected) return;   // a potion's words are not lost to one key: Cancel closes it
            if (!$('#modal').hidden) { closeModal(); return; }
            // a board: Esc closes the record open beside it
            if (isBoard() && S.sel && !(el.closest && el.closest('#board'))) { e.preventDefault(); closeSel(); }
        }
    });
    document.addEventListener('focusin', e => { if (e.target.matches && e.target.matches('[data-chip-in]')) showSuggest(e.target); });
    document.addEventListener('focusout', e => {
        if (!e.target.matches || !e.target.matches('[data-chip-in]')) return;
        const sug = $('.suggest', e.target.closest('[data-chips]'));
        setTimeout(() => { if (sug && document.activeElement !== e.target) sug.hidden = true; }, 120);
    });
    document.addEventListener('mousedown', e => {
        const sg = e.target.closest('.sg[data-i]');
        if (sg) {
            e.preventDefault();
            const box = sg.closest('[data-chips]'), sug = $('.suggest', box);
            addChip($('.chip-in', box), sug._list[Number(sg.dataset.i)]);
        }
    });
    // Chips: drag to reorder
    let drag = null;
    document.addEventListener('dragstart', e => {
        const tok = e.target.closest && e.target.closest('.tok');
        if (!tok) return;
        drag = { box: tok.closest('[data-chips]'), i: Number(tok.dataset.i) };
        tok.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
    });
    document.addEventListener('dragover', e => {
        const tok = e.target.closest && e.target.closest('.tok');
        if (drag && tok && tok.closest('[data-chips]') === drag.box) e.preventDefault();
    });
    document.addEventListener('drop', e => {
        const tok = e.target.closest && e.target.closest('.tok');
        if (!drag || !tok || tok.closest('[data-chips]') !== drag.box) return;
        e.preventDefault();
        const arr = getAt(curRecord(), JSON.parse(drag.box.dataset.path)), j = Number(tok.dataset.i);
        const [v] = arr.splice(drag.i, 1); arr.splice(j, 0, v);
        drag = null; edited(true);
    });
    document.addEventListener('dragend', () => { drag = null; $$('.tok.dragging').forEach(t => t.classList.remove('dragging')); });
    // Records in the list: drag to reorder (dropRecord)
    let recDrag = null;
    const clearDrop = () => $$('#list-items .drop-before, #list-items .drop-after').forEach(li => li.classList.remove('drop-before', 'drop-after'));
    const dropSpot = e => {
        const li = e.target.closest && e.target.closest('#list-items .li[data-select]');
        if (!recDrag || !li || li.dataset.select === recDrag) return null;
        const type = typeOfId(recDrag), a = S.store.get(recDrag), b = S.store.get(li.dataset.select);
        if (!a || !b || !type || typeOfId(b.id) !== type || !sameShelf(type, a, b)) return null;
        const r = li.getBoundingClientRect();
        return { li, after: e.clientY > r.top + r.height / 2 };
    };
    document.addEventListener('dragstart', e => {
        const li = e.target.closest && e.target.closest('#list-items .li[draggable="true"]');
        if (!li) return;
        recDrag = li.dataset.select;
        li.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', recDrag);
    });
    document.addEventListener('dragover', e => {
        if (!recDrag) return;
        const spot = dropSpot(e);
        clearDrop();
        if (!spot) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        spot.li.classList.add(spot.after ? 'drop-after' : 'drop-before');
    });
    document.addEventListener('drop', e => {
        if (!recDrag) return;
        const spot = dropSpot(e), id = recDrag;
        recDrag = null; clearDrop();
        if (!spot) return;
        e.preventDefault();
        dropRecord(id, spot.li.dataset.select, spot.after);
    });
    document.addEventListener('dragend', () => {
        recDrag = null; clearDrop();
        $$('#list-items .li.dragging').forEach(li => li.classList.remove('dragging'));
    });
    // Map icons: a picture dropped on the gallery opens the new-icon dialog
    document.addEventListener('dragover', e => {
        if (!recDrag && !drag && e.target.closest && e.target.closest('#board') && S.view.key === 'mapIcons' && [...(e.dataTransfer.types || [])].includes('Files')) e.preventDefault();
    });
    document.addEventListener('drop', e => {
        if (recDrag || drag || !e.target.closest || !e.target.closest('#board') || S.view.key !== 'mapIcons' || !e.dataTransfer.files.length) return;
        e.preventDefault();
        newIconDialog({ file: e.dataTransfer.files[0] });
    });
    function closeSel() {
        S.sel = null;
        S.lastSel[`${S.view.kind}:${S.view.key}`] = null;
        S.wsLast[curWs()] = { view: S.view, sel: null };
        renderMain(); renderCrumbs(); renderList();
    }

    document.addEventListener('click', e => {
        if (!e.target.closest('#menu') && !e.target.closest('[aria-haspopup="menu"], [data-action="more"]')) closeMenu();
        const t = e.target.closest('[data-bulk-pick],[data-print-pick],[data-print-group],[data-ws],[data-icon],[data-nav],[data-select],[data-jump],[data-jump-single],[data-action],[data-sec]');
        // a row of the grid, outside its cells' controls: open it beside
        if (!t || t.matches('tr')) {
            const tr = e.target.closest('#board tr.rw');
            const cell = e.target.closest('[data-cell]'), pick = cell && $('select', cell);
            if (pick && e.target !== pick) { try { pick.showPicker(); } catch (err) { /* it has the focus: Space opens it */ } }
            if (tr && !cell && !e.target.closest('input, select, textarea, button, a')) select(S.view, tr.dataset.rec);
            if (!t) return;
        }
        if (t.dataset.bulkPick) { e.preventDefault(); e.stopPropagation(); bulkPick([t.dataset.bulkPick], !S.bulk.ids.has(t.dataset.bulkPick)); return; }
        if (t.dataset.printPick) { e.preventDefault(); const set = S.print.picked[S.view.key]; togglePick(S.view.key, [t.dataset.printPick], !set.has(t.dataset.printPick)); return; }
        if (t.dataset.printGroup) { const ids = S.print.groups[Number(t.dataset.printGroup)] || [], set = S.print.picked[S.view.key]; togglePick(S.view.key, ids, !ids.every(id => set.has(id))); return; }
        if (t.dataset.ws) { e.preventDefault(); closeModal(); goWs(t.dataset.ws); return; }
        if (t.dataset.icon) { select({ kind: 'single', key: 'mapIcons' }, t.dataset.icon === S.sel ? null : t.dataset.icon); return; }
        if (t.dataset.sec) { e.preventDefault(); const s = document.getElementById(t.dataset.sec); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
        if (t.dataset.nav) { e.preventDefault(); closeModal(); const [kind, key] = t.dataset.nav.split(':'); openTool(kind, key); return; }
        if (t.dataset.select) {
            if (e.target.closest('[data-action="tree-toggle"]')) return; // (handled below)
            const id = t.dataset.select;
            const view = S.view.kind === 'type' && S.data[S.view.key].some(r => r.id === id) ? S.view : typeOfId(id) ? { kind: 'type', key: typeOfId(id) } : S.view;
            if (isBoard() && id === S.sel && t.matches('.open')) { closeSel(); return; }
            select(view, id); return;
        }
        if (t.dataset.jump) { e.preventDefault(); jump(t.dataset.jump); return; }
        if (t.dataset.jumpSingle) { e.preventDefault(); closeModal(); select({ kind: 'single', key: t.dataset.jumpSingle }); return; }
        const a = t.dataset.action;
        const path = t.dataset.path ? JSON.parse(t.dataset.path) : null;
        const rec = curRecord();
        if (t.closest('#menu')) closeMenu();
        switch (a) {
            case 'close-modal': closeModal(); break;
            case 'new': newHere(); break;
            case 'new-place': newRecord({ parent: t.dataset.parent }, t.dataset.type); break;
            case 'quick-new': newRecord({}, t.dataset.type); break;
            case 'ref-new': if (rec && path) newRecord({ assign: { rec, path } }, t.dataset.type); break;
            case 'tree-toggle': e.stopPropagation(); toggleTree(t.dataset.id); break;
            case 'camp': S.camp = t.dataset.camp; rememberUI(); renderNav(); renderList(); refreshChrome(); if (S.page === 'home') renderHome(); break;
            case 'show-issues': showIssues(false); break;
            case 'save': save(); break;
            case 'close-sel': closeSel(); break;
            case 'undo': undo(); break;
            case 'redo': redo(); break;
            case 'backups': showBackups(); break;
            case 'folio-handout': folioHandout(); break;
            case 'folio-share': folioShare(t); break;
            case 'folio-library': folioLibrary(); break;
            case 'grid-sort': {
                const k = t.dataset.key, cur = S.gridSort[S.view.key];
                if (!cur || cur.key !== k) S.gridSort[S.view.key] = { key: k, dir: 1 };
                else if (cur.dir > 0) cur.dir = -1;
                else delete S.gridSort[S.view.key];
                renderBoard(true); break;
            }
            case 'grid-fold': {
                const open = gridOpen(S.view.key), k = t.dataset.key;
                if (open.has(k)) open.delete(k); else open.add(k);
                renderGridBody();
                const h = $(`#grid-body [data-action="grid-fold"][data-key="${CSS.escape(k)}"]`);
                if (h) { h.focus({ preventScroll: true }); const sc = $('#grid-scroll'), y = h.closest('tr').offsetTop - $('#grid-head').offsetHeight; if (y < sc.scrollTop) sc.scrollTop = y; }
                break;
            }
            case 'grid-foldall': S.gridOpen[S.view.key] = new Set(t.dataset.open ? S.data[S.view.key].map(r => groupKey(S.view.key, r)) : []); renderGridBody(); break;
            case 'grid-reset': delete S.gridSort[S.view.key]; S.gridF[S.view.key] = {}; S.gridQ[S.view.key] = ''; renderBoard(true); break;
            case 'sec-add': secAddMenu(t); break;
            case 'obj-add-block': {
                const key = t.dataset.key, f = curDef().fields[key];
                rec[key] = emptyFor(f);
                S.scrollTo = secId(f.section);
                edited(true); break;
            }
            case 'remove-block': removeBlock(t.dataset.key); break;
            case 'sheet-new': sheetNew(t.dataset.hero || (rec && rec.id), t.dataset.camp); break;
            case 'sheet-open': { const c = S.store.get(t.dataset.camp); S.scrollTo = c ? secId(sheetSecTitle(c)) : null; jump(t.dataset.hero); break; }
            case 'sheet-remove': {
                const i = Number(t.dataset.i), sh = (rec.sheets || [])[i];
                modal(`<h3>Delete the sheet of ${esc(sh && sh.hero ? nameOf(sh.hero) : 'this hero')}?</h3><p>Its level, statistics, attacks, spells, features and what the hero carries in ${esc(rec.name)} go with it. Nothing is written until you save.</p>
                    <div class="foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn danger" id="sr-ok">Delete</button></div>`);
                $('#sr-ok').addEventListener('click', () => { rec.sheets.splice(i, 1); closeModal(); edited(true); });
                break;
            }
            case 'icon-pick': iconPicker(path); break;
            case 'go-icons': closeModal(); openTool('single', 'mapIcons'); break;
            case 'icon-new': newIconDialog(); break;
            case 'icon-replace': newIconDialog({ replace: S.sel }); break;
            case 'icon-rename': renameIcon(); break;
            case 'icon-delete': deleteIcon(); break;
            case 'icon-adopt': adoptIcon(t.dataset.id); break;
            case 'more': moreMenu(t); break;
            case 'feature': if (rec && !isSingle()) featureRecord(rec.id, t.dataset.on === '1'); break;
            case 'toggle-hidden': if (rec && !isSingle()) setHidden(rec, !rec.hidden); break;
            case 'reveal': { const id = t.dataset.id, ty = typeOfId(id), r = ty && S.data[ty].find(x => x.id === id); if (r) setHidden(r, false); break; }
            case 'toggle-side': S.side[sideMode()] = !S.side[sideMode()]; applySide(); break;
            case 'card-side': S.cardSide = t.dataset.side; renderSide(); break;
            case 'sample-deck': S.sample.deck = t.dataset.deck; renderSide(); break;
            case 'sample-again': S.sample.n++; renderSide(); break;
            case 'print-mode': S.print.on = !S.print.on; renderList(); break;
            case 'print-all': togglePick(S.view.key, S.print.groups.flat(), true); break;
            case 'print-none': togglePick(S.view.key, [...S.print.picked[S.view.key]], false); break;
            case 'print-open': printDialog(); break;
            case 'add-here': {
                // "+ Rumour / + Notice" from a POI or settlement: open the new-record dialog on that type
                // (data-field: the field it fills, e.g. a new card's deck; default where)
                newRecord(t.dataset.type === 'poi' ? { parent: t.dataset.where } : { [t.dataset.field || 'where']: t.dataset.where }, t.dataset.type);
                break;
            }
            case 'found-add': {
                const where = $('#found-add') && $('#found-add').value;
                if (where && addFoundIn(rec.id, where)) { edited(true); renderSide(); toast('Added — not saved yet'); }
                break;
            }
            case 'collapse': {
                if (e.target.closest('button')) return;
                const k = t.dataset.key;
                S.collapsed.has(k) ? S.collapsed.delete(k) : S.collapsed.add(k);
                const box = t.closest('.sec');
                if (box) box.classList.toggle('collapsed', S.collapsed.has(k)); else renderEditor();
                if (box) autosizeAll();
                break;
            }
            case 'fold': {
                if (e.target.closest('button')) return;
                const box = t.closest('.card'), fold = !box.classList.contains('collapsed'), b = $('.card-fold', t);
                S.cards.set(cardKey(path), fold);
                box.classList.toggle('collapsed', fold);
                b.setAttribute('aria-expanded', String(!fold));
                b.innerHTML = cardTitle(fieldAt(path), getAt(rec, path), path[path.length - 1]);
                autosizeAll();
                break;
            }
            case 'fold-all': {
                (getAt(rec, path) || []).forEach((_, i) => S.cards.set(cardKey([...path, i]), !!t.dataset.fold));
                renderEditor();
                break;
            }
            case 'links-more': S.linksAll = S.sel; renderSide(); break;
            case 'md-preview': S.previews.has(t.dataset.key) ? S.previews.delete(t.dataset.key) : S.previews.add(t.dataset.key); renderEditor(); break;
            case 'list-add': {
                if (isSingle() && S.view.key === 'schedule' && path.join('.') === 'sessions' && ATH.upcoming) { scheduleAdd(); break; }
                const arr = getAt(rec, path);
                const item = t.dataset.object ? {} : '';
                if (S.view.key === 'tome' && path[0] === 'circles') {   // a name that says nothing of the folio it comes from
                    const names = (rec.circles || []).map(c => c.name); let n = names.length + 1; while (names.includes(`Circle ${n}`)) n++;
                    item.name = `Circle ${n}`;
                }
                if (Array.isArray(arr)) arr.push(item); else setAt(rec, path, [item]);
                S.cards.set(cardKey([...path, getAt(rec, path).length - 1]), false);
                edited(true); break;
            }
            case 'remove': {
                const parentPath = path.slice(0, -1), last = path[path.length - 1];
                const holder = parentPath.length ? getAt(rec, parentPath) : rec;
                if (Array.isArray(holder)) { holder.splice(last, 1); shiftCards(parentPath, i => (i === last ? null : i > last ? i - 1 : i)); } else delete holder[last];
                if (t.closest('[data-chips]')) S.refocus = t.closest('[data-chips]').dataset.path;
                edited(true); break;
            }
            case 'move': {
                const arr = getAt(rec, path.slice(0, -1)), i = path[path.length - 1], j = i + Number(t.dataset.dir);
                if (j >= 0 && j < arr.length) { [arr[i], arr[j]] = [arr[j], arr[i]]; shiftCards(path.slice(0, -1), n => (n === i ? j : n === j ? i : n)); edited(true); }
                break;
            }
            case 'obj-add': {
                setAt(rec, path, { ...emptyFor(fieldAt(path)), ...fieldAt(path).start });
                edited(true); break;
            }
            case 'place': placeOnMap(path); break;
            case 'pick-image': pickImage(path); break;
            case 'upload-image': uploadPicture(path, t.dataset.dir, S.view.key === 'tome' ? bookStudio.took(path) : undefined); break;
            case 'sigil-file': sigilFile(sigilPath(t)); break;
            case 'mark-insert': bookStudio.place(t.dataset.kind, +t.dataset.index); break;
            case 'sigil-clear': { const p = sigilPath(t); delete getAt(rec, p.slice(0, -1))[p[p.length - 1]]; edited(true); break; }
            case 'read-size': readSize(path); break;
            case 'move-record': moveRecord(Number(t.dataset.dir)); break;
            case 'schedule-add': scheduleAdd(); break;
            case 'potion-brew': potionBrewer(rec); break;
            case 'potion-new': potionBrewer(null,
                t.dataset.recipe ? { recipe: JSON.parse(t.dataset.recipe), seed: t.dataset.seed }
                    : t.dataset.part ? { part: t.dataset.part === 'principle' ? 'active' : t.dataset.part, id: rec.id } : null); break;
            case 'mark-find': potionBrewer(null, { mark: ($('#mark-in') || {}).value || '' }); break;
            case 'potion-import': potionImport(rec); break;
            case 'potion-refill': potionRefill(rec); break;
            case 'potion-clear': delete rec.potion; edited(true); toast('Potion removed (the card’s text is unchanged) — not saved yet'); break;
            case 'schedule-sort': scheduleSort(); break;
            case 'schedule-prune': schedulePrune(); break;
            case 'rename': renameRecord(); break;
            case 'duplicate': duplicateRecord(); break;
            case 'bulk-mode': bulkMode(!S.bulk.on); break;
            case 'bulk-all': bulkPick(bulkShownIds(), true); break;
            case 'bulk-none': bulkPick([...S.bulk.ids], false); break;
            case 'bulk-edit': bulkDialog(); break;
            case 'bulk-hide': bulkHide(t.dataset.on === '1'); break;
            case 'bulk-dup': bulkDuplicate(); break;
            case 'delete': deleteRecord(); break;
        }
    });
    // A click on a chips box (outside a chip) focuses its input
    document.addEventListener('click', e => {
        const box = e.target.closest('[data-chips]');
        if (box && !e.target.closest('.tok, .suggest, input')) $('.chip-in', box).focus();
    });
    $('#new-btn').addEventListener('click', newHere);
    $('#undo-btn').addEventListener('click', undo);
    $('#redo-btn').addEventListener('click', redo);
    $('#help-btn').addEventListener('click', () => setShowHelp(!$('#app').classList.contains('show-help')));
    $('#new-more').addEventListener('click', e => atlasAddMenu(e.currentTarget));
    $('#camp-btn').addEventListener('click', e => campMenu(e.currentTarget));
    $('#save-btn').addEventListener('click', save);
    $('#publish-btn').addEventListener('click', publish);
    $('#qo-btn').addEventListener('click', quickOpen);
    $('#issues-pill').addEventListener('click', () => showIssues(false));
    $('#collapse-btn').addEventListener('click', () => {
        const app = $('#app');
        // the list folded by the previews panel: bringing it back closes the panel
        if (app.classList.contains('side-pair')) { S.side.narrow = false; app.classList.remove('list-collapsed'); applySide(); }
        else app.classList.toggle('list-collapsed');
        rememberUI();
    });
    narrowMq.addEventListener('change', applySide);
    drawerMq.addEventListener('change', applySide);
    // The text boxes fit their text again once the columns have moved
    $('#app').addEventListener('transitionend', e => { if (e.target.id === 'app') { fitHead(); autosizeAll(); } });
    // A folded card opens from the keyboard
    $('#editor').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('card-fold')) { e.preventDefault(); e.target.click(); } });
    $('#reload-btn').addEventListener('click', async () => {
        if (dirtyFiles().length && !confirm('Reload from disk and lose the unsaved changes?')) return;
        await reloadDisk();
        publishCount();
        toast('Reloaded from disk');
    });
    async function reloadDisk() {
        kv.set(DRAFT_KEY, null);
        S.thumbs.clear(); S.assets = {}; S.removals.clear();
        await loadAll(); await listIcons(); S.loadedIcons = new Set(iconList().map(i => i && i.id));
        if (!isSingle() && S.sel && !S.data[S.view.key].some(r => r.id === S.sel)) S.sel = null;
        S.boardShown = null;
        renderAll();
    }
    const fitHead = () => { const ed = $('#editor'), h = $('.ed-head'); if (h) ed.style.setProperty('--head-h', `${h.offsetHeight}px`); };
    window.addEventListener('resize', fitHead);
    window.addEventListener('beforeunload', e => { if (rootHandle || TEST || APP) { if (dirtyFiles().length) { e.preventDefault(); e.returnValue = ''; } } });

    /* =================================================================
       START
       ================================================================= */
    async function start() {
        try {
            await loadAll();
        } catch (e) {
            gateError(e.message);
            return;
        }
        await listIcons();
        S.loadedIcons = new Set(iconList().map(i => i && i.id));
        $('#gate').hidden = true;
        $('#app').hidden = false;
        $('#brand').title = `Athenaeum · ${io.name()}`;
        let help = false; try { help = localStorage.getItem('athenaeum.dashboard.help') === '1'; } catch (e) { /* private mode */ }
        setShowHelp(help);
        await restoreUI();
        if (!S.camp) S.camp = S.store.settings.currentCampaign || 'all';
        renderAll();
        const active = $('#list-items .li.active');
        if (active) active.scrollIntoView({ block: 'nearest' });
        draftOffer();
        publishCount();
    }
    function gateError(msg) {
        const el = $('#gate-error');
        el.textContent = msg; el.hidden = false;
    }
    async function useFolder(handle) {
        $('#gate-error').hidden = true;
        rootHandle = handle;
        if (await folderIO.read('data/schema.js') === null) {
            rootHandle = null;
            gateError('That folder has no data/schema.js. Pick the website\'s root folder (the one with index.html).');
            return;
        }
        await kv.set('root', handle);
        start();
    }
    async function boot() {
        if (TEST) { start(); return; }
        if (APP) {
            new EventSource('/api/alive');   // held open: the app stops once this window is closed
            $('#link-btn').hidden = true;
            await start(); return;
        }
        if (!window.showDirectoryPicker) {
            gateError('This browser cannot open local folders. Use Chrome, Edge or Brave.');
            $('#link-btn').disabled = true;
            return;
        }
        $('#link-btn').addEventListener('click', async () => {
            try { await useFolder(await window.showDirectoryPicker({ mode: 'readwrite' })); }
            catch (e) { if (e.name !== 'AbortError') gateError(e.message); }
        });
        const saved = await kv.get('root');
        if (saved) {
            const btn = $('#reopen-btn');
            btn.textContent = `Reopen “${saved.name}”`;
            btn.hidden = false;
            btn.addEventListener('click', async () => {
                try {
                    const perm = await saved.requestPermission({ mode: 'readwrite' });
                    if (perm === 'granted') useFolder(saved); else gateError('Permission was not granted.');
                } catch (e) { gateError(e.message); }
            });
            // Permission still held (same browser session, or "Allow on every visit"): no click
            // needed. Otherwise the browser insists on one, on the Reopen button above.
            const perm = await saved.queryPermission({ mode: 'readwrite' }).catch(() => 'prompt');
            if (perm === 'granted') await useFolder(saved);
        }
    }
    // The gate stays invisible until we know it is needed, so that it doesn't flash on reopening.
    boot().finally(() => { $('#gate').style.visibility = ''; const b = $('#reopen-btn'); if (!b.hidden) b.focus(); });
})();