# Initiative Tracker

Completed 2026-12-28 · branch `release-5-redesign` (Release 5, feature 3 of 4)

## Goal

The GM runs combat in DM Tools: an Initiative panel fed by homebrews, library creatures and the party, with initiative order, turns and rounds, HP, conditions, and the items and spells each creature has left. The players' screen shows the turn order without HP or notes, and combat survives a reload.

## What shipped

- **Story** — Combat State: combat lives on the server (GM data's `combat`), the same in every GM window, with its own stream for the players' screen.
- **Story** — Initiative Panel: who acts when, the turn and the round, HP with damage and healing, notes, and uses.
- **Story** — Add to Combat: a homebrew or library creature joins in one click with its HP and uses; the party joins with one button.
- **Story** — Turn Order on the Player Display: the players' screen shows the order and whose turn it is.
- **Story** — Conditions in the Tracker: conditions with values on each row, raised, lowered or removed from their own menu, each opening its rules entry.
- **Story** — Tracker Uses in Popup Panels: Items and Spells links open popup panels of counted stacks, spells grouped by rank.

## Notable decisions

- **Changes from the old app:** uses are counted down rather than deleted, so a mistake can be undone; cantrips and at-will or constant spells are not tracked; a second copy of a creature is numbered (`Abyssal Hound 2`); the players' screen gets the order without HP or notes, from its own stream.
- **Join encounter** (renamed from Add to combat) takes a count, up to 20 at once; a combat holds at most 100 entries.
- **A library creature in combat** records its library id as `rules` instead of a homebrew, and its uses come from its items and spells.
- **Conditions are reminders.** Nothing changes the row's numbers; applying conditions automatically is a later idea.
- **Popup layer stack.** The uses panels, their context menus and the number prompt share one stack of layers and one outside-click listener: the deepest popup containing a click decides what is outside, and only the popups above it close. Any new anchored popup should join the stack.
- **Old saved combats** are cleaned when read or written by `dropRetiredCombatFields`, which is where combat drops fields from earlier builds; no versioned migration was needed.
- A click on a name, a condition or a use floats its card or rules entry beside the pointer.

## Deferred / descoped

- Applying condition effects to the numbers automatically.
