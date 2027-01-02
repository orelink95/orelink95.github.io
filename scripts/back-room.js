/* =====================================================================
   THE BACK ROOM  —  back-room.html
   ---------------------------------------------------------------------
   The secret page behind the Privacy Scroll (footer; scrollOpens() in
   scripts/general-scripts.js): a room to stand in, with every game and every
   practice of the site lying about on two tables.

   Point at a thing and it catches the light; pick it, and the view moves closer
   and the plate at the foot of the screen says what it is and opens it. The
   candles can be put out, and go out by themselves for a star reading.

   The room is a point of interest that is in no file, with everything on offer.
   Each thing is an entry of THINGS, its picture and its outline are in
   images/back-room/ (room.json). A new game or practice with no thing of its
   own yet is offered in the plate (a new game also needs its script in
   back-room.html).
   Styles: styles/pages/back-room.css.
   ===================================================================== */
document.addEventListener('DOMContentLoaded', async () => {
    const $ = id => document.getElementById(id);
    if (!await scrollOpens()) { $('room-shut').hidden = false; return; }
    const [store, plan] = await Promise.all([Athenaeum.ready, fetch('images/back-room/room.json').then(r => r.json())]);
    const G = Athenaeum.games;
    const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // A phone gets the room as one still picture: layers this large that change all the time make it flicker
    const phone = matchMedia('(hover: none), (pointer: coarse), (max-width: 767.98px)').matches;
    const calm = still || phone;
    const [W, H] = plan.size;

    const labels = G.labelsOf(store);
    const house = {
        id: 'back-room', name: 'The Back Room', image: 'images/back-room/room-lit.webp',
        gaming: { games: Object.keys(labels).filter(id => G.get(id)), wealth: 'rich', tier: 'modest', dice: 'bone' },
        divination: { practices: store.all('practice').map(p => p.id) },
    };

    /* ---------- what can be picked ---------- */
    const game = id => ({
        kind: 'game', name: labels[id], line: G.get(id).blurb,
        open: box => {
            const draw = () => {
                const record = G.recordOf(id);
                box.innerHTML = `
                    <p class="room__note">${record ? `${esc(record)}. ` : ''}${G.purseLine(store)}</p>
                    <button type="button" class="poi-button" data-play>Sit down and play</button>`;
                box.querySelector('[data-play]').addEventListener('click', async () => {
                    await G.play(store, house, id);
                    draw();
                    box.querySelector('[data-play]').focus();
                });
            };
            draw();
        },
    });
    const reading = practice => ({
        kind: 'reading', name: practice.name, line: practice.desc, dark: practice.method === 'omen',
        open: box => Athenaeum.seerTable.mount(box, store, { ...house, divination: { practices: [practice.id] } }, () => 'all').remove,
    });
    const candle = { name: 'Candle', get line() { return lit ? 'Put the lights out.' : 'Light the candles again.'; }, press: () => light(!lit) };
    const THINGS = {
        door: {
            name: 'The Door', line: 'The way you came in.',
            open: box => { box.innerHTML = '<a class="poi-button" href="index.html">Leave the room</a>'; },
        },
        'star-reading': {},
        ledger: {
            name: 'The Ledger', line: 'Someone has been writing down every hand you play.',
            open: box => {
                box.innerHTML = `<div class="gt-ledger">${G.ledger(store, house) || '<p class="room__note">The page with your name is still blank. Play for coin and it will fill.</p>'}</div>`;
                const book = box.querySelector('details');
                if (book) book.open = true;
            },
        },
        'candle-1': candle, 'candle-2': candle, 'candle-3': candle, 'candle-4': candle,
    };
    for (const id of house.gaming.games) THINGS[id] = game(id);
    for (const id of house.divination.practices) THINGS[id] = reading(store.get(id));
    const extras = [...house.gaming.games, ...house.divination.practices].filter(id => !plan.spots[id]);

    /* ---------- the things in the picture ---------- */
    const room = $('room'), scene = $('room-scene'), plate = $('room-plate');
    const layers = Object.fromEntries([...scene.querySelectorAll('.room__layer')].map(l => [l.dataset.layer, l]));
    room.hidden = false;
    room.classList.toggle('is-calm', calm);
    scene.style.width = `${W}px`;
    scene.style.height = `${H}px`;
    // The telescope is picked by the whole window behind it
    const WINDOW = [[1085, 0], [1478, 0], [1486, 440], [1410, 470], [1432, 800], [1245, 800], [1310, 470], [1080, 440]];
    const back = ['door', 'star-reading'];
    for (const [id, spot] of Object.entries(plan.spots).sort((a, b) => (a[1].box[1] + a[1].box[3]) - (b[1].box[1] + b[1].box[3]))) {
        const thing = THINGS[id];
        if (!thing || !thing.name) continue;
        const [x, y, w, h] = spot.box, hit = id === 'star-reading' ? WINDOW : spot.hit;
        const el = document.createElement('div');
        el.className = 'room__thing';
        el.dataset.thing = id;
        el.innerHTML = `
            <button type="button" class="room__hit" aria-label="${esc(thing.name)}" style="clip-path:polygon(${hit.map(p => `${p[0]}px ${p[1]}px`).join(',')})"></button>
            <img class="room__glow" src="images/back-room/${id}.webp" alt="" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px">
            ${thing.kind ? `<i class="room__glint" style="left:${x + w * 0.62}px;top:${y + h * 0.25}px;animation-delay:${(x / W * 7).toFixed(1)}s"></i>` : ''}`;
        layers[back.includes(id) ? 'room' : 'tables'].append(el);
    }
    // The light round each flame
    for (const [id, { box: [x, y, w] }] of Object.entries(plan.spots)) {
        if (!id.startsWith('candle-')) continue;
        layers.tables.insertAdjacentHTML('beforeend', `<i class="room__halo" style="left:${x + w / 2}px;top:${y + 20}px"></i>`);
    }

    /* ---------- the plate ---------- */
    let picked = '', over = '', leave = null, lit = true;
    function idle() {
        const thing = THINGS[over];
        plate.className = `room__plate${thing ? '' : ' is-idle'}`;
        plate.innerHTML = thing
            ? `<h2>${esc(thing.name)}</h2><p>${esc(thing.line)}</p>`
            : `<p>${phone ? 'Swipe to look around, and tap whatever catches your eye.' : 'Look around, and pick up whatever catches your eye.'}</p>
               ${extras.length ? `<p>${extras.map(id => `<button type="button" class="room__link" data-pick="${esc(id)}">${esc(THINGS[id].name)}</button>`).join(' ')}</p>` : ''}`;
    }
    function pick(id) {
        const thing = THINGS[id];
        if (thing.press) { thing.press(); if (!picked) idle(); return; }
        if (picked) putDown(false);
        picked = id;
        mark();
        if (thing.dark) light(false, true);
        plate.className = 'room__plate is-open';
        plate.innerHTML = `<button type="button" class="room__link room__back" data-back>Step back</button>
            <h2 tabindex="-1">${esc(thing.name)}</h2><p>${esc(thing.line)}</p><div class="room__do"></div>`;
        leave = thing.open(plate.querySelector('.room__do'));
        plate.querySelector('h2').focus({ preventScroll: true });
        aim();
    }
    function putDown(focus = true) {
        const was = picked;
        if (!was) return;
        if (typeof leave === 'function') leave();
        leave = null; picked = ''; over = '';
        if (THINGS[was].dark) light(true);
        mark(); idle(); aim();
        if (focus) scene.querySelector(`[data-thing="${was}"] button`)?.focus({ preventScroll: true });
    }
    const mark = () => scene.querySelectorAll('.room__thing').forEach(el => {
        el.classList.toggle('is-picked', el.dataset.thing === picked);
    });
    const nameOf = e => e.target.closest?.('.room__thing')?.dataset.thing || '';
    const hover = id => { if (id === over) return; over = id; if (!picked) idle(); };
    scene.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') hover(nameOf(e)); });
    scene.addEventListener('pointerleave', () => hover(''));
    scene.addEventListener('focusin', e => { if (!e.target.matches(':focus-visible')) return; hover(nameOf(e)); aim(nameOf(e)); });
    scene.addEventListener('focusout', () => hover(''));
    scene.addEventListener('click', e => {
        if (dragged) return;
        const id = nameOf(e);
        if (id) { if (id !== picked) pick(id); } else putDown();
    });
    plate.addEventListener('click', e => {
        if (e.target.closest('[data-back]')) putDown();
        const other = e.target.closest('[data-pick]');
        if (other) pick(other.dataset.pick);
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && picked && !document.querySelector('dialog[open]')) putDown(); });

    /* ---------- the lights ---------- */
    function light(on) {
        lit = on;
        room.classList.toggle('is-dark', !on);
    }

    /* ---------- the view: where it looks (the middle of the screen, px of the picture) and how close ---------- */
    const view = { x: W / 2, y: H * 0.46, k: 0 }, goal = { ...view };
    let size = [0, 0], mouse = [0, 0], dragged = false, drag = null;
    const fit = () => Math.max(size[0] / W, size[1] / H) * 1.015;   // (a little more than the window: room for the layers to slide)
    const clamp = (v, a, b) => (a > b ? (a + b) / 2 : Math.min(b, Math.max(a, v)));
    function aim(id = picked) {
        const spot = plan.spots[id];
        if (!spot) { goal.k = fit(); if (!picked) goal.y = H * 0.44; return; }
        const [x, y, w, h] = spot.box, far = id === 'star-reading' || id === 'door';
        goal.x = x + w / 2;
        goal.y = y + h / 2;
        if (!picked) { goal.k = fit(); return; }                    // the keyboard is on it: only look its way
        // In the middle of what the plate leaves of the screen
        const free = plate.offsetTop;
        goal.k = fit() * (far ? 1.2 : clamp(0.72 * Math.min(size[0] / w, free / h) / fit(), 1.2, 2));
        goal.y += (size[1] - free) / 2 / goal.k;
    }
    function resize() {
        size = [room.clientWidth, room.clientHeight];
        const first = !view.k;
        aim();
        if (first || still) Object.assign(view, goal);
        $('room-dust').width = size[0]; $('room-dust').height = size[1];
    }
    new ResizeObserver(resize).observe(room);
    new ResizeObserver(() => { if (picked) aim(); }).observe(plate);

    room.addEventListener('pointermove', e => {
        if (drag) {
            const dx = e.clientX - drag.x;
            if (!dragged && Math.abs(dx) > 8) { dragged = true; scene.setPointerCapture(e.pointerId); }
            if (dragged) { goal.x = view.x = drag.from - dx / view.k; drag.speed = e.movementX; }
        } else if (e.pointerType === 'mouse') {
            const box = room.getBoundingClientRect();
            mouse = [(e.clientX - box.left) / box.width * 2 - 1, (e.clientY - box.top) / box.height * 2 - 1];
            // Where the picture is wider than the window, looking to a side goes there
            if (!picked) goal.x = W / 2 + mouse[0] * Math.max(0, W - size[0] / fit()) / 2;
        }
    });
    scene.addEventListener('pointerdown', e => { dragged = false; if (e.pointerType !== 'mouse') drag = { x: e.clientX, from: view.x, speed: 0 }; });
    const drop = () => { if (drag && dragged) goal.x = view.x - drag.speed * 7 / view.k; drag = null; };
    addEventListener('pointerup', drop);
    addEventListener('pointercancel', drop);

    /* ---------- what moves ---------- */
    const fire = $('room-fire').getContext('2d'), dust = $('room-dust').getContext('2d');
    const rnd = (a, b) => a + Math.random() * (b - a);
    const spark = () => ({ x: rnd(-52, 52), age: rnd(0, 1), life: rnd(0.5, 1.1), r: rnd(16, 34), sway: rnd(0, 6) });
    const sparks = Array.from({ length: 110 }, spark);
    const motes = Array.from({ length: 46 }, () => ({ x: Math.random(), y: Math.random(), r: rnd(0.5, 1.7), s: rnd(0.004, 0.014), p: rnd(0, 6) }));
    function burn(dt, t) {
        fire.clearRect(0, 0, 220, 300);
        if (!lit) return;
        fire.globalCompositeOperation = 'lighter';
        for (const s of sparks) {
            s.age += dt / s.life;
            if (s.age > 1) Object.assign(s, spark(), { age: 0 });
            const a = s.age, tall = 245 * (1 - Math.abs(s.x) / 80);
            const x = 110 + s.x * (1 - a * 0.45) + Math.sin(t * 5 + s.sway + a * 5) * 9 * a, y = 268 - a * tall, r = s.r * (1 - a * 0.7);
            const g = fire.createRadialGradient(x, y, 0, x, y, r * 1.1), o = Math.min(1, a * 6) * (1 - a) * 0.75;
            g.addColorStop(0, `rgba(255, ${Math.round(185 - a * 95)}, ${Math.round(75 - a * 55)}, ${o})`);
            g.addColorStop(1, 'rgba(190, 30, 0, 0)');
            fire.fillStyle = g;
            fire.beginPath(); fire.ellipse(x, y, r * 0.6, r * 1.6, 0, 0, 7); fire.fill();
        }
    }
    function float(dt, t) {
        const [w, h] = size;
        dust.clearRect(0, 0, w, h);
        for (const m of motes) {
            m.y -= m.s * dt; m.x += Math.sin(t * 0.3 + m.p) * 0.004 * dt;
            if (m.y < 0) { m.y = 1; m.x = Math.random(); }
            dust.fillStyle = `rgba(${lit ? '255, 205, 130' : '170, 195, 255'}, ${0.28 + 0.24 * Math.sin(t * 0.8 + m.p)})`;
            dust.beginPath(); dust.arc(((m.x - (view.x / W) * 0.25) % 1 + 1) % 1 * w, m.y * h, m.r, 0, 7); dust.fill();
        }
    }
    const shown = [...scene.querySelectorAll('.room__lit, .room__halo')];
    let placed = '';
    function place() {
        // Never past the edges of the picture, but for the dark floor at its foot
        const hw = size[0] / 2 / view.k, hh = size[1] / 2 / view.k;
        const x = clamp(view.x, hw, W - hw), y = clamp(view.y, hh, H - hh + (picked ? hh : 0));
        if (!dragged) { goal.x = clamp(goal.x, size[0] / 2 / goal.k, W - size[0] / 2 / goal.k); }
        const to = `translate(${size[0] / 2 - x * view.k}px, ${size[1] / 2 - y * view.k}px) scale(${view.k})`;
        if (to !== placed) scene.style.transform = placed = to;
        if (calm) return;
        // The tables are nearer: they slide a little further than the room
        const px = clamp((x - W / 2) * 0.02 + view.mx * 7, -16, 16), py = view.my * 4;
        layers.tables.style.transform = `translate(${-px}px, ${-py}px)`;
    }
    Object.assign(view, { mx: 0, my: 0 });
    let last = 0, seen = true;
    new IntersectionObserver(s => { seen = s[0].isIntersecting; }).observe(room);
    function frame(now) {
        requestAnimationFrame(frame);
        const dt = Math.min(0.05, (now - last) / 1000), t = now / 1000;
        last = now;
        if (!seen || !size[0] || document.querySelector('dialog[open]')) return;
        const pull = still ? 1 : 1 - Math.exp(-dt * (picked ? 3.6 : 4.5));
        for (const k of ['x', 'y', 'k']) view[k] += (goal[k] - view[k]) * pull;
        if (!calm) { view.mx += (mouse[0] - view.mx) * pull; view.my += (mouse[1] - view.my) * pull; }
        place();
        if (calm) return;
        burn(dt, t);
        float(dt, t);
        const flicker = 0.93 + 0.045 * Math.sin(t * 7.3) * Math.sin(t * 3.1) + 0.03 * Math.sin(t * 17);
        for (const el of shown) el.style.setProperty('--flicker', flicker.toFixed(3));
    }
    if (calm) burn(0, 0);
    resize();
    idle();
    Promise.all([...scene.querySelectorAll('.room__layer > img')].map(i => i.decode().catch(() => {}))).then(() => room.classList.add('is-ready'));
    requestAnimationFrame(frame);
});
