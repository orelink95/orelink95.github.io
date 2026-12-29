

// scripts/bestiary-scripts.js — the Elder Tarot, one card per creature (data/creatures.json)
// Threat tone + icon: creatureThreatTone() / creatureThreatPill() in scripts/core/threat.js

document.addEventListener("DOMContentLoaded", async () => {
    Athenaeum.sky(document.getElementById('sky'));
    const store = await Athenaeum.ready;
    const bestiaryData = store.all('creature');
    liftOutOfBody(document.getElementById('bestiary-modal'));   // stays on screen when the page is scrolled
    const grid = document.getElementById('bestiary-grid');
    const searchInput = document.getElementById('bestiary-search');

    // --- 1. THE THREE DROP-DOWNS (realm, kind, threat): "All" first, then the values in use ---
    const filters = [['filter-realm', 'realm'], ['filter-kind', 'phylogeny'], ['filter-threat', 'threat']].map(([id, field]) => {
        const select = document.getElementById(id);
        const values = [...new Set(bestiaryData.map(b => b[field]))].filter(Boolean).sort();
        select.innerHTML = '<option value="">All</option>' + values.map(v => `<option>${v}</option>`).join('');
        select.addEventListener('change', applyFilters);
        return { select, field };
    });

    // --- 2. RENDER THE TAROT GRID ---
    function renderGrid(beasts) {
        if (beasts.length === 0) {
            grid.innerHTML = `<p class="bestiary-grid__empty">No card in the deck matches.</p>`;
            return;
        }

        grid.innerHTML = beasts.map(beast => {
            return `
            <div class="beast-card" onclick="openBestiaryModal('${beast.id}')">
                
                <img src="${beast.image}" alt="${beast.name}" class="beast-card__img">
                
                <div class="beast-card__shade"></div>
                
                <div class="beast-card__frame">
                    <div class="beast-card__frame-inner"></div>
                </div>
                
                <div class="beast-card__top">
                    
                    <div class="beast-card__arcana-row">
                        <span class="beast-card__arcana">
                            ${beast.arcana}
                        </span>
                    </div>

                    <div class="beast-card__threat-row">
                        ${creatureThreatPill(beast.threat, 'beast-card__threat')}
                    </div>

                </div>

                <div class="beast-card__bottom">
                    <h3 class="beast-card__name">${beast.name}</h3>
                    <p class="beast-card__phylogeny">
                        ${beast.phylogeny}
                    </p>
                </div>

            </div>`;
        }).join('');
    }

    // --- 3. FILTER & SEARCH LOGIC ---
    function applyFilters() {
        const query = searchInput.value.toLowerCase();

        const filtered = bestiaryData.filter(b => {
            const matchSearch = b.name.toLowerCase().includes(query) || (b.location || '').toLowerCase().includes(query);
            return matchSearch && filters.every(f => !f.select.value || b[f.field] === f.select.value);
        });

        renderGrid(filtered);
    }

    searchInput.addEventListener('input', applyFilters);

    // --- 4. MODAL LOGIC ---
    // Framing of the modal's picture: object-position + a zoom centred on the same point
    function frameOf(b) {
        const at = b.imageFocus || '50% 30%';
        const zoom = typeof b.imageZoom === 'number' && b.imageZoom > 100 ? b.imageZoom / 100 : 1;
        return { objectPosition: at, transform: zoom > 1 ? `scale(${zoom})` : '', transformOrigin: at };
    }
    window.openBestiaryModal = (id) => {
        const beast = bestiaryData.find(b => b.id === id);
        if (!beast) return;

        // The picture fills its window, framed by imageFocus / imageZoom (set in the dashboard)
        const img = document.getElementById('modal-beast-img');
        img.src = beast.image;
        Object.assign(img.style, frameOf(beast));
        document.getElementById('modal-beast-arcana').textContent = beast.arcana;
        document.getElementById('modal-beast-name').textContent = beast.name;
        document.getElementById('modal-beast-location').textContent = beast.location;

        document.getElementById('modal-beast-phylogeny').textContent = beast.phylogeny;
        const realm = document.getElementById('modal-beast-realm');
        realm.textContent = beast.realm || 'Unknown';
        realm.classList.toggle('is-unknown', !beast.realm);
        const desc = document.getElementById('modal-beast-desc');
        desc.innerHTML = beast.shortDesc ? store.autolink(store.md(beast.shortDesc), { exclude: beast.id }) : '';
        desc.hidden = !beast.shortDesc;
        document.getElementById('modal-beast-body').innerHTML = store.autolink(store.md(beast.body, { dropCap: true }), { exclude: beast.id });
        document.getElementById('modal-beast-link').href = `beast.html?id=${beast.id}`;

        // Threat pill: the tone class sits on the facts box, so the pill and
        // (on phones) the box outline both take the threat colour
        const tone = creatureThreatTone(beast.threat);
        document.getElementById('modal-beast-facts').className = `beast-modal__facts threat--${tone}`;
        document.getElementById('modal-beast-threat-icon').textContent = CREATURE_THREAT_ICONS[tone];
        document.getElementById('modal-beast-threat-text').textContent = beast.threat || '';

        document.getElementById('bestiary-modal').classList.remove('hidden');
    };

    window.closeBestiaryModal = () => document.getElementById('bestiary-modal').classList.add('hidden');

    // INITIALIZE
    renderGrid(bestiaryData);
});