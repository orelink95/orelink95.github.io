/* The leads of a session's form (schema: leads): “Settled this session”, the leads of the earlier sessions
   still open, ticked off here, then “New leads”, the session's own, each with its quest.

   ATH.leadFields(app) -> { html(f, key, leads, path) }     app: what this file needs of dashboard.js
   A lead stays in the session where it came up: ticking it writes `state` and `settledIn` there
   (a path that starts with "@<session>" reaches into that record). */
window.Athenaeum = window.Athenaeum || {};
(function (ATH) {
const NEW_QUEST = '+';

ATH.leadFields = function (app) {
    const { $, esc, data, record, nameOf, recById, setAt, enumOpts, pathAttr, controlHtml, labelHtml, helpHtml, wrap, fid, modal, closeModal, edited } = app;
    const questsOf = session => (recById(session.campaign) || {}).quests || [];
    const text = (path, value) => controlHtml({ kind: 'text', long: true }, value, path, fid(path)).replace('<textarea', '<textarea data-oneline').replace('rows="2"', 'rows="1"');

    /* ---------- Settled this session ---------- */
    // The leads of the earlier sessions, newest first: still open, or settled in this one
    const olderLeads = rec => data().session
        .filter(s => s.campaign === rec.campaign && s.number < rec.number)
        .sort((a, b) => b.number - a.number)
        .flatMap(s => (s.futureLeads || []).map((lead, i) => ({ lead, session: s, path: [`@${s.id}`, 'futureLeads', i] })))
        .filter(({ lead }) => lead.text && (!lead.state || lead.settledIn === rec.id));

    function older({ lead, session, path }, states) {
        const on = !!lead.state, id = fid([...path, 'on']);
        const quest = questsOf(session).find(q => q.id && q.id === lead.quest);
        return `<div class="lead lead--old ${on ? 'on' : ''}">
            <input type="checkbox" id="${id}" data-lead-settle="${pathAttr(path)}" ${on ? 'checked' : ''}>
            <label for="${id}">${esc(lead.text.replace(/[{}]/g, ''))}</label>
            <small>${esc(quest ? quest.title : 'No quest')} · session ${session.number}</small>
            ${on ? `<select data-path="${pathAttr([...path, 'state'])}" data-kind="enum" aria-label="How it ended">${states.map(o => `<option value="${esc(o.id)}" ${o.id === lead.state ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>
            <div class="lead__outcome">${text([...path, 'outcome'], lead.outcome).replace('<textarea', '<textarea placeholder="What came of it (optional)" aria-label="What came of it"')}</div>` : ''}</div>`;
    }

    /* ---------- New leads ---------- */
    function own(lead, path, quests) {
        // (a quest gets its id when a lead first takes it: until then, its place in the list names it)
        const known = quests.some(q => q.id && q.id === lead.quest);
        return `<div class="lead">${text([...path, 'text'], lead.text)}
            <select data-lead-quest="${pathAttr([...path, 'quest'])}" aria-label="Quest"><option value="">No quest</option>
                ${lead.quest && !known ? `<option value="" selected>⚠ ${esc(lead.quest)} (no such quest)</option>` : ''}
                ${quests.map((q, i) => (q.title ? `<option value="${i}" ${q.id && q.id === lead.quest ? 'selected' : ''}>${esc(q.title)}</option>` : '')).join('')}
                <option value="${NEW_QUEST}">+ New quest…</option></select>
            <button class="btn icon" data-action="remove" data-path="${pathAttr(path)}" title="Remove"><span class="material-symbols-outlined">close</span></button>
            ${lead.state ? `<small>${esc(lead.state)}${lead.settledIn ? ` in “${esc(nameOf(lead.settledIn))}”` : ''}${lead.outcome ? `: ${esc(lead.outcome)}` : ''}</small>` : ''}</div>`;
    }

    function html(f, key, leads, path) {
        const rec = record(), old = olderLeads(rec), quests = questsOf(rec);
        return `${old.length ? wrap({ width: 'full' }, `${labelHtml({ label: 'Settled this session', help: 'The leads still open before this session. Tick the ones that ended in it.' })}
                <div class="leads">${old.map(o => older(o, enumOpts(f.fields.state))).join('')}</div>`) : ''}
            ${wrap({ width: 'full' }, `${labelHtml(f, key, 'lead-new')}<div class="leads">${(leads || []).map((l, i) => own(l, [...path, i], quests)).join('')}
                <div class="lead"><input id="lead-new" data-lead-new="${pathAttr(path)}" placeholder="Add a lead…" autocomplete="off"></div></div>${helpHtml(f)}`)}`;
    }

    /* ---------- What the controls do ---------- */
    function assign(rec, path, quest) {
        if (quest && !quest.id) {
            const taken = questsOf(rec).map(q => q.id), base = quest.title.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, ' ').trim().replace(/ /g, '-') || 'quest';
            let id = base, n = 2;
            while (taken.includes(id)) id = `${base}-${n++}`;
            quest.id = id;
        }
        setAt(rec, path, quest ? quest.id : undefined);
        edited(true);
    }
    function newQuest(rec, path) {
        const dlg = modal(`<h3>New quest</h3><div class="grid">
                <div class="fld w-12"><label for="lq-title">Title</label><input id="lq-title" autocomplete="off"></div>
                <div class="fld w-12"><label for="lq-kind">Kind</label><select id="lq-kind">${enumOpts({ enum: 'questStatus' }).map(o => `<option value="${esc(o.id)}">${esc(o.label)}</option>`).join('')}</select></div></div>
            <p class="help">Its description, people and places are in the campaign’s form.</p>
            <div class="foot"><button class="btn" data-action="close-modal">Cancel</button><button class="btn primary" id="lq-ok">Create</button></div>`);
        const title = $('#lq-title', dlg);
        const create = () => {
            const campaign = recById(rec.campaign);
            if (!title.value.trim() || !campaign) { title.focus(); return; }
            const quest = { title: title.value.trim(), status: $('#lq-kind', dlg).value };
            campaign.quests = [...questsOf(rec), quest];
            closeModal();
            assign(rec, path, quest);
        };
        $('#lq-ok', dlg).addEventListener('click', create);
        title.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); create(); } });
        title.focus();
    }

    document.addEventListener('change', e => {
        const el = e.target, rec = record(), d = el.dataset;
        if (d.leadSettle) {
            const path = JSON.parse(d.leadSettle);
            setAt(rec, [...path, 'state'], el.checked ? 'Done' : undefined);
            setAt(rec, [...path, 'settledIn'], el.checked ? rec.id : undefined);
            if (!el.checked) setAt(rec, [...path, 'outcome'], undefined);
            edited(true);
        } else if (d.leadQuest) {
            const path = JSON.parse(d.leadQuest);
            if (el.value === NEW_QUEST) { edited(true); newQuest(rec, path); }   // (redrawn: the menu shows the old quest again if the dialog is closed)
            else assign(rec, path, el.value ? questsOf(rec)[el.value] : null);
        } else if (d.leadNew && el.value.trim()) {
            const lead = { text: el.value.trim() };
            el.value = '';   // (redrawing takes the box away, which fires a second change)
            setAt(rec, [...JSON.parse(d.leadNew), (rec.futureLeads || []).length], lead);
            edited(true);
        }
    });
    // Enter adds the lead, ready for the next one
    document.addEventListener('keydown', e => {
        if (e.key !== 'Enter' || !e.target.dataset.leadNew) return;
        e.preventDefault();
        e.target.dispatchEvent(new Event('change', { bubbles: true }));
        $('#lead-new').focus();
    });

    return { html };
};
})(window.Athenaeum);
