/* =====================================================================
   GAMING TABLE  —  Athenaeum.games, Athenaeum.dice
   ---------------------------------------------------------------------
   The Games tab of a tavern or a gambling den (poi.html): the games listed in
   poi.gaming.games (enum tavernGame in data/schema.js), played in the
   browser against bots. No server: the win tally, the purse and the ledger
   are kept per browser (localStorage).

   A game is a file in scripts/games/ that calls
       Athenaeum.games.register({
           id: 'liars-dice',            // = its id in the tavernGame enum
           blurb: 'One line for the picker',
           rules: '<p>…</p>',           // shown under "How to play"
           opponents: 3,                // bots it needs
           dice: true,                  // it is played with the table's dice (poi.gaming.dice)
           mount(ctx) {}                // starts the game; returns { render(), act(data), destroy() }
       });
   The table fills the window (sit(), below): the regulars' seats round it, the cloth drawn by
   scripts/games/stage.js, and one line of text with the controls at the foot of the screen.
   ctx = { opponents: [seat…], stage, seats(list), say(text), controls(html), pot(x, y), onEnd(result, info),
           bank, coin, esc }
       stage       what lies on the table: stage.sync([…]), stage.roll(key, value)… (stage.js)
       seats       [{ note, on, out }] in the order of ctx.opponents: the line under each name, whose turn
                   it is, who has left the hand
       pot(x, y)   the coins of the pot as items for stage.sync, heaped round x, y
       render()    draws everything again from the game's state (also called when the window changes shape)
       act(data)   a button of the controls or of the table was pressed: its data-* attributes
   seat = { name, avatar, emblem, npc, purse }   result = 'win' | 'loss' | 'draw'
   info = { share, winners }
       share    on a draw, how many players (you included) split the pot
       winners  indexes (in ctx.opponents) of the regulars who take or share the pot;
                [] on a loss = nobody takes it, and it stays on the table for the next hand
   ctx.opponents is live: a regular who is cleaned out leaves between hands and someone
   else takes the stool, so a game re-reads it at the start of every hand.

   STAKES. Before a game starts the player names their stakes (enum gameStakes) or
   plays for fun. The blind is the stakes' base blind x the table's tier (gaming.tier, else the tavern's); every seat
   puts one blind in the pot per hand. The purse (settings.startingPurse) lives in the
   player's browser, the regulars get a purse of their own for the sitting.
   How a game bets is declared when it registers:
       bet: false              no coin at this game
       bet: { raises: 1 }      how many times a hand the player may raise (default 0)
   and it takes part by calling, on ctx.bank (the same interface whether coin is at
   stake or not: with nothing at stake every call is a harmless no-op):
       bank.ante()             at the start of EVERY hand -> false if the purse can't cover the blind
       bank.canRaise()         / bank.raiseWhy()  may the player raise now, and if not, why
       bank.botCan(i)          can regular i afford to match a raise
       bank.raise([i…])        one more blind from the player, matched by the regulars listed
                               (the game decides who calls and who folds); returns the blind paid, 0 = refused
       ctx.onEnd(result, info) settles the pot, once per hand (a second call is ignored)
   The house can keep a cut of every pot (gaming.houseCut), hide the lowest stakes
   (gaming.minStake) and lock its highest table behind wins (gaming.highTableWins).
   A broke player borrows from the house (settings.loanInterest); half of every win
   repays the loan. Odd coins of a split pot stay on the table for the next hand.

   Opponents are the NPCs whose home is the place, then generic regulars.
   Styles: styles/games.css.
   ===================================================================== */
(function (root) {
    const ATH = root.Athenaeum = root.Athenaeum || {};
    const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const GAMES = new Map();
    const TALLY_KEY = 'athenaeum.games';

    /* ---------- dice ---------- */
    const PIPS = { 1: [[0, 0]], 2: [[1, -1], [-1, 1]], 3: [[1, -1], [0, 0], [-1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
    const WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six'];
    const roll = () => 1 + Math.floor(Math.random() * 6);
    // The face of a die, flat (bids and controls; the dice on the table are rendered: stage.js)
    const faceHtml = v => `<svg class="gt-face" viewBox="-12 -12 24 24" role="img" aria-label="${WORDS[v]}"><rect x="-11" y="-11" width="22" height="22" rx="4.5"/>${PIPS[v].map(([x, y]) => `<circle cx="${x * 5.4}" cy="${y * 5.4}" r="2.25"/>`).join('')}</svg>`;
    ATH.dice = { roll, face: faceHtml, WORDS };

    /* ---------- registry ---------- */
    const games = {
        register(game) { GAMES.set(game.id, game); },
        get: id => GAMES.get(id),
    };

    /* ---------- opponents ---------- */
    // Each regular's emblem is on their medallion (images/games/pieces.webp)
    const REGULARS = { 'Old Brannoc': 'oak', 'Mags the Fishwife': 'fish', 'Tobin Quickfingers': 'key', 'Sister Ilse': 'star', 'Gerrit One-Ear': 'daggers', 'Wenna': 'rose', 'Corporal Dask': 'helm', 'Pell the Tinker': 'kettle', 'Yorra Saltbeard': 'anchor', 'Fenwick': 'acorn' };
    function shuffle(list) {
        const a = [...list];
        for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]]; }
        return a;
    }
    function pickOpponents(store, poi, n) {
        const npcs = shuffle(store.backrefs(poi, 'npc', 'home')).map(npc => ({ name: npc.name, avatar: npc.avatar || npc.portrait || '', emblem: 'star', npc }));
        const others = shuffle(Object.keys(REGULARS)).map(name => ({ name, avatar: '', emblem: REGULARS[name] }));
        return [...npcs, ...others].slice(0, n);
    }

    /* ---------- the purse and the ledger (this browser) ---------- */
    const PURSE_KEY = 'athenaeum.purse', LEDGER_KEY = 'athenaeum.ledger';
    let purseMemory = null, ledgerMemory = null; // kept for this visit when localStorage is blocked
    function readPurse(start) {
        let p = null;
        try { p = JSON.parse(localStorage.getItem(PURSE_KEY) || 'null'); } catch (e) { /* ignore */ }
        if (!p || typeof p !== 'object') p = purseMemory;
        // No purse yet, or the DM changed the starting purse in Settings: a fresh one for everyone
        if (!p || !Number.isFinite(p.cp) || p.start !== start) p = { cp: start, start };
        return {
            cp: p.cp, start,
            debt: Number.isFinite(p.debt) && p.debt > 0 ? p.debt : 0,     // owed to the house (loan)
            hand: p.hand && Number.isFinite(p.hand.staked) ? p.hand : null, // a hand in progress: what you have in the pot
        };
    }
    function writePurse(p) {
        purseMemory = { ...p };
        try { localStorage.setItem(PURSE_KEY, JSON.stringify(p)); } catch (e) { /* private mode */ }
    }
    // The ledger: staked hands only. { games: {id: row}, taverns: {id: row}, peak }  row = { hands, wins, net, best }
    function readLedger() {
        let l = null;
        try { l = JSON.parse(localStorage.getItem(LEDGER_KEY) || 'null'); } catch (e) { /* ignore */ }
        if (!l || typeof l !== 'object') l = ledgerMemory;
        l = l && typeof l === 'object' ? l : {};
        return { games: l.games || {}, taverns: l.taverns || {}, peak: Number.isFinite(l.peak) ? l.peak : 0 };
    }
    function writeLedger(l) {
        ledgerMemory = l;
        try { localStorage.setItem(LEDGER_KEY, JSON.stringify(l)); } catch (e) { /* private mode */ }
    }
    const ledgerRow = row => ({ hands: 0, wins: 0, net: 0, best: 0, ...(row || {}) });
    function logHand({ game, tavern, result, net, pot, purse }) {
        const l = readLedger();
        for (const [bucket, id] of [['games', game], ['taverns', tavern]]) {
            if (!id) continue;
            const row = ledgerRow(l[bucket][id]);
            row.hands++; row.net += net;
            if (result === 'win') { row.wins++; row.best = Math.max(row.best, pot || 0); }
            l[bucket][id] = row;
        }
        if (Number.isFinite(purse)) l.peak = Math.max(l.peak, purse);
        writeLedger(l);
    }

    /* ---------- the bank: purse, pot, stakes ---------- */
    /* One bank per sitting. Everything it needs is passed in, so it can be tested on its own:
         betting     false = a table where no coin changes hands (every call is a no-op)
         start       the starting purse (cp)          options   [{ id, label, blind }]
         opponents   the regulars' seats (live array)  replace   i -> a new seat for stool i
         cut         % of every pot the house keeps    interest  % on a house loan (0 = a free fresh purse)
         maxRaises   raises the player may make a hand highWins  wins in this house to unlock its highest stakes
         tavern, game, gameName  for the ledger       coin      cp -> text
         notify(kind)  redraws the purse bar: 'ante' | 'raise' | 'settle' | 'stakes' | 'purse' */
    function makeBank(cfg = {}) {
        const {
            betting = true, start = 0, opponents = [], replace = null, cut = 0, interest = 0, maxRaises = 0,
            highWins = 0, tavern = '', game = '', gameName = '', coin = n => `${n} cp`, notify = () => { },
        } = cfg;
        const options = betting ? (cfg.options || []) : null;
        let purse = betting ? readPurse(start) : { cp: 0, start: 0, debt: 0, hand: null };
        let stake = null;                        // the stakes chosen; null = playing for fun
        let pot = 0, staked = 0, raises = 0, live = false, anted = false;
        let carry = 0;                           // coin left on the table by the last hand
        let last = null;                         // how the last settled hand went for you
        let events = [];                         // news for the purse bar (a regular leaves, a hand was abandoned…)
        const save = kind => { if (betting) writePurse(purse); notify(kind); };
        const top = () => options.reduce((a, o) => (o.blind > a.blind ? o : a), options[0]);
        const winsHere = () => ledgerRow(readLedger().taverns[tavern]).wins;
        const lockedFor = o => (highWins > 0 && options.length > 1 && o === top()) ? Math.max(0, highWins - winsHere()) : 0;
        const cheapest = () => Math.min(...options.filter(o => !lockedFor(o)).map(o => o.blind));
        const botPurse = () => stake.blind * (8 + Math.floor(Math.random() * 13));

        // A hand left in the pot by a reload or a closed tab: the stake is gone, and we say so
        if (betting && purse.hand) {
            const h = purse.hand;
            logHand({ game: h.game, tavern: h.tavern, result: 'loss', net: -h.staked, pot: 0 });
            events.push(`You walked away from a hand${h.gameName ? ` of ${h.gameName}` : ''}: your ${coin(h.staked)} stayed in the pot.`);
            purse.hand = null;
            writePurse(purse);
        }

        return {
            options, start, interest, cut, maxRaises,
            get seats() { return opponents.length + 1; },
            get enabled() { return !!stake; },
            get stake() { return stake; },
            get blind() { return stake ? stake.blind : 0; },
            get balance() { return purse.cp; },
            get debt() { return purse.debt; },
            get pot() { return pot; },
            get carry() { return carry; },
            get staked() { return staked; },
            get live() { return live; },
            get anted() { return anted; },
            get raises() { return raises; },
            get last() { return last; },
            get broke() { return betting && purse.cp < cheapest(); },
            get canRefill() { return betting && !live && purse.cp < cheapest() && start >= cheapest(); },
            get owed() { return Math.ceil(start * (100 + interest) / 100); },   // what a loan costs
            canAfford: cp => !betting || purse.cp >= cp,
            takeEvents() { const e = events; events = []; return e; },
            // Why these stakes can't be picked right now ('' = they can)
            whyNot(o) {
                if (!betting || !o) return '';
                if (live) return 'Stakes are fixed until this hand is settled.';
                const need = lockedFor(o);
                if (need) return `Win ${need} more staked hand${need === 1 ? '' : 's'} in this house to sit at the ${o.label.toLowerCase()} table.`;
                if (o.blind > purse.cp) return `Your purse can’t cover the ${coin(o.blind)} blind.`;
                return '';
            },
            // 'friendly' = for fun. Stakes can only change between hands, and only to ones the purse covers.
            choose(id) {
                if (!betting || live) return false;
                const next = id === 'friendly' ? null : options.find(o => o.id === id);
                if (id !== 'friendly' && (!next || this.whyNot(next))) return false;
                if (next === stake) return true;
                stake = next;
                // The regulars bring a purse that suits the stakes
                opponents.forEach(s => { s.purse = stake ? botPurse() : null; });
                notify('stakes');
                return true;
            },
            // Broke: borrow a starting purse from the house (repaid with interest out of your wins), or a free one
            refill() {
                if (!this.canRefill) return false;
                if (interest > 0) { purse.cp += start; purse.debt += this.owed; }
                else purse = { cp: start, start, debt: 0, hand: null };
                last = null;
                save('purse');
                return true;
            },
            // Every seat puts the blind in the pot. false = you can't cover it (nothing is taken).
            ante() {
                if (live) return true;           // already in this hand: never charged twice
                if (stake && purse.cp < stake.blind) return false;
                anted = true; live = true; raises = 0; last = null;
                if (!stake) { pot = 0; staked = 0; notify('ante'); return true; }
                // A regular who can't cover the blind leaves; someone else takes the stool
                opponents.forEach((s, i) => {
                    if (s.purse >= stake.blind) return;
                    const next = replace ? replace(i) : null;
                    if (next) {
                        events.push(`${s.name} is cleaned out and leaves the table. ${next.name} pulls up a stool.`);
                        opponents[i] = next;
                    }
                    opponents[i].purse = botPurse();
                });
                purse.cp -= stake.blind;
                opponents.forEach(s => { s.purse -= stake.blind; });
                staked = stake.blind;
                pot = stake.blind * this.seats + carry;
                carry = 0;
                purse.hand = { staked, tavern, game, gameName };
                save('ante');
                return true;
            },
            // A mid-hand raise: one more blind from your purse, matched by the regulars who call
            canRaise() { return !!stake && live && raises < maxRaises && purse.cp >= stake.blind; },
            raiseWhy() {
                if (!stake || !live) return '';
                if (raises >= maxRaises) return maxRaises ? 'You have already raised this hand.' : '';
                return purse.cp < stake.blind ? 'Not enough coin in your purse.' : '';
            },
            botCan: i => !!stake && !!opponents[i] && opponents[i].purse >= stake.blind,
            // `callers` = indexes of the regulars who match it (default: all who can). Returns the blind paid, 0 = refused.
            raise(callers) {
                if (!this.canRaise()) return 0;
                const who = (callers || opponents.map((_, i) => i)).filter(i => this.botCan(i));
                purse.cp -= stake.blind; staked += stake.blind;
                who.forEach(i => { opponents[i].purse -= stake.blind; });
                pot += stake.blind * (1 + who.length);
                raises++;
                purse.hand = { staked, tavern, game, gameName };
                save('raise');
                return stake.blind;
            },
            /* Settles the hand, once. win = the pot, draw = your share, loss = nothing.
               info.winners = the regulars who take or share it ([] on a loss: nobody does, it stays on the table).
               The house takes its cut of any pot that is paid out; odd coins stay on the table. */
            settle(result, info = {}) {
                if (!live) return 0;
                live = false;
                if (!stake) { pot = 0; staked = 0; notify('settle'); return 0; }
                const winners = Array.isArray(info.winners) ? info.winners.filter(i => opponents[i]) : null;
                let won = 0, taken = 0, left = 0;
                if (result === 'loss' && winners && !winners.length) left = pot;
                else {
                    taken = Math.floor(pot * cut / 100);
                    const net = pot - taken;
                    const heads = result === 'win' ? 1 : result === 'draw' ? Math.max(1, info.share || (winners ? winners.length + 1 : 1)) : (winners ? winners.length : 1);
                    const part = Math.floor(net / heads);
                    left = net - part * heads;
                    if (result !== 'loss') won = part;
                    if (result !== 'win' && winners) winners.forEach(i => { opponents[i].purse += part; });
                }
                // Half of what you made on the hand goes to the house while you owe it
                const gain = won - staked;
                const repaid = gain > 0 && purse.debt > 0 ? Math.min(purse.debt, Math.ceil(gain / 2)) : 0;
                purse.cp += won - repaid;
                purse.debt -= repaid;
                purse.hand = null;
                last = { result, staked, pot, cut: taken, won, repaid, left, net: gain, unclaimed: left === pot && pot > 0 };
                logHand({ game, tavern, result, net: gain, pot, purse: purse.cp });
                carry = left; pot = 0; staked = 0;
                save('settle');
                return won;
            },
            // Leaving the table mid-hand: what you put in stays in the pot
            abandon() {
                if (!live) return;
                live = false;
                if (stake) {
                    logHand({ game, tavern, result: 'loss', net: -staked, pot: 0 });
                    purse.hand = null;
                }
                pot = 0; staked = 0;
                save('settle');
            },
        };
    }
    // A table where no coin changes hands: the same interface, nothing is ever charged
    const NO_BANK = makeBank({ betting: false });

    /* ---------- win tally (this browser) ---------- */
    function tally(gameId, result) {
        let all = {};
        try { all = JSON.parse(localStorage.getItem(TALLY_KEY) || '{}'); } catch (e) { /* ignore */ }
        const t = all[gameId] || { win: 0, loss: 0, draw: 0 };
        if (result) {
            t[result] = (t[result] || 0) + 1;
            all[gameId] = t;
            try { localStorage.setItem(TALLY_KEY, JSON.stringify(all)); } catch (e) { /* private mode */ }
        }
        return t;
    }

    /* ---------- the Games tab ---------- */
    // "A", "A and B", "A, B and C"
    const andList = list => list.length < 3 ? list.join(' and ') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
    const signed = (cp, coin) => `${cp > 0 ? '+' : cp < 0 ? '−' : ''}${coin(Math.abs(cp))}`;

    // How this player has done at a game: "3 won, 1 lost (+4 sp)", '' before the first hand
    function recordOf(id) {
        const t = tally(id), net = ledgerRow(readLedger().games[id]).net;
        return t.win + t.loss + t.draw ? `${t.win} won, ${t.loss} lost${t.draw ? `, ${t.draw} drawn` : ''}${net ? ` (${signed(net, ATH.tavern.formatCoin)})` : ''}` : '';
    }
    const labelsOf = store => Object.fromEntries(store.enumOptions('tavernGame').map(o => [o.id, o.label]));
    const purseLine = store => `Your purse holds <b>${esc(ATH.tavern.formatCoin(readPurse(ATH.tavern.startingPurse(store)).cp))}</b>.`;

    // The tab: the house's table, its games and the ledger. Picking a game opens the table over the whole window.
    function mountTable(el, store, poi) {
        const coin = ATH.tavern.formatCoin;
        const ids = ((poi.gaming && poi.gaming.games) || []).filter(id => GAMES.has(id));
        const labels = labelsOf(store);
        const look = ATH.stage.look(store, poi);

        el.innerHTML = `
            <div class="gt-tab">
                <div class="gt-tab__table" aria-hidden="true"></div>
                <p class="gt-lede">Pull up a stool. The regulars are always up for a game. <span data-purse></span></p>
                <div class="gt-games"></div>
                <div class="gt-ledger"></div>
            </div>`;
        const $ = sel => el.querySelector(sel);
        function draw() {
            $('[data-purse]').innerHTML = ids.some(id => GAMES.get(id).bet !== false) ? purseLine(store) : '';
            $('.gt-games').innerHTML = ids.map(id => {
                const record = recordOf(id);
                return `<button type="button" class="gt-pick" data-game="${esc(id)}">
                    <span class="gt-pick__name">${esc(labels[id] || id)}</span>
                    <span class="gt-pick__blurb">${esc(GAMES.get(id).blurb)}</span>
                    ${record ? `<span class="gt-pick__record">${esc(record)}</span>` : ''}
                </button>`;
            }).join('');
            $('.gt-ledger').innerHTML = ledgerHtml(readLedger(), poi, labels, coin);
        }
        el.addEventListener('click', e => {
            const pick = e.target.closest('[data-game]');
            if (pick) sit(store, poi, pick.dataset.game, labels[pick.dataset.game] || pick.dataset.game, look).then(() => { draw(); $(`[data-game="${pick.dataset.game}"]`).focus(); });
        });
        draw();
        // The picture of the table is only fetched when the tab is opened
        new IntersectionObserver((seen, watch) => {
            if (!seen.some(s => s.isIntersecting)) return;
            watch.disconnect();
            ATH.stage.paint(`table-${look.wealth}-wide`, look, 1200).then(picture => $('.gt-tab__table').replaceChildren(picture));
        }).observe($('.gt-tab__table'));
    }

    // How the staked hands went, in this house and everywhere ('' before the first one)
    function ledgerHtml(l, poi, labels, coin) {
        const all = Object.values(l.taverns).map(ledgerRow).reduce((a, r) => ({ hands: a.hands + r.hands, wins: a.wins + r.wins, net: a.net + r.net, best: Math.max(a.best, r.best) }), ledgerRow());
        if (!all.hands) return '';
        const line = (label, r) => `<tr><th scope="row">${esc(label)}</th><td>${r.hands}</td><td>${r.wins}</td><td>${esc(r.best ? coin(r.best) : '–')}</td><td>${esc(r.net ? signed(r.net, coin) : 'even')}</td></tr>`;
        return `<details><summary>Your ledger</summary>
            <table>
                <thead><tr><th scope="col">Staked hands</th><th scope="col">Played</th><th scope="col">Won</th><th scope="col">Best pot</th><th scope="col">Net</th></tr></thead>
                <tbody>
                    ${line('In this house', ledgerRow(l.taverns[poi.id]))}
                    ${Object.entries(l.games).filter(([g]) => labels[g]).map(([g, r]) => line(labels[g], ledgerRow(r))).join('')}
                    ${line('At every table', all)}
                </tbody>
            </table>
            ${l.peak ? `<p>The fattest your purse has been: ${esc(coin(l.peak))}</p>` : ''}</details>`;
    }

    /* ---------- a sitting: the table over the whole window ---------- */
    /* Where the regulars sit (px of the table's picture, the medallion's centre and width) */
    const SEATS = {
        wide: { 1: [[720, 74, 136]], 2: [[150, 192, 150], [1290, 192, 150]], 3: [[150, 192, 150], [720, 74, 136], [1290, 192, 150]] },
        tall: { 1: [[195, 4, 88]], 2: [[72, 14, 88], [318, 14, 88]], 3: [[66, 14, 88], [195, 2, 88], [324, 14, 88]] },
    };
    // An amount as coins, in pieces enough to make a heap: 100 cp = a gold and nine silvers…
    function heap(cp) {
        const n = { gold: Math.floor(cp / 100), silver: Math.floor(cp % 100 / 10), copper: cp % 10 };
        const count = () => n.gold + n.silver + n.copper;
        while (count() < 8 && (n.silver || n.gold)) {
            if (n.silver) { n.silver--; n.copper += 10; } else { n.gold--; n.silver += 10; }
        }
        return ['copper', 'silver', 'gold'].flatMap(k => Array(n[k]).fill(k)).slice(-30);
    }
    const STACKS = [[-0.9, 0.1], [0.1, 0.55], [1.1, 0.2], [-0.35, -0.45], [0.65, -0.5], [1.75, -0.3]];

    // On a phone there is only room for the name itself: "Corporal Dask" -> "Dask", "Mags the Fishwife" -> "Mags"
    const shortName = name => name.replace(/^(the|old|sister|brother|corporal|captain|master|mother|father|lady|lord)\s+/i, '').split(' ')[0];

    async function sit(store, poi, id, name, look) {
        const T = ATH.tavern, coin = T.formatCoin, game = GAMES.get(id);
        const rules = T.gaming(store, poi);   // { houseCut, highTableWins, loanInterest }
        const opponents = pickOpponents(store, poi, game.opponents || 1);
        // Someone to take the stool of a regular who is cleaned out
        const replace = () => {
            const seated = new Set(opponents.map(o => o.name));
            return pickOpponents(store, poi, 99).find(s => !seated.has(s.name)) || null;
        };
        const bank = makeBank(game.bet === false ? { betting: false } : {
            start: T.startingPurse(store), options: T.stakes(store, poi), opponents, replace,
            cut: rules.houseCut, interest: rules.loanInterest, highWins: rules.highTableWins, maxRaises: (game.bet || {}).raises || 0,
            tavern: poi.id, game: id, gameName: name, coin, notify,
        });

        const room = document.createElement('dialog');
        room.className = 'gt-hall';
        room.setAttribute('aria-label', name);
        room.innerHTML = `
            <div class="gt-room" ${poi.image ? `style="background-image:url('${esc(encodeURI(poi.image).replace(/'/g, '%27'))}')"` : ''}></div>
            <header class="gt-head">
                <h2>${esc(name)}</h2>
                <p data-purse></p>
                <button type="button" class="gt-quiet" data-do="rules">How to play</button>
                <button type="button" class="gt-quiet" data-do="leave">Leave<span> the table</span></button>
            </header>
            <div class="gt-stage"></div>
            <footer class="gt-foot">
                <p class="gt-say" role="status"></p>
                <p class="gt-news" role="status"></p>
                <div class="gt-controls"></div>
            </footer>
            <div class="gt-note" hidden></div>`;
        document.body.append(room);
        const $ = sel => room.querySelector(sel);
        room.showModal();
        document.documentElement.classList.add('is-gaming');

        let current = null, news = [], summary = '', stage = null, pots = 0;
        const say = text => { $('.gt-say').textContent = text; };
        const controls = html => {
            // Redrawn at every move: whoever plays with the keyboard keeps their place
            const had = document.activeElement && document.activeElement.closest('.gt-controls') ? document.activeElement.dataset : null;
            $('.gt-controls').innerHTML = html;
            if (!had) return;
            const same = [...$('.gt-controls').querySelectorAll('button')].find(b => JSON.stringify(b.dataset) === JSON.stringify(had));
            (same && !same.disabled ? same : $('.gt-controls button:not(:disabled)') || room).focus();
        };

        function notify(kind) {
            news = kind === 'settle' ? news : bank.takeEvents();
            if (kind !== 'settle') summary = '';
            drawHead();
        }
        function drawHead() {
            $('[data-purse]').innerHTML = bank.options ? `${bank.enabled ? `<i>${esc(bank.stake.label)}.</i> ` : ''}Your purse: <b>${esc(coin(bank.balance))}</b>${bank.debt ? `, and you owe the house ${esc(coin(bank.debt))}` : ''}` : '';
            $('.gt-news').textContent = [summary, ...news].filter(Boolean).join(' ');
        }
        // The regulars, each behind their medallion; `list` = what the game says of them
        let seatInfo = [];
        function seats(list = seatInfo) {
            seatInfo = list;
            const places = SEATS[stage.view][opponents.length];
            let box = $('.gt-seats');
            if (!box) { box = document.createElement('div'); box.className = 'gt-seats'; $('.gs').append(box); }
            box.innerHTML = opponents.map((o, i) => {
                const [x, y, w] = places[i], s = list[i] || {};
                const note = [bank.enabled && Number.isFinite(o.purse) ? coin(o.purse) : '', s.note].filter(Boolean).join(' · ');
                return `<div class="gt-seat${s.on ? ' is-on' : ''}${s.out ? ' is-out' : ''}" style="left:${x}px;top:${y}px;--w:${w}px">
                    <span class="gt-seat__medal">${o.avatar ? `<img src="${esc(o.avatar)}" alt="">` : `<i data-emblem="${o.emblem}"></i>`}</span>
                    <span class="gt-seat__plate"><b>${esc(stage.view === 'tall' ? shortName(o.name) : o.name)}</b>${note ? `<span>${esc(note)}</span>` : ''}</span>
                </div>`;
            }).join('');
            box.querySelectorAll('[data-emblem]').forEach(i => stage.emblem(i, `m-${i.dataset.emblem}`));
            box.querySelectorAll('.gt-seat__plate').forEach(p => stage.plate(p, stage.view === 'tall' ? 10 : 15));
        }
        // The pot, heaped round (x, y); new coins come from the players
        function pot(x, y, { s = stage.view === 'tall' ? 1.35 : 1, label = [2.6, 0], lines = false } = {}) {
            const amount = bank.live ? bank.pot : bank.carry;
            if (!amount) return [];
            const list = heap(amount).map((kind, i) => {
                const [dx, dy] = STACKS[i % STACKS.length], level = Math.floor(i / STACKS.length), side = i % (bank.seats || 1);
                return {
                    key: `coin-${pots}-${i}`, piece: `c-${kind}${i % 2}`, s, z: 0.05 + level * 0.087 * s,
                    x: x + dx * s + ((i * 37) % 7 - 3) * 0.011, y: y + dy * s + ((i * 53) % 7 - 3) * 0.011,
                    from: side ? [[-7, 4], [0, 8], [7, 4]][side - 1] : [0, -6],
                };
            });
            return [...list, { key: 'pot', html: `${esc(coin(amount))}${lines ? '<br>' : ' '}${bank.live ? 'in the pot' : 'left on the table'}`, cls: 'gt-pot', x: x + label[0] * s, y: y + label[1] }];
        }

        /* The stakes are named at the table, in place of the controls */
        function gate() {
            if (current) { current.destroy(); current = null; }
            summary = '';
            stage.sync(pot(0, 1));
            seats([]);
            if (!bank.options) return begin();
            const tier = T.tableTier(store, poi);
            say('Name your stakes.');
            news = [...bank.takeEvents(), `Every seat puts the blind in the pot, and the winner takes it.${tier.mult !== 1 ? ` This is a ${tier.label.toLowerCase()} house: the blinds are ×${tier.mult}.` : ''}${bank.cut ? ` The house keeps ${bank.cut}% of every pot.` : ''}`,
                bank.canRefill && bank.interest ? `Your purse can’t cover the lowest blind. A loan of ${coin(bank.start)} costs ${coin(bank.owed)}, taken from your wins.` : ''];
            drawHead();
            controls(`${bank.options.map(o => {
                const why = bank.whyNot(o);
                return `<button type="button" class="gt-button" data-sit="${esc(o.id)}" ${why ? `aria-disabled="true" data-why="${esc(why)}"` : ''}>${esc(o.label)} <small>${esc(coin(o.blind))}</small></button>`;
            }).join('')}
                ${bank.canRefill ? `<button type="button" class="gt-button" data-do="borrow">${bank.interest ? `Borrow ${esc(coin(bank.start))}` : 'Take a fresh purse'}</button>` : ''}
                <button type="button" class="gt-quiet" data-sit="friendly">Play for fun</button>`);
        }
        function begin() {
            news = [];
            current = {};
            drawHead();
            current = game.mount({
                opponents, stage, seats, say, pot, esc, bank, coin, dice: ATH.dice,
                controls: html => controls(html + (bank.options && !bank.live ? '<button type="button" class="gt-quiet" data-do="stakes">Change the stakes</button>' : '')),
                // Once per hand: a second call for the same hand is ignored
                onEnd(result, info = {}) {
                    if (bank.anted && !bank.live) return;
                    const taken = bank.pot;
                    tally(id, result);
                    bank.settle(result, info);
                    const l = bank.last;
                    if (!l || !taken) return;
                    const to = result === 'win' ? [0, -7] : result === 'draw' ? [0, 1] : { 1: [[0, 8]], 2: [[-7, 5], [7, 5]], 3: [[-7, 5], [0, 8], [7, 5]] }[opponents.length][(info.winners || [])[0]];
                    if (to && !l.unclaimed) { stage.sweep('coin-', ...to); pots++; }
                    summary = l.unclaimed ? `Your stake was ${coin(l.staked)}.` : [
                        `The pot was ${coin(l.pot)}${l.cut ? `, less ${coin(l.cut)} for the house` : ''}.`,
                        result === 'loss' ? `You lose ${coin(l.staked)}.` : `You take ${coin(l.won)}${l.net ? ` (${signed(l.net, coin)})` : ''}.`,
                        l.repaid ? `${coin(l.repaid)} goes to your loan.` : '', l.left ? `${coin(l.left)} stays on the table.` : ''].filter(Boolean).join(' ');
                    drawHead();
                },
            });
        }

        /* A sheet of paper over the table: the rules, or the question asked before leaving a live hand */
        function note(html) {
            $('.gt-note').innerHTML = `<div class="gt-paper">${html}</div>`;
            $('.gt-note').hidden = false;
            $('.gt-paper button').focus();
        }
        const closeNote = () => { $('.gt-note').hidden = true; };

        return new Promise(done => {
            const close = () => {
                bank.abandon();
                if (current && current.destroy) current.destroy();
                if (stage) stage.close();
                removeEventListener('beforeunload', warn);
                document.documentElement.classList.remove('is-gaming');
                room.close();
                room.remove();
                done();
            };
            // Walking away from a live hand leaves your stake in the pot
            const leave = () => bank.live && bank.enabled
                ? note(`<p>Leave now and your ${esc(coin(bank.staked))} stays in the pot.</p><button type="button" class="gt-button" data-do="stay">Keep playing</button> <button type="button" class="gt-quiet" data-do="go">Leave the table</button>`)
                : close();
            const warn = e => { if (bank.live && bank.enabled) { e.preventDefault(); e.returnValue = ''; } };
            addEventListener('beforeunload', warn);
            room.addEventListener('cancel', e => { e.preventDefault(); if ($('.gt-note').hidden) leave(); else closeNote(); });
            room.addEventListener('click', e => {
                if (e.target.matches('.gt-note')) return closeNote();
                const b = e.target.closest('button');
                if (!b || b.disabled) return;
                const d = b.dataset;
                if (d.why) { news = [d.why]; return drawHead(); }
                if (d.sit) { if (bank.choose(d.sit)) begin(); return; }
                if (!d.do) { if (current && current.act) current.act(d); return; }
                ({
                    leave, go: close, stay: closeNote, stakes: gate,
                    borrow: () => { bank.refill(); gate(); },
                    rules: () => note(`<h3>${esc(name)}</h3>${game.rules}<button type="button" class="gt-button" data-do="stay">Back to the table</button>`),
                })[d.do]();
            });
            say('The candles are being lit…');
            ATH.stage.open($('.gt-stage'), look, { dice: game.dice }).then(s => {
                if (!room.isConnected) return s.close();
                stage = s;
                stage.onView = () => { seats(); if (current && current.render) current.render(); else gate(); };
                gate();
            }).catch(err => { console.error(err); say('The table could not be drawn. Check the connection and try again.'); });
        });
    }

    // Names of the games of a tavern, for its "Gaming table" service line.
    // Formats `.join()` as "X or Y" or "X, Y or Z".
    const gameNames = (store, poi) => {
        const labels = labelsOf(store);
        const list = ((poi.gaming && poi.gaming.games) || []).filter(id => GAMES.has(id)).map(id => labels[id] || id);
        list.join = () => list.length <= 1
            ? (list[0] || '')
            : `${list.slice(0, -1).join(', ')} or ${list[list.length - 1]}`;
        return list;
    };

    // The purse, for the other ways of losing it (the fighting pit, scripts/pit.js)
    const purse = { read: readPurse, write: writePurse };

    // For a place with a way of its own to the table (the back room)
    const play = (store, poi, id) => sit(store, poi, id, labelsOf(store)[id] || id, ATH.stage.look(store, poi));
    const ledger = (store, poi) => ledgerHtml(readLedger(), poi, labelsOf(store), ATH.tavern.formatCoin);

    ATH.games = { ...games, mountTable, play, recordOf, labelsOf, purseLine, ledger, gameNames, noBank: NO_BANK, andList, purse, _test: { makeBank, readLedger } };
})(typeof window !== 'undefined' ? window : globalThis);