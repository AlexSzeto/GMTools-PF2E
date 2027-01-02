# Battle Map Editor

Completed 2026-12-31 · branch `battle-map-editor`

> Context (2027-01-02): the palette's Bright toggle described here was removed by `map-editor-fast-follow`; Floors tiles are now always drawn bright. See [README.md](README.md).

## Goal

The GM plans battle maps for the table's 3D-printed OpenLOCK terrain in the browser, on a new full page, `/map-editor` (top menu **Assets → Map Editor**). Tiles and props are imported from their STL files into the campaign, laid out on a top-down grid with labels, checked in a 45° view that turns in quarter turns, and the finished map goes to the campaign's images as a picture for the player display. It is a planning tool, not a virtual tabletop: no tokens, fog or live map. The branch also carries workspace polish found while building it: document navigation, search clear buttons, panel header buttons, library delete menus, and a gap before every scrolling list's scroll bar.

## What shipped

### The editor

- **Story** — Import Tiles: STL files dropped on Import Tiles were simplified in the browser (meshoptimizer, about 20% of the triangles), named and categorized from the OpenLOCK file name, reviewed in a table and saved to the campaign as GLB models plus JSON info.
- **Story** — Tile Library: the campaign's tiles showed as a filtered grid of live 3D thumbnails with name, footprint and owned count; Manage Tiles edited, recoloured, recounted and deleted many at once.
- **Story** — Top-Down Map Editor: tiles were placed, moved, turned, deleted and filled into a box on a half-inch grid, with undo and redo, drawn live in Three.js; maps saved after every edit and listed what they use against what is owned.
- **Story** — 45° Map Preview: a perspective view from the south-west, down 45°, that pans and zooms but is view only.
- **Story** — Battle Map Export: Export Image sent the map, top down, to the campaign's images as a picture, replacing only the file its own earlier export made.
- **Story** — Map Save Safety: maps gained everything documents have: queued atomic writes, version checks with a conflict modal, the autosave icons, a pending save on leaving, and a history of the newest 10 versions with restore.
- **Story** — Tile Lighting: one sun from the north-west plus a hemisphere fill, balanced so a tile's top face keeps its library colour while walls and relief get clear light and shade.
- **Story** — Map Editor Previews, Status Bar and Export Framing: selection, drawing and fill ghosts before an action, Alt+Click to pick the drawing tile off the map, save status and messages in the status bar, parchment exports, and a tile Orbit View.
- **Story** — Map Editor Sidebar, Placed Tiles Panel and Export Names: the maps list became a left sidebar with a filter, the library moved to the right, Placed Tiles became a floating panel, and exports were named "<map> Map" (top down) and "<map> View" (45° screenshots).
- **Story** — Tile Edge Definitions: Define Edges marked a tile's wall edges (and entrances) on a grid around it; the map can draw them as primary-coloured lines, turned with each tile, in the view and the export.
- **Story** — Tile Delete, R on the Cursor Tile, Drag to Place: Delete in the Tiles list's menu, R with nothing selected turning only the drawing tile, and dragging a tile from the list to drop one copy.
- **Story** — Map Layers and Labels: a Layers menu (Tiles, Props, Labels) chose what the pointer edits; the Labels layer put grid-snapped text labels on the map, edited in place, listed in the column, shown above everything at 45° and in exports.
- **Story** — Map Props: a per-campaign props library imported like tiles (free-text category and set, a scale), placed, selected, moved, turned in 45° steps and deleted on the map, centred on grid crossings and floating one square up.
- **Story** — Filament Color Palette: tile and prop colours were chosen from a searchable Inland PLA+ palette (with a Bright toggle), or any colour through Custom Color....
- **Story** — Map Visibility: one Visibility pop-up showed or hid edges, props and labels in both views and exports, and hidden content could not be edited; Export Image moved to the top bar beside a renamed Tiles Inventory.
- **Story** — Shortcuts and System in the Map Editor: the workspace's Shortcuts button and System menu (Settings, Statistics) on the map editor's top bar; Keyboard Shortcuts split into Shared, Workspace and Map Editor sections, with Ctrl+Shift+1/2/3 for the three layers.
- **Story** — Edit Properties for Props, and Workspace-Sized Modal Buttons: a prop's base rotation (Rotate XY / Rotate XZ, 24 orientations) and scale, applied to every copy; the map editor's modal buttons matched the workspace's.
- **Story** — Shift+Click Selection, Outlined List Selection and the Parchment Timeline: Shift+Click added or removed a tile or prop from the selection; the picked list item became an outlined rectangle; Parchment's audio timeline turned light brown.
- **Story** — Drop STL Files on the Library, and a Delete Button on Each Table Row: dropping STL files on the Tiles or Props panel opened Import with them; each Import and Manage row got its own delete (confirmed for stored rows, immediate for unsaved ones).
- **Story** — Prop Names in Visibility, and Backgroundless Row Delete Buttons: a Prop Names toggle drew each prop's name on the map and in exports (only while Props show), outside the Labels list.
- **Story** — Shift+R Turns the Map in Both Views, and the Light Stays With the View: Shift+R turned the map 90° top down as well as at 45°; the sun turned with the view, ending the overexposed north-west angle; labels followed a turn at once.
- **Polish** — Campaign Data Format Name: the campaign folder format was renamed "pf2e-gmtools-data" in docs and code.
- **Polish** — Tile Info in the Status Bar, Hints on a Solid Background: the drawing tile and the selection reported in the status bar; hints kept to instructions on a solid background; nothing placed while a selection is active.
- **Polish** — Tiles Dialog List Scrolls Inside Itself: the Import / Manage table scrolled in its own box so the filter, preview and buttons stay in view.
- **Polish** — Labels Stand One Tile Unit Up in the 45° View: labels centred one square above their ground point at 45°.
- **Ticket** — R Key After a List Pick: R turned the drawing tile or prop right after a list pick, without a click on the map first, while fields kept their typed R.

### Workspace polish that rode along

- **Story** — Document Navigation, Link Previews and Results That Scroll: document links opened in the same panel with a breadcrumb trail and hover previews; the Images, Audio and Tiles panels kept their filter still and scrolled only the results.
- **Polish** — Search Clear Button: every search or filter field got a plain X clear button, through a new `SearchInput`.
- **Polish** — Favorite and Menu Buttons in the Panel Header: each workspace panel's heart and hamburger moved into its header bar.
- **Polish** — Delete in the Library Menus, and Readable Audio Previews in Parchment: Delete in the Images and Audio right-click menus under a divider; white preview text on Parchment's dark audio previews.
- **Polish** — Gap Between List Items and the Scroll Bar: every scrolling item list kept a 4px gap before its scroll bar, through a shared `scrollingList(theme)` style and a guard test.

## Notable decisions

### Scope

- **3D first, in the browser.** Alex: "Build the 3D only version first, then the 2D version if it's still needed." The editor runs on machines that render 3D (the low-powered Chromebook is for live sessions, not planning), so tiles are drawn live with Three.js and Jarvis only serves files. Model simplification also moved into the browser (meshoptimizer), where the old app's plan had it on the server.
- **Libraries belong to each campaign** ("it's easier to just duplicate campaigns"). Tile and prop files live under the campaign folder and never in the repo; the repo ships no tile files or campaign data, and tests generate their own STL (`stl-test-files.mjs`).
- **Props were first left out, then added** at Alex's request with a full spec (Map Props). The server's model library service, router, client API, list panel and import table are shared code that takes the kind (`tiles` or `props`), not copies.
- **Vendored, not installed:** Three.js (with the STL and GLTF loaders, GLTF exporter and BufferGeometryUtils) and meshoptimizer's simplifier are in `public/lib/` through `scripts/lib.config.json`, as Preact is.

### Data

- **Units.** STL is millimetres, Z up. A stored model is Y up, in inches, centred on its footprint with its base at y = 0. One map square is half an inch (`SQUARES_PER_INCH = 2`), the thickness of an OpenLOCK wall, so a 2-inch wall is 4×1.
- **A placed tile** is `{ tile, x, y, rotation }`: the top-left square of its turned footprint and its clockwise rotation. Colour comes from the library, so a recolour shows on every map. A tile missing from the library draws as a grey box and is listed as missing, so a re-import brings it back.
- **Props and labels use free units** (ground squares, whole numbers on grid crossings). Placement snaps for now, but the schema takes any number, as prop rotation takes any degree, so free placement and arbitrary rotation later need no migration.
- **A prop's scale and base rotation belong to the library prop**, not the placement, so every copy matches. The base rotation is stored as a composed XYZ Euler in 90° steps, since two counters in a fixed order reach only 16 of the 24 orientations. It is applied through the instance matrix (`baseMatrix`), so no model is re-baked.
- **Tile info keeps `colors` as a list** so a second colour (the stone/mine transition tiles) can come later; only the first is used.
- **Upload is two requests** per model: the GLB as a raw body (up to 8 MB), then the info as JSON, because the server's shared JSON parser stops at 100 KB.
- **Map safety matches documents'.** Map versions live in `.battle-map-history/`, not `.history/`, so they cannot collide with a document at `docs/battle-maps/<id>.md`.
- **Export remembers its picture.** The campaign already held hand-made `battlemap-<name>.jpg` files, so a map only ever replaces the file its own export made; a first export takes a free name. Replaced files move to `deleted/images/`.
- **Config v3.** Two config migrations fill blanks only: `filamentPalette` from `config.default.json` (v2) and the three layer shortcuts where neither the entry nor the combination is already taken (v3).

### Views

- **Outlines are DOM, not WebGL.** WebGL lines are always 1px, so selection and fill outlines are CSS dashed borders placed with `cellRectToScreen`, and labels are HTML over the canvas placed with `pointToScreen`, using the theme's fonts and editable in place.
- **Ghosts draw in a second pass** with the depth cleared (depth first, then colour at `GHOST_TILE_OPACITY`), so previews always show over placed tiles without their hidden faces showing through.
- **Top down, props draw in their own pass** over the tiles (a tall wall never hides a prop); at 45° they share the tiles' pass so walls can hide them. Labels are always above.
- **The 45° view is view only**, since picking through it would hit wall tops, not the floor. It turns in quarter turns round the view centre, and since Shift+R the top-down camera shares the same `turn` (`flatAxes`, `flatToScreen` in `view-math.mjs`).
- **The light is fixed to the view** (`turnSun`), so top down the sun is always at the screen's upper left, and at 45° it keeps one angle to the camera. Before, turned to the north-west, the camera looked from the sun and the tiles overexposed. Export Image still draws north up in the unturned light.
- **Camera matrices update at once** in `placeCamera` (`updateMatrixWorld`), because the camera listeners project labels immediately; waiting for the next draw put labels off the canvas after a turn or tilt.
- **One WebGL renderer for every thumbnail**, cached per page, because a browser allows only a few WebGL contexts.
- **The light balance is exact:** a matt face looking straight up gets fill plus sun equal to π, so it renders at its library colour; side faces come out at about 0.67 and 0.19. There are no cast shadows.

### Editing

- **Only the open layer takes the pointer**, and a hidden layer counts as no layer, so hidden content cannot be edited by pointer, key or drop.
- **R moved to a window listener** so it works right after a list pick; D, Delete and Escape stay on the canvas, where they cannot mean something else. Shift+R turns the map everywhere; R alone turns the selection or drawing tile or prop.
- **Nothing is placed while a selection is active**, except a drop from the list, which Alex asked to leave the selection alone.

### Shared patterns established

- **`SearchInput`** (`app-ui/search-input.mjs`) for every search or filter field, built on custom-ui's embedded field button themed `transparent`, with no custom-ui change.
- **`scrollingList(theme)`** (`app-ui/scroll-list.mjs`) for every scrolling item list, checked by `public/js/scrolling-list-gap.test.mjs`. Both are rules in `.claude/rules/client.md`.
- **Panel header actions** reach the header through a portal and a context slot, so each panel keeps its buttons, state and handlers in its own component.

## Deferred / descoped

- **A 2D editor** with pre-rendered tile pictures, for low-powered machines: possible later, no card (Alex).
- **A fill optimizer** that plans the fewest pieces: left out, as the old editor had none (Alex).
- **A tile's second colour:** the data has room (`colors` is a list); nothing uses it yet.
- **Cutting or fading walls in front** at 45°: a possible follow-up if walls get in the way.
- **Free prop placement and arbitrary prop rotation:** the data already allows both; the editor still snaps to crossings and 45° steps.
- **Delete in pick mode** (choosing an image or track for something else) was left out on purpose, so a slip while picking cannot delete.
- **Left open at merge:** whether to clean up the test files the branch's browser checks left in the review campaign's `deleted/` folders (the app's own delete moves files there) is still a question for Alex.
