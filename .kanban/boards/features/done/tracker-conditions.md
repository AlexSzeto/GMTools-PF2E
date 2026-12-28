---
version: 1
id: 'tracker-conditions'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-16T06:01:33Z'
modified: '2026-12-28T20:11:17.240Z'
completedAt: null
labels: ['story']
attachments: []
order: 'a0VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV'
metadata:
  feature: 'initiative-tracker'
---

# Conditions in the Tracker

## Goal

The GM puts conditions on combat rows: Frightened 2, Prone, with a note of what they do to the numbers, lowered or removed with one click, each opening its rules entry.

## Tasks

### Phase 1 — Conditions in the Tracker

- [x] Complete initial implementation
  - `gm-data.schema.json`: combat entries gain `conditions` (`{ id, value }`, up to 30); uses gain an optional library `id`.
  - `combat-format.mjs`: `setCondition`, `lowerCondition`, `removeCondition`, `conditionHref`.
  - New `public/js/app-ui/combat/conditions.mjs`: the conditions line (links, modifier note, **Lower**, **Remove**, **Add condition**) and the condition picker (modal, filter, value).
  - `rules-format.mjs`: `modifierText` from the Foundry modifiers.
  - Uses from the library get an info button that floats the entry.
  - Tests in `initiative.test.mjs`, the combat router's, `combat-format` and `rules-format`.

## Notes

- The modifier note is a reminder; nothing changes the row's numbers. Applying conditions automatically is a later idea.
