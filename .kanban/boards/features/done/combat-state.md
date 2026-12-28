---
version: 1
id: 'combat-state'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-16T04:29:39Z'
modified: '2026-12-28T20:11:16.125Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVV'
metadata:
  feature: 'initiative-tracker'
---

# Combat State

## Goal

Combat lives on the server, so it survives a reload, shows the same in every GM window, and can feed the players' screen.

## Tasks

### Phase 1 — Combat in GM data, its routes and streams

- [x] Complete initial implementation
  - `gm-data.schema.json`: a `combat` property (default inactive and empty): `active` (boolean), `round` (integer ≥ 0), `turn` (index into `entries`), `entries` (up to 100): `id` (string), `name`, `kind` (`pc` or `npc`), `initiative` (number or null), `hp` and `maxHp` (integers or null), `notes`, `card` (a reference card's name, or ""), `uses` (`{ label, used }`, up to 100).
  - New `public/js/shared/combat-format.mjs`: `emptyCombat()`, `newEntry(fields)` (makes an id), `usesFromCard(card)` (Items and Spells, `name (2)` twice, no cantrips, at-will or constant spells), `uniqueEntryName(combat, name)`, `sortEntries`, `startCombat`, `nextTurn` (wraps and counts rounds), `previousTurn`, `endCombat` (drops NPCs, clears initiative, keeps PCs), `turnOrder(combat)` (the players' view: PC names, runs of NPCs as one "NPCs" row, the current row marked).
  - New `server/features/combat/` (service, router): `GET /api/combat`, `PUT /api/combat` (replaces it after validation; `turn` kept inside the list), `GET /api/combat/events` (the full state, for GM windows) and `GET /api/combat/turn-order/events` (only `turnOrder`, for the players' screen: no HP, notes or uses), Server-Sent Events like the player display.
  - Routes in `docs/server.md`; new `docs/combat.md`.
  - Tests: combat-format (uses, sorting, turns and rounds, end), service and router (default, save and read back, validation, both streams).
