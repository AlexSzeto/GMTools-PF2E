---
version: 1
id: 'initiative-tracker'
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
order: 'g1'
---

# Initiative Tracker

## Goal

The GM runs combat in DM Tools: an Initiative panel fed by reference cards and the party, with initiative order, turns and rounds, HP and the consumables and spells each creature has left. The players' screen shows the turn order, and combat survives a reload.

## Stories

## Tickets

## Notes

- **Release 5 (Combat), feature 3 of 4.** From the release plan: "initiative-tracker: a full-sized initiative panel fed by reference cards and the party. Adding a card pulls out its HP, consumables and spells to track, the turn order shows on the player display, and combat state survives a reload." Stacks on `player-management`.
- **Planned stories:** `combat-state` (combat in GM data with a server route and an event stream, like the player display), `initiative-panel` (rows, roll initiative from Perception, sort, start, next turn, round count, end combat, HP damage and healing, notes), `add-to-combat` (the card link action and button, Add party; HP, consumables from Items and spell uses from Spells pulled out to tick off), `initiative-on-player-display` (turn order on `/player`, NPCs grouped as in the old app).
- **Panel kind:** a column view that opens floating like the other special panels (see `player-management`'s note).
