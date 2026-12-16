---
version: 1
id: 'reference-cards'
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
order: 'f0'
---

# Reference Cards

## Goal

The GM keeps stat cards for the creatures and NPCs of a campaign and pulls them up at the table. A `card:` link in a document floats the card over the columns, a Cards panel lists and filters every card, and a card editor makes or changes one: by hand, from the GM Core creature-building tables with a road map preset, or from a Pathbuilder export. A DC panel gives level, simple and spell rank DCs with difficulty and rarity adjustments.

## Stories

- [ ] `card-library.md` — Card Library
- [ ] `card-panels-and-links.md` — Card Panels and Links
- [ ] `card-editor.md` — Card Editor
- [ ] `creature-builder.md` — Creature Builder
- [ ] `dc-panel.md` — DC Panel

## Tickets

## Notes

- **Release 5 (Combat), feature 1 of 4.** From Alex's release plan (tentative), as relayed on 2026-12-16: "reference-cards: floating card preview from links, link actions that add a card to combat, and a reference card creator and editor. The creator absorbs the old creature creator (GM Core level tables, road map presets, Pathbuilder JSON import) and the DC tables (level, simple and spell rank DCs with difficulty and rarity adjustments)." Features 2 to 4 (`player-management`, `initiative-tracker`, `rules-reference`) stack on this branch.
- **Add to combat** is part of the plan's sentence, but there is no combat to add to until `initiative-tracker`. That feature registers the card link action and the card panel's button; this one leaves room for it.
- **Storage: the old shape, in place.** Cards stay in the campaign's `data.json` `cards` list exactly as the old app wrote them (`name`, `type`, `traits`, `stats` lines with `newline`, `hr` and `action`, `description`, `illustration`, `fullFrameImage`), so the 50 cards of the sample campaign work at once. A card is named by its `name`, as the old app's references did.
- **Links:** `[Dagon](card:Dagon)`, a `card:` scheme with the card's name URL-encoded. It mirrors the `rules:` scheme the Foundry feasibility report drafted for rules entries.
- **Panels follow the current UI rules:** the Cards panel and a card opened from a link float like the other special panels (fixed size, dock and float buttons); the editor opens docked beside, because it needs room; the DCs panel floats too; pickers and the builder and import tools are modals; no pills (traits are plain text); errors use `ErrorPanel`.
- **Running at the same time:** Alex is reworking the Sound section's looks on main. This feature stays out of `public/js/app-ui/sound/` and the music and brew server files. Shared code it touches: `documents/document-renderers.mjs` (one hook for link schemes) and `server/server.mjs` (one router).
- **Dropped from the old tool, as the release plan says:** the card printer and treasure budgets.
