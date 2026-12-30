/* =====================================================================
   LOOT CARD  —  the markup of an item card (styles: styles/loot-card.css)
   Used by the Artifact Vault (vault.html) and the dashboard's preview.

   Athenaeum.lootCard.front(item, options)  -> the card as seen in the vault
       options.tag       'button' (default) or 'div'
       options.faceDown  show the back (a new find)
       options.picture   src => attributes of the <img> (default: src="…")
       options.store     the store to read reagents from (default: Athenaeum.store)
   An item with a `potion` ({seed, recipe, studio}: made with the dashboard's
   “Brew a potion”) shows its bottle instead of a picture, drawn by
   scripts/alchemy-engine.js when the page loads that script.
   Athenaeum.lootCard.potionArt(item, store, options) -> the bottle's SVG, or ''
       options.uid       keeps the ids of two bottles of one item apart
       options.animate   gentle motion (the opened card)
   An item that is the card of a book or scroll of the Library (the tome's “Item card”)
   shows that book, drawn by scripts/book-covers.js when the page loads it:
   Athenaeum.lootCard.bookArt(item, store)  -> its empty place, or ''
   Athenaeum.lootCard.drawBooks(root, store, options) -> draws the books of the cards in root
       options.picture, url, keep   as in book-covers.js
       options.now                  paints those out of sight too (printing)
   Athenaeum.lootCard.sheet(item, store, options) -> the printed card, filled in
   Athenaeum.lootCard.rarityClass(rarity)   -> 'rarity--very-rare' etc.
   ===================================================================== */
(function (root) {
    const ATH = root.Athenaeum = root.Athenaeum || {};
    const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const rarityClass = r => 'rarity--' + String(r || 'none').toLowerCase().replace(/\s+/g, '-');
    const srcAttr = src => `src="${esc(src)}"`;

    function potionArt(item, store, options = {}) {
        const A = root.Alchemy;
        if (!A || !item || !item.potion) return '';
        try { return A.itemArt(item, store || ATH.store, options); }
        catch (e) { return ''; }   // a damaged recipe must not break the gallery
    }

    // (a book still in draft stays unseen)
    function bookArt(item, store) {
        const tome = ATH.bookCovers && item && (store || ATH.store).backrefs(item, 'tome', 'item').find(t => !t.draft);
        return tome ? `<span class="item-book" data-book="${esc(tome.id)}"></span>` : '';
    }

    async function drawBooks(root, store, { picture, url, keep, now } = {}) {
        const covers = ATH.bookCovers;
        const places = covers ? [...root.querySelectorAll('.item-book:empty')].map(el => [el, store.get(el.dataset.book)]).filter(([, tome]) => tome) : [];
        if (!places.length) return;
        await covers.prepare(places.map(([, tome]) => tome));
        for (const [el, tome] of places) {
            const scroll = tome.kind === 'Scroll';
            el.innerHTML = `<span class="item-book__body${scroll ? ' item-book__body--scroll' : ''}">${scroll ? '' : '<i class="item-book__back"></i><i class="item-book__pages"></i>'}${covers.html(tome, { picture })}</span>`;
            // As large as its place allows, whatever its proportions (known once a picture has loaded)
            const body = el.firstChild, cover = body.lastChild;
            const fit = () => {
                if (!cover.offsetHeight || !el.offsetHeight) return;
                body.style.setProperty('--w', `${Math.min(scroll ? 84 : 62, 86 * el.offsetHeight / el.offsetWidth * cover.offsetWidth / cover.offsetHeight).toFixed(1)}cqw`);
            };
            fit();
            cover.addEventListener('load', fit, true);
            if (!scroll) covers.board(tome, url).then(colour => { if (colour) body.style.setProperty('--board', colour); });
        }
        await covers.paint(root, { url, keep, now });
    }

    function front(item, options = {}) {
        const tag = options.tag || 'button';
        const picAttr = options.picture || srcAttr;
        const faceDown = !!options.faceDown;
        const bottle = potionArt(item, options.store, { uid: options.uid || 'front' });
        const picture = bottle || bookArt(item, options.store) || (item.image
            ? `<img ${picAttr(item.image)} alt="" class="loot-card__img" loading="lazy">`
            : `<span class="loot-card__placeholder material-symbols-outlined">diamond</span>`);
        const meta = item.type || item.rarity
            ? `<span class="loot-card__meta">${item.type ? `<span>${esc(item.type)}</span>` : ''}${item.type && item.rarity ? ' · ' : ''}${item.rarity ? `<span class="loot-card__rarity">${esc(item.rarity)}</span>` : ''}</span>`
            : '';
        const label = faceDown ? 'A new find, face down: turn it over' : item.name;
        return `
        <${tag}${tag === 'button' ? ' type="button"' : ''} class="loot-card ${rarityClass(item.rarity)}${faceDown ? ' is-face-down' : ''}" data-id="${esc(item.id)}" aria-label="${esc(label)}">
            <span class="loot-card__inner">
                <span class="loot-card__face loot-card__front">
                    <span class="loot-card__picture${bottle ? ` loot-card__picture--potion" data-backdrop="${esc(item.potion.backdrop || '')}` : ''}">${picture}</span>
                    <span class="loot-card__name">${esc(item.name)}</span>
                    ${meta}
                    ${item.summary ? `<span class="loot-card__summary">${esc(item.summary)}</span>` : ''}
                </span>
                <span class="loot-card__face loot-card__back">
                    <span class="loot-card__new">New find</span>
                </span>
            </span>
        </${tag}>`;
    }

    // A field of the printed card, on one line at its usual size. A longer text
    // shrinks a little, then takes two lines, so that all of it shows in the box.
    // Sizes are in cqw (see loot-card.css): `width` is the room inside the box,
    // `em` a generous average width of a letter.
    const TWO_LINES = 3.6;   // the largest size at which two lines fit the height of a box
    function field(name, text, { tag = 'p', width, size, em }) {
        const length = String(text ?? '').length * em;
        if (length * size > width) size = Math.max(width / length, Math.min(TWO_LINES, 1.45 * width / length));
        return `<${tag} class="item-sheet__value item-sheet__${name}" style="font-size: ${size.toFixed(2)}cqw">${esc(text)}</${tag}>`;
    }
    const NAME = { tag: 'h2', width: 71.5, size: 5.2, em: 0.63 };
    const HALF = { width: 32.4, size: 4.1, em: 0.52 };   // the four half-width boxes

    function sheet(item, store, options = {}) {
        const hero = item.attunedBy && store.get(item.attunedBy);
        const text = item.body ? store.md(item.body)
            : item.summary ? `<p>${esc(item.summary)}</p>`
            : '<p class="item-sheet__empty">No further notes in the archive.</p>';
        const linked = options.autolink === false ? text : store.autolink(text, { exclude: item.id });
        return `
        <article class="item-sheet ${rarityClass(item.rarity)}">
            ${field('name', item.name, NAME)}
            ${field('type', item.type, HALF)}
            ${field('rarity', item.rarity, HALF)}
            ${field('cost', item.cost, HALF)}
            ${field('weight', item.weight, HALF)}
            <span class="item-sheet__dot item-sheet__dot--required${item.attunement ? ' is-on' : ''}" title="${item.attunement ? 'Requires attunement' : 'No attunement needed'}"></span>
            <span class="item-sheet__dot item-sheet__dot--attuned${hero ? ' is-on' : ''}" title="${hero ? `Attuned to ${esc(hero.name)}` : 'Not attuned'}"></span>
            <div class="item-sheet__text custom-scrollbar">${linked}</div>
        </article>`;
    }

    ATH.lootCard = { front, sheet, rarityClass, potionArt, bookArt, drawBooks };
})(typeof window !== 'undefined' ? window : globalThis);
