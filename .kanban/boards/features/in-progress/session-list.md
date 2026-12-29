---
version: 1
id: 'session-list'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-28T22:52:00Z'
modified: '2026-12-28T22:52:00Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a2'
metadata:
  feature: 'release-6'
---

# Session List

## Goal

The GM adds, renames, reorders, removes and switches between the sessions of the current campaign, from a Sessions modal opened by the session name in the footer. Order matters: the list is the campaign's sessions in play order.

## Tasks

### Phase 1 — Session management

- [x] Complete initial implementation
  - `server/features/sessions/service.mjs`: `list()` gives `{ sessions: [{ id, name }], current }` in stored order; `create({ name })` appends; `rename(id, name)`; `remove(id)` (refused for the last session; when it was current, the next session, else the previous, becomes current); `reorder(ids)` (must name every session once); `switchTo(id)`; the first session is named `Session 1` instead of `Session 1: The Ashfall`
  - `server/features/sessions/router.mjs`: `GET /api/campaign/sessions`, `POST /api/campaign/sessions`, `PUT /api/campaign/sessions/order` (`{ ids }`), `PUT /api/campaign/sessions/:id` (`{ name }`), `DELETE /api/campaign/sessions/:id`, `PUT /api/campaign/session` (`{ id }`, switch); bodies checked against `server/resource/schemas/session-entry.schema.json` (new); 400 for a bad body or deleting the last session, 404 for an unknown id
  - Tests in `server/features/sessions/service.test.mjs` and `router.test.mjs` for each route above, including the current session moving when it is deleted and an order missing an id being refused
  - `public/js/app-ui/workspace/sessions-panel.mjs` (new): a `sessions` modal panel holding a `DynamicList` of sessions with drag reorder (each drop PUTs the order); each row is a pattern B form (Name; Save, Revert, Delete with confirmation); the current one's title ends in "(current)"; header action "Switch to this session" saves the layout, PUTs `/api/campaign/session` and reloads
  - `public/js/app-ui/workspace/footer.mjs`: a footer button with the current session's name (icon `calendar`) opens the Sessions modal; `loadCampaign` in `campaign-api.mjs` also fetches the current session into `state.session`
  - Test `public/js/app-ui/workspace/sessions-panel.test.mjs`: the footer shows the session name and opens the list; a new row POSTs; Delete confirms then DELETEs; a reorder PUTs the ids in the new order
  - `docs/workspace.md`: a Sessions section
- [x] Rebuild the Sessions modal as a table (docs/list-conventions.md)
  - New `public/js/app-ui/workspace/item-table.mjs` (`ItemTable`): a header row, one row per item, the current one marked with a chevron, a click on a row (not its controls) makes it current, names are labels edited in place (Enter or a click outside keeps, Escape drops), rows drag to reorder with the dashed drop outline, an empty last row in the blank-slot style adds by typing a name and pressing Enter, and a small trash icon at the far right deletes
  - `public/js/app-ui/workspace/sessions-panel.mjs`: `SessionsPanel` uses `ItemTable`: a row click switches (reloading the page), the name edits in place (`PUT /api/campaign/sessions/:id`), a drag stores the order (`PUT /api/campaign/sessions/order`), "New session" adds at the end, and the trash asks first and is not shown on the current session or the last one; `DynamicList`, the session forms and `reorderedIds` go
  - `public/js/app-ui/workspace/sessions-panel.test.mjs` rewritten for the table: the chevron on the current row, switching by a row click (not the current one), rename in place, adding by Enter, delete with its question, no trash on the current or last session, drag to reorder
  - New `docs/list-conventions.md` records the list rules from the initiative tracker

## Implementation Details

- A session is `{ id, name, favorites }` in the campaign's `data.json` `sessions`; the current session id is gm-data `session`. Its favorites go with it when it is deleted.
- Switching reloads the page, as a campaign switch does, so favorites and (after `saved-layouts`) the session's layout load fresh.
