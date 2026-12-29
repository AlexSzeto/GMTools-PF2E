---
version: 1
id: 'menu-shortcuts'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-29T19:01:44Z'
modified: '2026-12-29T19:01:44Z'
completedAt: null
labels: ['story']
attachments: []
order: 'h1'
metadata:
  feature: 'shortcuts-fast-follow'
---

# Menu Shortcuts

## Goal

A key combination set in Settings opens one of the top menu's entries, and the menu shows each entry's combination beside it. The pilot is Search Documents on Ctrl+Shift+F.

## Tasks

### Phase 1 — Key combinations and saved bindings

- [x] Complete initial implementation
  - New shared module `public/js/shared/key-combo.mjs`: `comboFromEvent(event)` (the combination a keydown makes, as `Ctrl+Alt+Shift+<key>`, or null for a bare modifier), `normalizeCombo(text)` (one spelling for any typed order or case) and `comboProblem(combo)` (why a combination can't be a shortcut, or null). Test file `key-combo.test.mjs` asserts the spelling for letters with Shift held, digits, F-keys, and each refusal.
  - `server/config.default.json` and `server/resource/schemas/config.schema.json` gain `shortcuts.menu`: a map of menu entry id to combination, defaulting to `{ "document-search": "Ctrl+Shift+F" }`. A config without `shortcuts` gets the default from the schema when it loads; no migration.
  - New domain `server/features/shortcuts/`: `service.mjs` (`list()`, `bind(entry, keys)`, `unbind(entry)`, writing `config.json` the way `saveTextModelChoice` in `server/features/anytale/hosts.mjs` does) and `router.mjs` (`GET /api/shortcuts`, `PUT /api/shortcuts/menu/:entry` with `{ keys }`, `DELETE /api/shortcuts/menu/:entry`), mounted in `server/server.mjs`. A combination with a problem is 400; one already bound to another entry is 409, naming that entry. Tests: `service.test.mjs`, `router.test.mjs`.

### Phase 2 — Shortcuts open menu entries and show in the menu

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/shortcuts.mjs`: a `menuShortcuts` store loaded from `GET /api/shortcuts`, and `runMenuShortcut(event, state)`, which runs the menu entry bound to the pressed combination (`state.menuEntries`), preventing the browser's default. `WorkspaceShell` (`workspace-shell.mjs`) loads the bindings and listens for keydown on the window.
  - `context-menu.mjs`: an item's optional `shortcut` shows right-aligned in the secondary text colour. `top-menu.mjs` passes each group item's combination; a top-level button with a combination shows it as its tooltip.
  - The Shortcuts modal (`ShortcutsPanel` in `builtins.mjs`) lists the bound menu entries after the registered shortcuts.
  - Tests: pressing Ctrl+Shift+F in a workspace opens the Search Documents column; the Reference menu shows "Ctrl+Shift+F" beside Search Documents; an unbound combination does nothing.
- [x] Menu items stay on one line
  - Found on 3293: "Search Documents" wrapped to two lines to make room for its shortcut. `context-menu.mjs`'s `Item` is `white-space: nowrap`, so the menu widens instead.

### Phase 3 — Settings section

- [x] Complete initial implementation
  - New `public/js/app-ui/workspace/shortcut-settings.mjs`: a Keyboard Shortcuts section in Settings (`SettingsPanel`, `builtins.mjs`) listing every menu entry in menu order with its combination, a **Set** button that records the next combination pressed (Escape cancels) and a **Clear** button. Saving is immediate, as the text model is. A refused combination shows the server's reason in an `ErrorPanel`.
  - Tests in `shortcut-settings.test.mjs`: recording saves and shows the combination; a taken combination shows which entry has it and changes nothing; Clear removes it.
  - `docs/workspace.md` describes the shortcuts, where they are saved and the refusals.

## Implementation Details

**Combination spelling.** Modifiers in the order Ctrl, Alt, Shift, then the key: a letter in upper case (from `event.code`, so Shift and keyboard layout don't change it), a digit, `F1`–`F12`, or the key's name for the rest. Keys are written as they are on the key, so the menu and tooltips keep them as written (the text-case rule in `docs/list-conventions.md` keeps keys as written). The Mac Command key is not used; on a Mac the shortcut is still Ctrl.

**Refusals** (`comboProblem`):

- No Ctrl or Alt: it would fire while typing.
- Combinations Chrome keeps for itself and never passes to a page: Ctrl+N, Ctrl+Shift+N, Ctrl+T, Ctrl+Shift+T, Ctrl+W, Ctrl+Shift+W, Ctrl+Tab, Ctrl+Shift+Tab.
- Already bound to another menu entry (server, 409): refused, naming the entry, so nothing is taken over silently. Clearing the other entry frees it.

**Firing.** Shortcuts fire wherever focus is, including in an editor, since they need Ctrl or Alt. A held key's repeats are ignored. While Settings is recording, the recorder takes the keys first.

**Ctrl+Shift+F.** Chrome on Windows and Linux binds nothing to it (support.google.com/chrome/answer/157179). Firefox binds it only inside its developer tools (the Debugger's search in all files), which have their own focus.

**Menu entry ids** are those registered with `registerMenuEntry` (`workspace-state.mjs`), such as `document-search`, `rules`, `images`, `panel:settings`; the label is the one `TOP_MENU` (`menu-layout.mjs`) gives.
