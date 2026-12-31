---
version: 1
id: 'battle-map-export'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-30T05:10:00Z'
modified: '2026-12-30T07:44:04.068Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVV'
metadata:
  feature: 'battle-map-editor'
---

# Battle Map Export

## Goal

The GM sends the finished map to the campaign's images as a picture, where it is a map image like any other and can be shown on the player display. This is the editor's one link to the rest of the app.

## Tasks

### Phase 1 — Replacing an exported image, and the map's link to it

- [x] Complete initial implementation
  - `server/features/images/service.mjs`: `replaceFile(imagePath, data)`: the image must exist (404 otherwise) and `data` be a non-empty buffer (400); the old file moves to the campaign's `deleted/images/` (`moveToDeleted`, as `deleteImage` does) and the new bytes are written under the same name; its data.json entry (label, subtype, tags) is kept. Returns the library entry.
  - `server/features/images/router.mjs`: `PUT /api/campaign/images/file?path=…` with the image as a raw `image/*` body (same 25 MB limit as uploads), calling `replaceFile`.
  - `server/resource/schemas/battle-map.schema.json` and `server/features/battle-maps/sanitizer.mjs`: an optional `image`, the path under `images/` of the picture this map was last exported to (string, at most 300 characters, no `..`).
  - `docs/server.md`: the replace route in the routes table.
  - Tests assert (`server/features/images/router.test.mjs`): a replace writes the new bytes, keeps the label and tags, and moves the old file to `deleted/images/`; a replace of a missing image is a 404 and an empty body a 400. (`server/features/battle-maps/router.test.mjs`): a map saved with `image` loads back with it, and one with `../x.jpg` is a 400.

### Phase 2 — Export Image

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/map-view.mjs`: the tile instancing and lights move into exported helpers, `addMapLights(scene)` and `tileMeshes(map, tiles, geometries, material, { selection, selectedColor, missingGeometry })`, used by the view and the export.
  - `public/js/app-ui/map-editor/map-export.mjs`:
    - `exportSize(bounds, { pxPerSquare = 30, maxSide })`: the picture's pixel size for a map's bounds (`mapBounds`), at 30 pixels per half-inch square (60 per inch), scaled down evenly when the long side would pass `maxSide`.
    - `renderMapImage(map, tiles, { loadGeometry })`: draws the map top down on an offscreen WebGL canvas, framed to its tiles, black around them, with no grid, ghost or selection; waits for every tile model first; `maxSide` is the smaller of 8192 and what the GPU can draw. Returns a JPEG `Blob` (quality 0.9).
    - `exportMapImage({ map, tiles, api })`: when `map.image` is still in the image library, asks first (`showDialog`: "Replace the picture exported from <name>?", Replace / Cancel) and replaces it; otherwise uploads `battlemap-<map id>.jpg` (the server picks a free name, so an existing picture is never overwritten) with the map's name as label and subtype `map`. Returns the image path, or `null` when cancelled.
  - `public/js/app-ui/map-editor/maps-api.mjs`: `listImages`, `uploadImage(name, blob, details)`, `replaceImage(path, blob)`.
  - `public/js/app-ui/map-editor/use-battle-maps.mjs`: `exportImage(tiles)`: flushes a pending save, exports, then stores the path as the open map's `image` and saves. The status shows "exporting…" (once any question is answered) then "exported"; a failure shows in the `ErrorPanel`. `edit(next)` keeps the current `image`, so an undo never drops the link.
  - `public/js/app-ui/map-editor/map-editor-page.mjs`: **Export Image** (icon `image`) in the Maps menu, listed only while a map is open (the panel menu has no disabled items). `saveNow` returns whether it saved, so a failed save after an export keeps its error.
  - `docs/map-editor.md`: an "Export" section.
  - Tests assert: `exportSize` gives 30px per square and shrinks a map past `maxSide` to it, keeping the proportions; a first export uploads `battlemap-<id>.jpg` with the label and subtype `map` and records the path on the map; a second export, with that image still listed, asks and replaces it; Cancel changes nothing; an image gone from the library is uploaded again.
- [x] Exporting never loses the GPU, and the map view recovers when it does
  - Cause (Alex, ChromeOS on a weak GPU): `renderMapImage` drew the whole picture on one antialiased WebGL canvas up to 8192px a side (a label far from the tiles widens the picture to the cap). That buffer was more than the GPU could hold, the GPU process reset, every WebGL context on the page was lost, Chrome blocked new ones ("Web page caused context loss and was blocked"), and `MapCanvas` stayed on its "needs WebGL" error for good.
  - `public/js/app-ui/map-editor/map-export.mjs`: `renderMapImage` draws the picture in pieces of at most `EXPORT_CHUNK` (1024) pixels a side with one small renderer, copying each onto the 2D picture over the parchment (`camera.setViewOffset`), so the GPU never holds more than one piece. `exportSize` takes `maxPixels` (`MAX_EXPORT_PIXELS`, 4096 × 4096) and shrinks a picture past it evenly. When the context is lost while drawing it throws "The graphics card stopped while drawing the picture…" instead of returning a black picture.
  - `public/js/app-ui/map-editor/map-canvas.mjs`: on `webglcontextlost` the map area shows an `ErrorPanel` saying the map stopped drawing; on `webglcontextrestored` it makes a new view. When the view cannot start, the error has a **Try Again** button that makes a fresh canvas and view (reload the page if the browser keeps refusing).
  - `public/js/app-ui/map-editor/tile-thumbs.mjs`: the shared thumbnail renderer is made again when its context was lost.
  - Tests assert: `exportSize` keeps a picture within `maxPixels`; `exportChunks` covers a picture exactly in pieces no bigger than the chunk; a lost context in `MapCanvas` shows the error and a restore makes a new view; Try Again after a failed start makes the view again.

## Implementation Details

- **Why the map remembers its picture.** The campaign already holds hand-made map pictures named `battlemap-<name>.jpg`. Re-exporting by name could overwrite one of them, so a map only ever replaces the file its own export made, and a first export always takes a free name.
- **Replacing keeps the old file** in `deleted/images/`, like every delete in the app.
- **The picture.** Top down only: the 45° view is for the GM, and the player display shows a map picture to scale. No grid lines: the tiles' own stonework shows the squares, as on the table. Black around the tiles, which a JPEG needs some colour for and which reads as darkness on the player display. 60 pixels per inch keeps a 24 × 18 inch table at 1440 × 1080.
- **Pack and print lists.** The Maps column's Placed Tiles list already is both: what a map uses (the pack list) and how many are short (the print list). The export adds nothing to it.

## Notes

- Decided with Alex: the editor is not a virtual tabletop, and the player display gets an exported picture, not a live map. Live sessions run on a low-powered Chromebook, which then only shows an image.

## Research

Researched 2026-12-29 at `9993e26`.

- **Images library.**
  - Uploads go to `POST /api/campaign/images?name=…` with the image as a raw `image/*` body and optional details, and the response is 201 (`server/features/images/router.mjs`, `service.upload`).
  - An image whose file name starts with `battlemap-` is inferred as the **map** subtype (`public/js/shared/image-subtypes.mjs`, `docs/images.md`).
  - Map images can already be dragged to the player display and shown as its background or on either side (`docs/player-display.md`).
- **The old export:** the map was rendered to a JPEG at half scale with no cursor or selection and uploaded as a campaign image tagged `battlemap`. Its name came from the map name field, and nothing reported success.
- **Rendering:** the old 3D plan rendered the export with a separate orthographic camera sized to the map's bounds, with no cursor or selection overlays.
- **The player display** fits the background to the screen, and the Visuals panel previews it at the players' screen's proportions (`player-screen.mjs`, `PARCHMENT_PREVIEW_SIZE`).

## Decisions

Groomed 2026-12-30 by the agent under Alex's go-ahead to continue the feature without stopping: 60 pixels per inch, scaled down to what the GPU can draw; JPEG; top down only; no grid, black around the tiles; a re-export replaces the map's own picture after asking (the old file kept in `deleted/images/`); the Placed Tiles list stands as the pack and print lists.
