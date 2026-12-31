/* =====================================================================
   SITE SEARCH — the magnifier of the header, and Ctrl K (⌘ K on a Mac).
   ---------------------------------------------------------------------
   Loaded by general-scripts.js (openSearch) the first time it is asked
   for, on every page. It reads the records through the store, so what is
   hidden from players is already gone, and leaves out what the site keeps
   back: drafts, sealed gods, planes and events, unlisted countries, and
   items nobody has found yet.
       Athenaeum.search.toggle()       opens or closes the panel
       Athenaeum.search.find(store, 'shad') -> the matching entries, best first
   Styles: components.css (.site-find).
   ===================================================================== */
(function () {
    const ATH = window.Athenaeum = window.Athenaeum || {};
    const LIMIT = 5;
    const TEXT_FROM = 3;    // letters typed before the texts are searched too, not only the names

    // What is searched, in the order equal matches are listed. `more`: what follows the type's name.
    const TYPES = {
        npc: { label: 'NPC', icon: 'group', more: r => r.role },
        hero: { label: 'Hero', icon: 'local_fire_department', more: r => r.raceClass },
        faction: { label: 'Faction', icon: 'swords' },
        poi: { label: 'Place', icon: 'location_on', more: townOf },
        settlement: { label: 'Settlement', icon: 'home_work', more: parentOf },
        district: { label: 'District', icon: 'home_work', more: parentOf },
        country: { label: 'Country', icon: 'fort', more: parentOf },
        continent: { label: 'Continent', icon: 'map' },
        item: { label: 'Item', icon: 'diamond', more: r => r.rarity },
        session: { label: 'Session', icon: 'history_edu', more: (r, store) => (store.get(r.campaign) || {}).name },
        campaign: { label: 'Campaign', icon: 'auto_stories' },
        deity: { label: 'Deity', icon: 'brightness_7', more: r => r.epithet },
        plane: { label: 'Plane', icon: 'blur_circular', more: r => r.epithet },
        creature: { label: 'Creature', icon: 'pets' },
        spell: { label: 'Spell', icon: 'auto_fix_high' },
        tome: { label: 'Book', icon: 'menu_book', more: r => r.author },
        event: { label: 'Event', icon: 'hourglass_top' },
        festival: { label: 'Festival', icon: 'celebration' },
        handout: { label: 'Handout', icon: 'contract', more: r => r.category },
    };
    // Public texts only: the DM's fields and the characters' secrets are not searched
    const TEXTS = ['subtitle', 'epithet', 'role', 'summary', 'shortDesc', 'description', 'body', 'biography', 'backstory', 'recap'];

    function townOf(r, store) { return (store.ancestors(r.id).filter(p => store.typeOf(p) === 'settlement').pop() || store.parent(r.id) || {}).name; }
    function parentOf(r, store) { return (store.parent(r.id) || {}).name; }

    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fromRoot = path => (/^([a-z]+:|\/)/i.test(path) ? path : (ATH.base || '') + path);
    // Without capitals or accents, letter for letter (so a match can be marked in the name)
    const fold = s => Array.from(String(s ?? ''), c => (c === '’' ? "'" : c.normalize('NFD')[0].toLowerCase()[0])).join('');

    /* ---------- the entries, made once per page ---------- */
    let entries = null;
    function entriesOf(store) {
        const found = new Set(store.all('session').flatMap(s => s.loot || []));
        store.all('campaign').forEach(c => [...(c.inventory || []), ...(c.sheets || []).flatMap(s => ((s && s.inventory) || []).map(l => l && l.item))]
            .forEach(id => found.add(id)));
        const kept = (type, r) => !r.draft && !r.unlisted && store.revealed(r) && (type !== 'item' || found.has(r.id));

        const records = Object.entries(TYPES).flatMap(([type, t]) => store.all(type).filter(r => kept(type, r)).map(r => {
            const file = type === 'handout' && r.file;      // a handout has no page: its file
            const href = file || store.url(r);
            const picture = r.avatar || r.portrait || (type === 'item' || type === 'creature' ? r.image : '');
            return href && {
                name: r.name, href: fromRoot(href), newTab: !!file, icon: t.icon,
                picture: typeof picture === 'string' && picture ? fromRoot(picture) : '',
                about: [t.label, t.more && t.more(r, store)].filter(Boolean).join(' · '),
                key: fold(r.name), aliases: (r.aliases || []).map(fold),
                text: fold(TEXTS.map(k => (typeof r[k] === 'string' ? store.plain(r[k]) : '')).join(' ')),
            };
        }));
        // The places and residents of a plane, which live on its page
        const parts = store.all('plane').flatMap(p => store.planeParts(p)).filter(v => store.partRevealed(v)).map(v => ({
            name: v.name, href: fromRoot(store.partUrl(v)), icon: v.part === 'place' ? 'location_on' : 'group',
            about: `${v.part === 'place' ? 'Place' : 'Resident'} · ${v.plane.name}`,
            key: fold(v.name), aliases: v.aliases.map(fold), text: '',
        }));
        return [...records, ...parts].filter(Boolean);
    }

    // Names first (from their start, then from the start of a word, then anywhere),
    // then other names, then texts holding every word typed
    function find(store, query) {
        const q = fold(query.trim());
        if (!q) return [];
        entries = entries || entriesOf(store);
        const words = q.split(/\s+/);
        const rank = e => {
            const at = e.key.indexOf(q);
            if (at === 0) return 0;
            if (` ${e.key}`.includes(` ${q}`)) return 1;
            if (at > 0) return 2;
            if (e.aliases.some(a => a.includes(q))) return 3;
            if (q.length >= TEXT_FROM && words.every(w => ` ${e.text} ${e.key}`.includes(` ${w}`))) return 4;
            return -1;
        };
        return entries.map(entry => ({ entry, rank: rank(entry) })).filter(x => x.rank >= 0)
            .sort((a, b) => a.rank - b.rank).map(x => x.entry);
    }

    /* ---------- the panel ---------- */
    let panel, input, list, note, opener = null, active = 0;

    function build() {
        panel = document.createElement('div');
        panel.className = `site-find${document.body.dataset.section === 'archive' ? ' site-find--archive' : ''}`;
        panel.id = 'site-find';
        panel.setAttribute('role', 'search');
        panel.hidden = true;
        panel.innerHTML = `
            <div class="site-find__field">
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.6"/><path d="M15 15.2 21 21.4"/></svg>
                <input type="text" class="site-find__input" role="combobox" aria-label="Search the site" aria-controls="site-find-list" aria-expanded="false"
                    aria-autocomplete="list" placeholder="A name, a place, a word…" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go">
                <kbd class="site-find__key">Esc</kbd>
            </div>
            <ul class="site-find__list" id="site-find-list" role="listbox" aria-label="Results"></ul>
            <p class="site-find__none" role="status"></p>`;
        // Outside <body>: a filter on it would pin the panel to the page
        document.documentElement.appendChild(panel);
        input = panel.querySelector('input');
        list = panel.querySelector('ul');
        note = panel.querySelector('.site-find__none');

        input.addEventListener('input', render);
        panel.addEventListener('keydown', e => {
            if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
            const links = list.querySelectorAll('a');
            if (e.key === 'Enter' && e.target === input && links.length) { e.preventDefault(); links[active].click(); }
            const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
            if (step && links.length) { e.preventDefault(); light((active + step + links.length) % links.length); }
        });
        list.addEventListener('mousemove', e => {
            const link = e.target.closest('a');
            if (link) light(Number(link.dataset.i));
        });
        list.addEventListener('click', e => { if (e.target.closest('a')) close(); });
        // A picture that does not load leaves its place to the icon
        list.addEventListener('error', e => { if (e.target.matches('img')) e.target.remove(); }, true);
        document.addEventListener('pointerdown', e => {
            if (!panel.hidden && !panel.contains(e.target) && !e.target.closest('.site-header__find')) close(false);
        });
        window.addEventListener('pageshow', () => close(false));    // back from a result
    }

    function light(i) {
        active = i;
        list.querySelectorAll('a').forEach((a, n) => {
            a.classList.toggle('is-active', n === i);
            a.setAttribute('aria-selected', n === i);
        });
        input.setAttribute('aria-activedescendant', `site-find-${i}`);
    }

    // The name, with what was typed in gold
    function marked(name, query) {
        const q = fold(query.trim()), at = fold(name).indexOf(q);
        const letters = Array.from(name), part = (a, b) => esc(letters.slice(a, b).join(''));
        return at < 0 ? esc(name) : `${part(0, at)}<b>${part(at, at + q.length)}</b>${part(at + q.length)}`;
    }

    async function render() {
        const query = input.value;
        let results = [], failed = false;
        try { results = find(await ATH.ready, query); }
        catch (e) { failed = true; console.error('[Athenaeum] search:', e.message); }
        if (query !== input.value) return;      // typed on while the data was loading
        const shown = results.slice(0, LIMIT);
        list.innerHTML = shown.map((e, i) => `
            <li role="presentation"><a id="site-find-${i}" role="option" data-i="${i}" tabindex="-1" class="site-find__link" href="${esc(e.href)}"${e.newTab ? ' target="_blank" rel="noopener noreferrer"' : ''}>
                <span class="site-find__pic"><span class="material-symbols-outlined" aria-hidden="true">${e.icon}</span>${e.picture ? `<img src="${esc(e.picture)}" alt="">` : ''}</span>
                <span class="site-find__text">
                    <span class="site-find__name">${marked(e.name, query)}</span>
                    <span class="site-find__about">${esc(e.about)}</span>
                </span>
            </a></li>`).join('');
        list.hidden = !shown.length;
        note.textContent = failed ? 'The archive could not be read.' : query.trim() && !shown.length ? 'Nothing in the archive matches.' : '';
        note.hidden = !note.textContent;
        input.setAttribute('aria-expanded', String(!!shown.length));
        if (shown.length) light(0); else input.removeAttribute('aria-activedescendant');
    }

    const mark = open => document.querySelectorAll('.site-header__find').forEach(b => {
        b.classList.toggle('is-open', open);
        b.setAttribute('aria-expanded', String(open));
    });
    function open() {
        if (!panel) build();
        opener = document.activeElement;
        panel.hidden = false;
        mark(true);
        input.focus({ preventScroll: true });
        input.select();
        render();
    }
    function close(refocus = true) {
        if (!panel || panel.hidden) return;
        panel.hidden = true;
        mark(false);
        if (refocus && opener) opener.focus({ preventScroll: true });
    }

    ATH.search = { find, toggle: () => (panel && !panel.hidden ? close() : open()) };
})();
