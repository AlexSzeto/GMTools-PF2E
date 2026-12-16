---
version: 1
id: 'player-management'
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
order: 'g0'
---

# Player Management

## Goal

The GM keeps the party in DM Tools: each player character's name, class, level, HP, AC, perception and saves, and the party level, in a Party panel. The initiative tracker adds the party from here.

## Stories

## Tickets

## Notes

- **Release 5 (Combat), feature 2 of 4.** From the release plan: "player-management: a full-sized panel for the party (name, class, HP, perception and so on)." Stacks on `reference-cards`.
- **Planned stories** (written when the feature starts): `party-data` (the party in the campaign's `data.json` as `party: { level, members }`, server routes), `party-panel` (a Party panel from the top menu: one row per character, add, remove, edit in place, party level), `party-import` (a character from a Pathbuilder export, reusing `pathbuilderToCard`'s numbers).
- **Panel kind:** the plan says full-sized. Since Alex's 2026-12-15 change, special panels spawn floating with dock and float buttons, so the Party panel is a column view that opens floating and can be docked where there is more room.
- The old app kept players in a separate `players/<group>/data.json` (`characters`, `partyLevel`, `ledger`). The ledger (treasure) was dropped from the plan.
