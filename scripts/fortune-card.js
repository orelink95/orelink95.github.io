/* =====================================================================
   THE SEER'S TABLE  —  Athenaeum.fortuneCard
   ---------------------------------------------------------------------
   The markup of a divination reading (styles/fortune-card.css), shared by
   poi.html (the reading takes the whole window) and the dashboard's previews.

     reading(view, opts)    the whole reading: the table on one side, the words on
                            the other (view = Athenaeum.divination.view())
     words(view, opts)      the words alone
     mark(root, view, opts) the table already on the page, brought up to date
     paint(root)            draws what is not drawn yet: cloths, carved stones, the night sky
     card(card, deck, opts) one tarot-sized card, face down or up, maybe reversed
     piece(p, set, opts)    one piece of a cast (a rune stone, a bone…)
     sign(omen)             a constellation, as an SVG

   What lies on the table: a cloth for stones and cards, a hide for bones, in the
   seer's colours (pictures and masks in images/divination/, coloured by
   scripts/core/recolour.js). A rune is cut in its stone here, from the piece's
   `glyph`; a bone is its `picture`. A card with no picture gets a plain face, a
   deck with no back the usual one. The sky is in scripts/night-sky.js.

   opts of reading, words and mark:
     chosen     the card or piece being read (its index)
     speak      the seer's interpretation instead
     allTurned  everything shown at once (previews)
     picture(src), mask(src)   attributes of an <img> or of a tinted glyph (the
                dashboard reads pictures through the linked folder)
   ===================================================================== */
(function (root) {
    const ATH = root.Athenaeum = root.Athenaeum || {};
    const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const json = o => esc(JSON.stringify(o));
    const lowFirst = t => t.charAt(0).toLowerCase() + t.slice(1);
    const D = () => ATH.divination;

    function roman(n) {
        if (typeof n !== 'number' || n < 0) return '';
        if (n === 0) return '0';
        const table = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
        let out = '';
        for (const [v, s] of table) while (n >= v) { out += s; n -= v; }
        return out;
    }
    const img = (src, opts, cls = '') => `<img ${opts.picture ? opts.picture(src) : `src="${esc(src)}"`} alt=""${cls ? ` class="${cls}"` : ''} loading="lazy" draggable="false">`;

    /* ---------- a card ---------- */
    /* opts: {faceDown, reversed, index, tag ('button' | 'div'), picture} */
    const cardLabel = (c, down, reversed) => (down ? 'A card, face down: turn it over' : `${c.name}${reversed ? ', reversed' : ''}`);
    function card(c, deck, opts = {}) {
        const tag = opts.tag || 'button', down = !!opts.faceDown;
        const face = c.image ? img(c.image, opts) : `<span class="fcard__plain">
                   <span class="fcard__num">${esc(roman(c.number))}</span>
                   <span class="fcard__name">${esc(c.name)}</span>
               </span>`;
        return `<${tag} ${tag === 'button' ? 'type="button"' : ''} class="fcard${down ? ' is-down' : ''}${opts.reversed ? ' fcard--rev' : ''}"
                ${opts.index != null ? `data-turn="${opts.index}"` : ''} aria-label="${esc(cardLabel(c, down, opts.reversed))}">
            <span class="fcard__inner">
                <span class="fcard__face"><span class="fcard__art">${face}</span></span>
                <span class="fcard__back" aria-hidden="true">${deck && deck.back ? img(deck.back, opts) : ''}</span>
            </span>
        </${tag}>`;
    }

    /* ---------- a piece ---------- */
    const INK = { stones: '#d3a24a', bones: '#4a3524' }, STONE = { stones: '#77675e', bones: '#d8c8a4' };
    /* opts: {faceDown, reversed, tag, index, shape, picture, cls, style, label} */
    function piece(p, set, opts = {}) {
        const tag = opts.tag || 'div', look = (set && set.look) || 'stones';
        const inside = p.picture ? img(p.picture, opts, 'fpiece__pic') : `<canvas class="fpiece__pic" width="340" height="380" data-stone="${json({
            shape: (opts.shape || 0) % 8,
            colour: (set && set.pieceColour) || STONE[look] || STONE.stones,
            ink: (set && set.glyphColour) || INK[look] || INK.stones,
            glow: !!(set && set.glyphGlow),
            reversed: !!opts.reversed,
            glyph: opts.faceDown ? '' : p.glyph || '',
            letter: opts.faceDown || p.glyph ? '' : (p.name || '?').replace(/^the /i, '').charAt(0),
        })}"></canvas>${!opts.faceDown && p.image ? `<span class="fpiece__mask" ${opts.mask ? opts.mask(p.image) : ''} style="background:${esc((set && set.glyphColour) || INK[look] || INK.stones)}${opts.mask ? '' : `;-webkit-mask-image:url('${esc(p.image)}');mask-image:url('${esc(p.image)}')`}"></span>` : ''}`;
        return `<${tag} ${tag === 'button' ? 'type="button"' : ''} class="fpiece${p.picture ? ' fpiece--thing' : ''}${opts.faceDown ? ' is-down' : ''}${opts.reversed ? ' fpiece--rev' : ''}${opts.cls ? ` ${opts.cls}` : ''}"
                ${opts.index != null ? `data-turn="${opts.index}"` : ''} ${opts.label ? `aria-label="${esc(opts.label)}"` : 'aria-hidden="true"'} style="${opts.style || ''}">
            <span class="fpiece__body">${inside}</span>
        </${tag}>`;
    }

    /* ---------- the table ---------- */
    // The board is a square of 9.7 units; the cloth's radius and the centre of its picture are measured in them
    const CLOTHS = { cloth: { size: 9.2, radius: 4.1, colour: '#392c58', ring: '#a97f42' }, hide: { size: 9.6, radius: 4, colour: '#96704c', ring: '#6e2216' } };
    const pct = n => `${+(n / 9.7 * 100).toFixed(2)}%`;
    const clothOf = v => (v.method === 'cast' && v.set && v.set.look === 'bones' ? 'hide' : 'cloth');
    function cloth(v, opts) {
        const kind = clothOf(v), c = CLOTHS[kind], own = v.cloth || {};
        const rings = v.method === 'cast' ? v.rings.length : 1;
        return `<canvas class="seer-cloth" width="1080" height="1080" style="width:${pct(c.size)}" aria-hidden="true" data-cloth="${json({
            kind, rings, colour: own.colour || c.colour, ring: own.ring || c.ring,
        })}"></canvas>${own.image ? img(own.image, opts, 'seer-cloth__image') : ''}`;
    }
    const spotOf = (v, s) => { const r = CLOTHS[clothOf(v)].radius; return [50 + s.x * r / 9.7 * 100, 50 + s.y * r / 9.7 * 100]; };
    const readable = s => s.up && s.ring >= 0;
    const turnedOf = (v, opts) => i => opts.allTurned || v.turned.has(i);
    const merk = v => (v.set && v.set.look === 'bones' ? 'reversed' : 'merkstave');

    function pieceLabel(v, s, done) {
        if (!s.up) return 'A piece, face down: silent';
        if (s.ring < 0) return `${s.card.name}, off the cloth: not read`;
        return `${s.card.name}${s.reversed ? `, ${merk(v)}` : ''}, ${s.position.name}${done ? '' : ': read it'}`;
    }
    function castTable(v, opts) {
        const thrown = opts.allTurned || v.thrown, turned = turnedOf(v, opts);
        const pieces = thrown ? v.slots.map((s, i) => {
            const [x, y] = spotOf(v, s), act = readable(s);
            return piece(s.card, v.set, {
                ...opts, tag: act && !opts.allTurned ? 'button' : 'div', index: act ? i : null, label: pieceLabel(v, s, turned(i)),
                faceDown: !s.up, reversed: s.reversed, shape: s.shape,
                cls: `seer-piece${s.ring < 0 ? ' is-off' : ''}${opts.throwing ? ' is-flying' : ''}`,
                style: `left:${x.toFixed(2)}%;top:${y.toFixed(2)}%;--rot:${s.rot}deg;--dx:${(50 - x).toFixed(1)};--dy:${(50 - y).toFixed(1)};--delay:${i * 60}ms`,
            });
        }).join('') : '';
        return `<div class="seer-board">
            ${cloth(v, opts)}
            <svg class="seer-thread" viewBox="0 0 100 100" aria-hidden="true"></svg>
            <span class="seer-dish" aria-hidden="true"></span>
            <span class="seer-purse${thrown ? '' : ' is-full'}" aria-hidden="true"></span>
            ${pieces}
        </div>`;
    }

    // The cards, each in its cell: a card's width across, and its height and its name down
    const ROW = 1.98;
    function cardTable(v, opts) {
        const turned = turnedOf(v, opts), at = D().grid(v.layout, v.slots);
        const xs = at.map(p => p[0]), ys = at.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys);
        const cols = Math.max(...xs) - x0 + 1, rows = Math.max(...ys) - y0 + 1, p = n => `${+(n * 100).toFixed(3)}%`;
        const slots = v.slots.map((s, i) => {
            const pos = s.position || {}, tilt = Math.max(-30, Math.min(30, pos.tilt || 0));
            return `<div class="seer-slot" style="left:${p((xs[i] - x0) / cols)};top:${p((ys[i] - y0) / rows)};width:${p(1 / cols)};--tilt:${tilt}deg;--delay:${i * 90}ms${pos.colour ? `;--pos:${esc(pos.colour)}` : ''}">
                <span class="seer-slot__name${/\s/.test(pos.name || '') ? ' seer-slot__name--long' : ''}">${esc(pos.name || '')}</span>
                ${card(s.card, v.deck, { ...opts, faceDown: !turned(i), reversed: s.reversed, index: i })}
            </div>`;
        }).join('');
        return `<div class="seer-board">${cloth(v, opts)}<span class="seer-dish" aria-hidden="true"></span></div>
            <div class="seer-spread${opts.throwing ? ' is-dealt' : ''}" style="--cols:${cols};--ratio:${(cols / (rows * ROW)).toFixed(3)}" data-cols="${Math.ceil(cols)}">${slots}</div>`;
    }

    /* ---------- a constellation ---------- */
    // Its path: each point is a star, each line joins two -> {stars: [[x, y]], lines: [[a, b]], w, h}, centred on 0 0
    function constellation(path) {
        const stars = [], lines = [];
        let last = null;
        for (const [, cmd, x, y] of String(path || '').matchAll(/([ML])\s*(-?[\d.]+)[\s,]+(-?[\d.]+)/g)) {
            let k = stars.findIndex(s => s[0] === +x && s[1] === +y);
            if (k < 0) k = stars.push([+x, +y]) - 1;
            if (cmd === 'L' && last != null) lines.push([last, k]);
            last = k;
        }
        if (!stars.length) return { stars, lines, w: 0, h: 0 };
        const xs = stars.map(s => s[0]), ys = stars.map(s => s[1]), mid = a => (Math.min(...a) + Math.max(...a)) / 2;
        const cx = mid(xs), cy = mid(ys);
        return { stars: stars.map(([x, y]) => [x - cx, y - cy]), lines, w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    }
    function sign(o) {
        const c = constellation(o.stars), f = n => n.toFixed(2);
        const lines = c.lines.map(([a, b], i) => {
            const [x1, y1] = c.stars[a], [x2, y2] = c.stars[b], d = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / d * 2, uy = (y2 - y1) / d * 2;
            return d > 5 ? `<path d="M${f(x1 + ux)} ${f(y1 + uy)}L${f(x2 - ux)} ${f(y2 - uy)}" pathLength="1" style="--i:${i}"/>` : '';
        }).join('');
        const stars = c.stars.map(([x, y], i) => `<circle class="seer-sign__halo" cx="${f(x)}" cy="${f(y)}" r="${i % 3 ? 2.6 : 3.6}"/><circle cx="${f(x)}" cy="${f(y)}" r="${i % 3 ? 0.75 : 1.05}"/>`).join('');
        return `<svg class="seer-sign" viewBox="-54 -34 108 68" aria-hidden="true">
            <defs><radialGradient id="seer-halo"><stop offset="0" stop-color="#fff1cf" stop-opacity=".75"/><stop offset=".35" stop-color="#ffdf9f" stop-opacity=".22"/><stop offset="1" stop-color="#ffdf9f" stop-opacity="0"/></radialGradient></defs>
            <g class="seer-sign__lines">${lines}</g><g class="seer-sign__stars">${stars}</g></svg>`;
    }
    // What is in the sign tonight, drawn over it (a cloud: night-sky.js)
    const CROSSED = {
        fallingStar: '<linearGradient id="seer-fall" gradientUnits="userSpaceOnUse" x1="44" y1="-38" x2="-3" y2="2"><stop offset="0" stop-color="#bcd6ff" stop-opacity="0"/><stop offset=".7" stop-color="#c8deff" stop-opacity=".55"/><stop offset="1" stop-color="#fff"/></linearGradient><path d="M44-38L-2.600 2.450L-3.400 1.550Z" fill="url(#seer-fall)"/><circle cx="-3" cy="2" r="4.500" fill="url(#seer-cold)"/><circle cx="-3" cy="2" r=".9" fill="#fff"/>',
        comet: '<linearGradient id="seer-tail" gradientUnits="userSpaceOnUse" x1="38" y1="-27" x2="10" y2="-6"><stop offset="0" stop-color="#bcd6ff" stop-opacity="0"/><stop offset="1" stop-color="#dbe9ff" stop-opacity=".75"/></linearGradient><path d="M9-5.400Q22-20 41-31Q30-16 11-4.400Z" fill="url(#seer-tail)" filter="url(#seer-soft)"/><path d="M9.400-5Q25-14 46-20Q28-8 10.500-3.800Z" fill="url(#seer-tail)" opacity=".5" filter="url(#seer-soft)"/><circle cx="10" cy="-5" r="6" fill="url(#seer-cold)"/><circle cx="10" cy="-5" r="1.500" fill="#fff"/>',
    };
    function skyTable(v, opts) {
        const o = v.omen, lit = opts.allTurned || v.turned.has(0);
        const crossed = CROSSED[v.crossing];
        return `<canvas class="seer-sky" aria-hidden="true" data-sky="${json({ around: v.around.map(s => [s.name, s.stars]), moons: v.moons.map(m => [m.colour, m.lit, m.waning]) })}"></canvas>
            <div class="seer-board">${lit ? `<div class="seer-up${opts.throwing ? ' is-rising' : ''}">
                ${o.stars ? `<span class="seer-up__name">${esc(o.name)}</span>${sign(o)}` : o.image ? img(o.image, opts, 'seer-up__image') : ''}
                ${crossed ? `<svg class="seer-crossing" viewBox="-54 -34 108 68" aria-hidden="true"><defs><filter id="seer-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1"/></filter><radialGradient id="seer-cold"><stop offset="0" stop-color="#e4efff" stop-opacity=".95"/><stop offset=".3" stop-color="#b9d3ff" stop-opacity=".35"/><stop offset="1" stop-color="#b9d3ff" stop-opacity="0"/></radialGradient></defs>${crossed}</svg>`
                    : v.crossing === 'cloud' ? '<canvas class="seer-crossing seer-crossing--cloud" width="700" height="420" data-cloud aria-hidden="true"></canvas>' : ''}
            </div>` : ''}</div>`;
    }

    const table = (v, opts) => (v.method === 'omen' ? skyTable : v.method === 'cast' ? castTable : cardTable)(v, opts);

    /* ---------- the words ---------- */
    const para = (text, cls) => (text ? `<p${cls ? ` class="${cls}"` : ''}>${esc(text)}</p>` : '');
    const button = (attr, text) => `<button type="button" class="seer-button" ${attr}>${text}</button>`;
    const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
    const count = n => COUNT[n] || String(n);
    const reversedWord = (v, s) => (s.reversed ? ` <small>${v.method === 'cast' ? merk(v) : 'reversed'}</small>` : '');

    /* The seer speaks: i = view.interpretation */
    function interpretation(i) {
        if (!i) return '';
        return `<div class="seer-speech">${para(i.opening, 'seer-aside')}${para(i.cards.join(' '))}${i.ties.map(t => para(t, 'seer-tie')).join('')}${para(i.patterns.join(' '))}${para(i.counsel, 'seer-counsel')}${para(i.closing, 'seer-aside')}</div>`;
    }

    function words(v, opts = {}) {
        const turned = turnedOf(v, opts), cast = v.method === 'cast';
        const fated = v.prophecy ? para('The threads were already drawn.', 'seer-where') : '';
        if (v.method === 'omen') {
            if (!turned(0)) return `${fated}<h2>Tonight’s sky</h2>${para(v.intro || v.practice.desc)}${button('data-turn="0"', 'Look up')}`;
            if (v.prophecy) return `${fated}<h2>What the seer sees</h2>${para(v.omen.text)}${para(v.omen.meaning, 'seer-tie')}${para(v.closing, 'seer-aside')}`;
            return `${v.omen.name ? `<p class="seer-where">Tonight’s sign</p><h2>${esc(v.omen.name)}</h2>` : `<h2>${esc(v.practice.name)}</h2>`}${interpretation(v.interpretation)}`;
        }
        if (cast && !opts.allTurned && !v.thrown) {
            return `<h2>${esc(v.practice.name)}</h2>${para(v.practice.desc)}
                <ul class="seer-list">${v.rings.map(r => `<li><span>${esc(r.name)}</span><i>${esc(r.desc || '')}</i></li>`).join('')}</ul>
                ${button('data-throw', v.set.look === 'bones' ? 'Throw the bones' : 'Cast the stones')}`;
        }
        // what there is to read, in the order of the spread, or from the centre outwards
        const all = v.slots.map((s, i) => ({ s, i })).filter(({ s }) => !cast || readable(s));
        if (cast) all.sort((a, b) => a.s.r - b.s.r);
        const done = all.filter(({ i }) => turned(i)), left = all.length - done.length;
        const thing = cast ? (v.set.look === 'bones' ? 'bone' : 'stone') : 'card';
        const list = (skip, label) => {
            const rest = done.filter(({ i }) => i !== skip);
            return rest.length ? `<ul class="seer-list"${label ? ` aria-label="${label}"` : ''}>${rest.map(({ s, i }) => `<li>${opts.allTurned ? `<span>${esc(s.card.name)}${reversedWord(v, s)}</span>`
                : `<button type="button" data-again="${i}">${esc(s.card.name)}${reversedWord(v, s)}</button>`}<i>${esc(s.position.name || '')}</i></li>`).join('')}</ul>` : '';
        };
        const s = opts.chosen != null && v.slots[opts.chosen];
        if (s && turned(opts.chosen)) {
            const more = left ? para(`${count(left)} ${thing}${left === 1 ? '' : 's'} still to ${cast ? 'read' : 'turn'}.`, 'seer-aside')
                : v.interpretation ? button('data-speak', 'Hear the seer') : para(v.closing);
            const where = [s.position.name, s.position.desc && lowFirst(s.position.desc)].filter(Boolean).join(', ');
            return `${para(where, 'seer-where')}<h2>${esc(s.card.name)}${reversedWord(v, s)}</h2>${para(s.reading)}
                ${v.prophecy ? '' : D().tiesOf(v, opts.chosen, turned).map(t => para(t.text, 'seer-tie')).join('')}
                ${left ? more + list(opts.chosen, 'Already read') : list(opts.chosen, 'Already read') + more}`;
        }
        if (!left && (opts.speak || opts.allTurned) && v.interpretation) {
            return `<h2>The seer speaks</h2>${interpretation(v.interpretation)}${list(null, 'Read again')}`;
        }
        if (opts.allTurned) {   // a prophecy, in the dashboard
            return `${fated}${para(v.intro)}${done.map(({ s }) => `<h3>${esc(s.card.name)}${reversedWord(v, s)}</h3>${para(s.position.name, 'seer-where')}${para(s.reading)}`).join('')}${para(v.closing, 'seer-aside')}`;
        }
        const title = cast ? v.practice.name : v.spread ? v.spread.name : v.practice.name;
        const down = cast ? v.slots.filter(x => !x.up && x.ring >= 0).length : 0, off = cast ? v.slots.filter(x => x.ring < 0).length : 0;
        const notes = [
            left && (cast ? `Touch the ${thing}s ${v.set.look === 'bones' ? '' : 'that show their face '}to read them.` : left === all.length ? 'Turn the cards over, one by one.' : `${count(left)} card${left === 1 ? '' : 's'} still to turn.`),
            down && `${count(down)} lie${down === 1 ? 's' : ''} face down and keep${down === 1 ? 's' : ''} silent.`,
            off && `${count(off)} rolled off the ${clothOf(v)}: ${off === 1 ? 'it is' : 'they are'} not for you.`,
        ].filter(Boolean).join(' ');
        return `${fated}<h2>${esc(title)}</h2>${para(v.intro || (cast ? '' : v.spread && v.spread.desc))}${para(notes, 'seer-note')}${list()}${!left ? (v.interpretation ? button('data-speak', 'Hear the seer') : para(v.closing)) : ''}`;
    }

    function reading(v, opts = {}) {
        return `<div class="seer seer--${esc(v.method)}"><div class="seer__in">
            <div class="seer-table">${table(v, opts)}</div>
            <div class="seer-words" aria-live="polite" tabindex="-1"><div class="seer-words__in">${words(v, opts)}</div></div>
        </div></div>`;
    }

    // The thread from the piece being read to what it touches or points at
    function thread(v, opts) {
        const turned = turnedOf(v, opts);
        return D().tiesOf(v, opts.chosen, turned).map(t => {
            const [p, q] = [t.from, t.to].map(i => spotOf(v, v.slots[i])), far = Math.hypot(q[0] - p[0], q[1] - p[1]);
            const k = Math.min(0.4, 4.5 / far), a = p.map((n, j) => n + (q[j] - n) * k), b = q.map((n, j) => n + (p[j] - n) * k);   // from edge to edge
            const mx = (a[0] + b[0]) / 2 + 1.5, my = (a[1] + b[1]) / 2 + 1.7;
            const d = `M${a.map(n => n.toFixed(1))}Q${mx.toFixed(1)},${my.toFixed(1)} ${b.map(n => n.toFixed(1))}`;
            return `<path class="seer-thread__shade" d="${d}"/><path d="${d}"/>`;
        }).join('');
    }
    function mark(el, v, opts = {}) {
        const turned = turnedOf(v, opts);
        el.querySelectorAll('.seer-table [data-turn]').forEach(b => {
            const i = Number(b.dataset.turn), s = v.slots[i], done = turned(i);
            if (!s) return;
            b.classList.toggle('is-chosen', opts.chosen === i);
            if (v.method === 'cards') {
                b.classList.toggle('is-down', !done);
                b.setAttribute('aria-label', cardLabel(s.card, !done, s.reversed));
            } else {
                b.classList.toggle('is-read', done);
                b.setAttribute('aria-label', pieceLabel(v, s, done));
            }
        });
        const t = el.querySelector('.seer-thread');
        if (t) t.innerHTML = opts.chosen != null ? thread(v, opts) : '';
    }

    /* ---------- what is drawn ---------- */
    const BASE = 'images/divination/';
    const once = {};
    async function paintCloth(canvas) {
        const { kind, rings, colour, ring } = JSON.parse(canvas.dataset.cloth), c = CLOTHS[kind];
        const key = [kind, rings === 3 ? '' : '-plain', colour, ring].join('|');
        once[key] = once[key] || ATH.recolour(`${BASE}${kind}${rings === 3 ? '' : '-plain'}`, [colour, '#000000', ring], 1080);
        const g = canvas.getContext('2d'), u = 1080 / c.size;
        g.drawImage(await once[key], 0, 0);
        if (rings === 3) return;
        // another number of rings: stitched (or painted) here, on the plain cloth
        for (let k = 1; k < rings; k++) {
            const r = c.radius * k / rings * u;
            const line = (w, dash, col, off, dr = 0) => {
                g.beginPath(); g.arc(540 + off, 540 + off, r + dr, 0, Math.PI * 2);
                g.setLineDash(dash); g.lineWidth = w; g.strokeStyle = col; g.stroke();
            };
            if (kind === 'hide') { line(7, [], ring, 0); continue; }
            line(7, [14, 4], 'rgba(0,0,0,.45)', 2); line(6, [14, 4], ring, 0); line(1.5, [10, 8], 'rgba(255,240,205,.45)', -1);
            for (const dr of [-11, 11]) { line(2.5, [12, 5], 'rgba(0,0,0,.4)', 1, dr); line(2, [12, 5], ring, 0, dr); }
        }
    }
    async function paintStone(canvas) {
        const s = JSON.parse(canvas.dataset.stone), g = canvas.getContext('2d');
        once[s.colour] = once[s.colour] || ATH.recolour(`${BASE}stones`, [s.colour, '#000000', '#000000']);
        const sheet = await once[s.colour], w = sheet.width / 8;
        g.clearRect(0, 0, 340, 380);
        g.drawImage(sheet, s.shape * w, 0, w, sheet.height, 0, 0, 340, 380);
        if (!s.glyph && !s.letter) return;
        // cut in the stone: the far edge catches the light, the near one is in shadow, the gilding lies at the bottom
        const shape = s.glyph ? new Path2D(s.glyph) : null;
        const cut = (dx, dy, width, colour) => {
            g.save();
            g.translate(170 + dx, 190 + dy); g.rotate(s.reversed ? Math.PI : 0); g.scale(8.6, 8.6);
            g.lineWidth = width; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = colour;
            if (shape) { g.translate(-5, -8); g.stroke(shape); } else { g.font = '400 17px "IM Fell English", serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s.letter, 0, 0.8); }
            g.restore();
        };
        cut(2.4, 2.8, 1.75, 'rgba(235,225,210,.34)');
        cut(-0.6, -0.9, 1.8, 'rgba(8,6,5,.9)');
        if (s.glow) { g.shadowColor = s.ink; g.shadowBlur = 26; cut(0.8, 1, 1.2, s.ink); }
        cut(0.8, 1, 1.15, s.ink);
        g.shadowBlur = 0;
        if (shape) cut(1.5, 1.8, 0.35, 'rgba(255,232,170,.6)');
    }
    const painters = { cloth: paintCloth, stone: paintStone, sky: c => ATH.nightSky.paint(c), cloud: c => ATH.nightSky.cloud(c) };
    async function paint(el) {
        await Promise.all(Object.entries(painters).flatMap(([k, f]) => [...el.querySelectorAll(`canvas[data-${k}]:not(.is-painted)`)]
            .map(c => Promise.resolve(f(c)).then(() => c.classList.add('is-painted')).catch(e => console.warn(e)))));
    }

    ATH.fortuneCard = { card, piece, sign, constellation, reading, words, mark, interpretation, paint, roman };
})(typeof window !== 'undefined' ? window : globalThis);
