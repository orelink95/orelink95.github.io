/* =====================================================================
   MENU CARD  —  Athenaeum.menuCard
   ---------------------------------------------------------------------
   A tavern's bill of fare on its slate, parchment, carved board, leather-
   bound menu or gilt card (images/menus/, styles/menu-card.css).
     look(store, poi)   the card of a tavern: poi.tavern.card, and for what
                        is left empty the usual of its material. The material
                        itself follows the tavern's tier.
     mount(el, look, { cats, keepers, folio, width })   draws it in el
                        (width: of the picture in px, for a small preview)
   ===================================================================== */
(function (root) {
    const ATH = root.Athenaeum = root.Athenaeum || {};
    const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const COLOURS = ['sheet', 'frame', 'trim', 'ink', 'accent'];
    function look(store, poi) {
        const card = (poi.tavern && poi.tavern.card) || {};
        const all = store.enumOptions('menuMaterial');
        const tier = ATH.tavern.tierOf(store, poi.tavern || {}).id;
        const usual = all.find(m => m.id === card.material) || all.find(m => m.tiers.includes(tier)) || all[0];
        const own = Object.fromEntries(Object.entries(card).filter(([k, v]) => v && (!COLOURS.includes(k) || /^#[0-9a-f]{6}$/i.test(v))));
        return { ...usual, ...own, material: usual.id };
    }

    /* The pictures are 10 units wide and 20 high. Between the head and the foot the same pattern comes back every
       `step` units (a plank, a turn of the vine), so a card of any height is cut and joined where the pattern agrees. */
    const STEP = { slate: 0.5, parchment: 2, wood: 2.5, book: 0.5, gilt: 0.5 };
    const HEIGHT = 20, END = 2.5, FADE = 1, LOOP = 10;
    function cut(picture, height, step) {
        const u = picture.width / 10;
        const total = HEIGHT + step * Math.max(Math.ceil((2 * END + FADE - HEIGHT) / step), Math.round((height - HEIGHT) / step));
        const canvas = Object.assign(document.createElement('canvas'), { width: picture.width, height: Math.round(total * u) });
        const c = canvas.getContext('2d');
        // rows `from` to `to` of the picture, laid at `at`, fading in over the first unit
        const lay = (from, to, at, fade) => {
            const piece = Object.assign(document.createElement('canvas'), { width: picture.width, height: Math.ceil((to - from) * u) }), p = piece.getContext('2d');
            p.drawImage(picture, 0, -Math.round(from * u));
            if (fade) {
                const g = p.createLinearGradient(0, 0, 0, FADE * u);
                g.addColorStop(0, 'transparent'); g.addColorStop(1, '#000');
                p.globalCompositeOperation = 'destination-in';
                p.fillStyle = g;
                p.fillRect(0, 0, piece.width, piece.height);
            }
            c.drawImage(piece, 0, Math.round(at * u));
        };
        const body = total - END, whole = HEIGHT - END;
        lay(0, Math.min(whole, body), 0);
        for (let at = whole - FADE; at + FADE < body; at += LOOP) lay(whole - FADE - LOOP, Math.min(whole, whole - LOOP - FADE + body - at), at, true);
        lay(whole - FADE, HEIGHT, body - FADE, true);
        return canvas;
    }

    // Roughens the chalk of a slate
    const CHALK = `<svg width="0" height="0" aria-hidden="true" style="position:absolute"><filter id="mc-chalk" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" result="grain"/>
        <feDisplacementMap in="SourceGraphic" in2="grain" scale="1.4" result="rough"/>
        <feColorMatrix in="grain" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -5 3.6"/>
        <feComposite in="rough" operator="in"/></filter></svg>`;

    const item = i => `
        <li>
            <p class="mc__line"><span>${esc(i.name)}</span><i aria-hidden="true"></i><b>${esc(i.priceLabel)}</b></p>
            ${i.desc ? `<p class="mc__desc">${esc(i.desc)}</p>` : ''}
        </li>`;

    // The last pictures painted: a card redrawn in the same colours (the dashboard) does not wait for them
    const painted = new Map();
    function paint(look, width) {
        const colours = [look.sheet, look.frame, look.trim], key = [look.material, ...colours, width].join();
        if (!painted.has(key)) {
            if (painted.size > 3) painted.delete(painted.keys().next().value);
            painted.set(key, ATH.recolour(`images/menus/${look.material}`, colours, width));
        }
        return painted.get(key);
    }

    function mount(el, look, { cats, keepers = '', folio = '', width }) {
        el.innerHTML = `
            <div class="mc mc--${look.material} mc-font--${look.lettering}" style="--mc-ink:${look.ink};--mc-accent:${look.accent}">
                ${look.material === 'slate' ? CHALK : ''}
                <div class="mc__back" aria-hidden="true"></div>
                <div class="mc__text">
                    <h3 class="mc__title">${esc(look.title)}</h3>
                    ${look.line ? `<p class="mc__sub">${esc(look.line)}</p>` : ''}
                    <div class="mc__cats">${cats.map(cat => `
                        <section>
                            <h4>${esc(cat.label)}</h4>
                            <ul>${cat.items.map(item).join('')}</ul>
                        </section>`).join('')}</div>
                    ${keepers || folio ? `<p class="mc__foot">${[keepers, esc(folio)].filter(Boolean).join('<br>')}</p>` : ''}
                </div>
            </div>`;
        const card = el.firstElementChild, back = card.querySelector('.mc__back');
        let picture = null, shape = '';
        const draw = () => {
            if (!picture || !card.offsetWidth) return;
            const ratio = card.offsetHeight / card.offsetWidth * 10;      // in units of the picture
            if (shape === ratio.toFixed(1)) return;
            shape = ratio.toFixed(1);
            back.replaceChildren(cut(picture, ratio, STEP[look.material]));
        };
        paint(look, width)
            .then(p => { picture = p; draw(); new ResizeObserver(draw).observe(card); })
            .catch(() => card.classList.add('is-plain'));
    }

    ATH.menuCard = { look, mount };
})(window);
