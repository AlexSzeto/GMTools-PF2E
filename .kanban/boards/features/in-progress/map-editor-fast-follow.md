---
version: 1
id: 'map-editor-fast-follow'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2027-01-01T17:40:00Z'
modified: '2027-01-01T17:40:00Z'
completedAt: null
labels: ['feature']
attachments: []
order: 'i0'
---

# Map Editor Fast Follow

## Goal

Small improvements to GM Tools after the Battle Map Editor merged, starting with ways to tell which way a tile and the map face, plus the small fixes that come up along the way, shipped on one branch, one PR and one review server, as a release is.

## Stories

- [ ] `height-shading.md` — Height Shading
- [ ] `orientation-arrow-and-north-compass.md` — Orientation Arrow and North Compass
- [ ] `panel-actions-deselect.md` — Panel Actions Deselect
- [ ] `tiles-carry-props-and-labels.md` — Tiles Carry Props and Labels
- [ ] `manage-one-library-item.md` — Manage One Library Item
- [ ] `shortcut-clash-per-page.md` — Shortcut Clash Per Page
- [ ] `tile-optimization.md` — Tile Optimization
- [ ] `automatic-walling.md` — Automatic Walling
- [ ] `selection-rotation.md` — Selection Rotation
- [ ] `water-tiles.md` — Water Tiles
- [ ] `painted-squares.md` — Painted Squares (Multicolor Tiles)

## Tickets

## Notes

- From Alex: "Open a fast-follow feature card for GMTools on the project board, in the same style as 2026-12-29-shortcuts-fast-follow. More small stories will be added to it later."
- Branched from `main` at 625226c, after Battle Map Editor (PR #25) merged.
- The review copy runs on 3293 from this worktree, against copies of the review campaigns (with Alex's review maps, tiles and props). 3290 holds the live Drakonis data and is left alone; the 3293 maps, tiles and props are reimported into it by hand (Alex, 2027-01-01). The `battle-map-editor` worktree stays as it is.
- Asked first as a question (Alex, 2027-01-01): can a plane's lightness top down be shaded by its height, so stairs don't look flat? Alex then asked for it, with a temporary toggle, and decides after comparing whether it stays: see `height-shading.md`.
