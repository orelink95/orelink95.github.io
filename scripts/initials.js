/* Ornamental initials drawn by Initialis (scripts/initialis/: https://github.com/azlen/initialis, MIT licence).
   Nothing of it is loaded before the first call: only a book that has a style of initial (tome.pageInitial) asks.

   ATH.initials (all promises):
     draw(style, letter, px, page)   the address of the picture; page: {dark, paper}. Rejects when it cannot be drawn
     curated()                       the styles picked for the Library
     others(seed)                    as many new ones
     kin(style, seed)                as many that look like it
     fromLink(text)                  the style of an initial shared from initialis.azlen.me
   A style is what differs from the library's own settings, without the letter: plain JSON.
     letterOf(text)                  the letter it can draw (É is drawn as E), or '' */
window.Athenaeum = window.Athenaeum || {};
(function (ATH) {
const HOME = new URL('initialis/', document.currentScript.src).href, SEEDS = [6, 2, 23, 8, 11, 19, 30, 68, 76, 78, 81, 84, 86, 88, 89, 92, 98, 103];
const once = f => { let p; return () => (p = p || f().catch(e => { p = null; throw e; })); };
const lib = once(() => import(`${HOME}lib/initialis.js`));
const defaults = once(() => import(`${HOME}render/src/params.js?v=a8136959`).then(m => m.DEFAULTS));
const breeding = once(async () => {
    const [breed, fonts] = await Promise.all([import(`${HOME}src/breed.js?v=a8136959`), import(`${HOME}render/src/fonts.js?v=a8136959`).then(m => m.fontList()), lib()]);
    return { breed, fonts: breed.fieldFonts(fonts) };
});
const light = P => (P.tKind === 'coral' ? { ...P, tKind: 'none' } : P);   // (that texture takes many seconds without a good graphics card)
async function styleOf(settings) {
    const base = await defaults();
    return Object.fromEntries(Object.entries(settings).filter(([k, v]) => k !== 'text' && v !== base[k]));
}
const letterOf = text => (/^[A-Z]/.exec(String(text || '').trim().normalize('NFD').toUpperCase()) || [''])[0];

const drawn = new Map();
function draw(style, letter, px = 256, { dark = false, paper = '#f3eee3' } = {}) {
    const key = JSON.stringify([style, letter, px, paper]);
    if (!drawn.has(key)) drawn.set(key, (async () => {
        // On a dark page the inks turn to gold, red and blue
        const { render } = await lib(), map = await render({ ...style, text: letter, paper, ...(dark ? { inkA: '#d9b566', inkB: '#c0504a', inkC: '#8fa6cf' } : {}) }, { size: px });
        const c = document.createElement('canvas'); c.width = map.width; c.height = map.height; c.getContext('2d').drawImage(map, 0, 0);
        return c.toDataURL('image/webp', .92);
    })().catch(e => { drawn.delete(key); throw e; }));
    return drawn.get(key);
}
const random = seeds => lib().then(({ random }) => Promise.all(seeds.map(s => random(s).then(light).then(styleOf))));
const curated = once(() => random(SEEDS));
const others = seed => random(SEEDS.map((_, i) => 1000 + seed * 100 + i));
async function kin(style, seed) {
    const { breed, fonts } = await breeding(), full = { ...await defaults(), ...style, text: 'A' };
    return Promise.all(SEEDS.slice(1).map((_, i) => styleOf(light(breed.child(full, full, 2, seed * 100 + i, fonts)))));
}
const fromLink = async text => styleOf(await (await lib()).settings(text));

ATH.initials = { draw, curated, others, kin, fromLink, letterOf };
})(window.Athenaeum);
