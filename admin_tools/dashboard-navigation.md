# Dashboard navigation redesign — 13 Nov 2026

Follows `claude/dashboard-audit.md`. The rail had grown to 40 entries in 10 groups. It was replaced by workspaces, built from the clickable mockup (Design artifact "Athenaeum Dashboard — Navigation Redesign").

- **Rail.** Home · Atlas · Cast · Chronicle · Codex · Tables, plus **Site** (a gear at the bottom). The new schema key `workspace` places each type; a type without one goes to Tables.
- **Top bar.** Breadcrumb · campaign switcher · Ctrl K · problems / unsaved / Save. The campaign switcher filters NPCs, heroes, factions, sessions, handouts, rumours and notices. It also sets the campaign of new sessions, rumours and notices.
- **Home.** Next sessions, quick add, unsaved records, problems, recently opened, workspace tiles.
- **Atlas.** One collapsible tree of every place. *+ … here* adds a child to the selected place; ▾ adds any other kind. Places can be dragged among their siblings, and the tree works from the keyboard (← → ↑ ↓ Enter).
- **Altar.** In a POI's *Temple* card, *Look of the altar* starts from a *Ready-made altar* (empty = after the temple's wealth); every other field changes one thing, and the picture above them, which stays in sight, follows. An empty field says what it stands for. *Cracks* (bare, filled with metal, fire inside) shows on a worn or broken altar; *Round its foot* sets candles, flowers, ferns, bones or stakes on the ground. *Offerings on the cloth* picks up to five offerings of the catalogue; in *Tables › Temple services*, *On the altar* says what an offering looks like.
- **Gaming table.** At the foot of a POI's *Gaming table* card, *Look of the table* picks how rich it is (empty = after the tavern's tier) and *Cloth*, *Wood* and *Metal* recolour it. *Dice* picks the set (the whittled one only for Worn tables, the lapis one only for Lavish tables, greyed out elsewhere) or *Mixed*, and its two colours dye it. An empty colour shows the usual one. The pictures below are the table and the dice players will see.
- **Look of the menu.** In a POI's *Tavern* card: what it is written on, the lettering, the title, the line under it and five colours. Empty fields show what the material usually has. The side panel shows the menu as players see it.
- **People on the picture.** In the *Tavern* card, click someone in the picture to add a point, drag it to move it. The rumours are told from these points, under the name written in each rumour. A point can be kept for one of those names, chosen from a list. The page no longer jumps when a point is added. The same click sets *Framing of the picture* in *Essentials*: the point that stays in view when the page crops the picture.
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

# Safety and search — 23 Dec 2026

- **Undo / redo.** Ctrl Z, Ctrl Shift Z (or Ctrl Y), and the two arrows of the top bar. One step per change (a pause in typing makes one step), up to 200; undo returns to the record that changed. In a text box, Ctrl Z first undoes the box's own typing. The history is the whole state as text, one string per list, shared between steps when unchanged (`H`, `histCommit`, `histGo`). Map icon pictures are not in it.
- **Draft.** What differs from the files on disk is kept in the browser (IndexedDB, key `draft`) a second after each change. On opening, unsaved changes from last time are offered back (Restore / Discard), with a warning for a list whose file changed on disk since. Reload from disk drops the draft.
- **Review before saving.** Save (Ctrl S) lists what changed since the last save, file by file and record by record (new / changed, with the fields / deleted), each with **Revert**. Enter or Ctrl S again saves.
- **Partial save.** A file with a problem is held back, and so is a file that links to a new record of a held file; the rest is saved. Only a problem that can't be traced to one file blocks everything.
- **Full-text search.** Ctrl K: from 3 letters, records whose text says it (descriptions, transcripts, notes…) come after the name matches, with the field and the passage.
- **Duplicate.** ⋯ › Duplicate this … : a copy beside it, “(copy)” after the name, its name selected to retype.
- **Bulk edit.** The ✓ button of a list (Cast, Chronicle, Codex) or **Select** on a grid: tick records, then **Change a field…** (set or empty a field; add to, remove from or empty a list of tags or links), **Duplicate**, **Hide**, **Reveal**.

# Layout of the forms — 23 Dec 2026

- **Lists of cards** (chapters' passages, quests, evidence…): more than 3 entries start folded, one line each with the title and the opening words. **Fold all / Unfold all** beside the label. The state is kept per record while the dashboard is open and follows an entry when it moves (`S.cards`, `isFolded`, `shiftCards`); a new entry opens.
- **Previews panel.** Always beside the form. In a window of 1360 px or less it is closed at first; opening it folds the list, and the list button (top left) brings the list back and closes the panel. Only below 900 px, and beside a grid, is it a drawer over the form (`applySide`).
- **Links only.** A record with no preview (sessions, heroes, NPCs, factions, campaigns, plain places…) has its links in a strip under the title, the first 8 of each kind and a “more” button, and the form takes the full width (`.side-light`).
- **Shared rows.** A field alone on half a row shares it with the next one in the same case (`packRows`), and short tag lists (other names, keywords…) are half a row wide. Only the display changes, not the order of the keys in the files.
- **Fixes.** The in-world date no longer runs under the field beside it. In a small window the search button is only its icon, so Save stays in view.

# Restyle — 29 Dec 2026

- **Flat.** Section cards are now a rule and a heading; entries of a list are ruled lines. One corner radius (`--r`, 2px).
- **One accent.** Workspaces and table groups no longer have a colour of their own. Gold marks what is selected, and fills Save only when something is unsaved. Amber: warnings and hidden. Red: errors.
- **Icons** only where they say something (place types, roles, tables, hidden, search results) or on familiar buttons.
- **Type.** Noto Serif for headings, Newsreader for the texts you write, Manrope for the rest. Four sizes: `--fs-s`, `--fs`, `--fs-l`, `--fs-xl` (previews and printed cards keep their own).
- **Labels beside fields** when the form is at least 760px wide, above otherwise. Long Markdown texts, lists and sliders keep them above.
- **Home** is one page: next session, not saved, to check, hidden; Add and Opened lately on the right. Sections with nothing to say are left out. The Workspaces tiles are gone (the rail does that).
- **No repeats.** The breadcrumbs stop above the open record, the kind is no longer written over the title, and a list line no longer repeats its group.

- **Mark.** The EA die of the site, redrawn as an inline SVG, replaces the letter A; the page also has the site's favicon.

Files: `admin_tools/dashboard.html`, `admin_tools/dashboard.js`.

# Faction crests — 29 Dec 2026

- **Crest** (Cast › Factions): pick a shape (shield, round, banner, lozenge, hexagon, square, no outline), a symbol and a colour. Each swatch is drawn with the other choices, so it shows the result. A picture of your own takes the symbol's place inside the shape; with neither, the crest shows the initials.
- **Two colours.** A pattern (16: halves, quarters, stripes, chequered, border…) divides the field; picking one shows the *Second colour* field. The symbol gets a thin edge so it reads on both colours.
- The drawings are in `scripts/crest.js`, the lists in `data/schema.js` (`crestShape`, `crestSymbol`, `crestPattern`). A new one goes in both.
- The other faction fields have the names used on the Factions page (Seat, Reach, Work, Resources, Current orders…); the keys in the file are unchanged.

# Folios — 29 Dec 2026

- **A folio opens as the Sigil Maker itself**, across the whole width (`sigil-maker.html#folio` in a frame, `renderFolio` in `dashboard.js`). The book stays in view beside four tabs: **Words**, **Rings**, **Style**, **Export**; the glyph codex is under the book.
- **Words** holds every text of the two pages, the table, the folio's name and your DM note. It shows on the book as you type, and in every export. Empty = the generated text (in grey), `-` = blank. **Start from the generated text** and **Edit the generated table** fill the field for you to change. A click on a text of the book goes to its field.
- **No sending back.** Each change goes into the folio at once; Save, Ctrl S, undo and the unsaved marks are the dashboard's own. The two arrows inside the editor undo its own steps.
- An empty folio shows a circle drawn from its id; it is only stored once you change something. The Sigil Maker's own circle in your browser is left alone.
- The old form, previews panel, “Edit the circle”, “Send to the folio” and “Open large” are gone.
- Undo pressed right after an edit used to go back two steps, everywhere in the dashboard; it now goes back one.

# Tables — 29 Dec 2026

- **Grids read as text.** A cell is plain, wrapped text; a click or Tab turns it into its control. Enter: same cell of the next row; Shift Enter: up; Esc: takes the change back. The arrow of a row opens the full form, the cross closes it.
- **Columns** share the width of the window (`gridMeasure`, `gridFit`). The long texts (effects, meanings, what the seer says) are now columns; links, lists of lines and drawings are read there and changed in the form. With a form open beside, the last columns that don't fit are left out.
- **Prices** read in coins (`1 gp 5 sp`), typed in cp. Glyphs and vessel outlines are drawn. A required cell left empty says *missing*.
- **Filters** by shelf, tier, property, tag…, with counts, on tables of 12 rows or more; **Show all** clears search, filters and sorting. The column that repeats the group headings is hidden, and comes back when a column is sorted.
- **Folding.** A table of more than 30 rows with groups (cards by deck, goods by shelf, pieces by set, menu by category) opens as the list of its headings; a click unfolds one, and what is unfolded is remembered while the dashboard is open. A search, a filter or a sort shows its rows unfolded.
- **Sorting** follows the order of a list of choices (Squalid, Poor, Modest…), empty cells last.
- **Small tables in the forms** (attacks, signature items, traits…): texts wrap, Enter goes to the next row; in a narrow form each entry becomes a labelled block.
- **Small window** (1100 px or less): an open row's form takes the place of the list of tables.
- Undo now also redraws the grid.

# App on the PC and Publish — 29 Dec 2026

- **App.** `admin_tools/app/athenaeum.js` (Node, no packages) serves the site to this PC only and opens `dashboard.html?app` in a Vivaldi window of its own. Reading and writing go through it (`appIO`), so no folder has to be linked. Setup: `admin_tools/app/README.md`.
- **Publish** (only in the app): lists the files that differ from the last commit. Content and the pictures it shows are ticked, other files are not; only ticked files go out, in one commit. Commits already made on this PC go out too, and are named.
- **It stops rather than guess**: a conflict, a broken data file, a DM-only file, a refused push. It never forces and never discards; the message says what happened and what to do.
- Newer changes from GitHub are merged first, and the dashboard reloads them.
- Opened without the app, the dashboard works as before.

# Colour — 29 Dec 2026

Replaces “One accent” of the restyle. Colour only where it says something; workspaces and tables still have none of their own.

- **Linked names** wear the colours of the site's links (`.kw-*` in `styles/main-style.css`): people green, places blue, creatures red, factions orange, items purple, spells teal, lore, planes and gods as there. In the forms, the links strip, the tables, Home and Ctrl K. Sessions, campaigns and the rest stay plain.
- **Values**: standing, threat, truth, notice and session status, reading tone, rarity, school of magic. In the lists, the tables and the forms' drop-downs. The table is `TINTS` in `dashboard.js` (a new list goes there), the colours are the `.v--*` classes in `dashboard.html`.
- **NPC list**: the relation to the party is now written after the role.
- **Prices** in the tables: copper, silver, gold.
- **Atlas**: places in blue, dangerous ones red, safe havens green.
- **Amber** on the left edge: DM-only fields, and warnings on Home. Gold is still what is selected.
- **Depth**: the bars are darker than the page, the list a little lighter; headings in a warm cream.

# New look — 29 Dec 2026

- **Surfaces**: three dark greens (bars and menu, list, page) instead of one near-black. The tokens are at the top of `dashboard.html`.
- **Fields** are dark and filled, **buttons** lighter, neither has an outline; the outline comes back in gold on the field in use. Corners 4px.
- **Gold** marks where you are, links, what is ticked and what is unsaved. Headings, modifiers and required marks no longer use it; warnings are a clearer orange.
- **Menu**: the lists of Cast, Chronicle and Codex are under their workspace on the left (`railTools`), also when the list is folded. No more tabs over the list, and breadcrumbs only for the Atlas, Tables and Site.
- **Pictures** in the rows of Cast: faces, the factions' crests, else the initial (`rowPic`). None in the headers.
- **Under a title**: who or what the record is (`leadLine`). Its id and file are at the foot of the ⋯ menu.
- **Neutral** is no longer written in the NPC list; the other relations are.
- **Warnings** in words, with names instead of ids (`plainIssue`); on Home, records with the same warning share a line.
- **Home** adds how the last session of the top bar's campaign ended, and its party.
- **Fixes**: “Read from the image” ran over the map's size; short fields opening a row (a glossary term's kind, a session's number) now line up with the others.

# Book covers — 30 Dec 2026

- **Look** of a tome: a tile per design, artwork and condition, each drawn with the book's own title; colour chips; emblems. Only what the chosen design can show is listed. The finished cover is in the side panel.
- **Your own picture**: “Upload…” takes one from the computer (copied into `images/bookcovers/` on save); a link works too.
- **Sigil in its place**: from a folio, a recipe file, or a circle's link pasted.

# Scrolls — 30 Dec 2026

- A tome of the kind Scroll has five shapes in **Look**, with colours, emblem or sigil, alphabet, twelve title fonts, **Colours over time** and **Condition**. Turning a book into a scroll (or back) clears its design, colours and artwork.
- **Item card** (Essentials): the tome's card in the Vault, optional. That card then shows the book (or scroll) itself, as it looks in the Library, instead of the item's picture.

# Potion texts — 30 Dec 2026

- **Brew a potion** and **Edit the potion** (it was “Change…”) open the potion maker itself in a dialog: recipe, bottle, and a **Words** tab where every text of the potion can be rewritten. It replaces the old brew window; brew marks are looked up there too.
- **Write the card's text from this potion** is ticked while the card's text is the potion's own, and left unticked once you edited the card by hand.
- **Background on the card**, at the bottom of the dialog: plain dark, circle and star, or transparent.
- Esc doesn't close this dialog: **Cancel** does.

# Potion bottles — 30 Dec 2026

- **Brew a potion** › Look of the bottle: two new lists, **Mount on the glass** and **Label shape**, and more stoppers, necks, stamps, waxes, papers, glass and liquids, under the potion maker's names.
- An active principle's liquid has four new values: Molten ember, Coiling smoke, Mother-of-pearl, Grown crystals.

# Safer saves — 30 Dec 2026

- **Changed outside this window**: before writing, a save checks that the files are still as this window read them (`onDisk`). If another dashboard window or a pull changed one, nothing is written until you choose. It matters most for `data/folios.json`, which has no copy on GitHub.
- **Folios**: a ring that can't be read is left out with a message, instead of the whole circle being replaced. Switching an uploaded font between capitals and small letters is now saved with the folio.

# Folio backups and handouts — 30 Dec 2026

- **Backups** (Tables › Folios): each save keeps a dated copy of `folios.json` in `data/backups/` (git-ignored, the last 20). The button lists what each copy holds; **Bring back** restores one folio, to be saved as usual.
- **Make a handout** (on an open folio): the open book becomes a picture in `images/handouts/` and a handout that opens it. Doing it again updates that handout.
- **Sigil Maker**: drag a ring on the plate to resize it (mouse or pen); light inks on a transparent background; SVG files hold their fonts.
- **Off-centre elements** (Sigil Maker and folios): **Inner circle** (one to six small circles, each with its own centre), **Floating sign** and **Breaking line** (straight, curved or a crack), at the end of the ring types. Drag them into place. A Circle also has an **Opening**. Existing seeds draw as before.
- **Ink effect** (same list): a bloodstain, a smudge or faded ink, placed like the others. It changes only what is above it in the ring stack. **Eight more shapes** (key, hand, serpent, chain, dagger, tree, skull, hourglass) for Star or figure and Floating sign.
- **A sign from the codex** is now also a shape of Star or figure: any letter or sign, at any size, outlined or solid. Select the figure and click the sign in the codex.

# Folios in the whole window, notes, damage, puzzles; circles in books — 30 Dec 2026

- **A folio takes the whole window**: the dashboard's bar, rail and list step aside until **← Folios**. **Both / Left / Right** shows the two pages fitted to the window, or one alone and larger; **Hide tools** gives the book the whole width.
- The book in the editor is now painted by the same code as the PDF, the PNG and the handout: what a tear hides on screen is hidden in all of them.
- **Page**: drag over words to underline them, cross them out, ring them or write a note in the margin. Notes have a hand, an ink, a tilt, and an arrow or a ring. Damage: torn corner, burnt edge, missing strip, burn hole, water stain, spilt ink. Drag any of them.
- **Puzzle**: click signs and letters to take them out, or whole rings; choose what stands in their place. **See the players' copy** shows it and puts it in every export; the folio keeps the full circle as the solution. The generated text does not name what is missing, and a warning tells you when your own text does. **Handout** proposes the players' copy first.
- **Sigil Maker and folios**: **Behind the signs** (paper, nothing with the lines stopping at the edge, or nothing with the lines running on), for one ring or for all; three **states for a battle map** (dormant, active, spent); **Reveal**, full screen, and an SVG that draws itself; 52 more mottoes, by language, with their meaning and source. **New circle** draws them too, by lot: an old seed typed in again gives the same circle, but often with other words (a saved circle keeps its own).
- **Magic circles** of a tome (Text): add one, pick a folio or its players' copy, **Put it in the text**. The preview shows them.
- **Inner circle → Circle**: a small circle drawn from a seed, or one of your own, from a recipe file, a link or (in a folio) another folio. It is a copy, with its own inks or those of the circle around it, without its hidden rings, faded or smeared areas. A circle of yours that holds another works too, two levels deep.

# The inside of the books: pages, images — 30 Dec 2026

- A tome has a new card, **Pages**, under an open book that follows every change (turn its pages with the arrows on either side; the count is under it): paper, condition, writing, size, columns, drop caps, border, ornament, title page, ribbon, endpaper, **ex-libris** and **library stamps**, with their own words and inks. **As the cover** = what suits the cover design.
- **Title page**: eleven styles, shown with the book's own title. **Endpaper**: eleven patterns, each in ten colours (**Its colours**).
- **Illuminated initial**: eighteen styles of Initialis, drawn with the book's own first letter. **Show me others**, **More like this one**, or paste the link of one from its site.
- **Images**, at the end of **Text**: upload, caption, size, and the place: click a dot on the little page, or choose **Beside its passage**. **Put it in the text** writes `[image: Name]` before the paragraph the cursor is in, and moves it there later.
- The help of **Text** lists the new marks: underlined, crossed out, notes in the margin, footnotes.
- These fields are in `admin_tools/book-fields.js`; the drawings are the site's own (`scripts/book-pages.js`).

# Quests and leads — 31 Dec 2026

- **Session › Loot & leads.** *Future leads* is now **New leads**: one line per lead, with its quest (or **+ New quest…**, written on the spot in the campaign). Above it, **Settled this session** lists the leads of the earlier sessions that are still open: tick the ones that ended, choose Done, Failed or Dropped, and say what came of it.
- A ticked lead is changed in the session where it came up, so that session is marked unsaved too.
- **Campaign › Quests.** A quest also has a kind (main, side), how and in which session it ended, and the people and places tied to it.
- These fields are in `admin_tools/lead-fields.js`.

# Folios as books or scrolls — 31 Dec 2026

- **Look**, a new tab of a folio: its shape (open book, scroll, long scroll), paper, condition, writing, drop caps, illuminated initials (Initialis), border and ornament. They are the fields and the drawings of the Library's books. A folio you leave alone looks as before.
- **Six tabs**: Text, Look, Circle (Rings; Style and inks), Marks (was Page), Puzzle, Export. **Whole / Text / Circle** replaces Both / Left / Right.
- **Marks** adds library stamps, chalk and gold ink. Notes and damage follow the folio when its shape changes; a hole in a scroll goes right through.
- **Too long**: a text that no longer fits its page is announced in Text. A scroll grows with it.
- **Share** (was Handout): a handout, or **a copy in the Library**, as a book or a scroll players can read. It never holds the seed, the hidden rings, the missing signs or your DM note. Doing it again updates it.
- **Save** no longer opens the review window when only folios changed: they are never published, and a dated backup is kept. The bar keeps its place.
- **Scrolls of the Library** have the Pages card too: writing, size, lines, drop caps, ornament.
- Files: `admin_tools/folio-page.js` (shapes, paper, layout), `admin_tools/book-fields.js` and `.css` (pickers).

# Books in the whole window, a divider, more sigils — 31 Dec 2026

- **A tome takes the whole window**, like a folio: the cover or the open book on the left, six tabs on the right (Details, Cover, Front matter, Pages, Text, Pictures), most of them cut in two to four parts. **Cover / Inside** picks what is on show; it also follows the tab. **← Tomes** goes back to the list, which now shows every cover.
- **Click in the book**: on its text, the cursor goes to that word; on the title page, the border or a stamp, the tab that sets it opens. The other way round, the book turns to the page the cursor is in.
- **Text**: go to a chapter, buttons for the marks, **Picture** and **Circle** menus. **Put it in the text** now asks you to click the paragraph it goes before.
- **Divider**: drag the bar between the visuals and the settings (arrow keys work too, a double click brings the usual width back). Folios and books share the width, kept in this browser.
- **Saved** is written in the Save button; nothing appears over the folio or the book any more.
- Long books are redrawn much faster.
- **Sigil Maker, players**: under the book, **Shape** (book or scroll) and **Drop cap** (the grimoire's own, uncial, plain, none, or a letter of Initialis). Both go into the exports, the recipe and the link.
- **Five more purposes**: Binding, Scrying, Healing, Cursing, Communion. The circles of the first five have not changed.
- Files: `admin_tools/book-studio.js` and `.css`, `admin_tools/divider.js` and `.css`.
