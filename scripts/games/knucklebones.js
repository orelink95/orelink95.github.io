/* =====================================================================
   KNUCKLEBONES  —  you against one regular (scripts/games/table.js)
   Each player has a board of 3 columns of 3 dice. On your turn you roll a
   die and put it in one of your columns. Matching dice in a column
   multiply (two 4s = 4×2 + 4×2 = 16). Putting a die in a column knocks
   out the opponent's dice of the same value in their facing column.
   When a board is full, the higher total wins.
   The bot (botColumn) weighs what a column gains it and costs you.
   Stakes (table.js): both put the blind in the pot. Once a match, on your
   turn, you can double: the regular matches it or concedes (botAccepts).
   ===================================================================== */
(function (root) {
    const ATH = root.Athenaeum;
    const SIZE = 3;
    const PAUSE = 900;

    /* ---------- scoring ---------- */
    // A die of value v that appears n times in its column scores v × n
    function columnScore(col) {
        const n = {};
        col.forEach(v => { n[v] = (n[v] || 0) + 1; });
        return col.reduce((s, v) => s + v * n[v], 0);
    }
    const boardScore = board => board.reduce((s, col) => s + columnScore(col), 0);
    const isFull = board => board.every(col => col.length >= SIZE);
    // Puts `v` in column c of `mine`, knocking matching dice out of `theirs` (copies)
    function place(mine, theirs, c, v) {
        const me = mine.map((col, i) => i === c ? [...col, v] : [...col]);
        const them = theirs.map((col, i) => i === c ? col.filter(x => x !== v) : [...col]);
        return { me, them, knocked: theirs[c].length - them[c].length };
    }
    // The bot's column: points gained + points it takes from you, a little noise for character
    function botColumn(mine, theirs, v, care = 1) {
        let best = null;
        mine.forEach((col, c) => {
            if (col.length >= SIZE) return;
            const { me, them } = place(mine, theirs, c, v);
            const gain = columnScore(me[c]) - columnScore(col);
            const taken = columnScore(theirs[c]) - columnScore(them[c]);
            // Keep a free slot where a high pair could land later; fill near-full columns with low dice
            const shape = col.length === SIZE - 1 && !col.includes(v) ? -v * 0.3 : 0;
            const score = gain + taken * 1.1 + shape + Math.random() * (3 / care);
            if (!best || score > best.score) best = { c, score };
        });
        return best ? best.c : -1;
    }

    /* Does the regular accept your double? `lead` = your score minus its own. It plays on while
       the match is close, and mostly concedes (leaving you the pot as it stands) when well behind. */
    function botAccepts(lead, nerve = Math.random()) {
        return lead <= 8 || nerve < 0.25;
    }

    /* Where things lie (units of the table, stage.js): the two boards face each other, yours nearer.
       A column fills from the middle of the table outwards. */
    const PLACES = {
        wide: { pitch: 1.25, you: -1.45, bot: 3.65, hand: [3.9, -1.3], theirs: [-3.9, 3.4], pot: [4.2, 2.1], label: [0, -1.1], die: 0.85 },
        tall: { pitch: 1.42, you: -2.45, bot: 3.25, hand: [4.05, -0.9], theirs: [4.05, 1.6], pot: [-4.4, 0.4], label: [0, -1.45], die: 0.96, coin: 0.7 },
    };
    const RIM = 0.35;       // the top of the boards

    function mount(ctx) {
        const { esc, dice: D, bank, stage } = ctx;
        const sit = () => ({ ...ctx.opponents[0], care: 0.8 + Math.random() * 1.2 });
        let bot = sit();
        // Each die keeps its number from the roll to the board, so it can be seen moving there
        const S = { you: [[], [], []], bot: [[], [], []], ids: { you: [[], [], []], bot: [[], [], []] }, turn: 'you', die: 0, id: 0, message: '', over: false };
        let alive = true;
        const timers = [];
        const later = (fn, ms) => timers.push(setTimeout(() => alive && fn(), ms));

        function start() {
            // Each match costs the blind; the winner takes the pot
            if (!bank.ante()) {
                S.over = true;
                S.message = 'You can’t cover the blind. Lower the stakes, or play for fun.';
                render();
                return;
            }
            if (bot.name !== ctx.opponents[0].name) bot = sit();   // a regular who is cleaned out leaves; another sits down
            S.you = [[], [], []]; S.bot = [[], [], []]; S.over = false; S.die = 0;
            S.ids = { you: [[], [], []], bot: [[], [], []] };
            S.turn = Math.random() < 0.5 ? 'you' : 'bot';
            nextTurn();
        }
        function nextTurn() {
            S.die = D.roll(); S.id++;
            S.message = S.turn === 'you' ? 'Your roll. Choose a column.' : `${bot.name} rolls…`;
            render();
            stage.roll(`die-${S.id}`, S.die);
            if (S.turn === 'bot') later(() => {
                const c = botColumn(S.bot, S.you, S.die, bot.care);
                put('bot', c);
            }, PAUSE);
        }
        function put(who, c) {
            const mine = who === 'you' ? S.you : S.bot, theirs = who === 'you' ? S.bot : S.you;
            if (c < 0 || mine[c].length >= SIZE) return;
            const v = S.die;
            const { me, them, knocked } = place(mine, theirs, c, v);
            if (who === 'you') { S.you = me; S.bot = them; } else { S.bot = me; S.you = them; }
            const ids = S.ids[who][c], facing = S.ids[who === 'you' ? 'bot' : 'you'];
            facing[c] = facing[c].filter((_, i) => theirs[c][i] !== v);
            ids.push(S.id);
            const name = who === 'you' ? 'You' : bot.name;
            S.message = `${name} put${who === 'you' ? '' : 's'} a ${v} in the ${['left', 'middle', 'right'][c]} column${knocked ? ` and knock${who === 'you' ? '' : 's'} out ${knocked} of ${who === 'you' ? `${bot.name}’s` : 'your'} dice!` : '.'}`;
            S.die = 0;
            if (isFull(me)) return finish();
            S.turn = who === 'you' ? 'bot' : 'you';
            render();
            later(nextTurn, who === 'you' ? 500 : 700);
        }
        function finish() {
            S.over = true;
            const a = boardScore(S.you), b = boardScore(S.bot);
            const result = a > b ? 'win' : a < b ? 'loss' : 'draw';
            S.message = result === 'win' ? `You win, ${a} to ${b}!` : result === 'loss' ? `${bot.name} wins, ${b} to ${a}.` : `A draw at ${a}.`;
            // A draw splits the pot with the regular; a loss gives it the pot
            ctx.onEnd(result, { share: 2, winners: result === 'win' ? [] : [0] });
            render();
        }
        // Double: one more blind from you. The regular matches it, or concedes the match and the pot.
        function double() {
            if (S.over || S.turn !== 'you' || !S.die || !bank.canRaise()) return;
            const accepts = bank.botCan(0) && botAccepts(boardScore(S.you) - boardScore(S.bot));
            const extra = bank.raise(accepts ? [0] : []);
            if (!extra) return;
            if (accepts) {
                S.message = `You double: ${ctx.coin(extra)} more. ${bot.name} matches it. Choose a column.`;
                return render();
            }
            S.over = true;
            S.message = `You double. ${bot.name} won’t match it and concedes the match.`;
            ctx.onEnd('win', { winners: [] });
            render();
        }

        /* ---------- drawing ---------- */
        function render() {
            if (!alive) return;
            const at = PLACES[stage.view], { pitch } = at, yours = S.turn === 'you' && S.die && !S.over, items = [];
            for (const who of ['bot', 'you']) {
                const out = who === 'you' ? -1 : 1;      // the way a column grows
                items.push({ key: `tray-${who}`, piece: `tray-${stage.view}${who === 'you' ? 0 : 1}`, x: 0, y: at[who], under: true });
                S[who].forEach((col, c) => {
                    const x = (c - 1) * pitch, n = v => col.filter(q => q === v).length;
                    col.forEach((v, r) => items.push({
                        key: `die-${S.ids[who][c][r]}`, piece: `b-${stage.view}${who === 'you' ? 0 : 1}${r}-${v}`, x, y: at[who] + out * (r - 1) * pitch, z: RIM, cls: n(v) > 1 ? `is-pair is-x${n(v)}` : '',
                    }));
                    if (col.length) items.push({ key: `score-${who}-${c}`, html: String(columnScore(col)), x, y: at[who] - pitch * 1.66, z: RIM, cls: 'gt-score' });   // on the near edge of the board
                    if (who === 'you') items.push({
                        key: `col-${c}`, over: true, x, y: at[who] + RIM * 0.75, cls: 'gt-column',
                        flat: `<button type="button" tabindex="-1" data-col="${c}" ${yours && col.length < SIZE ? '' : 'disabled'} aria-label="Column ${c + 1}, ${columnScore(col)} points${col.length < SIZE ? '' : ', full'}"></button>`,
                    });
                });
            }
            if (S.die) {
                const [x, y] = S.turn === 'you' ? at.hand : at.theirs;
                items.push({ key: `die-${S.id}`, piece: `d-${S.die}0`, x, y, s: at.die, from: S.turn === 'you' ? [x + 1, y - 5] : [x, y + 5] });
            }
            stage.sync([...items, ...ctx.pot(...at.pot, { s: at.coin, label: at.label, lines: stage.view === 'tall' })]);
            ctx.seats([{ note: `${boardScore(S.bot)} points`, on: S.turn === 'bot' && !S.over }]);
            ctx.say(S.message);
            ctx.controls(S.over ? '<button type="button" class="gt-button is-main" data-act="again">Play again</button>' : `
                ${[0, 1, 2].map(c => `<button type="button" class="gt-button" data-col="${c}" ${yours && S.you[c].length < SIZE ? '' : 'disabled'}>${['Left', 'Middle', 'Right'][c]}</button>`).join('')}
                ${bank.enabled && bank.raises < bank.maxRaises ? `<button type="button" class="gt-button" data-act="double" ${yours && bank.canRaise() ? '' : 'disabled'} title="${esc(yours && !bank.canRaise() ? bank.raiseWhy() : 'Once a match: add a blind. Your rival matches it or concedes.')}">Double <small>${esc(ctx.coin(bank.blind))}</small></button>` : ''}
                <span class="gt-sum">You have ${boardScore(S.you)}</span>`);
        }
        function act({ act, col }) {
            if (col !== undefined && S.turn === 'you' && S.die && !S.over) put('you', +col);
            else if (act === 'double') double();
            else if (act === 'again') start();
        }
        start();
        return { render, act, destroy() { alive = false; timers.forEach(clearTimeout); } };
    }

    ATH.games.register({
        id: 'knucklebones',
        opponents: 1,
        dice: true,
        blurb: 'Roll, place, multiply — and knock out your rival’s dice.',
        rules: `
            <p>Each player has a board of <b>three columns</b>, three dice deep.</p>
            <p>On your turn you roll one die and place it in a column of your board that is not full. A column scores the sum of its dice, but <b>matching dice multiply</b>: a die that appears twice counts double, three times triple. Two 4s are worth 16, three 5s are worth 45.</p>
            <p>Placing a die also <b>knocks out</b> every die of the same value in your opponent’s facing column.</p>
            <p>The game ends as soon as one board is full. The higher total wins.</p>
            <p>Each match, you and your rival put the blind in the pot. The winner takes it; a draw returns each their stake. Once a match, on your turn, you can <b>double</b>: you add another blind, and your rival must match it or concede the match.</p>`,
        bet: { raises: 1 },   // one double per match
        mount,
        _test: { columnScore, boardScore, place, botColumn, isFull, botAccepts },
    });
})(typeof window !== 'undefined' ? window : globalThis);
