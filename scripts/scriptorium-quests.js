/* =====================================================================
   THE SCRIPTORIUM — THE QUEST JOURNAL (the "Quests" tab of scriptorium.html)
   On the left, the campaign's quests (campaign.quests): main, side, closed. On
   the right, the page of the one picked: its text, the people and places tied
   to it, its leads and its trail (the sessions where they came up or ended).
   On phones, the list comes first and a tap opens the page.

   - A lead is written in the session where it came up (session.futureLeads),
     with its `quest`; `settledIn` is the session that ended it, `state` how.
   - The leads tied to no quest are the page "Loose ends".
   Used by scripts/scriptorium-scripts.js: Athenaeum.quests(…).
   Styles: styles/pages/scriptorium.css (.qj-…)
   ===================================================================== */
(function (root) {
    const ATH = root.Athenaeum = root.Athenaeum || {};
    const LOOSE = 'loose-ends';
    const STAMP = { Done: 'Fulfilled', Failed: 'Failed', Dropped: 'Abandoned' };
    // The marks of the list: a bookmark, a tick (closed), a torn note (loose ends)
    const MARK = {
        open: '<path fill="currentColor" d="M4 2h12v19l-6-5-6 5z"/>',
        closed: '<path stroke-width="2.2" d="M3 13l5 5L17 6"/>',
        loose: '<path d="M4 2h12v20l-3-2-3 2-3-2-3 2zM7 8h6M7 12h6"/>',
    };
    // The box in front of a lead, drawn by hand, and what is written over it
    const BOX = '<path d="M4.2 4.6 19.6 4l.5 15.7-15.4.6z"/>';
    const OVER = {
        Done: '<path d="M7 12.5l4 4.6C13 11.5 16.5 6 21.5 2.5"/>',
        Failed: '<path d="M7.5 8c3 2.5 6 5.5 8.8 8.8M16.5 7.5c-3 2.8-6 6-8.7 9.3"/>',
        Dropped: '<path d="M7 12.6c3-.8 6.5-1 10-.7"/>',
    };
    const RULE = '<svg class="qj-page__rule" viewBox="0 0 600 12" preserveAspectRatio="none" aria-hidden="true"><path d="M0 6C90 4 180 8 290 6M310 6C420 4 510 8 600 6"/><path fill="currentColor" d="M300 2l5 4-5 4-5-4z"/></svg>';

    /* el: the tab's <section>; linked: text with the names of the world linked; recLink: a link
       with its preview card; face: the picture (or initials) of a person; roman: number -> "IV" */
    ATH.quests = function ({ store, el, esc, linked, recLink, face, roman }) {
        let quests = [], picked = null;
        const number = id => (store.get(id) || {}).number;
        const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
        const openLeads = q => q.leads.filter(l => !l.state);

        // sessions: newest first
        function load(campaign, sessions) {
            const leads = sessions.flatMap(s => (s.futureLeads || []).map(l => ({ ...l, session: s })));
            quests = (campaign.quests || []).map((q, i) => ({ ...q, id: q.id || `quest-${i + 1}` }));
            const loose = leads.filter(l => !quests.some(q => q.id === l.quest));
            if (loose.length) quests.push({ id: LOOSE, title: 'Loose ends', status: 'Secondary', loose: true });
            quests.forEach(q => {
                const own = q.loose ? loose : leads.filter(l => l.quest === q.id);
                q.leads = [...own.filter(l => !l.state), ...own.filter(l => l.state)];
                q.isNew = !q.state && own.some(l => !l.state && l.session === sessions[0]);
            });
            picked = quests.find(q => !q.state) || quests[0] || null;
            el.classList.remove('is-reading');
            render();
        }

        /* ---------- the list ---------- */
        function entry(q) {
            const n = openLeads(q).length, closed = number(q.closedIn);
            const sub = q.state ? (closed ? `Closed in session ${roman(closed)}` : STAMP[q.state])
                : q.loose ? `${count(n, 'open lead')}, tied to no quest` : n ? count(n, 'open lead') : 'No open lead';
            return `<li><button type="button" class="qj-entry${q.state ? ' is-closed' : ''}${q.status === 'Secondary' ? ' is-side' : ''}" data-quest="${esc(q.id)}" aria-current="${q === picked}">
                <svg class="qj-entry__mark" viewBox="0 0 20 24" aria-hidden="true">${MARK[q.state ? 'closed' : q.loose ? 'loose' : 'open']}</svg>
                <span class="qj-entry__text"><span class="qj-entry__name">${esc(q.title)}</span><span class="qj-entry__sub">${sub}</span></span>
                ${q.isNew ? '<span class="qj-entry__new">New</span>' : ''}</button></li>`;
        }
        const group = (title, list) => (list.length ? `<h2 class="qj-list__title">${title}</h2><ul>${list.map(entry).join('')}</ul>` : '');

        /* ---------- the page ---------- */
        function lead(l) {
            const from = roman(l.session.number), to = roman(number(l.settledIn));
            return `<li class="qj-lead${l.state ? ' is-settled' : ''}">
                <svg class="qj-lead__box" viewBox="0 0 24 24" aria-hidden="true">${BOX}<g class="qj-lead__mark">${OVER[l.state] || ''}</g></svg>
                <div><span class="qj-lead__text">${linked(l.text)}</span>${l.state ? `<span class="sr-only"> (${esc(l.state)})</span>` : ''}
                    ${l.outcome ? `<p class="qj-lead__outcome">${linked(l.outcome)}</p>` : ''}</div>
                <span class="qj-lead__when">${l.state ? `${from}${to ? ` – <b>${to}</b>` : ''}` : `since ${from}`}</span></li>`;
        }
        function trail(q) {
            const ids = [...q.leads.flatMap(l => [l.session.id, l.settledIn]), q.closedIn];
            const stops = [...new Set(ids)].map(id => store.get(id)).filter(Boolean).sort((a, b) => a.number - b.number);
            return stops.length ? `<nav class="qj-trail" aria-label="The trail"><span class="qj-trail__title">The trail</span><ol>${stops.map(s =>
                `<li><button type="button" data-open="${esc(s.id)}" title="${esc(s.name)}" aria-label="Session ${roman(s.number)}: ${esc(s.name)}">${roman(s.number)}</button></li>`).join('')}</ol></nav>` : '';
        }
        function page(q) {
            const people = (q.people || []).map(id => store.get(id)).filter(Boolean);
            const places = (q.places || []).map(id => store.get(id)).filter(Boolean);
            return `<article class="qj-page">
                ${q.state ? `<span class="qj-page__stamp">${STAMP[q.state]}</span>` : ''}
                <p class="qj-page__kind">${q.loose ? 'Tied to no quest' : q.status === 'Secondary' ? 'Side quest' : 'Main quest'}</p>
                <h2 class="qj-page__title">${esc(q.title)}</h2>
                ${q.description ? `<p class="qj-page__text">${linked(q.description)}</p>` : ''}
                ${people.length || places.length ? `<ul class="qj-page__tied">
                    ${people.map(p => `<li>${face(p, 'qj-page__face')}${recLink(p, '')}</li>`).join('')}
                    ${places.map(p => `<li><span class="material-symbols-outlined" aria-hidden="true">location_on</span>${recLink(p, '')}</li>`).join('')}</ul>` : ''}
                ${q.leads.length ? `${RULE}<h3 class="qj-page__h">Leads</h3><ul class="qj-leads">${q.leads.map(lead).join('')}</ul>` : ''}
                ${q.loose ? '' : trail(q)}</article>`;
        }

        function render() {
            if (!picked) {
                el.innerHTML = '<p class="scr-empty">No quest has been taken up yet.</p>';
                return;
            }
            const open = quests.filter(q => !q.state);
            el.innerHTML = `<nav class="qj-list" aria-label="Quests">
                    ${group('Main quests', open.filter(q => q.status !== 'Secondary'))}
                    ${group('Side quests', open.filter(q => q.status === 'Secondary'))}
                    ${group('Closed', quests.filter(q => q.state))}</nav>
                <div class="qj-sheet"><button type="button" class="qj-back" data-quests-back><span class="material-symbols-outlined" aria-hidden="true">chevron_left</span>All quests</button>
                    ${page(picked)}</div>`;
        }

        // Shows the page of a quest (on phones, instead of the list)
        function open(id) {
            const inside = el.contains(document.activeElement);   // (redrawn: the focus is put back)
            picked = quests.find(q => q.id === id) || picked;
            render();
            el.classList.add('is-reading');
            if (inside) el.querySelector('[aria-current="true"]').focus({ preventScroll: true });
        }
        const list = () => el.classList.remove('is-reading');
        el.addEventListener('click', e => {
            if (e.target.closest('[data-quests-back]')) { list(); root.scrollTo({ top: 0 }); }
        });

        return { load, open, list, has: id => quests.some(q => q.id === id), active: () => quests.filter(q => !q.state && !q.loose) };
    };
})(window);
