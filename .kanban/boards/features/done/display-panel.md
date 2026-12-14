---
version: 1
id: 'display-panel'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T10:00:00Z'
modified: '2026-12-14T08:03:30Z'
completedAt: '2026-12-14T08:03:30Z'
labels: ['story']
attachments: []
order: 'b3'
metadata:
  feature: 'player-display'
---

# Player Display Panel

## Goal

A floating Player display panel in the top menu shows what the players see and lets the GM clear a slot, toggle cover and open the player screen.

## Tasks

### Phase 1 — GM panel

- [x] Complete initial implementation
  - Add `public/js/app-ui/player-display/` with the client API (`fetchDisplay`, `updateDisplay`, `watchDisplay`) and the floating `player-display` panel with `menu: true`
  - Three slot thumbnails (Background, Left, Right) with a clear button each, a Cover switch, Clear all, and "Open player display" (`/player` in a new window)
  - The panel follows the event stream, so changes from other windows show at once
  - Tests: the panel shows the state, clearing and cover send updates, a pushed change shows
