/* =====================================================================
   SMUGGLER'S RUN  —  push-your-luck card game
   ---------------------------------------------------------------------
   Three runs down the same road. Cards are turned one at a time into a row
   that everyone shares: each is loot, except the skulls, which are the watch.
   The first skull is a warning. From then on, before every card, each player
   slips away with what lies on the road, or goes on. The second skull ends
   the run, and whoever is still on the road gets nothing for it.
   The best haul over the three runs takes the pot.
   Stakes (table.js): every seat antes the blind; once a hand, between two
   runs, the player can raise, and each regular matches it or folds (calls).
   ===================================================================== */
(function (root) {
    const ATH = root.Athenaeum = root.Athenaeum || {};
    if (!ATH.games) return;
    const { pack, html: cardHtml, nameOf } = ATH.cards;

    const RUNS = 3, CAUGHT = 2;
    const isSkull = card => card.suit.id === 'skulls';
    const valueOf = card => card.rank === 'A' ? 11 : Number(card.rank) || 10;
    const best = list => Math.max(0, ...list);

    /* Does a regular slip away? One card in four is the watch, so going on stops paying somewhere past 20;
       their nerve says how far past. On the last run they only look at who they have to beat. */
    function slips(me, rivals, loot, last) {
        if (!loot) return false;
        const mine = me.kept + loot;
        if (last) {
            if (rivals.some(r => r.away && r.kept >= mine)) return false;
            if (rivals.every(r => r.kept < (r.away ? mine : me.kept))) return true;
        }
        const behind = best(rivals.map(r => r.kept)) - me.kept;
        return loot >= 20 + me.nerve * 16 + (behind > 15 ? 6 : behind < -15 ? -4 : 0);
    }
    // Does a regular match a raise? The further behind and the fewer runs left, the less likely
    function calls(me, rivals, runsLeft, luck = Math.random()) {
        const behind = best(rivals.map(r => r.kept)) - me.kept;
        return behind < 15 * runsLeft || luck < 0.3;
    }

    /* Where things lie (units of the table, stage.js) */
    const PLACES = {
        wide: { deck: [-5.1, 0.6], row: [-3.1, 0.6], s: 1.12, step: 1.76, end: 4.9, slips: [[-5.2, 4.2], [0, 5.3], [5.2, 4.2]], loot: [-2.1, -1.75], pot: [2, -1.9], label: [0.5, -1.3] },
        tall: { deck: [0, 3.2], row: [-2.75, 0.2], s: 1.3, step: 1.5, end: 2.75, slips: [[-3.3, 2.9], [0, 5.5], [3.3, 2.9]], loot: [0, -1.9], pot: [-0.3, -3.5], coin: 1, label: [0.4, -1.15] },
    };

    ATH.games.register({
        id: 'smugglers-run',
        bet: { raises: 1 },   // one raise per hand
        blurb: 'Three runs down the road. Slip away with the loot before the watch turns up.',
        rules: `
            <p><strong>Goal:</strong> Bring back the best haul over three runs.</p>
            <ul>
                <li><strong>The road:</strong> Cards are turned one at a time into a row that everyone shares. Blades, Crowns and Coins are loot: number cards are worth their number, court cards 10, Aces 11.</li>
                <li><strong>The watch:</strong> Skulls are the watch. The first one is a warning. The second ends the run, and everyone still on the road loses what lies on it.</li>
                <li><strong>Slip away or go on:</strong> After the warning, everyone chooses at the same time before each card. Slip away and you keep the value of the whole row. Go on and the row may grow.</li>
                <li><strong>Runs:</strong> What you kept is safe. The pack is shuffled again for each run.</li>
                <li><strong>The pot:</strong> Every seat puts in the blind. Once per hand, between two runs, you can <em>raise</em>: each regular matches it or folds. The best haul takes the pot and a tie splits it. If nobody brings anything back, it stays on the table for the next hand.</li>
            </ul>`,
        opponents: 3,
        _test: { slips, calls, valueOf, isSkull },

        mount(ctx) {
            const { onEnd, esc, bank, coin, stage } = ctx;
            const { andList } = ATH.games;
            const you = { name: 'You', isYou: true, kept: 0 };
            let players = [], deck = [], row = [], run = 0, deal = 0;
            let phase = 'idle';   // 'idle' | 'turning' | 'choice' (yours) | 'camp' (between two runs) | 'over'
            let said = '', timer = 0;

            const wait = (fn, ms) => { clearTimeout(timer); timer = setTimeout(fn, ms); };
            const inHand = () => players.filter(p => !p.folded);
            const onRoad = () => inHand().filter(p => !p.away);
            const rivals = p => inHand().filter(r => r !== p);
            const loot = () => row.reduce((sum, c) => sum + (isSkull(c) ? 0 : valueOf(c)), 0);
            const skulls = () => row.filter(isSkull).length;
            const verb = (list, one, many) => `${andList(list.map(p => p.isYou ? 'you' : p.name))} ${list.length === 1 && !list[0].isYou ? one : many}`;
            const sentence = s => s.charAt(0).toUpperCase() + s.slice(1);

            function newHand() {
                if (!['idle', 'over'].includes(phase)) return;
                if (!bank.ante()) return tell(`You can’t cover the ${coin(bank.blind)} blind. Lower the stakes or play for fun.`);
                // The regulars are re-read every hand: one who is cleaned out leaves the table
                players = [you, ...ctx.opponents.map((o, i) => ({ ...o, i, nerve: Math.random() }))];
                players.forEach(p => { p.kept = 0; p.folded = false; });
                run = 0;
                newRun();
            }
            function newRun() {
                run++;
                deal++;
                deck = pack();
                row = [];
                players.forEach(p => { p.away = p.caught = false; });
                phase = 'turning';
                tell(`${['The first', 'The second', 'The last'][run - 1]} run begins.`);
                wait(turn, 700);
            }

            function turn() {
                const card = deck.pop();
                row.push(card);
                if (skulls() === CAUGHT) return caught();
                if (!skulls()) {
                    // No danger before the first skull: the road unrolls by itself
                    tell(`${nameOf(card)}. The road is quiet.`);
                    return wait(turn, 750);
                }
                const news = isSkull(card) ? 'A skull: the watch is about. The next one ends the run.' : `${nameOf(card)}: ${valueOf(card)} more on the road.`;
                if (you.away) { tell(news); return wait(() => choose(false), 900); }
                phase = 'choice';
                tell(news);
            }

            // Everyone still on the road chooses at the same time
            function choose(youSlip) {
                const worth = loot(), last = run === RUNS;
                const leaving = onRoad().filter(p => p.isYou ? youSlip : slips(p, rivals(p), worth, last));
                leaving.forEach(p => { p.kept += worth; p.away = true; });
                phase = 'turning';
                if (leaving.length) tell(sentence(`${verb(leaving, 'slips', 'slip')} away with ${worth}.`));
                else tell(you.away ? `${andList(onRoad().map(p => p.name))} still on the road…` : 'Nobody leaves the road…');
                wait(onRoad().length ? turn : endRun, leaving.length ? 1100 : 600);
            }
            function caught() {
                const lost = onRoad();
                lost.forEach(p => { p.caught = true; });
                tell(sentence(`The watch! ${sentence(verb(lost, 'loses', 'lose'))} ${loot()}.`));
                wait(endRun, 1500);
            }
            function endRun() {
                if (run === RUNS) return settle();
                phase = 'camp';
                const top = best(inHand().map(p => p.kept)), ahead = inHand().filter(p => p.kept === top);
                tell(top ? sentence(`${verb(ahead, 'leads', 'lead')} with ${top}.`) : 'Nobody has brought anything back yet.');
            }

            function raise() {
                if (phase !== 'camp' || !bank.canRaise()) return;
                const regulars = inHand().filter(p => !p.isYou);
                const callers = regulars.filter(p => bank.botCan(p.i) && calls(p, rivals(p), RUNS - run));
                if (!bank.raise(callers.map(p => p.i))) return;
                const out = regulars.filter(p => !callers.includes(p));
                out.forEach(p => { p.folded = true; });
                if (!callers.length) {
                    phase = 'over';
                    onEnd('win', { winners: [] });
                    return tell(`You raise. ${sentence(verb(out, 'folds', 'fold'))}: the pot is yours.`);
                }
                tell(`You raise. ${sentence(verb(callers, 'matches', 'match'))} it${out.length ? `, ${verb(out, 'folds', 'fold')}` : ''}.`);
            }

            function settle() {
                phase = 'over';
                const top = best(inHand().map(p => p.kept)), first = top ? inHand().filter(p => p.kept === top) : [];
                const winners = first.filter(p => !p.isYou).map(p => p.i);
                const result = !first.includes(you) ? 'loss' : winners.length ? 'draw' : 'win';
                onEnd(result, { share: first.length, winners });
                tell(!top ? 'Nobody brought anything back. The pot stays on the table for the next hand.'
                    : sentence(`${verb(first, 'takes', first.length > 1 ? 'split' : 'take')} the pot with ${top}.`));
            }

            function render() {
                const at = PLACES[stage.view], items = [], n = row.length, over = skulls() === CAUGHT;
                for (let i = 0; i < 4; i++) items.push({ key: `deck-${i}`, flat: cardHtml(null, true), x: at.deck[0] - i * 0.02, y: at.deck[1] + i * 0.05, s: at.s * 0.9, cls: 'is-deck' });
                const step = Math.min(at.step, (at.end - at.row[0]) / Math.max(1, n - 1));
                row.forEach((card, i) => items.push({
                    key: `card-${deal}-${i}`, flat: cardHtml(card), order: 10 + i, s: at.s, turn: (i * 37 % 5 - 2) * 0.7,
                    x: at.row[0] + i * step, y: at.row[1], from: at.deck, cls: `is-turned${!over ? '' : isSkull(card) ? ' is-caught' : ' is-lost'}`,
                }));
                if (n) items.push({ key: 'loot', x: at.loot[0], y: at.loot[1], html: `<span style="--t:-1deg">${over ? `${loot()} lost` : `${loot()} on the road`}</span>`, cls: `gt-slip is-last${over ? ' is-liar' : ''}` });
                players.slice(1).forEach((p, k) => items.push({ key: `kept-${k}`, x: at.slips[k][0], y: at.slips[k][1], html: `<span style="--t:${[-3, 1, 3][k]}deg">${p.kept}</span>`, cls: `gt-slip${p.folded ? '' : ' is-last'}` }));
                stage.sync([...items, ...ctx.pot(...at.pot, { s: at.coin, label: at.label })]);
                const live = ['turning', 'choice'].includes(phase);
                ctx.seats(players.slice(1).map(p => ({
                    note: p.folded ? 'folded' : p.caught ? 'caught' : p.away ? 'away' : '',
                    on: live && !p.folded && !p.away && !p.caught, out: p.folded || p.away || p.caught,
                })));

                ctx.say(said);
                const button = (act, label, main, off, title) => `<button type="button" class="gt-button${main ? ' is-main' : ''}" data-act="${act}" ${off ? 'disabled' : ''} ${title ? `title="${esc(title)}"` : ''}>${label}</button>`;
                const raises = phase === 'camp' && bank.enabled && bank.raises < bank.maxRaises;
                ctx.controls((phase === 'idle' || phase === 'over' ? button('deal', phase === 'idle' ? 'Set off' : 'Next hand', true)
                    : phase === 'camp' ? button('run', run === RUNS - 1 ? 'Last run' : 'Next run', true)
                        + (raises ? button('raise', `Raise <small>${esc(coin(bank.blind))}</small>`, false, !bank.canRaise(), bank.canRaise() ? 'Add a blind: each regular must match it or fold' : bank.raiseWhy()) : '')
                        : button('on', 'Go on', true, phase !== 'choice') + button('slip', 'Slip away', false, phase !== 'choice' || !loot()))
                    + (players.length ? `<span class="gt-sum">Run ${run} of ${RUNS}. Kept ${you.kept}.</span>` : ''));
            }
            function tell(message) { said = message; render(); }

            tell('Set off when you are ready.');
            return {
                render,
                act({ act }) {
                    if (act === 'on' || act === 'slip') { if (phase === 'choice') choose(act === 'slip'); return; }
                    if (act === 'run') { if (phase === 'camp') newRun(); return; }
                    ({ deal: newHand, raise })[act]();
                },
                destroy: () => clearTimeout(timer),
            };
        },
    });
})(typeof window !== 'undefined' ? window : globalThis);
