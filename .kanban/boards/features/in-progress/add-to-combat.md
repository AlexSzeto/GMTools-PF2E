---
version: 1
id: 'add-to-combat'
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
order: 'h3'
metadata:
  feature: 'initiative-tracker'
---

# Add to Combat

## Goal

A card joins combat in one click, with its HP and the uses it has; the party joins with one button.

## Tasks

### Phase 1 — Cards and the party into combat

- [x] Complete initial implementation
  - `combat/index.mjs` registers an **Add to combat** link action for `card:` targets (it shows in a card link's right-click menu and as a button in the card panel): it loads the card and adds an NPC entry with HP and max HP from the card's HP line, Perception in the notes, `usesFromCard`, and `card` set; a second copy gets a number.
  - Initiative panel: **Add party** adds each party member not already in combat as a PC entry (HP and max HP from max HP, Perception in the notes, `card` from the member); **Roll for NPCs** rolls d20 + Perception for NPC entries without an initiative (Perception from the card).
  - The Initiative panel opens (floating) if it is not open when something is added.
  - Tests: adding a card from its link menu, duplicates numbered, a card without HP still joins (HP blank), Add party skips members already in, Roll for NPCs.
