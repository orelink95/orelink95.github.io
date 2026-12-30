/* ==========================================================================
   ALCHEMY ENGINE — pure potion logic and bottle drawing.
   No storage, and nothing on the page is touched: everything here takes plain
   data and returns plain data or an SVG string, so the page, the shelf
   thumbnails, the dashboard and Vault cards all draw the same potion from its
   recipe. Only the wax needs a browser (it is painted on a canvas of its own).

   Exposed as window.Alchemy.
   ========================================================================== */
(function (root) {
  "use strict";

  // --- 1. SEEDED PRNG (Mulberry32 + FNV-1a hash) ---------------------------
  function hashSeed(str) {
    str = String(str);
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function createRNG(seedStr) {
    let a = hashSeed(seedStr);
    return function () {
      let t = (a += 0x6D2B79F5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const pick = (arr, rng) => arr[Math.floor(rng() * arr.length)];

  // FNV-1a alone barely moves its high bits when only the tail of the string
  // changes, so comparing raw hashes would favour whichever id sorts a certain
  // way. This finaliser (murmur3's) spreads every input bit over the result.
  function mix32(h) {
    h ^= h >>> 16;
    h = Math.imul(h, 0x85EBCA6B);
    h ^= h >>> 13;
    h = Math.imul(h, 0xC2B2AE35);
    h ^= h >>> 16;
    return h >>> 0;
  }

  // Seeded choice that stays stable when the list grows: every item gets a
  // score from (seed, slot, its own id) and the highest wins. Adding a reagent
  // only changes the potions where the newcomer wins, instead of reshuffling
  // what every existing seed produces (which index-based picking does).
  function seededChoice(items, seedStr, slot) {
    let best = null;
    let bestScore = -1;
    for (const item of items) {
      const score = mix32(hashSeed(`${seedStr}|${slot}|${item.id}`));
      if (score > bestScore || (score === bestScore && best && item.id < best.id)) {
        best = item;
        bestScore = score;
      }
    }
    return best;
  }

  // --- 2. TEXT & VALUE SAFETY ----------------------------------------------
  function esc(str) {
    return String(str ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  // Only #rgb / #rrggbb survive; anything else falls back. Colours end up in
  // SVG attributes and inline styles, so they are never trusted as typed.
  function safeColor(value, fallback) {
    const v = String(value ?? "").trim();
    if (/^#[0-9a-f]{6}$/i.test(v)) return v.toLowerCase();
    if (/^#[0-9a-f]{3}$/i.test(v)) return ("#" + v[1] + v[1] + v[2] + v[2] + v[3] + v[3]).toLowerCase();
    return fallback;
  }

  // Outlines use absolute M, L, H, V, C, Q and Z only (what the engine can measure).
  const isPathData = (d) => typeof d === "string" && d.length > 0 && /^[MLCQHVZ0-9eE\s.,+-]+$/.test(d);
  const str = (v, fallback, max = 400) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : fallback);
  const num = (v, fallback) => (Number.isFinite(Number(v)) && v !== "" && v !== null ? Number(v) : fallback);
  const lastWord = (s) => s.split(" ").slice(-1)[0];

  // --- 3. PALETTES & OPTION LISTS ------------------------------------------
  const WAX_PALETTES = {
    crimson:   { name: "Crimson Sealing Wax", fill: "#8b2635", stroke: "#4a1019", stamp: "#d96b7a" },
    verdigris: { name: "Verdigris Copper",    fill: "#1f5c52", stroke: "#0f332d", stamp: "#66c2b2" },
    gold:      { name: "Imperial Gold",       fill: "#b7882e", stroke: "#5c410f", stamp: "#f7dc6f" },
    obsidian:  { name: "Obsidian Pitch",      fill: "#343b43", stroke: "#0b0d0f", stamp: "#85929e" },
    violet:    { name: "Arcane Violet",       fill: "#4a235a", stroke: "#240f2e", stamp: "#c39bd3" },
    cobalt:    { name: "Sapphire Cobalt",     fill: "#1f4e78", stroke: "#0e263d", stamp: "#7fb3d5" },
    ivory:     { name: "Bone Ivory",          fill: "#d5cbb8", stroke: "#7a705e", stamp: "#5c5242" },
    copper:    { name: "Burnished Bronze",    fill: "#935116", stroke: "#4a2709", stamp: "#f0b27a" },
    emerald:   { name: "Forest Emerald",      fill: "#1d6b3a", stroke: "#0a2c16", stamp: "#8fdc9f" },
    rose:      { name: "Dusk Rose",           fill: "#a8506a", stroke: "#4d1c2b", stamp: "#f7c3d0" },
    silver:    { name: "Moon Silver",         fill: "#8b97a3", stroke: "#39434d", stamp: "#eef4f8" }
  };

  const VELLUM_PALETTES = {
    aged:     { name: "Aged Ochre Vellum",        c1: "#ebe0c9", c2: "#cbb894", border: "#8c7355", ink: "#2b1d0e", sub: "#4a3520" },
    bleached: { name: "Bleached Ivory Parchment", c1: "#f9f6f0", c2: "#e3dccf", border: "#a39887", ink: "#1c1915", sub: "#524a3e" },
    charred:  { name: "Soot-Charred Rag",         c1: "#3a3532", c2: "#221f1d", border: "#6e552c", ink: "#e5be77", sub: "#b89f72" },
    blood:    { name: "Crimson-Stained Hide",     c1: "#d9b8b0", c2: "#9e6b62", border: "#5e241d", ink: "#2b0906", sub: "#4a1510" },
    mold:     { name: "Damp Verdigris Vellum",    c1: "#c5d6cc", c2: "#8aa899", border: "#3b5e4f", ink: "#11261d", sub: "#264739" },
    midnight: { name: "Midnight Velour",          c1: "#1f2430", c2: "#12151c", border: "#85929e", ink: "#d6eaf8", sub: "#85c1e9" },
    sugar:    { name: "Blue Sugar Paper",         c1: "#8ea6bd", c2: "#5f7a94", border: "#22364a", ink: "#0d1a27", sub: "#1c3044" },
    copper:   { name: "Engraved Copper",          c1: "#e2a274", c2: "#a45f35", border: "#4a2210", ink: "#2a1006", sub: "#4a2210" }
  };

  const GLASS_TINTS = {
    clear:  { stroke: "#cfd8dc", fill: "none",    fillOp: "0" },
    smoked: { stroke: "#7f8c8d", fill: "#11171a", fillOp: "0.28" },
    green:  { stroke: "#76d7c4", fill: "#1abc9c", fillOp: "0.14" },
    amber:  { stroke: "#f5b041", fill: "#d68910", fillOp: "0.16" },
    cobalt: { stroke: "#5dade2", fill: "#1b4f72", fillOp: "0.22" },
    amethyst: { stroke: "#b48ae0", fill: "#6a2fa0", fillOp: "0.2" },
    ruby:     { stroke: "#ec7b86", fill: "#a3142a", fillOp: "0.2" },
    opaline:  { stroke: "#e6f1ee", fill: "#d5ece8", fillOp: "0.2" }
  };

  const STAMPS = ["triquetra", "skull", "eye", "sun", "serpent", "moon", "key", "tree", "star", "moth", "hand", "none"];
  const NECKS = ["twine", "chain", "strap", "talisman", "tag", "ribbon", "ivy", "pearls", "feathers", "key", "none"];
  const MOUNTS = ["none", "gilt", "cage", "wicker", "etched", "mended"];
  const LABEL_SHAPES = ["strip", "oval", "plaque", "torn"];
  const STOPPERS = ["cork", "crystal", "brass", "skull", "orb", "moon", "raven", "antler", "amber"];
  // The names shown in the potion maker and the dashboard's brewer.
  const PART_NAMES = {
    stopper: { cork: "Cork bung", crystal: "Cut crystal", brass: "Turned brass cap", skull: "Carved bone skull", orb: "Blown-glass orb", moon: "Silver moon", raven: "Raven's head", antler: "Antler", amber: "Wasp in amber" },
    neck: { twine: "Hemp twine", chain: "Chain & gem", strap: "Buckled leather collar", talisman: "Crow skull & beads", tag: "Hanging tag", ribbon: "Silk ribbon", ivy: "Ivy", pearls: "Pearls", feathers: "Feathers", key: "Old key", none: "Bare glass" },
    stamp: { triquetra: "Triquetra", skull: "Skull", eye: "All-seeing eye", sun: "Sun", serpent: "Ouroboros", moon: "Moon", key: "Key", tree: "Tree", star: "Heptagram", moth: "Moth", hand: "Hand", none: "Unstamped" },
    mount: { none: "None", gilt: "Gilt mount", cage: "Iron cage", wicker: "Wicker", etched: "Engraved stars", mended: "Mended with gold" },
    labelShape: { strip: "Strip", oval: "Oval", plaque: "Plaque", torn: "Torn" },
    glass: { clear: "Clear crystal", smoked: "Smoked glass", green: "Seafoam green", amber: "Apothecary amber", cobalt: "Deep cobalt", amethyst: "Amethyst", ruby: "Ruby", opaline: "Opaline" },
    texture: { gradient: "Smooth blend", layered: "Unmixed layers", suspended: "Gold leaf", marbled: "Marbled", voltaic: "Captive lightning", rainbow: "Prismatic bands", astral: "Starry void", ember: "Molten ember", smoke: "Coiling smoke", pearl: "Mother-of-pearl", crystals: "Grown crystals" }
  };
  const TEXTURES = ["gradient", "layered", "suspended", "marbled", "voltaic", "rainbow", "astral", "ember", "smoke", "pearl", "crystals"];
  const RARITIES = ["common", "uncommon", "rare", "very-rare"];
  const FILL_MIN = 20;
  const FILL_MAX = 92;

  const ALCHEMICAL_GLYPHS = ["🜁", "🜂", "🜃", "🜄", "☿", "🜍", "🜔", "🜚", "☽", "☉", "♂", "♀", "♃", "♄"];
  // Alchemical symbols live in a Unicode block most system fonts lack; the
  // page loads Noto Sans Symbols for them, hence the explicit stacks below.
  const FONT_DISPLAY = "'Noto Serif', Georgia, serif";
  const FONT_MONO = "Manrope, 'Segoe UI', sans-serif";
  const FONT_GLYPH = "'Noto Sans Symbols', 'Noto Sans Symbols 2', 'Segoe UI Symbol', 'Noto Serif', serif";

  function defaultLabelGlyphs(seedStr) {
    const rng = createRNG(seedStr + ":glyphs");
    const g1 = pick(ALCHEMICAL_GLYPHS, rng);
    const g2 = pick(ALCHEMICAL_GLYPHS, rng);
    const g3 = pick(ALCHEMICAL_GLYPHS, rng);
    return `✦ ${g1} · ${g2} · ${g3} ✦`;
  }

  // --- 4. DATA NORMALISATION -----------------------------------------------
  // The data files are edited by hand (and soon through the dashboard), so a
  // missing field must never crash the page: every record is completed with
  // safe defaults, and records without an id or name are dropped.
  function uniqueById(list) {
    const seen = new Set();
    return list.filter((x) => (seen.has(x.id) ? false : (seen.add(x.id), true)));
  }

  function normaliseVessels(raw) {
    const list = (Array.isArray(raw) ? raw : []).filter(
      (v) => v && typeof v.id === "string" && v.id && isPathData(v.glass)
    ).map((v) => ({
      id: v.id,
      name: str(v.name, v.id, 80),
      slots: num(v.slots, 1),
      // flat-sided glass: straight label, facet lines instead of round shading
      faceted: v.faceted === true,
      // one closed outline; the hollow inside is derived from it when drawing
      glass: v.glass
    }));
    return uniqueById(list);
  }

  // Rarity ladder (2024 DMG) and what each step is worth / how hard it is to brew.
  // Value is the DMG magic item value halved, as for every consumable.
  const RARITY_RANK = { common: 0, uncommon: 1, rare: 2, "very-rare": 3 };
  const BASE_VALUE = [50, 200, 2000, 20000];
  const BASE_DC = [8, 11, 14, 17]; // before reagent and reaction adjustments
  const rarityLabel = (r) => String(r).replace("-", " ");

  const KITS = { alchemist: "Alchemist's Supplies", herbalism: "Herbalism Kit", poisoner: "Poisoner's Kit" };
  const REACTION_KINDS = ["boon", "bane", "quirk"];
  const DEFAULT_USE = "As a Bonus Action, you can drink it or administer it to a creature within 5 feet of you.";

  const tagId = (v) => (typeof v === "string" ? v.trim().toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 30) : "");

  function normaliseTag(t) {
    if (!t || !tagId(t.id)) return null;
    const id = tagId(t.id);
    return {
      id,
      name: str(t.name, id.charAt(0).toUpperCase() + id.slice(1), 30),
      glyph: str(t.glyph, "", 4),
      description: str(t.description, "", 300)
    };
  }

  function normaliseSolvent(s) {
    if (!s || typeof s.id !== "string" || !s.id || !str(s.name, "")) return null;
    return {
      id: s.id,
      name: str(s.name, s.id, 80),
      tag: tagId(s.tag) || "luminous",
      viscosity: str(s.viscosity, "thin", 60),
      shelfLife: str(s.shelfLife, "6 months", 60),
      smell: str(s.smell, "sharp herbs and minerals", 120),
      taste: str(s.taste, "", 120),
      dcMod: num(s.dcMod, 0),
      lore: str(s.lore, "", 400)
    };
  }

  function normaliseActive(a) {
    if (!a || typeof a.id !== "string" || !a.id || !str(a.name, "")) return null;
    const name = str(a.name, a.id, 80);
    return {
      id: a.id,
      name,
      epithet: str(a.epithet, `of ${lastWord(name)}`, 60),
      form: str(a.form, "Draught", 30),
      code: str(a.code, `${name.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase().padEnd(3, "X")}-00`, 12),
      biome: str(a.biome, "Uncharted Wilds", 80),
      tag: tagId(a.tag) || "luminous",
      rarity: RARITIES.includes(a.rarity) ? a.rarity : "common",
      color: safeColor(a.color, "#e67e22"),
      texture: TEXTURES.includes(a.texture) ? a.texture : "gradient",
      kit: Object.hasOwn(KITS, a.kit) ? a.kit : "alchemist",
      dcMod: num(a.dcMod, 0),
      lore: str(a.lore, "", 400),
      // DM-only text: may be absent where mechanics are not published
      effect: str(a.effect, "", 900)
    };
  }

  function normaliseCatalyst(c) {
    if (!c || typeof c.id !== "string" || !c.id || !str(c.name, "")) return null;
    const name = str(c.name, c.id, 80);
    const out = {
      id: c.id,
      name,
      prefix: str(c.prefix, name.split(" ")[0], 40),
      tag: tagId(c.tag) || "luminous",
      rarity: RARITIES.includes(c.rarity) ? c.rarity : "common",
      color: safeColor(c.color, "#8e44ad"),
      dcMod: num(c.dcMod, 0),
      lore: str(c.lore, "", 400),
      modifier: str(c.modifier, "", 900)
    };
    // `form` in the site's data files, `deliveryOverride` in the first draft's
    const delivery = str(c.form, "", 30) || str(c.deliveryOverride, "", 30);
    if (delivery) out.deliveryOverride = delivery;
    // A stabilizing catalyst stops every reaction between the reagents.
    if (c.stabilizes === true) out.stabilizes = true;
    return out;
  }

  // A reaction fires when two reagents' tags meet (the active principle with
  // the solvent, and with the catalyst), or when all three share one tag (a
  // triad, which replaces the pair reactions). Tags are compared unordered.
  const reactionKey = (tags) => tags.slice().sort().join("+");

  // Written either as { tags: [a, b] } / { tags: [a, a, a] }, or as the site's
  // records: { first, second, triad }.
  function normaliseReaction(r) {
    if (!r) return null;
    const given = Array.isArray(r.tags) ? r.tags
      : r.triad === true ? [r.first, r.first, r.first]
      : [r.first, r.second];
    if (given.length < 2 || given.length > 3) return null;
    const tags = given.map(tagId);
    if (tags.some((t) => !t)) return null;
    if (tags.length === 3 && new Set(tags).size !== 1) return null; // a triad is three of one tag
    // The effect is DM-only text and may be absent; the reaction still counts
    // (it shapes the bottle, the value and the craft DC).
    const effect = str(r.effect, "", 900);
    const kind = REACTION_KINDS.includes(r.kind) ? r.kind : "bane";
    return {
      tags,
      kind,
      name: str(r.name, kind === "boon" ? "Synergy" : kind === "bane" ? "Adverse Reaction" : "Oddity", 60),
      effect,
      // Craft DC added, and multiplier on the market value
      dc: num(r.dc, kind === "bane" ? 2 : kind === "boon" ? 1 : 0),
      value: Math.min(3, Math.max(0.1, num(r.value, kind === "boon" ? 1.2 : kind === "bane" ? 0.8 : 1)))
    };
  }

  // The draft's format: { "tagA+tagB": "NAME: what happens" }, always a clash.
  function legacyClashes(obj) {
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return [];
    return Object.entries(obj).map(([key, text]) => {
      if (typeof text !== "string") return null;
      const m = text.match(/^\s*([A-Z][A-Z' &-]+):\s*(.+)$/s);
      const name = m ? m[1].toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : "";
      return { tags: key.split("+"), kind: "bane", name, effect: m ? m[2] : text };
    });
  }

  function normaliseForm(f) {
    const name = f && (str(f.name, "", 30) || str(f.form, "", 30));
    if (!name) return null;
    return { id: name, name, use: str(f.use, DEFAULT_USE, 400) };
  }

  function normaliseReagents(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const list = (arr, fn) => uniqueById((Array.isArray(arr) ? arr : []).map(fn).filter(Boolean));
    // One reaction per tag combination: the first listed wins.
    const seen = new Set();
    const reactions = [...(Array.isArray(src.reactions) ? src.reactions : []), ...legacyClashes(src.clashes)]
      .map(normaliseReaction)
      .filter((r) => r && !seen.has(reactionKey(r.tags)) && seen.add(reactionKey(r.tags)));
    return {
      tags: list(src.tags, normaliseTag),
      forms: list(src.forms, normaliseForm).map(({ name, use }) => ({ name, use })),
      solvents: list(src.solvents, normaliseSolvent),
      actives: list(src.actives, normaliseActive),
      catalysts: list(src.catalysts, normaliseCatalyst),
      reactions,
      oddities: (Array.isArray(src.oddities) ? src.oddities : []).map((o) => str(o, "", 300)).filter(Boolean)
    };
  }

  // --- 5. STUDIO SETTINGS (the cosmetic overrides) -------------------------
  const DEFAULT_STUDIO = Object.freeze({
    showSeal: true,
    showLabel: true,
    wax: "auto",
    stamp: "auto",
    neck: "auto",
    vellum: "auto",
    glass: "auto",
    stopper: "auto",
    mount: "auto",
    labelShape: "auto",
    texture: "auto",
    fillOverrideActive: false,
    fillValue: 65,
    colorEnable: false,
    col1: "#e74c3c",
    col2: "#f39c12",
    labelText: "",
    labelSub: ""
  });

  function normaliseStudio(raw) {
    const s = raw && typeof raw === "object" ? raw : {};
    const choice = (v, allowed) => (v === "auto" || allowed.includes(v) ? v : "auto");
    const fill = Math.round(num(s.fillValue, DEFAULT_STUDIO.fillValue));
    return {
      showSeal: s.showSeal !== false,
      showLabel: s.showLabel !== false,
      wax: choice(s.wax, Object.keys(WAX_PALETTES)),
      stamp: choice(s.stamp, STAMPS),
      neck: choice(s.neck, NECKS),
      vellum: choice(s.vellum, Object.keys(VELLUM_PALETTES)),
      glass: choice(s.glass, Object.keys(GLASS_TINTS)),
      stopper: choice(s.stopper, STOPPERS),
      mount: choice(s.mount, MOUNTS),
      labelShape: choice(s.labelShape, LABEL_SHAPES),
      texture: choice(s.texture, TEXTURES),
      fillOverrideActive: Boolean(s.fillOverrideActive),
      fillValue: Math.min(FILL_MAX, Math.max(FILL_MIN, fill)),
      colorEnable: Boolean(s.colorEnable),
      col1: safeColor(s.col1, DEFAULT_STUDIO.col1),
      col2: safeColor(s.col2, DEFAULT_STUDIO.col2),
      labelText: str(s.labelText, "", 14),
      labelSub: str(s.labelSub, "", 16)
    };
  }

  // --- 6. AUTO-STYLE RESOLVER (driven by tags, rarity & seed) --------------
  function resolveAutoStudio(potion, resolvedTexture) {
    const rng = createRNG(potion.seed + ":autostyle");
    const { tags } = potion;
    const has = (t) => tags.includes(t);
    const hasBane = potion.reactions.some((r) => r.kind === "bane");
    const rank = RARITY_RANK[potion.rarity] || 0;
    const isRare = rank >= 2;
    const isUncommon = rank === 1;

    let waxPool = ["crimson", "copper"];
    if (has("necrotic")) waxPool = ["obsidian", "violet", "ivory"];
    else if (has("corrosive")) waxPool = ["verdigris", "obsidian", "emerald"];
    else if (has("cryogenic")) waxPool = ["cobalt", "ivory", "silver"];
    else if (has("psychoactive")) waxPool = ["violet", "cobalt", "rose"];
    else if (has("arcane")) waxPool = ["violet", "cobalt", "gold", "silver"];
    else if (has("igneous")) waxPool = ["crimson", "copper", "gold"];
    else if (has("verdant")) waxPool = ["verdigris", "copper", "emerald", "rose"];
    else if (isRare) waxPool = ["gold", "violet", "silver"];
    else if (isUncommon) waxPool = ["cobalt", "verdigris", "copper"];

    let stampPool = ["triquetra", "key", "hand"];
    if (has("necrotic")) stampPool = ["skull", "serpent", "moth"];
    else if (has("psychoactive")) stampPool = ["eye", "moon", "hand", "moth"];
    else if (has("arcane")) stampPool = ["eye", "triquetra", "star", "key"];
    else if (has("luminous") || has("igneous")) stampPool = ["sun", "triquetra", "star"];
    else if (has("volatile") || has("corrosive")) stampPool = ["serpent", "skull", "hand"];
    else if (has("verdant")) stampPool = ["tree", "triquetra", "sun"];
    else if (has("cryogenic")) stampPool = ["moon", "star", "triquetra"];

    let stopperPool = ["cork", "cork", "brass", "antler"];
    if (has("necrotic")) stopperPool = ["skull", "raven", "raven", "cork"];
    else if (has("corrosive") || has("volatile")) stopperPool = ["brass", "crystal", "amber"];
    else if (has("psychoactive")) stopperPool = ["moon", "orb", "crystal"];
    else if (isRare || has("luminous") || has("arcane")) stopperPool = ["crystal", "brass", "orb", "moon"];
    else if (has("verdant")) stopperPool = ["cork", "cork", "antler", "amber"];
    else if (isUncommon || has("igneous")) stopperPool = ["brass", "cork", "crystal", "amber"];

    let glassPool = ["clear", "clear", "amber", "green"];
    if (resolvedTexture === "astral" || resolvedTexture === "rainbow") glassPool = ["clear"];
    else if (has("necrotic")) glassPool = ["smoked", "smoked", "clear"];
    else if (has("corrosive")) glassPool = ["green", "amber"];
    else if (has("psychoactive") || has("arcane")) glassPool = ["cobalt", "clear", "amethyst"];
    else if (has("cryogenic")) glassPool = ["cobalt", "clear", "opaline"];
    else if (has("verdant")) glassPool = ["green", "clear", "amber"];
    else if (has("igneous")) glassPool = ["amber", "clear", "ruby"];
    else if (has("viscous") || has("volatile")) glassPool = ["amber", "clear"];
    else if (has("luminous")) glassPool = ["clear", "opaline", "amber"];

    let neckPool = ["twine", "tag", "ribbon"];
    if (has("necrotic")) neckPool = ["talisman", "strap", "feathers"];
    else if (isRare) neckPool = ["chain", "pearls", "key", "ribbon"];
    else if (has("verdant")) neckPool = ["ivy", "ivy", "twine", "tag"];
    else if (hasBane || has("volatile") || has("corrosive")) neckPool = ["strap", "tag", "feathers"];
    else if (has("arcane")) neckPool = ["chain", "tag", "key"];
    else if (isUncommon) neckPool = ["tag", "twine", "chain", "ribbon"];

    let vellumPool = ["aged", "aged", "bleached"];
    if (has("necrotic")) vellumPool = ["charred", "midnight"];
    else if (has("psychoactive") || has("arcane")) vellumPool = ["midnight", "aged", "sugar"];
    else if (has("corrosive") || has("viscous") || has("verdant")) vellumPool = ["mold", "aged"];
    else if (hasBane || has("volatile") || has("igneous")) vellumPool = ["blood", "charred", "aged", "copper"];
    else if (has("cryogenic")) vellumPool = ["sugar", "bleached"];
    else if (has("luminous") || isRare) vellumPool = ["bleached", "aged"];

    // Most bottles stay plain glass; a mount is the exception.
    let mountPool = ["none", "none", "none", "wicker", "mended"];
    if (isRare) mountPool = ["none", "none", "gilt", "etched"];
    else if (has("necrotic")) mountPool = ["none", "none", "cage", "mended"];
    else if (has("volatile") || has("corrosive")) mountPool = ["none", "none", "cage"];
    else if (has("arcane") || has("cryogenic")) mountPool = ["none", "none", "etched"];
    else if (has("verdant")) mountPool = ["none", "none", "wicker"];

    let shapePool = ["strip", "strip", "oval"];
    if (has("necrotic") || hasBane) shapePool = ["torn", "strip", "plaque"];
    else if (isRare) shapePool = ["plaque", "oval"];
    else if (isUncommon) shapePool = ["strip", "oval", "plaque"];

    return {
      wax: pick(waxPool, rng),
      stamp: pick(stampPool, rng),
      stopper: pick(stopperPool, rng),
      glass: pick(glassPool, rng),
      neck: pick(neckPool, rng),
      vellum: pick(vellumPool, rng),
      mount: pick(mountPool, rng),
      labelShape: pick(shapePool, rng)
    };
  }

  // Turns "auto" choices into concrete ones for a given potion.
  function resolveStudio(potion, studioRaw) {
    const s = normaliseStudio(studioRaw);
    const texture = s.texture === "auto" ? potion.active.texture : s.texture;
    const auto = resolveAutoStudio(potion, texture);
    const orAuto = (key) => (s[key] === "auto" ? auto[key] : s[key]);
    return {
      showSeal: s.showSeal,
      showLabel: s.showLabel,
      wax: orAuto("wax"),
      stamp: orAuto("stamp"),
      neck: orAuto("neck"),
      vellum: orAuto("vellum"),
      glass: orAuto("glass"),
      stopper: orAuto("stopper"),
      mount: orAuto("mount"),
      labelShape: orAuto("labelShape"),
      texture,
      fill: s.fillOverrideActive ? s.fillValue / 100 : potion.baseFill,
      col1: s.colorEnable ? s.col1 : potion.active.color,
      col2: s.colorEnable ? s.col2 : potion.catalyst.color,
      labelText: s.labelText,
      labelSub: s.labelSub
    };
  }

  // --- 7. NAMING, RULES & SYNTHESIS ----------------------------------------
  function potionForm(active, catalyst) {
    return catalyst.deliveryOverride || active.form || "Draught";
  }

  function buildPotionTitle(active, catalyst) {
    return `${catalyst.prefix} ${potionForm(active, catalyst)} ${active.epithet}`;
  }

  // The active principle sets the rarity; a catalyst two or more grades
  // above it lifts the potion one step (never above very rare).
  function potionRarity(active, catalyst) {
    let rank = RARITY_RANK[active.rarity] || 0;
    if ((RARITY_RANK[catalyst.rarity] || 0) >= rank + 2) rank = Math.min(3, rank + 1);
    return RARITIES[rank];
  }

  function roundPrice(v) {
    const step = v < 100 ? 5 : v < 1000 ? 10 : v < 10000 ? 50 : 500;
    return Math.max(5, Math.round(v / step) * step);
  }

  function calculateValue(rarity, catalyst, reactions) {
    let value = BASE_VALUE[RARITY_RANK[rarity]] * (1 + 0.1 * (RARITY_RANK[catalyst.rarity] || 0));
    for (const r of reactions) value *= r.value;
    return roundPrice(value);
  }

  // Craft DC on the 2024 scale (10 easy … 25 very hard): the rarity sets the
  // base, each reagent nudges it, and every reaction makes it harder.
  function calculateDC(rarity, solvent, active, catalyst, reactions) {
    const dc = BASE_DC[RARITY_RANK[rarity]] + solvent.dcMod + active.dcMod + catalyst.dcMod
      + reactions.reduce((sum, r) => sum + r.dc, 0);
    return Math.max(5, Math.min(30, Math.round(dc)));
  }

  const reactionIndex = new WeakMap();
  function lookupReaction(reagents, tags) {
    let index = reactionIndex.get(reagents.reactions);
    if (!index) {
      index = new Map(reagents.reactions.map((r) => [reactionKey(r.tags), r]));
      reactionIndex.set(reagents.reactions, index);
    }
    return index.get(reactionKey(tags)) || null;
  }

  function findReactions(reagents, solvent, active, catalyst) {
    if (catalyst.stabilizes) return [];
    const all = [solvent.tag, active.tag, catalyst.tag];
    if (new Set(all).size === 1) {
      const triad = lookupReaction(reagents, all);
      if (triad) return [triad];
    }
    const found = [];
    for (const pair of [[solvent.tag, active.tag], [active.tag, catalyst.tag]]) {
      const r = lookupReaction(reagents, pair);
      if (r && !found.includes(r)) found.push(r);
    }
    return found;
  }

  function synthesize(db, parts, seedStr, words) {
    const { vessel, solvent, active, catalyst } = parts;
    const reagents = db.reagents;
    const rng = createRNG(seedStr);
    const tags = [solvent.tag, active.tag, catalyst.tag];
    const baseFill = 0.46 + rng() * 0.38;

    const reactions = findReactions(reagents, solvent, active, catalyst);
    const banes = reactions.filter((r) => r.kind === "bane");
    const rarity = potionRarity(active, catalyst);
    const brewDC = calculateDC(rarity, solvent, active, catalyst, reactions);
    const form = potionForm(active, catalyst);
    const formEntry = (reagents.forms || []).find((f) => f.name.toLowerCase() === form.toLowerCase());
    const oddities = reagents.oddities || [];
    const oddity = oddities.length ? oddities[hashSeed(seedStr + ":oddity") % oddities.length] : "";

    const sideEffect = reactions.length
      ? reactions.map((r) => `${r.name.toUpperCase()}: ${r.effect}`).join(" ")
      : catalyst.stabilizes
        ? "STABILIZED: The catalyst keeps the reagents from reacting."
        : "STABLE: The reagents don't react with one another.";

    return {
      seed: seedStr,
      words: normaliseWords(words), // the DM's own (section 8): potionTexts() applies them
      title: buildPotionTitle(active, catalyst),
      rarity,
      gpValue: calculateValue(rarity, catalyst, reactions),
      brewDC,
      kit: KITS[active.kit] || KITS.alchemist,
      form,
      use: formEntry ? formEntry.use : DEFAULT_USE,
      vessel,
      solvent,
      active,
      catalyst,
      tags,
      tagNames: tags.map((id) => ((reagents.tags || []).find((t) => t.id === id) || { name: id }).name),
      baseFill,
      reactions,
      // kept for callers of the step-1 engine
      clashes: banes.map((r) => r.effect),
      isSynergy: reactions.some((r) => r.kind === "boon"),
      stabilized: Boolean(catalyst.stabilizes),
      oddity,
      sideEffect
    };
  }

  // A recipe is the four ids. `missing` lists what the current data files no
  // longer contain, so callers can refuse instead of quietly swapping in the
  // first reagent of the list.
  function resolveRecipe(db, recipe) {
    const r = recipe && typeof recipe === "object" ? recipe : {};
    const parts = {
      vessel: db.vessels.find((v) => v.id === r.vessel) || null,
      solvent: db.reagents.solvents.find((s) => s.id === r.solvent) || null,
      active: db.reagents.actives.find((a) => a.id === r.active) || null,
      catalyst: db.reagents.catalysts.find((c) => c.id === r.catalyst) || null
    };
    const missing = Object.keys(parts).filter((k) => !parts[k]).map((k) => `${k} “${r[k] ?? "?"}”`);
    return { parts, missing };
  }

  const recipeOf = (parts) => ({
    vessel: parts.vessel.id,
    solvent: parts.solvent.id,
    active: parts.active.id,
    catalyst: parts.catalyst.id
  });

  const recipeSeed = (recipe) => `${recipe.vessel}:${recipe.solvent}:${recipe.active}:${recipe.catalyst}`;

  function recipeFromSeed(db, seedStr) {
    return {
      vessel: seededChoice(db.vessels, seedStr, "vessel").id,
      solvent: seededChoice(db.reagents.solvents, seedStr, "solvent").id,
      active: seededChoice(db.reagents.actives, seedStr, "active").id,
      catalyst: seededChoice(db.reagents.catalysts, seedStr, "catalyst").id
    };
  }

  // Builds a potion from a recipe; `seedStr` defaults to the recipe itself,
  // `words` are the DM's own texts, if any.
  // Returns null when a reagent or the vessel is unknown.
  function brew(db, recipe, seedStr, words) {
    const { parts, missing } = resolveRecipe(db, recipe);
    if (missing.length) return null;
    return synthesize(db, parts, seedStr || recipeSeed(recipeOf(parts)), words);
  }

  // --- 8. DESCRIPTIONS -----------------------------------------------------
  const TEXTURE_WORDS = {
    gradient: "smooth", layered: "banded", suspended: "flake-strewn", marbled: "veined",
    voltaic: "crackling", rainbow: "prismatic", astral: "star-flecked",
    ember: "smouldering", smoke: "vaporous", pearl: "pearlescent", crystals: "crystal-grown"
  };

  // Light markup only (**bold**, *italic*, line breaks); returns safe HTML.
  const rich = (text) => esc(text)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\*(.+?)\*/g, "<em>$1</em>").replace(/\n/g, "<br>");

  function sensoryText(potion, texture) {
    const { vessel, solvent, active, catalyst } = potion;
    const form = potionForm(active, catalyst).toLowerCase();
    const vesselName = `**${vessel.name.toLowerCase()}**`;
    const body = `${solvent.viscosity}, ${TEXTURE_WORDS[texture] || texture}`;
    const keeps = /^(indefinite|forever|never)/i.test(solvent.shelfLife) ? "indefinitely" : `for ${solvent.shelfLife}`;
    const taste = solvent.taste ? ` It tastes of ${solvent.taste}.` : "";

    if (form === "oil") {
      return `Sealed within a ${vesselName}. A ${body} oil exhaling sharp notes of ${solvent.smell}. It coats a blade or skin cleanly and keeps ${keeps}.`;
    }
    if (form === "inhalant") {
      return `Pressurized inside a ${vesselName}. A ${body} suspension reeking of ${solvent.smell}, which turns to vapour on contact with air. The seal holds ${keeps}.`;
    }
    return `Stoppered within a ${vesselName}. A ${body} ${form} exhaling notes of ${solvent.smell}.${taste} It keeps ${keeps}.`;
  }

  // One plain line for the front of an item card.
  function summaryText(potion, texture) {
    const { vessel, solvent, active, catalyst } = potion;
    const form = potionForm(active, catalyst).toLowerCase();
    return `A ${solvent.viscosity}, ${TEXTURE_WORDS[texture] || texture} ${form} in a ${vessel.name.toLowerCase()}, smelling of ${solvent.smell}.`;
  }

  const KIND_LABEL = { boon: "Synergy", bane: "Adverse reaction", quirk: "Oddity" };

  // --- The DM's own words -------------------------------------------------
  // Every text of a potion can be rewritten by hand (the potion maker's Words
  // tab). `words` holds only what was rewritten: { key: text }, where "-" means
  // "leave it blank", plus `reactions`, a list that replaces the generated one.
  // They are texts only: the bottle, the mark and the rules don't move with them.
  const WORD_KEYS = [
    "title", "type", "rarity", "index", "form", "slots", "tags", "flavour", "oddity",
    "solventName", "solventSub", "solventLore", "activeName", "activeSub", "activeLore",
    "catalystName", "catalystSub", "catalystLore", "use", "effect", "modifier", "stableName", "stableText",
    "value", "valueNote", "dc", "kit", "summary", "cardCatalyst", "weight",
    "indexLabel", "reagentsHeading", "solventRole", "activeRole", "catalystRole", "effectsHeading",
    "useLabel", "effectLabel", "modifierLabel", "reactionsHeading", "valueLabel", "dcLabel", "markLabel", "markNote"
  ];
  const WORD_RARITIES = [...RARITIES, "legendary", "artifact"];

  function normaliseWords(raw) {
    const out = {};
    if (!raw || typeof raw !== "object") return out;
    for (const key of WORD_KEYS) {
      const text = typeof raw[key] === "string" ? raw[key].trim().slice(0, 4000) : "";
      if (text && (key !== "rarity" || WORD_RARITIES.includes(text)) && (key !== "title" || text !== "-")) out[key] = text;
    }
    if (Array.isArray(raw.reactions)) {
      const line = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
      out.reactions = raw.reactions.filter((r) => r && typeof r === "object").slice(0, 12).map((r) => ({
        kind: REACTION_KINDS.includes(r.kind) ? r.kind : "quirk",
        name: line(r.name, 200), between: line(r.between, 200), effect: line(r.effect, 4000)
      }));
    }
    return out;
  }

  // Every text of a potion, the DM's words first. `made` holds the generated
  // ones; both have the keys above and `reactions`.
  function potionTexts(p, studioRaw) {
    const w = normaliseWords(p.words);
    const texture = resolveStudio(p, studioRaw).texture;
    const made = {};
    const T = { made };
    const set = (key, text) => {
      made[key] = String(text || "");
      T[key] = w[key] === undefined ? made[key] : w[key] === "-" ? "" : w[key];
    };
    const gp = (n) => `${n.toLocaleString("en")} gp`;

    set("title", p.title);
    set("type", "Potion");
    set("rarity", p.rarity);
    set("index", p.active.code);
    set("form", p.form);
    set("slots", `${p.vessel.slots} ${p.vessel.slots === 1 ? "slot" : "slots"}`);
    set("tags", [...new Set(p.tagNames)].join(", "));
    set("flavour", sensoryText(p, texture));
    set("oddity", p.oddity);
    set("solventName", p.solvent.name);
    set("solventSub", `${p.solvent.viscosity}, keeps ${p.solvent.shelfLife}`);
    set("solventLore", p.solvent.lore);
    set("activeName", p.active.name);
    set("activeSub", p.active.biome);
    set("activeLore", p.active.lore);
    set("catalystName", p.catalyst.name);
    set("catalystSub", `${rarityLabel(p.catalyst.rarity)} grade`);
    set("catalystLore", p.catalyst.lore);
    set("use", p.use);
    set("effect", p.active.effect);
    set("modifier", p.catalyst.modifier);
    set("stableName", p.stabilized ? "Stabilized" : "Stable");
    set("stableText", p.stabilized ? "The catalyst keeps the reagents from reacting." : "The reagents don't react with one another.");
    made.reactions = p.reactions.map((r) => ({
      kind: r.kind, name: r.name, effect: r.effect,
      between: r.tags.map((id) => p.tagNames[p.tags.indexOf(id)] || id).join(" + ")
    }));
    T.reactions = w.reactions || made.reactions;
    set("value", gp(p.gpValue));
    // a value written as a number also sets the price at a bench
    const own = /^([\d][\d,. ]*?)\s*(gp)?$/i.exec(T.value);
    set("valueNote", `brewed at a bench: ${gp(brewCost(own ? { gpValue: Number(own[1].replace(/[,\s]/g, "")) || 0 } : p))}`);
    set("dc", p.brewDC);
    set("kit", p.kit);
    set("summary", summaryText(p, texture));
    set("cardCatalyst", p.catalyst.prefix);
    set("weight", "0.5 lb.");
    set("indexLabel", "Index");
    set("reagentsHeading", "Tria Prima");
    set("solventRole", "Menstruum · the solvent");
    set("activeRole", "Nigredo · the active principle");
    set("catalystRole", "Fixative · the catalyst");
    set("effectsHeading", "Virtues · DM only");
    set("useLabel", "Use");
    set("effectLabel", `Effect · ${T.activeName}`);
    set("modifierLabel", `Catalyst · ${T.catalystName}`);
    set("reactionsHeading", "Reactions");
    set("valueLabel", "Market value");
    set("dcLabel", "Craft DC");
    set("markLabel", "Brew mark");
    set("markNote", "what a Workbench shows");
    return T;
  }

  // The index code printed on the label and on the hanging tag
  const labelCode = (p) => { const own = p.words && p.words.index; return own && own !== "-" ? own.slice(0, 14) : p.active.code; };

  // What an item card (data/items.json) says of this potion. The body is
  // Markdown and holds the rules: it is what players read once the card is
  // in their Vault, so the DM edits it freely afterwards.
  function cardFields(potion, studioRaw) {
    const T = potionTexts(potion, studioRaw);
    const label = rarityLabel(T.rarity);
    const italic = (text) => (/[*\n]/.test(text) ? text : `*${text}*`);
    const named = (name, text) => (name ? `**${name}.** ${text}` : text);
    const parts = [
      T.use && italic(T.use),
      T.effect,
      T.modifier && named(T.cardCatalyst, T.modifier),
      ...T.reactions.map((r) => r.effect && named(r.name, r.effect)),
      T.oddity && italic(T.oddity)
    ].filter(Boolean);
    return {
      name: T.title,
      type: T.type,
      rarity: label.charAt(0).toUpperCase() + label.slice(1),
      cost: T.value === T.made.value ? `${potion.gpValue} gp` : T.value,
      weight: T.weight,
      summary: T.summary,
      body: parts.join("\n\n")
    };
  }

  // All an item card stores (item.potion): the four ids, the seed, the look,
  // and the DM's words if there are any.
  function potionRecord(potion, studioRaw) {
    const words = normaliseWords(potion.words);
    return {
      seed: potion.seed, recipe: recipeOf(potion), studio: normaliseStudio(studioRaw),
      ...(Object.keys(words).length ? { words } : {})
    };
  }

  function toMarkdown(p, studioRaw) {
    const T = potionTexts(p, studioRaw);
    const reactions = T.reactions.length
      ? T.reactions.map((r) => `\n  * **${r.name}** (${KIND_LABEL[r.kind].toLowerCase()})${r.effect ? `: ${r.effect}` : ""}`).join("")
      : ` ${[T.stableName, T.stableText].filter(Boolean).join(": ")}`;
    const reagent = (name, sub) => (sub ? `${name} (${sub})` : name);
    const line = (label, text) => (text ? `\n* **${label || "—"}:** ${text}` : "");
    return `### ${T.title}
*${[T.type, rarityLabel(T.rarity)].filter(Boolean).join(", ")}*${[T.value, T.dc && `${T.dcLabel} ${T.dc}${T.kit ? ` (${T.kit})` : ""}`].filter(Boolean).map((x) => ` · ${x}`).join("")}`
      + line("Tags", T.tags)
      + line(T.useLabel, T.use)
      + line(T.effectLabel, T.effect)
      + line(T.modifierLabel, T.modifier)
      + `\n* **${T.reactionsHeading || "Reactions"}:**${reactions}`
      + line("Appearance", T.flavour)
      + line("Reagents", [reagent(T.solventName), reagent(T.activeName, T.activeSub), reagent(T.catalystName)].filter(Boolean).join(" + "))
      + line("Oddity", T.oddity);
  }

  // --- 9. COLOUR HELPERS ---------------------------------------------------
  function rgbOf(hex) {
    const h = safeColor(hex, "#888888");
    return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  }

  function mix(a, b, t) {
    const A = rgbOf(a);
    const B = rgbOf(b);
    return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join("");
  }

  const lighten = (c, t) => mix(c, "#ffffff", t);
  const darken = (c, t) => mix(c, "#000000", t);

  // --- 10. VESSEL GEOMETRY -------------------------------------------------
  // A vessel is one outline (`glass`). Everything else is measured from it:
  // the hollow inside (a mask, see renderSVG), where the body starts, how wide
  // it is at any height, and the best band for the label.
  const WALL = 4.5;          // glass thickness, in drawing units
  const NECK_HALF = 15;      // every vessel shares this mouth (see data/vessels.json)
  const LABEL_HEIGHT = 40;

  function flattenPath(d) {
    const tokens = d.match(/[MLCQHVZ]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi) || [];
    const pts = [];
    let i = 0;
    let cmd = "";
    let cx = 0;
    let cy = 0;
    const next = () => Number(tokens[i++]);
    while (i < tokens.length) {
      if (/[A-Za-z]/.test(tokens[i])) cmd = tokens[i++].toUpperCase();
      if (cmd === "Z") continue;
      if (cmd === "M" || cmd === "L") {
        cx = next(); cy = next();
        pts.push([cx, cy]);
        if (cmd === "M") cmd = "L";
      } else if (cmd === "H") {
        cx = next(); pts.push([cx, cy]);
      } else if (cmd === "V") {
        cy = next(); pts.push([cx, cy]);
      } else if (cmd === "C") {
        const x1 = next(), y1 = next(), x2 = next(), y2 = next(), x = next(), y = next();
        for (let s = 1; s <= 16; s++) {
          const t = s / 16, u = 1 - t;
          pts.push([
            u * u * u * cx + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x,
            u * u * u * cy + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y
          ]);
        }
        cx = x; cy = y;
      } else if (cmd === "Q") {
        const x1 = next(), y1 = next(), x = next(), y = next();
        for (let s = 1; s <= 8; s++) {
          const t = s / 8, u = 1 - t;
          pts.push([u * u * cx + 2 * u * t * x1 + t * t * x, u * u * cy + 2 * u * t * y1 + t * t * y]);
        }
        cx = x; cy = y;
      } else {
        i++; // unknown command: skip the token rather than loop forever
      }
    }
    return pts;
  }

  // Nearest glass wall left and right of the centre line (x = 100) at height y.
  function spanAt(poly, y) {
    let left = -Infinity;
    let right = Infinity;
    for (let k = 0; k < poly.length; k++) {
      const [x1, y1] = poly[k];
      const [x2, y2] = poly[(k + 1) % poly.length];
      if (y1 === y2 || y < Math.min(y1, y2) || y > Math.max(y1, y2)) continue;
      const x = x1 + ((y - y1) / (y2 - y1)) * (x2 - x1);
      if (x <= 100 && x > left) left = x;
      if (x >= 100 && x < right) right = x;
    }
    return [left, right];
  }

  const geometryCache = new Map();

  function vesselGeometry(vessel) {
    if (geometryCache.has(vessel.glass)) return geometryCache.get(vessel.glass);
    const poly = flattenPath(vessel.glass);
    let top = Infinity;
    let bottom = -Infinity;
    for (const [, y] of poly) {
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
    // Half-width of the glass at a height (0 outside the vessel).
    const halfAt = (y) => {
      const [l, r] = spanAt(poly, y);
      if (!Number.isFinite(l) || !Number.isFinite(r)) return 0;
      return Math.max(0, Math.min(100 - l, r - 100));
    };

    // The body starts where the glass clearly widens past the neck.
    let bodyTop = Math.min(bottom - 30, 84);
    for (let y = 66; y < bottom - 20; y++) {
      if (halfAt(y) > NECK_HALF + 2.5) { bodyTop = y; break; }
    }
    let maxHalf = 0;
    let maxHalfY = bodyTop;
    for (let y = bodyTop; y <= bottom - 1; y += 2) {
      const h = halfAt(y);
      if (h > maxHalf) { maxHalf = h; maxHalfY = y; }
    }

    // Label: the 40-unit band with the most room, preferring mid-body.
    // It never starts closer than 24 units to the shoulder, which keeps a
    // place for the wax seal above it.
    let best = null;
    for (let y0 = Math.max(bodyTop + 24, 96); y0 <= bottom - 10 - LABEL_HEIGHT; y0 += 2) {
      let minHalf = Infinity;
      for (let y = y0; y <= y0 + LABEL_HEIGHT; y += 2) minHalf = Math.min(minHalf, halfAt(y));
      const score = minHalf - Math.abs(y0 + LABEL_HEIGHT / 2 - 160) * 0.08;
      if (!best || score > best.score) best = { top: y0, minHalf, score };
    }
    if (!best) best = { top: Math.max(bodyTop + 6, bottom - 14 - LABEL_HEIGHT), minHalf: halfAt(bottom - 30) };
    const labelHalf = Math.max(11, Math.min(54, best.minHalf * (vessel.faceted ? 0.9 : 0.86) - 1));

    const geo = {
      top, bottom, bodyTop, maxHalf, maxHalfY, halfAt,
      baseHalf: Math.max(halfAt(bottom - 3), 8),
      label: { top: best.top, bottom: best.top + LABEL_HEIGHT, left: 100 - labelHalf, right: 100 + labelHalf },
      sealY: Math.min(Math.max(bodyTop + 13, 88), best.top - 11)
    };
    geometryCache.set(vessel.glass, geo);
    return geo;
  }

  // Shrinks a line of label text until it fits; textLength then pins the
  // final width so a missing web font cannot make it overflow either.
  function fitText(text, baseSize, charWidthEm, spacing, maxWidth) {
    const chars = Array.from(text).length || 1;
    const natural = chars * (baseSize * charWidthEm + spacing);
    if (natural <= maxWidth) return { size: baseSize, spacing, lengthAttr: "" };
    const scale = Math.max(0.5, maxWidth / natural);
    return {
      size: +(baseSize * scale).toFixed(2),
      spacing: +(spacing * scale).toFixed(2),
      lengthAttr: ` textLength="${maxWidth.toFixed(1)}" lengthAdjust="spacingAndGlyphs"`
    };
  }

  const n1 = (v) => (+v).toFixed(1);

  // SMIL snippets, only emitted for the live preview (opts.animate).
  const twinkle = (on, dur, begin, lo, hi) =>
    on ? `<animate attributeName="opacity" values="${hi};${lo};${hi}" dur="${n1(dur)}s" begin="-${n1(begin)}s" repeatCount="indefinite"/>` : "";

  // --- 11. PAINTER & MATERIALS ---------------------------------------------
  // Light always comes from the upper left. A painter collects the gradients
  // and filters a bottle needs (each once, with its own ids), and hands back
  // url(#…) references. No SVG lighting filters: their relief changes with the
  // size of the picture. `bevel` lights a shape by offsetting it instead.
  const METALS = {
    gold:   { d: "#3a2407", m: "#97671d", l: "#dbab49", h: "#fff1bd" },
    silver: { d: "#1f252d", m: "#707c88", l: "#c0cad3", h: "#ffffff" },
    iron:   { d: "#08090b", m: "#2b3037", l: "#59616b", h: "#aab4bf" },
    wood:   { d: "#25130a", m: "#5b3520", l: "#8f5c38", h: "#c99565" }
  };

  function painter(uid, fine) {
    const defs = [];
    const seen = new Set();
    const ref = (name) => `url(#${name}-${uid})`;
    const put = (name, build) => {
      if (!seen.has(name)) { seen.add(name); defs.push(build(`${name}-${uid}`)); }
      return ref(name);
    };
    const stops = (list) => list.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? "" : ` stop-opacity="${a}"`}/>`).join("");
    const P = {
      defs, ref, put, fine,
      // linear gradient; box = [x1, y1, x2, y2], in the shape's box or (user) in drawing units
      lin: (name, list, box = [0, 0, 1, 0], user = false) => put(name, (id) =>
        `<linearGradient id="${id}"${user ? ' gradientUnits="userSpaceOnUse"' : ""} x1="${box[0]}" y1="${box[1]}" x2="${box[2]}" y2="${box[3]}">${stops(list)}</linearGradient>`),
      rad: (name, list, [cx, cy, r] = [0.36, 0.3, 0.75], user = false) => put(name, (id) =>
        `<radialGradient id="${id}"${user ? ' gradientUnits="userSpaceOnUse"' : ""} cx="${cx}" cy="${cy}" r="${r}">${stops(list)}</radialGradient>`),
      // a turned (cylindrical) surface, and a ball, of one material
      cyl: (name, m) => P.lin(name, [[0, m.d], [0.09, m.m], [0.26, m.h], [0.36, m.l], [0.64, m.m], [0.88, m.d], [1, m.m]]),
      ball: (name, m) => P.rad(name, [[0, m.h], [0.22, m.l], [0.6, m.m], [1, m.d]]),
      blur: (s) => put(`blur${String(s).replace(".", "_")}`, (id) =>
        `<filter id="${id}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${s}"/></filter>`),
      clip: (name, d) => put(name, (id) => `<clipPath id="${id}"><path d="${d}"/></clipPath>`),
      // Lit upper-left edge, shaded lower-right one, and (large pictures only)
      // a mottled surface: grain = { f: frequency, c: [r,g,b] 0-1, k, b }.
      bevel: (name, o = {}) => put(name, (id) => {
        const { s = 0.8, d = 0.8, hi = 0.6, lo = 0.6, hc = "#ffffff", lc = "#000000", grain } = o;
        const g = fine && grain
          ? `<feTurbulence type="fractalNoise" baseFrequency="${grain.f}" numOctaves="3" seed="${grain.seed || 3}"/><feColorMatrix values="0 0 0 0 ${grain.c[0]} 0 0 0 0 ${grain.c[1]} 0 0 0 0 ${grain.c[2]} ${grain.k || 4} 0 0 0 ${grain.b || -1.9}"/><feComposite in2="SourceAlpha" operator="in" result="g"/>`
          : "";
        return `<filter id="${id}" x="-25%" y="-25%" width="150%" height="150%" color-interpolation-filters="sRGB">${g}
          <feGaussianBlur in="SourceAlpha" stdDeviation="${s}" result="b"/>
          <feOffset in="b" dx="${d}" dy="${n1(d * 1.25)}" result="o1"/><feComposite in="SourceAlpha" in2="o1" operator="out" result="h"/>
          <feFlood flood-color="${hc}" flood-opacity="${hi}"/><feComposite in2="h" operator="in" result="hh"/>
          <feOffset in="b" dx="${-d}" dy="${n1(-d * 1.25)}" result="o2"/><feComposite in="SourceAlpha" in2="o2" operator="out" result="l"/>
          <feFlood flood-color="${lc}" flood-opacity="${lo}"/><feComposite in2="l" operator="in" result="ll"/>
          <feMerge><feMergeNode in="SourceGraphic"/>${g ? '<feMergeNode in="g"/>' : ""}<feMergeNode in="ll"/><feMergeNode in="hh"/></feMerge></filter>`;
      }),
      // pushes a drawing about with noise: marbling, smoke, ink
      warp: (name, f, scale, seed, blur = 0, octaves = 2) => put(name, (id) =>
        `<filter id="${id}" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="${f}" numOctaves="${octaves}" seed="${seed}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="${scale}" xChannelSelector="R" yChannelSelector="G"/>${blur ? `<feGaussianBlur stdDeviation="${blur}"/>` : ""}</filter>`),
      // a filled area of noise: alpha = k * noise + b, in one colour
      cloud: (name, f, color, k, b, seed, type = "fractalNoise", octaves = 4) => put(name, (id) => {
        const [r, g, bl] = rgbOf(color).map((v) => (v / 255).toFixed(3));
        return `<filter id="${id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="${type}" baseFrequency="${f}" numOctaves="${octaves}" seed="${seed}"/><feColorMatrix values="0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${bl} ${k} 0 0 0 ${b}"/></filter>`;
      })
    };
    return P;
  }

  const mirrored = (svg) => `<g transform="translate(200,0) scale(-1,1)">${svg}</g>`;

  // One turned section between two heights: half-widths h0 → h1, sides bulging
  // by `bulge`, edges curving down by `sag` as seen slightly from above.
  function turned(y0, y1, h0, h1, bulge, fill, stroke, sag = 1.4) {
    const mid = (y0 + y1) / 2;
    const side = (h0 + h1) / 2 + bulge * 2;
    return `<path d="M${n1(100 - h0)},${n1(y0)} Q${n1(100 - side)},${n1(mid)} ${n1(100 - h1)},${n1(y1)} Q100,${n1(y1 + sag * 2)} ${n1(100 + h1)},${n1(y1)} Q${n1(100 + side)},${n1(mid)} ${n1(100 + h0)},${n1(y0)} Q100,${n1(y0 + sag * 2)} ${n1(100 - h0)},${n1(y0)} Z" fill="${fill}" stroke="${stroke}" stroke-width="0.5" stroke-linejoin="round"/>
      <path d="M${n1(100 - h0 + 0.6)},${n1(y0 + 0.5)} Q100,${n1(y0 + sag * 2 + 0.5)} ${n1(100 + h0 * 0.5)},${n1(y0 + sag * 0.8 + 0.4)}" fill="none" stroke="#ffffff" stroke-width="0.5" opacity="0.45"/>`;
  }
  // Vertical flutes around a turned section.
  function flutes(y0, y1, half, n, color, sag = 1.4) {
    let d = "";
    for (let k = 1; k < n; k++) {
      const c = Math.cos((k / n) * Math.PI);
      const x = 100 - c * half;
      const drop = sag * (1 - c * c);
      d += `M${n1(x)},${n1(y0 + drop)} L${n1(x)},${n1(y1 + drop)} `;
    }
    return `<path d="${d}" stroke="${color}" stroke-width="0.8" opacity="0.6"/><path d="${d}" transform="translate(-0.6,0)" stroke="#ffffff" stroke-width="0.35" opacity="0.4"/>`;
  }

  // --- 12. STOPPERS --------------------------------------------------------
  // Drawn around x = 100, plugged into the neck (y 54 to 68).
  function renderStopper(style, rng, P, ink) {
    const { gold, silver, iron } = METALS;
    const plug = (fill) => `<path d="M90,54 L110,54 L108.6,69 Q100,71 91.4,69 Z" fill="${fill}" stroke="#000000" stroke-opacity="0.5" stroke-width="0.5"/>`;

    const cork = (topY) => {
      let pores = "";
      for (let i = 0; i < 26; i++) {
        const y = topY + 4 + rng() * (60 - topY);
        const x = 88.6 + rng() * 22.8;
        const w = 0.5 + rng() * 1.5;
        const h = 0.3 + rng() * 0.7;
        pores += `<ellipse cx="${n1(x)}" cy="${n1(y)}" rx="${n1(w)}" ry="${n1(h)}" fill="#4a2a13" opacity="${n1(0.3 + rng() * 0.35)}"/><path d="M${n1(x - w)},${n1(y + h)} q${n1(w)},0.7 ${n1(w * 2)},0" fill="none" stroke="#f0d3a4" stroke-width="0.3" opacity="0.5"/>`;
      }
      const side = P.lin("cork", [[0, "#5a3519"], [0.14, "#93643a"], [0.3, "#dcb583"], [0.48, "#c0905a"], [0.76, "#8a5a32"], [1, "#4a2a12"]]);
      const mat = P.bevel("cork-mat", { s: 0.7, d: 0.6, hi: 0.35, lo: 0.4, grain: { f: 0.32, c: [0.2, 0.1, 0.03], k: 2.6, b: -1.4 } });
      return `<g filter="${mat}">
          <path d="M86,${topY + 1} Q86.2,${topY} 87.4,${topY} L112.6,${topY} Q113.8,${topY} 114,${topY + 1} L110.6,69 Q100,71.4 89.4,69 Z" fill="${side}"/>
        </g>${pores}
        <ellipse cx="100" cy="${topY + 0.6}" rx="13.9" ry="3" fill="#b98a55"/>
        <ellipse cx="99.6" cy="${topY + 0.2}" rx="13.2" ry="2.5" fill="${P.lin("cork-top", [[0, "#efd3a6"], [0.6, "#d0a470"], [1, "#a87545"]])}"/>
        <path d="M91,${topY + 0.4} h3 M97,${topY + 1.3} h2 M103,${topY - 0.4} h4 M107.6,${topY + 1} h1.6 M99,${topY - 1} h2.4" stroke="#6d4420" stroke-width="0.6" stroke-linecap="round" opacity="0.7"/>`;
    };

    switch (style) {
      case "crystal": {
        // a cut spire: facets listed with how much light each one catches
        const tone = (v) => mix(mix("#12344d", ink, 0.25), "#ffffff", v);
        const F = [
          ["100,5 91,17 96,21", 0.95], ["100,5 96,21 104,21", 0.72], ["100,5 104,21 109,17", 0.4],
          ["91,17 84,29 92,31 96,21", 0.8], ["96,21 92,31 100,34 108,31 104,21", 0.55], ["109,17 104,21 108,31 116,29", 0.24],
          ["84,29 92,31 94,45 90,44", 0.42], ["92,31 100,34 100,47 94,45", 0.9], ["100,34 108,31 106,45 100,47", 0.33], ["108,31 116,29 110,44 106,45", 0.62]
        ];
        const facets = F.map(([p, v]) => `<polygon points="${p}" fill="${tone(v)}" stroke="#ffffff" stroke-width="0.35" stroke-opacity="0.75" stroke-linejoin="round"/>`).join("");
        return `${plug(P.lin("cr-plug", [[0, "#5f8aa3", 0.7], [0.3, "#eaf8ff", 0.75], [0.7, "#7fa9c0", 0.45], [1, "#24465a", 0.7]]))}
          ${turned(49, 54.4, 13, 17, 0.6, P.lin("cr-col", [[0, "#4b7690"], [0.24, "#ffffff"], [0.45, "#a9cbdc"], [0.8, "#3b657d"], [1, "#9cc3d6"]]), "#16303f")}
          ${turned(45, 49, 8.5, 11, -0.6, P.ref("cr-col"), "#16303f")}
          ${facets}
          <polygon points="93,30.6 96.2,22 98.6,22 95,31.4" fill="#ffffff" opacity="0.75"/>
          <polygon points="101,46 101.4,36 103,35.6 102.6,45.6" fill="#ffffff" opacity="0.35"/>
          <path d="M100,5 L91,17 L84,29 L90,44 L100,47 L110,44 L116,29 L109,17 Z" fill="none" stroke="#0e2230" stroke-width="0.7" stroke-linejoin="round" opacity="0.8"/>`;
      }
      case "brass": {
        const c = P.cyl("gold", gold);
        return `${plug("#5a3d10")}
          ${turned(48.6, 55, 20, 20.6, 0.7, c, gold.d, 1.7)}${flutes(50.2, 54, 19.6, 22, gold.d, 1.7)}
          ${turned(44, 48.8, 9.4, 13, -0.8, c, gold.d)}
          ${turned(37.4, 44.2, 11.6, 11.6, 1.7, c, gold.d)}${flutes(38.6, 43.8, 13, 13, gold.d)}
          ${turned(33.4, 37.6, 5.4, 9, -0.9, c, gold.d)}
          <circle cx="100" cy="25" r="9" fill="${P.ball("gold-ball", gold)}" stroke="${gold.d}" stroke-width="0.5"/>
          <path d="M91.2,24.4 Q100,29.6 108.8,24.4 M91.2,26 Q100,31.2 108.8,26" fill="none" stroke="${gold.d}" stroke-width="0.6" opacity="0.7"/>
          <path d="M107,29.6 A8.4 8.4 0 0 1 98,33" fill="none" stroke="#ffd98a" stroke-width="0.8" opacity="0.6" stroke-linecap="round"/>
          <ellipse cx="96.6" cy="20.8" rx="2.5" ry="1.7" transform="rotate(-32 96.6 20.8)" fill="#ffffff" opacity="0.85"/>
          ${turned(13.6, 16.8, 2, 3.2, 0.3, c, gold.d, 0.5)}
          <circle cx="100" cy="11.4" r="2.7" fill="${P.ref("gold-ball")}" stroke="${gold.d}" stroke-width="0.4"/>`;
      }
      case "skull": {
        const bone = P.rad("skull-bone", [[0, "#fffbee"], [0.35, "#eadfc4"], [0.72, "#c0ad86"], [1, "#75603f"]], [0.36, 0.26, 0.82]);
        const mat = P.bevel("bone-mat", { s: 1.1, d: 0.9, hi: 0.5, lo: 0.45, lc: "#3b2712", grain: { f: 0.22, c: [0.36, 0.24, 0.1], k: 1.5, b: -0.86 } });
        const socket = P.rad("socket", [[0, "#050302"], [0.7, "#140c06"], [1, "#4a3319"]], [0.5, 0.4, 0.62]);
        let teeth = "";
        for (let i = 0; i < 8; i++) {
          const x = 92.6 + i * 1.9;
          const h = 4.4 - Math.abs(i - 3.5) * 0.28;
          teeth += `<path d="M${n1(x)},41.8 h1.6 v${n1(h - 0.7)} q-0.8,1.1 -1.6,0 Z" fill="${i === 5 ? "#e2b04a" : i < 4 ? "#f6ecd2" : "#d5c49d"}" stroke="#4a3319" stroke-width="0.35"/>`;
        }
        const half = `
          <path d="M87.4,29 C87.6,25.6 91.6,24.4 95,25.8 C97.6,27 97.8,30.6 96.2,33 C94.4,35.2 90,35 88.4,33.2 C87.4,32 87.2,30.4 87.4,29 Z" fill="${socket}"/>
          <path d="M88.4,33.2 C90,35 94.4,35.2 96.2,33" fill="none" stroke="#fff4d6" stroke-width="0.6" opacity="0.7"/>
          <path d="M87,25.6 C89.4,23 94,23 97.4,25.4" fill="none" stroke="#5e4526" stroke-width="0.8" opacity="0.55" filter="${P.blur(0.5)}"/>
          <path d="M85,34.4 C87,36.4 90,37.2 92,36.8 C91.4,39 91,40.4 90.6,41.4 C89,39.6 86.4,39.8 85.4,37.6 Z" fill="#4f3719" opacity="0.55" filter="${P.blur(0.7)}"/>
          <path d="M82.6,24 C83.6,28 84,30 83.8,33" fill="none" stroke="#4f3719" stroke-width="1.8" opacity="0.4" filter="${P.blur(0.8)}"/>`;
        return `${plug("#5a3d10")}${turned(48, 55, 18, 20, 0.5, P.cyl("gold", gold), gold.d, 1.7)}${flutes(49.6, 54, 18.6, 18, gold.d, 1.7)}
          <g filter="${mat}"><path d="M100,8 C112.4,8 119.4,16.4 119,26.4 C118.8,30.6 117.2,33 116.2,35 C115.6,36.6 115.8,38.4 114.2,39.6 C112.6,40.6 110.8,40.4 110,41.6 L109.2,46.6 C106,49.2 94,49.2 90.8,46.6 L90,41.6 C89.2,40.4 87.4,40.6 85.8,39.6 C84.2,38.4 84.4,36.6 83.8,35 C82.8,33 81.2,30.6 81,26.4 C80.6,16.4 87.6,8 100,8 Z" fill="${bone}"/></g>
          <path d="M91.6,41.6 Q100,43.4 108.4,41.6 L107.8,46.4 Q100,48.6 92.2,46.4 Z" fill="#2a1a0a"/>
          ${half}${mirrored(half)}
          <path d="M100,32.6 C98.4,34.8 96.9,37.6 97.4,38.8 C98.1,39.9 99.4,39.1 100,38.2 C100.6,39.1 101.9,39.9 102.6,38.8 C103.1,37.6 101.6,34.8 100,32.6 Z" fill="${socket}"/>
          ${teeth}
          <path d="M105,8.8 l1.4,3 -1.2,2 2,2.6 -0.8,2.4 1.6,2.2 M106.2,13.8 l3,1.4 1.2,2.2" fill="none" stroke="#3b2712" stroke-width="0.55" stroke-linejoin="round" opacity="0.85"/>
          <path d="M87.6,19.6 C89.8,14.4 94,11.8 98,11.4" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.55" filter="${P.blur(0.7)}"/>`;
      }
      case "orb": {
        const ball = "M100,11 A17 17 0 1 1 99.9,11 Z";
        const clip = P.clip("orb-clip", ball);
        const a = lighten(ink, 0.35);
        return `${plug(P.lin("cr-plug", [[0, "#5f8aa3", 0.7], [0.3, "#eaf8ff", 0.75], [0.7, "#7fa9c0", 0.45], [1, "#24465a", 0.7]]))}
          ${turned(49.4, 54.6, 12, 17, 0.4, P.cyl("gold", gold), gold.d)}${turned(45, 49.6, 8, 10, -0.5, P.cyl("gold", gold), gold.d)}
          <path d="${ball}" fill="${P.rad("orb", [[0, lighten(ink, 0.45)], [0.45, darken(ink, 0.25)], [1, darken(ink, 0.82)]], [0.62, 0.7, 0.75])}"/>
          <g clip-path="${clip}">
            <path d="M80,36 C90,20 108,46 121,20 L121,27 C109,50 92,26 80,43 Z" fill="${a}" opacity="0.85" filter="${P.blur(0.5)}"/>
            <path d="M82,22 C94,12 104,38 120,33 L119,37 C104,44 93,18 81,27 Z" fill="#ffffff" opacity="0.6" filter="${P.blur(0.5)}"/>
            <path d="M88,46 C94,34 108,42 114,28" fill="none" stroke="#e9c46a" stroke-width="1.2" opacity="0.9"/>
            <path d="M86,14 C92,26 106,26 112,14" fill="none" stroke="#e9c46a" stroke-width="0.7" opacity="0.7"/>
            <circle cx="100" cy="28" r="16" fill="none" stroke="#000000" stroke-width="5" opacity="0.4" filter="${P.blur(2)}"/>
            <path d="M112,37 A15 15 0 0 1 96,42.4" fill="none" stroke="#ffffff" stroke-width="1.4" opacity="0.45" stroke-linecap="round" filter="${P.blur(0.5)}"/>
          </g>
          <path d="M88.6,25.4 C89.6,19.6 93.4,16 98.4,15.4 C96,18 92.6,20.6 91.6,25.8 Z" fill="#ffffff" opacity="0.85"/>
          <circle cx="90.4" cy="29.4" r="1" fill="#ffffff" opacity="0.7"/>
          <path d="${ball}" fill="none" stroke="${lighten(ink, 0.6)}" stroke-width="0.6" opacity="0.7"/>`;
      }
      case "moon": {
        const c = P.cyl("silver", silver);
        const cres = "M85.8,13 C84.4,18 84.6,24 87.4,29 C90,34 94.6,37.6 100,37.6 C105.4,37.6 110,34 112.6,29 C115.4,24 115.6,18 114.2,13 C113.6,18.6 112,23.4 108.6,26.6 C106,29 103,30 100,30 C97,30 94,29 91.4,26.6 C88,23.4 86.4,18.6 85.8,13 Z";
        return `${plug("#39424c")}
          ${turned(49, 55, 19.4, 20.4, 0.6, c, silver.d, 1.7)}${flutes(50.6, 54, 19.4, 20, silver.d, 1.7)}
          ${turned(44.6, 49.2, 6, 12, -1.4, c, silver.d)}
          ${turned(40.6, 44.8, 6, 6, 1, c, silver.d, 0.9)}${turned(36.8, 40.8, 2.6, 4, 0, c, silver.d, 0.6)}
          <g transform="rotate(-14 100 24)">
            <g filter="${P.bevel("moon-mat", { s: 0.8, d: 0.9, hi: 0.95, lo: 0.75, grain: { f: 0.16, c: [0.08, 0.1, 0.14], k: 3, b: -1.5 } })}"><path d="${cres}" fill="${P.lin("moon", [[0, "#f4f8fb"], [0.45, "#aab6c1"], [1, "#4c5762"]], [0, 0, 1, 1])}"/></g>
            <g fill="none" stroke="#3a444f" stroke-width="0.45" opacity="0.8"><circle cx="93" cy="31.8" r="1.5"/><circle cx="99" cy="34.6" r="1"/><circle cx="106.4" cy="32" r="1.7"/><circle cx="111.6" cy="26" r="0.9"/><circle cx="88.2" cy="24.6" r="0.9"/></g>
            <circle cx="100" cy="25.4" r="4.4" fill="${P.rad("pearl", [[0, "#ffffff"], [0.35, "#f6ece6"], [0.7, "#c9bcc4"], [1, "#6b6377"]])}"/>
            <circle cx="98.5" cy="23.8" r="1.1" fill="#ffffff"/>
          </g>`;
      }
      case "raven": {
        const body = "M88,49.4 C86.6,43 83,37.6 83.4,29 C83.8,18.6 91.4,11.6 100,12 C105.6,12.4 109.6,15.6 111.4,19.8 C112.4,23 112.2,26.4 111,29.6 C109.8,33.6 111,40 112.4,49.4 Z";
        let plumes = "";
        const rows = [[24, 86, 5], [29.6, 85.6, 6], [35.2, 86.4, 6], [40.8, 88, 6]];
        rows.forEach(([y, x0, n], r) => {
          for (let k = 0; k < n; k++) {
            const x = x0 + k * 4 + (r % 2) * 1.8;
            plumes += `<path d="M${n1(x)},${n1(y)} q-0.6,4.4 1.8,7.8 q2.2,-3.4 1.6,-7.4" fill="#12161c" stroke="#7d8b9b" stroke-width="0.45" stroke-opacity="0.75"/>`;
          }
        });
        return `${plug("#1a1d22")}
          <g filter="${P.bevel("raven-mat", { s: 1, d: 0.9, hi: 0.55, lo: 0.6, hc: "#c4d6ea" })}">
            <path d="${body}" fill="${P.lin("raven", [[0, "#4b5663"], [0.4, "#1f252d"], [1, "#07090c"]], [0, 0, 1, 1])}"/>
          </g>
          <g clip-path="${P.clip("raven-clip", body)}">${plumes}
            <path d="M90,20 C93,15.6 98,13.6 103,14.4" fill="none" stroke="#dbe8f6" stroke-width="1.3" stroke-linecap="round" opacity="0.6" filter="${P.blur(0.6)}"/></g>
          <g filter="${P.bevel("beak-mat", { s: 0.6, d: 0.6, hi: 0.75, lo: 0.6, hc: "#d6e2ee" })}">
            <path d="M109.4,27.4 C115,26.8 121,27.8 125.8,30.2 C120.6,32 114,32.4 108.6,31.2 Z" fill="#1b2026"/>
            <path d="M107.6,17.6 C117,16.8 127.4,21.4 131.6,31.6 C125,28 116.6,26.8 108.4,27.6 C106.4,24.4 106.2,20.4 107.6,17.6 Z" fill="${P.lin("beak", [[0, "#59636f"], [0.5, "#272d35"], [1, "#0c0f13"]], [0, 0, 0.6, 1])}"/>
          </g>
          <path d="M107.4,19.6 C111,18.6 114.4,19.2 117,20.6 C114,21.6 110.4,22.4 107.6,22.6" fill="#0f1216" opacity="0.8"/>
          <circle cx="103.4" cy="21.8" r="3.1" fill="#0a0c0f" stroke="#8b98a6" stroke-width="0.6"/>
          <circle cx="103.4" cy="21.8" r="2.1" fill="${P.rad("garnet", [[0, "#ff9c7a"], [0.4, "#c51f2d"], [1, "#3d040a"]])}"/><circle cx="102.7" cy="21" r="0.65" fill="#ffffff"/>
          ${turned(47, 55, 17.4, 20.4, 0.6, P.cyl("silver", silver), silver.d, 1.7)}${flutes(49, 54, 18.6, 18, silver.d, 1.7)}`;
      }
      case "antler": {
        // tapering tines grown from one burr
        const tine = (a, b, c, e, w) => {
          const mid = sample((t) => cubic(a, b, c, e, t), 16);
          const side = (m) => mid.map(([x, y], k) => {
            const [px, py] = mid[Math.max(0, k - 1)], [qx, qy] = mid[Math.min(16, k + 1)];
            const len = Math.hypot(qx - px, qy - py) || 1;
            const h = m * w * Math.pow(1 - k / 16, 0.7);
            return [x - ((qy - py) / len) * h, y + ((qx - px) / len) * h];
          });
          return { d: `${line([...side(1), ...side(-1).reverse()])} Z`, groove: line(mid.slice(1, 11)) };
        };
        const parts = [tine([102, 40], [104, 28], [112, 26], [121, 11], 4), tine([96, 44], [90, 38], [84, 36], [78, 25], 3.2), tine([100, 51], [103, 34], [90, 26], [96, 3], 6.4)];
        const horn = P.lin("antler", [[0, "#fff6e0"], [0.28, "#d9bd92"], [0.62, "#94683d"], [1, "#4a2c15"]], [0, 4, 0, 52], true);
        const mat = P.bevel("antler-mat", { s: 1, d: 0.9, hi: 0.5, lo: 0.6, lc: "#1c0e05", grain: { f: 0.3, c: [0.2, 0.1, 0.04], k: 2.4, b: -1.35 } });
        return `${plug("#4a2f18")}
          ${parts.map((p) => `<g filter="${mat}"><path d="${p.d}" fill="${horn}"/></g><path d="${p.groove}" transform="translate(1.1,0)" fill="none" stroke="#2c180a" stroke-width="0.6" opacity="0.5"/><path d="${p.groove}" transform="translate(-1.2,0)" fill="none" stroke="#2c180a" stroke-width="0.4" opacity="0.4"/>`).join("")}
          ${turned(46.4, 55, 14.6, 20.2, 0.8, P.cyl("silver", silver), silver.d, 1.7)}
          <path d="${line(sample((t) => [82.4 + t * 35.2, 51.6 + 6.4 * t * (1 - t) + (Math.round(t * 16) % 2 ? -2.6 : 0)], 16))}" fill="none" stroke="${silver.d}" stroke-width="0.7" stroke-linejoin="round"/>`;
      }
      case "amber": {
        const d = "M98,9.6 C108,8 117.6,15 118,26.6 C118.3,36 112,45.6 101,46.4 C90,47.2 81.6,39.6 81.8,28.6 C82,18.6 88.4,11 98,9.6 Z";
        const claw = `<path d="M88.4,51 C84.6,46 82.8,41.6 83.4,37.4 C84.2,35.6 86.2,36 86.2,38 C86.2,42 88.8,45.6 92.6,48.6 Z" fill="${P.ref("gold")}" stroke="${METALS.gold.d}" stroke-width="0.5"/>`;
        return `${plug("#5a3d10")}
          <path d="${d}" fill="${P.rad("amber", [[0, "#ffe79a"], [0.3, "#ffb52e"], [0.68, "#c4600c"], [1, "#4d1702"]], [0.64, 0.68, 0.72])}"/>
          <g clip-path="${P.clip("amber-clip", d)}">
            <path d="M82,22 C94,16 104,28 119,20 L119,24 C104,33 94,20 81,28 Z" fill="#fff0b8" opacity="0.28" filter="${P.blur(1)}"/>
            <g transform="rotate(24 100 28)">
              <path d="M99,26 C92,20 88,20.6 87.4,23.4 C87.6,27 94,28 99,27.4 Z M101,26 C108,20 112,20.6 112.6,23.4 C112.4,27 106,28 101,27.4 Z" fill="#fff3cf" fill-opacity="0.35" stroke="#5a2404" stroke-width="0.35"/>
              <path d="M98.8,25.4 l-4.4,-3.6 -2,-3.4 M101.2,25.4 l4.4,-3.6 2,-3.4 M98.6,27 l-6,1.6 -3,3 M101.4,27 l6,1.6 3,3 M98.8,28.4 l-3.6,4.6 -0.6,4 M101.2,28.4 l3.6,4.6 0.6,4 M99.4,20 l-2.6,-4 M100.6,20 l2.6,-4" fill="none" stroke="#2a0e02" stroke-width="0.6" stroke-linejoin="round"/>
              <ellipse cx="100" cy="33.4" rx="2.7" ry="5.2" fill="#2a0e02"/><ellipse cx="100" cy="25.8" rx="2" ry="2.6" fill="#2a0e02"/><circle cx="100" cy="21.4" r="1.7" fill="#2a0e02"/>
              <path d="M97.7,31.6 h4.6 M97.4,33.8 h5.2 M97.9,36 h4.2" stroke="#e08a1e" stroke-width="0.6" opacity="0.8"/>
            </g>
            <circle cx="110" cy="36" r="1.3" fill="none" stroke="#fff1c4" stroke-width="0.4"/><circle cx="107" cy="40.4" r="0.8" fill="none" stroke="#fff1c4" stroke-width="0.4"/><circle cx="90" cy="38" r="1" fill="none" stroke="#fff1c4" stroke-width="0.4"/>
            <path d="${d}" fill="none" stroke="#3a0f00" stroke-width="5" opacity="0.5" filter="${P.blur(1.8)}"/>
          </g>
          <path d="M85.4,26 C86,18.6 91,14 97.4,12.8 C94.4,16 90,18.6 88.6,26.2 Z" fill="#ffffff" opacity="0.8"/>
          ${turned(47.6, 55, 13, 20.2, 0.6, P.cyl("gold", gold), gold.d, 1.7)}
          ${claw}${mirrored(claw)}`;
      }
      default:
        return cork(37);
    }
  }

  // --- 13. WAX (dipped neck, stamped seal) ---------------------------------
  // Painted, not drawn: each piece is modelled as a relief on a small canvas,
  // then lit, like the seals of the Library's scrolls (scripts/book-art.js).
  // Paintings are kept, so redrawing a bottle does not paint its wax again.
  const waxPaintings = new Map();
  const WAX_CACHE_MAX = 160;
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

  function latticeNoise(seed) {
    const at = (x, y) => (mix32((Math.imul(x, 374761393) + Math.imul(y, 668265263) + seed) | 0) >>> 0) / 4294967296;
    const noise = (x, y) => {
      const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j);
      return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
    };
    return (x, y, octaves = 1) => {
      let sum = 0, amp = 1, total = 0;
      for (let o = 0; o < octaves; o++) { sum += noise(x * 2 ** o + o * 17, y * 2 ** o) * amp; total += amp; amp /= 2; }
      return sum / total;
    };
  }

  // Box blur, twice along each axis (close to a Gaussian of radius r pixels).
  function blurField(src, W, H, r) {
    const n = Math.max(1, Math.round(r));
    let a = src;
    for (let pass = 0; pass < 4; pass++) {
      const [len, rows, step, jump] = pass % 2 ? [H, W, W, 1] : [W, H, 1, W];
      const out = new Float32Array(W * H);
      for (let j = 0; j < rows; j++) {
        const o = j * jump;
        let v = a[o] * (n + 1);
        for (let i = 0; i < n; i++) v += a[o + Math.min(len - 1, i) * step];
        for (let i = 0; i < len; i++) {
          v += a[o + Math.min(len - 1, i + n) * step] - a[o + Math.max(0, i - n - 1) * step];
          out[o + i * step] = v / (2 * n + 1);
        }
      }
      a = out;
    }
    return a;
  }

  // box: [x, y, w, h] in drawing units, q: pixels per unit.
  // relief(tools) returns { inside, height } as fields; heights in units.
  function paintWax(key, color, box, q, seed, relief) {
    if (waxPaintings.has(key)) return waxPaintings.get(key);
    const [bx, by, bw, bh] = box;
    const W = Math.round(bw * q), H = Math.round(bh * q);
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const noise = latticeNoise(seed);
    // a field from a drawing: white where the wax (or the stamp) is
    const mask = (draw) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.setTransform(q, 0, 0, q, -bx * q, -by * q);
      ctx.fillStyle = ctx.strokeStyle = "#fff";
      ctx.lineCap = ctx.lineJoin = "round";
      draw(ctx);
      const px = ctx.getImageData(0, 0, W, H).data;
      const f = new Float32Array(W * H);
      for (let i = 0; i < f.length; i++) f[i] = px[i * 4 + 3] / 255;
      return f;
    };
    const blur = (f, units) => blurField(f, W, H, units * q);
    const each = (fn) => {
      const f = new Float32Array(W * H);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) f[j * W + i] = fn(bx + (i + 0.5) / q, by + (j + 0.5) / q, j * W + i);
      return f;
    };
    const { inside, height } = relief({ mask, blur, each, noise });

    const Z = blurField(height, W, H, Math.max(1, 0.14 * q));
    const wide = blur(height, 1.5);
    const under = blur(inside, 1);
    const z = (i, j) => Z[Math.max(0, Math.min(H - 1, j)) * W + Math.max(0, Math.min(W - 1, i))];
    const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
    const L = unit([-0.55, -0.62, 0.56]); // the light, upper left
    const half = unit([L[0], L[1], L[2] + 1]);
    const base = rgbOf(color).map((v) => v / 255);
    const img = ctx.createImageData(W, H);
    const D = img.data;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const k = j * W + i;
      const al = inside[k];
      const si = i - Math.round(0.7 * q), sj = j - Math.round(1.2 * q);
      const shadow = si >= 0 && sj >= 0 ? 0.7 * under[sj * W + si] : 0;
      if (al <= 0 && shadow < 0.004) continue;
      let col = [0.03, 0.02, 0.02];
      if (al > 0) {
        const x = bx + i / q, y = by + j / q;
        const n = unit([(z(i - 1, j) - z(i + 1, j)) * q * 0.5, (z(i, j - 1) - z(i, j + 1)) * q * 0.5, 1]);
        let hid = 0; // what stands between this point and the light
        for (let s = 0.35; s < 3; s += 0.45) hid = Math.max(hid, (z(Math.round(i + L[0] * s * q), Math.round(j + L[1] * s * q)) - Z[k] - s * 0.6) / 0.7);
        hid = clamp01(hid);
        const facing = n[0] * L[0] + n[1] * L[1] + n[2] * L[2];
        const dif = Math.max(0, (facing + 0.25) / 1.25) * (1 - 0.6 * hid);
        const ao = 1 - 0.8 * clamp01((wide[k] - Z[k]) / 1.3);
        const tone = 1 + 0.3 * (noise(x / 5, y / 5, 2) - 0.5) + 0.14 * clamp01((Z[k] - wide[k]) / 0.9);
        const gloss = (0.6 + 0.8 * noise(x / 2.4 + 40, y / 2.4)) * (1 - hid);
        const h = Math.max(0, n[0] * half[0] + n[1] * half[1] + n[2] * half[2]);
        const shine = (Math.pow(h, 18) * 0.2 + Math.pow(h, 110) * 0.75) * gloss + Math.pow(Math.max(0, n[0] * 0.75 + n[1] * 0.45 + n[2] * 0.48), 14) * 0.07;
        const lit = (0.2 + 1.02 * dif) * ao;
        const thin = Math.pow(1 - n[2], 2) * dif * 0.35; // light enters wax: thin edges glow
        col = base.map((v) => {
          const c = v * tone;
          const deep = Math.pow(c, 1.4);
          const o = (deep + (c - deep) * clamp01(lit * 1.15)) * lit * 1.12 + c * thin + (0.92 + 0.08 * c) * shine;
          return o < 0.8 ? o : 0.8 + 0.2 * (1 - Math.exp(-(o - 0.8) / 0.2));
        });
      }
      const A = al + shadow * (1 - al);
      for (let c = 0; c < 3; c++) D[k * 4 + c] = 255 * ((col[c] * al + 0.02 * (A - al)) / (A || 1));
      D[k * 4 + 3] = 255 * A;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.putImageData(img, 0, 0);
    const markup = `<image x="${n1(bx)}" y="${n1(by)}" width="${bw}" height="${bh}" href="${canvas.toDataURL("image/png")}"/>`;
    if (waxPaintings.size >= WAX_CACHE_MAX) waxPaintings.delete(waxPaintings.keys().next().value);
    waxPaintings.set(key, markup);
    return markup;
  }

  // The dipped neck: a cork is covered whole; stoppers with a finial get a
  // collar under it. Runs start on the shoulder of the wax and end in a drop.
  function renderWaxCap(pal, potion, finial, maxDripY, P) {
    const key = `cap|${pal.fill}|${potion.seed}|${finial}|${n1(maxDripY)}|${P.fine}`;
    const rng = createRNG(potion.seed + ":wax");
    const top = finial ? 47 : 33;
    const runs = [];
    const long = Math.floor(rng() * 6);
    [84.6, 90, 95.6, 101.4, 107.6, 114].forEach((slot, i) => {
      if (i !== long && rng() < 0.32) return;
      const x = slot + rng() * 2.4 - 1.2;
      runs.push({
        x, sway: rng() * 1.6 - 0.8, w: 1.15 + rng() * 0.75,
        from: (finial ? 50 : 42) + rng() * 12,
        to: i === long ? maxDripY : Math.min(maxDripY, 69 + rng() * 10)
      });
    });
    const body = finial
      ? "M84,68 C81,66.4 77.8,64.4 77.6,60 L77.6,50.6 C78,46.6 87,45.4 100,45.4 C113,45.4 122,46.6 122.4,50.6 L122.4,60 C122.2,64.6 119,66.2 116,67.6 C111,69.2 106,67 101,68.4 C95,70 90,67.4 84,68 Z"
      : "M84,68 C81,66.4 77.8,64.4 77.8,60 C77.6,53.4 83.8,53 84.2,46.6 L84.4,41 C84.6,35 90.4,33 100,33 C109.6,33 115.4,35 115.6,41 L115.8,46.6 C116.2,53 122.4,53.4 122.2,60 C122.2,64.6 119,66.2 116,67.6 C111,69.2 106,67 101,68.4 C95,70 90,67.4 84,68 Z";
    const trail = (r) => `M${r.x},${r.from} C${r.x + r.sway},${r.from + 6} ${r.x - r.sway},${r.to - 8} ${r.x},${r.to - r.w * 1.5}`;
    return paintWax(key, pal.fill, [72, 28, 56, 66], P.fine ? 5 : 3, hashSeed(potion.seed) & 0xffff, ({ mask, blur, each, noise }) => {
      const drops = mask((c) => {
        for (const r of runs) {
          c.lineWidth = r.w * 1.9;
          c.stroke(new Path2D(trail(r)));
          c.beginPath();
          c.ellipse(r.x, r.to - r.w * 1.5, r.w * 1.35, r.w * 1.6, 0, 0, 7);
          c.fill();
        }
      });
      const cover = mask((c) => c.fill(new Path2D(body)));
      const inside = each((x, y, k) => Math.max(cover[k], drops[k]));
      const near = blur(inside, 0.9), far = blur(inside, 2.4), bead = blur(drops, 0.55), swell = blur(drops, 1.3);
      const round = (v) => { const t = clamp01(v * 2 - 1); return Math.sqrt(1 - (1 - t) * (1 - t)); };
      const height = each((x, y, k) => {
        if (!inside[k]) return 0;
        const across = (x - 100) / 25;
        const belt = Math.exp(-(((y - 60.5) / 4.2) ** 2)) * 1.5; // where it gathered on the lip
        const fold = finial ? 0 : -Math.exp(-(((y - 51.5 - noise(x / 9, 3) * 2) / 1.8) ** 2)) * 0.9;
        return 1.5 * round(near[k]) + 2 * round(far[k]) + 7 * Math.sqrt(Math.max(0, 1 - across * across)) * cover[k]
          + (0.45 + 0.7 * smooth(64, 69, y)) * bead[k] + 1.3 * swell[k] + (belt + fold) * cover[k]
          + (noise(x / 11, y / 8) - 0.5) * 2.2 + (noise(x / 3.4, y / 4.5) - 0.5) * 0.3;
      });
      return { inside, height };
    });
  }

  // The stamps, in a box of about ±7 around 0,0: s = lines, f = filled parts.
  const circ = (x, y, r) => `M${n1(x - r)},${n1(y)} a${r},${r} 0 1 0 ${n1(r * 2)},0 a${r},${r} 0 1 0 ${n1(-r * 2)},0 Z`;
  const polar = (a, r) => `${(Math.cos(a) * r).toFixed(2)},${(Math.sin(a) * r).toFixed(2)}`;
  const SIGILS = {
    triquetra: () => {
      let s = circ(0, 0, 4);
      for (let k = 0; k < 3; k++) {
        const a = Math.PI / 2 + (k * Math.PI * 2) / 3;
        s += ` M${polar(a, 3.4)} A5.9 5.9 0 0 1 ${polar(a + Math.PI, 6.8)} A5.9 5.9 0 0 1 ${polar(a, 3.4)} Z`;
      }
      return { s, f: "" };
    },
    skull: () => ({ s: "M0,-6.4 C4,-6.4 5.8,-3.8 5.6,-0.8 C5.5,1 4.6,1.8 4,2.6 L3.4,3.2 V5.8 H-3.4 V3.2 L-4,2.6 C-4.6,1.8 -5.5,1 -5.6,-0.8 C-5.8,-3.8 -4,-6.4 0,-6.4 Z M-1.2,3.9 V5.8 M1.2,3.9 V5.8", f: `${circ(-2.3, -0.8, 1.45)} ${circ(2.3, -0.8, 1.45)} M0,0.9 l-0.9,1.7 h1.8 Z` }),
    eye: () => ({ s: "M-6.6,0.8 Q0,-5.4 6.6,0.8 Q0,6.6 -6.6,0.8 Z M0,-4 V-6.8 M-3.3,-3.2 L-4.6,-5.6 M3.3,-3.2 L4.6,-5.6 M-5.6,-1.4 L-7,-3 M5.6,-1.4 L7,-3 M0,5.4 V7", f: circ(0, 0.8, 2) }),
    sun: () => {
      let s = circ(0, 0, 2.9);
      let f = "";
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        f += `M${polar(a - 0.24, 3.8)} Q${polar(a - 0.1, 5.4)} ${polar(a + (k % 2 ? 0.12 : 0), k % 2 ? 6 : 7.2)} Q${polar(a + 0.2, 5)} ${polar(a + 0.24, 3.8)} Z `;
      }
      s += " M-1.2,-0.5 h0.6 M0.6,-0.5 h0.6 M-1,1 Q0,1.8 1,1";
      return { s, f };
    },
    serpent: () => {
      let s = "M1.4,-5.7 A5.8 5.8 0 1 1 -2.2,-5.3";
      let f = "M-3.6,-7.2 C-1.6,-7.8 1,-7 2,-5.4 C0.8,-4.2 -1.6,-3.6 -3,-4.2 Z";
      for (let k = 0; k < 13; k++) {
        const a = -0.9 + k * 0.4;
        s += ` M${polar(a, 4.9)} L${polar(a + 0.16, 5.8)} L${polar(a, 6.7)}`;
      }
      return { s, f };
    },
    moon: () => ({ s: `M-1,-4.4 l0.9,-0.4 M4.4,3.6 l0.1,0`, f: "M1.6,-6.6 A6.7 6.7 0 1 0 6.4,2.8 A5.6 5.6 0 1 1 1.6,-6.6 Z M3.6,-3.6 L4.2,-1.8 L6,-1.2 L4.2,-0.6 L3.6,1.2 L3,-0.6 L1.2,-1.2 L3,-1.8 Z" }),
    key: () => ({ s: `${circ(0, -4.4, 1.5)} ${circ(-1.9, -2.6, 1.2)} ${circ(1.9, -2.6, 1.2)} M0,-1.6 V6.6`, f: "M0.4,3 H3.4 V4.2 H2.2 V4.9 H3.4 V6.2 H0.4 Z M-1.2,-1 h2.4 v0.9 h-2.4 Z" }),
    tree: () => ({ s: "M0,6.8 V-1 M0,2 C-2,1 -3.6,0 -4.4,-2 M0,2 C2,1 3.6,0 4.4,-2 M0,-0.6 C-1.4,-1.6 -2,-3 -2.2,-4.6 M0,-0.6 C1.4,-1.6 2,-3 2.2,-4.6 M0,-1 V-6 M0,5 C-1,6 -2.6,6.4 -4,6.6 M0,5 C1,6 2.6,6.4 4,6.6", f: [[-4.6, -3], [4.6, -3], [-2.5, -5.4], [2.5, -5.4], [0, -6.6], [-5, -0.4], [5, -0.4], [-2.9, -1.9], [2.9, -1.9]].map(([x, y]) => circ(x, y, 1.05)).join(" ") }),
    star: () => {
      const pts = [0, 3, 6, 2, 5, 1, 4].map((k) => polar(-Math.PI / 2 + (k * Math.PI * 2) / 7, 6.6));
      return { s: `M${pts.join(" L")} Z`, f: circ(0, 0, 1) };
    },
    moth: () => {
      const w = (m) => `M${0.6 * m},-2.6 C${2.6 * m},-6.2 ${6 * m},-6.6 ${7.2 * m},-5 C${7 * m},-2 ${5.2 * m},0 ${2.6 * m},0.6 C${5 * m},1.2 ${5.4 * m},3.6 ${4 * m},5.4 C${2.4 * m},5 ${1 * m},3 ${0.6 * m},0.8 M${1 * m},-3.6 C${1.4 * m},-5.4 ${2.2 * m},-6.4 ${3 * m},-6.8`;
      return { s: `${w(1)} ${w(-1)}`, f: `M0,-3.6 C1.1,-3 1.1,0 0.8,2 C0.6,4 0.3,5 0,6 C-0.3,5 -0.6,4 -0.8,2 C-1.1,0 -1.1,-3 0,-3.6 Z ${circ(4.4, -3.2, 0.95)} ${circ(-4.4, -3.2, 0.95)}` };
    },
    hand: () => ({ s: "M-2.8,6.6 V3.6 C-4.4,2 -5.6,0.4 -6,-0.8 C-5.2,-1.8 -4,-1 -3,0.4 V-4.4 C-3,-5.6 -1.4,-5.6 -1.4,-4.4 V-5.8 C-1.4,-7.2 0.3,-7.2 0.3,-5.8 V-5 C0.3,-6.2 2,-6.2 2,-5 V-3 C2,-4.2 3.6,-4.2 3.6,-3 V1.6 C3.6,3.2 3,3.6 2.8,4.2 V6.6 Z M-1.6,1.8 Q0.3,-0.4 2.2,1.8 Q0.3,3.6 -1.6,1.8 Z M-1.4,-4.4 V-1.4 M0.3,-5 V-1.4 M2,-3 V-1.4", f: circ(0.3, 1.7, 0.75) })
  };

  // The seal: a pool of wax that ran before it set, the rim the matrix pushed
  // up around itself, and in the hollow a beaded ring and the emblem, raised.
  function renderSeal(pal, sigil, potion, cy, P) {
    const key = `seal|${pal.fill}|${sigil}|${potion.seed}|${P.fine}`;
    const S = 40;
    const M = 10.4; // the matrix
    const markup = paintWax(key, pal.fill, [-S / 2, -S / 2, S, S], P.fine ? 6.5 : 3, hashSeed(potion.seed) & 0xffff, ({ mask, blur, each, noise }) => {
      const rng = createRNG(potion.seed + ":seal");
      const ph = [0, 1, 2, 3].map(() => rng() * Math.PI * 2);
      const runs = [0, 1, 2].map((k) => [k ? rng() * Math.PI * 2 : Math.PI / 2 + rng() - 0.5, 0.2 + rng() * 0.22, 0.9 + rng() * 1.7]);
      const ox = (rng() - 0.5) * 1.3, oy = (rng() - 0.5) * 1.1, turn = (rng() - 0.5) * 0.36;
      const edge = (a) => runs.reduce((r, [b, w, h]) => {
        const d = Math.atan2(Math.sin(a - b), Math.cos(a - b)) / w;
        return r + h * Math.exp(-d * d);
      }, 13.7 + 0.55 * Math.sin(a * 2 + ph[0]) + 0.42 * Math.sin(a * 3 + ph[1]) + 0.26 * Math.sin(a * 5 + ph[2]) + 0.14 * Math.sin(a * 9 + ph[3]));
      const art = SIGILS[sigil] ? SIGILS[sigil]() : null;
      const print = mask((c) => {
        if (!art) return;
        c.translate(ox, oy);
        c.rotate(turn);
        c.scale(1.12, 1.12);
        c.lineWidth = 1.05;
        c.stroke(new Path2D(art.s));
        c.fill(new Path2D(art.f));
      });
      const crisp = blur(print, 0.12), soft = blur(print, 0.4);
      const depth = each((x, y) => edge(Math.atan2(y, x)) - Math.hypot(x, y));
      const inside = each((x, y, k) => clamp01(depth[k] * (P.fine ? 6 : 3)));
      const height = each((x, y, k) => {
        const e = depth[k];
        if (e <= 0) return 0;
        const d = Math.hypot(x - ox, y - oy), an = Math.atan2(y - oy, x - ox);
        const low = noise(x / 5, y / 5, 2) - 0.5;
        const t = Math.min(1, e / 2.9);
        const out = smooth(M - 0.35, M + 0.5, d);
        const across = clamp01(Math.max(0, d - M) / Math.max(1, e + d - M));
        const pool = 2.5 * Math.sqrt(1 - (1 - t) * (1 - t)) + out * (1.55 * Math.pow(Math.sin(Math.PI * Math.pow(across, 0.62)), 1.3) * (0.7 + 0.8 * noise(3 + 1.7 * Math.cos(an), 3 + 1.7 * Math.sin(an))) + low * 1.1);
        let dish = 1.15 + low * 0.3 + 0.95 * smooth(0.2, 0.8, crisp[k]) + 0.85 * soft[k];
        const g = (((an / (Math.PI * 2) + 1) * 40) % 1) - 0.5;
        const bead = Math.hypot((g * Math.PI * 2 * M * 0.9) / 40, d - M * 0.9);
        dish += 0.6 * Math.sqrt(Math.max(0, 1 - (bead / 0.62) ** 2));
        const pit = 0.35 * smooth(0.84, 0.95, noise(x * 1.6 + 60, y * 1.6)) * out;
        return pool * out + dish * (1 - out) + (noise(x / 0.6, y / 0.6) - 0.5) * 0.05 - pit;
      });
      return { inside, height };
    });
    return `<g transform="translate(100,${n1(cy)})">${markup}</g>`;
  }

  // --- 14. NECK ACCESSORIES ------------------------------------------------
  // The neck runs from y 62 to 76, half-width about 15.4.
  const wrap = (y, sag = 2.2) => `M84.4,${n1(y)} Q100,${n1(y + sag * 2)} 115.6,${n1(y)}`;
  const onWrap = (y, t, sag = 2.2) => {
    const u = 1 - t;
    return [u * u * 84.4 + 2 * u * t * 100 + t * t * 115.6, u * u * y + 2 * u * t * (y + sag * 2) + t * t * y];
  };
  const cubic = (a, b, c, d, t) => {
    const u = 1 - t;
    return [0, 1].map((i) => u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i]);
  };
  const sample = (fn, n) => Array.from({ length: n + 1 }, (_, k) => fn(k / n));
  const line = (pts) => pts.map(([x, y], i) => `${i ? "L" : "M"}${n1(x)},${n1(y)}`).join(" ");

  // Laid cord along a run of points: shaded core, then its plies.
  function cord(pts, w, c) {
    const d = line(pts);
    let ply = "";
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      const len = Math.hypot(x1 - x0, y1 - y0) || 1;
      const tx = (x1 - x0) / len, ty = (y1 - y0) / len;
      const x = (x0 + x1) / 2, y = (y0 + y1) / 2;
      const h = w * 0.42;
      ply += `M${n1(x - tx * h * 0.8 - ty * h)},${n1(y - ty * h * 0.8 + tx * h)} L${n1(x + tx * h * 0.8 + ty * h)},${n1(y + ty * h * 0.8 - tx * h)} `;
    }
    return `<path d="${d}" fill="none" stroke="${c.d}" stroke-width="${n1(w)}" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="${d}" fill="none" stroke="${c.m}" stroke-width="${n1(w * 0.72)}" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="${ply}" fill="none" stroke="${c.l}" stroke-width="${n1(w * 0.3)}" stroke-linecap="round"/>`;
  }
  const HEMP = { d: "#4a3318", m: "#a07b48", l: "#e3c48e" };
  const RED = { d: "#2c0709", m: "#7c1c22", l: "#c4514f" };
  const DARK = { d: "#100b08", m: "#3d2a1e", l: "#7d5c42" };

  const wound = (ys, w, c, n = 20) => `<path d="${wrap(ys[ys.length - 1] + w * 0.9)}" fill="none" stroke="#000000" stroke-width="2" opacity="0.4"/>`
    + ys.map((y) => cord(sample((t) => onWrap(y, t), n), w, c)).join("");

  function chainAlong(pts, m) {
    return pts.map(([x, y], i) => {
      const [px, py] = pts[Math.max(0, i - 1)];
      const [qx, qy] = pts[Math.min(pts.length - 1, i + 1)];
      const a = n1((Math.atan2(qy - py, qx - px) * 180) / Math.PI);
      const [rx, ry] = i % 2 ? [1.5, 0.5] : [1.8, 1.25];
      return `<g transform="translate(${n1(x)},${n1(y)}) rotate(${a})"><ellipse rx="${rx}" ry="${ry}" fill="none" stroke="${m.d}" stroke-width="1.25"/><ellipse rx="${rx}" ry="${ry}" fill="none" stroke="${m.l}" stroke-width="0.7"/><path d="M${n1(-rx * 0.8)},${n1(-ry * 0.6)} Q0,${n1(-ry * 1.35)} ${n1(rx * 0.5)},${n1(-ry * 0.85)}" fill="none" stroke="${m.h}" stroke-width="0.4"/></g>`;
    }).join("");
  }

  // A feather hanging from 0,0: barred vanes, split here and there.
  function feather(len, w, dark, light) {
    const id = `M0,3 C${n1(-w)},${n1(len * 0.22)} ${n1(-w * 1.1)},${n1(len * 0.62)} ${n1(-w * 0.62)},${n1(len * 0.82)} L${n1(-w * 0.5)},${n1(len * 0.76)} L${n1(-w * 0.36)},${n1(len * 0.93)} Q0,${n1(len * 1.03)} ${n1(w * 0.2)},${n1(len)} C${n1(w * 0.9)},${n1(len * 0.84)} ${n1(w * 1.05)},${n1(len * 0.6)} ${n1(w * 0.9)},${n1(len * 0.5)} L${n1(w * 0.66)},${n1(len * 0.53)} L${n1(w * 0.86)},${n1(len * 0.4)} C${n1(w * 0.7)},${n1(len * 0.22)} ${n1(w * 0.3)},${n1(len * 0.12)} 0,3 Z`;
    let bars = "";
    let barbs = "";
    for (let k = 0; k < 5; k++) {
      const y = len * (0.24 + k * 0.155);
      bars += `M${n1(-w * 0.86)},${n1(y + w * 0.5)} Q${n1(-w * 0.3)},${n1(y + 0.4)} 0,${n1(y - w * 0.18)} Q${n1(w * 0.3)},${n1(y + 0.4)} ${n1(w * 0.86)},${n1(y + w * 0.5)} `;
    }
    for (let k = 0; k < 16; k++) {
      const y = len * (0.14 + k * 0.052);
      barbs += `M0,${n1(y)} l${n1(-w * 0.8)},${n1(w * 0.75)} M0,${n1(y)} l${n1(w * 0.8)},${n1(w * 0.75)} `;
    }
    return `<path d="${id}" fill="${light}" stroke="${darken(dark, 0.45)}" stroke-width="0.5" stroke-linejoin="round"/>
      <path d="${bars}" fill="none" stroke="${dark}" stroke-width="${n1(len * 0.055)}" opacity="0.85"/>
      <path d="${barbs}" fill="none" stroke="${darken(dark, 0.35)}" stroke-width="0.22" opacity="0.55"/>
      <path d="M0,-1 Q${n1(w * 0.12)},${n1(len * 0.5)} 0,${n1(len * 0.97)}" fill="none" stroke="#fff6e0" stroke-width="0.7"/>`;
  }

  function renderNeckAccessory(style, potion, gemColor, P, waxPal) {
    const { gold, silver } = METALS;
    const soft = (d, dx = 1, dy = 1.6) => `<path d="${d}" transform="translate(${dx},${dy})" fill="#000000" opacity="0.45" filter="${P.blur(1.1)}"/>`;
    switch (style) {
      case "none":
        return "";
      case "chain": {
        const drop = sample((t) => cubic([85, 69], [76, 72], [70, 80], [69.4, 92], t), 13);
        const gem = "M69.4,96 C64.4,102.4 62.6,107.6 65,111.4 C67,114.6 71.8,114.6 73.8,111.4 C76.2,107.6 74.4,102.4 69.4,96 Z";
        const g = lighten(gemColor, 0.1);
        return `<path d="${wrap(73.4, 1.8)}" fill="none" stroke="#000000" stroke-width="2" opacity="0.4"/>
          ${chainAlong(sample((t) => onWrap(66, t, 1.9), 15), gold)}${chainAlong(sample((t) => onWrap(70.6, t, 1.9), 15), gold)}
          ${chainAlong(drop, gold)}
          ${soft("M69.4,91 C62,101 59.6,108 62.6,113 C65.6,117.8 73.2,117.8 76.2,113 C79.2,108 76.8,101 69.4,91 Z")}
          <g filter="${P.bevel("gold-mat", { s: 0.6, d: 0.6, hi: 0.8, lo: 0.6, hc: "#fff3c4", lc: "#2a1703" })}"><path d="M69.4,91 C62,101 59.6,108 62.6,113 C65.6,117.8 73.2,117.8 76.2,113 C79.2,108 76.8,101 69.4,91 Z" fill="${P.cyl("gold", gold)}"/></g>
          <path d="${gem}" fill="${P.rad("gem", [[0, lighten(g, 0.65)], [0.4, g], [1, darken(g, 0.75)]], [0.62, 0.72, 0.7])}" stroke="${gold.d}" stroke-width="0.6"/>
          <path d="M69.4,96 L66.6,105.4 L69.4,111.6 L72.2,105.4 Z M66.6,105.4 L63.8,109 M72.2,105.4 L75,109 M69.4,111.6 V114" fill="#ffffff" fill-opacity="0.16" stroke="#ffffff" stroke-width="0.35" stroke-opacity="0.7"/>
          <path d="M67.6,101.4 L66,105.2 L67,107 Z" fill="#ffffff" opacity="0.85"/>
          <circle cx="69.4" cy="118.4" r="1.5" fill="${P.ball("gold-ball", gold)}" stroke="${gold.d}" stroke-width="0.3"/>`;
      }
      case "strap": {
        const belt = "M83.8,63.6 Q100,68.4 116.2,63.6 L116.2,74.6 Q100,79.4 83.8,74.6 Z";
        const mat = P.bevel("leather-mat", { s: 0.7, d: 0.7, hi: 0.4, lo: 0.6, hc: "#e2b48a", grain: { f: 0.5, c: [0.08, 0.03, 0.01], k: 2.6, b: -1.35 } });
        const hide = P.lin("leather", [[0, "#2b160c"], [0.3, "#8b5733"], [0.6, "#643a20"], [1, "#27130a"]]);
        const end = "M107,67.6 C112,67.4 119,69.4 124.6,73.4 C126.6,76 126.6,79.6 125,82 C119,79 112,77.8 106.6,77.8 Z";
        return `${soft(belt, 0, 1.8)}
          <g filter="${mat}"><path d="${belt}" fill="${hide}"/></g>
          <path d="${wrap(65.5, 2.3)}" fill="none" stroke="#f1d3a2" stroke-width="0.65" stroke-dasharray="1.7 1.2" opacity="0.9"/>
          <path d="${wrap(72.9, 2.3)}" fill="none" stroke="#f1d3a2" stroke-width="0.65" stroke-dasharray="1.7 1.2" opacity="0.9"/>
          ${soft(end)}<g filter="${mat}"><path d="${end}" fill="${hide}"/></g>
          <path d="M108,69.2 C113,69.2 119,71 123.6,74.4 M107.6,76.2 C113,76.2 119,77.6 124.2,80" fill="none" stroke="#f1d3a2" stroke-width="0.55" stroke-dasharray="1.6 1.2" opacity="0.85"/>
          <g fill="#0d0603" stroke="#b07a4c" stroke-width="0.35"><circle cx="113.6" cy="72.8" r="0.95"/><circle cx="117.6" cy="74" r="0.95"/><circle cx="121.4" cy="75.8" r="0.95"/></g>
          <g filter="${P.bevel("gold-mat", { s: 0.6, d: 0.6, hi: 0.8, lo: 0.6, hc: "#fff3c4", lc: "#2a1703" })}">
            <path d="M98.6,64 h9 q2.4,0 2.4,2.4 v11 q0,2.4 -2.4,2.4 h-9 q-2.4,0 -2.4,-2.4 v-11 q0,-2.4 2.4,-2.4 Z M99.4,67.2 v9.4 h7.4 v-9.4 Z" fill-rule="evenodd" fill="${P.cyl("gold", gold)}"/>
            <path d="M98,71 L110.4,72 L110.4,73.4 L98,72.8 Z" fill="#f0cc6e"/></g>`;
      }
      case "talisman": {
        const c1 = sample((t) => cubic([114.6, 70], [125, 73], [131, 82], [132, 94], t), 14);
        const c2 = sample((t) => cubic([113.6, 72], [118.6, 80], [119.6, 86], [118.6, 96], t), 12);
        const bead = (x, y, r, a) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${P.rad(`bead-${a.slice(1)}`, [[0, lighten(a, 0.7)], [0.4, a], [1, darken(a, 0.7)]])}" stroke="${darken(a, 0.8)}" stroke-width="0.3"/><circle cx="${n1(x - r * 0.35)}" cy="${n1(y - r * 0.4)}" r="${n1(r * 0.22)}" fill="#ffffff"/>`;
        const skull = "M127,99.4 C126.6,93.6 131,91 135,92.4 C139,93.8 140,97.4 139.4,100.4 C139.8,104 142.4,110 148.4,119.4 C141.4,114.6 137,110.4 134.8,106.4 C131.4,107.4 127.6,104.6 127,99.4 Z";
        return `${wound([65.2, 68.4, 71.6], 3, RED)}${cord(c2, 1.6, RED)}${cord(c1, 1.8, RED)}
          ${bead(121.4, 74.4, 2.6, "#d9a531")}${bead(126.6, 79.6, 2.9, "#2f9c74")}${bead(130, 86.2, 2.4, "#d9a531")}${bead(118.8, 84, 2.1, "#8c3f9c")}
          <g transform="translate(118.6,94) rotate(7)">${feather(28, 4.4, "#39424e", "#8b98a8")}</g>
          ${soft(skull)}
          <g filter="${P.bevel("bone-mat", { s: 1.1, d: 0.9, hi: 0.5, lo: 0.45, lc: "#3b2712", grain: { f: 0.22, c: [0.36, 0.24, 0.1], k: 1.5, b: -0.86 } })}"><path d="${skull}" fill="${P.rad("skull-bone", [[0, "#fffbee"], [0.35, "#eadfc4"], [0.72, "#c0ad86"], [1, "#75603f"]], [0.36, 0.26, 0.82])}"/></g>
          <circle cx="133.4" cy="99.4" r="2.5" fill="#120a05"/><path d="M131.4,100.8 A2.5 2.5 0 0 0 135.6,100.4" fill="none" stroke="#fff4d6" stroke-width="0.5"/>
          <path d="M138.6,104.4 l2.4,4.4 M136,106.6 C139,111 143,115 148,119" fill="none" stroke="#3b2712" stroke-width="0.6" opacity="0.8" stroke-linecap="round"/>
          <path d="M128.6,95.6 l2,1.4 0.2,1.6" fill="none" stroke="#3b2712" stroke-width="0.35" opacity="0.8"/>`;
      }
      case "tag": {
        const strings = sample((t) => cubic([85.6, 70], [74, 70], [64, 76], [57.4, 88], t), 16);
        const shape = "M-8.6,0.6 Q-8,0 -7,0 L7,0 Q8,0 8.6,0.6 L13.4,6 Q14,6.8 14,8 L13.7,20 L14,33 Q14,34.4 12.6,34.3 L2,34 L-12.6,34.4 Q-14,34.4 -14,33 L-13.8,22 L-14,8 Q-14,6.8 -13.4,6 Z";
        return `${wound([66.4, 69.6], 2.4, HEMP)}
          <g transform="translate(57,86) rotate(13)">${soft(shape, 1.4, 2.2)}
            <g filter="${P.bevel("paper-mat", { s: 0.5, d: 0.5, hi: 0.5, lo: 0.4, lc: "#4a3010", grain: { f: 0.12, c: [0.45, 0.3, 0.12], k: 1.5, b: -0.86 } })}"><path d="${shape}" fill="${P.lin("tag", [[0, "#f6ecd4"], [0.6, "#e2cfa4"], [1, "#c2a674"]], [0, 0, 1, 1])}"/></g>
            <path d="M-7,2.8 H7 L11.2,7.6 V31.4 H-11.2 V7.6 Z" fill="none" stroke="#7a5a34" stroke-width="0.5"/><path d="M-6.4,4 H6.4 L10,8.2 V30.2 H-10 V8.2 Z" fill="none" stroke="#7a5a34" stroke-width="0.25"/>
            <circle cy="7" r="2.7" fill="#100c08" stroke="${gold.m}" stroke-width="1.3"/><path d="M-2.3,5.4 A2.7 2.7 0 0 1 1.6,4.7" fill="none" stroke="${gold.h}" stroke-width="0.6"/>
            <text y="20" text-anchor="middle" font-family="${FONT_GLYPH}" font-size="10" fill="#3a2008">${pick(["☿", "🜍", "🜔", "☽", "☉", "♄"], createRNG(potion.seed + ":tag"))}</text>
            <path d="M-6,22.4 H6" stroke="#7a5a34" stroke-width="0.4"/>
            <text y="28.6" text-anchor="middle" font-family="${FONT_DISPLAY}" font-size="5.4" font-weight="700" fill="#3a2008" letter-spacing="0.4">${esc(labelCode(potion).split("-")[0].slice(0, 5))}</text>
          </g>${cord(strings, 1.3, HEMP)}`;
      }
      case "ribbon": {
        const c = lighten(waxPal.fill, 0.12);
        const silk = P.lin("silk", [[0, darken(c, 0.35)], [0.25, lighten(c, 0.35)], [0.5, c], [0.8, darken(c, 0.45)], [1, lighten(c, 0.08)]], [0, 0, 1, 0.6]);
        const silkIn = P.lin("silk-in", [[0, darken(c, 0.6)], [1, darken(c, 0.25)]]);
        const mat = P.bevel("silk-mat", { s: 0.6, d: 0.5, hi: 0.4, lo: 0.4, hc: lighten(c, 0.8) });
        const tailL = "M-1,2 C-5,10 -6,20 -14,31 L-8.4,30.4 L-6.4,36 C-1,26 1.6,14 2.4,3 Z";
        const tailR = "M0,2 C5,9 6,18 13,25 L8.6,26.8 L8.4,32.4 C1.6,24 -1,13 -1.8,3 Z";
        const loop = (m) => `<path d="M0,0 C${-8 * m},-13 ${-22 * m},-12 ${-23 * m},-3 C${-23 * m},4 ${-10 * m},6 0,1.4 Z" fill="${silk}"/><path d="M${-5 * m},-1.6 C${-10 * m},-8 ${-18 * m},-8.4 ${-19 * m},-3 C${-18.6 * m},0.6 ${-11 * m},1 ${-5 * m},-1.6 Z" fill="${silkIn}"/><path d="M${-2 * m},0.4 C${-8 * m},2.8 ${-15 * m},3.4 ${-20 * m},1" fill="none" stroke="${lighten(c, 0.55)}" stroke-width="0.6" opacity="0.7"/>`;
        return `<path d="${wrap(75.4)}" fill="none" stroke="#000000" stroke-width="2" opacity="0.4"/>
          <g filter="${mat}"><path d="M84,64.4 Q100,69 116,64.4 L116,73.6 Q100,78.2 84,73.6 Z" fill="${P.lin("silk-band", [[0, darken(c, 0.5)], [0.28, lighten(c, 0.3)], [0.6, c], [1, darken(c, 0.55)]])}"/></g>
          <path d="${wrap(67.6)} ${wrap(70.8)}" fill="none" stroke="${darken(c, 0.55)}" stroke-width="0.5" opacity="0.7"/>
          <g transform="translate(112,71)">${soft(tailL)}${soft(tailR)}<g filter="${mat}"><path d="${tailL}" fill="${silk}"/></g><g filter="${mat}"><path d="${tailR}" fill="${silk}"/></g>
            <path d="M0,5 C-3,14 -5,22 -9,29 M1,5 C3,13 5,19 9.6,25" fill="none" stroke="${darken(c, 0.6)}" stroke-width="0.6" opacity="0.6"/>
            <g filter="${mat}">${loop(1)}${loop(-1)}</g>
            <g filter="${mat}"><path d="M-3.4,-3 Q0,-4.6 3.4,-3 Q4.4,0.6 3.2,4 Q0,5.4 -3.2,4 Q-4.4,0.6 -3.4,-3 Z" fill="${silk}"/></g><path d="M-1.4,-2.8 Q-0.6,0.6 -1.6,3.8 M1.2,-2.6 Q1.8,0.6 1,3.6" fill="none" stroke="${darken(c, 0.6)}" stroke-width="0.45" opacity="0.7"/></g>`;
      }
      case "ivy": {
        const LEAF = "M0,0 C-1.4,-1.8 -4.2,-1.8 -5.4,0.4 C-4.8,1 -4.6,2 -5,3.4 C-3.4,3 -2.3,3.8 -1.8,5.4 C-1.2,7 -0.5,8.2 0,9.4 C0.5,8.2 1.2,7 1.8,5.4 C2.3,3.8 3.4,3 5,3.4 C4.6,2 4.8,1 5.4,0.4 C4.2,-1.8 1.4,-1.8 0,0 Z";
        const mat = P.bevel("leaf-mat", { s: 0.5, d: 0.45, hi: 0.4, lo: 0.5, hc: "#e9ffc4", lc: "#04140a" });
        const greens = [P.lin("ivy1", [[0, "#8dbb5c"], [0.55, "#3f7a3a"], [1, "#153e22"]], [0, 0, 1, 1]), P.lin("ivy2", [[0, "#6fa452"], [0.55, "#2c6334"], [1, "#0f301c"]], [0, 0, 1, 1])];
        const leaf = (x, y, r, s, k) => `<g transform="translate(${x},${y}) rotate(${r}) scale(${n1(s * 1.32)})"><path d="${LEAF}" transform="translate(0.8,1.2)" fill="#000000" opacity="0.4" filter="${P.blur(0.8)}"/><g filter="${mat}"><path d="${LEAF}" fill="${greens[k % 2]}"/></g><path d="M0,0 V8 M0,1 L-4.4,0.8 M0,1 L4.4,0.8 M0,2.4 L-3.6,3 M0,2.4 L3.6,3" fill="none" stroke="#dcefad" stroke-width="0.4" opacity="0.8"/></g>`;
        const vine = { d: "#20140a", m: "#5b4324", l: "#9a8048" };
        const trail = sample((t) => cubic([115, 70], [126, 76], [120, 92], [133, 104], t), 14);
        const trail2 = sample((t) => cubic([85, 70], [76, 76], [79, 84], [71, 92], t), 10);
        return `${wound([65.4, 71], 1.8, vine)}${cord(sample((t) => cubic([84.4, 72], [94, 80], [106, 66], [115.6, 67], t), 14), 1.7, vine)}
          ${cord(trail, 1.5, vine)}${cord(trail2, 1.3, vine)}
          ${leaf(119, 73, -64, 1, 0)}${leaf(122.8, 83, 52, 0.95, 1)}${leaf(125, 93, -62, 0.95, 0)}${leaf(132.6, 103, -20, 0.95, 1)}
          ${leaf(79.6, 76, 60, 0.9, 1)}${leaf(71.4, 91, 24, 0.95, 0)}
          ${leaf(93, 70, 12, 0.95, 0)}${leaf(107, 69, -10, 0.95, 1)}
          ${[[128.6, 90.6], [130.8, 92.4], [130, 89.2]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.35" fill="${P.rad("berry", [[0, "#8d8bb8"], [0.4, "#2b2950"], [1, "#0a0916"]])}"/>`).join("")}`;
      }
      case "pearls": {
        const pearl = P.rad("pearl", [[0, "#ffffff"], [0.35, "#f6ece6"], [0.7, "#c9bcc4"], [1, "#6b6377"]]);
        const row = (pts, r) => pts.map(([x, y]) => `<circle cx="${n1(x)}" cy="${n1(y)}" r="${r}" fill="${pearl}"/><circle cx="${n1(x - r * 0.35)}" cy="${n1(y - r * 0.4)}" r="${n1(r * 0.24)}" fill="#ffffff"/><path d="M${n1(x - r * 0.5)},${n1(y + r * 0.62)} A${n1(r * 0.8)} ${n1(r * 0.8)} 0 0 0 ${n1(x + r * 0.7)},${n1(y + r * 0.3)}" fill="none" stroke="#ffd9e2" stroke-width="0.35" opacity="0.8"/>`).join("");
        const swag = (x1, y1, dip, n, r) => row(sample((t) => cubic([85.6, 72], [x1, y1], [200 - x1, y1 + dip], [114.4, 72], t), n), r);
        return `<path d="${wrap(74.6)}" fill="none" stroke="#000000" stroke-width="2.6" opacity="0.4"/>
          ${row(sample((t) => onWrap(65.4, t, 2), 10), 1.75)}${row(sample((t) => onWrap(69.6, t, 2), 10), 1.75)}
          ${row(sample((t) => cubic([115, 71], [128, 74], [133, 88], [128, 102], t), 14), 1.75)}
          <g transform="translate(127.6,105)"><path d="M0,-2 L3,1.6 L0,5 L-3,1.6 Z" fill="${P.cyl("gold", gold)}" stroke="${gold.d}" stroke-width="0.4"/></g>
          <path d="M127.6,110 C124,115.6 123,118.6 124.4,121 C126,123.6 129.2,123.6 130.8,121 C132.2,118.6 131.2,115.6 127.6,110 Z" fill="${pearl}" stroke="#6b6377" stroke-width="0.3"/><ellipse cx="126.2" cy="117.6" rx="0.8" ry="1.6" fill="#ffffff"/>`;
      }
      case "feathers": {
        const owl = ["#5a3a1e", "#dcc39a"];
        const ties = sample((t) => cubic([114.6, 71], [120, 73], [123, 77], [123.6, 82], t), 7);
        return `${wound([65.4, 68.4, 71.4], 2.8, DARK)}
          <g transform="translate(121.6,82) rotate(-34)">${feather(38, 6, "#2d333c", "#aeb8c4")}</g>
          <g transform="translate(123,82) rotate(14)">${feather(34, 5.4, "#6e2f1c", "#d9a066")}</g>
          <g transform="translate(122.4,82) rotate(-9)">${feather(44, 6.6, owl[0], owl[1])}</g>
          ${cord(ties, 1.8, DARK)}${wound([], 0, DARK).slice(0, 0)}
          <circle cx="123" cy="81.6" r="2.9" fill="${P.rad("turq", [[0, "#c9fff2"], [0.35, "#36a99a"], [1, "#0c3d3a"]])}" stroke="#0a2624" stroke-width="0.4"/><circle cx="122" cy="80.6" r="0.7" fill="#ffffff"/>
          <circle cx="119.6" cy="76" r="1.9" fill="${P.ball("silver-ball", silver)}" stroke="${silver.d}" stroke-width="0.3"/>`;
      }
      case "key": {
        const bow = `${circ(0, 4.4, 4.4)} ${circ(-5.2, 10.4, 3.9)} ${circ(5.2, 10.4, 3.9)} ${circ(0, 4.4, 2.3)} ${circ(-5.2, 10.4, 1.9)} ${circ(5.2, 10.4, 1.9)}`;
        const rest = "M-3.4,13.4 H3.4 V16 H2.2 V18.4 H1.7 V44 Q0,46 -1.7,44 V18.4 H-2.2 V16 H-3.4 Z M1.4,33 H8.4 V36.6 H6 V38.2 H8.4 V42.8 H5.4 V41 H3.8 V42.8 H1.4 Z";
        const mat = P.bevel("key-mat", { s: 0.7, d: 0.6, hi: 0.7, lo: 0.7, hc: "#ffe7ae", lc: "#1b0e02", grain: { f: 0.3, c: [0.16, 0.24, 0.17], k: 4, b: -2.1 } });
        return `${wound([65.8, 69.4], 2.4, DARK)}${cord(sample((t) => cubic([114.6, 70], [123, 72], [128, 78], [129.6, 87], t), 12), 1.5, DARK)}
          <g transform="translate(130,85) rotate(-13)">
            <path d="${bow} ${rest}" transform="translate(1.6,2.2)" fill-rule="evenodd" fill="#000000" opacity="0.5" filter="${P.blur(1.1)}"/>
            <g filter="${mat}"><path d="${bow} ${rest}" fill-rule="evenodd" fill="${P.lin("key", [[0, "#d9b36a"], [0.5, "#8b6230"], [1, "#4a2f12"]], [0, 0, 1, 0.5])}"/></g>
            <circle cy="10.6" r="1.5" fill="${P.rad("garnet", [[0, "#ff9c7a"], [0.4, "#c51f2d"], [1, "#3d040a"]])}"/>
            <path d="M-0.7,19 V43" stroke="#ffeec2" stroke-width="0.5" opacity="0.7"/><path d="M-2.4,21.4 h4.8 M-2.4,23 h4.8" stroke="#3a220a" stroke-width="0.6"/>
          </g>`;
      }
      default: {
        // twine: four turns, a bow and two frayed ends
        const fray = (x, y, a) => [-0.5, -0.15, 0.2, 0.55].map((k) => `M${x},${y} l${n1(Math.sin(a + k) * 4.4)},${n1(Math.cos(a + k) * 4.4)}`).join(" ");
        const c = (a, b, d, e, n) => cord(sample((t) => cubic(a, b, d, e, t), n), 1.9, HEMP);
        return `${wound([64.8, 67.6, 70.4, 73.2], 2.9, HEMP, 22)}
          ${c([108, 72], [112, 82], [116, 88], [113.6, 97], 13)}${c([109, 72], [118, 78], [122, 84], [123.6, 93], 13)}
          <path d="${fray(113.6, 97, -0.2)} ${fray(123.6, 93, 0.15)}" stroke="${HEMP.l}" stroke-width="0.5" stroke-linecap="round"/>
          ${cord(sample((t) => cubic([108, 71], [94, 58], [90, 80], [108, 72.6], t), 14), 1.9, HEMP)}${cord(sample((t) => cubic([108, 71], [124, 58], [128, 80], [108, 72.6], t), 14), 1.9, HEMP)}
          <ellipse cx="108.2" cy="71.8" rx="3" ry="2.6" fill="${HEMP.m}" stroke="${HEMP.d}" stroke-width="0.6"/><path d="M106.4,70.6 l3,2.6 M107.6,69.8 l2.8,2.4" stroke="${HEMP.l}" stroke-width="0.7" stroke-linecap="round"/>`;
      }
    }
  }

  // --- 15. MOUNTS (metalwork, wicker, engraving on the glass) --------------
  // All of them follow the vessel's own outline, so they fit every shape.
  function renderMount(style, G, vessel, rng, P, hasLabel) {
    const { gold, iron } = METALS;
    const flat = vessel.faceted ? 0 : 1;
    const sagAt = (y) => flat * Math.min(5, G.halfAt(y) * 0.075);
    const band = (y0, y1, out = 1.2) => {
      const a = G.halfAt(y0) + out, b = G.halfAt(y1) + out;
      return `M${n1(100 - a)},${n1(y0)} Q100,${n1(y0 + sagAt(y0) * 2)} ${n1(100 + a)},${n1(y0)} L${n1(100 + b)},${n1(y1)} Q100,${n1(y1 + sagAt(y1) * 2)} ${n1(100 - b)},${n1(y1)} Z`;
    };
    const L = G.label;
    const footTop = G.bottom - Math.min(11, (G.bottom - G.bodyTop) * 0.08);
    const goldMat = () => P.bevel("mount-gold", { s: 0.7, d: 0.7, hi: 0.75, lo: 0.7, hc: "#fff3c4", lc: "#2a1703", grain: { f: 0.25, c: [0.25, 0.13, 0.02], k: 1.8, b: -1.05 } });
    // points of the glass at angle a (-90°…90°) and height y
    const at = (a, y) => [100 + Math.sin(a) * G.halfAt(y), y + sagAt(y) * Math.cos(a)];

    switch (style) {
      case "gilt": {
        const c = P.cyl("gold", gold);
        const yS = Math.min(G.bodyTop + 9, L.top - 14);
        let beads = "";
        for (let k = -7; k <= 7; k++) {
          const [x, y] = at((k / 7.6) * 1.5, footTop + 3.4);
          beads += `<circle cx="${n1(x)}" cy="${n1(y)}" r="1.35" fill="${P.ball("gold-ball", gold)}"/>`;
        }
        // lotus petals climbing from the foot, short behind tall
        const room = hasLabel ? footTop - L.bottom + 1 : 36;
        const petalH = Math.max(10, Math.min(27, room));
        let leaves = "";
        const petal = (a, h, wide) => {
          const [x0, y0] = at(a, footTop + 1);
          const [x1] = at(a, footTop - h);
          const w = G.halfAt(footTop - 3) * wide * Math.max(0.3, Math.cos(a));
          const ogee = (k) => {
            const ww = w * k, y2 = y0 - h * (0.5 + 0.5 * k);
            return `M${n1(x0 - ww)},${n1(y0)} C${n1((x0 + x1) / 2 - ww * 1.25)},${n1(y0 - (y0 - y2) * 0.55)} ${n1(x1 - ww * 0.15)},${n1(y0 - (y0 - y2) * 0.62)} ${n1(x1)},${n1(y2)} C${n1(x1 + ww * 0.15)},${n1(y0 - (y0 - y2) * 0.62)} ${n1((x0 + x1) / 2 + ww * 1.25)},${n1(y0 - (y0 - y2) * 0.55)} ${n1(x0 + ww)},${n1(y0)} Z`;
          };
          return `<g filter="${goldMat()}"><path d="${ogee(1)}" fill="${P.lin("leaf-gold", [[0, "#ffe9a8"], [0.45, "#cf9836"], [1, "#6b430f"]], [0, 0, 1, 0.7])}"/></g><path d="${ogee(0.62)}" fill="#6b430f" fill-opacity="0.35" stroke="${gold.d}" stroke-width="0.5" stroke-opacity="0.85"/><path d="M${n1(x0)},${n1(y0)} L${n1((x0 + x1) / 2)},${n1(y0 - h * 0.62)}" stroke="#ffe9a8" stroke-width="0.6" opacity="0.8"/><circle cx="${n1(x1)}" cy="${n1(y0 - h - 0.6)}" r="1.1" fill="${P.ball("gold-ball", gold)}"/>`;
        };
        for (const a of [-1.2, -0.66, -0.21, 0.21, 0.66, 1.2]) leaves += petal(a, petalH * 0.68, 0.2);
        for (const a of [-1.45, -0.92, -0.43, 0, 0.43, 0.92, 1.45]) leaves += petal(a, petalH * (Math.abs(a) > 0.9 ? 1.2 : 1), 0.2);
        return `<path d="${band(footTop + 1, G.bottom + 1, 2.4)}" transform="translate(0,2)" fill="#000000" opacity="0.5" filter="${P.blur(1.4)}"/>
          ${leaves}
          <g filter="${goldMat()}"><path d="${band(footTop, G.bottom + 1, 2.2)}" fill="${c}"/></g>
          ${beads}
          <g filter="${goldMat()}"><path d="${band(yS, yS + 4.4, 1.6)}" fill="${c}"/></g>
          <path d="${`M${n1(100 - G.halfAt(yS + 2))},${n1(yS + 2.2)} Q100,${n1(yS + 2.2 + sagAt(yS) * 2)} ${n1(100 + G.halfAt(yS + 2))},${n1(yS + 2.2)}`}" fill="none" stroke="${gold.d}" stroke-width="0.9" stroke-dasharray="0.1 2.2" stroke-linecap="round"/>`;
      }
      case "cage": {
        const mat = P.bevel("iron-mat", { s: 0.6, d: 0.6, hi: 0.75, lo: 0.7, hc: "#d7e2ec", grain: { f: 0.35, c: [0.32, 0.16, 0.07], k: 4, b: -2.2 } });
        const yT = G.bodyTop + 6;
        const yB = G.bottom - 7;
        let ribs = "";
        let rivets = "";
        const angles = [-1.5, -0.95, -0.36, 0.36, 0.95, 1.5];
        for (const a of angles) {
          const pts = [];
          for (let k = 0; k <= 26; k++) pts.push(at(a, yT + ((yB - yT) * k) / 26));
          ribs += `<path d="${line(pts)}" fill="none" stroke="${P.lin("iron-rib", [[0, iron.l], [1, iron.m]], [0, 80, 0, 230], true)}" stroke-width="${n1(1.7 + 1.1 * Math.cos(a))}" stroke-linejoin="round" stroke-linecap="round"/>`;
        }
        const rings = [[yT - 2, 4.6], [yB - 1, 7]];
        const between = L.bottom + (yB - L.bottom) / 2 - 2;
        if (!hasLabel) rings.push([G.maxHalfY - 2, 4.2]);
        else if (yB - L.bottom > 22) rings.push([between, 3.8]);
        let hoops = "";
        for (const [y, h] of rings) {
          hoops += `<path d="${band(y, y + h, 1.8)}" fill="${P.cyl("iron", iron)}"/>`;
          for (const a of angles) {
            const [x, yy] = at(a * 0.97, y + h / 2);
            rivets += `<circle cx="${n1(x)}" cy="${n1(yy)}" r="1.25" fill="${P.ball("iron-ball", iron)}" stroke="#050607" stroke-width="0.3"/>`;
          }
        }
        return `<g transform="translate(1.2,1.8)" opacity="0.5" filter="${P.blur(1.1)}">${ribs.replace(/stroke="url[^"]*"/g, 'stroke="#000000"')}</g><g filter="${mat}">${ribs}</g><g filter="${mat}">${hoops}</g>${rivets}`;
      }
      case "wicker": {
        const y1 = G.bottom + 1;
        const y0 = Math.max(hasLabel ? L.bottom + 5 : G.bodyTop + 30, G.bottom - 62);
        const rows = Math.max(3, Math.round((y1 - y0) / 3.3));
        const rh = (y1 - y0) / rows;
        const cols = Math.max(6, Math.round(G.maxHalf / 6.6));
        const tones = ["#d9b272", "#c69a58", "#b98947"];
        let weave = "";
        let dark = "";
        for (let r = 0; r < rows; r++) {
          const y = y0 + rh * (r + 0.5);
          for (let k = 0; k <= cols; k++) {
            const a0 = -1.62 + ((k + (r % 2 ? 0.5 : 0)) * 3.24) / cols;
            const [xa, ya] = at(Math.max(-1.57, a0 - 1.75 / cols), y);
            const [xb, yb] = at(Math.min(1.57, a0 + 1.75 / cols), y);
            if (xb - xa < 0.8) continue;
            const shade = Math.pow(Math.abs(Math.sin(a0 + 0.35)), 2.4) * 0.6;
            const tone = darken(tones[Math.floor(rng() * 3)], Math.min(0.75, shade));
            const xm = (xa + xb) / 2, ym = (ya + yb) / 2, h = rh * 0.52;
            weave += `<path d="M${n1(xa)},${n1(ya - h * 0.2)} Q${n1(xm)},${n1(ym - h * 1.9)} ${n1(xb)},${n1(yb - h * 0.2)} V${n1(yb + h * 0.4)} Q${n1(xm)},${n1(ym + h * 1.5)} ${n1(xa)},${n1(ya + h * 0.4)} Z" fill="${tone}" stroke="#2e1a08" stroke-width="0.4"/><path d="M${n1(xa + (xm - xa) * 0.4)},${n1(ym - h * 0.45)} Q${n1(xm)},${n1(ym - h * 0.95)} ${n1(xb - (xb - xm) * 0.4)},${n1(ym - h * 0.45)}" fill="none" stroke="#ffe9b8" stroke-width="0.45" opacity="${(0.75 - shade).toFixed(2)}"/>`;
          }
        }
        dark = `<path d="${band(y0, y1, 1.6)}" fill="#2a1808"/>`;
        const hoop = (y, out) => sample((t) => { const u = t * 2 - 1; return [100 + u * (G.halfAt(y) + out), y + sagAt(y) * Math.sqrt(Math.max(0, 1 - u * u)) - 0.4]; }, 24);
        const rim = hoop(y0, 1.6);
        const foot = hoop(G.bottom - 2.4, 2);
        return `${dark}${weave}<path d="${line(rim)}" transform="translate(0,2.6)" fill="none" stroke="#000000" stroke-width="3" opacity="0.4" filter="${P.blur(1.1)}"/>${cord(rim, 5, { d: "#2e1a08", m: "#a87b3e", l: "#f0d090" })}${cord(foot, 4.4, { d: "#2e1a08", m: "#94682f", l: "#d9b272" })}`;
      }
      case "etched": {
        // wheel-cut decoration: a chart of stars between two ruled bands
        let d = "";
        let f = "";
        const star = (x, y, r) => {
          let p = "";
          for (let k = 0; k < 16; k++) {
            const a = (k * Math.PI) / 8 - Math.PI / 2;
            const q = k % 2 ? r * 0.28 : k % 4 ? r * 0.6 : r;
            p += `${k ? "L" : "M"}${n1(x + Math.cos(a) * q)},${n1(y + Math.sin(a) * q)}`;
          }
          return p + "Z ";
        };
        const ring = (y) => `M${n1(100 - G.halfAt(y) + 1)},${n1(y)} Q100,${n1(y + sagAt(y) * 2)} ${n1(100 + G.halfAt(y) - 1)},${n1(y)} `;
        const belt = (y) => {
          d += ring(y) + ring(y + 1.4) + ring(y + 8.6) + ring(y + 10);
          for (let k = -6; k <= 6; k++) {
            const a = (k / 6.6) * 1.5;
            const [x, yy] = at(a, y + 5);
            const w = Math.max(0.5, Math.cos(a) * 2);
            if (k % 2) f += `M${n1(x)},${n1(yy - 2.8)} L${n1(x + w)},${n1(yy)} L${n1(x)},${n1(yy + 2.8)} L${n1(x - w)},${n1(yy)} Z `;
            else d += circ(x, yy, +(w * 0.8).toFixed(1)) + " ";
          }
        };
        const top = Math.min(G.bodyTop + 7, L.top - 22);
        belt(Math.max(G.bodyTop + 4, top));
        belt(G.bottom - 21);
        const prev = [];
        for (let i = 0; i < 13; i++) {
          const y = G.bodyTop + 22 + ((G.bottom - 48 - G.bodyTop) * i) / 12;
          const a = (i % 2 ? 1 : -1) * (0.3 + rng() * 0.8);
          const [x, yy] = at(a, y);
          f += star(x, yy, 2.2 + rng() * 2.4);
          prev.push([x, yy]);
        }
        for (let i = 2; i < prev.length; i++) if (i % 4 !== 1) d += `M${n1(prev[i - 2][0])},${n1(prev[i - 2][1])} L${n1(prev[i][0])},${n1(prev[i][1])} `;
        const [mx, my] = at(0, G.bodyTop + (hasLabel ? 0.86 : 0.45) * (G.bottom - G.bodyTop) - (hasLabel ? 6 : 0));
        if (!hasLabel) f += `M${n1(mx + 3)},${n1(my - 13)} a13,13 0 1 0 10,17 a10.6,10.6 0 1 1 -10,-17 Z `;
        return `<g clip-path="${P.ref("glass-clip")}"><path d="${d}" transform="translate(0.5,0.6)" fill="none" stroke="#000000" stroke-width="0.7" opacity="0.4"/><path d="${f}" transform="translate(0.5,0.7)" fill="#000000" opacity="0.35"/><path d="${d}" fill="none" stroke="#f4fbff" stroke-width="0.6" opacity="0.75"/><path d="${f}" fill="#f4fbff" fill-opacity="0.62" stroke="#ffffff" stroke-width="0.3" stroke-opacity="0.8"/></g>`;
      }
      case "mended": {
        // broken once, and joined again with gold
        const paths = [];
        const grow = (x, y, a, len, w, depth) => {
          const pts = [[x, y]];
          const n = 3 + Math.floor(rng() * 2);
          for (let k = 0; k < n; k++) {
            a += (rng() - 0.5) * 0.62;
            x += Math.cos(a) * (len / n);
            y += Math.sin(a) * (len / n);
            pts.push([x, y]);
            if (depth < 2 && k > 0 && rng() < 0.55) grow(x, y, a + (rng() < 0.5 ? -1 : 1) * (0.6 + rng() * 0.4), len * 0.6, w * 0.72, depth + 1);
          }
          paths.push([pts, w]);
        };
        const hub = [100 - G.maxHalf * 0.52, (hasLabel ? L.top - 9 : G.maxHalfY - 6)];
        for (let k = 0; k < 6; k++) grow(hub[0], hub[1], (k / 6) * Math.PI * 2 + rng() * 0.5, G.maxHalf * (0.75 + rng() * 0.5), 1.5, 0);
        const low = [100 + G.maxHalf * 0.4, G.bottom - 16];
        for (let k = 0; k < 4; k++) grow(low[0], low[1], (k / 4) * Math.PI * 2 + rng(), G.maxHalf * 0.6, 1.2, 1);
        const all = (c, extra) => paths.map(([p, w]) => `<path d="${line(p)}" fill="none" stroke="${c}" stroke-width="${n1(w + extra)}" stroke-linejoin="round" stroke-linecap="round"/>`).join("");
        return `<g clip-path="${P.ref("glass-clip")}"><g transform="translate(0.7,1)" opacity="0.5">${all("#000000", 0.6)}</g><g filter="${P.bevel("mend-mat", { s: 0.4, d: 0.35, hi: 0.9, lo: 0.7, hc: "#fff6cf", lc: "#4a2a05" })}">${all("#d8a43c", 0)}</g></g>`;
      }
      default:
        return "";
    }
  }

  // --- 16. MASTER SVG RENDERER ---------------------------------------------
  // Returns a complete <svg> element as a string.
  //   opts.uid      suffix for every internal id, so several bottles can share
  //                 one page without their gradients and masks colliding
  //   opts.width / opts.height   rendered size (defaults 220 × 286); under
  //                 FINE_WIDTH the surface grain is left out (it can't be seen)
  //   opts.title    accessible name
  //   opts.animate  true adds gentle motion (rising bubbles, twinkling motes);
  //                 leave it off for thumbnails and exported files
  const FINE_WIDTH = 130;

  function renderSVG(potion, studioRaw, opts = {}) {
    const uid = String(opts.uid ?? "main").replace(/[^A-Za-z0-9_-]/g, "") || "main";
    const width = Math.max(1, Math.round(num(opts.width, 220)));
    const height = Math.max(1, Math.round(num(opts.height, 286)));
    const fine = width >= FINE_WIDTH;
    const P = painter(uid, fine);
    const { ref, blur } = P;
    const st = resolveStudio(potion, studioRaw);
    const { vessel, tags } = potion;
    const G = vesselGeometry(vessel);
    const rng = createRNG(potion.seed + ":svg");
    const rand = (a, b) => a + rng() * (b - a);
    const has = (t) => tags.includes(t);
    const animate = Boolean(opts.animate);
    const { col1, col2, texture } = st;
    const colMid = mix(col1, col2, 0.5);
    const glass = vessel.glass;
    const noiseSeed = hashSeed(potion.seed) % 97;
    const left = 100 - G.maxHalf;
    const right = 100 + G.maxHalf;

    // Liquid level. The hollow is the outline shrunk by the wall thickness.
    const liquidBottom = G.bottom - WALL - 3;
    const liquidTop = liquidBottom - st.fill * (liquidBottom - 64);
    const liquidH = liquidBottom - liquidTop;
    const inner = (y) => Math.max(2, G.halfAt(y) - WALL);
    const xIn = (y, spread = 0.8) => 100 + (rng() * 2 - 1) * inner(y) * spread;
    const surfRx = inner(liquidTop);
    const surfRy = Math.max(1.2, Math.min(6.5, surfRx * 0.16)) * (has("viscous") ? 1.2 : 1);
    const area = (fill, extra = "") => `<rect x="${n1(left)}" y="${n1(liquidTop)}" width="${n1(right - left)}" height="${n1(G.bottom - liquidTop)}" fill="${fill}" ${extra}/>`;
    // a level seen slightly from above, gently uneven: its front edge
    const level = (y, wob) => {
      const w = inner(y) + 3;
      const ry = Math.max(1.4, Math.min(6.5, w * 0.16));
      return `M${n1(100 - w)},${n1(y)} C${n1(100 - w * 0.6)},${n1(y + ry * 1.3 + wob)} ${n1(100 - w * 0.1)},${n1(y + ry * 1.3 - wob)} ${n1(100 + w * 0.3)},${n1(y + ry * 1.2)} S${n1(100 + w * 0.8)},${n1(y + ry * 0.8)} ${n1(100 + w)},${n1(y)}`;
    };
    const slab = (y, wob, fill, extra = "") => `<path d="${level(y, wob)} V250 H${n1(left - 5)} V${n1(y)} Z" fill="${fill}" ${extra}/>`;
    const star = (x, y, r, color, o) => `<g opacity="${n1(o)}"><circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(r * 0.55)}" fill="${color}" opacity="0.35" filter="${blur(0.7)}"/><path d="M${n1(x - r)},${n1(y)} H${n1(x + r)} M${n1(x)},${n1(y - r * 1.25)} V${n1(y + r * 1.25)}" stroke="${color}" stroke-width="0.28"/><circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(Math.max(0.35, r * 0.2))}" fill="#ffffff"/></g>`;

    // ---- the liquid itself
    const grad = P.lin("liq", [[0, lighten(col1, 0.08)], [0.3, col1], [0.72, mix(colMid, col2, 0.4)], [1, darken(col2, 0.12)]], [0, liquidTop, 0, liquidBottom + 4], true);
    // slow clouds in the liquid: what keeps a plain colour from looking flat
    const clouds = (dark, light, amount = 1) => fine
      ? area("#000000", `filter="${P.cloud("cloud-d", "0.018 0.03", dark, 3.2, -1.75, noiseSeed)}" opacity="${0.5 * amount}"`) + area("#000000", `filter="${P.cloud("cloud-l", "0.016 0.034", light, 3.2, -1.75, noiseSeed + 5)}" opacity="${0.42 * amount}"`)
      : "";
    let body = area(grad);
    let overlay = "";
    let surfaceColor = lighten(col1, 0.22);
    let glowColor = lighten(mix(col1, col2, 0.55), 0.4); // light coming through, lower right
    let glow = 0.62;

    if (texture === "layered") {
      const y1 = liquidTop + liquidH * 0.35;
      const y2 = liquidTop + liquidH * 0.69;
      const vertical = (name, c, a, b) => P.lin(name, [[0, lighten(c, 0.16)], [1, darken(c, 0.2)]], [0, a, 0, b], true);
      body = area(vertical("lay1", col1, liquidTop, y1 + 6))
        + slab(y1 - 1.8, 1.6, lighten(colMid, 0.45), 'opacity="0.8"') + slab(y1, 1.6, vertical("lay2", colMid, y1, y2 + 6))
        + slab(y2 - 1.8, -1.8, lighten(col2, 0.45), 'opacity="0.8"') + slab(y2, -1.8, vertical("lay3", col2, y2, liquidBottom));
      overlay = clouds(darken(col2, 0.6), lighten(col1, 0.5), 0.7);
      for (const [y, c] of [[y1, colMid], [y2, col2]]) {
        for (let i = 0; i < 4; i++) {
          const x = xIn(y, 0.75);
          const h = rand(5, 12);
          overlay += `<path d="M${n1(x - 2.4)},${n1(y + 5)} C${n1(x - 1)},${n1(y + 3)} ${n1(x - 0.8)},${n1(y - h * 0.4)} ${n1(x)},${n1(y - h)} C${n1(x + 0.8)},${n1(y - h * 0.4)} ${n1(x + 1)},${n1(y + 3)} ${n1(x + 2.4)},${n1(y + 5)} Z" fill="${c}" opacity="0.5" filter="${blur(0.8)}"/>`;
        }
      }
    } else if (texture === "rainbow") {
      surfaceColor = "#d9576d";
      glowColor = "#ffffff";
      glow = 0.3;
      const hues = ["#b3273f", "#d9682a", "#e3b23c", "#3c9b63", "#1f8794", "#2b57a5", "#5e35a0"];
      const step = (liquidH + 10) / hues.length;
      body = area(hues[0]) + `<g filter="${P.warp("prism", "0.012 0.03", 26, noiseSeed, 0.7)}">${hues.map((h, i) => `<path d="M${n1(left - 20)},${n1(liquidTop - 8 + step * i)} Q100,${n1(liquidTop + step * i + 6)} ${n1(right + 20)},${n1(liquidTop - 8 + step * i)} V${n1(liquidTop + step * (i + 1) + 6)} H${n1(left - 20)} Z" fill="${h}"/>`).join("")}
        ${hues.map((h, i) => `<path d="M${n1(left - 20)},${n1(liquidTop - 8 + step * i)} Q100,${n1(liquidTop + step * i + 6)} ${n1(right + 20)},${n1(liquidTop - 8 + step * i)}" fill="none" stroke="#fff3da" stroke-width="1" opacity="0.55"/>`).join("")}</g>`;
      for (let i = 0; i < 26; i++) {
        const y = rand(liquidTop + 6, liquidBottom - 3);
        overlay += `<circle cx="${n1(xIn(y, 0.9))}" cy="${n1(y)}" r="${n1(rand(0.25, 0.8))}" fill="#fff8e6" opacity="${n1(rand(0.4, 0.95))}"/>`;
      }
    } else if (texture === "astral") {
      surfaceColor = "#4a3480";
      glowColor = mix(col1, "#7a5cff", 0.4);
      glow = 0.4;
      const gx = 100 - G.maxHalf * 0.12;
      const gy = liquidTop + liquidH * 0.44;
      const arm = (turn, c, w, o) => `<path d="${line(sample((t) => { const a = turn + t * 5.4; const r = 1.5 + t * G.maxHalf * 0.62; return [gx + Math.cos(a) * r, gy + Math.sin(a) * r * 0.5]; }, 30))}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" opacity="${o}" filter="${blur(w > 4 ? 2.6 : 1.1)}"/>`;
      let stars = "";
      for (let i = 0; i < 70; i++) {
        const y = rand(liquidTop + 3, liquidBottom - 1);
        const x = xIn(y, 0.96);
        const o = rand(0.3, 1);
        stars += i % 12 === 0
          ? `<g>${twinkle(animate, rand(1.8, 3.6), rand(0, 4), 0.2, 1)}${star(x, y, rand(2.2, 4), i % 24 ? "#ffffff" : lighten(col1, 0.6), 1)}</g>`
          : `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(rand(0.2, 0.75))}" fill="${i % 5 === 0 ? lighten(col1, 0.65) : i % 7 === 0 ? "#ffe2b0" : "#ffffff"}" opacity="${n1(o)}"/>`;
      }
      body = area(P.lin("astral", [[0, "#1d1140"], [0.5, "#0c0820"], [1, "#04030c"]], [0, liquidTop, 0, liquidBottom + 4], true))
        + (fine ? area("#000000", `filter="${P.cloud("neb1", "0.022 0.03", col1, 4.4, -2.2, noiseSeed)}" opacity="0.85"`) + area("#000000", `filter="${P.cloud("neb2", "0.02 0.036", lighten(col2, 0.1), 4.4, -2.25, noiseSeed + 9)}" opacity="0.8"`) : "")
        + `<g transform="rotate(-18 ${n1(gx)} ${n1(gy)})">${arm(0, col1, 7, 0.55)}${arm(Math.PI, col2, 7, 0.55)}${arm(0.2, "#ffffff", 1.8, 0.55)}${arm(Math.PI + 0.2, "#ffffff", 1.8, 0.5)}<ellipse cx="${n1(gx)}" cy="${n1(gy)}" rx="7" ry="4" fill="#fff4dc" opacity="0.9" filter="${blur(1.8)}"/></g>${stars}`;
    } else if (texture === "suspended") {
      // gold leaf: creased flakes at three depths
      overlay = clouds(darken(col2, 0.6), lighten(col1, 0.45));
      const n = Math.round(22 + liquidH * 0.12);
      for (let i = 0; i < n; i++) {
        const depth = i / n; // far to near
        const y = rand(liquidTop + 5, liquidBottom - 2);
        const x = xIn(y, 0.88);
        const s = 0.9 + depth * rand(1.4, 4.2);
        const p = [0, 1, 2, 3, 4, 5].map((k) => { const a = (k / 6) * Math.PI * 2; const r = s * rand(0.55, 1.15); return [Math.cos(a) * r, Math.sin(a) * r * 0.75]; });
        const pts = (l) => l.map(([a, b]) => `${n1(a)},${n1(b)}`).join(" ");
        const spin = n1(rand(0, 360));
        const fade = depth < 0.35 ? ` filter="${blur(0.5)}"` : "";
        overlay += `<g transform="translate(${n1(x)},${n1(y)}) rotate(${spin})" opacity="${n1(0.45 + depth * 0.55)}"${fade}><polygon points="${pts(p)}" fill="#a86f16"/><polygon points="${pts([p[0], p[1], p[2], p[3]])}" fill="#f7d77e"/><polygon points="${pts([p[0], p[1], p[3]])}" fill="#fff4c4" opacity="0.75"/></g>`;
      }
    } else if (texture === "marbled") {
      // combed inks: warped stripes of both colours
      const inks = [darken(col2, 0.45), lighten(col2, 0.3), col1, lighten(col1, 0.6), darken(col1, 0.35), col2];
      let stripes = "";
      const w = 6.4;
      for (let i = 0, x = left - 40; x < right + 40; i++) {
        const sw = w * (0.35 + ((i * 7) % 5) * 0.28);
        stripes += `<path d="M${n1(x)},${n1(liquidTop - 30)} L${n1(x + 34)},${n1(G.bottom + 20)}" stroke="${inks[i % inks.length]}" stroke-width="${n1(sw + 0.6)}"/>`;
        x += sw;
      }
      body = area(colMid) + `<g filter="${P.warp("marble", "0.016 0.011", 80, noiseSeed, 1, 1)}">${stripes}</g>`;
      glow = 0.4;
      surfaceColor = lighten(colMid, 0.25);
    } else if (texture === "voltaic") {
      const hot = lighten(col1, 0.7);
      body = area(P.lin("volt", [[0, darken(col1, 0.25)], [0.5, darken(colMid, 0.45)], [1, darken(col2, 0.6)]], [0, liquidTop, 0, liquidBottom], true));
      overlay = clouds("#000000", lighten(col1, 0.25), 1.2);
      const bolt = (x, y, x2, y2, w, depth) => {
        let pts = [[x, y], [x2, y2]];
        for (let k = 0; k < 4; k++) {
          const next = [pts[0]];
          for (let i = 1; i < pts.length; i++) {
            const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
            const off = Math.hypot(bx - ax, by - ay) * rand(-0.24, 0.24);
            next.push([(ax + bx) / 2 + off, (ay + by) / 2 + off * 0.3], [bx, by]);
          }
          pts = next;
        }
        let out = `<path d="${line(pts)}" fill="none" stroke="${hot}" stroke-width="${n1(w * 3.4)}" opacity="0.4" stroke-linejoin="round" filter="${blur(1.8)}"/><path d="${line(pts)}" fill="none" stroke="#ffffff" stroke-width="${n1(w)}" stroke-linejoin="round" stroke-linecap="round"/>`;
        if (depth < 2) for (const i of [4, 8, 11]) {
          const [bx, by] = pts[i];
          const l = liquidH * rand(0.12, 0.26);
          const dir = rng() < 0.5 ? -1 : 1;
          out += bolt(bx, by, bx + dir * l * rand(0.5, 1), by + l * 0.8, w * 0.55, depth + 1);
        }
        return out;
      };
      const core = [100 + rand(-6, 6), liquidTop + liquidH * 0.42];
      for (let i = 0; i < 3; i++) {
        const a = rand(-0.5, 0.5) + [-Math.PI / 2, Math.PI * 0.2, Math.PI * 0.8][i];
        const r = Math.min(liquidH * 0.48, inner(core[1]) * 0.95);
        overlay += `<g>${bolt(core[0], core[1], core[0] + Math.cos(a) * r, core[1] + Math.sin(a) * r * 1.05, 1.3, 1)}${animate ? `<animate attributeName="opacity" values="1;0.2;0.95;0.4;1" dur="${n1(rand(1.6, 3))}s" begin="-${n1(rand(0, 2))}s" repeatCount="indefinite"/>` : ""}</g>`;
      }
      overlay += `<circle cx="${n1(core[0])}" cy="${n1(core[1])}" r="9" fill="${hot}" opacity="0.65" filter="${blur(4)}"/><circle cx="${n1(core[0])}" cy="${n1(core[1])}" r="2.2" fill="#ffffff" filter="${blur(0.7)}"/>`;
      glowColor = lighten(col1, 0.3);
    } else if (texture === "ember") {
      // cooling lava: a dark crust, split by veins of fire
      const fire = mix(col1, "#ff7a14", 0.55);
      surfaceColor = mix("#ff9a3a", col1, 0.3);
      glowColor = "#ffb04a";
      glow = 0.45;
      body = area(P.lin("lava", [[0, fire], [0.55, darken(fire, 0.25)], [1, "#ffd05a"]], [0, liquidTop, 0, liquidBottom], true))
        + (fine ? area("#000000", `filter="${P.cloud("crust", "0.045 0.06", "#1a0705", 9, -0.75, noiseSeed, "turbulence", 2)}" opacity="0.94"`)
          + area("#000000", `filter="${P.cloud("crust2", "0.03 0.05", "#000000", 3, -1.5, noiseSeed + 4)}" opacity="0.5"`) : area("#1a0705", 'opacity="0.55"'));
      for (let i = 0; i < 16; i++) {
        const y = rand(liquidTop + 4, liquidBottom);
        overlay += `<circle cx="${n1(xIn(y, 0.9))}" cy="${n1(y)}" r="${n1(rand(0.3, 1.1))}" fill="#ffe39a" opacity="${n1(rand(0.5, 1))}"/>`;
      }
    } else if (texture === "smoke") {
      // more vapour than liquid: it curls on itself and climbs the glass
      const pale = lighten(col1, 0.75);
      surfaceColor = lighten(col1, 0.35);
      body = area(P.lin("fume", [[0, darken(col1, 0.3)], [0.6, darken(colMid, 0.55)], [1, darken(col2, 0.7)]], [0, liquidTop, 0, liquidBottom], true));
      let wisps = "";
      for (let i = 0; i < 12; i++) {
        const x0 = 100 + rand(-0.8, 0.8) * inner(liquidBottom - 12);
        const s = rand(10, 24) * (i % 2 ? 1 : -1);
        const yb = liquidBottom + 4;
        const h = liquidH * rand(0.7, 1.05);
        wisps += `<path d="M${n1(x0)},${n1(yb)} C${n1(x0 + s)},${n1(yb - h * 0.3)} ${n1(x0 - s)},${n1(yb - h * 0.55)} ${n1(x0 + s * 0.4)},${n1(yb - h)}" fill="none" stroke="${i % 3 ? pale : lighten(col2, 0.5)}" stroke-width="${n1(rand(4, 12))}" stroke-linecap="round" opacity="${n1(rand(0.35, 0.7))}"/>`;
      }
      overlay = `<g filter="${P.warp("fume-warp", "0.02 0.014", 46, noiseSeed, 2.4)}">${wisps}</g><g filter="${P.warp("fume-warp2", "0.03 0.02", 40, noiseSeed + 3, 0.2)}" opacity="0.6">${wisps.replace(/stroke-width="[^"]*"/g, 'stroke-width="0.8"')}</g>`;
    } else if (texture === "pearl") {
      // mother-of-pearl: satin folds that turn rose, green and blue
      const milk = lighten(colMid, 0.5);
      surfaceColor = lighten(col1, 0.6);
      glowColor = "#ffffff";
      const sheen = [milk, "#f3c9d8", lighten(col1, 0.35), "#bfe6dc", lighten(col2, 0.6), "#c8d0f5", "#ffffff", darken(milk, 0.22)];
      let folds = "";
      for (let i = 0; i < 26; i++) {
        const y = liquidTop - 20 + (i * (liquidH + 50)) / 26;
        folds += `<path d="M${n1(left - 20)},${n1(y + 14)} Q100,${n1(y - 12)} ${n1(right + 20)},${n1(y + 10)}" fill="none" stroke="${sheen[(i * 3) % sheen.length]}" stroke-width="${n1((liquidH + 50) / 26 + 1.5)}"/>`;
      }
      body = area(milk) + `<g filter="${P.warp("nacre", "0.013 0.02", 60, noiseSeed, 1.2, 1)}">${folds}</g>` + area(grad, 'opacity="0.3"');
    } else if (texture === "crystals") {
      // a clear liquor, and what has grown out of it
      body = area(P.lin("clear", [[0, lighten(col1, 0.12)], [0.6, col1], [1, mix(col1, col2, 0.6)]], [0, liquidTop, 0, liquidBottom], true), 'opacity="0.86"');
      overlay = clouds(darken(col1, 0.6), lighten(col1, 0.5), 0.8);
      const n = 11;
      const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => Math.abs(b - 5) - Math.abs(a - 5));
      const w0 = inner(liquidBottom - 5);
      for (const i of order) {
        const u = (i - 5) / 5;
        const bx = 100 + u * w0 * 0.8;
        const h = liquidH * (0.62 - Math.abs(u) * 0.36) * rand(0.7, 1.12);
        const w = rand(3, 5.4) * (1.15 - Math.abs(u) * 0.3);
        const c = mix(col2, i % 2 ? "#ffffff" : col1, 0.18);
        const gem = `<polygon points="${n1(-w)},4 ${n1(-w)},${n1(-h * 0.76)} ${n1(-w * 0.2)},${n1(-h)} ${n1(-w * 0.15)},${n1(-h * 0.7)} ${n1(-w * 0.1)},4" fill="${lighten(c, 0.55)}"/><polygon points="${n1(-w * 0.1)},4 ${n1(-w * 0.15)},${n1(-h * 0.7)} ${n1(-w * 0.2)},${n1(-h)} ${n1(w * 0.75)},${n1(-h * 0.8)} ${n1(w * 0.6)},4" fill="${c}"/><polygon points="${n1(w * 0.6)},4 ${n1(w * 0.75)},${n1(-h * 0.8)} ${n1(w)},${n1(-h * 0.7)} ${n1(w)},4" fill="${darken(c, 0.5)}"/><path d="M${n1(-w * 0.15)},${n1(-h * 0.7)} L${n1(-w)},${n1(-h * 0.76)} M${n1(-w * 0.15)},${n1(-h * 0.7)} L${n1(-w * 0.2)},${n1(-h)} M${n1(-w * 0.15)},${n1(-h * 0.7)} V0" fill="none" stroke="#ffffff" stroke-width="0.4" opacity="0.8"/>`;
        overlay += `<g transform="translate(${n1(bx)},${n1(liquidBottom + 1)}) rotate(${n1(u * 34 + rand(-6, 6))})" opacity="0.94">${gem}</g>`;
      }
    } else {
      overlay = clouds(darken(col2, 0.65), lighten(col1, 0.55));
    }

    // ---- what the tags add inside the liquid
    let inLiquid = "";
    let headspace = "";
    let aura = "";

    if (has("necrotic")) {
      // ink sinking through the liquid, and what settles
      const inkC = darken(col2, 0.8);
      let plume = "";
      for (let i = 0; i < 4; i++) {
        const x0 = 100 + rand(-0.6, 0.6) * surfRx;
        const h = liquidH * rand(0.45, 0.85);
        const s = rand(-14, 14);
        plume += `<path d="M${n1(x0)},${n1(liquidTop + 2)} C${n1(x0 + s)},${n1(liquidTop + h * 0.4)} ${n1(x0 - s)},${n1(liquidTop + h * 0.6)} ${n1(x0 + s * 0.6)},${n1(liquidTop + h)}" fill="none" stroke="${inkC}" stroke-width="${n1(rand(2.4, 5.5))}" stroke-linecap="round"/>`;
      }
      inLiquid += `<g opacity="0.3" filter="${P.warp("ink", "0.035 0.025", 26, noiseSeed + 1, 3)}">${plume.replace(/stroke-width="[^"]*"/g, 'stroke-width="9"')}</g><g opacity="0.5" filter="${P.warp("ink2", "0.05 0.03", 30, noiseSeed + 1, 1.1)}">${plume}</g>
        <ellipse cx="100" cy="${n1(liquidBottom + 1)}" rx="${n1(inner(liquidBottom - 3))}" ry="6" fill="${inkC}" opacity="0.65" filter="${blur(2.6)}"/>`;
    }

    if (has("psychoactive")) {
      const hues = ["#ff7fc4", "#62d9ff", "#b98aff"];
      let bands = "";
      hues.forEach((h, i) => {
        const y = liquidTop + liquidH * (0.24 + i * 0.25);
        const w = G.maxHalf;
        bands += `<path d="M${n1(100 - w)},${n1(y)} C${n1(100 - w * 0.3)},${n1(y - 20)} ${n1(100 + w * 0.3)},${n1(y + 20)} ${n1(100 + w)},${n1(y)}" fill="none" stroke="${h}" stroke-width="3.4" stroke-linecap="round"/>`;
      });
      inLiquid += `<g opacity="0.42" filter="${P.warp("dream", "0.02 0.03", 30, noiseSeed + 2, 1.3)}">${bands}</g>`;
    }

    if (has("igneous")) {
      // a glowing bed, sparks drifting up
      inLiquid += `<ellipse cx="100" cy="${n1(liquidBottom)}" rx="${n1(inner(liquidBottom - 4) * 0.95)}" ry="${n1(Math.min(16, liquidH * 0.26))}" fill="#ff7a1a" opacity="0.6" filter="${blur(6)}"/>`;
      for (let i = 0; i < 14; i++) {
        const y = rand(liquidTop + 8, liquidBottom - 3);
        const x = xIn(y, 0.75);
        const r = rand(0.4, 1.2);
        const dur = rand(3, 6);
        const begin = n1(rand(0, dur));
        const motion = animate
          ? `<animateTransform attributeName="transform" type="translate" values="0 0;${n1(rand(-4, 4))} ${n1(-Math.max(4, y - liquidTop - 4))}" dur="${n1(dur)}s" begin="-${begin}s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;1;0.8;0" dur="${n1(dur)}s" begin="-${begin}s" repeatCount="indefinite"/>`
          : "";
        inLiquid += `<g>${motion}<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(r * 2.6)}" fill="#ff8a2c" opacity="0.5" filter="${blur(1.1)}"/><circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(r)}" fill="#ffe9a8"/></g>`;
      }
    }

    if (has("verdant")) {
      // a sprig steeping in the bottle, its leaves in pairs
      const stem = darken(mix("#5d7a34", col2, 0.15), 0.35);
      const sprig = (x0, y0, len, lean, size) => {
        const pts = sample((t) => cubic([x0, y0], [x0 + lean * 0.2, y0 - len * 0.35], [x0 + lean, y0 - len * 0.6], [x0 + lean * 0.7, y0 - len], t), 12);
        let out = `<path d="${line(pts)}" fill="none" stroke="${stem}" stroke-width="1.1" stroke-linecap="round"/>`;
        const n = Math.max(3, Math.round(len / 13));
        for (let k = 1; k <= n; k++) {
          const [x, y] = pts[Math.min(12, Math.round((k / n) * 12))];
          const s = size * (1.3 - (k / n) * 0.62) * rand(0.86, 1.1);
          for (const m of k === n ? [0] : [-1, 1]) {
            const tone = mix(m < 0 ? "#8fae5a" : "#53783c", colMid, 0.3);
            out += `<g transform="translate(${n1(x)},${n1(y)}) rotate(${n1(m * rand(46, 66) + lean * 0.5)}) scale(${n1(s * 10) / 10})"><path d="M0,0 C-2.6,-3 -2.6,-8 0,-12 C2.6,-8 2.6,-3 0,0 Z" fill="${tone}" stroke="${darken(tone, 0.6)}" stroke-width="0.35"/><path d="M0,0 C2.6,-3 2.6,-8 0,-12 Z" fill="${darken(tone, 0.3)}"/><path d="M0,0 V-11" stroke="${lighten(tone, 0.5)}" stroke-width="0.35"/></g>`;
          }
        }
        return out;
      };
      inLiquid += `<g opacity="0.93">${sprig(100 + inner(liquidBottom - 6) * 0.3, liquidBottom, liquidH * 0.66, 9, 0.85)}${sprig(100 - inner(liquidBottom - 6) * 0.22, liquidBottom + 1, liquidH * 0.84, -10, 1)}</g>`;
    }

    if (has("arcane")) {
      // a turning ring of runes, in the largest stretch the label leaves visible
      const L = G.label;
      const bands = st.showLabel
        ? [[Math.max(liquidTop, L.bottom), liquidBottom], [liquidTop, Math.min(liquidBottom, L.top)]]
        : [[liquidTop, liquidBottom]];
      const [b0, b1] = bands.reduce((best, b) => (b[1] - b[0] > best[1] - best[0] ? b : best));
      const cy = (b0 + b1) / 2;
      const r = Math.min(inner(cy) * 0.68, (b1 - b0) / 2 - 1, 27);
      // pale liquids get dark ink, dark liquids glowing ink
      const [lr, lg, lb] = rgbOf(mix(col1, col2, 0.6));
      const pale = texture !== "astral" && (0.2126 * lr + 0.7152 * lg + 0.0722 * lb) / 255 > 0.55;
      const ink = pale ? darken(mix("#4a2fae", col1, 0.15), 0.2) : lighten(mix("#c3b4ff", col1, 0.25), 0.4);
      if (r > 7) {
        const pt = (a, q) => `${n1(100 + Math.cos(a) * q)},${n1(cy + Math.sin(a) * q)}`;
        const RUNES = ["M-1,1.6 V-1.6 L1,-0.4 L-1,0.6", "M0,1.6 V-1.6 M-1.1,-0.8 L0,-1.6 L1.1,-0.8", "M-1,1.6 V-1.6 M1,1.6 V-1.6 M-1,-0.5 L1,0.5", "M-1,-1.6 L1,1.6 M1,-1.6 L-1,1.6", "M0.8,-1.6 L-0.8,0 L0.8,1.6", "M0,-1.6 L1.1,0 L0,1.6 L-1.1,0 Z"];
        let runes = "";
        const n = r > 16 ? 14 : 9;
        for (let k = 0; k < n; k++) {
          const a = (k / n) * Math.PI * 2;
          runes += `<path transform="translate(${pt(a, r * 0.86)}) rotate(${n1((a * 180) / Math.PI + 90)}) scale(${n1(Math.min(1.1, r / 17))})" d="${pick(RUNES, rng)}"/>`;
        }
        const heptagram = [0, 3, 6, 2, 5, 1, 4].map((k) => pt(-Math.PI / 2 + (k * Math.PI * 2) / 7, r * 0.7)).join(" L");
        const spin = animate
          ? `<animateTransform attributeName="transform" type="rotate" from="0 100 ${n1(cy)}" to="360 100 ${n1(cy)}" dur="60s" repeatCount="indefinite"/>`
          : "";
        const drawing = `<circle cx="100" cy="${n1(cy)}" r="${n1(r)}"/><circle cx="100" cy="${n1(cy)}" r="${n1(r * 0.72)}"/><path d="M${heptagram} Z"/><circle cx="100" cy="${n1(cy)}" r="${n1(r * 0.2)}"/>${runes}`;
        inLiquid += `<g fill="none" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round">${spin}<g stroke-width="2" opacity="${pale ? 0.18 : 0.5}" filter="${blur(1.1)}">${drawing}</g><g stroke-width="0.6" opacity="0.92">${drawing}</g></g>`;
      }
      for (let i = 0; i < 10; i++) {
        const y = rand(liquidTop + 6, liquidBottom - 5);
        const o = rand(0.4, 0.95);
        inLiquid += `<circle cx="${n1(xIn(y, 0.85))}" cy="${n1(y)}" r="${n1(rand(0.4, 0.95))}" fill="${ink}" opacity="${n1(o)}">${twinkle(animate, rand(1.6, 3.4), rand(0, 3), 0.15, o)}</circle>`;
      }
    }

    if (has("luminous")) {
      const lit = lighten(col1, 0.6);
      inLiquid += `<ellipse cx="100" cy="${n1(liquidTop + liquidH * 0.55)}" rx="${n1(G.maxHalf * 0.6)}" ry="${n1(liquidH * 0.4)}" fill="${P.rad("lit", [[0, lit, 0.7], [0.5, lit, 0.25], [1, lit, 0]], [0.5, 0.5, 0.5])}"/>`;
      for (let i = 0; i < 12; i++) {
        const y = rand(liquidTop + 6, liquidBottom - 5);
        const x = xIn(y, 0.8);
        inLiquid += `<g>${twinkle(animate, rand(1.8, 3.6), rand(0, 4), 0.25, 1)}<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(rand(1.4, 2.8))}" fill="${lit}" opacity="0.6" filter="${blur(1.1)}"/><circle cx="${n1(x)}" cy="${n1(y)}" r="0.6" fill="#ffffff"/></g>`;
      }
      aura = `<ellipse cx="100" cy="${n1((G.bodyTop + G.bottom) / 2 + 6)}" rx="98" ry="104" fill="${P.rad("aura", [[0, lit, 0.5], [0.45, lit, 0.2], [0.75, lit, 0.05], [1, lit, 0]], [0.5, 0.5, 0.5])}">${twinkle(animate, 4.2, 0, 0.6, 1)}</ellipse>`;
    }

    const bubble = P.rad("bubble", [[0, "#ffffff", 0.02], [0.62, "#ffffff", 0.06], [0.88, "#ffffff", 0.42], [1, "#ffffff", 0.75]], [0.5, 0.5, 0.5]);
    const drawBubble = (x, y, r) => `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(r)}" fill="${bubble}"/><ellipse cx="${n1(x - r * 0.38)}" cy="${n1(y - r * 0.42)}" rx="${n1(Math.max(0.25, r * 0.24))}" ry="${n1(Math.max(0.2, r * 0.17))}" fill="#ffffff"/>`;
    if (has("volatile") || has("corrosive")) {
      const count = has("volatile") ? 22 : 13;
      for (let i = 0; i < count; i++) {
        const y = rand(liquidTop + 6, liquidBottom - 3);
        const x = xIn(y, 0.84);
        const r = rand(0.6, 1) * (i % 4 === 0 ? 3.2 : 1.5);
        const dur = rand(2.6, 5.5);
        const begin = n1(rand(0, dur));
        const motion = animate
          ? `<animateTransform attributeName="transform" type="translate" values="0 0;0 ${n1(-(y - liquidTop - 2))}" dur="${n1(dur)}s" begin="-${begin}s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.12;0.85;1" dur="${n1(dur)}s" begin="-${begin}s" repeatCount="indefinite"/>`
          : "";
        inLiquid += `<g>${motion}${drawBubble(x, y, r)}</g>`;
      }
      // froth gathered against the glass
      for (let i = 0; i < 30; i++) {
        const a = rand(-0.15, Math.PI + 0.15);
        const x = 100 + Math.cos(a) * surfRx * rand(0.8, 1);
        const y = liquidTop + Math.sin(a) * surfRy * rand(0.6, 1);
        headspace += drawBubble(x, y, rand(0.8, 2.3));
      }
    }

    if (has("volatile")) {
      let fumes = "";
      for (let i = 0; i < 4; i++) {
        const x = 100 + (i - 1.5) * surfRx * 0.4;
        const topY = Math.max(66, liquidTop - rand(18, 36));
        fumes += `<path d="M${n1(x)},${n1(liquidTop)} C${n1(x + rand(-7, 7))},${n1(liquidTop - 9)} ${n1(x + rand(-8, 8))},${n1(topY + 8)} ${n1(100 + (x - 100) * 0.3)},${n1(topY)}" fill="none" stroke="#ffffff" stroke-width="4.4" stroke-linecap="round"/>`;
      }
      headspace += `<g opacity="0.24" filter="${P.warp("fumes", "0.04 0.03", 14, noiseSeed, 2.6)}">${fumes}</g>`;
    }
    if (has("corrosive")) {
      headspace += `<ellipse cx="100" cy="${n1(liquidTop - 5)}" rx="${n1(surfRx)}" ry="7" fill="${lighten(col1, 0.4)}" opacity="0.26" filter="${blur(2.6)}"/>`;
    }

    if (has("viscous")) {
      // a film left on the glass above the level, with slow runs
      let film = `<rect x="${n1(left)}" y="${n1(liquidTop - 16)}" width="${n1(right - left)}" height="17" fill="${P.lin("film", [[0, col1, 0], [1, col1, 0.62]], [0, 0, 0, 1])}"/>`;
      for (let i = 0; i < 7; i++) {
        const y0 = liquidTop - rand(6, 15);
        const x = 100 + (i % 2 ? 1 : -1) * inner(y0) * rand(0.45, 0.95);
        film += `<path d="M${n1(x)},${n1(y0 - 5)} V${n1(y0)}" stroke="${lighten(col1, 0.3)}" stroke-width="${n1(rand(1, 1.9))}" stroke-linecap="round" opacity="0.55"/>`;
      }
      headspace += film;
      for (let i = 0; i < 4; i++) {
        const y = rand(liquidTop + 10, liquidBottom - 8);
        inLiquid += drawBubble(xIn(y, 0.65), y, rand(1.8, 4));
      }
    }

    if (has("cryogenic")) {
      // floes on the surface
      for (let i = 0; i < 5; i++) {
        const x = 100 + (i - 2) * surfRx * 0.36 + rand(-2, 2);
        const s = rand(2.6, 5.2) * Math.min(1, surfRx / 26);
        const y = liquidTop + rand(-0.3, 0.5) * surfRy;
        headspace += `<path d="M${n1(x - s)},${n1(y)} L${n1(x - s * 0.5)},${n1(y - s * 0.75)} L${n1(x + s * 0.35)},${n1(y - s * 0.95)} L${n1(x + s)},${n1(y - s * 0.2)} L${n1(x + s * 0.3)},${n1(y + s * 0.42)} Z" fill="#bfe3f3" opacity="0.95"/><path d="M${n1(x - s)},${n1(y)} L${n1(x - s * 0.5)},${n1(y - s * 0.75)} L${n1(x + s * 0.35)},${n1(y - s * 0.95)} L${n1(x + s * 0.1)},${n1(y - s * 0.25)} Z" fill="#ffffff"/><path d="M${n1(x + s * 0.1)},${n1(y - s * 0.25)} L${n1(x + s * 0.3)},${n1(y + s * 0.42)}" stroke="#6fa9c4" stroke-width="0.4"/>`;
      }
    }

    // ---- surface: a disc, brighter at the far rim, with its meniscus
    const disc = (dy, rx, ry, attrs) => `<ellipse cx="100" cy="${n1(liquidTop + dy)}" rx="${n1(rx)}" ry="${n1(ry)}" ${attrs}/>`;
    const surface = `
      <path d="M${n1(99 - surfRx)},${n1(liquidTop)} A${n1(surfRx + 1)} ${n1(surfRy)} 0 0 0 ${n1(101 + surfRx)},${n1(liquidTop)} V${n1(liquidTop + 5)} A${n1(surfRx + 1)} ${n1(surfRy)} 0 0 1 ${n1(99 - surfRx)},${n1(liquidTop + 5)} Z" fill="${darken(surfaceColor, 0.55)}" opacity="0.4" filter="${blur(1.1)}"/>
      ${disc(0, surfRx + 1, surfRy, `fill="${surfaceColor}"`)}
      ${disc(0, surfRx + 1, surfRy, `fill="${P.lin("surface", [[0, "#000000", 0.42], [0.3, "#ffffff", 0.22], [0.62, "#ffffff", 0], [1, "#000000", 0.45]])}"`)}
      <ellipse cx="${n1(100 - surfRx * 0.32)}" cy="${n1(liquidTop - surfRy * 0.1)}" rx="${n1(surfRx * 0.36)}" ry="${n1(surfRy * 0.32)}" fill="#ffffff" opacity="0.5" filter="${blur(0.7)}"/>
      <path d="M${n1(99 - surfRx)},${n1(liquidTop)} A${n1(surfRx + 1)} ${n1(surfRy)} 0 0 0 ${n1(101 + surfRx)},${n1(liquidTop)}" fill="none" stroke="#ffffff" stroke-width="0.8" opacity="0.8"/>
      <path d="M${n1(99 - surfRx)},${n1(liquidTop)} A${n1(surfRx + 1)} ${n1(surfRy)} 0 0 1 ${n1(101 + surfRx)},${n1(liquidTop)}" fill="none" stroke="${darken(surfaceColor, 0.6)}" stroke-width="0.8" opacity="0.6"/>`;

    // ---- the window reflected in the glass, following the outline
    const bodyH = G.bottom - G.bodyTop;
    const pane = (u0, u1, t0, t1) => {
      const a = [];
      const b = [];
      for (let k = 0; k <= 12; k++) {
        const y = G.bodyTop + bodyH * (t0 + ((t1 - t0) * k) / 12);
        const half = Math.max(0, G.halfAt(y) - WALL * 0.6);
        a.push(`${n1(100 - half * u0)},${n1(y)}`);
        b.unshift(`${n1(100 - half * u1)},${n1(y)}`);
      }
      return `<polygon points="${a.join(" ")} ${b.join(" ")}" fill="${ref("shine")}"/>`;
    };
    P.lin("shine", [[0, "#ffffff", vessel.faceted ? 0.42 : 0.78], [0.5, "#ffffff", vessel.faceted ? 0.2 : 0.34], [1, "#ffffff", 0.08]], [0, G.bodyTop + bodyH * 0.1, 0, G.bodyTop + bodyH * 0.7], true);
    const rimPts = [];
    for (let k = 0; k <= 14; k++) {
      const y = G.bodyTop + bodyH * (0.3 + 0.6 * (k / 14));
      rimPts.push([100 + G.halfAt(y) - WALL - 1.2, y]);
    }
    const streak = vessel.faceted
      ? `${pane(0.93, 0.52, 0.2, 0.44)}${pane(0.93, 0.52, 0.47, 0.6)}`
      : `<g filter="${blur(0.4)}">${pane(0.93, 0.79, 0.12, 0.44)}${pane(0.93, 0.79, 0.47, 0.64)}${pane(0.73, 0.69, 0.16, 0.58)}</g>`;
    const rim = `<path d="${line(rimPts)}" fill="none" stroke="${lighten(glowColor, 0.5)}" stroke-width="1.5" stroke-linecap="round" opacity="0.5" filter="${blur(0.5)}"/>`;

    let facets = "";
    if (vessel.faceted) {
      // three faces: their edges run down the outline, not straight across it
      const side = (m) => line(sample((t) => { const y = G.bodyTop + 1 + (G.bottom - G.bodyTop - 2) * t; return [100 + m * G.halfAt(y) * 0.46, y]; }, 18));
      const face = (m) => `${side(m)} L${n1(100 + m * 80)},${n1(G.bottom)} L${n1(100 + m * 80)},${n1(G.bodyTop)} Z`;
      facets = `<path d="${face(1)}" fill="#000000" opacity="0.26"/><path d="${face(-1)}" fill="#ffffff" opacity="0.09"/>
        <path d="${side(-1)} ${side(1)}" fill="none" stroke="#000000" stroke-width="1.8" opacity="0.3" transform="translate(1,0)"/>
        <path d="${side(-1)} ${side(1)}" fill="none" stroke="#ffffff" stroke-width="0.7" opacity="0.7"/>`;
    }

    // ---- frost & etching on the outside
    let outside = "";
    if (has("cryogenic")) {
      // ferns of frost growing in from the edges
      let ferns = "";
      const fern = (x, y, a, len, depth) => {
        const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
        ferns += `M${n1(x)},${n1(y)} L${n1(x2)},${n1(y2)} `;
        if (depth === 0) return;
        const n = depth === 2 ? 6 : 3;
        for (let k = 1; k <= n; k++) {
          const t = k / (n + 1);
          for (const m of [-1, 1]) fern(x + (x2 - x) * t, y + (y2 - y) * t, a + m * 0.95, len * 0.34 * (1.15 - t), depth - 1);
        }
      };
      const n = fine ? 13 : 7;
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1); // along the base, then up both sides
        if (u > 0.28 && u < 0.72) fern(100 + (u - 0.5) * 4 * G.baseHalf, G.bottom - 1, -Math.PI / 2 + rand(-0.7, 0.7), rand(12, 32), 2);
        else {
          const m = u < 0.5 ? -1 : 1;
          const y = G.bottom - 8 - rand(0, bodyH * 0.72);
          fern(100 + m * (G.halfAt(y) - 0.5), y, (m < 0 ? 0 : Math.PI) + m * rand(0.1, 0.8), rand(9, 18), 2);
        }
      }
      outside += `<g clip-path="${ref("glass-clip")}">
        <path d="${glass}" fill="none" stroke="#e8f6ff" stroke-width="26" opacity="0.5" filter="${blur(6)}" mask="${ref("frost-mask")}"/>
        ${fine ? `<g mask="${ref("frost-mask")}"><rect x="${n1(left)}" y="${n1(G.bodyTop)}" width="${n1(right - left)}" height="${n1(bodyH)}" filter="${P.cloud("rime", 0.4, "#ffffff", 5, -3, noiseSeed)}" opacity="0.4"/></g>` : ""}
        <path d="${ferns}" fill="none" stroke="#f4fbff" stroke-width="${fine ? 0.34 : 0.6}" stroke-linecap="round" opacity="0.72"/>
      </g>`;
    }

    // ---- label
    const vellum = VELLUM_PALETTES[st.vellum] || VELLUM_PALETTES.aged;
    let label = "";
    if (st.showLabel) {
      const L = G.label;
      const w = L.right - L.left;
      const shapeId = st.labelShape;
      const oval = shapeId === "oval";
      const T = oval ? L.top - 3 : L.top;
      const B = oval ? L.bottom + 3 : L.bottom;
      const sag = vessel.faceted ? 0 : Math.min(3, w * 0.035);
      const cy = (T + B) / 2 + sag;
      // a line following the curve of the glass, inset from both sides
      const rule = (y, inset) => `M${n1(L.left + inset)},${n1(y)} Q100,${n1(y + sag * 2)} ${n1(L.right - inset)},${n1(y)}`;
      const ragged = (x, yA, yB, depth) => {
        let d = "";
        for (let k = 1; k <= 9; k++) d += ` L${n1(x + (k === 9 ? 0 : rand(0, depth) * (x > 100 ? -1 : 1)))},${n1(yA + ((yB - yA) * k) / 9)}`;
        return d;
      };
      const tornEdge = (yA, from, to) => {
        let d = "";
        for (let k = 1; k <= 16; k++) {
          const t = k / 16;
          const x = from + (to - from) * t;
          const curve = 4 * sag * t * (1 - t);
          d += ` L${n1(x)},${n1(yA + curve + (k === 16 ? 0 : rand(-1.7, 1.7)))}`;
        }
        return d;
      };
      const frame = (i) => { // the label's outline inset by i
        const l = L.left + i, r = L.right - i, t = T + i, b = B - i;
        const q = (x0, y, x1) => `Q100,${n1(y + sag * 2)} ${n1(x1)},${n1(y)}`;
        if (oval) return `M${n1(l)},${n1(cy)} C${n1(l)},${n1(t + sag)} ${n1(100 - (r - l) * 0.27)},${n1(t + sag)} 100,${n1(t + sag)} S${n1(r)},${n1(t + sag)} ${n1(r)},${n1(cy)} S${n1(100 + (r - l) * 0.27)},${n1(b + sag)} 100,${n1(b + sag)} S${n1(l)},${n1(b + sag)} ${n1(l)},${n1(cy)} Z`;
        if (shapeId === "plaque") {
          const c = Math.min(7, w * 0.13);
          return `M${n1(l + c)},${n1(t)} ${q(l + c, t, r - c)} A${n1(c)} ${n1(c)} 0 0 0 ${n1(r)},${n1(t + c)} V${n1(b - c)} A${n1(c)} ${n1(c)} 0 0 0 ${n1(r - c)},${n1(b)} ${q(r - c, b, l + c)} A${n1(c)} ${n1(c)} 0 0 0 ${n1(l)},${n1(b - c)} V${n1(t + c)} A${n1(c)} ${n1(c)} 0 0 0 ${n1(l + c)},${n1(t)} Z`;
        }
        return `M${n1(l)},${n1(t)} ${q(l, t, r)} V${n1(b)} ${q(r, b, l)} Z`;
      };
      let shape = frame(0);
      if (shapeId === "strip") shape = `M${n1(L.left)},${T} Q100,${n1(T + sag * 2)} ${n1(L.right)},${T}${ragged(L.right, T, B, 1.5)} Q100,${n1(B + sag * 2)} ${n1(L.left)},${B}${ragged(L.left, B, T, 1.5)} Z`;
      if (shapeId === "torn") shape = `M${n1(L.left)},${T}${tornEdge(T, L.left, L.right)}${ragged(L.right, T, B, 3)}${tornEdge(B, L.right, L.left)}${ragged(L.left, B, T, 3)} Z`;

      const main = st.labelText || labelCode(potion);
      const sub = st.labelSub || defaultLabelGlyphs(potion.seed);
      const pad = oval ? w * 0.24 : shapeId === "plaque" ? 17 : 14;
      const fMain = fitText(main, 10.4, 0.7, 0.8, Math.max(10, w - pad));
      const fSub = fitText(sub, 7.4, 0.62, 0.4, Math.max(10, w - pad - (oval ? 8 : 0)));
      const y0 = L.top;
      P.clip("label-clip", shape);
      const paper = P.bevel("paper-label", { s: 0.5, d: 0.45, hi: 0.4, lo: 0.4, hc: lighten(vellum.c1, 0.6), lc: darken(vellum.border, 0.7), grain: { f: "0.05 0.09", c: rgbOf(darken(vellum.border, 0.15)).map((v) => +(v / 255).toFixed(2)), k: 1.9, b: -1.02, seed: noiseSeed } });
      let wear = "";
      for (let i = 0; i < 5; i++) { // brown edges and a ring left by a cup
        const x = i % 2 ? L.left + rand(0, 5) : L.right - rand(0, 5);
        wear += `<ellipse cx="${n1(x)}" cy="${n1(rand(T, B))}" rx="${n1(rand(4, 9))}" ry="${n1(rand(4, 8))}" fill="${darken(vellum.border, 0.25)}" opacity="${rand(0.15, 0.34).toFixed(2)}" filter="${blur(2.6)}"/>`;
      }
      wear += `<circle cx="${n1(rand(L.left + w * 0.6, L.right))}" cy="${n1(rand(T, B))}" r="${n1(rand(8, 12))}" fill="none" stroke="${darken(vellum.border, 0.2)}" stroke-width="0.9" opacity="0.28"/>`;
      if (shapeId === "torn") wear += `<path d="M${n1(L.left + w * 0.7)},${n1(T - 2)} L${n1(L.left + w * 0.76)},${n1(B + 6)}" stroke="${vellum.border}" stroke-width="0.7" opacity="0.6"/><path d="M${n1(L.left + w * 0.7 - 0.7)},${n1(T - 2)} L${n1(L.left + w * 0.76 - 0.7)},${n1(B + 6)}" stroke="${lighten(vellum.c1, 0.6)}" stroke-width="0.6" opacity="0.7"/>`;
      let border = "";
      if (shapeId === "torn") {
        border = `<path d="${rule(y0 + 21.8, w * 0.2)}" fill="none" stroke="${vellum.sub}" stroke-width="0.6" stroke-dasharray="3 1.2 0.8 1.2" opacity="0.8"/>`;
      } else {
        const dot = (x, y) => `<path d="M${n1(x)},${n1(y - 1.9)} l1.5,1.9 l-1.5,1.9 l-1.5,-1.9 Z" fill="${vellum.sub}"/>`;
        const mid = y0 + 21.6 + sag;
        const reach = w * (oval ? 0.3 : 0.32);
        border = `<path d="${frame(2.4)}" fill="none" stroke="${vellum.border}" stroke-width="1" opacity="0.95"/><path d="${frame(4)}" fill="none" stroke="${vellum.border}" stroke-width="0.35" opacity="0.9"/>
          <path d="M${n1(100 - reach)},${n1(mid)} C${n1(100 - reach * 0.6)},${n1(mid - 2.6)} ${n1(100 - reach * 0.35)},${n1(mid + 2.4)} ${n1(97)},${n1(mid)} M${n1(100 + reach)},${n1(mid)} C${n1(100 + reach * 0.6)},${n1(mid - 2.6)} ${n1(100 + reach * 0.35)},${n1(mid + 2.4)} ${n1(103)},${n1(mid)}" fill="none" stroke="${vellum.sub}" stroke-width="0.55" stroke-linecap="round" opacity="0.9"/>
          ${dot(100, mid)}<circle cx="${n1(100 - reach)}" cy="${n1(mid)}" r="0.75" fill="${vellum.sub}"/><circle cx="${n1(100 + reach)}" cy="${n1(mid)}" r="0.75" fill="${vellum.sub}"/>`;
        if (shapeId === "plaque") border += [[L.left + 3, T + 3], [L.right - 3, T + 3], [L.left + 3, B - 3], [L.right - 3, B - 3]].map(([x, y]) => `<circle cx="${n1(x)}" cy="${n1(y)}" r="1.1" fill="${P.ball("gold-ball", METALS.gold)}"/>`).join("");
      }
      const mainPath = `${ref("x").slice(5, -1).replace(/^x/, "label-main")}`;
      const subPath = mainPath.replace("label-main", "label-sub");
      label = `
      <g>
        <path d="${shape}" transform="translate(0.8,2)" fill="#000000" opacity="0.55" filter="${blur(1.4)}"/>
        <g filter="${paper}"><path d="${shape}" fill="${P.lin("parchment", [[0, vellum.c1], [1, vellum.c2]], [0, 0, 1, 1])}"/></g>
        <g clip-path="${ref("label-clip")}">${wear}
          <rect x="${n1(L.left)}" y="${n1(T - 2)}" width="${n1(w)}" height="${n1(B - T + 10)}" fill="${P.lin("label-shade", [[0, "#000000", vessel.faceted ? 0.12 : 0.42], [0.26, "#ffffff", 0.14], [0.6, "#000000", 0], [1, "#000000", vessel.faceted ? 0.2 : 0.5]])}"/></g>
        ${border}
        <path id="${mainPath}" d="${rule(y0 + 16.6, 5)}" fill="none"/>
        <path id="${subPath}" d="${rule(y0 + 31.8, 5)}" fill="none"/>
        <text font-family="${FONT_DISPLAY}" font-size="${fMain.size}" font-weight="700" fill="${vellum.ink}" letter-spacing="${fMain.spacing}"><textPath href="#${mainPath}" startOffset="50%" text-anchor="middle"${fMain.lengthAttr}>${esc(main)}</textPath></text>
        <text font-family="${FONT_GLYPH}" font-size="${fSub.size}" fill="${vellum.sub}" letter-spacing="${fSub.spacing}"><textPath href="#${subPath}" startOffset="50%" text-anchor="middle"${fSub.lengthAttr}>${esc(sub)}</textPath></text>
      </g>`;
    }

    // ---- wax, seal, neck, mount
    const waxPal = WAX_PALETTES[st.wax] || WAX_PALETTES.crimson;
    const waxCap = st.showSeal ? renderWaxCap(waxPal, potion, st.stopper !== "cork", Math.min(G.bodyTop + 6, 86), P) : "";
    const seal = st.showSeal ? renderSeal(waxPal, st.stamp, potion, G.sealY, P) : "";
    const stopper = renderStopper(st.stopper, createRNG(potion.seed + ":stopper"), P, col1);
    const neck = renderNeckAccessory(st.neck, potion, col1, P, waxPal);
    const mount = renderMount(st.mount, G, vessel, createRNG(potion.seed + ":mount"), P, st.showLabel);

    const tint = GLASS_TINTS[st.glass] || GLASS_TINTS.clear;
    const tinted = st.glass !== "clear";
    const titleNode = opts.title ? `<title>${esc(opts.title)}</title>` : "";
    const user = [0, 0, 200, 260];
    P.clip("glass-clip", glass);
    P.clip("liquid-clip", `M0,${n1(liquidTop)} H200 V260 H0 Z`);
    P.lin("fade-left", [[0, "#ffffff"], [0.5, "#000000"]], [left, 0, right, 0], true);
    P.lin("fade-right", [[0.45, "#000000"], [1, "#ffffff"]], [left, 0, right, 0], true);
    P.lin("fade-up", [[0, "#2a2a2a"], [1, "#ffffff"]], [0, G.bodyTop, 0, G.bottom], true);
    const maskAttrs = `maskUnits="userSpaceOnUse" x="${user[0]}" y="${user[1]}" width="${user[2]}" height="${user[3]}"`;
    for (const side of ["left", "right"]) P.put(`${side}-mask`, (id) => `<mask id="${id}" ${maskAttrs}><rect width="200" height="260" fill="${ref(`fade-${side}`)}"/></mask>`);
    P.put("frost-mask", (id) => `<mask id="${id}" ${maskAttrs}><rect width="200" height="260" fill="${ref("fade-up")}"/></mask>`);
    // the hollow: the outline minus its wall, thicker at the base
    P.put("cavity", (id) => `<mask id="${id}" ${maskAttrs}><path d="${glass}" fill="#ffffff"/><path d="${glass}" fill="none" stroke="#000000" stroke-width="${WALL * 2}" stroke-linejoin="round"/><path d="${glass}" fill="none" stroke="#000000" stroke-width="${WALL * 2}" stroke-linejoin="round" transform="translate(0,-3)"/></mask>`);
    P.put("inner-edge", (id) => `<mask id="${id}" ${maskAttrs}><path d="${glass}" fill="none" stroke="#ffffff" stroke-width="${WALL * 2 + 1.4}" stroke-linejoin="round"/><path d="${glass}" fill="none" stroke="#000000" stroke-width="${WALL * 2}" stroke-linejoin="round"/></mask>`);
    const through = P.rad("through", [[0, glowColor, glow], [0.5, glowColor, glow * 0.32], [1, glowColor, 0]], [100 + G.maxHalf * 0.34, liquidBottom - liquidH * 0.24, Math.max(24, G.maxHalf * 0.85)], true);
    const edge = P.lin("edge", [[0, "#000000", 0.62], [0.2, "#000000", 0.12], [0.45, "#000000", 0], [0.74, "#000000", 0.06], [1, "#000000", 0.68]], [left, 0, right, 0], true);
    const outline = P.lin("outline", [[0, lighten(tint.stroke, 0.55)], [0.42, mix(tint.stroke, "#8fa0a8", 0.4)], [1, darken(tint.stroke, 0.5)]], [left, G.top, right, G.bottom], true);
    const lip = P.lin("lip", [[0, darken(tint.stroke, 0.55), 0.9], [0.13, tint.stroke, 0.55], [0.25, "#ffffff", 0.95], [0.38, tint.stroke, 0.42], [0.7, darken(tint.stroke, 0.45), 0.5], [0.9, tint.stroke, 0.8], [1, darken(tint.stroke, 0.6), 0.9]]);
    const neckEnd = Math.min(G.bodyTop - 1, 100);

    const markup = `
    <!-- light the bottle throws, then its shadow, then the light through it -->
    ${aura}
    <ellipse cx="104" cy="${n1(G.bottom + 5)}" rx="${n1(Math.max(G.maxHalf, 32))}" ry="8" fill="#000000" opacity="0.65" filter="${blur(4)}"/>
    <ellipse cx="${n1(100 + G.baseHalf * 0.45)}" cy="${n1(G.bottom + 6)}" rx="${n1(Math.max(G.maxHalf * 0.7, 22))}" ry="5" fill="${mix(colMid, glowColor, 0.25)}" opacity="0.42" filter="${blur(4)}"/>
    <ellipse cx="100" cy="${n1(G.bottom + 1.2)}" rx="${n1(G.baseHalf * 0.96)}" ry="2.6" fill="#000000" opacity="0.85"/>

    <!-- stopper (its plug shows through the neck) -->
    ${stopper}

    <!-- back of the glass -->
    <path d="${glass}" fill="${P.lin("back", [[0, "#0a1013", 0.6], [0.3, "#26333a", 0.32], [0.7, "#1a242a", 0.4], [1, "#05080a", 0.7]], [left, 0, right, 0], true)}"/>
    ${tinted ? `<path d="${glass}" fill="${tint.fill}" opacity="${tint.fillOp}"/>` : ""}

    <!-- the liquid, inside the hollow -->
    <g mask="${ref("cavity")}">
      <g clip-path="${ref("liquid-clip")}">${body}${overlay}</g>
      ${area(through)}
      ${inLiquid}
      ${area(edge)}
      <rect x="${n1(left)}" y="${n1(liquidBottom - 30)}" width="${n1(right - left)}" height="50" fill="${P.lin("floor", [[0, "#000000", 0], [1, "#000000", 0.42]], [0, liquidBottom - 30, 0, liquidBottom + 4], true)}"/>
      ${surface}${headspace}
    </g>

    <!-- glass: its colour deepens at the edges, light from the upper left -->
    <g clip-path="${ref("glass-clip")}" pointer-events="none">
      ${tinted ? `<path d="${glass}" fill="${tint.fill}" opacity="${(tint.fillOp * 0.8).toFixed(2)}"/>` : ""}
      <path d="${glass}" fill="none" stroke="${darken(tint.stroke, tinted ? 0.35 : 0.6)}" stroke-width="13" opacity="${tinted ? 0.7 : 0.42}" filter="${blur(1.8)}"/>
      <path d="${glass}" fill="none" stroke="#000000" stroke-width="17" opacity="0.5" filter="${blur(2.6)}" mask="${ref("right-mask")}"/>
      <path d="${glass}" fill="none" stroke="${lighten(tint.stroke, 0.55)}" stroke-width="5" opacity="0.65" filter="${blur(0.7)}" mask="${ref("left-mask")}"/>
      ${facets}
      <g opacity="0.6"><rect width="200" height="260" fill="#ffffff" mask="${ref("inner-edge")}" opacity="0.5"/></g>
      ${rim}${streak}
      <path d="M89.6,64 L89.4,${n1(neckEnd)} L92.8,${n1(neckEnd)} L92.4,64 Z" fill="#ffffff" opacity="0.5" filter="${blur(0.4)}"/>
      <path d="M110.6,64 V${n1(neckEnd)} h0.8 V64 Z" fill="#ffffff" opacity="0.35"/>
      <ellipse cx="${n1(100 + G.baseHalf * 0.16)}" cy="${n1(G.bottom - 3.6)}" rx="${n1(G.baseHalf * 0.66)}" ry="2.1" fill="${lighten(glowColor, 0.35)}" opacity="0.65" filter="${blur(0.7)}"/>
      <ellipse cx="${n1(100 - G.baseHalf * 0.42)}" cy="${n1(G.bottom - 3.2)}" rx="${n1(G.baseHalf * 0.2)}" ry="1" fill="#ffffff" opacity="0.8"/>
    </g>
    <path d="${glass}" fill="none" stroke="#04080a" stroke-width="1.7" stroke-linejoin="round" opacity="0.55"/>
    <path d="${glass}" fill="none" stroke="${outline}" stroke-width="1.05" stroke-linejoin="round"/>

    <!-- lip -->
    <rect x="80.6" y="53.6" width="38.8" height="8" rx="3.8" fill="${lip}" stroke="${darken(tint.stroke, 0.6)}" stroke-width="0.5"/>
    <path d="M84,55.2 H113" stroke="#ffffff" stroke-width="0.8" stroke-linecap="round" opacity="0.85"/>
    <path d="M84,60.4 Q100,61.6 116,60.4" fill="none" stroke="#000000" stroke-width="0.8" stroke-linecap="round" opacity="0.4"/>

    ${outside}${mount}${label}${waxCap}${neck}${seal}`;

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 260" width="${width}" height="${height}" role="img"${opts.title ? "" : ' aria-hidden="true"'}>
    ${titleNode}<defs>${P.defs.join("")}</defs>${markup}
  </svg>`;
  }

  // The circle and star behind the bottle, in a 240-unit square (also on the
  // potion maker's page, which colours it with currentColor).
  const ALCOVE_CIRCLE = `
    <circle cx="120" cy="120" r="112" fill="none" stroke="currentColor" stroke-width="0.6" stroke-dasharray="2 5" opacity="0.5" />
    <circle cx="120" cy="120" r="98" fill="none" stroke="currentColor" stroke-width="0.8" opacity="0.4" />
    <circle cx="120" cy="120" r="92" fill="none" stroke="currentColor" stroke-width="0.4" opacity="0.4" />
    <polygon points="120,28 199.7,166 40.3,166" fill="none" stroke="currentColor" stroke-width="0.6" opacity="0.3" />
    <polygon points="120,212 199.7,74 40.3,74" fill="none" stroke="currentColor" stroke-width="0.6" opacity="0.3" />
    <circle cx="120" cy="120" r="46" fill="none" stroke="currentColor" stroke-width="0.6" opacity="0.3" />
    <path d="M8,120 H232 M120,8 V232" stroke="currentColor" stroke-width="0.4" opacity="0.25" />
    <g fill="currentColor" opacity="0.55">
    <circle cx="120" cy="22" r="2" /><circle cx="120" cy="218" r="2" />
    <circle cx="22" cy="120" r="2" /><circle cx="218" cy="120" r="2" />
    </g>`;

  // The bottle before the circle and star, in the glow of its liquid: a square.
  // Same options as renderSVG (width, height: of the square), and `ground`: with
  // the dark ground, for a picture that stands alone.
  function renderAlcove(potion, studioRaw, opts = {}) {
    const uid = String(opts.uid ?? "alcove").replace(/[^A-Za-z0-9_-]/g, "") || "alcove";
    const size = Math.max(1, Math.round(num(opts.height, 704)));
    const scale = size / 352;
    const glow = resolveStudio(potion, studioRaw).col1;
    // on a card the lines are drawn thicker, or they would vanish
    const small = size < 420;
    const circle = ALCOVE_CIRCLE.replaceAll("currentColor", "#e9c176")
      .replace(/stroke-width="([\d.]+)"/g, (all, w) => (small ? `stroke-width="${n1(w * 1.8)}"` : all));
    const bottle = renderSVG(potion, studioRaw, { ...opts, uid, width: 246 * scale, height: 320 * scale })
      .replace(/width="\d+" height="\d+"/, 'x="53" y="16" width="246" height="320"');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 352 352" width="${size}" height="${size}"${opts.title ? "" : ' aria-hidden="true"'}>
  <defs>
    <radialGradient id="${uid}-ground" cx="0.5" cy="0.45" r="0.72"><stop offset="0" stop-color="#1c201b"/><stop offset="1" stop-color="#030403"/></radialGradient>
    <radialGradient id="${uid}-glow" cx="0.5" cy="0.6" r="0.4"><stop offset="0" stop-color="${glow}" stop-opacity="0.38"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>
  </defs>
  ${opts.ground ? `<rect width="352" height="352" fill="url(#${uid}-ground)"/>` : ""}<rect width="352" height="352" fill="url(#${uid}-glow)"/>
  <g transform="translate(16,16) scale(1.3333)" opacity="${small ? 1 : 0.7}">${circle}</g>
  ${bottle}
</svg>`;
  }

  // --- 17. THE SITE'S DATA ------------------------------------------------
  // Builds the engine's database from the Athenaeum store (data/schema.js:
  // solvent, principle, catalyst, vessel, reaction and the `alchemy` object).
  const storeDb = new WeakMap();
  function dbFromStore(store) {
    if (!store || typeof store.all !== "function") return null;
    if (storeDb.has(store)) return storeDb.get(store);
    const alchemy = (store.singletons && store.singletons.alchemy) || {};
    const meta = new Map((Array.isArray(alchemy.tags) ? alchemy.tags : []).map((t) => [tagId(t && t.id), t]));
    const listed = typeof store.enumOptions === "function" ? store.enumOptions("potionTag") : [];
    const tagIds = listed.length ? listed : [...meta.keys()].map((id) => ({ id }));
    const db = {
      vessels: normaliseVessels(store.all("vessel")),
      reagents: normaliseReagents({
        tags: tagIds.map((o) => ({ ...(meta.get(o.id) || {}), id: o.id, name: o.label })),
        forms: alchemy.forms,
        oddities: alchemy.oddities,
        solvents: store.all("solvent"),
        actives: store.all("principle"),
        catalysts: store.all("catalyst"),
        reactions: store.all("reaction")
      })
    };
    storeDb.set(store, db);
    return db;
  }

  // The bottle of an item card: item.potion = { seed, recipe, studio, words,
  // backdrop }. `backdrop` "circle" draws the circle and star behind it; the card
  // itself gives the ground (none for "none", dark otherwise: loot-card.css).
  // Returns "" when the item has no potion or a reagent no longer exists.
  function itemArt(item, store, opts = {}) {
    const rec = item && item.potion;
    const db = dbFromStore(store);
    if (!rec || typeof rec !== "object" || !db) return "";
    const potion = brew(db, rec.recipe, typeof rec.seed === "string" && rec.seed ? rec.seed : undefined, rec.words);
    if (!potion) return "";
    return (rec.backdrop === "circle" ? renderAlcove : renderSVG)(potion, rec.studio, {
      uid: `${opts.uid || "card"}-${String(item.id || "x")}`,
      width: opts.width || 200,
      height: opts.height || 260,
      title: opts.title,
      animate: opts.animate
    });
  }

  // --- 18. SHOPS & ALCHEMISTS (poi.shop.potions, poi.alchemist) -----------
  const rarityRank = (r) => RARITY_RANK[r] ?? 0;

  // A copy of the database narrowed to some reagents (ids; an empty or
  // missing list keeps them all).
  function narrowDb(db, only = {}) {
    const keep = (list, ids) => (Array.isArray(ids) && ids.length ? list.filter((x) => ids.includes(x.id)) : list);
    return {
      vessels: keep(db.vessels, only.vessels),
      reagents: {
        ...db.reagents,
        solvents: keep(db.reagents.solvents, only.solvents),
        actives: keep(db.reagents.actives, only.actives),
        catalysts: keep(db.reagents.catalysts, only.catalysts)
      }
    };
  }

  // The potions on a shop's shelf: `count` different potions, none above
  // `maxRarity`, drawn from the market code (same code = same shelf for
  // everyone). Each keeps its seed, so the DM rebuilds the very same potion.
  function shopPotions(db, opts = {}) {
    const count = Math.max(0, Math.min(24, Math.round(num(opts.count, 0))));
    const cap = rarityRank(RARITIES.includes(opts.maxRarity) ? opts.maxRarity : "uncommon");
    const base = narrowDb(db, { actives: opts.principles });
    const pool = { ...base, reagents: { ...base.reagents, actives: base.reagents.actives.filter((a) => rarityRank(a.rarity) <= cap) } };
    if (!count || !pool.vessels.length || !pool.reagents.solvents.length || !pool.reagents.actives.length || !pool.reagents.catalysts.length) return [];
    const out = [];
    const seen = new Set();
    const stem = `${String(opts.code ?? "").trim().toUpperCase()}|${opts.poiId || ""}|potions`;
    for (let k = 0; out.length < count && k < count * 12; k++) {
      const seed = `${stem}|${k}`;
      const potion = brew(db, recipeFromSeed(pool, seed), seed);
      // a high-grade catalyst can lift the rarity above the shop's cap
      if (!potion || rarityRank(potion.rarity) > cap || seen.has(potion.active.id)) continue;
      seen.add(potion.active.id);
      out.push(potion);
    }
    return out.sort((a, b) => a.gpValue - b.gpValue);
  }

  // A brew mark: six letters a player reads out to the DM, who finds the
  // recipe from it (findByMark). No vowels but A, no 0/O/1/I: no words, no
  // misreadings.
  const MARK_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  function brewMark(recipe) {
    let h = mix32(hashSeed(`mark|${recipeSeed(recipe)}`)) >>> 2; // 30 bits
    let out = "";
    for (let i = 0; i < 6; i++) { out = MARK_ALPHABET[h & 31] + out; h >>>= 5; }
    return `${out.slice(0, 3)}-${out.slice(3)}`;
  }
  const cleanMark = (mark) => String(mark || "").toUpperCase().replace(/[^0-9A-Z]/g, "")
    .replace(/O/g, "0").replace(/I/g, "1");

  // Every recipe of a set of stocks ({vessels, solvents, actives, catalysts}:
  // ids, empty = all) whose mark matches. The DM searches the alchemists'
  // stocks first, then the whole archive (a few hundred thousand recipes).
  function findByMark(db, mark, stocks) {
    const want = cleanMark(mark);
    if (want.length !== 6) return [];
    const found = [];
    const keys = new Set();
    for (const stock of (Array.isArray(stocks) && stocks.length ? stocks : [{}])) {
      const d = narrowDb(db, stock);
      for (const v of d.vessels) for (const s of d.reagents.solvents) for (const a of d.reagents.actives) for (const c of d.reagents.catalysts) {
        const recipe = { vessel: v.id, solvent: s.id, active: a.id, catalyst: c.id };
        if (cleanMark(brewMark(recipe)) !== want) continue;
        const key = recipeSeed(recipe);
        if (!keys.has(key)) { keys.add(key); found.push(recipe); }
      }
    }
    return found;
  }

  // What brewing it yourself costs at an alchemist's bench: `fee` percent of
  // the potion's value (default 50, the 2024 crafting cost of a magic item).
  function brewCost(potion, fee) {
    const pct = Number.isFinite(Number(fee)) && Number(fee) > 0 ? Number(fee) : 50;
    return roundPrice((potion.gpValue * pct) / 100);
  }

  root.Alchemy = {
    // randomness
    hashSeed, createRNG, seededChoice,
    // safety helpers
    esc, safeColor,
    // registries
    WAX_PALETTES, VELLUM_PALETTES, GLASS_TINTS, STAMPS, NECKS, STOPPERS, MOUNTS, LABEL_SHAPES, PART_NAMES, TEXTURES, RARITIES, KITS,
    rarityLabel,
    FILL_MIN, FILL_MAX, DEFAULT_STUDIO,
    // data
    normaliseVessels, normaliseReagents, normaliseSolvent, normaliseActive, normaliseCatalyst, normaliseStudio,
    normaliseReaction,
    // potions
    resolveRecipe, recipeOf, recipeSeed, recipeFromSeed, brew, synthesize, resolveStudio,
    // output
    renderSVG, renderAlcove, ALCOVE_CIRCLE, rich, summaryText, toMarkdown, potionTexts, normaliseWords, WORD_RARITIES, defaultLabelGlyphs, vesselGeometry, mix,
    // the site
    dbFromStore, itemArt, cardFields, potionRecord,
    narrowDb, shopPotions, brewMark, findByMark, brewCost
  };
})(typeof window !== "undefined" ? window : globalThis);
