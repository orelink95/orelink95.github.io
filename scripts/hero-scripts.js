// scripts/hero-scripts.js — a hero's sheet (hero.html)
//
// hero.html?id=<hero>&campaign=<campaign>: what players look up at the table.
// The hero record says who they are (portrait, backstory, secret); the campaign's
// Hero sheet says what they can do there (scripts/hero-sheet.js). The campaign is
// the one in the address (the party page links with it), else the one chosen in
// the Dramatis Personae section (scripts/personae.js), else the hero's first.
//
// Tabs: At the table · Features · Spells · Inventory · Story. The open tab is
// kept in the address (#features…), so a link can open it.

document.addEventListener('DOMContentLoaded', async () => {
    const store = await Athenaeum.ready;
    const HS = Athenaeum.heroSheet, SC = Athenaeum.spellCard, P = Athenaeum.personae;
    const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const main = document.getElementById('sheet');
    window.heroesStore = store;

    const params = new URLSearchParams(location.search);
    const hero = store.get(params.get('id'));
    if (!hero || store.typeOf(hero) !== 'hero') {
        main.innerHTML = `<p class="sheet-empty">This hero is not in the Athenaeum. <a href="heroes.html">Back to the heroes</a></p>`;
        return;
    }
    document.title = `${hero.name} - The Athenaeum`;

    // The campaigns this hero plays in; the one shown follows the section's choice
    const campaigns = HS.campaignsOf(store, hero);
    const chosen = P.choose(store, { campaigns, allowAll: false });   // (also points the section tabs at it)
    let campaign = campaigns.find(c => c.id === params.get('campaign'))
        || campaigns.find(c => c.id === chosen) || campaigns[0] || null;

    const TABS = [
        ['table', 'At the table'], ['features', 'Features'], ['spells', 'Spells'], ['items', 'Inventory'], ['story', 'Story'],
    ];
    const COLUMNS = [['action', 'Action'], ['bonus', 'Bonus action'], ['reaction', 'Reaction'], ['longer', 'Longer']];
    const KIND_ORDER = ['class', 'species', 'feat', 'background', 'other'];
    const ABILITY_NAMES = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
    const enumLabel = (name, id) => ((store.enumOptions(name) || []).find(o => o.id === id) || {}).label || id;
    const kindLabel = id => ({ class: 'Class features', species: 'Species traits', feat: 'Feats', background: 'Background', other: 'Other' }[id] || 'Other');
    const ordinal = n => n + ({ 1: 'st', 2: 'nd', 3: 'rd' }[n] || 'th');
    const spellLevel = s => (Number(s.level) ? `${ordinal(Number(s.level))} level` : 'Cantrip');
    const rarityClass = r => 'rarity--' + String(r || 'unknown').toLowerCase().replace(/[^a-z]+/g, '-');
    const md = text => store.autolink(store.md(text || ''), { exclude: hero.id });

    let tab = (location.hash || '').slice(1);

    /* ---------- pieces ---------- */
    function trail(v) {
        const party = ((campaign && campaign.party) || []).map(id => store.get(id)).filter(Boolean);
        const i = party.findIndex(h => h.id === hero.id);
        const link = h => `hero.html?id=${encodeURIComponent(h.id)}${campaign ? `&campaign=${encodeURIComponent(campaign.id)}` : ''}`;
        const prev = i > 0 ? party[i - 1] : null, next = i >= 0 && i < party.length - 1 ? party[i + 1] : null;
        const back = campaign ? `heroes.html?campaign=${encodeURIComponent(campaign.id)}` : 'heroes.html';
        return `<nav class="sheet-trail" aria-label="Party">
            <a class="sheet-trail__back" href="${back}"><span class="material-symbols-outlined" aria-hidden="true">arrow_back</span>${esc(campaign ? (campaign.partyName || campaign.name) : 'The Heroes')}</a>
            <span class="sheet-trail__sides">
                ${prev ? `<a href="${link(prev)}"><span class="material-symbols-outlined" aria-hidden="true">chevron_left</span>${esc(prev.name)}</a>` : ''}
                ${next ? `<a href="${link(next)}">${esc(next.name)}<span class="material-symbols-outlined" aria-hidden="true">chevron_right</span></a>` : ''}
            </span>
        </nav>`;
    }

    function head(v) {
        const line = [v.level ? `Level ${v.level}` : '', v.classLine].filter(Boolean).join(' · ');
        const box = (label, value, title) => `<div class="sheet-vital"${title ? ` title="${esc(title)}"` : ''}><span class="sheet-vital__label">${label}</span><span class="sheet-vital__value">${esc(value)}</span></div>`;
        const vitals = [];
        if (v.stats) {
            vitals.push(box('Armor class', v.stats.ac ?? '—'), box('Hit points', v.stats.hp ?? '—'), box('Speed', v.stats.speed != null ? `${v.stats.speed} ft` : '—'));
            vitals.push(box('Initiative', HS.signed(v.initiative)));
        }
        if (v.prof) vitals.push(box('Proficiency', HS.signed(v.prof)));
        if (v.spellDC !== null) vitals.push(box('Spell DC', v.spellDC, `Spell attack ${HS.signed(v.spellAttack)} · ${ABILITY_NAMES[v.ability]}`));
        const abilities = v.stats ? `<div class="sheet-abilities">${HS.ABILITIES.map(k => `
            <div class="sheet-ability" title="${ABILITY_NAMES[k]}">
                <span class="sheet-ability__key">${k.toUpperCase()}</span>
                <span class="sheet-ability__mod">${HS.signed(v.mods[k])}</span>
                <span class="sheet-ability__score">${esc(v.stats[k] ?? '—')}</span>
            </div>`).join('')}</div>` : '';
        return `<section class="sheet-head">
            ${hero.avatar ? `<img class="sheet-head__portrait" src="${esc(hero.avatar)}" alt="${esc(hero.name)}">` : ''}
            <div class="sheet-head__body">
                <div class="sheet-head__titles">
                    ${line ? `<p class="sheet-head__eyebrow">${esc(line)}</p>` : ''}
                    <h1 class="sheet-head__name">${esc(hero.name)}</h1>
                    ${hero.background ? `<p class="sheet-head__background">${esc(hero.background)}</p>` : ''}
                </div>
                ${vitals.length || abilities ? `<div class="sheet-band">${vitals.length ? `<div class="sheet-vitals">${vitals.join('')}</div>` : ''}${abilities}</div>` : ''}
            </div>
        </section>`;
    }

    // One line of “At the table”: a spell opens its card, a feature its text
    function entry({ name, meta, attrs = '', cls = '', still = false }, kind = '') {
        const tag = still ? 'div' : 'button';
        return `<${tag}${still ? '' : ' type="button"'} class="table-entry ${cls}" ${attrs}>
            <span class="table-entry__text"><span class="table-entry__name">${esc(name)}</span>${meta ? `<span class="table-entry__meta">${esc(meta)}</span>` : ''}</span>
            ${kind ? `<span class="table-entry__kind">${kind}</span>` : ''}
        </${tag}>`;
    }

    function atTheTable(v) {
        // when it is used -> what it is -> its lines
        const cols = Object.fromEntries(COLUMNS.map(([k]) => [k, { Attack: [], Feature: [], Spell: [], Rule: [] }]));
        v.attacks.forEach(a => cols.action.Attack.push({
            name: a.name, still: true,
            meta: [a.hit ? `${a.hit} to hit` : '', a.damage, a.range, a.notes].filter(Boolean).join(' · '),
        }));
        v.features.forEach(({ rec, uses }) => {
            const col = cols[rec.activation || 'passive'];
            if (col) col.Feature.push({ name: rec.name, meta: [uses, rec.summary].filter(Boolean).join(' · '), attrs: `data-feature="${esc(rec.id)}"` });
        });
        v.spells.forEach(s => cols[HS.timing(s)].Spell.push({
            name: s.name, meta: [spellLevel(s), s.range, s.concentration ? 'Concentration' : '', s.ritual ? 'Ritual' : ''].filter(Boolean).join(' · '),
            attrs: `data-spell="${esc(s.id)}"`, cls: `school--${esc(String(s.school || 'transmutation').toLowerCase())}`,
        }));
        // Anyone can make an opportunity attack
        cols.reaction.Rule.push({ name: 'Opportunity Attack', meta: 'A creature you can see leaves your reach', still: true });

        const resources = v.features.filter(f => f.uses).map(f => ({ label: f.rec.name, value: f.uses, id: f.rec.id }));
        const res = [
            ...(v.spellDC !== null ? [`<div class="resource"><span class="resource__label">Spellcasting (${esc(ABILITY_NAMES[v.ability])})</span><span class="resource__value">Save DC ${v.spellDC}, attack ${HS.signed(v.spellAttack)}</span></div>`] : []),
            ...resources.map(r => `<button type="button" class="resource" data-feature="${esc(r.id)}"><span class="resource__label">${esc(r.label)}</span><span class="resource__value">${esc(r.value)}</span></button>`),
        ];

        // Action is long: its attacks, features and spells each have their own list
        const action = Object.entries(cols.action).filter(([, list]) => list.length);
        const groups = action.map(([kind, list]) => `<div><h3 class="table-group__title">${kind}s</h3>${list.map(x => entry(x)).join('')}</div>`);
        // Two columns: spells on the right, the rest on the left
        const spellGroup = cols.action.Spell.length && groups.length > 1 ? groups.pop() : '';
        const actionHtml = groups.length ? `<div class="table-groups${spellGroup ? ' table-groups--many' : ''}"><div class="table-groups">${groups.join('')}</div>${spellGroup}</div>` : '<p class="sheet-none">Nothing</p>';
        const column = (label, body) => `<section><h2 class="table-column__title">${label}</h2>${body}</section>`;
        return `${res.length ? `<div class="resources">${res.join('')}</div>` : ''}
            <div class="table-columns">
                ${column('Action', actionHtml)}
                <div class="table-side">${COLUMNS.slice(1).map(([k, label]) => [label, Object.entries(cols[k]).flatMap(([kind, list]) => list.map(x => entry(x, kind)))])
                    .filter(([, lines]) => lines.length).map(([label, lines]) => column(label, lines.join(''))).join('')}</div>
            </div>`;
    }

    function features(v) {
        if (!v.features.length) return `<p class="sheet-none">No feature on this sheet yet.</p>`;
        const groups = KIND_ORDER.map(k => [k, v.features.filter(f => (f.rec.kind || 'other') === k || (k === 'other' && !KIND_ORDER.includes(f.rec.kind)))]).filter(([, list]) => list.length);
        return groups.map(([k, list]) => `
            <section class="feature-group">
                <h2 class="sheet-section-title">${kindLabel(k)}</h2>
                <div class="feature-grid">${list.map(({ rec, uses }) => `
                    <details class="feature" id="feature-${esc(rec.id)}">
                        <summary class="feature__head">
                            <span class="feature__titles">
                                <span class="feature__name">${esc(rec.name)}</span>
                                <span class="feature__meta">${esc([rec.source, enumLabel('featureActivation', rec.activation || 'passive').replace(/ \(.*\)$/, '')].filter(Boolean).join(' · '))}</span>
                            </span>
                            ${uses ? `<span class="feature__uses">${esc(uses)}</span>` : ''}
                            <span class="feature__chev material-symbols-outlined" aria-hidden="true">expand_more</span>
                        </summary>
                        <div class="feature__body">${rec.body ? md(rec.body) : `<p>${esc(rec.summary || '')}</p>`}</div>
                    </details>`).join('')}</div>
            </section>`).join('');
    }

    function spells(v) {
        if (!v.spells.length) return `<p class="sheet-none">No spell on this sheet.</p>`;
        const link = campaign ? `spellbook.html?campaign=${encodeURIComponent(campaign.id)}&hero=${encodeURIComponent(hero.id)}` : 'spellbook.html';
        return `<p class="sheet-note">Click a card to read it. <a href="${link}">Open in the Tome of Shadows <span class="material-symbols-outlined" aria-hidden="true">arrow_forward</span></a></p>
            ${SC.levels(v.spells, store)}`;
    }

    function inventory(v) {
        const cards = v.inventory.filter(l => l.item);
        const gear = v.inventory.filter(l => !l.item);
        const attuned = new Set(v.attuned.map(i => i.id));
        const note = [
            v.attuned.length ? `Attuned ${v.attuned.length} / 3` : '',
            'Item cards open in the Artifact Vault',
        ].filter(Boolean).join(' · ');
        if (!v.inventory.length) return `<p class="sheet-none">Nothing written in ${esc(hero.name)}’s pack for this campaign.</p>`;
        return `<p class="sheet-note">${esc(note)} · <a href="heroes.html${campaign ? `?campaign=${encodeURIComponent(campaign.id)}` : ''}">Party stash <span class="material-symbols-outlined" aria-hidden="true">arrow_forward</span></a></p>
            ${cards.length ? `<div class="carried-grid">${cards.map(({ item, qty }) => `
                <a class="carried ${rarityClass(item.rarity)}" href="${esc(store.url(item) || 'vault.html')}">
                    <span class="carried__picture">${item.image ? `<img src="${esc(item.image)}" alt="">` : `<span class="material-symbols-outlined" aria-hidden="true">${HS.itemIcon(item)}</span>`}</span>
                    <span class="carried__text">
                        <span class="carried__rarity">${esc(item.rarity || 'Unknown')}</span>
                        <span class="carried__name">${esc(item.name)}${qty ? ` <span class="carried__qty">${esc(qty)}</span>` : ''}</span>
                        ${item.type ? `<span class="carried__type">${esc(item.type)}</span>` : ''}
                        ${attuned.has(item.id) ? `<span class="carried__attuned">Attuned</span>` : ''}
                    </span>
                </a>`).join('')}</div>` : ''}
            ${gear.length ? `<h2 class="sheet-section-title">Gear</h2>
                <ul class="gear-list">${gear.map(g => `<li class="gear"><span>${esc(g.text)}</span>${g.qty ? `<span class="gear__qty">${esc(g.qty)}</span>` : ''}</li>`).join('')}</ul>` : ''}`;
    }

    function story() {
        const factions = (hero.factions || []).map(id => store.get(id)).filter(Boolean)
            .map(f => `<a class="sheet-chip" href="${esc(f.stub ? 'factions.html' : (store.url(f) || 'factions.html'))}">${esc(f.name)}</a>`).join('');
        return `<div class="story">
            <div class="story__main">
                ${hero.quote ? `<blockquote class="story__quote">“${esc(hero.quote)}”</blockquote>` : ''}
                ${hero.backstory ? `<div class="story__text">${md(hero.backstory)}</div>` : ''}
                ${hero.personalGoal ? `<div><h3 class="story__label">Current personal goal</h3><p class="story__goal">${esc(hero.personalGoal)}</p></div>` : ''}
                ${!hero.quote && !hero.backstory && !hero.personalGoal ? `<p class="sheet-none">Their story is yet to be written.</p>` : ''}
            </div>
            <aside class="story__side">
                <h3 class="story__label">Factions &amp; allegiances</h3>
                <div class="sheet-chips">${factions || '<span class="sheet-none">None</span>'}</div>
                ${hero.sealedSecret ? `<button type="button" class="story__secret" onclick="promptSecret()">
                    <span class="material-symbols-outlined" aria-hidden="true">lock</span>Secret</button>` : ''}
            </aside>
        </div>`;
    }

    /* ---------- the page ---------- */
    function render() {
        const v = HS.view(store, campaign, hero);
        const counts = { spells: v.spells.length, items: v.inventory.length, features: v.features.length };
        // A tab with nothing in it is left out (Story always stays)
        const has = {
            table: v.attacks.length || v.spells.length || v.features.some(f => (f.rec.activation || 'passive') !== 'passive' || f.uses),
            features: counts.features, spells: counts.spells, items: counts.items, story: true,
        };
        const shown = TABS.filter(([k]) => has[k]);
        if (!shown.some(([k]) => k === tab)) tab = shown[0][0];

        main.innerHTML = `${trail(v)}${head(v)}
            ${!campaign ? `<p class="sheet-note">${esc(hero.name)} is in no party yet.</p>` : !v.sheet ? `<p class="sheet-note">No sheet for ${esc(hero.name)} in ${esc(campaign.name)} yet.</p>` : ''}
            <div class="sheet-tabs" role="tablist" aria-label="${esc(hero.name)}’s sheet">${shown.map(([k, label]) => `
                <button type="button" role="tab" class="sheet-tab${k === tab ? ' is-active' : ''}" id="tab-${k}" aria-controls="panel-${k}" aria-selected="${k === tab}" data-tab="${k}">
                    ${label}${counts[k] ? ` <span class="sheet-tab__count">${counts[k]}</span>` : ''}</button>`).join('')}
            </div>
            ${shown.map(([k]) => `<section class="sheet-panel" id="panel-${k}" role="tabpanel" aria-labelledby="tab-${k}"${k === tab ? '' : ' hidden'}>
                ${{ table: atTheTable, features, spells, items: inventory, story }[k](v)}</section>`).join('')}`;

        centreTab();
    }

    // On a phone the tab bar scrolls sideways: keep the open tab in sight
    function centreTab() {
        const bar = main.querySelector('.sheet-tabs'), on = bar && bar.querySelector('.sheet-tab.is-active');
        if (on && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = on.offsetLeft - (bar.clientWidth - on.offsetWidth) / 2;
    }
    function showTab(k, focus) {
        tab = k;
        main.querySelectorAll('.sheet-tab').forEach(b => {
            const on = b.dataset.tab === k;
            b.classList.toggle('is-active', on);
            b.setAttribute('aria-selected', on);
            if (on && focus) b.focus();
        });
        main.querySelectorAll('.sheet-panel').forEach(p => { p.hidden = p.id !== `panel-${k}`; });
        centreTab();
        history.replaceState(history.state, '', location.pathname.split('/').pop() + location.search + `#${k}`);
    }

    main.addEventListener('click', e => {
        const t = e.target.closest('.sheet-tab');
        if (t) { showTab(t.dataset.tab); return; }
        // A feature from “At the table”: its card, opened, in the Features tab
        const f = e.target.closest('[data-feature]');
        if (f) {
            showTab('features');
            const card = document.getElementById(`feature-${f.dataset.feature}`);
            if (card) { card.open = true; card.scrollIntoView({ behavior: 'smooth', block: 'center' }); card.querySelector('summary').focus({ preventScroll: true }); }
        }
        // (a spell, data-spell, opens its card: scripts/spell-card.js listens on the whole page)
    });
    // Arrow keys move between the tabs
    main.addEventListener('keydown', e => {
        const t = e.target.closest('.sheet-tab');
        if (!t || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
        const tabs = [...main.querySelectorAll('.sheet-tab')];
        const i = tabs.indexOf(t) + (e.key === 'ArrowRight' ? 1 : -1);
        const next = tabs[(i + tabs.length) % tabs.length];
        showTab(next.dataset.tab, true);
    });

    render();

    /* ---------- the secret (hero.sealedSecret) ---------- */
    window.promptSecret = () => {
        if (!hero.sealedSecret) return;
        document.getElementById('pwd-title').textContent = `${hero.name}’s secret`;
        document.getElementById('secret-pwd-input').value = '';
        document.getElementById('pwd-error').classList.add('hidden');
        document.getElementById('password-modal').classList.remove('hidden');
        setTimeout(() => document.getElementById('secret-pwd-input').focus(), 100);
    };
    window.checkPassword = async () => {
        const input = document.getElementById('secret-pwd-input').value;
        // The secret is stored encrypted: only the right password opens it (capitals don't matter)
        const secret = await Athenaeum.unseal(hero.sealedSecret, input);
        if (secret !== null) {
            document.getElementById('password-modal').classList.add('hidden');
            document.getElementById('secret-hero-name').textContent = `${hero.name}’s secret`;
            document.getElementById('secret-content').innerHTML = store.md(secret);
            document.getElementById('secret-modal').classList.remove('hidden');
        } else {
            document.getElementById('pwd-error').classList.remove('hidden');
        }
    };
    window.closeSecretModals = () => {
        document.getElementById('password-modal').classList.add('hidden');
        document.getElementById('secret-modal').classList.add('hidden');
    };
    document.getElementById('secret-pwd-input').addEventListener('keypress', e => { if (e.key === 'Enter') window.checkPassword(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') window.closeSecretModals(); });
});
