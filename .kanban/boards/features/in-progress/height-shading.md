---
version: 1
id: 'height-shading'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2027-01-01T18:40:00Z'
modified: '2027-01-01T18:40:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'i2'
metadata:
  feature: 'map-editor-fast-follow'
---

# Height Shading

## Goal

Top down, a surface is lighter the higher it is, so stairs and other stepped models no longer look flat: every upward face gets the same light, so each step renders the same colour today. A temporary key turns the shading on and off so Alex can compare; Alex decides afterwards whether it stays.

Alex's words:

> Okay, add height shading, as suggested, about 25% lighter at wall height, with a temporary keystroke toggle. I'll decide whether to keep it after seeing the differences.

The suggestion it refers to: a small change to the shared tile material that lightens each point by its height above the table, nothing at the table up to about 25% lighter at wall height, capped so it never washes out; top down only, and Export Image picks it up too since it draws with the same material.

## Tasks

### Phase 1 — Height shading with a temporary toggle

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/map-view.mjs`: `createTileMaterial(shade)` takes an optional shared uniform `shade = { value }` (the strength, 0 to `HEIGHT_SHADE`) and, when given, adds it to the material's shader (`onBeforeCompile`): the vertex shader passes the point's world height (through the instance and model matrices) and the fragment shader mixes the lit colour towards white by `shade × clamp(height / SHADE_TOP, 0, 1)` just before output, in display values (`pow(c, 1 / 2.2)` and back). `HEIGHT_SHADE = 0.25`; `SHADE_TOP` is wall height in squares, measured from the library's walls. Exported as `heightShadeAmount(height, strength)` too, the same formula in JavaScript, for tests.
  - `createMapView`: one `shade` uniform shared by the tile and prop materials; its value is `HEIGHT_SHADE` top down while height shading is on, and 0 tilted or off. New `setHeightShade(on)`; `setTilted` updates the value.
  - `public/js/app-ui/map-editor/map-export.mjs` `renderMapImage` takes `heightShade` (default false) and gives its tile and prop materials a shade uniform at `HEIGHT_SHADE` when it is on; `use-battle-maps.mjs` `exportImage` passes it through.
  - Temporary toggle: **H** on the map (`map-editing.mjs` `onKeyDown`, no Ctrl or Alt, in any layer and view) calls `onHeightShade(!heightShade)`; `EditableMap` takes `heightShade` and `onHeightShade` and calls `view.setHeightShade(heightShade)`. `map-editor-page.mjs` keeps `heightShade` in state (on by default, not saved) and passes it to `EditableMap` and to Export Image. The hint line says nothing: the key is a review aid, documented in `docs/map-editor.md`.
  - `fake-map-view.mjs` records `setHeightShade` calls.
  - Tests: `heightShadeAmount` (0 at the table, `HEIGHT_SHADE` at and above `SHADE_TOP`, half way at half height, 0 at strength 0); `map-editing.test.mjs` (H toggles through `onHeightShade`, and the view hears `setHeightShade` with the prop's value; Ctrl+H does nothing); `map-view`'s material: `createTileMaterial(shade)` sets `onBeforeCompile` that adds the uniform and edits both shaders (run it on a stand-in shader object with the real chunk markers).
  - Docs: `docs/map-editor.md` Lighting section (the shading, its strength and cap, top down only, the H toggle and that it is temporary, Export Image).
- [x] Remap: 20% lighter at the table, no change at wall height, darker above
  - Alex, 2027-01-01: "remap the shading so that at table height, it is 20% lighter, and it linearly decreases so at wall height, the change is 0. Continue to increase linearly past table height so sections nearer the top are actually darker. This matches the current design scheme of intentionally darkening the wall tiles so they stand out on the map, and stairs between levels should transition correctly in color between floor tiles (that has the light tint applied) and wall tiles (which don't)." ("past table height" read as past wall height: the same slope carries on, so higher surfaces are darker.)
  - `map-view.mjs`: `HEIGHT_SHADE = 0.2` is the lightening at the table; `heightShadeAmount(height, strength)` = `strength × (1 − height / SHADE_TOP)`, with height below the table taken as 0 and no cap above wall height, clamped to [−1, 1] so it can never pass black or white. Positive mixes towards white, negative towards black by the same fraction, both in display (sRGB) values. The shader uses the same formula.
  - Tests: `height-shade.test.mjs` — 0.2 at the table, 0.1 at half wall height, 0 at wall height, −0.1 at one and a half times wall height, 0.2 below the table, 0 at strength 0; the fragment shader mixes towards white for a positive amount and towards black for a negative one.
  - Docs: `docs/map-editor.md` Lighting section's height-shading paragraph.
  - Browser check with a test stairs tile running from the table past wall height: lighter low, unchanged at wall height, darker above, against H off; a wall top unchanged.

- [x] Bright palette colours: 10 points lighter instead of 20
  - Alex, 2027-01-01: "let's try this: because the bright tiles are now double dipping on lightness adjustments, let bright colors apply a 10% brightness increase instead of 20%."
  - The 20% is the colour palette's **Bright** option: `BRIGHT_LIGHTNESS = 20` points of HSL lightness in `public/js/app-ui/map-editor/color-palette.mjs` (`brighten`, `shownHex`). Set it to 10. Height shading is unchanged.
  - A Bright colour is stored already brightened in a tile's or prop's info (`colors[0]`, with `paletteColors[0] = { hex, bright: true }` beside it), so the constant alone would only change new picks. New `withPaletteColor(info)` in `color-palette.mjs`: when `paletteColors[0]` is bright and its hex valid, `colors[0]` becomes `shownHex(paletteColors[0], true)`; anything else is returned as it is. `tiles-api.mjs` applies it to every entry `listTiles` and `modelLibraryApi(...).list` return, and to the info `saveTileInfo` / `saveInfo` / `save` answer with, so the map, Export Image, thumbnails, the modals and the colour field all draw the 10% colour. The files are not rewritten: a tile's stored colour changes when it is next saved (Alex's files are not edited by hand or by a migration).
  - Tests: `color-palette.test.mjs` (`brighten` adds 10 points; `withPaletteColor` re-derives a bright colour, leaves a plain palette colour, a custom colour and a missing palette alone); `tiles-api` list re-derives bright colours.
  - Docs: `docs/map-editor.md` where Bright is described.
  - Browser check with a test tile saved with a Bright colour at the old 20%: it draws at 10% on the map.

- [x] Height shading on every tile but Floors; Bright back to 20 points
  - Alex, 2027-01-01: "we'll tie the height shader to specific tile types. All tiles with the exception of tiles in the Floors category gets the shader, and for now, return the brightness adjustment back to 20%."
  - `public/js/app-ui/map-editor/map-view.mjs`: new `isUnshadedTile(tile)`, true when the tile's `category` (trimmed, any case) is `Floors`. `tileMeshes` takes an optional `plainMaterial`; a kind whose tile is unshaded is drawn with it, every other kind (and a missing tile) with `material`. `createMapView` makes `plainTileMaterial = createTileMaterial()` (no shade) and passes it; it is disposed with the others.
  - `public/js/app-ui/map-editor/map-export.mjs` `renderMapImage`: with `heightShade` on, tiles get the shaded material and Floors the plain one; with it off, both are the plain one as before.
  - Props are not tiles, and the request does not name them, so they keep the shading as they have it now (to be confirmed with Alex).
  - `public/js/app-ui/map-editor/color-palette.mjs`: `BRIGHT_LIGHTNESS` back to 20. `withPaletteColor` stays, so a tile saved while it was 10 draws at 20 again.
  - The H toggle stays as it is.
  - Tests: `height-shade.test.mjs` (`isUnshadedTile`: Floors, " floors ", not Walls, Stairs, no category; `tileMeshes` draws a Floors kind with `plainMaterial` and a Walls kind with `material`, and falls back to `material` without `plainMaterial`); `color-palette.test.mjs` back to 20-point values; `tiles-api.test.mjs` re-derives a colour stored at 10 points to the 20-point one.
  - Docs: `docs/map-editor.md` height-shading and Bright paragraphs.
  - Browser check with test stairs tiles, one in Floors and one in Stairs, beside a real castle floor and heavy wall: with H on the Floors tiles match H off, the others are shaded; a Bright test tile draws 20 points lighter.

- [x] Shade in HSL lightness, keeping hue and saturation; props stay shaded
  - Alex, 2027-01-01: "Keep props shaded. Can you explain to me the difference between how lightness is applied to the texture colors, versus how lightness is applied to the height shader? The shader's lightness makes the "bright" section of the tile looks white and washed out, while the lightness adjustment to the tile coloring is the type of adjustment I wanted, changing the color without losing the saturation of the color." Then: "Switch shader to HSL".
  - What it did: the fragment shader mixed the lit colour (in sRGB) towards white by the amount (`mix( c, vec3( 1.0 ), amount )`), or towards black above wall height. A mix towards white shrinks the colour's chroma with its distance from white, so the lighter steps lose saturation and look chalky. Bright instead adds points of HSL lightness with hue and saturation kept.
  - `public/js/app-ui/map-editor/map-view.mjs`: the shader adds the amount to the colour's HSL lightness instead, clamped to [0, 1], keeping hue and saturation: with `L = (max + min) / 2`, the new colour is `L' + (c − L) × (1 − |2L' − 1|) / (1 − |2L − 1|)` (an HSL colour's channels are `L + C × (x − ½)` for hue fractions x, and C = S × (1 − |2L − 1|), so scaling `c − L` by that ratio keeps H and S). Still in display (sRGB) values; grey stays grey. The mapping is unchanged: `heightShadeAmount` (+0.2, so 20 points, at the table, 0 at wall height, negative above), Floors left out, props shaded, top down only, H toggle.
  - New `shadeLightness(rgb, amount)`, the same formula in JavaScript, for tests.
  - Tests: `height-shade.test.mjs` — `shadeLightness` at +0.2 gives what Bright gives (`brighten`, within rounding) for a grey and for saturated colours, keeps hue and saturation, −0.2 darkens by 20 points, clamps at white and black, leaves grey grey; the fragment shader carries the formula instead of the mix.
  - Docs: `docs/map-editor.md` height-shading paragraph.
  - Browser check with test stairs tiles in a saturated colour and in grey, one in Floors: the low steps lighter but as saturated as H off, higher steps darker, Floors unchanged.

- [x] Height shading in the Define Edges modal too
  - Alex, 2027-01-01: "Can the same HSL shader also be applied to the render in the Define Edges modal as well?"
  - It fits: `drawTileTopDown` in `public/js/app-ui/map-editor/tile-edges-modal.mjs` already draws the tile as the top-down map does (camera straight down, the tiles' light, the model scaled by `SQUARES_PER_INCH` with its base at y = 0), so the map's shaded material gives the same colours.
  - `drawTileTopDown(canvas, geometry, color, columns, rows, shaded = false)`: with `shaded` the mesh uses `createTileMaterial({ value: HEIGHT_SHADE })` (from `map-view.mjs`), else `createTileMaterial()`, its `color` set to the tile's colour.
  - `TileEdgesModal` takes `heightShade` (default true) and `onHeightShade`; it draws with `shaded = heightShade && !isUnshadedTile(tile)` (Floors stay plain) and redraws when `heightShade` changes. **H** while the modal is open (a `window` keydown listener, since focus stays on the page when the modal opens; no Ctrl or Alt, not typed in a text field) calls `onHeightShade(!heightShade)`, the same toggle as the map's. The map canvas's own H (`map-editing.mjs`) does nothing while a modal is open (`[aria-modal="true"]`), so a focused canvas under the modal cannot turn it over a second time.
  - `public/js/app-ui/map-editor/tile-library.mjs` `TileLibraryPanel` takes `heightShade` and `onHeightShade` and hands them to `TileEdgesModal`; `map-editor-page.mjs` passes its `heightShade` state and `setHeightShade` to the Tiles panel.
  - Exact display values: the shader converted to display values with `pow(c, 1 / 2.2)` and back with `pow(c, 2.2)`, an approximation of the sRGB curve the renderer itself uses, which moved the saturation a point or two on the map. It now uses Three's own `sRGBTransferOETF` / `sRGBTransferEOTF` (in every fragment shader's prefix), clamped to 0..1, so the HSL shift is made on the colour as it shows. `height-shade.test.mjs`'s fragment check follows.
  - Browser check note: in headless Chromium (software WebGL) the modal's grid-line SVG over the canvas changes how the canvas composites, so screenshots of the modal read lighter and greyer than its canvas draws (the unshaded green too, before this change); with the SVG hidden the shaded steps hold their saturation exactly. Not seen on the map, which has no SVG over its canvas.
  - Tests: `tile-edges-modal.test.mjs` — the stand-in `drawTile` hears `shaded` true for a Walls tile, false for a Floors tile and false with `heightShade` off; H calls `onHeightShade(false)`, Ctrl+H does not.
  - Docs: `docs/map-editor.md` height-shading paragraph and the Define Edges section.
  - Browser check: a test stairs tile in a colour in Define Edges with H on and off (lighter low, darker high, saturation kept), a Floors test tile unchanged; H on the map and in the modal share one setting.

- [x] Make height shading permanent; Floors always drawn bright, no Bright option
  - Alex, 2027-01-01: "Make the shader change official: remove the toggle, and keep the shaders. The palette no longer offer bright colors; instead, all floor tiles are automatically treated as having bright applied (that is, even though the color selected on the palette is not bright, all renderings of the tile is). This rule is already applied broadly to the existing dataset, so there shouldn't be any visual change even after the attribute is removed." On the one Floors tile stored without Bright (Cavern Tiles R E): "yes, there may be some tests/mistakes made in the test tile data, so treat the data as incorrect and let the coloring logic do its work."
  - No toggle: the H key goes from the map (`map-editing.mjs`) and Define Edges (`tile-edges-modal.mjs`); `heightShade` / `onHeightShade` / `setHeightShade` go from `map-editing.mjs`, `map-editor-page.mjs`, `tile-library.mjs`, `tile-edges-modal.mjs`, `map-view.mjs` (`setHeightShade`) and `fake-map-view.mjs`; `renderMapImage` in `map-export.mjs` always shades. Shading stays top down only, every tile but Floors, props too.
  - No Bright: `ColorPalette` in `color-palette.mjs` loses its Bright checkbox; a pick sets the palette colour itself and records `paletteColors: [{ hex, bright: false }]`. `paletteMatch`, `shownHex` and `withPaletteColor` go.
  - Stored colours are read as their base: the library calls (`tiles-api.mjs`, tiles and props) give `colors[0]` as the palette colour when `paletteColors[0]` is a valid hex (so a colour stored brightened comes back plain) and drop any saved Bright flag (`withBaseColor`). Files are not rewritten; a tile or prop takes the base colour when it is next saved.
  - Floors are drawn bright: `drawnColor(tile)` in `color-palette.mjs` is `brighten(colors[0])` for a Floors tile (`isFloorsTile`, any case; `isUnshadedTile` in `map-view.mjs` uses it) and `colors[0]` for any other tile. Used by the map (`tileMeshes` in `map-view.mjs`, so Export Image too), tile thumbnails, Orbit View and Define Edges (from `tile-library.mjs`), and the Import / Manage Tiles preview (`import-tiles-modal.mjs`, tiles only). Props are never brightened. Cavern Tiles R E (stored without Bright) now draws lighter, as Alex accepted.
  - Tests: `color-palette.test.mjs` (no Bright box; a pick gives the plain colour; `withBaseColor`, `drawnColor`), `tiles-api.test.mjs`, `map-editing.test.mjs`, `tile-edges-modal.test.mjs`, `height-shade.test.mjs`, `map-editor-page.test.mjs`, `import-tiles-modal.test.mjs` as they change.
  - Docs: `docs/map-editor.md` colour field, stored colour, height shading and Define Edges paragraphs.
  - Browser check result (3293, own test tiles, deleted after): two Floors stairs, one stored plain and one stored brightened with Bright, drew the same `#7bb667` on the map, in Define Edges, in Export Image and in their thumbnails; two Stairs tiles, one with a stale Bright flag and one custom, drew identically and height shaded; H changed nothing; the palette opened with no checkbox and the Manage field showed the base `#4a7a3a`.
  - Browser check with test tiles: a Floors tile picked without Bright draws bright; a Floors tile stored brightened with Bright draws the same as before (not twice); a non-Floors tile with a stale Bright flag draws its plain colour; the palette has no Bright box; H does nothing; shading shows on the map, in Define Edges and in Export Image.

## Implementation Details

- **Why the stairs look flat:** the top-down camera looks straight down and the light is a fixed sun from the north-west, 45° up, plus a hemisphere fill. Lambert light on a face depends only on its normal, so every upward face gets the same light whatever its height, and there are no cast shadows.
- **Towards white, not a multiplier, in display colour:** mixing towards white lightens dark and light colours alike and never clips past white, so a light grey wall top does not wash out. The shader's colour is linear, where a 25% mix showed as about 35% on screen (a grey step top went from 125 to 170 in the browser check); so the mix is done on the colour converted to display (sRGB) values and back, and 25% is what shows.
- **Height from the table (y = 0)**, in squares. First version: floor tops barely lightened, wall tops by the full amount, taller capped. After the remap: floors (tops about a third of an inch up) about 17% lighter, wall tops unchanged, taller darker, so stairs between a floor and a wall level blend from the floors' tint to the walls' own (darker) colour.
- **Top down only:** the 45° view already shows height by its side shading, where a height tint would look wrong. Ghost tiles and the Orbit View, thumbnail and import pictures are unchanged (Define Edges is shaded since 2027-01-01).
- **Temporary toggle (removed 2027-01-01):** a fixed H key, not a configurable shortcut, so removing it touched no config. Shading is now always on.
