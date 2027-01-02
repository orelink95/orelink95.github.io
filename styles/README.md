# Stylesheets

Plain CSS, no build step: there is no Tailwind, npm or compile step any more. Edit a `.css` file, reload the page.

Every page loads `tokens.css`, `base.css` and `components.css` first (most also `main-style.css`), then its own sheet in `pages/`, then the shared sheets of the features it shows (tables below).

## The foundation

| File | What it holds |
|---|---|
| `tokens.css` | Colours (`--color-*`: surface, primary, secondary, tertiary, error, outline, void, ethereal…), fonts (`--font-headline`, `--font-body`, `--font-label`) and the shared easing (`--ease`). Change a colour here and it changes everywhere. The fonts themselves are loaded by the Google Fonts link in each page's `<head>`. |
| `base.css` | Browser reset, form defaults, the `.hidden` helper and the shared `@keyframes` (pulse, float, glow…). |
| `components.css` | Pieces used on every page: header, section tab bars (Grand Atlas, Black Archive), the Atlas place line and neighbour cards, footer and its pop-ups, mobile orb menu, the search panel (`.site-find`), the “Appears in” lists (`.seen`), creature threat tones (`.threat--*`). |
| `chrome.css` | For standalone pages with their own complete stylesheet (`sigil-maker.html`): what the header, footer, footer pop-ups and orb menu need from `base.css` and `main-style.css`, scoped to them so the page's own look is untouched. Such a page also sets `<body class="has-site-chrome">` to clear the fixed header. |
| `main-style.css`, `poi-style.css` | Older hand-written styles: lore text, keyword links (`.kw-*`), POI entries, `.poi-button`. |

## Shared feature sheets

| File | What it holds | Loaded by | Markup / script |
|---|---|---|---|
| `preview.css` | The preview cards over linked names: the hover card (mouse, keyboard) and the bottom sheet (touch; swipe down closes it, swipe up opens the page), one colour per kind of record, the same as the links. | every page that loads the store (added by `general-scripts.js`) | `scripts/core/preview.js` |
| `looks.css` | The look of ONE page: themes, textures, frames and banner of a POI, a creature or a plane, set per record in the dashboard (card **Look**, `record.look`). Its header lists the `--look-*` variables and how to add a theme. Loaded last. | `poi.html`, `beast.html`, `plane.html` | `scripts/core/look.js`; plane decorations `scripts/plane-themes.js` |
| `atlas-style.css` | Leaflet popups, the small country/settlement pins, the popup button and the "Read the lore" link of narrow screens. | Atlas pages, `plane.html`, `npc.html`, `404.html` | `scripts/atlas-common.js` |
| `atlas.css` | The look the nine Atlas pages share: title and filters, the one rounded panel (`.atlas-panel`), map beside text (`.atlas-split`, `.map-frame`, `.lore-panel`), lists of names (`.atlas-rows`), pills, and the list pages (`.place-*`). | the nine Atlas pages | `scripts/atlas-common.js`, `scripts/atlas-index-scripts.js` |
| `personae.css` | What the Armorial's three pages share: the centred page title (`.personae-hero`) and the NPCs · Heroes · Factions tab bar (`.personae-tabs`, written out in each page: keep them in step). | `npc.html`, `heroes.html`, `hero.html`, `factions.html`, `scriptorium.html` | `scripts/personae.js` |
| `notice-board.css` | The cork board and its pinned notes. | `settlement.html` (Town Board), `poi.html` (Board tab), dashboard preview | `scripts/notice-board.js` |
| `games.css` | The Games tab (`.gt-tab`, `.gt-pick`, `.gt-ledger`) and the gaming table, which takes the whole window (`.gt-hall`): the text and controls at its foot (`.gt-foot`, `.gt-button`), what lies on the table (`.gs-*`), the regulars (`.gt-seat`), paper slips, cards. The pictures are in `images/games/`, coloured by `scripts/games/stage.js` | `poi.html`, `back-room.html` | `scripts/games/` |
| `menu-card.css` | A tavern's menu (`.mc`): one class per material (`.mc--slate`…) and per lettering (`.mc-font--chalk`…). The pictures are in `images/menus/`, coloured and cut to the length of the menu by `scripts/menu-card.js` | `poi.html`, dashboard | `scripts/menu-card.js` |
| `altar.css` | The altar of a temple: its picture in the Shrine tab (`.at-tab`) and over the whole window (`.at-hall`, `.at-prices`, `.at-gifts`, `.at-answer`), in the room of `games.css`. The pictures are in `images/altars/`, painted by `scripts/altar.js` | `poi.html` | `scripts/altar-table.js` |
| `tavern-room.css` | Rumours told over the tavern's picture: the bubble (`.room-say`), the rounds (`.room-round`), what was heard (`.room-told`) | `poi.html` | `scripts/tavern-room.js` |
| `pit.css` | The fighting pit (The Pit tab): tonight's card (`.pit-bout`), the fight (`.pit-corner`, `.pit-hp`, `.pit-log`), the wager (`.pit-chip`), the roster (`.pit-roster`). Ember red, so it never reads as a tavern. Buttons reuse `.poi-button`, `.gt-back`, `.gt-link`. | `poi.html` | `scripts/pit.js` |
| `fortune-card.css` | The readings of a seer: tarot-sized cards (70 × 120) that turn over, the spreads they are laid in, the seer's table (`.seer`: cloth or hide, stones and bones, threads), the night sky, the seer's words beside it. It measures its own box (`@container seer`), so the same markup serves the full window and the dashboard's previews. Pictures: `images/divination/`. | `poi.html` (Readings tab), `back-room.html`, dashboard previews | `scripts/seer-table.js`, `scripts/fortune-card.js`, `scripts/night-sky.js`, draws in `scripts/divination.js` |
| `loot-card.css` | The item cards (front and opened, rarity colours). | `vault.html`, dashboard preview and printing | `scripts/loot-card.js` |
| `spell-card.css` | The spell cards (one hue per school: `.school--<name>`, symbols, level banner, materials tooltip) and their pop-ups. Also declares the Rieven Uncial font. School symbols and the back's art (`card-back.png`) are in `images/spells/`. | `spellbook.html` (Tome of Shadows), `hero.html`, dashboard | `scripts/spell-card.js` |
| `book-covers.css` | The drawn book covers and scrolls, one block per design; every size is a share of the book's width (`cqw`). The pressmarks are in `images/bookcovers/presses/`. | `tomes.html`, dashboard | `scripts/book-covers.js` (designs), `scripts/scroll-shapes.js` (scrolls), `scripts/book-art.js` (paintings, filter, wear, materials) |
| `book-pages.css` | The open book: boards, pages, title page, endpaper and ex-libris, notes, stamps; and the open scroll that unrolls (`.open-scroll`), with its images, circles and notes. The paper, inks, font and measures are variables set by the script. The dashboard's pickers for them are in `admin_tools/book-fields.css`. | `tomes.html`, dashboard, and `sigil-maker.html` when it edits a folio | `scripts/book-pages.js`, `scripts/page-art.js` (papers, borders, stamps…), `scripts/page-plates.js` (endpapers, title pages), `scripts/initials.js` |
| `deity-card.css` | The gods' cards, one frame per tier (Creators, Great Pantheon, Minor Gods, Primordials, Elder Gods) plus the sealed slot of an unrevealed Elder god. The card scales with its box (sizes in % and `cqw`). | `pantheon.html`, `deity.html`, dashboard preview | `scripts/deity-card.js` (markup and SVG frames) |

A new value in some enums of `data/schema.js` needs CSS here too: a spell school (`spell-card.css`), a page theme, texture or frame (`looks.css`), a faction tag tone (`pages/factions.css`), a deity tier (`deity-card.css` + `deity-card.js`), a book design (`book-covers.css` + `book-covers.js`).

## Page sheets (`pages/`)

One per page, named after it: `pages/npc.css` for `npc.html`. Everything specific to that page lives there.

| Section | Pages and sheets |
|---|---|
| Home | `index.css` (the reading room and its clickable objects, Today in Eraldom, where we left off, upcoming sessions, new entries) |
| Grand Atlas | `continent.css`, `settlement.css`; the rest is in `atlas.css` and `poi-style.css` (see below) |
| Black Archive | `archive.css` (one level up: the night sky, the shared page head and its fields), `library.css` (the doors), `pantheon.css`, `deity.css`, `planes.css` (the orrery), `plane.css` (a plane's page), `timeline.css` (the Book of Days), `bestiary.css`, `beast.css`, `tomes.css`, `spellbook.css` (Tome of Shadows), `vault.css`, `handouts.css` |
| The Armorial | `npc.css`, `heroes.css` (the party and a hero's sheet, `hero.html`), `factions.css` (with `personae.css`) |
| Scriptorium | `scriptorium.css` (with `personae.css`) |
| Other | `404.css`, `back-room.css` (the secret page behind the Privacy Scroll: a room that fills the window, placed in px of its picture) |

- **The Book of Days** (`pages/timeline.css`): its two tabs, the Calendar tab (“cal-”: month grid, moons drawn as lit discs with an inset shadow, the chosen day's panel; dots on phones; script `scripts/astrolabe-calendar.js`) and the timeline (look “astral manuscript”: the line of gold stars, glass panels alternating sides, the year now and its sessions, major events, the seal of an age, sealed pages; one side of the line on phones). The night sky behind it is a canvas drawn by `scripts/core/sky.js`, also used by every other Archive page but `beast.html`.
- **The orrery** (`pages/planes.css`): the Book of Days' sky and glass panels, an engraved gold plate, flat medallions in each plane's colour. Positions and sizes are set by `scripts/planes-scripts.js` (inline styles and `--in` / `--out` / `--c`); the sheet holds the look and the motion.
- **A plane's page** (`pages/plane.css`): the shared layout; each plane's own colours and fonts are its theme in `looks.css` (`.look--plane-<id>`), and what the theme draws around the page is in `scripts/plane-themes.js`.

## Conventions

- **Class names describe the thing, not its look**: `npc-card`, `npc-card__name`, `npc-modal__close`.
  `block__part` for the parts of a block, `block--variant` for a variant (`tag--gold`, `place-mark--danger`).
- **State classes** are toggled by the page scripts: `is-active` (selected tab or button), `is-open` (open menu), `is-visible`, and `hidden` (display: none).
- **Colours with transparency** are written `color-mix(in srgb, var(--color-secondary) 30%, transparent)` — read it as "secondary at 30%".
- Breakpoints follow the old Tailwind ones: 640px (sm), 768px (md), 1024px (lg), 1280px (xl), 1536px (2xl).
- **Every page has a phone layout.** A new or changed page is designed for phones too. (The dashboard is the exception: PC only, its styles are in `admin_tools/dashboard.html`.)

**The header** (`components/header.html`, `components.css`) is a strip of map: one markup for every page, two colour schemes (`--map-*`), drawings and backgrounds in `images/header/` (`marks.svg` holds the sections' icons, used by the mobile menu too). Its height is `--site-header-h`: place whatever sticks or starts under it from that variable, never from a number. The fonts of the header and of the tab bars are in `tokens.css` (`--font-map`, `--font-map-caps`, `--font-submenu`) and loaded at the top of `components.css`. Below 1024px the sections are in the mobile menu.

**The search** (magnifier of the header, Ctrl K) is `scripts/site-search.js`, fetched by `openSearch()` in `general-scripts.js` the first time it is opened. What it searches is its `TYPES` list, in the order equal matches are shown.

The library pages share `components.css` (header, their own footer and the tab bar) like the atlas pages do. They say so with `<body data-section="archive">`: the header then turns from a map into a star chart, and `general-scripts.js` loads their footer (`components/library-footer.html`). Their tab bar is `<nav class="section-tabs" data-section="archive">` (left out of `library.html`, whose cards lead everywhere).

## The Atlas

| Page | Stylesheets (besides `tokens`, `base`, `components`, `main-style`) | Script |
|---|---|---|
| `world.html` | `atlas-style.css`, `atlas.css` | `atlas-scripts.js` |
| `continent.html?id=…` | `atlas-style.css`, `atlas.css`, `pages/continent.css` | `continent-scripts.js` |
| `country.html?id=…` | `atlas-style.css`, `atlas.css` | `country-scripts.js` |
| `settlement.html?id=…[&district=…]` | `atlas-style.css`, `atlas.css`, `pages/settlement.css`, `notice-board.css` | `settlement-scripts.js` (town board: `market.js`, `notice-board.js`) |
| `poi.html?id=…` | `atlas-style.css`, `atlas.css`, `poi-style.css`, `menu-card.css`, `tavern-room.css`, `notice-board.css`, `games.css`, `altar.css`, `pit.css`, `fortune-card.css`, `looks.css` | `poi-scripts.js` (with `institution.js`, `tavern-menu.js`, `core/recolour.js`, `menu-card.js`, `tavern-room.js`, `market.js`, `alchemy-engine.js`, `divination.js`, `night-sky.js`, `fortune-card.js`, `notice-board.js`, `personae.js`, `games/*.js`, `altar.js`, `altar-fire.js`, `altar-table.js`, `pit.js`) |
| `continents.html`, `countries.html`, `settlements.html`, `pois.html` (lists) | `atlas-style.css`, `atlas.css` | `atlas-index-scripts.js` |

Load order: `atlas-style.css`, `main-style.css`, `atlas.css`, then the page's own sheet, which wins on equal selectors.

Every Atlas page also loads `scripts/atlas-common.js`: names shown to players (`Atlas.LABELS`), the place line and the neighbours, map set-up, pins, popups and the lore panel. An entry page opened without a valid `?id=` goes to its list page.

- **Renaming a kind of place** (e.g. "Countries"): change `Atlas.LABELS` in `scripts/atlas-common.js`, then its menu entry in `SITE_NAV` (`scripts/general-scripts.js`), the one list behind every menu: header highlight, mobile orb menu and the tab bars of the Grand Atlas and the Black Archive.
- **The lore panel** (`.lore-panel*`) is styled in `atlas.css`, beside the map (under it on narrow screens). A place without a map gives the whole panel to its text (`Atlas.noMap()`). A bare "Codex Entry: …" caption is not shown.
- **Navigation.** Every Atlas page has the tab bar `<nav class="section-tabs" data-section="atlas">` before its `<main>` (World Map · Continents · Countries · Settlements · Points of Interest; a place's page lights the tab of its type), filled by `renderSectionTabs()` in `general-scripts.js`. A place's page (continent, country, settlement, POI) also has:
  - `<p id="atlas-place-line">`, filled by `Atlas.placeLine()`: "Settlement in Eperina, Maltona" under the name, nearest place first, as links (a district, which has no page, as plain text). Hidden on continents, which sit in nothing.
  - `<section id="atlas-elsewhere">` at the end of `<main>`, filled by `Atlas.elsewhere()`: the places of the same type under the same parent as a list ("Elsewhere in Brightend", "Other continents"), plus a link to the list page.
- **List pages** group the places by the settlement or country that holds them: a picture and a name (`.place-card`) for those that have a picture, a list with the pin icon (`.atlas-row`) for the others.
