---
version: 1
id: 'prop-edit-properties'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-31T23:30:00Z'
modified: '2026-12-31T23:30:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'c6'
metadata:
  feature: 'battle-map-editor'
---

# Edit Properties for Props, and Workspace-Sized Modal Buttons

## Goal

A prop in the props list has an **Edit Properties** action. Its modal shows the model from the Orbit View's starting angle (fixed, no dragging), with a row of **Rotate XY** and **Rotate XZ** buttons, left aligned, each turning the model a further +90° in its plane, and the scale field to their right. The preview shows the rotation but not the scale. Like scale, the rotation belongs to the prop model, so every copy of it on every map turns; a map's own turn of a placed prop applies on top of it. Orbit View and Edit Properties switch between each other the way a tile's Orbit View and Define Edges do. Every modal of the Map Editor uses the workspace's action button size (Edit Image Details: `size="small"`).

## Tasks

### Phase 1 — Base rotation and the Edit Properties modal

- [x] Complete initial implementation
  - `server/resource/schemas/prop-info.schema.json`: new `baseRotation`, an array of three integers, each 0, 90, 180 or 270 (degrees about x, y and z, applied as a Three.js `Euler` in `XYZ` order), default `[0, 0, 0]`. `width` and `depth` now describe the footprint of the model as it stands after `baseRotation`, unscaled. `server/features/props/sanitizer.mjs` keeps it (the schema default fills it). Restart 3293 before any client sends it.
  - New `public/js/app-ui/map-editor/prop-orientation.mjs`: `turnBaseRotation(rotation, plane)` (plane `'xy'` turns +90° about z, `'xz'` +90° about y, applied after the current rotation, returned as `XYZ` degrees normalized to 0–270); `baseMatrix(rotation, box)` (the rotation followed by the translation that puts the turned model's bottom at 0 and its footprint centred on 0, in model units); `orientedSize(rotation, size)` (the turned model's size, each component positive); `orientGeometry(geometry, rotation)` (applies `baseMatrix` to a geometry in place).
  - `public/js/app-ui/map-editor/map-view.mjs` `propMeshes`: each instance's matrix is place × map turn × scale × `baseMatrix(prop.baseRotation, geometry.boundingBox)`; the map view and the export (`map-export.mjs`, which calls `propMeshes`) both turn the props.
  - `public/js/app-ui/map-editor/tile-thumbs.mjs`: `thumbKey` includes `baseRotation`, and `draw` orients the geometry first, so a prop's thumbnail shows it as it stands.
  - `public/js/app-ui/map-editor/tile-orbit-modal.mjs`: `createOrbitView(canvas, geometry, color, rotation)` draws the model turned by `rotation` and returns `orient(rotation)` to turn it again (the camera aims at the turned model's middle); `TileOrbitModal` passes `tile.baseRotation`, and its new `onProperties` prop adds an **Edit Properties** action (icon `edit`).
  - New `public/js/app-ui/map-editor/prop-properties-modal.mjs` `PropPropertiesModal({ prop, onClose, onSaved, onOrbit, loadGeometry, saveInfo })`: title `Edit Properties: <name>`; a fixed view (the orbit view without drag or wheel, 360px high); a row, left aligned, of **Rotate XY** and **Rotate XZ** (icon `refresh`, `size="small"`) and the **Scale (%)** field (1–1000); an `ErrorPanel`; the action row **Orbit View** (asks before dropping unsaved changes), **Save** and **Cancel**. Save stores `baseRotation`, `scale` and the turned footprint (`orientedSize` of the model's size, in squares, two decimals) through `savePropInfo`.
  - `public/js/app-ui/map-editor/tile-library.mjs`: for props the right-click menu reads **Orbit View | Edit Properties | --- | Delete**; the panel holds the prop being edited and switches it with the Orbit View.
  - `public/js/app-ui/map-editor/import-tiles-modal.mjs` `propRowFor`: a re-import keeps the stored `baseRotation` and works the footprint out for the turned model.
  - Map Editor modal action buttons take `size="small"`: `tile-orbit-modal.mjs`, `tile-edges-modal.mjs`, `import-tiles-modal.mjs` (its action row), and the new modal.
  - Tests: `prop-orientation.test.mjs` (two XY turns give `[0, 0, 180]`; XY then XZ differs from XZ then XY; four turns return to `[0, 0, 0]`; `orientedSize` swaps x and y after an XY turn; `baseMatrix` puts a turned box's bottom at 0 and centres it); `map-view` `propMeshes` (a prop with an XY turn has its instance box's bottom at `PROP_HEIGHT`); `server/features/props/router.test.mjs` (`baseRotation` round-trips; 45 is refused with 400); `tile-library.test.mjs` (the props menu lists Edit Properties, which opens the modal; Orbit View and Edit Properties switch both ways); `prop-properties-modal.test.mjs` (Rotate XY twice then Save sends `baseRotation: [0, 0, 180]`, the scale and the turned footprint; Orbit View with unsaved changes asks first); the import test (a re-import keeps `baseRotation`).
  - Docs: `docs/map-editor.md` (Edit Properties, base rotation, footprint) and `docs/server.md` if it lists prop info fields.

## Implementation Details

- **Planes.** The editor's model space is x across, y up, z front to back (`tile-model.mjs`). The XY plane is upright, so **Rotate XY** tips the model over (about z); the XZ plane is the floor, so **Rotate XZ** spins it as it stands (about y). Quarter turns about those two axes reach all 24 ways a model can stand, which is why the stored rotation is a composed orientation (`XYZ` Euler in 90° steps) rather than two counters: two counters applied in a fixed order reach only 16.
- **Why a matrix and not a re-baked model.** The map view caches each prop's geometry by id; turning it with the instance matrix means a saved rotation shows as soon as the props list reloads, with nothing to reload.
- **Footprint.** Placing, selecting and the list summary use `width` × `depth` (`propFootprint` in `map-model.mjs`). Storing the turned footprint keeps those three-free functions unchanged.
- Scale is not shown in the preview (Alex), only on the map.
