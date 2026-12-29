# Player Management

> **Context (2026-12-28):** part of what this summary describes was replaced in Release 6; see [README.md](README.md#replaced-implementations).

Completed 2026-12-28 · branch `release-5-redesign` (Release 5, feature 2 of 4)

## Goal

The GM keeps the party in DM Tools: a Party panel with the party level and two lists, PCs and NPCs, each member a condensed homebrew card with its HP, AC, Perception and saves. A Pathbuilder export makes a PC in one step, and the initiative tracker adds the party from here. The players' screen shows the encounter.

## What shipped

- **Story** — Party Data: the party in the campaign's `data.json` as `party: { level, members }`, with server routes.
- **Story** — Party Panel: a Party panel from the top menu with the party level and members changed in place.
- **Story** — Party Import: a Pathbuilder 2e export joins the party and can be kept as a homebrew.
- **Story** — Party panel update (roster): PCs and NPCs as condensed homebrew cards; every member tied to a homebrew, joining by drag, reordering by drag, leaving when its homebrew is deleted.
- **Story** — Encounter view on the player display: during an encounter the players' screen darkens, hides the portraits and shows a large turn order; the GM's panel shows the screen as a 16:9 miniature.

## Notable decisions

- **A member is tied to a homebrew.** Only `id`, `name`, `kind` and `card` are stored. Class, level, HP, AC, Perception and saves are resolved from the homebrew on every read and never stored, so editing the homebrew updates the party.
- **PC or NPC.** A PC's name is its homebrew's. An NPC (companion, hireling) has its own party name, which its initiative row uses, while its homebrew keeps the creature's name.
- **Old members** made before the roster keep their stored numbers until the GM ties them to a homebrew with **Make a homebrew**. Nothing is converted without a click.
- **The party shares one level**, as in the old app. Current HP and conditions belong to combat, not the party.
- **Panel kind:** the release plan said full-sized; since 2026-12-15 special panels float with Dock and Float, so the Party panel is a column view that opens floating.
- **Encounter view:** the display state is hidden, not changed, during an encounter, so the portraits come back when it ends.
- Party members' condensed cards fill the panel's width (reversing, for the Party panel only, the one-width rule for condensed cards).

## Deferred / descoped

- The old app's treasure ledger was dropped from the plan.
