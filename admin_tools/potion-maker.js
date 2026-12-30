// admin_tools/potion-maker.js — the potion maker (admin_tools/potion-maker.html), DM only
//
// Distill from a seed or pick a recipe, dress the bottle, keep it on a shelf
// (this browser only), and read everything about it: effect, reactions, value,
// craft DC, the brew mark players get at an alchemist's Workbench.
// Everything about potions themselves (rules, naming, drawing) lives in
// scripts/alchemy-engine.js. A potion becomes a Vault card in the dashboard
// (an item's “Brew a potion”, or “Import a recipe” with a file saved here).
//
// Players meet potions on POI pages: in shops (bottle, name, price) and at an
// alchemist's Workbench (craft DC, tool, price): scripts/market.js.
// Opened with ?guild (the Scribe's Guild pop-up in the site's footer), this is
// the player version: bottle, name, look, reagents and their lore only. No
// rarity, properties, effects, reactions, value, DC or brew mark, no Markdown
// or recipe file (both carry them), and a shelf of its own.
//
// The Words tab (DM only) rewrites any text of the potion by hand; only what was
// rewritten is kept, as `words` beside the recipe (see WORD_KEYS in the engine).
//
// Opened at “#card” in a frame, this is the dashboard's “Brew a potion”
// (potionBrewer in dashboard.js), which owns the item card:
//   here -> dashboard   potion-ready · potion-change {record}
//   dashboard -> here   potion-edit {db, stocks, record, mark}
// The dashboard sends the reagents as they stand there, saved or not.

document.addEventListener("DOMContentLoaded", async () => {
  "use strict";

  const A = window.Alchemy;
  const esc = A.esc;
  const $ = (id) => document.getElementById(id);

  const PLAYER = document.documentElement.classList.contains("is-guild");
  const SHELF_STORAGE_KEY = PLAYER ? "athenaeum_guild_shelf_v1" : "athenaeum_apothecary_shelf_v1";
  const DEFAULT_SEED = "ATHENAEUM-01";
  const FRAMED = document.documentElement.classList.contains("is-framed");

  let DB = null;
  let currentPotion = null;
  let words = {};    // the DM's own texts of the current potion
  let stocks = [];   // what each alchemist stocks: a brew mark is looked up there first

  // --- 1. SMALL UTILITIES --------------------------------------------------
  // The toast is fixed to the screen: out of <body>, whose filter would pin it
  // to the page instead (see liftOutOfBody, general-scripts.js).
  liftOutOfBody($("toast"));
  let toastTimer = 0;
  // undo = what an “Undo” button in the message does
  function toast(message, isError = false, undo = null) {
    const el = $("toast");
    el.textContent = message;
    el.classList.toggle("has-undo", Boolean(undo));
    if (undo) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "alch-btn";
      btn.textContent = "Undo";
      btn.addEventListener("click", () => { el.classList.remove("is-visible"); undo(); });
      el.append(btn);
    }
    el.classList.toggle("alch-toast--error", isError);
    el.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("is-visible"), undo ? 12000 : isError ? 5200 : 2600);
  }

  function flashButton(btn, text) {
    if (!btn) return;
    const target = btn.querySelector("[data-flash]") || btn;
    const original = target.dataset.label || target.textContent;
    target.dataset.label = original;
    target.textContent = text;
    setTimeout(() => { target.textContent = original; }, 1400);
  }

  // localStorage can be full, disabled or unavailable (private windows):
  // reads fall back, writes report failure instead of throwing mid-action.
  function storageRead(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function storageWrite(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      toast("Could not save: this browser's storage is full or disabled.", true);
      return false;
    }
  }

  function downloadFile(filename, content, mimeType) {
    const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Revoking straight away can cancel the download in some browsers.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const fileSlug = (text, fallback) =>
    String(text || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || fallback;

  const newUid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

  // --- 2. BOTTLE CONTROLS <-> SETTINGS OBJECT ------------------------------
  let fillOverrideActive = false;

  function readStudio() {
    return A.normaliseStudio({
      showSeal: $("toggle-seal").checked,
      showLabel: $("toggle-label").checked,
      wax: $("cust-wax").value,
      stamp: $("cust-stamp").value,
      neck: $("cust-neck").value,
      vellum: $("cust-vellum").value,
      glass: $("cust-glass").value,
      stopper: $("cust-stopper").value,
      mount: $("cust-mount").value,
      labelShape: $("cust-labelShape").value,
      texture: $("cust-texture").value,
      fillOverrideActive,
      fillValue: $("cust-fill").value,
      colorEnable: $("cust-color-enable").checked,
      col1: $("cust-col-primary").value,
      col2: $("cust-col-secondary").value,
      labelText: $("cust-label-text").value,
      labelSub: $("cust-label-sub").value
    });
  }

  function writeStudio(raw) {
    const s = A.normaliseStudio(raw);
    $("toggle-seal").checked = s.showSeal;
    $("toggle-label").checked = s.showLabel;
    $("cust-wax").value = s.wax;
    $("cust-stamp").value = s.stamp;
    $("cust-neck").value = s.neck;
    $("cust-vellum").value = s.vellum;
    $("cust-glass").value = s.glass;
    $("cust-stopper").value = s.stopper;
    $("cust-mount").value = s.mount;
    $("cust-labelShape").value = s.labelShape;
    $("cust-texture").value = s.texture;
    fillOverrideActive = s.fillOverrideActive;
    $("cust-color-enable").checked = s.colorEnable;
    $("cust-col-primary").value = s.col1;
    $("cust-col-secondary").value = s.col2;
    $("cust-label-text").value = s.labelText;
    $("cust-label-sub").value = s.labelSub;
    syncAutoControls(s.fillValue);
  }

  // Controls left on "auto" mirror what the current potion resolves to.
  function syncAutoControls(explicitFill) {
    const slider = $("cust-fill");
    if (fillOverrideActive) {
      if (explicitFill !== undefined) slider.value = explicitFill;
      $("fill-readout").textContent = `${slider.value}%`;
    } else {
      $("fill-readout").textContent = "Auto";
      if (currentPotion) slider.value = Math.round(currentPotion.baseFill * 100);
    }
    if (currentPotion && !$("cust-color-enable").checked) {
      $("cust-col-primary").value = currentPotion.active.color;
      $("cust-col-secondary").value = currentPotion.catalyst.color;
    }
  }

  // --- 3. RECIPE CONTROLS --------------------------------------------------
  function readRecipe() {
    return {
      vessel: $("sel-vessel").value,
      solvent: $("sel-solvent").value,
      active: $("sel-active").value,
      catalyst: $("sel-catalyst").value
    };
  }

  function writeRecipe(recipe) {
    $("sel-vessel").value = recipe.vessel;
    $("sel-solvent").value = recipe.solvent;
    $("sel-active").value = recipe.active;
    $("sel-catalyst").value = recipe.catalyst;
  }

  // The DM also reads each reagent's rarity and property in the list.
  function populateSelect(selectId, items) {
    const tag = (id) => (DB.reagents.tags.find((t) => t.id === id) || { name: id }).name;
    const about = (item) => (PLAYER ? "" : [item.rarity && A.rarityLabel(item.rarity), item.tag && tag(item.tag)].filter(Boolean).join(", "));
    $(selectId).innerHTML = items.map((item) =>
      `<option value="${esc(item.id)}">${esc(item.name)}${about(item) ? ` (${esc(about(item))})` : ""}</option>`).join("");
  }

  function populateRecipe() {
    populateSelect("sel-vessel", DB.vessels);
    populateSelect("sel-solvent", DB.reagents.solvents);
    populateSelect("sel-active", DB.reagents.actives);
    populateSelect("sel-catalyst", DB.reagents.catalysts);
  }

  // The choices of the Bottle tab: the engine's parts, under its names.
  function populateStudio() {
    const names = (palette) => Object.fromEntries(Object.entries(palette).map(([id, p]) => [id, p.name]));
    const lists = { ...A.PART_NAMES, wax: names(A.WAX_PALETTES), vellum: names(A.VELLUM_PALETTES) };
    for (const [key, options] of Object.entries(lists)) {
      $(`cust-${key}`).innerHTML = `<option value="auto">${key === "texture" ? "Auto (from the active principle)" : "Auto"}</option>`
        + Object.entries(options).map(([id, name]) => `<option value="${esc(id)}">${esc(name)}</option>`).join("");
    }
  }

  const texts = () => A.potionTexts(currentPotion, readStudio());

  function showPotion(potion) {
    currentPotion = potion;
    potion.words = words;
    syncAutoControls();
    renderBottle();
    renderDetails();
    renderWords();
  }

  // Words belong to the potion they were written for: another potion starts
  // without them, another reagent without that reagent's. “Undo” goes back to
  // the potion and its words.
  const WORDS_OF_PART = {
    vessel: ["slots"],
    solvent: ["solventName", "solventSub", "solventLore", "reactions"],
    active: ["activeName", "activeSub", "activeLore", "index", "effect", "effectLabel", "reactions"],
    catalyst: ["catalystName", "catalystSub", "catalystLore", "modifier", "modifierLabel", "cardCatalyst", "reactions"]
  };
  function dropWords(keys, message) {
    const gone = (keys || Object.keys(words)).filter((k) => k in words);
    if (!gone.length) return;
    const before = { words, recipe: A.recipeOf(currentPotion), seed: currentPotion.seed, studio: readStudio(), typed: $("seed-input").dataset.shown || "" };
    words = Object.fromEntries(Object.entries(words).filter(([k]) => !gone.includes(k)));
    toast(message, false, () => {
      words = before.words;
      writeRecipe(before.recipe);
      setSeedInput(before.typed);
      writeStudio(before.studio);
      showPotion(A.brew(DB, before.recipe, before.seed));
    });
  }

  // The seed box, and the seed it held for the potion on screen (what is typed
  // in it may not be distilled yet)
  function setSeedInput(value) {
    $("seed-input").value = value;
    $("seed-input").dataset.shown = value;
  }

  function brewFromSeed(seedStr) {
    dropWords(null, "A new potion: your words for the last one are gone.");
    const recipe = A.recipeFromSeed(DB, seedStr);
    writeRecipe(recipe);
    setSeedInput(seedStr);
    showPotion(A.brew(DB, recipe, seedStr));
  }

  // A hand-picked recipe is its own seed.
  function brewFromSelections(part) {
    const potion = A.brew(DB, readRecipe());
    if (!potion) return;
    dropWords(WORDS_OF_PART[part], `Your words about the last ${part === "active" ? "active principle" : part} are gone.`);
    setSeedInput("");
    showPotion(potion);
  }

  // A brew mark read out at a Workbench: the alchemists' stocks first (a mark
  // is unique there), then the whole archive.
  function useMark(recipe) {
    dropWords(null, "Another potion: your words for the last one are gone.");
    writeRecipe(recipe);
    setSeedInput("");
    showPotion(A.brew(DB, recipe));
  }
  function findMark() {
    const mark = $("mark-input").value;
    const out = $("mark-out");
    if (!mark.trim()) return;
    let found = A.findByMark(DB, mark, stocks);
    const where = found.length ? "at an alchemist" : "in the whole archive";
    if (!found.length) found = A.findByMark(DB, mark);
    out.hidden = false;
    if (!found.length) { out.textContent = "No mix has this mark. Six letters, like LR7-YR9."; return; }
    useMark(found[0]);
    if (found.length === 1) { out.textContent = `Found ${where}.`; return; }
    out.innerHTML = `${found.length} mixes share this mark (${where}): `
      + found.map((x, i) => `<button type="button" class="alch-link" data-alt="${i}">${esc(A.brew(DB, x).title)}</button>`).join(" · ");
    out.querySelectorAll("[data-alt]").forEach((btn) => btn.addEventListener("click", () => useMark(found[Number(btn.dataset.alt)])));
  }

  // --- 4. BOTTLE & RECORD --------------------------------------------------
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  function renderBottle() {
    if (!currentPotion) return;
    const studio = readStudio();
    const resolved = A.resolveStudio(currentPotion, studio);
    $("potion-stage").innerHTML = A.renderSVG(currentPotion, studio, {
      uid: "main",
      title: texts().title,
      animate: !reducedMotion.matches
    });
    $("potion-stage").firstElementChild.id = "potion-svg";
    // the alcove glows with the liquid's colour
    $("specimen-alcove").style.setProperty("--alch-glow", resolved.col1);
    tellDashboard();
  }

  // In the dashboard's frame: each change goes back at once.
  function tell(message) {
    parent.postMessage(message, location.protocol === "file:" ? "*" : location.origin);
  }
  function tellDashboard() {
    if (FRAMED && currentPotion) tell({ type: "potion-change", record: A.potionRecord(currentPotion, readStudio()) });
  }

  const KIND = {
    boon: { label: "Synergy", icon: "auto_awesome" },
    bane: { label: "Adverse reaction", icon: "warning" },
    quirk: { label: "Oddity", icon: "help" }
  };

  // The potion's record: what players could learn of it (name, look, flavour,
  // the reagents' lore), then the DM's ledger (rules, value, DC, brew mark).
  // Each text carries its word's key: the DM clicks it to go to its field.
  function renderDetails() {
    const p = currentPotion;
    if (!p) return;
    const T = texts();
    const word = (key) => (PLAYER ? "" : ` data-goto="${key}"`);
    // <tag class data-goto>text</tag>, or nothing for a text left blank
    const put = (key, tag, cls, text = T[key]) =>
      (text ? `<${tag}${cls ? ` class="${cls}"` : ""}${word(key)}>${A.rich(text)}</${tag}>` : "");
    const tagInfo = (name) => DB.reagents.tags.find((t) => t.name.toLowerCase() === name.toLowerCase());
    const tags = T.tags.split(",").map((t) => t.trim()).filter(Boolean).map((name) => {
      const info = tagInfo(name);
      const glyph = info && info.glyph ? `<span class="alch-glyph" aria-hidden="true">${esc(info.glyph)}</span>` : "";
      return `<span class="alch-tag"${word("tags")} title="${esc(info ? info.description : "")}">${glyph}${esc(name)}</span>`;
    }).join("");
    const reagent = (glyph, part) => `
        <div class="alch-reagent">
          ${T[`${part}Role`] ? `<span class="alch-reagent__role"${word(`${part}Role`)}><span class="alch-glyph" aria-hidden="true">${glyph}</span> ${A.rich(T[`${part}Role`])}</span>` : ""}
          ${put(`${part}Name`, "span", "alch-reagent__name")}
          ${PLAYER && part === "catalyst" ? "" : put(`${part}Sub`, "span", "alch-reagent__sub")}
          ${put(`${part}Lore`, "span", "alch-reagent__lore")}
        </div>`;
    // a rule not written in the archive yet says where to write it
    const rule = (key, missing) => {
      const text = T[key] || (T.made[key] || words[key] ? "" : missing);
      return text ? `<div>${put(`${key}Label`, "dt", "")}${put(key, "dd", "", text)}</div>` : "";
    };
    const stat = (label, value, note, fixed) => (value ? `<div class="alch-stat">${put(label, "span", "alch-label")}`
      + (fixed ? `<span class="alch-stat__value">${esc(value)}</span>` : put(value, "span", "alch-stat__value"))
      + `${put(note, "span", "alch-stat__note")}</div>` : "");
    const rarity = [T.type, A.rarityLabel(T.rarity)].filter(Boolean).join(", ");

    $("output-panel").innerHTML = `
      <header class="alch-folio__head">
        <p class="alch-folio__meta">
          ${PLAYER ? "" : `<span class="alch-rarity alch-rarity--${esc(T.rarity)}"${word("type")}>${esc(rarity)}</span>`}
          ${T.index ? `<span${word("index")}>${esc(`${T.indexLabel} ${T.index}`.trim())}</span>` : ""}
          ${put("form", "span", "")}
          ${put("slots", "span", "")}
        </p>
        <div class="alch-folio__title-row">
          <h2 id="folio-title" class="alch-folio__title" contenteditable="true" spellcheck="false" role="textbox" aria-label="Potion name" title="Click to rename">${esc(T.title)}</h2>
          <button type="button" id="btn-edit-title" class="alch-btn alch-btn--icon" title="Rename" aria-label="Rename the potion">
            <span class="material-symbols-outlined" aria-hidden="true">edit</span>
          </button>
        </div>
        ${PLAYER || !tags ? "" : `<div class="alch-tags">${tags}</div>`}
      </header>

      ${put("flavour", "p", "alch-quote")}
      ${T.oddity ? `<p class="alch-oddity"${word("oddity")}><span class="material-symbols-outlined" aria-hidden="true">visibility</span><span>${A.rich(T.oddity)}</span></p>` : ""}

      ${put("reagentsHeading", "h3", "alch-rubric")}
      <div class="alch-reagents">
        ${reagent("☿", "solvent")}
        ${reagent("🜍", "active")}
        ${reagent("🜔", "catalyst")}
      </div>

      ${PLAYER ? "" : `<section class="alch-ledger" aria-label="DM ledger">
        ${put("effectsHeading", "h3", "alch-rubric")}
        <dl class="alch-effects">
          ${rule("use", "")}
          ${rule("effect", "No effect written yet (dashboard → Active principles).")}
          ${rule("modifier", "No change written yet (dashboard → Catalysts).")}
        </dl>

        ${put("reactionsHeading", "h3", "alch-rubric")}
        <ul class="alch-reactions">${T.reactions.length
          ? T.reactions.map((r) => `
            <li class="alch-reaction alch-reaction--${r.kind}"${word("reactions")}>
              <span class="material-symbols-outlined" aria-hidden="true">${KIND[r.kind].icon}</span>
              <span><strong>${A.rich(r.name)}</strong> <span class="alch-reaction__kind">${KIND[r.kind].label}${r.between ? ` · ${esc(r.between)}` : ""}</span><br>${A.rich(r.effect || (words.reactions ? "" : "No effect written yet."))}</span>
            </li>`).join("")
          : T.stableName || T.stableText ? `<li class="alch-reaction"${word("stableText")}>
              <span class="material-symbols-outlined" aria-hidden="true">verified</span>
              <span><strong>${A.rich(T.stableName)}</strong><br>${A.rich(T.stableText)}</span>
            </li>` : ""}</ul>

        <div class="alch-appraisal">
          ${T.value ? stat("valueLabel", "value", "valueNote") : ""}
          ${T.dc ? stat("dcLabel", "dc", "kit") : ""}
          ${stat("markLabel", A.brewMark(A.recipeOf(p)), "markNote", true)}
        </div>
      </section>`}

      <div class="alch-actions">
        <button type="button" id="btn-save-shelf" class="alch-btn alch-btn--gold">
          <span class="material-symbols-outlined" aria-hidden="true">bookmark_add</span><span data-flash>Save to shelf</span>
        </button>
        ${PLAYER ? "" : `<button type="button" id="btn-copy-md" class="alch-btn">
          <span class="material-symbols-outlined" aria-hidden="true">content_copy</span><span data-flash>Copy as Markdown</span>
        </button>
        <button type="button" id="btn-save-recipe" class="alch-btn" title="A small file the dashboard turns into a Vault card (an item's “Import a recipe”)">
          <span class="material-symbols-outlined" aria-hidden="true">description</span><span data-flash>Save recipe</span>
        </button>`}
        <span class="alch-field alch-export">
          <button type="button" id="btn-dl-svg" class="alch-btn">
            <span class="material-symbols-outlined" aria-hidden="true">download</span><span data-flash>Bottle as SVG</span>
          </button>
          <select id="svg-backdrop" aria-label="Background of the SVG">
            <option value="none">Transparent</option>
            <option value="circle"${svgBackdrop === "circle" ? " selected" : ""}>Circle and star</option>
          </select>
        </span>
      </div>
    `;

    const titleEl = $("folio-title");
    titleEl.addEventListener("input", () => {
      setWord("title", titleEl.textContent.replace(/\s+/g, " ").trim().slice(0, 120));
      renderWords();
      tellDashboard();
    });
    titleEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        titleEl.blur();
      }
    });
    // Paste as plain text only (no markup inside the heading).
    titleEl.addEventListener("paste", (e) => {
      e.preventDefault();
      const text = (e.clipboardData?.getData("text/plain") || "").replace(/\s+/g, " ");
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount) return;
      sel.deleteFromDocument();
      sel.getRangeAt(0).insertNode(document.createTextNode(text));
      sel.collapseToEnd();
      titleEl.dispatchEvent(new Event("input"));
    });
    // An emptied title falls back to the generated name, and the bottle's
    // accessible name follows the rename.
    titleEl.addEventListener("blur", () => {
      if (!titleEl.textContent.trim()) titleEl.textContent = texts().title;
      renderBottle();
    });

    $("btn-edit-title").addEventListener("click", () => {
      titleEl.focus();
      const range = document.createRange();
      range.selectNodeContents(titleEl);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    });

    $("btn-save-shelf").addEventListener("click", saveCurrentToShelf);
    if (!PLAYER) {
      $("btn-save-recipe").addEventListener("click", saveRecipe);
      $("btn-copy-md").addEventListener("click", copyMarkdown);
    }
    $("btn-dl-svg").addEventListener("click", downloadSVG);
    $("svg-backdrop").addEventListener("change", (e) => { svgBackdrop = e.target.value; });
  }

  // --- 4b. WORDS (DM only) -------------------------------------------------
  // key, label, and the lines of a long text. An empty field shows the
  // generated text in grey, and takes it when it is clicked, ready to be edited:
  // a field left as it was generated is not a word of the DM's.
  const WORD_GROUPS = [
    ["Name and top line", [["title", "Name"], ["type", "Type", "half"], ["rarity", "Rarity", "half"], ["index", "Index, on the label too", "half"], ["form", "Form", "half"], ["slots", "Slots", "half"], ["tags", "Properties", "half"]]],
    ["Description", [["flavour", "What players notice", "long"], ["oddity", "Oddity", "long"]]],
    ["Solvent", [["solventName", "Name"], ["solventSub", "Detail"], ["solventLore", "Lore", "long"]]],
    ["Active principle", [["activeName", "Name"], ["activeSub", "Detail"], ["activeLore", "Lore", "long"]]],
    ["Catalyst", [["catalystName", "Name"], ["catalystSub", "Detail"], ["catalystLore", "Lore", "long"]]],
    ["What it does", [["use", "Use", "long"], ["effect", "Effect", "long"], ["modifier", "What the catalyst changes", "long"]]],
    ["Reactions", "reactions"],
    ["Value and craft", [["value", "Market value", "half"], ["valueNote", "Note", "half"], ["dc", "Craft DC", "half"], ["kit", "Tool", "half"]]],
    ["Only on the Vault card", [["summary", "One line, front of the card", "long"], ["cardCatalyst", "Heading of the catalyst’s change", "half"], ["weight", "Weight", "half"]]],
    ["Headings and labels", [["indexLabel", "Index", "half"], ["reagentsHeading", "Reagents", "half"], ["solventRole", "Solvent"], ["activeRole", "Active principle"], ["catalystRole", "Catalyst"],
      ["effectsHeading", "Effects", "half"], ["useLabel", "Use", "half"], ["effectLabel", "Effect"], ["modifierLabel", "Catalyst’s change"], ["reactionsHeading", "Reactions", "half"], ["valueLabel", "Value", "half"],
      ["dcLabel", "Craft DC", "half"], ["markLabel", "Brew mark", "half"], ["markNote", "Under the brew mark"]]]
  ];
  const STABLE = [["stableName", "When there is none: name"], ["stableText", "When there is none: text", "long"]];

  // An empty or generated text is no word of the DM's
  function setWord(key, text) {
    if (!text.trim() || text.trim() === texts().made[key]) delete words[key];
    else words[key] = text;
  }

  const wordField = ([key, label, size]) => `
    <div class="alch-field${size === "half" ? "" : " alch-field--wide"}">
      <label class="alch-label" for="w-${key}">${label}</label>
      ${key === "rarity" ? `<select id="w-rarity" data-word="rarity"><option value=""></option>${A.WORD_RARITIES.map((x) => `<option value="${x}">${esc(A.rarityLabel(x))}</option>`).join("")}</select>`
        : size === "long" ? `<textarea id="w-${key}" data-word="${key}" rows="3"></textarea>`
        : `<input type="text" id="w-${key}" data-word="${key}" autocomplete="off">`}
    </div>`;

  function buildWords() {
    $("words-fields").innerHTML = WORD_GROUPS.map(([name, fields], i) => `
      <details class="alch-words__group"${i ? "" : " open"}><summary>${name}</summary>
        ${fields === "reactions" ? `<div id="w-reactions" tabindex="-1"></div>` : ""}
        <div class="alch-grid">${(fields === "reactions" ? STABLE : fields).map(wordField).join("")}</div>
      </details>`).join("");

    const box = $("panel-words");
    box.addEventListener("focusin", (e) => {
      const el = e.target;
      if (el.dataset.word && el.tagName !== "SELECT" && !el.value) el.value = texts().made[el.dataset.word];
    });
    box.addEventListener("focusout", (e) => { if (e.target.dataset.word) renderWords(); });
    box.addEventListener("input", (e) => {
      const el = e.target;
      if (el.dataset.word) setWord(el.dataset.word, el.value);
      else if (el.dataset.cell) words.reactions[Number(el.dataset.row)][el.dataset.cell] = el.value;
      else return;
      wordsChanged(el.dataset.word === "index" || el.dataset.word === "title");
    });
    box.addEventListener("click", (e) => {
      const act = e.target.closest("[data-reaction]");
      if (!act) return;
      const row = Number(act.dataset.row);
      if (act.dataset.reaction === "auto") delete words.reactions;
      else {
        if (!words.reactions) words.reactions = texts().made.reactions.map((x) => ({ ...x }));
        if (act.dataset.reaction === "add") words.reactions.push({ kind: "quirk", name: "", between: "", effect: "" });
        if (act.dataset.reaction === "del") words.reactions.splice(row, 1);
      }
      renderReactions();
      wordsChanged();
      const last = $("w-reactions").querySelectorAll('[data-cell="name"]');
      if (act.dataset.reaction === "add") last[last.length - 1].focus();
      else ($("w-reactions").querySelector("[data-reaction]") || $("w-reactions")).focus();
    });
    $("btn-reset-words").addEventListener("click", () => {
      const before = words;
      const potion = currentPotion;
      if (!Object.keys(before).length) return;
      words = {};
      showPotion(potion);
      toast("Every text is generated again.", false, () => { if (currentPotion === potion) { words = before; showPotion(potion); } });
    });
    // A click on a text of the record goes to its field
    $("output-panel").addEventListener("click", (e) => {
      const el = e.target.closest("[data-goto]");
      if (el && !String(window.getSelection())) goToWord(el.dataset.goto);
    });
  }

  function wordsChanged(bottleToo) {
    currentPotion.words = words;
    if (bottleToo) renderBottle(); else tellDashboard();
    renderDetails();
    markWords();
  }

  function renderWords() {
    if (PLAYER) return;
    const { made } = texts();
    $("panel-words").querySelectorAll("[data-word]").forEach((el) => {
      const key = el.dataset.word;
      if (el.tagName === "SELECT") el.options[0].textContent = `Auto (${A.rarityLabel(made[key])})`;
      else el.placeholder = made[key] || "Empty";
      if (el !== document.activeElement) el.value = words[key] || "";
    });
    if (!$("w-reactions").contains(document.activeElement)) renderReactions();
    markWords();
  }

  function renderReactions() {
    const own = words.reactions;
    const list = own || texts().made.reactions;
    const input = (i, cell, label, value) => `<label class="alch-field"><span class="alch-label">${label}</span><input type="text" data-row="${i}" data-cell="${cell}" value="${esc(value)}" autocomplete="off"></label>`;
    $("w-reactions").innerHTML = (own ? own.map((x, i) => `
      <div class="alch-words__reaction">
        <div class="alch-grid">
          ${input(i, "name", "Name", x.name)}
          <label class="alch-field"><span class="alch-label">Kind</span><select data-row="${i}" data-cell="kind">${Object.entries(KIND).map(([id, k]) => `<option value="${id}"${id === x.kind ? " selected" : ""}>${k.label}</option>`).join("")}</select></label>
        </div>
        ${input(i, "between", "Between", x.between)}
        <label class="alch-field"><span class="alch-label">Effect</span><textarea rows="3" data-row="${i}" data-cell="effect">${esc(x.effect)}</textarea></label>
        <button type="button" class="alch-btn alch-btn--quiet alch-btn--danger" data-reaction="del" data-row="${i}">Remove</button>
      </div>`).join("") : `<p class="alch-hint">${list.length ? list.map((x) => esc(x.name)).join(", ") : "None."}</p>`)
      + `<div class="alch-words__acts">${own || !list.length ? `<button type="button" class="alch-btn" data-reaction="add">Add a reaction</button>` : `<button type="button" class="alch-btn" data-reaction="own">Edit the reactions</button>`}
        ${own ? `<button type="button" class="alch-btn alch-btn--quiet" data-reaction="auto">Back to the generated ones</button>` : ""}</div>`;
  }

  // The rewritten texts are marked in the tab, and counted on it
  function markWords() {
    $("panel-words").querySelectorAll("[data-word]").forEach((el) => el.closest(".alch-field").classList.toggle("is-own", el.dataset.word in words));
    const count = Object.keys(words).length;
    $("words-count").textContent = count ? String(count) : "";
    $("btn-reset-words").disabled = !count;
  }

  function goToWord(key) {
    showTab("words");
    const field = key === "reactions" ? $("w-reactions") : $(`w-${key}`);
    field.closest("details").open = true;
    if (key === "reactions" && !words.reactions) field.querySelector("[data-reaction]").click();
    const target = key === "reactions" ? field.querySelector("input, button") : field;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "center", behavior: reducedMotion.matches ? "auto" : "smooth" });
  }

  // --- 5. THE SHELF (localStorage + JSON backup) ---------------------------
  // A shelf entry stores the recipe, seed, bottle settings and words, never markup:
  // thumbnails are redrawn from that, so they cannot go stale and an imported
  // file cannot smuggle HTML into the page.
  function cleanShelfEntry(item, fallbackUid) {
    if (!item || typeof item !== "object" || !item.recipe || typeof item.recipe !== "object") return null;
    const recipe = {};
    for (const key of ["vessel", "solvent", "active", "catalyst"]) {
      if (typeof item.recipe[key] !== "string" || !item.recipe[key]) return null;
      recipe[key] = item.recipe[key].slice(0, 120);
    }
    const title = typeof item.title === "string" ? item.title.replace(/\s+/g, " ").trim().slice(0, 120) : "";
    if (!title) return null;
    const uid = typeof item.uid === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(item.uid) ? item.uid : fallbackUid;
    return {
      uid,
      title,
      code: typeof item.code === "string" ? item.code.slice(0, 12) : "",
      seed: typeof item.seed === "string" && item.seed ? item.seed.slice(0, 400) : A.recipeSeed(recipe),
      recipe,
      studio: A.normaliseStudio(item.studio),
      // the other texts may tell what a potion does: not for the players' version
      words: PLAYER ? {} : A.normaliseWords(item.words)
    };
  }

  function getShelfItems() {
    const raw = storageRead(SHELF_STORAGE_KEY, []);
    if (!Array.isArray(raw)) return [];
    return raw.map((item) => cleanShelfEntry(item, newUid())).filter(Boolean);
  }

  function setShelfItems(items) {
    const ok = storageWrite(SHELF_STORAGE_KEY, items);
    renderShelf();
    return ok;
  }

  function saveCurrentToShelf() {
    const p = currentPotion;
    const T = texts();
    const entry = {
      uid: newUid(),
      title: T.title,
      code: T.index.slice(0, 12),
      seed: p.seed,
      recipe: A.recipeOf(p),
      studio: readStudio(),
      words: A.normaliseWords(words)
    };
    if (setShelfItems([entry, ...getShelfItems()])) flashButton($("btn-save-shelf"), "Shelved");
  }

  function loadEntry(item) {
    // Same seed as when it was shelved, so fill level, label glyphs and
    // auto-styling come back exactly as saved.
    const potion = A.brew(DB, item.recipe, item.seed);
    if (!potion) {
      const { missing } = A.resolveRecipe(DB, item.recipe);
      toast(`Cannot load “${item.title}”: unknown ${missing.join(", ")}.`, true);
      return false;
    }
    dropWords(null, `“${item.title}” is on the bench: your words for the last potion are gone.`);
    // (a name on the shelf that is not the generated one was given by hand)
    words = { ...item.words, ...(item.title && item.title !== potion.title ? { title: item.title } : {}) };
    writeRecipe(item.recipe);
    setSeedInput(item.seed === A.recipeSeed(item.recipe) ? "" : item.seed);
    currentPotion = potion;
    potion.words = words;
    writeStudio(item.studio);
    showPotion(potion);
    if (!FRAMED) $("specimen-alcove").scrollIntoView({ behavior: "smooth", block: "nearest" });
    return true;
  }

  function loadFromShelf(uid) {
    const item = getShelfItems().find((i) => i.uid === uid);
    if (item) loadEntry(item);
  }

  function renderShelf() {
    const grid = $("potion-shelf-grid");
    const items = getShelfItems();
    $("shelf-count").textContent = `${items.length} ${items.length === 1 ? "specimen" : "specimens"}`;

    if (items.length === 0) {
      grid.innerHTML = `<p class="alch-empty">The shelf is bare. Distill a potion above, then choose <strong>Save to shelf</strong>.</p>`;
      return;
    }

    grid.innerHTML = items.map((item) => {
      const potion = A.brew(DB, item.recipe, item.seed, item.words);
      const thumb = potion
        ? A.renderSVG(potion, item.studio, { uid: `shelf-${item.uid}`, width: 96, height: 125 })
        : `<span class="alch-specimen__missing material-symbols-outlined" title="${esc(A.resolveRecipe(DB, item.recipe).missing.join(", "))}">help</span>`;
      const hint = potion ? `Load ${item.title}` : `${item.title}: a reagent is missing from the archive`;
      return `
        <div class="alch-specimen${potion ? "" : " is-missing"}" data-uid="${esc(item.uid)}" role="button" tabindex="0" aria-label="${esc(hint)}" title="${esc(hint)}">
          <button type="button" class="alch-specimen__delete" data-del="${esc(item.uid)}" title="Remove from the shelf" aria-label="Remove ${esc(item.title)} from the shelf">
            <span class="material-symbols-outlined" aria-hidden="true">close</span>
          </button>
          <div class="alch-specimen__thumb">${thumb}</div>
          <div class="alch-specimen__title">${esc(item.title)}</div>
          <div class="alch-specimen__meta">${esc(item.code)}</div>
        </div>
      `;
    }).join("");
  }

  function wireShelf() {
    const grid = $("potion-shelf-grid");
    // One delegated listener instead of re-binding every card on each render.
    grid.addEventListener("click", (e) => {
      const del = e.target.closest("[data-del]");
      if (del) {
        setShelfItems(getShelfItems().filter((i) => i.uid !== del.dataset.del));
        return;
      }
      const card = e.target.closest(".alch-specimen");
      if (card) loadFromShelf(card.dataset.uid);
    });
    grid.addEventListener("keydown", (e) => {
      if ((e.key === "Enter" || e.key === " ") && e.target.classList.contains("alch-specimen")) {
        e.preventDefault();
        loadFromShelf(e.target.dataset.uid);
      }
    });

    $("btn-export-shelf").addEventListener("click", exportShelfJSON);
    const fileInput = $("shelf-file-input");
    $("btn-import-shelf").addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", (e) => {
      importShelfJSON(e.target.files[0]);
      e.target.value = "";
    });
    $("btn-clear-shelf").addEventListener("click", () => {
      const count = getShelfItems().length;
      if (!count) return;
      if (!window.confirm(`Remove all ${count} specimens from the shelf? This cannot be undone.`)) return;
      setShelfItems([]);
    });
  }

  function exportShelfJSON() {
    const payload = {
      schema: "athenaeum-apothecary-shelf-v2",
      exportedAt: new Date().toISOString(),
      specimens: getShelfItems()
    };
    downloadFile(`apothecary-shelf-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(payload, null, 2), "application/json");
  }

  // Takes a shelf export (several potions) or a single saved recipe.
  function importShelfJSON(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onerror = () => toast("Import failed: the file could not be read.", true);
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        const incoming = Array.isArray(parsed) ? parsed
          : parsed && Array.isArray(parsed.specimens) ? parsed.specimens
          : parsed && parsed.recipe ? [parsed]
          : null;
        if (!incoming) throw new Error("the file holds neither a shelf nor a recipe.");

        const existing = getShelfItems();
        const usedIds = new Set(existing.map((x) => x.uid));
        const added = [];
        for (const raw of incoming) {
          const entry = cleanShelfEntry(raw, newUid());
          if (!entry) continue;
          while (usedIds.has(entry.uid)) entry.uid = newUid();
          usedIds.add(entry.uid);
          if (!entry.code) {
            const active = DB.reagents.actives.find((a) => a.id === entry.recipe.active);
            entry.code = active ? active.code : "";
          }
          added.push(entry);
        }
        if (!added.length) throw new Error("no valid potion found in it.");

        if (!setShelfItems([...added, ...existing])) return;
        const unknown = added.filter((entry) => !A.brew(DB, entry.recipe, entry.seed)).length;
        toast(unknown
          ? `Imported ${added.length} ${added.length === 1 ? "specimen" : "specimens"}; ${unknown} use reagents missing from the archive.`
          : `Imported ${added.length} ${added.length === 1 ? "specimen" : "specimens"}.`, unknown > 0);
      } catch (err) {
        toast(`Import failed: ${err.message}`, true);
      }
    };
    reader.readAsText(file);
  }

  // --- 6. FILES ------------------------------------------------------------
  // The recipe file: the four ids, the seed, the look of the bottle and the words. The
  // dashboard's “Import a recipe” (on an item) turns it into a Vault card.
  function saveRecipe() {
    const { title } = texts();
    const payload = { schema: "athenaeum-potion-v1", title, ...A.potionRecord(currentPotion, readStudio()) };
    downloadFile(`${fileSlug(title, "potion")}.potion.json`, JSON.stringify(payload, null, 2) + "\n", "application/json");
    flashButton($("btn-save-recipe"), "Saved");
  }

  async function copyMarkdown() {
    let ok = false;
    try { await navigator.clipboard.writeText(A.toMarkdown(currentPotion, readStudio())); ok = true; } catch (e) { ok = false; }
    if (ok) flashButton($("btn-copy-md"), "Copied");
    else toast("Copy failed: the browser blocked the clipboard.", true);
  }

  let svgBackdrop = "none"; // the export's background: "none" or "circle"

  function downloadSVG() {
    // A standalone file gets its own ids and the XML header; note that the
    // label fonts are not embedded, so viewers without them use a fallback.
    const svg = (svgBackdrop === "circle" ? A.renderAlcove : A.renderSVG)(currentPotion, readStudio(),
      { uid: "export", title: texts().title, ground: true });
    downloadFile(`${fileSlug(texts().title, "potion")}.svg`, `<?xml version="1.0" encoding="UTF-8"?>\n${svg}\n`, "image/svg+xml");
  }

  // --- 7. WIRING -----------------------------------------------------------
  const TABS = { recipe: ["tab-workbench", "panel-workbench"], bottle: ["tab-studio", "panel-studio"], words: ["tab-words", "panel-words"] };
  function showTab(name) {
    for (const [id, [btn, panel]] of Object.entries(TABS)) {
      $(btn).classList.toggle("is-active", id === name);
      $(btn).setAttribute("aria-selected", String(id === name));
      $(panel).classList.toggle("hidden", id !== name);
    }
    // the bottle makes room for the words
    document.querySelector(".alch-stage").classList.toggle("is-words", name === "words");
  }
  function wireTabs() {
    for (const [id, [btn]] of Object.entries(TABS)) $(btn).addEventListener("click", () => showTab(id));
  }

  function wireSeedControls() {
    const seedInput = $("seed-input");
    const distill = () => {
      brewFromSeed(seedInput.value.trim() || DEFAULT_SEED);
    };
    // "Distill" brews exactly what is typed; the die rolls a new seed.
    $("btn-roll").addEventListener("click", distill);
    $("btn-random").addEventListener("click", () => {
      seedInput.value = Math.random().toString(36).substring(2, 8).toUpperCase().padEnd(6, "0");
      distill();
    });
    seedInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        distill();
      }
    });
    $("btn-mark").addEventListener("click", findMark);
    $("mark-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        findMark();
      }
    });
  }

  function wireStudio() {
    const redrawOnly = [
      "toggle-seal", "toggle-label", "cust-wax", "cust-stamp", "cust-neck", "cust-vellum",
      "cust-glass", "cust-stopper", "cust-mount", "cust-labelShape", "cust-col-primary", "cust-col-secondary", "cust-label-text", "cust-label-sub"
    ];
    redrawOnly.forEach((id) => $(id).addEventListener("input", renderBottle));

    // The liquid is described in the record, so it refreshes too.
    $("cust-texture").addEventListener("input", () => { renderBottle(); renderDetails(); renderWords(); });

    $("cust-color-enable").addEventListener("input", () => { syncAutoControls(); renderBottle(); });
    // Picking a colour by hand implies wanting it used.
    ["cust-col-primary", "cust-col-secondary"].forEach((id) => {
      $(id).addEventListener("input", () => {
        if (!$("cust-color-enable").checked) {
          $("cust-color-enable").checked = true;
          renderBottle();
        }
      });
    });

    $("cust-fill").addEventListener("input", () => {
      fillOverrideActive = true;
      syncAutoControls();
      renderBottle();
    });

    $("btn-reset-studio").addEventListener("click", () => {
      writeStudio(A.DEFAULT_STUDIO);
      renderBottle();
      renderDetails();
      renderWords();
    });
  }

  // --- 8. START ------------------------------------------------------------
  document.querySelector(".alch-alcove__astrolabe").innerHTML = A.ALCOVE_CIRCLE;
  try {
    let edit = null;
    if (FRAMED) {
      edit = await new Promise((resolve) => {
        window.addEventListener("message", (e) => { if (e.source === parent && e.data && e.data.type === "potion-edit") resolve(e.data); });
        tell({ type: "potion-ready" });
      });
      DB = edit.db;
      stocks = edit.stocks;
    } else {
      const store = await Athenaeum.ready;
      DB = A.dbFromStore(store);
      if (!PLAYER) stocks = Athenaeum.market.allBenches(store);
    }
    if (!DB.vessels.length) throw new Error("data/vessels.json holds no usable vessel.");
    for (const [kind, file] of [["solvents", "solvents"], ["actives", "principles"], ["catalysts", "catalysts"]]) {
      if (!DB.reagents[kind].length) throw new Error(`data/${file}.json holds no usable reagent.`);
    }

    populateStudio();
    populateRecipe();
    if (!PLAYER) buildWords();
    ["vessel", "solvent", "active", "catalyst"].forEach((part) => {
      $(`sel-${part}`).addEventListener("change", () => brewFromSelections(part));
    });

    wireTabs();
    wireSeedControls();
    wireStudio();
    wireShelf();
    reducedMotion.addEventListener("change", renderBottle);

    if (edit) loadEntry(edit.record);
    else brewFromSeed(DEFAULT_SEED);
    if (edit && edit.mark) {
      $("mark-input").value = edit.mark;
      findMark();
    }
    renderShelf();
  } catch (err) {
    $("output-panel").innerHTML =
      `<p class="alch-reaction alch-reaction--clash"><span class="material-symbols-outlined" aria-hidden="true">warning</span><span><strong>The archives would not open.</strong> ${esc(err.message)}</span></p>`;
    console.error(err);
  }
});
