// Factions page (factions.html): the list on the left, the open faction on the right.
// The list shows the factions of the campaign picked beside the title
// (scripts/personae.js), with the party's standing in that campaign.
// Crests: scripts/crest.js. ?id=<faction> opens that faction, else the first.

document.addEventListener('DOMContentLoaded', async () => {
    const store = await Athenaeum.ready;
    const P = Athenaeum.personae, crest = f => Athenaeum.crest.html(f);
    const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const unquote = t => String(t || '').trim().replace(/^["“”]+|["“”]+$/g, '').trim();
    const listEl = document.getElementById('faction-tabs'), view = document.getElementById('dossier-view');

    // Stubs (named somewhere, not written up yet) are not listed
    const factions = store.all('faction').filter(f => !f.stub);
    const campaigns = store.all('campaign');
    let campaign = P.choose(store, { campaigns });
    let openId = new URLSearchParams(location.search).get('id');

    const inCampaign = () => factions.filter(f => store.inCampaign(f, campaign));
    const standing = rec => store.standing(rec, campaign) || 'Unknown';
    const names = ids => (ids || []).map(id => (store.get(id) || {}).name).filter(Boolean);

    function renderList() {
        listEl.innerHTML = inCampaign().map(f => `
            <button type="button" class="faction-row" data-id="${esc(f.id)}"${f.id === openId ? ' aria-current="true"' : ''}>
                <span class="faction-row__crest">${crest(f)}</span>
                <span>
                    <span class="faction-row__name">${esc(f.name)}</span>
                    <span class="faction-row__status tone--${P.tone(standing(f))}">${esc(standing(f))}</span>
                </span>
            </button>`).join('') || '<p class="faction-none">No faction on record for this campaign.</p>';
    }

    /* ---------- the open faction ---------- */
    const section = (title, body) => `<section><h3 class="d-title">${esc(title)}</h3>${body}</section>`;
    const list = (title, items, cls = '') => (items && items.length
        ? section(title, `<ul class="d-list ${cls}">${items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`) : '');

    function members(f) {
        const people = store.backrefs(f.id, 'npc', 'factions').filter(n => store.inCampaign(n, campaign));
        return people.length ? section('Members', `<ul class="d-members">${people.map(n => `
            <li><a href="${esc(store.url(n.id))}">
                <img src="${esc(n.avatar || n.portrait || 'images/placeholder.png')}" alt="">
                <span><span class="d-members__name">${esc(n.name)}</span><span class="d-members__role">${esc(n.role)}</span></span>
                <span class="tone--${P.tone(standing(n))}">${esc(standing(n))}</span>
            </a></li>`).join('')}</ul>`) : '';
    }

    // Letters, maps and people written on the faction itself (its "intel")
    function paper(p) {
        if (p.type === 'note') {
            return section(p.title, `<blockquote class="d-letter${p.seal ? ' d-letter--sealed' : ''}">${esc(unquote(p.content))}${p.seal ? `<span class="d-letter__seal" aria-hidden="true">${esc(p.seal)}</span>` : ''}</blockquote>`);
        }
        if (p.type === 'map') return section(p.title, `<img class="d-map" src="${esc(p.image)}" alt="${esc(p.title)}">`);
        if (p.type === 'target') {
            const tags = (p.tags || []).map(t => t.text).filter(Boolean).map(t => t[0].toUpperCase() + t.slice(1).toLowerCase());
            return section(p.name, `<div class="d-person">${p.image ? `<img src="${esc(p.image)}" alt="">` : ''}
                <div><p class="d-text">${esc(p.description)}</p>${tags.length ? `<p class="d-person__tags">${esc(tags.join(', '))}</p>` : ''}</div></div>`);
        }
        return '';
    }

    function openFaction(id, { scroll = false } = {}) {
        const f = factions.find(x => x.id === id);
        openId = f ? id : null;
        listEl.querySelectorAll('.faction-row').forEach(el => {
            if (el.dataset.id === openId) el.setAttribute('aria-current', 'true');
            else el.removeAttribute('aria-current');
        });
        view.classList.toggle('hidden', !f);
        if (!f) return;

        const facts = [['Seat', f.base], ['Reach', f.scale], ['Work', f.mo], ['Threat', f.threatLevel]].filter(([, v]) => v);
        const main = members(f) + (f.intel || []).map(paper).join('') + list('Rumors', f.rumors, 'd-list--rumors');
        const side = list('Current orders', f.directives) + list('Resources', f.assets) + list('Allies', names(f.allies)) + list('Rivals', names(f.rivals));
        const quote = unquote(f.quote);
        view.innerHTML = `
            <header class="d-head">
                <span class="d-head__crest">${crest(f)}</span>
                <div>
                    <h2 class="d-head__name">${esc(f.name)}</h2>
                    <p class="d-head__standing"><span class="pill tone--${P.tone(standing(f))}">${esc(standing(f))}</span>${f.reputationText ? `<span>${esc(f.reputationText)}</span>` : ''}</p>
                </div>
            </header>
            ${quote ? `<p class="d-quote">“${esc(quote)}”</p>` : ''}
            ${f.summary ? `<p class="d-text d-summary">${esc(f.summary)}</p>` : ''}
            ${facts.length ? `<dl class="d-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
            ${main || side ? `<div class="d-body${main && side ? ' d-body--two' : ''}">${main ? `<div>${main}</div>` : ''}${side ? `<div>${side}</div>` : ''}</div>` : ''}`;

        // Single column (phones, tablets): bring the faction into view
        if (scroll && window.matchMedia('(max-width: 1023.98px)').matches) view.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    listEl.addEventListener('click', e => {
        const row = e.target.closest('.faction-row');
        if (row) openFaction(row.dataset.id, { scroll: true });
    });

    // The faction asked for in the address opens even when this campaign doesn't list it
    const asked = factions.some(f => f.id === openId);
    const first = () => (inCampaign()[0] || {}).id;
    renderList();
    openFaction(asked ? openId : first(), { scroll: asked });

    P.picker(document.getElementById('personae-campaign'), {
        campaigns, value: campaign,
        onChange: id => {
            campaign = id;
            renderList();
            openFaction(inCampaign().some(f => f.id === openId) ? openId : first());
        },
    });
});
