---
version: 1
id: 'display-state'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T10:00:00Z'
modified: '2026-12-14T08:01:38Z'
completedAt: '2026-12-14T08:01:38Z'
labels: ['story']
attachments: []
order: 'b1'
metadata:
  feature: 'player-display'
---

# Player Display State

## Goal

The server keeps the player display's state in GM data, validates changes, and pushes the state to every open player screen and GM panel.

## Tasks

### Phase 1 — State, API and events

- [x] Complete initial implementation
  - Add `display` to `server/resource/schemas/gm-data.schema.json`: `{ background, left, right, cover }` with defaults `''` and `false`
  - Add the `player-display` domain in `server/features/player-display/` (service, router, tests): `get()`, `update(partial)`, `subscribe(listener)`
  - `GET /api/player-display`; `PUT /api/player-display` with a partial update; `GET /api/player-display/events` as a Server-Sent Events stream
  - Refuse slot paths that leave `images/` (absolute paths, `..`), unknown keys and non-boolean cover with 400
  - Tests: defaults, partial updates, persistence in GM data, validation, an event on connect and after a change
  - Update `docs/server.md` and `docs/architecture.md`
