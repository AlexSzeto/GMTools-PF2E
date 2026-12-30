---
version: 1
id: 'tile-import'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-30T05:10:00Z'
modified: '2026-12-30T05:16:51.049Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0V'
metadata:
  feature: 'battle-map-editor'
---

# Import Tiles

## Goal

The GM drops a batch of OpenLOCK STL files on an Import Tiles screen. The browser simplifies each model and fills in what it can from the file. The GM corrects the guesses in a review table, and the tiles are saved to the campaign as small model files.

## Tasks

### Phase 1 — Vendored 3D libraries and the tiles store

- [x] Complete initial implementation
  - Vendor Three.js 0.188.0 into `public/lib/three/` (`three.module.js`, `three.core.js`, `LICENSE`) and its addons into `public/lib/three/addons/` (`loaders/STLLoader.js`, `loaders/GLTFLoader.js`, `exporters/GLTFExporter.js`, `utils/BufferGeometryUtils.js`, `utils/SkeletonUtils.js`); vendor meshoptimizer 1.3.0's `meshopt_simplifier.js` and `LICENSE.md` into `public/lib/meshoptimizer/`. List them in `scripts/lib.config.json` with the npm tarball as their source.
  - `vitest.config.mjs`: the client project resolves `three`, `three/addons/…` and `meshoptimizer` to those files, so tests import the same code the browser does.
  - Add `tiles` to `CAMPAIGN_SUBFOLDERS` in `server/features/campaign/service.mjs`.
  - New domain `server/features/tiles/` (`service.mjs`, `router.mjs`, `sanitizer.mjs`, tests) with `server/resource/schemas/tile-info.schema.json`, mounted in `server/server.mjs`:
    - `GET /api/campaign/tiles` lists every tile's info, sorted by name.
    - `PUT /api/campaign/tiles/:id/model` stores the GLB sent as it is (raw body, up to 8 MB); `PUT /api/campaign/tiles/:id` then stores the validated info, which is what lists the tile. 400 on a bad id, model or info; 409 for info before its model; 413 over the size limit.
    - `DELETE /api/campaign/tiles/:id` moves both files to the campaign's `deleted/tiles/` folder.
    - `GET /campaign-tiles/:id.glb` sends a tile's model; 404 when missing.
  - Tests assert: a put tile lists with its info; a second put replaces the model and info; an id with `..` or `/` is refused; a missing model answers 404; a campaign created afterwards has a `tiles` folder.

### Phase 2 — Reading and simplifying STL files in the browser

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/tile-names.mjs`: `parseTileFileName(fileName)` returns `{ id, sourceName, code, set, shape, version, category, recognized }` and `categoryFor(shape)` maps shape words to a category (Implementation Details).
  - `public/js/app-ui/map-editor/tile-model.mjs`: `stlToTile(arrayBuffer, { keep })` parses the STL, turns it Y-up in inches, simplifies it with meshoptimizer and returns `{ geometry, width, depth, height, triangles, sourceTriangles }` (positions and an index only; the editor draws tiles flat-shaded, so stored normals would only add size); `tileToGlb(geometry)` exports a binary GLB. Test STLs are made in code by `stl-test-files.mjs`.
  - Tests assert: `A-TRP-HeavyWall-v3.5.stl` gives code A, set TRP, shape Heavy Wall, version 3.5, category Walls; door, floor, corner and stair names land in their categories; a name with no dash is unrecognized with the stem as its shape. A generated 2×1-inch box STL gives footprint 2×1, a GLB that `GLTFLoader` reads back, and a simplified dense grid keeps at most the asked share of triangles.

### Phase 3 — Import Tiles screen

- [x] Complete initial implementation
  - New page `public/map-editor.html` and `public/js/map-editor.mjs` (theme, `Page`, tooltips), not yet linked from the workspace: the Tiles view lists the campaign's tiles in a table (name, category, set, footprint, colour, owned) with an **Import Tiles** button.
  - `public/js/app-ui/map-editor/import-tiles-modal.mjs`: drop or pick STL files; other files are skipped and counted; each STL is read and simplified in turn with progress shown; then the review table, one row per tile, with a checkbox, name, category, set, footprint (width × height), colour and owned count, all editable; selected rows take a batch edit of category, colour or owned (since replaced by mass edit in the table, below); the selected row's simplified model shows in a small 3D preview in its colour; **Save Tiles** uploads each row and reports failures in an `ErrorPanel`.
  - A tile id already in the campaign is marked "replaces" in its row; its stored name, colour and owned count fill the row.
  - Tests assert: dropping two STLs and a PNG gives two rows and "1 file skipped"; a batch colour edit changes only the selected rows; Save Tiles sends one PUT per row with the edited info; a failed PUT shows its error and keeps the row.
- [x] Review feedback on the review table and drop zone (Alex, 2026-12-30)
  - `import-tiles-modal.mjs`, `tableClass`: the previewed row's highlight has rounded corners; rows sit a tiny gap apart (`border-spacing`); the first and last cells get small left and right padding so the highlight clears the controls.
  - `dropClass`: the drop zone always shows its 2px dashed outline at lower opacity (`dropAreaHint(theme)`, new in `public/js/app-ui/workspace/drop-area.mjs`), full strength while files are dragged over it.
  - Mass edit replaces the separate batch-edit bar: while any row is ticked, the inputs of unticked rows are disabled (their tick box stays on), the columns that cannot be mass edited (name, footprint) are disabled in ticked rows, and a change to category, set, colour or owned in a ticked row applies to that column in every ticked row.
  - Tests assert: with two of three rows ticked, the unticked row's name input is disabled and its tick box is not; a ticked row's name is disabled; changing owned in one ticked row sets it on both ticked rows and leaves the third alone.

## Notes

- Decided with Alex:
  - Simplification runs in the browser (meshoptimizer), so Jarvis only stores and serves the result.
  - Each tile is saved as a compressed GLB plus a small info file in the campaign's own tiles folder. The original STLs stay where they are; the info file keeps the source file name so a tile can be imported again.
  - The footprint is read from the model's size on the OpenLOCK 1-inch grid. The set and shape are guessed from the file name: `A-TRP-HeavyWall-v3.5` gives set TRP, shape Heavy Wall, version 3.5. Preview pictures in the batch are skipped.
  - The review table has one row per tile: category, footprint, colour and owned count, all editable, with batch edits on selected rows.
  - One colour per tile for now, with room in the data for a second.
- Target size, from the feature's numbers: HeavyWall at 6,638 triangles comes to roughly 100–150 KB compressed, so a 90-tile library is about 10 MB.
- Test with Base Pack 7.3 from the OpenLOCK folder on Vision. Neither STLs nor GLBs go in the repo.

## Research

Researched 2026-12-29 at `9993e26`.

- **Campaign folder.** `server/features/campaign/service.mjs` lists the subfolders every campaign has in `CAMPAIGN_SUBFOLDERS`: `docs`, `images`, `audio`, `maps`, `files`, `cards`, `card-illustrations`. There is no `tiles` folder yet. Campaign metadata is `data.json` in the folder: `id`, `name`, `description`, `images`, `bgms`, `ambiences`, `sessions`, `layouts` and `documentOrder` in Drakonis.
- **Uploads.** Images upload as a raw body: `POST /api/campaign/images` uses `express.raw({ type: 'image/*', limit: MAX_UPLOAD_BYTES })` and reports a too-large body as 413 (`server/features/images/router.mjs`). New domains follow `server.md`: `server/features/<domain>/` with router, service, sanitizer and a schema in `server/resource/schemas/`.
- **Media serving.** Campaign files are sent with `res.sendFile` from `/campaign-media/*` and `/campaign-audio/*` (`server/features/campaign/router.mjs`), with paths checked by the campaign service.
- **Libraries.**
  - The client loads vendored ES modules from `public/lib/` through an import map in each page.
  - `npm run libs` (`scripts/download-libs.mjs`) downloads them from esm.sh as listed in `scripts/lib.config.json`.
  - Three.js (STLLoader, GLTFExporter) and meshoptimizer (simplifier and encoder) are not vendored yet.
- **The old library** (`dm/alex/data.json` in the old app):
  - It has 90 tiles of the form `{ path, name, label, tags, width, height, count }`, with sizes in half-inch cells and 411 pieces owned in all. Most tiles are TRP.
  - The file name prefix is the OpenLOCK piece code, and each prefix has a fixed footprint: `A` 4×1, `IA` 2×1, `E` 4×4, `U` and `V` 8×8, `X` 9×9.
  - The most common tags are cavern, floor, heavy stone, basic, wall, edge, mine, water, tunnel and door.
- **The old plan** (`3d-map-editor.md`) imported one model at a time in a modal, decimated it on the server (`simplify` ratio 0.5, error 0.01) and rendered a `.webp` preview in the browser.
- **Comparable screens.** `ItemTable` (`docs/list-conventions.md`) is the app's table with row selection. The Campaigns modal (`campaigns-panel.mjs`) edits labels in place in an `ItemTable`.

## Implementation Details

Decided 2026-12-30 under Alex's go-ahead ("I trust you to carry out the implementation in full until it is ready for review"):

- **Where:** a new full page, `/map-editor`, which later stories grow into the editor. Import Tiles is a modal on its Tiles view. Until the editor is usable the page is reached by its address only (`.claude/rules/client.md`, a page in development is not registered).
- **Simplification:** keep 20% of the triangles (HeavyWall: 34,228 → 6,638 kept 19.4%), with meshoptimizer's error limit at 1% of the model's size so small pieces are not crushed. `LockBorder` keeps the outline so tiles still meet their neighbours. A per-tile detail setting can come later.
- **Units:** STL files are millimetres with Z up. A stored tile is Y up, in inches (one OpenLOCK grid square = 1 unit), centred on its footprint, with its base at y = 0. The footprint is the bounding box's width and depth in whole inches, rounded, at least 1.
- **File names:** split on `-`. A trailing `v<number>` is the version. The first token is the OpenLOCK piece code. A token of 2–4 capitals after it (TRP) is the set. The rest, with camelCase split into words, is the shape ("HeavyWall" → "Heavy Wall"). The id is the slugified file stem (`a-trp-heavywall-v3-5`); `sourceName` keeps the file name. A name that does not split this way is kept, marked "check name", with its stem as the shape.
- **Categories:** Floors, Walls, Doors, Corners, Stairs, Columns, Other. The first match wins: door, gate, arch, window → Doors; stair → Stairs; corner, cnr → Corners; column, col, pillar → Columns; wall, bar → Walls; floor, tile, cavern, water, mine, quarry → Floors; else Other.
- **Stored info** (`tiles/<id>.json`): `{ version: 1, id, name, sourceName, code, set, shape, category, width, depth, colors: ['#rrggbb'], owned, triangles, sourceTriangles }`. `colors` is a list so a second colour can be added later; this release uses the first only. The default colour is `#8c8c8c` and the default owned count is 1.
- **Re-import:** the same id replaces the model; the row starts from the stored name, colour and owned count.
- **Upload:** two requests per tile: the GLB as a raw body to `PUT /api/campaign/tiles/:id/model` (up to 8 MB), then the info as JSON to `PUT /api/campaign/tiles/:id`. (The first plan sent the model as base64 inside the JSON; the server's shared JSON parser stops at 100 KB, so the model goes on its own.)
- Tile files and campaign data never go in the repo: `campaigns/` is already gitignored, and tests generate their own STL.

## Open Questions (answered)

Answered in Implementation Details: 1 a page, 2 keep 20%, 3 kept and marked, 4 replace and keep details, 5 one GLB and one JSON per tile, 6 one request per tile.

### As written before grooming

1. **Where Import Tiles lives** — the screen could be:
   - a mode of the map editor page;
   - its own page;
   - a modal in the workspace, which the "modals, not floating panels" rule would allow.
2. **Simplification target** — how many triangles to keep:
   - a fixed ratio (85% fewer, as in the HeavyWall test);
   - a maximum error, like the old plan's 0.01;
   - a slider in the review table with a live preview of the result.
3. **Unrecognised file names** — when the name does not parse (no set code, no known prefix), the row could:
   - stay in the table, marked, with blank fields;
   - be refused;
   - take its category from the footprint alone.
4. **Re-import** — when a tile with the same source name already exists, the import could:
   - replace its model and keep its name, colour and count;
   - add a second copy;
   - ask in the table.
5. **Tile file layout** — the shape of the info file and the folder name, for example `tiles/<id>.glb` beside `tiles/<id>.json`, or a single `tiles.json` index. The "flat file per domain" rule in `server.md` is written for `server/database/`; campaign folders store one file per item (docs, images).
6. **Upload size** — a batch of 90 GLBs at about 150 KB each is around 14 MB. They could be sent one request per tile or as one batch; the image route's limit is `MAX_UPLOAD_BYTES`.
