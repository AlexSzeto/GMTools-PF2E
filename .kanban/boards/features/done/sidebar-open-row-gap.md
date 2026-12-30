---
version: 1
id: 'sidebar-open-row-gap'
boardId: 'features'
status: 'done'
priority: 'low'
assignee: null
dueDate: null
created: '2026-12-30T00:25:41Z'
modified: '2026-12-30T04:00:19.811Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'a0VVVVVV'
metadata:
  feature: 'parchment-theme'
---

# Sidebar Open Row Gap

## Goal

In the documents sidebar, documents that are open in a column are highlighted. When two open documents sit next to each other, their highlights stay visibly separate.

## Tasks

### Phase 1 — Gap between rows

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/file-browser.mjs` (`GroupList`): each group's document list is a column with a 1px gap between rows, so adjacent highlighted (open) rows show a sliver of the sidebar between them.
  - Test in `public/js/app-ui/workspace/file-browser.test.mjs`: a group's list has a 1px row gap.
  - Checked in the Light, Dark and Parchment themes on the review server with two adjacent documents open.

## Implementation Details

Alex (2026-12-30): "I wasn't aware that open files actually gets highlighted in the documents sidebar; add a 1px gap between each list item to separate the highlighted areas when adjacent items are selected."

The highlight is `Entry`'s `data-open` background (`colors.background.tertiary`). Rows touch today because `GroupList` is a plain `ul` with no spacing. The gap adds 1px per row to the list's height.
