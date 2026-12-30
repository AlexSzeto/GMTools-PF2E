---
version: 1
id: 'tile-lighting'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-30T08:50:00Z'
modified: '2026-12-30T08:50:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a8'
metadata:
  feature: 'battle-map-editor'
---

# Tile Lighting

## Goal

Tiles are easy to make out wherever they are drawn: one real light gives walls, raised edges and floor relief clear light and shade, while a tile's top face keeps its library colour.

## Tasks

### Phase 1 — One light for every tile drawing

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/tile-lighting.mjs` (new): `addTileLights(scene)` adds a white `DirectionalLight` from the north-west, 45° above the table (`SUN_DIRECTION`), and a `HemisphereLight` fill (white above, `#777777` below, `FILL_INTENSITY` 1). `SUN_INTENSITY` is `(π − FILL_INTENSITY) / cos 45°`, so a face looking straight up comes out in its own colour. `faceBrightness(normal)` gives the share of its colour a face shows.
  - `public/js/app-ui/map-editor/map-view.mjs`: the top-down and 45° views use `addTileLights`; `addMapLights` (ambient 1.3 and a sun from the south-west) is removed.
  - `public/js/app-ui/map-editor/map-export.mjs`: Export Image uses `addTileLights` in place of `addMapLights`.
  - `public/js/app-ui/map-editor/tile-preview.mjs`: `renderTile` (library thumbnails in `tile-thumbs.mjs` and the import preview `TilePreview`) uses `addTileLights` in place of its own ambient 1.2 and sun, and looks from the south-west like the 45° view, so the lit west faces and shaded south faces both show.
  - `public/js/app-ui/map-editor/tile-lighting.test.mjs` asserts: the sun is north-west at 45°; a face looking up has brightness 1; north and west faces are lit alike, south and east alike, lit more than 2.5 times shaded, shaded above 0.1 and lit below 1; `addTileLights` adds the fill and a sun shining from `SUN_DIRECTION`.
  - `docs/map-editor.md`: a "Lighting" section.

## Implementation Details

- **Why the top face keeps its colour.** Three.js (r188) draws a matt `MeshStandardMaterial` at `colour × irradiance / π`. Straight up, the hemisphere gives `FILL_INTENSITY` and the sun `SUN_INTENSITY × cos 45°`; making them add to π gives exactly the library colour. Side faces then come out at about 0.67 (towards the sun) and 0.19 (away), in linear light.
- **What changed from before.** The old light was mostly an even ambient (1.3) with a high sun, so after sRGB conversion lit and shaded faces looked nearly alike. Measured on a test map on 3293, top-down: the floor's average colour stayed at its library colour (108, 44, 44 against #6f1f1f; before 104, 42, 42), and the spread of brightness doubled on floors (3.3 → 6.5) and more than tripled on wall tops (5.5 → 19.5).
- **No shadows.** Cast shadows would need a shadow map per view and per thumbnail; the light and shade on each face already gives the contrast asked for.

## Notes

- From Alex (2026-12-30): "The tiles are a difficult to make out currently from the top down view. the old editor pre-renders all of the tiles with a single direction light … from the side, but with a proper 3D render, we can now use real lighting for the tiles. I think it'd make the previews stand out more as well, so the pre-renders can also use some lighting. I'll leave it to you to decide the source direction and color, but all we want is an improvement in contrast, not to have the color tint of the tiles completely altered."
