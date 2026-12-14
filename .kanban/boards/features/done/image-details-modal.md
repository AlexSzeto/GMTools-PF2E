---
version: 1
id: 'image-details-modal'
boardId: 'features'
status: 'done'
priority: 'high'
assignee: null
dueDate: null
created: '2026-12-14T18:20:00Z'
modified: '2026-12-14T18:30:00Z'
completedAt: '2026-12-14T18:30:00Z'
labels: ['ticket']
attachments: []
order: 'a7'
metadata:
  feature: 'image-library'
---

# Image Details Modal and Drag Feedback

## Goal

Alex (2026-12-14): a column being dragged shows at half opacity. Image properties edit in a modal instead of a section inside the gallery, saving on their own when a field loses focus, with no Save button. A right-click on a gallery thumbnail and on the image in the modal opens the image actions.

## Tasks

- [x] Dragged column frame at half opacity (`data-dragging`) until the drag ends
- [x] Details modal (custom-ui `Modal`): label and tags save on focus out, subtype saves on pick, closing saves pending typing, unchanged details send nothing, errors show in the modal
- [x] Right-click menu on gallery thumbnails and on the modal image; context menu raised above modals
- [x] Tests in images panel and workspace shell, images.md and workspace.md

## Notes

- Saves listen for `focusout`, which bubbles and fires wherever focus leaves a field.
