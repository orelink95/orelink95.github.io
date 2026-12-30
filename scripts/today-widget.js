/* =====================================================================
   TODAY IN ERALDOM — the strip under the homepage's painting
   (index.html, #today-eraldom).
   ---------------------------------------------------------------------
   Today's date in the world (calendar.now, else the latest session's
   date), its season and how far into it, both moons, and the next
   festival. The whole strip opens the Calendar tab of the Book of Days.
   Reads only data/calendar.json, festivals.json, sessions.json,
   settings.json and campaigns.json (not the whole store), leaving out what
   is hidden from players; dates: scripts/core/calendar.js.
   A festival limited to campaigns shows only if the current campaign
   (settings) is one of them. Styles: styles/pages/index.css (.today).
   ===================================================================== */
document.addEventListener('DOMContentLoaded', async () => {
    const strip = document.getElementById('today-eraldom');
    if (!strip || !window.Athenaeum || !Athenaeum.makeCalendar) return;
    const get = f => fetch(f, { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null)).catch(() => null);
    const [calendar, allFestivals, allSessions, settings, campaigns] = await Promise.all(
        ['data/calendar.json', 'data/festivals.json', 'data/sessions.json', 'data/settings.json', 'data/campaigns.json'].map(get));
    if (!calendar) return;
    // Records hidden from players (`hidden`, or a session of a hidden campaign) don't count
    const hiddenCamps = new Set((campaigns || []).filter(c => c && c.hidden === true).map(c => c.id));
    const sessions = (allSessions || []).filter(s => s && s.hidden !== true && !hiddenCamps.has(s.campaign));
    const festivals = (allFestivals || []).filter(f => f && f.hidden !== true &&
        !((f.campaigns || []).length && f.campaigns.every(c => hiddenCamps.has(c))));

    const cal = Athenaeum.makeCalendar(calendar);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const store = { all: () => (sessions || []) };   // cal.now() only needs the sessions
    const today = cal.now(store);
    if (!today || !today.month || !today.day) return;

    const months = cal.months.map(m => m.name);
    const next = d => {
        const i = months.indexOf(d.month);
        if (d.day < cal.daysIn(d.year, i)) return { ...d, day: d.day + 1 };
        return i < months.length - 1 ? { year: d.year, month: months[i + 1], day: 1 } : { year: Number(d.year) + 1, month: months[0], day: 1 };
    };
    const current = settings && settings.currentCampaign;
    const known = f => !(f.campaigns || []).length || (current && f.campaigns.includes(current));

    // The next festival: today, or its first day within the coming year
    let coming = null;
    let d = { ...today, year: Number(today.year), day: Number(today.day) };
    for (let k = 0; k < 400 && !coming; k++, d = next(d)) {
        for (const f of (festivals || []).filter(known)) {
            const n = cal.occursOn(f, d);
            if (n && (k === 0 || n === 1)) { coming = { f, k, d: { ...d }, n }; break; }
        }
    }

    const se = cal.season(today);
    // A small disc, dark on the side the moon doesn't show
    const moon = m => {
        const size = 14, dx = Math.round((1 - m.lit) * size * 1.05) * (m.waning ? -1 : 1);
        return `<span class="today__disc" style="background:${esc(m.colour)};box-shadow:inset ${dx}px 0 0 0 #1b1830" aria-hidden="true"></span>`;
    };
    const when = coming ? (coming.k === 0 ? (coming.n > 1 ? `today, day ${coming.n}` : 'today') : `in ${coming.k} day${coming.k === 1 ? '' : 's'}`) : '';

    strip.setAttribute('aria-label', `Today in Eraldom: ${cal.format(today)}. Open the calendar.`);
    strip.innerHTML = `
        <span class="today__date">${esc(cal.weekday(today))}, ${esc(today.day)} ${esc(today.month)} ${esc(today.year)} ${esc(cal.era)}</span>
        ${se ? `<span class="today__part"><span class="today__disc" style="background:${esc(se.colour || '#e9c176')}" aria-hidden="true"></span>${esc(se.name)}, day ${se.day} of ${se.of}</span>` : ''}
        ${cal.moons(today).map(m => `<span class="today__part">${moon(m)}${esc(m.name)} ${esc(String(m.phase).toLowerCase())}</span>`).join('')}
        ${coming ? `<span class="today__part">${esc(coming.f.name)} ${when}</span>` : ''}`;
});
