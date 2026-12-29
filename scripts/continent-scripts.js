// =====================================================================
// CONTINENT PAGE  —  continent.html?id=<continent id>
// Without a valid id the player is sent to continents.html.
// Map pins are the continent's countries; clicking one shows its lore
// in the panel beside the map. Countries, facts, people of note
// and epigraph all come from data/continents.json.
// Shared helpers: scripts/atlas-common.js.
// =====================================================================

document.addEventListener("DOMContentLoaded", async () => {
    const store = await Athenaeum.ready;
    const continent = Atlas.requireEntry(store, 'continent');
    if (!continent) return;   // leaving for the list page
    const $ = id => document.getElementById(id);
    const lore = rec => rec.body ? store.autolink(store.md(rec.body, { dropCap: true }), { exclude: rec.id }) : '';

    // -----------------------------------------------------------------
    // HEADER
    // -----------------------------------------------------------------
    document.title = `${continent.name} - The Athenaeum Vault`;
    Atlas.elsewhere(store, $('atlas-elsewhere'), continent);
    $('continent-name').textContent = continent.name;
    $('continent-tagline').textContent = [continent.subtitle, continent.era && continent.era.replace(/^Year/, 'year')].filter(Boolean).join(', ');

    // -----------------------------------------------------------------
    // LORE PANEL
    // -----------------------------------------------------------------
    const panel = Atlas.lorePanel({ entry: continent.codex, title: continent.name, body: lore(continent) });

    // -----------------------------------------------------------------
    // UNDER THE MAP: countries ("unlisted" ones stay off), facts, people
    // -----------------------------------------------------------------
    const countries = store.children(continent, 'country');
    $('nations-list').innerHTML = countries.filter(c => !c.unlisted)
        .map(c => Atlas.row(store, c, c.epithet || c.subtitle)).join('')
        || `<li class="atlas-empty">No ${Atlas.LABELS.country.many.toLowerCase()} recorded yet.</li>`;

    const notables = (continent.notables || []).map(id => store.get(id)).filter(Boolean);
    $('continent-more').innerHTML = (continent.facts || []).map(f => `
        <section>
            <h2 class="atlas-heading">${f.title || ''}</h2>
            <p class="continent-fact__text">${store.autolink(f.text || '')}</p>
        </section>`).join('') + (notables.length ? `
        <section>
            <h2 class="atlas-heading">People of note</h2>
            <ul class="atlas-rows">${notables.map(npc => `
                <li><a class="atlas-row" href="${store.url(npc)}">
                    <img class="atlas-row__face" src="${npc.avatar || npc.portrait || 'images/placeholder.png'}" alt="">
                    <span><span class="atlas-row__name">${npc.name}</span>
                    <span class="atlas-row__text">${[npc.role, npc.species].filter(Boolean).join(', ')}</span></span></a></li>`).join('')}
            </ul>
        </section>` : '');
    if (!$('continent-more').children.length) $('continent-more').remove();

    // -----------------------------------------------------------------
    // EPIGRAPH
    // -----------------------------------------------------------------
    if (continent.epigraph) {
        $('epigraph-text').textContent = `“${continent.epigraph}”`;
        $('epigraph-source').textContent = continent.epigraphSource ? `— ${continent.epigraphSource}` : '';
        $('epigraph').classList.remove('hidden');
    }

    // -----------------------------------------------------------------
    // MAP
    // -----------------------------------------------------------------
    const img = continent.mapImage;
    if (!img) { Atlas.noMap('continent-map'); return; }

    const map = Atlas.createMap('continent-map', { minZoom: -2, maxZoom: 1 });
    Atlas.showImage(map, img);
    panel.onReset = () => map.closePopup();
    map.on('click', () => panel.reset());     // click on empty map = back to the continent

    countries.filter(c => c.map).forEach(c => {
        const name = c.shortName || c.name;
        Atlas.pin({
            y: c.map.y, x: c.map.x, name,
            icon: Atlas.tileIcon(c.map.icon || 'settlement', c.danger),
            popupHtml: Atlas.popup({ title: name, subtitle: c.subtitle, danger: c.danger, url: store.url(c), cta: Atlas.cta(store, c) }),
            onClick: () => panel.show({ entry: c.codex, title: c.loreTitle || c.name, body: lore(c) })
        }).addTo(map);
    });
});
