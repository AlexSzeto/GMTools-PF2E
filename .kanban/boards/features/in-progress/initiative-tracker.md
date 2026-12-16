---
version: 1
id: 'initiative-tracker'
boardId: 'features'
status: 'in-progress'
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

- [ ] `combat-state.md` — Combat State
- [ ] `initiative-panel.md` — Initiative Panel
- [ ] `add-to-combat.md` — Add to Combat
- [ ] `turn-order-display.md` — Turn Order on the Player Display
- [ ] `tracker-conditions.md` — Conditions in the Tracker

## Tickets

## Notes

- **Release 5 (Combat), feature 3 of 4.** From the release plan: "initiative-tracker: a full-sized initiative panel fed by reference cards and the party. Adding a card pulls out its HP, consumables and spells to track, the turn order shows on the player display, and combat state survives a reload." Stacks on `player-management`.
- **Stories:** `combat-state`, `initiative-panel`, `add-to-combat`, `turn-order-display`.
- **Old app:** `components/initiative-tracker.js` (list of name, PC flag, HP, max HP, initiative, notes, consumables; Sort, Add, Start, Next, End; End removed NPCs after 3 seconds) and `dm-screen.js` `addCharacterToInitiative` (HP from the card's HP line, consumables from Items and from each `**rank**` group of Spells, `name (2)` counted twice). Combat lived in a cookie and the session file.
- **Changes from the old app:** uses are ticked off rather than deleted, so a mistake can be undone; cantrips and at-will or constant spells are not tracked; a second copy of a card gets a number (`Abyssal Hound 2`); the players' screen gets a turn order without HP or notes, from its own stream.
- **Shared code:** `gm-data.schema.json` gains a `combat` property (like `display`); the players' screen (`player-screen.mjs`) shows the turn order.
- **Panel kind:** a column view that opens floating like the other special panels (see `player-management`'s note).
