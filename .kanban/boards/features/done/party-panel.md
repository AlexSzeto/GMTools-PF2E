---
version: 1
id: 'party-panel'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-16T04:23:42Z'
modified: '2026-12-28T20:11:16.703Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'player-management'
---

# Party Panel

## Goal

A **Party** entry in the top menu opens the party: the party level and one row per character, each changed in place, so the GM can fix an HP total or add a new player in a few seconds.

## Tasks

### Phase 1 — The Party panel

- [x] Complete initial implementation
  - New `public/js/app-ui/party/` (`party-api.mjs`, `party-panel.mjs`, `index.mjs` with `partyFor`): a `party` column view that opens floating (fixed size, dock and float buttons, like the Cards panel) from the top menu **Party**.
  - The panel: **Party level** (`Select` 1 to 20), then a row per member with name, class, max HP, AC, Perception, Fort, Ref and Will inputs and a remove button (asks first); **Add character** adds a blank row. A row's **Card** field takes a reference card's name, and a button beside it floats that card.
  - Saving: a change is saved when the field loses focus or a select changes (the whole party in one `PUT`); a save in flight shows in `PanelActions`, an error shows in `ErrorPanel` and keeps the unsaved values on screen. A blank name is not saved (the row waits for one).
  - `partyStore` holds the party as last loaded or saved, for the initiative tracker; `registerPartyTool` adds toolbar buttons (Pathbuilder import).
  - `docs/party.md` new; `docs/architecture.md` line.
  - Tests: opening from the menu, editing a field saves, add and remove (with the confirm), duplicate name error, the card button floats the card.
