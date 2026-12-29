---
version: 1
id: 'remove-tavern-names'
boardId: 'features'
status: 'in-progress'
priority: 'low'
assignee: null
dueDate: null
created: '2026-12-29T10:10:56Z'
modified: '2026-12-29T10:10:56Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'h0Zw'
metadata:
  feature: 'fast-follow'
---

# Remove Tavern Names

## Goal

The writing helpers no longer offer **Tavern name…**; Person, Place, Faction and Item names stay.

## Tasks

### Phase 1 — Tavern names gone

- [x] Complete initial implementation
  - `public/js/app-ui/helpers/name-helper-panel.mjs`: the `tavern` entry leaves `NAME_KINDS`, so the helper menu and the panel no longer offer it
  - `server/features/names/service.mjs`: `tavern` leaves `NAME_KINDS`, so `POST /api/helpers/names` refuses `kind: 'tavern'` (400, like any unknown kind). The route stays: the other four kinds use it
  - Tests: `public/js/app-ui/helpers/name-helper.test.mjs` (the menu lists Person, Place, Faction and Item names; the flow test uses another kind), `server/features/names/service.test.mjs` (no tavern prompt; `tavern` is an unknown kind)
  - Docs: `docs/helpers.md` (Name helpers) and `docs/server.md` (name kinds)

## Implementation Details

- From Alex: "Delete the generate tavern name action (it is too specific)."
