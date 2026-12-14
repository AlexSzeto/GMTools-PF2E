---
version: 1
id: 'panel-cleanup'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T19:10:00Z'
modified: '2026-12-14T19:40:00Z'
completedAt: '2026-12-14T19:40:00Z'
labels: ['ticket']
attachments: []
order: 'a8'
metadata:
  feature: 'image-library'
---

# Panel Cleanup: Hearts, Action Rows, Drag Picture, Close All

## Goal

Alex (2026-12-14, review on Jarvis): hearts instead of stars for favorites everywhere; a column drag shows the whole column with rounded corners and an unbroken outline; every panel's action buttons sit at the top right like the document view; the document Favorite button is labelled; the document type shows only while editing, in its own labelled row; Upload moves to the Images column's action row; the image details modal drops the file name; the full-size image view is titled with the label and drops the subtype, file name and action buttons; the open space gets a right-click Close all.

## Tasks

- [x] Heart icon for the Favorites group, the file browser slot, the favorite link action and the document button
- [x] `setColumnDragImage`: scaled outline of the whole column as the drag picture
- [x] `PanelActions` row (top right) for documents and Images; Upload moved there
- [x] Favorite button labelled; Document type dropdown only while editing, with its label, between the actions and the editor
- [x] Image details modal without the file name
- [x] Full-size view titled with the label (`setPanelTitle`), picture and tags only
- [x] Right-click on the open space: Close all
- [x] Tests and docs (documents.md, images.md, workspace.md)

## Notes

- The player display's part of this round (Live badge, caption, action row, image labels) ships on player-display (PR #9).
