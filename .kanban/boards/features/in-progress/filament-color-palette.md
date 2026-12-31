---
version: 1
id: 'filament-color-palette'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-31T20:35:00Z'
modified: '2026-12-31T20:35:33.325Z'
completedAt: null
labels: ['story']
attachments: []
order: 'b9V'
metadata:
  feature: 'battle-map-editor'
---

# Filament Color Palette

## Goal

Choosing a tile's or prop's colour in Import / Manage Tiles and Import / Manage Props opens a searchable palette of the Inland PLA+ filament colours, so a model's colour matches a filament the GM can print with. A colour outside the palette is still possible through **Custom Color...**.

## Notes

Alex's request, verbatim:

> For color selection in Props and Tiles Upload/Edit: Create a searchable palette pop up panel based on the Inland pla-plus color set (https://3dfilamentprofiles.com/filaments/inland/pla-plus, should be 87 colors in total). Record its Color name/label and RGB, and store the palette in config (it currently does not need to be editable). Render the grid of selectable colors in 8 columns of 20x20 squares and as many rows as necessary to show all filtered colors (please remember to restrict scrolling to the results area), and show both the name and the RGB hex of the color on hover in the format "[name] . #[hex]" using the Unicode dot. Use a border around the current color, and use a 2px gap between grid items. The current custom color selection is available as a context menu action on the color selection input, as the "Custom Color..." action. If a custom color is used and it doesn't match the RGB of existing items on the palette, then no color should be shown as selected in the palette when the palette is opened.

**The colour data (2026-12-31).** The linked page sits behind a Vercel security checkpoint, so it could not be read from here. Alex sent the rendered table instead; its 87 rows (line, name, hex) were copied out as data. Five rows have no hex on the page (Galaxy Gray, Blue-purple, High Speed Dark Blue, Blue Marble, Pro Silver) and are left out, so the palette has **82 colours**. Names repeat across product lines, so each colour's label is "<line> <name>" ("High Speed Black"), names kept as written; a name that already starts with its line keeps just the name ("CMYK Cyan").

## Research

Researched 2026-12-31 at `2317a9a`.

- The only colour control is the `Input type="color"` (aria-label "colour") in `ImportRow` of `public/js/app-ui/map-editor/import-tiles-modal.mjs`, which writes `info.colors[0]`. The same table serves Import / Manage Tiles and Import / Manage Props (`kind`), and mass edits ticked rows through `change`.
- Context menus use `showContextMenu` from `public/js/app-ui/workspace/context-menu.mjs` (as in `labels-panel.mjs` and `map-labels.mjs`).
- Hover text must be a custom-ui tooltip (`useTooltipHandlers` / `TooltipTarget`), never a `title` attribute. A search field is a `SearchInput`. A new pop-up is a modal or an anchored popover, never a floating panel.
- Configuration lives in `server/config.json`, defaulted from `server/config.default.json`; a new config field is seeded from `config.default.json` by a config migration.

## Tasks

### Phase 1 — The palette in config

- [x] Complete initial implementation
  - `server/config.default.json`: `version: 2` and `filamentPalette: { name: 'Inland PLA+', source, colors: [{ line, name, label, hex }] }` with the 82 colours (hex as on the page, `#RRGGBB`).
  - `server/resource/schemas/config.schema.json`: the `filamentPalette` property.
  - `server/core/data-versions.mjs`: config `currentVersion` 2. `scripts/migrate/config/1-to-2.mjs` adds `filamentPalette` from `config.default.json` when it is missing, and never rewrites an existing one.
  - `server/features/palette/router.mjs` (new, mounted in `server/server.mjs`): `GET /api/palette/filament` answers the palette from config (read-only; no editing).
  - Tests assert: the default has 82 colours, each with a label and a `#RRGGBB` hex; the migration fills a missing palette, keeps an existing one, and is a no-op on its own output; the route answers the palette it was given.

### Phase 2 — The palette pop-up on the colour field

- [ ] Complete initial implementation
  - `public/js/app-ui/map-editor/palette-api.mjs` (new): `loadFilamentPalette()`, fetched once per page.
  - `public/js/app-ui/map-editor/color-palette.mjs` (new): `ColorField`, the colour input, and `ColorPalette`, a pop-up anchored under it (like a `Select`'s dropdown, not a floating panel or a second modal: a nested modal's Escape would close the import window too) with a `SearchInput` (filters by name, or by hex) above a grid of 20 × 20 px swatches, 8 columns, 2px gap, as many rows as the filtered colours need; only the grid scrolls. Hovering a swatch shows the tooltip "<name> · #<hex>" (U+00B7). The swatch whose hex equals the current colour has a border; a custom colour matching no swatch leaves none marked. Clicking a swatch sets the colour and closes the pop-up.
  - `import-tiles-modal.mjs`: `ImportTilesModal` takes `loadPalette` (default `loadFilamentPalette`) and hands the palette to each `ImportRow`, whose colour field is a `ColorField`: a click opens the palette instead of the browser's picker; its context menu has **Custom Color...**, which opens the browser's colour picker (`showPicker`). Escape or a click outside closes the palette and leaves the import window open. Mass edit of ticked rows is unchanged.
  - Tests assert: 8 columns; filtering narrows the swatches; the tooltip text format; the current colour is marked and a non-palette colour marks none; a pick changes the row's colour; Custom Color... is in the field's context menu.
  - `docs/map-editor.md`: the colour field's palette and Custom Color....

## Implementation Details

- **Matching** compares hex case-insensitively after normalising to `#rrggbb`.
- **Text case:** "Custom Color..." is the menu item as Alex wrote it; the search hint is lowercase ("search colors").
