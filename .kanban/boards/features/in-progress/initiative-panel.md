---
version: 1
id: 'initiative-panel'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-16T04:29:39Z'
modified: '2026-12-16T04:29:39Z'
completedAt: null
labels: ['story']
attachments: []
order: 'h2'
metadata:
  feature: 'initiative-tracker'
---

# Initiative Panel

## Goal

The GM runs combat from an Initiative panel: who acts when, whose turn it is, the round, HP with damage and healing, notes, and the uses each creature has left.

## Tasks

### Phase 1 — The Initiative panel

- [x] Complete initial implementation
  - New `public/js/app-ui/combat/` (`combat-api.mjs` with fetch, save and watch; `initiative-panel.mjs`; `index.mjs` with `combatFor`): an `initiative` column view that floats from the top menu **Initiative**, like the other special panels.
  - Toolbar (`PanelActions`): **Add row**, **Sort**, **Start** (sorts, round 1, first entry's turn) or, during combat, **Previous** and **Next turn**, and **End combat** (asks first). The round shows while combat runs.
  - A row per entry: the turn marker, name, initiative, HP and max HP, a damage or healing amount with **Damage** and **Heal** buttons, notes, the uses as checkboxes, move up and down, **Make current turn**, and remove. A row with a `card` gets a button that floats the card. Numbers save when a field loses focus; buttons save at once.
  - Every change goes to `PUT /api/combat`; the panel follows `/api/combat/events`, so a second window stays in step. Errors show in `ErrorPanel`.
  - Tests: start sorts and marks the first turn, next turn wraps and counts rounds, damage and heal, ticking a use, end combat keeps PCs, a change from the stream shows.
- [x] A click on the name shows the row's card in the Card Grid
  - `public/js/app-ui/combat/initiative-panel.mjs`, the name cell: a left click on the name shows the row's card in the Card Grid (`openCard`, for a row with `card`) or its library stat block (`openRules`, for a row with `rules`), for NPCs and PCs alike. A row with neither does nothing on a click (and does not jump the turn). The name looks as before: an NPC's name keeps the label box (`EditLabel`), a PC's stays plain (`label static`, now a button so it can be clicked). Its tooltip and accessible name say what a click does ("Show Abyssal Hound's homebrew", "Show Goblin Warrior's stat block"); a name with nothing to show has none.
  - Renaming an NPC is only in the row's right-click menu (and the row menu button): **Rename**, as now.
  - Tests in `public/js/app-ui/combat/initiative.test.mjs`: a click on a carded NPC's name and on a PC's name puts the card in the Card Grid; a click on a plain NPC's name changes nothing and opens no field; renaming goes through the row menu's Rename (the existing rename and "click on the name leaves the turn" tests are switched to it).
  - Docs: `docs/combat.md`, the Initiative panel's name column.
- [x] The name is a dotted-underline button
  - `public/js/app-ui/combat/initiative-panel.mjs`: a name that shows something on a click (NPC or PC) is drawn like the condition and Items/Spells buttons: dotted underline in the secondary text colour, solid and the text colour on hover or keyboard focus, pointer cursor, no hover box (class `show` on the label). It keeps the label's padding and transparent border, so it still lines up with the second line. A name with nothing to show stays plain text with no underline.
  - Test in `public/js/app-ui/combat/initiative.test.mjs`: a carded name's computed `text-decoration-style` is dotted with a pointer cursor; a name with nothing to show has no underline.
  - Docs: `docs/combat.md`, the Name bullet.
