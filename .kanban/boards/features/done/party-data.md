---
version: 1
id: 'party-data'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-16T04:23:42Z'
modified: '2026-12-28T20:11:16.621Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'player-management'
---

# Party Data

## Goal

The campaign keeps its party: a party level and one entry per player character with the numbers the GM checks at the table.

## Tasks

### Phase 1 — Party in the campaign and its routes

- [x] Complete initial implementation
  - New `server/resource/schemas/party.schema.json`: `{ level (integer 1 to 20, default 1), members: [member] }`; a member has `name` (required, not blank), `class` (default ""), `maxHp`, `ac`, `perception`, `fort`, `ref`, `will` (integers or null, default null) and `card` (default ""). Extra member fields are kept.
  - New `server/features/party/` (service, sanitizer, router): the party lives in the campaign's `data.json` under `party`. `GET /api/campaign/party` gives it (an empty party at level 1 when there is none); `PUT /api/campaign/party` replaces it after sanitizing (trimmed names, blank optional strings dropped, numbers from numeric strings) and refuses two members with the same name (409). Every other key of `data.json` is kept, as with cards.
  - New `public/js/shared/party-format.mjs`: `blankMember()`, `sameMemberName(a, b)`, `memberSummary(member)` (`Cleric · HP 40 · AC 18 · Per +9`).
  - Mounted in `server/server.mjs` (one router line); routes in `docs/server.md`.
  - Tests: service and router (empty party, save and read back, duplicate names, keeps other data.json keys, bad level).
