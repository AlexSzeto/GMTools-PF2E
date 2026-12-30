---
version: 1
id: 'map-preview-45'
boardId: 'features'
status: 'planned'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-30T05:10:00Z'
modified: '2026-12-30T05:10:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a4'
metadata:
  feature: 'battle-map-editor'
---

# 45° Map Preview

## Goal

The map editor can show the map from a fixed 45° angle, so the GM sees how the walls and floors will stand on the table. The view pans across the map but does not rotate or tilt.

## Notes

- Decided with Alex: a fixed 45° view with pan in x and y only. It is drawn live with the same tile models and colours as the top-down view.

## Research

Researched 2026-12-29 at `9993e26`.

- The old 2D editor had only a top-down view. The old 3D plan had only an orthographic top-down camera, with isometric renders for prop previews only.
- The top-down editor (`map-editor-page`) builds the scene this view reuses: the tile models, their colours, and instancing per tile kind.
- Walls are tall pieces: HeavyWall is a wall tile, and the old library tags 24 tiles as wall. A 45° view shows their height, which top-down hides.

## Open Questions

1. **Projection** — orthographic, so sizes stay even across the map, or perspective, closer to looking at the table.
2. **Direction** — one fixed direction, or a choice of the four 90° turns, still with no free orbit.
3. **Switching** — a toggle between the top-down and 45° views, or the 45° view in a second pane beside the editor.
4. **Editing in 45°** — view only, or select, move and delete there too.
5. **Hiding walls in front** — tall walls near the camera can hide the room behind them. Cut them away, show them see-through, or leave them.
