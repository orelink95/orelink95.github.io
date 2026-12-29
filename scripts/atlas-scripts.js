// =====================================================================
// WORLD ATLAS  —  world.html
// The world map (data/world.json), one pin per continent
// (data/continents.json), the lore panel, the layer buttons and the
// figures under the map. Shared helpers: scripts/atlas-common.js.
// =====================================================================

document.addEventListener("DOMContentLoaded", async () => {
    const mapElement = document.getElementById('world-map');
    if (!mapElement) return;

    const store = await Athenaeum.ready;
    const world = store.world;
    document.getElementById('world-name').textContent = world.loreTitle || world.name;

    // -----------------------------------------------------------------
    // 1. MAP
    // -----------------------------------------------------------------
    const map = Atlas.createMap('world-map', { minZoom: -1, maxZoom: 2 });
    Atlas.showImage(map, world.mapImage);

    // -----------------------------------------------------------------
    // 2. LORE PANEL
    // -----------------------------------------------------------------
    const panel = Atlas.lorePanel({
        entry: world.codex || '',
        title: world.loreTitle || world.name,
        body: store.autolink(store.md(world.body, { dropCap: true }))
    });
    panel.onReset = () => map.closePopup();
    map.on('click', () => panel.reset());     // click on empty map = back to the overview

    // -----------------------------------------------------------------
    // 3. CONTINENT PINS, SORTED INTO LAYERS
    // -----------------------------------------------------------------
    // Each continent's map.layer says which layer button shows it.
    const layers = {};   // layer name -> L.layerGroup
    store.all('continent').filter(c => c.map).forEach(c => {
        const view = {
            entry: c.codex || '',
            title: c.name,
            body: store.autolink(store.md(c.body, { dropCap: true }), { exclude: c.id })
        };
        const marker = Atlas.pin({
            y: c.map.y, x: c.map.x, name: c.name,
            icon: Atlas.tileIcon(c.map.icon, !!c.danger),
            // Every continent has a page, with or without a map of its own
            popupHtml: Atlas.popup({ title: c.name, subtitle: c.subtitle, danger: c.danger, url: store.url(c), cta: Atlas.cta(store, c) }),
            onClick: () => panel.show(view)
        });
        const layer = c.map.layer || 'cartographic';
        (layers[layer] = layers[layer] || L.layerGroup()).addLayer(marker);
    });

    // -----------------------------------------------------------------
    // 4. LAYER BUTTONS
    // -----------------------------------------------------------------
    // One button per layer that has at least one pin. With a single layer
    // the buttons are hidden: there is nothing to switch to.
    // (Values of the mapLayer list in data/schema.js.)
    const LAYER_NAMES = {
        cartographic: 'Landmass', political: 'Political', relic: 'Relic',
        locations: 'Locations', events: 'Events', hazards: 'Hazards'
    };
    const order = Object.keys(LAYER_NAMES);
    const used = Object.keys(layers).sort((a, b) => order.indexOf(a) - order.indexOf(b));
    const first = used[0];
    if (first) layers[first].addTo(map);

    const holder = document.getElementById('atlas-layers');
    if (used.length > 1) {
        holder.innerHTML = used.map(name => `
            <button type="button" data-layer="${name}" aria-pressed="${name === first}"
                class="atlas-pill layer-btn${name === first ? ' is-active' : ''}">
                ${LAYER_NAMES[name] || name}
            </button>`).join('');
        holder.querySelectorAll('.layer-btn').forEach(button => {
            button.addEventListener('click', () => {
                const selected = button.dataset.layer;
                used.forEach(name => map.removeLayer(layers[name]));
                map.addLayer(layers[selected]);
                map.closePopup();
                panel.reset();
                holder.querySelectorAll('.layer-btn').forEach(btn => {
                    btn.classList.toggle('is-active', btn === button);
                    btn.setAttribute('aria-pressed', btn === button);
                });
            });
        });
    }

    // -----------------------------------------------------------------
    // 5. UNDER THE MAP: the continents, then figures counted from the data
    // -----------------------------------------------------------------
    document.getElementById('continents-list').innerHTML =
        store.all('continent').map(c => Atlas.row(store, c, c.subtitle)).join('');

    const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
    const settlements = store.all('settlement');
    const countriesWithTowns = new Set(settlements.map(s => (store.ancestors(s).find(p => store.typeOf(p) === 'country') || {}).id).filter(Boolean));
    const pois = store.all('poi');
    const taverns = pois.filter(p => p.tavern && p.tavern.tier).length;
    const people = store.all('npc').filter(n => !n.stub);
    const factions = store.all('faction').filter(f => !f.stub);
    // Standing in the current campaign (store.standing)
    const hostile = factions.filter(f => /^hostile/i.test(store.standing(f))).length;
    const figure = (url, n, one, many, note) =>
        `<a href="${url}"><b>${n}</b> ${n === 1 ? one : many}${note ? `, ${note}` : ''}</a>`;
    document.getElementById('atlas-figures').innerHTML = [
        figure('settlements.html', settlements.length, 'settlement', 'settlements', `in ${plural(countriesWithTowns.size, 'country', 'countries')}`),
        figure('pois.html', pois.length, 'point of interest', 'points of interest', taverns ? `${taverns} of them ${taverns === 1 ? 'a tavern' : 'taverns'}` : ''),
        figure('npc.html', people.length, 'person', 'people', 'in the Almanach'),
        figure('factions.html', factions.length, 'faction', 'factions', hostile ? `${hostile} hostile to the party` : ''),
    ].join('');
});
