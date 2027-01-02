/* ===========================================================================
    ATHENAEUM SCHEMA
------------------------------------------------------------------------------
Every content type the site knows about is declared here. The store (scripts/core/store.js), the validator (tools/validate.js) and the
admin dashboard all read this file; nothing else describes the data.

※ RULES ※
- Type X lives in the file named by `file`: a flat JSON array of records. Nothing is nested inside another record.
- Every record has `id` (stable, never renamed), `name`, `aliases`.
- Place types also have `parent`: the id of the place they sit in.
- References are ids, stored once, on the record that points.
    Inverse lists (a POI's residents, a faction's members) are computed by the store, never stored.
- `map` = this record's pin on its PARENT's map image.
- Long text is Markdown. Presentation (drop caps, colours) belongs to
    the page templates, not the data.
- Any record may have `hidden: true`: kept off the site, with what depends on it, until the DM unticks it (scripts/core/store.js, withoutHidden).
- Fields marked `private: true` are never written to the public files: they live in data/private.json (git-ignored) and only the local copy sees them.
- The order of the fields here is the order of the keys in the JSON files: add new fields at the end of a type to keep the files' diffs small.

※ FIELD KINDS ※
text · markdown · number · boolean · image · url · list (of strings)
date (YYYY-MM-DD) · time (HH:MM, 24 h)
worlddate ({year, month, day, approx}: a date of the world's calendar, data/calendar.json;
           month and day optional; approx = “c.”. With yearly: true, a date that comes back
           every year: {month, day}, no year)
enum (options | enum: '<name of a shared enum below>')
ref / refs (to: [types]) · map ({x, y, icon, layer, on}) · mapImage
            refs with planePlaces: true also take the places of a plane (plane.places[]),
            as "<plane id>~<place id>" (see store.planePart)
object (fields) · objects (array; fields) · json (free-form, raw)

※ DASHBOARD ONLY (the site and the validator ignore these) ※
label     short name of the field (keep it under ~30 characters)
help      the explanation, shown under the field
section   the card the field sits in; a type lists its cards, in order, in `sections`
          (no section = the first card)
width     'quarter' | 'third' | 'half' | 'full' (default: set by the kind)
showIf    { key, is: [values] } | { key, set: true } | { key, empty: true }, with or: {…} for a second case — shown only when the
          sibling field `key` has one of these values / has a value / has none. Hidden fields keep their value.
lines     list: one item per line in a text box, instead of tags
auto      text: written by the dashboard, not shown
leads     objects: a session's leads, and the older ones it settles (admin_tools/lead-fields.js)
color     text: adds a colour picker            icon  text: Material Symbols name, previewed
short     the heading of its column in a grid (default: the label)
drawn     text holding an SVG path: its grid shows the drawing, in this viewBox
suggest   text: offers the values the other records of the type already use in this field
focus     text: a CSS position ("50% 30%") set with two sliders
range     number: [min, max] adds a slider       choices  number: [[value, label], …] as a menu
layers    map: offers the world map's layer (continents only)
noPin     help shown instead of the pin when the parent has no map of its own
create    ref: a “New” button beside it makes a record of that type, links it here and opens it

pagePick  the inside of a book: how it is chosen (admin_tools/book-fields.js)          chips  text with color: the set of inks offered beside it
start     object, optional: what it holds when it is added

※ DASHBOARD ONLY, per type or one-object file ※
workspace  where it sits in the dashboard: 'atlas' (places, one tree) · 'cast' · 'chronicle' · 'codex' ·
           'tables' (pools, edited as a grid) · 'site' (behind the gear). None = 'tables'.
group      its heading among the tables (and its colour)
columns    the fields shown as columns of its grid (tables), the most useful first; none = the first short fields

※ TYPE OPTIONS ※
order  { by, desc, within }  store.all(type) returns the records sorted by `by` (descending if `desc`), grouped by `within` if given;
records missing `by` come last. Otherwise: file order.
sealed  text encrypted with a password ({v, salt, iv, data}); the dashboard writes it from a private plain-text field (`from`) and a private password field (`password`)
dmOnly  the whole type is DM only: its file is git-ignored and the site never loads it (only the dashboard and the tools read it)
=========================================================================== */

(function (root) {
    const ATH = root.Athenaeum = root.Athenaeum || {};

    const TOOLTIP_HELP = 'Hover text when the name appears in a session transcript.';
    const PLACE_FIELDS = {
        subtitle: { kind: 'text', label: 'Subtitle', help: 'Under the name: map pop-ups, list cards and the page header.' },
        codex: { kind: 'text', label: 'Lore panel caption', section: 'Lore', help: 'Small capitals above the lore title (empty = “Codex Entry”).' },
        summary: { kind: 'text', label: 'One-line summary', long: true, help: TOOLTIP_HELP },
        body: { kind: 'markdown', label: 'Lore', section: 'Lore' },
        danger: { kind: 'boolean', label: 'Dangerous place', help: 'Red pin and a “Danger” tag.' },
    };
    /* The look of ONE page (record.look): a theme of the type plus tweaks that win over it.
       styles/looks.css holds the themes, textures and frames; scripts/core/look.js applies them. */
    const lookField = (themeEnum, withCard) => ({
        kind: 'object', label: 'Look of this page', optional: true, section: 'Look',
        help: 'Changes this one page. Pick a theme, then change any part of it below (an empty field keeps the theme’s, or the site’s).',
        fields: {
            theme: { kind: 'enum', enum: themeEnum, label: 'Theme', width: 'full', help: 'Empty = the site’s usual look. Themes are in styles/looks.css.' },
            accent: { kind: 'text', color: true, label: 'Accent', width: 'third', help: 'Titles, links, rules, prices.' },
            ink: { kind: 'text', color: true, label: 'Text', width: 'third' },
            panel: { kind: 'text', color: true, label: 'Boxes', width: 'third', help: 'Background of the panels.' },
            ...(withCard ? { card: { kind: 'text', color: true, label: 'Tabbed card', width: 'third', help: 'Menu, wares, map…' } } : {}),
            page: { kind: 'text', color: true, label: 'Page background', width: 'third' },
            ...(withCard ? {} : {
                tag: { kind: 'text', color: true, label: 'Tags', width: 'third', help: 'Background of the tags on the picture.' },
                tagInk: { kind: 'text', color: true, label: 'Tag text', width: 'third' },
            }),
            texture: { kind: 'enum', enum: 'lookTexture', label: 'Texture', width: 'third', help: 'Over the page background. Empty = the theme’s.' },
            textureImage: { kind: 'image', label: 'Texture image', showIf: { key: 'texture', is: ['image'] }, help: 'Tiled over the page. A small seamless image works best.' },
            textureStrength: { kind: 'number', label: 'Texture strength (%)', width: 'full', range: [0, 100], help: 'Empty = the theme’s (about 20).' },
            titleFont: { kind: 'enum', enum: 'lookFont', label: 'Font of the titles', width: 'half', help: 'The name and the headings.' },
            bodyFont: { kind: 'enum', enum: 'lookFont', label: 'Font of the lore & subtitle', width: 'half', help: 'Long text: keep a plain one.' },
            frame: { kind: 'enum', enum: 'lookFrame', label: 'Frame of the boxes', width: 'half', help: 'Empty = the theme’s.' },
            banner: { kind: 'image', label: 'Banner', help: 'A wide picture fading out behind the top of the page.' },
            bannerFocus: { kind: 'text', focus: true, label: 'Banner focus', showIf: { key: 'banner', set: true }, help: 'The part of the picture kept when it is cropped.' },
            bannerStrength: { kind: 'number', label: 'Banner strength (%)', range: [0, 100], showIf: { key: 'banner', set: true }, help: 'Empty = 45.' },
            ...(withCard ? { inherit: { kind: 'boolean', label: 'Also for the places inside', help: 'The POIs that sit in this one (and in those) take this whole look, unless they have a look of their own.' } } : {}),
        },
    });
    const PIN_HELP = 'Settlements have no map of their own (their maps are their districts’): put the place in a district to pin it.';

    ATH.schema = {
        version: 1,

        /* One-object files (not lists of records). The store exposes them as store.world and store.settings. */
        singletons: {
            /* The world map is the root every continent is pinned on. */
            world: {
                label: 'World', icon: 'travel_explore', group: 'Site', workspace: 'site',
                file: 'data/world.json',
                page: 'world.html',
                sections: ['Essentials', 'Lore', 'Map'],
                fields: {
                    name: { kind: 'text', label: 'Name', required: true },
                    codex: { kind: 'text', label: 'Lore panel caption', section: 'Lore', help: 'Small capitals above the lore title (empty = “Codex Entry”).' },
                    loreTitle: { kind: 'text', label: 'Lore title', section: 'Lore', help: 'Empty = the name.' },
                    body: { kind: 'markdown', label: 'Lore', section: 'Lore', help: 'Shown when no pin is selected.' },
                    mapImage: { kind: 'mapImage', label: 'World map', required: true, section: 'Map' },
                },
            },
            /* Site-wide settings. */
            settings: {
                label: 'Settings', icon: 'tune', group: 'Site', workspace: 'site',
                file: 'data/settings.json',
                fields: {
                    tavernCode: { kind: 'text', label: 'Market code', help: 'Tavern menus, shop wares, the order of rumours and the blessings are drawn from it, the same for every player. Change it to change them all.' },
                    startingPurse: { kind: 'number', label: 'Gaming purse (cp)', help: 'What every player starts with at the gaming tables (1 gp = 10 sp = 100 cp). Empty = 500 cp. The purse is kept in each player’s browser; changing this number gives everyone a fresh purse.' },
                    loanInterest: { kind: 'number', label: 'House loan interest (%)', help: 'A player who can’t cover the lowest blind borrows a starting purse from the house and owes it back with this interest; half of every win goes to the loan until it is repaid. Empty = 10. 0 = no loan: a free fresh purse instead.' },
                    scrollPassword: { kind: 'text', label: 'Privacy Scroll password', help: 'Said to the Privacy Scroll in the footer, it shows the door to the back room (every game and every reading). Capitals don’t matter. Empty = the scroll never opens. It hides the page, it does not protect it: the word can be read in the site’s files.' },
                    currentCampaign: { kind: 'ref', to: ['campaign'], label: 'Current campaign', help: 'What every campaign drop-down opens on (NPCs, Heroes, Factions, Pantheon, boards, scriptorium) and which Elder gods are sealed by default. In the dashboard: the ✓ of rumour lists and the campaign of new rumours and notices.' },
                },
            },
            /* The world's calendar (scripts/core/calendar.js): every in-world date of the site is
               written with it (sessions, the timeline). */
            calendar: {
                label: 'Calendar', icon: 'calendar_month', group: 'Site', workspace: 'site',
                file: 'data/calendar.json',
                page: 'timeline.html',
                sections: ['Era', 'Months', 'Week', 'Seasons', 'Moons', 'Now'],
                fields: {
                    era: { kind: 'text', label: 'Era (short)', width: 'quarter', section: 'Era', help: 'After the year: 1693 LF.' },
                    eraName: { kind: 'text', label: 'Era (in full)', section: 'Era', help: 'Leviathans’ Fall. Year 1 is its first year.' },
                    before: { kind: 'text', label: 'Before the first year', section: 'Era', help: 'The undated ages on the timeline. Empty = The Old Days.' },
                    months: {
                        kind: 'objects', label: 'Months', itemLabel: ['name', 'days'], section: 'Months', help: 'In order, from the first month of the year.',
                        fields: {
                            name: { kind: 'text', label: 'Name', required: true },
                            days: { kind: 'number', label: 'Days', required: true },
                        },
                    },
                    leap: {
                        kind: 'object', label: 'Leap day', section: 'Months', help: 'Every few years, one month has a day more.',
                        fields: {
                            month: { kind: 'text', label: 'Month', width: 'third', help: 'Gets the extra day (at its end).' },
                            every: { kind: 'number', label: 'Every … years', width: 'third' },
                            year: { kind: 'number', label: 'A leap year', width: 'third', help: 'Any year that has the leap day: the others are counted from it.' },
                        },
                    },
                    weekdays: { kind: 'list', label: 'Days of the week', lines: true, section: 'Week', help: 'One per line, in order. The week runs on across months and years.' },
                    anchor: { kind: 'worlddate', label: 'A date…', section: 'Week', help: 'Any date whose weekday you know: every other weekday is counted from it.' },
                    anchorWeekday: { kind: 'text', label: '…falls on', section: 'Week', width: 'third' },
                    seasons: {
                        kind: 'objects', label: 'Seasons', itemLabel: ['name', 'days'], section: 'Seasons',
                        help: 'In order, from the first day of the year. The last one takes what is left of the year (a day fewer in a common year).',
                        fields: {
                            name: { kind: 'text', label: 'Name', required: true },
                            days: { kind: 'number', label: 'Days', width: 'third' },
                            colour: { kind: 'text', color: true, label: 'Colour', width: 'third' },
                        },
                    },
                    moons: {
                        kind: 'objects', label: 'Moons', itemLabel: ['name', 'cycle'], section: 'Moons',
                        fields: {
                            name: { kind: 'text', label: 'Name', required: true },
                            cycle: { kind: 'number', label: 'Cycle (days)', width: 'third', help: 'From one full moon to the next.' },
                            colour: { kind: 'text', color: true, label: 'Colour', width: 'third' },
                            full: { kind: 'worlddate', label: 'A full moon', help: 'Any date it was full: every phase is counted from it.' },
                        },
                    },
                    now: { kind: 'worlddate', label: 'Today in the world', section: 'Now', help: 'The “year now” of the timeline. Empty = the date of the latest session.' },
                },
            },
            /* The "Upcoming Sessions" cards of the homepage (scripts/upcoming-sessions.js). */
            schedule: {
                label: 'Upcoming sessions', icon: 'event_upcoming', group: 'Site', workspace: 'site',
                file: 'data/schedule.json',
                page: 'index.html',
                sections: ['The Loom of Fate'],
                fields: {
                    length: { kind: 'number', label: 'Session length (hours)', help: 'For the “Add to calendar” events. Empty = 4.' },
                    sessions: {
                        kind: 'objects', label: 'Sessions', help: 'In the order of the homepage. A date that has passed is hidden on its own.',
                        itemLabel: ['campaign', 'title', 'number', 'date'],
                        fields: {
                            campaign: { kind: 'ref', to: ['campaign'], label: 'Campaign' },
                            number: { kind: 'number', label: 'Session number', help: 'Empty = not shown.' },
                            date: { kind: 'date', label: 'Date', help: 'Empty = “to be announced”.' },
                            time: { kind: 'time', label: 'Time' },
                            status: { kind: 'enum', enum: 'sessionStatus', label: 'Status', help: '— = confirmed.' },
                            title: { kind: 'text', label: 'Title', help: 'Instead of the campaign name (one-shot…).' },
                            where: { kind: 'text', label: 'Where', help: 'Optional extra line: “At Max’s”, “Online”…' },
                            link: { kind: 'text', label: 'Card link', help: 'Empty = the campaign in the scriptorium.' },
                            notice: { kind: 'text', label: 'Message on the card', help: 'Reason, new date…', width: 'full' },
                        },
                    },
                },
            },
            /* The bottom of the homepage (index.html, scripts/latest-updates.js): the “New in the archive”
               cards and the closing quote. */
            homepage: {
                label: 'Homepage', icon: 'newspaper', group: 'Site', workspace: 'site',
                file: 'data/homepage.json',
                page: 'index.html',
                sections: ['New in the archive', 'Closing quote'],
                fields: {
                    updates: {
                        kind: 'objects', label: 'New in the archive', section: 'New in the archive',
                        help: 'The cards at the bottom of the homepage, in this order (four fill a row on a computer; phones swipe through them). A card linked to something hidden from players is left out.',
                        itemLabel: ['title', 'record', 'link'],
                        fields: {
                            record: { kind: 'ref', to: ['poi', 'settlement', 'district', 'country', 'continent', 'npc', 'faction', 'creature', 'item', 'spell', 'tome', 'handout', 'plane', 'deity', 'hero', 'campaign', 'session', 'event', 'festival'], label: 'Links to', width: 'half', help: 'Its page, name and picture. Empty = a card of your own (title, picture and link below).' },
                            title: { kind: 'text', label: 'Title', width: 'half', help: 'Empty = the name of what it links to.' },
                            image: { kind: 'image', label: 'Picture', help: 'Upright, about 4:5. Empty = its own picture (portrait, image, map…).' },
                            link: { kind: 'text', label: 'Link', help: 'Instead of its page (another page of the site, a #tab…).' },
                            added: { kind: 'date', label: 'Added on', width: 'half', help: 'Under the title: “Added 3 days ago”, counted from today.' },
                            caption: { kind: 'text', label: 'Line under the title', width: 'half', help: 'Instead of the date: “Added 1 cycle ago”, “New in the Vault”…' },
                        },
                    },
                    allLabel: { kind: 'text', label: 'Link beside the heading', section: 'New in the archive', width: 'half', help: 'Empty = “All sessions”.' },
                    allLink: { kind: 'text', label: 'It leads to', section: 'New in the archive', width: 'half', help: 'Empty = scriptorium.html.' },
                    quote: { kind: 'text', label: 'Quote', long: true, section: 'Closing quote', help: 'The quote at the very bottom, without quotation marks. Empty = no quote.' },
                    quoteBy: { kind: 'text', label: 'Said by', section: 'Closing quote', help: 'Under it, after a dash.' },
                },
            },
            /* The potion maker (admin_tools/potion-maker.html; players get ?guild, without mechanics): what it needs besides its
               reagents. scripts/alchemy-engine.js reads it through Alchemy.dbFromStore(). */
            alchemy: {
                label: 'Alchemy', icon: 'science', group: 'Alchemy', workspace: 'tables',
                file: 'data/alchemy.json',
                page: 'admin_tools/potion-maker.html',
                sections: ['Properties', 'Forms', 'Oddities'],
                fields: {
                    tags: {
                        kind: 'objects', label: 'Properties (tags)', itemLabel: 'id',
                        help: 'One entry per property of the “potionTag” list. The glyph sits on the tag; the description is its hover text.',
                        fields: {
                            id: { kind: 'enum', enum: 'potionTag', label: 'Property', width: 'third' },
                            glyph: { kind: 'text', label: 'Glyph', width: 'quarter', help: 'One alchemical symbol.' },
                            description: { kind: 'text', label: 'Description', help: 'What players read when they hover the tag.' },
                        },
                    },
                    forms: {
                        kind: 'objects', label: 'How each form is used', itemLabel: 'form', section: 'Forms',
                        help: 'The “Use” line of a potion, in 5.5e wording. A form with no entry is drunk as a Bonus Action.',
                        fields: {
                            form: { kind: 'enum', enum: 'potionForm', label: 'Form', width: 'third' },
                            use: { kind: 'text', label: 'Use', long: true },
                        },
                    },
                    oddities: {
                        kind: 'list', label: 'Oddities', lines: true, section: 'Oddities',
                        help: 'One per line. Every potion gets one, picked by its seed: harmless flavour that players see, never a rule.',
                    },
                },
            },
            /* The pictures of the map pins: images/atlas_icons/<id>.svg. A pin names its picture in
               map.icon. The dashboard (Site › Map icons) adds, replaces and removes the pictures; this
               file lists them, with the Material Symbols icon of the places' cards (Atlas list pages). */
            mapIcons: {
                label: 'Map icons', icon: 'add_location_alt', group: 'Site', workspace: 'site',
                file: 'data/map-icons.json',
                fields: {
                    icons: {
                        kind: 'objects', label: 'Icons', itemLabel: ['label', 'id'],
                        fields: {
                            id: { kind: 'text', label: 'File name', required: true, help: 'images/atlas_icons/<file name>.svg, and what map.icon holds.' },
                            label: { kind: 'text', label: 'Name' },
                            cardIcon: { kind: 'text', icon: true, label: 'Card icon', help: 'Material Symbols name on the back of the places’ cards (Atlas list pages). Empty = location_on.' },
                        },
                    },
                },
            },
        },

        /* Value lists shared by several fields. */
        enums: {
            /* Folios (Sigil Maker): colours of the binding and of the illuminated initial.
               Same ids as BOOK_COLOURS in scripts/sigil-engine.js. */
            /* Folios: the voice of the generated text (scripts/sigil-engine.js FLAVOURS) */
            folioShape: [{ id: 'book', label: 'Open book' }, { id: 'scroll', label: 'Scroll' }, { id: 'long', label: 'Long scroll' }],
            loreFlavour: [{ id: 'historical', label: 'Grimoire (historical)' }, { id: 'fantasy', label: 'Arcane tome (fantasy)' }],
            bookColour: [
                { id: 'verdigris', label: 'Verdigris' }, { id: 'oxblood', label: 'Oxblood' }, { id: 'lapis', label: 'Lapis' },
                { id: 'sable', label: 'Sable' }, { id: 'tyrian', label: 'Tyrian purple' }, { id: 'indigo', label: 'Indigo' },
                { id: 'teal', label: 'Teal' }, { id: 'slate', label: 'Slate' }, { id: 'umber', label: 'Umber' },
                { id: 'vermilion', label: 'Vermilion' }, { id: 'saffron', label: 'Saffron' }, { id: 'vellum', label: 'Vellum' },
            ],
            relation: ['Ally', 'Ally (Friendly)', 'Neutral', 'Displeased', 'Hostile', 'Hostile (Threat)', 'Enemy', 'Killed', 'Unknown'],
            factionStatus: ['Allied', 'Neutral', 'Hostile', 'Unknown'],
            threatLevel: ['Low', 'Moderate', 'Severe', 'Omega'],
            /* Faction crests: drawn by scripts/crest.js, which holds one drawing per id */
            crestShape: [{ id: 'shield', label: 'Shield' }, { id: 'round', label: 'Round' }, { id: 'banner', label: 'Banner' }, { id: 'lozenge', label: 'Lozenge' }, { id: 'hexagon', label: 'Hexagon' }, { id: 'square', label: 'Square' }, { id: 'none', label: 'No outline' }],
            /* …and how a second colour divides them */
            crestPattern: [{ id: 'halves', label: 'Halves' }, { id: 'topBottom', label: 'Top and bottom' }, { id: 'diagonal', label: 'Diagonal' }, { id: 'diagonalLeft', label: 'Diagonal, left' }, { id: 'quarters', label: 'Quarters' }, { id: 'cross', label: 'Saltire' }, { id: 'chevron', label: 'Chevron' }, { id: 'stripes', label: 'Stripes' }, { id: 'bars', label: 'Bars' }, { id: 'diagonalStripes', label: 'Slanted stripes' }, { id: 'chequered', label: 'Chequered' }, { id: 'diamonds', label: 'Diamonds' }, { id: 'band', label: 'Band' }, { id: 'pillar', label: 'Pillar' }, { id: 'top', label: 'Top band' }, { id: 'bordered', label: 'Border' }],
            crestSymbol: ['tower', 'bridge', 'waves', 'book', 'crown', 'sword', 'scales', 'key', 'eye', 'flame', 'tree', 'star', 'moon', 'anchor', 'hammer', 'skull'].map(id => ({ id, label: id[0].toUpperCase() + id.slice(1) })),
            mapLayer: ['locations', 'cartographic', 'political', 'relic', 'events', 'hazards'],
            /* Library and campaigns */
            loreKind: ['lore', 'object', 'monster', 'person', 'place', 'faction'],
            tomeKind: ['Book', 'Scroll'],
            /* Book covers: drawn by scripts/book-covers.js, which holds one design or drawing per id */
            bookDesign: [
                { id: 'raven', label: 'Raven Press' }, { id: 'bands', label: 'Raven Classics' }, { id: 'runebridge', label: 'Runebridge' }, { id: 'athenaeum', label: 'Athenæum Press' }, { id: 'gilt', label: 'Gilt leather' },
                { id: 'novel', label: 'Penny novel' }, { id: 'pulp', label: 'Pulp novel' }, { id: 'chapbook', label: 'Chapbook' }, { id: 'grimoire', label: 'Grimoire' }, { id: 'cloth', label: 'Stamped cloth' }, { id: 'notebook', label: 'Marbled' },
                { id: 'plain', label: 'Plain series' }, { id: 'geometric', label: 'Geometric' }, { id: 'illuminated', label: 'Illuminated' }, { id: 'clasped', label: 'Clasped tome' }, { id: 'field', label: 'Field guide' },
                { id: 'brightend', label: 'Brightend Library' }, { id: 'botanical', label: 'Botanical' }, { id: 'cantoris', label: 'Cantoris Press' },
                /* The shapes of a scroll (scripts/scroll-shapes.js) */
                { id: 'sealed', label: 'Sealed roll' }, { id: 'open', label: 'Open scroll' }, { id: 'hand', label: 'Handscroll' }, { id: 'charter', label: 'Charter' }, { id: 'hanging', label: 'Hanging scroll' },
            ],
            bookEmblem: [
                { id: 'waves', label: 'Waves' }, { id: 'book', label: 'Book' }, { id: 'key', label: 'Key' }, { id: 'eye', label: 'Eye' }, { id: 'flame', label: 'Flame' }, { id: 'star', label: 'Star' }, { id: 'moon', label: 'Moon' },
                { id: 'anchor', label: 'Anchor' }, { id: 'tree', label: 'Tree' }, { id: 'sun', label: 'Sun' }, { id: 'raven', label: 'Raven' }, { id: 'potion', label: 'Potion' }, { id: 'hourglass', label: 'Hourglass' }, { id: 'quill', label: 'Quill' },
                { id: 'mushroom', label: 'Mushroom' }, { id: 'serpent', label: 'Serpent' }, { id: 'rose', label: 'Rose' }, { id: 'hand', label: 'Hand' }, { id: 'candle', label: 'Candle' }, { id: 'mountain', label: 'Mountain' }, { id: 'spiral', label: 'Spiral' },
                { id: 'web', label: 'Web' }, { id: 'dice', label: 'Dice' }, { id: 'tower', label: 'Tower' }, { id: 'bridge', label: 'Bridge' }, { id: 'crown', label: 'Crown' }, { id: 'sword', label: 'Sword' }, { id: 'scales', label: 'Scales' },
                { id: 'hammer', label: 'Hammer' }, { id: 'skull', label: 'Skull' }, { id: 'lizard', label: 'Lizard' },
            ],
            bookSymbols: [
                { id: 'latin', label: 'Roman capitals' }, { id: 'uncial', label: 'Uncial' }, { id: 'blackletter', label: 'Blackletter' }, { id: 'manuscript', label: 'Bookhand' }, { id: 'arcane', label: 'Arcane capitals' },
                { id: 'runic', label: 'Elder Futhark' }, { id: 'ogham', label: 'Ogham' }, { id: 'greek', label: 'Greek capitals' }, { id: 'glagolitic', label: 'Glagolitic' }, { id: 'gothic', label: 'Gothic' },
                { id: 'phoenician', label: 'Phoenician' }, { id: 'olditalic', label: 'Etruscan' }, { id: 'zodiac', label: 'Zodiac' }, { id: 'planets', label: 'Planets' }, { id: 'alchemy', label: 'Alchemy' },
                { id: 'elements', label: 'Elements' }, { id: 'aspects', label: 'Astral aspects' }, { id: 'hermetic', label: 'Hermetic signs' },
            ],   // the sets of scripts/sigil-engine.js
            circleSize: [{ id: 'text', label: 'In the text' }, { id: 'small', label: 'Small, the text beside it' }, { id: 'full', label: 'A page of its own' }],
            /* The inside of a book: drawn by scripts/book-pages.js and page-art.js, which hold one drawing per id */
            pagePaper: [{ id: 'parchment', label: 'Parchment' }, { id: 'cream', label: 'Cream' }, { id: 'white', label: 'White' }, { id: 'yellowed', label: 'Yellowed' }, { id: 'grey', label: 'Grey' }, { id: 'pulp', label: 'Pulp' }, { id: 'vellum', label: 'Dark vellum' }, { id: 'ruled', label: 'Ruled' }, { id: 'squared', label: 'Squared' }],
            pageWear: [{ id: 'none', label: 'As new' }, { id: 'worn', label: 'Worn' }, { id: 'battered', label: 'Battered' }, { id: 'water', label: 'Water-stained' }, { id: 'scorched', label: 'Scorched' }, { id: 'clawed', label: 'Clawed' }],
            pageFont: [{ id: 'book', label: 'Book' }, { id: 'scholar', label: 'Scholar' }, { id: 'print', label: 'Old print' }, { id: 'uncial', label: 'Uncial' }, { id: 'hand', label: 'Notebook hand' }, { id: 'letter', label: 'Letter hand' }, { id: 'type', label: 'Typewriter' }, { id: 'carved', label: 'Inscription' }],
            pageSize: [{ id: 'small', label: 'Small' }, { id: 'medium', label: 'Medium' }, { id: 'large', label: 'Large' }],
            pageColumns: [{ id: 'one', label: 'One' }, { id: 'two', label: 'Two' }],
            pageAlign: [{ id: 'left', label: 'Ragged' }, { id: 'justify', label: 'Justified' }],
            pageCaps: [{ id: 'none', label: 'None' }, { id: 'plain', label: 'Plain' }, { id: 'uncial', label: 'Uncial' }, { id: 'illuminated', label: 'Illuminated' }],
            pageBorder: [{ id: 'none', label: 'None' }, { id: 'corners', label: 'Corners' }, { id: 'rule', label: 'Thin rule' }, { id: 'double', label: 'Double' }, { id: 'ornate', label: 'Ornate' }],
            pageOrnament: [{ id: 'leaf', label: 'Leaf' }, { id: 'vine', label: 'Vine' }, { id: 'rule', label: 'Rule' }, { id: 'stars', label: 'Stars' }, { id: 'moons', label: 'Moons' }, { id: 'wave', label: 'Wave' }],
            titleStyle: [{ id: 'classic', label: 'Classic' }, { id: 'ornate', label: 'Ornate' }, { id: 'portico', label: 'Portico' }, { id: 'cartouche', label: 'Cartouche' }, { id: 'incunable', label: 'Incunable' }, { id: 'broadside', label: 'Broadside' }, { id: 'celestial', label: 'Celestial' }, { id: 'modern', label: 'Modern' }, { id: 'typescript', label: 'Typescript' }, { id: 'hand', label: 'By hand' }, { id: 'none', label: 'None' }],
            endPattern: [{ id: 'comb', label: 'Combed' }, { id: 'peacock', label: 'Peacock' }, { id: 'stone', label: 'Pebbled' }, { id: 'paste', label: 'Paste paper' }, { id: 'silk', label: 'Watered silk' }, { id: 'sprigs', label: 'Sprigs' }, { id: 'damask', label: 'Damask' }, { id: 'fans', label: 'Scales' }, { id: 'heavens', label: 'Night sky' }, { id: 'arcane', label: 'Seals' }, { id: 'plain', label: 'Plain' }],
            endpaper: [{ id: 'red', label: 'Red and blue' }, { id: 'wine', label: 'Wine' }, { id: 'rose', label: 'Old rose' }, { id: 'brown', label: 'Brown' }, { id: 'ivory', label: 'Ivory' }, { id: 'green', label: 'Green' }, { id: 'teal', label: 'Teal' }, { id: 'blue', label: 'Blue' }, { id: 'violet', label: 'Violet' }, { id: 'black', label: 'Black and gold' }],
            stampShape: [{ id: 'round', label: 'Round' }, { id: 'oval', label: 'Oval' }, { id: 'rect', label: 'Rectangular' }],
            stampPlace: [{ id: 'title', label: 'Title page' }, { id: 'first', label: 'First page of text' }, { id: 'last', label: 'Last page' }],
            imageSize: [{ id: 'small', label: 'Small' }, { id: 'medium', label: 'Medium' }, { id: 'wide', label: 'Full width' }, { id: 'page', label: 'Whole page' }],
            imageSpot: ['top', 'middle', 'bottom', 'passage'].flatMap(y => ['left', 'centre', 'right'].map(x => ({ id: `${y}-${x}`, label: `${y === 'passage' ? 'Beside its passage' : y[0].toUpperCase() + y.slice(1)}, ${x}` }))),
            bookFilter: [{ id: 'etched', label: 'Etched' }, { id: 'twotone', label: 'Two-tone' }, { id: 'none', label: 'Off' }],
            bookWear: [
                { id: 'worn', label: 'Worn' }, { id: 'battered', label: 'Battered' }, { id: 'water', label: 'Water-stained' }, { id: 'scorched', label: 'Scorched' }, { id: 'clawed', label: 'Clawed' },
            ],
            scrollFont: [
                { id: 'roman', label: 'Roman capitals' }, { id: 'decorated', label: 'Decorated capitals' }, { id: 'uncial', label: 'Uncial' }, { id: 'gothic', label: 'Gothic' }, { id: 'blackletter', label: 'Blackletter' }, { id: 'chancery', label: 'Chancery' },
                { id: 'quill', label: 'Quill' }, { id: 'cursive', label: 'Cursive' }, { id: 'print', label: 'Old print' }, { id: 'arcane', label: 'Arcane' }, { id: 'carved', label: 'Carved' }, { id: 'pirate', label: 'Broad pen' },
            ],
            scrollFade: [{ id: 'faded', label: 'Faded' }, { id: 'bleached', label: 'Sun-bleached' }, { id: 'darkened', label: 'Darkened' }],
            creatureThreat: ['Lethal', 'High', 'Moderate', 'Low', 'Harmless', 'Friendly'],
            /* Each school has its hue and symbols in styles/spell-card.css (.school--<name in lowercase>) */
            /* Hero sheets (hero.html): what a feature is and when it is used */
            featureKind: [{ id: 'class', label: 'Class feature' }, { id: 'species', label: 'Species trait' }, { id: 'feat', label: 'Feat' }, { id: 'background', label: 'Background' }, { id: 'other', label: 'Other' }],
            featureActivation: [{ id: 'action', label: 'Action' }, { id: 'bonus', label: 'Bonus action' }, { id: 'reaction', label: 'Reaction' }, { id: 'longer', label: 'Longer (1 minute or more)' }, { id: 'passive', label: 'Passive (always on)' }],
            spellAbility: [{ id: 'int', label: 'Intelligence' }, { id: 'wis', label: 'Wisdom' }, { id: 'cha', label: 'Charisma' }],
            spellSchool: ['Abjuration', 'Conjuration', 'Divination', 'Enchantment', 'Evocation', 'Illusion', 'Necromancy', 'Transmutation', 'Blood', 'Chaos', 'Void'],
            questStatus: [{ id: 'Primary', label: 'Main quest' }, { id: 'Secondary', label: 'Side quest' }],
            /* How a quest or a lead ended (empty = still open) */
            questState: ['Done', 'Failed', 'Dropped'],
            /* Festivals of the calendar (the Book of Days' Calendar tab) */
            festivalKind: [
                { id: 'festival', label: 'Festival' },
                { id: 'holy', label: 'Holy day' },
                { id: 'market', label: 'Market or fair' },
                { id: 'remembrance', label: 'Day of remembrance' },
            ],
            /* How an event looks on the timeline (timeline.html) */
            /* Where a plane sits on the orrery (planes.html, scripts/planes-scripts.js) */
            planeKind: [
                { id: 'centre', label: 'At the centre (the first two share the disc, cut in two)' },
                { id: 'overlay', label: 'Laid over a plane of the centre (a moon on its rim)' },
                { id: 'ring', label: 'A ring around the centre (a band with its name)' },
                { id: 'beneath', label: 'Beneath the centre (a dark ring between the moons and the rings)' },
                { id: 'circle', label: 'On a circle (a medallion that orbits)' },
                { id: 'satellite', label: 'A satellite (a small moon orbiting a plane on a circle)' },
                { id: 'beyond', label: 'Beyond the circles (a band around the whole orrery)' },
                { id: 'between', label: 'Between the planes (the field between the circles)' },
                { id: 'demiplane', label: 'Demiplane (a card under the orrery)' },
            ],
            eventKind: [
                { id: 'event', label: 'Event' },
                { id: 'major', label: 'Major event (a wide panel across the line)' },
                { id: 'age', label: 'Start of an age (a seal on the line)' },
            ],
            /* Faction evidence cards (factions-script.js) and their tags (.tag--<tone> in pages/factions.css) */
            intelKind: [
                { id: 'note', label: 'Sealed note' },
                { id: 'map', label: 'Map' },
                { id: 'target', label: 'Target profile' },
            ],
            tagTone: ['gold', 'blue', 'green', 'red', 'ally', 'hostile', 'killed'],
            /* Homepage session cards; no status = confirmed */
            sessionStatus: [
                { id: 'tentative', label: 'Not confirmed yet (purple, TBD)' },
                { id: 'postponed', label: 'Postponed (amber, date struck through)' },
                { id: 'cancelled', label: 'Cancelled (red, dimmed)' },
            ],
            /* The Pantheon's sections, in page order (scripts/deity-card.js draws one frame per tier) */
            deityTier: [
                { id: 'creator', label: 'The Creators' },
                { id: 'great', label: 'The Great Pantheon' },
                { id: 'minor', label: 'Minor Gods' },
                { id: 'primordial', label: 'Primordials' },
                { id: 'elder', label: 'Elder Gods' },
            ],
            itemRarity: ['Common', 'Uncommon', 'Rare', 'Very rare', 'Legendary', 'Artifact', 'Varies', 'Unknown'],
            sentiment: [
                { id: 'like', label: 'Positive' },
                { id: 'neutral', label: 'Neutral / business' },
                { id: 'dislike', label: 'Hostile / negative' },
            ],
            menuCategory: [
                { id: 'drinks', label: 'Drinks' },
                { id: 'meals', label: 'Hearty Fare' },
                { id: 'bites', label: 'Small Plates & Sweets' },
            ],
            /* 5e lifestyle tiers. Pool items and services cost basePrice x mult. */
            tavernTier: [
                { id: 'squalid', label: 'Squalid', mult: 0.5 },
                { id: 'poor', label: 'Poor', mult: 0.75 },
                { id: 'modest', label: 'Modest', mult: 1 },
                { id: 'comfortable', label: 'Comfortable', mult: 1.5 },
                { id: 'wealthy', label: 'Wealthy', mult: 2.5 },
                { id: 'aristocratic', label: 'Aristocratic', mult: 4 },
            ],
            /* What a tavern's menu is written on (poi.tavern.card): one rendered picture each (images/menus/), the
               tavern tiers that get it when nothing is picked, and its usual colours, lettering and words. */
            menuMaterial: [
                { id: 'slate', label: 'Slate', tiers: ['squalid', 'poor'], sheet: '#3a4045', frame: '#7a5230', trim: '#77736e', ink: '#ece8dc', accent: '#f0c766', lettering: 'chalk', title: 'Today', line: 'If there’s any left' },
                { id: 'parchment', label: 'Nailed parchment', tiers: ['modest'], sheet: '#d3bb89', frame: '#6b4226', trim: '#8a8580', ink: '#2e2013', accent: '#8a2a1c', lettering: 'press', title: 'Bill of fare', line: 'What the kitchen has today' },
                { id: 'wood', label: 'Carved board', tiers: ['comfortable'], sheet: '#6b4425', frame: '#8a5730', trim: '#c9a25a', ink: '#f6e6c4', accent: '#f0c063', lettering: 'sign', title: 'Our table', line: 'Served until the fire is out' },
                { id: 'book', label: 'Leather-bound menu', tiers: [], sheet: '#d9cba8', frame: '#5a1f1c', trim: '#dba74c', ink: '#2b1d12', accent: '#7a1f1a', lettering: 'quill', title: 'Bill of fare', line: 'With the compliments of the house' },
                { id: 'gilt', label: 'Gilt card', tiers: ['wealthy', 'aristocratic'], sheet: '#1d3b32', frame: '#5a2c1c', trim: '#f0c058', ink: '#f3ead2', accent: '#efc56c', lettering: 'court', title: 'Bill of Fare', line: 'From noon until the last candle' },
            ],
            /* The fonts of the menus: .mc-font--<id> in styles/menu-card.css */
            menuLettering: [
                { id: 'chalk', label: 'Chalk hand' },
                { id: 'press', label: 'Old press' },
                { id: 'sign', label: 'Sign painter' },
                { id: 'black', label: 'Blackletter' },
                { id: 'quill', label: 'Quill' },
                { id: 'court', label: 'Court' },
            ],
            /* What a round of drinks is served in (poi.tavern.drink): images/menus/round-<id>.webp, and the tiers that pour it */
            roundDrink: [
                { id: 'mug', label: 'Wooden mug', tiers: ['squalid', 'poor'] },
                { id: 'ale', label: 'Pewter tankard', tiers: ['modest', 'comfortable'] },
                { id: 'goblet', label: 'Wine goblet', tiers: ['wealthy', 'aristocratic'] },
                { id: 'whisky', label: 'Glass of whisky', tiers: [] },
            ],
            placeHeader: [
                { id: 'wide', label: 'Wide picture' },
                { id: 'beside', label: 'Picture beside the name' },
            ],
            /* The games of a gaming table (poi.gaming.games: a tavern's or a gambling den's).
               Each id is a game in scripts/games/ (register one there to add a game). */
            tavernGame: [
                { id: 'liars-dice', label: 'Liar’s Dice' },
                { id: 'knucklebones', label: 'Knucklebones' },
                { id: 'crown-and-dagger', label: 'Crown and dagger' },
                { id: 'smugglers-run', label: 'Smuggler’s Run' }
            ],
            /* The stakes a player can sit down at (gaming table). `blind` is what each seat puts in the
               pot per hand, in cp, at a Modest table: the table's tier (poi.gaming.tier, else the tavern's) scales it.
               A table can drop the lowest ones (minStake) and lock the highest (highTableWins). */
            gameStakes: [
                { id: 'low', label: 'Low stakes', blind: 5 },
                { id: 'standard', label: 'Standard stakes', blind: 10 },
                { id: 'high', label: 'High stakes', blind: 50 }
            ],
            /* How rich a gaming table looks (poi.gaming.wealth): one rendered table each (images/games/), its
               usual colours and dice, and the tavern tiers that get it when nothing is picked. */
            tableWealth: [
                { id: 'worn', label: 'Worn', tiers: ['squalid', 'poor'], cloth: '#5b4a33', wood: '#77604b', metal: '#8f8d89', dice: 'whittled' },
                { id: 'modest', label: 'Well kept', tiers: ['modest', 'comfortable'], cloth: '#1f5142', wood: '#8a5228', metal: '#dba74c', dice: 'bone' },
                { id: 'rich', label: 'Lavish', tiers: ['wealthy', 'aristocratic'], cloth: '#5a1420', wood: '#5a2c1c', metal: '#f0c058', dice: 'jewelled' },
            ],
            /* The dice of a gaming table (poi.gaming.dice): one rendered set each (images/games/dice-<id>.webp).
               `tables`: the only looks of table that can have it (none = all). `mix`: the sets it draws from, where the table can have them. */
            diceSet: [
                { id: 'whittled', label: 'Whittled stick', tables: ['worn'], body: '#b58f62', dots: '#1a0f08' },
                { id: 'bone', label: 'Bone', body: '#dcc9a3', dots: '#1a100a' },
                { id: 'walnut', label: 'Walnut and ivory', body: '#5a2a14', dots: '#d8ccb0' },
                { id: 'stone', label: 'River stone', body: '#55665f', dots: '#dcd8cc' },
                { id: 'brass', label: 'Cast brass', body: '#b08f4f', dots: '#0f0a06' },
                { id: 'amber', label: 'Amber', body: '#c4620f', dots: '#f0e4cf' },
                { id: 'jewelled', label: 'Lapis and pearls in gold', tables: ['rich'], body: '#1a3c8c', dots: '#e9e0d6' },
                { id: 'mixed', label: 'Mixed: odd dice from several sets', mix: ['bone', 'walnut', 'stone', 'brass', 'amber', 'whittled', 'jewelled'] },
            ],
            /* Shops (poi.shop). Goods are sorted in these shelves, in this order. */
            shopCategory: [
                { id: 'gear', label: 'Adventuring Gear' },
                { id: 'provisions', label: 'Provisions' },
                { id: 'bread', label: 'Breads' },
                { id: 'pastries', label: 'Pastries & Cakes' },
                { id: 'sweets', label: 'Sweets & Confections' },
                { id: 'produce', label: 'Fruit & Vegetables' },
                { id: 'meat', label: 'Meat & Charcuterie' },
                { id: 'fish', label: 'Fish & Seafood' },
                { id: 'dairy', label: 'Cheese, Eggs & Dairy' },
                { id: 'pantry', label: 'Spices, Teas & Pantry' },
                { id: 'drink', label: 'Wine, Ale & Spirits' },
                { id: 'clothing', label: 'Clothing & Packs' },
                { id: 'fabrics', label: 'Cloth & Haberdashery' },
                { id: 'footwear', label: 'Boots & Leatherwork' },
                { id: 'jewellery', label: 'Jewellery & Trinkets' },
                { id: 'perfumes', label: 'Perfumes & Toiletries' },
                { id: 'tools', label: 'Tools & Kits' },
                { id: 'weapons', label: 'Weapons' },
                { id: 'ammunition', label: 'Ammunition' },
                { id: 'armour', label: 'Armour & Shields' },
                { id: 'remedies', label: 'Remedies & Potions' },
                { id: 'alchemy', label: 'Alchemical Goods' },
                { id: 'arcane', label: 'Arcane Supplies' },
                { id: 'books', label: 'Books, Maps & Paper' },
                { id: 'household', label: 'Pottery & Household' },
                { id: 'candles', label: 'Candles & Lamps' },
                { id: 'flowers', label: 'Flowers, Plants & Seeds' },
                { id: 'toys', label: 'Toys & Games' },
                { id: 'instruments', label: 'Musical Instruments' },
                { id: 'tobacco', label: 'Pipeweed & Snuff' },
                { id: 'pets', label: 'Pets & Small Beasts' },
                { id: 'curios', label: 'Curios & Antiques' },
                { id: 'funerary', label: 'Funerary Goods' },
                { id: 'mounts', label: 'Mounts & Tack' },
                { id: 'services', label: 'Trades & Services' },
            ],
            /* What a kind of shop sells: its shelves (shopCategory) and the pool tags it leaves
               out (exclude). A shop's own excludeTags are added; a tag in its includeTags is
               let back in. shelfTags narrows one shelf to goods with one of the tags: the
               services shelf of a barber shows only goods tagged barber. */
            shopKind: [
                { id: 'general', label: 'General Store', categories: ['gear', 'provisions', 'clothing', 'tools', 'ammunition', 'household', 'candles'], exclude: ['illicit'] },
                { id: 'market', label: 'Market Stall', categories: ['produce', 'bread', 'meat', 'fish', 'sweets', 'flowers'], exclude: ['illicit'] },
                /* food */
                { id: 'bakery', label: 'Bakery', categories: ['bread', 'pastries'], exclude: ['illicit'] },
                { id: 'patisserie', label: 'Pastry Shop', categories: ['pastries', 'sweets'], exclude: ['illicit'] },
                { id: 'confectioner', label: 'Sweet Shop', categories: ['sweets'], exclude: ['illicit'] },
                { id: 'grocer', label: 'Grocer', categories: ['produce', 'dairy', 'pantry', 'provisions'], exclude: ['illicit'] },
                { id: 'butcher', label: 'Butcher', categories: ['meat'], exclude: ['illicit'] },
                { id: 'fishmonger', label: 'Fishmonger', categories: ['fish'], exclude: ['illicit'] },
                { id: 'cheesemonger', label: 'Cheesemonger', categories: ['dairy', 'drink'], exclude: ['illicit'] },
                { id: 'spicer', label: 'Spice & Tea Merchant', categories: ['pantry'], exclude: ['illicit'] },
                { id: 'vintner', label: 'Wine & Spirits Merchant', categories: ['drink'], exclude: ['illicit'] },
                /* clothes and finery */
                { id: 'outfitter', label: 'Tailor & Outfitter', categories: ['clothing', 'fabrics', 'services'], shelfTags: { services: ['tailor'] }, exclude: ['illicit'] },
                { id: 'draper', label: 'Draper & Haberdasher', categories: ['fabrics'], exclude: ['illicit'] },
                { id: 'cobbler', label: 'Cobbler & Leatherworker', categories: ['footwear', 'services'], shelfTags: { services: ['cobbler'] }, exclude: ['illicit'] },
                { id: 'jeweller', label: 'Jeweller', categories: ['jewellery', 'services'], shelfTags: { services: ['jeweller'] }, exclude: ['illicit'] },
                { id: 'perfumer', label: 'Perfumer', categories: ['perfumes'], exclude: ['illicit'] },
                { id: 'barber', label: 'Barber-Surgeon', categories: ['services', 'perfumes'], shelfTags: { services: ['barber'] }, exclude: ['illicit'] },
                /* arms and gear */
                { id: 'smith', label: 'Smithy & Armoury', categories: ['weapons', 'ammunition', 'armour', 'tools', 'services'], shelfTags: { services: ['smith'] }, exclude: ['illicit'] },
                { id: 'bowyer', label: 'Bowyer & Fletcher', categories: ['weapons', 'ammunition'], shelfTags: { weapons: ['bow'] }, exclude: ['illicit'] },
                { id: 'stable', label: 'Stable & Saddler', categories: ['mounts', 'provisions', 'services'], shelfTags: { services: ['stable'] }, exclude: ['illicit'] },
                /* craft and home */
                { id: 'potter', label: 'Potter & Housewares', categories: ['household'], exclude: ['illicit'] },
                { id: 'chandler', label: 'Chandler', categories: ['candles', 'gear'], exclude: ['illicit'] },
                { id: 'florist', label: 'Florist & Seedsman', categories: ['flowers'], exclude: ['illicit'] },
                { id: 'toymaker', label: 'Toymaker', categories: ['toys'], exclude: ['illicit'] },
                { id: 'luthier', label: 'Instrument Maker', categories: ['instruments', 'services'], shelfTags: { services: ['luthier'] }, exclude: ['illicit'] },
                { id: 'tobacconist', label: 'Tobacconist', categories: ['tobacco'], exclude: ['illicit'] },
                { id: 'menagerie', label: 'Pet Shop & Menagerie', categories: ['pets'], exclude: ['illicit'] },
                /* learning and magic */
                { id: 'alchemist', label: 'Alchemist & Apothecary', categories: ['remedies', 'alchemy'], exclude: ['illicit'] },
                { id: 'arcane', label: 'Arcane Emporium', categories: ['arcane', 'books', 'remedies'], exclude: ['illicit'] },
                { id: 'scribe', label: 'Scribe & Bookseller', categories: ['books', 'arcane', 'services'], shelfTags: { services: ['scribe'] }, exclude: ['illicit'] },
                { id: 'curios', label: 'Curiosity Shop & Antiques', categories: ['curios', 'jewellery', 'books'], exclude: ['illicit'] },
                /* the rest */
                { id: 'undertaker', label: 'Undertaker', categories: ['funerary', 'services'], shelfTags: { services: ['undertaker'] }, exclude: ['illicit'] },
                { id: 'fence', label: 'Fence', categories: ['gear', 'tools', 'weapons', 'alchemy', 'jewellery', 'curios'] },
            ],
            /* Temples (poi.temple): kinds of service, in this order */
            templeCategory: [
                { id: 'healing', label: 'Healing' },
                { id: 'restoration', label: 'Restoration' },
                { id: 'divination', label: 'Divination' },
                { id: 'rites', label: 'Rites & Ceremonies' },
                { id: 'offerings', label: 'Offerings' },
            ],
            /* The altar of a temple (poi.temple.altar, painted by scripts/altar.js). A ready-made altar holds every usual
               choice and colour, and the wealth of the temples that get it when nothing is picked. `none` is a choice
               of its own; the other ids are rendered parts (images/altars/). */
            altarStyle: [
                { id: 'wayside', label: 'Wayside shrine', tiers: ['squalid', 'poor'], growth: '#5a7a34', shape: 'boulder', state: 'worn', material: 'granite', stone: '#8f8b80', vein: '#5c6148', floor: 'grass', floorColour: '#5f7f38', floorColour2: '#e8dfa8', sign: 'carved', ring: 'none', signColour: '#4a4238', metal: '#8f8d89', cloth: 'linen', clothColour: '#a89a80', trim: '#8a7a5c', bowl: 'pot', bowlColour: '#8a5a3c', flame: '#ff8a32', candles: 'lamps', wax: '#e0cfa0', prices: 'tablet', pricesColour: '#bdb4a0', objects: ['antlers'], objectsColour: '#8a8a84', traces: 'ash', light: 'day', around: 'meadow' },
                { id: 'chapel', label: 'Village chapel', tiers: ['modest', 'comfortable'], growth: '#5a7a34', shape: 'block', state: 'intact', material: 'sandstone', stone: '#d8be93', vein: '#a5845a', floor: 'flagstones', floorColour: '#8f8778', floorColour2: '#6a6256', sign: 'carved', ring: 'rings', signColour: '#8a6a3c', metal: '#c9983f', cloth: 'velvet', clothColour: '#3c5470', trim: '#d9b45c', bowl: 'basin', bowlColour: '#a89a84', flame: '#ff8a32', candles: 'pillars', wax: '#eddcb4', prices: 'book', pricesColour: '#5a2a18', objects: ['vase'], objectsColour: '#b0453a', traces: 'none', light: 'candles' },
                { id: 'cathedral', label: 'Cathedral', tiers: ['wealthy', 'aristocratic'], growth: '#5a7a34', shape: 'block', state: 'intact', material: 'marble', stone: '#e4d8c2', vein: '#a58d68', floor: 'checker', floorColour: '#5d4a3a', floorColour2: '#1d1714', sign: 'inlaid', ring: 'rays', signColour: '#e8b04a', metal: '#e8b04a', cloth: 'brocade', clothColour: '#8c2010', trim: '#e8b04a', bowl: 'brazier', bowlColour: '#3a2a1c', flame: '#ff8030', candles: 'sticks', wax: '#f0e2c0', prices: 'book', pricesColour: '#4a1c14', objects: ['bell'], objectsColour: '#7a2a3a', traces: 'none', light: 'candles' },
                { id: 'crypt', label: 'Crypt', tiers: [], growth: '#5a7a34', shape: 'tomb', state: 'intact', material: 'slate', stone: '#7c7c80', vein: '#55555a', floor: 'flagstones', floorColour: '#777880', floorColour2: '#33343a', sign: 'inlaid', ring: 'rings', signColour: '#9c988c', metal: '#9a958a', cloth: 'velvet', clothColour: '#2a1626', trim: '#a8a08c', bowl: 'basket', bowlColour: '#2a2624', flame: '#5fd08a', candles: 'skulls', wax: '#d9cfae', prices: 'scroll', pricesColour: '#3a1c1c', objects: ['skull', 'dagger'], objectsColour: '#3a2a44', traces: 'wax', light: 'shaft', around: 'candles' },
                { id: 'grove', label: 'Sacred grove', tiers: [], growth: '#52702e', shape: 'stump', state: 'overgrown', material: 'wood', stone: '#866546', vein: '#3a2616', floor: 'leaves', floorColour: '#7a4f2a', floorColour2: '#4a3018', sign: 'carved', ring: 'vine', signColour: '#5a3a1c', metal: '#a88a4c', cloth: 'none', clothColour: '#6a7a44', trim: '#d8c890', bowl: 'pot', bowlColour: '#6a4a34', flame: '#ff9a3c', candles: 'pillars', wax: '#e8dcae', prices: 'board', pricesColour: '#c0935c', objects: ['antlers', 'feathers'], objectsColour: '#8a6a9a', traces: 'leaves', light: 'leaves', around: 'ferns' },
                { id: 'sea', label: 'Shrine of the sea', tiers: [], growth: '#3f7a66', shape: 'oval', state: 'worn', material: 'granite', stone: '#b9c4c2', vein: '#5f7478', floor: 'water', floorColour: '#2f6f78', floorColour2: '#6fa3a6', sign: 'inlaid', ring: 'rings', signColour: '#d8e4dc', metal: '#8fb0a0', cloth: 'linen', clothColour: '#3f6f84', trim: '#e4ecdc', bowl: 'chalice', bowlColour: '#6a8a84', flame: '#62c8e8', candles: 'lanterns', wax: '#e8ecdc', prices: 'scroll', pricesColour: '#2a4a54', objects: ['shells', 'vase'], objectsColour: '#3a7a8c', traces: 'salt', light: 'moon' },
                { id: 'ruin', label: 'Overgrown ruin', tiers: [], growth: '#55792f', shape: 'pillars', state: 'overgrown', material: 'marble', stone: '#cfc8b4', vein: '#8a8268', floor: 'mosaic', floorColour: '#b8a888', floorColour2: '#5a4a6a', sign: 'inlaid', ring: 'knot', signColour: '#a8883c', metal: '#8a9a6c', cloth: 'none', clothColour: '#6a5a3c', trim: '#c8b88c', bowl: 'basin', bowlColour: '#a8a08c', flame: '#ff9440', candles: 'lamps', wax: '#e4d8b4', prices: 'tablet', pricesColour: '#b3a88f', objects: ['vase'], objectsColour: '#a85a3c', traces: 'leaves', light: 'dusk' },
                { id: 'black', label: 'Black altar', tiers: [], growth: '#5a7a34', shape: 'block', state: 'broken', material: 'obsidian', stone: '#383642', vein: '#5e1a14', floor: 'rock', floorColour: '#57525a', floorColour2: '#201c22', sign: 'inlaid', ring: 'moons', signColour: '#b02a1c', metal: '#8a5a4a', cloth: 'hide', clothColour: '#4a251c', trim: '#2a1a14', bowl: 'basket', bowlColour: '#1c1818', flame: '#ff3a1c', candles: 'skulls', wax: '#2a2220', prices: 'none', pricesColour: '#2a1414', objects: ['dagger', 'skull', 'chalice'], objectsColour: '#7a1414', traces: 'blood', light: 'embers', cracks: 'fire', around: 'spikes' },
                { id: 'frozen', label: 'Frozen shrine', tiers: [], growth: '#5a7a34', shape: 'octagon', state: 'broken', material: 'marble', stone: '#dbe6ee', vein: '#7f9db4', floor: 'snow', floorColour: '#dfe8f0', floorColour2: '#a8c0d4', sign: 'inlaid', ring: 'rays', signColour: '#8fb4cc', metal: '#b8c8d4', cloth: 'hide', clothColour: '#d8d0c4', trim: '#8a8074', bowl: 'brazier', bowlColour: '#4a5664', flame: '#7fc4ff', candles: 'lanterns', wax: '#eef2f4', prices: 'scroll', pricesColour: '#3a4a5c', objects: ['crystals', 'antlers'], objectsColour: '#8fc0e0', traces: 'none', light: 'moon' },
            ],
            altarShape: [
                { id: 'block', label: 'Block on a step' },
                { id: 'pillars', label: 'Slab on pillars' },
                { id: 'octagon', label: 'Octagon' },
                { id: 'oval', label: 'Oval' },
                { id: 'boulder', label: 'Boulder' },
                { id: 'stump', label: 'Tree stump' },
                { id: 'tomb', label: 'Carved tomb' },
            ],
            altarState: [
                { id: 'intact', label: 'Intact' },
                { id: 'worn', label: 'Worn by use' },
                { id: 'broken', label: 'Cracked and broken' },
                { id: 'overgrown', label: 'Overgrown' },
            ],
            altarMaterial: [
                { id: 'marble', label: 'Veined marble' },
                { id: 'granite', label: 'Granite' },
                { id: 'sandstone', label: 'Sandstone' },
                { id: 'slate', label: 'Slate' },
                { id: 'wood', label: 'Wood' },
                { id: 'obsidian', label: 'Obsidian' },
            ],
            altarCracks: [
                { id: 'none', label: 'Left bare' },
                { id: 'gold', label: 'Filled with metal' },
                { id: 'fire', label: 'Fire inside' },
            ],
            altarFloor: [
                { id: 'checker', label: 'Checkered tiles' },
                { id: 'flagstones', label: 'Flagstones' },
                { id: 'boards', label: 'Floorboards' },
                { id: 'mosaic', label: 'Mosaic' },
                { id: 'brick', label: 'Bricks' },
                { id: 'rock', label: 'Bare rock' },
                { id: 'sand', label: 'Sand' },
                { id: 'water', label: 'Shallow water' },
                { id: 'snow', label: 'Snow' },
                { id: 'grass', label: 'Grass' },
                { id: 'leaves', label: 'Dead leaves' },
            ],
            altarSign: [
                { id: 'inlaid', label: 'Inlaid' },
                { id: 'carved', label: 'Carved' },
                { id: 'painted', label: 'Painted' },
                { id: 'none', label: 'No symbol' },
            ],
            altarRing: [
                { id: 'rays', label: 'Rays' },
                { id: 'rings', label: 'Plain rings' },
                { id: 'knot', label: 'Knotwork' },
                { id: 'moons', label: 'Phases of the moon' },
                { id: 'vine', label: 'Vine' },
                { id: 'none', label: 'No ring' },
            ],
            altarCloth: [
                { id: 'brocade', label: 'Brocade' },
                { id: 'velvet', label: 'Velvet' },
                { id: 'linen', label: 'Linen' },
                { id: 'hide', label: 'Hide' },
                { id: 'none', label: 'No cloth' },
            ],
            altarBowl: [
                { id: 'brazier', label: 'Brazier' },
                { id: 'basin', label: 'Stone basin' },
                { id: 'basket', label: 'Iron basket' },
                { id: 'chalice', label: 'Great chalice' },
                { id: 'pot', label: 'Clay pot' },
            ],
            altarCandles: [
                { id: 'sticks', label: 'Candlesticks' },
                { id: 'pillars', label: 'Thick candles' },
                { id: 'lamps', label: 'Oil lamps' },
                { id: 'lanterns', label: 'Lanterns' },
                { id: 'skulls', label: 'Candles on skulls' },
                { id: 'none', label: 'None' },
            ],
            altarPrices: [
                { id: 'book', label: 'Open book' },
                { id: 'scroll', label: 'Scroll' },
                { id: 'tablet', label: 'Stone plaque' },
                { id: 'board', label: 'Wooden board' },
                { id: 'none', label: 'Not on the altar' },
            ],
            altarObject: [
                { id: 'skull', label: 'Skull' },
                { id: 'vase', label: 'Vase of flowers' },
                { id: 'bell', label: 'Bell' },
                { id: 'crystals', label: 'Crystals' },
                { id: 'shells', label: 'Shells' },
                { id: 'antlers', label: 'Antlers' },
                { id: 'chalice', label: 'Chalice' },
                { id: 'feathers', label: 'Feathers' },
                { id: 'scales', label: 'Scales' },
                { id: 'dagger', label: 'Dagger' },
                { id: 'none', label: 'Nothing' },
            ],
            altarTraces: [
                { id: 'none', label: 'Swept clean' },
                { id: 'petals', label: 'Petals' },
                { id: 'ash', label: 'Ash' },
                { id: 'wax', label: 'Spilt wax' },
                { id: 'blood', label: 'Blood' },
                { id: 'leaves', label: 'Dead leaves' },
                { id: 'salt', label: 'Ring of salt' },
            ],
            altarAround: [
                { id: 'none', label: 'Nothing' },
                { id: 'candles', label: 'Candles on the ground' },
                { id: 'meadow', label: 'Tall grass and flowers' },
                { id: 'ferns', label: 'Ferns and mushrooms' },
                { id: 'bones', label: 'Bones' },
                { id: 'spikes', label: 'Iron stakes and chains' },
            ],
            altarLight: [
                { id: 'candles', label: 'Candlelight' },
                { id: 'day', label: 'Daylight' },
                { id: 'dusk', label: 'Sunset' },
                { id: 'moon', label: 'Moonlight' },
                { id: 'gloom', label: 'Gloom' },
                { id: 'shaft', label: 'A cold shaft of light' },
                { id: 'leaves', label: 'Sun through leaves' },
                { id: 'embers', label: 'Red glow' },
                { id: 'window', label: 'Stained glass: the god’s picture as coloured light' },
            ],
            /* What an offering looks like on the altar, and what is done with it */
            offeringPiece: [
                { id: 'candle', label: 'Candle', verb: 'Light it' },
                { id: 'incense', label: 'Dish of incense', verb: 'Lay it on the fire' },
                { id: 'medal', label: 'Wooden amulet', verb: 'Hold it in the smoke' },
                { id: 'silver', label: 'Silver amulet', verb: 'Hold it in the smoke' },
                { id: 'flask', label: 'Flask', verb: 'Pour it over the stone' },
                { id: 'coins', label: 'Coins', verb: 'Leave them' },
                { id: 'flowers', label: 'Flowers', verb: 'Lay them on the fire' },
                { id: 'wheat', label: 'Sheaf of wheat', verb: 'Lay it on the fire' },
                { id: 'bread', label: 'Bread', verb: 'Lay it on the fire' },
                { id: 'letter', label: 'Written prayer', verb: 'Burn it' },
            ],
            /* Institutions (poi.institution): large places with maps of their own, key
               locations (POIs whose parent is the institution) and people in groups.
               label = the page's eyebrow; map / places / people = the headings of the
               Map, Locations and People tabs; cta = the button in a map pop-up.
               Each kind has its own card colours in styles/poi-style.css
               (.poi-ledger--inst-<id>); a new kind without them takes the generic look. */
            institutionKind: [
                { id: 'university', label: 'University', map: 'Plan of the Grounds', places: 'Halls & Colleges', people: 'Masters & Scholars', cta: 'Visit the university' },
                { id: 'library', label: 'Library', map: 'Plan of the Stacks', places: 'Wings & Reading Rooms', people: 'Keepers & Scholars', cta: 'Visit the library' },
                { id: 'institution', label: 'Institution', map: 'Plan of the Grounds', places: 'Places Within', people: 'Who’s Who', cta: 'Visit the place' },
            ],
            /* Page looks (record.look; styles/looks.css). One set of themes per type:
               each id is a .look--poi-<id> / .look--creature-<id> rule in styles/looks.css. */
            poiTheme: [
                { id: 'hearth', label: 'Hearth & Timber (amber, oak)' },
                { id: 'sanctum', label: 'Sanctum (pale gold, marble)' },
                { id: 'haunted', label: 'Haunted (cold teal, fog)' },
                { id: 'arcane', label: 'Arcane (violet, stars)' },
                { id: 'sylvan', label: 'Sylvan (moss green)' },
                { id: 'frost', label: 'Frostbound (ice blue)' },
                { id: 'infernal', label: 'Infernal (embers, iron)' },
                { id: 'den', label: 'Shadowed Den (tarnished brass)' },
                { id: 'ruins', label: 'Ruins (weathered stone, lichen)' },
            ],
            /* One theme per plane, mostly: colours and fonts in styles/looks.css
               (.look--plane-<id>), its decoration in scripts/plane-themes.js */
            planeTheme: [
                { id: 'ydalheim', label: 'Verdant Wilds (canopy, light, shards of wild magic)' },
                { id: 'void', label: 'The Abyss (black, everything falling into the medallion)' },
                { id: 'dreamlands', label: 'The Descent (a moonlit dream souring into nightmare; doubled)' },
            ],
            creatureTheme: [
                { id: 'abyssal', label: 'Abyssal (deep sea, scales)' },
                { id: 'blighted', label: 'Blighted (sickly green)' },
                { id: 'infernal', label: 'Infernal (hellfire)' },
                { id: 'fey', label: 'Fey (rose, twilight)' },
                { id: 'void', label: 'Voidborn (violet)' },
                { id: 'frost', label: 'Frost (rime, pale blue)' },
                { id: 'bone', label: 'Ossuary (bone, ivory)' },
                { id: 'draconic', label: 'Draconic (molten gold)' },
                { id: 'ruins', label: 'Ruins (moss on fallen stone)' },
                { id: 'celestial', label: 'Celestial (radiant gold, starlight)' },
            ],
            /* .look-texture--<id> in styles/looks.css; 'image' = the page's texture image */
            lookTexture: [
                { id: 'none', label: 'None (removes the theme’s)' },
                { id: 'grain', label: 'Parchment grain' },
                { id: 'stone', label: 'Stone' },
                { id: 'wood', label: 'Wood grain' },
                { id: 'smoke', label: 'Smoke / fog' },
                { id: 'linen', label: 'Linen' },
                { id: 'grid', label: 'Drafting grid' },
                { id: 'stars', label: 'Stars' },
                { id: 'scales', label: 'Scales' },
                { id: 'image', label: 'An image…' },
            ],
            /* .look-frame--<id> in styles/looks.css */
            lookFrame: [
                { id: 'none', label: 'None (flat)' },
                { id: 'gilt', label: 'Gilt rule' },
                { id: 'double', label: 'Double rule' },
                { id: 'filigree', label: 'Filigree corners' },
                { id: 'ornate', label: 'Ornate (double rule + corners)' },
                { id: 'iron', label: 'Iron & rivets' },
                { id: 'runic', label: 'Runic glow' },
            ],
            /* Fonts a look can use, fetched from Google Fonts only on the pages that use them.
               id = the font's name; google = its "family=" parameter. */
            lookFont: [
                { id: 'Cinzel', label: 'Cinzel (Roman capitals)', google: 'Cinzel:wght@400;700' },
                { id: 'Cinzel Decorative', label: 'Cinzel Decorative (titles only)', google: 'Cinzel+Decorative:wght@400;700' },
                { id: 'Cormorant Garamond', label: 'Cormorant Garamond (elegant serif)', google: 'Cormorant+Garamond:ital,wght@0,400;0,700;1,400' },
                { id: 'EB Garamond', label: 'EB Garamond (book serif)', google: 'EB+Garamond:ital,wght@0,400;0,700;1,400' },
                { id: 'Spectral', label: 'Spectral (readable serif)', google: 'Spectral:ital,wght@0,400;0,700;1,400' },
                { id: 'IM Fell English', label: 'IM Fell English (old print)', google: 'IM+Fell+English:ital@0;1' },
                { id: 'Italiana', label: 'Italiana (thin, dreamlike; titles only)', google: 'Italiana' },
                { id: 'Almendra', label: 'Almendra (calligraphic)', google: 'Almendra:ital,wght@0,400;0,700;1,400' },
                { id: 'Marcellus', label: 'Marcellus (carved)', google: 'Marcellus' },
                { id: 'Uncial Antiqua', label: 'Uncial Antiqua (uncial, titles only)', google: 'Uncial+Antiqua' },
                { id: 'MedievalSharp', label: 'MedievalSharp (titles only)', google: 'MedievalSharp' },
                { id: 'Metamorphous', label: 'Metamorphous (titles only)', google: 'Metamorphous' },
                { id: 'Pirata One', label: 'Pirata One (blackletter, titles only)', google: 'Pirata+One' },
                { id: 'Grenze Gotisch', label: 'Grenze Gotisch (gothic, titles only)', google: 'Grenze+Gotisch:wght@400;700' },
                { id: 'UnifrakturCook', label: 'UnifrakturCook (fraktur, titles only)', google: 'UnifrakturCook:wght@700' },
            ],
            /* Rumours: DM only (data/private.json) */
            rumourTruth: [
                { id: 'true', label: 'True' },
                { id: 'partly', label: 'Partly true' },
                { id: 'false', label: 'False' },
            ],
            /* Notice board posts */
            noticeKind: [
                { id: 'job', label: 'Job' },
                { id: 'bounty', label: 'Bounty' },
                { id: 'wanted', label: 'Wanted' },
                { id: 'announcement', label: 'Announcement' },
                { id: 'personal', label: 'Personal' },
            ],
            noticeStatus: [
                { id: 'open', label: 'Open' },
                { id: 'taken', label: 'Taken (by the party or someone else)' },
                { id: 'done', label: 'Done / closed' },
            ],
            /* Divination (poi.divination): how a practice answers */
            divinationMethod: [
                { id: 'cards', label: 'Cards (drawn from a deck, laid in a spread)' },
                { id: 'omen', label: 'Night sky (one sign drawn from its own pool, and what crosses it)' },
                { id: 'cast', label: 'Cast (pieces of a set thrown on a cloth with rings)' },
            ],
            /* The look of a piece set (cast practices) */
            pieceLook: [
                { id: 'stones', label: 'Rune stones' },
                { id: 'bones', label: 'Bones and charms' },
            ],
            /* The potion maker (scripts/alchemy-engine.js). A property (tag) says how a reagent
               behaves: two reagents react through their properties (see the Reaction type).
               The engine draws something for each of these ten ids; a new id works, undrawn. */
            potionTag: [
                { id: 'luminous', label: 'Luminous' }, { id: 'viscous', label: 'Viscous' }, { id: 'volatile', label: 'Volatile' },
                { id: 'corrosive', label: 'Corrosive' }, { id: 'necrotic', label: 'Necrotic' }, { id: 'cryogenic', label: 'Cryogenic' },
                { id: 'psychoactive', label: 'Psychoactive' }, { id: 'igneous', label: 'Igneous' }, { id: 'verdant', label: 'Verdant' },
                { id: 'arcane', label: 'Arcane' },
            ],
            potionRarity: [
                { id: 'common', label: 'Common' }, { id: 'uncommon', label: 'Uncommon' },
                { id: 'rare', label: 'Rare' }, { id: 'very-rare', label: 'Very rare' },
            ],
            potionForm: ['Draught', 'Elixir', 'Philter', 'Tincture', 'Decoction', 'Oil', 'Inhalant'],
            /* Same ids as TEXTURES in scripts/alchemy-engine.js */
            potionTexture: [
                { id: 'gradient', label: 'Smooth blend' }, { id: 'layered', label: 'Unmixed layers' },
                { id: 'suspended', label: 'Gold leaf' }, { id: 'marbled', label: 'Marbled' },
                { id: 'voltaic', label: 'Captive lightning' }, { id: 'rainbow', label: 'Prismatic bands' },
                { id: 'astral', label: 'Starry void' }, { id: 'ember', label: 'Molten ember' },
                { id: 'smoke', label: 'Coiling smoke' }, { id: 'pearl', label: 'Mother-of-pearl' },
                { id: 'crystals', label: 'Grown crystals' },
            ],
            potionKit: [
                { id: 'alchemist', label: 'Alchemist’s Supplies' }, { id: 'herbalism', label: 'Herbalism Kit' },
                { id: 'poisoner', label: 'Poisoner’s Kit' },
            ],
            reactionKind: [
                { id: 'boon', label: 'Synergy (helps)' }, { id: 'bane', label: 'Adverse reaction (harms)' },
                { id: 'quirk', label: 'Oddity (neither)' },
            ],
            /* How a spread lays its cards: a row (wraps on phones), or a cross of five
               (1 centre, 2 left, 3 right, 4 above, 5 below; any other count = a row) */
            /* Interpretation of a spread (data/reading-rules.json): the tone of a card,
               and what a reading rule looks for */
            readingTone: [
                { id: 'bright', label: 'Bright' },
                { id: 'neutral', label: 'Neutral' },
                { id: 'dark', label: 'Dark' },
            ],
            readingPattern: [
                { id: 'card', label: 'A card (at a position)' },
                { id: 'together', label: 'Cards drawn together' },
                { id: 'beside', label: 'Two side by side (cards next to each other, pieces that touch)' },
                { id: 'points', label: 'Cast: the first points at the second' },
                { id: 'crossing', label: 'Night sky: what crosses the sign' },
                { id: 'moon', label: 'Night sky: a moon, at its phase' },
                { id: 'allReversed', label: 'Every card reversed (2+)' },
                { id: 'mostReversed', label: 'Most cards reversed (3+)' },
                { id: 'allUpright', label: 'Every card upright (3+)' },
                { id: 'rising', label: 'Numbers rising (3+)' },
                { id: 'falling', label: 'Numbers falling (3+)' },
                { id: 'heartEmpty', label: 'Cast: nothing face up in the first ring' },
                { id: 'mostDown', label: 'Cast: more faces down than up' },
                { id: 'twoReversed', label: 'Cast: two or more reversed (merkstave)' },
                { id: 'offCloth', label: 'Cast: pieces off the cloth' },
                { id: 'allDown', label: 'Cast: not one face up' },
                { id: 'bright', label: 'Closing: a bright reading' },
                { id: 'mixed', label: 'Closing: a mixed reading' },
                { id: 'dark', label: 'Closing: a dark reading' },
            ],
            /* Star readings: what is in the sign tonight; where a moon stands */
            skyCrossing: [
                { id: 'fallingStar', label: 'A falling star' },
                { id: 'comet', label: 'A comet' },
                { id: 'cloud', label: 'A cloud' },
                { id: 'clear', label: 'Nothing: a clear sky' },
            ],
            moonPhase: [
                { id: 'new', label: 'New' },
                { id: 'waxing', label: 'Waxing' },
                { id: 'full', label: 'Full' },
                { id: 'waning', label: 'Waning' },
            ],
            cardOrientation: [
                { id: 'upright', label: 'Upright' },
                { id: 'reversed', label: 'Reversed' },
            ],
            spreadLayout: [
                { id: 'row', label: 'Row' },
                { id: 'cross', label: 'Cross (five cards)' },
                { id: 'free', label: 'Free (each position placed on a grid)' },
            ],
        },

        types: {
            /*-------------------------------------======= PLACES =======-------------------------------------*/
            continent: {
                label: 'Continent', plural: 'Continents', icon: 'public', group: 'Places', workspace: 'atlas',
                file: 'data/continents.json',
                page: 'continent.html?id={id}',
                place: true, parent: [], autolink: true,
                sections: ['Essentials', 'Lore', 'Map', 'On the page'],
                fields: {
                    ...PLACE_FIELDS,
                    subtitle: { ...PLACE_FIELDS.subtitle, help: 'Under the name: world map pop-up, Continents list, page header.' },
                    era: { kind: 'text', label: 'Era', help: 'Next to the subtitle in the header (e.g. Year 1466 LF).' },
                    image: { kind: 'image', label: 'Card image', help: 'Continents list. Empty = the map.' },
                    map: { kind: 'map', label: 'Pin on the world map', section: 'Map', layers: true },
                    mapImage: { kind: 'mapImage', label: 'Continent map', section: 'Map' },
                    facts: {
                        kind: 'objects', label: 'Info cards under the map', itemLabel: 'title', section: 'On the page', fields: {
                            title: { kind: 'text', label: 'Title' },
                            text: { kind: 'text', label: 'Text', long: true },
                        }
                    },
                    notables: { kind: 'refs', to: ['npc'], label: 'Very important people', section: 'On the page' },
                    epigraph: { kind: 'text', label: 'Epigraph', long: true, section: 'On the page' },
                    epigraphSource: { kind: 'text', label: 'Epigraph source', section: 'On the page' },
                },
            },
            country: {
                label: 'Country', plural: 'Countries', icon: 'flag', group: 'Places', workspace: 'atlas',
                file: 'data/countries.json',
                page: 'country.html?id={id}',
                place: true, parent: ['continent'], autolink: true,
                sections: ['Essentials', 'Lore', 'Map'],
                fields: {
                    ...PLACE_FIELDS,
                    summary: { ...PLACE_FIELDS.summary, help: 'The line under the page title (else the subtitle). ' + TOOLTIP_HELP },
                    shortName: { kind: 'text', label: 'Short name', help: 'Map labels.' },
                    epithet: { kind: 'text', label: 'Epithet', help: 'Nations list of the continent page, Countries list.' },
                    unlisted: { kind: 'boolean', label: 'Unlisted', help: 'Left out of the continent’s nations and the Countries page; the map pin stays.' },
                    image: { kind: 'image', label: 'Card image', help: 'Countries list. Empty = the map.' },
                    loreTitle: { kind: 'text', label: 'Lore title', section: 'Lore', help: 'Empty = the name.' },
                    map: { kind: 'map', label: 'Pin on the continent map', section: 'Map' },
                    mapImage: { kind: 'mapImage', label: 'Country map', section: 'Map' },
                },
            },
            settlement: {
                label: 'Settlement', plural: 'Settlements', icon: 'location_city', group: 'Places', workspace: 'atlas',
                file: 'data/settlements.json',
                page: 'settlement.html?id={id}',
                place: true, parent: ['country'], autolink: true,
                sections: ['Essentials', 'Lore', 'Map'],
                fields: {
                    ...PLACE_FIELDS,
                    codex: { ...PLACE_FIELDS.codex, help: 'Small capitals above the lore title (empty = “Town Charter”). A selected district shows its own.' },
                    summary: { ...PLACE_FIELDS.summary, help: 'The line under the page title. ' + TOOLTIP_HELP },
                    map: { kind: 'map', label: 'Pin on the country map', section: 'Map', help: 'The settlement’s own maps are its districts’.' },
                    image: { kind: 'image', label: 'Card image', help: 'Settlements list. Empty = the first district map.' },
                },
            },
            district: {
                label: 'District', plural: 'Districts', icon: 'holiday_village', group: 'Places', workspace: 'atlas',
                file: 'data/districts.json',
                page: 'settlement.html?id={parent}&district={id}',
                place: true, parent: ['settlement'], autolink: true,
                sections: ['Essentials', 'Lore', 'Map'],
                fields: {
                    shortName: { kind: 'text', label: 'Short name', help: 'The district buttons of the settlement page.' },
                    codex: { ...PLACE_FIELDS.codex, help: 'Small capitals above the lore title when the district is selected (empty = the settlement’s).' },
                    summary: PLACE_FIELDS.summary,
                    body: { ...PLACE_FIELDS.body, help: 'Shown under the settlement’s lore, with the district’s name as heading.' },
                    mapImage: { kind: 'mapImage', label: 'District map', section: 'Map' },
                },
            },
            poi: {
                label: 'Point of interest', plural: 'Points of interest', icon: 'location_on', group: 'Places', workspace: 'atlas',
                file: 'data/pois.json',
                page: 'poi.html?id={id}',
                /* parent 'poi': a key location inside an institution (a hall of the university),
                   pinned on one of the institution's own maps (map.on = that map's id). */
                place: true, parent: ['district', 'settlement', 'country', 'poi'], autolink: true,
                sections: ['Essentials', 'Lore', 'Map', 'Institution', 'Tavern', 'Gaming table', 'Fighting pit', 'Shop', 'Alchemist', 'Temple', 'Divination', 'Look'],
                fields: {
                    ...PLACE_FIELDS,
                    subtitle: { ...PLACE_FIELDS.subtitle, help: 'Under the name: page header, map pop-up, POIs list.' },
                    codex: { ...PLACE_FIELDS.codex, help: 'Small capitals above the lore panel when its pin is clicked on a map.' },
                    danger: { ...PLACE_FIELDS.danger, help: 'Red pin, red page and a “Danger” tag.' },
                    image: { kind: 'image', label: 'Picture', help: 'Page header and POIs list card.' },
                    header: { kind: 'enum', enum: 'placeHeader', label: 'Page header', showIf: { key: 'image', set: true }, help: 'Empty = wide when the picture is at least 1280 px wide, else beside the name.' },
                    imageFocus: { kind: 'text', focus: true, onPicture: true, width: 'full', label: 'Framing of the picture', showIf: { key: 'image', set: true }, help: 'Click the part of the picture to keep in view when the header crops it.' },
                    typeLabel: { kind: 'text', label: 'Type label', help: 'Small capitals above the name on the page (e.g. “Ruins”, “Monument”, “Battlefield”). Only used when the place is not an institution, tavern, shop or temple, which name themselves. Empty = no label.' },
                    featured: { kind: 'boolean', label: 'Featured landmark', help: '“Featured” tag in the POIs list.' },
                    safe: { kind: 'boolean', label: 'Safe haven', help: '“Safe” tag in the POIs list.' },
                    map: { kind: 'map', label: 'Pin on the parent map', section: 'Map', noPin: PIN_HELP, help: 'Inside an institution: choose which of its maps the pin is on.' },
                    tavern: {
                        kind: 'object', label: 'Tavern', optional: true, section: 'Tavern',
                        help: 'Gives the page a Fare tab (seeded menu and services), plus Rumours and Games tabs when they apply.',
                        fields: {
                            tier: { kind: 'enum', enum: 'tavernTier', label: 'Quality tier', required: true, help: 'Sets the prices and what the pool may serve.' },
                            keepers: { kind: 'refs', to: ['npc'], label: 'Behind the bar', help: 'Shown on the Fare tab. Any NPC; the people who live here are listed apart.' },
                            hours: { kind: 'text', label: 'Opening hours' },
                            picks: {
                                kind: 'object', label: 'Random dishes per category', help: 'Drawn from the tavern menu pool with the market code. Empty = none.', fields: {
                                    drinks: { kind: 'number', label: 'Drinks' },
                                    meals: { kind: 'number', label: 'Hearty fare' },
                                    bites: { kind: 'number', label: 'Small plates' },
                                }
                            },
                            includeTags: { kind: 'list', label: 'Only pool items tagged', help: 'Empty = any tag.' },
                            excludeTags: { kind: 'list', label: 'Never pool items tagged' },
                            signature: {
                                kind: 'objects', label: 'Signature items', help: 'Always on the menu. Price in cp, fixed (not scaled by the tier).', itemLabel: 'name', fields: {
                                    category: { kind: 'enum', enum: 'menuCategory', label: 'Category' },
                                    name: { kind: 'text', label: 'Name' },
                                    desc: { kind: 'text', label: 'Description' },
                                    price: { kind: 'number', label: 'Price (cp)' },
                                }
                            },
                            services: { kind: 'refs', to: ['service'], label: 'Services from the catalogue' },
                            customServices: {
                                kind: 'objects', label: 'House-only services', help: 'Price in cp, fixed (not scaled by the tier).', itemLabel: 'name', fields: {
                                    name: { kind: 'text', label: 'Name' },
                                    desc: { kind: 'text', label: 'Description' },
                                    price: { kind: 'number', label: 'Price (cp)' },
                                    unit: { kind: 'text', label: 'Unit' },
                                }
                            },
                            card: {
                                kind: 'object', label: 'Look of the menu', help: 'What is left empty follows the material, and the material follows the quality tier.', fields: {
                                    material: { kind: 'enum', enum: 'menuMaterial', label: 'Written on' },
                                    lettering: { kind: 'enum', enum: 'menuLettering', label: 'Lettering' },
                                    title: { kind: 'text', label: 'Title', usual: 'menu' },
                                    line: { kind: 'text', label: 'Line under the title', usual: 'menu' },
                                    sheet: { kind: 'text', color: true, label: 'Sheet', usual: 'menu', help: 'The slate, the paper, the board or the card itself.' },
                                    frame: { kind: 'text', color: true, label: 'Frame', usual: 'menu', help: 'The wood or the leather round it. The gilt card has none.' },
                                    trim: { kind: 'text', color: true, label: 'Metal', usual: 'menu', help: 'Nails, corners, gilding.' },
                                    ink: { kind: 'text', color: true, label: 'Ink', usual: 'menu' },
                                    accent: { kind: 'text', color: true, label: 'Headings', usual: 'menu' },
                                }
                            },
                            patrons: {
                                kind: 'objects', label: 'People on the picture', help: 'Where the rumours are told from. Click someone to add a point, drag it to move it. Players read the name written in the rumour. To keep a point for one teller (the barmaid on the barmaid), choose them in its list.', onPicture: true, fields: {
                                    name: { kind: 'text', label: 'Kept for' },   // a rumour's `source`; empty = anyone
                                    x: { kind: 'number', label: 'Across (%)', required: true },
                                    y: { kind: 'number', label: 'Down (%)', required: true },
                                }
                            },
                            drink: { kind: 'enum', enum: 'roundDrink', label: 'A round is served in', help: 'Empty = after the quality tier.' },
                            rumourDraws: { kind: 'number', label: 'Rumours per player', help: 'How many a player can hear per market code. Empty = 3; 0 = no Rumours tab.' },
                        },
                    },
                    /* A gaming table: a tavern's, or on its own (a gambling den). Adds the Games tab. */
                    gaming: {
                        kind: 'object', label: 'Gaming table', optional: true, section: 'Gaming table',
                        help: 'Gives the page a Games tab: played in the browser against the regulars, for the purse or for fun. Without a tavern, the place is a gambling den.',
                        fields: {
                            games: { kind: 'list', enum: 'tavernGame', label: 'Games', required: true, help: 'The games on the table.' },
                            tier: { kind: 'enum', enum: 'tavernTier', label: 'Stakes level', help: 'Scales the blinds. Empty = the tavern’s tier, else Modest.' },
                            minStake: { kind: 'enum', enum: 'gameStakes', label: 'Lowest stakes', help: 'The cheapest stakes this table takes; lower ones are not offered. Empty = all of them. Playing for fun is always possible.' },
                            houseCut: { kind: 'number', label: 'House cut (%)', width: 'half', range: [0, 50], help: 'The share of every pot the house keeps when it is paid out (0 to 50). Empty = none.' },
                            highTableWins: { kind: 'number', label: 'Wins to open the high table', width: 'half', help: 'Staked hands a player must win here before the highest stakes can be picked. Empty or 0 = open to all.' },
                            wealth: { kind: 'enum', enum: 'tableWealth', label: 'Look of the table', width: 'full', help: 'Worn: nailed wool on scarred planks. Well kept: gilt leather and brass. Lavish: gold, inlay and garnets. Empty = after the tavern’s tier.' },
                            cloth: { kind: 'text', color: true, usual: 'table', label: 'Cloth', width: 'third', help: 'Empty = the table’s usual colour.' },
                            wood: { kind: 'text', color: true, usual: 'table', label: 'Wood', width: 'third' },
                            metal: { kind: 'text', color: true, usual: 'table', label: 'Metal', width: 'third', help: 'Nails, rims, gilding.' },
                            dice: { kind: 'enum', enum: 'diceSet', label: 'Dice', width: 'full', help: 'Empty = the table’s usual set. The whittled set is for Worn tables, the lapis one for Lavish tables.' },
                            diceColour: { kind: 'text', color: true, usual: 'table', label: 'Colour of the dice', width: 'half', showIf: { key: 'dice', is: ['whittled', 'bone', 'walnut', 'stone', 'brass', 'amber', 'jewelled'], or: { key: 'dice', empty: true } }, help: 'Empty = as the set comes.' },
                            dotsColour: { kind: 'text', color: true, usual: 'table', label: 'Colour of the dots', width: 'half', showIf: { key: 'dice', is: ['whittled', 'bone', 'walnut', 'stone', 'brass', 'amber', 'jewelled'], or: { key: 'dice', empty: true } } },
                        },
                    },
                    /* A fighting pit: bouts on fight nights, players bet from the gaming purse (scripts/pit.js) */
                    pit: {
                        kind: 'object', label: 'Fighting pit', optional: true, section: 'Fighting pit',
                        help: 'Gives the page a Pit tab: a card of bouts each fight night, drawn with the market code and the date of the world. Players back a fighter with their gaming purse and watch the bout.',
                        fields: {
                            keepers: { kind: 'refs', to: ['npc'], label: 'Pitmaster', help: 'Shown on the Pit tab.' },
                            nights: { kind: 'list', label: 'Fight nights', help: 'Days of the week (the calendar’s names). Empty = every night.' },
                            bouts: { kind: 'number', label: 'Bouts a night', width: 'third', range: [1, 6], help: 'Empty = 3 (fewer when there are not enough fighters).' },
                            houseCut: { kind: 'number', label: 'House cut (%)', width: 'third', range: [0, 50], help: 'Taken from what a winning bet earns. Empty = 10.' },
                            maxWager: { kind: 'number', label: 'Biggest wager (gp)', width: 'third', help: 'Empty = no limit but the purse.' },
                            fighters: {
                                kind: 'objects', label: 'Fighters', itemLabel: ['name', 'npc', 'creature'], help: 'Each fighter is an NPC, a creature of the bestiary, or a fighter of the pit only (a name, and a picture and a tag if you like). Two fighters or more are needed for a bout.',
                                fields: {
                                    npc: { kind: 'ref', to: ['npc'], label: 'NPC' },
                                    creature: { kind: 'ref', to: ['creature'], label: 'Creature' },
                                    name: { kind: 'text', label: 'Name', help: 'A house fighter’s name; for an NPC or a creature, a ring name shown instead of theirs (optional).' },
                                    image: { kind: 'image', label: 'Picture', help: 'The fighter’s portrait in the pit. Empty = the NPC’s or the creature’s, else a lettered token.' },
                                    tag: { kind: 'text', label: 'Tag', help: 'The small label on the card (e.g. “Beast”, “Gladiator”). Empty = NPC, Bestiary or House fighter.' },
                                    strength: { kind: 'number', label: 'Strength (1–10)', width: 'third', range: [1, 10], help: 'Sets the odds and the fight. Empty = from a creature’s threat, else 5.' },
                                    wins: { kind: 'number', label: 'Wins', width: 'third' },
                                    losses: { kind: 'number', label: 'Losses', width: 'third' },
                                },
                            },
                        },
                    },
                    /* Top level: private fields are kept out of the public files record by record */
                    pitFixes: {
                        kind: 'objects', label: 'Fixed fights', private: true, section: 'Fighting pit', itemLabel: ['winner', 'date'],
                        help: 'DM only (data/private.json). On that night, this fighter wins every bout they are in. The odds do not show it.',
                        fields: {
                            date: { kind: 'worlddate', label: 'Night' },
                            winner: { kind: 'text', label: 'Winner', help: 'The fighter’s name as it shows on the card.' },
                        },
                    },
                    /* A POI can be a tavern AND a shop AND a temple: each block adds its tab to the page. */
                    shop: {
                        kind: 'object', label: 'Shop', optional: true, section: 'Shop',
                        help: 'Gives the page a Wares tab, drawn from the shop goods pool with the market code.',
                        fields: {
                            kind: { kind: 'enum', enum: 'shopKind', label: 'Kind of shop', required: true, help: 'Sets the shelves.' },
                            keepers: { kind: 'refs', to: ['npc'], label: 'Shopkeepers', help: 'Shown on the Wares tab. Any NPC; the people who live here are listed apart.' },
                            tier: { kind: 'enum', enum: 'tavernTier', label: 'Quality tier', help: 'Empty = the tavern’s, else Modest.' },
                            hours: { kind: 'text', label: 'Opening hours', help: 'Empty = the tavern’s.' },
                            picks: { kind: 'number', label: 'Goods per shelf', help: 'Random picks. Empty = 5.' },
                            categories: { kind: 'list', enum: 'shopCategory', label: 'Shelves', help: 'Instead of the kind’s. None ticked = the kind’s.' },
                            markup: { kind: 'number', label: 'Price level (%)', help: 'Empty = 100; 80 = cheap, 130 = gouging.' },
                            includeTags: { kind: 'list', label: 'Only pool goods tagged', help: 'Empty = any tag.' },
                            excludeTags: { kind: 'list', label: 'Never pool goods tagged' },
                            potions: { kind: 'number', label: 'Brewed potions', width: 'third', help: 'How many potions of the potion maker the shelf holds, drawn with the market code: players see the bottle, the name and the price. Empty = none.' },
                            potionRarity: { kind: 'enum', enum: 'potionRarity', label: 'Up to', width: 'third', showIf: { key: 'potions', set: true }, help: 'The rarest potion it stocks. Empty = Uncommon.' },
                            potionPrinciples: { kind: 'refs', to: ['principle'], label: 'Only potions of', showIf: { key: 'potions', set: true }, help: 'Active principles it brews from. Empty = any (up to the rarity).' },
                            signature: {
                                kind: 'objects', label: 'Signature wares', help: 'Always in stock. Price in cp, fixed (not scaled by the tier).', itemLabel: 'name', fields: {
                                    category: { kind: 'enum', enum: 'shopCategory', label: 'Shelf' },
                                    name: { kind: 'text', label: 'Name' },
                                    desc: { kind: 'text', label: 'Description' },
                                    price: { kind: 'number', label: 'Price (cp)' },
                                    unit: { kind: 'text', label: 'Unit' },
                                }
                            },
                        },
                    },
                    temple: {
                        kind: 'object', label: 'Temple / shrine', optional: true, section: 'Temple',
                        help: 'Gives the page a Shrine tab: services, offerings and a prayer that draws a blessing.',
                        fields: {
                            deities: { kind: 'refs', to: ['deity'], label: 'Deities worshipped here' },
                            keepers: { kind: 'refs', to: ['npc'], label: 'Tending the altar', help: 'Shown on the Shrine tab. Any NPC; the people who live here are listed apart.' },
                            tier: { kind: 'enum', enum: 'tavernTier', label: 'Wealth', help: 'Sets the prices. Empty = Modest.' },
                            hours: { kind: 'text', label: 'Hours of worship' },
                            services: { kind: 'refs', to: ['templeService'], label: 'Services from the catalogue' },
                            customServices: {
                                kind: 'objects', label: 'This temple’s own services', help: 'Price in cp, fixed (not scaled by the wealth). No price = “Donation”.', itemLabel: 'name', fields: {
                                    category: { kind: 'enum', enum: 'templeCategory', label: 'Kind' },
                                    name: { kind: 'text', label: 'Name' },
                                    desc: { kind: 'text', label: 'Description' },
                                    price: { kind: 'number', label: 'Price (cp)' },
                                    unit: { kind: 'text', label: 'Unit' },
                                    piece: { kind: 'enum', enum: 'offeringPiece', label: 'On the altar', showIf: { key: 'category', is: ['offerings'] }, help: 'What it looks like on the altar. Empty = coins.' },
                                }
                            },
                            noPrayer: { kind: 'boolean', label: 'No prayer button', help: 'No blessing is drawn here.' },
                            altar: {
                                kind: 'object', label: 'Look of the altar', help: 'Pick a ready-made altar, then change whatever you like. What is left empty is the ready-made one’s.', fields: {
                                    style: { kind: 'enum', enum: 'altarStyle', label: 'Ready-made altar', width: 'full', help: 'Empty = after the temple’s wealth, with the god’s own colour on the cloth.' },
                                    shape: { kind: 'enum', enum: 'altarShape', label: 'Shape', width: 'third' },
                                    state: { kind: 'enum', enum: 'altarState', label: 'State', width: 'third' },
                                    material: { kind: 'enum', enum: 'altarMaterial', label: 'Made of', width: 'third' },
                                    stone: { kind: 'text', color: true, usual: 'altar', label: 'Stone', width: 'third' },
                                    vein: { kind: 'text', color: true, usual: 'altar', label: 'Veins', width: 'third' },
                                    growth: { kind: 'text', color: true, usual: 'altar', label: 'Moss and ivy', width: 'third' },
                                    floor: { kind: 'enum', enum: 'altarFloor', label: 'Floor', width: 'third' },
                                    floorColour: { kind: 'text', color: true, usual: 'altar', label: 'Floor, first colour', width: 'third' },
                                    floorColour2: { kind: 'text', color: true, usual: 'altar', label: 'Floor, second colour', width: 'third' },
                                    sign: { kind: 'enum', enum: 'altarSign', label: 'Symbol of the god', width: 'third' },
                                    ring: { kind: 'enum', enum: 'altarRing', label: 'Ring round the symbol', width: 'third' },
                                    signColour: { kind: 'text', color: true, usual: 'altar', label: 'Inlay or paint', width: 'third' },
                                    cloth: { kind: 'enum', enum: 'altarCloth', label: 'Altar cloth', width: 'third' },
                                    clothColour: { kind: 'text', color: true, usual: 'altar', label: 'Cloth', width: 'third' },
                                    trim: { kind: 'text', color: true, usual: 'altar', label: 'Trim', width: 'third' },
                                    bowl: { kind: 'enum', enum: 'altarBowl', label: 'Fire bowl', width: 'third' },
                                    bowlColour: { kind: 'text', color: true, usual: 'altar', label: 'Bowl', width: 'third' },
                                    flame: { kind: 'text', color: true, usual: 'altar', label: 'Flame and coals', width: 'third' },
                                    candles: { kind: 'enum', enum: 'altarCandles', label: 'Candles', width: 'third' },
                                    wax: { kind: 'text', color: true, usual: 'altar', label: 'Wax', width: 'third' },
                                    metal: { kind: 'text', color: true, usual: 'altar', label: 'Metal', width: 'third', help: 'Rims, candlesticks, clasps.' },
                                    prices: { kind: 'enum', enum: 'altarPrices', label: 'Price list', width: 'third' },
                                    pricesColour: { kind: 'text', color: true, usual: 'altar', label: 'Binding, plaque or board', width: 'third' },
                                    objectsColour: { kind: 'text', color: true, usual: 'altar', label: 'Flowers, crystals, gems', width: 'third' },
                                    objects: { kind: 'list', enum: 'altarObject', label: 'Objects on the altar', width: 'full', help: 'The first three are shown (two on a phone). None ticked = the ready-made altar’s.' },
                                    traces: { kind: 'enum', enum: 'altarTraces', label: 'Left on the stone', width: 'half' },
                                    cracks: { kind: 'enum', enum: 'altarCracks', label: 'Cracks', width: 'half', help: 'Of an altar that is worn or broken. The metal and the fire take the colours chosen above.' },
                                    around: { kind: 'enum', enum: 'altarAround', label: 'Round its foot', width: 'half', help: 'Not shown on a phone held upright, where the altar fills the screen.' },
                                    light: { kind: 'enum', enum: 'altarLight', label: 'Light', width: 'half' },
                                    offerings: { kind: 'refs', to: ['templeService'], label: 'Offerings on the cloth', help: 'Five at most; a coin is always there. Empty = the offerings of the price list, else those of the catalogue.' },
                                }
                            },
                        },
                    },
                    /* An alchemist's bench (Workbench tab): players combine what is stocked here and
                       see only the craft DC, the tool and the price, plus a brew mark they read out
                       to the DM, who finds the potion with it in the dashboard (“Brew a potion”). */
                    alchemist: {
                        kind: 'object', label: 'Alchemist’s bench', optional: true, section: 'Alchemist',
                        help: 'Gives the page a Workbench tab where players mix the reagents stocked here. They never see what the brew does.',
                        fields: {
                            keepers: { kind: 'refs', to: ['npc'], label: 'Minding the bench', help: 'Shown on the Workbench tab.' },
                            hours: { kind: 'text', label: 'Opening hours', width: 'half', help: 'Empty = the shop’s, else the tavern’s.' },
                            fee: { kind: 'number', label: 'Brewing cost (% of value)', width: 'half', range: [10, 100], help: 'What brewing it here costs, as a share of the potion’s market value. Empty = 50 (the 2024 crafting cost).' },
                            vessels: { kind: 'refs', to: ['vessel'], label: 'Vessels', help: 'Empty = every vessel.' },
                            solvents: { kind: 'refs', to: ['solvent'], label: 'Solvents', required: true },
                            principles: { kind: 'refs', to: ['principle'], label: 'Active principles', required: true },
                            catalysts: { kind: 'refs', to: ['catalyst'], label: 'Catalysts', required: true },
                        },
                    },
                    /* A seer's table: card readings and other practices (data/practices.json).
                       One reading of each practice per player per day; a campaign's prophecies come first. */
                    divination: {
                        kind: 'object', label: 'Divination', optional: true, section: 'Divination',
                        help: 'Gives the page a Readings tab: the practices offered here, and one reading of each per player per day.',
                        fields: {
                            practices: { kind: 'refs', to: ['practice'], label: 'Practices offered', required: true, help: 'Card reading, bone casting… The first one is chosen by default.' },
                            keepers: { kind: 'refs', to: ['npc'], label: 'Reading the signs', help: 'Shown on the Readings tab. Any NPC; the people who live here are listed apart.' },
                            title: { kind: 'text', label: 'Heading of the tab', help: 'Empty = “The Seer’s Table”.' },
                            tier: { kind: 'enum', enum: 'tavernTier', label: 'Wealth', help: 'Sets the prices. Empty = the tavern’s, else Modest.' },
                            hours: { kind: 'text', label: 'Hours' },
                            /* The cloth on this seer's table; empty = the practice's own */
                            clothColour: { kind: 'text', label: 'Cloth colour', color: true, help: 'The cloth (or hide) on this seer’s table. Empty = the practice’s.' },
                            clothImage: { kind: 'image', label: 'Cloth texture', help: 'Optional, square. Empty = the practice’s.' },
                            ringColour: { kind: 'text', label: 'Embroidery colour', color: true, help: 'Empty = the practice’s.' },
                        },
                    },
                    /* A university, a great library…: its own maps, its key locations and its people.
                       Key locations are ordinary POIs whose “Sits in” is this place (each has its
                       own page, pin and residents, and can be a tavern, a shop or a temple). */
                    institution: {
                        kind: 'object', label: 'Institution', optional: true, section: 'Institution',
                        help: 'Gives the page Map, Locations and People tabs. Its key locations are the POIs that sit in it.',
                        fields: {
                            kind: { kind: 'enum', enum: 'institutionKind', label: 'Kind', required: true, help: 'Sets the wording of the page.' },
                            hours: { kind: 'text', label: 'Opening hours' },
                            maps: {
                                kind: 'objects', label: 'Maps', itemLabel: 'name',
                                help: 'One per floor, wing or ground. The page opens on the first; its key locations are pinned on one of them.',
                                fields: {
                                    id: { kind: 'text', label: 'Id', required: true, width: 'half', help: 'Lowercase, no spaces (ground, floor-1…). Pins point to it: do not change it once pins are placed.' },
                                    name: { kind: 'text', label: 'Name', required: true, width: 'half', help: 'On the map picker: Ground Floor, East Wing…' },
                                    image: { kind: 'mapImage', label: 'Map image' },
                                    note: { kind: 'text', label: 'Caption', long: true, help: 'One or two lines shown under the map.' },
                                },
                            },
                            groups: {
                                kind: 'objects', label: 'People, by function', itemLabel: 'name',
                                help: 'The People tab, in this order. Anyone whose home is here (or in one of its locations) and who is in no group is listed last.',
                                fields: {
                                    name: { kind: 'text', label: 'Group', required: true, help: 'Faculty of Abjuration, Archivists, Students…' },
                                    desc: { kind: 'text', label: 'Description', long: true },
                                    members: {
                                        kind: 'objects', label: 'Members', itemLabel: 'npc', fields: {
                                            npc: { kind: 'ref', to: ['npc'], label: 'NPC', required: true },
                                            title: { kind: 'text', label: 'Title here', help: 'Empty = the NPC’s own role.' },
                                        },
                                    },
                                },
                            },
                        },
                    },
                    look: lookField('poiTheme', true),
                },
            },

            /*-------------------------------------======= PEOPLE =======-------------------------------------*/
            npc: {
                label: 'NPC', plural: 'NPCs', icon: 'group', group: 'People', workspace: 'cast',
                file: 'data/npcs.json',
                page: 'npc.html?id={id}',
                autolink: true,
                sections: ['Identity', 'Where & ties', 'Campaigns', 'Biography', 'DM only'],
                fields: {
                    role: { kind: 'text', label: 'Role / title' },
                    summary: { kind: 'text', label: 'One-line summary', long: true, help: TOOLTIP_HELP },
                    quote: { kind: 'text', label: 'Quote', width: 'full' },
                    portrait: { kind: 'image', label: 'Portrait', help: 'The NPC’s card and page.' },
                    avatar: { kind: 'image', label: 'Avatar', help: 'Small round picture: lists, POI pages. Empty = the portrait.' },
                    home: { kind: 'ref', to: ['poi', 'district', 'settlement', 'country'], label: 'Where they are found', section: 'Where & ties' },
                    whereabouts: { kind: 'text', label: 'Whereabouts', section: 'Where & ties', help: 'When not a place on the site (another plane…).' },
                    species: { kind: 'text', label: 'Species', width: 'third' },
                    age: { kind: 'text', label: 'Age', width: 'third' },
                    gender: { kind: 'text', label: 'Gender', width: 'third' },
                    factions: { kind: 'refs', to: ['faction'], label: 'Factions', section: 'Where & ties' },
                    /* Campaigns the NPC belongs to, with the party's relation in each.
                       None listed = the NPC is part of every campaign, with "relation" below. */
                    campaigns: {
                        kind: 'objects', label: 'Campaigns', section: 'Campaigns', help: 'None listed = part of every campaign.', itemLabel: ['campaign', 'relation'], fields: {
                            campaign: { kind: 'ref', to: ['campaign'], label: 'Campaign', required: true },
                            relation: { kind: 'enum', enum: 'relation', label: 'Relation to the party' },
                        }
                    },
                    relation: { kind: 'enum', enum: 'relation', label: 'Default relation', section: 'Campaigns', help: 'Used when no campaign is listed above, or a listed one sets no relation.' },
                    biography: { kind: 'markdown', label: 'Biography', section: 'Biography' },
                    secrets: { kind: 'markdown', label: 'Secrets', private: true, section: 'DM only' },
                },
            },
            faction: {
                label: 'Faction', plural: 'Factions', icon: 'swords', group: 'People', workspace: 'cast',
                file: 'data/factions.json',
                page: 'factions.html?id={id}',
                autolink: true,
                sections: ['Essentials', 'Crest', 'Details', 'Relations', 'Affairs', 'Documents'],
                fields: {
                    stub: { kind: 'boolean', label: 'Stub', help: 'Named somewhere, not written up yet: not listed on the Factions page.' },
                    summary: { kind: 'text', label: 'One-line summary', long: true, help: TOOLTIP_HELP },
                    crestShape: { kind: 'enum', enum: 'crestShape', label: 'Shape', section: 'Crest', width: 'full', crestPick: 'shape' },
                    crestPattern: { kind: 'enum', enum: 'crestPattern', label: 'Pattern', section: 'Crest', width: 'full', crestPick: 'pattern', help: 'Divides the field in two colours. Not shown on a crest with no outline.' },
                    crestSymbol: { kind: 'enum', enum: 'crestSymbol', label: 'Symbol', section: 'Crest', width: 'full', crestPick: 'symbol', help: 'Used when there is no picture. None = the initials.', showIf: { key: 'crest', empty: true } },
                    crestColor: { kind: 'text', label: 'Colour', section: 'Crest', color: true, help: 'The field behind the symbol or picture.' },
                    crestColor2: { kind: 'text', label: 'Second colour', section: 'Crest', color: true, showIf: { key: 'crestPattern', set: true } },
                    crest: { kind: 'image', label: 'Your own picture', section: 'Crest', help: 'Takes the place of the symbol, inside the shape.' },
                    status: { kind: 'enum', enum: 'factionStatus', label: 'Default standing', section: 'Relations', help: 'Used when no campaign lists this faction in its allegiances, or a listed one sets no standing.' },
                    quote: { kind: 'text', label: 'Motto / quote', width: 'full' },
                    reputation: { kind: 'number', label: 'Reputation', section: 'Details', range: [0, 100], help: 'For your own notes (0–100): the page shows the label below.' },
                    reputationText: { kind: 'text', label: 'Reputation label', section: 'Details' },
                    base: { kind: 'text', label: 'Seat', section: 'Details' },
                    scale: { kind: 'text', label: 'Reach', section: 'Details' },
                    mo: { kind: 'text', label: 'Work', section: 'Details' },
                    threatLevel: { kind: 'enum', enum: 'threatLevel', label: 'Threat level', section: 'Details' },
                    allies: { kind: 'refs', to: ['faction'], label: 'Allies', section: 'Relations' },
                    rivals: { kind: 'refs', to: ['faction'], label: 'Rivals', section: 'Relations' },
                    assets: { kind: 'list', label: 'Resources', lines: true, section: 'Affairs' },
                    directives: { kind: 'list', label: 'Current orders', lines: true, section: 'Affairs' },
                    rumors: { kind: 'list', label: 'Rumors', lines: true, section: 'Affairs' },
                    intel: {
                        kind: 'objects', label: 'Letters, maps and people', section: 'Documents', itemLabel: ['type', 'title', 'name'], fields: {
                            type: { kind: 'enum', enum: 'intelKind', label: 'Kind', required: true },
                            seal: { kind: 'text', label: 'Seal letters', showIf: { key: 'type', is: ['note'] }, width: 'third' },
                            title: { kind: 'text', label: 'Title', showIf: { key: 'type', is: ['note', 'map'] } },
                            content: { kind: 'text', label: 'Text', long: true, showIf: { key: 'type', is: ['note'] } },
                            name: { kind: 'text', label: 'Name', showIf: { key: 'type', is: ['target'] } },
                            image: { kind: 'image', label: 'Picture', showIf: { key: 'type', is: ['map', 'target'] } },
                            description: { kind: 'text', label: 'Description', long: true, showIf: { key: 'type', is: ['target'] } },
                            tags: {
                                kind: 'objects', label: 'Tags', itemLabel: 'text', showIf: { key: 'type', is: ['target'] }, fields: {
                                    text: { kind: 'text', label: 'Text' },
                                    tone: { kind: 'enum', enum: 'tagTone', label: 'Colour' },
                                }
                            },
                        }
                    },
                },
            },

            /*-------------------------------------======= LIBRARY =======-------------------------------------*/
            /* A glossary term: lore, an object, a creature... that has no page of its own. Shown as a keyword (with its definition as tooltip) in the scriptorium. */
            lore: {
                label: 'Glossary term', plural: 'Glossary', icon: 'key', group: 'Library', workspace: 'codex',
                file: 'data/lore.json',
                autolink: true,
                fields: {
                    kind: { kind: 'enum', enum: 'loreKind', label: 'Kind', required: true, help: 'Sets the keyword’s colour.' },
                    definition: { kind: 'markdown', label: 'Definition', help: TOOLTIP_HELP + ' Markdown: **bold**, *italic*, [links](url)…' },
                },
            },
            tome: {
                label: 'Tome', plural: 'Tomes', icon: 'menu_book', group: 'Library', workspace: 'codex',
                file: 'data/tomes.json',
                page: 'tomes.html?id={id}',
                sections: ['Details', 'Cover', 'Front matter', 'Pages', 'Text', 'Pictures'],   // the tabs of admin_tools/book-studio.js; `part` cuts one in two or three
                fields: {
                    draft: { kind: 'boolean', label: 'Draft', help: 'Not shown on the site.' },
                    author: { kind: 'text', label: 'Author' },
                    kind: { kind: 'enum', enum: 'tomeKind', label: 'Book or scroll', required: true },
                    category: { kind: 'text', label: 'Category', help: 'The shelf filter.' },
                    item: { kind: 'ref', to: ['item'], label: 'Item card', help: 'Its card in the Vault, if it has one; the card shows the book as its picture. The link shows on both sides once the party has found the item.' },
                    coverDesign: { kind: 'enum', enum: 'bookDesign', label: 'Cover design', section: 'Cover', part: 'Design', width: 'full', coverPick: 'design' },
                    coverColour: { kind: 'text', label: 'Colours', section: 'Cover', part: 'Design', width: 'full', coverPick: 'colour', showIf: { key: 'coverDesign', set: true } },
                    coverArt: { kind: 'text', label: 'Artwork', section: 'Cover', part: 'Artwork', width: 'full', coverPick: 'art', showIf: { key: 'coverDesign', is: ['raven', 'gilt', 'pulp', 'brightend', 'botanical', 'cantoris', 'hanging'] } },
                    cover: { kind: 'image', label: 'Your own picture', section: 'Cover', part: 'Artwork', width: 'full', upload: 'images/bookcovers', help: 'A picture of the site, one from your computer, or a link (https://…). With no design it is the whole cover; Raven Press, Brightend Library, Cantoris Press and the Hanging scroll can take it as their artwork.', showIf: { key: 'kind', is: ['Book'], or: { key: 'coverDesign', is: ['hanging'] } } },
                    coverFilter: { kind: 'enum', enum: 'bookFilter', label: 'Monochrome filter', section: 'Cover', part: 'Artwork', width: 'half', help: 'Over your own picture. Empty = etched. A picture linked from a site that blocks reading gets the two-tone filter.', showIf: { key: 'coverDesign', is: ['brightend'] } },
                    coverCentred: { kind: 'boolean', label: 'Centred title', section: 'Cover', part: 'Lettering', showIf: { key: 'coverDesign', is: ['brightend'] } },
                    coverEmblem: { kind: 'enum', enum: 'bookEmblem', label: 'Emblem', section: 'Cover', part: 'Artwork', width: 'full', coverPick: 'emblem', showIf: { key: 'coverDesign', is: ['bands', 'runebridge', 'gilt', 'novel', 'pulp', 'chapbook', 'grimoire', 'cloth', 'plain', 'clasped', 'field', 'sealed', 'open', 'hand', 'charter', 'hanging'] } },
                    coverSigil: { kind: 'json', label: 'Sigil in its place', section: 'Cover', part: 'Artwork', coverPick: 'sigil', help: 'A circle of the Sigil Maker instead of the emblem (on the Grimoire: instead of the whole circle). The tome keeps its own copy.', showIf: { key: 'coverDesign', is: ['bands', 'runebridge', 'gilt', 'novel', 'pulp', 'chapbook', 'grimoire', 'cloth', 'plain', 'clasped', 'field', 'sealed', 'open', 'hand', 'charter', 'hanging'] } },
                    coverSymbols: { kind: 'enum', enum: 'bookSymbols', label: 'Symbols', section: 'Cover', part: 'Lettering', width: 'half', help: 'Empty = the press’s own signs (Athenæum), Elder Futhark (Grimoire), an old alphabet drawn by lot (scrolls).', showIf: { key: 'coverDesign', is: ['athenaeum', 'grimoire', 'sealed', 'open', 'hand', 'charter', 'hanging'] } },
                    coverWord: { kind: 'text', label: 'Spells', section: 'Cover', part: 'Lettering', width: 'half', help: 'Words written in the alphabet chosen beside. Empty = signs drawn by lot; on a scroll, its own text.', showIf: { key: 'coverDesign', is: ['athenaeum', 'grimoire', 'sealed', 'open', 'hand', 'charter', 'hanging'] } },
                    coverSubtitle: { kind: 'text', label: 'Subtitle', section: 'Cover', part: 'Lettering', width: 'half', showIf: { key: 'coverDesign', is: ['brightend', 'cantoris', 'pulp'] } },
                    coverSeries: { kind: 'text', label: 'Series line', section: 'Cover', part: 'Lettering', width: 'half', help: 'The collection. Empty = “Tales of the Weird” on a Brightend Library book, “The Copper Library” on a Pulp novel.', showIf: { key: 'coverDesign', is: ['brightend', 'pulp'] } },
                    spineText: { kind: 'text', label: 'Volume', section: 'Cover', part: 'Lettering', width: 'half', help: 'e.g. Vol. I (11 letters at most).', showIf: { key: 'coverDesign', is: ['athenaeum'] } },
                    coverFont: { kind: 'enum', enum: 'scrollFont', label: 'Title', section: 'Cover', part: 'Lettering', width: 'full', coverPick: 'font', showIf: { key: 'coverDesign', is: ['sealed', 'open', 'hand', 'charter', 'hanging'] } },
                    coverFade: { kind: 'enum', enum: 'scrollFade', label: 'Colours over time', section: 'Cover', part: 'Design', width: 'full', coverPick: 'fade', showIf: { key: 'coverDesign', is: ['sealed', 'open', 'hand', 'charter', 'hanging'] } },
                    coverWear: { kind: 'enum', enum: 'bookWear', label: 'Condition', section: 'Cover', part: 'Design', width: 'full', coverPick: 'wear' },
                    body: { kind: 'markdown', label: 'Text', section: 'Text', help: 'As long as you like. “# Title” starts a chapter on a new page, “## Title” a section, “### Title” a smaller one; “---” draws an ornament. A book with two chapters or more gets a table of contents. “[circle: Name]” or “[image: Name]” on a line of its own places a circle or an image from below. A reader’s marks: ==underlined==, ==red: underlined in red==, ~~crossed out~~, [note green: a note in the margin] (red, green, blue, violet, pencil). [^: Text] makes a footnote. Lines that start with | make a table: | a | b |, with |---|---| under its first row for a head. A numbered example, (1) and its words, takes a line of glosses under it, then a translation in ‘quotation marks’. “### Name” right under a chapter is its author.' },
                    circles: {
                        kind: 'objects', label: 'Magic circles', itemLabel: 'name', section: 'Pictures', part: 'Circles',
                        help: 'Circles of the Sigil Maker, drawn in the text. The tome keeps its own copy, without the seed or the folio’s words: players can read this file. One that the text does not place comes at its end.',
                        fields: {
                            name: { kind: 'text', label: 'Name', required: true, width: 'half', help: 'For the text: [circle: Name]. Players could find it in the site’s files, so give nothing away.' },
                            size: { kind: 'enum', enum: 'circleSize', label: 'Size', width: 'half' },
                            caption: { kind: 'text', label: 'Caption', width: 'full', help: 'Under the circle, in italics. Empty = none.' },
                            recipe: { kind: 'json', label: 'Circle', circlePick: true },
                            draws: { kind: 'boolean', label: 'Draws itself', help: 'Ring by ring, when a reader reaches it.' },
                        },
                    },
                    pagePaper: { kind: 'enum', enum: 'pagePaper', label: 'Paper', section: 'Pages', part: 'Paper', width: 'full', pagePick: 'paper', showIf: { key: 'kind', is: ['Book'] } },
                    pageWear: { kind: 'enum', enum: 'pageWear', label: 'Condition of the pages', section: 'Pages', part: 'Paper', width: 'full', pagePick: 'wear', showIf: { key: 'kind', is: ['Book'] } },
                    pageFont: { kind: 'enum', enum: 'pageFont', label: 'Writing', section: 'Pages', part: 'Writing', width: 'full', pagePick: 'font', showIf: { key: 'kind', is: ['Book', 'Scroll'] } },
                    pageSize: { kind: 'enum', enum: 'pageSize', label: 'Size', section: 'Pages', part: 'Writing', width: 'full', pagePick: 'seg', showIf: { key: 'kind', is: ['Book', 'Scroll'] } },
                    pageColumns: { kind: 'enum', enum: 'pageColumns', label: 'Columns', section: 'Pages', part: 'Writing', width: 'full', pagePick: 'seg', help: 'On a phone, always one.', showIf: { key: 'kind', is: ['Book'] } },
                    pageAlign: { kind: 'enum', enum: 'pageAlign', label: 'Lines', section: 'Pages', part: 'Writing', width: 'full', pagePick: 'seg', showIf: { key: 'kind', is: ['Book', 'Scroll'] } },
                    pageCaps: { kind: 'enum', enum: 'pageCaps', label: 'Drop caps', section: 'Pages', part: 'Drop caps', width: 'full', pagePick: 'caps', showIf: { key: 'kind', is: ['Book', 'Scroll'] } },
                    pageInitial: { kind: 'json', label: 'Illuminated initial', section: 'Pages', part: 'Drop caps', pagePick: 'initial', help: 'Drawn by Initialis (initialis.azlen.me), for the first letter of each chapter, A to Z. The first one is the site’s own.', showIf: { key: 'pageCaps', is: ['illuminated', '', undefined] } },   // (and only when the caps are illuminated, by choice or by the cover)
                    pageCapColour: { kind: 'text', color: true, chips: 'ink', label: 'Second colour', section: 'Pages', part: 'Drop caps', width: 'full', help: 'Of the drop caps, and of an ornate title.', showIf: { key: 'kind', is: ['Book', 'Scroll'] } },
                    pageBorder: { kind: 'enum', enum: 'pageBorder', label: 'Border', section: 'Pages', part: 'Paper', width: 'full', pagePick: 'border', showIf: { key: 'kind', is: ['Book'] } },
                    pageOrnament: { kind: 'enum', enum: 'pageOrnament', label: 'Ornament', section: 'Pages', part: 'Writing', width: 'full', pagePick: 'ornament', help: 'Where the text has “---”.', showIf: { key: 'kind', is: ['Book', 'Scroll'] } },
                    titleStyle: { kind: 'enum', enum: 'titleStyle', label: 'Title page', section: 'Front matter', part: 'Title page', width: 'full', pagePick: 'title', showIf: { key: 'kind', is: ['Book'] } },
                    titlePublisher: { kind: 'text', label: 'Publisher, town', section: 'Front matter', part: 'Title page', width: 'half', showIf: { key: 'kind', is: ['Book'] } },
                    titleDate: { kind: 'text', label: 'Date', section: 'Front matter', part: 'Title page', width: 'half', showIf: { key: 'kind', is: ['Book'] } },
                    titleEpigraph: { kind: 'text', long: true, label: 'Epigraph', section: 'Front matter', part: 'Title page', width: 'full', showIf: { key: 'kind', is: ['Book'] } },
                    titlePicture: { kind: 'image', label: 'Picture of the title page', section: 'Front matter', part: 'Title page', width: 'full', upload: 'images/books', help: 'In place of the ornament.', showIf: { key: 'kind', is: ['Book'] } },
                    ribbon: { kind: 'text', color: true, chips: 'ribbon', label: 'Ribbon', section: 'Pages', part: 'Paper', width: 'full', showIf: { key: 'kind', is: ['Book'] } },
                    endPattern: { kind: 'enum', enum: 'endPattern', label: 'Endpaper', section: 'Front matter', part: 'Endpaper', width: 'full', pagePick: 'end', help: 'The page inside the cover. Without one, a book with an ex-libris gets a combed marbled paper.', showIf: { key: 'kind', is: ['Book'] } },
                    endpaper: { kind: 'enum', enum: 'endpaper', label: 'Its colours', section: 'Front matter', part: 'Endpaper', width: 'full', pagePick: 'dye', showIf: { key: 'endPattern', set: true, or: { key: 'exlibris', set: true, or: { key: 'endpaper', set: true } } } },
                    exlibris: {
                        kind: 'object', label: 'Ex-libris', optional: true, start: { heading: 'Ex Libris' }, section: 'Front matter', part: 'Ex-libris', help: 'The label of its owner, pasted inside the cover.', showIf: { key: 'kind', is: ['Book'] },
                        fields: {
                            owner: { kind: 'text', label: 'Owner', width: 'half' },
                            heading: { kind: 'text', label: 'Heading', width: 'half', help: 'Empty = Ex Libris.' },
                            motto: { kind: 'text', label: 'Motto', width: 'full' },
                            hand: { kind: 'enum', enum: 'pageFont', label: 'Handwriting', width: 'full', pagePick: 'hand', help: 'Of the owner’s name.' },
                            paper: { kind: 'text', color: true, chips: 'label', label: 'Label', width: 'full' },
                            ink: { kind: 'text', color: true, chips: 'ink', label: 'Ink', width: 'full' },
                            emblem: { kind: 'enum', enum: 'bookEmblem', label: 'Emblem', width: 'full', coverPick: 'emblem' },
                            sigil: { kind: 'json', label: 'Sigil in its place', coverPick: 'sigil', help: 'A circle of the Sigil Maker instead of the emblem. The tome keeps its own copy, as the players see it.' },
                            picture: { kind: 'image', label: 'Or a picture', width: 'full', upload: 'images/books' },
                        },
                    },
                    stamps: {
                        kind: 'objects', label: 'Library stamps', itemLabel: ['line1', 'line2', 'top'], section: 'Front matter', part: 'Stamps', showIf: { key: 'kind', is: ['Book'] },
                        fields: {
                            top: { kind: 'text', label: 'Round the top', width: 'half' },
                            bottom: { kind: 'text', label: 'Round the bottom', width: 'half' },
                            line1: { kind: 'text', label: 'Middle, first line', width: 'half' },
                            line2: { kind: 'text', label: 'Middle, second line', width: 'half' },
                            colour: { kind: 'text', color: true, chips: 'stamp', label: 'Ink', width: 'full' },
                            shape: { kind: 'enum', enum: 'stampShape', label: 'Shape', width: 'full', pagePick: 'seg' },
                            place: { kind: 'enum', enum: 'stampPlace', label: 'Page', width: 'full', pagePick: 'seg' },
                        },
                    },
                    images: {
                        kind: 'objects', label: 'Images', itemLabel: 'name', section: 'Pictures', part: 'Images',
                        help: '“[image: Name]” on a line of its own in the text says on which page an image goes. One that the text does not place comes at its end.',
                        fields: {
                            name: { kind: 'text', label: 'Name', required: true, width: 'full', help: 'For the text: [image: Name].' },
                            src: { kind: 'image', label: 'Picture', required: true, width: 'full', upload: 'images/books' },
                            caption: { kind: 'text', label: 'Caption', width: 'full' },
                            size: { kind: 'enum', enum: 'imageSize', label: 'Size', width: 'full', pagePick: 'seg' },
                            spot: { kind: 'enum', enum: 'imageSpot', label: 'Place', width: 'full', pagePick: 'spot' },
                        },
                    },
                },
            },
            handout: {
                label: 'Handout', plural: 'Handouts', icon: 'contract', group: 'Library', workspace: 'codex',
                file: 'data/handouts.json',
                page: 'handouts.html',
                sections: ['Essentials', 'Picture & file'],
                fields: {
                    draft: { kind: 'boolean', label: 'Draft', help: 'Not shown on the site.' },
                    campaign: { kind: 'ref', to: ['campaign'], label: 'Campaign' },
                    category: { kind: 'text', label: 'Category', help: 'The filter of the Handouts page.' },
                    icon: { kind: 'text', label: 'Icon', icon: true, section: 'Picture & file', help: 'Material Symbols name.' },
                    foundAt: { kind: 'text', label: 'Where it was found' },
                    description: { kind: 'text', label: 'Description', long: true },
                    thumbnail: { kind: 'image', label: 'Card image', section: 'Picture & file' },
                    file: { kind: 'url', label: 'File to open', section: 'Picture & file', help: 'An image in the site’s folders, or a link.' },
                },
            },
            /* The cosmos (planes.html): the orrery. The Material Plane and its twin share
               the centre; overlays are moons on its rim; satellites are small moons around a plane on a circle; rings circle it; the planes of each circle orbit
               it (a circle turns as one, the farther the slower); planes beyond the circles
               are bands around everything; the plane between the planes is the field under
               them; demiplanes are cards under the orrery. */
            plane: {
                label: 'Plane', plural: 'Planes of Existence', navLabel: 'Planes', icon: 'blur_circular', group: 'Library', workspace: 'codex',
                file: 'data/planes.json',
                page: 'plane.html?id={id}',
                autolink: true,
                sections: ['Essentials', 'On the orrery', 'Look', 'Lore', 'Maps', 'Residents', 'Hidden'],
                fields: {
                    kind: { kind: 'enum', enum: 'planeKind', label: 'Kind', required: true, help: 'Where it sits on the orrery.' },
                    epithet: { kind: 'text', label: 'Epithet', help: 'Under its name in the panel.' },
                    summary: { kind: 'text', label: 'Summary', long: true, help: 'Shown in the panel when the plane is chosen (a demiplane: on its card).' },
                    circle: { kind: 'number', label: 'Circle', section: 'On the orrery', width: 'third', showIf: { key: 'kind', is: ['circle'] }, help: '1 = the circle nearest the centre. The planes of a circle turn together; the farther the circle, the slower.' },
                    angle: { kind: 'number', label: 'Position (degrees)', section: 'On the orrery', range: [0, 359], showIf: { key: 'kind', is: ['circle', 'beyond', 'satellite'] }, help: '0 = top, 90 = right, 180 = bottom, 270 = left. Where it starts (a plane beyond the circles: where its medallion sits on its band; a satellite: where it starts around its plane). Empty = spread evenly.' },
                    over: { kind: 'ref', to: ['plane'], label: 'Laid over', section: 'On the orrery', showIf: { key: 'kind', is: ['overlay'] }, help: 'A plane of the centre: its moon rests on the rim of that half (several on one half spread along it).' },
                    orbits: { kind: 'ref', to: ['plane'], label: 'Orbits', section: 'On the orrery', showIf: { key: 'kind', is: ['satellite'] }, help: 'A plane on a circle: the satellite turns around it, on a small path of its own. Hidden while that plane is sealed.' },
                    touchesAll: { kind: 'boolean', label: 'Touches every plane', section: 'On the orrery', showIf: { key: 'kind', is: ['beyond'] }, help: 'Hovered or chosen, threads of its colour run from its band to every plane.' },
                    anchor: { kind: 'ref', to: ['plane'], label: 'Anchored to', section: 'On the orrery', showIf: { key: 'kind', is: ['demiplane'] } },
                    roads: {
                        kind: 'objects', label: 'Roads', section: 'On the orrery', itemLabel: 'to',
                        help: 'Roads from this plane to planes on the circles (the Underworld: to Aran and to Tartarus). Hovered or chosen, they light up, souls flowing along them.',
                        fields: {
                            to: { kind: 'ref', to: ['plane'], label: 'To', required: true, width: 'half' },
                            colour: { kind: 'text', color: true, label: 'Colour', width: 'half', help: 'Empty = the colour of the plane it leads to.' },
                        },
                    },
                    way: { kind: 'text', label: 'Way in', long: true, section: 'On the orrery', showIf: { key: 'kind', is: ['demiplane'] }, help: 'On its card.' },
                    colour: { kind: 'text', color: true, label: 'Colour', section: 'Look', width: 'third', help: 'The rim, the icon, the band, the threads. Empty = gold.' },
                    icon: { kind: 'text', icon: true, label: 'Icon', section: 'Look', width: 'third', help: 'A Material Symbols name, until it has its own picture.' },
                    glow: { kind: 'boolean', label: 'Glow', section: 'Look', width: 'third', help: 'A halo of its colour around the medallion and the icon.' },
                    iconImage: { kind: 'image', label: 'Icon (your own picture)', section: 'Look', help: 'Replaces the Material icon. An SVG (black on a transparent background) is filled with the plane’s colour; another picture is shown as it is.' },
                    iconScale: { kind: 'number', label: 'Symbol size (%)', section: 'Look', range: [40, 160], emptyAt: 100, width: 'third', help: 'The symbol inside its medallion, everywhere it is drawn. 100 = the usual size; empty = 100.' },
                    iconX: { kind: 'number', label: 'Symbol left ↔ right', section: 'Look', range: [-30, 30], width: 'third', help: 'Moves the symbol inside its medallion, in % of the medallion. Negative = left. Empty = centred.' },
                    iconY: { kind: 'number', label: 'Symbol up ↕ down', section: 'Look', range: [-30, 30], width: 'third', help: 'In % of the medallion. Negative = up. Empty = centred.' },
                    look: { ...lookField('planeTheme', false), help: 'The plane’s own page (plane.html). Pick its theme, then change any part of it below (an empty field keeps the theme’s).' },
                    traits: {
                        kind: 'objects', label: 'Traits', section: 'Lore', itemLabel: 'label',
                        help: 'Short facts in a row under the title: Time, Magic, Danger… Your own labels.',
                        fields: {
                            label: { kind: 'text', label: 'Label', required: true, width: 'half' },
                            value: { kind: 'text', label: 'Value', width: 'half' },
                        },
                    },
                    body: { kind: 'markdown', label: 'Lore', section: 'Lore', help: 'The main text of the plane’s page.' },
                    ways: {
                        kind: 'objects', label: 'Ways in', section: 'Lore', itemLabel: 'text',
                        help: 'Portals, spells, places that lead there. Beside the lore.',
                        fields: {
                            icon: { kind: 'text', icon: true, label: 'Icon', width: 'third', help: 'Material Symbols name. Empty = door_open.' },
                            text: { kind: 'text', label: 'Text', long: true, required: true, help: 'Names of the site in it become links.' },
                        },
                    },
                    atlas: { kind: 'boolean', label: 'Shows the Grand Atlas', section: 'Maps', help: 'The world of Eraldom on this plane’s page: its map and its continents, leading to the Atlas (the Material Plane).' },
                    maps: {
                        kind: 'objects', label: 'Maps', section: 'Maps', itemLabel: 'name',
                        help: 'Maps of the plane, one tab each, in this order. Its places are pinned on them.',
                        fields: {
                            id: { kind: 'text', label: 'Id', required: true, width: 'half', help: 'Lowercase, no spaces (main, the-deep-wood…). Pins point to it: do not change it once pins are placed.' },
                            name: { kind: 'text', label: 'Name', required: true, width: 'half', help: 'On the map tab.' },
                            image: { kind: 'mapImage', label: 'Map image' },
                            note: { kind: 'text', label: 'Caption', long: true, help: 'Under the map until a pin is chosen.' },
                        },
                    },
                    places: {
                        kind: 'objects', label: 'Places', section: 'Maps', itemLabel: 'name',
                        help: 'Places that exist only on this plane, pinned on its maps. Their names (and other names) link to this page from the rest of the site, with a preview card.',
                        fields: {
                            name: { kind: 'text', label: 'Name', required: true, width: 'half' },
                            id: { kind: 'text', label: 'Id', width: 'half', help: 'Empty = made from the name. Links point to it: keep it once set.' },
                            aliases: { kind: 'list', label: 'Other names', help: 'They become links too.' },
                            pin: { kind: 'map', label: 'Pin', help: 'Choose the map, then place the pin on it.' },
                            image: { kind: 'image', label: 'Picture', help: 'On its card and its preview card.' },
                            summary: { kind: 'text', label: 'Summary', long: true, help: 'On its card and its preview card.' },
                            sealed: { kind: 'boolean', label: 'Sealed', help: 'Not drawn, and not linked, until a campaign learns it.' },
                            revealedIn: { kind: 'refs', to: ['campaign'], label: 'Learned in', showIf: { key: 'sealed', set: true } },
                        },
                    },
                    groups: {
                        kind: 'objects', label: 'Who dwells there', section: 'Residents', itemLabel: 'name',
                        help: 'The plane’s own people and powers, seen nowhere else on the site, in groups of your choosing (in this order). Their names link to this page, with a preview card.',
                        fields: {
                            name: { kind: 'text', label: 'Group', required: true, help: 'The Powers, the Courts…' },
                            desc: { kind: 'text', label: 'Description', long: true },
                            members: {
                                kind: 'objects', label: 'Members', itemLabel: ['name', 'deity'],
                                fields: {
                                    deity: { kind: 'ref', to: ['deity'], label: 'A god of the Pantheon', help: 'Its name, portrait, epithet and text come from its page in the Pantheon, and its name links there (its page then says where it dwells). Leave the fields below empty, or fill one to say it differently here.' },
                                    name: { kind: 'text', label: 'Name', width: 'half', help: 'Required, unless a god is chosen above.' },
                                    id: { kind: 'text', label: 'Id', width: 'half', help: 'Empty = made from the name. Links point to it: keep it once set.' },
                                    title: { kind: 'text', label: 'Title', width: 'half', help: 'Archfey, Warden of the Roots, Deity of…' },
                                    divine: { kind: 'boolean', label: 'A deity', width: 'half', help: 'Its links take the deities’ colour.' },
                                    aliases: { kind: 'list', label: 'Other names', help: 'They become links too.' },
                                    portrait: { kind: 'image', label: 'Portrait', help: 'Tall, like the NPC portraits.' },
                                    summary: { kind: 'text', label: 'Text', long: true, help: 'On its card and its preview card.' },
                                    sealed: { kind: 'boolean', label: 'Sealed', help: '“Not yet met” in the campaigns that have not met them, and not linked there.' },
                                    revealedIn: { kind: 'refs', to: ['campaign'], label: 'Met in', showIf: { key: 'sealed', set: true } },
                                },
                            },
                        },
                    },
                    links: { kind: 'refs', to: ['continent', 'country', 'settlement', 'district', 'poi', 'npc', 'faction', 'deity', 'creature', 'item', 'tome', 'handout', 'lore', 'session', 'event', 'plane'], label: 'Spoken of in', section: 'Lore', help: 'Shown in the panel, with their preview cards.' },
                    sealed: { kind: 'boolean', label: 'Sealed', section: 'Hidden', help: 'Unknown until a campaign learns it: on a circle or beyond them, a locked medallion with no name; elsewhere, not drawn at all; a demiplane, a sealed card.' },
                    revealedIn: { kind: 'refs', to: ['campaign'], label: 'Learned in', section: 'Hidden', showIf: { key: 'sealed', set: true } },
                },
            },
            creature: {
                label: 'Creature', plural: 'Bestiary', icon: 'pest_control', group: 'Library', workspace: 'codex',
                file: 'data/creatures.json',
                page: 'beast.html?id={id}',
                autolink: true,
                sections: ['Essentials', 'Stats', 'Lore', 'Field notes', 'Look'],
                fields: {
                    arcana: { kind: 'text', label: 'Arcana', help: 'e.g. I · THE GUARDIAN' },
                    specimenNo: { kind: 'text', label: 'Specimen number' },
                    location: { kind: 'text', label: 'Where it was met' },
                    image: { kind: 'image', label: 'Image' },
                    imageFocus: { kind: 'text', focus: true, label: 'Framing in the bestiary', showIf: { key: 'image', set: true }, help: 'The point the picture is centred and zoomed on, in the bestiary’s window (left → right, top → bottom). Empty = 50% 30%.' },
                    imageZoom: { kind: 'number', label: 'Zoom in the bestiary (%)', range: [100, 300], showIf: { key: 'image', set: true }, help: 'The picture fills the window; zoom in to frame it closer. Empty = 100.' },
                    threat: { kind: 'enum', enum: 'creatureThreat', label: 'Threat level', section: 'Stats' },
                    realm: { kind: 'text', label: 'Realm' },
                    phylogeny: { kind: 'text', label: 'Phylogeny' },
                    shortDesc: { kind: 'text', label: 'Short description', long: true, help: 'Bestiary card. Also the ' + TOOLTIP_HELP.toLowerCase() },
                    stats: {
                        kind: 'objects', label: 'Stat bars', section: 'Stats', itemLabel: 'label', fields: {
                            label: { kind: 'text', label: 'Stat' },
                            value: { kind: 'number', label: 'Value (0–100)', range: [0, 100] },
                        }
                    },
                    tags: { kind: 'list', label: 'Tags' },
                    habitats: { kind: 'list', label: 'Habitats' },
                    loreTitle: { kind: 'text', label: 'Lore title', section: 'Lore' },
                    body: { kind: 'markdown', label: 'Lore', section: 'Lore' },
                    behaviors: { kind: 'list', label: 'Behaviours', lines: true, section: 'Field notes' },
                    weaknesses: { kind: 'list', label: 'Weaknesses', lines: true, section: 'Field notes' },
                    drops: {
                        kind: 'objects', label: 'Harvestable parts', itemLabel: 'name', section: 'Field notes', fields: {
                            name: { kind: 'text', label: 'Name' },
                            type: { kind: 'text', label: 'Type' },
                            icon: { kind: 'text', label: 'Icon', icon: true },
                        }
                    },
                    scholarQuote: { kind: 'text', label: 'Scholar quote', long: true, section: 'Lore' },
                    scholarName: { kind: 'text', label: 'Scholar name', section: 'Lore' },
                    look: lookField('creatureTheme', false),
                },
            },
            /* A spell, shown as a card in the Spellbook (spellbook.html) and on the
               heroes' sheets (hero.html). Who knows it: campaign.sheets[].spells. */
            spell: {
                label: 'Spell', plural: 'Spellbook', icon: 'webhook', group: 'Library', workspace: 'codex',
                file: 'data/spells.json',
                page: 'spellbook.html?spell={id}', // opens the card, whatever campaign and hero are picked
                autolink: true,
                sections: ['Card', 'Description'],
                fields: {
                    level: { kind: 'number', label: 'Level', required: true, choices: [[0, 'Cantrip (C)'], [1, '1st'], [2, '2nd'], [3, '3rd'], [4, '4th'], [5, '5th'], [6, '6th'], [7, '7th'], [8, '8th'], [9, '9th']] },
                    school: { kind: 'enum', enum: 'spellSchool', label: 'School', required: true, help: 'Sets the card’s colour and symbols.' },
                    castingTime: { kind: 'text', label: 'Casting time', help: 'e.g. 1 action', width: 'third' },
                    range: { kind: 'text', label: 'Range', help: 'e.g. 60 ft', width: 'third' },
                    duration: { kind: 'text', label: 'Duration', help: 'e.g. Up to 1 minute', width: 'third' },
                    /* same order as on the card: V S M, Conc., Rit. */
                    verbal: { kind: 'boolean', label: 'Verbal (V)' },
                    somatic: { kind: 'boolean', label: 'Somatic (S)' },
                    material: { kind: 'boolean', label: 'Material (M)' },
                    concentration: { kind: 'boolean', label: 'Concentration' },
                    ritual: { kind: 'boolean', label: 'Ritual' },
                    materials: { kind: 'text', label: 'Material components', long: true, help: 'Shown when hovering the M.', showIf: { key: 'material', set: true } },
                    summary: { kind: 'text', label: 'One-line summary', long: true, help: 'The card in the grid.' },
                    body: { kind: 'markdown', label: 'Full description', section: 'Description', help: 'The opened card.' },
                },
            },
            /* A class feature, species trait or feat, written once and given to heroes
               in a campaign's Hero sheets (campaign.sheets[].features). Shown on the
               hero's sheet (hero.html): the Features tab, and “At the table” when it is
               used as an action, a bonus action, a reaction or takes longer. */
            feature: {
                label: 'Feature', plural: 'Features & feats', icon: 'stars', group: 'Library', workspace: 'codex',
                file: 'data/features.json',
                sections: ['Feature', 'Description'],
                fields: {
                    kind: { kind: 'enum', enum: 'featureKind', label: 'Kind', width: 'third', help: 'Groups it on the sheet. Empty = Other.' },
                    source: { kind: 'text', label: 'From', width: 'third', help: 'e.g. Warlock 2, Elf, Origin feat. Shown under the name.' },
                    activation: { kind: 'enum', enum: 'featureActivation', label: 'Used as', width: 'third', help: 'Empty = Passive. Everything but Passive is listed under “At the table”.' },
                    uses: { kind: 'text', label: 'Uses', help: 'e.g. 1 / Long Rest, 2 slots · 3rd level. Empty = unlimited. A hero’s sheet can say otherwise.' },
                    summary: { kind: 'text', label: 'One-line summary', long: true, help: 'Under the name in “At the table”.' },
                    body: { kind: 'markdown', label: 'Full text', section: 'Description', help: 'Shown when the feature is opened on the sheet.' },
                },
            },
            /* Shown as a loot card in the Artifact Vault (vault.html). Players see the items found in their campaign's sessions (session.loot) and the party's own (campaign.inventory). */
            item: {
                label: 'Item', plural: 'Items', icon: 'crown', group: 'Library', workspace: 'codex',
                file: 'data/items.json',
                page: 'vault.html?item={id}',
                autolink: true,   // only items found somewhere (else the Vault link leads nowhere)
                sections: ['Card', 'Description', 'Potion'],
                fields: {
                    image: { kind: 'image', label: 'Picture' },
                    type: { kind: 'text', label: 'Type', help: 'e.g. Wondrous item, Weapon (dagger)' },
                    rarity: { kind: 'enum', enum: 'itemRarity', label: 'Rarity', help: 'Sets the card’s colour.' },
                    cost: { kind: 'text', label: 'Cost', help: 'e.g. 50 gp', width: 'third' },
                    weight: { kind: 'text', label: 'Weight', help: 'e.g. 1 lb.', width: 'third' },
                    attunement: { kind: 'boolean', label: 'Requires attunement' },
                    attunedBy: { kind: 'ref', to: ['hero'], label: 'Attuned to' },
                    summary: { kind: 'text', label: 'One-line description', long: true, help: 'Front of the card.' },
                    body: { kind: 'markdown', label: 'Full description', section: 'Description', help: 'The opened card.' },
                    potion: { kind: 'json', label: 'Potion (recipe)', section: 'Potion', help: 'Draws the bottle on the card instead of a picture. Use “Brew a potion” in the previews panel rather than writing it here (its Words tab rewrites any text); empty it to go back to the picture.' },
                },
            },

            /*-------------------------------------======= CAMPAIGNS =======-------------------------------------*/
            campaign: {
                label: 'Campaign', plural: 'Campaigns', icon: 'auto_stories', group: 'Campaigns', workspace: 'chronicle',
                file: 'data/campaigns.json',
                page: 'scriptorium.html?campaign={id}',
                sections: ['Story', 'Quests', 'Party', 'Allegiances', 'Hero sheets'],
                fields: {
                    /* The scriptorium's Quests tab. A quest's leads are written in the sessions (session.futureLeads) */
                    quests: {
                        kind: 'objects', label: 'Quests', itemLabel: 'title', section: 'Quests', help: 'Their leads are written in the sessions, under “New leads”.', fields: {
                            title: { kind: 'text', label: 'Title', required: true },
                            status: { kind: 'enum', enum: 'questStatus', label: 'Kind', width: 'half' },
                            state: { kind: 'enum', enum: 'questState', label: 'Ended', width: 'half', help: 'Empty = still open. Done stamps the page “Fulfilled”.' },
                            closedIn: { kind: 'ref', to: ['session'], label: 'Ended in session', showIf: { key: 'state', set: true } },
                            description: { kind: 'text', label: 'Description', long: true },
                            people: { kind: 'refs', to: ['npc', 'hero'], label: 'People' },
                            places: { kind: 'refs', to: ['poi', 'district', 'settlement', 'country', 'continent', 'plane'], label: 'Places' },
                            id: { kind: 'text', label: 'Id', auto: true },
                        }
                    },
                    partyName: { kind: 'text', label: 'Party name', section: 'Party', help: 'Empty = the campaign’s name.' },
                    party: { kind: 'refs', to: ['hero'], label: 'Heroes', section: 'Party' },
                    funds: {
                        kind: 'object', label: 'Party funds', section: 'Party', fields: {
                            gold: { kind: 'number', label: 'Gold' },
                            silver: { kind: 'number', label: 'Silver' },
                            copper: { kind: 'number', label: 'Copper' },
                        }
                    },
                    inventory: { kind: 'refs', to: ['item'], label: 'Shared inventory', section: 'Party', help: 'Besides the loot of the sessions. What no hero carries (Hero sheets) is in the Party Stash.' },
                    standings: {
                        kind: 'objects', label: 'Factions of this campaign', section: 'Allegiances', help: 'A faction listed in no campaign is part of all of them. Shown on the Heroes page.', itemLabel: ['faction', 'status'], fields: {
                            faction: { kind: 'ref', to: ['faction', 'poi'], label: 'Faction (or place)' },
                            status: { kind: 'enum', enum: 'factionStatus', label: 'Standing' },
                        }
                    },
                    /* Each hero's sheet in THIS campaign (a hero can be in two campaigns, at
                       different levels): shown on the Heroes page and the hero's own page
                       (hero.html). Initiative, proficiency, spell save DC and attack are worked
                       out from the level and the scores (scripts/hero-sheet.js). */
                    sheets: {
                        kind: 'objects', label: 'Hero sheets', itemLabel: 'hero', section: 'Hero sheets', help: 'One per hero of the party: what players look up at the table.', fields: {
                            hero: { kind: 'ref', to: ['hero'], label: 'Hero', required: true, help: 'One of the party.' },
                            level: { kind: 'number', label: 'Level', width: 'quarter' },
                            classLine: { kind: 'text', label: 'Species and class', width: 'half', help: 'Empty = the hero’s own (Identity).' },
                            spellAbility: { kind: 'enum', enum: 'spellAbility', label: 'Spellcasting ability', width: 'quarter', help: 'Gives the spell save DC and attack. Empty = none.' },
                            stats: {
                                kind: 'object', label: 'Statistics', fields: {
                                    ac: { kind: 'number', label: 'Armour class', width: 'third' },
                                    hp: { kind: 'number', label: 'Hit points (max)', width: 'third' },
                                    speed: { kind: 'number', label: 'Speed (ft.)', width: 'third' },
                                    initiative: { kind: 'number', label: 'Initiative bonus', width: 'third', help: 'Empty = the DEX modifier.' },
                                    str: { kind: 'number', label: 'STR', width: 'third' },
                                    dex: { kind: 'number', label: 'DEX', width: 'third' },
                                    con: { kind: 'number', label: 'CON', width: 'third' },
                                    int: { kind: 'number', label: 'INT', width: 'third' },
                                    wis: { kind: 'number', label: 'WIS', width: 'third' },
                                    cha: { kind: 'number', label: 'CHA', width: 'third' },
                                }
                            },
                            attacks: {
                                kind: 'objects', label: 'Attacks', help: 'Weapons and other attacks, listed first under Action in “At the table”.', fields: {
                                    name: { kind: 'text', label: 'Attack', required: true },
                                    hit: { kind: 'text', label: 'To hit', help: 'e.g. +7' },
                                    damage: { kind: 'text', label: 'Damage', help: 'e.g. 1d12 + 4 slashing' },
                                    range: { kind: 'text', label: 'Range' },
                                    notes: { kind: 'text', label: 'Notes', help: 'Properties, mastery…' },
                                }
                            },
                            spells: { kind: 'refs', to: ['spell'], label: 'Spells known' },
                            features: {
                                kind: 'objects', label: 'Features & feats', help: 'Pick one from the library, or “New” to write it now.', fields: {
                                    feature: { kind: 'ref', to: ['feature'], create: true, label: 'Feature', required: true },
                                    uses: { kind: 'text', label: 'Uses (this hero)', help: 'Empty = the feature’s own.' },
                                }
                            },
                            inventory: {
                                kind: 'objects', label: 'Carries', help: 'Each line: an item card of the Vault, or plain text (“Hempen rope”).', fields: {
                                    item: { kind: 'ref', to: ['item'], label: 'Item card' },
                                    text: { kind: 'text', label: 'Or plain text' },
                                    qty: { kind: 'text', label: 'Quantity', help: 'e.g. ×3, 30 ft' },
                                }
                            },
                        }
                    },
                    /* The full story, one chapter per arc (the scriptorium's “The Full Story” tab).
                       Each passage is a stretch of text; its sessions become the note in its margin,
                       which opens the first of them. */
                    chapters: {
                        kind: 'objects', label: 'Chapters', itemLabel: 'arc', section: 'Story', help: 'One per arc, oldest first. The arc must be written as in the sessions.', fields: {
                            arc: { kind: 'text', label: 'Arc', required: true },
                            passages: {
                                kind: 'objects', label: 'Passages', help: 'In reading order: a paragraph or a few.', fields: {
                                    text: { kind: 'markdown', label: 'Text' },
                                    sessions: { kind: 'refs', to: ['session'], label: 'Told in sessions', help: 'The note in the margin. None = no note.' },
                                }
                            },
                        }
                    },
                },
            },
            session: {
                label: 'Session', plural: 'Sessions', icon: 'history_edu', group: 'Campaigns', workspace: 'chronicle',
                file: 'data/sessions.json',
                page: 'scriptorium.html?session={id}',
                /* Newest first everywhere (store.all('session')), whatever the order in the file: grouped by campaign, highest number first. */
                order: { within: 'campaign', by: 'number', desc: true },
                sections: ['Overview', 'People & places', 'Loot & leads', 'Transcript'],   // the long transcript last: the rest is filled in first
                fields: {
                    campaign: { kind: 'ref', to: ['campaign'], label: 'Campaign', required: true },
                    number: { kind: 'number', label: 'Session number', required: true, help: 'Sets the order (highest = latest); not shown.' },
                    date: { kind: 'worlddate', label: 'In-world date', help: 'Empty = unknown: the timeline puts the session between its neighbours.' },
                    region: { kind: 'text', label: 'Region', suggest: true },
                    arc: { kind: 'text', label: 'Arc', suggest: true, help: 'Sessions with the same arc form a chapter: write it exactly as in the campaign’s Chapters (the arcs already used are offered).' },
                    summary: { kind: 'text', label: 'Summary', long: true },
                    places: { kind: 'refs', to: ['poi', 'district', 'settlement', 'country', 'continent', 'plane'], planePlaces: true, label: 'Places visited', section: 'People & places', help: 'Planes, demiplanes and the places of a plane too (shown as “Place · <plane>”; choosing one gives it a fixed id). On the Journey they are listed under “Off the map”.' },
                    otherPlaces: { kind: 'list', label: 'Places with no page', section: 'People & places' },
                    npcs: {
                        kind: 'objects', label: 'NPCs met', itemLabel: 'npc', section: 'People & places', fields: {
                            npc: { kind: 'ref', to: ['npc'], label: 'NPC' },
                            sentiment: { kind: 'enum', enum: 'sentiment', label: 'How it went' },
                        }
                    },
                    loot: { kind: 'refs', to: ['item'], label: 'Loot obtained', section: 'Loot & leads' },
                    accomplished: { kind: 'list', label: 'Things accomplished', lines: true, section: 'Loot & leads' },
                    leadsPursued: { kind: 'list', label: 'Leads pursued', lines: true, section: 'Loot & leads' },
                    /* A lead is settled in a later session: the form of that session writes `state`, `settledIn` and `outcome` here */
                    futureLeads: {
                        kind: 'objects', label: 'New leads', itemLabel: 'text', section: 'Loot & leads', leads: true, help: 'What the party could look into next, and the quest it belongs to.', fields: {
                            text: { kind: 'text', label: 'Lead', required: true },
                            quest: { kind: 'text', label: 'Quest' },
                            state: { kind: 'enum', enum: 'questState', label: 'Ended' },
                            settledIn: { kind: 'ref', to: ['session'], label: 'Settled in session' },
                            outcome: { kind: 'text', label: 'What came of it' },
                        }
                    },
                    keywords: { kind: 'list', label: 'Search keywords' },
                    body: { kind: 'markdown', label: 'Transcript', section: 'Transcript' },
                    /* The scriptorium's “Previously on…” card shows the latest session's recap
                       (else its summary), its future leads and its finds. */
                    recap: { kind: 'markdown', label: 'Previously on…', section: 'Overview', help: 'A short recap to read aloud at the start of the next session. Empty = the summary.' },
                    /* Lines said at the table: in the folio, and one at random under the scriptorium's title */
                    quotes: {
                        kind: 'objects', label: 'Memorable quotes', itemLabel: ['by', 'name'], section: 'Transcript', fields: {
                            text: { kind: 'text', label: 'Quote', long: true, required: true },
                            by: { kind: 'ref', to: ['hero', 'npc'], label: 'Said by', help: 'A hero or an NPC (their portrait is shown).' },
                            name: { kind: 'text', label: 'Or any name', help: 'When no hero or NPC said it (a creature, a player…).', showIf: { key: 'by', empty: true } },
                        }
                    },
                    handouts: { kind: 'refs', to: ['handout'], label: 'Handouts received', section: 'Loot & leads' },
                },
            },
            /* The Book of Days (timeline.html), the timeline: the world's history. Sessions take their place on it too, by
               their own date. An event marked `sealed` is hidden history: a sealed page until a campaign
               lists it in `revealedIn` (store.revealed), like the Elder gods. */
            event: {
                label: 'Event', plural: 'The Book of Days', navLabel: 'Book of Days', icon: 'hourglass_top', group: 'Campaigns', workspace: 'chronicle',
                file: 'data/events.json',
                page: 'timeline.html?event={id}',
                sections: ['Essentials', 'When', 'Look', 'Lore', 'Hidden history'],
                fields: {
                    kind: { kind: 'enum', enum: 'eventKind', label: 'Shown as', help: 'Empty = an event.' },
                    summary: { kind: 'text', label: 'Summary', long: true, help: 'Always shown on the timeline.' },
                    oldDays: { kind: 'boolean', label: 'In the Old Days', section: 'When', help: 'Before the first year: no date, only an order.' },
                    order: { kind: 'number', label: 'Order in the Old Days', section: 'When', showIf: { key: 'oldDays', set: true }, help: '1 = the oldest.' },
                    date: { kind: 'worlddate', label: 'Date', section: 'When', showIf: { key: 'oldDays', empty: true }, help: 'A year is enough. Tick “about” for “c. 993 LF”. With a month and a day, it is on the calendar.' },
                    yearly: { kind: 'boolean', label: 'Remembered every year', section: 'When', showIf: { key: 'oldDays', empty: true }, help: 'An anniversary: on the calendar on its day every year after it, not only in its year.' },
                    end: { kind: 'worlddate', label: 'Until', section: 'When', showIf: { key: 'oldDays', empty: true }, help: 'For a war, a reign, an age… Empty = a single moment.' },
                    lasts: { kind: 'text', label: 'Lasted', section: 'When', width: 'third', showIf: { key: 'end', set: true }, help: 'In words (“3 years”). Empty = worked out from the dates.' },
                    colour: { kind: 'text', color: true, label: 'Colour', section: 'Look', width: 'third', help: 'Its panel, its icon and the line of light around it. Empty = gold (a major event: red).' },
                    icon: { kind: 'text', icon: true, label: 'Icon', section: 'Look', width: 'third', help: 'A Material Symbols name (swords, castle, skull…), on the line in place of the star.' },
                    iconImage: { kind: 'image', label: 'Icon (your own picture)', section: 'Look', help: 'Replaces the Material icon. An SVG is tinted in the event’s colour; another picture is shown as it is.' },
                    body: { kind: 'markdown', label: 'Lore', section: 'Lore', help: 'Shown when the event is opened.' },
                    image: { kind: 'image', label: 'Picture', section: 'Lore', help: 'Optional, shown when the event is opened.' },
                    links: { kind: 'refs', to: ['continent', 'country', 'settlement', 'district', 'poi', 'npc', 'faction', 'deity', 'creature', 'item', 'tome', 'lore'], label: 'Linked', section: 'Lore', help: 'Shown when the event is opened, with their preview cards.' },
                    sealed: { kind: 'boolean', label: 'Hidden history', section: 'Hidden history', help: 'A sealed page on the timeline until a campaign learns it.' },
                    revealedIn: { kind: 'refs', to: ['campaign'], label: 'Learned in', section: 'Hidden history', showIf: { key: 'sealed', set: true } },
                },
            },
            /* Celebrations that come back every year, on the Book of Days' Calendar tab and the
               homepage's “Today in Eraldom” card. `campaigns` empty = known in every campaign. */
            festival: {
                label: 'Festival', plural: 'Festivals', icon: 'celebration', group: 'Campaigns', workspace: 'chronicle',
                file: 'data/festivals.json',
                page: 'timeline.html?view=calendar&festival={id}',
                sections: ['Essentials', 'When', 'Lore'],
                fields: {
                    kind: { kind: 'enum', enum: 'festivalKind', label: 'Kind', help: 'Empty = a festival.' },
                    summary: { kind: 'text', label: 'Summary', long: true, help: 'Shown on the calendar and on the homepage card.' },
                    on: { kind: 'worlddate', yearly: true, label: 'Every year on', section: 'When', required: true },
                    days: { kind: 'number', label: 'Lasts (days)', section: 'When', width: 'third', help: 'Empty = one day.' },
                    body: { kind: 'markdown', label: 'Lore', section: 'Lore', help: 'Shown when the day is chosen on the calendar.' },
                    deity: { kind: 'ref', to: ['deity'], label: 'In honour of', section: 'Lore' },
                    places: { kind: 'refs', to: ['continent', 'country', 'settlement', 'district', 'poi'], label: 'Where', section: 'Lore', help: 'Empty = everywhere.' },
                    campaigns: { kind: 'refs', to: ['campaign'], label: 'Known in', section: 'Lore', help: 'Empty = every campaign.' },
                },
            },
            hero: {
                label: 'Hero', plural: 'Heroes', icon: 'local_fire_department', group: 'Campaigns', workspace: 'cast',
                file: 'data/heroes.json',
                page: 'hero.html?id={id}',
                /* Level, statistics, spells, features and what the hero carries depend on
                   the campaign: they are in the campaign's Hero sheets (campaign.sheets). */
                sections: ['Identity', 'Backstory', 'Secret'],
                fields: {
                    raceClass: { kind: 'text', label: 'Species and class', help: 'A campaign’s Hero sheet can say otherwise.' },
                    background: { kind: 'text', label: 'Background' },
                    avatar: { kind: 'image', label: 'Avatar' },
                    quote: { kind: 'text', label: 'Quote', width: 'full' },
                    backstory: { kind: 'text', label: 'Backstory', long: true, section: 'Backstory' },
                    personalGoal: { kind: 'text', label: 'Personal goal', section: 'Backstory', width: 'full' },
                    factions: { kind: 'refs', to: ['faction'], label: 'Factions' },
                    secret: { kind: 'markdown', label: 'Secret', private: true, section: 'Secret', help: 'Revealed on the Heroes page to whoever types the password.' },
                    password: { kind: 'text', label: 'Password', private: true, section: 'Secret', help: 'Capitals don’t matter.' },
                    sealedSecret: { kind: 'sealed', from: 'secret', password: 'password', label: 'Published copy', section: 'Secret' },
                },
            },

            /*-------------------------------------======= MARKETS =======-------------------------------------*/
            /* Taverns, shops and temples are POIs with a tavern / shop / temple block.
               These are the shared pools and catalogues they draw from. */
            menuItem: {
                label: 'Menu item', plural: 'Tavern menu pool', icon: 'restaurant', group: 'Markets', workspace: 'tables',
                file: 'data/menu-items.json',
                columns: ['category', 'desc', 'basePrice', 'minTier', 'maxTier', 'tags'],
                fields: {
                    category: { kind: 'enum', enum: 'menuCategory', label: 'Category', required: true },
                    desc: { kind: 'text', label: 'Description', width: 'full' },
                    basePrice: { kind: 'number', label: 'Base price (cp)', short: 'Price', required: true, help: '× the tavern’s tier.' },
                    minTier: { kind: 'enum', enum: 'tavernTier', label: 'From tier', short: 'From', required: true, help: 'The cheapest tavern that serves it.' },
                    maxTier: { kind: 'enum', enum: 'tavernTier', label: 'Up to tier', short: 'Up to', required: true, help: 'The finest tavern that serves it.' },
                    tags: { kind: 'list', label: 'Tags', help: 'Taverns can require or exclude tags.' },
                },
            },
            service: {
                label: 'Tavern service', plural: 'Tavern services', icon: 'bed', group: 'Markets', workspace: 'tables',
                file: 'data/services.json',
                columns: ['desc', 'basePrice', 'unit'],
                fields: {
                    desc: { kind: 'text', label: 'Description', width: 'full' },
                    basePrice: { kind: 'number', label: 'Base price (cp)', short: 'Price', required: true, help: '× the tavern’s tier.' },
                    unit: { kind: 'text', label: 'Unit', help: 'per night, each…' },
                },
            },
            /* The shared shop pool: a shop shows N seeded goods per shelf, among those its
               kind, tier and tags allow (price = basePrice x tier multiplier x markup). */
            shopGood: {
                label: 'Shop good', plural: 'Shop goods pool', icon: 'storefront', group: 'Markets', workspace: 'tables',
                file: 'data/shop-goods.json',
                columns: ['category', 'desc', 'basePrice', 'unit', 'minTier', 'maxTier', 'tags'],
                fields: {
                    category: { kind: 'enum', enum: 'shopCategory', label: 'Shelf', required: true },
                    desc: { kind: 'text', label: 'Description', width: 'full' },
                    basePrice: { kind: 'number', label: 'Base price (cp)', short: 'Price', required: true, help: '× the shop’s tier and price level.' },
                    unit: { kind: 'text', label: 'Unit', help: 'each, 50 ft, 20 arrows…' },
                    minTier: { kind: 'enum', enum: 'tavernTier', label: 'From tier', short: 'From', required: true, help: 'The cheapest shop that stocks it.' },
                    maxTier: { kind: 'enum', enum: 'tavernTier', label: 'Up to tier', short: 'Up to', required: true, help: 'The finest shop that stocks it.' },
                    tags: { kind: 'list', label: 'Tags', help: 'illicit = only fences sell it.' },
                },
            },

            /*-------------------------------------======= FAITH =======-------------------------------------*/
            /* The Pantheon (pantheon.html) groups the gods by `tier`; each opens its own page
               (deity.html). Elder gods stay sealed (no name, no page, no keyword link) until
               a campaign lists them in `revealedIn`. Card frames: scripts/deity-card.js. */
            deity: {
                label: 'Deity', plural: 'Pantheon', icon: 'brightness_7', group: 'Faith', workspace: 'cast',
                file: 'data/deities.json',
                page: 'deity.html?id={id}',
                autolink: true,   // sealed Elder gods excepted (store.revealed)
                sections: ['Essentials', 'Card', 'Lore', 'Artifact'],
                fields: {
                    tier: { kind: 'enum', enum: 'deityTier', label: 'Tier', help: 'The section of the Pantheon and the card’s frame.' },
                    epithet: { kind: 'text', label: 'Epithet', help: 'The Lady of Ashes…' },
                    summary: { kind: 'text', label: 'One-line summary', long: true, help: TOOLTIP_HELP },
                    domains: { kind: 'list', label: 'Domains / portfolio', help: 'The card shows the first three.' },
                    alignment: { kind: 'text', label: 'Alignment' },
                    portrait: { kind: 'image', label: 'Portrait', section: 'Card', help: 'Full body, upright 2:3.' },
                    portraitFocus: { kind: 'text', label: 'Portrait framing', section: 'Card', focus: true, help: 'The point the zoom centres on (left → right, top → bottom). Empty = 50% 30%.' },
                    portraitZoom: { kind: 'number', label: 'Portrait zoom (%)', section: 'Card', range: [100, 300], help: 'The portrait fills the window exactly: zoom in to frame it. Empty = 100 (whole portrait).' },
                    symbol: { kind: 'image', label: 'Holy symbol', section: 'Card', help: 'A transparent PNG, shown in the medallion.' },
                    symbolText: { kind: 'text', label: 'Holy symbol (description)', section: 'Lore' },
                    icon: { kind: 'text', label: 'Medallion icon', icon: true, section: 'Card', help: 'When there is no symbol image (Material Symbols name).', showIf: { key: 'symbol', empty: true } },
                    colour: { kind: 'text', label: 'Colour', color: true, section: 'Card', help: 'The card’s gems and glow.' },
                    worshippers: { kind: 'text', label: 'Typical worshippers', long: true, section: 'Lore' },
                    body: { kind: 'markdown', label: 'Lore', section: 'Lore' },
                    artifact: { kind: 'ref', to: ['item'], label: 'Artifact', section: 'Artifact', help: 'An item: told as a legend on this page; in the Vault only once a party finds it.' },
                    artifactLegend: { kind: 'markdown', label: 'The artifact’s legend', section: 'Artifact', showIf: { key: 'artifact', set: true } },
                    revealedIn: { kind: 'refs', to: ['campaign'], label: 'Revealed in', help: 'Campaigns where the party has learned of this Elder god. None = sealed everywhere.', showIf: { key: 'tier', is: ['elder'] } },
                },
            },
            templeService: {
                label: 'Temple service', plural: 'Temple services', icon: 'healing', group: 'Faith', workspace: 'tables',
                file: 'data/temple-services.json',
                columns: ['category', 'desc', 'basePrice', 'unit'],
                fields: {
                    category: { kind: 'enum', enum: 'templeCategory', label: 'Kind', required: true },
                    desc: { kind: 'text', label: 'Description', width: 'full' },
                    basePrice: { kind: 'number', label: 'Base price (cp)', short: 'Price', required: true, help: '× the temple’s wealth.' },
                    unit: { kind: 'text', label: 'Unit', help: 'per casting, each…' },
                    piece: { kind: 'enum', enum: 'offeringPiece', label: 'On the altar', showIf: { key: 'category', is: ['offerings'] }, help: 'What it looks like on a temple’s altar. Empty = coins.' },
                },
            },
            /* What "Pray" at a temple can grant: drawn once per market code, per browser. */
            blessing: {
                label: 'Blessing', plural: 'Blessings', icon: 'volunteer_activism', group: 'Faith', workspace: 'tables',
                file: 'data/blessings.json',
                columns: ['text', 'effect', 'deities'],
                fields: {
                    text: { kind: 'text', label: 'What the worshipper feels or sees', short: 'What it feels like', long: true, required: true, help: 'Shown to the player.' },
                    effect: { kind: 'text', label: 'Effect in play', width: 'full', help: 'Optional; shown under the text.' },
                    deities: { kind: 'refs', to: ['deity'], label: 'Only at the temples of', short: 'Only at', help: 'None = any temple.' },
                },
            },

            /*-------------------------------------======= TOWN LIFE =======-------------------------------------*/
            /* Heard in every tavern at or under `where`: a settlement's rumour is heard in
               all its taverns, a POI's only there. Players draw them by buying a round. */
            rumour: {
                label: 'Rumour', plural: 'Rumours', icon: 'record_voice_over', group: 'Town life', workspace: 'chronicle',
                file: 'data/rumours.json',
                sections: ['Rumour', 'DM only'],
                fields: {
                    where: { kind: 'ref', to: ['poi', 'district', 'settlement', 'country', 'continent'], label: 'Heard in the taverns of', required: true, help: 'A tavern, or any place above it (all its taverns).' },
                    campaigns: { kind: 'refs', to: ['campaign'], label: 'Campaigns', help: 'None = every campaign.' },
                    text: { kind: 'text', label: 'The rumour', long: true, required: true, help: 'As the players hear it.' },
                    source: { kind: 'text', label: 'Who tells it', suggest: true, help: 'A drunk sailor, the barmaid… Shown to the players under the rumour. In a tavern’s record, a point of its picture can be kept for them.' },
                    truth: { kind: 'enum', enum: 'rumourTruth', label: 'Truth', private: true, section: 'DM only' },
                    note: { kind: 'text', label: 'DM note', long: true, private: true, section: 'DM only' },
                },
            },
            /* A post on a notice board: the settlement's (town board) or a POI's. */
            notice: {
                label: 'Notice', plural: 'Notice boards', icon: 'push_pin', group: 'Town life', workspace: 'chronicle',
                file: 'data/notices.json',
                sections: ['Notice', 'Text'],
                fields: {
                    where: { kind: 'ref', to: ['settlement', 'poi'], label: 'Pinned on the board of', required: true },
                    campaigns: { kind: 'refs', to: ['campaign'], label: 'Campaigns', help: 'None = every campaign.' },
                    kind: { kind: 'enum', enum: 'noticeKind', label: 'Kind', required: true, help: 'Sets the look.' },
                    status: { kind: 'enum', enum: 'noticeStatus', label: 'Status', help: 'Empty = open. Taken or done: stamped, moved to the end.' },
                    body: { kind: 'markdown', label: 'Text of the notice', section: 'Text' },
                    reward: { kind: 'text', label: 'Reward / pay' },
                    issuer: { kind: 'ref', to: ['npc', 'faction', 'poi', 'deity'], label: 'Posted by' },
                    issuerText: { kind: 'text', label: 'Signature', help: 'When the poster is not on the site, or as a signature.' },
                    posted: { kind: 'text', label: 'Posted on', help: 'In-world date.' },
                    image: { kind: 'image', label: 'Picture', help: 'Wanted posters…' },
                },
            },

            /*-------------------------------------======= DIVINATION =======-------------------------------------*/
            /* A POI with a divination block offers practices. A card practice draws from a
               deck into a spread the player picks; an omen practice draws one sign of the night sky from its
               own pool. One reading of each practice per player, per seer, per day (kept in the browser).
               A prophecy is a reading fixed by the DM: the next reading at its POI, in its
               campaign, is that one instead of a random draw. Scripts: scripts/divination.js
               (draws), scripts/fortune-card.js (the seer's table, styles/fortune-card.css) and
               scripts/night-sky.js. */
            practice: {
                label: 'Practice', plural: 'Practices', icon: 'visibility', group: 'Divination', workspace: 'tables',
                file: 'data/practices.json',
                columns: ['method', 'desc', 'basePrice', 'unit', 'deck', 'pieceSet', 'spreads'],
                fields: {
                    method: { kind: 'enum', enum: 'divinationMethod', label: 'Method', required: true },
                    desc: { kind: 'text', label: 'Description', width: 'full', help: 'Under its name on the Readings tab.' },
                    basePrice: { kind: 'number', label: 'Base price (cp)', short: 'Price', help: '× the seer’s wealth. Empty = “Donation”.' },
                    unit: { kind: 'text', label: 'Unit', help: 'per reading, per question…' },
                    icon: { kind: 'text', label: 'Icon', icon: true, help: 'Material Symbols name, in the dashboard’s lists.' },
                    deck: { kind: 'ref', to: ['deck'], label: 'Deck', help: 'The cards it draws from.', showIf: { key: 'method', is: ['cards'] } },
                    spreads: { kind: 'refs', to: ['spread'], label: 'Spreads offered', short: 'Spreads', help: 'The player picks one. None = every spread.', showIf: { key: 'method', is: ['cards'] } },
                    /* Cast practices: pieces of a set thrown on a round cloth whose rings say what they speak of */
                    pieceSet: { kind: 'ref', to: ['pieceSet'], label: 'Piece set', help: 'The stones (or bones) it throws.', showIf: { key: 'method', is: ['cast'] } },
                    castCount: { kind: 'number', label: 'Pieces cast', help: 'Taken at random from the set. Empty = the whole set.', showIf: { key: 'method', is: ['cast'] } },
                    clothColour: { kind: 'text', label: 'Cloth colour', color: true, help: 'The cloth under the cards and the stones, or the hide under the bones. Each seer (POI) can set its own. Empty = deep violet, or raw hide.', showIf: { key: 'method', is: ['cards', 'cast'] } },
                    clothImage: { kind: 'image', label: 'Cloth texture', help: 'Optional, square; laid over the cloth.', showIf: { key: 'method', is: ['cards', 'cast'] } },
                    ringColour: { kind: 'text', label: 'Embroidery colour', color: true, help: 'The thread and the fringe of the cloth, the paint on the hide. Empty = gold, or ochre red.', showIf: { key: 'method', is: ['cards', 'cast'] } },
                    rings: {
                        kind: 'objects', label: 'The cloth’s rings', itemLabel: 'name', showIf: { key: 'method', is: ['cast'] },
                        help: 'From the centre outwards, equal widths. Empty = The heart / Near / Far.',
                        fields: {
                            name: { kind: 'text', label: 'Name', required: true, help: 'Said before the cast, and over each piece read.' },
                            desc: { kind: 'text', label: 'What it speaks of', help: 'what is, what draws close…' },
                            frames: { kind: 'list', label: 'How the seer reads a piece here', lines: true, help: 'One per line; one is chosen. {essence}, {card} = the piece’s name.' },
                        },
                    },
                    openings: { kind: 'list', label: 'The seer’s first words', lines: true, help: 'One per line; one is chosen.', showIf: { key: 'method', is: ['cast', 'omen'] } },
                },
            },
            deck: {
                label: 'Deck', plural: 'Decks', icon: 'style', group: 'Divination', workspace: 'tables',
                file: 'data/decks.json',
                columns: ['desc', 'noReversals'],
                fields: {
                    desc: { kind: 'text', label: 'Description', width: 'full' },
                    back: { kind: 'image', label: 'Back of the cards', help: 'Tarot size, upright (70 × 120). Empty = the usual back: an eye in a lattice.' },
                    noReversals: { kind: 'boolean', label: 'No reversed cards', help: 'Cards are always drawn upright.' },
                },
            },
            fortuneCard: {
                label: 'Card', plural: 'Cards', icon: 'playing_cards', group: 'Divination', workspace: 'tables',
                file: 'data/fortune-cards.json',
                columns: ['deck', 'number', 'keywords', 'upright', 'reversed', 'tone', 'reversedTone'],
                order: { by: 'number', within: 'deck' },
                sections: ['Card', 'Meanings', 'In a reading'],
                fields: {
                    deck: { kind: 'ref', to: ['deck'], label: 'Deck', required: true },
                    number: { kind: 'number', label: 'Number', short: 'No.', help: 'Its place in the deck (0 = The Fool). Shown as a Roman numeral when there is no picture.' },
                    image: { kind: 'image', label: 'Picture', help: 'The whole face of the card, tarot size, upright (70 × 120).' },
                    keywords: { kind: 'list', label: 'Keywords', help: 'Shown over its meaning (upright).' },
                    upright: { kind: 'text', label: 'Upright meaning', short: 'Upright', long: true, required: true, section: 'Meanings' },
                    reversedKeywords: { kind: 'list', label: 'Keywords (reversed)', section: 'Meanings' },
                    reversed: { kind: 'text', label: 'Reversed meaning', short: 'Reversed', long: true, section: 'Meanings', help: 'Empty = the upright meaning, marked reversed.' },
                    /* The seer's interpretation of the whole spread (scripts/divination.js) */
                    essence: { kind: 'text', label: 'Essence (upright)', long: true, section: 'In a reading', help: 'A phrase the seer slots into each position’s sentences: “a first step taken in the dark”. Starts lower-case, no full stop. Empty = its keywords.' },
                    reversedEssence: { kind: 'text', label: 'Essence (reversed)', long: true, section: 'In a reading', help: 'Empty = its reversed keywords.' },
                    counsel: { kind: 'text', label: 'Counsel (upright)', long: true, section: 'In a reading', help: 'The seer’s advice, a full sentence, when it lies in the spread’s key position.' },
                    reversedCounsel: { kind: 'text', label: 'Counsel (reversed)', long: true, section: 'In a reading' },
                    beside: { kind: 'text', label: 'Of the card beside it', short: 'Beside', long: true, section: 'In a reading', help: 'What it says of a card next to it: “The Empress feeds {other}, and it will grow.” {other} = that card’s name. Said only when this one is upright. Two cards can have words of their own: a reading rule, “Two side by side”.' },
                    tone: { kind: 'enum', enum: 'readingTone', label: 'Tone (upright)', short: 'Tone', section: 'In a reading', help: 'Sets the closing words of the reading. Empty = neutral.' },
                    reversedTone: { kind: 'enum', enum: 'readingTone', label: 'Tone (reversed)', short: 'Reversed tone', section: 'In a reading', help: 'Empty = one step darker than upright.' },
                },
            },
            spread: {
                label: 'Spread', plural: 'Spreads', icon: 'view_column', group: 'Divination', workspace: 'tables',
                file: 'data/spreads.json',
                columns: ['desc', 'layout', 'positions', 'keyPosition'],
                fields: {
                    desc: { kind: 'text', label: 'Description', width: 'full', help: 'Under the spread’s name in the player’s choice.' },
                    layout: { kind: 'enum', enum: 'spreadLayout', label: 'Layout', help: 'Empty = a row. Free: each position’s Column and Row place it.' },
                    positions: {
                        kind: 'objects', label: 'Positions', itemLabel: 'name', required: true,
                        help: 'One per card, in the order they are laid and turned.',
                        fields: {
                            name: { kind: 'text', label: 'Name', required: true, help: 'Past, Present, Future…' },
                            desc: { kind: 'text', label: 'What it speaks of', long: true },
                            frames: { kind: 'list', label: 'How the seer reads a card here', lines: true, help: 'One sentence per line; one is chosen. {essence} = the card’s essence, {card} = its name. Empty = “For <position>, I see {essence}.”' },
                            /* Free layout: where the card lies, on a grid of card-sized cells */
                            x: { kind: 'number', label: 'Column', help: 'Free layout: 1 = the leftmost. Halves and decimals allowed (2.5).' },
                            y: { kind: 'number', label: 'Row', help: 'Free layout: 1 = the top row (a row is one card high).' },
                            tilt: { kind: 'number', label: 'Tilt (°)', help: 'Free layout: the card turned a little (−20 to 20).' },
                            colour: { kind: 'text', label: 'Colour', color: true, help: 'Tints the position’s name and a halo around its card. Empty = none.' },
                        },
                    },
                    openings: { kind: 'list', label: 'The seer’s first words', lines: true, help: 'One per line; one is chosen. They open the interpretation, once every card is turned.' },
                    keyPosition: { kind: 'number', label: 'Key position', help: 'The card whose counsel the seer gives (1 = the first laid). Empty = the last.' },
                },
            },
            /* A set of pieces for cast practices: rune stones, bones… Its pieces are castPiece records. */
            pieceSet: {
                label: 'Piece set', plural: 'Piece sets', icon: 'stacks', group: 'Divination', workspace: 'tables',
                file: 'data/piece-sets.json',
                columns: ['desc', 'look', 'pieceColour', 'glyphColour', 'glyphGlow', 'noReversals'],
                fields: {
                    desc: { kind: 'text', label: 'Description', width: 'full' },
                    look: { kind: 'enum', enum: 'pieceLook', label: 'Look', help: 'Stones fall on a cloth, bones on a hide. Empty = rune stones.' },
                    pieceColour: { kind: 'text', label: 'Piece colour', color: true, help: 'Empty = river stone as it is, or bone white (bones with no picture).' },
                    glyphColour: { kind: 'text', label: 'Glyph colour', color: true, help: 'Empty = gold (stones) or dark brown (bones).' },
                    glyphGlow: { kind: 'boolean', label: 'Glowing glyphs' },
                    noReversals: { kind: 'boolean', label: 'Never reversed', help: 'No merkstave in this set, whatever the pieces say.' },
                },
            },
            castPiece: {
                label: 'Piece', plural: 'Pieces', icon: 'hexagon', group: 'Divination', workspace: 'tables',
                file: 'data/cast-pieces.json',
                columns: ['pieceSet', 'number', 'glyph', 'keywords', 'meaning', 'reversed', 'tone', 'symmetric'],
                order: { by: 'number', within: 'pieceSet' },
                sections: ['Piece', 'Meanings', 'In a reading'],
                fields: {
                    pieceSet: { kind: 'ref', to: ['pieceSet'], label: 'Set', required: true },
                    number: { kind: 'number', label: 'Number', short: 'No.', help: 'Its order in the set.' },
                    glyph: { kind: 'text', label: 'Glyph (drawn)', drawn: '-1 -1 12 18', short: 'Glyph', width: 'full', help: 'SVG path in a 10 × 16 box, stroked (M3 0V16M3 5L8 1…): it is cut in the stone.' },
                    image: { kind: 'image', label: 'Glyph (picture)', help: 'An SVG or PNG, black on transparent: tinted with the set’s glyph colour. Used when there is no drawn glyph.' },
                    picture: { kind: 'image', label: 'The piece itself', help: 'The whole thing seen from above, square, on transparent, in the middle of its picture (a bone, a charm): it takes the place of the stone, and never lies face down.' },
                    facing: { kind: 'number', label: 'Points to (°)', help: 'For a piece with a head, a tip or a blade: where it points in its picture (0 = up, 90 = right). It then speaks of what lies straight ahead of it. Empty = it points at nothing.' },
                    symmetric: { kind: 'boolean', label: 'No merkstave', help: 'Looks the same upside down: never read reversed.' },
                    keywords: { kind: 'list', label: 'Keywords' },
                    meaning: { kind: 'text', label: 'Meaning', long: true, required: true, section: 'Meanings' },
                    reversedKeywords: { kind: 'list', label: 'Keywords (merkstave)', section: 'Meanings' },
                    reversed: { kind: 'text', label: 'Meaning (merkstave)', short: 'Merkstave', long: true, section: 'Meanings', help: 'Empty = the meaning, marked merkstave.' },
                    essence: { kind: 'text', label: 'Essence', long: true, section: 'In a reading', help: 'As on cards: a phrase slotted into the rings’ sentences. Empty = its keywords.' },
                    reversedEssence: { kind: 'text', label: 'Essence (merkstave)', long: true, section: 'In a reading' },
                    counsel: { kind: 'text', label: 'Counsel', long: true, section: 'In a reading', help: 'Given when it lies nearest the centre.' },
                    reversedCounsel: { kind: 'text', label: 'Counsel (merkstave)', long: true, section: 'In a reading' },
                    beside: { kind: 'text', label: 'Of the piece it touches', short: 'Touching', long: true, section: 'In a reading', help: 'What it says of a piece it touches (or points at, when “Points to” is set): “Isaz freezes {other}.” {other} = that piece’s name. Said only when this one is not reversed. Two pieces can have words of their own: a reading rule, “Two side by side” or “The first points at the second”.' },
                    tone: { kind: 'enum', enum: 'readingTone', label: 'Tone', section: 'In a reading', help: 'Empty = neutral.' },
                    reversedTone: { kind: 'enum', enum: 'readingTone', label: 'Tone (merkstave)', section: 'In a reading', help: 'Empty = one step darker.' },
                },
            },
            /* How the seer reads a spread as a whole, beyond each card: a rule's words are said
               when its pattern is in the reading. Two cards or pieces next to each other have their say first
               (beside, points). At most two pattern rules are said (card and
               together rules first, then the others, in file order), then one closing, chosen
               by the reading's tone. Not used for prophecies. */
            readingRule: {
                label: 'Reading rule', plural: 'Reading rules', icon: 'psychology_alt', group: 'Divination', workspace: 'tables',
                file: 'data/reading-rules.json',
                columns: ['when', 'texts', 'cards', 'deck', 'position', 'orientation', 'spreads'],
                fields: {
                    when: { kind: 'enum', enum: 'readingPattern', label: 'When', required: true },
                    deck: { kind: 'ref', to: ['deck', 'pieceSet'], label: 'Deck or set', help: 'Empty = every deck and set. Card rules belong to their cards’ deck.', showIf: { key: 'when', is: ['allReversed', 'mostReversed', 'allUpright', 'rising', 'falling', 'heartEmpty', 'mostDown', 'twoReversed', 'offCloth', 'allDown', 'bright', 'mixed', 'dark'] } },
                    spreads: { kind: 'refs', to: ['spread'], label: 'Only in the spreads', short: 'Only in', help: 'Card readings. None = every spread.' },
                    cards: { kind: 'refs', to: ['fortuneCard', 'castPiece'], label: 'Cards or pieces', short: 'Cards', help: 'A card rule: any of them. Together: all of them, anywhere in the reading (face up, for pieces). Side by side, or pointing: two, both upright.', showIf: { key: 'when', is: ['card', 'together', 'beside', 'points'] } },
                    position: { kind: 'number', label: 'At position', short: 'At', help: '1 = the first laid (cards) or the first ring (casts). Empty = anywhere.', showIf: { key: 'when', is: ['card'] } },
                    orientation: { kind: 'enum', enum: 'cardOrientation', label: 'Drawn', help: 'Empty = either way.', showIf: { key: 'when', is: ['card'] } },
                    crossing: { kind: 'enum', enum: 'skyCrossing', label: 'What crosses it', showIf: { key: 'when', is: ['crossing'] } },
                    moon: { kind: 'text', label: 'Moon', help: 'Its name in the calendar: Mel’Tara, Ior’Tara.', showIf: { key: 'when', is: ['moon'] } },
                    phase: { kind: 'enum', enum: 'moonPhase', label: 'Its phase', help: 'On the site’s date (Calendar).', showIf: { key: 'when', is: ['moon'] } },
                    texts: { kind: 'list', label: 'What the seer says', lines: true, required: true, help: 'One per line; one is chosen. {card} = the card or piece found (card rules); {n} = how many (pieces off the cloth).' },
                    method: { kind: 'enum', enum: 'divinationMethod', label: 'Only for', help: 'Closings: cards, casts or the night sky. Empty = all.', showIf: { key: 'when', is: ['bright', 'mixed', 'dark'] } },
                },
            },
            /* The pool of an omen practice: one is drawn per reading */
            omen: {
                label: 'Omen', plural: 'Omens', icon: 'flare', group: 'Divination', workspace: 'tables',
                file: 'data/omens.json',
                columns: ['practice', 'stars', 'text', 'meaning', 'counsel', 'tone'],
                fields: {
                    practice: { kind: 'ref', to: ['practice'], label: 'Practice', required: true, help: 'A night sky practice. Its signs are drawn next to each other on the wheel, in file order.' },
                    stars: { kind: 'text', label: 'Its stars', drawn: '-2 -2 104 64', width: 'full', help: 'A path in a 100 × 60 box: each point is a star, each L draws a line to it, each M starts again (M4 50L18 40L30 46M66 18L80 24).' },
                    text: { kind: 'text', label: 'What the seer sees', long: true, required: true },
                    meaning: { kind: 'text', label: 'What it means', long: true },
                    counsel: { kind: 'text', label: 'Counsel', long: true, help: 'The seer’s advice, a full sentence.' },
                    tone: { kind: 'enum', enum: 'readingTone', label: 'Tone', help: 'Sets the closing words. Empty = neutral.' },
                    image: { kind: 'image', label: 'Picture', help: 'Square, shown round in the middle of the sky. Used when there are no stars.' },
                },
            },
            /* A reading fixed by the DM for a campaign. A player of that campaign gets it at
               their next reading at `where` (first prophecy first), then draws go back to random. */
            prophecy: {
                label: 'Prophecy', plural: 'Prophecies', icon: 'auto_awesome', group: 'Divination', workspace: 'tables',
                file: 'data/prophecies.json',
                columns: ['where', 'campaigns', 'practice', 'spread', 'cards'],
                sections: ['Prophecy', 'The reading', 'DM only'],
                fields: {
                    where: { kind: 'ref', to: ['poi'], label: 'Read at', required: true, help: 'A POI with a divination block.' },
                    campaigns: { kind: 'refs', to: ['campaign'], label: 'Campaigns', required: true },
                    practice: { kind: 'ref', to: ['practice'], label: 'Practice', required: true, help: 'One the seer offers. Whatever the player chose, this is the reading they get.' },
                    spread: { kind: 'ref', to: ['spread'], label: 'Spread', help: 'Card practices: its positions take the cards below, in order.' },
                    intro: { kind: 'text', label: 'Before the reading', long: true, section: 'The reading', help: 'What the seer says first (optional).' },
                    cards: {
                        kind: 'objects', label: 'The cards', itemLabel: 'card', section: 'The reading',
                        help: 'One per position of the spread, in order.',
                        fields: {
                            card: { kind: 'ref', to: ['fortuneCard'], label: 'Card', required: true },
                            reversed: { kind: 'boolean', label: 'Reversed' },
                            reading: { kind: 'text', label: 'What the seer reads in it', long: true, help: 'Empty = the card’s own meaning.' },
                        },
                    },
                    omen: { kind: 'text', label: 'The omen', long: true, section: 'The reading', help: 'Omen practices: what the seer sees.' },
                    omenMeaning: { kind: 'text', label: 'What the omen means', long: true, section: 'The reading' },
                    closing: { kind: 'text', label: 'After the reading', long: true, section: 'The reading', help: 'Shown once every card is turned (optional).' },
                    meaning: { kind: 'text', label: 'What it really foretells', long: true, private: true, section: 'DM only' },
                },
            },
            /* A grimoire folio of the Sigil Maker with the DM's own words. DM only: the whole
               file is git-ignored, the site never loads it (dmOnly). It is edited in the Sigil Maker
               itself, inside the dashboard (admin_tools/folio-studio.js). Text fields: empty = the generated text,
               a single "-" = leave that part blank. */
            folio: {
                label: 'Folio', plural: 'Folios', icon: 'import_contacts', group: 'Generators', workspace: 'tables',
                file: 'data/folios.json',
                columns: ['title', 'subtitle', 'note', 'chapter', 'coverColour', 'initialColour'],
                dmOnly: true,
                sections: ['Left page', 'Right page', 'Look', 'Book', 'Circle'],
                fields: {
                    recipe: { kind: 'json', label: 'Circle (recipe)', section: 'Circle', help: 'Drawn in the folio editor (the Sigil Maker).' },
                    note: { kind: 'text', label: 'DM note', long: true, section: 'Circle', help: 'For you: never printed.' },
                    marks: { kind: 'json', label: 'Second hand', section: 'Book', help: 'Margin notes, underlining, crossings-out, stamps (Marks tab of the folio editor).' },
                    wideMargin: { kind: 'boolean', label: 'Wide margin for the notes', section: 'Book' },
                    damage: { kind: 'json', label: 'Damage', section: 'Book', help: 'Tears, burns, stains (Marks tab of the folio editor).' },
                    gaps: { kind: 'json', label: 'Missing in the players’ copy', section: 'Circle', help: 'Signs and rings taken out (Puzzle tab of the folio editor).' },
                    handout: { kind: 'text', label: 'Handout', section: 'Circle', help: 'Id of the handout made from it (“Make a handout”), so that making it again updates that one.' },
                    folioLeft: { kind: 'text', label: 'Folio number', section: 'Left page', width: 'third', help: 'Top left, in italics.' },
                    chapter: { kind: 'text', label: 'Running head', section: 'Left page', width: 'third', help: 'Top right of the left page.' },
                    marginal: { kind: 'text', label: 'Margin note', section: 'Left page', width: 'third', help: 'Written up the left margin.' },
                    title: { kind: 'text', label: 'Title', section: 'Left page', width: 'half', help: 'Also the caption under the circle, unless you write one.' },
                    subtitle: { kind: 'text', label: 'Subtitle', section: 'Left page', width: 'half', help: 'In italics under the title.' },
                    body: { kind: 'text', label: 'Text', long: true, section: 'Left page', help: 'A blank line starts a new paragraph · *italic* · **small capitals**. The first letter becomes the initial.' },
                    rubricLabel: { kind: 'text', label: 'Rubric heading', section: 'Left page', width: 'third', help: 'In red small capitals. Empty = “Rubrica.”' },
                    rubric: { kind: 'text', label: 'Rubric', long: true, section: 'Left page', help: 'The red instruction in italics. “-” removes the whole rubric.' },
                    table: {
                        kind: 'objects', label: 'Table', itemLabel: 'label', section: 'Left page',
                        help: 'Replaces the generated table (Purpose, Rings, Points, Inks, Rite, Peril).',
                        fields: {
                            label: { kind: 'text', label: 'Label' },
                            value: { kind: 'text', label: 'Value' },
                        },
                    },
                    hideTable: { kind: 'boolean', label: 'No table', section: 'Left page' },
                    plateNumber: { kind: 'text', label: 'Plate heading', section: 'Right page', width: 'half', help: 'Top left of the right page (“Tabula …”).' },
                    folioRight: { kind: 'text', label: 'Folio number', section: 'Right page', width: 'half', help: 'Top right, in italics.' },
                    caption: { kind: 'text', label: 'Caption', section: 'Right page', width: 'half', help: 'Under the circle. Empty = the title.' },
                    captionNote: { kind: 'text', label: 'Caption note', section: 'Right page', width: 'half', help: 'Small capitals under the caption.' },
                    // The Look tab of the folio editor: the same choices as the pages of a tome (book-fields.js). Empty = the first grimoire look
                    shape: { kind: 'enum', enum: 'folioShape', label: 'Shape', section: 'Look', width: 'full', pagePick: 'seg' },
                    pagePaper: { kind: 'enum', enum: 'pagePaper', label: 'Paper', section: 'Look', width: 'full', pagePick: 'paper' },
                    pageWear: { kind: 'enum', enum: 'pageWear', label: 'Condition', section: 'Look', width: 'full', pagePick: 'wear' },
                    titleFont: { kind: 'enum', enum: 'scrollFont', label: 'Title', section: 'Look', width: 'full', pagePick: 'face' },
                    pageFont: { kind: 'enum', enum: 'pageFont', label: 'Writing', section: 'Look', width: 'full', pagePick: 'font' },
                    pageSize: { kind: 'enum', enum: 'pageSize', label: 'Size', section: 'Look', width: 'full', pagePick: 'seg', help: 'In a book, a long text still shrinks to fit its page. A scroll grows instead.' },
                    pageCaps: { kind: 'enum', enum: 'pageCaps', label: 'First letter', section: 'Look', width: 'full', pagePick: 'caps' },
                    pageInitial: { kind: 'json', label: 'Illuminated initial', section: 'Look', pagePick: 'initial', help: 'Drawn by Initialis, A to Z. The first one is the grimoire’s own, in the colour of the initial.' },
                    noInitial: { kind: 'boolean', label: 'No initial', section: 'Look', help: 'In older folios. The same as First letter: None.' },
                    pageBorder: { kind: 'enum', enum: 'pageBorder', label: 'Border', section: 'Look', width: 'full', pagePick: 'border' },
                    pageOrnament: { kind: 'enum', enum: 'pageOrnament', label: 'Ornament', section: 'Look', width: 'full', pagePick: 'ornament', help: 'Between the title and the text.' },
                    tome: { kind: 'text', label: 'Library copy', section: 'Circle', help: 'Id of the tome made from it (Share), so that making it again updates that one.' },
                    flavour: { kind: 'enum', enum: 'loreFlavour', label: 'Flavour', section: 'Book', width: 'half', help: 'The voice of the generated text: Latin grimoire, or arcane tome of the D&D world. Empty = the circle’s own.' },
                    school: { kind: 'enum', enum: 'spellSchool', label: 'School (fantasy)', section: 'Book', width: 'half', help: 'Arcane tome only. Empty = the circle’s own, or picked from its purpose.' },
                    coverColour: { kind: 'enum', enum: 'bookColour', label: 'Cover', section: 'Book', width: 'half', help: 'The leather of the book, the back of a scroll. Empty = the circle’s own (picked in the Sigil Maker).' },
                    initialColour: { kind: 'enum', enum: 'bookColour', label: 'Illuminated initial', short: 'Initial', section: 'Book', width: 'half', help: 'Empty = the circle’s own (picked in the Sigil Maker).' },
                },
            },
            /*-------------------------------------======= POTION MAKER =======-------------------------------------*/
            /* A potion = one vessel + three reagents: a solvent (the base), an active principle (what
               it does) and a catalyst (how it is changed). scripts/alchemy-engine.js brews and draws
               them. Players meet potions only in shops (poi.shop.potions: bottle, name, price) and at
               an alchemist's bench (poi.alchemist: craft DC, tool, price); they never see `effect`,
               `modifier` or a reaction's effect. The DM brews in the dashboard (“Brew a potion”)
               and on admin_tools/potion-maker.html. */
            solvent: {
                label: 'Solvent', plural: 'Solvents', icon: 'water_drop', group: 'Alchemy', workspace: 'tables',
                file: 'data/solvents.json',
                columns: ['tag', 'dcMod', 'viscosity', 'smell', 'taste', 'shelfLife', 'lore'],
                sections: ['Reagent', 'Senses'],
                fields: {
                    tag: { kind: 'enum', enum: 'potionTag', label: 'Property', required: true, width: 'half', help: 'Reacts with the active principle’s property.' },
                    viscosity: { kind: 'text', label: 'Body', section: 'Senses', width: 'third', help: 'e.g. syrupy, watery, frothy' },
                    shelfLife: { kind: 'text', label: 'Keeps for', section: 'Senses', width: 'third', help: 'e.g. 6 months, indefinite' },
                    smell: { kind: 'text', label: 'Smell', section: 'Senses', help: 'After “exhaling notes of…”' },
                    taste: { kind: 'text', label: 'Taste', section: 'Senses', help: 'After “It tastes of…”' },
                    dcMod: { kind: 'number', label: 'Craft DC', short: 'DC', width: 'half', choices: [[-1, '−1 (forgiving)'], [1, '+1'], [2, '+2'], [3, '+3 (treacherous)']], help: 'Added to the potion’s craft DC. Empty = 0.' },
                    lore: { kind: 'text', label: 'Lore', long: true, help: 'One line players can read: where it comes from.' },
                },
            },
            principle: {
                label: 'Active principle', plural: 'Active principles', icon: 'local_florist', group: 'Alchemy', workspace: 'tables',
                file: 'data/principles.json',
                columns: ['tag', 'effect', 'rarity', 'form', 'epithet', 'kit', 'dcMod', 'code'],
                sections: ['Reagent', 'Potion', 'Bottle'],
                fields: {
                    epithet: { kind: 'text', label: 'Title ending', section: 'Potion', width: 'half', help: 'e.g. “of Vital Mending”' },
                    form: { kind: 'enum', enum: 'potionForm', label: 'Form', section: 'Potion', width: 'quarter', help: 'Empty = Draught.' },
                    code: { kind: 'text', label: 'Index code', short: 'Code', section: 'Bottle', width: 'quarter', help: 'On the label, e.g. HEL-01' },
                    biome: { kind: 'text', label: 'Found in', width: 'half' },
                    tag: { kind: 'enum', enum: 'potionTag', label: 'Property', required: true, width: 'half', help: 'Reacts with the solvent’s and with the catalyst’s.' },
                    rarity: { kind: 'enum', enum: 'potionRarity', label: 'Rarity', section: 'Potion', width: 'quarter', help: 'Sets the potion’s rarity, value and base craft DC.' },
                    color: { kind: 'text', color: true, label: 'Colour (top of the liquid)', section: 'Bottle', width: 'third' },
                    texture: { kind: 'enum', enum: 'potionTexture', label: 'Liquid', section: 'Bottle', width: 'third' },
                    kit: { kind: 'enum', enum: 'potionKit', label: 'Crafted with', section: 'Potion', width: 'half', help: 'Empty = Alchemist’s Supplies.' },
                    dcMod: { kind: 'number', label: 'Craft DC', short: 'DC', width: 'half', choices: [[1, '+1'], [2, '+2'], [3, '+3 (treacherous)']], help: 'Added to the potion’s craft DC. Empty = 0.' },
                    lore: { kind: 'text', label: 'Lore', long: true, help: 'One line players can read: what it is.' },
                    effect: { kind: 'text', label: 'Effect', long: true, section: 'Potion', help: 'What the potion does, in 5.5e wording. DM only: the site never shows it; it goes on an item card when you make one.' },
                },
            },
            catalyst: {
                label: 'Catalyst', plural: 'Catalysts', icon: 'bolt', group: 'Alchemy', workspace: 'tables',
                file: 'data/catalysts.json',
                columns: ['tag', 'modifier', 'rarity', 'prefix', 'form', 'stabilizes', 'dcMod'],
                sections: ['Reagent', 'Potion'],
                fields: {
                    prefix: { kind: 'text', label: 'Title beginning', section: 'Potion', width: 'half', help: 'e.g. “Void-Touched”' },
                    form: { kind: 'enum', enum: 'potionForm', label: 'Changes the form to', short: 'New form', section: 'Potion', width: 'half', help: 'Empty = keeps the active principle’s form.' },
                    tag: { kind: 'enum', enum: 'potionTag', label: 'Property', required: true, width: 'half', help: 'Reacts with the active principle’s property.' },
                    rarity: { kind: 'enum', enum: 'potionRarity', label: 'Grade', width: 'half', help: 'Raises the value; two grades above the active principle, it also lifts the potion’s rarity one step.' },
                    color: { kind: 'text', color: true, label: 'Colour (bottom of the liquid)', width: 'third' },
                    dcMod: { kind: 'number', label: 'Craft DC', short: 'DC', width: 'third', choices: [[1, '+1'], [2, '+2'], [3, '+3'], [5, '+5 (masterwork)']], help: 'Added to the potion’s craft DC. Empty = 0.' },
                    stabilizes: { kind: 'boolean', label: 'Stops every reaction', short: 'Stops reactions', help: 'With this catalyst the reagents never react, whatever their properties.' },
                    lore: { kind: 'text', label: 'Lore', long: true, help: 'One line players can read: what it is.' },
                    modifier: { kind: 'text', label: 'What it changes', long: true, section: 'Potion', help: 'In 5.5e wording. DM only, like an active principle’s effect.' },
                },
            },
            vessel: {
                label: 'Vessel', plural: 'Vessels', icon: 'science', group: 'Alchemy', workspace: 'tables',
                file: 'data/vessels.json',
                columns: ['glass', 'slots', 'faceted'],
                fields: {
                    slots: { kind: 'number', label: 'Carrying slots', short: 'Slots', width: 'third', help: 'Empty = 1.' },
                    faceted: { kind: 'boolean', label: 'Flat-sided glass', short: 'Flat-sided', help: 'Straight label and facet lines instead of round shading.' },
                    glass: { kind: 'text', label: 'Outline (SVG path)', drawn: '0 0 200 260', short: 'Outline', long: true, required: true, help: 'One closed outline in a 200 × 260 box, centred on x = 100, with absolute M L H V C Q Z only. The mouth is the same on every vessel (lip 81–119 at y 54–60, neck 85–115). tools/make-vessels.js writes these from half-profiles.' },
                },
            },
            /* What happens when two properties meet. The active principle reacts with the solvent and
               with the catalyst; when all three reagents share one property, its triad (if any)
               replaces the pair reactions. One reaction per pair of properties. */
            reaction: {
                label: 'Reaction', plural: 'Reactions', icon: 'bubble_chart', group: 'Alchemy', workspace: 'tables',
                file: 'data/reactions.json',
                columns: ['first', 'second', 'triad', 'kind', 'effect', 'dc', 'value'],
                fields: {
                    first: { kind: 'enum', enum: 'potionTag', label: 'Property', required: true, width: 'third' },
                    second: { kind: 'enum', enum: 'potionTag', label: 'Meets', required: true, width: 'third', help: 'The same property twice = two reagents that share it.' },
                    triad: { kind: 'boolean', label: 'Triad: all three reagents share that property', short: 'Triad' },
                    kind: { kind: 'enum', enum: 'reactionKind', label: 'Kind', required: true, width: 'third', help: 'A synergy adds 20% to the value and 1 to the craft DC; an adverse reaction takes 20% off and adds 2.' },
                    effect: { kind: 'text', label: 'Effect', long: true, help: 'In 5.5e wording. DM only, like an active principle’s effect.' },
                    dc: { kind: 'number', label: 'Craft DC (instead)', short: 'DC', width: 'third', help: 'Empty = by kind.' },
                    value: { kind: 'number', label: 'Value × (instead)', short: 'Value ×', width: 'third', help: 'e.g. 1.5. Empty = by kind.' },
                },
            },
        },
    };
})(typeof window !== 'undefined' ? window : globalThis);