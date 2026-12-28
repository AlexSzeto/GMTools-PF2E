---
version: 1
id: 'collapse-documents-list'
boardId: 'features'
status: 'in-progress'
priority: 'medium'
assignee: null
dueDate: null
created: '2026-12-28T20:55:00Z'
modified: '2026-12-28T20:55:00Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'z9p'
---

# Collapse the documents list

## Goal

The documents list on the left has a button at its top right that collapses it to the size of that button: the filter and the list are hidden, the panel stays in place as a narrow strip, and the columns take the space. The same button expands it again.

## Tasks

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/file-browser.mjs` `FileBrowser`:
    - A top row: the filter `Input` and, at its right, a `Button` `size="small"` `color="secondary"`, icon `chevrons-left` with tooltip and `aria-label` "Collapse the documents list" (expanded) or `chevrons-right` with "Expand the documents list" (collapsed), `aria-expanded`, `data-collapse-documents`.
    - Collapsed: the `aside` gets `data-collapsed`, keeps its padding and the button, and hides the filter, the list and the empty caption; its width is the button's plus the padding. Expanded it is 260px wide, as before.
    - The choice is kept in `localStorage` under `gmtools.documentsCollapsed` (`readDocumentsCollapsed(storage)`, `writeDocumentsCollapsed(storage, value)`; a storage that fails is ignored), so a reload keeps it. A `storage` prop stands in for `localStorage` in tests.
  - `public/js/app-ui/workspace/workspace-shell.mjs` `Grid`: `grid-template-columns: auto minmax(0, 1fr)`, so the columns area takes what the list gives up.
  - Tests in `public/js/app-ui/workspace/file-browser.test.mjs` (new): the button collapses the list (filter and documents gone, `data-collapsed` set, the button now says Expand) and expands it again; the choice is written to the given storage and read back on the next render.
  - `public/js/app-ui/workspace/document-types.test.mjs` `groupNames`: counts only the group headers inside the Documents list (the collapse button is also an expandable button).
  - Docs: `docs/workspace.md` (a Collapsing the file browser section).

## Implementation Details

- Choices: the documents list is a fixed sidebar, never a column, so there is no docked or floating case; it collapses in place to a strip. The collapsed state is a per-browser display preference, kept in `localStorage` like the DCs panel's choices, not in the campaign or the layout. The group open/closed state inside the list is unchanged.
