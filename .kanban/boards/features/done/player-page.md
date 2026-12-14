---
version: 1
id: 'player-page'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T10:00:00Z'
modified: '2026-12-14T08:02:42Z'
completedAt: '2026-12-14T08:02:42Z'
labels: ['story']
attachments: []
order: 'b2'
metadata:
  feature: 'player-display'
---

# Player Screen

## Goal

`/player` is a full-screen page for the players: a dark background, the background image, and the left and right portraits, each crossfading when it changes.

## Tasks

### Phase 1 — Player page

- [x] Complete initial implementation
  - Add `public/player.html` and `public/js/player/` (page, slots): subscribes to `/api/player-display/events` and reconnects when the stream drops
  - Background contained in the screen, or covering it when cover is on; left and right halves each hold a portrait at 75% of the half, with rounded corners
  - Each slot crossfades (500 ms) from its old image to the new one, and fades out when cleared
  - Double-click toggles full screen; the pointer hides after a few seconds without moving
  - Tests: slots follow the state, a change crossfades, cover switches the background's fit
