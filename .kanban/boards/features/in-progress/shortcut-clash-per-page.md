---
version: 1
id: 'shortcut-clash-per-page'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2027-01-01T21:35:00Z'
modified: '2027-01-01T21:35:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'i6'
metadata:
  feature: 'map-editor-fast-follow'
---

# Shortcut Clash Per Page

## Goal

Each page's hard-coded modifier-key shortcuts (the ones that are not menu shortcuts) are written down in one list, and Settings › Keyboard Shortcuts refuses a combination that clashes on a page: one another menu entry on the same page already has (shared entries are on every page), or one of that page's hard-coded keys.

Alex's words:

> Record the list of non-menu modifier key shortcuts currently hard bound on each of the pages (there shouldn't be any on the main workspace currently, but I might be wrong), and refuse to set a keyboard shortcut keybind either due to it already being used by another menu shortcut on the same page (shared shortcuts are in all pages), or it overlaps one of the pre-existing hard coded shortcuts. If this is already done, ignore this.

## Tasks

### Phase 1 — Hard-coded keys and per-page clashes

- [x] Complete initial implementation
  - New `public/js/shared/shortcut-pages.mjs` (shared, so the server checks with the same code):
    - `SHARED_MENU_ENTRIES` (`panel:shortcuts`, `panel:settings`, `panel:statistics`; `menu-layout.mjs`'s `SHARED_ENTRIES` becomes a re-export of it) and `MAP_EDITOR_MENU_ENTRIES` (the map editor's entry ids: `workspace`, `placed-tiles`, `export-image`, `layer:tiles`, `layer:props`, `layer:labels`). `entryPages(entry)`: both pages for a shared entry, `['map-editor']` for a map editor entry, else `['workspace']`.
    - `HARD_KEYS`: per page, `{ keys, does }[]` for every hard-coded combination with Ctrl or Alt (found by reading every keydown handler in `public/js/app-ui/` and `public/js/*.mjs`):
      - workspace: Ctrl+Enter (accepts a snippet or document edit, applies a card field, generates in the image, card and name prompts), Ctrl+Space (the helper list in an editor);
      - map editor: Ctrl+Z (undo), Ctrl+Y and Ctrl+Shift+Z (redo);
      - both pages, text fields (the browser's own editing keys, which a menu shortcut would take over, since menu shortcuts fire wherever focus is): Ctrl+A, Ctrl+C, Ctrl+V, Ctrl+X, Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z.
    - `hardKeyClash(entry, combo)`: the first hard-coded key on one of the entry's pages with that combination (`{ page, keys, does }`), or null.
  - `server/features/shortcuts/service.mjs` `bind`: a hard-key clash is refused (409, "Ctrl+Z is the map editor's undo", no `entry`); a taken combination is refused only when the holder shares a page with the entry (`entryPages`), so a workspace entry and a map editor entry may have the same keys.
  - `public/js/app-ui/workspace/shortcuts.mjs` `runMenuShortcut`: of the entries bound to the combination, runs the one the page has (`state.menuEntries`), so two pages' entries on one combination each work on their own page.
  - Settings shows the server's reason in its error panel (as today).
  - Tests: `public/js/shared/shortcut-pages.test.mjs` (`entryPages` for a shared, a map editor and a workspace entry; `hardKeyClash` for Ctrl+Enter on a workspace entry and not on a map editor one, Ctrl+Z on both, a shared entry against both pages' keys; `MAP_EDITOR_MENU_ENTRIES` matches `MAP_EDITOR_ENTRIES`' ids, tested in `map-editor-menu.test.mjs`); `service.test.mjs` (a hard key refused with 409, the same keys allowed across pages, refused on the same page and for a shared entry against either page); `shortcuts.test.mjs` (with two entries on one combination, each page runs its own).
  - Docs: `docs/workspace.md` (Keyboard Shortcuts: the per-page rule and the hard-coded list) and `docs/server.md` (shortcuts section).
  - Browser check on 3293: in Settings, setting Ctrl+Z on a map editor entry and Ctrl+Enter on a workspace entry are refused with the reason; a workspace entry and a map editor entry can share a combination and each opens its own on its page; a combination another workspace entry has is still refused. Test bindings are cleared after, leaving `shortcuts.menu` as it was (backed up to `/mnt/ai/scratch/` first).

## Implementation Details

- **Why a shared list, not the Shortcuts panel's registrations:** the server refuses the binding, and it can only read shared code. The panel's `registerShortcut` list documents keys for people and includes mouse actions; the new list is the checkable one.
- **Mouse combinations are not keys:** Alt+Click and Ctrl+click (pills) have no keydown and cannot clash with a key combination.
- **Existing bindings:** none on 3293 or 3290 clashes with a hard-coded key, so nothing already saved becomes invalid.
