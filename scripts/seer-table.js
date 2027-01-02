/* =====================================================================
   ASKING THE SEER  —  Athenaeum.seerTable
   ---------------------------------------------------------------------
   The choice of a practice (and a spread), then its reading of the day, which
   takes the whole window. Used by the Readings tab of poi.html and by the
   back room (back-room.html).

     mount(box, store, poi, campaign) -> { render(), remove() }
       poi        a place with a `divination` block
       campaign   () => the reader's campaign, or 'all'
       render()   draws the choice again (the campaign has changed)
       remove()   takes the window of the reading off the page

   The draws are in scripts/divination.js, the table and the words in
   scripts/fortune-card.js. Styles: styles/fortune-card.css.
   ===================================================================== */
(function (root) {
    const ATH = root.Athenaeum = root.Athenaeum || {};
    const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    function mount(box, store, poi, campaign) {
        const D = ATH.divination, F = ATH.fortuneCard;
        const $ = sel => box.querySelector(sel);

        const dialog = document.createElement('dialog');
        dialog.className = 'fortune-dialog';
        dialog.setAttribute('aria-labelledby', 'fortune-title');
        dialog.innerHTML = `
            <header class="fortune-dialog__head">
                <h2 id="fortune-title" class="fortune-dialog__title"></h2>
                <button type="button" class="fortune-dialog__close" data-close>Leave</button>
            </header>
            <div id="fortune-body"></div>
            <div id="fortune-zoom" class="fortune-dialog__zoom" hidden></div>`;
        document.body.append(dialog);
        const dialogBody = dialog.querySelector('#fortune-body'), zoom = dialog.querySelector('#fortune-zoom');

        let asked = '';   // the practice chosen
        const readToday = id => D.current(store, poi, campaign(), id);
        const practiceOffer = p => `
            <label class="poi-offer">
                <input type="radio" name="practice" value="${esc(p.id)}"${p.id === asked ? ' checked' : ''}>
                <span class="poi-item-line">
                    <span class="poi-item-name">${esc(p.name)}${readToday(p.id) ? ' <span class="poi-unit">read today</span>' : ''}</span>
                    <span class="poi-leader" aria-hidden="true"></span>
                    <span class="poi-item-price">${esc(p.priceLabel)}${p.unit ? ` <span class="poi-unit">${esc(p.unit)}</span>` : ''}</span>
                </span>
                ${p.desc ? `<span class="poi-item-desc">${esc(p.desc)}</span>` : ''}
            </label>`;
        function render() {
            const offered = D.practices(store, poi).filter(p => D.ready(store, p));
            const choice = offered.length > 1;
            if (!asked) asked = ((offered.find(p => readToday(p.id)) || offered[0]) || {}).id || '';
            if (!offered.length && !D.pendingProphecies(store, poi, campaign()).length) { box.innerHTML = '<p class="poi-muted poi-center">The seer is not reading today.</p>'; return; }
            box.innerHTML = `
                <div class="poi-reading-ask">
                    ${choice || !readToday(asked) ? '<p class="poi-prayer__lede">Cross the seer’s palm, ask your question, and see what answers.</p>' : ''}
                    ${choice ? `<fieldset class="poi-offers" aria-label="Choose a practice">
                        ${D.priceList(store, poi)[0].items.filter(p => offered.some(o => o.id === p.id)).map(practiceOffer).join('')}
                    </fieldset>` : ''}
                    <div id="poi-asked" class="poi-reading-ask"></div>
                </div>`;
            if (choice) box.querySelector('.poi-offers').addEventListener('change', e => { asked = e.target.value; renderAsked(choice); });
            renderAsked(choice);
        }
        // The practice chosen: its reading of the day, or the button that asks for one
        function renderAsked(choice) {
            const box = $('#poi-asked'), today = readToday(asked);
            if (today) {
                const cast = today.method === 'cast';
                const faces = cast ? D.readOf(today) : [];
                const fan = today.method === 'omen' ? (today.turned.has(0) ? F.sign(today.omen) : '')
                    : cast ? (today.thrown ? faces.slice(0, 5).map(s => F.piece(s.piece, today.set, { reversed: s.reversed, shape: s.shape })).join('') : '')
                        : today.slots.map((s, i) => F.card(s.card, today.deck, { tag: 'div', faceDown: !today.turned.has(i), reversed: s.reversed })).join('');
                const total = today.method === 'omen' ? 1 : cast ? (today.thrown ? faces.length : Infinity) : today.slots.length;
                box.innerHTML = `
                    <div class="poi-reading-done">
                        ${fan ? `<div class="poi-reading-done__fan" aria-hidden="true">${fan}</div>` : ''}
                        <p class="poi-reading-done__title">${esc(today.method !== 'cards' || !today.spread ? today.practice.name : today.spread.name)}</p>
                        <button type="button" id="poi-reading-open" class="poi-button">
                            <span class="material-symbols-outlined" aria-hidden="true">visibility</span>
                            ${today.turned.size >= total ? 'See your reading' : 'Back to your reading'}
                        </button>
                        <p class="poi-blessing__note">${choice ? 'Ask for this one again tomorrow, or choose another.' : 'The seer will read for you again tomorrow.'}</p>
                    </div>`;
                F.paint(box);
                $('#poi-reading-open').addEventListener('click', () => openReading());
                return;
            }
            // The spreads of the practice (cards only); one spread = no choice to make
            const practice = store.get(asked), cards = practice ? D.cardsOf(store, practice.deck).length : 0;
            const spreads = D.spreadsFor(store, practice).filter(sp => sp.positions.length <= cards);
            box.innerHTML = `
                ${spreads.length > 1 ? `<span class="poi-reading-ask__field">
                    <label class="poi-prayer__label" for="poi-spread">Spread</label>
                    <select id="poi-spread" class="poi-select">${spreads.map(sp => `<option value="${esc(sp.id)}">${esc(sp.name)} (${sp.positions.length})</option>`).join('')}</select>
                </span>` : ''}
                <p id="poi-spread-desc" class="poi-reading-ask__spread-desc" hidden></p>
                <button type="button" id="poi-seek" class="poi-button">
                    <span class="material-symbols-outlined" aria-hidden="true">auto_awesome</span> Seek a reading
                </button>`;
            const pick = $('#poi-spread'), describe = () => {
                const sp = spreads.find(x => x.id === (pick && pick.value)) || spreads[0];
                $('#poi-spread-desc').textContent = (sp && sp.desc) || '';
                $('#poi-spread-desc').hidden = !$('#poi-spread-desc').textContent;
            };
            describe();
            if (pick) pick.addEventListener('change', describe);
            $('#poi-seek').addEventListener('click', () => {
                const view = D.draw(store, poi, campaign(), asked, pick ? pick.value : '');
                if (!view) return;
                asked = view.practice.id;   // a prophecy may have answered in the place of the practice asked for
                render();
                openReading(true);
            });
        }

        /* The dialog. The table is laid once; then only the words change (F.words) and the
           cards or pieces are marked (F.mark): state = the one being read, or the seer speaking */
        const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
        let state = {}, settle = null;
        function lay(more = {}) {
            const view = readToday(asked);
            dialogBody.innerHTML = F.reading(view, { ...state, ...more });
            F.mark(dialogBody, view, state);
            F.paint(dialogBody);
        }
        function tell() {
            const view = readToday(asked), box = dialogBody.querySelector('.seer-words');
            if (!view) { dialog.close(); return; }
            const inside = box.contains(document.activeElement);
            box.firstElementChild.innerHTML = F.words(view, state);
            box.scrollTop = 0;
            if (inside) box.focus();   // the button that was pressed is gone
            F.mark(dialogBody, view, state);
        }
        function openReading(dealt) {
            const view = readToday(asked);
            if (!view) return;
            state = { speak: true };   // once everything is read, it opens on what the seer said
            dialog.querySelector('#fortune-title').textContent = view.practice.name;
            zoom.hidden = true;
            if (!dialog.open) dialog.showModal();
            lay({ throwing: dealt && view.method === 'cards' });
        }
        dialog.addEventListener('click', e => {
            if (e.target.closest('[data-close]')) { dialog.close(); return; }
            if (e.target.closest('#fortune-zoom')) { zoom.hidden = true; return; }
            const view = readToday(asked);
            if (!view) { dialog.close(); return; }
            const act = name => e.target.closest(`[data-${name}]`);
            if (act('speak')) { state = { speak: true }; tell(); return; }
            if (act('again')) { state = { chosen: Number(act('again').dataset.again) }; tell(); return; }
            // The player throws the pieces (once): the purse empties, and they fly out of it
            if (act('throw')) {
                D.throwCast(poi, campaign(), asked);
                state = {};
                lay({ throwing: true });
                dialogBody.querySelector('button.seer-piece')?.focus({ preventScroll: true });
                return;
            }
            const btn = act('turn');
            if (!btn) return;
            const i = Number(btn.dataset.turn), fresh = !view.turned.has(i);
            if (fresh) D.turn(poi, campaign(), asked, i);
            if (view.method === 'omen') { lay({ throwing: true }); return; }
            if (!fresh && view.method === 'cards' && state.chosen === i) {
                zoom.innerHTML = F.card(view.slots[i].card, view.deck, { tag: 'div', reversed: view.slots[i].reversed });
                zoom.hidden = false;
                return;
            }
            state = { chosen: i };
            clearTimeout(settle);
            btn.classList.remove('is-down');   // a card turns over first
            settle = setTimeout(tell, fresh && view.method === 'cards' && !still() ? 450 : 0);
        });
        // Esc closes the big card first
        dialog.addEventListener('cancel', e => { if (!zoom.hidden) { e.preventDefault(); zoom.hidden = true; } });
        dialog.addEventListener('close', () => { clearTimeout(settle); render(); });

        render();
        return { render, remove: () => dialog.remove() };
    }

    ATH.seerTable = { mount };
})(window);
