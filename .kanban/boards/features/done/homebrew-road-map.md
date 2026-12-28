---
version: 1
id: 'homebrew-road-map'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-28T02:00:00Z'
modified: '2026-12-28T20:11:16.313Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVV'
---

# Homebrew Road Map

## Goal

The road map a homebrew was built with (Brute, Sniper, …) is saved with it. When the Build from GM Core tables modal opens again, in the same session or after the homebrew is reopened, it shows that road map.

## Tasks

### Phase 1 — Save and show the road map

- [x] Complete initial implementation
  - `server/resource/schemas/rules-entry.schema.json`: new optional `roadMap` (string, at most 40 characters).
  - `server/features/cards/sanitizer.mjs`: `roadMap` joins `OPTIONAL_TEXT`, so an empty one is dropped.
  - `public/js/app-ui/cards/visual-draft.mjs`:
    - `visualFromCard` reads `draft.roadMap = base.roadMap ?? ''`.
    - `cardFromVisual` writes it back with `put` (dropped when empty).
    - `applyBuild(draft, build)` sets `roadMap` from `build.roadMap` (an empty string for None).
  - `public/js/app-ui/cards/build-from-tables.mjs`: the Road map select starts at `draft.roadMap` (None when it is empty or names no road map in `ROAD_MAPS`). **Confirm and roll** passes `{ ...build, roadMap }`.
  - A homebrew made with **Make a homebrew** or Import from Pathbuilder has no road map until one is picked.
  - Tests:
    - `visual-draft.test.mjs`: `roadMap` round-trips through `visualFromCard` and `cardFromVisual`; `applyBuild` sets and clears it.
    - `visual-card-editor.test.mjs`: confirm Build with Brute, save, and the PUT holds `roadMap: 'Brute'`. A homebrew saved with `roadMap: 'Sniper'` opens Build showing Sniper.
    - Cards router or sanitizer test: an empty `roadMap` is dropped.
  - Docs: `docs/cards.md` (the card fields and Build from tables) gains `roadMap`. (`docs/rules.md` has no list of card-only fields, so it is unchanged.)

## Implementation Details

- **Self-groomed** at Alex's request.
- **Only the road map is saved**, not the tiers. Homebrews still save final numbers only (see `docs/cards.md`), so a reopened homebrew's tiers start at None, while the road map select shows the map it was built from. Picking the map again applies its tiers as before.
- The name is stored as the road map's `name` from `ROAD_MAPS` in `public/js/shared/gm-core-tables.mjs`. A name that is no longer in the list shows as None.
