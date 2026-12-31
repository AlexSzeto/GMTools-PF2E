---
version: 1
id: 'battle-map-editor'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-30T05:10:00Z'
modified: '2026-12-30T05:10:00Z'
completedAt: null
labels: ['feature']
attachments: []
order: 'a0'
---

# Battle Map Editor

## Goal

The GM can plan a battle map for the table's 3D-printed OpenLOCK terrain in the browser. Tiles are imported from their STL files into the campaign, laid out on a top-down grid, checked in a 45° view, and the finished map is sent to the campaign's images to show on the player display.

## Stories

- [x] `tile-import.md` — Import Tiles
- [ ] `tile-library.md` — Tile Library
- [ ] `map-editor-page.md` — Top-Down Map Editor
- [ ] `map-preview-45.md` — 45° Map Preview
- [ ] `battle-map-export.md` — Battle Map Export
- [ ] `campaign-data-format-name.md` — Campaign Data Format Name
- [ ] `map-save-safety.md` — Map Save Safety
- [ ] `tile-lighting.md` — Tile Lighting
- [ ] `map-editor-previews.md` — Map Editor Previews, Status Bar and Export Framing
- [ ] `map-editor-sidebar.md` — Map Editor Sidebar, Placed Tiles Panel and Export Names
- [ ] `tile-edge-definitions.md` — Tile Edge Definitions
- [ ] `search-clear-button.md` — Search Clear Button
- [ ] `tile-delete-and-drag.md` — Tile Delete, R on the Cursor Tile, Drag to Place
- [ ] `map-status-tile-info.md` — Tile Info in the Status Bar, Hints on a Solid Background
- [ ] `document-navigation.md` — Document Navigation, Link Previews and Results That Scroll
- [ ] `panel-header-actions.md` — Favorite and Menu Buttons in the Panel Header
- [ ] `tiles-dialog-list-scroll.md` — Tiles Dialog List Scrolls Inside Itself
- [ ] `map-layers-labels.md` — Map Layers and Labels
- [ ] `map-props.md` — Map Props
- [ ] `filament-color-palette.md` — Filament Color Palette
- [ ] `map-visibility.md` — Map Visibility
- [ ] `map-editor-shortcuts-system.md` — Shortcuts and System in the Map Editor
- [ ] `label-height-45.md` — Labels Stand One Tile Unit Up in the 45° View
- [ ] `library-delete-and-preview-text.md` — Delete in the Library Menus, and Readable Audio Previews in Parchment
- [ ] `prop-edit-properties.md` — Edit Properties for Props, and Workspace-Sized Modal Buttons
- [ ] `selection-and-parchment-timeline.md` — Shift+Click Selection, Outlined List Selection and the Parchment Timeline
- [ ] `library-drop-and-row-delete.md` — Drop STL Files on the Library, and a Delete Button on Each Table Row
- [ ] `prop-names-and-row-delete-style.md` — Prop Names in Visibility, and Backgroundless Row Delete Buttons
- [ ] `list-scrollbar-gap.md` — Gap Between List Items and the Scroll Bar
- [ ] `map-turn-and-view-light.md` — Shift+R Turns the Map in Both Views, and the Light Stays With the View

## Tickets

- [ ] `r-key-after-list-pick.md` — R Key After a List Pick

## Notes

- Branched from `main` at 9993e26, after the Parchment Theme (PR #24) merged. Cards only so far: nothing is built until Alex has reviewed them.
- **What it is.** A full-page editor for planning maps built from in-person 3D-printed terrain. It is not a virtual tabletop: no tokens, fog or live map on the player display. Its one link to the rest of the app is sending a rendered map to the campaign's images.
- **Decisions from Alex (2026-12-29 and 2026-12-30):**
  - "Build the 3D only version first, then the 2D version if it's still needed." Live sessions run on a low-powered Chromebook, but the editor runs on Ultron or Vision, which can render 3D, so tiles are drawn live in the browser and Jarvis only serves the files. A 2D editor with pre-rendered tile pictures stays a possible later feature; no card for it.
  - Map tiles only: no props.
  - "There wasn't an optimizer for the old editor so we'll leave it out of the initial release." (The old editor's fill had no planner for using the fewest pieces.)
  - The tile library belongs to each campaign: "it's easier to just duplicate campaigns".
  - Tiles are OpenLOCK, from printablescenery.com. Most are one colour. The stone/mine transition and cavern tiles need two, but it is "fine if the first release can't get the second colour". The data should leave room for one.
  - Bambu Studio cannot be in the pipeline. A-TRP-HeavyWall-v3.5 has 34,228 triangles and still works as a preview at 6,638 (about 85% fewer).
  - Categories follow the OpenLOCK shape (floors, walls, corners, doors, stairs and so on), with the set as a filter. A tile's display name can be changed; its file name stays its id and is where the category comes from.
  - Clean slate: the repo ships no tile files and no campaign data. Tiles live in the campaign folder.
  - Test data: Base Pack 7.3 (free from Printable Scenery), in the OpenLOCK folder of Alex's workspace on Vision. It is not in the repo.
  - The data format rename ("pf2e-drakonis-data layout" → "pf2e-gmtools-data") rides along as a polish story.
- **Earlier plans.**
  - Alex's staged plan for a 3D editor is `3d-map-editor.md` in the old app (`/mnt/ai/pf2e-remaster-dm-tools`, last changed 2026-03-13). It used Three.js, server-side decimation with glTF-Transform and meshoptimizer, and a global tile and prop library.
  - A survey of the old 2D editor and that plan is in `/mnt/ai/scratch/3d-map-editor-survey.md` (2026-12-28).
  - This feature differs from the plan in three ways: simplification moves to the browser, the library is per campaign, and props and areas are left out.
- **New libraries.** Three.js and meshoptimizer would be vendored into `public/lib/` through `scripts/lib.config.json` and `npm run libs`, as Preact is (`docs/architecture.md`), not installed with npm. Adding them needs Alex's go-ahead.
- **Open for the whole feature:** the export image's resolution and format, and how owned counts and the pack and print lists show. Both are asked on the cards they belong to.
