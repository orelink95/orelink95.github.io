/* =====================================================================
   HERO SHEET  —  a hero as one campaign knows them, for the Heroes page
   (heroes.html) and the hero's own page (hero.html).
   Everything that changes with the campaign is in campaign.sheets (one
   per hero of the party: level, statistics, spells, features, what the
   hero carries); the hero record keeps who they are (name, portrait,
   backstory, secret). See data/schema.js, campaign.sheets.

   Athenaeum.heroSheet.view(store, campaign, hero) -> everything the pages show:
        { hero, campaign, sheet (or null), level, classLine, stats (or null),
          mods {str…cha: number}, prof, initiative, ability, spellDC, spellAttack,
          attacks [{name, hit, damage, range, notes}], spells [records],
          features [{rec, uses}], inventory [{item, text, qty}],
          attuned [items attuned to the hero] }
        campaign and hero: a record or an id.
   Athenaeum.heroSheet.campaignsOf(store, hero) -> the campaigns whose party holds the hero
   Athenaeum.heroSheet.stash(store, campaign)   -> the items the party found (shared
        inventory + the sessions' loot) that no hero of the campaign carries
   Athenaeum.heroSheet.timing(spell)  -> 'action' | 'bonus' | 'reaction' | 'longer',
        from its casting time
   Athenaeum.heroSheet.signed(n)      -> '+3', '−1' (a real minus sign)
   ===================================================================== */
(function (root) {
    const ATH = root.Athenaeum = root.Athenaeum || {};

    const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
    const num = v => (typeof v === 'number' && !Number.isNaN(v) ? v : null);
    const mod = score => (num(score) === null ? null : Math.floor((score - 10) / 2));
    const signed = n => (n === null || n === undefined ? '—' : n >= 0 ? `+${n}` : `−${Math.abs(n)}`);
    const rec = (store, x) => (typeof x === 'string' ? store.get(x) : x) || null;

    function campaignsOf(store, hero) {
        const h = rec(store, hero);
        return h ? store.all('campaign').filter(c => (c.party || []).includes(h.id)) : [];
    }

    // The casting time says when a spell is cast at the table
    function timing(spell) {
        const t = String((spell && spell.castingTime) || '').toLowerCase();
        if (/bonus/.test(t)) return 'bonus';
        if (/reaction/.test(t)) return 'reaction';
        if (/\bmin|hour|\bday/.test(t)) return 'longer';   // “1 minute”, “1 min / Ritual”, “8 hours”
        return 'action';
    }

    function view(store, campaign, hero) {
        const c = rec(store, campaign), h = rec(store, hero);
        if (!h) return null;
        const sheet = ((c && c.sheets) || []).find(s => s && s.hero === h.id) || null;
        const sh = sheet || {};
        const level = num(sh.level);
        const raw = sh.stats || null;
        const stats = raw && Object.values(raw).some(v => num(v) !== null) ? raw : null;
        const mods = Object.fromEntries(ABILITIES.map(k => [k, mod(stats && stats[k])]));
        // Proficiency bonus by level: +2 at 1–4, +3 at 5–8 … +6 at 17–20
        const prof = level ? Math.ceil(level / 4) + 1 : null;
        const ability = sh.spellAbility || null;
        const castMod = ability ? mods[ability] : null;
        const spellDC = prof !== null && castMod !== null ? 8 + prof + castMod : null;
        const spellAttack = prof !== null && castMod !== null ? prof + castMod : null;

        const spells = c && ATH.spellCard ? ATH.spellCard.known(store, c, h) : [];
        const features = (sh.features || [])
            .map(f => ({ rec: f && f.feature ? store.get(f.feature) : null, uses: (f && f.uses) || '' }))
            .filter(f => f.rec && store.typeOf(f.rec) === 'feature')
            .map(f => ({ rec: f.rec, uses: f.uses || f.rec.uses || '' }));
        const inventory = (sh.inventory || [])
            .map(line => {
                const item = line && line.item ? store.get(line.item) : null;
                const text = line && typeof line.text === 'string' ? line.text.trim() : '';
                return { item: item && store.typeOf(item) === 'item' ? item : null, text, qty: (line && line.qty) || '' };
            })
            .filter(l => l.item || l.text);
        const attuned = store.all('item').filter(i => i.attunedBy === h.id);
        const attacks = (sh.attacks || []).filter(a => a && a.name);

        return {
            hero: h, campaign: c, sheet,
            level, classLine: sh.classLine || h.raceClass || '',
            stats, mods, prof,
            initiative: stats && num(stats.initiative) !== null ? stats.initiative : mods.dex,
            ability, spellDC, spellAttack,
            attacks, spells, features, inventory, attuned,
        };
    }

    function stash(store, campaign) {
        const c = rec(store, campaign);
        if (!c) return [];
        const found = [...(c.inventory || []), ...store.all('session').filter(s => s.campaign === c.id).flatMap(s => s.loot || [])];
        const carried = new Set((c.sheets || []).flatMap(s => ((s && s.inventory) || []).map(l => l && l.item)).filter(Boolean));
        return [...new Set(found)].filter(id => !carried.has(id)).map(id => store.get(id)).filter(Boolean);
    }

    ATH.heroSheet = { ABILITIES, view, campaignsOf, stash, timing, signed, mod };
})(typeof window !== 'undefined' ? window : globalThis);
