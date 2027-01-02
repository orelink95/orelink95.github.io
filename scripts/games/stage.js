/* =====================================================================
   THE TABLE ITSELF  —  Athenaeum.stage (used by table.js and the dashboard)
   ---------------------------------------------------------------------
   Draws a gaming table and what lies on it. The pictures (images/games/)
   are rendered from one 3D model, in greys wherever a tavern can choose its
   own colours: each has a mask beside it (x-mask.webp) whose red, green and
   blue say how much of a pixel is cloth, wood and metal. paint() puts the
   colours in, so three tables do for every tavern.

   poi.gaming.wealth  'worn' | 'modest' | 'rich' (enum tableWealth in
                      data/schema.js, which also holds each one's usual
                      colours); empty = after the tavern's tier
   poi.gaming.cloth, .wood, .metal   colours of their own
   poi.gaming.dice    a set of dice (enum diceSet: dice-<id>.webp); empty, or a
                      set this table cannot have = the usual one of its wealth
   poi.gaming.diceColour, .dotsColour   colours of their own

   Everything is placed in the units of the 3D scene: the table is a disc of
   radius 10 centred on (0, 0), x to the right, y away from the player, z up.
   project() is the camera the pictures were rendered with, so a piece put
   anywhere on the table has the right size and sits on the cloth.
   pieces.json lists every piece: [x, y, w, h, anchor x, anchor y, px per unit, scale].
   The sets of dice share one list: d-<value><0–2> lies on the cloth, d-7<0–5> tumbles,
   b-<view><board><row>-<value> stands in a board of knucklebones.
   ===================================================================== */
(function (root) {
    const ATH = root.Athenaeum = root.Athenaeum || {};
    const DIR = new URL('../../images/games/', document.currentScript.src).href;   // also right from admin_tools/

    /* ---------- the look of a tavern's table ---------- */
    const COLOURS = ['cloth', 'wood', 'metal'];
    const isColour = c => /^#[0-9a-f]{6}$/i.test(c || '');
    function look(store, poi) {
        const g = (poi && poi.gaming) || {};
        const all = store.enumOptions('tableWealth');
        const tier = ATH.tavern.tableTier(store, { ...poi, gaming: { ...g, tier: '' } });   // the tavern's, not the stakes'
        const wealth = all.find(w => w.id === g.wealth) || all.find(w => w.tiers.includes(tier.id)) || all[0];
        const sets = store.enumOptions('diceSet').filter(d => !d.tables || d.tables.includes(wealth.id));
        const dice = sets.find(d => d.id === g.dice) || sets.find(d => d.id === wealth.dice);
        return {
            wealth: wealth.id, label: wealth.label, ...Object.fromEntries(COLOURS.map(c => [c, isColour(g[c]) ? g[c] : wealth[c]])),
            dice: dice.mix ? dice.mix.filter(id => sets.some(d => d.id === id)) : [dice.id],   // several = mixed
            dye: dice.mix ? ['', ''] : [g.diceColour, g.dotsColour].map(c => isColour(c) ? c : ''),
            diceColour: dice.body, dotsColour: dice.dots,   // the usual ones of the set (dashboard)
        };
    }

    /* ---------- pictures ---------- */
    // A picture of images/games/ in the colours of `look` -> canvas. `width` shrinks it (previews).
    const paint = (name, look, width) => ATH.recolour(`images/games/${name}`, COLOURS.map(c => look[c]), width);

    // The sets of dice of `look`, each ready to draw -> [picture or canvas]
    const diceOf = look => Promise.all(look.dice.map(id => look.dye.some(Boolean) ? ATH.recolour.dye(`images/games/dice-${id}`, look.dye) : ATH.recolour.load(`images/games/dice-${id}.webp`)));
    // One to six, side by side (dashboard); `high` in px
    async function showDice(look, high = 120) {
        const [P, sets] = await Promise.all([pieces(), diceOf(look)]), { at } = P.dice;
        const c = Object.assign(document.createElement('canvas'), { width: high * 6, height: high }), g = c.getContext('2d'), k = high / 175;
        for (let v = 1; v <= 6; v++) {
            const [x, y, w, h, ax, ay, , s] = at[`d-${v}${v % 3}`];
            g.drawImage(sets[(v - 1) % sets.length], x / s, y / s, w / s, h / s, high * (v - 0.5) - ax * k, high * 0.62 - ay * k, w * k, h * k);
        }
        return c;
    }

    const url = async canvas => URL.createObjectURL(await new Promise(ok => canvas.toBlob(ok)));

    /* ---------- the camera ---------- */
    // Same numbers as the renders. w, h: the view in px; bleed: how much wider than it the picture is on each side, so
    // that the whole table is in it; flames and object: units (the object's third number is its size)
    const VIEWS = {
        wide: {
            w: 1440, h: 900, from: [0, -15.2, 18.6], to: [0, 1, 0], lens: 40.5 / 36, shift: 0.066, bleed: 20,
            flames: [[-3.1, 7.1], [3.5, 7.5]], object: [6.5, -1.4, 0.88],
        },
        tall: {
            w: 390, h: 590, from: [0, -16.5, 23], to: [0, 1.3, 0], lens: 88 / 36, shift: 0.1, bleed: 170,
            flames: [[-1.95, 8.3], [2.2, 8.5]], object: [5, 6.4, 0.74],
        },
    };
    const WAX = { worn: [1, 0.7], modest: [2.1, 1.35], rich: [2.7, 2.1] };   // height of the two candles
    for (const v of Object.values(VIEWS)) {
        const sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
        const ahead = sub(v.to, v.from), n = Math.hypot(...ahead), f = ahead.map(x => x / n);
        const up = [0, -f[2], f[1]];                     // the camera never leans sideways: right is (1, 0, 0)
        // [x, y] in px of the picture, and how many px a unit takes there
        v.project = (x, y, z = 0.05) => {
            const d = sub([x, y, z], v.from), u = v.w * v.lens / dot(d, f);
            return { x: v.w / 2 + u * d[0], y: v.h / 2 - u * dot(d, up) + v.shift * v.w, u };
        };
        // The same for a whole sheet lying on the cloth, as a CSS matrix: 100 px of the sheet = 1 unit, (0, 0) = the centre
        const at = (x, y) => { const d = sub([x, y, 0.05], v.from), w = dot(d, f); return [v.w * v.lens * d[0] + (v.w / 2) * w, -v.w * v.lens * dot(d, up) + (v.h / 2 + v.shift * v.w) * w, w]; };
        const o = at(0, 0), ex = at(1, 0).map((q, i) => (q - o[i]) / 100), ey = at(0, -1).map((q, i) => (q - o[i]) / 100);
        v.matrix = `matrix3d(${[ex[0], ex[1], 0, ex[2], ey[0], ey[1], 0, ey[2], 0, 0, 1, 0, o[0], o[1], 0, o[2]].join(',')})`;
    }

    /* ---------- what may stand on the table ---------- */
    const OBJECTS = {
        worn: ['mug', 'ale', 'bread', 'pipe', 'dagger', 'keys'],
        modest: ['ale', 'mug', 'goblet', 'bottle', 'bread', 'pipe', 'dagger', 'book', 'keys'],
        rich: ['goblet', 'bottle', 'whisky', 'fruit', 'book', 'hourglass', 'dagger', 'pipe'],
    };
    let lastObject = '';
    function anObject(wealth) {
        const list = OBJECTS[wealth].filter(o => o !== lastObject);
        return lastObject = list[Math.floor(Math.random() * list.length)];
    }

    let PIECES = null;
    const pieces = () => PIECES = PIECES || fetch(`${DIR}pieces.json`).then(r => r.json());
    const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* ---------- a table laid out in `el` ---------- */
    /* const stage = await ATH.stage.open(el, look, { dice })   dice: the game has some
         stage.view                 'wide' | 'tall', after the shape of el; stage.onView is called when it changes
         stage.sync(list)           what lies on the table now. An item that was there before (same key) glides to its
                                    new place, a new one appears (from `from`, if it has one), a missing one leaves:
                                      { key, piece, x, y, z, s, cls, under, from: [x, y] }   a rendered piece (under = below all the others)
                                      { key, flat: html, x, y, s, turn, from }        lies on the cloth, in perspective (over = above all the others)
                                      { key, html, x, y, cls }                        faces the player, centred on x, y
         stage.roll(key, value)     rolls the die `key`, which lands on `value`
         stage.emblem(el, name)     shows an emblem of pieces.json in el
         stage.plate(el, edge)      puts a name plate behind el
         stage.sweep(prefix, x, y)  sends the items whose key starts with `prefix` to x, y, and away
         stage.close() */
    async function open(el, look, { dice = false } = {}) {
        const P = await pieces();
        const object = anObject(look.wealth);
        const [kit, sets] = await Promise.all([paint(`kit-${look.wealth}`, look), dice ? diceOf(look) : [], ATH.recolour.load('images/games/pieces.webp')]);
        const sheets = { pieces: `${DIR}pieces.webp`, kit: await url(kit) };
        for (const [i, set] of sets.entries()) sheets[`dice${i}`] = set.src || await url(set);
        let thrown = Math.floor(Math.random() * 7);     // mixed dice: each new one is of the next set, and stays so
        const find = (name, set) => P.dice.at[name] ? [`dice${set % sets.length}`, P.dice.at[name], P.dice.size] : P.pieces.at[name] ? ['pieces', P.pieces.at[name], P.pieces.size] : ['kit', P[look.wealth].at[name], P[look.wealth].size];

        el.innerHTML = `<div class="gs"><div class="gs-table"></div><i class="gs-flame"></i><i class="gs-flame"></i>
            <div class="gs-cloth"></div><div class="gs-things"></div><div class="gs-cloth"></div></div>`;
        const $ = s => el.querySelector(s);
        const box = $('.gs'), things = $('.gs-things'), [cloth, over] = el.querySelectorAll('.gs-cloth');
        // The medallions of the regulars, for the style sheet
        const medal = P[look.wealth].at.medal, round = Object.assign(document.createElement('canvas'), { width: medal[2], height: medal[3] });
        round.getContext('2d').drawImage(kit, -medal[0], -medal[1]);
        box.style.setProperty('--medal', `url(${await url(round)})`);
        box.style.setProperty('--cloth', look.cloth);
        box.style.setProperty('--metal', look.metal);
        box.dataset.wealth = look.wealth;

        const tables = {};
        const on = new Map();     // key -> { el, item }
        const stage = { view: '', look, onView: null };
        let V = null;

        // A piece of a sheet as an element: its picture at the size it was rendered, scaled in place()
        function picture(node, name, set) {
            const [sheet, r, size] = find(name, set);
            node.style.cssText += `;width:${r[2]}px;height:${r[3]}px;transform-origin:${r[4]}px ${r[5]}px;` +
                `background:url(${sheets[sheet]}) ${-r[0]}px ${-r[1]}px/${size[0] * r[7]}px ${size[1] * r[7]}px no-repeat`;
            return r;
        }
        // An emblem, filling the element it is given
        stage.emblem = (node, name) => {
            const r = P.pieces.at[name], [w, h] = P.pieces.size;
            node.style.background = `url(${sheets.pieces}) ${r[0] / (w - r[2]) * 100}% ${r[1] / (h - r[3]) * 100}%/${w / r[2] * 100}% ${h / r[3] * 100}%`;
        };
        // A name plate behind el, as large as el: the corners keep their shape (`edge` px), the rest stretches
        const plates = {};
        stage.plate = (node, edge) => {
            const w = node.offsetWidth, h = node.offsetHeight, key = `${w}x${h}`;
            if (!plates[key]) {
                const [x, y, rw, rh] = P[look.wealth].at.plate, cut = 32, sharp = 3, e = edge * sharp;
                const c = Object.assign(document.createElement('canvas'), { width: w * sharp, height: h * sharp }), g = c.getContext('2d');
                // start, middle and end of a side: from, length, to, length
                const thirds = (from, size, out) => [[from, cut, 0, e], [from + cut, size - 2 * cut, e, out - 2 * e], [from + size - cut, cut, out - e, e]];
                for (const [sx, sw, dx, dw] of thirds(x, rw, c.width))
                    for (const [sy, sh, dy, dh] of thirds(y, rh, c.height)) g.drawImage(kit, sx, sy, sw, sh, dx, dy, dw, dh);
                plates[key] = `url(${c.toDataURL()})`;
            }
            node.style.backgroundImage = plates[key];
        };
        function place(e, x, y) {
            const { el: node, item } = e, z = item.z ?? 0.05;
            if (item.flat) { node.style.transform = `translate(${x * 100}px,${-y * 100}px) rotate(${item.turn || 0}deg) scale(${item.s || 1})`; return; }
            const p = V.project(x, y, z);
            if (item.piece) node.style.transform = `translate(${p.x - e.r[4]}px,${p.y - e.r[5]}px) scale(${p.u / e.r[6] * (item.s || 1)})`;
            else node.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-50%)`;
        }
        function put(item) {
            let e = on.get(item.key);
            const fresh = !e;
            if (fresh) {
                e = { el: document.createElement('div'), set: thrown++ };
                (!item.flat ? things : item.over ? over : cloth).append(e.el);
                on.set(item.key, e);
            }
            const old = e.item || {};
            e.item = item;
            if (item.piece && old.piece !== item.piece) e.r = picture(e.el, item.piece, e.set);
            const html = item.flat || item.html;
            if (html && html !== (old.flat || old.html)) e.el.innerHTML = html;
            e.el.className = `${item.piece ? 'gs-piece' : item.flat ? 'gs-flat' : 'gs-face'} ${item.cls || ''}`;
            // Nearer things hide the ones behind; what lies on the cloth is in the order of the list
            e.el.style.zIndex = item.flat ? item.order || 0 : item.under ? 0 : Math.round(1000 - item.y * 20 + (item.z || 0) * 8 + (item.html ? 400 : 0));
            if (fresh && !still()) {
                e.el.style.transition = 'none';
                place(e, ...(item.from || [item.x, item.y]));
                e.el.classList.add('is-new');
                e.el.getBoundingClientRect();
                e.el.style.transition = '';
                e.el.classList.remove('is-new');
            }
            place(e, item.x, item.y);
        }
        function drop(key) {
            const { el: node } = on.get(key);
            on.delete(key);
            node.classList.add('is-gone');
            setTimeout(() => node.remove(), still() ? 0 : 450);
        }
        stage.sync = list => {
            const keep = new Set(list.map(i => i.key));
            for (const key of [...on.keys()]) if (!keep.has(key)) drop(key);
            list.forEach(put);
        };
        stage.roll = (key, value, turn = 0) => {
            const e = on.get(key);
            if (!e || still()) return;
            e.el.classList.add('is-rolling');
            let n = 0;
            const t = setInterval(() => {
                if (++n < 8 && e.el.isConnected) { e.r = picture(e.el, `d-7${(n * 5 + value) % 6}`, e.set); return; }
                clearInterval(t);
                e.r = picture(e.el, e.item.piece, e.set);
                place(e, e.item.x, e.item.y);
                e.el.classList.remove('is-rolling');
            }, 65 + turn * 6);
        };
        stage.sweep = (prefix, x, y) => {
            for (const [key, e] of [...on]) if (key.startsWith(prefix)) { place(e, x, y); drop(key); }
        };

        /* The table fills the window down to the controls; a tall window gets the picture made for phones */
        async function fit() {
            const W = el.clientWidth, H = el.clientHeight;
            if (!W || !H) return;
            const view = W / H < 1.02 ? 'tall' : 'wide', wide = view === 'wide';
            V = VIEWS[view];
            // What must stay in sight: the seats, and the cloth down to the player's dice
            const k = wide ? Math.min(H / 825, W / 1330) : Math.min(H / 575, W / 390);
            box.style.width = `${V.w}px`;
            box.style.height = `${V.h}px`;
            box.style.transform = `translate(${(W - V.w * k) / 2}px,${wide ? Math.max(0, (H - 880 * k) / 2) : 52 * k}px) scale(${k})`;
            if (view === stage.view) return;
            stage.view = view;
            box.dataset.view = view;
            cloth.style.transform = over.style.transform = V.matrix;
            el.querySelectorAll('.gs-flame').forEach((f, i) => {
                const p = V.project(...V.flames[i], WAX[look.wealth][i] * (wide ? 1 : 0.73) + 1.2);
                f.style.cssText = `left:${p.x}px;top:${p.y}px`;
            });
            if (!tables[view]) tables[view] = paint(`table-${look.wealth}-${view}`, look);
            const canvas = await tables[view];
            if (stage.view !== view) return;
            canvas.style.cssText = `width:${V.w + 2 * V.bleed}px;margin-left:${-V.bleed}px`;
            $('.gs-table').replaceChildren(canvas, side(object));
            if (stage.onView) stage.onView();
        }
        function side(name) {
            const r = P.objects[name], p = V.project(V.object[0], V.object[1]), i = new Image();
            i.src = `${DIR}object-${name}.webp`;
            i.alt = '';
            i.className = 'gs-object';
            i.style.cssText = `width:${r[2]}px;height:${r[3]}px;transform-origin:${r[0]}px ${r[1]}px;transform:translate(${p.x - r[0]}px,${p.y - r[1]}px) scale(${p.u / r[4] * V.object[2]})`;
            return i;
        }
        const watch = new ResizeObserver(fit);
        await fit();
        watch.observe(el);
        stage.close = () => { watch.disconnect(); el.innerHTML = ''; };
        return stage;
    }

    ATH.stage = { look, paint, showDice, open };
})(typeof window !== 'undefined' ? window : globalThis);
