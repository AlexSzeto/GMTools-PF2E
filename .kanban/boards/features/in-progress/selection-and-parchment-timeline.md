---
version: 1
id: 'selection-and-parchment-timeline'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-31T22:45:00Z'
modified: '2026-12-31T22:45:00Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'c7'
metadata:
  feature: 'battle-map-editor'
---

# Shift+Click Selection, Outlined List Selection and the Parchment Timeline

## Goal

Three small changes from Alex:

- In the Tiles and Props layers, Shift+Click on a placed tile or prop adds it to the selection when it is not selected and takes it out when it is.
- The picked item in the Map Editor's Tiles and Props lists is an outlined rectangle, as in the workspace's Images and Audio lists, in place of the coloured background asked for earlier.
- In the Parchment theme, the audio preview's timeline is light brown, the colour of the preview's buttons.

## Tasks

### Phase 1 — The three changes

- [x] Complete initial implementation
  - `public/js/app-ui/map-editor/map-editing.mjs`: new exported `toggledSelection(selection, index)` (a new set with `index` added or removed; `NO_SELECTION` when it ends empty). In `onPointerDown` (Tiles layer) and `propPointerDown` (Props layer), a left button press with Shift on a placed tile or prop sets the selection to `toggledSelection` and starts no move or box. Shift+Click on empty ground acts as a plain click. Hint lines are unchanged.
  - `public/js/app-ui/map-editor/tile-library.mjs` `panelClass`: each cell (`.pick`) has a 2px transparent border on the secondary background with primary text, the focus border colour on hover and focus, and the primary colour's border when picked (`aria-pressed="true"`), as `images-panel.mjs` and `sound-panel.mjs` draw theirs; the tertiary background for the picked cell goes.
  - `public/js/app-ui/sound/music-preview.mjs` `previewClass`: in Parchment the SeekBar's fill (`.timeline > div > div`) takes `theme.colors.secondary.background` (#8c7a6b, the colour of the preview's play and loop buttons) in place of the primary dark brown.
  - Tests: `map-editing.test.mjs` — Tiles: click tile 0, Shift+Click tile 1 gives `[0, 1]`, Shift+Click tile 0 again gives `[1]`, and nothing on the map changes; Props: the same with the table and the barrel. `toggledSelection` unit test (emptying returns `NO_SELECTION`). `tile-library.test.mjs` — the picked cell's computed border colour is the theme's primary background and its background is the secondary background. `music-preview.test.mjs` — in Parchment the fill's computed background is `secondary.background`; in Dark it stays `primary.background`.
  - Docs: `docs/map-editor.md` (Shift+Click in both layers; the list's outlined selection) and `docs/sound.md` (the Parchment timeline).
