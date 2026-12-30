# Map Editor

A full page, `/map-editor`, for planning battle maps built from 3D-printed OpenLOCK terrain. It is not linked from the workspace yet: it is reached by its address until the editor is usable (`.claude/rules/client.md`, Navigation Registration).

## Tiles

A campaign's tiles live in its own `tiles/` folder, so copying a campaign copies its tiles. Each tile is two files:

- `tiles/<id>.glb`: the simplified model, Y up, in inches (one OpenLOCK grid square is one unit), centred on its footprint with its base at y = 0. It has positions and an index only; the editor draws tiles flat-shaded in their colour.
- `tiles/<id>.json`: its info, `{ version, name, sourceName, code, set, shape, category, width, depth, colors, owned, triangles, sourceTriangles }` (`server/resource/schemas/tile-info.schema.json`). `width` and `depth` are the footprint in grid squares. `colors` holds one colour so far; it is a list so a second print colour can be added later.

The id is the source file name's stem as a slug (`A-TRP-HeavyWall-v3.5.stl` → `a-trp-heavywall-v3-5`), so importing the same file again replaces the tile.

Routes (`server/features/tiles/`):

| Route                               | Does                                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------------------- |
| `GET /api/campaign/tiles`           | Every tile with both files, by name                                                   |
| `PUT /api/campaign/tiles/:id/model` | Stores the GLB sent as the raw body (up to 8 MB); not listed until its info is stored |
| `PUT /api/campaign/tiles/:id`       | Stores the info (400 when invalid, 409 before the model)                              |
| `DELETE /api/campaign/tiles/:id`    | Moves both files to the campaign's `deleted/tiles/`                                   |
| `GET /campaign-tiles/:id.glb`       | Sends the model                                                                       |

## Import Tiles

The **Import Tiles** button opens a modal (`app-ui/map-editor/import-tiles-modal.mjs`):

- **Files.** Drop STL files on it or use **Choose Files**. Other files (preview pictures) are skipped and counted.
- **Reading.** Each STL is read in the browser (`tile-model.mjs`): turned Y up in inches, simplified with meshoptimizer to 20% of its triangles (with an error limit of 1% of its size and its outline kept), and exported as a GLB. The footprint is its size rounded to whole inches, at least 1.
- **Guesses from the file name** (`tile-names.mjs`): `<code>-<set>-<Shape>-v<version>`, such as piece code A, set TRP, shape Heavy Wall. The name starts as the shape and code ("Heavy Wall A"), and the category comes from the shape's words: Doors (door, gate, arch, window), Stairs, Corners (corner, Cnr), Columns, Walls (wall, bar), Floors (floor, tile, cavern, water, mine, quarry) or Other. A name that does not fit the pattern says "check name".
- **Review table.** One row per tile: name, category, set, footprint, colour and owned count can all be changed. Tick rows to set category, colour or owned count for all of them at once. A click on a row shows its simplified model in the preview. A tile already in the campaign says "replaces" and keeps its stored name, set, category, colour and owned count.
- **Save Tiles** stores each tile (model, then info). A tile that fails stays in the table with the reason.
