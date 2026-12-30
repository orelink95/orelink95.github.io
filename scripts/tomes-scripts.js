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

    // Tone of a scroll's seal (see .tone-* in pages/tomes.css)
    const TONES = ['secondary', 'primary', 'error', 'void', 'ethereal', 'cyan'];
    const toneOf = tome => `tone-${TONES.includes(tome.tone) ? tome.tone : 'secondary'}`;

    // Long titles get a smaller size
    const titleSize = name => name.length > 35 ? 'tome-title--xs' : name.length > 20 ? 'tome-title--s' : name.length > 15 ? 'tome-title--m' : '';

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

        grid.innerHTML = tomes.map(tome => {
            const size = titleSize(tome.name);

            // A scroll: a sealed band across the middle
            if (tome.kind === 'Scroll') {
                const scrollIcon = tome.icon || 'history_edu';
                const customColorStyle = tome.iconColor ? `color: ${tome.iconColor}; filter: drop-shadow(0 0 8px ${tome.iconColor}80);` : '';
                return `
                <div onclick="openTomeModal('${tome.id}')" class="tome-scroll ${toneOf(tome)}">
                    <div class="tome-scroll__band">
                        <div class="tome-scroll__seal">
                            <span class="tome-scroll__icon material-symbols-outlined${tome.iconColor ? '' : ' tome-scroll__icon--tone'}" style="${customColorStyle}">${scrollIcon}</span>
                        </div>
                    </div>

                    <div class="tome-scroll__head">
                        <h3 class="tome-scroll__title ${size}">${tome.name}</h3>
                        <p class="tome-scroll__author">${tome.author || ''}</p>
                    </div>

                    <div class="tome-scroll__foot">
                        <span class="tome-scroll__category">${tome.category || ''}</span>
                    </div>
                </div>`;
            }

            // A book: its picture, or a drawn cover (scripts/book-covers.js), blank until its fonts are here
            return `<div onclick="openTomeModal('${tome.id}')" class="tome-book">${ready || !covers.designOf(tome) ? covers.html(tome) : '<div class="bk"></div>'}</div>`;
        }).join('');
        covers.paint(grid, { keep: true });
        // Books and scrolls open from the keyboard too
        grid.querySelectorAll('.tome-book, .tome-scroll').forEach((el, i) => {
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

    window.openTomeModal = (id) => {
        const tome = tomesData.find(t => t.id === id);
        if (!tome) return;
        document.getElementById('modal-tome-type').textContent = `${tome.category || ''} ${tome.kind}`;
        document.getElementById('modal-tome-title').textContent = tome.name;
        document.getElementById('modal-tome-author').textContent = `By ${tome.author || 'an unknown hand'}`;
        const contentArea = document.getElementById('modal-tome-content');
        contentArea.innerHTML = store.autolink(store.md(tome.body, { dropCap: tome.kind !== 'Scroll' }), { exclude: tome.id });
        document.getElementById('tome-modal').classList.remove('hidden');
    };

    window.closeTomeModal = () => document.getElementById('tome-modal').classList.add('hidden');

    renderFilters();
    const linked = new URLSearchParams(window.location.search).get('id');
    if (linked) window.openTomeModal(linked);   // tomes.html?id=… opens that tome

    applyFilters();
    await covers.prepare(tomesData.filter(t => t.kind !== 'Scroll'));
    ready = true;
    applyFilters();
});
