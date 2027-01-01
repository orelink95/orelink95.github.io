/* =====================================================================
   THE NIGHT SKY  —  Athenaeum.nightSky
   ---------------------------------------------------------------------
   The sky of a star reading (scripts/fortune-card.js): the Milky Way, the
   stars, the wheel of a star chart around the sign, the signs next to it, the
   two moons as they stand on the world's date, the hills.

     paint(canvas)   keeps the canvas filled, at its size, from its data-sky: {around: [[name, stars]],
                     moons: [[colour, lit 0–1, waning]]}; the wheel is centred on
                     the .seer-board beside it
     cloud(canvas)   the cloud that covers a sign

   Everything is drawn from the same numbers, so the sky never changes.
   ===================================================================== */
(function (root) {
    const ATH = root.Athenaeum = root.Athenaeum || {};
    const TAU = Math.PI * 2;
    const random = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

    /* ---------- noise ---------- */
    const first = random(9), N = new Float32Array(65536).map(first);
    function smooth(x, y) {
        const i = Math.floor(x), j = Math.floor(y), f = x - i, h = y - j, at = (a, b) => N[((a & 255) + (b & 255) * 256) & 65535];
        const s = f * f * (3 - 2 * f), r = h * h * (3 - 2 * h);
        return (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - r) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * r;
    }
    function noise(x, y, octaves = 5) {
        let sum = 0, a = 0.5;
        for (let k = 0; k < octaves; k++) { sum += a * smooth(x, y); x = x * 2.03 + 17; y = y * 2.03 + 5; a *= 0.5; }
        return sum;
    }
    const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
    const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

    /* ---------- its parts ---------- */
    // The dark, and the Milky Way with its lanes of dust (small, then enlarged: it is all haze)
    function haze(W, H) {
        const step = 2.5, w = Math.ceil(W / step), h = Math.ceil(H / step), wide = Math.max(W, 900);
        const c = canvasOf(w, h), g = c.getContext('2d'), I = g.createImageData(w, h), d = I.data;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const X = x * step / wide, Y = y * step / wide, v = y / h;
            const b = X * 0.62 + Y * 0.9 - 0.62 + 0.1 * (noise(X * 3, Y * 3, 3) - 0.5);
            const band = Math.exp(-((b / 0.14) ** 2));
            let milk = 0;
            if (band > 0.01) {
                const n = noise(X * 7 + 3, Y * 7), fine = noise(X * 16, Y * 16 + 9, 4);
                const dust = Math.max(0, 1 - Math.exp(-(((b + 0.12 * (n - 0.5)) / 0.035) ** 2)) * 1.15 * Math.min(1, n * 1.7));
                milk = band * (0.35 + 0.95 * n) * dust * (0.6 + 0.8 * fine);
            }
            const low = v ** 3.2, i = (y * w + x) * 4;
            d[i] = 7 + 10 * v + low * 52 + milk * 92;
            d[i + 1] = 10 + 15 * v + low * 44 + milk * 84;
            d[i + 2] = 24 + 30 * v + low * 58 + milk * 104;
            d[i + 3] = 255;
        }
        g.putImageData(I, 0, 0);
        return c;
    }
    function star(g, x, y, r, alpha = 1, colour = '255,246,226') {
        const s = g.createRadialGradient(x, y, 0, x, y, r * 5);
        s.addColorStop(0, `rgba(${colour},${alpha})`);
        s.addColorStop(0.16, `rgba(${colour},${alpha * 0.75})`);
        s.addColorStop(0.3, `rgba(${colour},${alpha * 0.16})`);
        s.addColorStop(1, `rgba(${colour},0)`);
        g.fillStyle = s;
        g.fillRect(x - r * 5, y - r * 5, r * 10, r * 10);
    }
    // The engraved wheel of a star chart; u = one unit of the board
    function wheel(g, cx, cy, u) {
        const ring = (r, dash = []) => { g.setLineDash(dash); g.beginPath(); g.arc(cx, cy, r * u, 0, TAU); g.stroke(); g.setLineDash([]); };
        const ray = (a, from, to) => { g.beginPath(); g.moveTo(cx + from * u * Math.cos(a), cy + from * u * Math.sin(a)); g.lineTo(cx + to * u * Math.cos(a), cy + to * u * Math.sin(a)); g.stroke(); };
        g.lineWidth = 1;
        g.strokeStyle = 'rgba(228,202,146,.34)';
        ring(4.05); ring(3.92); ring(2.7, [1, 5]); ring(1.35, [1, 5]);
        for (let i = 0; i < 360; i++) {
            if (u < 60 && i % 5) continue;
            g.strokeStyle = `rgba(228,202,146,${i % 5 ? 0.28 : 0.55})`;
            ray(i * TAU / 360, 3.92, 3.92 - (i % 45 ? i % 15 ? i % 5 ? 0.06 : 0.1 : 0.16 : 0.13));
        }
        g.strokeStyle = 'rgba(228,202,146,.16)';
        for (let i = 0; i < 8; i++) ray((i + 0.5) * TAU / 8, 0.5, 3.76);
    }
    // The signs next to tonight's, faint
    const PLACES = [[-1.85, -2.45], [1.5, 2.4], [1.75, -2.5], [-1.95, 2.3]];
    function signs(g, list, cx, cy, u) {
        const size = u < 60 ? 11 : 15;
        g.font = `italic ${size}px 'IM Fell English', serif`;
        g.textAlign = 'center';
        list.forEach(([name, path], k) => {
            const c = ATH.fortuneCard.constellation(path), [px, py] = PLACES[k];
            const z = Math.min(1.9 / c.w, 1.15 / c.h) * u, at = ([x, y]) => [cx + px * u + x * z, cy + py * u + y * z];
            g.strokeStyle = 'rgba(200,210,235,.25)';
            g.lineWidth = 1;
            for (const [a, b] of c.lines) { g.beginPath(); g.moveTo(...at(c.stars[a])); g.lineTo(...at(c.stars[b])); g.stroke(); }
            for (const s of c.stars) star(g, ...at(s), u < 60 ? 1.2 : 1.8);
            g.fillStyle = 'rgba(214,218,232,.55)';
            g.fillText(name, cx + px * u, cy + py * u + c.h / 2 * z + size * 1.5);
        });
    }
    // A moon of radius r, lit from the side it is waxing to, with its seas and craters
    function moon(g, x, y, r, [colour, lit, waning], dpr) {
        const [R, G, B] = rgb(colour), glow = g.createRadialGradient(x, y, r * 0.8, x, y, r * 4);
        glow.addColorStop(0, `rgba(${R},${G},${B},${0.08 + 0.24 * lit})`);
        glow.addColorStop(1, `rgba(${R},${G},${B},0)`);
        g.fillStyle = glow;
        g.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
        const z = Math.ceil(r * 2 * dpr), c = canvasOf(z, z), m = c.getContext('2d'), I = m.createImageData(z, z), d = I.data;
        const towards = 2 * lit - 1, side = (waning ? -1 : 1) * Math.sqrt(1 - towards * towards);
        const craters = [...Array(16).keys()].map(k => {
            const a = N[k * 7 + 3] * TAU, far = Math.sqrt(N[k * 7 + 4]) * 0.9;
            return [far * Math.cos(a), far * Math.sin(a), 0.05 + N[k * 7 + 5] * 0.15];
        });
        for (let j = 0; j < z; j++) for (let i = 0; i < z; i++) {
            const u = (i + 0.5) / z * 2 - 1, v = (j + 0.5) / z * 2 - 1, q = u * u + v * v;
            if (q > 1) continue;
            const w = Math.sqrt(1 - q);
            let ground = 0.52 + 0.62 * noise(u * 1.6 + 40, v * 1.6 + w + 20);
            for (const [a, b, size] of craters) {
                const far = Math.hypot(u - a, v - b) / size;
                if (far < 1) ground += 0.02 - 0.1 * (1 - far * far); else if (far < 1.25) ground += 0.44 * (1.25 - far);
            }
            const light = Math.max(0, u * side + w * towards) ** 0.55 * ground * 1.1, at = (j * z + i) * 4;
            d[at] = R * light + 20; d[at + 1] = G * light + 23; d[at + 2] = B * light + 40;
            d[at + 3] = 255 * Math.min(1, (1 - Math.sqrt(q)) * r * dpr);
        }
        m.putImageData(I, 0, 0);
        g.drawImage(c, x - r, y - r, r * 2, r * 2);
    }
    function hills(g, W, H) {
        const wide = Math.max(W, 900), rnd = random(77);
        for (const [base, rise, grain, colour, trees] of [[0.9, 0.07, 2.1, '#121a33'], [0.945, 0.055, 3.3, '#0a1020'], [0.985, 0.04, 4.5, '#05070d', true]]) {
            g.fillStyle = colour;
            g.beginPath();
            g.moveTo(0, H);
            for (let x = 0; x <= W; x += 1.5) {
                let y = H * (base - rise * (noise(x / wide * grain * 2 + base * 50, base * 9) - 0.35) * 1.6);
                if (trees) y -= Math.max(0, 1 - Math.abs(x % 9 / 9 - 0.5) * 2.1) * (7 + 6 * N[Math.floor(x / 9) % 999]) * 1.5 + rnd() * 1.2;
                g.lineTo(x, y);
            }
            g.lineTo(W, H);
            g.fill();
        }
    }

    async function draw(canvas) {
        const { around, moons } = JSON.parse(canvas.dataset.sky), dpr = Math.min(2, root.devicePixelRatio || 1);
        const box = canvas.getBoundingClientRect(), board = canvas.parentElement.querySelector('.seer-board').getBoundingClientRect();
        const W = box.width, H = box.height;
        if (!W || !H) return;   // not shown
        await document.fonts.load("italic 20px 'IM Fell English'").catch(() => {});
        canvas.width = W * dpr; canvas.height = H * dpr;
        const g = canvas.getContext('2d'), rnd = random(4242);
        g.scale(dpr, dpr);
        g.imageSmoothingQuality = 'high';
        g.drawImage(haze(W, H), 0, 0, W, H);
        for (let i = 0; i < W * H / 420; i++) {
            star(g, rnd() * W, rnd() * H * 0.94, 0.35 + rnd() ** 7 * 1.5, 0.25 + 0.7 * rnd(), ['255,246,226', '190,210,255', '255,214,170'][Math.floor(rnd() * 3)]);
        }
        const u = board.width / 9.7, cx = board.left - box.left + board.width / 2, cy = board.top - box.top + board.height / 2;
        wheel(g, cx, cy, u);
        signs(g, around, cx, cy, u);
        const narrow = W < 700;
        const places = narrow ? [[W * 0.92, cy - 3.6 * u, 15], [W * 0.08, cy + 4 * u, 11]] : [[W * 0.605, H * 0.13, 42], [W * 0.045 + 20, H * 0.74, 27]];
        moons.slice(0, 2).forEach((m, i) => moon(g, ...places[i], m, dpr));
        hills(g, W, H);
    }

    // Drawn when it is first shown, then again when its size changes
    function paint(canvas) {
        let wait = null, first = true;
        new ResizeObserver(() => { clearTimeout(wait); wait = setTimeout(() => draw(canvas), first ? 0 : 200); first = !canvas.clientWidth; }).observe(canvas);
    }

    // A bank of cloud, thin at its edges
    function cloud(canvas) {
        const w = canvas.width, h = canvas.height, step = 2, c = canvasOf(w / step, h / step), g = c.getContext('2d'), I = g.createImageData(c.width, c.height), d = I.data;
        for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
            const u = x / c.width, v = y / c.height, n = noise(u * 5 + 9, v * 6.5 + 3, 6);
            const inside = 1 - Math.hypot((u - 0.66) / 0.4, (v - 0.56 + 0.1 * Math.sin(u * 5)) / 0.36);
            const a = Math.max(0, Math.min(1, inside * 1.3 + (n - 0.5) * 2.2)), light = noise(u * 9 + 2, v * 12 + 40, 5), i = (y * c.width + x) * 4;
            d[i] = 34 + 62 * light * (1.2 - v); d[i + 1] = 38 + 62 * light * (1.2 - v); d[i + 2] = 62 + 74 * light * (1.2 - v);
            d[i + 3] = 250 * a * a * (3 - 2 * a) * Math.min(1, u * 8, (1 - u) * 8, v * 8, (1 - v) * 8);
        }
        g.putImageData(I, 0, 0);
        canvas.getContext('2d').drawImage(c, 0, 0, w, h);
    }

    ATH.nightSky = { paint, cloud };
})(window);
