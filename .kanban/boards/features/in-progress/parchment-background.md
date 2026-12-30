---
version: 1
id: 'parchment-background'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-29T23:55:00Z'
modified: '2026-12-30T00:06:52.871Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVV'
metadata:
  feature: 'parchment-theme'
---

# Parchment Background

## Goal

In the Parchment theme the workspace sits on the old editor's tiled parchment again, and the players' screen shows the parchment instead of black behind its images.

## Tasks

### Phase 1 — Tiled parchment

- [x] Complete initial implementation
  - Copy the old editor's `parchment-background.jpg` to `public/images/theme/`.
  - custom-ui `layout/page.mjs` (additive): the page tiles `colors.background.pageImage` over `background.page` (`none` when a theme leaves it out). `parchmentTheme` sets it to the tile.
  - Docked panels are see-through (`background.panel`, see Parchment Theme Colors), so the tile shows through them as it did under the old documents.
  - `public/js/app-ui/player-display/player-screen.mjs`: the screen's base is the tile (`PARCHMENT_IMAGE`) instead of black, whatever the theme, and "Waiting for the GM" is brown. The encounter overlay (70% black) is unchanged.
  - Docs: `docs/player-display.md` (Page), `docs/components.md` (registered themes and optional tokens), `docs/workspace.md` (Settings).

## Implementation Details

**The old encounter overlay** (`pc-screen.js` / `pc-screen.css` in the old editor): while initiative ran, the whole image stack (background and both portraits) faded to 20% opacity over 1 s, so the parchment page showed through, and the initiative list appeared on top in dark brown. There was no white layer. Alex does not want that in the new player visuals, so the new screen keeps its own dark overlay.
