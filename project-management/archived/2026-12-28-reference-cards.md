# Reference Cards

Completed 2026-12-28 · branch `release-5-redesign` (Release 5, feature 1 of 4; with `player-management`, `initiative-tracker` and `rules-reference`)

## Goal

The GM keeps stat blocks for the campaign's creatures and NPCs, called **homebrews** in the app, and pulls them up at the table. A `card:` link in a document shows the homebrew as a condensed card and floats it on a click. One visual editor makes or changes a homebrew, from the GM Core creature-building tables with a road map, or from a Pathbuilder export. Creatures can be shown Elite or Weak. Homebrews and rules entries share one stat block, one card size and the Card Grid.

## What shipped

- **Story** — Card Library: the server listed, saved, renamed and deleted the campaign's cards (first in `data.json`, then replaced by Cards as Rules Entries).
- **Story** — Card Panels and Links: `card:` links, the stat block view, the card's actions, and a Cards panel (later folded into Search).
- **Story** — Card Editor: a form editor working on a draft and saving on Save only (later replaced by the visual editor).
- **Story** — Creature Builder: GM Core creature-building tables with road map presets, and Pathbuilder 2e JSON import, filled a card's numbers.
- **Story** — DC Panel: DCs by level, proficiency or spell rank with difficulty and rarity adjustments. It was removed later in the release (see the release summary).
- **Story** — Cards as Rules Entries: a card became a creature in the rules entry format, one `cards/<slug>.json` per card, sharing the library's stat block.
- **Story** — Visual Card Editor: the card edited as it looks, every value a clickable slot, with GM Core tiers and rolls beside the numbers.
- **Story** — One Card Editor, Playing-Card Panels and Counted Joins: the visual editor became the only editor, card panels became 350 × 490, and Add to combat became Join encounter with a count.
- **Story** — Monster Adjustments: Elite and Weak versions of a creature, chosen by clicking its name, carried in the target path as `?adjustment=`.
- **Story** — Homebrew Road Map: the road map a homebrew was built with is saved and shown again.
- **Story** — Card illustrations use the image picker and image actions: the editor picks illustrations with the Images picker, and the banner has the shared image click, right-click and drag.
- **Story** — Card Grid: a panel that holds cards in a grid, rearranged by dragging.
- **Story** — Card links in documents show as condensed cards: a homebrew or rules link alone on its line draws a condensed card.
- **Story** — Card link previews on hover: hovering a card or rules link shows its condensed card in the tooltip.
- **Polish** — Narrow Card Columns: cards and rules entries open 350px wide.
- **Polish** — Smaller Cards: every font size in a card dropped one step.
- **Polish** — Capitalized Card Traits: trait lines in capitals, as in the editor.
- **Polish** — Dragging a card out to float skips the snap-back.
- **Polish** — Grid cards: a close button, actions on right-click.
- **Polish** — Cards float by default: opening a card floats it; only Open in the Card Grid, a drop or Dock puts it in the grid.
- **Polish** — Cards open at the cursor: a clicked card floats beside the pointer, kept on screen.
- **Polish** — Condensed cards show eight lines of description.
- **Polish** — Party cards fill the panel; link cards share a line.
- **Defect** — Pathbuilder import: right traits, nothing dropped (ancestry is the trait, a versatile heritage too; equipment, focus spells, rituals, feat choices and senses kept; a real export is a test fixture).

## Notable decisions

### Storage and format

- **A homebrew is a rules entry.** Alex dropped the old `data.json` card list and its format on 2026-12-16 with no legacy reader. Cards are `cards/<slug>.json` in the campaign, in the same entry format as the library's creatures. Library creatures and homebrews therefore share `CreatureBlock`, and **Make a homebrew** copies a library creature.
- **"Homebrew" is a label only.** Ids, the `card:` scheme, routes, view kinds and folders keep "card", so saved documents and layouts keep working.
- **The visual editor saves final numbers only.** Tiers and rolls live while the editor is open. Only the road map's name is saved, so a reopened homebrew shows the map it was built from with every tier at None.
- **Pathbuilder** stores proficiency as twice the rank. `docs/pathbuilder.md` maps every field, including the ones the card does not use.

### Elite and Weak

- `adjustCard` applies GM Core's adjustments: level, ±2 to the numbers and to every `DC <n>` in ability text, damage ±2 on strikes and offensive abilities, and HP by level band. The ±4 for limited-use abilities is not detected; Alex chose the smaller change everywhere.
- **The adjustment lives in the target path** (`Gannandorf?adjustment=elite`), like a rules link's `?rank=`. Link actions, saved layouts and document links all carry it with nothing extra.

### Where cards appear

- Cards and rules entries are 350 × 490 (a playing card's 5:7) wherever they float.
- The Card Grid first was where every opened card went. Later the same day Alex reversed that: **cards float by default**, opened beside the pointer (`click-point.mjs`: the last pointer click in the past second, fitted to the viewport), or in the old cascade when opened from the keyboard. The grid is for cards put there on purpose.
- A grid card has no header: its corner has a close button, and its actions are on right-click.

### Condensed cards

- A link alone on its line is a condensed card; several such links on one line, separated only by spaces, commas or semicolons, sit side by side (`cardLinks`). A link inside a sentence stays a link, with its condensed card as a hover preview.
- Condensed cards are 200px wide and show eight lines of description; tables in them show two columns and two rows plus "..." cells. The Party panel's members are the exception: they fill the panel.

## Deferred / descoped

- **Card printer and treasure budgets** from the old tool were dropped by the release plan.
- **Full rule excerpts** (`full-rule-excerpts`): an experiment that showed a Rule-kind entry's whole description in condensed cards. Alex judged it a failure; it was reverted (`02f197f`) and replaced by the eight-line limit for every kind.
- **The DCs panel** shipped and was then removed; the Rulebook's GM Screen entry covers the DC tables.
