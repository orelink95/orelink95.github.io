/* =====================================================================
   TAVERN ROOM  —  Athenaeum.tavernRoom.mount(…)   (Rumours tab of poi.html)
   ---------------------------------------------------------------------
   Players buy a round and someone in the tavern's picture tells a rumour.
   The room is the page's header when it is a wide picture, else a picture
   of its own in the tab. What was told stays written in the tab.
     poi.tavern.patrons   who can speak: { x, y } in % of the picture, and `name`
                          to keep the point for the rumours of that `source`
     poi.tavern.drink     what the rounds are served in
   Which rumours, in which order: scripts/market.js. Look: styles/tavern-room.css
   ===================================================================== */
(function (root) {
    const ATH = root.Athenaeum = root.Athenaeum || {};
    const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

    // Where the voices come from in a tavern where nobody was placed
    const SOMEWHERE = [{ x: 32, y: 48 }, { x: 66, y: 44 }, { x: 48, y: 55 }];

    // header: the wide header of the page, or null; campaign(): the one picked on the page
    function mount({ panel, header, store, poi, code, campaign }) {
        const M = ATH.market;
        const tier = ATH.tavern.tierOf(store, poi.tavern).id, drinks = store.enumOptions('roundDrink');
        const drink = (drinks.find(d => d.id === poi.tavern.drink) || drinks.find(d => d.tiers.includes(tier)) || drinks[0]).id;

        panel.innerHTML = `
            ${header ? '' : `<div class="room${poi.image ? '' : ' room--bare'}">${poi.image ? `<img src="${esc(poi.image)}" alt="">` : ''}</div>`}
            <div class="room-told"></div>`;
        const room = header || panel.firstElementChild, img = room.querySelector('img');
        room.insertAdjacentHTML('beforeend', `
            <blockquote class="room-say" aria-live="polite" hidden></blockquote>
            <div class="room-round"></div>`);
        const say = room.querySelector('.room-say'), round = room.querySelector('.room-round');
        const resting = img ? img.style.objectPosition : '';
        let telling = null, on = false;

        // Who tells the i-th rumour
        const norm = s => String(s || '').trim().toLowerCase(), same = (a, b) => !!norm(a) && norm(a) === norm(b);
        function teller(rumour, i, all) {
            const patrons = (poi.tavern.patrons || []).filter(p => typeof p.x === 'number' && typeof p.y === 'number');
            const named = patrons.find(p => same(p.name, rumour.source));
            if (named) return named;
            const free = patrons.filter(p => !all.some(r => same(p.name, r.source)));
            const pool = free.length ? free : patrons.length ? patrons : SOMEWHERE;
            return pool[i % pool.length];
        }

        // Brings the teller into view, and hangs their words over their head
        function place() {
            if (!img) return;
            if (!on || !telling) { img.style.objectPosition = resting; return; }
            const W = img.offsetWidth, H = img.offsetHeight, k = Math.max(W / img.naturalWidth, H / img.naturalHeight);
            if (!W || !isFinite(k)) return;
            const w = img.naturalWidth * k, h = img.naturalHeight * k, { x, y } = telling.by;
            const slide = (box, size, at, want) => size - box < 1 ? 0 : clamp((at / 100 * size - want) / (size - box), 0, 1);
            const fx = slide(W, w, x, W / 2), fy = slide(H, h, y, H * 0.58);
            img.style.objectPosition = `${fx * 100}% ${fy * 100}%`;
            const px = x / 100 * w - fx * (w - W), py = y / 100 * h - fy * (h - H);
            const left = clamp(px - say.offsetWidth * 0.3, 12, W - say.offsetWidth - 12);
            const over = py - 14 - say.offsetHeight, under = over < 10;
            say.style.left = `${left}px`;
            say.style.top = `${under ? Math.min(py + 30, H - say.offsetHeight - 10) : over}px`;
            say.style.setProperty('--tail', `${clamp(px - left, 24, say.offsetWidth - 24)}px`);
            say.classList.toggle('is-under', under);
        }

        function render(fresh) {
            const state = M.rumours(store, poi, code, campaign());
            const last = state.drawn.length - 1, rumour = state.drawn[last];
            telling = rumour ? { rumour, by: teller(rumour, last, M.rumourOrder(store, poi, code)) } : null;
            say.hidden = !telling;
            if (telling) say.innerHTML = `<p>“${esc(rumour.text)}”</p><footer>${esc(rumour.source || 'Someone at the bar')}</footer>`;
            say.classList.remove('is-new');
            if (fresh) { say.getBoundingClientRect(); say.classList.add('is-new'); }

            round.innerHTML = `
                ${state.limit ? `<p class="room-round__drinks" aria-hidden="true">${Array.from({ length: state.limit }, (_, i) =>
                    `<i class="${i < state.drawn.length ? 'is-drunk' : ''}" style="background-image:url('images/menus/round-${drink}.webp')"></i>`).join('')}</p>` : ''}
                <div>
                    <p class="room-round__left">${!state.total ? 'Nothing worth repeating tonight.' : state.left
                        ? state.drawn.length ? `${state.left} more round${state.left === 1 ? '' : 's'} worth buying tonight` : 'Tongues loosen with drink'
                        : 'The room has told you all it will tonight'}</p>
                    ${state.left ? '<button type="button" class="room-round__buy">Buy the room a round</button>' : ''}
                </div>`;
            const buy = round.querySelector('button');
            if (buy) buy.addEventListener('click', () => {
                M.drawRumour(store, poi, code, campaign());
                render(true);
                const again = round.querySelector('button');
                if (again) again.focus({ preventScroll: true });
            });

            panel.querySelector('.room-told').innerHTML = state.drawn.length ? `
                <h3>Heard tonight</h3>
                <ul>${state.drawn.map(r => `<li><p>${store.autolink(esc(r.text), { exclude: poi.id })}</p>${r.source ? `<small>${esc(r.source)}</small>` : ''}</li>`).join('')}</ul>`
                : '<h3>Heard tonight</h3><p class="room-told__none">Nothing yet. Buy the room a round and someone will start talking.</p>';
            place();
        }

        if (img) {
            if (!img.complete) img.addEventListener('load', place);
            new ResizeObserver(place).observe(room);
        }
        render();
        return {
            render,
            // The tab is opened or left
            show(open) {
                on = open;
                room.classList.toggle('is-telling', on);
                place();
            },
        };
    }

    ATH.tavernRoom = { mount };
})(window);
