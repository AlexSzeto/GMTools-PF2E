---
version: 1
id: 'sidebar-scrollbar-gap'
boardId: 'features'
status: 'in-progress'
priority: 'low'
assignee: null
dueDate: null
created: '2026-12-29T23:20:00Z'
modified: '2026-12-29T23:20:00Z'
completedAt: null
labels: ['polish']
attachments: []
order: 'h5'
metadata:
  feature: 'shortcuts-fast-follow'
---

# Sidebar Scrollbar Gap

## Goal

When the documents sidebar has enough documents to scroll, its content (above all each category's document count) keeps 4px of space from the scrollbar instead of touching it.

## Tasks

- [x] Complete initial implementation
  - `public/js/app-ui/workspace/file-browser.mjs` (`FileBrowser`): the documents list scrolls inside a plain `<div data-documents-scroll>` (class from goober `css`, so a ref reaches the DOM node) holding the `<ul aria-label="Documents">`. A `ResizeObserver` on the div and the list sets `data-scrolls` on the div while its content is taller than it, and that attribute adds `padding-right` of `theme.spacing.small.padding` (4px).
  - Without a scrollbar the layout is unchanged: no padding is added.
  - `public/js/app-ui/workspace/file-browser.test.mjs`: assert that `data-scrolls` is set, and the right padding is 4px, when the content is taller than the scroll area, and that neither is present when it fits.

## Implementation Details

- A goober `styled()` component's `ref` is its Preact instance, not the DOM node (`.claude/rules/client.md`), which is why the scroll area is a plain element with a `css` class.
- `ResizeObserver` is absent in some test environments; without it the list is measured once on mount and after each render.
