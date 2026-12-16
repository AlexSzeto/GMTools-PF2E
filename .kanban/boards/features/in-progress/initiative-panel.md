---
version: 1
id: 'initiative-panel'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-16T04:29:39Z'
modified: '2026-12-16T04:29:39Z'
completedAt: null
labels: ['story']
attachments: []
order: 'h2'
metadata:
  feature: 'initiative-tracker'
---

# Initiative Panel

## Goal

The GM runs combat from an Initiative panel: who acts when, whose turn it is, the round, HP with damage and healing, notes, and the uses each creature has left.

## Tasks

### Phase 1 — The Initiative panel

- [x] Complete initial implementation
  - New `public/js/app-ui/combat/` (`combat-api.mjs` with fetch, save and watch; `initiative-panel.mjs`; `index.mjs` with `combatFor`): an `initiative` column view that floats from the top menu **Initiative**, like the other special panels.
  - Toolbar (`PanelActions`): **Add row**, **Sort**, **Start** (sorts, round 1, first entry's turn) or, during combat, **Previous** and **Next turn**, and **End combat** (asks first). The round shows while combat runs.
  - A row per entry: the turn marker, name, initiative, HP and max HP, a damage or healing amount with **Damage** and **Heal** buttons, notes, the uses as checkboxes, move up and down, **Make current turn**, and remove. A row with a `card` gets a button that floats the card. Numbers save when a field loses focus; buttons save at once.
  - Every change goes to `PUT /api/combat`; the panel follows `/api/combat/events`, so a second window stays in step. Errors show in `ErrorPanel`.
  - Tests: start sorts and marks the first turn, next turn wraps and counts rounds, damage and heal, ticking a use, end combat keeps PCs, a change from the stream shows.
