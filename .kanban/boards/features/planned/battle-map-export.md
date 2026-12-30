---
version: 1
id: 'battle-map-export'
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
order: 'a5'
metadata:
  feature: 'battle-map-editor'
---

# Battle Map Export

## Goal

The GM sends the finished map to the campaign's images as a picture, where it is a map image like any other and can be shown on the player display. This is the editor's one link to the rest of the app.

## Notes

- Decided with Alex: the editor is not a virtual tabletop, and the player display gets an exported picture, not a live map. Live sessions run on a low-powered Chromebook, which then only shows an image.

## Research

Researched 2026-12-29 at `9993e26`.

- **Images library.**
  - Uploads go to `POST /api/campaign/images?name=…` with the image as a raw `image/*` body and optional details, and the response is 201 (`server/features/images/router.mjs`, `service.upload`).
  - An image whose file name starts with `battlemap-` is inferred as the **map** subtype (`public/js/shared/image-subtypes.mjs`, `docs/images.md`).
  - Map images can already be dragged to the player display and shown as its background or on either side (`docs/player-display.md`).
- **The old export:** the map was rendered to a JPEG at half scale with no cursor or selection and uploaded as a campaign image tagged `battlemap`. Its name came from the map name field, and nothing reported success.
- **Rendering:** the old 3D plan rendered the export with a separate orthographic camera sized to the map's bounds, with no cursor or selection overlays.
- **The player display** fits the background to the screen, and the Visuals panel previews it at the players' screen's proportions (`player-screen.mjs`, `PARCHMENT_PREVIEW_SIZE`).

## Open Questions

1. **Resolution** — pixels per inch (a grid square is half an inch; the old export was 30 px per cell at half scale), a fixed long side, or a choice when exporting.
2. **Format** — JPEG (small, as before), PNG (sharp grid lines) or WebP.
3. **View** — top-down only, or the 45° view as well.
4. **Grid lines and background** — draw the grid on the export or not, and what shows outside the tiles: transparent, black or parchment.
5. **Re-export** — exporting the same map again could replace its image (keeping the image's details) or add a new one.
6. **Pack and print lists** — whether the export also produces the list of pieces to bring and the list to print. This is the same question as on `tile-library`, and it is answered once.
