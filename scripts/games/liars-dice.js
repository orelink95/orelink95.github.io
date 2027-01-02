/* =====================================================================
   LIAR'S DICE  —  you against three regulars (scripts/games/table.js)
   Everyone has 5 hidden dice. In turn, raise the bid ("there are at least
   four 5s on the table") or call the last bidder a liar. Ones are wild.
   The loser of a challenge loses a die; the last with dice wins.
   The bot logic is in botMove(): it weighs the odds of a bid from its own
   dice, with a little doubt and a little bluff of its own.
   Stakes (table.js): every seat antes the blind. Once a game, on your turn,
   you can raise the stakes: each regular still in matches it or throws in
   its dice (botStays), and the pot goes to the last player with dice.
   ===================================================================== */
(function (root) {
    const ATH = root.Athenaeum;
    const START_DICE = 5;
    const FACES = [2, 3, 4, 5, 6];
    const WILD = 1;
    const PAUSE = 1100; // ms a bot "thinks"

    /* ---------- odds ---------- */
    const matches = (die, face) => die === face || die === WILD;
    const count = (dice, face) => dice.filter(d => matches(d, face)).length;
    function choose(n, k) { let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return r; }
    // P(X >= k), X ~ Binomial(n, p)
    function atLeast(k, n, p) {
        if (k <= 0) return 1;
        if (k > n) return 0;
        let s = 0;
        for (let i = k; i <= n; i++) s += choose(n, i) * p ** i * (1 - p) ** (n - i);
        return s;
    }
    const higher = (bid, cur) => !cur || bid.qty > cur.qty || (bid.qty === cur.qty && bid.face > cur.face);
    const minQty = (face, cur) => !cur ? 1 : face > cur.face ? cur.qty : cur.qty + 1;

    // A bot's move: { call: true } or { qty, face }
    function botMove(me, cur, totalDice) {
        const unknown = totalDice - me.dice.length;
        const odds = bid => atLeast(bid.qty - count(me.dice, bid.face), unknown, 1 / 3);
        const pTrue = cur ? odds(cur) : 1;
        const options = [];
        for (const face of FACES) {
            const q0 = minQty(face, cur);
            for (let qty = q0; qty <= Math.min(q0 + 2, totalDice); qty++) {
                const bid = { qty, face };
                // A bluffer sometimes likes a bid more than the odds say
                options.push({ ...bid, p: odds(bid), score: odds(bid) + Math.random() * me.bluff - (qty - q0) * 0.04 });
            }
        }
        options.sort((a, b) => b.score - a.score);
        const best = options[0];
        if (cur && (pTrue < me.doubt || !best || (best.p < 0.25 && pTrue < 0.5))) return { call: true };
        return best ? { qty: best.qty, face: best.face } : { call: true };
    }

    /* Does a regular match your raise? One that has as many dice as you always does; the further
       behind it is, the likelier it throws its dice in (and leaves its blind in the pot). */
    function botStays(botDice, yourDice, nerve = Math.random()) {
        if (botDice >= yourDice) return true;
        return nerve < 0.35 + 0.65 * botDice / Math.max(1, yourDice);
    }

    const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];

    /* Where things lie (units of the table, stage.js). The three cups stand before the regulars;
       a bid is a slip of paper beside the cup it was made from. */
    const PLACES = {
        wide: { cups: [[-5.75, 3.7], [0, 5.2], [5.75, 3.7]], cup: 1, slips: [[-3.6, 2.7], [2.1, 3.9], [3.9, 1.3]], dice: [0.45, -2.7, 1.6, 1], shown: 0.62, pot: [-0.3, 1.1], label: [0.4, -1.3], mine: [-3.1, -0.4] },
        tall: { cups: [[-3.75, 4.5], [0, 5.7], [3.75, 4.5]], cup: 1.3, slips: [[-3.5, 1.9], [0, 3.3], [3.5, 1.9]], dice: [0, -2.3, 1.92, 1.26], shown: 0.74, pot: [-0.3, 1.55], coin: 1.1, label: [0.3, -1.25], mine: [0, -4.5] },
    };

    function mount(ctx) {
        const { esc, dice: D, bank, stage } = ctx;
        const temper = o => ({ ...o, doubt: 0.2 + Math.random() * 0.15, bluff: 0.08 + Math.random() * 0.25 });
        const players = [{ name: 'You', isYou: true }, ...ctx.opponents.map(temper)].map((p, i) => ({ ...p, i, dice: [], said: null }));
        const S = { turn: 0, bid: null, phase: 'bidding', reveal: null, message: '', qty: 1, face: 2, over: false, round: 0 };
        let alive = true;
        const timers = [];
        const later = (fn, ms) => timers.push(setTimeout(() => alive && fn(), ms));

        const active = () => players.filter(p => p.dice.length);
        const total = () => active().reduce((n, p) => n + p.dice.length, 0);
        const you = players[0];
        const nextActive = i => { for (let k = 1; k <= players.length; k++) { const p = players[(i + k) % players.length]; if (p.dice.length) return p.i; } return i; };
        const bidText = b => `${NUMBERS[b.qty] || b.qty} ${b.face}${b.qty === 1 ? '' : 's'}`;

        /* ---------- flow ---------- */
        function newRound(starter) {
            S.bid = null; S.reveal = null; S.phase = 'bidding'; S.round++;
            for (const p of players) { p.said = null; p.dice = p.dice.map(() => D.roll()).sort(); }
            S.turn = players[starter].dice.length ? starter : nextActive(starter);
            S.message = `${players[S.turn].isYou ? 'You open' : `${players[S.turn].name} opens`} the bidding. ${total()} dice on the table.`;
            S.qty = 1; S.face = 2;
            render();
            you.dice.forEach((v, i) => stage.roll(`die-${S.round}-0-${i}`, v, i));
            step();
        }
        function step() {
            if (S.phase !== 'bidding') return;
            const p = players[S.turn];
            if (p.isYou) { suggest(); render(); return; }
            render();
            later(() => {
                const move = botMove(p, S.bid, total());
                if (move.call) challenge(p);
                else placeBid(p, move);
            }, PAUSE);
        }
        function placeBid(p, bid) {
            S.bid = { ...bid, by: p.i };
            p.said = bid;
            S.message = `${p.isYou ? 'You bid' : `${p.name} bids`} ${bidText(bid)}.`;
            S.turn = nextActive(p.i);
            step();
        }
        function challenge(caller) {
            const bid = S.bid, bidder = players[bid.by];
            const n = active().reduce((s, p) => s + count(p.dice, bid.face), 0);
            const loser = n >= bid.qty ? caller : bidder;
            caller.said = { liar: true };
            S.phase = 'reveal';
            S.reveal = { bid, n, loser: loser.i };
            const who = p => p.isYou ? 'You' : p.name;
            S.message = `${who(caller)} call${caller.isYou ? '' : 's'} ${bidder.isYou ? 'you' : bidder.name} a liar! There ${n === 1 ? 'is' : 'are'} ${bidText({ qty: n, face: bid.face })}, counting the ones. ` +
                (loser === caller ? `${who(caller)} lose${caller.isYou ? '' : 's'} a die.` : `${who(bidder)} lose${bidder.isYou ? '' : 's'} a die.`);
            S.shown = players.map(p => [...p.dice]);
            loser.dice.pop();
            const left = active();
            if (!you.dice.length || left.length === 1) {
                S.over = true;
                const won = left.length === 1 && left[0].isYou;
                S.message += won ? ' You are the last with dice: you win the table!' : !you.dice.length ? ' You are out of dice.' : '';
                endGame(won);
            }
            render();
        }
        // The pot goes to the last with dice; if you are out first, to the regular(s) holding the most
        function endGame(won) {
            S.over = true;
            const most = Math.max(...players.slice(1).map(p => p.dice.length));
            ctx.onEnd(won ? 'win' : 'loss', { winners: won ? [] : players.slice(1).filter(p => p.dice.length === most).map(p => p.i - 1) });
        }
        // Raise the stakes: one more blind from you; each regular still in matches it or throws in its dice
        function raiseStakes() {
            if (S.over || S.phase !== 'bidding' || S.turn !== 0 || !bank.canRaise()) return;
            const inPlay = players.slice(1).filter(p => p.dice.length);
            const callers = inPlay.filter(p => bank.botCan(p.i - 1) && botStays(p.dice.length, you.dice.length));
            const extra = bank.raise(callers.map(p => p.i - 1));
            if (!extra) return;
            const out = inPlay.filter(p => !callers.includes(p));
            out.forEach(p => { p.dice = []; p.said = null; });
            const names = list => ATH.games.andList(list.map(p => p.name));
            S.message = `You raise the stakes by ${ctx.coin(extra)}.` +
                (callers.length ? ` ${names(callers)} match${callers.length === 1 ? 'es' : ''} it.` : '') +
                (out.length ? ` ${names(out)} throw${out.length === 1 ? 's' : ''} in their dice.` : '');
            if (!callers.length) {
                S.message += ' The table is yours!';
                endGame(true);
                return render();
            }
            // A bid made by someone who has just left the game no longer stands
            if (S.bid && !players[S.bid.by].dice.length) { S.bid = null; S.message += ' The bidding starts over.'; }
            suggest();
            render();
        }
        // Default your bid controls to the smallest valid raise
        function suggest() {
            const best = FACES.map(f => ({ face: f, c: count(you.dice, f) })).sort((a, b) => b.c - a.c)[0].face;
            S.face = best; S.qty = minQty(best, S.bid);
        }

        /* ---------- drawing ---------- */
        function render() {
            if (!alive) return;
            const at = PLACES[stage.view], showing = S.phase === 'reveal', items = [];
            const match = (p, d) => showing ? matches(d, S.reveal.bid.face) ? 'is-match' : 'is-dim' : '';
            for (const p of players.slice(1)) {
                const k = p.i - 1, [x, y] = at.cups[k], dice = showing ? S.shown[p.i] : p.dice;
                if (!dice.length) continue;
                if (showing) dice.forEach((d, i) => items.push({
                    key: `die-${S.round}-${p.i}-${i}`, piece: `d-${d}${(i + p.i) % 3}`, s: at.shown, cls: match(p, d),
                    x: x + (i < 3 ? (i - (Math.min(3, dice.length) - 1) / 2) : (i - 3 - (dice.length - 4) / 2)) * at.shown * 1.55, y: y + (i < 3 ? 0.5 : -0.5) * at.shown * 1.6,
                }));
                else items.push({ key: `shade-${k}`, piece: `shade${k}`, x, y, s: at.cup, under: true }, { key: `cup-${k}`, piece: `cup${k}`, x, y, s: at.cup, cls: 'is-cup' });
            }
            const [mx, my, gap, s] = at.dice, mine = showing ? S.shown[0] : you.dice;
            mine.forEach((d, i) => items.push({
                key: `die-${S.round}-0-${i}`, piece: `d-${d}${(i * 2 + S.round) % 3}`, s, cls: match(you, d), x: mx + (i - (mine.length - 1) / 2) * gap, y: my + (i % 2 ? 0.3 : 0), from: [mx + 1.5, my - 4],
            }));
            for (const p of players) {
                if (!p.said) continue;
                const [x, y] = p.isYou ? at.mine : at.slips[p.i - 1], last = p.said.liar || (S.bid && S.bid.by === p.i);
                if (p.isYou && stage.view === 'tall' && !p.said.liar) continue;   // no room for it on a phone: the line below says it
                items.push({
                    key: `slip-${p.i}-${S.round}`, x, y, cls: `gt-slip${last ? ' is-last' : ''}${p.said.liar ? ' is-liar' : ''}`,
                    html: p.said.liar ? '<span style="--t:3deg">Liar!</span>' : `<span style="--t:${[-2, -5, 3, -3][p.i]}deg">${p.said.qty} × ${D.face(p.said.face)}</span>`,
                });
            }
            stage.sync([...items, ...ctx.pot(...at.pot, { s: at.coin, label: at.label })]);
            ctx.seats(players.slice(1).map(p => ({
                note: p.dice.length ? `${p.dice.length} ${p.dice.length === 1 ? 'die' : 'dice'}` : 'out', out: !p.dice.length, on: S.phase === 'bidding' && S.turn === p.i && !S.over,
            })));
            ctx.say(S.message + (S.phase === 'bidding' && S.turn === 0 && !S.over && S.bid ? ' Raise it, or call it a lie.' : ''));
            ctx.controls(controls());
        }
        function controls() {
            if (S.over) return '<button type="button" class="gt-button is-main" data-act="again">Play again</button>';
            if (S.phase === 'reveal') return '<button type="button" class="gt-button is-main" data-act="next">Next round</button>';
            const yours = S.turn === 0, off = no => no ? 'disabled' : '';
            const valid = higher({ qty: S.qty, face: S.face }, S.bid);
            return `<div class="gt-bid${yours ? '' : ' is-waiting'}">
                    <span class="gt-count" role="group" aria-label="How many dice">
                        <button type="button" data-act="less" ${off(!yours || S.qty <= 1)} aria-label="Fewer">−</button>
                        <output aria-live="polite">${S.qty}</output>
                        <button type="button" data-act="more" ${off(!yours || S.qty >= total())} aria-label="More">+</button>
                    </span>
                    <span class="gt-faces" role="radiogroup" aria-label="Face">${FACES.map(f => `<button type="button" role="radio" aria-checked="${S.face === f}" data-face="${f}" ${off(!yours)}>${D.face(f)}</button>`).join('')}</span>
                </div>
                <div class="gt-moves">
                    <button type="button" class="gt-button is-main" data-act="bid" ${off(!yours || !valid)}>Bid ${bidText(S)}</button>
                    <button type="button" class="gt-button" data-act="liar" ${off(!yours || !S.bid)}>Liar!</button>
                    ${bank.enabled && bank.raises < bank.maxRaises ? `<button type="button" class="gt-button" data-act="raise" ${off(!yours || !bank.canRaise())} title="${esc(yours && !bank.canRaise() ? bank.raiseWhy() : 'Once a game: add a blind. Each regular matches it or throws in their dice.')}">Raise <small>${esc(ctx.coin(bank.blind))}</small></button>` : ''}
                </div>`;
        }
        function act({ act, face }) {
            if (face) { S.face = +face; if (!higher({ qty: S.qty, face: S.face }, S.bid)) S.qty = minQty(S.face, S.bid); render(); }
            else if (act === 'less') { S.qty--; render(); }
            else if (act === 'more') { S.qty++; render(); }
            else if (act === 'bid' && S.turn === 0) placeBid(you, { qty: S.qty, face: S.face });
            else if (act === 'liar' && S.turn === 0) challenge(you);
            else if (act === 'raise') raiseStakes();
            else if (act === 'next') newRound(S.reveal.loser);
            else if (act === 'again') start();
        }

        function start() {
            // The whole table plays for one pot: every seat puts the blind in, the last with dice takes it
            if (!bank.ante()) {
                S.over = true;
                S.message = 'You can’t cover the blind. Lower the stakes, or play for fun.';
                render();
                return;
            }
            S.over = false;
            // The regulars are re-read every game: one who is cleaned out has left the table
            ctx.opponents.forEach((o, k) => { if (players[k + 1].name !== o.name) players[k + 1] = { ...temper(o), i: k + 1, dice: [], said: null }; });
            for (const p of players) p.dice = Array(START_DICE).fill(1);
            newRound(Math.floor(Math.random() * players.length));
        }
        start();
        return { render, act, destroy() { alive = false; timers.forEach(clearTimeout); } };
    }

    ATH.games.register({
        id: 'liars-dice',
        opponents: 3,
        dice: true,
        blurb: 'Bluff, raise, and call out the liars. Ones are wild.',
        rules: `
            <p>Everyone shakes five dice under a cup and looks only at their own.</p>
            <p>In turn, each player <b>raises the bid</b>: a claim about <em>all</em> the dice on the table, such as “at least four 5s”. A raise names more dice, or the same number of a higher face. <b>Ones are wild</b>: they count as any face, so you bid on 2 to 6 only.</p>
            <p>Instead of raising, you can call the last bidder a <b>liar</b>. Everyone shows their dice. If the bid holds, the caller loses a die; if not, the bidder does. The loser opens the next round.</p>
            <p>A player with no dice left is out. The last one with dice wins.</p>
            <p>Every seat puts the blind in the pot when the game starts. The last player with dice takes the whole pot. Once a game, on your turn, you can <b>raise the stakes</b>: you add another blind, and each regular must match it or throw in their dice and leave the game.</p>`,
        bet: { raises: 1 },   // one raise per game
        mount,
        _test: { botMove, atLeast, higher, botStays },
    });
})(typeof window !== 'undefined' ? window : globalThis);
