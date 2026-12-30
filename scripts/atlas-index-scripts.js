// =====================================================================
// ATLAS LIST PAGES  —  continents.html, countries.html, settlements.html, pois.html
// <body data-atlas-index="settlement"> says which type the page lists.
//   - Grouped by the place that holds them (POIs: settlement, else country).
//     A picture and a name for the places that have one, a small card for the others.
//   - A name search, plus one menu per place above the type
//     (settlements: continent and country; POIs: continent, country, settlement).
//     The menus narrow each other: pick a continent, the country menu only
//     offers its countries.
// Countries marked "unlisted" stay off the Countries list, as on the continent page.
// POIs inside another POI (the halls of a university…) stay off the POI list too:
// the entry of the place that holds them says how many it has, and its page lists
// them. A name search still finds them.
// Names come from Atlas.LABELS (scripts/atlas-common.js).
// =====================================================================

document.addEventListener("DOMContentLoaded", async () => {
    const type = document.body.dataset.atlasIndex;
    const store = await Athenaeum.ready;
    const $ = id => document.getElementById(id);
    const LABELS = Atlas.LABELS;

    // Old links (scriptorium, bookmarks) to pois.html?id=... now open the POI page
    if (type === 'poi') {
        const oldId = new URLSearchParams(window.location.search).get('id');
        if (oldId) {
            const legacy = oldId.replace(/_/g, '-').replace(/^the-/, '');
            const poi = store.get(oldId) || store.get(legacy);
            if (poi) { window.location.replace(store.url(poi)); return; }
        }
    }

    // -----------------------------------------------------------------
    // 1. HEADER
    // -----------------------------------------------------------------
    const label = LABELS[type];
    document.title = `${label.many} - The Athenaeum Vault`;
    $('index-title').textContent = label.many;

    // -----------------------------------------------------------------
    // 2. ONE VIEW MODEL PER RECORD
    // -----------------------------------------------------------------
    const LEVELS = ['continent', 'country', 'settlement'];
    const filterTypes = LEVELS.slice(0, type === 'poi' ? 3 : LEVELS.indexOf(type));

    const records = store.all(type).filter(r => !(type === 'country' && r.unlisted));
    const items = records.map(rec => {
        const chain = store.ancestors(rec);
        const at = t => chain.find(p => store.typeOf(p) === t) || null;
        const district = at('district');
        const firstDistrictMap = type === 'settlement'
            ? (store.children(rec, 'district').find(d => d.mapImage && d.mapImage.src) || {}).mapImage
            : null;
        const image = rec.image
            || (rec.mapImage && rec.mapImage.src)
            || (firstDistrictMap && firstDistrictMap.src) || '';

        // The place it is listed under, and its district when the town has several
        const group = at('settlement') || at('country') || at('continent');
        const inTown = type === 'poi' && district && store.children(store.get(district.parent), 'district').length > 1;

        // Status pill
        let pill = null;
        if (rec.danger) pill = ['danger', 'Danger'];
        else if (rec.featured) pill = ['featured', 'Featured'];
        else if (rec.safe || (type === 'poi' && ((rec.map || {}).icon === 'health_and_safety' || rec.name.toLowerCase().includes('safe')))) pill = ['safe', 'Safe'];

        return {
            rec,
            url: store.url(rec),
            name: rec.name,
            group,
            search: [rec.name, ...(rec.aliases || [])].join(' ').toLowerCase(),
            text: rec.subtitle || (type === 'country' && rec.epithet) || '',
            image,
            pill,
            district: inTown ? (district.shortName || district.name) : '',
            within: (at('poi') || {}).name || '',
            // A place inside another POI: found by search only. `inside` = how many this one holds
            nested: type === 'poi' && !!at('poi'),
            inside: type === 'poi' ? store.descendants(rec, 'poi').length : 0,
            // ids of the places above, for the menus
            above: Object.fromEntries(filterTypes.map(t => [t, (at(t) || {}).id || '']))
        };
    });

    // -----------------------------------------------------------------
    // 3. MENUS (built only when they would offer a real choice)
    // -----------------------------------------------------------------
    const filtersBox = $('index-filters');
    const search = $('index-search');
    const menus = filterTypes.map(t => {
        const select = document.createElement('select');
        select.className = 'atlas-filter';
        select.dataset.level = t;
        select.setAttribute('aria-label', `Filter by ${LABELS[t].one.toLowerCase()}`);
        filtersBox.appendChild(select);
        return { type: t, select };
    });

    // Options of menu i: the places found among the cards that pass menus 0..i-1
    function refreshMenus() {
        menus.forEach((menu, i) => {
            const pool = items.filter(it => menus.slice(0, i).every(m => m.select.value === 'all' || it.above[m.type] === m.select.value));
            const ids = [...new Set(pool.map(it => it.above[menu.type]).filter(Boolean))];
            const places = ids.map(id => store.get(id)).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
            const keep = places.some(p => p.id === menu.select.value) ? menu.select.value : 'all';
            menu.select.innerHTML = `<option value="all">All ${LABELS[menu.type].many}</option>` +
                places.map(p => `<option value="${p.id}">${p.name}</option>`).join('');
            menu.select.value = keep;
            // A menu with a single place to pick is no choice at all
            menu.select.classList.toggle('hidden', places.length < 2 && keep === 'all');
        });
    }

    // -----------------------------------------------------------------
    // 4. GROUPS
    // -----------------------------------------------------------------
    // Under the name: "Cloud · Danger"
    const mark = it => {
        const bits = [it.within, it.district,
            it.inside && `${it.inside} ${it.inside === 1 ? 'place' : 'places'} within`,
            it.pill && `<span class="place-mark--${it.pill[0]}">${it.pill[1]}</span>`].filter(Boolean);
        return bits.length ? `<span class="place-mark">${bits.join(' · ')}</span>` : '';
    };
    const card = it => `
        <a class="place-card" href="${it.url}">
            <img class="place-card__img" src="${it.image}" alt="" loading="lazy">
            <span><span class="place-card__name">${it.name}</span>
            ${it.text ? `<span class="place-card__text">${it.text}</span>` : ''}${mark(it)}</span>
        </a>`;
    const row = it => Atlas.row(store, it.rec, it.text).replace('</span></a></li>', `${mark(it)}</span></a></li>`);

    function groups(list) {
        const by = new Map();
        list.forEach(it => by.set(it.group, [...(by.get(it.group) || []), it]));
        return [...by].sort((a, b) => b[1].length - a[1].length).map(([place, its]) => {
            const cards = its.filter(it => it.image), rows = its.filter(it => !it.image);
            const small = its.length === 1 && by.size > 1;
            return `
            <section class="place-group${small ? ' place-group--small' : ''}">
                ${place ? `<header class="place-group__head">
                    <h2 class="place-group__name"><a href="${store.url(place)}">${place.shortName || place.name}</a></h2>
                    ${its.length > 1 ? `<span class="place-group__count">${its.length} ${type === 'poi' ? 'places' : label.many.toLowerCase()}</span>` : ''}
                </header>` : ''}
                ${cards.length ? `<div class="place-cards">${cards.map(card).join('')}</div>` : ''}
                ${rows.length ? `<ul class="atlas-rows place-rest">${rows.map(row).join('')}</ul>` : ''}
            </section>`;
        }).join('');
    }

    function render() {
        refreshMenus();
        const q = search.value.trim().toLowerCase();
        const shown = items.filter(it =>
            (q ? it.search.includes(q) : !it.nested) &&
            menus.every(m => m.select.value === 'all' || it.above[m.type] === m.select.value));

        $('index-grid').innerHTML = shown.length
            ? groups(shown)
            : `<p class="atlas-empty">No ${label.many.toLowerCase()} found.</p>`;
        const narrowed = q || menus.some(m => m.select.value !== 'all');
        $('index-count').textContent = narrowed ? `Showing ${shown.length} of ${items.length}` : '';
    }

    menus.forEach(m => m.select.addEventListener('change', render));
    search.addEventListener('input', render);
    render();
});