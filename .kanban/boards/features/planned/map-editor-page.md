---
version: 1
id: 'map-editor-page'
boardId: 'features'
status: 'planned'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-30T05:10:00Z'
modified: '2026-12-30T05:10:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a3'
metadata:
  feature: 'battle-map-editor'
---

# Top-Down Map Editor

## Goal

A full page where the GM builds a battle map from the campaign's tiles on a top-down grid. Tiles can be placed, moved, rotated, deleted and filled into a box, with undo, and maps are saved in the campaign. Tiles are drawn live in 3D from their models.

## Notes

- Decided with Alex: 3D only, drawn in the browser with instancing (one draw per tile kind), with an orthographic camera looking straight down. Jarvis only serves files. Tiles only, with no props or room labels. No optimizer for fewest pieces in this release.
- A full page, not a workspace column: it needs a big canvas.

- **Header (added 2026-12-29, Alex asked).** The page shows the workspace's top bar (`TopMenu` from `app-ui/workspace/top-menu.mjs`) with the campaign's name and description and one **Workspace** entry back to `/`. The Campaigns modal and the other menu entries live in the workspace, so a click on the campaign name goes back there too. `TopMenu` gained two optional props for this, `onNameClick` and `nameTooltip`; the workspace passes neither and is unchanged. Editor tools that belong in the bar (Save Map, Preview, Export) are added as entries when those stories land.
- **Layout (Alex, 2026-12-30; revised the same day).** Below the top bar, the tile library is a resizable column docked at the left (`DockedColumn`, the workspace column's frame and drag bar; see `tile-library.md` Notes), and the map canvas takes the rest of the page. This replaces the first note's fixed sidebar, because Alex wants the selection window scalable.

## Research

Researched 2026-12-29 at `9993e26`.

- **Pages.**
  - The app has two pages, `public/index.html` (the workspace) and `public/player.html`.
  - A new page is `public/<name>.html` plus `public/js/<name>.mjs`, with no server route needed (`.claude/rules/client.md`, Navigation Registration). It must be reachable from the app in the same task, through a button in the feature's column, panel or top menu entry. The players' screen is opened with `window.open` from the Player display column (`player-display-panel.mjs`).
  - Top menu entries are registered with `registerMenuEntry` and placed by `TOP_MENU` in `menu-layout.mjs` (`docs/workspace.md`).
- **Maps in the campaign.**
  - Campaigns already have a `maps` subfolder (`CAMPAIGN_SUBFOLDERS`).
  - In Drakonis it holds 10 maps from the old 2D editor, such as `xyndrasis.json` and `xyndrash-manor-lv1.json`, in the old shape `{ width, height, tiles: [{ path: 'U-TRP-RoughStoneFloor.png', rotation, x, y }], props: [] }`. Their positions are in pixels (60 per cell), and the tile paths are the old PNG names. `data.json` has no `maps` list.
- **The old editor's interactions** (survey section 2):
  - Left-click selects and left-drag moves; a drag on empty space is a marquee select. Right-drag fills a box: the draw tile is rotated when that fits better, or the largest tile that fits is used. Middle-drag pans and the wheel zooms.
  - `R` rotates the tile under the cursor, `D` deletes, `A` switches mode, and Ctrl+Z / Ctrl+R undo and redo. Undo keeps 50 JSON snapshots.
  - The map auto-saves after every edit, but only after Create or Load. Before that, edits were silently lost.
- **The old plan's map shape:** `{ width, height, tiles: [{ path, rotation, x, y }] }` in half-unit cells. A placed tile does not store its colour; the colour comes from the library entry.
- **App rules that apply:**
  - Shortcuts: `docs/workspace.md` (Menu shortcuts) refuses combinations without Ctrl or Alt for menu entries. Chrome keeps Ctrl+R for reload.
  - Saving: the save/revert pattern and `ErrorPanel` (`.claude/rules/client.md`).

## Open Questions

1. **Reaching the page** — a top menu entry, a button in the Images panel, or both; and whether it opens in the same tab or a new window like the players' screen.
2. **Mouse and keys** — keep the old scheme (left select and move, right-drag fill, middle-drag pan, `R`, `D`, Ctrl+Z / Ctrl+R) or change parts of it, for example Ctrl+Shift+Z or Ctrl+Y for redo since Chrome keeps Ctrl+R, and visible mode and draw-tile controls instead of the hidden `A` and path text.
3. **Saving** — auto-save after every edit as before (and from the first edit, so nothing is lost), or explicit Save / Revert.
4. **Maps list** — how a map is created, opened, renamed and deleted: a map list in the page's sidebar, or a picker modal like the old Load.
5. **Old 2D maps** — the 10 Drakonis maps use pixel positions and PNG tile names. Convert them, open them read-only, or leave them.
6. **Map size and crop** — keep a fixed width and height with Crop to fit, as before, or let the map grow with its tiles.
7. **Placed-tile list** — the survey's biggest gap: nothing listed what is on the map. Add a list of placed tiles, or leave it for later.
