/* =====================================================================
   THE ALTAR OF A TEMPLE  —  Athenaeum.altar (used by altar-table.js and the dashboard)
   ---------------------------------------------------------------------
   Paints an altar from the choices of poi.temple.altar. Nothing is a finished
   picture: images/altars/ holds the parts, in greys, and paint() puts them together.

     altar-<shape>-<state>-<view>   the altar and its floor, all in white, lit three times: by the
                     room, by the candles, by the fire. Six grey pictures one above the other:
                     those three, then what is stone, where the top is, what is floor (the rest
                     is moss and ivy). So any light and any flame can have any colour.
     stone-<material>, floor-<floor>   seen from straight above: the picture, then its second colour
                                       (the sides of the altar take the stone too; a stump, stone-bark)
     cloth-<cloth>-<view>              the same, then its outline
     ring-<ring>, traces-<traces>      round the fire bowl
     cracks-<shape>-<state>-<view>     where the cracks run
     things.json, <thing>.webp         what stands on it and round its foot; <thing>-mask.webp: red = metal,
                                       green = wax, blue = its own colour. The price lists are rendered
                                       where they lie (`near`), the rest from straight before them

   The skulls and bones are real ones: BodyParts3D, © The Database Center for Life Science,
   licensed under CC Attribution 4.0 International (keep this credit, and the one in data/README.md).

   Everything stands either on the altar, inside the edge of every shape, or on the ground, clear of
   it (VIEWS: candles, objects, gifts, prices / around). Keep it so when a place is moved.

   Units are those of the 3D scene: (0, 0) is the middle of the altar, x to the right, y away
   from the reader, z up; the floor is at z = -7. VIEWS has the camera the pictures were
   rendered with: `wide`, and `tall` for a phone held upright, whose altar is deeper than wide.

     look(store, poi, deity)     -> every choice, with what the ready-made altar (enum altarStyle)
                                    gives where the place says nothing. deity: the id of the god whose
                                    symbol it bears; none = no symbol (a sealed god is not to be given away)
     paint(look, view, opts)     -> a canvas. opts: { width, burning,
                                    gifts: [pieces], gone: index of the one offered, still: with its flames }
                                    canvas.gifts[i] = { picture, x, y, w, h } in px of the view
     VIEWS[view].project(x, y, z), .sheet(x, y, z, turn, rise)   a point in px; a flat sheet, as a CSS matrix
   ===================================================================== */
(function (root) {
    const ATH = root.Athenaeum = root.Athenaeum || {};
    const DIR = 'images/altars/';
    const isColour = c => /^#[0-9a-f]{6}$/i.test(c || '');

    /* ---------- the choices ---------- */
    const COLOURS = ['stone', 'vein', 'growth', 'floorColour', 'floorColour2', 'signColour', 'metal', 'clothColour', 'trim', 'bowlColour', 'flame', 'wax', 'pricesColour', 'objectsColour'];
    const CHOICES = ['shape', 'state', 'material', 'floor', 'sign', 'ring', 'cloth', 'bowl', 'candles', 'prices', 'traces', 'cracks', 'around', 'light'];
    function look(store, poi, deityId) {
        const temple = (poi && poi.temple) || {}, own = temple.altar || {};
        const styles = store.enumOptions('altarStyle');
        const tier = ATH.market.tierFor(store, { tavern: null }, temple).id;
        const style = styles.find(s => s.id === own.style) || styles.find(s => (s.tiers || []).includes(tier)) || styles[0];
        const deity = store.get(deityId) || {};
        const out = { style: style.id, symbol: deity.symbol || '', picture: deity.portrait || '', objects: (own.objects && own.objects.length ? own.objects : style.objects).filter(o => o !== 'none') };
        for (const k of CHOICES) out[k] = own[k] || style[k] || 'none';
        for (const k of COLOURS) out[k] = isColour(own[k]) ? own[k] : style[k];
        // The god's own colour for a cloth left to the temple's wealth: a dye, not a light
        if (!isColour(own.clothColour) && !own.style && isColour(deity.colour)) out.clothColour = '#' + [1, 3, 5].map(i => Math.round(parseInt(deity.colour.slice(i, i + 2), 16) * 0.5 + 24).toString(16).padStart(2, '0')).join('');
        return out;
    }

    // What can be offered: [{ name, desc, price, piece, verb }], five at most, then a coin
    function offerings(store, poi) {
        const temple = poi.temple, mult = ATH.market.tierFor(store, { tavern: null }, temple).mult, pieces = store.enumOptions('offeringPiece');
        const chosen = ((temple.altar || {}).offerings || []).map(id => store.get(id)).filter(Boolean);
        const own = [...(temple.services || []).map(id => store.get(id)).filter(Boolean).map(s => ({ ...s, price: s.basePrice * mult })), ...(temple.customServices || [])].filter(s => s.category === 'offerings');
        const list = chosen.length ? chosen : own.length ? own : store.all('templeService').filter(s => s.category === 'offerings');
        const coin = { name: 'A coin', desc: 'Whatever you can spare.', piece: 'coins' };
        return [...list.slice(0, 5), coin].map(s => {
            const piece = pieces.find(p => p.id === s.piece) || pieces.find(p => p.id === 'coins'), cp = s.price ?? (s.basePrice || 0) * mult;
            return { name: s.name, desc: s.desc || '', price: cp > 0 ? ATH.tavern.formatPrice(cp) : '', piece: piece.id, verb: piece.verb };
        });
    }

    /* ---------- the camera ---------- */
    const VIEWS = {
        wide: {
            w: 1440, h: 900, at: [0, -0.55, 0], d: 30, lens: 1.125, bleed: 200,
            bowl: [-3.5, 1.25], sign: 3.75, candles: [[-8.8, 1.9, 1], [-7.2, 3.6, 0.62], [9.2, 0.8, 1], [8.3, 3.4, 0.62]],
            gifts: { row: 6, apart: 2.15, y: [-4.15] }, cloth: -4.2, prices: [4.15, 0.75, 1.04], half: [11.6, 6.9],
            objects: [[-8.1, -1.5, 0.78], [-0.3, 4.7, 0.72], [8.5, -2, 0.68]], around: [[-17.2, 16.5, 0.85], [17.2, 16.5, -0.85], [-18.8, 3, 0.8], [18.8, 3, -0.8]],
        },
        tall: {
            w: 390, h: 640, at: [0, -0.6, 0], d: 34, lens: 2.5, bleed: 60,
            bowl: [0, 3], sign: 3.2, candles: [[-3.5, 4.9, 0.74], [3.5, 4.9, 0.74], [-4.7, 2.75, 0.55], [4.7, 2.75, 0.55]],
            gifts: { row: 3, apart: 3.3, y: [-2.4, -5.1] }, cloth: -4, prices: null, half: [6.7, 8.3],
            objects: [[-4.75, 0.55, 0.55], [4.75, 0.55, 0.55]], around: [],
        },
    };
    const AHEAD = (n => [0, 16.2 / n, -18.6 / n])(Math.hypot(16.2, 18.6)), UP = [0, -AHEAD[2], AHEAD[1]];
    for (const v of Object.values(VIEWS)) {
        // Where offering i of n lies: each row in the middle of the cloth
        v.gift = (i, n) => { const { row, apart, y } = v.gifts, r = i / row | 0, here = Math.min(row, n - r * row); return [(i % row - (here - 1) / 2) * apart, y[r]]; };
        v.from = v.at.map((a, i) => a - AHEAD[i] * v.d);
        const at = (x, y, z) => {
            const d = [x - v.from[0], y - v.from[1], z - v.from[2]], w = d[1] * AHEAD[1] + d[2] * AHEAD[2];
            return [v.w * v.lens * d[0] + v.w / 2 * w, -v.w * v.lens * (d[1] * UP[1] + d[2] * UP[2]) + v.h / 2 * w, w];
        };
        v.project = (x, y, z = 0) => { const [a, b, w] = at(x, y, z); return { x: a / w, y: b / w, u: v.w * v.lens / w }; };
        // A point of a thing that stands at x, y: the things are drawn flat, without perspective of their own
        v.over = (x, y, [dx, dy, dz], k = 1, z = 0) => { const p = v.project(x, y, z); return { x: p.x + dx * k * p.u, y: p.y - (dy * UP[1] + dz * UP[2]) * k * p.u, u: p.u * k }; };
        // 100 px of the sheet = 1 unit, its top left corner at (x, y); `rise`: how much higher it is one unit further right
        v.sheet = (x, y, z = 0, turn = 0, rise = 0) => {
            const c = Math.cos(turn), s = Math.sin(turn), o = at(x, y, z), less = p => p.map((q, i) => (q - o[i]) / 100);
            const ex = less(at(x + c, y + s, z + rise)), ey = less(at(x + s, y - c, z));
            return `matrix3d(${[ex[0], ex[1], 0, ex[2], ey[0], ey[1], 0, ey[2], 0, 0, 1, 0, o[0], o[1], 0, o[2]].join(',')})`;
        };
    }

    /* ---------- colours, in linear light ---------- */
    const linear = x => Math.pow(x / 255, 2.2);
    const rgb = hex => [1, 3, 5].map(i => linear(parseInt(hex.slice(i, i + 2), 16)));
    const film = x => Math.min(1, x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14));
    const mix = ([r, g, b]) => [0.93 * r + 0.05 * g + 0.02 * b, 0.03 * r + 0.94 * g + 0.03 * b, 0.02 * r + 0.06 * g + 0.92 * b];   // bright colours pale, as on film
    const blank = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
    const pen = canvas => canvas.getContext('2d', { willReadFrequently: true });

    /* ---------- the parts, as layers on the graphics card ---------- */
    const load = name => ATH.recolour.load(name);
    let gl = null, program = null;
    const textures = new Map();
    // `count` pictures of w x h, one above the other in `image` -> a texture of as many layers
    function layers(key, image, count, { w = image.width, h = Math.round(image.height / count), colour = false } = {}) {
        const old = textures.get(key);
        if (old) return old;
        const t = gl.createTexture(), A = gl.TEXTURE_2D_ARRAY, tile = blank(w, h), c = pen(tile), high = image.height / count;
        gl.bindTexture(A, t);
        gl.texStorage3D(A, Math.floor(Math.log2(Math.max(w, h))) + 1, colour ? gl.RGBA8 : gl.R8, w, h, count);
        for (let k = 0; k < count; k++) {
            c.clearRect(0, 0, w, h);
            c.drawImage(image, 0, high * k, image.width, high, 0, 0, w, h);
            gl.texSubImage3D(A, 0, 0, 0, k, w, h, 1, colour ? gl.RGBA : gl.RED, gl.UNSIGNED_BYTE, tile);
        }
        gl.generateMipmap(A);
        gl.texParameteri(A, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(A, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
        gl.texParameteri(A, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
        textures.set(key, t);
        return t;
    }
    // The symbol of the god in its ring, white on black
    async function signOf(look) {
        const n = 1024, sign = blank(n, n), c = pen(sign);
        c.fillRect(0, 0, n, n);
        if (look.ring !== 'none') c.drawImage(await load(`${DIR}ring-${look.ring}.webp`), 0, 0, n, n);
        const i = look.symbol && await load(look.symbol).catch(() => null), size = n * (look.ring === 'none' ? 0.94 : 0.68);
        if (i) c.drawImage(stamp(i, size, '#fff'), (n - size) / 2, (n - size) / 2);
        return sign;
    }
    // A symbol in one colour
    function stamp(image, size, colour) {
        const out = blank(size, size), c = pen(out), k = size / Math.max(image.width, image.height);
        c.drawImage(image, (size - image.width * k) / 2, (size - image.height * k) / 2, image.width * k, image.height * k);
        c.globalCompositeOperation = 'source-in';
        c.fillStyle = colour;
        c.fillRect(0, 0, size, size);
        return out;
    }

    // What the light does: [colour, strength] of the room, and the strength of the candles
    const LIGHTS = {
        candles: { room: ['#a89a84', 0.34], candles: 1 },
        day: { room: ['#fff0d8', 1.35], candles: 0.7 },
        dusk: { room: ['#ffae84', 1.1], candles: 0.85 },
        moon: { room: ['#86a8f0', 1.3], candles: 0.55 },
        window: { room: ['#c8bcae', 0.34], candles: 0.45 },
        gloom: { room: ['#6f7c90', 0.72], candles: 0.85 },
        shaft: { room: ['#b4c0d2', 1.25], candles: 0.8, falls: 1 },
        leaves: { room: ['#ffeebc', 1.55], candles: 0.6, falls: 2 },
        embers: { room: ['#b87c70', 1.15], candles: 1 },
    };
    const GAIN = [0.9, 2.2, 3.2];          // what white stands for in the three lit pictures
    const EXPOSURE = 1.6;
    const INKS = ['stone', 'vein', 'growth', 'floorColour', 'floorColour2', 'signColour', 'clothColour', 'trim'];
    // Every point looks along its own ray: where it meets the top (z = 0) and the floor (z = -7) says which
    // point of the flat sheets it shows
    const SHADER = `#version 300 es
        precision highp float; precision highp sampler2DArray;
        uniform sampler2DArray shape, cracks, stone, side, ground, cloth, sign, traces, glass;
        uniform vec3 eye, ahead, up, inks[8];
        uniform mat3 beams;            // the colours of the room, the candles and the fire
        uniform vec4 frame, seal;      // bleed, width and height of the view, its lens; the symbol: x, y, half size, 0 none 1 inlaid 2 carved 3 painted
        uniform vec3 has, spread;      // cloth, traces, glass: 0 or 1; the cloth: how deep it lies, half its width, half its height
        uniform vec3 body;             // the altar: half its width, half its depth, 1 if it is round
        uniform vec2 kind;             // its cracks: 1 gold, 2 fire; the light: 1 a shaft, 2 through leaves
        uniform vec3 filled;           // the colour of the gold, or of the fire
        uniform float px;
        out vec4 shown;
        float grey(sampler2DArray t, vec2 at, float k) { return texture(t, vec3(at, k)).r; }
        float lit(sampler2DArray t, vec2 at, float k) { return pow(grey(t, at, k), 2.2); }
        vec3 sheet(sampler2DArray t, vec2 at, vec3 one, vec3 two) { return lit(t, at, 0.) * 1.25 * mix(one, two, grey(t, at, 1.)); }
        bool inside(vec2 at) { return at.x > 0. && at.y > 0. && at.x < 1. && at.y < 1.; }
        // Round a point, how much of the stone is the top?
        float topAt(vec2 at) { return smoothstep(.3, .5, texture(shape, vec3(at, 4.), 4.).r / (texture(shape, vec3(at, 3.), 4.).r + .01)); }
        // Where a point is on the picture
        vec2 seenAt(vec3 p) {
            vec3 d = p - eye;
            float w = dot(d, ahead), K = frame.y * frame.w;
            return vec2(frame.x + frame.y / 2. + K * d.x / w, frame.z / 2. - K * dot(d, up) / w) / vec2(frame.y + 2. * frame.x, frame.z);
        }
        float chance(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float noise(vec2 p) {
            vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f);
            return mix(mix(chance(i), chance(i + vec2(1., 0.)), f.x), mix(chance(i + vec2(0., 1.)), chance(i + 1.), f.x), f.y);
        }
        // What of the daylight comes down to a point
        float falls(vec2 p) {
            if (kind.y < .5) return 1.;
            if (kind.y < 1.5) return mix(.3, 1.5, smoothstep(15., 3., length(p * vec2(1., 1.35) + vec2(1.2, 0.))));
            float n = noise(p * .34 + 3.) * .55 + noise(p * .8 + 9.) * .3 + noise(p * 1.9) * .15;
            return mix(.5, 1.75, smoothstep(.42, .66, n));
        }
        void main() {
            vec2 at = vec2(gl_FragCoord.x, px * frame.z - gl_FragCoord.y) / px, whole = at / vec2(frame.y + 2. * frame.x, frame.z);
            float K = frame.y * frame.w;
            vec3 ray = ahead + up * (frame.z / 2. - at.y) / K + vec3((at.x - frame.x - frame.y / 2.) / K, 0., 0.);
            vec2 top = (eye - ray * eye.z / ray.z).xy, low = (eye - ray * (eye.z + 7.) / ray.z).xy;
            float isStone = grey(shape, whole, 3.), isTop = grey(shape, whole, 4.), isFloor = grey(shape, whole, 5.);
            vec3 c = inks[2] * 1.5 * max(0., 1. - isStone - isFloor) + isFloor * sheet(ground, vec2(low.x + 26., 21. - low.y) / vec2(52., 42.), inks[3], inks[4]);
            vec2 on = vec2(top.x + 13., 9.5 - top.y) / vec2(26., 19.);
            float grain = lit(stone, on, 0.) * 1.25;
            vec3 s = sheet(stone, on, inks[0], inks[1]);
            // Under the edge, the side: where the ray meets the front, or the round of the trunk
            vec3 front = eye + ray * (-body.y - eye.y) / ray.y;
            float round = front.x;
            if (body.z > .5) {
                vec2 o = eye.xy / body.xy, d = ray.xy / body.xy;
                float b = dot(o, d) / dot(d, d), q = b * b - (dot(o, o) - 1.) / dot(d, d);
                front = eye + ray * (-b - sqrt(max(0., q)));
                round = atan(front.x / body.x, -front.y / body.y) * body.x * .9;
            }
            float below = smoothstep(-.02, -.2, front.z) * (1. - isTop);
            s = mix(s, sheet(side, vec2(round + 13., 9. - front.z) / vec2(26., 19.), inks[0], inks[1]), below);
            vec2 q = vec2(top.x - seal.x, seal.y - top.y);
            vec2 w = q / seal.z / 2. + .5;
            if (seal.w > 0. && inside(w)) {
                float full = grey(sign, w, 0.) * isTop, above = grey(sign, w - vec2(.0012, .0026), 0.) * isTop;
                if (seal.w > 2.5) s = mix(s, inks[5] * grain * 1.05, full * .86);
                else {
                    s = mix(s, seal.w < 1.5 ? inks[5] * (.5 + .6 * grain) * .8 : s * .42, full);
                    s *= (1. - .75 * max(0., full - above)) * (1. + .35 * max(0., above - full));     // the edge of the cut
                }
            }
            vec2 t = q / vec2(18., 13.) + .5;
            if (has.y > 0. && inside(t)) { vec4 spilt = texture(traces, vec3(t, 0.)); s = mix(s, pow(spilt.rgb, vec3(2.2)), spilt.a * isTop); }
            vec2 f = vec2(top.x, spread.x - top.y) / spread.yz / 2. + .5;
            // the cloth stops where the top does, but lies over a crack: top on both sides
            vec2 by = vec2(1.6 * K / 32. / (frame.y + 2. * frame.x), 0.);
            float level = max(topAt(whole), min(topAt(whole - by), topAt(whole + by)));
            float lies = has.x > 0. && inside(f) ? grey(cloth, f, 2.) : 0., over = lies * level;
            if (has.x > 0. && inside(f)) s *= 1. - .55 * level * grey(cloth, f - vec2(.005, .009), 2.);
            // the cracks of the top: 1 inside, less and less beside them
            float split = kind.x > 0. ? grey(cracks, below > .5 ? seenAt(vec3(front.xy, 0.)) : whole, 0.) * 1.275 * isStone * (1. - lies * (1. - below)) * smoothstep(-5., -1., front.z + (1. - below) * 9.) : 0.;
            float gold = kind.x == 1. ? smoothstep(.95, 1.01, split) : 0.;
            s = mix(s, filled * (.35 + 1.5 * smoothstep(1., 1.2, split) * (.6 + .8 * noise(top * vec2(1.6, 2.4)))), gold);      // it swells in the middle
            c += s * isStone;
            if (over > 0.) c = mix(c, lit(cloth, f, 0.) * 1.35 * mix(inks[6], inks[7], grey(cloth, f, 1.)), over);
            // the cloth hides the pits and the cracks under it, the gold fills them: there the light is read blurred
            float level_ = max(over, gold) * 5.;
            vec3 lights = pow(vec3(texture(shape, vec3(whole, 0.), level_).r, texture(shape, vec3(whole, 1.), level_).r, texture(shape, vec3(whole, 2.), level_).r), vec3(2.2));
            lights.x *= falls(isFloor > .5 ? low - vec2(3., -2.5) : below > .5 ? front.xy + front.z * vec2(.4, -.35) : top);
            float room = lights.x;
            vec3 light = beams * lights;
            if (has.z > 0.) {
                // The window is behind, on the left: its picture lies slanted over the altar and the floor
                vec2 p = isFloor > .5 ? low - vec2(4., 0.) : top, g = vec2((p.x - p.y * .45 + 9.) / 15., (8.5 - p.y) / 17.);
                vec2 soft = smoothstep(vec2(0.), vec2(.09), g) * smoothstep(vec2(0.), vec2(.09), 1. - g);
                vec3 pane = pow(texture(glass, vec3(clamp(g, 0., 1.), 0.)).rgb, vec3(2.2));
                light += max(vec3(0.), mix(vec3(dot(pane, vec3(.33))), pane, 1.9)) * soft.x * soft.y * room * 9.;
            }
            c *= light;
            if (kind.x == 2.) {
                // white-hot in the middle, and its light on the stone beside it
                float deep = smoothstep(1., 1.25, split + .16 * (noise(top * 2.3) - .5)) * (.55 + .7 * noise(top * 4.));
                c += filled * (deep * 2. + pow(min(1., split), 6.) * (.1 + .9 * grain)) + vec3(1., .5, .15) * deep * deep * .5;
            }
            c = mat3(.93, .03, .02, .05, .94, .06, .02, .03, .92) * c;
            shown = vec4(pow(clamp(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0., 1.), vec3(1. / 2.2)), 1.);
        }`;
    function begin() {
        gl = blank(1, 1).getContext('webgl2', { preserveDrawingBuffer: true });
        if (!gl) throw new Error('No WebGL 2 here: the altar cannot be painted');
        program = gl.createProgram();
        for (const [kind, text] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }'], [gl.FRAGMENT_SHADER, SHADER]]) {
            const s = gl.createShader(kind);
            gl.shaderSource(s, text);
            gl.compileShader(s);
            gl.attachShader(program, s);
        }
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
        gl.useProgram(program);
        gl.canvas.addEventListener('webglcontextlost', () => { gl = null; textures.clear(); });
    }

    // One at a time: they share the graphics card
    let last = Promise.resolve();
    const paint = (...args) => last = last.catch(() => {}).then(() => painting(...args));

    async function painting(look, view = 'wide', { width, burning = false, gone = -1, gifts = [], still = false } = {}) {
        if (!gl) begin();
        const V = VIEWS[view], across = V.w + 2 * V.bleed, sheetOf = name => load(`${DIR}${name}.webp`);
        const split = look.cracks !== 'none' && look.state !== 'intact';
        const names = { shape: `altar-${look.shape}-${look.state}-${view}`, stone: `stone-${look.shape === 'stump' ? 'rings' : look.material}`, side: `stone-${look.shape === 'stump' ? 'bark' : look.material}`, ground: `floor-${look.floor}`, cracks: split && `cracks-${look.shape}-${look.state}-${view}`, cloth: look.cloth !== 'none' && `cloth-${look.cloth}-${view}`, traces: look.traces !== 'none' && `traces-${look.traces}` };
        const [shape, stone, side, ground, cracks, cloth, traces] = await Promise.all(Object.values(names).map(n => n && sheetOf(n)));
        const sign = look.sign !== 'none' && await signOf(look), things = await thingsList();
        const glass = look.light === 'window' && look.picture && await load(look.picture).catch(() => null);
        if (!gl) begin();
        const W = Math.round(width || across), H = Math.round(W * V.h / across), px = W / across;
        const light = LIGHTS[look.light] || LIGHTS.candles, noCandles = look.candles === 'none';
        const beams = [rgb(light.room[0]).map(c => c * light.room[1]), rgb('#ffae5e').map(c => c * light.candles * (noCandles ? 0.25 : 1)), rgb(look.flame).map(c => c * (burning ? 0.85 : 0.4))]
            .map((b, k) => b.map(c => c * GAIN[k] * EXPOSURE));

        const used = {
            shape: [names.shape, shape, 6], stone: [names.stone, stone, 2], side: [names.side, side, 2], ground: [names.ground, ground, 2],
            cracks: cracks && [names.cracks, cracks, 1],
            cloth: cloth && [names.cloth, cloth, 3], traces: traces && [names.traces, traces, 1, { colour: true }],
            sign: sign && [`sign ${look.ring} ${look.symbol}`, sign, 1], glass: glass && [`glass ${look.picture}`, glass, 1, { w: 48, h: 72, colour: true }],
        };
        const at = name => gl.getUniformLocation(program, name);
        Object.entries(used).forEach(([name, part], unit) => {
            gl.activeTexture(gl.TEXTURE0 + unit);
            gl.bindTexture(gl.TEXTURE_2D_ARRAY, part ? layers(...part) : null);
            gl.uniform1i(at(name), unit);
        });
        const keys = Object.values(used).map(part => part && part[0]);
        for (const [key, t] of textures) if (!keys.includes(key)) { gl.deleteTexture(t); textures.delete(key); }
        gl.canvas.width = W;
        gl.canvas.height = H;
        gl.viewport(0, 0, W, H);
        gl.uniform3fv(at('eye'), V.from);
        gl.uniform3fv(at('ahead'), AHEAD);
        gl.uniform3fv(at('up'), UP);
        gl.uniformMatrix3fv(at('beams'), false, beams.flat());
        gl.uniform3fv(at('inks'), INKS.flatMap(k => rgb(look[k])));
        gl.uniform4f(at('frame'), V.bleed, V.w, V.h, V.lens);
        gl.uniform4f(at('seal'), ...V.bowl, V.sign, ['none', 'inlaid', 'carved', 'painted'].indexOf(look.sign));
        gl.uniform3f(at('has'), cloth ? 1 : 0, traces ? 1 : 0, glass ? 1 : 0);
        const round = /oval|boulder|stump/.test(look.shape), small = view === 'wide' ? (round ? 0.93 : 1) : (round ? 0.84 : 0.94);      // the cloth, smaller on a round altar
        gl.uniform3f(at('spread'), V.cloth, cloth ? cloth.width / 160 * small : 1, cloth ? cloth.height / 480 * small : 1);
        gl.uniform3f(at('body'), ...V.half, round ? 1 : 0);
        gl.uniform2f(at('kind'), split ? ['none', 'gold', 'fire'].indexOf(look.cracks) : 0, light.falls || 0);
        gl.uniform3fv(at('filled'), rgb(look.cracks === 'fire' ? look.flame : look.metal));
        gl.uniform1f(at('px'), px);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const canvas = blank(W, H), c = canvas.getContext('2d');
        c.drawImage(gl.canvas, 0, 0);

        /* ---------- what stands on it, from the back to the front ---------- */
        // How bright the light is at a point of the top, and of what colour, for the things rendered apart
        const lights = Array.from({ length: 3 }, (_, k) => { const t = pen(blank(184, 90)); t.drawImage(shape, 0, shape.height / 6 * k, shape.width, shape.height / 6, 0, 0, 184, 90); return t.getImageData(0, 0, 184, 90).data; });
        const lightAt = (x, y, z = 0) => {
            const p = V.project(x, y, z), at = Math.round(p.y / V.h * 90) * 184 + Math.round((p.x + V.bleed) / across * 184);
            // the brightest point near it: not the bottom of a crack, nor the moss
            const near = l => Math.max(...[-2, -1, 0, 1, 2].flatMap(a => [-368, 0, 368].map(b => l[(at + a * 2 + b) * 4] || 0)));
            return mix([0, 1, 2].map(j => lights.reduce((sum, l, k) => sum + linear(near(l)) * beams[k][j] * (k ? 0.58 : 0.74), 0))).map(x => Math.min(1.15, film(x) / 0.66));
        };
        // What stands on the floor catches more of the light than the floor; candles have their own
        const onFloor = (name, x, y, z) => lightAt(x, y, z).map((v, j) => Math.min(1.1, Math.max(v * 1.8, name === 'around-candles' ? [1, 0.84, 0.62][j] : 0)));
        // The ground under what stands on it: its shadow, and the light of candles
        const under = (name, x, y, k) => {
            const p = V.project(x, y, -7), r = 2.3 * Math.abs(k) * p.u * px, lit = name === 'around-candles';
            c.save();
            c.translate((p.x + V.bleed) * px, p.y * px);
            c.scale(1, UP[1]);
            const pool = (r, colour, a, mode) => { const g = c.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, `rgba(${colour},${a})`); g.addColorStop(0.6, `rgba(${colour},${a * 0.5})`); g.addColorStop(1, `rgba(${colour},0)`); c.globalCompositeOperation = mode; c.fillStyle = g; c.fillRect(-r, -r, 2 * r, 2 * r); };
            if (lit) pool(r * 1.9, '255,150,70', 0.3, 'lighter');
            pool(r * 1.05, '0,0,0', lit ? 0.45 : 0.6, 'source-over');
            c.restore();
        };
        // -> where it now is, in px of the view
        const put = async ({ name, x, y, z: high = 0, k = 1, own = '#ffffff', symbol }) => {
            const at = things[name], p = V.project(x, y, high), z = at.near ? 1 / at.near : p.u / (at.px || 90) * Math.abs(k);      // near: rendered where it lies; px: how many px a unit takes in its picture
            const picture = await thing(name, [look.metal, look.wax, own], high ? onFloor(name, x, y, high) : lightAt(x, y), at);
            if (symbol) await emblem(picture, at, look.symbol);
            if (high) under(name, x, y, k);
            const spot = { picture, x: p.x - at.ax * z, y: p.y - at.ay * z, w: at.w * z, h: at.h * z };
            c.save();
            c.translate((p.x + V.bleed) * px, 0);
            if (k < 0) c.scale(-1, 1);
            c.drawImage(picture, (spot.x - p.x) * px, spot.y * px, spot.w * px, spot.h * px);
            c.restore();
            return spot;
        };
        const order = [
            ...(look.around === 'none' ? [] : V.around.map(([x, y, k]) => ({ name: `around-${look.around}`, x, y, z: -7, k }))),
            ...(noCandles ? [] : V.candles.map(([x, y, k]) => ({ name: `candles-${look.candles}`, x, y, k: CANDLE[look.candles] * k }))),
            ...look.objects.slice(0, V.objects.length).map((o, i) => ({ name: `object-${o}`, x: V.objects[i][0], y: V.objects[i][1], k: V.objects[i][2], own: look.objectsColour })),
            { name: `fire-${look.bowl}`, x: V.bowl[0], y: V.bowl[1], k: BOWL, own: look.bowlColour },
            ...(V.prices && look.prices !== 'none' ? [{ name: `prices-${look.prices}`, x: V.prices[0], y: V.prices[1], k: V.prices[2], own: look.pricesColour }] : []),
            ...gifts.map((g, i) => ({ name: gone === i ? GONE[g] : `gift-${g}`, x: V.gift(i, gifts.length)[0], y: V.gift(i, gifts.length)[1], k: GIFT[view], own: look.objectsColour, gift: i, symbol: look.symbol && /medal|silver/.test(g) })),
        ].filter(t => t.name).sort((a, b) => (a.z || 0) - (b.z || 0) || b.y - a.y);
        canvas.gifts = [];
        for (const t of order) { const spot = await put(t); if (t.gift >= 0) canvas.gifts[t.gift] = spot; }
        /* ---------- the glow of the fire, and of every flame ---------- */
        const B = V.over(...V.bowl, [0, 0, HEAT[look.bowl]], BOWL);
        const glow = (x, y, r, colour, a) => {
            const g = c.createRadialGradient(x, y, 0, x, y, r);
            g.addColorStop(0, `${colour}${Math.round(a * 255).toString(16).padStart(2, '0')}`);
            g.addColorStop(0.35, `${colour}${Math.round(a * 90).toString(16).padStart(2, '0')}`);
            g.addColorStop(1, `${colour}00`);
            c.fillStyle = g;
            c.fillRect(x - r, y - r, 2 * r, 2 * r);
        };
        c.save();
        c.globalCompositeOperation = 'lighter';
        const coals = things.coals, z = B.u / 90 * px;
        c.drawImage(await embers(look.flame, burning), (B.x + V.bleed) * px - coals.ax * z, B.y * px - coals.ay * z, coals.w * z, coals.h * z);
        glow((B.x + V.bleed) * px, B.y * px, B.u * (burning ? 4.2 : 2.2) * px, look.flame, burning ? 0.42 : 0.2);
        const lit = flames(look, view, things, gifts[gone] === 'candle' ? V.gift(gone, gifts.length) : null);
        for (const f of lit) glow((f.x + V.bleed) * px, (f.y - 0.3 * f.u) * px, f.u * 1.5 * px, '#ffb050', 0.34);
        c.restore();
        // The edges go dark
        const dim = c.createRadialGradient(W / 2, H * 0.52, H * 0.3, W / 2, H * 0.52, Math.hypot(W, H) * 0.52);
        dim.addColorStop(0, 'rgba(6,4,3,0)');
        dim.addColorStop(0.5, 'rgba(6,4,3,.2)');
        dim.addColorStop(1, 'rgba(6,4,3,.88)');
        c.fillStyle = dim;
        c.fillRect(0, 0, W, H);
        if (still) lit.forEach((f, i) => flame(c, (f.x + V.bleed) * px, f.y * px, f.u * px, [0.3, -0.4, 0.5, -0.2][i % 4]));
        return canvas;
    }
    const BOWL = 0.78;      // size of the fire bowls
    const CANDLE = { sticks: 1, pillars: 1, lamps: 0.9, lanterns: 1.02, skulls: 1.05 };   // size
    const HEAT = { brazier: 0.9, basin: 0.88, basket: 0.95, chalice: 1.75, pot: 1.0 };      // height of the coals
    const GIFT = { wide: 0.92, tall: 1 };
    const GONE = { candle: 'gift-candle', incense: 'gift-dish', coins: 'gift-coins' };   // what is left of an offering; nothing of the others

    let list = null;
    const thingsList = () => list = list || fetch(new URL(`../${DIR}things.json`, SCRIPT)).then(r => r.json());
    const SCRIPT = document.currentScript.src;

    // A thing in its colours and in the light that falls on it -> canvas
    async function thing(name, colours, lit, { mask: masked }) {
        const [base, mask] = await Promise.all([load(`${DIR}${name}.webp`), masked ? load(`${DIR}${name}-mask.webp`) : null]);
        const w = base.width, h = base.height, canvas = blank(w, h), c = pen(canvas);
        let m = null;
        if (mask) { c.drawImage(mask, 0, 0); m = c.getImageData(0, 0, w, h).data; c.clearRect(0, 0, w, h); }
        c.drawImage(base, 0, 0);
        const picture = c.getImageData(0, 0, w, h), p = picture.data, tint = colours.map((hex, k) => rgb(hex).map(x => x * [1.45, 1.1, 1.35][k]));
        for (let i = 0; i < p.length; i += 4) {
            if (!p[i + 3]) continue;
            for (let j = 0; j < 3; j++) {
                let x = linear(p[i + j]);
                if (m) { const a = m[i] / 255, b = m[i + 1] / 255, d = m[i + 2] / 255; x *= Math.max(0, 1 - a - b - d) + a * tint[0][j] + b * tint[1][j] + d * tint[2][j]; }
                p[i + j] = 255 * Math.pow(Math.min(1, x * lit[j]), 1 / 2.2);
            }
        }
        c.putImageData(picture, 0, 0);
        return canvas;
    }
    // The god's symbol burnt into an amulet, which lies flat: 90 px to a unit
    async function emblem(picture, { ax, ay }, symbol) {
        const i = await load(symbol).catch(() => null), c = picture.getContext('2d'), r = 0.52 * 90;
        if (!i) return;
        c.setTransform(1, 0, 0, UP[1], ax, ay - 0.12 * UP[2] * 90);
        c.globalAlpha = 0.85;
        c.drawImage(stamp(i, 128, '#150b06'), -r, -r, 2 * r, 2 * r);
    }
    // The coals that glow, in the colour of the flame
    async function embers(flame, burning) {
        const i = await load(`${DIR}coals.webp`), canvas = blank(i.width, i.height), c = pen(canvas);
        c.drawImage(i, 0, 0);
        const picture = c.getImageData(0, 0, i.width, i.height), p = picture.data, hot = heat(flame);
        for (let k = 0; k < p.length; k += 4) { const t = p[k] / 255 * (burning ? 1.15 : 0.75), q = hot(t); p[k] = q[0]; p[k + 1] = q[1]; p[k + 2] = q[2]; }
        c.putImageData(picture, 0, 0);
        return canvas;
    }
    // From nothing to white through the colour of the flame: t 0–1 -> [r, g, b]
    function heat(hex) {
        const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
        return t => { const a = Math.min(1, t * 1.5), w = Math.max(0, t - 0.62) * 1.7; return [r, g, b].map(x => Math.min(255, x * (0.25 + 0.75 * a) * a * (1 + 1.4 * w) + 150 * w * w)); };
    }
    // Every flame that is not the fire: where it stands in px, and how large a unit is there
    // (`candle`: where the candle that was offered stands)
    function flames(look, view, things, candle) {
        const V = VIEWS[view], out = [], add = (name, x, y, k, z) => ((things[name] || {}).flames || []).forEach(([fx, fy, fz, s]) => { const p = V.over(x, y, [fx * Math.sign(k), fy, fz], Math.abs(k), z); out.push({ ...p, u: p.u * s }); });
        if (look.candles !== 'none') V.candles.forEach(([x, y, k]) => add(`candles-${look.candles}`, x, y, CANDLE[look.candles] * k));
        if (look.around === 'candles') V.around.forEach(([x, y, k]) => add('around-candles', x, y, k, -7));
        if (candle) add('gift-candle', ...candle, GIFT[view]);
        return out;
    }

    // A still flame, its foot at x, y; `u` px to a unit. `bend` -1 to 1
    function flame(c, x, y, u, bend = 0, high = 1) {
        const h = 1.05 * u * high, w = 0.17 * u, tip = bend * 0.16 * u;
        const body = (k, colour) => {
            c.beginPath();
            c.moveTo(x, y + 0.06 * u);
            c.bezierCurveTo(x - w * 1.5 * k, y, x - w * 1.15 * k, y - h * 0.42 * k, x + tip * k, y - h * k);
            c.bezierCurveTo(x + w * 1.15 * k, y - h * 0.42 * k, x + w * 1.5 * k, y, x, y + 0.06 * u);
            c.fillStyle = colour;
            c.fill();
        };
        const g = c.createLinearGradient(0, y, 0, y - h);
        g.addColorStop(0, 'rgba(120,120,255,.25)');
        g.addColorStop(0.16, 'rgba(255,150,50,.85)');
        g.addColorStop(0.6, '#ffc060');
        g.addColorStop(1, 'rgba(255,150,40,.55)');
        c.save();
        c.shadowColor = '#ff9a30';
        c.shadowBlur = 0.22 * u;
        body(1, g);
        c.restore();
        body(0.72, 'rgba(255,240,196,.95)');
    }

    ATH.altar = { look, offerings, paint, flames, flame, heat, things: thingsList, VIEWS, COLOURS, HEAT, BOWL };
})(window);
