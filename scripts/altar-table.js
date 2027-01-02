/* =====================================================================
   AT THE ALTAR  —  Athenaeum.altarTable (poi.html, tab Shrine)
   ---------------------------------------------------------------------
   The altar of a temple over the whole window (painted by altar.js): the offerings wait on
   the cloth, the services are written in the book. Whoever offers something, or simply prays,
   sees the fire rise and reads the answer of the god in the smoke (fumes: altar-fire.js).
   The blessing itself is drawn and kept by Athenaeum.market.pray, once per market code.

     altarTable.picture(el, store, poi, deity)          the altar in the tab, still
     altarTable.open(store, poi, { code, deity, done })  the whole window; done() once it is closed

   Styles: styles/altar.css, and the room, the text and the buttons of styles/games.css.
   ===================================================================== */
(function (root) {
    const ATH = root.Athenaeum = root.Athenaeum || {};
    const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
    const wait = ms => new Promise(ok => setTimeout(ok, still() ? 0 : ms));
    const pieceOf = list => list.map(o => o.piece);

    async function picture(el, store, poi, deity) {
        const A = ATH.altar, look = A.look(store, poi, deity);
        const canvas = await A.paint(look, 'wide', { width: 1200, gifts: pieceOf(A.offerings(store, poi)), still: true });
        el.replaceChildren(canvas);
    }

    /* ---------- the services, written on the book, the scroll or the tablet ---------- */
    // Of each, its pages, in units from its middle: the top left corner, width, height; how high
    // that corner lies, and how much higher the page is one unit further right (things are in altar.js)
    const PAGES = {
        book: [{ x: -2.72, y: 2, w: 2.24, h: 4, z: 0.345, rise: 0.042 }, { x: 0.56, y: 2, w: 2.16, h: 4, z: 0.436, rise: -0.042 }],
        scroll: [{ x: -2.15, y: 2.05, w: 4.3, h: 4.1, z: 0.05, rise: 0 }],
        tablet: [{ x: -2, y: 1.9, w: 4, h: 3.8, z: 0.43, rise: 0 }],
        board: [{ x: -2.1, y: 2.1, w: 4.2, h: 4.2, z: 0.35, rise: 0 }],
    };
    const PX = 64;      // px to a unit of a page: about what is seen on the screen, so that the letters stay sharp
    const dark = hex => [1, 3, 5].reduce((sum, i) => sum + parseInt(hex.slice(i, i + 2), 16), 0) < 300;
    const lines = rites => rites.map(c => `<h3>${esc(c.label)}</h3>${c.items.map(i => `<p><span>${esc(i.name)}</span> <span>${esc(i.priceLabel)}</span></p>`).join('')}`).join('');
    function written(rites, kind) {
        const columns = PAGES[kind].length, pages = Array.from({ length: columns }, () => []), all = rites.reduce((sum, c) => sum + c.items.length + 1, 0);
        // A kind of service stays on one page; the next one opens the other page once the first is half full
        let n = 0;
        for (const c of rites) { pages[Math.min(columns - 1, n * columns / all + 0.25 | 0)].push(c); n += c.items.length + 1; }
        return pages.map(page => `<div>${lines(page)}</div>`).join('');
    }

    /* ---------- the altar over the whole window ---------- */
    async function open(store, poi, { code, deity: deityId, done = () => { } }) {
        const A = ATH.altar, M = ATH.market, look = A.look(store, poi, deityId), offers = A.offerings(store, poi), gifts = pieceOf(offers);
        const rites = M.buildRites(store, poi).filter(c => c.id !== 'offerings');      // these are on the cloth
        const god = store.get(deityId), name = god ? `Altar of ${god.name}` : 'The altar';
        const room = document.createElement('dialog');
        room.className = 'gt-hall at-hall';
        room.setAttribute('aria-label', name);
        room.innerHTML = `
            <div class="at-scene">
                <div class="at-picture"></div>
                ${look.prices === 'none' || !rites.length ? '' : `<button type="button" class="at-prices at-prices--${look.prices}${/tablet|board/.test(look.prices) && dark(look.pricesColour) ? ' is-dark' : ''}" data-do="list" aria-label="Read the services">${written(rites, look.prices)}</button>`}
                <canvas class="at-life"></canvas>
                <div class="at-gifts"></div>
                <div class="at-answer" role="status"></div>
            </div>
            <header class="gt-head">
                <h2>${esc(name)}</h2>
                ${rites.length ? '<button type="button" class="gt-quiet" data-do="list">Services</button>' : ''}
                <button type="button" class="gt-quiet" data-do="leave">Leave<span> the altar</span></button>
            </header>
            <div></div>
            <footer class="gt-foot">
                <p class="gt-say" role="status"></p>
                <p class="gt-news" role="status"></p>
                <div class="gt-controls"></div>
            </footer>
            <div class="gt-note" hidden><div class="gt-paper at-list">${lines(rites)}<button type="button" class="gt-button" data-do="list">Back to the altar</button></div></div>`;
        document.body.append(room);
        const $ = sel => room.querySelector(sel), scene = $('.at-scene');
        room.showModal();
        document.documentElement.classList.add('is-gaming');

        let view = '', chosen = -1, got = M.prayer(store, poi, code), life = null, closed = false;
        const V = () => A.VIEWS[view];
        const say = (text, news = '') => { $('.gt-say').textContent = text; $('.gt-news').textContent = news; };

        /* ---------- the picture ---------- */
        const keeps = piece => /medal|silver/.test(piece) ? -1 : gifts.indexOf(piece);      // an amulet is given back
        const paint = (burning, gone) => A.paint(look, view, { gifts, burning, gone, width: Math.min(2300, scene.getBoundingClientRect().width * Math.min(devicePixelRatio, 2) * (1 + 2 * V().bleed / V().w)) });
        async function show(canvas) {
            canvas.style.cssText = `width:${V().w + 2 * V().bleed}px;height:${V().h}px;left:${-V().bleed}px`;
            $('.at-picture').append(canvas);
            await wait(900);
            while ($('.at-picture').firstChild !== canvas && canvas.parentNode) $('.at-picture').firstChild.remove();
        }
        async function fit() {
            const W = room.clientWidth, H = room.clientHeight, next = W / H < 1.02 ? 'tall' : 'wide', v = A.VIEWS[next];
            // The picture covers the window; what stands on the altar stays in sight
            const k = Math.min(Math.max(W / (v.w + 2 * v.bleed), H / v.h), Math.max(W / v.w, Math.min(W / v.w, H / v.h) * 1.12));
            // the offerings, above the text at the foot
            const top = Math.min(Math.max(0, H - v.h * k) * (next === 'wide' ? 0.5 : 0.3), H - $('.gt-foot').offsetHeight - (next === 'wide' ? 705 : 560) * k);
            scene.style.cssText = `width:${v.w}px;height:${v.h}px;transform:translate(${(W - v.w * k) / 2}px,${top}px) scale(${k})`;
            if (next === view) return;
            view = next;
            room.dataset.view = view;
            write();
            const canvas = await paint(!!got, got ? keeps(got.offering) : -1);
            if (view !== next || closed) return;
            $('.at-picture').replaceChildren();
            show(canvas);
            lay(canvas);
            if (life) life.stop();
            life = live(!!got);
        }
        function write() {
            const list = $('.at-prices');
            if (!list) return;
            list.hidden = !V().prices;
            if (!V().prices) return;
            const [x, y, k] = V().prices, turn = -3 * Math.PI / 180;
            PAGES[look.prices].forEach((p, i) => {
                const px = x + (p.x * Math.cos(turn) - p.y * Math.sin(turn)) * k, py = y + (p.x * Math.sin(turn) + p.y * Math.cos(turn)) * k;
                list.children[i].style.cssText = `width:${p.w * PX}px;height:${p.h * PX}px;transform:${V().sheet(px, py, p.z * k, turn, p.rise)} scale(${k * 100 / PX})`;
            });
            const full = c => c.scrollHeight > c.clientHeight + 1, pages = [...list.children];
            let size = 19;
            do list.style.fontSize = `${size}px`; while (pages.some(full) && (size -= 0.5) > 14);
            // Too much for the page: the whole list is a click away
            for (const c of pages) if (full(c)) { c.insertAdjacentHTML('beforeend', '<p class="at-more">and more</p>'); while (full(c)) c.lastChild.previousSibling.remove(); }
        }
        // A button over each offering, with its price under it
        function lay(canvas) {
            $('.at-gifts').innerHTML = canvas.gifts.map((g, i) => {
                const p = V().project(...V().gift(i, gifts.length)), s = 1.9 * p.u;
                return `<button type="button" data-gift="${i}" style="left:${p.x - s / 2}px;top:${p.y - s * 0.62}px;width:${s}px;height:${s * 1.2}px" aria-label="${esc(`${offers[i].name}${offers[i].price ? `, ${offers[i].price}` : ''}`)}" aria-pressed="${chosen === i}" ${got ? 'disabled' : ''}><small>${esc(offers[i].price || 'Any coin')}</small></button>`;
            }).join('');
            $('.at-gifts').spots = canvas.gifts;
        }

        /* ---------- what moves: the flames, the fire, the smoke ---------- */
        const offered = piece => piece === 'candle' ? V().gift(gifts.indexOf(piece), gifts.length) : null;
        function live(burning) {
            const canvas = $('.at-life'), v = V(), wide = view === 'wide', c = canvas.getContext('2d'), px = wide ? 1 : 1.5;
            canvas.width = (v.w + 2 * v.bleed) * px;
            canvas.height = v.h * px;
            canvas.style.cssText = `width:${v.w + 2 * v.bleed}px;left:${-v.bleed}px`;
            const bowl = v.over(...v.bowl, [0, 0, A.HEAT[look.bowl]], A.BOWL), u = bowl.u;
            const fire = ATH.fumes(64, 80, { width: 13, lift: 0.06, fade: 0.958, swirl: 0.34, feed: 0.34 });
            const smoke = ATH.fumes(wide ? 160 : 90, wide ? 130 : 84, { width: wide ? 4 : 3, lift: 0.05, fade: 0.991, swirl: 0.14, wind: 0.006, feed: 0.3 });
            const hot = A.heat(look.flame), high = bowl.y * 1.02, across = high / (smoke.foot / smoke.h) * smoke.w / smoke.h;
            let heat = burning ? 1 : 0.28, aim = heat, time = 0, last = 0, lit = [], frame = 0;
            A.things().then(list => { lit = A.flames(look, view, list, offered(got && got.offering)); draw(); });
            function draw() {
                c.setTransform(px, 0, 0, px, v.bleed * px, 0);
                c.clearRect(-v.bleed, 0, canvas.width / px, v.h);
                const grey = 232, puff = smoke.picture((d, h) => [grey, grey - 6, grey - 14, 255 * Math.min(0.55, d * 0.62) * Math.min(1, (1 - h) * 7, h * 9)]);
                c.globalAlpha = Math.min(1, heat * 1.1);
                c.drawImage(puff, bowl.x - across / 2, bowl.y - high, across, high / (smoke.foot / smoke.h));
                c.globalAlpha = 1;
                c.globalCompositeOperation = 'lighter';
                const size = 4.1 * u, tall = size * 80 / 64;
                c.drawImage(fire.picture((d, h) => { const q = hot(Math.min(1, d * (1.15 - h * 0.5))); return [q[0], q[1], q[2], 255 * Math.min(1, Math.max(0, d - 0.08) * 2) * Math.min(1, (1 - h) * 4, Math.max(0, h - 0.03) * 9)]; }), bowl.x - size / 2, bowl.y + 0.25 * u - tall * fire.foot / 80, size, tall);
                c.globalCompositeOperation = 'source-over';
                lit.forEach((f, i) => A.flame(c, f.x, f.y, f.u, Math.sin(time * 0.05 + i * 2) * 0.35 + Math.sin(time * 0.13 + i * 5) * 0.18, 1 + 0.07 * Math.sin(time * 0.21 + i * 3)));
            }
            const step = () => { heat += (aim - heat) * 0.05; time++; fire.step(heat * (0.85 + 0.15 * Math.sin(time * 0.3))); smoke.step(heat); };
            // The smoke is already there when the altar opens
            for (let i = 0; i < 150; i++) step();
            const turn = now => {
                frame = requestAnimationFrame(turn);
                if (now - last < (wide ? 32 : 48) || document.hidden) return;
                last = now;
                step();
                draw();
            };
            if (!still()) frame = requestAnimationFrame(turn);
            return {
                burn(offering) {
                    aim = 1;
                    if (still()) for (let i = 0; i < 160; i++) step();
                    A.things().then(list => { lit = A.flames(look, view, list, offered(offering)); draw(); });
                },
                stop: () => cancelAnimationFrame(frame),
            };
        }

        /* ---------- an offering, and the answer ---------- */
        function ask() {
            const o = offers[chosen];
            say(o ? `${o.name}${o.price ? `, ${o.price}` : ''}` : 'Choose an offering from the cloth, or simply pray.', o ? o.desc : '');
            $('.gt-controls').innerHTML = `${o ? `<button type="button" class="gt-button is-main" data-do="offer">${esc(o.verb)}</button>` : ''}<button type="button" class="gt-button" data-do="pray">Just pray</button>`;
            room.querySelectorAll('[data-gift]').forEach((b, i) => b.setAttribute('aria-pressed', i === chosen));
        }
        function answer() {
            const { blessing: b, deity } = got;
            $('.at-answer').innerHTML = `<p>${deity ? `${esc(deity.name)} answers` : 'Your prayer is answered'}</p><p>${esc(b.text)}</p>`;
            room.classList.add('is-answered');
            say(b.effect || 'Nothing more is said.', 'Come back another day.');
            $('.gt-controls').innerHTML = '<button type="button" class="gt-button" data-do="leave">Leave the altar</button>';
        }
        async function pray(i) {
            const offering = i >= 0 ? gifts[i] : '', spot = $('.at-gifts').spots[i];
            $('.gt-controls').innerHTML = '';
            say(`You kneel${god ? ` before ${god.name}` : ''}.`);
            room.querySelectorAll('[data-gift]').forEach(b => { b.disabled = true; b.setAttribute('aria-pressed', 'false'); });
            got = M.pray(store, poi, code, deityId, offering);
            const canvas = await paint(true, i), back = /medal|silver/.test(offering);
            // What is given to the fire goes to the fire; an amulet comes back from it
            if (spot && !/candle|incense|coins/.test(offering)) {
                const bowl = V().project(...V().bowl, 1.4), fly = spot.picture;
                fly.className = 'at-fly';
                fly.style.cssText = `left:${spot.x}px;top:${spot.y}px;width:${spot.w}px;height:${spot.h}px`;
                $('.at-gifts').append(fly);
                const over = `translate(${bowl.x - spot.x - spot.w / 2}px,${bowl.y - spot.y - spot.h * 0.7}px) scale(.86)`;
                fly.animate(back ? [{ transform: 'none' }, { transform: over, offset: 0.3 }, { transform: over, offset: 0.7 }, { transform: 'none' }] : [{ transform: 'none' }, { transform: over, opacity: 1, offset: 0.65 }, { transform: over, opacity: 0 }],
                    { duration: still() ? 0 : back ? 3600 : 1700, easing: 'ease-in-out', fill: 'forwards' });
            }
            show(canvas);
            await wait(offering && !/candle|incense|coins/.test(offering) ? 900 : 200);
            life.burn(offering);
            await wait(2200);
            if (!closed) answer();
        }

        room.addEventListener('click', e => {
            const b = e.target.closest('button');
            if (!b) return;
            if (b.dataset.gift) { chosen = +b.dataset.gift; ask(); }
            if (b.dataset.do === 'offer') pray(chosen);
            if (b.dataset.do === 'pray') pray(-1);
            if (b.dataset.do === 'list') { const note = $('.gt-note'); note.hidden = !note.hidden; (note.hidden ? $('.gt-controls button') || room : note.querySelector('button')).focus({ preventScroll: true }); }
            if (b.dataset.do === 'leave') room.close();
        });
        const watch = new ResizeObserver(fit);
        room.addEventListener('close', () => {
            closed = true;
            watch.disconnect();
            if (life) life.stop();
            document.documentElement.classList.remove('is-gaming');
            room.remove();
            done();
        });
        if (got) answer(); else ask();
        await document.fonts.ready;
        watch.observe(room);
    }

    ATH.altarTable = { picture, open };
})(window);
