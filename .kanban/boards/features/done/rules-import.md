---
version: 1
id: 'rules-import'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-16T06:01:33Z'
modified: '2026-12-28T20:11:16.915Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'rules-reference'
---

# Rules Import

## Goal

One command turns the Foundry VTT pf2e system's data into the rules library: one JSON file per entry, in our own format, that the GM can edit by hand and that a later import does not overwrite.

## Tasks

### Phase 1 — Rules Import

- [x] Complete initial implementation
  - New `scripts/rules-import.mjs` (`npm run rules:import`): fetches the Foundry pf2e repository at `rules.foundryRef` into `server/temp/foundry` with git (or reads `--from`), maps each pack and writes `rules.rulesRoot` (or `--to`). `--dry-run` writes nothing.
  - `server/features/rules/import/`: `foundry-index.mjs` (pack reading), `mappers/` (spells, conditions, actions, effects, traits, creatures, the GM Screen journal), `html-to-markdown.mjs`, `enrichers.mjs` (`@UUID`, `@Damage`, `@Check` and inline rolls to links and roll keys), `bind-prose.mjs`, `library-writer.mjs`.
  - Packs: conditions, spells, actions, spell effects, Monster Core 1 and 2, NPC Core, the GM Screen rules. About 5,400 entries.
  - `_import/`: `manifest.json` (what was written and its hash), `aliases.json` (old ids and legacy names), `report.md` (counts, skips, warnings). A file whose hash changed since the last import is a hand edit: it is kept, and Foundry's version is written beside it as `<slug>.foundry.json`.
  - Tests with real Foundry files as fixtures (`import/fixtures/`).
  - `docs/rules.md`.

## Notes

- The pin (`rules.foundryRef`) is a commit, so an import is repeatable; updating is changing the pin and importing again.
- No Paizo text is committed; each install builds its own library. The fixtures are a handful of Foundry files (Apache 2.0) for the tests.
