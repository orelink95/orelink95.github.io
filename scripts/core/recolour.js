/* =====================================================================
   RECOLOUR  —  Athenaeum.recolour(path, colours, width) -> canvas
   ---------------------------------------------------------------------
   The rendered pictures of the site (gaming tables, menus) are painted in
   greys. Each has a mask beside it, <path>-mask.webp, whose red, green and
   blue say how much of the 1st, 2nd and 3rd colour every point takes.
     path     without its extension, from the root of the site
     colours  three '#rrggbb'
     width    shrinks the picture (previews)
   ATH.recolour.dye(path, colours) is for a picture rendered in its own colours
   (the dice): an empty colour leaves its part as it is.
   ===================================================================== */
(function (root) {
    const ATH = root.Athenaeum = root.Athenaeum || {};
    const ROOT = new URL('../../', document.currentScript.src);   // also right from admin_tools/
    const GAIN = [1.5, 1.25, 1.15];                               // the greys are darker than white

    const loaded = new Map();
    const load = path => loaded.get(path) || loaded.set(path, new Promise((ok, no) => {
        const i = new Image();
        i.onload = () => ok(i);
        i.onerror = () => { loaded.delete(path); no(new Error(`Missing picture: ${path}`)); };
        i.src = new URL(path, ROOT).href;
    })).get(path);

    ATH.recolour = async function (path, colours, width) {
        const [base, mask] = await Promise.all([load(`${path}.webp`), load(`${path}-mask.webp`)]);
        const w = width || base.width, h = Math.round(base.height * w / base.width);
        const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
        const c = canvas.getContext('2d', { willReadFrequently: true });
        c.drawImage(mask, 0, 0, w, h);
        const m = c.getImageData(0, 0, w, h).data;
        c.clearRect(0, 0, w, h);
        c.drawImage(base, 0, 0, w, h);
        const picture = c.getImageData(0, 0, w, h), p = picture.data;
        const tint = colours.map((hex, k) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255 * GAIN[k]));
        for (let i = 0; i < p.length; i += 4) {
            const a = m[i], b = m[i + 1], d = m[i + 2], sum = a + b + d;
            if (!p[i + 3] || !sum) continue;
            const full = Math.max(255, sum), rest = 1 - sum / full;
            for (let j = 0; j < 3; j++) p[i + j] *= rest + (a * tint[0][j] + b * tint[1][j] + d * tint[2][j]) / full;
        }
        c.putImageData(picture, 0, 0);
        return canvas;
    };
    ATH.recolour.dye = async function (path, colours) {
        const [base, mask] = await Promise.all([load(`${path}.webp`), load(`${path}-mask.webp`)]);
        const w = base.width, h = base.height, canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
        const c = canvas.getContext('2d', { willReadFrequently: true });
        c.drawImage(mask, 0, 0, w, h);
        const m = c.getImageData(0, 0, w, h).data;
        c.clearRect(0, 0, w, h);
        c.drawImage(base, 0, 0);
        const picture = c.getImageData(0, 0, w, h), p = picture.data, grey = i => p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11;
        colours.forEach((hex, k) => {
            if (!hex) return;
            let sum = 0, n = 0;
            for (let i = 0; i < p.length; i += 4) { sum += m[i + k] * grey(i); n += m[i + k]; }
            const mean = sum / n, rgb = [1, 3, 5].map(j => parseInt(hex.slice(j, j + 2), 16));
            for (let i = 0; i < p.length; i += 4) {
                const part = m[i + k] / 255;
                if (!part) continue;
                // the light and the shadows stay; the brightest points turn white
                const light = grey(i) / mean * 0.85, shine = Math.max(0, light - 1.6) * 90;
                for (let j = 0; j < 3; j++) p[i + j] += (rgb[j] * Math.min(light, 1.6) + shine - p[i + j]) * part;
            }
        });
        c.putImageData(picture, 0, 0);
        return canvas;
    };
    ATH.recolour.load = load;   // path with its extension -> the picture, once loaded
})(window);
