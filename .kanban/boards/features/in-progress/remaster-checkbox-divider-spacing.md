---
version: 1
id: 'remaster-checkbox-divider-spacing'
boardId: 'features'
status: 'in-progress'
priority: 'low'
assignee: null
dueDate: null
created: '2026-12-30T01:34:47Z'
modified: '2026-12-30T01:34:47Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'a0VVb'
metadata:
  feature: 'parchment-theme'
---

# Remaster Checkbox and Divider Spacing

## Goal

Rules search's "Remaster only" filter is a checkbox rather than a toggle, and the bars between columns (and between the rows of a split column) keep their width but stand a little apart from the panels beside them.

## Tasks

### Phase 1 — Checkbox and divider spacing

- [x] Complete initial implementation
  - `public/js/app-ui/rules/rules-search.mjs`: the "Remaster only" field (`#<prefix>-remaster`) is a custom-ui `Checkbox` (size small) instead of a `ToggleSwitch`, with the same checked state and handler.
  - `public/js/app-ui/workspace/columns.mjs`: `Divider` (between columns) and `RowDivider` (between the rows of a split column) go from `flex: 0 0 8px` to `flex: 0 0 4px; margin: 2px`, so each still takes 8px but its hover and drop highlight is 4px wide with 2px of space on each side.
  - Test in `public/js/app-ui/rules/rules.test.mjs`: the Remaster only field is a checkbox (`input[type=checkbox]`, no switch role) and unchecking it searches without `remaster`.
  - Checked in the Light, Dark and Parchment themes on the review server.
- [x] Center the Remaster only checkbox on the Kind field
  - Alex (2026-12-30): "Looks like both the toggle and checkbox has the same alignment issue. Keep the checkbox for \"Remaster only\", but add an 8px bottom margin to it for it to center align with the input next to it."
  - `public/js/app-ui/rules/rules-search.mjs`: the checkbox sits in a wrapper with an 8px bottom margin (`data-remaster`), so in the bottom-aligned row it centres on the Kind select.

## Implementation Details

Alex (2026-12-30): "Tiny polish: change the Rules search \"Remaster only\" input from a toggle to a checkbox, and change the separator's style to flex-basis:4px; margin:2px; which should preserve its current width but add space between it and other panels."

"The separator" is read as the column divider (`role="separator"`), the bar between panels; the row divider is the same control turned sideways, so it gets the same spacing.
