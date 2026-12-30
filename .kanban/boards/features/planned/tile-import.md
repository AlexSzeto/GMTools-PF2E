---
version: 1
id: 'tile-import'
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
order: 'a1'
metadata:
  feature: 'battle-map-editor'
---

# Import Tiles

## Goal

The GM drops a batch of OpenLOCK STL files on an Import Tiles screen. The browser simplifies each model and fills in what it can from the file. The GM corrects the guesses in a review table, and the tiles are saved to the campaign as small model files.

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

## Open Questions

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
