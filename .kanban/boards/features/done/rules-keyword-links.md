---
version: 1
id: 'rules-keyword-links'
boardId: 'features'
status: 'done'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-27T21:40:00Z'
modified: '2026-12-28T20:11:16.994Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV'
---

# Rules Keyword Links

## Goal

A keyword in a card's or rules entry's trait line can link to a chosen rules entry instead of the `trait/<name>` entry it would link to by default. The choices are a table in config, so they survive a re-import of the rules library. It starts with the six sizes (Tiny, Small, Medium, Large, Huge, Gargantuan), which link to "Size and Reach".

## Tasks

- [x] Complete initial implementation
  - `server/resource/schemas/config.schema.json`, `rules`: add `keywordLinks`, an object of keyword → entry id (string values), whose default maps `Tiny`, `Small`, `Medium`, `Large`, `Huge` and `Gargantuan` to `rule/gm-screen/size-and-reach`. Add it to the `rules` default too, and to the description.
  - `server/config.default.json`, `rules`: the same `keywordLinks` table.
  - `server/features/rules/router.mjs`: `createRulesRouter({ library, keywordLinks = {} })` serves `GET /api/rules/keyword-links` with the table. It answers even before the library is imported. `server/server.mjs` passes `config.rules.keywordLinks`.
  - `public/js/app-ui/rules/rules-api.mjs`: a `keywordLinks` store (`{}` until loaded) and `loadKeywordLinks()`, which fetches the table once; a failure logs a warning and leaves `{}`.
  - `public/js/app-ui/rules/entry-block.mjs`: `keywordHref(word, table)` finds a keyword case-insensitively, with hyphens read as spaces and surrounding space ignored, and returns its entry id or null.
  - `public/js/app-ui/rules/entry-block.mjs`: `traitHref(trait, table = {})` returns `keywordHref(trait, table)` when there is one, else `trait/<slug>` as now. `TraitLinks` reads the `keywordLinks` store, calls `loadKeywordLinks()` on mount, and passes the table.
  - The review copy on port 3293: add the same table to its `server/config.json` (backed up to `/mnt/ai/scratch/` first), so it is there to edit.
  - Tests:
    - `server/features/rules/router.test.mjs` (new): `GET /api/rules/keyword-links` returns the table it was given, with no library imported.
    - `public/js/app-ui/rules/rules.test.mjs`: `keywordHref` matches `medium`, `Medium` and `MEDIUM`, and returns null for an unknown word; `traitHref('Large', table)` gives the mapped entry and `traitHref('undead', table)` still gives `trait/undead`; a creature's stat block links its size to `rule/gm-screen/size-and-reach` once the table loads.
    - `server/core/config.test.mjs`: `config.default.json` maps the six sizes to Size and Reach; a config whose `rules` has no `keywordLinks` comes out of `sanitize` with the six size rows, and a config with its own table keeps it unchanged.
  - Docs: `docs/rules.md` gains a "Keyword links" section and the route in its table. (`docs/server.md` does not list `rules` fields, so it is unchanged.)
  - `clearSummaries()` in `rules-api.mjs` also forgets the loaded table, so a test or an import starts fresh.

## Implementation Details

- **Keyword**: a word as it appears in a trait line (a creature's size, rarity and traits, or an entry's traits). Only trait lines use the table for now; running text is not scanned.
- **Why config**: the rules entries are generated from Foundry VTT by `npm run rules:import`, so a link added to an entry file would be lost at the next import. The table lives outside the library.
- **Why the schema default**: `loadConfig` sanitizes `config.json` against the schema, which fills a missing `rules.keywordLinks` with the default table. An existing `config.json` therefore gets the sizes with no migration, and a config migration must not add authored entries anyway.
- A keyword whose entry is missing from the library shows struck through, like any rules link to a missing entry.
