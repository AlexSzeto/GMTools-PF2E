---
version: 1
id: 'player-display-cleanup'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T19:10:00Z'
modified: '2026-12-14T19:50:00Z'
completedAt: '2026-12-14T19:50:00Z'
labels: ['ticket']
attachments: []
order: 'a6'
metadata:
  feature: 'player-display'
---

# Player Display Column Cleanup

## Goal

Alex (2026-12-14, review on Jarvis): drop the live pill and the "What the players see" caption; Open player display and Clear all move to the action row at the top right; the cover switch stays below the slots; each slot shows the image's label, not its file name. The full-sized preview no longer has send buttons, so its send test now checks that it has none.

## Tasks

- [x] Remove the live / connecting pill and the caption
- [x] `PanelActions` row with Open player display and Clear all
- [x] Slot labels from the image library (file name only for an unlisted image)
- [x] Tests and player-display.md
- [x] Follow-up (Alex, 2026-12-14): the open button reads Open; the column title is Player Display
