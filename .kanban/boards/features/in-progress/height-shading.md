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

## Implementation Details

- **Why the stairs look flat:** the top-down camera looks straight down and the light is a fixed sun from the north-west, 45° up, plus a hemisphere fill. Lambert light on a face depends only on its normal, so every upward face gets the same light whatever its height, and there are no cast shadows.
- **Towards white, not a multiplier, in display colour:** mixing towards white lightens dark and light colours alike and never clips past white, so a light grey wall top does not wash out. The shader's colour is linear, where a 25% mix showed as about 35% on screen (a grey step top went from 125 to 170 in the browser check); so the mix is done on the colour converted to display (sRGB) values and back, and 25% is what shows.
- **Height from the table (y = 0)**, in squares; floor tiles' tops are barely lightened, wall tops by the full amount, and anything taller is capped.
- **Top down only:** the 45° view already shows height by its side shading, where a height tint would look wrong. Ghost tiles and the Define Edges, Orbit View, thumbnail and import pictures are unchanged.
- **Temporary toggle:** a fixed H key, not a configurable shortcut, so removing it (or the whole shading) later touches no config. It is not saved; every visit starts with shading on.
