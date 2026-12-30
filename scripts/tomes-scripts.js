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
    const textOf = (tome, blank) => tome.body || tome.circles ? store.autolink(store.md(covers.withCircles(tome), { dropCap: tome.kind !== 'Scroll' }), { exclude: tome.id }) : `<p class="tome-blank">${blank}</p>`;

    async function openScroll(tome) {
        await covers.prepare([tome]);
        const look = covers.reader(tome);
        opened.className = 'open-scroll';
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
        covers.circles(opened, tome, look.light ? {} : { dark: bright, inks: { primary: ink, gilt: second, ink } });
    }

    // A chapter ("# " in the text) starts a page and has its own drop cap; with two or more, a table of contents
    function chapters(pages) {
        const heads = [...pages.querySelectorAll(':scope > h2, :scope > h3')], list = heads.filter(h => h.tagName === 'H2');
        list.forEach(h => {
            const p = h.nextElementSibling;
            if (!p || p.tagName !== 'P' || p.querySelector('.drop-cap')) return;
            const first = document.createTreeWalker(p, NodeFilter.SHOW_TEXT).nextNode();
            if (!first || !/^\p{L}/u.test(first.data)) return;
            const rest = first.splitText(1), cap = document.createElement('span');
            cap.className = 'drop-cap'; cap.textContent = first.data;
            first.remove(); rest.before(cap);
        });
        if (list.length < 2) return [];
        heads.forEach((h, i) => { h.id = `tome-part-${i}`; });
        pages.querySelector('.open-book__title').insertAdjacentHTML('afterend', `<nav class="open-book__contents" aria-labelledby="tome-contents">
            <h2 id="tome-contents">Contents</h2>
            <ol>${heads.map((h, i) => `<li class="is-${h.tagName === 'H2' ? 'chapter' : 'section'}"><a href="#tome-part-${i}"><span>${esc(h.textContent)}</span><i></i><b></b></a></li>`).join('')}</ol></nav>`);
        return heads;
    }

    function openBook(tome) {
        opened.className = 'open-book';
        opened.style.cssText = `--tile: url(${Athenaeum.bookArt.sheet('paper')})`;
        covers.board(tome).then(c => c && opened.style.setProperty('--board', c));
        opened.innerHTML = `<div class="open-book__block">
                <div class="open-book__window"><div class="open-book__pages">
                    <section class="open-book__title">
                        <p>${esc(tome.category || tome.kind)}</p>
                        <h2 id="tome-modal-title">${esc(tome.name)}</h2>
                        <p class="open-book__author">${esc(tome.author || 'An unknown hand')}</p>
                        ${covers.ornament('#8a6a3a', '#9c3b2b')}
                        ${vaultLink(tome)}
                    </section>
                    ${textOf(tome, 'The pages of this copy are blank.')}
                </div></div>
                <span class="open-book__gutter"></span><span class="open-book__leaf"></span>
                <button class="open-book__turn open-book__turn--back" aria-label="Previous page"><span class="material-symbols-outlined">chevron_left</span></button>
                <span class="open-book__folio"></span><span class="open-book__folio open-book__folio--right"></span>
                <span class="open-book__head"></span><span class="open-book__head open-book__head--right"></span>
                <button class="open-book__turn open-book__turn--contents" aria-label="Contents" title="Contents"><span class="material-symbols-outlined">toc</span></button>
                <button class="open-book__turn open-book__turn--on" aria-label="Next page"><span class="material-symbols-outlined">chevron_right</span></button>
            </div>${CLOSE}`;
        const $ = s => opened.querySelector(s), pages = $('.open-book__pages'), leaf = $('.open-book__leaf'), frame = $('.open-book__window');
        covers.circles(pages, tome);
        const heads = chapters(pages), toContents = $('.open-book__turn--contents');
        let at = 0, busy = false;
        // The text runs through columns, one per page; a turn slides it by what is shown at once
        const measure = () => {
            const gap = parseFloat(getComputedStyle(pages).columnGap), shown = getComputedStyle(pages).columnCount === '1' ? 1 : 2;
            const step = pages.clientWidth + gap, col = step / shown;
            // (which page an element is on, from 0)
            const pageOf = el => Math.round((el.getBoundingClientRect().left - pages.getBoundingClientRect().left) / col);
            return { step, shown, pageOf, count: Math.max(shown, Math.round((pages.scrollWidth + gap) / col)) };
        };
        const show = () => {
            const m = measure(), views = Math.ceil(m.count / m.shown);
            at = Math.min(at, views - 1);
            pages.style.transform = `translateX(${-at * m.step}px)`;
            $('.open-book__turn--back').disabled = !at;
            $('.open-book__turn--on').disabled = at >= views - 1;
            // (the title page carries no number)
            const n = at * m.shown, folio = opened.querySelectorAll('.open-book__folio');
            folio[0].textContent = n && n < m.count ? n + 1 : '';
            folio[1].textContent = m.shown === 2 && n + 1 < m.count ? n + 2 : '';
            // Above the text: the book on the left, the chapter on the right
            const head = opened.querySelectorAll('.open-book__head'), marks = heads.filter(h => h.tagName === 'H2').map(h => [m.pageOf(h), h.textContent]);
            const over = page => { const here = marks.filter(([p]) => p <= page).pop(); return !here || here[0] === page ? '' : here[1]; };   // (not on the page where it starts)
            head[0].textContent = m.shown === 1 ? over(n) : marks.length && over(n) ? tome.name : '';
            head[1].textContent = m.shown === 2 && n + 1 < m.count ? over(n + 1) : '';
            toContents.hidden = !heads.length || Math.floor(m.pageOf($('.open-book__contents')) / m.shown) === at;
            pages.querySelectorAll('.open-book__contents b').forEach((b, i) => { b.textContent = m.pageOf(heads[i]) + 1; });
            return views;
        };
        turn = way => go(at + way);
        const go = to => {
            const views = show(), way = to - at;
            if (busy || !way || to < 0 || to >= views) return;
            const move = () => { at = to; show(); };
            if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { move(); return; }
            busy = true;
            const one = measure().shown === 1;
            leaf.className = `open-book__leaf is-turning${way < 0 ? ' is-back' : ''}${one ? ' is-single' : ''}`;
            setTimeout(move, one ? 160 : 230);   // the leaf stands on its edge
            setTimeout(() => { leaf.className = 'open-book__leaf'; busy = false; }, one ? 330 : 470);
        };
        $('.open-book__turn--back').onclick = () => turn(-1);
        $('.open-book__turn--on').onclick = () => turn(1);
        const goTo = el => { const m = measure(); go(Math.floor(m.pageOf(el) / m.shown)); };
        toContents.onclick = () => goTo($('.open-book__contents'));
        pages.addEventListener('click', e => {
            const a = e.target.closest('.open-book__contents a');
            if (a) { e.preventDefault(); goTo(document.getElementById(a.hash.slice(1))); }
        });
        // The keyboard or a search in the page can reach a link or a word on another page: the book follows
        frame.addEventListener('scroll', () => { const s = frame.scrollLeft; frame.scrollTop = 0; if (s) { frame.scrollLeft = 0; at += Math.round(s / measure().step); show(); } });
        let x0 = null;   // a swipe turns the page
        $('.open-book__block').ontouchstart = e => { x0 = e.touches[0].clientX; };
        $('.open-book__block').ontouchend = e => { const d = e.changedTouches[0].clientX - x0; if (Math.abs(d) > 45) turn(d < 0 ? 1 : -1); };
        reopen = show;
        modal.classList.remove('hidden');
        show();
        document.fonts.ready.then(show);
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
