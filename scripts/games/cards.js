/* =====================================================================
   THE PACK OF CARDS  —  Athenaeum.cards   (every card game of the table)
   ---------------------------------------------------------------------
   Fifty-two cards in four suits: Blades, Crowns, Coins and Skulls.
       cards.pack()             a full pack, shuffled: [{ suit, rank }]
       cards.html(card, hidden) the card as an item for stage.sync (`flat`)
       cards.nameOf(card)       'Lady of Coins'
   Styles: .gt-card in styles/games.css.
   ===================================================================== */
(function (root) {
    const ATH = root.Athenaeum = root.Athenaeum || {};

    // The drawings are 24 x 24, centred on 0, 0
    const SUITS = [
        { id: 'blades', name: 'Blades', ink: '#26262f', d: 'M0-11.5 2.3-8.4V3H-2.3V-8.4ZM-6.2 3.2H6.2V5.4H1.5V9.2H-1.5V5.4H-6.2ZM0 8.4A1.9 1.9 0 1 1 0 12.2 1.9 1.9 0 0 1 0 8.4Z' },
        { id: 'crowns', name: 'Crowns', ink: '#8a5a10', d: 'M-9.5 6-11-5-5.2-.2 0-9.5 5.2-.2 11-5 9.5 6ZM-9.4 7.6H9.4V10.4H-9.4ZM0-12.4A1.7 1.7 0 1 1 0-9 1.7 1.7 0 0 1 0-12.4Z' },
        { id: 'coins', name: 'Coins', ink: '#9a3f17', d: 'M0-10.5A10.5 10.5 0 1 0 0 10.5 10.5 10.5 0 0 0 0-10.5ZM0-8A8 8 0 1 1 0 8 8 8 0 0 1 0-8ZM0-6.4 1.7-1.7 6.4 0 1.7 1.7 0 6.4-1.7 1.7-6.4 0-1.7-1.7Z' },
        { id: 'skulls', name: 'Skulls', ink: '#7c1420', d: 'M0-11C-7-11-10-6.5-10-1.5-10 2-8.3 4.2-5.6 5.3V10.4H-2.2V7.4H-.9V10.4H.9V7.4H2.2V10.4H5.6V5.3C8.3 4.2 10 2 10-1.5 10-6.5 7-11 0-11ZM-4.3-3.6A2.7 2.9 0 1 1-4.3 2.2 2.7 2.9 0 0 1-4.3-3.6ZM4.3-3.6A2.7 2.9 0 1 1 4.3 2.2 2.7 2.9 0 0 1 4.3-3.6ZM0 1.7 1.5 4.7H-1.5Z' },
    ];
    const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

    // A full pack, shuffled: [{ suit, rank }]
    function createDeck() {
        const deck = [];
        for (const s of SUITS) {
            for (const r of RANKS) {
                deck.push({ suit: s, rank: r });
            }
        }
        // Fisher-Yates shuffle
        for (let i = deck.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [deck[i], deck[j]] = [deck[j], deck[i]];
        }
        return deck;
    }

    /* ---------- the cards, drawn 150 x 210 ---------- */
    const pip = (suit, x, y, k, flip) => `<path d="${suit.d}" fill="${suit.ink}" fill-rule="evenodd" transform="translate(${x} ${y}) scale(${k}${flip ? ` ${-k}` : ''})"/>`;
    // Where the pips of a number card go: three columns, as on any pack
    const L = 48, M = 75, R = 102, ROWS = { 2: [[M, 52], [M, 158]], 3: [[M, 52], [M, 105], [M, 158]], 4: [[L, 52], [R, 52], [L, 158], [R, 158]] };
    ROWS[5] = [...ROWS[4], [M, 105]];
    ROWS[6] = [...ROWS[4], [L, 105], [R, 105]];
    ROWS[7] = [...ROWS[6], [M, 78]];
    ROWS[8] = [...ROWS[7], [M, 132]];
    ROWS[9] = [L, R].flatMap(x => [45, 85, 125, 165].map(y => [x, y])).concat([[M, 105]]);
    ROWS[10] = [L, R].flatMap(x => [45, 85, 125, 165].map(y => [x, y])).concat([[M, 65], [M, 145]]);
    // The badge of a court card: the Knave's helm, the Lady's rose, the Lord's crown
    const COURT = {
        J: '<path d="M-25 22C-28 3-27-20-17-30-10-37 10-37 17-30 27-20 28 3 25 22L15 29 12 10 4.5 6 5 33 0 38-5 33-4.5 6-12 10-15 29ZM-21-4Q-12-10-4-2-12 4-21-1ZM21-4Q12-10 4-2 12 4 21-1ZM-2-37C-4-52 15-54 29-46 39-40 42-25 39-11 36-24 29-33 19-35 11-37 4-36-2-37Z"/>',
        Q: `${[0, 72, 144, 216, 288].map(a => `<path transform="rotate(${a})" d="M0-7C-23-12-24-37-8-39-4-40-2-37 0-35 2-37 4-40 8-39 24-37 23-12 0-7ZM-1-15V-27H1V-15Z"/><path transform="rotate(${a + 36})" d="M0-22C-5-31-4-39 0-48 4-39 5-31 0-22Z"/>`).join('')}<circle r="8" fill="var(--card)"/><circle r="5.5"/>`,
        K: '<path d="M-33 22-40-19-19 0 0-34 19 0 40-19 33 22ZM-33 28H33V37H-33ZM-27 13H27V16H-27ZM0-46A5.5 5.5 0 1 1 0-35 5.5 5.5 0 0 1 0-46ZM-41-31A4.5 4.5 0 1 1-41-22 4.5 4.5 0 0 1-41-31ZM41-31A4.5 4.5 0 1 1 41-22 4.5 4.5 0 0 1 41-31Z"/>',
    };
    const TITLES = { J: 'Knave', Q: 'Lady', K: 'Lord', A: 'Ace' };
    const ring = (n, r, draw) => Array.from({ length: n }, (_, i) => `<g transform="rotate(${i * 360 / n}) translate(0 ${-r})">${draw}</g>`).join('');
    function faceOf({ rank, suit }) {
        const corner = `<text x="15" y="28" text-anchor="middle"${rank === 'Q' ? ' class="gt-card__q"' : ''}>${rank}</text>${pip(suit, 15, 42, 0.62)}`;
        const middle = rank === 'A'
            ? `<g transform="translate(75 105)" fill="${suit.ink}">${ring(24, 42, '<path d="M0-5 1.8 0 0 5-1.8 0Z"/>')}<circle r="35" fill="none" stroke="${suit.ink}" stroke-width="1.2"/><circle r="49" fill="none" stroke="${suit.ink}" stroke-width="2"/></g>${pip(suit, 75, 105, 2.2)}`
            : COURT[rank]
                ? `<rect x="31" y="22" width="88" height="166" rx="3" fill="${suit.ink}" opacity=".09"/><rect x="31" y="22" width="88" height="166" rx="3" fill="none" stroke="${suit.ink}" stroke-width="1.6"/><rect x="35" y="26" width="80" height="158" rx="2" fill="none" stroke="${suit.ink}" stroke-width=".7"/>
                   <g transform="translate(75 88) scale(.84)" fill="${suit.ink}" fill-rule="evenodd">${COURT[rank]}</g>${pip(suit, 75, 152, 1)}<path d="M41 152H58M92 152H109" stroke="${suit.ink}" stroke-width="1.2"/><text x="75" y="179" text-anchor="middle" class="gt-card__title">${TITLES[rank]}</text>${pip(suit, 43, 37, 0.45)}${pip(suit, 107, 37, 0.45)}`
                : ROWS[rank].map(([x, y]) => pip(suit, x, y, 1.02, y > 120)).join('');
        return `<svg viewBox="0 0 150 210" fill="${suit.ink}" aria-hidden="true">${middle}${corner}<g transform="rotate(180 75 105)">${corner}</g></svg>`;
    }
    const BACK = `<svg viewBox="0 0 150 210" aria-hidden="true"><defs><pattern id="gt-back" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 9H18M9 0V18" stroke="currentColor" stroke-width="1"/><circle cx="9" cy="9" r="2.6" fill="currentColor"/></pattern></defs>
        <rect x="9" y="9" width="132" height="192" rx="5" fill="url(#gt-back)" stroke="currentColor" stroke-width="2.5"/><rect x="14" y="14" width="122" height="182" rx="3" fill="none" stroke="currentColor" stroke-width=".8"/>
        <g transform="translate(75 105)" fill="currentColor"><circle r="35" fill="var(--cloth)" stroke="currentColor" stroke-width="2"/><circle r="30" fill="none" stroke="currentColor" stroke-width=".8"/><g transform="scale(1.5) rotate(38)"><path d="${SUITS[0].d}"/></g><g transform="scale(1.5) rotate(-38)"><path d="${SUITS[0].d}"/></g></g></svg>`;
    const nameOf = card => `${TITLES[card.rank] || card.rank} of ${card.suit.name}`;
    const cardHtml = (card, hidden) => `<div class="gt-card${hidden ? ' is-hidden' : ''}" role="img" aria-label="${hidden ? 'Hidden card' : nameOf(card)}"><div class="gt-card__face">${hidden ? '' : faceOf(card)}</div><div class="gt-card__back">${BACK}</div></div>`;

    ATH.cards = { pack: createDeck, html: cardHtml, nameOf };
})(typeof window !== 'undefined' ? window : globalThis);
