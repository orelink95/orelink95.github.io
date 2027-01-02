/* =====================================================================
   FIRE AND SMOKE  —  Athenaeum.fumes(w, h, options) -> fumes
   ---------------------------------------------------------------------
   A small fluid on a grid of w x h cells, for the fire bowl of an altar
   (scripts/altar.js): hot gas enters at the foot, rises, curls and fades.
     options   { width: of the source, in cells; lift; fade: kept at each step;
                 swirl; wind; feed: how much enters }
     fumes.step(feed = 1)    one step
     fumes.picture(tone)     a canvas of w x h; tone(d, height 0–1) -> [r, g, b, a], 0–255
   ===================================================================== */
(function (root) {
    const ATH = root.Athenaeum = root.Athenaeum || {};

    ATH.fumes = function (w, h, { width = 4, lift = 0.05, fade = 0.99, swirl = 0.2, wind = 0, feed = 0.16 } = {}) {
        const n = w * h, grid = () => new Float32Array(n);
        let now = [grid(), grid(), grid()], next = [grid(), grid(), grid()];     // across, down, how dense
        const p = grid(), div = grid(), curl = grid();
        const foot = h - 6, mid = w / 2;
        let time = 0;

        // What was at (x - u, y - v) is now at (x, y)
        function carry(k0, keep) {
            const [u, v] = now, field = now[k0], out = next[k0];
            for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
                const fx = Math.min(w - 1.001, Math.max(0, x - u[i])), fy = Math.min(h - 1.001, Math.max(0, y - v[i]));
                const x0 = fx | 0, y0 = fy | 0, a = fx - x0, b = fy - y0, k = y0 * w + x0;
                out[i] = keep * ((field[k] * (1 - a) + field[k + 1] * a) * (1 - b) + (field[k + w] * (1 - a) + field[k + w + 1] * a) * b);
            }
        }
        function step(much = 1) {
            time++;
            const [u, v, d] = now;
            const sway = Math.sin(time * 0.07) * width * 0.5 + Math.sin(time * 0.19) * width * 0.3;
            for (let y = foot - 5; y < foot + 5; y++) for (let x = 1; x < w - 1; x++) {
                const s = Math.exp(-(((x - mid - sway * (wind ? 1 : 0.2)) / width) ** 2) - ((y - foot) / 3) ** 2) * much, i = y * w + x;
                d[i] += s * feed;
                v[i] -= s * lift * 6;
                u[i] += s * (Math.random() - 0.5) * 0.5;
            }
            for (let y = 1; y < h - 1; y++) for (let i = y * w + 1, end = i + w - 2; i < end; i++) {
                v[i] -= d[i] * lift;
                if (d[i] > 0.02) u[i] += wind * (1 - y / h);
                curl[i] = (v[i + 1] - v[i - 1] - u[i + w] + u[i - w]) / 2;
            }
            // the curls, kept alive
            for (let y = 2; y < h - 2; y++) for (let i = y * w + 2, end = i + w - 4; i < end; i++) {
                const gx = Math.abs(curl[i + 1]) - Math.abs(curl[i - 1]), gy = Math.abs(curl[i + w]) - Math.abs(curl[i - w]), l = Math.hypot(gx, gy) + 1e-4;
                u[i] += swirl * gy / l * curl[i];
                v[i] -= swirl * gx / l * curl[i];
            }
            // nothing is squeezed: the pressure pushes back
            for (let y = 1; y < h - 1; y++) for (let i = y * w + 1, end = i + w - 2; i < end; i++) div[i] = (u[i + 1] - u[i - 1] + v[i + w] - v[i - w]) / 2;
            for (let k = 0; k < 14; k++)
                for (let y = 1; y < h - 1; y++) for (let i = y * w + 1, end = i + w - 2; i < end; i++) p[i] = (p[i - 1] + p[i + 1] + p[i - w] + p[i + w] - div[i]) / 4;
            for (let y = 1; y < h - 1; y++) for (let i = y * w + 1, end = i + w - 2; i < end; i++) {
                u[i] -= (p[i + 1] - p[i - 1]) / 2;
                v[i] -= (p[i + w] - p[i - w]) / 2;
            }
            [0.995, 0.995, fade].forEach((keep, k) => carry(k, keep));
            [now, next] = [next, now];
        }

        const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }), c = canvas.getContext('2d'), image = c.createImageData(w, h);
        function picture(tone) {
            const d = now[2];
            for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
                const t = tone(d[i], 1 - y / h);
                for (let j = 0; j < 4; j++) image.data[i * 4 + j] = t[j];
            }
            c.putImageData(image, 0, 0);
            return canvas;
        }
        return { step, picture, w, h, foot };
    };
})(window);
