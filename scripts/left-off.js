/* =====================================================================
   WHERE WE LEFT OFF (index.html)
   ---------------------------------------------------------------------
   The latest session of each campaign: the one with the highest number.
   The current campaign (data/settings.json) comes first, then the others
   in the order of data/campaigns.json. Read through the store, so what is
   hidden from players is already gone; the names in a summary are linked
   as in the scriptorium. Styles: styles/pages/index.css (.left-off).
   ===================================================================== */
document.addEventListener('DOMContentLoaded', async () => {
    const section = document.getElementById('left-off');
    if (!section || !window.Athenaeum || !Athenaeum.ready) return;
    let store;
    try { store = await Athenaeum.ready; } catch (e) { console.error('[Athenaeum] where we left off:', e.message); return; }

    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const roman = n => [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]
        .reduce((out, [v, s]) => { while (n >= v) { out += s; n -= v; } return out; }, '');
    const linked = text => store.autolink(esc(text).replace(/\*([^*\n]+)\*/g, '<em>$1</em>'), { className: 'keyword-link' });

    const current = store.settings.currentCampaign;
    const latest = store.all('campaign')
        .sort((a, b) => (b.id === current) - (a.id === current))
        .map(campaign => ({
            campaign,
            session: store.all('session').filter(s => s.campaign === campaign.id && typeof s.number === 'number')
                .sort((a, b) => b.number - a.number)[0],
        }))
        .filter(x => x.session);

    document.getElementById('left-off-list').innerHTML = latest.map(({ campaign, session }) => {
        const places = (session.places || []).map(id => store.get(id)).filter(p => p && store.url(p)).slice(0, 2);
        const href = esc(store.url(session));
        return `<article class="left-off__entry${campaign.id === current ? ' is-current' : ''}">
            <span class="left-off__number" aria-label="Session ${session.number}">${roman(session.number)}</span>
            <div>
                <p class="left-off__campaign">${esc(campaign.name)}</p>
                <h3 class="left-off__name"><a href="${href}">${esc(session.name)}</a></h3>
                ${session.summary ? `<p class="left-off__summary">${linked(session.summary)}</p>` : ''}
                <p class="left-off__foot">
                    ${places.length ? `<span class="left-off__places"><span class="material-symbols-outlined" aria-hidden="true">location_on</span>${places
                        .map(p => `<a class="kw-place" href="${esc(store.url(p))}" data-kw="${esc(p.id)}">${esc(p.name)}</a>`).join(', ')}</span>` : ''}
                    <a class="home-link" href="${href}" aria-label="Read the session: ${esc(session.name)}">Read the session <span class="material-symbols-outlined" aria-hidden="true">arrow_forward</span></a>
                </p>
            </div>
        </article>`;
    }).join('');
    section.hidden = !latest.length;
});
