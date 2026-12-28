---
version: 1
id: 'rules-and-homebrews'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-28T02:00:00Z'
modified: '2026-12-28T20:11:16.872Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVVVV'
---

# Rules and Homebrews

## Goal

Alex's request, 2026-12-28 (the panel's name and the full-height results came in a follow-up message):

- The Cards and Rules panels become one **Rules and Homebrews** panel, and the word "card" in labels becomes "homebrew".
- The panel's results list fills all the height left in the panel below its actions, fields and messages.
- **Homebrew** is one of the search's kinds. Results from both sources show in one list, and a homebrew result's second line starts with "Homebrew": "Homebrew · creature 3 · undead".
- Any library creature can join an encounter without being made into a homebrew first, and it can be made Elite or Weak.
- A spell that heightens to more than one rank shows its rank in the panel title as clickable text with a dropdown, the way a creature's name picks Elite or Weak: in "Charm (Rank 1)", "Rank 1" is clickable. "Rank" is capitalized in titles.

## Tasks

### Phase 1 — "Card" becomes "homebrew"

- [x] Complete initial implementation
  - Only words people read change. Ids, view kinds (`card`, `cards`, `card-visual-editor`), the `card:` link scheme, the `cards/` folder, API routes and data fields stay, so documents, saved layouts and campaigns keep working.
  - `public/js/app-ui/cards/index.mjs`: the editor view's title becomes "Homebrew editor", and the **Edit card** action becomes **Edit homebrew**. The Cards menu entry and panel titles are handled in phase 2.
  - `public/js/app-ui/cards/visual-card-editor.mjs`:
    - `visualEditorTitle` returns "New homebrew" or "Edit <name>".
    - The heading's aria-label falls back to "New homebrew".
    - The actions label becomes "Homebrew editor actions".
    - The delete confirmation becomes **Delete homebrew**, with "Links to this homebrew in documents will find nothing." Closing with changes says "Your changes to this homebrew will be lost."
  - `public/js/app-ui/cards/card-view.mjs`: the actions label becomes "Homebrew actions".
  - `public/js/app-ui/cards/card-api.mjs`: error fallbacks say homebrew: "Could not list the homebrews", "Could not load the homebrew <name>", "Could not save the homebrew", "Could not delete the homebrew". "Could not list card illustrations" stays, because that is the folder's name.
  - `public/js/app-ui/rules/index.mjs`: **Make a card** becomes **Make a homebrew**.
  - `public/js/app-ui/combat/initiative-panel.mjs`:
    - The row menu's **Show the card** becomes **Show the homebrew**.
    - The empty-state text says "a homebrew".
  - `public/js/app-ui/party/party-panel.mjs`: the member's **Card** field becomes **Homebrew**, and **Show the card** becomes **Show the homebrew**.
  - `public/js/app-ui/party/party-import.mjs`: "Also save as a reference card" becomes "Also save as a homebrew".
  - `public/js/shared/rules-format.mjs`: `KIND_LABELS.card` becomes 'Homebrew'.
  - Server: the cards service's user-facing errors say homebrew ("There is already a homebrew named "X"", "No homebrew named "X"").
  - Update the tests that look for the old words: `cards.test.mjs`, `visual-card-editor.test.mjs`, `rules.test.mjs`, `initiative.test.mjs`, party tests, and the cards router tests.
  - Docs: `docs/cards.md` opens with a note that the app calls cards "homebrews", and its label names are updated. `docs/combat.md`, `docs/party.md` (if it names the label) and `docs/rules.md` are updated too.

### Phase 2 — One Rules and Homebrews panel

- [x] Complete initial implementation
  - `public/js/app-ui/rules/rules-search.mjs`, `RulesSearch`:
    - New optional prop `onChooseHomebrew(card)`. With it, the search also lists the campaign's homebrews: `fetchCards()`, reloaded on `cardChanges`, filtered with `filterCards(cards, query)`. Without it, the search lists rules only, as today.
    - The Kind options are Everything, **Homebrew**, then the rules kinds. Homebrew lists homebrews, plus library entries that are not from Foundry (`summary.homebrew`). A rules kind lists only rules.
    - Homebrews come first, then rules results. With no words typed and the kind Everything or Homebrew, every homebrew is listed, as the Cards panel did. Rules results still need words.
    - A homebrew result is a `ResultItem` with `data-homebrew-result=<name>` and detail `homebrewDetail(card)`: "Homebrew · <type lowercased> · <traits>", for example "Homebrew · creature 3 · undead" or "Homebrew · cleric 2 · dwarf". A click calls `onChooseHomebrew`; a right-click opens the homebrew's link actions (as the Cards panel did).
    - `resultDetail(summary)` puts "Homebrew" first for a library entry not from Foundry ("Homebrew · spell 3 · fire") instead of appending "homebrew".
    - A right-click on a rules result opens its link actions too.
    - "Nothing matches" names both sources when homebrews are searched.
    - The remaster switch still applies to rules only.
    - Height: the search is a flex column that fills its panel (`height: 100%`, `min-height: 0`). The results list takes `flex: 1 1 auto` and scrolls inside itself, so it fills whatever height the actions, fields, error and captions leave. `ResultList` is given a `fill` prop if it only sizes by `rows` today (an additive prop, so it is fine in `app-ui/result-list.mjs`). The Link to rules helper's modal keeps its row-count height.
  - `server/features/rules/library.mjs`, `search`: kind `homebrew` keeps entries with `homebrew: true`.
  - The panel:
    - `public/js/app-ui/rules/index.mjs`: the `rules-search` view is titled **Rules and Homebrews**. It renders `RulesSearch` with `onChooseHomebrew` (float the homebrew) and a **New homebrew** button in `PanelActions` that opens the editor.
    - The **Rules** menu entry becomes **Rules and Homebrews**, id `rules`, icon `search`.
    - `openRulesSearch` uses the new title.
  - `public/js/app-ui/cards/index.mjs`:
    - The **Cards** menu entry is removed.
    - The `cards` view kind stays registered and renders the combined search, so a saved layout with the Cards panel open still opens something.
    - `openCardsPanel` is removed if nothing else uses it.
  - Delete `public/js/app-ui/cards/cards-panel.mjs`. Move `cardDetail`, if still needed, into `rules-search.mjs` as `homebrewDetail`.
  - The Link to rules helper (`RulesLinkHelperPanel`) also lists homebrews. Choosing one inserts `[Name](<card:Name>)`, built by `homebrewLinkMarkdown(name)` in `rules-search.mjs`. The helper's label becomes "Link to homebrew or rules…".
  - Tests:
    - `rules.test.mjs`: the panel's results list is marked to fill (`data-fill`) and the helper's is not; the menu entry opens Rules and Homebrews; with no words, it lists every homebrew; "dagon" shows the homebrew first with "Homebrew · …" detail, then rules results; the Homebrew kind hides rules results; a click floats the homebrew; New homebrew opens the editor.
    - The library search test checks `kind: 'homebrew'`.
    - `cards.test.mjs` "Cards panel" tests move to the combined panel, or are removed where `rules.test.mjs` covers them.
  - Docs: `docs/rules.md` and `docs/cards.md` describe the one panel.
- [x] Kind is a multi-select
  - `public/js/app-ui/rules/rules-search.mjs`: the Kind `Select` becomes custom-ui's `MultiSelect` (`io/multi-select.mjs`), with value `string[]` and placeholder "Everything". Its options are Homebrew, then the rules kinds; no option selected means everything.
  - The campaign's homebrews are listed when no kind is picked, or when Homebrew is.
  - Rules are searched when words are typed and some rules kind is picked, or Homebrew is, or nothing is. The request sends `kind=spell,creature` (comma-separated, `homebrew` included when picked). When only Homebrew is picked, the request is `kind=homebrew`.
  - `server/features/rules/library.mjs`, `search`: `kind` may be a list (array, or a comma-separated string). An entry is kept when its kind is in the list, or when `homebrew` is in the list and it is a library homebrew. (`server/features/rules/router.mjs` passes the string through and `search` splits it.)
  - Tests:
    - `rules.test.mjs`: picking Spell and Homebrew sends `kind=spell,homebrew` and keeps homebrews. Picking Creature alone hides homebrews.
    - `library.test.mjs`: `kind: ['spell', 'homebrew']` keeps both.
  - Docs: `docs/rules.md`.

### Phase 3 — Library creatures join encounters, Elite or Weak

- [x] Complete initial implementation
  - `public/js/shared/rules-format.mjs`, `parseRulesHref`: it also reads `adjustment` (`elite` or `weak`, otherwise ''). `rulesHref(id, { rank, value, adjustment })` builds a path again, if no builder exists yet.
  - New `public/js/app-ui/rules/pick-text.mjs`, `PickText({ value, options, onSelect, tooltip, children, ...rest })`: text with a dotted underline that opens a `PillSelectPanel` of `options` under it, by click, Enter or Space. It stops `pointerdown` from reaching the panel header, so it can sit in a floating panel's title without starting a move. `card-view.mjs`'s name picker is rewritten to use it, with no visible change and `data-adjust-name` kept.
  - `public/js/app-ui/rules/rules-view.mjs`, `RulesView`: a creature that `canAdjust` shows `adjustCard(entry, adjustment)`, and its name is a `PickText` with Normal, Elite and Weak. Picking one points the panel at `creature/x?adjustment=elite` with `replaceColumn`/`replaceFloating`, keeping its place. The title becomes "Elite Goblin Warrior".
  - `public/js/app-ui/rules/index.mjs`, `entryTitle`: an adjusted creature's title is "Elite <name>" or "Weak <name>".
  - Combat:
    - `public/js/app-ui/combat/index.mjs`: a new **Join encounter** link action on rules targets whose path starts with `creature/`, run by `addRulesCreatureToCombat(state, href)`. It fetches the entry and builds `adjustCard(cardFromEntry(entry), adjustment)`, then joins the same way a homebrew does (the add form once the encounter has started, so Count works). The entry's `card` is '' and `rules` is the entry id.
    - `cardFromEntry` moves from `visual-card-editor.mjs` to `public/js/shared/card-format.mjs` (where card shapes live; noted at implementation), so both callers share it. `visual-card-editor.mjs` and `rules/index.mjs` import it from there.
  - New combat entry field `rules` (string, default '', at most 200 characters) in `server/resource/schemas/gm-data.schema.json` and in `newEntry`.
  - `public/js/app-ui/combat/initiative-panel.mjs`: for an entry with `rules`, the row menu has **Show the stat block**. It floats the rules entry with the entry's adjustment (`creature/x?adjustment=elite`).
  - Tests:
    - `rules.test.mjs`: a library creature's name offers Elite and Weak. Elite shows the adjusted level and HP, retargets the panel to `?adjustment=elite`, and titles it "Elite Goblin Warrior".
    - Combat: Join encounter on `creature/goblin-warrior?adjustment=weak` adds "Weak Goblin Warrior" with the adjusted HP and `rules: 'creature/goblin-warrior'`. Its row menu's Show the stat block floats `creature/goblin-warrior?adjustment=weak`.
    - `parseRulesHref` reads `adjustment`.
  - Docs: `docs/combat.md` and `docs/rules.md`.
- [x] Actions in a menu; What links here only when something links
  - `public/js/app-ui/cards/card-view.mjs` and `public/js/app-ui/rules/rules-view.mjs`: the row of action buttons (`PanelActions` with a `Button` per link action) becomes one `PanelMenuButton` (`workspace/panel-actions.mjs`, the menu icon at the top right, as documents have), labelled "Homebrew actions" or "Rules actions". It lists the same actions (Edit homebrew, Join encounter, Make a homebrew, What links here), read when it opens. With no actions there is no button.
  - `server/features/rules/library.mjs`, `summary(id)` (served by `/api/rules/summaries`): adds `backlinks`, the number of entries that link to it.
  - `public/js/app-ui/rules/index.mjs`, the `links-here` action: its `when` hides it once the entry's summary is known with `backlinks: 0` (`summaryOf(id)` in `rules-api.mjs`). While the count is unknown it shows. `RulesView` asks for its entry's summary when it loads, so the panel's menu knows the count.
  - Tests:
    - `cards.test.mjs` and `rules.test.mjs`: actions come from the menu button (Edit homebrew, Join encounter, Make a homebrew), and no action buttons show in the panel.
    - What links here is missing for an entry whose summary says `backlinks: 0` and present for one with links.
    - Library test: `summary()` counts backlinks.
    - Update the tests that clicked action buttons (`add-to-combat.test.mjs`, `cards.test.mjs`, `rules.test.mjs`).
  - Docs: `docs/cards.md` and `docs/rules.md`.

### Phase 4 — Rank in the title

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/column-views.mjs`: `registerColumnView` takes a new option `titleView`, a component `({ column, state, text })` (`text` is the title; a `title` prop would trip the title-attribute scanner) that renders inside the header's title, in place of the plain text. Both `public/js/app-ui/workspace/columns.mjs` headers (docked column and floating panel) use it when the kind has one. The stored `title` string is still what the column ghost, tray and tooltip use.
  - `public/js/app-ui/rules/rules-api.mjs`: a new `rankChoices` store (`Map` from entry id to its `heightenRanks`), filled by `RulesView` when an entry loads.
  - `public/js/app-ui/rules/index.mjs`, the rules view's `titleView`: when the path names a rank and `rankChoices` holds more than one rank for the id, the title renders "<name> (" + a `PickText` reading "Rank N" + ")". The options are "Rank 1" to "Rank 10" for the spell's ranks, with "Cantrip" wording for cantrips kept as "Rank N" (cantrips heighten by rank too). Picking a rank points the panel at `spell/x?rank=M` (via `replaceColumn`/`replaceFloating`) and retitles it "<name> (Rank M)". Otherwise the title is plain text.
  - `RulesView`: rank comes from the path, not local state. When a spell with more than one rank opens without `?rank=`, it points the panel at its own rank, so the title shows "(Rank N)" from the start.
  - `EntryBlock` (`public/js/app-ui/rules/entry-block.mjs`): the Rank `Select` and the `onRank` prop are removed.
  - `entryTitle` and `rulesTitle` write "(Rank N)" with a capital R.
  - Tests:
    - `rules.test.mjs`: a heightening spell opened without a rank is titled "Fireball (Rank 3)". Clicking "Rank 3" in the title lists its ranks; picking 5 retitles the panel "Fireball (Rank 5)", retargets it to `?rank=5`, and shows the damage at rank 5. A spell with one rank has a plain title. The old Select test is replaced.
    - The title helpers write "Rank".
  - Docs: `docs/rules.md` and `docs/workspace.md` (`titleView`).
- [x] The rank picker moves to the stat block heading
  - `public/js/app-ui/rules/entry-block.mjs`, `EntryBlock`: a new prop `onRank(rank)`. When it is given and the spell has more than one rank, the heading's type ("Spell 1", "Cantrip 3") is a `PickText` (`data-rank-pick`) listing the ranks as "Rank 1" … "Rank 10".
  - `RulesView` passes `onRank`, which retargets the panel to `?rank=N` and retitles it "Charm (Rank N)" (`showRules`). The title is plain text again and keeps the capital R.
  - Removed because nothing uses them any more: `RulesTitle` and its `titleView` registration, `rankChoices`/`setRankChoices` in `rules-api.mjs`, and the `titleView` option in `column-views.mjs` and `columns.mjs`.
  - A spell opened without a rank still points itself at its own rank.
  - Tests: `rules.test.mjs`. Clicking "Spell 3" in the heading lists Rank 3 to Rank 10. Picking Rank 5 retitles the panel "Fireball (Rank 5)", retargets it, shows "Spell 5" and 10d6. The title has no picker.
  - Docs: `docs/rules.md` and `docs/workspace.md` (the `titleView` text is removed).

## Implementation Details

- **Self-groomed** at Alex's request. The decisions below are mine; Alex can redirect any of them at review.
- **Labels only**: renaming ids, schemes, routes and folders would break every saved document link (`card:Dagon`), layout and campaign folder. Only what people read changes.
- **Library homebrew entries**: the library already flags entries with no Foundry source as `homebrew`. They take the same "Homebrew" first word and the Homebrew kind, so the word means one thing everywhere.
- **Homebrews listed with no words**: the Cards panel listed every card on opening, and a campaign has few homebrews. The rules library is far too big to list, so its results still need words.
- **Rank in the panel title**: Alex's example, "Charm (Rank 1)", is the panel title's format (the stat block heading says "Spell 1"), so the clickable rank goes in the title. The title stays a stored string for saved layouts, the tray and drag ghosts; `titleView` only changes how the header draws it.
- **`PickText`**: the shared form of the clickable-text dropdown, used by Elite/Weak on homebrews and library creatures, and by the title rank.
- **`rules` on a combat entry**: a library creature in an encounter has no homebrew to point at, so it records its library id instead. Uses come from its items and spells, as for a homebrew.
