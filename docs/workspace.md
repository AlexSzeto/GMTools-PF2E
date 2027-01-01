# Workspace

The client is one page: the campaign workspace. Its code lives in `public/js/app-ui/workspace/`.

## Layout

| Region       | File               | What it shows                                                                                                                                                                                                                                                                       |
| ------------ | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Top menu     | `top-menu.mjs`     | Campaign name (click closes every column), description, then the registered menu entries as `TOP_MENU` arranges them (see Top menu)                                                                                                                                                 |
| File browser | `file-browser.mjs` | Campaign documents grouped (Favorites, then by type, then Uncategorized) with a filter box; a click opens the document in a new column, and a row can be dragged into the columns, or within the list to rearrange it ([documents.md](documents.md#rearranging-the-documents-list)) |
| Columns      | `columns.mjs`      | The document column first, resource columns to its right; drag the gaps between columns to resize (275 px min), and a title bar to swap or move a column. A column can be split into two rows (see Split rows), and a panel can float over the columns (see Floating panels)        |
| Footer       | `footer.mjs`       | Word count of the document column, open column count (a split column counts once), latest notification with its time                                                                                                                                                                |

`workspace-shell.mjs` places the four regions in a grid that fills the window and loads the campaign on mount.

## State

`workspace-state.mjs` exports `createWorkspaceState()` and the app's shared instance, `workspace`. Each field is a store from `store.mjs` (`value`, `subscribe`); components read them with `useStore`.

| Field / function                                                                                                           | Purpose                                                                                                                                                                                                                                                                                                                                                               |
| -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `campaign`, `documents`                                                                                                    | `{ id, name, description }` and the `{ path, label, type, aliases }` list, filled by `loadCampaign`                                                                                                                                                                                                                                                                   |
| `favorites`                                                                                                                | Favorite paths of the current campaign session (documents, `images/…`, `audio/…`), filled by `loadCampaign` (empty if they fail to load)                                                                                                                                                                                                                              |
| `upsertDocument(doc)`                                                                                                      | Adds or replaces one document in the list, keeping its place; a new or retyped one goes last                                                                                                                                                                                                                                                                          |
| `columns`                                                                                                                  | `{ id, target, title, role, width }[]` in display order; `role` is `document` (first) or `resource`. Row fields: a split column's top panel has `split: true` and `rowHeight`, its bottom panel `row: 'bottom'` right after it                                                                                                                                        |
| `columnGroups(list)`                                                                                                       | Exported helper: the columns as `{ top, bottom, split }[]`; `bottom` is null for a full column or an empty bottom row                                                                                                                                                                                                                                                 |
| `openColumn(target, { title, placement, after })`                                                                          | With `after` naming an open column (a document link passes its document's column), adds a full-height resource column right after it and leaves empty rows alone. Otherwise fills the leftmost empty bottom row if there is one; else `placement: 'document'` replaces the document column, `'beside'` adds a resource column (the document column when none is open) |
| `replaceColumn(id, target, { title })`                                                                                     | Puts a target in that column, keeping its width and role (a drop on a column)                                                                                                                                                                                                                                                                                         |
| `insertColumn(target, { title, index })`                                                                                   | Opens a target in a new column at column `index`, never before the document column (a drop on open space or a divider)                                                                                                                                                                                                                                                |
| `swapColumns(id, otherId)`                                                                                                 | Swaps two panels' places; each slot keeps its width and row (a panel dropped on another, also between rows)                                                                                                                                                                                                                                                           |
| `moveColumn(id, index)`                                                                                                    | Moves a panel to column `index`, keeping its width (dropped on open space or a divider). A panel that shares its column leaves it as a full column; a lone split top takes its whole column along                                                                                                                                                                     |
| `closeColumn(id)`, `clearWorkspace()`                                                                                      | Close one panel or every column and floating panel. Closing one row lets the other fill the column                                                                                                                                                                                                                                                                    |
| `floating`                                                                                                                 | `{ id, target, title }[]` of the panels floating over the columns; the last is drawn on top                                                                                                                                                                                                                                                                           |
| `openFloating(target, { title, at })`                                                                                      | Opens a target as a floating panel (at the click point `at`, when given); a target already open, docked or floating, is focused where it is                                                                                                                                                                                                                           |
| `floatColumn(id)`, `dockFloating(id)`                                                                                      | Float a docked panel (its place closes as `closeColumn` does); dock a floating one where a newly opened panel goes (`openColumn` with `placement: 'beside'`)                                                                                                                                                                                                          |
| `closeFloating(id)`, `raiseFloating(id)`, `restoreFloating(entries)`                                                       | Close a floating panel, draw it on top, or replace the floating panels with saved ones                                                                                                                                                                                                                                                                                |
| `gridCards`, `openInGrid(target, { title })`                                                                               | The cards in the Card Grid, `{ id, target, title }[]` in order; `openInGrid` puts a card in the last slot (or focuses it there), taking it out of the floating panels or columns, and opens the Card Grid panel if it is closed. `openColumn` and `dockFloating` of a card call it                                                                                    |
| `floatGridCard(id)`, `closeGridCard(id)`, `replaceGridCard(id, target)`, `moveGridCard(id, index)`, `restoreGrid(entries)` | Float a grid card, close it, point it at another target in its slot, move it to a slot (counted before the move; the slot count is the end), or replace the grid's cards with saved ones                                                                                                                                                                              |
| `splitColumn(id)`, `joinColumn(id)`                                                                                        | Split a full column into two rows with an empty bottom; join a split column whose bottom is empty                                                                                                                                                                                                                                                                     |
| `setRowHeight(id, share)`                                                                                                  | Sets a split column's top-row share of its height (0.2 to 0.8)                                                                                                                                                                                                                                                                                                        |
| `openInRow(topId, target, { title })`, `moveToRow(id, topId)`                                                              | Put a target, or an open panel, in a split column's empty bottom row (a drop on the empty row)                                                                                                                                                                                                                                                                        |
| `setColumnWidth(id, width)`                                                                                                | Resizes a column; both rows of a split column share the width                                                                                                                                                                                                                                                                                                         |
| `focusRequest`                                                                                                             | Set when an already open target is opened again; its column scrolls into view and flashes (a floating panel comes to the top and flashes)                                                                                                                                                                                                                             |
| `notify(message, { level })`                                                                                               | Adds to `notifications` (newest last, 50 kept); the footer shows the latest                                                                                                                                                                                                                                                                                           |
| `registerMenuEntry({ id, label, icon, onClick })`                                                                          | Adds a top menu button; returns a remover                                                                                                                                                                                                                                                                                                                             |

A **target** is `{ kind, path }`; a column's id is `<kind>:<path>`.

## Top menu

The campaign's name, at the left, opens the **Campaigns** modal; its description follows it. The top menu's order and names are one list, `TOP_MENU` in `public/js/app-ui/workspace/menu-layout.mjs`, so renaming a group or an item is one edit. Features still register their entries (`registerMenuEntry`, or `menu: true` on a panel); `arrangeMenu` places them by id, left to right:

- **Shortcuts**: a button that opens its modal.
- **System**: Settings, Statistics.
- **Assets**: Images, Audio, Map Editor (opens the [map editor](map-editor.md) page in the same tab).
- **Reference**: Search Documents, Search Rules, Rulebook, Card Grid (opens the Card Grid docked, or focuses it), New Document…, New Homebrew….
- **Table**: Visuals (the player display), Mixer, Initiative, Party.

A group is a button (`data-menu-group`) that opens its entries in the context menu under it, each with the key combination that opens it at its right edge, if it has one (a top-level button shows its combination as its tooltip); a group with none registered is left out. An entry `TOP_MENU` does not place is a button of its own after the groups. The DCs panel was removed with this menu (the Rulebook's GM Screen entry has the DC tables); a saved layout that still has it open skips it (`RETIRED_KINDS` in `session-store.mjs`).

## Menu shortcuts

A key combination can open any top menu entry. The combinations are set in Settings' **Keyboard Shortcuts** section and saved in the server's `config.json` (`shortcuts.menu`, entry id → combination; see [server.md](server.md)'s Keyboard shortcuts), so every browser has the same ones. The default is Search Documents on **Ctrl+Shift+F**: Chrome on Windows and Linux binds nothing to it, and Firefox only inside its developer tools. The map editor's menu entries are set here too, and its **Tiles**, **Props** and **Labels** layers default to **Ctrl+Shift+1**, **2** and **3** (added to an older `config.json` by config migration 2 → 3 where the entry and the combination are free). One combination opens one entry on a page: a workspace entry and a map editor entry may share one, and each page runs its own (`runMenuShortcut`), while a shared entry is on both pages, so its combination is its alone (Alex, 2027-01-01). The section lists the entries in three collapsible sections (`CollapsibleSection` in `app-ui/collapsible-section.mjs`): **Shared** (Shortcuts, Settings and Statistics, which both pages have with the same ids), **Workspace** and **Map Editor**, with the current page's section open. Each page lists the other's entries from its layout (`TOP_MENU` in `menu-layout.mjs`, where every entry carries its label, and `MAP_EDITOR_ENTRIES` in `map-editor/map-editor-menu.mjs`).

- `shortcuts.mjs` holds the bindings (`menuShortcuts`, loaded by `WorkspaceShell` from `GET /api/shortcuts`) and `runMenuShortcut`, which `WorkspaceShell` calls on every keydown: the entry bound to the pressed combination runs, wherever focus is, and the browser's own action for the keys is prevented. A held key's repeats and keys something else already handled are left alone.
- A combination is spelled one way, modifiers in the order Ctrl, Alt, Shift and then the key, the letter from `event.code` so Shift and the keyboard layout don't change it (`public/js/shared/key-combo.mjs`). The Command key on a Mac is not used. Keys are written as they are on the keys, in the menu and in tooltips too (`docs/list-conventions.md`'s Text case).
- In Settings (`shortcut-settings.mjs`), every menu entry is listed in menu order with the label the menu gives it (`menuEntriesInOrder`, `menu-layout.mjs`). **Set** records the next combination pressed and saves it at once; Escape, or **Cancel**, stops recording; **Clear** removes it. While recording, the keys go to Settings only. A combination without Ctrl or Alt, one Chrome keeps for itself (Ctrl+N, Ctrl+T, Ctrl+W, their Shift forms, Ctrl+Tab), one of the entry's page's hard-coded keys, and one another entry on the same page already has are refused, with the reason in an error panel; a taken combination names the entry that has it, and is freed by clearing it there.
- **Hard-coded keys** (`HARD_KEYS` in `public/js/shared/shortcut-pages.mjs`, the one list the server checks; Alex, 2027-01-01), the combinations with Ctrl or Alt that are not menu shortcuts. Workspace: **Ctrl+Enter** (accepts a document or snippet edit, applies a card field, generates in the image, card and name prompts) and **Ctrl+Space** (the helper list in an editor). Map editor: **Ctrl+Z** (undo), **Ctrl+Y** and **Ctrl+Shift+Z** (redo), **Ctrl+Shift+O** (optimize the selected tiles), **Ctrl+Shift+E** (wall the selected floor). Both pages: the text fields' own editing keys, **Ctrl+A**, **C**, **V**, **X**, **Z**, **Y** and **Ctrl+Shift+Z**, since a menu shortcut fires wherever focus is and would take them from every field. Keys without Ctrl or Alt (the map editor's R, D, V) never clash, as a menu shortcut always has one. A new hard-coded combination goes in that list.
- The Shortcuts modal lists the bound entries after the registered shortcuts.

## Where the keyboard goes

A panel that opens, or is asked for again while open (from the menu, a shortcut, a link or Edit Details), sends the keyboard to the field you type in next (`panel-focus.mjs`): Search Documents' "Find in documents", Search Rules' search field, and the Images and Audio filters, each marked `data-panel-focus`. `Column` and `FloatingColumn` (`columns.mjs`) do it when `state.focusRequest` names them; a newly opened floating panel sends a `quiet` request, which moves the keyboard without the scroll and flash. The field keeps its text and the caret goes to the end. Each request is used once, so a panel that remounts later does not take focus back, and nothing moves while you type elsewhere unless you open something.

Every modal (`ModalPanelHost`) focuses its marked field, else its first text field (not a checkbox, radio, slider or file input), when it opens or is opened again, unless its content already focused one of its own or focus moved elsewhere meanwhile; a field its content loads later is focused when it appears (for up to two seconds). A modal with only selects, like Settings, focuses nothing.

## Campaigns

The **Campaigns** modal (`campaigns-panel.mjs`, registry panel `campaigns`, opened by the campaign name in the top menu) lists every folder in the campaigns folder (`campaignsRoot` in `server/config.json`) as a campaign, in a table built with `ItemTable` (see [list-conventions.md](list-conventions.md)): its name and description, the loaded one marked with a chevron.

- **A click on a row** (not on its labels) switches to that campaign: it saves the open documents and the layout, stops the layout saving, sets `campaign` in gm-data, and loads the page again on the new campaign (`switchAndReload` in `leave-workspace.mjs`). Nothing from the old campaign is written into the new one as the page unloads.
- **The name and the description** are labels: a click edits one in place, Enter or a click outside keeps it, Escape drops it. It is written into that campaign's `data.json`, keeping everything else in it. Renaming the loaded campaign renames it in the top menu.
- **The last row**, a faded dashed field reading "new campaign", makes a new folder named after the campaign typed (`kingmaker`, then `kingmaker-2` when taken) with the usual sub-folders, `data.json` and a welcome document, when Enter is pressed. Making one does not switch to it.
- Campaigns are not reordered or deleted here: to remove one, delete its folder by hand.

Routes: `GET /api/campaigns`, `POST /api/campaigns`, `PUT /api/campaigns/:id`, `PUT /api/campaigns/current` ([server.md](server.md)). The combat, the player display and gm-data's other settings stay as they are across a switch.

## Sessions

A campaign is played as sessions, in play order, kept in its `data.json` under `sessions` (`{ id, name, favorites }`); gm-data's `session` names the current one. The footer starts with the current session's name (`data-session-button`, `state.campaignSession`, loaded with the campaign); a click opens the **Sessions** modal (`sessions-panel.mjs`, registry panel `sessions`), a table of the sessions built with `ItemTable` (see [list-conventions.md](list-conventions.md)), the current one marked with a chevron:

- **A click on a row** (not on its name) switches to that session: it saves the open documents and layout and loads the page again on it (`switchAndReload`). The current row does nothing.
- **The name** is a label: a click edits it in place, Enter or a click outside keeps it, Escape drops it. Renaming the current session renames it in the footer too.
- **Drag** a row onto another to move it there; the new order saves at once (`PUT /api/campaign/sessions/order`).
- **The last row**, a faded dashed field reading "new session", adds a session at the end when a name is typed and Enter pressed.
- **The trash** at the far right asks first. A session's favorites, and the layouts kept for it, go with it. The current session and the last one left have no trash.

The first session of a campaign is named "Session 1", made on first use from the favorites gm-data held before sessions. Routes: [server.md](server.md).

## Layouts

A layout is everything open in the workspace and where: the columns (order, widths, split rows and row heights), the floating panels and where each was left, the Card Grid's cards and the pinned panels, plus the last width of every panel ever opened (what `snapshotLayout` saves). Layouts are kept by name in the campaign's `data.json` under `layouts` (`{ id, name, session, layout, locked? }`): a **global** layout (`session` null) is offered in every session, the others only in the session they belong to. Each session remembers the layout it has open (`layout` on its entry in `sessions`), and the workspace saves into it as it changes (see Session restore). The first use turns the layout gm-data kept before into a global layout named "Default".

The footer shows the open layout's name after the session's (`data-layout-button`, `state.campaignLayout`); a click opens the **Layouts** modal (`layouts-panel.mjs`, registry panel `layouts`). It is a modal because it changes the layout around it. It holds two tables built with `ItemTable` (see [list-conventions.md](list-conventions.md)): **Global**, the layouts offered in every session, and **This Session**, the ones kept to this session, the open one marked with a chevron:

- **A click on a row** (not on its name) loads that layout: the open layout is saved, then the workspace is swapped for the chosen one in place, without loading the page again (`loadLayout`: the session store stops, the workspace is emptied, the chosen layout restored, and saving starts again).
- **Drag** a row within a list to reorder it, or to the other list to change its scope; both lists save at once (`PUT /api/campaign/layouts/order`).
- **The name** is a label: a click edits it in place, Enter or a click outside keeps it, Escape drops it.
- **Each list's last row**, a faded dashed field reading "new layout from what is open", saves what is open now under the name typed, in that list, and opens it.
- **The trash** at the far right asks first; deleting the open layout loads the next. The session's last layout has no trash.
- **The lock** beside the trash (`data-lock`; `lock-open`, or `lock` with `aria-pressed` while locked) locks or unlocks the layout (`PUT /api/campaign/layouts/:id` with `locked`).
- **The menu button** at the top holds **Close Every Panel**, which closes every column, floating panel and pinned panel (refused while the open layout is locked).

**Locked layouts** are previews and templates. While the open layout is locked (`state.isLocked()`, from `campaignLayout.locked`), the workspace state refuses, with one notice every few seconds (`LOCKED_MESSAGE`), anything that would change its panels: docked panels cannot be moved, resized, split, joined, floated or closed; floating panels can be moved but not closed or docked; and nothing new opens (columns, floating panels, rows, grid cards, floating registry panels). A target that is already open is focused instead, and one that would go in the document column replaces what that column shows. Modals are not part of a layout and open as usual. The controls for refused changes are hidden (column close, float and split, resize handles and column drags, floating close and dock, grid card close, Float and drag, a pinned registry panel's pin), and the footer's layout button shows a lock. The server drops saves into a locked layout, so it always reopens as it was locked, and the session store does not send them. Loading or deleting a layout clears and restores the workspace inside `state.unlocked(fn)`. To make an editable copy, type a name in a list's last row: the new layout is unlocked.

Routes: [server.md](server.md). Switching campaign or session loads that session's open layout.

## Column views

`column-views.mjs` maps a target kind to the component that renders its column body (`registerColumnView(kind, Component, { title, width })`). The component receives `{ column, state, registry, links }`. `width` is the width in px a column of that kind opens at, docked or floating, instead of the 560 px default (`defaultColumnWidth(kind)` in `workspace-state.mjs`); a reference card or a rules entry opens at 350 px (`CARD_COLUMN_WIDTH` in `rules/entry-block.mjs`). A width the caller passes, or the width the target had last time, still wins. A view that is not a document (the Images column, for example) passes a fixed `title`; `columnTitle(target, state)` gives that title, or the document's title for other kinds, and the session store uses it when it reopens saved columns. The built-in `document` view shows the raw markdown and reports its word count; `useDocumentText(column, state)` is the shared loader.

## Panels

`panel-registry.mjs` holds panel definitions and the open panels (`createPanelRegistry({ state })`, app instance `panels`).

```javascript
panels.registerPanel({
  id: 'notes',
  title: 'Notes',
  kind: 'modal', // or 'floating' or 'full'
  icon: 'edit',
  menu: true, // adds a top menu button
  component: NotesPanel, // receives open props + { close, panel }
})
panels.openPanel('document-details', { path }, { key: path })
```

- New registry panels are **modals** (Alex's rule from the Release 3 review); no registry panel floats or is full-sized any more: New document, Shortcuts and Settings became modals on 2026-12-28 (Shortcuts at 480px, Settings `size: 'large'`). On 2026-12-29 Settings split in two under the System group: Settings kept Image generation and Statistics (`size: 'large'`) took the rest; every section in both ends with `theme.spacing.large.gap` of space below it. The floating and full-sized kinds are still supported. Column views float over the columns in their own way (see Floating panels).
- **Floating** panels render through custom-ui `FloatingPanel` (`floating-panel-host.mjs`). A mousedown outside every floating panel closes the unpinned ones; elements marked `data-keep-panels` (the context menu, the footer tray) do not count as outside. The pin action keeps a panel open and adds minimize; minimized panels stay mounted and show as chips in the footer tray (`panel-tray.mjs`).
- **Full-sized** panels cover the columns area (`full-panel-host.mjs`), one at a time; Escape or the close button returns to the columns.
- **Modal** panels open as a custom-ui `Modal` dialog over the whole page (`modal-panel-host.mjs`), titled with the `title` open prop or the definition's title, at the definition's `width` (or its `size`: small, medium, large or full). The content sits in a `data-modal-panel` element named after the panel id. An outside mousedown does not close them; Escape, the overlay or the close button does. The writing helpers' panels, Link Names and the image preview are modals.
- Every modal and dialog is at least `min(560px, calc(100vw - 32px))` wide: 560px, or the window less a 16px margin each side when it is narrower (`app-ui/modal-width.mjs`, set at startup through custom-ui's `setModalMinWidth`). It wins over a smaller `width`, `size` or a dialog's own maximum; a larger own minimum still applies.
- A modal panel's action row (its last row: Create, Delete, Restore…) carries `MODAL_ACTIONS_STYLE` (`app-ui/modal-actions.mjs`), a top margin as tall as the space under the modal's title (`MODAL_TITLE_MARGIN`, 16px, from custom-ui `modal-base.mjs`), and is marked `data-modal-actions`. Modals that pass their buttons as `Modal`'s `footer`, and `showDialog` dialogs, get custom-ui's own 20px footer margin instead.
- Right-clicking the open area of any column, floating panel or full-sized panel shows **Close Panel**, which closes just that one (`panelMenu` in `panel-menu.mjs`). Something inside the panel with its own right-click menu (a link, a picture, a paragraph) keeps it, and fields keep the browser's menu.
- Opening a panel whose id and key are already open brings that instance back instead of opening a second.

## Links

A `WorkspaceLink` (`workspace-link.mjs`) renders a target. Left-click views it (`viewTarget`: by default opens a column, `placement` `document` or `beside`); right-click opens the context menu (`context-menu.mjs`) with the actions registered for its kind in `link-actions.mjs`. While the menu is open it takes the keyboard: Up and Down (and Home and End) move the highlight, wrapping at the ends, Enter runs the highlighted item and Escape closes it. An item with `dividerBefore` has a rule above it. `showContextMenu({ ..., keepFocus: true })` (the editor's helper menu) leaves focus where it was, so an editor keeps its selection highlighted: pressing an item does not take focus, the keys above still work, and any other key closes the menu and goes on to the editor.

```javascript
linkActions.registerLinkAction('document', {
  id,
  label,
  icon,
  run: (target, { state, registry }) => {},
})
linkActions.registerViewer(
  'image',
  (target, { placement, title }, { state, registry }) => {},
)
```

An action's `label` and `icon` may be functions of `(target, context)`, for actions whose wording depends on state, such as the favorite toggle.

The file browser's entries are workspace links that open beside: a click opens the document in a new column at the end (the document column when none is open), or flashes its column if it is already open.

### Dragging documents

A file browser row can be dragged into the columns area (`document-drag.mjs`; the drag carries `application/x-gmtools-document`, other drags are ignored):

- **Onto a column:** the document replaces that column's document, keeping its width and role. A document already open elsewhere moves there, and when that empties the document column the first column takes its role.
- **Onto open space** (a gap between columns, the space after the last column, or the empty workspace): the document opens in a new column at that place, never before the document column. With no document column yet it becomes the document column.
- A document that is already open is only focused when dropped on open space.

The zone under the pointer shows a dashed highlight. Dropped columns are saved and restored like any other.

### Dragging columns

### Panel header buttons

A panel's header bar holds, after its title: Float and Split (a docked panel) or Dock (a floating one), then the panel's own **favorite** heart and **menu** button where it has them, then Close. The view draws those two itself, inside `HeaderActions` (`workspace/panel-actions.mjs`), which puts them into its panel's header through a portal (`HeaderActionsContext`, the header's `data-header-actions` slot, which `Column` and `FloatingColumn` in `columns.mjs` provide). In the header they have no background, like the header's own buttons (`PanelMenuButton` and `PanelFavoriteButton` ask `useInHeader()`), and a heart is the primary colour while it is a favorite. A locked layout hides Float, Split, Dock and Close but keeps the favorite and menu. Where a view has no header (a modal, a picker, a Card Grid card, which gets no slot), `HeaderActions` draws them as a `PanelActions` row at the top of the view, as before. Other buttons (Start Encounter and Next Turn, the player display's Open and Clear All, Party's Import, the homebrew editor's Save and Delete) stay at the top of the view.

A single click on a column's title bar scrolls that column into view, only as far as needed to show as much of it as fits (`scrollIntoView` with `nearest`); the close button keeps its own meaning.

Every column's title bar can be dragged (`startColumnDrag`, carrying `application/x-gmtools-column` with the column id), documents, Images and Player display alike:

- **Onto another column:** the two swap places and widths (`swapColumns`).
- **Onto open space after the last column:** the column moves to the end (`moveColumn`).
- **Onto a divider between two columns:** the column moves there.
- **Onto itself:** nothing happens.

Every drop target (a column, the open space, a divider, and in documents a paragraph or the empty space under it) shows the same drop-area outline while something droppable is over it: a 2px dashed border in the theme's highlight colour, from `dropAreaBorder(theme, active)` in `drop-area.mjs`. Idle targets keep a transparent border of the same width, so nothing moves when one lights up.

While a column is being dragged it shows at half opacity (`data-dragging` on its frame) until the drag ends. The picture under the pointer (`setColumnDragImage`) is an outline of the whole column, scaled down to fit 320 by 240 pixels, with rounded corners, an unbroken border on all four sides and the column's title; browsers otherwise picture only the title bar.

Right-clicking the open space after the last column opens a menu with **Close All**, which closes every column (`clearWorkspace`).

After a move the first column is the document column (the one a plain link replaces and whose words the footer counts) and the rest are resource columns. The new order is saved like any other change.

## Collapsing the file browser

The button at the right of the filter box (`data-collapse-documents`, `chevrons-left`) collapses the file browser to a strip as wide as that button: the filter and the list are hidden, the strip stays in place, and the columns take the rest of the width (the shell's grid gives the file browser `auto` width; it is 260px open). The same button (`chevrons-right`) opens it again. The choice is kept per browser in `localStorage` (`gmtools.documentsCollapsed`, `readDocumentsCollapsed` and `writeDocumentsCollapsed`), so a reload keeps it.

## File browser groups

`document-types.mjs` holds the suggested types (character, location, faction, session, world, item), `typeInfo(type)` and `typeOptions(current)` for pickers, and `groupDocuments(documents, favorites)`:

1. **Favorites:** every favorite document, in the favorites' order. A favorite is also listed in its own type's group (or Uncategorized).
2. **One group per type:** the suggested types in that order, then any other type alphabetically, shown capitalized.
3. **Uncategorized:** documents with no type.

Empty groups are left out. Every group but Favorites keeps the document list's order, which is the GM's (see [documents.md](documents.md#rearranging-the-documents-list) for dragging documents to rearrange them). Each group header collapses its list. Headers are larger and bolder than the document rows under them, and every row starts with a heart-wide slot that shows a heart for a favorite, so names line up. Favorites use the heart icon everywhere (the Favorites group, the Favorite button, the favorite link action). The filter box keeps its own height, so the list starts right under it. The filter matches labels, paths and aliases, and while it has text every group with a match is open.

Favorites belong to a campaign session, kept in the campaign's `data.json` under `sessions` (`{ id, name, favorites }`); gm-data's `session` names the current one, shown in Statistics as Campaign Session. `favorites.mjs` reads and writes `/api/campaign/session/favorites`. `toggleFavorite(state, path, name?)` changes `state.favorites` at once and puts it back, with a notification, if the save fails.

## Built-ins

`builtins.mjs` registers, for a workspace (`builtinsFor({ state, registry, links })`):

| Name                                     | Kind            | What it does                                                                                                                                                                                                                                                                         |
| ---------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Open                                     | document action | Opens the document in a new resource column                                                                                                                                                                                                                                          |
| Edit Details                             | document action | Modal (`documents/document-details.mjs`): **Name** renames the document, **Document type** sets its type (both also in the whole-document edit form), **Delete** removes it (see [documents.md](documents.md)); the sidebar's own menu also lists **Delete**, for its documents only |
| Add to favorites / Remove from favorites | document action | Toggles the document in Favorites                                                                                                                                                                                                                                                    |
| Shortcuts                                | modal, in menu  | Lists the shortcuts registered with `registerShortcut` (`shortcuts.mjs`), then the menu shortcuts set in Settings                                                                                                                                                                    |
| Settings                                 | modal, in menu  | Appearance: the Theme (Light, Dark or Parchment, kept per browser); Image generation: the AnyTale host and Reconnect; Keyboard Shortcuts: the combinations that open menu entries, in Shared, Workspace and Map Editor sections (see Menu shortcuts)                                 |
| Statistics                               | modal, in menu  | Campaign: the campaign id, its session, its folder and the campaigns root. Rules library: its counts, import and credit. Backups: where they go and the last one                                                                                                                     |

`createWorkspace()` in `workspace-shell.mjs` builds a separate state, registry and link model with the built-ins, for tests.

## Split rows

Any column can hold two panels, one above the other.

- **Split button**: every top or full panel's title bar has a split button (`split_scene_2` icon) after the title and the float button, before the panel's own buttons and Close. On a full column it splits the column, leaving the bottom row empty. It is hidden once a column has two rows, empty or not, and a bottom panel has none. A column has at most two rows.
- **Empty Row**: has its own header with the title Empty Row and a Close button; closing it joins the rows, so the top panel fills the column again. Below the header a short caption says the next panel goes there, and the whole row is a drop area with the shared dashed outline. A document dropped there opens in it; a panel dropped there moves into it.
- **Where new panels go**: a newly opened panel (a link, the file browser, a menu entry such as images or the player display) fills the leftmost empty bottom row. With no empty row it opens as before. A document link in a document is the exception: the linked document always opens as a full-height column right after the linking document's column, whatever empty rows there are. Drops go where they are dropped.
- **Row divider**: the bar between the rows; drag it to set the row heights (each row keeps at least a fifth of the column).
- **Closing**: closing either row lets the other fill the column, at the column's width.
- **Dragging**: a panel's title bar drags as before. Dropped on a panel in either row, it swaps places with it; dropped between columns or on open space, it becomes a full column there.
- **Widths and heights**: both rows share the column's width, and `columnWidths` remembers it for both panels. Row heights are only kept while the column stays split; joining or closing a row forgets them.
- Column views don't know which row they are in: they get a smaller box and scroll inside it. The footer's word count follows the document column's top panel.

## Floating panels

Any column view can float over the columns instead of sitting in them (`FloatingColumns` in `columns.mjs`, drawn into the page body above the columns).

- **Float button**: every docked panel's title bar has a float button (`picture_in_picture` icon, box-icon name `window-mini`) left of the split button. It takes the panel out of its column, which closes as Close does (the other row fills a split column), and floats it.
- **Cards**: a card floats by default when it is opened (see Card Grid, Where cards go), at a playing card's size. One opened by a pointer click (a link, a result, a name, a menu item) appears below and to the right of the pointer, by the theme's small gap, shifted up and left as far as needed to keep the whole card on screen (`recentClickPoint` and `placeNear` in `click-point.mjs`, kept as the panel's `at`); one opened from the keyboard or by code goes in the cascade below; it also floats from **Float** in its right-click menu in the Card Grid, by being dragged out of the grid, or through `openFloating`; its Dock puts it back in the grid's last slot, and moving it by its header onto the grid docks it where it is let go (see Card Grid).
- **Size and place**: a floating panel is its kind's default column width wide (560 px, or 350 px for a card or a rules entry) and its kind's floating height tall: 420 px (three quarters of 560 px), or 490 px for a card or a rules entry, so those are a playing card's 5:7 (`registerColumnView`'s `height`). New ones cascade from the top left; drag the title bar to move one (its header stays on screen). Clicking a floating panel brings it to the top.
- **Header**: the status (a document's save status), the title, the dock button (`dock_to_bottom` icon, box-icon name `dock-bottom-1`), the panel's own favorite and menu buttons, and Close. Dock puts the panel into the columns where a newly opened panel goes: the leftmost empty bottom row, else a new column at the right end.
- **Special panels**: Images, Visuals (the player display) and Image Generation open floating (`state.openFloating`). Docked, they work like any other column.
- Opening a target that is already floating brings that panel to the top and flashes it instead of opening it again. Dropping a floating panel's target into the columns (from the file browser) docks it there.
- Right-clicking the open area of a floating panel shows **Close Panel**, like a column.

## Card Grid

Cards (homebrews, `card`, and rules entries, `rules`: the kinds passed to `setGridKind` in `workspace-state.mjs`) live in the **Card Grid** panel (`card-grid:cards`, `card-grid.mjs`, registered by `registerCardGrid` from both features).

- **Where cards go**: a click on a card or rules link, a search result, a link card, a name in the Party or Initiative panel, or a link inside a card or the Rulebook floats the card (`openFloating`, through `openCard` and `openRulesEntry`), or focuses it wherever it is already open, the grid included. Only **Open in the Card Grid** (`openCardInGrid`, `openRulesEntryInGrid`), dropping onto the grid, and docking a floating card put a card in the grid's last slot (`openInGrid`). Until 2026-12-28 a click put the card in the grid; Alex reversed that. The Card Grid opens docked, where a newly opened panel goes, when it is not open. It is an ordinary panel otherwise: it can float, split, move and close.
- **Layout**: a wrapping flex list, left to right then top to bottom; the panel's width sets how many cards fit in a row. It opens two cards wide (`CARD_GRID_WIDTH`, 760 px, with room for its scroll bar).
- **A grid card** is its kind's column view in a box of the kind's width and floating height (350 × 490), with the column frame's rounded border and no header. A focus request scrolls it into view and flashes its border, as for a column. It has no actions menu button: its top right corner has a close button like a column header's (`GridCloseButton`, an `x` with no background, for views that get `column.grid`), and a right-click on it lists its link actions (less **Open in the Card Grid**), **Float** and **Close Panel** (`gridCardMenuItems`). A right-click on a link in it shows that link's menu instead. A view that retargets itself (an adjustment, a spell rank) keeps its slot (`replaceGridCard`).
- **Rearranging**: drag a card by anything on it that is not a link, button, field or pick text (a drag starting on one of those is cancelled, so they keep working). It carries `application/x-gmtools-card` with the card's id, shows at half opacity, and uses the column drag picture (`setColumnDragImage`). Dropped on another card it takes that card's slot; every card shows the drop-area outline while a card is over it.
- **Dragging a result in**: a Search result drags like an Audio panel track (`startCardTargetDrag`, carrying `application/x-gmtools-card-target` with `{ kind, path, title }` and the result's link markdown as `text/plain`). Dropped on a grid card it opens in that card's slot, the cards from there on moving one along; dropped on the end slot or the grid's open space it opens last (`openInGrid` with `index`). A result already in the grid moves there instead. A Rule result is refused: it carries `application/x-gmtools-rulebook` (`RULEBOOK_DRAG_TYPE`, `isRulebookDrag`) and drops in the Rulebook instead ([rules.md](rules.md#in-the-workspace)).
- **Dragging a card out**: a grid card drag that ends with no drop outside the grid's box floats the card where it was let go (its top left where the card's top left was under the pointer; `floatGridCard(id, { position })`, and the floating panel starts at that `position`). A cancelled drag, which reports no place, leaves it in the grid. While the card is dragged, the card listens on the document and accepts a drop outside the grid that no drop target takes (`dragover` prevented with `dropEffect` `move`), floating the card on that `drop`, so the browser does not first slide the drag image back to the grid; the check at `dragend` remains for a drop it did not see.
- **Docking by dragging**: a floating card moved by its header over the Card Grid outlines the grid card, or the end slot, under the pointer (`gridDropAt(x, y, skip)` reads `document.elementsFromPoint` past the floating panel; `gridPointerOver` is the store the grid reads). Let go there, it docks: in that card's slot, or last over the end slot or open space (`dockIntoGrid`). Let go anywhere else, it stays floating where it was put. Other floating panels never dock this way.
- **The end slot** (`data-grid-end`): a card-sized faint dashed box after the last card (the homebrew editor's blank-slot look). A card dropped there moves to the end. A click runs the grid's empty action (`setCardGridEmptyAction`), which the rules feature sets to open the Search panel, or bring it into view and flash it when it is already open (`openRulesSearch`).
- Drag handlers here are written in lower case (`ondragstart`): Preact keeps a camel-case name as it is when the element has no matching on-property, as in the test DOM, where events bubbling up from inside the card then miss it. The tests dispatch plain `Event`s with a `dataTransfer` set.
- **Closing the Card Grid** closes its cards. Floating it keeps them.
- **Saved** with the layout as `grid`. A saved layout from before the Card Grid with cards docked as columns puts them in the grid on restore.

## Session restore

`session-store.mjs` keeps the open layout: the layout the current session has open, in the campaign's `data.json` (see Layouts below), read and saved through `GET`/`PUT /api/campaign/layout`. The shell loads the campaign, then `restore()` reopens the saved columns (in order, with their widths, roles, split rows and row heights; an empty bottom row stays empty), the floating panels (as `floating`, each a target and, once it has been dragged, its `position` `{ left, top }`, recorded by `state.moveFloating` at the end of a drag) and the pinned registry panels, then `start()` saves one second after the last change to the columns, floating panels or registry panels (and once more on page unload). Documents no longer in the campaign are skipped with a notification. Unpinned floating panels and full-sized panels are not saved.

Every column remembers its size. `state.columnWidths` keeps the last width of each column ever opened, by column id (`<kind>:<path>`), updated whenever a column opens, is resized or swaps places. Opening a target again, by a link, the file browser, a drop on open space or a drop on another column, uses that width (an explicit `width` still wins; a target never opened before takes the default, or the width of the column it replaces). The widths are saved with the layout as `widths`, so they last across reloads.
