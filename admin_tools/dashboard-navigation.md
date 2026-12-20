# Dashboard navigation redesign — 13 Nov 2026

Follows `claude/dashboard-audit.md`. The rail had grown to 40 entries in 10 groups. It was replaced by workspaces, built from the clickable mockup (Design artifact "Athenaeum Dashboard — Navigation Redesign").

- **Rail.** Home · Atlas · Cast · Chronicle · Codex · Tables, plus **Site** (a gear at the bottom). The new schema key `workspace` places each type; a type without one goes to Tables.
- **Top bar.** Breadcrumb · campaign switcher · Ctrl K · problems / unsaved / Save. The campaign switcher filters NPCs, heroes, factions, sessions, handouts, rumours and notices. It also sets the campaign of new sessions, rumours and notices.
- **Home.** Next sessions, quick add, unsaved records, problems, recently opened, workspace tiles.
- **Atlas.** One collapsible tree of every place. *+ … here* adds a child to the selected place; ▾ adds any other kind. Places can be dragged among their siblings, and the tree works from the keyboard (← → ↑ ↓ Enter).
- **POI roles.** Optional blocks a place doesn't have are hidden; **+ Role** adds one. Removing a block asks for confirmation.
- **Tables.** The pools are grouped: Markets, Faith, Divination, Generators, Alchemy. Each one is a grid:
  - cells edited in place;
  - sortable columns and a filter;
  - the full form in a drawer (Esc closes it).

  The new schema key `columns` picks a grid's columns.
- **Site › Map icons.** A new one-object file, `data/map-icons.json` (id, name, `cardIcon`).
  - Gallery with previews and pin counts.
  - New icon: upload an SVG, PNG or WebP, or paste SVG code. The SVG is sanitised; a raster image is wrapped in an SVG.
  - Replace, rename (the pins follow) and delete (blocked while a pin uses the icon).
  - The pictures are written or deleted on save.
  - A pin picks its icon in a visual picker.
  - The site's Atlas list pages read `cardIcon`.
  - The store and the validator warn about an unknown pin icon or a missing picture.

Files: `admin_tools/dashboard.html`, `admin_tools/dashboard.js`, `data/schema.js`, `data/map-icons.json` (new), `scripts/core/store.js`, `scripts/atlas-index-scripts.js`, `tools/validate.js`, `data/README.md`.

# Fast editing pass — 20 Dec 2026

- **Hero sheets on the hero.** Cast › Heroes › a hero shows one *Sheet · <campaign>* card per campaign, right after Identity: level, class line, spellcasting; one strip for AC, HP, speed, initiative and the six scores with their modifiers; proficiency, spell save DC and attack worked out live; attacks; spells (chips); features and inventory as compact lines (uses / quantity inline) with a type-to-add box. The data still lives in `campaign.sheets`: the form writes there through `@<campaign>` paths (`getAt` / `setAt`).
- **Campaign › Hero sheets** is a roster (level, class, AC, HP, what the sheet holds) with **Edit** (opens the hero at that sheet), delete, and **+ hero** for party members with no sheet. A hero with no sheet gets **+ <campaign>** buttons (adds them to the party with an empty sheet).
- **Hero list** shows the level and class of the campaign picked at the top.
- **Denser forms.** Third- and quarter-width fields stay side by side down to a 560 px form (was 700), so they no longer fall to two per row beside the side panel. Small tables of objects (attacks…) no longer spill out of their card.
- **Suggestions.** New schema key `suggest` (text): offers the values already used in the field. Set on a session's `arc` and `region`.
- **Fixes.** Ctrl S / Ctrl K now work while the cursor is in a tag or link box; jumping to a record at a given card keeps that scroll.

# Fast editing, second pass — 20 Dec 2026

- **Create from a link box.** Typing a name that matches nothing in a link box (refs) offers “New <kind> “name””: the record is written with that name and linked (`quickCreate`; not for places, which need a parent). A new NPC gets the campaign picked at the top.
- **Compact lists.** A list of objects led by a link with one or two short fields (session NPCs met, campaign standings, NPC campaigns, institution members, prophecy cards) is one line per entry, the link as a name, the rest inline, and a type-to-add box (Enter on a new name writes the record).
- **Session write-up.** Its cards are Overview, People & places, Loot & leads, then the Transcript (last, being long). NPCs met, places and loot are added by typing.
- **Help.** Each field's help is in an ⓘ beside its label; the ? button of the top bar shows it under every field again (remembered on this computer).
- **Tables.** The open button and the Name column stay in view when scrolling sideways; Enter in a cell goes to the same cell of the next row (Shift Enter: up); **+ Row** opens a name line at the top: Enter writes the row and moves to its first cell.
- **No empty screen.** A workspace or list opened with nothing picked opens its last record, else the first of the list; the Atlas opens a place of the current campaign's latest session, so the tree unfolds where the party is.
- **Keys.** N: a new record of the list on screen (a new row in a grid). Shift N: pick any kind first.
