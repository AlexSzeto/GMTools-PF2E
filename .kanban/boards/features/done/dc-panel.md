---
version: 1
id: 'dc-panel'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-16T04:04:55Z'
modified: '2026-12-28T20:11:16.201Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVV'
metadata:
  feature: 'reference-cards'
---

# DC Panel

## Goal

The GM finds a DC fast: by level, by proficiency (simple DCs) or by spell rank, adjusted for difficulty and rarity, from a **DCs** entry in the top menu.

## Tasks

### Phase 1 — The DCs panel

- [x] Complete initial implementation
  - `public/js/shared/gm-core-tables.mjs`: `LEVEL_DC` (0 to 25), `SIMPLE_DC` (untrained 10 to legendary 40), `SPELL_RANK_DC` (1 to 10), `DIFFICULTY_ADJUSTMENTS` (incredibly easy −10 to incredibly hard +10), `RARITY_ADJUSTMENTS` (common 0, uncommon +2, rare +5, unique +10); `dcFor({ basis, value, difficulty, rarity })`.
  - New `public/js/app-ui/cards/dc-panel.mjs`: a floating panel (column view `dcs`, top menu **DCs**, like the Cards panel, so it can stay open or be docked during play; special panels float since split rows reintroduced floating panels): Basis (`Select`: level, proficiency, spell rank), the value (`Select` of levels, proficiencies or ranks), Difficulty and Rarity (`Select`s, default moderate and common), the DC in large text, and the whole table for the chosen basis below it with the current row marked in bold. The last choices are kept in `localStorage` (`gmtools.dcs`).
  - Tests: `dc-panel.test.mjs` (level 5 hard uncommon is 20+2+2=24; switching basis; table marks the row).
