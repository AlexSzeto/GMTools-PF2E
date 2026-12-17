---
version: 1
id: 'campaign-sessions'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-16T20:23:12Z'
modified: '2026-12-17T00:43:26.701Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVV'
metadata:
  feature: 'ui-adjustments'
---

# Campaign Sessions

## Goal

Favorites belong to a campaign session, kept in the campaign's data, and anything (a document, an image, a track) can be a favorite of the current session. Settings shows the current session.

## Tasks

### Phase 1 — Sessions hold the favorites

- [x] Complete initial implementation
  - New `server/features/sessions/service.mjs`: reads and writes `sessions` in the campaign's `data.json` through `createCampaignDataFile`; `current()` returns the current session `{ id, name, favorites }`; `setFavorites(paths)` replaces the current session's favorites.
  - First use: when `data.json` has no session, one is made (`id` a made-up uid, `name` a made-up session name) holding the favorites still in `gm-data.json`, which become the current session. `gm-data.json` gains `session` (the current session's id); its old `favorites` list is emptied once moved.
  - New `server/features/sessions/router.mjs`: `GET /api/campaign/session`, `GET`/`PUT /api/campaign/session/favorites` (body validated against new `server/resource/schemas/session-favorites.schema.json`). The `gm-data` favorites routes go away.
  - `public/js/app-ui/workspace/favorites.mjs`: fetch and save through the new routes; a favorite is any campaign path (`docs` paths, `images/…`, `audio/…`), so the error text names the item rather than a document title.
  - Settings, Campaign section (`public/js/app-ui/workspace/builtins.mjs` `SettingsPanel`): a "Campaign Session" row with the session's name.
  - Tests: `server/features/sessions/service.test.mjs` (first use moves gm-data favorites into a new session; a second call reuses it; setFavorites writes data.json and keeps other keys), `router.test.mjs` (400 on a bad body), and the client favorites tests updated.

## Implementation Details

- **Session**: `{ id: string, name: string, favorites: string[] }` in `data.json` under `sessions` (an array). Managing sessions (create, switch, rename) comes in a later phase; for now there is exactly one.
- **Current session**: `gm-data.json` `session`, the id of the session the editor is on (the "editor persistent state"). When it names no session in `data.json`, the first session is used.
- A favorite is a path string. Documents use their docs path, images `images/<file>`, tracks `audio/<file>`, so one list holds all three without clashing.
