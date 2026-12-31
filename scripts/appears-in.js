/* =====================================================================
   APPEARS IN — the sessions that name a record.
   ---------------------------------------------------------------------
   A session lists its NPCs, its places and its loot (data/sessions.json);
   this reads those lists the other way round. A name that is only written
   in a session's story does not count.
       Athenaeum.appearsIn.sessions(store, id)   -> the sessions, those of the
                       campaign being viewed first, the latest first in each
       Athenaeum.appearsIn.fill(el, store, ids)  -> writes the list into el;
                       false (and nothing written) when there is no session
       Athenaeum.appearsIn.roman(6)              -> 'VI'
   Pages: npc.html, poi.html, settlement.html, vault.html.
   Styles: components.css (.seen).
   ===================================================================== */
(function () {
    const ATH = window.Athenaeum = window.Athenaeum || {};
    const FIRST = 3;    // sessions shown before “Show all”
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const roman = n => [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]
        .reduce((out, [v, s]) => { while (n >= v) { out += s; n -= v; } return out; }, '');

    // ids: one record, or several (a place and those inside it)
    function sessions(store, ids) {
        const wanted = new Set([].concat(ids));
        const viewed = store.viewCampaign();
        const order = store.all('campaign').map(c => c.id).sort((a, b) => (b === viewed) - (a === viewed));
        return store.all('session')
            .filter(s => [...(s.npcs || []).map(n => n.npc), ...(s.places || []), ...(s.loot || [])].some(id => wanted.has(id)))
            .sort((a, b) => order.indexOf(a.campaign) - order.indexOf(b.campaign) || (b.number || 0) - (a.number || 0));
    }

    function row(store, s) {
        const about = [(store.get(s.campaign) || {}).name, s.date && store.calendar && store.calendar.format(s.date, { weekday: false, era: false })];
        return `<li><a class="seen__link" href="${esc(store.url(s))}">
            <span class="seen__number" aria-label="Session ${esc(s.number)}">${roman(s.number || 0)}</span>
            <span class="seen__text">
                <span class="seen__name">${esc(s.name)}</span>
                <span class="seen__about">${esc(about.filter(Boolean).join(' · '))}</span>
            </span>
            <span class="seen__arrow material-symbols-outlined" aria-hidden="true">arrow_forward</span>
        </a></li>`;
    }

    function fill(el, store, ids) {
        const all = sessions(store, ids);
        const rows = list => list.map(s => row(store, s)).join('');
        el.innerHTML = !all.length ? '' : `<ul class="seen">${rows(all.slice(0, FIRST))}</ul>${all.length > FIRST
            ? `<button type="button" class="seen__more">Show all ${all.length} sessions</button>` : ''}`;
        const more = el.querySelector('.seen__more');
        if (more) more.addEventListener('click', () => {
            const ul = el.querySelector('.seen');
            ul.innerHTML = rows(all);
            more.remove();
            ul.children[FIRST].firstElementChild.focus({ preventScroll: true });
        });
        return all.length > 0;
    }

    ATH.appearsIn = { sessions, fill, roman };
})();
