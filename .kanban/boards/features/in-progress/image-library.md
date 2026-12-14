---
version: 1
id: 'image-library'
boardId: 'features'
status: 'in-progress'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T08:00:00Z'
modified: '2026-12-14T08:00:00Z'
completedAt: null
labels: ['feature']
attachments: []
order: 'a0'
---

# Image Library

## Goal

Campaign images become first-class links in documents. A link or inline image opens a full-sized preview on a click and lists its actions on a right-click, the Insert image helper filters the library by subtype and tag, and an Images column uploads new images and edits each image's label, subtype and tags.

## Stories

- [x] `image-library-data.md` — Image Library Data
- [x] `image-links.md` — Image Links and Full-Sized Preview
- [x] `images-panel.md` — Images Panel With Upload
- [x] `insert-image-by-subtype.md` — Insert Image by Subtype and Tag

## Tickets

- [x] `images-column-and-menu-keys.md` — Images Column, Subtype Dropdown and Menu Keys
- [x] `drag-columns.md` — Drag Columns by Their Title Bar
- [x] `image-details-modal.md` — Image Details Modal and Drag Feedback
- [x] `panel-cleanup.md` — Panel Cleanup: Hearts, Action Rows, Drag Picture, Close All
- [x] `remember-column-widths.md` — Reopen Columns at Their Last Width
- [x] `panel-menus-and-name-modal.md` — Panel and Paragraph Menus, Name Generator Modal

## Notes

- Release 2, feature 5 of the release plan. Alex asked to build the whole release without stopping for decisions (2026-12-14), so each open question below was settled with the recommended option.
- **Where image details live:** the campaign's `data.json` `images` list, the place the old app kept them (`{ label, path, tags }`). Entries gain an optional `subtype`. Every other key in `data.json` (cards, bgms, treasures…) is kept as it is.
- **Subtypes:** location, portrait, item, map. An entry with no stored subtype gets one from its tags or its file name prefix (`npc-`, `character-` → portrait; `battlemap-` → map), so the old campaign sorts itself without edits.
- **Upload:** the file goes up as the raw request body (`POST /api/campaign/images?name=`), so no new npm dependency is needed for multipart forms.
- **Moved to player-display:** the "send to player display" actions need the display itself, so they ship with feature 6 and plug into the same image link actions.
- **Deferred:** deleting and renaming image files from the panel. Both remove or move files in the campaign folder; Alex can ask for them once the panel has been tried.
