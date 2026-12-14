---
version: 1
id: 'name-results-clipboard-checkboxes'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T22:22:00Z'
modified: '2026-12-14T22:35:00Z'
completedAt: '2026-12-14T22:40:00Z'
labels: ['ticket']
attachments: []
order: 'a4'
metadata:
  feature: 'player-display'
---

# Name Results, Editor Clipboard, Title Scroll and Checkboxes

## Goal

Alex's review round of 2026-12-14 (21:13 UTC): tidy the name generator's results, give the markdown editor's right-click menu the usual clipboard actions, scroll a column into view from its title, and make GFM checkboxes work in documents.

## Tasks

- [x] Name results: meaning under the name, a small gap before the description
- [x] The prompt label is "Description"
- [x] The results have the title "Generate Results"
- [x] The whole entry is the Insert button, with the document paragraph hover style; "Copy description" copies the description
- [x] Editor right-click menu: Cut, Copy, Paste, Select all, in that order, under a divider below the helpers
- [x] A single click on a column title bar scrolls the column into view with the least scrolling
- [x] Task list items render as custom-ui Checkboxes; ticking one in view mode rewrites that box and saves
- [x] Lines that start with a loosely written box (`[ ]`, `[]`, `[   ]`, `[x]`, `[  x   ]`), as in Session 3's Example Checkboxes, are checkboxes too; ticking one writes `[x]` or `[ ]`
- [x] Tests; helpers.md, documents.md, workspace.md

## Notes

- Paste needs the browser's clipboard read permission, which plain-http pages (Jarvis on the LAN) do not get; the menu then says to use Ctrl+V.
- Checkboxes are matched to their source line by lexing the snippet with the same marked lexer the renderer uses, so items with the same text are told apart.
