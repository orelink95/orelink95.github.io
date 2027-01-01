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
    const textOf = (tome, blank) => hasText(tome) ? store.autolink(store.md(pages.withImages(tome), { dropCap: true, book: true }), { exclude: tome.id }) : `<p class="tome-blank">${blank}</p>`;

    window.openTomeModal = async (id) => {
        const tome = tomesData.find(t => t.id === id);
        if (!tome) return;
        cameFrom = document.activeElement;
        // What is inside a book or a scroll is laid out by scripts/book-pages.js
        const scroll = tome.kind === 'Scroll', blank = scroll ? 'Nothing is left of the writing.' : 'The pages of this copy are blank.';
        if (!scroll) modal.classList.remove('hidden');   // (a book is measured on the screen)
        const book = pages.open(opened, tome, { text: t => textOf(t, blank), vault: vaultLink(tome), close: CLOSE });
        turn = book.turn; reopen = book.resize;
        if (scroll) await book.ready;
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
