---
version: 1
id: 'tile-library'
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
order: 'a2'
metadata:
  feature: 'battle-map-editor'
---

# Tile Library

## Goal

The campaign's imported tiles are listed by OpenLOCK shape, with the set as a filter. Each tile shows a preview, its footprint and how many the GM owns. The GM can rename a tile, recolour it, change its owned count or delete it, and pick it to draw with in the map editor.

## Notes

- Decided with Alex: the categories are the OpenLOCK shapes (floors, walls, corners, doors, stairs and so on), and the set (TRP and others) is a filter. The display name is editable, while the file name stays the tile's id and its category source, "since the default file naming scheme is a bit esoteric".
- An earlier attempt in the old editor to group tiles another way "only somewhat worked".
- One colour per tile now; the data keeps room for a second colour (stone/mine transition and cavern tiles).
- **Layout (Alex, 2026-12-30).** "the Image (media selection) panel's interface is a good template for selecting map tiles. Same filter to search with square grid results layout, docked as a left sidebar, repeating the design language of the main page. An action can pull up the upload tiles table interface, with a filter, for mass managing tiles." So:
  - The library is a left sidebar docked in the map editor page, modelled on the Images panel (`public/js/app-ui/images/images-panel.mjs`): the same one-line filter to search, and square-grid results, in the main page's look (column frame, panel menu, `PanelActions`).
  - Clicking a tile in the grid picks it to draw with, as the Images panel's pick mode chooses an image.
  - An action in the sidebar's menu opens the Import Tiles table (`import-tiles-modal.mjs`) for mass managing: the same table, with a filter, listing the campaign's existing tiles as well as newly read files, with the same tick-to-mass-edit behaviour. Upload of new STL files stays in that window.
  - This answers Open Question 1: the library lives in the map editor's sidebar; managing is the table, not a workspace panel.

## Research

Researched 2026-12-29 at `9993e26`.

- **The old sidebar** (old app `src/static/js/map-editor.js`, surveyed in `/mnt/ai/scratch/3d-map-editor-survey.md` section 3):
  - The library was filtered by tags with AND logic and sorted by area, then by fewest tags.
  - Each entry showed `w×h label (used/count)`: orange at the limit and red over it. Tiles with `count: 0` were hidden.
  - Clicking a picture toggled it as the draw tile, shown only as a path string ("Selected Tile: IA-StoneBar.png"). Clearing the canvas selection silently cleared the draw tile, and so could changing the filter.
  - There was no search box and no way to add, edit or delete tiles: the library was hand-edited JSON.
- **The old data:** 90 tiles, with tags such as cavern, floor, heavy stone, wall, edge, mine, water, tunnel, door, stairs, corner and column. Some entries shared a name with different art (two "A-StoneBar"), which made the pack lists ambiguous.
- **App patterns:**
  - `ResultList` / `ResultItem` (`public/js/app-ui/result-list.mjs`) is the clickable results list, and `ItemTable` is the table (`docs/list-conventions.md`).
  - The Images panel's filter is one text box in which category words filter (`docs/images.md`).
  - Text case: Title Case for titles and buttons, lowercase hints. No pills. Errors go in `ErrorPanel`.
- **Previews:** the old plan rendered a top-down `.webp` per tile at import. With live 3D in the browser, a preview can also be drawn on the fly.

## Open Questions

1. **Where the library shows** (answered in Notes, 2026-12-30) — it could be:
   - a sidebar on the map editor page only;
   - also a workspace panel for managing tiles outside the editor.
2. **Preview pictures** — a stored picture made at import, or drawn live from the GLB when the list shows.
3. **Owned counts and the pack and print lists** — how "used on this map / owned" shows on each tile (the old orange and red counts, a number only, or a warning icon), and whether the pack list (pieces this map uses) and the print list (pieces short) are sections of the library, a panel of the editor or part of the export.
4. **Unowned tiles** — tiles with an owned count of 0 could be hidden as before, listed last, or shown under a filter.
5. **Deleting a tile a map uses** — refuse, warn and leave the placed tiles drawn as missing, or remove them from maps.
6. **Shape list** — a fixed list of OpenLOCK shapes, or the shapes found in the imported file names.
