---
version: 1
id: 'review-round-3-names-and-checkboxes'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T22:38:00Z'
modified: '2026-12-14T22:55:00Z'
completedAt: '2026-12-14T22:55:00Z'
labels: ['ticket']
attachments: []
order: 'a5'
metadata:
  feature: 'player-display'
---

# Name Results Polish, Selection as Description, Checkbox Labels

## Goal

Alex's review round of 2026-12-14 (22:37 UTC) on the name generator, the editor's Paste and the custom-ui Checkbox.

## Tasks

- [x] Each name result's insert area covers Copy description too; Copy description still copies
- [x] The meaning is at the description's size, still italic
- [x] "Generate Results" uses the modal title's heading (H2)
- [x] Text selected in the editor fills the name generator's Description
- [x] Paste on a Mac: the notification explains the secure-connection limit and shows ⌘V
- [x] custom-ui Checkbox: 12px gap to the label; clicking the label toggles; new `labelVariant="text"` for checklists in running text
- [x] Document checklist items use their text as the checkbox label
- [x] Tests; helpers.md, documents.md, components.md

## Notes

- Paste from the menu needs `navigator.clipboard.readText`, which browsers only give secure pages (https or localhost). Jarvis is reached over plain http on the LAN, so the menu cannot paste there on any OS; ⌘V works.
- Inserting a name replaces the selected text, like Paste.
