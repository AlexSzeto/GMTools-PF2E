---
version: 1
id: 'card-library'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-16T04:04:55Z'
modified: '2026-12-28T20:11:16.011Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVV'
metadata:
  feature: 'reference-cards'
---

# Card Library

## Goal

The server knows the campaign's reference cards: it lists them from `data.json`, saves a new or changed card, renames and deletes one, and keeps every other key of `data.json` and every unknown field of a card as it was.

## Tasks

### Phase 1 — Cards on the server

- [x] Complete initial implementation
  - New `server/resource/schemas/card.schema.json`: `name` (non-empty string), `type` string, `traits` string array, `stats` array of `{ name: string, text: string, action?: one of ACTION_COSTS, newline?: boolean, hr?: boolean }`, `description`, `illustration`, `fullFrameImage` strings; extra properties allowed (kept).
  - New `public/js/shared/card-format.mjs` (runs on both sides): `ACTION_COSTS` (`single`, `double`, `triple`, `free`, `reaction`, and the old `turn` read as `triple`), `cardHp(card)`, `cardStat(card, name)` (the text of the first stat line with that name, case-insensitive), `cardLevel(card)` (the number at the end of `type`, e.g. `Cleric 2` → 2), `cardSlug(name)`.
  - New `server/features/cards/sanitizer.mjs`: `sanitizeCard(body)` validates with the schema, trims `name`, drops empty traits, keeps extra fields; `CardError` (400).
  - New `server/features/cards/service.mjs` `createCardLibraryService({ campaign })` using `createCampaignDataFile(campaign, 'cards')`: `list()` (every entry of `cards` that has a name, sorted by name, each `{ ...card }`), `get(name)` (404 `CampaignPathError` when missing), `save(card, { originalName })` (replace the entry named `originalName ?? card.name`, or add it; 409 when the new name belongs to another card; keeps the entry's unknown fields), `remove(name)` (404 when missing). Names match case-insensitively.
  - New `server/features/cards/router.mjs`: `GET /api/campaign/cards`, `GET /api/campaign/cards/one?name=`, `PUT /api/campaign/cards?name=` (body is the card; `name` query is the card being replaced, empty for a new one), `DELETE /api/campaign/cards?name=`. Mounted in `server/server.mjs`.
  - Tests: `server/features/cards/service.test.mjs` (lists sample-shaped cards; save adds, replaces, renames and refuses a taken name; remove; keeps other data.json keys and unknown card fields; refuses an unreadable data.json); `server/features/cards/router.test.mjs` (each route and its errors); `public/js/shared/card-format.test.mjs` (HP, level, stat lookup).
  - `docs/server.md`: the card routes. New `docs/cards.md` with the card format.

## Notes

- **Replaced by `card-entry-format.md` (2026-12-16):** the `data.json` storage, `card.schema.json` and the stat-line shape below are gone; cards are one file each in the rules entry format.

## Implementation Details

- **Card shape** (old app, `pf2e-drakonis-data/shadow-of-ashes/data.json`):

  ```json
  {
    "name": "Dagon",
    "type": "Cleric 2",
    "traits": ["Medium"],
    "stats": [
      { "name": "Perception", "text": "+8; darkvision" },
      { "name": "AC", "text": "15", "hr": true },
      { "name": "HP", "text": "28", "newline": true },
      {
        "name": "Melee",
        "action": "single",
        "text": "Warhammer +9 1d6+4 B",
        "newline": true
      }
    ],
    "description": "",
    "illustration": "card-illustrations/dagon.png"
  }
  ```

  `newline` starts the stat on a new line; `hr` draws a rule above it. `text` may hold `**bold**`, `*italic*` and `[single]`-style action glyphs.
