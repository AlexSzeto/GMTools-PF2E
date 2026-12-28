---
version: 1
id: 'turn-order-display'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-16T04:29:39Z'
modified: '2026-12-28T20:11:17.320Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'initiative-tracker'
---

# Turn Order on the Player Display

## Goal

During combat the players' screen shows the turn order and whose turn it is, without monster HP or the GM's notes.

## Tasks

### Phase 1 — The turn order on /player

- [x] Complete initial implementation
  - `player-screen.mjs`: follows `/api/combat/turn-order/events`; while combat runs, a turn order panel shows over the right side of the screen: one line per PC, runs of NPCs as "NPCs", the current line marked and bold, and the round. It fades out when combat ends. Images keep working under it.
  - `docs/player-display.md` and `docs/combat.md`.
  - Tests: the order shows while combat is active and hides when it ends; NPC runs grouped; no HP or notes reach the page.
