---
version: 1
id: 'rules-reference'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-16T04:04:55Z'
modified: '2026-12-16T06:01:33.576Z'
completedAt: null
labels: ['feature']
attachments: []
order: 'h4V'
---

# Rules Reference

## Goal

The GM looks up rules at the table: a search over spells, conditions, actions, effects, creatures and the GM Screen rules, entries that float from a `rules:` link or open in a column, and creatures that become reference cards. The data is the Foundry VTT pf2e system's, imported into our own JSON format that the GM can edit by hand.

## Stories

- [ ] `rules-import.md` — Rules Import
- [ ] `rules-library.md` — Rules Library Server
- [ ] `rules-panels.md` — Rules Links and Panels
- [ ] `rules-items-and-bestiaries.md` — Rules Items and Bestiaries

## Tickets

## Notes

- **Release 5 (Combat), feature 4 of 4.** From the release plan: "rules-reference: rules search and rule cards (the old app turned Foundry spell JSON into cards and fell back to Archives of Nethys links). The data source is decided at grooming." Stacks on `initiative-tracker`.
- **Data source (Alex, 2026-12-16):** the Foundry pf2e system's packs, translated into our own entry format at import time, kept as JSON files Alex can edit by hand, with full-text search. Plan accepted the same night.
- **Scope now:** conditions, spells, actions, spell effects, Monster Core 1 and 2, NPC Core and the GM Screen rules. More bestiaries, equipment and feats wait for a talk with Alex.
- **Items and every bestiary (Alex, 2026-12-28):** all equipment and every other Actor pack's creatures are imported, and item names on creatures, cards and the tracker link to the item entry (`rules-items-and-bestiaries`). Feats and hazards still wait.
- **Where:** `rules.rulesRoot` outside every campaign; on Jarvis `/mnt/ai/gmtools-rules`, shared by the worktrees and in the nightly backup.
- **Not in this feature:** Archives of Nethys fallback links (the library covers what the old app linked out for).
