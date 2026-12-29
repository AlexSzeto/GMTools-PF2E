# Workspace Shell

> **Context (2026-12-28):** part of what this summary describes was replaced in Release 6; see [README.md](README.md#replaced-implementations).

Completed 2026-12-11 · branch `workspace-shell`

## Goal

Opening GMTools loads the campaign named in GM data and shows the confirmed layout: a top menu with the campaign's name, description and panel buttons; a file browser; a document column with resizable resource columns beside it; and a footer with word count, open column count, minimized panels and the latest notification. Floating and full-sized panels open from the menu and from link actions, and the open layout comes back after a reload.

## What shipped

- **Story** — Campaign Workspace Layout: carried the vr180-studio scaffold over as GMTools, added the GM data and campaign domains on the server, and built the menu, file browser, columns and footer on the client.
- **Story** — Floating and Full-Sized Panels: added the panel registry, the floating and full-sized panel hosts with pin and minimize, the footer tray, the link model with a right-click context menu, and the Details, Shortcuts and Settings panels.
- **Story** — Session Restore: saved the open columns and pinned panels to GM data and restored them on startup, skipping documents that are gone.

## Notable decisions

### Server

- **Scaffold**: the server, client libraries and vendored custom-ui came from vr180-studio, because Codeberg (where AnyTale lives) is unreachable from cloud sessions and vr180-studio carries the same custom-ui. Port 3290 avoids vr180-studio's 3180 and the old app's 5000.
- **GM data** (`server/database/gm-data.json`) replaces the old `config.json` `campaign.current` and `dm/<name>/data.json`. It holds `campaign` (folder id) and `layout`. The campaign id is read on every request, so a hand edit takes effect without a restart.
- **Campaign folders** keep the pf2e-drakonis-data layout, so pointing `campaignsRoot` at a pf2e-drakonis-data clone loads old campaigns in place. A missing folder gets the subfolders; only when `data.json` is missing does the server also write a `data.json` and a `docs/getting-started.md`, so an existing campaign is never touched.
- **Document labels** come from a leading `# ` heading (after any front matter), else the title-cased file name.
- **Paths** are resolved inside the campaign folder and anything that escapes is a 400. `/campaign-media/*` serves `images/` so documents can reference images by bare file name.
- **Layout validation**: `PUT /api/gm-data/layout` validates against the GM data schema (no unknown fields) and returns 400 without storing on failure.

### Client

- **State** lives in small observable stores (`store.mjs`, the same `value`/`subscribe` shape as custom-ui's `currentTheme`) rather than `@preact/signals`, which is not installed for tests.
- **Factories plus app instances**: `createWorkspaceState`, `createPanelRegistry`, `createLinkActions` and `createSessionStore` each have a shared app instance; `createWorkspace()` wires a separate set for tests.
- **Columns**: one document column, always first, replaced when another document opens from the file browser; resource columns are added to the right with Open beside. A column's id is `<kind>:<path>`; reopening an open target scrolls to its column and flashes it.
- **Column views** are a registry by target kind (`registerColumnView`), so `markdown-documents` swaps the raw text view without touching the columns.
- **Panels**: floating panels use custom-ui `FloatingPanel`; minimized ones stay mounted (hidden) so their state survives. An outside mousedown closes unpinned floating panels; the context menu and footer tray are marked `data-keep-panels` so they do not count as outside. One full-sized panel at a time, over the columns area only, closed by Escape.
- **Links**: `WorkspaceLink` views on left-click and opens a context menu of `registerLinkAction` actions on right-click. The context menu handles Escape in the capture phase so it closes before a full-sized panel would.
- **Refs need DOM nodes**: goober `styled` components do not forward refs in this setup, so elements that are measured or scrolled (column frames, the context menu) are plain elements with a `css` class.
- **Session restore** saves one second after the last change and on unload, restores without flashing, and records what it restored so it does not save straight back. Only pinned floating panels are restored.

## Deferred / descoped

- Campaign switching from the UI: Settings shows where the campaign lives and says which file to edit. The saved layout is per GM data, so switching will need to reset it.
- Categories and favorites in the file browser move to `document-types-and-links`, as planned.
- The UI was checked with component tests in happy-dom only; no browser was available in the build environment for screenshots.
