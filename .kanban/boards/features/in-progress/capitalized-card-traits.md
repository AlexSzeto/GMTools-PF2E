---
version: 1
id: 'capitalized-card-traits'
boardId: 'features'
status: 'in-progress'
priority: 'low'
assignee: null
dueDate: null
created: '2026-12-27T23:00:00Z'
modified: '2026-12-27T23:00:00Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'z6'
---

# Capitalized Card Traits

## Goal

A card view's traits line shows its traits in capitals, as the visual card editor does ("RARE, MEDIUM, UNDEAD"), even where a trait is a link to its rules entry.

## Tasks

- [x] Complete initial implementation
  - `public/js/app-ui/rules/entry-block.mjs`, `statBlockClass`: the `.traits` line's link buttons (`RulesLink` renders a `button`) inherit the line's `text-transform` and `letter-spacing`. A browser resets `text-transform` on buttons, which is why linked traits showed in their stored case while plain ones were capitalized.
  - Test in `public/js/app-ui/cards/stat-block.test.mjs`: the stylesheet holds a `.traits button` rule that sets `text-transform: inherit`. Only buttons are covered, so the visual editor's lowercase "add trait" blank slot (a span) stays lowercase.

## Implementation Details

- Applies to every block drawn with `statBlockClass`: reference cards (`CreatureBlock`), rules entries (`EntryBlock`) and the visual card editor. Ability and strike traits in brackets are not in the traits line and are left as they are.
