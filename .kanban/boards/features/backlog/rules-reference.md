---
version: 1
id: 'rules-reference'
boardId: 'features'
status: 'backlog'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-16T04:04:55Z'
modified: '2026-12-16T04:04:55Z'
completedAt: null
labels: ['feature']
attachments: []
order: 'g2'
---

# Rules Reference

## Goal

The GM looks up rules at the table: a search over spells, conditions, actions and other rules entries, rule cards that open in a column or float from a `rules:` link, with Archives of Nethys as a fallback link.

## Stories

## Tickets

## Notes

- **Release 5 (Combat), feature 4 of 4.** From the release plan: "rules-reference: rules search and rule cards (the old app turned Foundry spell JSON into cards and fell back to Archives of Nethys links). The data source is decided at grooming." Stacks on `initiative-tracker`.
- **Data source: Alex's decision.** The Foundry PF2e feasibility report (2026-12-14) recommends translating the Foundry pf2e system's pack JSON into our own entry format at import time, with AoN only as a reference link. Grooming waits for Alex's answer.
