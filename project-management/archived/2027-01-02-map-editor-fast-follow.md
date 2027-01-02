# Map Editor Fast Follow

Completed 2027-01-02 · branch `map-editor-fast-follow`

## Goal

The first round of improvements after the Battle Map Editor merged, shipped on one branch, one PR (#26) and one review server (3293). Tiles and the map now show which way they face. Height reads top down. Selected tiles carry what sits on them and turn as one piece. Two keys build a map's structure: one refits a room with fewer, larger tiles, and one walls a floor. Tiles can be drawn in a second colour, as water or as painted squares for multi-filament prints. Settings now refuses a keyboard shortcut that clashes on the page it would run on.

## What shipped

- **Story**: Height Shading. Top down, every tile but Floors is shaded by height in HSL lightness: 20 points lighter at the table, unchanged at wall height, darker above. This applies on the map, in Export Image and in Define Edges. Floors tiles always draw bright, and the palette's Bright option was removed.
- **Story**: Orientation Arrow and North Compass. Orbit View and Define Edges draw a line arrow out of the model's +x side. A north compass in the map's bottom-left corner turns with Shift+R.
- **Story**: Panel Actions Deselect. Picking a tile or prop from the library list, or Alt+Clicking one on the map, clears the map's selection.
- **Story**: Tiles Carry Props and Labels. Dragging or deleting selected tiles moves or deletes the props and labels whose point lies on them, shown or hidden, as one undo step.
- **Story**: Manage One Library Item. Manage Tile and Manage Prop in a list item's right-click menu open the Manage modal with only that item.
- **Story**: Shortcut Clash Per Page. Each page's hard-coded Ctrl/Alt keys are listed in shared code. The server refuses a menu shortcut that clashes with one of them, or with another entry on the same page. Two pages' entries may share keys.
- **Story**: Tile Optimization. Ctrl+Shift+O refills the area the selected tiles cover with the selected tile types, using the old editor's corner-fill rule, largest first. If any square can't be filled, nothing changes.
- **Story**: Automatic Walling. Ctrl+Shift+E walls the selected floor with the selected I and L walls, read from their Define Edges shapes. It handles convex and concave corners, offset (2-deep) walls and one-square gaps between rooms. It makes a best effort and reports the squares it left unfilled.
- **Story**: Selection Rotation. With several tiles selected, R turns the selection as one piece round its centre. The tiles stay on the grid, and four turns bring them back exactly.
- **Story**: Water Tiles. Orbit View / Define Water sets a half see-through water plane at a chosen height, in the tile's extra colour. The Import / Manage table gained Tile Color and Extra Color columns.
- **Story**: Painted Squares (Multicolor Tiles). In Define Edges / Multicolor, dragging over the tile paints squares in the extra colour, through the model's full height. There are also a Painted Color field and a Remove Multicolor button. A tile can have water or painted squares, never both.

## Notable decisions

### Drawing

- **Height shading is done in HSL lightness, in sRGB display values.** The first version mixed towards white, which drains saturation ("washed out"), so it was switched to adding lightness with hue and saturation kept, the same adjustment Bright made. Conversions use Three's own `sRGBTransferOETF` / `EOTF`, not a 2.2 power curve. The mapping (+0.2 at the table, 0 at wall height, negative above) makes stairs blend from the floors' tint into the walls' deliberately darker colour. It is top down only, because the 45° view already shows height through side shading.
- **Floors are always drawn bright, and Bright is gone as a palette option.** `drawnColor(tile)` brightens a Floors tile's colour everywhere it is drawn. Stored colours are read as their palette base (`withBaseColor`), so a colour saved brightened is not brightened twice. Alex's files are not rewritten; each one takes the base colour the next time it is saved.
- **Painted squares are drawn per pixel in the shader, not by cutting models.** Simplified floors are a few large triangles spanning many squares, so per-triangle or per-vertex colour would mean cutting geometry at grid lines on every load and every paint change. `addPaint` (`tile-paint.mjs`) chains onto the height-shade `onBeforeCompile` and reads a one-byte-per-square mask. Each point is nudged `PAINT_NUDGE` into the solid, so a face on a grid line takes its own square's colour. The painted colour follows the tile colour's rules: brightened on Floors, height shaded elsewhere.
- **Each tile kind owns its extra material.** A painted kind or a water plane gets its own material (`userData.ownMaterial`), which the map view and the export dispose of. A painted kind's selected copies go in a second mesh, so the painted colour is tinted towards the selection too. Ghost tiles draw neither paint nor their own water material.
- **Water and paint are lined up by the model's bounding box,** the same way as edges. The water plane is clipped to that box, because a full-footprint plane showed as lines along the model's sides. Water is 50% opacity, lit, and writes no depth.
- **Orbit View's arrow is a camera-facing ribbon in the scene,** because WebGL lines are always 1px wide and an overlay would draw on top of the model. It is depth-tested, so it hides behind the model until the view orbits round.

### Editing

- **Carrying uses half-open footprints.** A point on a tile's left or top edge is on that tile; one on its right or bottom edge belongs to the next. Only tiles carry; the Props layer moves props alone. Selection rotation does not carry props or labels.
- **Selection rotation keeps an anchor:** the selection as it was before its first turn, plus a turn count. Each R turns from that start, so rounding to the grid (when width plus depth is odd) never builds up. The anchor resets whenever the selection or its tiles change.
- **Tile optimization cancels rather than leaving holes.** The old editor left unfillable gaps empty, but here that would delete floor. The corner rule is applied to the area itself. Two earlier attempts were dropped: bounding-box passes cut L-shaped rooms into strips, and splitting into rectangles first cut a room with a doorway into slices.
- **Walling reads a wall's face from where its edge line sits.** The floor is on the side away from an off-centre line (`LINE_AWAY_FROM_FLOOR` in `tile-walling.mjs`, a one-line flip if that proves wrong). The evidence is the 3293 Quarry Walls' shapes. Walls with no edges don't count as walls. I and L are the Tiles list's own `edgeShape`. One thickness is used for the whole floor, and the thickest one with the fewest unfilled squares wins. A concave corner takes an L (the IOS piece in King's Palace), cut out of the horizontal band. Walling uses Ctrl+Shift+E, because Chrome keeps Ctrl+Shift+W for closing the window.
- **Panel deselect only counts a pick from the list.** The first version captured every pointer press and input event in the panel, which broke typing in the Filter field.
- **Hard-coded keys live in `public/js/shared/shortcut-pages.mjs`**, so the server checks against the same list. It includes the browser's text-editing keys (Ctrl+A/C/V/X/Z/Y), because a menu shortcut fires wherever focus is.

### Data

- Tile info gained two optional fields: `water: { enabled, height }` (height in model inches) and `painted: [[x, y], …]` (squares of the unturned tile, sorted and unique, kept inside the footprint). `colors[1]` is the extra colour they share. The server refuses a tile with both water on and painted squares. A re-import keeps `water`, and keeps `painted` only when the footprint is unchanged.
- There are no migrations and no config changes. The 3293 review maps, tiles and props are reimported into the live 3290 campaign by hand (Alex, 2027-01-01). Nothing was copied across.

## Deferred / descoped

- Tile counts are ignored by optimization and walling, as Alex asked ("should continue to do so for now").
- A concave corner whose two edge lines end half a square apart is accepted as it is. The walls themselves meet.
- The painted-squares grid follows the model's bounding box, so a model that sticks out on one side shifts its squares by half of that. A surface overhanging two squares is coloured half and half.
