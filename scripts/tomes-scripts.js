// scripts/tomes-scripts.js — the shelf of tomes (data/tomes.json)

document.addEventListener("DOMContentLoaded", async () => {
    Athenaeum.sky(document.getElementById('sky'));
    const store = await Athenaeum.ready;
    const tomesData = store.all('tome').filter(t => !t.draft);
    liftOutOfBody(document.getElementById('tome-modal'));   // stays on screen when the page is scrolled
    const grid = document.getElementById('tome-grid');
    const searchInput = document.getElementById('tome-search');
    const filtersContainer = document.getElementById('tome-filters');
    let currentCategory = 'All';

    const covers = Athenaeum.bookCovers;
    let ready = false;   // the fonts of the drawn covers have loaded

    function renderFilters() {
        const categories = ['All', ...[...new Set(tomesData.map(t => t.category))].filter(Boolean).sort()];
        filtersContainer.innerHTML = categories.map(cat =>
            `<button class="tome-filter${cat === currentCategory ? ' is-active' : ''}" onclick="setTomeCategory('${cat}')">${cat}</button>`
        ).join('');
    }

    window.setTomeCategory = (cat) => {
        currentCategory = cat;
        applyFilters();
        renderFilters();
    };

    function renderGrid(tomes) {
        if (tomes.length === 0) {
            grid.innerHTML = `<p class="tome-grid__empty">No book on the shelf matches.</p>`;
            return;
        }

        // A drawn cover or scroll (scripts/book-covers.js) stays blank until its fonts are here
        grid.innerHTML = tomes.map(tome => {
            const wide = covers.DESIGNS[covers.designOf(tome)]?.wide, scroll = tome.kind === 'Scroll';
            return `<div onclick="openTomeModal('${tome.id}')" class="tome-book${wide ? ' tome-book--wide' : ''}">${ready || !covers.designOf(tome) ? covers.html(tome) : `<div class="${scroll ? 'sc sc-blank' : 'bk'}"></div>`}</div>`;
        }).join('');
        covers.paint(grid, { keep: true });
        // Books and scrolls open from the keyboard too
        grid.querySelectorAll('.tome-book').forEach((el, i) => {
            el.tabIndex = 0;
            el.setAttribute('role', 'button');
            el.setAttribute('aria-label', tomes[i].name);
            el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); } };
        });
    }

    function applyFilters() {
        const query = searchInput.value.toLowerCase();
        const filtered = tomesData.filter(t => {
            const matchSearch = t.name.toLowerCase().includes(query) || (t.author || '').toLowerCase().includes(query);
            const matchCategory = currentCategory === 'All' || t.category === currentCategory;
            return matchSearch && matchCategory;
        });
        renderGrid(filtered);
    }

    searchInput.addEventListener('input', applyFilters);

    // ---------- Reading: a book opens on two pages (one on a phone), a scroll unrolls ----------
    const modal = document.getElementById('tome-modal'), opened = document.getElementById('tome-open');
    const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
    let turn = () => { }, reopen = null, cameFrom = null;

    const CLOSE = `<button class="tome-close" onclick="closeTomeModal()" aria-label="Close"><span class="material-symbols-outlined">close</span></button>`;
    // Its card in the Artifact Vault, if it has one and the party has found it
    function vaultLink(tome) {
        const item = tome.item && store.get(tome.item);
        const found = item && store.backrefs(item).some(r => !['deity', 'tome'].includes(store.typeOf(r)));
        return found ? `<a class="tome-vault" href="vault.html?item=${esc(item.id)}"><span class="material-symbols-outlined" aria-hidden="true">playing_cards</span><u>See its card in the Vault</u></a>` : '';
    }
    const pages = Athenaeum.bookPages, hasText = tome => tome.body || tome.circles || tome.images;
    const textOf = (tome, blank) => hasText(tome) ? store.autolink(store.md(pages.withImages(tome), { dropCap: tome.kind !== 'Scroll', book: true }), { exclude: tome.id }) : `<p class="tome-blank">${blank}</p>`;

    async function openScroll(tome) {
        await covers.prepare([tome]);
        const look = covers.reader(tome);
        opened.className = 'open-scroll'; opened.style.cssText = '';
        opened.innerHTML = `${look.roller}
            <div class="open-scroll__sheet">${CLOSE}
                <div class="open-scroll__text custom-scrollbar" tabindex="0">
                    <div class="open-scroll__emblem">${look.emblem}</div>
                    <h2 id="tome-modal-title" style="${esc(look.titleStyle)}">${esc(tome.name)}</h2>
                    <p class="open-scroll__author">${esc(tome.author || 'An unknown hand')}</p>
                    ${textOf(tome, 'Nothing is left of the writing.')}
                    ${vaultLink(tome)}
                </div>
            </div>${look.roller}`;
        for (const [k, v] of Object.entries(look.style)) opened.style.setProperty(k, v);
        opened.classList.toggle('is-light', look.light);
        // on coloured paper a circle takes the inks of the writing: its own might not show
        const hue = el => { const m = getComputedStyle(el).color.match(/[\d.]+/g); return '#' + m.slice(0, 3).map(v => Math.round(+v).toString(16).padStart(2, '0')).join(''); };
        const ink = hue(opened.querySelector('.open-scroll__text')), second = hue(opened.querySelector('.open-scroll__author'));
        const bright = parseInt(ink.slice(1, 3), 16) * .3 + parseInt(ink.slice(3, 5), 16) * .59 + parseInt(ink.slice(5), 16) * .11 > 128;
        await pages.figures(opened.querySelector('.open-scroll__text'), tome, undefined, bright);
        covers.circles(opened, tome, look.light ? {} : { dark: bright, inks: { primary: ink, gilt: second, ink } });
    }

    // Everything inside a book is laid out by scripts/book-pages.js
    function openBook(tome) {
        modal.classList.remove('hidden');
        const book = pages.open(opened, tome, { text: t => textOf(t, 'The pages of this copy are blank.'), vault: vaultLink(tome), close: CLOSE });
        turn = book.turn; reopen = book.resize;
    }

    window.openTomeModal = async (id) => {
        const tome = tomesData.find(t => t.id === id);
        if (!tome) return;
        cameFrom = document.activeElement;
        turn = () => { }; reopen = null;
        if (tome.kind === 'Scroll') await openScroll(tome); else openBook(tome);
        modal.classList.remove('hidden');
        opened.querySelector('.tome-close').focus({ preventScroll: true });
    };
    window.closeTomeModal = () => {
        modal.classList.add('hidden');
        if (cameFrom && cameFrom.isConnected) cameFrom.focus({ preventScroll: true });
    };
    window.addEventListener('resize', () => { if (reopen && !modal.classList.contains('hidden')) reopen(); });
    document.addEventListener('keydown', e => {
        if (modal.classList.contains('hidden')) return;
        if (e.key === 'Escape') window.closeTomeModal();
        if (e.key === 'ArrowRight' || e.key === 'PageDown') turn(1);
        if (e.key === 'ArrowLeft' || e.key === 'PageUp') turn(-1);
        if (e.key === 'Tab') {   // the keyboard stays in the open book
            const list = [...opened.querySelectorAll('a[href], button:not(:disabled), [tabindex="0"]')], i = list.indexOf(document.activeElement);
            if (list.length && (e.shiftKey ? i <= 0 : i === list.length - 1)) { e.preventDefault(); list[e.shiftKey ? list.length - 1 : 0].focus({ preventScroll: true }); }
        }
    });

    renderFilters();
    const linked = new URLSearchParams(window.location.search).get('id');
    if (linked) window.openTomeModal(linked);   // tomes.html?id=… opens that tome

    applyFilters();
    await covers.prepare(tomesData);
    ready = true;
    applyFilters();
});
