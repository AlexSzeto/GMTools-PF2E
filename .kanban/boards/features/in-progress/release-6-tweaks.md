---
version: 1
id: 'release-6-tweaks'
boardId: 'features'
status: 'in-progress'
priority: 'low'
assignee: null
dueDate: null
created: '2026-12-28T22:52:00Z'
modified: '2026-12-28T22:52:00Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'a4'
metadata:
  feature: 'release-6'
---

# Release 6 Tweaks

## Goal

Small changes folded into the release: the party panel has no party level, since every level now comes from the homebrew cards the PCs link, and documents are rearranged in the documents list by drag and drop.

## Tasks

### Phase 1 — No party level

- [x] Complete initial implementation
  - `public/js/app-ui/party/party-panel.mjs`: remove the Party level `Select` and its `level` state; `cardFromMember(member)` uses the member's own level (from its linked card), else 1; the `tools` callback loses `level`
  - Server `party`: `level` is no longer written; a stored `level` is left alone and ignored
  - Update `public/js/app-ui/party/*.test.mjs` assertions that used the party level; `docs/party.md`

### Phase 2 — Documents rearranged by drag and drop

- [x] Complete initial implementation
  - The campaign's `data.json` `documentOrder` (document paths) orders documents inside each type group; documents not in it follow, by label. `server/features/campaign/service.mjs` keeps it up to date on create, rename and delete
  - `PUT /api/campaign/documents/order` (`{ paths }`) stores the order; `PUT /api/campaign/documents/type` (`{ path, type }`) sets a document's front matter type and moves it to the end of its new group
  - `public/js/app-ui/workspace/file-browser.mjs` (and `document-types.mjs` `groupDocuments`): a document row drags; dropping it on another row of the same group puts it before that row; dropping it on another type group (its header or a row) changes its type and puts it last in that group; dropping on a group header puts it last; the Favorites group reorders favorites, and a drop into it from a type group favorites the document; a row or header under the pointer shows `dropAreaBorder`
  - Tests: server order and type routes; client drag within a group, across groups (type changes, goes last), and into Favorites
  - `docs/documents.md`

### Phase 3 — Visuals and turn order leftovers

- [x] Complete initial implementation
  - `public/js/app-ui/player-display/player-display-panel.mjs`: each slot's name/clear row sits 2px (`theme.spacing.tiny.gap`) from its image instead of 8px. The background's header and the screen preview move into their own `.background-frame` column with a 2px gap, so the panel's 8px flex gap no longer separates them; `.portrait-frame > .slot-header` sits at `bottom: calc(100% + 2px)`
  - `public/js/app-ui/combat/turn-order.mjs`: NPC rows on the players' turn order use the track's own text colour (the `li.npc` colour rule goes); the current turn stays bold white
  - Tests: `player-display-panel.test.mjs` asserts the 2px portrait offset and the background frame's 2px gap; a turn-order assertion that NPC rows carry no colour of their own
  - `docs/player-display.md`

### Phase 4 — System menu: Settings and Statistics

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/menu-layout.mjs` `TOP_MENU`: the top-level `panel:settings` button becomes a **System** group (`id: 'system'`, icon `cog`) holding `panel:settings` and `panel:statistics`; the order is Shortcuts, System, Assets, Reference, Table
  - `public/js/app-ui/workspace/builtins.mjs`: `SettingsPanel` keeps only the Image generation section (icon `slider`); a new `StatisticsPanel`, registered as the `statistics` modal (`size: 'large'`, icon `info-circle`, `menu: true`), holds the Campaign, Rules library and Backups sections; every section in both modals has a bottom margin (`theme.spacing.large.gap`)
  - None of the moved sections shows a list of items, so `docs/list-conventions.md` needs nothing here (the Campaign facts are a two-column definition list)
  - Tests: `top-menu.test.mjs` (the System group sits second and opens Settings and Statistics; each opens its modal), `links-and-builtins.test.mjs` (the campaign folder shows in Statistics), and a check that Settings holds only Image generation and each section has the bottom margin
  - Docs: `docs/workspace.md` (top menu and the panel table), `docs/rules.md`, `docs/backups.md`, `docs/images.md`, `docs/server.md` where they name the Settings section that moved

### Phase 5 — Lore document type

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/document-types.mjs` `DOCUMENT_TYPES`: a new suggested type `{ value: 'lore', label: 'Lore', plural: 'Lore', icon: 'globe', fields: [] }`, last, as the catch-all for documents that fit no other type
  - `public/js/custom-ui/layout/icon.mjs` `ICON_MAP`: add `globe: 'globe'` (additive): Boxicons' `bx-globe` and the Material Symbol `globe`
  - Tests: `document-types.test.mjs` lists Lore among the suggested types with the globe icon, and the Document type select offers it
  - `docs/documents.md` names `lore` among the types

### Phase 6 — Title Case titles, lowercase hints and tooltips

- [x] Complete initial implementation
  - Across `public/js/app-ui/` and the pages' entry files: every **title** has every word capitalized: panel, modal and column titles (`registerPanel` `title`, `title=` props of panels), the top menu's groups and entries (`menu-layout.mjs` labels and registered menu entry labels), section headings (`H1`/`H2`/`H3`), table column headings and dialog titles (`showDialog`'s title)
  - Every **input hint** (`placeholder`, ItemTable `hint`/`addHint`, the blank-slot hints) is all lowercase, e.g. "add a creature…", "new session", "filter documents"
  - Every **instructional tooltip on a button** (`tooltip=`, `tooltip:` in `buttonProps`, `Tool`/`useTooltipHandlers` labels on icon buttons) is all lowercase apart from names the user typed, e.g. "homebrew actions", "delete Session 2"
  - Not changed: button text and menu items that are actions (Start encounter, Join encounter, Edit details), body text, captions, user data
  - A source-scan test (`public/js/ui-text-case.test.mjs`) fails on a literal `placeholder`, `addHint`, `hint` or button `tooltip` with a capital letter, and on a `registerPanel` title or `menu-layout.mjs` label with a lowercase word
  - Tests that matched the old wording are updated to the new
  - `docs/list-conventions.md` gains a "Text case" section with the three rules, and `.claude/rules/client.md`'s GM Tools editor rules point to it
  - Kept as written in tooltips: what the user named, keys (Ctrl+Enter, Escape), AnyTale, and panel names (Rules and Homebrews, Card Grid); informational tooltips (a path, a card's name) are left alone; custom-ui's own default texts are left alone
- [x] Small words stay lowercase, and button text follows titles
  - Titles and **button text** (`Button` children, dialog buttons in `showDialog`'s button list, menu entries) capitalize every word except small words ("a", "an", "the", "and", "or", "nor", "but", "to", "in", "of", "on", "at", "by", "for", "from", "with", "as", "per", "vs") unless the small word comes first: "Start Encounter", "Confirm and Roll", "End the Encounter?", "Link to Document", "Import from Pathbuilder"
  - Revert the small words Phase 6 capitalized, across `public/js/app-ui/`
  - Sweep again for missed titles, hints, tooltips and button text (the New Homebrew panel among them)
  - `public/js/ui-text-case.test.mjs`: one `titleCase` check (small-word aware) for panel titles, menu labels and literal button text
  - `docs/list-conventions.md`'s "Text case" and `.claude/rules/client.md` updated for buttons and the small-word rule; tests that matched the old wording updated

### Phase 7 — Homebrew editor actions in a menu

- [x] Complete initial implementation
  - `public/js/app-ui/cards/visual-card-editor.mjs`: the "Build from Tables", "Reroll" and "Import from Pathbuilder" buttons in the New Homebrew / Homebrew Editor panel move into a `PanelMenuButton` (hamburger, tooltip "homebrew editor actions") with those three items, same icons and actions
  - Tests in `visual-card-editor.test.mjs` open the menu and pick the item instead of clicking the buttons
  - `docs/cards.md` describes the menu if it names the buttons

## Implementation Details

- From Alex (Phase 6 fix and Phase 7): "Button text follow the title text lead and use all capitalized words (i.e. Start Encounter) except "the", "and", "to", "or", "in", etc. (i.e. "Confirm and Roll"). Fold the "Build from Tables", "Reroll", and "Import from Pathbuilder" actions in the "New Homebrew" (this one was missed, so there might be more capitalization missing) panel into a hamburger menu."

- From Alex (Phases 5 and 6): "Add the Lore catch all document type, mapped to the globe icon (both box icon and material icon uses globe). Update all titles so every word is capitalized (i.e. "New Document", "Card Grid") and every input hint is all lower case (i.e. "add a creature"). Instructional tooltips for buttons should be all lowercase (i.e. "homebrew actions")."

- From Alex (Phase 4): "Split the content into Settings and Statistics and put them under the top tier menu topic System. Only the image generation section goes into the Settings modal, and the rest goes to statistics. Add a margin at the bottom of each section."

- From Alex (Phase 3): "On the Visuals panel, reduce the gap between the image name/close button and the image itself from 8px to 2px, which means that the background name can't be using the same shared flex layout in the same panel. NPCs on the player side of the initiative tracker use the same font color as the rest of the track."

- From Alex: "A document dropped to a different folder changes type, and a document added to a type always get added to the last position in the list - this allows a document to go to the last position without needing to add blank entries on the document list."
- "Folder" here is a type group in the documents list (Favorites, the suggested types, other types, Uncategorized); Uncategorized means no type.
